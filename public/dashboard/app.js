/**
 * Agents AI Local — Cockpit Dashboard Main Orchestrator
 * Quản lý Sidebar, Điều hướng Tab và Khởi chạy các Module Logic.
 */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  // Elements
  const sidebar = document.getElementById('sidebar');
  const sidebarOverlay = document.getElementById('sidebar-overlay');
  const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
  const btnSidebarClose = document.getElementById('btn-sidebar-close');

  const navButtons = document.querySelectorAll('.nav-item');
  const viewSections = document.querySelectorAll('.view-section');
  const pageTitle = document.getElementById('page-title');

  // ==========================================
  // SIDEBAR SYSTEM (Desktop Mini Rail & Mobile Drawer)
  // ==========================================
  const DESKTOP_BP = 900;
  const STORAGE_KEY = 'sidebar_collapsed';

  function initSidebarState() {
    if (window.innerWidth > DESKTOP_BP) {
      const isCollapsed = localStorage.getItem(STORAGE_KEY) === 'true';
      if (isCollapsed) {
        sidebar.classList.add('collapsed');
      } else {
        sidebar.classList.remove('collapsed');
      }
    } else {
      sidebar.classList.remove('collapsed');
      sidebar.classList.remove('open');
      if (sidebarOverlay) sidebarOverlay.classList.remove('active');
    }
  }

  function toggleSidebar() {
    if (window.innerWidth > DESKTOP_BP) {
      sidebar.classList.toggle('collapsed');
      localStorage.setItem(STORAGE_KEY, sidebar.classList.contains('collapsed'));
    } else {
      const isOpen = sidebar.classList.contains('open');
      if (isOpen) {
        closeMobileSidebar();
      } else {
        openMobileSidebar();
      }
    }
  }

  function openMobileSidebar() {
    sidebar.classList.add('open');
    if (sidebarOverlay) sidebarOverlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  function closeMobileSidebar() {
    sidebar.classList.remove('open');
    if (sidebarOverlay) sidebarOverlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  if (btnToggleSidebar) btnToggleSidebar.addEventListener('click', toggleSidebar);
  if (btnSidebarClose) btnSidebarClose.addEventListener('click', closeMobileSidebar);
  if (sidebarOverlay) sidebarOverlay.addEventListener('click', closeMobileSidebar);

  window.addEventListener('resize', () => {
    if (window.innerWidth > DESKTOP_BP) {
      closeMobileSidebar();
      initSidebarState();
    }
  }, { passive: true });

  initSidebarState();

  // ==========================================
  // TABS NAVIGATION
  // ==========================================
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      navButtons.forEach(b => b.classList.remove('active'));
      viewSections.forEach(v => v.classList.remove('active'));

      btn.classList.add('active');
      const targetTab = btn.getAttribute('data-tab');

      if (targetTab === 'overview' || targetTab === 'accounts') {
        const viewOverview = document.getElementById('view-overview');
        if (viewOverview) viewOverview.classList.add('active');
        if (pageTitle) pageTitle.innerText = targetTab === 'accounts' ? 'Quản Lý Quota Pool & Tài Khoản' : 'Bảng Điều Khiển Quota & Mô Hình AI';
      } else if (targetTab === 'brain') {
        const viewBrain = document.getElementById('view-brain');
        if (viewBrain) viewBrain.classList.add('active');
        if (pageTitle) pageTitle.innerText = 'Antigravity Brain Sync & Storage';
        if (typeof window.fetchBrainData === 'function') {
          window.fetchBrainData();
        }
      } else if (targetTab === 'tester') {
        const viewTester = document.getElementById('view-tester');
        if (viewTester) viewTester.classList.add('active');
        if (pageTitle) pageTitle.innerText = 'Test Console & Model Tester';
      }

      if (window.innerWidth <= DESKTOP_BP) {
        closeMobileSidebar();
      }
    });
  });

  // ==========================================
  // INITIAL DATA INITIALIZATION
  // ==========================================
  if (typeof window.fetchStats === 'function') {
    window.fetchStats();
  }
  if (typeof window.fetchAccounts === 'function') {
    window.fetchAccounts();
  }
});
