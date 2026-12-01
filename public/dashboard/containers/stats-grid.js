/**
 * Agents AI Local — Stats Grid & Brain Items Container
 * Render các thẻ KPI thống kê tổng quan và danh sách phiên đàm thoại Brain.
 */
(() => {
  'use strict';

  const escapeHtml = window.escapeHtml || (s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m])));
  const brainRenders = new WeakMap();
  const searchIndexCache = new WeakMap();
  const TIME_FORMATTER = typeof Intl !== 'undefined'
    ? new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
    : null;

  function formatConversationTime(rawTime) {
    if (!rawTime) return 'Sẵn sàng';
    const ms = typeof rawTime === 'number' ? rawTime : Date.parse(rawTime);
    if (!Number.isFinite(ms) || ms <= 0) return 'Sẵn sàng';
    return TIME_FORMATTER ? TIME_FORMATTER.format(ms) : new Date(ms).toLocaleString('vi-VN');
  }

  function getSearchHaystacks(rows) {
    let index = searchIndexCache.get(rows);
    if (!index) {
      index = rows.map(c => (typeof c === 'string'
        ? c.toLowerCase()
        : `${c.conversation_id || c.id || ''} ${c.title || ''} ${c.agent_name || ''} ${Array.isArray(c.workspaces) ? c.workspaces.filter(Boolean).join(' ') : ''}`.toLowerCase()));
      searchIndexCache.set(rows, index);
    }
    return index;
  }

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
    const valCacheSummary = getEl('val-cache-summary');
    const statReqsBadge = getEl('stat-reqs-badge');

    const totalReqs = Number(data.totalRequests ?? data.total_requests ?? 0) || 0;
    const tokensIn = Number(data.totalInputTokens ?? data.total_tokens_in ?? 0) || 0;
    const tokensOut = Number(data.totalOutputTokens ?? data.total_tokens_out ?? 0) || 0;
    const cacheRead = Number(data.totalCacheReadTokens ?? data.total_cache_read_tokens ?? 0) || 0;
    const cacheWrite = Number(data.totalCacheWriteTokens ?? data.total_cache_write_tokens ?? 0) || 0;
    const totalCache = Number(data.totalCacheTokens ?? data.total_cache_tokens ?? (cacheRead + cacheWrite)) || 0;
    const totalTokens = Number(data.total_tokens ?? (tokensIn + tokensOut + totalCache)) || 0;

    if (valTotalTokens) {
      valTotalTokens.innerText = totalTokens.toLocaleString();
      valTotalTokens.title = `Tổng thực xử lý: ${totalTokens.toLocaleString()} (In: ${tokensIn.toLocaleString()} • Out: ${tokensOut.toLocaleString()} • Cache: ${totalCache.toLocaleString()})`;
    }
    if (statReqsBadge) statReqsBadge.innerText = `${totalReqs.toLocaleString()} reqs`;
    if (valTokensSummary) {
      valTokensSummary.innerText = `${tokensIn.toLocaleString()} in / ${tokensOut.toLocaleString()} out`;
    }
    if (valCacheSummary) {
      valCacheSummary.innerText = `Cache: ${cacheRead.toLocaleString()} đọc / ${cacheWrite.toLocaleString()} ghi`;
      valCacheSummary.title = `Tổng Cache: ${totalCache.toLocaleString()} tokens (Đọc: ${cacheRead.toLocaleString()} • Ghi: ${cacheWrite.toLocaleString()})`;
    }
  }

  function renderBrainList(conversations) {
    const brainItems = (typeof window.findInView === 'function' ? window.findInView('brain', '#brain-items') : null) || document.getElementById('brain-items');
    if (!brainItems) return;

    const rows = Array.isArray(conversations) ? conversations.filter(Boolean) : [];
    window.__lastBrainConversations = rows;

    const filterState = window.__brainFilter || { mode: 'all', query: '' };
    const filterMode = filterState.mode || 'all';
    const filterQuery = String(filterState.query || '').trim().toLowerCase();
    const haystacks = filterQuery ? getSearchHaystacks(rows) : null;

    const visibleRows = (filterMode === 'all' && !filterQuery)
      ? rows
      : rows.filter((c, i) => {
          if (typeof c === 'string') {
            if (filterMode === 'running' || filterMode === 'subagent') return false;
            return !filterQuery || haystacks[i].includes(filterQuery);
          }
          const isSubagent = Boolean(c.agent_name || (Number(c.nesting_depth) > 0));
          const isRunning = String(c.status || '').toUpperCase() === 'RUNNING';
          if (filterMode === 'running' && !isRunning) return false;
          if (filterMode === 'primary' && isSubagent) return false;
          if (filterMode === 'subagent' && !isSubagent) return false;
          return !filterQuery || haystacks[i].includes(filterQuery);
        });

    const signature = `${filterMode}\0${filterQuery}\0` + visibleRows.map(c => (
      typeof c === 'string'
        ? c
        : [
            c.conversation_id || c.id || '',
            c.title || '',
            c.native_title || '',
            c.updated_at || c.updatedAt || '',
            c.status || '',
            c.step_count || '',
            c.agent_name || '',
            Array.isArray(c.workspaces) ? c.workspaces.filter(Boolean).join(',') : '',
            c.rename_available ? 1 : 0,
            c.rename_unavailable_reason || '',
            c.restore_available ? 1 : 0,
            c.restore_unavailable_reason || '',
            c.delete_available ? 1 : 0,
            c.delete_unavailable_reason || '',
            window.brainPendingIds?.has(String(c.conversation_id || c.id || '').toLowerCase()) ? 1 : 0,
          ].join('\x1f')
    )).join('\x1e');
    const previous = brainRenders.get(brainItems);
    if (previous?.signature === signature && previous.firstChild === brainItems.firstChild) return;
    const remember = () => brainRenders.set(brainItems, { signature, firstChild: brainItems.firstChild });

    if (rows.length === 0) {
      brainItems.innerHTML = '<div class="loading-box">Chưa phát hiện phiên đàm thoại nào trong Brain.</div>';
      remember();
      return;
    }

    if (visibleRows.length === 0) {
      brainItems.innerHTML = '<div class="loading-box">Không có phiên đàm thoại nào khớp bộ lọc hiện tại.</div>';
      remember();
      return;
    }

    brainItems.innerHTML = visibleRows.map(c => {
      const id = typeof c === 'string' ? c : (c.conversation_id || c.id || '');
      const title = typeof c === 'string' ? `Phiên #${c.slice(0, 8)}` : (c.title || (id ? `Phiên #${id.slice(0, 8)}` : 'Phiên đàm thoại'));
      const rawTime = typeof c === 'string' ? null : (c.updated_at || c.updatedAt);
      const timeStr = formatConversationTime(rawTime);

      const status = typeof c === 'string' ? '' : String(c.status || '').toUpperCase();
      const statusBadge = status === 'RUNNING'
        ? '<span class="brain-pill brain-pill-running">RUNNING</span>'
        : (status ? `<span class="brain-pill brain-pill-idle">${escapeHtml(status)}</span>` : '');

      const agentName = typeof c === 'string' ? '' : String(c.agent_name || '').trim();
      const agentBadge = agentName
        ? `<span class="brain-pill brain-pill-agent" title="Subagent / Agent">${escapeHtml(agentName)}</span>`
        : '';

      const workspaces = (typeof c !== 'string' && Array.isArray(c.workspaces)) ? c.workspaces.filter(Boolean) : [];
      const wsHtml = workspaces.map(ws => `<span class="brain-ws-tag" title="Workspace">${escapeHtml(ws)}</span>`).join('');

      const stepCount = (typeof c !== 'string' && Number(c.step_count) > 0) ? Number(c.step_count) : 0;
      const stepsHtml = stepCount > 0 ? `<span class="brain-steps-tag">${stepCount.toLocaleString()} steps</span>` : '';
      const isPending = Boolean(window.brainPendingIds?.has(String(id).toLowerCase()));
      const isRunning = status === 'RUNNING';
      const canDelete = (typeof c === 'string' || c.delete_available !== false) && !isRunning && !isPending;
      const deleteReason = (typeof c !== 'string' && c.delete_unavailable_reason)
        || (isRunning ? 'Phiên đang chạy; hãy dừng tác vụ trước khi xóa.' : 'Đang xử lý...');

      return `
        <div class="brain-item">
          <div class="brain-item-info">
            <div class="brain-item-title-row">
              <span class="brain-item-title" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
              ${statusBadge}${agentBadge}
            </div>
            <div class="brain-meta-row mono text-muted">
              <span class="brain-item-id" title="${escapeHtml(id)}">ID: ${escapeHtml(id.slice(0, 8))}...</span>
              ${wsHtml}
              ${stepsHtml}
            </div>
          </div>
          <div class="brain-item-actions">
            <span class="text-muted brain-item-time">${timeStr}</span>
            <button class="btn btn-secondary brain-rename-button" type="button" data-action="brain-rename"
              data-id="${escapeHtml(id)}" data-native-title="${escapeHtml(c.native_title ?? '')}"
              ${c.rename_available && !isPending ? '' : 'disabled'}
              title="${escapeHtml(c.rename_available ? 'Đổi tên hiển thị trong Anti IDE' : c.rename_unavailable_reason || 'Chưa kết nối phiên native')}">Đổi tên</button>
            <button class="btn btn-secondary brain-rename-button" type="button" data-action="brain-restore"
              data-id="${escapeHtml(id)}" ${c.restore_available === true && !isPending ? '' : 'disabled'}
              title="${escapeHtml(c.restore_available === true ? 'Khôi phục phiên bị thiếu trong Past Conversations' : c.restore_unavailable_reason || 'Chưa xác nhận được Past Conversations')}">Khôi phục</button>
            <button class="btn btn-danger brain-delete-button" type="button" data-action="brain-delete"
              data-id="${escapeHtml(id)}" data-title="${escapeHtml(title)}"
              ${canDelete ? '' : 'disabled'}
              title="${escapeHtml(canDelete ? 'Xóa vĩnh viễn phiên đàm thoại này' : deleteReason)}">Xóa</button>
          </div>
        </div>
      `;
    }).join('');
    remember();
  }

  window.renderStatsCards = renderStatsCards;
  window.renderBrainList = renderBrainList;
})();
