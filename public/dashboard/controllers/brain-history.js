/** One delegated recovery action per row. No added buttons on refresh and no automatic resend. */
(() => {
  'use strict';
  const pending = window.brainPendingIds || (window.brainPendingIds = new Set());
  const status = message => {
    const element = window.findInView?.('brain', '#brain-status') || document.getElementById('brain-status');
    if (element) element.textContent = message;
  };
  document.addEventListener('click', async event => {
    const button = event.target.closest?.('[data-action="brain-restore"]');
    if (!button || button.disabled || document.getElementById('brain-rename-dialog')?.open || document.getElementById('brain-delete-dialog')?.open) return;
    const id = typeof button.dataset?.id === 'string' ? button.dataset.id : '';
    const idLower = id.toLowerCase();
    if (!idLower || pending.has(idLower)) return;
    if (!globalThis.crypto?.randomUUID) { status('Hãy mở Web Local bằng localhost để khôi phục.'); return; }
    const requestId = crypto.randomUUID();
    pending.add(idLower);
    button.disabled = true;
    button.textContent = 'Đang khôi phục…';
    status('Đang sao lưu và khôi phục đúng phiên vào Past Conversations…');
    const abort = new AbortController();
    const deadline = setTimeout(() => abort.abort(), 30000);
    let message;
    try {
      const response = await fetch('/api/dashboard/brain/' + encodeURIComponent(id) + '/restore', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: abort.signal,
        headers: { 'Content-Type': 'application/json', 'X-AgentsFullAI-Action': 'restore-conversation' },
        body: JSON.stringify({ request_id: requestId }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) message = result.message || 'Không xác nhận được khôi phục. Hãy làm mới danh sách.';
      else if (String(result.conversation_id || '').toLowerCase() !== idLower || String(result.request_id || '').toLowerCase() !== requestId.toLowerCase() || result.commit_state !== 'confirmed') {
        message = 'Kết quả xác nhận không khớp. Hãy làm mới danh sách; không tự gửi lại.';
      } else message = 'Đã khôi phục vào Past Conversations. Đóng rồi mở lại popup lịch sử để xem. Khi xong việc, File → Exit toàn bộ Anti IDE để lưu danh mục xuống đĩa.';
    } catch {
      message = 'Mất kết nối hoặc hết thời gian chờ; phiên có thể đã khôi phục. Hãy làm mới danh sách để kiểm tra, không tự gửi lại.';
    } finally {
      clearTimeout(deadline);
      // The old button stays disabled; the fresh authoritative renderer decides availability.
      pending.delete(idLower);
      try { await window.fetchBrainData?.({ force: true }); }
      catch { /* Still leave the old action disabled until the next explicit refresh. */ }
      button.textContent = 'Khôi phục';
      status(message);
    }
  });
})();
