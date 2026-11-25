/** Safe delegated conversation deletion. Single request per confirmation; zero auto-retry. */
(() => {
  'use strict';
  const dialog = document.getElementById('brain-delete-dialog');
  const titleEl = document.getElementById('brain-delete-target-title');
  const idEl = document.getElementById('brain-delete-target-id');
  const errorBox = document.getElementById('brain-delete-error');
  const confirmBtn = document.getElementById('brain-delete-confirm');
  if (!dialog || !titleEl || !idEl || !errorBox || !confirmBtn) return;

  const pending = window.brainPendingIds || (window.brainPendingIds = new Set());
  const closeButtons = dialog.querySelectorAll('[data-brain-delete-close]');
  let selected, trigger, busy = false, openedAt = 0;

  const setStatus = (message) => {
    const element = window.findInView?.('brain', '#brain-status') || document.getElementById('brain-status');
    if (element) element.textContent = message;
  };
  const showError = (message) => {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  };
  const paint = () => {
    confirmBtn.disabled = busy;
    confirmBtn.textContent = busy ? 'Đang xóa…' : 'Xóa vĩnh viễn';
    for (const button of closeButtons) button.disabled = busy;
  };
  const close = () => { if (!busy && dialog.open) dialog.close(); };

  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-action="brain-delete"]');
    if (!button || button.disabled || busy || dialog.open || document.getElementById('brain-rename-dialog')?.open) return;
    const rawId = button.dataset.id;
    const id = typeof rawId === 'string' ? rawId.toLowerCase() : '';
    if (!id || pending.has(id)) return;
    trigger = button;
    selected = { id, title: button.dataset.title || `Phiên #${id.slice(0, 8)}` };
    titleEl.textContent = selected.title;
    idEl.textContent = id;
    showError('');
    paint();
    openedAt = Date.now();
    dialog.showModal();
  });

  for (const button of closeButtons) button.addEventListener('click', close);

  dialog.addEventListener('click', (event) => {
    if (busy || Date.now() - openedAt < 250 || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect?.();
    if (!rect || event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
      close();
    }
  });
  dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    selected = undefined;
    if (trigger?.isConnected) trigger.focus?.();
    trigger = undefined;
  });

  confirmBtn.addEventListener('click', async () => {
    if (!selected || busy || pending.has(selected.id)) return;
    const attempt = selected;
    busy = true;
    pending.add(attempt.id);
    if (trigger) trigger.disabled = true;
    showError('');
    paint();

    const abort = new AbortController();
    const deadline = setTimeout(() => abort.abort(), 15000);
    let confirmed = null;
    try {
      const response = await fetch('/api/dashboard/brain/' + encodeURIComponent(attempt.id), {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: abort.signal,
        headers: { 'X-AgentsFullAI-Action': 'delete-conversation' },
      });
      const result = await response.json();
      const validCommit = result.commit_state === 'confirmed' || result.commit_state === 'confirmed_with_cleanup_pending';
      const returnedId = typeof result.conversation_id === 'string' ? result.conversation_id.toLowerCase() : '';
      const targetId = attempt.id.toLowerCase();
      if (!response.ok || !result.ok) {
        showError(result.message || 'Không thể xóa phiên Brain. Hãy làm mới danh sách và thử lại.');
      } else if (!validCommit || returnedId !== targetId) {
        showError('Phản hồi xóa không khớp ID phiên. Hãy làm mới danh sách để kiểm tra.');
      } else {
        confirmed = result;
      }
    } catch {
      showError('Mất kết nối hoặc hết thời gian chờ. Hãy làm mới danh sách để kiểm tra trạng thái.');
    } finally {
      clearTimeout(deadline);
      pending.delete(attempt.id);
      busy = false;
      paint();
    }

    if (!confirmed) {
      if (trigger?.isConnected) trigger.disabled = false;
      return;
    }

    const rowEl = trigger?.closest?.('.brain-item');
    close();
    rowEl?.remove?.();
    const targetLower = attempt.id.toLowerCase();
    if (Array.isArray(window.__lastBrainConversations)) {
      window.__lastBrainConversations = window.__lastBrainConversations.filter(
        c => String(typeof c === 'string' ? c : (c.conversation_id || c.id || '')).toLowerCase() !== targetLower,
      );
    }
    let refreshFailed = false;
    try {
      const refreshed = await window.fetchBrainData?.({ force: true });
      if (refreshed === false) refreshFailed = true;
    } catch {
      refreshFailed = true;
    }
    const isCleanupPending = confirmed.commit_state === 'confirmed_with_cleanup_pending';
    if (refreshFailed) {
      const counters = window.findInView?.('brain', '#brain-summary-counters') || document.getElementById('brain-summary-counters');
      if (counters) counters.innerHTML = '';
      if (Array.isArray(window.__lastBrainConversations)) {
        window.renderBrainList?.(window.__lastBrainConversations);
      }
      setStatus(confirmed.already_absent
        ? `Phiên "${attempt.title}" đã không còn tồn tại, nhưng chưa làm mới được danh sách. Hãy bấm Làm mới danh sách.`
        : isCleanupPending
          ? `Đã xóa phiên native "${attempt.title}", nhưng một phần tệp/DB cục bộ đang bị khóa và chưa làm mới được danh sách.`
          : `Đã xóa vĩnh viễn phiên "${attempt.title}", nhưng chưa làm mới được danh sách. Hãy bấm Làm mới danh sách.`);
    } else {
      setStatus(confirmed.already_absent
        ? `Phiên "${attempt.title}" đã không còn tồn tại; danh sách đã được làm mới.`
        : isCleanupPending
          ? `Đã xóa phiên native "${attempt.title}", nhưng một phần tệp/DB cục bộ vẫn đang bị IDE giữ khóa; hãy đóng phiên hoặc làm mới sau.`
          : `Đã xóa vĩnh viễn phiên "${attempt.title}".`);
    }
  });
})();

