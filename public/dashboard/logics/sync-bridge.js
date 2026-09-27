/**
 * Agents AI Local — Chrome Extension Sync Bridge & Refresh Controller
 */
(() => {
  'use strict';

  let isRefreshing = false;
  let refreshFallbackTimer = null;

  async function executeRefreshFetch() {
    const btnRefresh = document.getElementById('btn-refresh');
    const iconRefresh = btnRefresh ? btnRefresh.querySelector('.icon-refresh') : null;

    if (refreshFallbackTimer) {
      clearTimeout(refreshFallbackTimer);
      refreshFallbackTimer = null;
    }
    try {
      const fetchStats = window.fetchStats || window.dashboardFetchStats;
      const fetchAccounts = window.fetchAccounts || window.dashboardFetchAccounts;
      const promises = [];
      if (typeof fetchStats === 'function') promises.push(fetchStats(true));
      if (typeof fetchAccounts === 'function') promises.push(fetchAccounts());
      await Promise.all(promises);
    } catch (err) {
      console.warn('Lỗi cập nhật dữ liệu sau khi đồng bộ:', err);
    } finally {
      if (iconRefresh) iconRefresh.classList.remove('spinning');
      if (btnRefresh) {
        btnRefresh.disabled = false;
        btnRefresh.classList.remove('is-busy');
      }
      isRefreshing = false;
    }
  }

  function initSyncBridge() {
    const btnRefresh = document.getElementById('btn-refresh');
    const iconRefresh = btnRefresh ? btnRefresh.querySelector('.icon-refresh') : null;

    // Lắng nghe sự kiện đồng bộ hoàn tất từ Extension Content Script Bridge
    window.addEventListener('AGENTS_AI_SYNC_COMPLETED', async (e) => {
      if (isRefreshing) {
        await executeRefreshFetch();
      } else {
        const fetchStats = window.fetchStats || window.dashboardFetchStats;
        const fetchAccounts = window.fetchAccounts || window.dashboardFetchAccounts;
        const promises = [];
        if (typeof fetchStats === 'function') promises.push(fetchStats());
        if (typeof fetchAccounts === 'function') promises.push(fetchAccounts());
        await Promise.all(promises);
      }
    });

    if (btnRefresh) {
      btnRefresh.addEventListener('click', async () => {
        // Debounce lock: Nếu đang trong quá trình refresh, ngăn chặn click liên tục
        if (isRefreshing) return;
        isRefreshing = true;
        btnRefresh.disabled = true;
        btnRefresh.classList.add('is-busy');
        if (iconRefresh) iconRefresh.classList.add('spinning');

        // 1. Kiểm tra tài khoản đang được "Ghim" (Sticky) để quyết định mở Tab tương ứng
        const accounts = window.cachedAccounts || [];
        const stickyAcc = accounts.find(a => a.is_sticky === true || a.is_active_sticky === true);
        
        if (stickyAcc) {
          const provider = (stickyAcc.provider || '').toLowerCase();
          const isCookie = stickyAcc.auth_type === 'cli_token' || stickyAcc.auth_type === 'cookie';
          const currentMode = typeof window.getAccountMode === 'function' ? window.getAccountMode(stickyAcc.id) : 'web';
          const isIdeMode = provider === 'gemini' ? currentMode === 'ide' : (!isCookie);

          if (!isIdeMode && isCookie) {
            // Chỉ gửi event mở/sync Tab Web cho đúng provider của tài khoản đang Ghim
            window.dispatchEvent(new CustomEvent('AGENTS_AI_FORCE_SYNC', {
              detail: {
                provider,
                userPrefix: stickyAcc.user_prefix || '',
                accountId: stickyAcc.id
              }
            }));
          } else {
            // Đang là chế độ IDE / Lập trình (LT) -> Tuyệt đối không mở Tab Web, fetch dữ liệu cục bộ tức thì
            await executeRefreshFetch();
            return;
          }
        } else {
          // Không có tài khoản ghim -> Chỉ fetch nội bộ, không mở tab nào
          await executeRefreshFetch();
          return;
        }

        // 2. Dự phòng: nếu Extension không phản hồi trong 3.5s, tự động fetch 1 đợt duy nhất và mở khóa
        refreshFallbackTimer = setTimeout(async () => {
          if (isRefreshing) {
            await executeRefreshFetch();
          }
        }, 3500);
      });
    }
  }

  window.executeRefreshFetch = executeRefreshFetch;
  window.initSyncBridge = initSyncBridge;
  document.addEventListener('DOMContentLoaded', initSyncBridge);
})();
