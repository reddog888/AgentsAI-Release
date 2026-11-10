/**
 * @module TabExecutor
 * @description In-Tab Scripting Executor chuyên biệt, được inject vào Isolated World của tab `https://chatgpt.com/*`
 * để trực tiếp tương tác với backend API của ChatGPT Web (/backend-api/conversation) và đọc luồng SSE phản hồi.
 * 
 * ĐẶC TÍNH KIẾN TRÚC:
 * - Tự đóng gói (Self-Contained): Không import module ngoài khi chạy trong context webpage.
 * - Khóa cứng Model & Reasoning 3 Vòng (Zero Model Mismatch).
 * - Dung hòa Cursor cây hội thoại (Tree Cursor Reconciliation Guard) chống phân nhánh.
 * - Phân định 4 trạng thái commit (commitState: NOT_SENT, SEND_UNKNOWN, SENT, COMPLETED).
 * 
 * Patch E1: telemetry/reqBody phản ánh parent thực gửi (từ Web cursor, không từ DB stale).
 * Patch E4: SSE parser tuân thủ chuẩn WHATWG (CR/CRLF/LF, multiline data, EOF fragment guard).
 * Patch E5: Execution deadline 15 phút bao phủ toàn bộ; Sentinel fail-closed; Content-Type check.
 * Patch E6/1B: Reconcile cursor chỉ chấp nhận node finished_successfully có trong mapping.
 * Patch 1A: userMessageId bắt buộc do runner sinh/lưu trước inject; commitState: SENT khi user node accepted.
 * Patch 1E: Hậu kiểm lineage (userNode → assistantNode) trước COMPLETED.
 */

/**
 * Hàm thực thi cốt lõi chạy trực tiếp trong ngữ cảnh tab ChatGPT Web.
 * Không import module ngoài — self-contained hoàn toàn.
 * 
 * @async
 * @function inTabChatGptExecutor
 * @param {Object} args - Tham số thực thi tác vụ từ Background Worker.
 * @param {string} args.expectedEmail - Email tài khoản ChatGPT bắt buộc phải khớp 100%.
 * @param {string} args.accessToken - Access token đã xác minh từ refreshPinnedSession.
 * @param {string} [args.chatToken] - Sentinel Chat Requirements Token.
 * @param {string} [args.proofToken] - Sentinel Proof of Work Token.
 * @param {string} args.conversationId - ID phiên hội thoại đã ghim.
 * @param {string} args.parentMessageId - ID node cha (cursor) đã xác minh từ readPinnedGptSession.
 * @param {string} args.userMessageId - ID tin nhắn user — do runner sinh bền vững trước inject.
 * @param {string} args.prompt - Nội dung câu lệnh / ngữ cảnh gửi đến ChatGPT.
 * @param {string} args.model - Wire slug của mô hình cần gọi (ví dụ: 'gpt-6.1-sol-wm').
 * @param {Object} args.modelSnapshot - Snapshot cấu hình mô hình từ Model Engine (đã freeze bởi gate).
 * @param {boolean} [args.sessionRefreshVerified] - Đã xác minh phiên làm mới thành công trước khi dispatch.
 * @param {string} [args.attachmentMode] - Chế độ đính kèm tệp ('text' hoặc 'native').
 * @param {Array<Object>} [args.files] - Danh sách tệp đính kèm.
 * @returns {Promise<Object>} Kết quả thực thi bao gồm trạng thái, nội dung phản hồi, cursor mới, model và telemetry.
 */
export async function inTabChatGptExecutor(args) {
  let conversationPostStarted = false;
  // Patch 1A: Theo dõi trạng thái accepted (user node đã được server ghi nhận)
  let conversationAccepted = false;
  let dispatchMessageId = '';
  const signalCleanups = [];
  const evidence = {};

  // Fallback giữ cả timeout riêng và execution deadline.
  const mergeSignals = (signal1, signal2) => {
    const signals = [...new Set([signal1, signal2].filter(Boolean))];
    if (signals.length === 1) return signals[0];

    if (typeof AbortSignal.any === 'function')
      return AbortSignal.any(signals);

    const controller = new AbortController();
    const handlers = [];

    const cleanup = () => {
      for (const [signal, listener] of handlers)
        signal.removeEventListener('abort', listener);
      handlers.length = 0;
    };

    for (const signal of signals) {
      if (signal.aborted) {
        controller.abort(signal.reason);
        cleanup();
        return controller.signal;
      }

      const listener = () => {
        controller.abort(signal.reason);
        cleanup();
      };
      handlers.push([signal, listener]);
      signal.addEventListener('abort', listener, { once: true });
    }

    signalCleanups.push(cleanup);
    return controller.signal;
  };

  // Dùng cho các return lỗi sau POST; không làm mất evidence đã quan sát.
  const failAfterSend = result => ({
    ...result,
    telemetry: { ...evidence, ...result.telemetry },
  });

  // Patch E5: Execution deadline 15 phút bao phủ toàn bộ quá trình (stream + verify)
  const executionAbort = new AbortController();
  const executionTimer = setTimeout(() => executionAbort.abort(new Error('EXECUTION_DEADLINE')), 15 * 60000);

  try {
    // Patch 1A: Validate args object trước tiên
    if (!args || typeof args !== 'object')
      return { success: false, code: 'INVALID_ARGS', error: 'INVALID_ARGS', commitState: 'NOT_SENT' };

    // Patch 1A: userMessageId bắt buộc do runner sinh/lưu trước — không được tự tạo trong executor
    dispatchMessageId = args.userMessageId || '';
    if (!/^[a-zA-Z0-9_-]{8,160}$/.test(dispatchMessageId) &&
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(dispatchMessageId))
      return { success: false, code: 'MESSAGE_ID_REQUIRED', error: 'MESSAGE_ID_REQUIRED', commitState: 'NOT_SENT' };

    evidence.user_message_id = dispatchMessageId;
    evidence.conversation_id_sent = args.conversationId || null;

    // AUTO_BACKGROUND_REFRESH_GUARD: Kiểm tra tính sẵn sàng trước khi thực thi
    const pinnedSnapshot = Object.freeze({ ...args.modelSnapshot });
    const requiredEmail = typeof args.expectedEmail === 'string' ? args.expectedEmail.trim().toLowerCase() : '';
    if (!args.sessionRefreshVerified || !requiredEmail || !args.accessToken ||
        !args.conversationId || !args.parentMessageId || location.origin !== 'https://chatgpt.com')
      return { success: false, error: 'SESSION_PREFLIGHT_REQUIRED', commitState: 'NOT_SENT' };
    if (args.attachmentMode === 'native' && args.files?.length)
      return { success: false, error: 'NATIVE_ATTACHMENTS_UNVERIFIED', commitState: 'NOT_SENT' };

    let reconciledParentId = null;
    let cursorReconciled = false;
    const nativeFetch = globalThis.fetch.bind(globalThis);

    /**
     * Interceptor bọc fetch gốc nhằm chặn bắt và khóa cứng payload của /backend-api/conversation.
     * Patch E5: Áp dụng executionAbort signal cho mọi fetch call.
     */
    const fetch = async (input, options = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      const method = String(options.method || (typeof input === 'object' && input.method) || 'GET').toUpperCase();
      if (url.origin === location.origin && url.pathname === '/backend-api/conversation' && method === 'POST') {
        if (conversationPostStarted) throw new Error('PROMPT_RETRY_FORBIDDEN');
        const body = JSON.parse(options.body);

        // Kiểm tra tính hợp lệ của cursor (cho phép khớp ban đầu hoặc khớp qua reconcile đã xác minh)
        const isParentValid = (!args.parentMessageId && body.parent_message_id) ||
          body.parent_message_id === args.parentMessageId ||
          (reconciledParentId && body.parent_message_id === reconciledParentId);

        if (body.conversation_id !== args.conversationId || !isParentValid ||
            body.model !== pinnedSnapshot.wireSlug ||
            (body.reasoning_effort ?? null) !== pinnedSnapshot.reasoningEffort)
          throw new Error('PIN_OR_MODEL_PAYLOAD_MISMATCH');

        // Patch 1A: Xác minh userMessageId trong body (phải khớp với dispatchMessageId của runner)
        if (body.messages?.[0]?.id !== dispatchMessageId)
          throw new Error('USER_MESSAGE_ID_MISMATCH');

        const fresh = await nativeFetch('/api/auth/session', {
          credentials: 'include',
          cache: 'no-store',
          redirect: 'error',
          signal: mergeSignals(
            AbortSignal.timeout(10000),
            executionAbort.signal
          ),
        });
        if (!fresh.ok) throw new Error('SESSION_CHANGED_BEFORE_SEND');
        const session = await fresh.json();
        if (String(session.user?.email || '').trim().toLowerCase() !== requiredEmail ||
            session.accessToken !== args.accessToken ||
            new Headers(options.headers).get('Authorization') !== 'Bearer ' + args.accessToken)
          throw new Error('SESSION_CHANGED_BEFORE_SEND');

        executionAbort.signal.throwIfAborted();
        conversationPostStarted = true;
      }

      // Patch E5: Gộp executionAbort signal vào mọi fetch call
      const mergedSignal = mergeSignals(options.signal, executionAbort.signal);

      const response = await nativeFetch(input, { ...options, signal: mergedSignal, redirect: 'error' });
      if (url.origin === location.origin && url.pathname === '/api/auth/session' && response.ok) {
        const session = await response.clone().json();
        if (String(session.user?.email || '').trim().toLowerCase() !== requiredEmail ||
            session.accessToken !== args.accessToken) throw new Error('SESSION_CHANGED');
      }
      return response;
    };

    // Kiểm tra tính toàn vẹn của Snapshot mô hình trước khi gửi bất kỳ lệnh nào
    const snapshot = args.modelSnapshot;
    const rejectSnapshot = message => ({ success: false,
      error: '[MODEL_CONFIG_CHANGED] ' + message, commitState: 'NOT_SENT' });
    if (!snapshot || snapshot.provider !== 'openai' ||
        typeof snapshot.modelId !== 'string' || !snapshot.modelId ||
        typeof snapshot.wireSlug !== 'string' || !snapshot.wireSlug ||
        typeof snapshot.effortText !== 'string' || !snapshot.effortText ||
        !Number.isInteger(snapshot.reasoningStep) || snapshot.reasoningStep < 1 || snapshot.reasoningStep > 6)
      return rejectSnapshot('Payload thiếu snapshot hợp lệ.');
    const effortOrder = ['none', 'low', 'medium', 'high', 'xhigh', 'max'];
    const supportedEfforts = typeof snapshot.capabilityKey === 'string'
      ? snapshot.capabilityKey.split(',').filter(value => effortOrder.includes(value))
      : [];
    const intendedEffort = effortOrder[snapshot.reasoningStep - 1];
    const expectedEffort = supportedEfforts.includes(intendedEffort)
      ? intendedEffort
      : ([...supportedEfforts].reverse().find(value => effortOrder.indexOf(value) <= snapshot.reasoningStep - 1) || supportedEfforts[0] || null);
    if (snapshot.reasoningEffort !== expectedEffort)
      return rejectSnapshot('reasoningStep không khớp reasoningEffort.');
    if (args.model !== snapshot.wireSlug)
      return rejectSnapshot('model không khớp snapshot.wireSlug.');
    for (const field of ['reasoningEffort', 'reasoning_effort']) {
      if (args[field] !== undefined && args[field] !== snapshot.reasoningEffort)
        return rejectSnapshot(field + ' không khớp snapshot.');
    }

    // 1. Access Token đã được cung cấp từ refreshPinnedSession (preflight đã xác minh)
    const accessToken = args.accessToken;

    // 2. Lấy Sentinel Token
    let chatToken = args.chatToken || null;
    let proofToken = args.proofToken || null;

    if (!chatToken) {
      try {
        const reqRes = await fetch('/backend-api/sentinel/chat-requirements', {
          method: 'POST',
          headers: {
            'Authorization': 'Bearer ' + accessToken,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({}),
        });
        // Patch E5: Sentinel fail-closed — không nuốt lỗi
        if (!reqRes.ok) return { success: false, code: 'SENTINEL_PREFLIGHT_FAILED',
          error: 'SENTINEL_PREFLIGHT_FAILED HTTP ' + reqRes.status, commitState: 'NOT_SENT' };
        const reqData = await reqRes.json();
        chatToken = reqData?.token;
      } catch (e) {
        return { success: false, code: 'SENTINEL_PREFLIGHT_FAILED',
          error: String(e.message), commitState: 'NOT_SENT' };
      }
      // Patch E5: Sentinel token bắt buộc (fail-closed)
      if (!chatToken) return { success: false, code: 'SENTINEL_REQUIRED',
        error: 'SENTINEL_REQUIRED', commitState: 'NOT_SENT' };
    }

    const conversationId = args.conversationId;
    const prompt = args.prompt || '';
    const model = snapshot.wireSlug;
    // Patch 1A: Dùng userMessageId từ runner (không tự sinh)
    const messageId = dispatchMessageId;

    // 3. Khóa cứng dòng Tuyến Tính (Fail-Closed Zero Branching & Tree Cursor Reconciliation)
    // Patch E6/1B: Chỉ chấp nhận node có trong mapping VÀ đã finished_successfully
    let parentId = '';
    if (conversationId) {
      let fetchSuccess = false;
      const maxWaitAttempts = 6; // Thử tối đa 6 lần x 1.5s = 9s nếu node đang in_progress

      for (let attempt = 1; attempt <= maxWaitAttempts; attempt++) {
        try {
          const detailRes = await fetch(`/backend-api/conversation/${conversationId}`, {
            credentials: 'include',
            headers: {
              'Authorization': 'Bearer ' + accessToken,
              'Accept': 'application/json'
            }
          });

          if (!detailRes.ok) {
            return {
              success: false,
              commitState: 'NOT_SENT',
              error: `[Bridge HALT] Không thể đọc cấu trúc phiên từ Web (HTTP ${detailRes.status}). Phanh dừng để chống phân nhánh!`
            };
          }

          const detailData = await detailRes.json();
          // Patch E1: conversationId cross-check
          if (detailData.conversation_id && detailData.conversation_id !== conversationId) {
            return { success: false, commitState: 'NOT_SENT', error: 'PIN_MISMATCH' };
          }

          if (detailData?.current_node) {
            const webCurrentNode = detailData.current_node;
            const nodeStatus = detailData?.mapping?.[webCurrentNode]?.message?.status;

            if (nodeStatus === 'in_progress') {
              console.warn(`[Bridge Zero Branching] Lượt trước đang in_progress (thử lại ${attempt}/${maxWaitAttempts})...`);
              if (attempt < maxWaitAttempts) {
                await new Promise(r => setTimeout(r, 1500));
                continue;
              } else {
                return {
                  success: false,
                  commitState: 'NOT_SENT',
                  error: '[Bridge HALT] Lượt trước trên Web vẫn đang trong trạng thái xử lý (in_progress). Vui lòng chờ hoàn tất trên Web rồi gửi lại!'
                };
              }
            }

            // Patch E6/1B: Chỉ chấp nhận cursor node đã finished_successfully trong mapping
            const mapping = detailData?.mapping || {};
            const node = mapping[webCurrentNode];

            if (!node?.message || node.message.status !== 'finished_successfully') {
              return { success: false, commitState: 'NOT_SENT', code: 'PARENT_UNVERIFIED',
                error: 'PARENT_UNVERIFIED: current_node chưa finished_successfully' };
            }

            // Cursor policy: Luôn theo Web cursor (kể cả edit/branch có chủ ý)
            parentId = webCurrentNode;
            reconciledParentId = webCurrentNode;
            cursorReconciled = args.parentMessageId !== webCurrentNode;
            if (cursorReconciled) {
              console.log(`[Bridge Cursor Reconcile] Dung hòa parent_message_id: DB=${args.parentMessageId || 'none'} -> Web=${webCurrentNode}`);
            }

            fetchSuccess = true;
            console.log(`[Bridge Zero Branching] Đã khóa cứng parent_message_id vào current_node đã xác minh: ${parentId}`);
            break;
          }
        } catch (e) {
          return {
            success: false,
            commitState: 'NOT_SENT',
            error: `[Bridge HALT] Lỗi kết nối khi đọc current_node từ Web: ${e.message}. Đã phanh khẩn cấp!`
          };
        }
      }

      if (!fetchSuccess || !parentId) {
        return {
          success: false,
          commitState: 'NOT_SENT',
          error: '[Bridge HALT] Không tìm thấy current_node hợp lệ của phiên đã ghim. Đã phanh khẩn cấp để chống phân nhánh!'
        };
      }
    } else {
      // Không hỗ trợ tạo phiên mới — preflight bắt buộc conversationId
      return { success: false, commitState: 'NOT_SENT', code: 'PIN_REQUIRED',
        error: 'conversationId bắt buộc — không hỗ trợ tạo phiên mới trong executor.' };
    }

    // Đóng gói cấu trúc yêu cầu trò chuyện chuẩn theo ChatGPT Web
    const reqBody = {
      action: 'next',
      messages: [
        {
          id: messageId,
          author: { role: 'user' },
          content: {
            content_type: 'text',
            parts: [prompt]
          },
          metadata: {}
        }
      ],
      parent_message_id: parentId,
      conversation_id: conversationId,
      model: model,
      timezone_offset_min: -420,
      history_and_training_disabled: false,
      conversation_mode: { kind: 'primary_assistant' },
      force_paragen: false
    };

    if (snapshot.reasoningEffort !== null) {
      reqBody.reasoning_effort = snapshot.reasoningEffort;
    }

    const headers = {
      'Authorization': 'Bearer ' + accessToken,
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream'
    };
    if (chatToken) {
      headers['openai-sentinel-chat-requirements-token'] = chatToken;
    }
    if (proofToken) {
      headers['openai-sentinel-proof-token'] = proofToken;
    }

    // Gắn thêm oai-device-id nếu có trong cookie hoặc localStorage của tab
    try {
      const did = localStorage.getItem('oai-did') || (document.cookie.match(/oai-did=([^;]+)/)?.[1]);
      if (did) headers['oai-device-id'] = did.trim();
    } catch (e) { }

    Object.assign(evidence, {
      parent_message_id: parentId,
      original_parent_id: args.parentMessageId,
      reconciled_parent_id: parentId,
      cursor_reconciled: cursorReconciled,
      model_sent: reqBody.model,
      reasoning_effort_sent: reqBody.reasoning_effort ?? null,
    });

    // 4. Gửi conversation tới ChatGPT Web
    let convRes = await fetch('/backend-api/conversation', {
      method: 'POST',
      headers,
      body: JSON.stringify(reqBody)
    });

    evidence.response_status = convRes.status;

    // Kiểm tra phản hồi lỗi khi gửi conversation (trước khi đọc SSE stream)
    if (!convRes.ok) {
      let errText = '';
      try {
        errText = await convRes.clone().text();
      } catch (e) {
        errText = String(e.message || '');
      }

      const isCloudflare = document.querySelector('#challenge-running, iframe[src*="turnstile"], .cf-chl, [data-testid="cf-turnstile"]');
      if (isCloudflare) {
        return failAfterSend({
          success: false,
          commitState: 'NOT_SENT',
          error: 'ChatGPT đang yêu cầu xác minh trình duyệt (Cloudflare/Captcha). Vui lòng mở tab chatgpt.com và hoàn thành xác minh.'
        });
      }

      console.warn(`⚠️ [ChatGPT Web] Phản hồi lỗi (${convRes.status}) khi gửi vào conversation:`, errText);
      if (convRes.status === 404 || (convRes.status === 400 && errText.toLowerCase().includes('parent'))) {
        return failAfterSend({
          success: false,
          commitState: 'NOT_SENT',
          error: `[ChatGPT Web] Lỗi đồng bộ node (${convRes.status}) trong phiên chat hiện tại: ${errText.slice(0, 300)}. Đã phanh khẩn cấp để bảo toàn 1 phiên duy nhất, vui lòng F5 tab ChatGPT để đồng bộ.`
        });
      }
      if (convRes.status === 401 || convRes.status === 403) {
        return failAfterSend({
          success: false,
          commitState: 'NOT_SENT',
          error: `ChatGPT Web API từ chối xác thực (${convRes.status}): ${errText.slice(0, 300)}. Vui lòng mở tab chatgpt.com và F5 để làm mới phiên đăng nhập.`
        });
      }
      if (convRes.status === 429) {
        return failAfterSend({
          success: false,
          commitState: 'NOT_SENT',
          error: `ChatGPT Web báo lỗi quá tải hoặc chạm hạn mức 429: ${errText.slice(0, 300)}.`
        });
      }
      if (convRes.status >= 500) {
        return failAfterSend({
          success: false,
          commitState: 'SEND_UNKNOWN',
          error: `ChatGPT Web API gặp sự cố máy chủ nội bộ (HTTP ${convRes.status}): ${errText.slice(0, 300)}. Đã đánh dấu SEND_UNKNOWN để bảo toàn, không tự gửi lại prompt.`
        });
      }
      return failAfterSend({
        success: false,
        commitState: 'NOT_SENT',
        error: `ChatGPT Web API phản hồi lỗi (${convRes.status}): ${errText.slice(0, 300)}`
      });
    }

    // Patch E5: Kiểm tra Content-Type phải là text/event-stream
    if (!/^text\/event-stream(?:;|$)/i.test(convRes.headers.get('content-type') || ''))
      return failAfterSend({ success: false, code: 'UNEXPECTED_RESPONSE_TYPE', error: 'UNEXPECTED_RESPONSE_TYPE',
        commitState: 'SEND_UNKNOWN' });

    if (!convRes.body) {
      return failAfterSend({ success: false, commitState: 'SEND_UNKNOWN', error: 'Phản hồi từ ChatGPT Web trống' });
    }

    // 5. Đọc SSE stream — Patch E4: Parser tuân thủ chuẩn WHATWG SSE
    const reader = convRes.body.getReader();
    const decoder = new TextDecoder('utf-8');
    const encoder = new TextEncoder();

    let fullText = '';
    let returnedConversationId = conversationId;
    let returnedParentMessageId = '';
    let returnedModelSlug = '';
    let returnedReasoningEffort = null;
    let sseError = null;
    let isAssistantFinished = false;
    let assistantMessageId = null;

    // Parser state
    let line = '', lineBytes = 0, dataLines = [], eventBytes = 0;
    let skipLF = false, transportDone = false;
    const MAX_EVENT_BYTES = 1024 * 1024; // 1MB per event
    const MAX_TEXT_BYTES = 384 * 1024;   // 384KB text cap

    const consumeEvent = raw => {
      if (raw === '[DONE]') { transportDone = true; return; }
      // Malformed JSON: throw để dừng stream, không nuốt
      const event = JSON.parse(raw);
      if (event?.error) {
        sseError = typeof event.error === 'string' ? event.error : JSON.stringify(event.error);
        return;
      }
      if (event.conversation_id && event.conversation_id !== conversationId)
        throw new Error('CONVERSATION_MISMATCH');
      const msg = event.message;
      // Patch 1A: Xác nhận user node được server accept
      if (msg?.author?.role === 'user' && msg.id === messageId) conversationAccepted = true;
      if (msg?.author?.role !== 'assistant') return;
      if (typeof msg.id !== 'string' || !msg.id) throw new Error('ASSISTANT_ID_REQUIRED');
      // Hỗ trợ chuỗi assistant node tiếp nối (ví dụ: reasoning/thought node -> final answer node)
      assistantMessageId = returnedParentMessageId = msg.id;
      evidence.assistant_message_id = msg.id;
      const observedModel = msg.metadata?.model_slug || msg.model_slug;
      if (observedModel) {
        if (returnedModelSlug && returnedModelSlug !== observedModel) throw new Error('MODEL_CHANGED_IN_STREAM');
        returnedModelSlug = observedModel;
        evidence.model_observed = observedModel;
      }
      const effort = msg.metadata?.reasoning_effort;
      if (typeof effort === 'string') {
        if (returnedReasoningEffort !== null && returnedReasoningEffort !== effort) throw new Error('EFFORT_CHANGED_IN_STREAM');
        returnedReasoningEffort = effort;
        evidence.reasoning_effort_observed = effort;
      }
      const parts = msg.content?.parts;
      if (Array.isArray(parts) && parts.every(part => typeof part === 'string')) {
        const text = parts.join('\n');
        if (encoder.encode(text).length > MAX_TEXT_BYTES) throw new Error('RESULT_TOO_LARGE_RECONCILE_WEB');
        fullText = text; // Snapshot toàn phần, không delta
      }
      // Patch E4: terminal phải thuộc assistant cụ thể (không chỉ dựa vào [DONE] transport signal)
      isAssistantFinished = msg.status === 'finished_successfully' && msg.end_turn === true;
    };

    const consumeLine = value => {
      if (value === '') {
        if (dataLines.length) consumeEvent(dataLines.join('\n'));
        dataLines = [];
        eventBytes = 0;
        return;
      }

      // Đếm cả comment/field không được dùng, tránh bypass giới hạn.
      eventBytes += lineBytes + 1;
      if (eventBytes > MAX_EVENT_BYTES)
        throw new Error('SSE_EVENT_TOO_LARGE');

      if (value.startsWith(':')) return;

      const colon = value.indexOf(':');
      const field = colon < 0 ? value : value.slice(0, colon);
      let data = colon < 0 ? '' : value.slice(colon + 1);
      if (data.startsWith(' ')) data = data.slice(1);

      if (field === 'data') dataLines.push(data);
    };

    const feed = text => {
      for (const char of text) {
        // Không xử lý thêm dữ liệu sau terminal transport.
        if (transportDone) break;

        if (skipLF) {
          skipLF = false;
          if (char === '\n') continue;
        }

        if (char === '\r' || char === '\n') {
          consumeLine(line);
          line = '';
          lineBytes = 0;
          skipLF = char === '\r';
          continue;
        }

        // for...of duyệt code point; tính byte UTF-8 mà không encode cả buffer.
        const point = char.codePointAt(0);
        const charBytes = point <= 0x7f ? 1
          : point <= 0x7ff ? 2
          : point <= 0xffff ? 3 : 4;

        if (lineBytes + charBytes > MAX_EVENT_BYTES)
          throw new Error('SSE_LINE_TOO_LARGE');

        if (eventBytes + lineBytes + charBytes + 1 > MAX_EVENT_BYTES)
          throw new Error('SSE_EVENT_TOO_LARGE');

        lineBytes += charBytes;
        line += char;
      }
    };

    try {
      while (!transportDone) {
        const { done, value } = await reader.read();
        if (done) {
          // Flush remaining bytes
          feed(decoder.decode());
          break;
        }
        feed(decoder.decode(value, { stream: true }));
      }
      // Patch E4: Event không có blank-line delimiter ở EOF là incomplete — không commit
      if (line || dataLines.length) throw new Error('SSE_TRUNCATED_EVENT');
    } finally {
      try { await reader.cancel(); } catch { /* bảo toàn kết quả/lỗi gốc */ }
      reader.releaseLock();
    }

    if (sseError) {
      return failAfterSend({ success: false, commitState: 'SEND_UNKNOWN', error: `[ChatGPT SSE Error] ${sseError}` });
    }

    if (!fullText || !isAssistantFinished) {
      return failAfterSend({
        success: false,
        commitState: 'SEND_UNKNOWN',
        error: `[ChatGPT SSE Incomplete] Luồng phản hồi bị ngắt quãng hoặc thiếu tín hiệu hoàn tất terminal (text: ${Boolean(fullText)}, finished: ${isAssistantFinished}).`
      });
    }

    // HẬU KIỂM KHÓA CỨNG PHIÊN (POST-EXECUTION GUARD)
    if (conversationId && returnedConversationId && returnedConversationId !== conversationId) {
      return failAfterSend({
        success: false,
        commitState: 'SEND_UNKNOWN',
        error: `[Bridge PHANH KHẨN CẤP] OpenAI backend trả về phiên mới (${returnedConversationId}) khác với phiên bị khóa (${conversationId}). Đã phanh khẩn cấp để bảo toàn 1 phiên duy nhất, hủy bỏ kết quả!`
      });
    }

    if (returnedModelSlug && ![snapshot.wireSlug, snapshot.modelId].includes(returnedModelSlug)) {
      return failAfterSend({ success: false, commitState: 'SENT',
        error: '[MODEL_EXECUTION_MISMATCH] Prompt đã gửi; model trả về ' + returnedModelSlug +
          ' khác model chốt ' + snapshot.wireSlug + '. Không tự gửi lại.' });
    }
    if (returnedReasoningEffort !== null && returnedReasoningEffort !== snapshot.reasoningEffort) {
      return failAfterSend({ success: false, commitState: 'SENT',
        error: '[MODEL_EXECUTION_MISMATCH] Prompt đã gửi; reasoning trả về không khớp snapshot. Không tự gửi lại.' });
    }

    // Patch 1E: Hậu kiểm lineage — xác minh quan hệ userNode → assistantNode trong mapping
    if (!assistantMessageId || !isAssistantFinished)
      throw new Error('ASSISTANT_TERMINAL_UNVERIFIED');

    const finalRes = await fetch('/backend-api/conversation/' + encodeURIComponent(conversationId), {
      credentials: 'include', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + accessToken }, signal: AbortSignal.timeout(10000),
    });
    if (!finalRes.ok) throw new Error('FINAL_CURSOR_UNVERIFIED');
    const final = await finalRes.json();
    if (final.conversation_id && final.conversation_id !== conversationId) throw new Error('CONVERSATION_MISMATCH');

    const userNode = final.mapping?.[messageId];
    const assistantNode = final.mapping?.[assistantMessageId];
    if (userNode?.message?.author?.role !== 'user' || userNode.message.id !== messageId)
      throw new Error('USER_NODE_UNVERIFIED');

    // Đánh dấu user node đã được server xác nhận
    conversationAccepted = true;
    evidence.verified_user_node = messageId;

    // Prompt phải được gắn vào đúng parent thực gửi.
    if (userNode.parent !== parentId)
      throw new Error('USER_PARENT_LINEAGE_MISMATCH');

    // Kiểm tra lineage: duyệt từ assistantNode ngược lên đến messageId
    const seen = new Set();
    let ancestor = assistantMessageId;
    while (ancestor && ancestor !== messageId) {
      if (seen.has(ancestor) || seen.size >= 4096) throw new Error('NODE_LINEAGE_INVALID');
      seen.add(ancestor);
      ancestor = final.mapping?.[ancestor]?.parent;
    }
    if (ancestor !== messageId ||
        assistantNode?.message?.author?.role !== 'assistant' ||
        assistantNode.message.id !== assistantMessageId ||
        assistantNode.message.status !== 'finished_successfully' ||
        assistantNode.message.end_turn !== true)
      throw new Error('ASSISTANT_LINEAGE_UNVERIFIED');

    const isConfirmed = Boolean(returnedModelSlug) && (
      returnedModelSlug === reqBody.model ||
      (returnedModelSlug.startsWith(reqBody.model) && /^(-\d{4}-\d{2}-\d{2}|-\d{8})?$/.test(returnedModelSlug.slice(reqBody.model.length)))
    );
    const isReasoningConfirmed = returnedReasoningEffort != null && (
      reqBody.reasoning_effort == null || returnedReasoningEffort === reqBody.reasoning_effort
    );

    return {
      success: true,
      commitState: 'COMPLETED',
      text: fullText,
      conversationId: returnedConversationId,
      parentMessageId: returnedParentMessageId,
      model: returnedModelSlug || null,
      telemetry: {
        model_config: snapshot,
        model_sent: reqBody.model,
        reasoning_effort_sent: reqBody.reasoning_effort ?? null,
        model_observed: returnedModelSlug || null,
        model_confirmed: isConfirmed,
        reasoning_confirmed: isReasoningConfirmed,
        worker_files_received: Array.isArray(args.files) ? args.files.length : 0,
        upload_stages: [],
        user_message_id: messageId,
        conversation_id_sent: conversationId,
        conversation_id_returned: returnedConversationId,
        parent_message_id: parentId, // Patch E1: parentId thực gửi (từ Web cursor)
        assistant_message_id: assistantMessageId,
        cursor_reconciled: cursorReconciled,
        original_parent_id: args.parentMessageId || null,
        reconciled_parent_id: parentId,
        verified_user_node: messageId, // Patch 1E: đã xác minh
      }
    };
  } catch (err) {
    return {
      success: false,
      error: err.message,
      code: err.code || (conversationAccepted ? 'SENT' : conversationPostStarted ? 'SEND_UNKNOWN' : 'EXECUTOR_FAILED'),
      // Patch 1A: SENT khi user node đã được server accept
      commitState: conversationAccepted ? 'SENT' : conversationPostStarted ? 'SEND_UNKNOWN' : 'NOT_SENT',
      telemetry: { ...evidence },
    };
  } finally {
    for (const cleanup of signalCleanups) cleanup();
    // Patch E5: Luôn clear execution deadline timer
    clearTimeout(executionTimer);
    executionAbort.abort();
  }
}
