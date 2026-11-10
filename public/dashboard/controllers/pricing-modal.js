/**
 * Agents AI Local — Pricing Modal Controller
 * Quản lý mở/đóng modal Bảng giá dịch vụ và xử lý tương tác người dùng.
 */
(() => {
  'use strict';

  function initPricingModal() {
    const modal = document.getElementById('modal-pricing');
    const btnOpen = document.getElementById('btn-pricing');
    const btnClose = document.getElementById('btn-close-pricing-modal');
    const alertBox = document.getElementById('pricing-modal-alert');

    if (!modal) return;
    if (modal.dataset.initialized === 'true') return;
    modal.dataset.initialized = 'true';

    let modalOpenedAt = 0;

    function openModal() {
      modalOpenedAt = Date.now();
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (alertBox) {
        alertBox.style.display = 'none';
        alertBox.textContent = '';
      }
    }

    function closeModal() {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    function showAlert(message) {
      if (!alertBox) return;
      alertBox.textContent = message;
      alertBox.className = 'pricing-alert-box';
      alertBox.style.display = 'block';
    }

    // Event Listeners
    if (btnOpen) {
      if (btnOpen.tagName === 'A' && btnOpen.getAttribute('href')) {
        // Direct link to /pricing page, allow default browser navigation
      } else {
        btnOpen.addEventListener('click', (e) => {
          e.preventDefault?.();
          e.stopPropagation?.();
          openModal();
        });
      }
    }

    if (btnClose) {
      btnClose.addEventListener('click', (e) => {
        e.preventDefault?.();
        closeModal();
      });
    }

    // Click outside modal card to close (safe pointer-down check)
    let isBackdropClick = false;
    modal.addEventListener('mousedown', (e) => {
      if (Date.now() - modalOpenedAt < 350) {
        isBackdropClick = false;
        return;
      }
      isBackdropClick = (e.target === modal);
    });

    modal.addEventListener('click', (e) => {
      if (Date.now() - modalOpenedAt < 350) {
        isBackdropClick = false;
        return;
      }
      if (isBackdropClick && e.target === modal) {
        closeModal();
      }
      isBackdropClick = false;
    });

    // ESC key closes modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('open')) {
        closeModal();
      }
    });

    // Plan action buttons click delegation
    modal.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="select-plan"]');
      if (!btn) return;
      e.preventDefault();
      const planTitle = btn.dataset.planTitle || btn.dataset.plan || 'Gói dịch vụ';
      showAlert(`✓ Bạn đã chọn gói ${planTitle}. Vui lòng liên hệ Facebook hoặc Zalo bên dưới để kích hoạt nhanh.`);
    });

    window.openPricingModal = openModal;
    window.closePricingModal = closeModal;
  }

  window.initPricingModal = initPricingModal;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPricingModal);
  } else {
    initPricingModal();
  }
})();
