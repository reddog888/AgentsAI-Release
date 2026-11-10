/**
 * Agents AI Local — Sidebar Controller
 * Quản lý Sidebar System: Desktop Mini Rail & Mobile Drawer.
 */
(() => {
  'use strict';

  const DESKTOP_BP = 900;
  const STORAGE_KEY = 'sidebar_collapsed';

  function initSidebar() {
    const sidebar = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
    const btnSidebarClose = document.getElementById('btn-sidebar-close');

    if (!sidebar) return;

    const isDesktop = () => window.innerWidth > DESKTOP_BP;

    function initSidebarState() {
      if (isDesktop()) {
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
        document.body.style.overflow = '';
      }
    }

    function toggleSidebar() {
      if (isDesktop()) {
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
      if (isDesktop()) {
        closeMobileSidebar();
        initSidebarState();
      }
    }, { passive: true });

    initSidebarState();

    return {
      toggle: toggleSidebar,
      openMobile: openMobileSidebar,
      closeMobile: closeMobileSidebar,
      isDesktop
    };
  }

  window.initSidebar = initSidebar;
})();
