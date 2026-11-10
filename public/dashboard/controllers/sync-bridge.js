/**
 * Explicit dashboard-wide quota refresh and per-provider quota refresh.
 * Loading this controller only binds handlers: opening/F5 must never initiate provider quota requests.
 */
(() => {
  'use strict';

  let refreshPromise = null;
  const activeProviderRefreshes = new Map();
  const boundButtons = new WeakSet();
  let delegationBound = false;

  const ACCOUNT_REFRESH_GAP_MS = 1500;
  const PROVIDER_REFRESH_GAP_MS = 300;

  function isMatchingProvider(accountProvider, targetProvider) {
    const p1 = String(accountProvider || '').toLowerCase();
    const p2 = String(targetProvider || '').toLowerCase();
    if (p1 === p2) return true;
    if ((p1 === 'openai' || p1 === 'gpt') && (p2 === 'openai' || p2 === 'gpt')) return true;
    return false;
  }

  function getProviderDisplayName(providerKey) {
    const p = String(providerKey || '').toLowerCase();
    if (p === 'gemini') return 'Gemini';
    if (p === 'claude') return 'Claude';
    if (p === 'openai' || p === 'gpt') return 'OpenAI';
    return String(providerKey || '').toUpperCase();
  }

  /**
   * Refresh accounts sequentially through their own provider/mode handlers.
   * Extension completion events belong to those per-account handlers; a global
   * listener would race their request IDs and could release this lock early.
   */
  function executeRefreshFetch() {
    if (refreshPromise) return refreshPromise;
    if (activeProviderRefreshes.size > 0) {
      return Promise.all(Array.from(activeProviderRefreshes.values()));
    }
    const button = document.getElementById('btn-refresh');
    const icon = button?.querySelector('.icon-refresh');
    if (button) {
      button.disabled = true;
      button.classList.add('is-busy');
      icon?.classList.add('spinning');
    }
    refreshPromise = Promise.resolve().then(async () => {
      const fetchAccounts = window.fetchAccounts || window.dashboardFetchAccounts;
      const refreshAccount = window.reloadAccountQuota;
      if (typeof refreshAccount !== 'function') {
        throw new Error('Quota refresh controller is not ready.');
      }
      // Use the already displayed list: no list fetch/re-render before card 1.
      // Only bootstrap when the page has not received any accounts yet.
      if (!Array.isArray(window.cachedAccounts) || window.cachedAccounts.length === 0) {
        if (typeof fetchAccounts !== 'function' || await fetchAccounts() === false) {
          throw new Error('Stored account list unavailable.');
        }
      }
      // Match renderAccounts/index.html pool order, not SQL provider ASC
      // (which starts Claude cards below the first visible Gemini pool).
      const providerOrder = { gemini: 0, claude: 1, openai: 2, gpt: 2 };
      const rank = account => providerOrder[String(account.provider || '').toLowerCase()] ?? 3;
      const accounts = [...(window.cachedAccounts || [])].sort((a, b) => rank(a) - rank(b));
      const failed = [];
      for (const [index, account] of accounts.entries()) {
        try {
          const result = await refreshAccount(account, undefined, { silent: true });
          if (result?.ok === false) failed.push(account.id);
        } catch (error) {
          // A failure must not skip the remaining accounts/providers.
          failed.push(account.id);
          console.warn('Không thể làm mới quota tài khoản:', account.id, error);
        }
        // Start the gap AFTER completion (including failures), not dispatch.
        // Keep the global lock; no delay before the first or after the last card.
        if (index < accounts.length - 1) {
          await new Promise(resolve => setTimeout(resolve, ACCOUNT_REFRESH_GAP_MS));
        }
      }
      const fetchStats = window.fetchStats || window.dashboardFetchStats;
      if (typeof fetchStats === 'function') await fetchStats();
      if (button) button.title = failed.length
        ? `Đã làm mới ${accounts.length - failed.length}/${accounts.length} tài khoản; ${failed.length} tài khoản chưa cập nhật được quota.`
        : `Đã làm mới quota ${accounts.length} tài khoản.`;
      return { ok: failed.length === 0, total: accounts.length, failed };
    }).catch(error => {
      console.warn('Không thể làm mới quota Dashboard:', error);
      if (button) button.title = 'Không thể làm mới quota. Kiểm tra kết nối Local Server rồi thử lại.';
      return { ok: false };
    }).finally(() => {
      if (button) {
        button.disabled = false;
        button.classList.remove('is-busy');
        icon?.classList.remove('spinning');
      }
      refreshPromise = null;
    });
    return refreshPromise;
  }

  /**
   * Scoped quota refresh for a single AI provider (Gemini, Claude, or OpenAI).
   * Debounce delay between accounts of the same provider is 300ms.
   */
  function executeProviderRefresh(targetProvider, triggerButton) {
    const normTarget = String(targetProvider || '').toLowerCase();
    const normalizedKey = normTarget === 'gpt' ? 'openai' : normTarget;

    if (activeProviderRefreshes.has(normalizedKey)) {
      return activeProviderRefreshes.get(normalizedKey);
    }
    if (refreshPromise) return refreshPromise;

    const buttons = typeof document !== 'undefined' && typeof document.querySelectorAll === 'function'
      ? Array.from(document.querySelectorAll(`[data-action="refresh-provider-quota"][data-provider="${targetProvider}"]`))
      : [];
    if (triggerButton && !buttons.includes(triggerButton)) buttons.push(triggerButton);

    buttons.forEach(btn => {
      btn.disabled = true;
      btn.classList.add('is-busy');
      btn.classList.add('is-spinning');
      const icon = btn.querySelector?.('.icon-refresh');
      icon?.classList.add('spinning');
    });

    const promise = Promise.resolve().then(async () => {
      const fetchAccounts = window.fetchAccounts || window.dashboardFetchAccounts;
      const refreshAccount = window.reloadAccountQuota;
      if (typeof refreshAccount !== 'function') {
        throw new Error('Quota refresh controller is not ready.');
      }
      if (!Array.isArray(window.cachedAccounts) || window.cachedAccounts.length === 0) {
        if (typeof fetchAccounts !== 'function' || await fetchAccounts() === false) {
          throw new Error('Stored account list unavailable.');
        }
      }

      const accounts = (window.cachedAccounts || []).filter(acc => isMatchingProvider(acc.provider, normalizedKey));
      const providerName = getProviderDisplayName(normalizedKey);

      if (accounts.length === 0) {
        buttons.forEach(btn => {
          btn.title = `Không có tài khoản ${providerName} nào để làm mới.`;
        });
        return { ok: true, total: 0, failed: [] };
      }

      const failed = [];
      for (const [index, account] of accounts.entries()) {
        try {
          const result = await refreshAccount(account, undefined, { silent: true });
          if (result?.ok === false) failed.push(account.id);
        } catch (error) {
          failed.push(account.id);
          console.warn(`Không thể làm mới quota tài khoản ${account.id}:`, error);
        }
        if (index < accounts.length - 1) {
          await new Promise(resolve => setTimeout(resolve, PROVIDER_REFRESH_GAP_MS));
        }
      }

      const fetchStats = window.fetchStats || window.dashboardFetchStats;
      if (typeof fetchStats === 'function') await fetchStats();

      buttons.forEach(btn => {
        btn.title = failed.length
          ? `Đã làm mới ${accounts.length - failed.length}/${accounts.length} tài khoản ${providerName}; ${failed.length} tài khoản chưa cập nhật được quota.`
          : `Đã làm mới quota ${accounts.length} tài khoản ${providerName}.`;
      });
      return { ok: failed.length === 0, total: accounts.length, failed };
    }).catch(error => {
      console.warn(`Không thể làm mới quota ${targetProvider}:`, error);
      buttons.forEach(btn => {
        btn.title = `Không thể làm mới quota ${getProviderDisplayName(targetProvider)}. Kiểm tra kết nối Local Server rồi thử lại.`;
      });
      return { ok: false };
    }).finally(() => {
      buttons.forEach(btn => {
        btn.disabled = false;
        btn.classList.remove('is-busy');
        btn.classList.remove('is-spinning');
        const icon = btn.querySelector?.('.icon-refresh');
        icon?.classList.remove('spinning');
      });
      activeProviderRefreshes.delete(normalizedKey);
    });

    activeProviderRefreshes.set(normalizedKey, promise);
    return promise;
  }

  function initSyncBridge() {
    const button = document.getElementById('btn-refresh');
    if (button && !boundButtons.has(button)) {
      boundButtons.add(button);
      button.addEventListener('click', executeRefreshFetch);
    }
    if (!delegationBound && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      delegationBound = true;
      document.addEventListener('click', (e) => {
        const btn = e.target?.closest?.('[data-action="refresh-provider-quota"]');
        if (!btn) return;
        e.preventDefault();
        const provider = btn.dataset?.provider;
        if (provider) executeProviderRefresh(provider, btn);
      });
    }
  }

  window.executeRefreshFetch = executeRefreshFetch;
  window.executeProviderRefresh = executeProviderRefresh;
  window.initSyncBridge = initSyncBridge;
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSyncBridge, { once: true });
  } else {
    initSyncBridge();
  }
})();
