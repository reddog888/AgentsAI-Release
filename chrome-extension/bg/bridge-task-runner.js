import { ensureBridgeGptTab } from './tab-tracker.js';
import { refreshPinnedSession, installPinnedDispatchGate, removePinnedDispatchGate } from './gpt-session-refresh.js';

export const RECEIPT_POLICY = Object.freeze({ tombstoneTtlMs: 7 * 86400000,
  maxTombstones: 256, maxUnacknowledged: 128, maxCompletionBytes: 512 * 1024,
  maxLedgerBytes: 4 * 1024 * 1024, filterBits: 262144, maxFilterSetBits: 80000 });
const PREFIX = 'gptRefreshReceipt:';
const FILTER = 'gptReplayFilter:v1';
const running = new Map(), tabLocks = new Map(), deliveries = new Map();
let storageTail = Promise.resolve();
const flushes = new Map();
const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;
const fault = code => Object.assign(new Error(code), { code, commitState: 'NOT_SENT' });
const mutate = fn => {
  const next = storageTail.then(fn, fn);
  storageTail = next.catch(() => {});
  return next;
};
function normalizeServer(raw) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
    throw fault('INVALID_SERVER_URL');
  return url.href.replace(/\/$/, '');
}
async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map(v => v.toString(16).padStart(2, '0')).join('');
}
function filterOffsets(id) {
  return [0, 8, 16, 24].map(offset => parseInt(id.slice(offset, offset + 8), 16) % RECEIPT_POLICY.filterBits);
}
function readFilter(store) {
  const filter = store[FILTER];
  if (!filter) return { hex: '00'.repeat(RECEIPT_POLICY.filterBits / 8), count: 0 };
  if (typeof filter.hex !== 'string' || filter.hex.length !== RECEIPT_POLICY.filterBits / 4 ||
      !/^[0-9a-f]+$/.test(filter.hex) || !Number.isInteger(filter.count) || filter.count < 0)
    throw fault('REPLAY_FILTER_CORRUPT');
  // Patch R5/3E: Xác minh popcount để phát hiện corruption lặng
  const bits = filter.hex.match(/../g).reduce((sum, hex) => {
    let value = parseInt(hex, 16), count = 0;
    while (value) { value &= value - 1; count++; }
    return sum + count;
  }, 0);
  if (filter.count !== bits || bits > RECEIPT_POLICY.filterBits) throw fault('REPLAY_FILTER_CORRUPT');
  return filter;
}
function contains(filter, id) {
  return filterOffsets(id).every(bit => (parseInt(filter.hex.slice((bit >> 3) * 2, (bit >> 3) * 2 + 2), 16) & (1 << (bit & 7))) !== 0);
}
function addRetired(filter, ids) {
  const array = Uint8Array.from(filter.hex.match(/../g), hex => parseInt(hex, 16));
  let count = filter.count;
  for (const id of ids) for (const bit of filterOffsets(id)) {
    const mask = 1 << (bit & 7);
    if (!(array[bit >> 3] & mask)) { array[bit >> 3] |= mask; count++; }
  }
  return { count, hex: [...array].map(v => v.toString(16).padStart(2, '0')).join('') };
}
async function compactInside(now) {
  const store = await chrome.storage.local.get(null);
  const tombstones = Object.entries(store).filter(([key, item]) => key.startsWith(PREFIX) && item?.acknowledged)
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
  const retired = tombstones.filter(([, item], index) =>
    index >= RECEIPT_POLICY.maxTombstones || now - (item.updatedAt || 0) >= RECEIPT_POLICY.tombstoneTtlMs);
  if (!retired.length) return;
  // Patch 3B: Legacy receipts dùng item.taskId (không phải suffix digest) khi tính replayId
  const ids = await Promise.all(retired.map(([key, item]) => item.replayId ||
    digest(normalizeServer(item.serverUrl) + '\n' + (item.taskId || key.slice(PREFIX.length)))));
  const filter = addRetired(readFilter(store), ids);
  // Write monotonic replay protection BEFORE deleting tombstones. Crash-safe ordering.
  await chrome.storage.local.set({ [FILTER]: filter });
  await chrome.storage.local.remove(retired.map(([key]) => key));
}
export const compactGptReceipts = (now = Date.now()) => mutate(() => compactInside(now));

async function acknowledge(serverUrl, completion) {
  const response = await fetch(serverUrl + '/api/bridge/complete', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(completion),
    signal: AbortSignal.timeout(10000) });
  const ack = await response.json().catch(() => ({}));
  // ACK phải echo đúng task ID. Chấp nhận jobId cũ để rolling upgrade không làm kẹt Outbox.
  const acknowledgedTaskId = ack.task_id ?? ack.jobId;
  if (!response.ok || ack.success !== true || ack.handled === false ||
      acknowledgedTaskId !== completion.task_id ||
      (ack.task_id !== undefined && ack.jobId !== undefined && ack.task_id !== ack.jobId))
    throw fault('COMPLETION_NOT_ACKNOWLEDGED');
}
async function deliver(key, serverUrl) {
  if (deliveries.has(key)) return deliveries.get(key);
  const pending = (async () => {
    const entry = (await chrome.storage.local.get([key]))[key];
    if (!entry || entry.acknowledged || !entry.completion) return;
    if (entry.serverUrl !== serverUrl) throw fault('JOB_SERVER_MISMATCH');
    await acknowledge(serverUrl, entry.completion);
    await mutate(async () => {
      const current = (await chrome.storage.local.get([key]))[key];
      if (!current || current.acknowledged) return;
      await chrome.storage.local.set({ [key]: { version: 2, state: current.state, acknowledged: true,
        serverUrl, taskId: current.taskId || current.completion.task_id, replayId: current.replayId,
        fingerprint: current.fingerprint, updatedAt: Date.now(),
        // Bảo toàn evidence khi tombstone
        userMessageId: current.userMessageId, accountId: current.accountId,
        conversationId: current.conversationId } });
      await compactInside(Date.now());
    });
  })().finally(() => deliveries.delete(key));
  deliveries.set(key, pending);
  return pending;
}

/**
 * Xả Outbox completion còn tồn đọng về server.
 * Patch 3E: Giới hạn tối đa 3 entries/lần để không chặn poll dài (mỗi entry timeout 10s → tối đa ~30s).
 */
export function flushGptCompletionOutbox(serverUrl) {
  const server = normalizeServer(serverUrl);
  if (flushes.has(server)) return flushes.get(server);

  const pending = (async () => {
    const store = await chrome.storage.local.get(null);

    // Entry lâu chưa được thử đi trước; thứ tự tồn tại qua worker restart.
    const candidates = Object.entries(store)
      .filter(([key, entry]) =>
        key.startsWith(PREFIX) &&
        entry?.completion &&
        !entry.acknowledged &&
        entry.serverUrl === server
      )
      .sort((a, b) =>
        (a[1].lastOutboxAttemptAt || 0) -
        (b[1].lastOutboxAttemptAt || 0) ||
        a[0].localeCompare(b[0])
      )
      .slice(0, 3);

    for (const [key] of candidates) {
      try {
        const eligible = await mutate(async () => {
          const current = (await chrome.storage.local.get([key]))[key];
          if (!current?.completion || current.acknowledged ||
              current.serverUrl !== server) return false;

          // Ghi trước deliver: entry lỗi cũng phải nhường lượt.
          await chrome.storage.local.set({
            [key]: { ...current, lastOutboxAttemptAt: Date.now() },
          });
          return true;
        });

        if (eligible) await deliver(key, server);
      } catch {
        // Chỉ thử gửi completion đã lưu; không chạy lại prompt.
      }
    }

    await compactGptReceipts();
  })().finally(() => {
    if (flushes.get(server) === pending) flushes.delete(server);
  });

  flushes.set(server, pending);
  return pending;
}

async function withTabLock(tabId, fn) {
  const previous = tabLocks.get(tabId) || Promise.resolve();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const chain = previous.then(() => gate, () => gate);
  tabLocks.set(tabId, chain);
  try { await previous; return await fn(); }
  finally { release(); if (tabLocks.get(tabId) === chain) tabLocks.delete(tabId); }
}

/**
 * Tính fingerprint của tác vụ từ các trường semantic (không bao gồm token — refresh hợp lệ cùng job).
 * Patch R1/3A: Thêm parentMessageId, sessionKey, attachmentMode vào fingerprint.
 * Model snapshot dùng các field cố định đã biết thay vì toàn object để đảm bảo deterministic JSON.
 */
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort()
    .filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])])) : value;
const taskFingerprint = payload => digest(JSON.stringify(canonical([
  payload?.accountId,
  String(payload?.expectedEmail || '').trim().toLowerCase(),
  payload?.conversationId,
  payload?.parentMessageId,
  payload?.sessionKey,
  // Các field cố định của modelSnapshot để tránh non-deterministic key order
  payload?.modelSnapshot?.provider,
  payload?.modelSnapshot?.modelId,
  payload?.modelSnapshot?.wireSlug,
  payload?.modelSnapshot?.reasoningStep,
  payload?.modelSnapshot?.reasoningEffort,
  payload?.prompt,
  payload?.systemPrompt,
  payload?.attachmentMode,
  payload?.files || [],
])));

/**
 * Khởi chạy tác vụ GPT có đảm bảo exactly-once giao kết dựa trên receipt ledger bền vững.
 * Patch R1/3A: Fingerprint check cả với task đang chạy; truyền fingerprint đã tính vào run() để tái sử dụng.
 *
 * @async
 * @function runPinnedGptTask
 */
export function runPinnedGptTask(taskId, payload, executor, serverUrl) {
  if (typeof taskId !== 'string' || !/^[a-zA-Z0-9_-]{1,160}$/.test(taskId)) return Promise.reject(fault('INVALID_TASK_ID'));
  const server = normalizeServer(serverUrl);
  const identity = server + '\n' + taskId;

  // Patch R1/3A: Kiểm tra fingerprint ngay cả với task đang chạy
  const previous = running.get(identity);
  if (previous) {
    return taskFingerprint(payload).then(async fingerprint => {
      if (fingerprint !== await previous.fingerprintPromise) throw fault('TASK_PAYLOAD_CHANGED');
      return previous.work;
    });
  }

  // Không await trước khi set running để bảo toàn dedup trong cùng event loop
  const fingerprintPromise = taskFingerprint(payload);
  const entry = { fingerprint: null, work: null, fingerprintPromise };
  const work = fingerprintPromise.then(fingerprint => {
    entry.fingerprint = fingerprint;
    return run(taskId, payload, executor, server, fingerprint);
  }).finally(() => { if (running.get(identity) === entry) running.delete(identity); });
  entry.work = work;
  running.set(identity, entry);
  return work;
}

async function run(taskId, payload, executor, serverUrl, fingerprint) {
  const replayId = await digest(serverUrl + '\n' + taskId);
  // Patch 3B: key dùng replayId để scoped theo server; legacyKey dùng taskId để migrate
  const key = PREFIX + replayId;
  const legacyKey = PREFIX + taskId;

  const previous = await mutate(async () => {
    await compactInside(Date.now());
    const store = await chrome.storage.local.get(null);

    // Patch 3B: Migration từ legacy key (taskId) sang scoped key (replayId)
    let entry = store[key];
    if (!entry && store[legacyKey]) {
      if (store[legacyKey].serverUrl !== serverUrl) throw fault('LEGACY_RECEIPT_SERVER_CONFLICT');
      entry = store[legacyKey];
      // Viết key mới trước, xóa key cũ sau (crash-safe ordering)
      await chrome.storage.local.set({ [key]: { ...entry, taskId, replayId } });
      await chrome.storage.local.remove(legacyKey);
    }

    if (entry) {
      if (entry.serverUrl !== serverUrl) throw fault('JOB_SERVER_MISMATCH');
      if (entry.fingerprint && entry.fingerprint !== fingerprint) throw fault('TASK_PAYLOAD_CHANGED');
      if (!entry.acknowledged && !entry.completion && !entry.executing &&
          !['admitted', 'persisted_before_inject', 'injected'].includes(entry.state)) throw fault('RECEIPT_STATE_INVALID');
      return entry;
    }
    const filter = readFilter(store);
    if (contains(filter, replayId)) throw fault('TASK_REPLAY_OR_FILTER_COLLISION');
    // Monotonic filter never rotates. Saturation fails closed; never forget a sent task.
    if (filter.count >= RECEIPT_POLICY.maxFilterSetBits) throw fault('REPLAY_FILTER_CAPACITY');
    const receipts = Object.entries(store).filter(([k]) => k.startsWith(PREFIX));

    // Patch 3D: Reserve maxCompletionBytes cho mỗi unacknowledged job (không chỉ bytes đang có)
    const reservation = receipts.reduce((sum, [, item]) =>
      sum + (item.acknowledged ? bytes({ _: item }) : RECEIPT_POLICY.maxCompletionBytes + 4096), 0);

    if (receipts.filter(([, item]) => !item.acknowledged).length >= RECEIPT_POLICY.maxUnacknowledged ||
        reservation + RECEIPT_POLICY.maxCompletionBytes + 4096 > RECEIPT_POLICY.maxLedgerBytes)
      throw fault('OUTBOX_CAPACITY');

    // Patch 3B: Sinh userMessageId bền vững ngay khi admit; lưu kèm accountId, conversationId để recover
    const userMessageId = crypto.randomUUID();
    await chrome.storage.local.set({ [key]: { version: 2, state: 'admitted', taskId, serverUrl,
      replayId, fingerprint, userMessageId, accountId: payload?.accountId,
      conversationId: payload?.conversationId, updatedAt: Date.now() } });
    return null;
  });

  if (previous?.acknowledged) return;
  if (previous?.completion) return deliver(key, serverUrl);
  let uncertain = Boolean(previous?.executing || ['persisted_before_inject', 'injected'].includes(previous?.state));
  let completion;
  const update = changes => mutate(async () => {
    const entry = (await chrome.storage.local.get([key]))[key];
    if (!entry || entry.acknowledged) throw fault('RECEIPT_STATE_INVALID');
    await chrome.storage.local.set({ [key]: { ...entry, ...changes, updatedAt: Date.now() } });
  });

  try {
    if (uncertain) throw Object.assign(new Error('EXECUTION_OUTCOME_UNKNOWN_DO_NOT_RESEND'), { commitState: 'SEND_UNKNOWN' });
    if (!payload?.accountId || !payload.expectedEmail || !payload.modelSnapshot || !payload.conversationId || typeof executor !== 'function')
      throw fault('PIN_IDENTITY_SNAPSHOT_REQUIRED');

    const tab = await ensureBridgeGptTab({ conversationId: payload.conversationId });
    completion = await withTabLock(tab.id, async () => {
      // Patch 3B: Đọc userMessageId đã lưu từ receipt trước khi refresh/inject
      const currentReceipt = (await chrome.storage.local.get([key]))[key];
      // Receipt phải chứa message ID bền vững trước khi inject.
      if (
        typeof currentReceipt?.userMessageId !== 'string' ||
        !currentReceipt.userMessageId.trim()
      ) {
        throw fault('RECEIPT_MESSAGE_ID_REQUIRED');
      }
      const prepared = await refreshPinnedSession({ tabId: tab.id,
        payload: { ...payload, userMessageId: currentReceipt.userMessageId }, serverUrl });

      // Barrier bền vững MAY-SEND — không phải bằng chứng đã gửi prompt
      await update({ state: 'persisted_before_inject', tabId: tab.id,
        originalParentId: payload.parentMessageId, preparedParentId: prepared.parentMessageId });
      uncertain = true;

      // Patch 3C: Giữ lỗi inject/execute để đọc gateStatus trong finally trước khi throw
      let result, injectionError, gateInstalled = false, gateStatus;
      try {
        const installed = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] },
          world: 'ISOLATED', func: installPinnedDispatchGate, args: [prepared, taskId] });
        if (!installed.find(item => item.frameId === 0)?.result?.success) throw fault('TAB_DISPATCH_BUSY');
        gateInstalled = true;
        // 'injected' records a request to the scripting API; not provider commit confirmation.
        await update({ state: 'injected' });
        const results = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] },
          world: 'ISOLATED', func: executor, args: [prepared] });
        result = results.find(item => item.frameId === 0)?.result;
      } catch (error) {
        // Patch 3C: Captura lỗi để xử lý sau khi đọc gateStatus
        injectionError = error;
      } finally {
        if (gateInstalled) {
          try {
            const removed = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [0] },
              world: 'ISOLATED', func: removePinnedDispatchGate, args: [taskId] });
            gateStatus = removed.find(item => item.frameId === 0)?.result;
          } catch { /* Navigation/worker failure: keep durable uncertainty. */ }
        }
      }

      // Tập trung xử lý lỗi: giữ evidence của cả executor và dispatch gate.
      const rejectExecution = (code, message, commitState) => {
        const verifiedUser =
          result?.telemetry?.verified_user_node === currentReceipt.userMessageId;

        throw Object.assign(new Error(message || code), {
          code,
          commitState: commitState || (verifiedUser ? 'SENT' : 'SEND_UNKNOWN'),
          telemetry: result?.telemetry || null,
          dispatchEvidence: gateStatus || null,
          resultEvidence: {
            conversation_id: result?.conversationId || null,
            assistant_message_id: result?.parentMessageId || null,
            actual_parent_id: gateStatus?.actualParentId || null,
            executor_commit_state: result?.commitState || null,
          },
        });
      };

      if (injectionError) {
        const state = !gateInstalled || gateStatus?.started === false
          ? 'NOT_SENT'
          : 'SEND_UNKNOWN';

        rejectExecution(
          injectionError.code || 'INJECTION_FAILED',
          String(injectionError.message || injectionError),
          state
        );
      }

      if (!result?.success) {
        const verifiedUser = result?.telemetry?.verified_user_node === currentReceipt.userMessageId;
        const state = result?.commitState === 'SENT' || verifiedUser
          ? 'SENT'
          : gateStatus?.started === false
            ? 'NOT_SENT'
            : 'SEND_UNKNOWN';

        rejectExecution(
          result?.code || 'EXECUTOR_FAILED',
          result?.error || 'EXECUTOR_NO_RESULT',
          state
        );
      }

      // Một success bất thường không được chuyển thành NOT_SENT hay tự retry.
      if (gateStatus?.started !== true)
        rejectExecution('EXECUTOR_BYPASSED_DISPATCH_GATE');

      if (result.commitState !== 'COMPLETED')
        rejectExecution('COMPLETION_STATE_UNVERIFIED');

      if (typeof result.text !== 'string' || !result.text.trim())
        rejectExecution('EMPTY_RESPONSE', 'Provider returned an empty response.', 'SENT');

      if (typeof result.model !== 'string' || !result.model.trim())
        rejectExecution('MODEL_EVIDENCE_REQUIRED', 'Completion is missing model evidence.', 'SENT');

      const telemetry = result.telemetry;
      const requiredIds = [
        currentReceipt.userMessageId,
        gateStatus.userMessageId,
        gateStatus.actualParentId,
        telemetry?.user_message_id,
        telemetry?.parent_message_id,
        result.parentMessageId,
      ];

      if (requiredIds.some(id => typeof id !== 'string' || !id.trim()))
        rejectExecution('COMPLETION_EVIDENCE_REQUIRED');

      if (
        telemetry.user_message_id !== currentReceipt.userMessageId ||
        gateStatus.userMessageId !== currentReceipt.userMessageId ||
        telemetry.parent_message_id !== gateStatus.actualParentId
      ) {
        rejectExecution('DISPATCH_EVIDENCE_MISMATCH');
      }

      if (result.conversationId !== payload.conversationId)
        rejectExecution('CONVERSATION_MISMATCH');

      if (
        result.model &&
        payload.modelSnapshot.modelId !== 'auto' &&
        ![
          payload.modelSnapshot.wireSlug,
          payload.modelSnapshot.modelId,
        ].includes(result.model)
      ) {
        rejectExecution('MODEL_EXECUTION_MISMATCH');
      }

      return {
        task_id: taskId,
        provider: 'openai',
        accountId: payload.accountId,
        status: 'success',
        text: result.text,
        conversation_id: result.conversationId,
        parent_message_id: result.parentMessageId,
        model: result.model,
        telemetry,
        commitState: 'COMPLETED',
        dispatch_evidence: gateStatus,
      };
    });
  } catch (error) {
    // Patch 3C: POSSIBLY_SENT → SEND_UNKNOWN (thống nhất 4 trạng thái: NOT_SENT/SEND_UNKNOWN/SENT/COMPLETED)
    completion = {
      task_id: taskId, provider: 'openai', accountId: payload?.accountId, status: 'error',
      error: String(error.message || error),
      code: error.code || 'EXECUTOR_FAILED',
      commitState: error.commitState || (uncertain ? 'SEND_UNKNOWN' : 'NOT_SENT'),
      dispatch_evidence: error.dispatchEvidence || null,
      result_evidence: error.resultEvidence || null,
      telemetry: error.telemetry || null,
    };
    // Gắn recovery evidence để server có thể reconcile khi gặp SEND_UNKNOWN/SENT
    const receipt = await chrome.storage.local.get([key]).then(s => s[key]).catch(() => null);
    if (receipt?.userMessageId) completion.user_message_id = receipt.userMessageId;
    if (receipt?.conversationId) completion.conversation_id = receipt.conversationId;
  }

  if (bytes(completion) > RECEIPT_POLICY.maxCompletionBytes) {
    const receipt = await chrome.storage.local.get([key])
      .then(store => store[key])
      .catch(() => null);

    const source = completion;
    const id = value =>
      typeof value === 'string' && value.length <= 160 ? value : null;

    // Loại text lớn; giữ evidence tối thiểu có giới hạn.
    completion = {
      task_id: taskId,
      provider: 'openai',
      accountId: payload?.accountId,
      status: 'error',
      code: 'RESULT_TOO_LARGE_RECONCILE_WEB',
      error: 'RESULT_TOO_LARGE_RECONCILE_WEB',
      commitState: source.commitState === 'COMPLETED'
        ? 'SENT'
        : source.commitState || 'SEND_UNKNOWN',
      user_message_id: id(receipt?.userMessageId),
      conversation_id: id(receipt?.conversationId),
      dispatch_evidence: {
        started: source.dispatch_evidence?.started ?? null,
        actualParentId: id(source.dispatch_evidence?.actualParentId),
        userMessageId: id(source.dispatch_evidence?.userMessageId),
      },
      result_evidence: {
        assistant_message_id: id(
          source.result_evidence?.assistant_message_id ||
          source.parent_message_id
        ),
        actual_parent_id: id(
          source.result_evidence?.actual_parent_id ||
          source.telemetry?.parent_message_id
        ),
        executor_commit_state: source.commitState || null,
      },
      telemetry: {
        user_message_id: id(source.telemetry?.user_message_id),
        parent_message_id: id(source.telemetry?.parent_message_id),
        verified_user_node: id(source.telemetry?.verified_user_node),
        model_observed: id(source.telemetry?.model_observed),
        reasoning_effort_observed:
          id(source.telemetry?.reasoning_effort_observed),
      },
    };
  }

  // Patch 3C: SEND_UNKNOWN/SENT không phải 'failed' — đánh 'reconcile_required' để server không terminal ngay
  const finalState = completion.status === 'success' ? 'completed'
    : ['SEND_UNKNOWN', 'SENT'].includes(completion.commitState) ? 'reconcile_required' : 'failed';

  await update({ state: finalState, completion });
  await deliver(key, serverUrl);
}
