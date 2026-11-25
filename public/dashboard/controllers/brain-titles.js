/** Native title editor. One request per submit; never auto-retry an uncertain write. */
(() => {
  'use strict';
  const dialog = document.getElementById('brain-rename-dialog');
  const form = document.getElementById('brain-rename-form');
  const input = document.getElementById('brain-rename-title');
  const errorBox = document.getElementById('brain-rename-error');
  const save = document.getElementById('brain-rename-save');
  if (!dialog || !form || !input || !errorBox || !save) return;
  const closeButtons = dialog.querySelectorAll('[data-brain-close]');
  let selected, trigger, pending = false, blocked = false, dialogOpenedAt = 0;

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
  }
  function paint() {
    input.disabled = pending;
    save.disabled = pending || blocked;
    save.textContent = pending ? 'Đang lưu…' : 'Lưu tên';
    for (const button of closeButtons) button.disabled = pending;
  }
  function close() { if (!pending) dialog.close(); }

  // Delegation survives the dashboard's keep-alive view mounting and list refresh.
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-action="brain-rename"]');
    if (!button || button.disabled || pending || dialog.open || document.getElementById('brain-delete-dialog')?.open) return;
    const id = String(button.dataset?.id || '');
    const idLower = id.toLowerCase();
    if (!idLower || window.brainPendingIds?.has(idLower)) return;
    if (!globalThis.crypto?.randomUUID) {
      window.alert('Trình duyệt chưa hỗ trợ mã yêu cầu an toàn. Hãy mở Web Local bằng localhost.');
      return;
    }
    trigger = button;
    selected = { id, idLower, expectedTitle: button.dataset.nativeTitle, requestId: crypto.randomUUID() };
    blocked = false;
    input.value = selected.expectedTitle;
    showError(''); paint();
    dialogOpenedAt = Date.now();
    dialog.showModal(); input.focus(); input.select();
  });
  for (const button of closeButtons) button.addEventListener('click', close);

  // Safe backdrop click handling
  let isBackdropClick = false;
  dialog.addEventListener('mousedown', event => {
    if (Date.now() - dialogOpenedAt < 350) {
      isBackdropClick = false;
      return;
    }
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      isBackdropClick = (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    } else {
      isBackdropClick = false;
    }
  });
  dialog.addEventListener('click', event => {
    if (Date.now() - dialogOpenedAt < 350) {
      isBackdropClick = false;
      return;
    }
    if (!pending && isBackdropClick && event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      const isOutside = (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
      if (isOutside) close();
    }
    isBackdropClick = false;
  });

  dialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    selected = undefined;
    if (trigger?.isConnected) trigger.focus();
    trigger = undefined;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!selected || pending || blocked) return;
    const title = input.value.trim();
    if (!title || title.length > 200 || /[\u0000-\u001f\u007f]/.test(input.value)) {
      showError('Tên phải có 1–200 ký tự trên một dòng.'); return;
    }
    if (title === selected.expectedTitle) { close(); return; }
    const attempt = selected;
    pending = true; showError(''); paint();
    const abort = new AbortController();
    const deadline = setTimeout(() => abort.abort(), 15000);
    let confirmed;
    try {
      const response = await fetch('/api/dashboard/brain/' + encodeURIComponent(attempt.id) + '/title', {
        method: 'PATCH', credentials: 'same-origin', cache: 'no-store', signal: abort.signal,
        headers: { 'Content-Type': 'application/json', 'X-AgentsFullAI-Action': 'rename-conversation' },
        body: JSON.stringify({ title, expected_title: attempt.expectedTitle, request_id: attempt.requestId }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        // Keep this attempt immutable. Refresh/reopen rather than reuse an operation ID with new input.
        blocked = true;
        showError(result.message || 'Không xác nhận được đổi tên. Hãy đóng hộp thoại và làm mới danh sách trước khi thử tiếp.');
      } else if (result.commit_state !== 'confirmed' || String(result.conversation_id || '').toLowerCase() !== attempt.idLower || result.title !== title) {
        blocked = true;
        showError('Kết quả xác nhận không khớp. Hãy làm mới danh sách; hệ thống không tự gửi lại.');
      } else confirmed = result;
    } catch {
      blocked = true;
      showError('Mất kết nối hoặc hết thời gian chờ. Tên có thể đã được lưu. Hãy đóng hộp thoại và làm mới danh sách; không tự gửi lại.');
    } finally {
      clearTimeout(deadline);
      pending = false; paint();
    }
    if (!confirmed) return;
    close();
    await window.fetchBrainData?.({ force: true });
    const status = window.findInView?.('brain', '#brain-status') || document.getElementById('brain-status');
    if (status) status.textContent = confirmed.backup_journal_updated === false
      ? 'Đã xác nhận tên native đã lưu. Bản tên cũ còn trong backup, nhưng nhật ký xác nhận chưa cập nhật được.'
      : 'Đã xác nhận tên native đã lưu. Hãy đóng rồi mở lại Past conversations nếu danh sách đang mở.';
  });
})();
