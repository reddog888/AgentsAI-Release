/**
 * Server Discovery & State Management
 * Dò tìm Fastify Server (8787/localhost) song song $O(1)$ và lưu trạng thái vào RAM/chrome.storage
 */

import { CANDIDATES } from './config.js';

let activeServerUrl = null;
let isAutoSyncEnabledState = true;

export async function initServerUrl() {
  const store = await chrome.storage.local.get(['serverUrl', 'autoSync', 'discoveredServerUrl']).catch(() => ({}));
  if (typeof store.autoSync === 'boolean') isAutoSyncEnabledState = store.autoSync;
  if (store.serverUrl) return (activeServerUrl = store.serverUrl.replace(/\/+$/, ''));
  if (store.discoveredServerUrl) return (activeServerUrl = store.discoveredServerUrl);

  try {
    const probe = (base) => fetch(`${base}/health`, { signal: AbortSignal.timeout(1000) })
      .then(r => r.ok ? base : Promise.reject());
    const fastest = await Promise.any(CANDIDATES.map(probe));
    chrome.storage.local.set({ discoveredServerUrl: fastest }).catch(() => {});
    return (activeServerUrl = fastest);
  } catch {
    return (activeServerUrl = CANDIDATES[0]);
  }
}

export const serverReadyPromise = initServerUrl();

export function getActiveServerUrl() {
  return activeServerUrl || CANDIDATES[0];
}

export function setActiveServerUrl(url) {
  activeServerUrl = (url || '').replace(/\/+$/, '') || CANDIDATES[0];
}

export function isAutoSyncEnabled() {
  return isAutoSyncEnabledState;
}

export function setAutoSyncEnabled(val) {
  isAutoSyncEnabledState = Boolean(val);
}

// Lắng nghe storage thay đổi để cập nhật runtime state
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    if (changes.autoSync !== undefined) setAutoSyncEnabled(changes.autoSync.newValue);
    if (changes.serverUrl !== undefined) setActiveServerUrl(changes.serverUrl.newValue);
  }
});
