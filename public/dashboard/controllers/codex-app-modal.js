(() => {
  'use strict';
  const base = '/api/dashboard/codex-app';
  let accountId = null, page = 1, result = null, sequence = 0, searchTimer, opener;
  let loading = false;
  let openedAt = 0;
  const get = id => document.getElementById(id);
  const dialog = () => get('codex-app-dialog');
  const status = text => { get('codex-app-status').textContent = text; };
  const pinned = () => (window.cachedAccounts || []).find(account => account.provider === 'openai' &&
    ['ide', 'cli'].includes(account.execution_mode) && account.status === 'active' &&
    (account.is_sticky === true || account.is_active_sticky === true || account.is_provider_sticky === true));
  const current = (ticket, id) => dialog()?.open && ticket === sequence && id === accountId && pinned()?.id === id;
  function busy(value) {
    loading = value;
    document.querySelector('[data-action="codex-app-refresh"]').disabled = value;
  }
  async function json(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...options });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.message || data.refresh_error?.message || 'Không xác nhận được thao tác Codex App.');
    return data;
  }
  function mutation(method, body) {
    return { method, headers: { 'Content-Type': 'application/json', 'X-AgentsFullAI-Action': 'codex-app' }, body: JSON.stringify(body) };
  }

  /** Reads RAM only; only first modal open or an explicit refresh loads native metadata. */
  async function load({ refresh = false } = {}) {
    const id = accountId, ticket = ++sequence;
    if (!id || pinned()?.id !== id) {
      busy(false); result = null; get('codex-app-list').replaceChildren();
      status('Cần ghim đúng tài khoản OpenAI ở chế độ IDE.'); return;
    }
    busy(true);
    try {
      const query = new URLSearchParams({ account_id: id, page: String(page) });
      if (get('codex-app-project').value) query.set('workspace_root', get('codex-app-project').value);
      if (get('codex-app-search').value) query.set('q', get('codex-app-search').value);
      let data = await json(base + '/sessions?' + query);
      if (!current(ticket, id)) return;
      let refreshError = null;
      if (refresh || data.refreshing || !data.initialized) {
        try { await json(base + '/sessions/refresh', mutation('POST', { account_id: id, initial: !refresh })); }
        catch (error) { refreshError = error.message; }
        if (!current(ticket, id)) return;
        data = await json(base + '/sessions?' + query);
      }
      if (!current(ticket, id)) return;
      result = data; page = data.page;
      window.renderCodexAppSessions(data);
      status(refreshError || data.refresh_error?.message || data.connection.message);
    } catch (error) {
      if (current(ticket, id)) status(error.message);
    } finally { if (ticket === sequence) busy(false); }
  }

  document.addEventListener('click', async event => {
    const button = event.target.closest?.('[data-action]');
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    if (action === 'codex-app-open') {
      event.preventDefault?.();
      event.stopPropagation?.();
      if (dialog().open) return;
      openedAt = Date.now();
      opener = button; accountId = pinned()?.id || null;
      result = null; page = 1; sequence++;
      get('codex-app-list').replaceChildren(); get('codex-app-page').textContent = '';
      get('codex-app-project').replaceChildren(new Option('Tất cả project', ''));
      get('codex-app-project').disabled = false; get('codex-app-search').disabled = false;
      get('codex-app-search').value = ''; get('codex-app-observed').textContent = 'Chưa có snapshot danh mục.';
      dialog().showModal(); busy(false);
      if (accountId) await load();
      else status('Hãy ghim tài khoản OpenAI ở chế độ IDE để xem phiên Codex App.');
    } else if (action === 'codex-app-close') dialog().close();
    else if (action === 'codex-app-refresh' && !loading) {
      // A pending search must not supersede the explicit refresh before its POST.
      clearTimeout(searchTimer);
      get('codex-app-project').disabled = true; get('codex-app-search').disabled = true;
      const pendingRefresh = load({ refresh: true });
      const refreshTicket = sequence;
      try { await pendingRefresh; }
      finally {
        if (refreshTicket === sequence) {
          get('codex-app-project').disabled = false; get('codex-app-search').disabled = false;
        }
      }
    }
    else if (action === 'codex-app-prev' && !loading) { page--; await load(); }
    else if (action === 'codex-app-next' && !loading) { page++; await load(); }
    else if (action === 'codex-app-copy') {
      try { await navigator.clipboard.writeText(button.dataset.id); status('Đã sao chép ID phiên.'); }
      catch { status('Không sao chép được. Bạn có thể chọn ID trong danh sách.'); }
    } else if (action === 'codex-app-use' && !loading && pinned()?.id === accountId) {
      const row = result?.entries.find(entry => entry.id === button.dataset.id);
      if (!row?.can_use || !result.connection.available) return;
      const revision = result.bindings.find(binding => binding.workspace_root === row.workspace_root)?.revision || 0;
      busy(true); button.disabled = true;
      try {
        await json(base + '/binding', mutation('PUT', {
          account_id: accountId, workspace_root: row.workspace_root,
          thread_id: row.id, expected_revision: revision, snapshot_id: result.snapshot_id
        }));
        if (dialog().open) await load();
      } catch (error) { if (dialog().open) status(error.message); }
      finally { busy(false); }
    }
  });
  document.addEventListener('change', event => {
    if (event.target.id === 'codex-app-project' && dialog().open) { page = 1; void load(); }
  });
  document.addEventListener('input', event => {
    if (event.target.id !== 'codex-app-search') return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { if (dialog().open) { page = 1; void load(); } }, 200);
  });
  function init() {
    const modal = dialog();
    if (!modal) return;
    modal.addEventListener('close', () => { sequence++; clearTimeout(searchTimer); opener?.isConnected && opener.focus(); });
    let isDialogBackdrop = false;
    modal.addEventListener('mousedown', event => {
      if (Date.now() - openedAt < 350) {
        isDialogBackdrop = false;
        return;
      }
      if (event.target === modal) {
        const rect = modal.getBoundingClientRect();
        isDialogBackdrop = (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      } else {
        isDialogBackdrop = false;
      }
    });
    modal.addEventListener('click', event => {
      if (Date.now() - openedAt < 350) {
        isDialogBackdrop = false;
        return;
      }
      if (isDialogBackdrop && event.target === modal) {
        const rect = modal.getBoundingClientRect();
        const clickedOutside = (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
        if (clickedOutside) modal.close();
      }
      isDialogBackdrop = false;
    });
    modal.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const targets = [...modal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')]
        .filter(node => node.getClientRects().length);
      const first = targets[0], last = targets.at(-1);
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
