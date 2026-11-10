/**
 * Agents AI Local — Accounts Controller
 * Quản lý tương tác người dùng, xử lý sự kiện qua Event Delegation và gọi API Mutations.
 */
(() => {
  'use strict';

  const BADGE_COOLDOWN_MS = 600;
  const accountActionCooldowns = new Map();
  const quotaRequests = new Map();

  // Single-flight by account, shared by card and header actions. Provider paths
  // remain separate below; never refresh unrelated accounts or change the pin.
  function reloadAccountQuota(acc, button, options = {}) {
    if (quotaRequests.has(acc.id)) return quotaRequests.get(acc.id);
    if (!button) {
      const provider = String(acc.provider || '').toLowerCase();
      const poolId = `pool-${provider === 'gpt' ? 'openai' : provider}`;
      const pool = window.findInView?.('accounts', `#${poolId}`)
        || window.findInView?.('overview', `#${poolId}`) || document.getElementById(poolId);
      button = Array.from(pool?.querySelectorAll('[data-action="reload"]') || [])
        .find(node => node.dataset.accId === String(acc.id)) || document.createElement('button');
    }
    const pending = handleReload({ ...acc }, button, options).finally(() => quotaRequests.delete(acc.id));
    quotaRequests.set(acc.id, pending);
    return pending;
  }

  /** Commit an observation to the current card, never its detached predecessor. */
  function commitReloadedAccount(startedAccount, receivedAccount, oldCard) {
    const accounts = window.cachedAccounts;
    const index = Array.isArray(accounts) ? accounts.findIndex(item => item.id === startedAccount.id) : -1;
    if (index === -1 || receivedAccount.id !== startedAccount.id) return false;
    const current = accounts[index];
    if (current.email !== startedAccount.email || current.provider !== startedAccount.provider ||
      current.execution_mode !== startedAccount.execution_mode) return false;
    const account = { ...receivedAccount };
    // A user mutation during refresh must not be reverted by the earlier GET.
    for (const key of ['status', 'source', 'is_sticky', 'is_active_sticky', 'execution_mode', 'email',
      'provider', 'label', 'priority', 'auth_type', 'user_prefix', 'base_url', 'api_endpoint_exact',
      'detected_tier', 'plan_name']) {
      if (current[key] !== startedAccount[key]) account[key] = current[key];
    }
    accounts[index] = account;
    window.noteAccountQuotaCommit?.(account.id);
    const normProvider = String(account.provider || '').toLowerCase();
    const provider = normProvider === 'gpt' ? 'openai' : normProvider;
    const selector = `#pool-${provider}`;
    const pool = window.findInView?.('accounts', selector) || window.findInView?.('overview', selector)
      || (typeof document !== 'undefined' ? document.getElementById?.(`pool-${provider}`) : null);
    const cardFromPool = pool
      ? Array.from(pool.querySelectorAll('.acc-card')).find(node => String(node.dataset.accId) === String(account.id))
      : null;
    const card = cardFromPool || (oldCard?.isConnected !== false ? oldCard : null);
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

  function getFriendlyGptReloadMessage(detail = {}, acc = {}) {
    const code = String(detail.code || detail.reason || '').toLowerCase();
    const raw = String(detail.message || detail.error || '').toLowerCase();
    const fingerprint = `${code} ${raw}`;
    const accountName = acc.label || acc.email || acc.id || 'GPT';

    const hosts = { codex_app: 'Codex App', antigravity_codex_extension: 'Codex extension trong Anti IDE', vscode_codex_extension: 'Codex extension trong VS Code' };
    const sourceName = hosts[detail.ide_host] || 'nguồn Codex đang hoạt động';
    if (code === 'codex_ide_host_unavailable') return 'Chưa có nguồn Codex hoạt động. Hãy mở Codex App; nếu không dùng App, mở Codex extension trong Anti IDE hoặc VS Code.';
    if (code === 'codex_ide_owner_unavailable') return 'Web Local chưa kết nối được nguồn quota Codex. Lỗi này không xác nhận tài khoản đã đăng xuất.';
    if (code === 'codex_ide_credential_required') return 'Tài khoản đã lưu chưa có đủ định danh Codex để đối chiếu quota. Hãy kiểm tra thông tin tài khoản trong Web Local.';
    if (code === 'codex_ide_auth_required') return sourceName + ' chưa cung cấp phiên đăng nhập còn hiệu lực. Hãy kiểm tra đăng nhập tại nguồn này rồi tải lại.';
    if (code === 'codex_ide_account_mismatch') return sourceName + ' đang đăng nhập tài khoản khác với "' + accountName + '". Quota không được gán sang tài khoản này.';
    if (code === 'ide_quota_observation_changed') return 'Tài khoản hoặc nguồn quota Codex vừa thay đổi. Hãy bấm Tải lại một lần nữa.';
    if (code === 'codex_quota_rate_limited') return 'Dịch vụ hạn mức Codex đang giới hạn lượt đọc. Hãy chờ rồi tải lại.';
    if (code === 'codex_rate_limits_unavailable') return sourceName + ' chưa trả về dữ liệu hạn mức hợp lệ. Web Local giữ quota ở trạng thái chưa xác định.';
    if (code === 'codex_quota_connection_failed') return 'Không đọc được dịch vụ hạn mức từ ' + sourceName + '. Hãy kiểm tra kết nối rồi tải lại.';


    if (
      fingerprint.includes('401') ||
      fingerprint.includes('unauthorized') ||
      fingerprint.includes('token_revoked') ||
      fingerprint.includes('invalidated oauth token') ||
      fingerprint.includes('auth_required') ||
      fingerprint.includes('credential_invalid') ||
      fingerprint.includes('token_expired') ||
      fingerprint.includes('chưa đăng nhập') ||
      fingerprint.includes('chưa có token')
    ) {
      return `Tài khoản "${accountName}" chưa đăng nhập Codex hoặc phiên đăng nhập đã hết hạn.\n\nHãy đăng nhập đúng tài khoản này trong Codex App hoặc extension, sau đó quay lại Web Local và bấm "Tải lại".`;
    }

    if (fingerprint.includes('account_mismatch') || fingerprint.includes('không khớp')) {
      return `Phiên Codex hiện tại không khớp với tài khoản "${accountName}".\n\nHãy đăng nhập đúng tài khoản trong Codex App hoặc extension rồi bấm "Tải lại" lần nữa.`;
    }

    if (fingerprint.includes('spawn_failed') || fingerprint.includes('not running') || fingerprint.includes('econnrefused')) {
      return 'Không thể kết nối với Codex App hoặc extension để đọc Quota Live. Hãy mở hoặc khởi động lại Codex App hoặc extension rồi thử lại.';
    }

    if (fingerprint.includes('timeout') || fingerprint.includes('quá hạn')) {
      return 'Codex App hoặc extension chưa phản hồi kịp khi đọc Quota Live. Vui lòng chờ một chút rồi bấm "Tải lại" lần nữa.';
    }

    return `Không thể tải Quota Live của tài khoản "${accountName}". Hãy kiểm tra nguồn Codex đang hoạt động rồi thử lại.`;
  }

  async function handleToggleMode(acc, modeBadge, card) {
    const lastClickTime = accountActionCooldowns.get(`mode_${acc.id}`) || 0;
    const now = Date.now();

    if (now - lastClickTime < BADGE_COOLDOWN_MS || modeBadge.classList.contains('loading')) {
      return;
    }

    accountActionCooldowns.set(`mode_${acc.id}`, now);
    modeBadge.classList.add('loading');
    const targetCard = card || modeBadge?.closest?.('.acc-card') || null;

    const isGemini = String(acc.provider || '').toLowerCase() === 'gemini';
    const currentMode = acc.execution_mode || (typeof window.getAccountMode === 'function' ? window.getAccountMode(acc.id) : 'web');
    const isTargetActive = currentMode === 'ide' || currentMode === 'cli';
    const nextMode = isTargetActive ? 'web' : (isGemini ? 'ide' : 'cli');
    const prevMode = currentMode;

    // Instant optimistic update (0ms lag)
    acc.execution_mode = nextMode;
    if (typeof window.setAccountMode === 'function') {
      window.setAccountMode(acc.id, nextMode);
    }
    if (targetCard && typeof window.patchAccountCardQuota === 'function') {
      window.patchAccountCardQuota(targetCard, acc);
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
      // Revert optimistic change on network failure
      acc.execution_mode = prevMode;
      if (typeof window.setAccountMode === 'function') {
        window.setAccountMode(acc.id, prevMode);
      }
      if (targetCard && typeof window.patchAccountCardQuota === 'function') {
        window.patchAccountCardQuota(targetCard, acc);
      }
      alert(`Không thể đổi chế độ: ${err.message}`);
    } finally {
      modeBadge.classList.remove('loading');
      modeBadge.classList.add('cooling-down');
      setTimeout(() => modeBadge.classList.remove('cooling-down'), 150);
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

    // Guard: chỉ ghim tài khoản có Cookie/Session hợp lệ; tài khoản hiện tại không có thao tác hủy ghim.
    const isPinningAction = actionType === 'switch' || (actionType === 'toggle-sticky' && !acc.is_sticky);
    if (isPinningAction && acc.status === 'expired') {
      const providerName = acc.provider === 'openai' ? 'ChatGPT Web' : (acc.provider === 'gemini' ? 'Google Gemini' : 'Claude Web');
      const tabUrl = acc.provider === 'openai' ? 'chatgpt.com' : (acc.provider === 'gemini' ? 'gemini.google.com' : 'claude.ai');
      alert(`Tài khoản "${acc.label || acc.id}" (${providerName}) hiện đang HẾT HẠN COOKIE hoặc chưa có phiên hợp lệ.\n\nVui lòng mở đúng tab ${tabUrl} của tài khoản này trên Chrome và bấm "Đồng bộ" từ Tiện ích mở rộng trước khi Ghim!`);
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
        const fetchAccs = window.fetchAccounts || window.dashboardFetchAccounts;
        if (typeof fetchAccs === 'function') {
          await fetchAccs();
        }
        if (actionType === 'switch' || actionType === 'toggle-sticky') {
          const fetchStats = window.fetchStats || window.dashboardFetchStats;
          if (typeof fetchStats === 'function') {
            fetchStats();
          }
        }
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
        const fetchAccs = window.fetchAccounts || window.dashboardFetchAccounts;
        if (typeof fetchAccs === 'function') {
          await fetchAccs();
        }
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
    const isApi = acc.execution_mode === 'api' || (!acc.execution_mode && acc.auth_type === 'api_key');
    const accName = acc.label || acc.id;
    const provider = String(acc.provider || '').toLowerCase();
    const providerName = provider === 'openai' ? 'ChatGPT' : (provider === 'claude' ? 'Claude' : (provider === 'gemini' ? 'Gemini' : provider.toUpperCase()));

    const isSticky = Boolean(acc.is_sticky || (window.getGlobalStickyAccountId && window.getGlobalStickyAccountId() === acc.id));
    const confirmMsg = isApi
      ? `Bạn có chắc chắn muốn làm mới phiên và bắt đầu Chat mới cho tài khoản "${accName}" (${providerName} API)${isSticky ? ' [Đang Ghim]' : ''}?\n\nThao tác này sẽ xóa toàn bộ dữ liệu phiên chat và dừng toàn bộ tiến trình đang xử lý của tài khoản này.`
      : `Bạn có chắc chắn muốn tạo Chat mới cho tài khoản "${accName}" (${providerName})?\n\nThao tác này sẽ làm mới cuộc trò chuyện trên Web (xóa session cũ, bắt đầu phiên mới).`;

    if (!confirm(confirmMsg)) {
      return;
    }

    btnReset.disabled = true;
    btnReset.innerHTML = '<span>Đang reset...</span>';

    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/reset-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isApi ? { confirmed: true, terminate_active: true } : { confirmed: true })
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        btnReset.innerHTML = '<span>✅ Đã reset</span>';
        setTimeout(() => {
          btnReset.disabled = false;
          btnReset.innerHTML = `${window.ACCOUNT_ICONS?.chat || ''}<span>Chat mới</span>`;
        }, 1500);
      } else {
        alert(data.error || 'Không thể reset session. Vui lòng thử lại.');
        btnReset.disabled = false;
        btnReset.innerHTML = `${window.ACCOUNT_ICONS?.chat || ''}<span>Chat mới</span>`;
      }
    } catch (err) {
      alert(`Lỗi kết nối: ${err.message}`);
      btnReset.disabled = false;
      btnReset.innerHTML = `${window.ACCOUNT_ICONS?.chat || ''}<span>Chat mới</span>`;
    }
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

    const card = btnReload.closest('.acc-card');
    const provider = String(acc.provider || '').toLowerCase();
    const isGemini = provider === 'gemini';
    const isOpenAI = provider === 'openai';
    const isCookie = acc.auth_type === 'cli_token' || acc.auth_type === 'cookie' || acc.auth_type === 'web_cookie';
    const currentMode = acc.execution_mode || (typeof window.getAccountMode === 'function' ? window.getAccountMode(acc.id) : 'web');
    const isIdeOrCli = currentMode === 'ide' || currentMode === 'cli';

    try {
      if (acc.execution_mode === 'api' || (!acc.execution_mode && acc.auth_type === 'api_key')) {
        // Local usage refresh only: no browser sync or billable probe.
        const usageRes = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/quota`, { cache: 'no-store' });
        if (!usageRes.ok) throw new Error('Không thể tải thống kê sử dụng API.');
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
        const quota = await quotaRes.json();
        if (!quotaRes.ok || String(quota.email || '').toLowerCase() !== targetEmail || quota.refresh_error ||
          !['live_google_api', 'live_language_server'].includes(quota.source)) {
          throw new Error(quota.refresh_error || 'Không nhận được Quota Live của đúng tài khoản Gemini IDE.');
        }
      } else if ((isOpenAI && (currentMode === 'web' || isIdeOrCli)) || isCookie) {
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
          const timer = setTimeout(() => {
            window.removeEventListener('AGENTS_AI_SYNC_COMPLETED', onSyncDone);
            reject(new Error('QUOTA_SYNC_TIMEOUT: Extension chưa xác nhận quota tài khoản này sau 10 giây.'));
          }, 10000);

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
        const usageRes = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}/quota`);
        if (!usageRes.ok) throw new Error('Không thể tải quota tài khoản này.');
      }

      // ── CẬP NHẬT RIÊNG CHO DUY NHẤT TÀI KHOẢN NÀY (Single Account Target Update) ──
      // Chỉ lấy đúng thông tin của tài khoản acc.id (không kéo theo bất kỳ tài khoản hay provider nào khác)
      const resAcc = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}?skip_live=1`, { cache: 'no-store' });
      if (!resAcc.ok) throw new Error('Account read failed after quota refresh.');
      if (resAcc.ok) {
        const accData = await resAcc.json();
        const updatedAcc = accData.account || accData;

        if (!commitReloadedAccount(acc, updatedAcc, card)) return { ok: false, skipped: true };
      }
      return { ok: true };
    } catch (err) {
      console.warn('Lỗi khi tải lại tài khoản:', err);
      if (isOpenAI && !silent) {
        alert(err.userMessage || getFriendlyGptReloadMessage({ message: err.message }, acc));
      } else if (isGemini && isIdeOrCli) {
        btnReload.title = err.message;
      }
      // Backend removes an unusable live observation on failure. Refresh the
      // card so an old percentage cannot remain visible as "IDE Live".
      try {
        const staleRes = await fetch(`/api/accounts/${encodeURIComponent(acc.id)}?skip_live=1`, { cache: 'no-store' });
        if (staleRes.ok) {
          const staleData = await staleRes.json();
          const safeAccount = staleData.account || staleData;
          commitReloadedAccount(acc, safeAccount, card);
        }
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
      const trigger = e.target.closest('[data-action]');
      if (!trigger || !containerEl.contains(trigger)) return;
      e.stopPropagation();

      const card = trigger.closest('.acc-card');
      const accId = trigger.dataset.accId || card?.dataset.accId;
      if (!accId) return;

      const acc = Array.isArray(window.cachedAccounts) ? window.cachedAccounts.find(a => a.id === accId) : null;
      if (!acc) return;

      const action = trigger.dataset.action;
      if (action === 'toggle-mode') {
        handleToggleMode(acc, trigger, card);
      } else if (action === 'status') {
        const actionType = trigger.dataset.actionType || 'switch';
        handleStatusAction(acc, trigger, actionType);
      } else if (action === 'edit') {
        handleEdit(acc);
      } else if (action === 'delete') {
        handleDelete(acc, trigger);
      } else if (action === 'reset-session') {
        handleResetSession(acc, trigger);
      } else if (action === 'reload') {
        reloadAccountQuota(acc, trigger);
      }
    });
  }

  window.bindAccountPoolEvents = bindAccountPoolEvents;
  window.reloadAccountQuota = reloadAccountQuota;
  window.commitReloadedAccount = commitReloadedAccount;
  window.handleToggleMode = handleToggleMode;
})();
