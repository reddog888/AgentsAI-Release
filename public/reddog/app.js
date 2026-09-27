/**
 * RedDog AI Bridge — Live Statistics Sync (Vanilla JS ESM)
 * Chuẩn hiệu năng cực hạn (Zero-Junk, Zero-Dependency, Async Non-blocking)
 */

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements Cache
  const statRequests = document.getElementById('rd-stat-requests');
  const statLatency = document.getElementById('rd-stat-latency');
  const statSuccess = document.getElementById('rd-stat-success');

  // 1. Fetch Live Statistics
  async function syncStats(force = false) {
    if (!force && document.hidden) return;
    try {
      const res = await fetch('/api/dashboard/stats');
      if (!res.ok) return;
      const data = await res.json();

      if (data && !data.error) {
        if (statRequests) statRequests.textContent = (data.total_requests ?? 0).toLocaleString();
        if (statLatency) statLatency.textContent = `${data.avg_latency_ms ?? 0}ms`;
        if (statSuccess) statSuccess.textContent = `${data.success_rate ?? 100}%`;
      }
    } catch (err) {
      console.warn('[RedDog] Stats sync notice:', err.message);
    }
  }

  // 2. Hybrid Polling: Chu kỳ 5 phút + Dừng 100% khi ẩn tab + Tự đồng bộ khi quay lại tab
  const SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 phút (300.000ms)
  let lastSyncTime = Date.now();

  // Tự động đồng bộ mỗi 5 phút (chỉ chạy khi tab đang hiển thị)
  setInterval(() => {
    if (!document.hidden) {
      syncStats();
      lastSyncTime = Date.now();
    }
  }, SYNC_INTERVAL_MS);

  // Lắng nghe chuyển đổi Tab: Khi quay lại tab sau hơn 30s -> Tự cập nhật ngay
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (Date.now() - lastSyncTime > 30000)) {
      syncStats(true);
      lastSyncTime = Date.now();
    }
  });

  // Khởi tạo lần đầu khi tải trang
  syncStats(true);
});
