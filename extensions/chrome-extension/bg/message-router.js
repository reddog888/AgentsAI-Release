/**
 * Agents AI Chrome Extension — Message Router Dispatcher
 * Điều phối toàn bộ các thông điệp từ Popup, Dashboard và Service Worker
 */

import { setTrackedGptTab } from './tab-tracker.js';
import { syncProviderCookies } from './cookie-extractor.js';
import { syncGeminiQuota } from './quota/gemini-quota.js';
import { syncClaudeQuota } from './quota/claude-quota.js';
import { syncChatGptQuota } from './quota/gpt-quota.js';

export function setupMessageRouter() {
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.action) return false;

    // 1. Ghi nhớ Tab ChatGPT Web
    if (msg.action === 'BIND_GPT_TAB') {
      if (msg.tabId) {
        const tabData = setTrackedGptTab({
          id: msg.tabId,
          windowId: msg.windowId || 0,
          url: msg.url || 'https://chatgpt.com'
        });
        sendResponse({ success: true, trackedGptTab: tabData });
        return false;
      }
    }

    // 2. Ép buộc đồng bộ toàn bộ (hoặc theo provider)
    if (msg.action === 'FORCE_SYNC_ALL') {
      const targetProvider = (msg.provider || '').toLowerCase();

      if (targetProvider === 'claude') {
        syncClaudeQuota(msg.accountId)
          .then((res) => sendResponse(res || { success: false, reason: 'EMPTY_SYNC_RESULT' }))
          .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
      }

      if (targetProvider === 'openai' || targetProvider === 'gpt') {
        syncProviderCookies('openai', true, { accountId: msg.accountId })
          .then((cookieResult) => {
            if (!cookieResult?.success) return cookieResult;
            return syncChatGptQuota(msg.accountId);
          })
          .then((res) => sendResponse(res || { success: true, provider: 'openai' }))
          .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
      }

      if (targetProvider === 'gemini') {
        syncProviderCookies('gemini', true, { accountId: msg.accountId, userPrefix: msg.userPrefix })
          .then((cookieResult) => {
            if (!cookieResult?.success) return cookieResult;
            return syncGeminiQuota(msg.userPrefix, msg.accountId);
          })
          .then((res) => sendResponse(res || { success: false, reason: 'EMPTY_SYNC_RESULT' }))
          .catch((err) => sendResponse({ success: false, error: err.message }));
        return true;
      }

      if (targetProvider === 'none' || msg.isIdeMode) {
        sendResponse({ success: true, note: 'ide_or_internal_fetch_only' });
        return false;
      }

      Promise.all(['gemini', 'openai', 'claude'].map((p) => syncProviderCookies(p, true)))
        .then((results) => {
          const failures = results.filter(result => !result?.success);
          sendResponse(failures.length
            ? { success: false, reason: 'PARTIAL_SYNC_FAILED', failures }
            : { success: true, note: 'cookies_synced' });
        })
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }

    // 3. Ép buộc đồng bộ Hạn mức Live Quota
    if (msg.action === 'FORCE_SYNC_QUOTA') {
      if (msg.provider === 'gemini') {
        syncGeminiQuota(msg.userPrefix, msg.accountId)
          .then((res) => sendResponse(res || { success: true }))
          .catch(() => sendResponse({ success: false }));
        return true;
      }
      if (msg.provider === 'openai' || msg.provider === 'gpt') {
        syncChatGptQuota(msg.accountId)
          .then((res) => sendResponse(res || { success: true }))
          .catch(() => sendResponse({ success: false }));
        return true;
      }
      if (msg.provider === 'claude') {
        syncClaudeQuota(msg.accountId)
          .then((res) => sendResponse(res || { success: true }))
          .catch(() => sendResponse({ success: false }));
        return true;
      }
    }

    return false;
  });
}
