/**
 * Agents AI Local — Tabs Navigation & Single-View Mounting Controller
 * Quản lý điều phối In-Memory Keep-Alive Cache và mount duy nhất 1 view tại một thời điểm.
 */
(() => {
  'use strict';

  const viewCache = new Map();
  let currentActiveTab = null;

  const TABS_CONFIG = {
    overview: {
      viewId: 'view-overview',
      title: 'Bảng Điều Khiển Quota & Mô Hình AI',
      onEnter: (viewEl) => {
        if (window.__lastStatsData && typeof window.renderStatsCards === 'function') {
          window.renderStatsCards(window.__lastStatsData);
        }
        if (window.cachedAccounts && window.cachedAccounts.length && typeof window.renderAccounts === 'function') {
          window.renderAccounts(window.cachedAccounts);
        }
      }
    },
    brain: {
      viewId: 'view-brain',
      title: 'Antigravity Brain & IDE Cockpit',
      onEnter: () => {
        if (typeof window.fetchBrainEnvironment === 'function') {
          window.fetchBrainEnvironment();
        }
        if (typeof window.fetchBrainData === 'function') {
          window.fetchBrainData();
        }
      }
    },
    tester: {
      viewId: 'view-tester',
      title: 'Test Console & Model Tester',
      onInit: (viewEl) => {
        if (typeof window.initTestConsole === 'function') {
          window.initTestConsole(viewEl);
        }
      }
    },
    pricing: {
      viewId: 'view-pricing',
      title: 'Bảng Giá Hạn Mức Dịch Vụ AI',
    }
  };

  /**
   * Lấy hoặc khởi tạo instance DOM node của tab từ <template>
   * @param {string} tabName
   * @returns {HTMLElement|null}
   */
  function getViewElement(tabName) {
    if (viewCache.has(tabName)) {
      return viewCache.get(tabName);
    }

    const tmpl = document.getElementById(`tmpl-${tabName}`);
    if (!tmpl) {
      const existing = document.getElementById(TABS_CONFIG[tabName]?.viewId || `view-${tabName}`);
      if (existing) {
        viewCache.set(tabName, existing);
        return existing;
      }
      return null;
    }

    const clone = tmpl.content.cloneNode(true);
    let viewEl = clone.firstElementChild;
    if (!viewEl) return null;

    viewEl.classList.add('view-section', 'active');
    viewCache.set(tabName, viewEl);

    const config = TABS_CONFIG[tabName];
    if (config && typeof config.onInit === 'function') {
      config.onInit(viewEl);
    }

    return viewEl;
  }

  /**
   * Tìm phần tử selector trong live DOM hoặc trong view cache
   * @param {string} tabName
   * @param {string} selector
   * @returns {HTMLElement|null}
   */
  function findInView(tabName, selector) {
    const live = document.querySelector(selector);
    if (live) return live;

    const cached = viewCache.get(tabName);
    if (cached) {
      return cached.querySelector(selector);
    }
    return null;
  }

  /**
   * Chuyển đổi tab hiển thị và mount duy nhất view đó vào DOM
   * @param {string} targetTab
   * @param {object} options
   */
  function switchTab(targetTab, { onNavigate } = {}) {
    const config = TABS_CONFIG[targetTab];
    if (!config) return;

    const navButtons = document.querySelectorAll('.nav-item');
    const pageTitle = document.getElementById('page-title');
    const container = document.getElementById('view-container') || document.querySelector('.content-scrollable');

    navButtons.forEach(b => {
      if (b.getAttribute('data-tab') === targetTab) {
        b.classList.add('active');
      } else {
        b.classList.remove('active');
      }
    });

    if (pageTitle && config.title) {
      pageTitle.innerText = config.title;
    }

    const viewNode = getViewElement(targetTab);
    if (viewNode && container) {
      if (container.firstElementChild !== viewNode) {
        // Atomic single-view mount: thay thế toàn bộ con bằng 1 lệnh duy nhất
        container.replaceChildren(viewNode);
      }
      viewNode.classList.add('active');
    }

    currentActiveTab = targetTab;

    if (typeof config.onEnter === 'function') {
      config.onEnter(viewNode);
    }

    if (typeof onNavigate === 'function') {
      onNavigate(targetTab);
    }
  }

  function initTabs({ onNavigate, defaultTab = 'overview' } = {}) {
    const navButtons = document.querySelectorAll('.nav-item');

    navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetTab = btn.getAttribute('data-tab');
        if (!targetTab) return; // Bỏ qua nếu là liên kết điều hướng URL (như /reddog)
        switchTab(targetTab, { onNavigate });
      });
    });

    // Mount tab khởi tạo ban đầu (mặc định 'overview')
    const activeBtn = document.querySelector('.nav-item.active');
    const initialTab = activeBtn ? activeBtn.getAttribute('data-tab') : defaultTab;
    switchTab(initialTab, { onNavigate });
  }

  window.initTabs = initTabs;
  window.switchTab = switchTab;
  window.getViewElement = getViewElement;
  window.findInView = findInView;
  window.getViewCache = () => viewCache;
})();
