/**
 * Agents AI Local — Accounts Controller
 * Quản lý tương tác người dùng, xử lý sự kiện qua Event Delegation và gọi API Mutations.
 */
(() => {
  'use strict';

  const BADGE_COOLDOWN_MS = 600;
  const accountActionCooldowns = new Map();
  const modeMutationSeq = new Map();
  const modeInflight = new Set();
  const ALLOWED_STATUS_ACTIONS = new Set(['switch', 'toggle', 'reset-cooldown', 'toggle-sticky', 'none']);
  const quotaRequests = new Map();
  const reloadSequences = new Map();

  const normProvider = prov => {
    if (typeof window.normalizeProvider === 'function') return window.normalizeProvider(prov);
    const p = String(prov || '').toLowerCase();
    return p === 'gpt' ? 'openai' : p;
  };
  const isApiAcc = acc => (typeof window.isApiAccountMode === 'function' ? window.isApiAccountMode(acc) : Boolean(acc && (acc.execution_mode ? acc.execution_mode === 'api' : acc.auth_type === 'api_key')));
  const getCachedAcc = id => (typeof window.findCachedAccount === 'function' ? window.findCachedAccount(id) : (Array.isArray(window.cachedAccounts) ? window.cachedAccounts.find(a => a && String(a.id) === String(id)) : null));

  function getAccountPoolElement(provider) {
    const poolId = `pool-${normProvider(provider)}`;
    const selector = `#${poolId}`;
    return window.findInView?.('accounts', selector)
      || window.findInView?.('overview', selector)
      || (typeof document !== 'undefined' ? document.getElementById?.(poolId) : null);
  }

  function findCardForAccount(accId, pool = null, oldCard = null) {
    const idStr = String(accId);
    const cardFromPool = pool
      ? Array.from(pool.querySelectorAll('.acc-card')).find(node => String(node.dataset.accId) === idStr)
      : null;
    return cardFromPool
      || (oldCard?.isConnected !== false ? oldCard : null)
      || (typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector(`.acc-card[data-acc-id="${idStr}"]`) : null);
  }

  // Single-flight by account, shared by card and header actions. Provider paths
  // remain separate below; never refresh unrelated accounts or change the pin.
  function reloadAccountQuota(acc, button, options = {}) {
    if (quotaRequests.has(acc.id)) return quotaRequests.get(acc.id);
    if (!button) {
      const pool = getAccountPoolElement(acc.provider);
      button = Array.from(pool?.querySelectorAll('[data-action="reload"]') || [])
        .find(node => node.dataset.accId === String(acc.id)) || document.createElement('button');
    }
    const pending = handleReload({ ...acc }, button, options).finally(() => quotaRequests.delete(acc.id));
    quotaRequests.set(acc.id, pending);
    return pending;
  }

  /** Commit an observation to the current card, never its detached predecessor. */
  function commitReloadedAccount(startedAccount, receivedAccount, oldCard, expectedSeq) {
    if (expectedSeq !== undefined && reloadSequences.get(startedAccount.id) !== expectedSeq) return false;
    const accounts = window.cachedAccounts;
    const index = Array.isArray(accounts) ? accounts.findIndex(item => item && item.id === startedAccount.id) : -1;
    if (index === -1 || receivedAccount.id !== startedAccount.id) return false;
    const current = accounts[index];
    if (current.email !== startedAccount.email || current.provider !== startedAccount.provider ||
      current.execution_mode !== startedAccount.execution_mode) return false;
    const account = { ...receivedAccount };
    // Only a full list can update all pin badges consistently across providers.
    for (const key of ['is_sticky', 'is_active_sticky', 'is_provider_sticky']) {
      if (Object.hasOwn(current, key)) account[key] = current[key];
      else delete account[key];
    }
    // A user mutation during refresh must not be reverted by the earlier GET.
    for (const key of ['status', 'source', 'execution_mode', 'email',
      'provider', 'label', 'priority', 'auth_type', 'user_prefix', 'base_url', 'api_endpoint_exact',
      'detected_tier', 'plan_name', 'cooldown_until', 'cooldown_reason']) {
      if (current[key] !== startedAccount[key]) account[key] = current[key];
    }
    if (current.quota?.billing_profile?.updated_at &&
      (!account.quota?.billing_profile?.updated_at || current.quota.billing_profile.updated_at > account.quota.billing_profile.updated_at)) {
      account.quota = { ...(account.quota || {}), billing_profile: current.quota.billing_profile };
    }
    accounts[index] = account;
    window.noteAccountQuotaCommit?.(account.id);
    const pool = getAccountPoolElement(account.provider);
    const card = findCardForAccount(account.id, pool, oldCard);
    let patched = false;
    if (card && typeof window.patchAccountCardQuota === 'function') {
      patched = window.patchAccountCardQuota(card, account);
    }
    if (!patched && card && typeof window.renderAccountCard === 'function') {
      if (typeof card.replaceWith === 'function') {
        card.replaceWith(window.renderAccountCard(account));
      } else if (card.parentNode && typeof card.parentNode.replaceChild === 'function') {
        card.parentNode.replaceChild(window.renderAccountCard(account), card);
      }
    }
    return true;
  }

  const CODEX_HOSTS = {
    codex_app: 'Codex App',
    antigravity_codex_extension: 'Codex extension trong Anti IDE',
    vscode_codex_extension: 'Codex extension trong VS Code'
  };

  const CODEX_CODE_MSGS = {
    codex_ide_host_unavailable: () => 'Chưa có nguồn Codex hoạt động. Hãy mở Codex App; nếu không dùng App, mở Codex extension trong Anti IDE hoặc VS Code.',
    codex_ide_owner_unavailable: () => 'Web Local chưa kết nối được nguồn quota Codex. Lỗi này không xác nhận tài khoản đã đăng xuất.',
    codex_ide_credential_required: () => 'Tài khoản đã lưu chưa có đủ định danh Codex để đối chiếu quota. Hãy kiểm tra thông tin tài khoản trong Web Local.',
    codex_ide_auth_required: src => `${src} chưa cung cấp phiên đăng nhập còn hiệu lực. Hãy kiểm tra đăng nhập tại nguồn này rồi tải lại.`,
    codex_ide_account_mismatch: (src, name) => `${src} đang đăng nhập tài khoản khác với "${name}". Quota không được gán sang tài khoản này.`,
    ide_quota_observation_changed: () => 'Tài khoản hoặc nguồn quota Codex vừa thay đổi. Hãy bấm Tải lại một lần nữa.',
    codex_quota_rate_limited: () => 'Dịch vụ hạn mức Codex đang giới hạn lượt đọc. Hãy chờ rồi tải lại.',
    codex_rate_limits_unavailable: src => `${src} chưa trả về dữ liệu hạn mức hợp lệ. Web Local giữ quota ở trạng thái chưa xác định.`,
    codex_quota_connection_failed: src => `Không đọc được dịch vụ hạn mức từ ${src}. Hãy kiểm tra kết nối rồi tải lại.`
  };

  const FINGERPRINT_MSGS = [
    {
      keys: ['401', 'unauthorized', 'token_revoked', 'invalidated oauth token', 'auth_required', 'credential_invalid', 'token_expired', 'chưa đăng nhập', 'chưa có token'],
      fn: name => `Tài khoản "${name}" chưa đăng nhập Codex hoặc phiên đăng nhập đã hết hạn.\n\nHãy đăng nhập đúng tài khoản này trong Codex App hoặc extension, sau đó quay lại Web Local và bấm "Tải lại".`
    },
    {
      keys: ['account_mismatch', 'không khớp'],
      fn: name => `Phiên Codex hiện tại không khớp với tài khoản "${name}".\n\nHãy đăng nhập đúng tài khoản trong Codex App hoặc extension rồi bấm "Tải lại" lần nữa.`
    },
    {
      keys: ['spawn_failed', 'not running', 'econnrefused'],
      fn: () => 'Không thể kết nối với Codex App hoặc extension để đọc Quota Live. Hãy mở hoặc khởi động lại Codex App hoặc extension rồi thử lại.'
    },
    {
      keys: ['timeout', 'quá hạn'],
      fn: () => 'Codex App hoặc extension chưa phản hồi kịp khi đọc Quota Live. Vui lòng chờ một chút rồi bấm "Tải lại" lần nữa.'
    }
  ];

  function getFriendlyGptReloadMessage(detail = {}, acc = {}) {
    const code = String(detail.code || detail.reason || '').toLowerCase();
    const raw = String(detail.message || detail.error || '').toLowerCase();
    const fingerprint = `${code} ${raw}`;
    const accountName = acc.label || acc.email || acc.id || 'GPT';
    const sourceName = CODEX_HOSTS[detail.ide_host] || 'nguồn Codex đang hoạt động';

    if (CODEX_CODE_MSGS[code]) return CODEX_CODE_MSGS[code](sourceName, accountName);

    for (const rule of FINGERPRINT_MSGS) {
      if (rule.keys.some(k => fingerprint.includes(k))) return rule.fn(accountName);
    }

    return `Không thể tải Quota Live của tài khoản "${accountName}". Hãy kiểm tra nguồn Codex đang hoạt động rồi thử lại.`;
  }

  async function handleToggleMode(acc, modeBadge, card) {
    const lastClickTime = accountActionCooldowns.get(`mode_${acc.id}`) || 0;
    const now = Date.now();

    if (modeInflight.has(acc.id) || now - lastClickTime < BADGE_COOLDOWN_MS || modeBadge.classList.contains('loading')) {
      return;
    }

    modeInflight.add(acc.id);
    const seq = (modeMutationSeq.get(acc.id) || 0) + 1;
    modeMutationSeq.set(acc.id, seq);
    accountActionCooldowns.set(`mode_${acc.id}`, now);
    modeBadge.classList.add('loading');
    const targetCard = card || modeBadge?.closest?.('.acc-card') || null;

    const normProv = normProvider(acc.provider);
    const isGemini = normProv === 'gemini';
    const currentMode = acc.execution_mode || (typeof window.getAccountMode === 'function' ? window.getAccountMode(acc.id) : 'web');
    const isTargetActive = currentMode === 'ide' || currentMode === 'cli';
    const nextMode = isTargetActive ? 'web' : (isGemini ? 'ide' : 'cli');
    const prevMode = currentMode;

    const resolveLiveCard = () => {
      if (targetCard && targetCard.isConnected !== false) return targetCard;
      return findCardForAccount(acc.id, getAccountPoolElement(acc.provider), targetCard);
    };

    // Instant optimistic update (0ms lag)
    acc.execution_mode = nextMode;
    const cachedAcc = getCachedAcc(acc.id);
    if (cachedAcc) cachedAcc.execution_mode = nextMode;
    if (typeof window.setAccountMode === 'function') {
      window.setAccountMode(acc.id, nextMode);
    }
    if (targetCard && typeof window.patchAccountCardQuota === 'function') {
      window.patchAccountCardQuota(targetCard, cachedAcc || acc);
    }

    try {
      // Gửi mutation lưu vào SQLite DB qua PATCH /api/accounts/:id/mode
      const res = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/mode`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ execution_mode: nextMode }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Lỗi máy chủ (HTTP ${res.status})`);
      }
    } catch (err) {
      console.error('Lỗi chuyển chế độ tài khoản:', err);
      // Revert optimistic change only if no newer mode mutation superseded this one
      if (modeMutationSeq.get(acc.id) === seq) {
        const liveAcc = getCachedAcc(acc.id) || acc;
        liveAcc.execution_mode = prevMode;
        if (typeof window.setAccountMode === 'function') {
          window.setAccountMode(acc.id, prevMode);
        }
        const liveCard = resolveLiveCard();
        if (liveCard && typeof window.patchAccountCardQuota === 'function') {
          window.patchAccountCardQuota(liveCard, liveAcc);
        }
      }
      alert(`Không thể đổi chế độ: ${err.message}`);
    } finally {
      modeInflight.delete(acc.id);
      modeBadge.classList.remove('loading');
      modeBadge.classList.add('cooling-down');
      setTimeout(() => modeBadge.classList.remove('cooling-down'), 150);
      const liveCard = resolveLiveCard();
      const liveBadge = liveCard && liveCard !== targetCard ? liveCard.querySelector?.('.interactive-mode-badge') : null;
      if (liveBadge && liveBadge !== modeBadge) {
        liveBadge.classList?.remove?.('loading');
      }
    }
  }

  async function refreshDashboard(withStats = false) {
    const fetchAccs = window.fetchAccounts || window.dashboardFetchAccounts;
    if (typeof fetchAccs === 'function') await fetchAccs();
    if (withStats) {
      const fetchStats = window.fetchStats || window.dashboardFetchStats;
      if (typeof fetchStats === 'function') fetchStats();
    }
  }

  async function handleStatusAction(acc, statusBadge, actionType) {
    if (actionType === 'none') return;
    const lastAction = accountActionCooldowns.get(acc.id) || 0;
    const now = Date.now();

    if (now - lastAction < BADGE_COOLDOWN_MS || statusBadge.classList.contains('loading')) {
      return;
    }

    accountActionCooldowns.set(acc.id, now);
    statusBadge.classList.add('loading');

    // Guard: chỉ ghim tài khoản có Cookie/Session hợp lệ; không áp dụng cho thao tác hủy ghim.
    const isCurrentlySticky = Boolean(acc.is_sticky || acc.is_active_sticky);
    const isPinningAction = actionType === 'switch' || (actionType === 'toggle-sticky' && !isCurrentlySticky);
    if (isPinningAction && acc.status === 'expired') {
      const normProv = normProvider(acc.provider);
      const providerMeta = {
        openai: { name: 'ChatGPT Web', tabUrl: 'chatgpt.com' },
        gemini: { name: 'Google Gemini', tabUrl: 'gemini.google.com' },
        claude: { name: 'Claude Web', tabUrl: 'claude.ai' },
      }[normProv] || { name: normProv, tabUrl: '' };
      alert(`Tài khoản "${acc.label || acc.id}" (${providerMeta.name}) hiện đang HẾT HẠN COOKIE hoặc chưa có phiên hợp lệ.\n\nVui lòng mở đúng tab ${providerMeta.tabUrl} của tài khoản này trên Chrome và bấm "Đồng bộ" từ Tiện ích mở rộng trước khi Ghim!`);
      statusBadge.classList.remove('loading');
      return;
    }

    const defaultTextElem = statusBadge.querySelector('.default-text');
    const originalText = defaultTextElem ? defaultTextElem.innerText : '';
    if (defaultTextElem) defaultTextElem.innerText = 'Đang xử lý...';

    try {
      const endpoint = `/api/accounts/${encodeURIComponent(acc.id)}/${actionType}`;
      const res = await fetch(endpoint, { method: 'POST' });

      if (res.ok) {
        await refreshDashboard(actionType === 'switch' || actionType === 'toggle-sticky');
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Thao tác không thành công.');
        if (defaultTextElem) defaultTextElem.innerText = originalText;
      }
    } catch (err) {
      alert(`Lỗi kết nối: ${err.message}`);
      if (defaultTextElem) defaultTextElem.innerText = originalText;
    } finally {
      statusBadge.classList.remove('loading');
      statusBadge.classList.add('cooling-down');
      setTimeout(() => statusBadge.classList.remove('cooling-down'), 200);
    }
  }

  function handleEdit(acc) {
    if (typeof window.openAccountModal === 'function') {
      window.openAccountModal('edit', acc);
    }
  }

  async function handleDelete(acc, btnDelete) {
    const accName = acc.label || acc.id;
    if (!confirm(`Bạn có chắc chắn muốn xóa tài khoản "${accName}" (ID: ${acc.id}) khỏi hệ thống?`)) {
      return;
    }

    try {
      btnDelete.disabled = true;
      btnDelete.innerHTML = '<span>Đang xóa...</span>';
      const res = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}`, {
        method: 'DELETE'
      });

      if (res.ok) {
        accountActionCooldowns.delete(acc.id);
        accountActionCooldowns.delete(`mode_${acc.id}`);
        modeMutationSeq.delete(acc.id);
        await refreshDashboard(false);
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Không thể xóa tài khoản. Vui lòng thử lại.');
        btnDelete.disabled = false;
        btnDelete.innerHTML = `${window.ACCOUNT_ICONS?.delete || ''}<span>Xóa</span>`;
      }
    } catch (err) {
      alert(`Lỗi kết nối khi xóa tài khoản: ${err.message}`);
      btnDelete.disabled = false;
      btnDelete.innerHTML = `${window.ACCOUNT_ICONS?.delete || ''}<span>Xóa</span>`;
    }
  }

  /**
   * Reset a supported Web conversation after manual UI intent.
   * Reset a Web or API conversation after manual UI intent.
   * Prompts the user for confirmation. If confirmed, clears the session and terminates
   * any active processes/leases associated with the account.
   * @param {Object} acc Current cached account with explicit transport precedence.
   * @param {HTMLButtonElement} btnReset The selected account's reset control.
   * @returns {Promise<void>}
   */
  async function handleResetSession(acc, btnReset) {
    const isApi = isApiAcc(acc);
    const accName = acc.label || acc.id;
    const provider = normProvider(acc.provider);
    const providerNames = { openai: 'ChatGPT', claude: 'Claude', gemini: 'Gemini' };
    const providerName = providerNames[provider] || provider.toUpperCase();

    const isSticky = Boolean(acc.is_sticky || (window.getGlobalStickyAccountId && window.getGlobalStickyAccountId() === acc.id));
    const confirmMsg = isApi
      ? `Bạn có chắc chắn muốn làm mới phiên và bắt đầu Chat mới cho tài khoản "${accName}" (${providerName} API)${isSticky ? ' [Đang Ghim]' : ''}?\n\nThao tác này sẽ xóa toàn bộ dữ liệu phiên chat và dừng toàn bộ tiến trình đang xử lý của tài khoản này.`
      : `Bạn có chắc chắn muốn tạo Chat mới cho tài khoản "${accName}" (${providerName})${isSticky ? ' [Đang Ghim]' : ''}?\n\nThao tác này sẽ xóa session cũ và dừng các tác vụ/khóa đang treo (nếu có) của tài khoản này để bắt đầu phiên mới.`;

    if (!confirm(confirmMsg)) {
      return;
    }

    btnReset.disabled = true;
    if (btnReset.dataset) btnReset.dataset.resetInflight = '1';
    btnReset.innerHTML = '<span>Đang reset...</span>';

    const finishResetBtn = () => {
      if (btnReset.dataset) delete btnReset.dataset.resetInflight;
      btnReset.disabled = false;
      btnReset.innerHTML = `${window.ACCOUNT_ICONS?.chat || ''}<span>Chat mới</span>`;
    };

    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/reset-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed: true, terminate_active: true })
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        btnReset.innerHTML = '<span>✅ Đã reset</span>';
        setTimeout(finishResetBtn, 1500);
      } else {
        alert(data.error || 'Không thể reset session. Vui lòng thử lại.');
        finishResetBtn();
      }
    } catch (err) {
      alert(`Lỗi kết nối: ${err.message}`);
      finishResetBtn();
    }
  }

  async function fetchUpdatedAccount(accId) {
    const res = await fetch(`/api/accounts/${encodeURIComponent(accId)}?skip_live=1`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    if (data.account && Object.hasOwn(data, 'active_id')) {
      const active = window.cachedAccounts?.find(item => item.is_sticky || item.is_active_sticky);
      if (data.active_id !== (active?.id ?? null)) {
        await window.fetchAccounts?.({ background: true });
      }
    }
    return data.account || data;
  }

  /**
   * Tải quota đúng email trên thẻ; lựa chọn ở Cockpit không thay đổi đích này.
   * @param {object} acc - Tài khoản gắn với nút Tải lại.
   * @param {HTMLButtonElement} btnReload - Nút được khóa đến khi đọc xong.
   * @returns {Promise<void>}
   */
  async function handleReload(acc, btnReload, { silent = false } = {}) {
    if (btnReload.classList.contains('is-spinning') || btnReload.disabled) return { ok: false, skipped: true };
    const notify = message => { if (!silent) alert(message); };
    btnReload.classList.add('is-spinning');
    btnReload.disabled = true;

    const seq = (reloadSequences.get(acc.id) || 0) + 1;
    reloadSequences.set(acc.id, seq);

    const card = btnReload.closest('.acc-card');
    const provider = normProvider(acc.provider);
    const isGemini = provider === 'gemini';
    const isOpenAI = provider === 'openai';
    const isCookie = acc.auth_type === 'cli_token' || acc.auth_type === 'cookie' || acc.auth_type === 'web_cookie';
    const currentMode = acc.execution_mode || (typeof window.getAccountMode === 'function' ? window.getAccountMode(acc.id) : 'web');
    const isIdeOrCli = currentMode === 'ide' || currentMode === 'cli';

    const isApi = isApiAcc(acc);
    let syncedSiblingIds = [];

    try {
      if (isApi) {
        // Local usage refresh only: no browser sync or billable probe.
        const usageRes = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/quota`, { cache: 'no-store' });
        if (!usageRes.ok) throw new Error('Không thể tải thống kê sử dụng API.');
        const usageData = typeof usageRes.json === 'function' ? await usageRes.json().catch(() => ({})) : {};
        if (Array.isArray(usageData?.synced_sibling_ids)) syncedSiblingIds = usageData.synced_sibling_ids;
      } else if (isOpenAI && isIdeOrCli) {
        // Quota is an account observation, not an execution request. Any
        // previously authenticated Codex App hoặc extension account may refresh it; only
        // model-router execution remains restricted to global_sticky.
        const quotaRes = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/codex-quota`, { cache: 'no-store' });
        if (!quotaRes.ok) {
          const detail = await quotaRes.json().catch(() => ({}));
          const error = new Error(detail.message || detail.code || 'Không thể đọc Quota Live từ Codex App Server.');
          error.userMessage = getFriendlyGptReloadMessage(detail, acc);
          throw error;
        }
      } else if (isGemini && isIdeOrCli) {
        const targetEmail = String(acc.email || acc.ide_quota?.email || '').trim().toLowerCase();
        if (!targetEmail) throw new Error('EMAIL_REQUIRED: Chưa cấu hình email tài khoản Gemini IDE.');
        const quotaRes = await fetch(`/api/dashboard/ide-quota?force=1&target_email=${encodeURIComponent(targetEmail)}`, { cache: 'no-store' });
        const quota = await quotaRes.json().catch(() => ({}));
        if (!quotaRes.ok || String(quota.email || '').toLowerCase() !== targetEmail || quota.refresh_error ||
          !['live_google_api', 'live_language_server'].includes(quota.source)) {
          throw new Error(quota.refresh_error || 'Không nhận được Quota Live của đúng tài khoản Gemini IDE.');
        }
      } else if ((isOpenAI && currentMode === 'web') || isCookie) {
        // 3. Chế độ Web với Session Cookies: Gửi event cho Extension đồng bộ đúng tài khoản này
        if (provider === 'openai') {
          if (!acc.email) {
            notify(`Tài khoản "${acc.label || acc.id}" chưa có email liên kết ChatGPT. Hãy đồng bộ đúng tài khoản từ Extension trước.`);
            btnReload.classList.remove('is-spinning');
            btnReload.disabled = false;
            return { ok: false, error: 'ACCOUNT_NOT_SYNCED' };
          }
        }

        const targetPrefix = isGemini
          ? (btnReload.dataset.userPrefix || acc.user_prefix || '')
          : (acc.user_prefix || '');

        if (isGemini && !targetPrefix) {
          notify(`Tài khoản "${acc.label || acc.id}" chưa có session index (/u/N). Hãy đồng bộ đúng tab Google trước.`);
          btnReload.classList.remove('is-spinning');
          btnReload.disabled = false;
          return { ok: false, error: 'SESSION_PREFIX_REQUIRED' };
        }

        await new Promise((resolve, reject) => {
          const syncRequestId = `gpt-quota:${acc.id}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
          const EXTENSION_SYNC_TIMEOUT_MS = 15000;
          const timer = setTimeout(() => {
            window.removeEventListener('AGENTS_AI_SYNC_COMPLETED', onSyncDone);
            reject(new Error('QUOTA_SYNC_TIMEOUT: Extension chưa xác nhận quota tài khoản này sau 15 giây.'));
          }, EXTENSION_SYNC_TIMEOUT_MS);

          function onSyncDone(e) {
            const detail = e?.detail || {};
            if (detail.requestId !== syncRequestId) return;
            clearTimeout(timer);
            window.removeEventListener('AGENTS_AI_SYNC_COMPLETED', onSyncDone);
            if (detail.success === false || detail.status === 'mismatch' ||
              ['MISMATCH_ACCOUNT', 'ACCOUNT_NOT_SYNCED', 'IDENTITY_UNKNOWN', 'NO_CURRENT_WINDOW'].includes(detail.reason)) {
              reject(new Error(detail.message || detail.error || detail.reason || 'Quota sync failed.'));
              return;
            }
            resolve();
          }

          window.addEventListener('AGENTS_AI_SYNC_COMPLETED', onSyncDone);

          window.dispatchEvent(new CustomEvent('AGENTS_AI_FORCE_SYNC', {
            detail: {
              provider,
              userPrefix: targetPrefix,
              accountId: acc.id,
              requestId: syncRequestId
            }
          }));
        });
      } else {
        // 4. Chế độ Web với API Key: Tải lại quota rolling của riêng tài khoản này
        const usageRes = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/quota`, { cache: 'no-store' });
        if (!usageRes.ok) throw new Error('Không thể tải quota tài khoản này.');
      }

      // ── CẬP NHẬT RIÊNG CHO DUY NHẤT TÀI KHOẢN NÀY (Single Account Target Update) ──
      const updatedAcc = await fetchUpdatedAccount(acc.id);
      if (!updatedAcc) throw new Error('Account read failed after quota refresh.');
      if (reloadSequences.get(acc.id) !== seq) return { ok: false, skipped: true };
      if (!commitReloadedAccount(acc, updatedAcc, card, seq)) return { ok: false, skipped: true };
      if (syncedSiblingIds.length > 0 && updatedAcc?.quota?.token_quota) {
        const tokenQuota = updatedAcc.quota.token_quota;
        const observedAt = updatedAcc.quota.observed_at || Date.now();
        for (const sibId of syncedSiblingIds) {
          const sib = getCachedAcc(sibId);
          if (!sib || sib.id === updatedAcc.id) continue;
          sib.quota = sib.quota || {};
          sib.quota.token_quota = tokenQuota;
          sib.quota.observed_at = observedAt;
          sib.quota.billing = {
            ...(sib.quota.billing || {}),
            cost_usd: tokenQuota.used_cny,
            currency: 'CNY',
            group: tokenQuota.group,
            cost_known: true,
            is_live_gateway: true,
          };
          const sibPool = getAccountPoolElement(sib.provider);
          const sibCard = findCardForAccount(sib.id, sibPool);
          if (sibCard && typeof window.patchAccountCardQuota === 'function') {
            window.patchAccountCardQuota(sibCard, sib);
          }
        }
      }
      return { ok: true };
    } catch (err) {
      console.warn('Lỗi khi tải lại tài khoản:', err);
      if (isOpenAI && !silent) {
        alert(err.userMessage || getFriendlyGptReloadMessage({ message: err.message }, acc));
      } else if (isGemini && isIdeOrCli) {
        btnReload.title = err.message;
      } else if (isCookie && !silent) {
        alert(err.userMessage || err.message);
      }
      // Backend removes an unusable live observation on failure. Refresh the
      // card so an old percentage cannot remain visible as "IDE Live".
      try {
        const safeAccount = await fetchUpdatedAccount(acc.id);
        if (safeAccount && reloadSequences.get(acc.id) === seq) commitReloadedAccount(acc, safeAccount, card, seq);
      } catch (refreshErr) {
        console.warn('Không thể làm mới trạng thái N/A sau lỗi Quota Live:', refreshErr);
      }
      return { ok: false, error: err.message };
    } finally {
      setTimeout(() => {
        btnReload.classList.remove('is-spinning');
        btnReload.disabled = false;
      }, 300);
    }
  }

  function bindAccountPoolEvents(containerEl) {
    if (!containerEl || containerEl.dataset.delegationBound) return;
    containerEl.dataset.delegationBound = 'true';

    containerEl.addEventListener('click', (e) => {
      const card = e.target.closest('.acc-card');
      if (!card || !containerEl.contains(card)) return;

      const accId = card.dataset.accId;
      if (!accId) return;

      const acc = getCachedAcc(accId);
      if (!acc) return;

      const trigger = e.target.closest('[data-action]');
      if (trigger && containerEl.contains(trigger)) {
        e.stopPropagation();
        const action = trigger.dataset.action;
        switch (action) {
          case 'toggle-mode': return handleToggleMode(acc, trigger, card);
          case 'status': {
            const actionType = trigger.dataset.actionType || 'none';
            if (ALLOWED_STATUS_ACTIONS.has(actionType)) handleStatusAction(acc, trigger, actionType);
            return;
          }
          case 'edit': return handleEdit(acc);
          case 'delete': return handleDelete(acc, trigger);
          case 'reset-session': return handleResetSession(acc, trigger);
          case 'reload': return reloadAccountQuota(acc, trigger);
        }
        return;
      }

      // Nhấp vào thân thẻ: Nếu tài khoản đang ở chế độ API thì mở Modal chi tiết Gateway
      if (isApiAcc(acc)) {
        e.stopPropagation();
        if (typeof window.openApiInfoModal === 'function') {
          window.openApiInfoModal(acc);
        }
      }
    });
  }

  window.bindAccountPoolEvents = bindAccountPoolEvents;
  window.reloadAccountQuota = reloadAccountQuota;
  window.commitReloadedAccount = commitReloadedAccount;
  window.handleToggleMode = handleToggleMode;
})();
