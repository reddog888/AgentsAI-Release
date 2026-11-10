/**
 * @module GptSessionRefresh
 * @description Quản lý vòng đời phiên đăng nhập ChatGPT Web cho Extension Bridge.
 * Bao gồm:
 * - `readPinnedGptSession`: Đọc và xác minh phiên đăng nhập trong tab (tiêm qua executeScript).
 * - `refreshPinnedSession`: Đồng bộ token mới với server và chuẩn bị payload dispatch.
 * - `installPinnedDispatchGate`: Cài gate one-shot chặn bắt POST /backend-api/conversation.
 * - `removePinnedDispatchGate`: Gỡ gate và trả về evidence thực tế (actualParentId, userMessageId, responseStatus).
 * 
 * Patch G1/2A: Snapshot bất biến (Object.freeze); gate không âm thầm rewrite parent_message_id;
 *             cursor đổi trả CURSOR_CHANGED_BEFORE_SEND; gate.started ghi SAU khi tạo finalRequest thành công.
 * Patch 2B: readPinnedGptSession xác minh parent terminal (finished_successfully); loại bỏ in_progress.
 */

/** Serialized by chrome.scripting; no module closures inside injected functions. */

/**
 * Đọc và xác minh phiên đăng nhập ChatGPT Web trong tab, trả về accessToken và parentMessageId thực.
 * Hàm này được tiêm trực tiếp vào Isolated World của tab qua `chrome.scripting.executeScript`.
 * Không import module ngoài.
 * 
 * @async
 * @function readPinnedGptSession
 * @param {string} expectedEmail - Email tài khoản bắt buộc phải khớp 100%.
 * @param {string} conversationId - ID phiên hội thoại đã ghim.
 * @returns {Promise<Object>} `{ success, accessToken, email, parentMessageId }` hoặc `{ success: false, code, error }`.
 */
export async function readPinnedGptSession(expectedEmail, conversationId) {
  const fail = code => ({ success: false, code, error: code, commitState: 'NOT_SENT' });
  if (location.origin !== 'https://chatgpt.com') return fail('TAB_ORIGIN_CHANGED');
  if (typeof expectedEmail !== 'string' || !expectedEmail.trim()) return fail('IDENTITY_REQUIRED');
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(conversationId || '')) return fail('PIN_REQUIRED');
  try {
    const res = await fetch('/api/auth/session', { credentials: 'include', cache: 'no-store',
      signal: AbortSignal.timeout(10000) });
    if (!res.ok) return fail('SESSION_REFRESH_REQUIRED');
    const data = await res.json();
    const email = String(data.user?.email || '').trim().toLowerCase();
    if (email !== expectedEmail.trim().toLowerCase()) return fail('MISMATCH_ACCOUNT');
    if (typeof data.accessToken !== 'string' || !data.accessToken) return fail('SESSION_REFRESH_REQUIRED');
    const response = await fetch('/backend-api/conversation/' + encodeURIComponent(conversationId), {
      credentials: 'include', headers: { Authorization: 'Bearer ' + data.accessToken },
      cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!response.ok) return fail('PIN_ACCESS_UNVERIFIED');
    const context = await response.json();
    if (context.conversation_id && context.conversation_id !== conversationId) return fail('PIN_MISMATCH');
    const current = context.current_node;
    if (typeof current !== 'string' || !current || !context.mapping?.[current]) return fail('PARENT_UNVERIFIED');
    // Patch 2B: Xác minh parent node đã ở terminal state (không còn in_progress)
    const currentMessage = context.mapping[current].message;
    if (currentMessage?.status === 'in_progress') return fail('THREAD_IN_PROGRESS');
    if (currentMessage?.status !== 'finished_successfully') return fail('PARENT_TERMINAL_UNVERIFIED');
    // Follow the authenticated conversation cursor, including intentional Web edits/branches.
    return { success: true, accessToken: data.accessToken, email, parentMessageId: current };
  } catch { return fail('SESSION_PREFLIGHT_FAILED'); }
}

/**
 * Đồng bộ token mới nhất với server và chuẩn bị payload đầy đủ cho dispatch gate.
 * Gắn `userMessageId` từ receipt vào prepared payload để runner có thể lưu bền vững trước inject.
 * 
 * @async
 * @function refreshPinnedSession
 * @param {Object} options
 * @param {number} options.tabId - ID tab ChatGPT Web.
 * @param {Object} options.payload - Payload task hiện tại.
 * @param {string} options.serverUrl - URL server Fastify để sync cookies.
 * @returns {Promise<Object>} Payload đã chuẩn bị đầy đủ cho dispatch (bao gồm token mới, parentMessageId, userMessageId).
 */
export async function refreshPinnedSession({ tabId, payload, serverUrl }) {
  if (!payload?.accountId || !payload.expectedEmail || !payload.modelSnapshot)
    throw Object.assign(new Error('IDENTITY_OR_SNAPSHOT_REQUIRED'), { commitState: 'NOT_SENT' });
  const results = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] },
    world: 'ISOLATED', func: readPinnedGptSession, args: [payload.expectedEmail, payload.conversationId] });
  const session = results.find(item => item.frameId === 0)?.result;
  if (!session?.success) throw Object.assign(new Error(session?.code || 'SESSION_PREFLIGHT_FAILED'),
    { code: session?.code, commitState: 'NOT_SENT' });
  const response = await fetch(serverUrl + '/api/sync-cookies', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ provider: 'openai', account_id: payload.accountId, email: session.email,
      cookies: session.accessToken, auto_refresh: true, model_snapshot: payload.modelSnapshot }),
  });
  const ack = await response.json().catch(() => ({}));
  // Patch 2B: Strict comparison ack.success !== true (thay vì !ack.success)
  if (!response.ok || ack.success !== true || ack.account_id !== payload.accountId || ack.dispatch_allowed !== true)
    throw Object.assign(new Error(ack.reason || 'REFRESH_NOT_ACKNOWLEDGED'), { commitState: 'NOT_SENT' });
  const sameToken = payload.accessToken === session.accessToken;
  const prepared = { ...payload, accessToken: session.accessToken, expectedEmail: session.email,
    parentMessageId: session.parentMessageId, chatToken: sameToken ? payload.chatToken : null,
    proofToken: sameToken ? payload.proofToken : null, sessionRefreshVerified: true };
  // Patch G1/2A: Giữ userMessageId do runner gắn; không tạo ID mới khi refresh token
  // (userMessageId phải được gắn vào payload trước khi gọi hàm này, từ receipt đã lưu)
  delete prepared.reasoning_effort;
  delete prepared.reasoningEffort;
  if (payload.modelSnapshot.reasoningEffort != null) prepared.reasoningEffort = payload.modelSnapshot.reasoningEffort;
  return prepared;
}

/**
 * Cài one-shot dispatch gate vào Isolated World của tab để chặn bắt POST /backend-api/conversation.
 * Gate xác minh snapshot bất biến, identity, cursor và session ngay trước khi POST thực sự ra mạng.
 * Gate KHÔNG âm thầm rewrite parent_message_id — nếu cursor đổi, trả về CURSOR_CHANGED_BEFORE_SEND.
 * 
 * Lưu ý bảo mật: Gate hoạt động trong Extension Isolated World, không thể ngăn module cùng world thay đổi slot/fetch.
 * Gate là guard nội bộ, không phải sandbox chống mã độc bên ngoài.
 * 
 * Hàm được tiêm trực tiếp qua chrome.scripting.executeScript — không import module ngoài.
 * 
 * @function installPinnedDispatchGate
 * @param {Object} args - Payload đã chuẩn bị (từ refreshPinnedSession).
 * @param {string} taskId - ID tác vụ duy nhất (dùng để nhận dạng gate khi gỡ).
 * @returns {{ success: boolean, code?: string }}
 */
export function installPinnedDispatchGate(args, taskId) {
  const slot = '__agentsBridgeDispatchGate_v1';
  const existing = globalThis[slot];
  if (existing) return { success: false, code: 'TAB_DISPATCH_BUSY' };

  // Patch G1/2A: Đóng băng args ngay khi gate được cài để ngăn mutation từ bên ngoài
  args = Object.freeze({
    expectedEmail: String(args?.expectedEmail || '').trim().toLowerCase(),
    conversationId: args?.conversationId,
    accessToken: args?.accessToken,
    parentMessageId: args?.parentMessageId,
    userMessageId: args?.userMessageId,
    modelSnapshot: Object.freeze({ ...args?.modelSnapshot }),
  });

  if (!args.expectedEmail || !args.accessToken || !args.userMessageId || !args.conversationId)
    return { success: false, code: 'DISPATCH_IDENTITY_REQUIRED' };

  const original = globalThis.fetch;
  // Patch G1/2A: Ghi nhận actualParentId và responseStatus để trả về khi gỡ gate
  const gate = { taskId, consumed: false, started: false, original,
    actualParentId: null, userMessageId: args.userMessageId, responseStatus: null };

  // Patch G1/2A: fail() trả SEND_UNKNOWN nếu gate.started đã true (POST đã ra mạng)
  const fail = code => { throw Object.assign(new Error(code), { code,
    commitState: gate.started ? 'SEND_UNKNOWN' : 'NOT_SENT' }); };

  const guarded = async (input, init) => {
    const request = new Request(input instanceof Request ? input : new URL(input, location.href), init);
    const url = new URL(request.url);
    if (url.origin !== 'https://chatgpt.com' || url.pathname !== '/backend-api/conversation' || request.method !== 'POST')
      return original.call(globalThis, input, init);
    if (gate.consumed) return fail('DUPLICATE_PROMPT_BLOCKED');
    gate.consumed = true;
    if (location.origin !== 'https://chatgpt.com') return fail('TAB_ORIGIN_CHANGED');
    const body = await request.clone().json().catch(() => null);
    if (!body || body.conversation_id !== args.conversationId || body.model !== args.modelSnapshot.wireSlug)
      return fail('DISPATCH_SNAPSHOT_MISMATCH');

    // Patch G1/2A: Xác minh userMessageId khớp trong body messages
    if (!Array.isArray(body.messages) || body.messages.length !== 1 ||
        body.messages[0]?.id !== args.userMessageId || body.messages[0]?.author?.role !== 'user')
      return fail('MESSAGE_ID_MISMATCH');

    const sessionResponse = await original.call(globalThis, '/api/auth/session', {
      credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!sessionResponse.ok) return fail('SESSION_REFRESH_REQUIRED');
    const session = await sessionResponse.json();
    if (String(session.user?.email || '').trim().toLowerCase() !== args.expectedEmail.trim().toLowerCase())
      return fail('MISMATCH_ACCOUNT');
    // A different token invalidates the server refresh ACK and Sentinel hints. Fail before POST.
    if (session.accessToken !== args.accessToken) return fail('SESSION_CHANGED_BEFORE_SEND');
    const ctxResponse = await original.call(globalThis,
      '/backend-api/conversation/' + encodeURIComponent(args.conversationId), {
        credentials: 'include', cache: 'no-store', headers: { Authorization: 'Bearer ' + session.accessToken },
        signal: AbortSignal.timeout(10000) });
    if (!ctxResponse.ok) return fail('PIN_ACCESS_UNVERIFIED');
    const ctx = await ctxResponse.json();
    if ((ctx.conversation_id && ctx.conversation_id !== args.conversationId) ||
        typeof ctx.current_node !== 'string' || !ctx.mapping?.[ctx.current_node]) return fail('PARENT_UNVERIFIED');
    if (ctx.mapping[ctx.current_node].message?.status === 'in_progress') return fail('THREAD_IN_PROGRESS');
    // Patch 2B: Xác minh parent terminal trước khi POST
    if (ctx.mapping[ctx.current_node].message?.status !== 'finished_successfully')
      return fail('PARENT_TERMINAL_UNVERIFIED');

    // Patch G1/2A: KHÔNG âm thầm rewrite parent nếu cursor đổi — fail thay vì âm thầm patch
    // Executor đã dựng body với parentMessageId từ readPinnedGptSession; nếu cursor đổi sau đó thì HALT.
    if (body.parent_message_id !== ctx.current_node) return fail('CURSOR_CHANGED_BEFORE_SEND');
    // Ghi nhận actualParentId để trả về evidence khi gỡ gate (không dùng để rewrite body)
    gate.actualParentId = ctx.current_node;

    const effort = args.modelSnapshot.reasoningEffort;
    if (effort == null) {
      delete body.reasoning_effort;
      delete body.reasoning;
      if (body.model_parameters) delete body.model_parameters.reasoning_effort;
    } else if (body.reasoning_effort !== effort) return fail('EFFORT_ADAPTER_MISMATCH');

    const headers = new Headers(request.headers);
    headers.set('Authorization', 'Bearer ' + session.accessToken);
    headers.delete('Content-Length');
    request.signal.throwIfAborted();

    // Patch G1/2A: gate.started được set SAU khi finalRequest đã được tạo thành công, trước khi call fetch thật
    if (location.origin !== 'https://chatgpt.com') return fail('TAB_ORIGIN_CHANGED');
    const finalRequest = new Request(request, { body: JSON.stringify(body), headers, redirect: 'error' });
    gate.started = true;
    try {
      const response = await original.call(globalThis, finalRequest);
      gate.responseStatus = response.status;
      return response;
    } catch (error) {
      throw Object.assign(new Error(String(error.message || error)), { code: 'SEND_UNKNOWN', commitState: 'SEND_UNKNOWN' });
    }
  };
  gate.guarded = guarded;
  globalThis[slot] = gate;
  globalThis.fetch = guarded;
  return { success: true };
}

/**
 * Gỡ dispatch gate và trả về evidence đầy đủ về tác vụ đã thực thi.
 * 
 * @function removePinnedDispatchGate
 * @param {string} taskId - ID tác vụ để nhận dạng gate đúng.
 * @returns {{ success: boolean, started: boolean|null, consumed: boolean|null, actualParentId: string|null, userMessageId: string|null, responseStatus: number|null }}
 */
export function removePinnedDispatchGate(taskId) {
  const slot = '__agentsBridgeDispatchGate_v1';
  const gate = globalThis[slot];
  if (!gate || gate.taskId !== taskId) return { success: false, started: null };
  if (globalThis.fetch === gate.guarded) globalThis.fetch = gate.original;
  delete globalThis[slot];
  // Patch G1/2A: Trả về evidence đầy đủ để runner có thể xác minh dispatch
  return {
    success: true,
    started: gate.started,
    consumed: gate.consumed,
    actualParentId: gate.actualParentId,
    userMessageId: gate.userMessageId,
    responseStatus: gate.responseStatus,
  };
}
