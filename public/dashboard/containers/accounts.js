/**
 * Agents AI Local — Account Pool Container & Orchestrator
 * Điều phối nạp dữ liệu tài khoản, quản lý cache/mode và render các nhóm pool.
 */
(() => {
  'use strict';

  // Quản lý chế độ hiển thị: 'web' hoặc 'ide'
  const accountModeMap = new Map();
  const getAccountMode = (accId) => {
    if (accountModeMap.has(accId)) return accountModeMap.get(accId);
    const cached = Array.isArray(window.cachedAccounts) ? window.cachedAccounts.find(a => a && a.id === accId) : null;
    if (cached && cached.execution_mode) {
      accountModeMap.set(accId, cached.execution_mode);
      return cached.execution_mode;
    }
    try {
      const local = localStorage.getItem(`acc_mode_${accId}`);
      if (local) return local;
    } catch { }
    return 'web';
  };
  const setAccountMode = (accId, mode) => {
    accountModeMap.set(accId, mode);
    try {
      localStorage.setItem(`acc_mode_${accId}`, mode);
    } catch { }
  };
  window.getAccountMode = getAccountMode;
  window.setAccountMode = setAccountMode;

  let cachedAccounts = [];
  window.cachedAccounts = cachedAccounts;
  const quotaRevisions = new Map();
  let listGeneration = 0;
  // Per-card commits invalidate only their quota fields in older list responses.
  // Account configuration/status still comes from the list, not a stale card.
  window.noteAccountQuotaCommit = id => quotaRevisions.set(id, (quotaRevisions.get(id) || 0) + 1);

  const getTargetEl = (selector) => {
    if (typeof window.findInView === 'function') {
      return window.findInView('accounts', selector) || window.findInView('overview', selector);
    }
    return document.querySelector(selector);
  };

  async function fetchAccounts({ background = false } = {}) {
    const generation = ++listGeneration;
    const startedRevisions = new Map(quotaRevisions);
    const poolGemini = getTargetEl('#pool-gemini');
    const poolClaude = getTargetEl('#pool-claude');
    const poolOpenai = getTargetEl('#pool-openai');

    try {
      // Page load/F5 reads persisted observations only; never fans out to providers.
      const res = await fetch('/api/accounts?skip_live=1', { cache: 'no-store' });
      if (!res.ok) throw new Error('API accounts không khả dụng');
      const data = await res.json();
      if (generation !== listGeneration) return false;
      const accounts = (Array.isArray(data) ? data : (data.accounts || [])).map(account => {
        if ((quotaRevisions.get(account.id) || 0) === (startedRevisions.get(account.id) || 0)) return account;
        const current = window.cachedAccounts.find(item => item.id === account.id);
        if (!current || current.email !== account.email || current.provider !== account.provider ||
            current.execution_mode !== account.execution_mode) return account;
        const merged = { ...account };
        for (const key of ['quota', 'ide_quota', 'is_native', 'is_live_active']) {
          if (Object.hasOwn(current, key)) merged[key] = current[key];
          else delete merged[key];
        }
        return merged;
      });
      cachedAccounts = accounts;
      window.cachedAccounts = accounts;
      for (const id of quotaRevisions.keys()) {
        if (!accounts.some(account => account.id === id)) quotaRevisions.delete(id);
      }

      renderAccounts(accounts);
      return true;
    } catch (err) {
      if (generation !== listGeneration) return false;
      console.warn('Lỗi tải danh sách tài khoản:', err);
      const errHtml = '<div class="loading-box">Không thể tải dữ liệu tài khoản từ Bridge Server.</div>';
      if (background) return false;
      if (poolGemini) poolGemini.innerHTML = errHtml;
      if (poolClaude) poolClaude.innerHTML = errHtml;
      if (poolOpenai) poolOpenai.innerHTML = errHtml;
      return false;
    }
  }

  function renderAccounts(accounts) {
    const poolGemini = getTargetEl('#pool-gemini');
    const poolClaude = getTargetEl('#pool-claude');
    const poolOpenai = getTargetEl('#pool-openai');
    const valAccountsCount = getTargetEl('#val-accounts-count');
    const valCooldownCount = getTargetEl('#val-cooldown-count');
    const statActiveBadge = getTargetEl('#stat-active-badge');

    // Document Fragments tối ưu I/O DOM
    const fragGemini = document.createDocumentFragment();
    const fragClaude = document.createDocumentFragment();
    const fragOpenai = document.createDocumentFragment();

    let activeCount = 0;
    let cooldownCount = 0;

    accounts.forEach((acc) => {
      const isCooldown = acc.status === 'cooldown';
      const isDisabled = acc.status === 'disabled';
      const isExpired = acc.status === 'expired';
      const provider = String(acc.provider || '').toLowerCase();

      if (!isDisabled && !isCooldown && !isExpired) {
        activeCount++;
      }
      if (isCooldown) {
        cooldownCount++;
      }

      if (typeof window.renderAccountCard === 'function') {
        const card = window.renderAccountCard(acc);
        if (provider === 'gemini') {
          fragGemini.appendChild(card);
        } else if (provider === 'claude') {
          fragClaude.appendChild(card);
        } else if (provider === 'openai' || provider === 'gpt') {
          fragOpenai.appendChild(card);
        }
      }
    });

    // Cập nhật DOM 1 lần duy nhất cho mỗi pool
    if (poolGemini) {
      poolGemini.replaceChildren(fragGemini);
      if (!poolGemini.children.length) {
        poolGemini.innerHTML = '<div class="loading-box">Chưa có tài khoản Gemini nào trong pool.</div>';
      }
      if (typeof window.bindAccountPoolEvents === 'function') {
        window.bindAccountPoolEvents(poolGemini);
      }
    }

    if (poolClaude) {
      poolClaude.replaceChildren(fragClaude);
      if (!poolClaude.children.length) {
        poolClaude.innerHTML = '<div class="loading-box">Chưa có tài khoản Claude nào trong pool.</div>';
      }
      if (typeof window.bindAccountPoolEvents === 'function') {
        window.bindAccountPoolEvents(poolClaude);
      }
    }

    if (poolOpenai) {
      poolOpenai.replaceChildren(fragOpenai);
      if (!poolOpenai.children.length) {
        poolOpenai.innerHTML = '<div class="loading-box">Chưa có tài khoản OpenAI nào trong pool.</div>';
      }
      if (typeof window.bindAccountPoolEvents === 'function') {
        window.bindAccountPoolEvents(poolOpenai);
      }
    }

    if (typeof updateAllCountdowns === 'function') {
      updateAllCountdowns();
    }

    if (valAccountsCount) valAccountsCount.innerText = activeCount;
    if (statActiveBadge) statActiveBadge.innerText = `${activeCount} Sẵn Sàng`;
    if (valCooldownCount) valCooldownCount.innerText = `${cooldownCount} tài khoản cooldown`;
  }

  window.fetchAccounts = fetchAccounts;
  window.renderAccounts = renderAccounts;
  window.dashboardFetchAccounts = fetchAccounts;
})();
