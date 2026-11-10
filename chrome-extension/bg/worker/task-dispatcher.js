/**
 * @module TaskDispatcher
 * @description Module điều phối nhận task từ Fastify Bridge và ủy quyền thực thi trên tab Chrome thông qua `runPinnedGptTask`.
 * 
 * Patch P1/4A: Truyền `sourceServerUrl` cố định từ poll response xuống `runPinnedGptTask` để tránh trường hợp
 * poll từ server A nhưng dispatch về server B khi `getActiveServerUrl()` đổi giữa chừng.
 */

import { getActiveServerUrl, serverReadyPromise } from '../server-discovery.js';
import { runPinnedGptTask } from '../bridge-task-runner.js';
import { inTabChatGptExecutor } from './tab-executor.js';

/**
 * Điều phối thực thi tác vụ ChatGPT Web trên tab Chrome tương ứng với phiên đã ghim.
 * 
 * @async
 * @function executeChatGptWebInTab
 * @param {string} taskId - ID của tác vụ nhận từ Fastify server.
 * @param {Object} payload - Dữ liệu payload của tác vụ (chứa snapshot, prompt, credentials, v.v.).
 * @param {string} [sourceServerUrl] - URL của server đã poll ra task. Phải khớp với server sẽ nhận completion.
 *   Nếu không truyền, fallback về `getActiveServerUrl()` (chỉ dùng khi đã chắc chắn server không đổi).
 * @returns {Promise<void>} runner lưu/deliver completion; không trả result object trực tiếp.
 */
export async function executeChatGptWebInTab(taskId, payload, sourceServerUrl) {
  await serverReadyPromise;
  // Patch 4A: Ưu tiên sourceServerUrl từ poll để tránh A→B server switch giữa chừng
  return runPinnedGptTask(taskId, payload, inTabChatGptExecutor, sourceServerUrl || getActiveServerUrl());
}
