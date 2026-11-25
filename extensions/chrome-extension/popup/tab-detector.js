/**
 * Agents AI Popup — Tab Detector & Auth Info Extractor
 */

export const PROVIDERS = {
  'gemini.google.com': {
    id: 'gemini',
    name: 'Google Gemini',
    domain: 'google.com',
    filter: ['__Secure-1PSID', '__Secure-1PSIDTS', '__Secure-1PSIDCC', 'SID', 'HSID', 'SSID', 'APISID', 'SAPISID'],
    hasAuth: (list) => list.some((c) => c.name === '__Secure-1PSID'),
  },
  'chatgpt.com': { id: 'openai', name: 'OpenAI ChatGPT', domain: 'chatgpt.com' },
  'chat.openai.com': { id: 'openai', name: 'OpenAI ChatGPT', domain: 'openai.com' },
  'claude.ai': {
    id: 'claude',
    name: 'Anthropic Claude',
    domain: 'claude.ai',
    filter: ['sessionKey'],
    hasAuth: (list) => list.some((c) => c.name === 'sessionKey'),
  },
};

/**
 * Phát hiện tab hiện tại và thông tin cấu hình
 */
export async function detectCurrentTab() {
  const [[tab], store] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    chrome.storage.local.get(['autoSync', 'serverUrl', 'discoveredServerUrl']),
  ]);

  const serverUrl = (store.serverUrl || store.discoveredServerUrl || 'http://127.0.0.1:8787').replace(/\/+$/, '');
  const autoSync = store.autoSync !== false;

  const host = tab?.url ? new URL(tab.url).hostname.toLowerCase() : '';
  const cfg = PROVIDERS[host] || null;

  let detectedUserPrefix = '';
  if (tab?.url && host.includes('google.com')) {
    const match = tab.url.match(/\/u\/\d+/);
    if (match) detectedUserPrefix = match[0];
  }

  // Tự động nhận diện Conversation ID từ URL cho cả 3 Web AI (OpenAI ChatGPT, Anthropic Claude, Google Gemini)
  const detectedConversationId = cfg ? extractConversationId(cfg.id, tab?.url) : null;

  return {
    tab,
    host,
    cfg,
    detectedUserPrefix,
    detectedConversationId,
    serverUrl,
    autoSync,
  };
}

function matchConversationFromUrl(url, hostPredicate, pattern) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    if (!hostPredicate(parsed.hostname.toLowerCase())) return null;
    return parsed.pathname.match(pattern)?.[1] || null;
  } catch {
    return null;
  }
}

/**
 * Trích xuất Conversation ID của ChatGPT từ URL tab
 * Hỗ trợ cả chat thường (/c/xxx) và Projects (/g/p-xxx/c/xxx hoặc /project/xxx/c/xxx)
 */
const isChatGptHost = (h) => h === 'chatgpt.com' || h.endsWith('.chatgpt.com') || h === 'chat.openai.com';

export function extractChatGptConversationId(url) {
  const fromPath = matchConversationFromUrl(
    url,
    isChatGptHost,
    /\/c\/([a-zA-Z0-9_-]{8,})(?:[/?#]|$)/,
  );
  if (fromPath) return fromPath;
  try {
    const parsed = new URL(url);
    if (!isChatGptHost(parsed.hostname.toLowerCase())) return null;
    const queryC = parsed.searchParams.get('c');
    return queryC && /^[a-zA-Z0-9_-]{8,}$/.test(queryC) ? queryC : null;
  } catch {
    return null;
  }
}

/**
 * Trích xuất Conversation ID của Claude Web từ URL tab
 * Hỗ trợ /chat/<uuid> và Projects (/project/<project_id>/chat/<uuid>)
 */
export function extractClaudeConversationId(url) {
  return matchConversationFromUrl(
    url,
    (h) => h === 'claude.ai' || h.endsWith('.claude.ai'),
    /\/chat\/([a-zA-Z0-9_-]{8,})(?:[/?#]|$)/,
  );
}

/**
 * Trích xuất Conversation ID của Google Gemini Web từ URL tab
 * Hỗ trợ /app/<id>, /u/N/app/<id>, /app/canvas/<id>, và /u/N/app/canvas/<id>
 */
export function extractGeminiConversationId(url) {
  return matchConversationFromUrl(
    url,
    (h) => h === 'gemini.google.com' || h.endsWith('.gemini.google.com'),
    /\/(?:u\/\d+\/)?app\/(?:canvas\/)?([a-zA-Z0-9_-]{8,})(?:[/?#]|$)/,
  );
}

/**
 * Bộ trích xuất thống nhất cho cả 3 Web AI
 */
export function extractConversationId(provider, url) {
  if (provider === 'openai') return extractChatGptConversationId(url);
  if (provider === 'claude') return extractClaudeConversationId(url);
  if (provider === 'gemini') return extractGeminiConversationId(url);
  return null;
}

/**
 * Read an existing Gemini cursor from the current page without clicking,
 * sending a prompt, or invoking a generation endpoint. Ambiguous evidence is
 * rejected so the backend can fail closed instead of guessing a branch.
 */
export async function extractGeminiCursorFromTab(tabId, expectedConversationId) {
  if (!Number.isInteger(tabId) || !expectedConversationId) return null;

  const scan = async (world, inspectRuntimeState) => chrome.scripting.executeScript({
    target: { tabId },
    world,
    args: [expectedConversationId, inspectRuntimeState],
    func: (expectedId, inspectRuntime) => {
      try {
        const parsed = new URL(location.href);
        const match = parsed.pathname.match(/\/(?:u\/\d+\/)?app\/(?:canvas\/)?([a-zA-Z0-9_-]{8,})(?:[/?#]|$)/);
        if (parsed.hostname !== 'gemini.google.com' || !match) return null;

        const normalizedTabId = match[1].replace(/^c_/, '');
        const normalizedExpectedId = String(expectedId || '').replace(/^c_/, '');
        if (normalizedTabId !== normalizedExpectedId) return null;

        const sanitizeId = (val, prefix) => {
          if (typeof val !== 'string') return '';
          const trimmed = val.trim();
          const hexMatch = trimmed.match(new RegExp(`^(${prefix}_[0-9a-fA-F]{16})(?:-\\d{1,4})?$`));
          if (hexMatch) return hexMatch[1].toLowerCase();
          const generalMatch = trimmed.match(new RegExp(`^(${prefix}_[a-zA-Z0-9_]{6,64})(?:-\\d{1,4})?$`));
          if (generalMatch && !generalMatch[1].endsWith('_container')) return generalMatch[1];
          return '';
        };

        let responseId = '';
        let choiceId = '';

        // 1. Quét theo từng turn phản hồi (model-response) từ dưới lên trên để đảm bảo cùng 1 turn
        const turnSelectors = [
          'model-response',
          '[data-test-id*="model-response"]',
          '[class*="model-response"]',
          '.response-container',
        ].join(',');
        const turnElements = Array.from(document.querySelectorAll(turnSelectors));
        for (let i = turnElements.length - 1; i >= 0; i--) {
          const turnEl = turnElements[i];
          const text = turnEl.outerHTML || '';
          const rMatches = [...text.matchAll(/(?<![A-Za-z0-9_])(r_[0-9a-fA-F]{16})(?:-\d{1,4})?(?![0-9a-fA-F])/g)];
          const rcMatches = [...text.matchAll(/(?<![A-Za-z0-9_])(rc_[0-9a-fA-F]{16})(?:-\d{1,4})?(?![0-9a-fA-F])/g)];
          if (rMatches.length && rcMatches.length) {
            const cleanR = sanitizeId(rMatches[rMatches.length - 1][1], 'r');
            const cleanRc = sanitizeId(rcMatches[rcMatches.length - 1][1], 'rc');
            if (cleanR && cleanRc) {
              return { responseId: cleanR, choiceId: cleanRc, source: 'turn_dom' };
            }
          }
        }

        // 2. Quét qua thuộc tính của các phần tử DOM gần đây
        const candidateElements = Array.from(document.querySelectorAll('[data-response-id], [data-choice-id], [id*="rc_"], [id*="r_"]')).slice(-30).reverse();
        for (const element of candidateElements) {
          let r = '';
          let rc = '';
          for (const attr of element.attributes || []) {
            const val = String(attr.value || '').trim();
            const rm = val.match(/(?<![A-Za-z0-9_])(r_[0-9a-fA-F]{16})(?:-\d{1,4})?(?![0-9a-fA-F])/);
            if (rm) r = sanitizeId(rm[1], 'r');
            const rcm = val.match(/(?<![A-Za-z0-9_])(rc_[0-9a-fA-F]{16})(?:-\d{1,4})?(?![0-9a-fA-F])/);
            if (rcm) rc = sanitizeId(rcm[1], 'rc');
          }
          if (r && rc) {
            return { responseId: r, choiceId: rc, source: 'dom_attribute' };
          }
        }

        // Bootstrap fallback is accepted only with the exact conversation ID
        // and explicit response/choice field names.
        for (const script of document.scripts) {
          const text = String(script.textContent || '');
          if (!text.includes(normalizedExpectedId)) continue;
          const responses = [...text.matchAll(/(?:responseId|response_id)["']?\s*[:=]\s*["'](r_[a-zA-Z0-9_-]{4,})["']/g)];
          const choices = [...text.matchAll(/(?:choiceId|choice_id)["']?\s*[:=]\s*["'](rc_[a-zA-Z0-9_-]{4,})["']/g)];
          if (responses.length && choices.length) {
            const cleanR = sanitizeId(responses[responses.length - 1][1], 'r');
            const cleanRc = sanitizeId(choices[choices.length - 1][1], 'rc');
            if (cleanR && cleanRc) {
              responseId = cleanR;
              choiceId = cleanRc;
              continue;
            }
          }

          // Gemini bootstrap data positional array
          const escapedId = normalizedExpectedId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const pairs = [...text.matchAll(new RegExp(
            `["']${escapedId}["'][\\s\\S]{0,8192}?["'](r_[a-zA-Z0-9_-]{4,})["'][\\s\\S]{0,8192}?["'](rc_[a-zA-Z0-9_-]{4,})["']`,
            'g'
          ))];
          if (pairs.length) {
            const cleanR = sanitizeId(pairs[pairs.length - 1][1], 'r');
            const cleanRc = sanitizeId(pairs[pairs.length - 1][2], 'rc');
            if (cleanR && cleanRc) {
              responseId = cleanR;
              choiceId = cleanRc;
            }
          }
        }

        // Gemini Angular runtime state scan
        if (inspectRuntime) {
          const selectors = [
            'model-response',
            'message-content',
            '[data-test-id*="response"]',
            '[class*="model-response"]',
            '[class*="response-container"]',
          ].join(',');
          const candidates = Array.from(document.querySelectorAll(selectors)).slice(-40).reverse();
          if (!candidates.length && document.body) candidates.push(document.body);

          const scanObjectGraph = (root) => {
            const seen = new WeakSet();
            const stack = [{ value: root, depth: 0 }];
            let visited = 0;
            let foundResponseId = '';
            let foundChoiceId = '';

            while (stack.length && visited < 12000 && (!foundResponseId || !foundChoiceId)) {
              const { value, depth } = stack.pop();
              if (typeof value === 'string') {
                const cleanR = sanitizeId(value, 'r');
                const cleanRc = sanitizeId(value, 'rc');
                if (cleanR) foundResponseId = cleanR;
                if (cleanRc) foundChoiceId = cleanRc;
                continue;
              }
              if (!value || (typeof value !== 'object' && typeof value !== 'function') ||
                  seen.has(value) || depth > 7) continue;
              seen.add(value);
              visited++;

              let keys = [];
              try { keys = Reflect.ownKeys(value).slice(0, 300); } catch { continue; }
              for (const key of keys) {
                if (typeof key === 'string' && [
                  'window', 'document', 'ownerDocument', 'parentNode', 'parentElement',
                  'nextSibling', 'previousSibling', 'host', 'defaultView',
                ].includes(key)) continue;
                try {
                  const descriptor = Object.getOwnPropertyDescriptor(value, key);
                  if (!descriptor || !Object.hasOwn(descriptor, 'value')) continue;
                  const child = descriptor.value;
                  if (typeof child === 'string') {
                    const cleanR = sanitizeId(child, 'r');
                    const cleanRc = sanitizeId(child, 'rc');
                    if (cleanR) foundResponseId = cleanR;
                    if (cleanRc) foundChoiceId = cleanRc;
                  } else if (child && (typeof child === 'object' || typeof child === 'function')) {
                    stack.push({ value: child, depth: depth + 1 });
                  }
                } catch {}
              }
            }
            return foundResponseId && foundChoiceId
              ? { responseId: foundResponseId, choiceId: foundChoiceId, source: 'component_runtime' }
              : null;
          };

          for (const candidate of candidates) {
            const runtimeCursor = scanObjectGraph(candidate);
            if (runtimeCursor) return runtimeCursor;
          }
        }

        return responseId && choiceId
          ? { responseId, choiceId, source: 'bootstrap_state' }
          : null;
      } catch {
        return null;
      }
    },
  });

  let results = await scan('ISOLATED', false);
  let cursor = results?.[0]?.result;
  if (!cursor) {
    results = await scan('MAIN', true);
    cursor = results?.[0]?.result;
  }
  if (!cursor) return null;
  const cleanR = (cursor.responseId || '').replace(/-\d{1,4}$/, '');
  const cleanRc = (cursor.choiceId || '').replace(/-\d{1,4}$/, '');
  if (!/^r_[a-zA-Z0-9_-]{4,}$/.test(cleanR) || !/^rc_[a-zA-Z0-9_-]{4,}$/.test(cleanRc)) return null;
  return { ...cursor, responseId: cleanR, choiceId: cleanRc };
}

/**
 * Tự động đọc email tài khoản Google đang đăng nhập trên tab Gemini Web hiện tại.
 * Chỉ đọc thụ động trên DOM, không click hay tác động trạng thái trang.
 *
 * @param {number} tabId
 * @returns {Promise<string>}
 */
export async function extractGeminiEmailFromTab(tabId) {
  if (!Number.isInteger(tabId)) return '';
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'ISOLATED',
      func: () => {
        try {
          const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
          const primarySelectors = [
            'a[href*="SignOutOptions"][aria-label*="@"]',
            'a[aria-label*="Google"][aria-label*="@"]',
            'button[aria-label*="Google"][aria-label*="@"]',
            'a[aria-label*="Tài khoản"][aria-label*="@"]',
            'button[aria-label*="Tài khoản"][aria-label*="@"]',
          ].join(', ');
          for (const el of document.querySelectorAll(primarySelectors)) {
            const label = el.getAttribute('aria-label') || el.textContent || '';
            const match = label.match(emailRegex);
            if (match) return match[0].trim().toLowerCase();
          }
          for (const el of document.querySelectorAll('[data-email]')) {
            const raw = el.getAttribute('data-email') || '';
            const match = raw.match(emailRegex);
            if (match) return match[0].trim().toLowerCase();
          }
          for (const el of document.querySelectorAll('a[aria-label*="@"], button[aria-label*="@"]')) {
            const label = el.getAttribute('aria-label') || '';
            const match = label.match(emailRegex);
            if (match) return match[0].trim().toLowerCase();
          }
          return '';
        } catch {
          return '';
        }
      },
    });
    return results?.[0]?.result || '';
  } catch {
    return '';
  }
}

/**
 * Trích xuất thông tin phiên xác thực cho Provider
 */
export async function extractAuthInfo(providerCfg, tabId = null) {
  if (!providerCfg) return null;
  const cookies = await chrome.cookies.getAll({ domain: providerCfg.domain });
  let matched = providerCfg.filter ? cookies.filter((c) => providerCfg.filter.includes(c.name)) : cookies;

  // Riêng OpenAI: Lấy thêm cookies domain openai.com nếu thiếu
  if (providerCfg.id === 'openai') {
    try {
      const extraCookies = await chrome.cookies.getAll({ domain: 'openai.com' });
      const map = new Map();
      for (const c of [...cookies, ...extraCookies]) map.set(c.name, c);
      matched = Array.from(map.values());
    } catch (e) {}
  }

  if (!matched.length && (!providerCfg.hasAuth || !providerCfg.hasAuth(matched))) {
    return null;
  }

  // Ghép Cookie Chunking NextAuth (.0 + .1) nếu có
  const chunk0 = matched.find((c) => c.name === '__Secure-next-auth.session-token.0');
  const chunk1 = matched.find((c) => c.name === '__Secure-next-auth.session-token.1');
  let cookieString = matched.map((c) => `${c.name}=${c.value}`).join('; ');

  if (chunk0 && chunk1 && !matched.some((c) => c.name === '__Secure-next-auth.session-token')) {
    const mergedToken = `${chunk0.value}${chunk1.value}`;
    cookieString = `__Secure-next-auth.session-token=${mergedToken}; ${cookieString}`;
  }

  let accessToken = '';
  let email = '';
  let planName = '';
  let detectedTier = '';

  // Riêng OpenAI ChatGPT Web: Tự động trích xuất Access Token JWT & Plan info từ /api/auth/session
  if (providerCfg.id === 'openai') {
    try {
      const sessionRes = await fetch('https://chatgpt.com/api/auth/session', {
        signal: AbortSignal.timeout(3000),
        credentials: 'include',
      });
      if (sessionRes.ok) {
        const sessionData = await sessionRes.json();
        if (sessionData && sessionData.accessToken) {
          accessToken = sessionData.accessToken;
          email = sessionData.user?.email || '';
          planName = sessionData.account?.planType ? `ChatGPT ${sessionData.account.planType.toUpperCase()}` : 'ChatGPT Free';
          detectedTier = ['plus', 'pro', 'team', 'enterprise'].includes(sessionData.account?.planType?.toLowerCase()) ? 'pro' : 'free';
        }
      }
    } catch (e) {
      // Fallback dùng cookie string nếu endpoint session bị block
    }
  } else if (providerCfg.id === 'gemini' && Number.isInteger(tabId)) {
    email = await extractGeminiEmailFromTab(tabId).catch(() => '');
  }

  return {
    cookies: accessToken || cookieString,
    rawCookies: cookieString,
    accessToken,
    email,
    planName,
    detectedTier,
  };
}
