/**
 * Agents AI Local — Stats & Brain Controller
 * Quản lý nạp dữ liệu thống kê Quota IDE và lịch sử Brain từ máy chủ.
 */
(() => {
  'use strict';
  let brainRequest, brainGeneration = 0;

  async function fetchStats(force = false) {
    if (typeof window.initTargetSelector === 'function') {
      window.initTargetSelector(() => fetchStats());
    }

    try {
      const target = typeof window.getSelectedTargetEmail === 'function' ? window.getSelectedTargetEmail() : 'auto';
      const params = new URLSearchParams();
      if (!force) params.set('stored_only', '1');
      if (force) params.set('force', 'true');
      if (target && target !== 'auto') params.set('target_email', target);

      const qs = params.toString() ? `?${params.toString()}` : '';
      const url = `/api/dashboard/stats${qs}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();

      if (typeof window.renderStatsCards === 'function') {
        window.renderStatsCards(data);
      }
      if (typeof window.renderTargetChips === 'function' && data.ide_vault_accounts) {
        window.renderTargetChips(data.ide_vault_accounts, () => fetchStats());
      }
      if (typeof window.renderIdeQuota === 'function' && data.ide_quota) {
        window.renderIdeQuota(data.ide_quota);
      }
    } catch (err) {
      console.warn('Lỗi đồng bộ stats:', err);
    }
  }

  /** One lightweight on-demand request. Force supersedes stale pre-rename reads. */
  function fetchBrainData({ force = false } = {}) {
    if (brainRequest && !force) return brainRequest.promise;
    brainRequest?.abort.abort();
    const generation = ++brainGeneration;
    const abort = new AbortController();
    const find = id => window.findInView?.('brain', '#' + id) || document.getElementById(id);
    const button = find('brain-refresh');
    if (button) button.disabled = true;
    const deadline = setTimeout(() => abort.abort(), 10000);
    const promise = Promise.resolve().then(async () => {
      try {
        if (generation !== brainGeneration) return;
        const res = await fetch('/api/dashboard/brain?include_quota=false&include_details=false', {
          cache: 'no-store', signal: abort.signal,
        });
        if (!res.ok) throw new Error('Brain list unavailable');
        const data = await res.json();
        if (generation !== brainGeneration) return;
        const status = find('brain-status');
        const message = data.native_title_sync?.available
          ? 'Đang đọc phiên native. Khôi phục chỉ bật khi xác nhận ID bị thiếu trong Past Conversations. Nếu popup lịch sử đang mở, hãy đóng rồi mở lại sau thao tác.'
          : data.native_title_sync?.message || 'Chưa kết nối được phiên native. Các thao tác chưa xác minh tạm khóa.';
        if (status && status.textContent !== message) status.textContent = message;
        window.renderBrainSummaryMeta?.(data.summary_meta);
        window.renderBrainList?.(data.conversations || []);
        return true;
      } catch {
        if (generation !== brainGeneration) return;
        const status = find('brain-status');
        if (status) status.textContent = 'Không tải được danh sách. Hãy bấm Làm mới danh sách để thử lại.';
        const items = find('brain-items');
        if (items) items.innerHTML = '<div class="loading-box">Không thể đọc thư mục Brain Antigravity.</div>';
        return false;
      } finally {
        clearTimeout(deadline);
        if (generation === brainGeneration) {
          brainRequest = undefined;
          const refresh = find('brain-refresh');
          if (refresh) refresh.disabled = false;
        }
      }
    });
    brainRequest = { abort, promise };
    return promise;
  }

  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-action="brain-refresh"]');
    if (button && !button.disabled) void fetchBrainData({ force: true });
  });

  window.fetchStats = fetchStats;
  window.fetchBrainData = fetchBrainData;
  window.dashboardFetchStats = fetchStats;
})();
