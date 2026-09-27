/**
 * Background Service Worker — Voxen Streamlined & Ultra-Light
 * Tinh gọn tối đa: Dò server song song $O(1)$, Cooldown 5m, Deduplication, Clean Idle Sleep.
 */

const CANDIDATES = ['http://127.0.0.1:8787', 'http://localhost:8787'];
const COOLDOWN_MS = 300000; // 5 phút

const SPECS = {
  gemini: {
    domain: 'google.com',
    trigger: '__Secure-1PSIDTS',
    filter: ['__Secure-1PSID', '__Secure-1PSIDTS', '__Secure-1PSIDCC', 'SID', 'HSID', 'SSID', 'APISID', 'SAPISID']
  },
  openai: { domain: 'chatgpt.com', trigger: 'session-token' },
  claude: { domain: 'claude.ai', trigger: 'sessionKey' }
};

// 1. Trạng thái RAM đồng bộ O(1)
let isAutoSyncEnabled = true;
let activeServerUrl = null;
const lastSyncTimes = { gemini: 0, openai: 0, claude: 0 };
const lastFingerprints = { gemini: '', openai: '', claude: '' };

// 2. Dò tìm Server 1 lần duy nhất (Parallel Probe)
async function initServerUrl() {
  const store = await chrome.storage.local.get(['serverUrl', 'autoSync', 'discoveredServerUrl']);
  if (typeof store.autoSync === 'boolean') isAutoSyncEnabled = store.autoSync;
  if (store.serverUrl) return (activeServerUrl = store.serverUrl.replace(/\/+$/, ''));
  if (store.discoveredServerUrl) return (activeServerUrl = store.discoveredServerUrl);

  try {
    const probe = (base) => fetch(`${base}/health`, { signal: AbortSignal.timeout(1000) })
      .then(r => r.ok ? base : Promise.reject());
    const fastest = await Promise.any(CANDIDATES.map(probe));
    chrome.storage.local.set({ discoveredServerUrl: fastest });
    return (activeServerUrl = fastest);
  } catch {
    return (activeServerUrl = CANDIDATES[0]);
  }
}

const serverReadyPromise = initServerUrl();

// 3. Đồng bộ cờ cấu hình khi người dùng thay đổi
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    if (changes.autoSync !== undefined) isAutoSyncEnabled = changes.autoSync.newValue;
    if (changes.serverUrl !== undefined) activeServerUrl = (changes.serverUrl.newValue || '').replace(/\/+$/, '') || CANDIDATES[0];
  }
});

/**
 * @function syncProviderCookies
 * @description [INTENTIONAL ARCHITECTURE] Cơ chế giữ phiên xác thực (Session) "Bất tử" chạy ngầm 100%.
 * Khác với luồng quét Quota phải mở Tab, luồng này là giao tiếp HTTP thuần túy dưới nền (Background Network).
 * Nó KHÔNG CẦN DOM, không cần giao diện, tiết kiệm tối đa CPU/RAM.
 * 
 * Kiến trúc 2 lớp bảo vệ đan xen:
 * 1. Lớp Reactive (Phản ứng tức thời): Dựa vào `chrome.cookies.onChanged`. Bất cứ khi nào Google 
 *    tự xoay vòng token (vd: __Secure-1PSIDTS), tiện ích lập tức "chộp" lấy và gửi về server.
 * 2. Lớp Proactive (Bảo trì định kỳ): Dựa vào `chrome.alarms` rà soát mỗi 15 phút để đảm bảo không lọt lưới.
 * 
 * @param {string} provider - Mã nhà cung cấp AI (gemini, openai, claude).
 * @param {boolean} [force=false] - Bỏ qua cơ chế Cooldown (chống spam 5 phút) để buộc đồng bộ tức thì.
 */
async function syncProviderCookies(provider, force = false) {
  if (!isAutoSyncEnabled && !force) return;
  const spec = SPECS[provider];
  if (!spec) return;

  const now = Date.now();
  if (!force && now - (lastSyncTimes[provider] || 0) < COOLDOWN_MS) return;

  if (!activeServerUrl) await serverReadyPromise;

  try {
    const cookies = await chrome.cookies.getAll({ domain: spec.domain });
    let matched = spec.filter ? cookies.filter(c => spec.filter.includes(c.name)) : cookies;

    // Riêng OpenAI: Lấy thêm cookies openai.com nếu có
    if (provider === 'openai') {
      try {
        const extraCookies = await chrome.cookies.getAll({ domain: 'openai.com' });
        const map = new Map();
        for (const c of [...cookies, ...extraCookies]) map.set(c.name, c);
        matched = Array.from(map.values());
      } catch (e) { }
    }

    if (!matched.length) return;

    // Ghép Cookie Chunking NextAuth (.0 + .1) nếu có
    const chunk0 = matched.find(c => c.name === '__Secure-next-auth.session-token.0');
    const chunk1 = matched.find(c => c.name === '__Secure-next-auth.session-token.1');
    let cookieString = matched.map(c => `${c.name}=${c.value}`).join('; ');

    if (chunk0 && chunk1 && !matched.some(c => c.name === '__Secure-next-auth.session-token')) {
      const mergedToken = `${chunk0.value}${chunk1.value}`;
      cookieString = `__Secure-next-auth.session-token=${mergedToken}; ${cookieString}`;
    }

    let finalCredential = cookieString;
    let email = '';
    let planName = '';
    let detectedTier = '';

    // Riêng OpenAI ChatGPT Web: Thử trích xuất Access Token JWT & Plan info từ /api/auth/session
    if (provider === 'openai') {
      try {
        const sessionRes = await fetch('https://chatgpt.com/api/auth/session', {
          signal: AbortSignal.timeout(3000),
          credentials: 'include'
        });
        if (sessionRes.ok) {
          const sessionData = await sessionRes.json();
          if (sessionData && sessionData.accessToken) {
            finalCredential = sessionData.accessToken;
            email = sessionData.user?.email || '';
            planName = sessionData.account?.planType ? `ChatGPT ${sessionData.account.planType.toUpperCase()}` : 'ChatGPT Free';
            detectedTier = ['plus', 'pro', 'team', 'enterprise'].includes(sessionData.account?.planType?.toLowerCase()) ? 'pro' : 'free';
          }
        }
      } catch (e) { }
    }

    // Deduplication: Chỉ gửi qua mạng khi credential/cookie thực sự có dữ liệu mới
    if (!force && lastFingerprints[provider] === finalCredential) return;

    const payload = {
      provider,
      cookies: finalCredential,
    };
    if (email) payload.email = email;
    if (planName) payload.plan_name = planName;
    if (detectedTier) payload.detected_tier = detectedTier;

    // Gửi payload { provider, cookies, email, plan_name, detected_tier } không gán cứng account_id để server tự map vào Sticky Account đang chọn
    const res = await fetch(`${activeServerUrl}/api/sync-cookies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });

    if (res.ok) {
      lastSyncTimes[provider] = now;
      lastFingerprints[provider] = finalCredential;
    }
  } catch {
    // Lỗi mạng hoặc server tắt: bỏ qua im lặng để worker sleep sạch sẽ
  }
}

/**
 * @function syncGeminiQuota
 * @description [INTENTIONAL ARCHITECTURE] Cơ chế đồng bộ Live Quota tối ưu O(1) qua "Ghost Tab".
 * Thiết kế này cố ý CHỈ tập trung quét tài khoản đang sử dụng (Active Sticky Account) thay vì mở 
 * hàng loạt tab cho tất cả tài khoản, giúp ngăn chặn tràn RAM và tránh bị hệ thống Google đánh dấu là bot.
 * 
 * Luồng xử lý chống lỗi (Fail-safe logic):
 * 1. Nhận diện Session Index: Xác định mã phiên URL (vd: /u/1) của tài khoản đang kích hoạt.
 * 2. Xử lý Tab đang mở (Existing Tab): Nếu phát hiện người dùng đang xem trang Quota, HỆ THỐNG BẮT BUỘC RA LỆNH RELOAD.
 *    Đây không phải lỗi, mà là chủ ý để xóa cache hiển thị cũ của trình duyệt, ép Google nhả con số mới nhất.
 * 3. Xử lý Tab ẩn (Ghost Tab): Nếu không có tab mở sẵn, hệ thống mở ngầm 1 Ghost Tab (active: false). 
 *    Vòng đời của tab này cố tình chỉ kéo dài ~2 giây (đủ để cào DOM rồi tự hủy). Thao tác này giúp V8 Engine 
 *    giải phóng toàn bộ Memory Heap ngay lập tức, hoàn toàn vô hình và không gây lag máy.
 * 
 * @param {string|null} [userPrefixOverride] - Mã định danh phiên ép buộc (vd: '/u/0'). Nếu null, tự hỏi server.
 * @returns {Promise<Object>} Trạng thái hoàn thành của quá trình cào dữ liệu.
 */
let isScrapingQuota = false;
let lastGeminiUserPrefix = '';

async function syncGeminiQuota(userPrefixOverride) {
  if (isScrapingQuota) return { success: false, reason: 'already_running' };
  if (!activeServerUrl) await serverReadyPromise;

  const hasOverride = (userPrefixOverride !== undefined && userPrefixOverride !== null);
  let prefix = hasOverride ? userPrefixOverride : lastGeminiUserPrefix;

  // Chỉ khi không có override và cache prefix trống thì mới hỏi Server
  if (!hasOverride && !prefix && activeServerUrl) {
    try {
      const accRes = await fetch(`${activeServerUrl}/api/accounts`, { signal: AbortSignal.timeout(2000) });
      if (accRes.ok) {
        const accData = await accRes.json();
        const accounts = Array.isArray(accData) ? accData : (accData.accounts || []);
        const stickyGemini = accounts.find(a => a.provider === 'gemini' && (a.is_sticky || a.is_active_sticky))
          || accounts.find(a => a.provider === 'gemini');
        if (stickyGemini && stickyGemini.user_prefix) {
          prefix = stickyGemini.user_prefix;
        }
      }
    } catch (e) {
      // Fallback: giữ prefix hiện tại
    }
  }

  if (prefix) lastGeminiUserPrefix = prefix;

  isScrapingQuota = true;

  const targetUrl = `https://gemini.google.com${prefix}/usage`;
  const tabQueryUrl = `*://gemini.google.com${prefix}/usage*`;

  return new Promise((resolve) => {
    // 1. Kiểm tra xem có tab usage nào đúng session index đang mở sẵn không
    chrome.tabs.query({ url: tabQueryUrl }, (existingTabs) => {
      const existingTab = existingTabs && existingTabs[0];

      if (existingTab && existingTab.id) {
        // Có sẵn tab -> Bắt buộc TẢI LẠI (Reload) để nạp mới dữ liệu từ máy chủ Google trước khi quét
        chrome.tabs.reload(existingTab.id, {}, () => {
          scrapeTabAndSync(existingTab.id, false, prefix, resolve);
        });
      } else {
        // Mở Ghost Tab chạy ngầm đúng session (/u/X)
        chrome.tabs.create({ url: targetUrl, active: false }, (tab) => {
          if (!tab || !tab.id) {
            isScrapingQuota = false;
            return resolve({ success: false, reason: 'cannot_create_tab' });
          }
          scrapeTabAndSync(tab.id, true, prefix, resolve);
        });
      }
    });
  });
}

/**
 * @function scrapeTabAndSync
 * @description [INTENTIONAL ARCHITECTURE] Trình tiêm mã (Script Injector) cào dữ liệu trên SPA DOM.
 * Do giao diện Quota của Google là ứng dụng Single Page (Wiz Framework) không có API JSON công khai,
 * hàm này là giải pháp bắt buộc để "đọc trộm" con số trực tiếp từ giao diện màn hình.
 * 
 * Quá trình thực thi:
 * 1. Tiêm đoạn mã JavaScript cực nhẹ vào tab mục tiêu để xuyên qua lớp bảo vệ DOM.
 * 2. Dùng biểu thức chính quy (Regex) bóc tách chính xác % hạn mức và thời gian đếm ngược.
 * 3. Đóng gói dữ liệu kèm theo `user_prefix` và gửi về Cockpit Server để lập chỉ mục chính xác.
 * 4. Gọi dọn dẹp (đóng Ghost Tab) để trả lại RAM cho hệ điều hành.
 * 
 * @param {number} tabId - ID của tab mục tiêu (Ghost Tab hoặc Tab hiện hữu).
 * @param {boolean} shouldCloseAfter - Cờ quyết định sát thủ: Cố tình đặt TRUE với Ghost Tab để tự hủy sau 2 giây.
 * @param {string} prefix - Mã định danh phiên của Google (vd: '/u/2').
 * @param {Function} resolve - Hàm callback trả về của Promise cha.
 */
function scrapeTabAndSync(tabId, shouldCloseAfter, prefix, resolve) {
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    isScrapingQuota = false;
    if (shouldCloseAfter) {
      try {
        chrome.tabs.remove(tabId, () => {
          if (chrome.runtime.lastError) { /* ignore silently */ }
        });
      } catch { }
    }
  };

  // Timeout an toàn 12s tối đa
  const timeoutTimer = setTimeout(() => {
    cleanup();
    resolve({ success: false, reason: 'timeout' });
  }, 12000);

  // Đợi tab hoàn tất nạp và tiêm script kiểm tra DOM động
  const pollDom = () => {
    chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        return new Promise((res) => {
          const check = () => {
            const text = document.body ? document.body.innerText : '';
            const hasQuota = /(?:Đã sử dụng|Used)\s*(\d+)\s*%/i.test(text);
            return { text, hasQuota };
          };

          // Kiểm tra tức thì 0ms: Nếu DOM đã sẵn sàng thì trả về ngay lập tức không cần đợi
          const instant = check();
          if (instant.hasQuota) {
            return res(instant);
          }

          let attempts = 0;
          const interval = setInterval(() => {
            attempts++;
            const current = check();

            // Tìm thấy dữ liệu hoặc đã thử 15 lần (~5 giây)
            if (current.hasQuota || attempts >= 15) {
              clearInterval(interval);
              res(current);
            }
          }, 350);
        });
      }
    }, async (results) => {
      clearTimeout(timeoutTimer);
      cleanup();

      const res = results?.[0]?.result;
      const text = res?.text || '';

      if (!text) {
        return resolve({ success: false, reason: 'empty_dom' });
      }

      // Regex bóc tách số % và chuỗi reset
      const pctRegex = /(?:Đã sử dụng|Used)\s*(\d+)\s*%/gi;
      const pctMatches = [];
      let match;
      while ((match = pctRegex.exec(text)) !== null) {
        pctMatches.push(parseInt(match[1], 10));
      }

      // Regex tìm giờ reset
      const resetDailyRegex = /(?:Đặt lại lúc|Resets at)\s*([0-9]{1,2}:[0-9]{2}(?:\s*[AP]M)?)/i;
      const resetDailyMatch = resetDailyRegex.exec(text);
      const currentResetText = resetDailyMatch ? `Đặt lại lúc ${resetDailyMatch[1].trim()}` : null;

      // Regex tìm reset tuần
      const resetWeeklyRegex = /(?:Đặt lại vào|Resets on)\s*([0-9]{1,2}\s+thg\s+[0-9]{1,2}(?:\s+lúc\s+[0-9]{1,2}:[0-9]{2})?|[A-Za-z]+\s+[0-9]{1,2}(?:\s+at\s+[0-9]{1,2}:[0-9]{2})?)/i;
      const resetWeeklyMatch = resetWeeklyRegex.exec(text);
      const weeklyResetText = resetWeeklyMatch ? `Đặt lại vào ${resetWeeklyMatch[1].trim()}` : null;

      const currentPct = pctMatches[0] !== undefined ? pctMatches[0] : null;
      const weeklyPct = pctMatches[1] !== undefined ? pctMatches[1] : 0;

      // Nhận diện gói cước chính thức (Plan & Tier Detection) từ DOM Google
      let detectedTier = 'free';
      let planName = 'Gemini Free';

      const isUltra = /(?:Gemini\s+Ultra|Mô\s+hình\s+Ultra)/i.test(text);
      const isWorkspace = /(?:Workspace|Business|Enterprise|Doanh\s+nghiệp)/i.test(text);
      const isAdvanced = /(?:Gemini\s+Advanced|Google\s+One\s+AI\s+Premium|Advanced\s+models|Mô\s+hình\s+cao\s+cấp|Gói\s+Pro)/i.test(text);

      if (isUltra) {
        detectedTier = 'ultra';
        planName = 'Gemini Ultra';
      } else if (isWorkspace) {
        detectedTier = 'enterprise';
        planName = 'Gemini Workspace';
      } else if (isAdvanced || (weeklyResetText && pctMatches.length >= 2)) {
        detectedTier = 'pro';
        planName = 'Gemini Advanced';
      } else {
        detectedTier = 'free';
        planName = 'Gemini Free';
      }

      if (currentPct !== null || currentResetText) {
        const quotaPayload = {
          current_pct: currentPct,
          current_reset_text: currentResetText,
          weekly_pct: weeklyPct,
          weekly_reset_text: weeklyResetText,
          detected_tier: detectedTier,
          plan_name: planName,
          timestamp: Date.now(),
        };

        try {
          await fetch(`${activeServerUrl}/api/sync-quota`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              provider: 'gemini',
              quota: quotaPayload,
              user_prefix: prefix,
              detected_tier: detectedTier,
              plan_name: planName,
            }),
            signal: AbortSignal.timeout(3000),
          });

          console.log(`🎉 [Agents AI] Ghost Tab đã cào Quota thành công: [${planName} - ${detectedTier.toUpperCase()}]`, quotaPayload, 'Prefix:', prefix);
          resolve({ success: true, quota: quotaPayload, detected_tier: detectedTier, plan_name: planName });
        } catch (err) {
          resolve({ success: false, error: err.message });
        }
      } else {
        console.warn('⚠️ [Agents AI] Không tìm thấy mẫu hạn mức trong DOM Google');
        resolve({ success: false, reason: 'no_match' });
      }
    });
  };

  // Lắng nghe xem tab đã nạp xong hẳn chưa
  chrome.tabs.get(tabId, (tab) => {
    if (tab && tab.status === 'complete') {
      pollDom();
    } else {
      const listener = (id, info) => {
        if (id === tabId && info.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(listener);
          pollDom();
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
    }
  });
}

// 6. HYBRID 1: Lắng nghe Cookie thay đổi theo sự kiện (Reactive)
chrome.cookies.onChanged.addListener(({ removed, cookie }) => {
  if (!isAutoSyncEnabled || removed) return;

  const domain = cookie.domain || '';
  const name = cookie.name || '';
  let provider = null;

  if (domain.includes('google.com') && name === SPECS.gemini.trigger) provider = 'gemini';
  else if ((domain.includes('chatgpt.com') || domain.includes('openai.com')) && name.includes(SPECS.openai.trigger)) provider = 'openai';
  else if (domain.includes('claude.ai') && name === SPECS.claude.trigger) provider = 'claude';

  if (provider) {
    syncProviderCookies(provider, false);
  }
});

// 7. HYBRID 3: Proactive Sync (Khi mở trình duyệt & Hẹn giờ định kỳ 15 phút)
const ALARM_NAME = 'agents_ai_periodic_sync';

chrome.runtime.onStartup.addListener(() => {
  ['gemini', 'openai', 'claude'].forEach((p) => syncProviderCookies(p, true));
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 15 });
  ['gemini', 'openai', 'claude'].forEach((p) => syncProviderCookies(p, true));
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    ['gemini', 'openai', 'claude'].forEach((p) => syncProviderCookies(p, false));
  }
});

// 8. Lắng nghe lệnh đồng bộ Quota cưỡng bức từ Popup (1-Click) hoặc Dashboard Bridge
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.action === 'FORCE_SYNC_ALL') {
    const targetProvider = (msg.provider || '').toLowerCase();

    if (targetProvider === 'claude') {
      syncProviderCookies('claude', true)
        .then(() => sendResponse({ success: true, provider: 'claude' }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }

    if (targetProvider === 'openai' || targetProvider === 'gpt') {
      syncProviderCookies('openai', true)
        .then(() => sendResponse({ success: true, provider: 'openai' }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }

    if (targetProvider === 'gemini') {
      syncProviderCookies('gemini', true);
      syncGeminiQuota(msg.userPrefix)
        .then((res) => sendResponse(res || { success: true, provider: 'gemini' }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }

    if (targetProvider === 'none' || msg.isIdeMode) {
      sendResponse({ success: true, note: 'ide_or_internal_fetch_only' });
      return false;
    }

    // Mặc định (nếu không truyền provider): Đồng bộ cookies 3 bên ngầm, TUYỆT ĐỐI KHÔNG tự mở tab Gemini
    Promise.all(['gemini', 'openai', 'claude'].map((p) => syncProviderCookies(p, true)))
      .then(() => sendResponse({ success: true, note: 'cookies_synced_silent' }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true; // async response
  }

  if (msg && msg.action === 'FORCE_SYNC_QUOTA') {
    if (msg.provider === 'gemini') {
      syncGeminiQuota(msg.userPrefix)
        .then((res) => sendResponse(res || { success: true }))
        .catch(() => sendResponse({ success: false }));
      return true; // async response
    }
  }
});

// =========================================================================
// 9. CHROME EXTENSION WEB BRIDGE WORKER (TẬN DỤNG CHROME THẬT VƯỢT CLOUDFLARE)
// =========================================================================

/**
 * Tiêm mã trực tiếp vào ngữ cảnh tab chatgpt.com để gửi câu hỏi và đọc luồng phản hồi
 */
async function inTabChatGptExecutor(args) {
  try {
    // 1. Sử dụng Access Token do Node.js cung cấp hoặc đọc từ session origin chatgpt.com
    let accessToken = args.accessToken;
    if (!accessToken) {
      const sRes = await fetch('/api/auth/session', { credentials: 'include' });
      if (!sRes.ok) return { success: false, error: 'Chưa đăng nhập trên ChatGPT Web (Mã lỗi HTTP ' + sRes.status + ')' };
      const sData = await sRes.json();
      accessToken = sData?.accessToken;
    }
    if (!accessToken) return { success: false, error: 'Không tìm thấy Access Token trong phiên ChatGPT Web' };

    // 2. Sử dụng chatToken và proofToken (ưu tiên từ Node.js Sentinel PoW solver)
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
          body: JSON.stringify({})
        });
        if (reqRes.ok) {
          const reqData = await reqRes.json();
          chatToken = reqData?.token;
        }
      } catch (e) { }
    }

    // 3. Chuẩn bị payload hội thoại
    const prompt = args.prompt || '';
    const model = args.model || 'auto';
    const messageId = crypto.randomUUID();

    // Xác định parent_message_id chính xác khi tiếp tục cuộc trò chuyện
    let parentId = args.parentMessageId || '';
    if (args.conversationId && !parentId) {
      try {
        const detailRes = await fetch(`/backend-api/conversation/${args.conversationId}`, {
          headers: {
            'Authorization': 'Bearer ' + accessToken,
            'Accept': 'application/json'
          }
        });
        if (detailRes.ok) {
          const detailData = await detailRes.json();
          if (detailData?.current_node) {
            parentId = detailData.current_node;
          }
        }
      } catch (e) { }
    }
    if (!parentId) {
      parentId = crypto.randomUUID();
    }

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
      model: model,
      timezone_offset_min: -420,
      history_and_training_disabled: false,
      conversation_mode: { kind: 'primary_assistant' },
      force_paragen: false
    };

    if (args.conversationId) {
      reqBody.conversation_id = args.conversationId;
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

    // 4. Gửi conversation tới ChatGPT Web
    let convRes = await fetch('/backend-api/conversation', {
      method: 'POST',
      headers,
      body: JSON.stringify(reqBody)
    });

    // Fallback 1: Nếu gửi vào conversation cũ gặp lỗi 400 hoặc 404, tự động mở conversation mới
    if (!convRes.ok && reqBody.conversation_id && (convRes.status === 400 || convRes.status === 404)) {
      console.warn('⚠️ [ChatGPT Web] Lỗi khi gửi vào conversation cũ, tự động mở conversation mới...');
      delete reqBody.conversation_id;
      reqBody.parent_message_id = crypto.randomUUID();
      convRes = await fetch('/backend-api/conversation', {
        method: 'POST',
        headers,
        body: JSON.stringify(reqBody)
      });
    }

    // Fallback 2: Xử lý 403 Unusual Activity / 401 Unauthorized với Auto-Recovery
    if (!convRes.ok && (convRes.status === 403 || convRes.status === 401)) {
      const errText = await convRes.text();

      // Kiểm tra Cloudflare Turnstile / Captcha Challenge trên trang
      const isCloudflare = document.querySelector('#challenge-running, iframe[src*="turnstile"], .cf-chl, [data-testid="cf-turnstile"]');
      if (isCloudflare) {
        return {
          success: false,
          error: 'ChatGPT đang yêu cầu xác minh trình duyệt (Cloudflare/Captcha). Vui lòng mở tab chatgpt.com và hoàn thành xác minh.'
        };
      }

      if (errText.includes('Unusual activity') || convRes.status === 401) {
        console.warn('⚠️ [ChatGPT Web] Phát hiện 403 Unusual Activity hoặc 401 Session hết hạn, đang thử làm mới chat-requirements...');
        await new Promise((r) => setTimeout(r, 1500));
        try {
          // Lấy lại session mới nhất nếu 401
          if (convRes.status === 401) {
            const freshSession = await fetch('/api/auth/session', { credentials: 'include' });
            if (freshSession.ok) {
              const freshSessData = await freshSession.json();
              if (freshSessData?.accessToken) {
                accessToken = freshSessData.accessToken;
                headers['Authorization'] = 'Bearer ' + accessToken;
              }
            }
          }

          const freshReq = await fetch('/backend-api/sentinel/chat-requirements', {
            method: 'POST',
            headers: {
              'Authorization': 'Bearer ' + accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({}),
          });
          if (freshReq.ok) {
            const freshData = await freshReq.json();
            if (freshData?.token) {
              headers['openai-sentinel-chat-requirements-token'] = freshData.token;
            }
          }
        } catch (e) { }

        convRes = await fetch('/backend-api/conversation', {
          method: 'POST',
          headers,
          body: JSON.stringify(reqBody),
        });
      } else {
        return { success: false, error: `ChatGPT Web API phản hồi lỗi (${convRes.status}): ${errText}` };
      }
    }

    if (!convRes.ok) {
      const errText = await convRes.text();
      return { success: false, error: `ChatGPT Web API phản hồi lỗi (${convRes.status}): ${errText}` };
    }

    if (!convRes.body) {
      return { success: false, error: 'Phản hồi từ ChatGPT Web trống' };
    }

    // 5. Đọc SSE stream
    const reader = convRes.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';
    let buffer = '';
    let returnedConversationId = args.conversationId || '';
    let returnedParentMessageId = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (jsonStr === '[DONE]') continue;

        try {
          const parsed = JSON.parse(jsonStr);
          if (parsed?.conversation_id) {
            returnedConversationId = parsed.conversation_id;
          }
          if (parsed?.message?.id) {
            returnedParentMessageId = parsed.message.id;
          }
          const parts = parsed?.message?.content?.parts;
          if (Array.isArray(parts) && typeof parts[0] === 'string') {
            fullText = parts[0];
          }
        } catch (e) { }
      }
    }

    return {
      success: true,
      text: fullText,
      conversationId: returnedConversationId,
      parentMessageId: returnedParentMessageId,
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Điều phối thực thi tác vụ ChatGPT Web trên tab Chrome
 */
async function executeChatGptWebInTab(taskId, payload) {
  if (!activeServerUrl) await serverReadyPromise;

  try {
    // 1. Tìm kiếm tab chatgpt.com đang mở trên toàn bộ trình duyệt
    const allTabs = await chrome.tabs.query({});
    const matchedTab = allTabs.find((t) => t.url && (t.url.includes('chatgpt.com') || t.url.includes('openai.com')));
    let targetTabId = matchedTab ? matchedTab.id : null;
    let createdGhost = false;

    // 2. Nếu chưa có tab chatgpt.com nào, tạo 1 tab ngầm
    if (!targetTabId) {
      createdGhost = true;
      const newTab = await chrome.tabs.create({ url: 'https://chatgpt.com', active: false });
      targetTabId = newTab.id;

      // Chờ tab nạp xong hoàn toàn
      await new Promise((resolve) => {
        const onUpdatedListener = (tabId, changeInfo) => {
          if (tabId === targetTabId && changeInfo.status === 'complete') {
            chrome.tabs.onUpdated.removeListener(onUpdatedListener);
            resolve();
          }
        };
        chrome.tabs.onUpdated.addListener(onUpdatedListener);
        // Timeout 15s phòng hờ mạng chậm
        setTimeout(() => {
          chrome.tabs.onUpdated.removeListener(onUpdatedListener);
          resolve();
        }, 15000);
      });
    }

    // 3. Tiêm script thực thi
    const results = await chrome.scripting.executeScript({
      target: { tabId: targetTabId },
      func: inTabChatGptExecutor,
      args: [payload],
    });

    const executionResult = results?.[0]?.result;

    // Đóng tab nếu là ghost tab vừa tạo
    if (createdGhost) {
      chrome.tabs.remove(targetTabId, () => {
        if (chrome.runtime.lastError) { /* ignore */ }
      });
    }

    if (!executionResult || !executionResult.success) {
      const err = executionResult?.error || 'Không nhận được kết quả từ tab ChatGPT';
      await fetch(`${activeServerUrl}/api/bridge/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: taskId,
          status: 'error',
          error: err,
        }),
      });
      return;
    }

    // 4. Gửi kết quả thành công về Server
    await fetch(`${activeServerUrl}/api/bridge/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task_id: taskId,
        status: 'success',
        text: executionResult.text,
        conversation_id: executionResult.conversationId,
        parent_message_id: executionResult.parentMessageId,
      }),
    });
    console.log(`🎉 [Agents AI Bridge] Đã thực thi xong task ${taskId} cho ChatGPT Web!`);
  } catch (err) {
    console.error(`❌ [Agents AI Bridge] Lỗi thực thi task ${taskId}:`, err.message);
    try {
      await fetch(`${activeServerUrl}/api/bridge/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: taskId,
          status: 'error',
          error: err.message,
        }),
      });
    } catch { }
  }
}

/**
 * Vòng lặp Long-Polling lấy tác vụ cầu nối từ Fastify Server
 */
let isBridgeWorkerActive = true;
let isPollingLoopRunning = false;

async function pollBridgeLoop() {
  if (isPollingLoopRunning) return;
  isPollingLoopRunning = true;

  try {
    while (isBridgeWorkerActive) {
      if (!activeServerUrl) await serverReadyPromise;

      try {
        const res = await fetch(`${activeServerUrl}/api/bridge/poll?provider=openai&wait=15000`, {
          signal: AbortSignal.timeout(20000),
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.task) {
            console.log(`📥 [Agents AI Bridge] Nhận task mới từ IDE: ${data.task.id}`);
            await executeChatGptWebInTab(data.task.id, data.task.payload);
          }
        } else {
          await new Promise((r) => setTimeout(r, 2000));
        }
      } catch {
        // Khi server offline hoặc timeout, nghỉ 2.5s rồi poll tiếp
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
  } finally {
    isPollingLoopRunning = false;
  }
}

// Báo thức định kỳ giữ Service Worker thức và duy trì Web Bridge
chrome.alarms.create('bridgeKeepAlive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'bridgeKeepAlive') {
    pollBridgeLoop();
  }
});

// Khởi chạy vòng lặp Web Bridge
pollBridgeLoop();

