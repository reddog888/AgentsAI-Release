/**
 * @module BridgePoller
 * @description Vòng lặp Long-Polling liên tục lắng nghe và rút tác vụ từ Fastify Bridge Server (/api/bridge/poll).
 * Quản lý vòng đời worker (khởi động / tạm dừng / generation) và xả Outbox completion còn tồn đọng khi kết nối lại.
 * 
 * Patch 4A: Truyền `activeServerUrl` cố định từ response poll xuống executor — tránh server A→B switch.
 * Patch 4B: Full Jitter Exponential Backoff, tôn trọng Retry-After header, stop hủy poll/delay ngay lập tức,
 *           quản lý generation để xử lý start/stop liên tiếp không tạo nhiều loop đồng thời.
 */

import { getActiveServerUrl, serverReadyPromise } from '../server-discovery.js';
import { flushGptCompletionOutbox } from '../bridge-task-runner.js';
import { executeChatGptWebInTab } from './task-dispatcher.js';
import { executeGeminiWebInTab } from './gemini-tab-executor.js';

let isBridgeWorkerActive = true;
let isPollingLoopRunning = false;

// Patch 4B: AbortController cho poll/delay hiện tại; tăng khi stop để hủy ngay
let pollAbort = null;
let failures = 0;

// Patch 4B: Generation quản lý vòng đời — tránh nhiều loop chạy song song khi start/stop nhanh
let workerGeneration = 0;
let loopPromise = null;
let stoppedGeneration = false;

/**
 * Helper: Trả về delay (ms) dựa trên Retry-After header và số lần fail liên tiếp.
 * Áp dụng Full Jitter Exponential Backoff, cap tại 5 phút.
 * 
 * @param {Response|null} response - Phản hồi HTTP (để đọc Retry-After), hoặc null khi lỗi mạng.
 * @param {number} failCount - Số lần thất bại liên tiếp tính từ lần poll gần nhất.
 * @returns {number} Số mili-giây cần chờ trước khi poll tiếp.
 */
function retryDelay(response, failCount) {
  const raw = response?.headers?.get('retry-after')?.trim();
  let serverMs = 0;

  if (raw) {
    const parsed = /^\d+$/.test(raw)
      ? Number(raw) * 1000
      : Date.parse(raw) - Date.now();

    if (Number.isFinite(parsed)) serverMs = Math.max(0, parsed);
  }

  // Lần lỗi đầu tiên: jitter trong 0–1 giây; trần jitter 30 giây.
  const exponent = Math.min(Math.max(failCount - 1, 0), 5);
  const jitter = Math.random() *
    Math.min(30000, 1000 * 2 ** exponent);

  // Không poll sớm hơn Retry-After bằng cách cap ở 5 phút.
  return Math.max(serverMs, jitter);
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);

    const deadline = performance.now() + Math.max(0, ms);
    let timer;

    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    };

    const abort = () => {
      cleanup();
      reject(signal.reason);
    };

    const tick = () => {
      const remaining = deadline - performance.now();
      if (remaining <= 0) {
        cleanup();
        resolve();
        return;
      }
      timer = setTimeout(tick, Math.min(remaining, 2147483647));
    };

    signal.addEventListener('abort', abort, { once: true });
    tick();
  });
}

// Trả thêm dispose để gỡ listener sau khi response body đã đọc xong.
function mergeSignals(...signals) {
  const controller = new AbortController();
  const listeners = [];

  const dispose = () => {
    for (const [signal, listener] of listeners)
      signal.removeEventListener('abort', listener);
    listeners.length = 0;
  };

  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      dispose();
      break;
    }

    const listener = () => {
      controller.abort(signal.reason);
      dispose();
    };
    listeners.push([signal, listener]);
    signal.addEventListener('abort', listener, { once: true });
  }

  return { signal: controller.signal, dispose };
}

/**
 * Vòng lặp Long-Polling chính kết nối đến Fastify Server để nhận và phân phối tác vụ ChatGPT Web.
 * Tự động backoff theo Retry-After và số lần thất bại liên tiếp.
 * 
 * @async
 * @function pollBridgeLoop
 * @returns {Promise<void>}
 */
export async function pollBridgeLoop() {
  if (isPollingLoopRunning) return;
  isPollingLoopRunning = true;
  // Loop mới đã nhận generation hiện tại; bỏ cờ stop của loop trước.
  stoppedGeneration = false;

  // Patch 4B: Ghi nhận generation khi loop này bắt đầu; dừng nếu generation đã tăng (restart nhanh)
  const generation = workerGeneration;

  try {
    while (isBridgeWorkerActive && generation === workerGeneration) {
      const controller = new AbortController();
      pollAbort = controller;

      let task = null;
      let activeServerUrl = '';

      try {
        await serverReadyPromise;
        if (!isBridgeWorkerActive || generation !== workerGeneration) break;

        activeServerUrl = getActiveServerUrl();

        // Patch 3E: flush bounded (tối đa 3 pending) — không chặn poll dài
        await flushGptCompletionOutbox(activeServerUrl).catch(() => {});
        if (!isBridgeWorkerActive || generation !== workerGeneration) break;

        // Patch 4A: Lưu activeServerUrl tại thời điểm poll để truyền xuống executor
        const merged = mergeSignals(
          controller.signal,
          AbortSignal.timeout(20000)
        );

        let res, data;
        try {
          res = await fetch(
            `${activeServerUrl}/api/bridge/poll?provider=all&wait=15000`,
            { signal: merged.signal, cache: 'no-store' }
          );

          if (res.ok) {
            data = await res.json();
          } else {
            // Không để response body lỗi tiếp tục chiếm kết nối.
            await res.body?.cancel();
          }
        } finally {
          merged.dispose();
        }

        if (!res.ok) {
          console.warn(`[Bridge Poll] HTTP ${res.status}`);
          await wait(retryDelay(res, ++failures), controller.signal);
          continue;
        }

        failures = 0; // Reset khi poll thành công
        task = data?.task || null;

      } catch (error) {
        if (!isBridgeWorkerActive || generation !== workerGeneration) break;
        // Phân biệt abort chủ động (WORKER_STOPPED) vs lỗi mạng thật
        if (error?.message === 'WORKER_STOPPED') break;
        console.warn(`[Bridge Poll] ${error.message}`);
        await wait(retryDelay(null, ++failures), controller.signal).catch(() => {});
        continue;
      }

      if (!isBridgeWorkerActive || generation !== workerGeneration) break;

      if (task) {
        console.log(`📥 [Agents AI Bridge] Nhận task mới từ IDE (${task.provider || 'openai'}): ${task.id}`);
        try {
          // Patch 4A: Truyền activeServerUrl cố định — task được poll từ server nào thì gửi về server đó
          if (task.provider === 'gemini') {
            await executeGeminiWebInTab(task.id, task.payload, activeServerUrl);
          } else {
            await executeChatGptWebInTab(task.id, task.payload, activeServerUrl);
          }
        } catch (error) {
          // Không retry prompt — outbox/lease phía server chịu trách nhiệm recovery
          console.error(`[Bridge Execution] ${task.id}:`, error.code || error.message);
        }
      } else {
        // Chống hot loop khi server trả empty response ngay
        await wait(250, controller.signal).catch(() => {});
      }
    }
  } finally {
    pollAbort = null;
    isPollingLoopRunning = false;
  }
}

/**
 * Trả về true nếu generation vừa bị stop (dùng nội bộ để auto-restart sau khi loop thoát).
 * @private
 */
const generationStopped = () => {
  const stopped = stoppedGeneration;
  stoppedGeneration = false;
  return stopped;
};

/**
 * Kích hoạt vòng lặp nhận tác vụ Bridge Worker.
 * An toàn khi gọi lặp lại: sẽ không tạo nhiều loop đồng thời.
 * 
 * @function startBridgeWorker
 */
export function startBridgeWorker() {
  isBridgeWorkerActive = true;
  if (loopPromise) return; // Loop cũ vẫn đang chạy; finally của nó sẽ restart nếu cần
  loopPromise = pollBridgeLoop()
    .catch(error => console.error('[Bridge Loop]', error.message))
    .finally(() => {
      loopPromise = null;

      // Luôn consume cờ stop, kể cả worker đang inactive.
      const stopped = generationStopped();
      if (isBridgeWorkerActive && stopped) startBridgeWorker();
    });
}

/**
 * Tạm dừng vòng lặp nhận tác vụ Bridge Worker.
 * Hủy ngay poll/delay đang chờ và tăng generation để loop thoát sạch.
 * Không hủy prompt đang thực thi — outbox/lease phía server xử lý recovery.
 * 
 * @function stopBridgeWorker
 */
export function stopBridgeWorker() {
  workerGeneration++;       // Patch 4B: Tăng generation để loop đang chạy thoát
  stoppedGeneration = true;
  isBridgeWorkerActive = false;
  pollAbort?.abort(new Error('WORKER_STOPPED')); // Hủy ngay poll/delay hiện tại
}
