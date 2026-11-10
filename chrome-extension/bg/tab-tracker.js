/** Shared lifecycle. Never activates, navigates or closes existing user tabs. */
let trackedGptTab = null;
let creationPromise = null;
let generation = 0;
let persistence = Promise.resolve();
const bootGeneration = generation;
const hydrated = chrome.storage.local.get(['trackedGptTab']).then(store => {
  if (generation === bootGeneration) trackedGptTab = store.trackedGptTab || null;
}).catch(() => {});
const hasOrigin = (raw, hosts) => {
  try { const u = new URL(raw); return u.protocol === 'https:' && hosts.includes(u.hostname); }
  catch { return false; }
};
export const isChatGptUrl = raw => hasOrigin(raw, ['chatgpt.com', 'chat.openai.com']);
export const isTransportUrl = raw => hasOrigin(raw, ['chatgpt.com']);
export const getTrackedGptTab = () => trackedGptTab;
export function setTrackedGptTab(tab) {
  generation++;
  const snapshot = Number.isInteger(tab?.id) ? {
    tabId: tab.id, windowId: tab.windowId, url: tab.url, updatedAt: Date.now(),
  } : null;
  trackedGptTab = snapshot;
  // Serialize persistence so a late write cannot resurrect an older tab.
  persistence = persistence.catch(() => {}).then(() => snapshot
    ? chrome.storage.local.set({ trackedGptTab: snapshot })
    : chrome.storage.local.remove(['trackedGptTab']));
  persistence.catch(() => {});
  return snapshot;
}
export async function findActiveGptTab() {
  const tabs = await chrome.tabs.query({ url: ['https://chatgpt.com/*', 'https://chat.openai.com/*'] });
  const tab = tabs.find(t => t.active && isChatGptUrl(t.url)) || tabs.find(t => isChatGptUrl(t.url));
  if (tab) setTrackedGptTab(tab);
  return tab || null;
}
export async function ensureValidGptTab() {
  await hydrated;
  if (Number.isInteger(trackedGptTab?.tabId)) {
    try { const tab = await chrome.tabs.get(trackedGptTab.tabId); if (isChatGptUrl(tab.url)) return tab; }
    catch { /* Closed or inaccessible; query failures below propagate. */ }
  }
  const tab = await findActiveGptTab();
  if (!tab) setTrackedGptTab(null);
  return tab;
}
const tabError = code => Object.assign(new Error(code), { code, commitState: 'NOT_SENT' });
export function waitForGptTabComplete(tabId, timeoutMs = 30000, { signal } = {}) {
  if (!Number.isInteger(tabId) || !Number.isFinite(timeoutMs) || timeoutMs <= 0)
    return Promise.reject(tabError('INVALID_TAB_WAIT'));
  return new Promise((resolve, reject) => {
    let settled = false, timer;
    const finish = (error, tab) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
      signal?.removeEventListener('abort', onAbort);
      error ? reject(error) : resolve(tab);
    };
    const inspect = tab => {
      // Reject redirects promptly, including while the destination is still loading.
      if (tab.pendingUrl && !isTransportUrl(tab.pendingUrl)) return finish(tabError('TAB_ORIGIN_CHANGED'));
      if (!tab.pendingUrl && tab.url && !isTransportUrl(tab.url)) return finish(tabError('TAB_ORIGIN_CHANGED'));
      if (tab.status === 'complete' && !tab.discarded && !tab.pendingUrl) {
        if (!isTransportUrl(tab.url)) return finish(tabError('TAB_ORIGIN_CHANGED'));
        finish(null, tab);
      }
    };
    const onUpdated = (id, change, tab) => { if (id === tabId) inspect(tab); };
    const onRemoved = id => { if (id === tabId) finish(tabError('TAB_CLOSED')); };
    const onAbort = () => finish(tabError('TAB_WAIT_ABORTED'));
    try {
      chrome.tabs.onUpdated.addListener(onUpdated);
      chrome.tabs.onRemoved.addListener(onRemoved);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) return onAbort();
      timer = setTimeout(() => finish(tabError('TAB_LOAD_TIMEOUT')), timeoutMs);
      Promise.resolve(chrome.tabs.get(tabId)).then(inspect).catch(() => finish(tabError('TAB_CLOSED')));
    } catch (error) { finish(error); }
  });
}
async function acquireTab(conversationId, timeoutMs) {
  await hydrated;
  const tabs = (await chrome.tabs.query({ url: ['https://chatgpt.com/*'] }))
    .filter(t => isTransportUrl(t.pendingUrl || t.url));
  const matching = tabs.find(t => {
    try { return new URL(t.url).pathname === '/c/' + conversationId; } catch { return false; }
  });
  let tab = matching || tabs.find(t => t.id === trackedGptTab?.tabId) || tabs[0];
  if (!tab) tab = await chrome.tabs.create({ url: 'https://chatgpt.com', active: false });
  if (!Number.isInteger(tab?.id)) throw tabError('TAB_CREATE_FAILED');
  if (tab.discarded) await chrome.tabs.reload(tab.id);
  tab = await waitForGptTabComplete(tab.id, timeoutMs);
  setTrackedGptTab(tab);
  return tab;
}
export async function ensureBridgeGptTab({ conversationId, timeoutMs = 30000 } = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw tabError('INVALID_TAB_WAIT');
  // Mutex covers query + create + readiness. Conversation is resolved by authenticated fetch,
  // not by the selected tab URL. Concurrent callers may safely share the same tab.
  if (!creationPromise) {
    const pending = acquireTab(conversationId, timeoutMs);
    const shared = pending.finally(() => { if (creationPromise === shared) creationPromise = null; });
    creationPromise = shared;
  }
  return creationPromise;
}
chrome.tabs.onActivated.addListener(async info => {
  try { const tab = await chrome.tabs.get(info.tabId); if (isChatGptUrl(tab.url)) setTrackedGptTab(tab); } catch {}
});
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (trackedGptTab?.tabId === id && change.url) setTrackedGptTab(isChatGptUrl(tab.url) ? tab : null);
});
chrome.tabs.onRemoved.addListener(id => { if (trackedGptTab?.tabId === id) setTrackedGptTab(null); });
