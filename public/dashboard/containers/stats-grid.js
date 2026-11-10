/**
 * Agents AI Local — Stats Grid & Brain Items Container
 * Render các thẻ KPI thống kê tổng quan và danh sách phiên đàm thoại Brain.
 */
(() => {
  'use strict';

  const escapeHtml = window.escapeHtml || (s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m])));
  const brainRenders = new WeakMap();

  function renderStatsCards(data) {
    if (!data) return;
    window.__lastStatsData = data;

    const getEl = (id) => {
      if (typeof window.findInView === 'function') {
        return window.findInView('overview', '#' + id);
      }
      return document.getElementById(id);
    };

    const valTotalTokens = getEl('val-total-tokens') || getEl('val-total-requests');
    const valTokensSummary = getEl('val-tokens-summary');
    const statReqsBadge = getEl('stat-reqs-badge');

    const totalReqs = data.totalRequests ?? data.total_requests ?? 0;
    const tokensIn = data.totalInputTokens ?? data.total_tokens_in ?? 0;
    const tokensOut = data.totalOutputTokens ?? data.total_tokens_out ?? 0;
    const totalTokens = data.total_tokens ?? (tokensIn + tokensOut);

    if (valTotalTokens) valTotalTokens.innerText = totalTokens.toLocaleString();
    if (statReqsBadge) statReqsBadge.innerText = `${totalReqs.toLocaleString()} reqs`;
    if (valTokensSummary) valTokensSummary.innerText = `${tokensIn.toLocaleString()} in / ${tokensOut.toLocaleString()} out`;
  }

  function renderBrainList(conversations) {
    const brainItems = (typeof window.findInView === 'function' ? window.findInView('brain', '#brain-items') : null) || document.getElementById('brain-items');
    if (!brainItems) return;

    const rows = Array.isArray(conversations) ? conversations : [];
    const signature = JSON.stringify(rows.map(c => typeof c === 'string' ? [c] :
      [c.conversation_id || c.id, c.title, c.native_title, c.updated_at || c.updatedAt,
        c.rename_available, c.rename_unavailable_reason, c.restore_available, c.restore_unavailable_reason,
        window.brainPendingIds?.has(c.conversation_id || c.id)]));
    const previous = brainRenders.get(brainItems);
    if (previous?.signature === signature && previous.firstChild === brainItems.firstChild) return;
    const remember = () => brainRenders.set(brainItems, { signature, firstChild: brainItems.firstChild });

    if (!Array.isArray(conversations) || conversations.length === 0) {
      brainItems.innerHTML = '<div class="loading-box">Chưa phát hiện phiên đàm thoại nào trong Brain.</div>';
      remember();
      return;
    }

    brainItems.innerHTML = conversations.map(c => {
      const id = typeof c === 'string' ? c : (c.conversation_id || c.id || '');
      const title = typeof c === 'string' ? `Phiên #${c.slice(0, 8)}` : (c.title || (id ? `Phiên #${id.slice(0, 8)}` : 'Phiên đàm thoại'));
      const rawTime = c.updated_at || c.updatedAt;
      const timeStr = rawTime ? new Date(rawTime).toLocaleString('vi-VN') : 'Sẵn sàng';

      return `
        <div class="brain-item">
          <div class="brain-item-info">
            <span class="brain-item-title" title="${escapeHtml(title)}">
              ${escapeHtml(title)}
            </span>
            <span class="mono text-muted brain-item-id" title="${escapeHtml(id)}">ID: ${escapeHtml(id.slice(0, 8))}...</span>
          </div>
          <div class="brain-item-actions">
            <span class="text-muted brain-item-time">${timeStr}</span>
            <button class="btn btn-secondary brain-rename-button" type="button" data-action="brain-rename"
              data-id="${escapeHtml(id)}" data-native-title="${escapeHtml(c.native_title ?? '')}"
              ${c.rename_available && !window.brainPendingIds?.has(id) ? '' : 'disabled'}
              title="${escapeHtml(c.rename_available ? 'Đổi tên hiển thị trong Anti IDE' : c.rename_unavailable_reason || 'Chưa kết nối phiên native')}">Đổi tên</button>
            <button class="btn btn-secondary brain-rename-button" type="button" data-action="brain-restore"
              data-id="${escapeHtml(id)}" ${c.restore_available === true && !window.brainPendingIds?.has(id) ? '' : 'disabled'}
              title="${escapeHtml(c.restore_available === true ? 'Khôi phục phiên bị thiếu trong Past Conversations' : c.restore_unavailable_reason || 'Chưa xác nhận được Past Conversations')}">Khôi phục</button>
          </div>
        </div>
      `;
    }).join('');
    remember();
  }

  window.renderStatsCards = renderStatsCards;
  window.renderBrainList = renderBrainList;
})();
