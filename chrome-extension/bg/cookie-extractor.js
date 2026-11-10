/**
 * Cookie Extraction & Sync Engine
 * Giữ phiên xác thực (Session) "Bất tử" chạy ngầm 100% qua Background Network API.
 * Đạt chuẩn Zero-Spam, In-flight Mutex Lock & Session Cache chống Infinite Loop.
 */

import { SPECS, COOLDOWN_MS } from './config.js';
import { getActiveServerUrl, isAutoSyncEnabled, serverReadyPromise } from './server-discovery.js';

const lastSyncTimes = { gemini: 0, openai: 0, claude: 0 };
const lastFingerprints = { gemini: '', openai: '', claude: '' };
const isSyncing = { gemini: false, openai: false, claude: false };
const RETRY_COOLDOWN_MS = 30000; // 30s giãn cách retry tối thiểu nếu lỗi/chưa có session

const cooldownStorageKey = provider =>
  `cookie-sync:last-sync:${provider}`;

async function readLastSyncTime(provider) {
  const ramTimestamp = lastSyncTimes[provider] || 0;

  try {
    const storage = chrome.storage?.session;
    if (!storage) return ramTimestamp;

    const key = cooldownStorageKey(provider);
    const stored = await storage.get(key);
    const timestamp = stored[key];

    if (
      typeof timestamp === 'number' &&
      Number.isFinite(timestamp) &&
      timestamp >= 0
    ) {
      lastSyncTimes[provider] = Math.max(ramTimestamp, timestamp);
    }
  } catch {
    // Storage unavailable: tiếp tục dùng RAM.
  }

  return lastSyncTimes[provider] || 0;
}

async function writeLastSyncTime(provider, timestamp) {
  // Gán RAM đồng bộ trước khi chờ storage.
  lastSyncTimes[provider] = timestamp;

  try {
    const storage = chrome.storage?.session;
    if (!storage) return;

    await storage.set({
      [cooldownStorageKey(provider)]: timestamp,
    });
  } catch {
    // Mutex và cooldown RAM vẫn hoạt động trong worker hiện tại.
  }
}

// Cache in-memory cho OpenAI Auth Session để triệt tiêu request trùng lặp
let cachedOpenAiSession = { token: '', email: '', timestamp: 0, cookieFingerprint: '' };

export async function extractCookiesForProvider(provider, force = false) {
  const spec = SPECS[provider];
  if (!spec) return null;

  let cookies = await chrome.cookies.getAll({ domain: spec.domain });
  let matched = spec.filter ? cookies.filter(c => spec.filter.includes(c.name)) : cookies;

  if (provider === 'openai') {
    try {
      const urlCookies = await chrome.cookies.getAll({ url: 'https://chatgpt.com' });
      const extraCookies = await chrome.cookies.getAll({ domain: 'openai.com' });
      const map = new Map();
      for (const c of [...cookies, ...urlCookies, ...extraCookies]) map.set(c.name, c);
      matched = Array.from(map.values());
    } catch {}
  }

  if (!matched.length) return null;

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

  if (provider === 'openai') {
    const now = Date.now();
    // Tận dụng session cache nếu cookie chưa đổi và cache còn hiệu lực (< 3 phút) khi không force
    if (
      !force &&
      cachedOpenAiSession.token &&
      cachedOpenAiSession.cookieFingerprint === cookieString &&
      now - cachedOpenAiSession.timestamp < 180000
    ) {
      finalCredential = cachedOpenAiSession.token;
      email = cachedOpenAiSession.email;
    } else {
      try {
        const sessionRes = await fetch('https://chatgpt.com/api/auth/session', {
          signal: AbortSignal.timeout(5000),
          credentials: 'include'
        });
        if (sessionRes.ok) {
          const sessionData = await sessionRes.json();
          if (sessionData && sessionData.accessToken) {
            finalCredential = sessionData.accessToken;
            email = sessionData.user?.email || '';
            cachedOpenAiSession = {
              token: finalCredential,
              email,
              timestamp: now,
              cookieFingerprint: cookieString
            };
          }
        }
      } catch {}
    }
  }

  return { credential: finalCredential, email, cookieString };
}

export async function syncProviderCookies(provider, force = false, identity = {}) {
  if (!isAutoSyncEnabled() && !force) return { success: false, reason: 'AUTO_SYNC_DISABLED' };

  const spec = SPECS[provider];
  if (!spec) return { success: false, reason: 'UNSUPPORTED_PROVIDER' };

  // Mutex phải được đặt trước lần await đầu tiên.
  if (isSyncing[provider]) return { success: false, reason: 'ALREADY_RUNNING' };
  isSyncing[provider] = true;

  const setRetryCooldown = () =>
    writeLastSyncTime(
      provider,
      Date.now() - COOLDOWN_MS + RETRY_COOLDOWN_MS
    );

  try {
    const previousSyncAt = await readLastSyncTime(provider);
    const now = Date.now();

    if (!force && now - previousSyncAt < COOLDOWN_MS) {
      return { success: true, skipped: true, reason: 'COOLDOWN' };
    }

    // Persist cooldown trước khi thực hiện network.
    await writeLastSyncTime(provider, now);

    await new Promise(resolve => setTimeout(resolve, 300));

    await serverReadyPromise;
    const activeServerUrl = getActiveServerUrl();

    const result = await extractCookiesForProvider(provider, force);

    if (!result?.credential) {
      await setRetryCooldown();
      return { success: false, reason: 'NO_CREDENTIAL', message: `Không tìm thấy phiên đăng nhập ${provider}.` };
    }

    if (provider === 'openai' && !result.email) {
      await setRetryCooldown();
      return { success: false, reason: 'IDENTITY_REQUIRED', message: 'Không xác định được email phiên ChatGPT.' };
    }

    if (
      !force &&
      lastFingerprints[provider] === result.credential
    ) {
      return { success: true, skipped: true, reason: 'UNCHANGED' };
    }

    const payload = {
      provider,
      cookies: result.credential,
    };

    if (result.email) payload.email = result.email;
    if (identity.accountId) payload.account_id = identity.accountId;
    if (identity.userPrefix) payload.user_prefix = identity.userPrefix;

    const response = await fetch(
      `${activeServerUrl}/api/sync-cookies`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000),
      }
    );

    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      await setRetryCooldown();
      return {
        success: false,
        reason: detail.reason || 'COOKIE_SYNC_REJECTED',
        message: detail.error || detail.message || `Local Server từ chối đồng bộ (HTTP ${response.status}).`,
      };
    }

    const detail = await response.json().catch(() => ({}));
    lastFingerprints[provider] = result.credential;
    await writeLastSyncTime(provider, Date.now());
    return { success: true, account_id: detail.account_id || identity.accountId || '' };
  } catch (error) {
    await setRetryCooldown();
    return { success: false, reason: 'COOKIE_SYNC_FAILED', message: error.message };
  } finally {
    isSyncing[provider] = false;
  }
}
