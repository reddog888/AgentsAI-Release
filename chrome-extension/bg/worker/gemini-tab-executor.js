/**
 * @module GeminiTabExecutor
 * @description In-Tab Scripting Executor chuyên biệt cho Google Gemini Web (`https://gemini.google.com/*`).
 * Thực thi trực tiếp yêu cầu bên trong tab Chrome thật của người dùng thông qua same-origin `fetch`
 * để sử dụng TLS, HTTP/2 và phiên đăng nhập gốc của trình duyệt, tránh hoàn toàn lỗi tách cookie Node.js.
 */

import { getActiveServerUrl, serverReadyPromise } from '../server-discovery.js';

/**
 * Hàm thực thi tự chứa (self-contained) chạy trong Isolated World của tab `https://gemini.google.com/*`.
 * Tuyệt đối không tham chiếu biến hoặc import bên ngoài để đảm bảo serialize an toàn qua `chrome.scripting.executeScript`.
 *
 * @param {Object} args - Tham số thực thi tác vụ Gemini Web từ Background Worker.
 * @returns {Promise<Object>} Kết quả phản hồi, con trỏ phiên 16-hex và model quan sát được.
 */
export async function inTabGeminiExecutor(args) {
  const fail = (code, error, commitState = 'NOT_SENT', extra) => ({
    success: false, code, error, commitState, ...extra,
  });
  try {
    if (!args || typeof args !== 'object') {
      return fail('INVALID_ARGS', 'INVALID_ARGS');
    }

    if (location.hostname !== 'gemini.google.com') {
      return fail('GEMINI_TAB_NOT_READY', 'Tab Gemini chưa đăng nhập hoặc đang ở trang xác minh: ' + location.href);
    }

    const rawPrefix = typeof args.userPrefix === 'string' ? args.userPrefix.trim() : '';
    const userPrefix = /^\/u\/\d+$/.test(rawPrefix) ? rawPrefix : '';
    const pathMatch = location.pathname.match(/^(\/u\/\d+)(?:\/|$)/);
    const currentTabPrefix = pathMatch ? pathMatch[1] : '';
    if (userPrefix && currentTabPrefix !== userPrefix) {
      return fail('MISMATCH_ACCOUNT', `Tab Gemini đang ở profile "${currentTabPrefix || '/app'}", không khớp với tài khoản ghim "${userPrefix}".`);
    }

    const DEFAULT_BARD_BL = 'boq_assistant-bard-web-server_20241001.00_p0';
    let atToken = '';
    let bl = '';
    let fSid = '';

    const extractBardBootstrap = (text) => {
      const src = String(text || '');
      if (!src.includes('SNlM0e')) return null;
      const m = src.match(/"SNlM0e":"([^"]+)"/);
      if (!m) return null;
      return {
        atToken: m[1],
        bl: src.match(/"cfb2h":"([^"]+)"/)?.[1] || DEFAULT_BARD_BL,
        fSid: src.match(/"FdrFJe":"([^"]+)"/)?.[1] || '',
      };
    };

    for (const script of document.scripts) {
      const tokens = extractBardBootstrap(script.textContent);
      if (tokens) {
        ({ atToken, bl, fSid } = tokens);
        break;
      }
    }

    if (!atToken) {
      try {
        const appRes = await fetch(`${userPrefix}/app`, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        });
        if (appRes.url && !appRes.url.startsWith('https://gemini.google.com')) {
          return fail('GEMINI_TAB_NOT_READY', 'Tab Gemini chuyển hướng khi nạp phiên: ' + appRes.url);
        }
        const html = await appRes.text();
        const tokens = extractBardBootstrap(html);
        if (tokens) {
          ({ atToken, bl, fSid } = tokens);
        }
      } catch (fetchErr) {
        return fail('GEMINI_AUTH_EXPIRED', 'Không thể tải trang Gemini để lấy SNlM0e: ' + String(fetchErr?.message || fetchErr));
      }
    }

    if (!atToken) {
      return fail('GEMINI_AUTH_EXPIRED', 'Không tìm thấy SNlM0e trên tab Gemini. Hãy đăng nhập lại trên Chrome.');
    }

    const extractTextFromParts = (obj) => {
      if (typeof obj === 'string') return obj;
      if (Array.isArray(obj)) return obj.map(extractTextFromParts).join('');
      if (obj && typeof obj === 'object' && typeof obj.text === 'string') return obj.text;
      return '';
    };

    const lastRegexMatch = (str, regex) => {
      if (!str) return null;
      regex.lastIndex = 0;
      let last = null;
      let m;
      while ((m = regex.exec(str)) !== null) last = m;
      return last;
    };

    const R_HEX_RE = /^(r_[0-9a-f]{16})(?:-\d{1,4})?$/i;
    const RC_HEX_RE = /^(rc_[0-9a-f]{16})(?:-\d{1,4})?$/i;
    const R_JSON_RE = /"(r_[0-9a-f]{16})(?:-\d{1,4})?"/gi;
    const RC_JSON_RE = /"(rc_[0-9a-f]{16})(?:-\d{1,4})?"/gi;
    const sanitizeCursorId = (val, prefix) => {
      if (typeof val !== 'string') return '';
      const trimmed = val.trim();
      const hexMatch = trimmed.match(prefix === 'rc' ? RC_HEX_RE : R_HEX_RE);
      if (hexMatch) return hexMatch[1].toLowerCase();
      return '';
    };

    const sanitizeCursorPair = (responseId, choiceId) => {
      const cleanR = sanitizeCursorId(responseId, 'r');
      const cleanRc = sanitizeCursorId(choiceId, 'rc');
      if (!cleanR || !cleanRc) return { responseId: '', choiceId: '' };
      return { responseId: cleanR, choiceId: cleanRc };
    };

    const sanitizeConvId = (val) => {
      if (typeof val !== 'string') return '';
      const trimmed = val.trim().replace(/^c_/i, '');
      if (!trimmed) return '';
      if (/^[0-9a-f]{16}$/i.test(trimmed)) return `c_${trimmed.toLowerCase()}`;
      return `c_${trimmed}`;
    };

    const isDeepThinkPlaceholder = (rawText, answerText = '') => {
      const raw = String(rawText || '');
      const ans = String(answerText || '');
      return raw.includes('agency-placeholder-task-id') ||
        raw.includes('googleusercontent.com/agentic_processing_chip/') ||
        ans.includes('googleusercontent.com/agentic_processing_chip/');
    };

    const parseDeepThinkTurnFromRpc = (rpcBody) => {
      for (const line of String(rpcBody || '').split('\n')) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('[[')) continue;
        try {
          const parsed = JSON.parse(trimmed);
          const innerStr = parsed?.[0]?.[2];
          if (typeof innerStr !== 'string') continue;
          const inner = JSON.parse(innerStr);
          const turn = inner?.[0]?.[0];
          if (!Array.isArray(turn)) continue;
          const choiceTuple = turn?.[3]?.[0]?.[0];
          const text = extractTextFromParts(choiceTuple?.[1]).trim();
          if (!text || isDeepThinkPlaceholder(innerStr, text)) continue;
          const responseId = typeof turn?.[0]?.[1] === 'string' ? turn[0][1] : '';
          const choiceId = typeof choiceTuple?.[0] === 'string' ? choiceTuple[0] : '';
          const observedModel = typeof turn?.[27] === 'string' ? turn[27].trim() : '';
          return { completed: true, answer: text, responseId, choiceId, observedModel };
        } catch { }
      }
      return { completed: false };
    };

    const thinkingLevel = (() => {
      const effort = args.reasoningEffort ?? null;
      if (effort == null || effort === 'none' || effort === 'low') return 1;
      if (effort === 'medium') return 2;
      if (['high', 'xhigh', 'max'].includes(effort)) return 3;
      return 1;
    })();

    const route = args.modelRoute || null;
    const requestUuid = crypto.randomUUID().toUpperCase();
    const modelUuid = crypto.randomUUID().toUpperCase();
    const modelHeaders = {
      'x-goog-ext-525005358-jspb': JSON.stringify([requestUuid, 1]),
      'x-goog-ext-73010989-jspb': '[0]',
      'x-goog-ext-73010990-jspb': '[0,0,0]',
      ...(route && !route.auto ? {
        'x-goog-ext-525001261-jspb': JSON.stringify([
          1, null, null, null, route.hexId, null, null, 0, [4, 5, 6, 8],
          null, null, 1, null, null, route.mode, thinkingLevel, modelUuid,
        ]),
      } : {}),
    };

    const normalizedConvId = sanitizeConvId(args.conversationId || '');
    const initialPair = sanitizeCursorPair(args.parentMessageId || '', args.choiceId || '');
    const contextArray = [
      normalizedConvId,
      initialPair.responseId || '',
      initialPair.choiceId || '',
    ];

    const inner = Array(97).fill(null);
    inner[0] = [String(args.prompt || ''), 0, null, null, null, null, 0];
    inner[1] = ['vi'];
    inner[2] = contextArray;
    inner[6] = [1];
    inner[7] = 0;
    inner[8] = [];
    inner[9] = [];
    inner[10] = 1;
    inner[11] = 0;
    inner[59] = requestUuid;
    if (route && !route.auto) inner[79] = route.mode;
    inner[80] = thinkingLevel;
    inner[91] = 0;
    inner[96] = thinkingLevel >= 2 ? 1 : 0;

    const bodyParams = new URLSearchParams();
    bodyParams.append('f.req', JSON.stringify([null, JSON.stringify(inner)]));
    bodyParams.append('at', atToken);
    const postBody = bodyParams.toString();

    const postQuery = new URLSearchParams({
      bl: bl || DEFAULT_BARD_BL,
      ...(fSid ? { 'f.sid': fSid } : {}),
      hl: 'vi',
      _reqid: String(Math.floor(Math.random() * 900000) + 100000),
      rt: 'c',
    });
    const postUrl = `${userPrefix}/_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate?${postQuery.toString()}`;

    const chatRes = await fetch(postUrl, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'X-Same-Domain': '1',
        ...modelHeaders,
      },
      body: postBody,
      signal: AbortSignal.timeout(85000),
    });

    const responseText = await chatRes.text();

    if (!chatRes.ok) {
      if (chatRes.status === 401 || chatRes.status === 403) {
        return fail('GEMINI_AUTH_EXPIRED', `Gemini Web từ chối xác thực (HTTP ${chatRes.status}). Hãy tải lại tab Gemini và đồng bộ lại.`);
      }
      if (chatRes.status === 400 && responseText.includes('BardErrorInfo') &&
        normalizedConvId && (initialPair.responseId || initialPair.choiceId)) {
        return fail('GEMINI_CURSOR_REJECTED', 'Gemini Web từ chối con trỏ tin nhắn cũ (BardErrorInfo).', 'NOT_SENT', { conversation_id: normalizedConvId });
      }
      return fail('GEMINI_HTTP_ERROR', `Gemini Web trả về HTTP ${chatRes.status} (${chatRes.statusText})`, 'SEND_UNKNOWN');
    }

    let answer = '';
    let latestConvId = '';
    let latestResponseId = '';
    let latestChoiceId = '';
    let latestObservedModel = '';

    const lines = responseText.split('\n');
    const innerPayloads = [];
    for (const line of lines) {
      if (!line.startsWith('[') && !line.startsWith('[[')) continue;
      try {
        const parsed = JSON.parse(line);
        if (Array.isArray(parsed) && parsed[0] && typeof parsed[0][2] === 'string') {
          innerPayloads.push(parsed[0][2]);
          const parsedInner = JSON.parse(parsed[0][2]);
          if (parsedInner) {
            if (parsedInner[1] && Array.isArray(parsedInner[1])) {
              if (parsedInner[1][0]) latestConvId = parsedInner[1][0];
              if (parsedInner[1][1]) latestResponseId = parsedInner[1][1];
            }
            if (parsedInner[4] && parsedInner[4][0]) {
              if (parsedInner[4][0][0]) latestChoiceId = parsedInner[4][0][0];
              const extracted = extractTextFromParts(parsedInner[4][0][1]);
              if (extracted) answer = extracted;
            }
            if (typeof parsedInner[42] === 'string' && parsedInner[42].trim()) {
              latestObservedModel = parsedInner[42].trim();
            }
          }
        }
      } catch { }
    }

    const innerText = innerPayloads.join('\n');
    if (!latestConvId) latestConvId = lastRegexMatch(innerText, /"(c_[a-zA-Z0-9_\-]+)"/g)?.[1] || '';
    if (!latestResponseId) latestResponseId = lastRegexMatch(innerText, /"(r_[a-zA-Z0-9_\-]+)"/g)?.[1] || '';
    if (!latestChoiceId) latestChoiceId = lastRegexMatch(innerText, /"(rc_[a-zA-Z0-9_\-]+)"/g)?.[1] || '';

    if (!answer) {
      const match = responseText.match(/\["rc_[^"]+",\s*\[+\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
      if (match) {
        try { answer = JSON.parse(`"${match[1]}"`); }
        catch { answer = match[1].replace(/\\n/g, '\n').replace(/\\"/g, '"'); }
      }
    }

    if (!answer) {
      const bardErrorMarker = ['type.googleapis.com', 'assistant.boq.bard.application.BardErrorInfo'].join('/');
      if (responseText.includes(bardErrorMarker)) {
        return fail(
          (initialPair.responseId || initialPair.choiceId) ? 'GEMINI_CURSOR_REJECTED' : 'GEMINI_PINNED_SESSION_REJECTED',
          'Gemini Web trả về BardErrorInfo từ chối yêu cầu trong tab.',
          'SENT',
          { conversation_id: normalizedConvId },
        );
      }
      return fail('EMPTY_RESPONSE', 'Không trích xuất được phản hồi từ Gemini Web trong tab.', 'SENT');
    }

    if (isDeepThinkPlaceholder(responseText, answer)) {
      const targetConvId = sanitizeConvId(latestConvId) || normalizedConvId;
      let polled = { completed: false };
      if (targetConvId) {
        const rpcQuery = new URLSearchParams({
          rpcids: 'hNvQHb',
          'source-path': `${userPrefix}/app/${targetConvId.replace(/^c_/, '')}`,
          bl: bl || DEFAULT_BARD_BL,
          ...(fSid ? { 'f.sid': fSid } : {}),
          hl: 'vi',
          rt: 'c',
        });
        const rpcUrl = `${userPrefix}/_/BardChatUi/data/batchexecute?${rpcQuery.toString()}`;
        const rpcBody = new URLSearchParams();
        rpcBody.append('f.req', JSON.stringify([[['hNvQHb', JSON.stringify([targetConvId, 5, null, 1, [1], [4], null, 1]), null, 'generic']]]));
        rpcBody.append('at', atToken);
        const rpcBodyStr = rpcBody.toString();

        for (let attempt = 0; attempt < 3; attempt++) {
          if (attempt > 0) await new Promise(r => setTimeout(r, 3000));
          else await new Promise(r => setTimeout(r, 400));
          try {
            const rpcRes = await fetch(rpcUrl, {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
                'X-Same-Domain': '1',
              },
              body: rpcBodyStr,
              signal: AbortSignal.timeout(10000),
            });
            if (!rpcRes.ok) continue;
            const parsed = parseDeepThinkTurnFromRpc(await rpcRes.text());
            if (parsed.completed) {
              polled = parsed;
              break;
            }
          } catch { }
        }
      }
      if (polled.completed && polled.answer) {
        answer = polled.answer;
        if (polled.responseId) latestResponseId = polled.responseId;
        if (polled.choiceId) latestChoiceId = polled.choiceId;
        if (polled.observedModel) latestObservedModel = polled.observedModel;
      } else {
        return fail(
          'GEMINI_DEEP_THINK_ASYNC_PENDING',
          'Gemini Web chỉ trả về giữ chỗ xử lý bất đồng bộ Deep Think. Hãy thử hạ mức suy luận xuống Low hoặc Medium.',
          'SENT',
          { conversation_id: targetConvId },
        );
      }
    }

    let pair = sanitizeCursorPair(latestResponseId, latestChoiceId);
    if (!pair.responseId) {
      const r = lastRegexMatch(innerText, R_JSON_RE)?.[1] || lastRegexMatch(responseText, R_JSON_RE)?.[1];
      const rc = lastRegexMatch(innerText, RC_JSON_RE)?.[1] || lastRegexMatch(responseText, RC_JSON_RE)?.[1];
      pair = sanitizeCursorPair(r, rc);
    }

    const nextConv = sanitizeConvId(latestConvId) || normalizedConvId;
    if (normalizedConvId && nextConv && nextConv !== normalizedConvId) {
      return fail(
        'GEMINI_THREAD_DIVERGED',
        `Gemini Web chuyển sang thread mới (${nextConv}) thay vì phiên đã ghim (${normalizedConvId}).`,
        'SENT',
      );
    }

    return {
      success: true,
      text: answer,
      model: args.model || route?.modelId || 'gemini-web',
      observed_model: latestObservedModel || '',
      conversation_id: nextConv,
      parent_message_id: pair.responseId,
      choice_id: pair.choiceId,
      commitState: 'COMPLETED',
    };
  } catch (err) {
    return fail(
      err?.name === 'TimeoutError' ? 'GEMINI_IN_TAB_TIMEOUT' : (err?.code || 'GEMINI_IN_TAB_ERROR'),
      String(err?.message || err || 'Lỗi thực thi trong tab Gemini'),
      'SEND_UNKNOWN',
    );
  }
}

/**
 * Tìm tab `gemini.google.com` đang mở khớp với `userPrefix` (trừ `/usage`),
 * hoặc tự mở tab nền mới và đợi trang tải hoàn tất (tối đa 12s).
 *
 * @param {string} [userPrefix='']
 * @returns {Promise<chrome.tabs.Tab>}
 */
export async function ensureGeminiTab(userPrefix = '') {
  const raw = String(userPrefix || '').trim();
  const prefix = /^\/u\/\d+$/.test(raw) ? raw : '';

  const tabs = await chrome.tabs.query({ url: 'https://gemini.google.com/*' });
  const matching = tabs.filter((tab) => {
    const url = tab?.url || '';
    if (!url || /\/usage(?:[/?#]|$)/i.test(url)) return false;
    if (prefix) return url.includes(`${prefix}/`) || url.endsWith(prefix);
    return !/\/u\/\d+(?:\/|$)/.test(new URL(url).pathname);
  });

  const readyTab = matching.find(t => t.status === 'complete') || matching[0];
  if (readyTab?.id) {
    return readyTab;
  }

  const targetUrl = `https://gemini.google.com${prefix}/app`;
  const created = await chrome.tabs.create({ url: targetUrl, active: false });
  if (!created?.id) {
    throw Object.assign(new Error('Không thể mở tab Google Gemini trên Chrome.'), { code: 'GEMINI_TAB_CREATE_FAILED' });
  }

  if (created.status === 'complete') {
    return created;
  }

  await new Promise((resolve, reject) => {
    let done = false;
    let onUpdated = null;
    let onRemoved = null;
    let timer = null;

    const cleanup = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (onUpdated) { chrome.tabs.onUpdated.removeListener(onUpdated); onUpdated = null; }
      if (onRemoved) { chrome.tabs.onRemoved.removeListener(onRemoved); onRemoved = null; }
    };

    onUpdated = (id, info) => {
      if (id === created.id && info.status === 'complete' && !done) {
        done = true;
        cleanup();
        resolve();
      }
    };
    onRemoved = (id) => {
      if (id === created.id && !done) {
        done = true;
        cleanup();
        reject(Object.assign(new Error('Tab Gemini vừa mở đã bị đóng trước khi tải xong.'), { code: 'GEMINI_TAB_CLOSED' }));
      }
    };
    timer = setTimeout(() => {
      if (!done) {
        done = true;
        cleanup();
        resolve();
      }
    }, 12000);

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });

  return created;
}

/**
 * Điều phối thực thi tác vụ Gemini Web bên trong tab Chrome và trả kết quả về Bridge Server.
 *
 * @param {string} taskId
 * @param {Object} payload
 * @param {string} [sourceServerUrl]
 * @returns {Promise<void>}
 */
export async function executeGeminiWebInTab(taskId, payload, sourceServerUrl) {
  await serverReadyPromise;
  const serverUrl = String(sourceServerUrl || getActiveServerUrl()).replace(/\/+$/, '');
  const accountId = payload?.accountId || '';
  const base = { task_id: taskId, provider: 'gemini', accountId };

  let completionBody;
  let injected = false;
  try {
    const tab = await ensureGeminiTab(payload?.userPrefix || '');
    injected = true;
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'ISOLATED',
      func: inTabGeminiExecutor,
      args: [payload],
    });
    const execResult = results?.[0]?.result;
    if (!execResult) {
      completionBody = {
        ...base,
        status: 'error',
        code: 'GEMINI_IN_TAB_EMPTY_RESULT',
        error: 'Không nhận được kết quả từ script thực thi trên tab Gemini.',
        commitState: 'SEND_UNKNOWN',
      };
    } else if (!execResult.success || execResult.error) {
      completionBody = { ...base, status: 'error', ...execResult };
    } else {
      completionBody = { ...base, status: 'completed', ...execResult };
    }
  } catch (err) {
    completionBody = {
      ...base,
      status: 'error',
      code: err?.code || 'GEMINI_TAB_EXECUTION_ERROR',
      error: String(err?.message || err || 'Lỗi khi chạy Bridge Gemini In-Tab.'),
      commitState: err?.commitState || (injected ? 'SEND_UNKNOWN' : 'NOT_SENT'),
    };
  }

  const ackRes = await fetch(`${serverUrl}/api/bridge/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(completionBody),
    signal: AbortSignal.timeout(10000),
  });
  if (!ackRes.ok) {
    console.warn(`[GeminiTabExecutor] Bridge complete ACK failed for ${taskId}: HTTP ${ackRes.status}`);
  }
}
