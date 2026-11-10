/**
 * Agents AI Local — Root App Script
 * Tự động nạp các module logic từ dashboard nếu chạy qua /index.html
 */
const modules = [
  '/dashboard/utils/utils.js',
  '/dashboard/utils/quota-utils.js',
  '/dashboard/containers/account-card.js',
  '/dashboard/containers/ide-quota.js',
  '/dashboard/containers/stats-grid.js',
  '/dashboard/containers/accounts.js',
  '/dashboard/controllers/sidebar.js',
  '/dashboard/controllers/tabs.js',
  '/dashboard/controllers/accounts.js',
  '/dashboard/controllers/stats.js',
  '/dashboard/controllers/modal.js',
  '/dashboard/controllers/test-console.js',
  '/dashboard/controllers/sync-bridge.js'
];

modules.forEach(src => {
  const s = document.createElement('script');
  s.src = src;
  s.defer = true;
  document.head.appendChild(s);
});

document.addEventListener('DOMContentLoaded', () => {
  // Tabs switching for root index.html
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.getAttribute('data-target');
      const el = document.getElementById(target);
      if (el) el.classList.add('active');
    });
  });
});
