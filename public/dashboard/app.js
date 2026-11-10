/**
 * Agents AI Local — Cockpit Dashboard Main Orchestrator
 * Điều phối khởi chạy toàn bộ hệ thống Dashboard.
 */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  // 1. Khởi tạo Sidebar Controller
  const sidebar = typeof window.initSidebar === 'function' ? window.initSidebar() : null;

  // 2. Khởi tạo Tabs Controller (tự động đóng Sidebar trên Mobile khi chuyển tab)
  if (typeof window.initTabs === 'function') {
    window.initTabs({
      onNavigate: () => {
        if (sidebar && !sidebar.isDesktop()) {
          sidebar.closeMobile();
        }
      }
    });
  }

  // 3. Khởi tạo Data ban đầu
  if (typeof window.fetchStats === 'function') {
    window.fetchStats();
  }
  if (typeof window.fetchAccounts === 'function') {
    window.fetchAccounts();
  }
});
