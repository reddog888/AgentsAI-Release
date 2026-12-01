/** @file Lightweight runtime injector for Antigravity Settings -> Account 'Change Account' option. */
const { listTargets, connect } = require('../cdp-client.cjs');

const SETTINGS_INJECT_SNIPPET = `(() => {
  function ensureChangeAccountRow() {
    if (document.getElementById('agy-change-account-row')) return true;

    let authBtn = null;
    for (const b of document.querySelectorAll('button')) {
      const t = (b.textContent || '').trim();
      if (t === 'Sign Out' || t === 'Sign In') { authBtn = b; break; }
    }
    if (!authBtn) return false;
    const emailRow = authBtn.closest('.flex.justify-between');
    const container = emailRow?.parentElement;
    if (!container) return false;

    const row = document.createElement('div');
    row.id = 'agy-change-account-row';
    row.className = 'py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center';
    row.innerHTML = '<div class="flex-1 flex flex-col gap-0.5">' +
      '<div class="flex items-center gap-1.5"><span class="">Change Account</span></div>' +
      '<span class="text-sm text-muted-foreground whitespace-pre-wrap">Switch Antigravity Native Google account directly from Web Local Vault.</span>' +
      '</div>' +
      '<div class="shrink-0">' +
      '<button id="agy-change-account-btn" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5">' +
      'Change Account' +
      '</button></div>';

    container.appendChild(row);

    const btn = document.getElementById('agy-change-account-btn');
    if (btn) {
      btn.onclick = () => {
        btn.disabled = true;
        btn.innerText = 'Opening...';
        try {
          if (typeof window.__agyChangeAccountClick === 'function') {
            window.__agyChangeAccountClick(String(Date.now()));
          }
        } finally {
          setTimeout(() => {
            btn.disabled = false;
            btn.innerText = 'Change Account';
          }, 350);
        }
      };
    }
    return true;
  }

  ensureChangeAccountRow();

  if (!window.__agyAccountObserver) {
    let timer = 0;
    const target = document.body || document.documentElement;
    if (target) {
      window.__agyAccountObserver = new MutationObserver(() => {
        if (document.getElementById('agy-change-account-row')) return;
        if (timer) return;
        timer = setTimeout(() => {
          timer = 0;
          ensureChangeAccountRow();
        }, 150);
      });
      window.__agyAccountObserver.observe(target, { childList: true, subtree: true });
    }
  }
  return true;
})()`;

// Track already injected target IDs & active CDP bindings for Change Account button
const activeClients = new Map();
let lastScanTime = 0;
let scanningPromise = null;
let disposeEpoch = 0;

/**
 * Đóng kết nối CDP client và dọn sạch timer re-inject một cách an toàn.
 *
 * @param {string|null} id - Target ID của settings iframe trong activeClients map.
 * @param {{ client?: Object, reInjectTimer?: number, disposed?: boolean }} entry - Đối tượng client context.
 * @param {boolean} [clearFromMap=true] - Có xóa khỏi activeClients hay không.
 */
function closeEntry(id, entry, clearFromMap = true) {
  if (!entry) return;
  entry.disposed = true;
  if (entry.reInjectTimer) {
    clearTimeout(entry.reInjectTimer);
    entry.reInjectTimer = null;
  }
  try { if (entry.client) entry.client.close(); } catch { /* ignore client close error */ }
  // Chỉ xóa khỏi Map nếu entry trong Map vẫn là chính entry này.
  // Tránh tình trạng nhánh catch/detached của kết nối cũ xóa nhầm client mới vừa đăng ký.
  if (clearFromMap && id && activeClients.get(id) === entry) {
    activeClients.delete(id);
  }
}

/** Close all active Settings CDP clients and clear pending timers. */
function disposeSettingsInjector() {
  disposeEpoch += 1;
  lastScanTime = 0;
  scanningPromise = null;
  for (const entry of activeClients.values()) {
    closeEntry(null, entry, false);
  }
  activeClients.clear();
}

/**
 * Scan CDP targets for settings-standalone iframe and inject the Change Account option.
 * @param {number} port CDP port (default 9337).
 * @param {import('vscode')} [vscodeApi] VS Code extension API to trigger antigravity.changeAccount.
 * @returns {Promise<boolean>} Whether settings page was injected.
 */
async function syncSettingsAccount(port = 9337, vscodeApi = null) {
  const now = Date.now();
  // NOTE: Only throttle when an active Settings client already exists; when size === 0, scan immediately
  // so opening Settings renders "Change Account" without a 10s+ cold delay (scanningPromise still dedupes).
  if (activeClients.size > 0 && now - lastScanTime < 10000) {
    return false;
  }
  if (scanningPromise) return scanningPromise;
  lastScanTime = now;
  const scanEpoch = disposeEpoch;
  const scanPromise = (async () => {
    try {
      const targets = await listTargets(port);
      if (scanEpoch !== disposeEpoch) return false;
      const settingsTargets = targets.filter(t => t.type === 'iframe' && t.url && t.url.includes('settings-standalone'));
      const liveIds = new Set(settingsTargets.map(t => t.id));
      for (const [id, entry] of activeClients.entries()) {
        if (!liveIds.has(id)) closeEntry(id, entry, true);
      }
      if (!settingsTargets.length) {
        return false;
      }

      let injected = false;
      for (const target of settingsTargets) {
        if (scanEpoch !== disposeEpoch) return false;
        if (activeClients.has(target.id)) continue;
        const entry = { client: null, reInjectTimer: null, disposed: false };
        const injectRow = () => {
          if (entry.disposed || activeClients.get(target.id) !== entry) return;
          entry.client.call('Runtime.evaluate', { expression: SETTINGS_INJECT_SNIPPET, returnByValue: true }).catch(() => { });
        };
        try {
          const client = await connect(target.webSocketDebuggerUrl, port);
          entry.client = client;
          if (scanEpoch !== disposeEpoch) {
            closeEntry(target.id, entry, false);
            return false;
          }
          client.onEvent(event => {
            if (entry.disposed) return;
            if (event.method === 'Runtime.bindingCalled' && event.params?.name === '__agyChangeAccountClick') {
              lastScanTime = 0;
              // With multiple IDE windows connected to settings-standalone, only the focused host opens the picker.
              if (vscodeApi?.commands && vscodeApi?.window?.state?.focused !== false) {
                vscodeApi.commands.executeCommand('antigravity.changeAccount').catch((err) => {
                  vscodeApi.window?.showWarningMessage?.(
                    `Không mở được Change Account (${err?.message || 'IDE vừa cập nhật'}). Hãy chạy "npm run patch:ide" rồi Reload Window.`
                  );
                });
              }
            } else if (event.method === 'Runtime.executionContextCreated') {
              // Re-inject immediately after hub restart navigates/reloads settings-standalone iframe
              if (entry.reInjectTimer) clearTimeout(entry.reInjectTimer);
              entry.reInjectTimer = setTimeout(injectRow, 150);
            } else if (event.method === 'Inspector.detached') {
              lastScanTime = 0;
              closeEntry(target.id, entry, true);
            }
          });
          await client.call('Runtime.enable');
          await client.call('Runtime.addBinding', { name: '__agyChangeAccountClick' });
          const res = await client.call('Runtime.evaluate', { expression: SETTINGS_INJECT_SNIPPET, returnByValue: true });
          if (scanEpoch === disposeEpoch && res?.result?.value) {
            activeClients.set(target.id, entry);
            injected = true;
          } else {
            closeEntry(target.id, entry, false);
            if (scanEpoch !== disposeEpoch) return false;
          }
        } catch {
          closeEntry(target.id, entry, true);
        }
      }
      return injected;
    } catch {
      return false;
    } finally {
      if (scanningPromise === scanPromise) {
        scanningPromise = null;
      }
    }
  })();
  scanningPromise = scanPromise;
  return scanPromise;
}

module.exports = { syncSettingsAccount, disposeSettingsInjector, SETTINGS_INJECT_SNIPPET };
