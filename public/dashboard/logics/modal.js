/**
 * Agents AI Local — Minimalist Account Modal Controller
 * Tối ưu hóa cực hạn: Hỗ trợ cả chế độ THÊM và CHỈNH SỬA tài khoản.
 * Tự động nhận diện và đồng bộ 2 cookies thông minh từ Tiện ích Chrome.
 */
(() => {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const modal = document.getElementById('modal-account');
    const modalTitle = document.getElementById('modal-title');
    const btnOpen = document.getElementById('btn-add-account');
    const btnClose = document.getElementById('btn-close-modal');
    const btnCancel = document.getElementById('btn-cancel-modal');
    const btnSave = document.getElementById('btn-save-account');
    const btnSaveText = document.getElementById('btn-save-text');
    const btnSaveSpinner = document.getElementById('btn-save-spinner');

    const providerSelect = document.getElementById('modal-provider');
    const inputId = document.getElementById('modal-acc-id');
    const inputLabel = document.getElementById('modal-label');
    const inputEmail = document.getElementById('modal-email');
    const prioritySelect = document.getElementById('modal-priority');
    const authTypeSelect = document.getElementById('modal-auth-type');
    const inputCredential = document.getElementById('modal-credential');
    const authHint = document.getElementById('modal-auth-hint');
    const credentialHint = document.getElementById('credential-default-hint');
    const errorBox = document.getElementById('modal-error-msg');

    if (!modal) return;

    // --- State & Visibility ---
    function openModal(mode = 'add', accData = null) {
      clearError();
      modal.dataset.mode = mode;

      if (mode === 'edit' && accData) {
        if (modalTitle) modalTitle.textContent = `Chỉnh Sửa Tài Khoản: ${accData.id}`;
        if (inputId) {
          inputId.value = accData.id;
          inputId.readOnly = true;
          inputId.style.opacity = '0.7';
          inputId.style.cursor = 'not-allowed';
        }
        if (providerSelect) providerSelect.value = accData.provider || 'gemini';
        if (inputLabel) inputLabel.value = accData.label || '';
        if (inputEmail) inputEmail.value = accData.email || '';
        if (prioritySelect) prioritySelect.value = String(accData.priority || 1);
        if (authTypeSelect) authTypeSelect.value = accData.auth_type || 'cli_token';
        if (inputCredential) {
          inputCredential.value = '';
          inputCredential.placeholder = '•••••••• (Để trống nếu không đổi khóa bảo mật)';
        }
        if (credentialHint) {
          credentialHint.innerHTML = '<span style="color: #00f0ff; font-weight: 500;">ℹ️ Giữ nguyên khóa cũ:</span> Để trống nếu bạn không muốn thay đổi khóa bảo mật / cookie token hiện tại.';
        }
        if (btnSaveText) btnSaveText.textContent = 'Lưu Thay Đổi';
      } else {
        if (modalTitle) modalTitle.textContent = 'Thêm Tài Khoản Mới';
        if (inputId) {
          inputId.value = '';
          inputId.readOnly = false;
          inputId.style.opacity = '1';
          inputId.style.cursor = 'text';
          inputId.placeholder = 'Ví dụ: gemini_acc_1';
        }
        if (providerSelect) providerSelect.value = 'gemini';
        if (inputLabel) inputLabel.value = '';
        if (inputEmail) inputEmail.value = '';
        if (prioritySelect) prioritySelect.value = '1';
        if (authTypeSelect) authTypeSelect.value = 'cli_token';
        if (inputCredential) {
          inputCredential.value = '';
          inputCredential.placeholder = '__Secure-1PSID=... (Dán cookies từ Tiện ích) hoặc sk-...';
        }
        if (credentialHint) {
          credentialHint.innerHTML = 'Được mã hóa an toàn bằng thuật toán AES-256 trong SQLite local.';
        }
        if (btnSaveText) btnSaveText.textContent = 'Lưu Tài Khoản';
      }

      updateAuthHint();
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      if (mode === 'add') {
        setTimeout(() => inputId && inputId.focus(), 150);
      } else {
        setTimeout(() => inputLabel && inputLabel.focus(), 150);
      }
    }

    function closeModal() {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      clearError();
    }

    function showError(msg) {
      if (!errorBox) return;
      errorBox.textContent = msg;
      errorBox.style.display = 'block';
    }

    function clearError() {
      if (!errorBox) return;
      errorBox.textContent = '';
      errorBox.style.display = 'none';
    }

    // Expose global openAccountModal function for external callers (App.js & Accounts.js)
    window.openAccountModal = openModal;

    // --- Modal Triggers ---
    if (btnOpen) {
      btnOpen.addEventListener('click', (e) => {
        e.preventDefault();
        openModal('add');
      });
    }

    if (btnClose) btnClose.addEventListener('click', closeModal);
    if (btnCancel) btnCancel.addEventListener('click', closeModal);

    // Click ra ngoài backdrop để đóng
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    // Phím Escape để đóng
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('open')) {
        closeModal();
      }
    });

    // --- Dynamic Hints on Change ---
    function updateAuthHint() {
      if (!authHint || !authTypeSelect || !providerSelect) return;
      const isCookie = authTypeSelect.value === 'cli_token';
      const provider = providerSelect.value;
      const isEdit = modal.dataset.mode === 'edit';

      if (isCookie) {
        if (provider === 'gemini') {
          authHint.innerHTML = 'Dán cookie <code>__Secure-1PSID</code> (sao chép 1-Click từ Tiện ích Chrome) để dùng <strong>Quota Web PRO</strong> tại <code>gemini.google.com</code>.';
        } else {
          authHint.innerHTML = 'Dán Web Session Cookie / Token xác thực (sao chép 1-Click từ Tiện ích Chrome).';
        }
        if (inputCredential && !inputCredential.value) {
          inputCredential.placeholder = isEdit
            ? '•••••••• (Để trống nếu không đổi khóa bảo mật)'
            : '__Secure-1PSID=... (Dán cookies đã sao chép từ Tiện ích)';
        }
      } else {
        authHint.innerHTML = 'Dán khóa <strong>API Key</strong> chính thức của dịch vụ (Google AI Studio / Anthropic / OpenAI).';
        if (inputCredential && !inputCredential.value) {
          inputCredential.placeholder = isEdit
            ? '•••••••• (Để trống nếu không đổi khóa bảo mật)'
            : 'sk-... (Nhập API Key chính thức)';
        }
      }
    }

    if (providerSelect) {
      providerSelect.addEventListener('change', () => {
        updateAuthHint();
        if (modal.dataset.mode !== 'edit' && inputId && !inputId.value) {
          const prov = providerSelect.value;
          inputId.placeholder = `Ví dụ: ${prov}_acc_1`;
        }
      });
    }

    if (authTypeSelect) {
      authTypeSelect.addEventListener('change', () => {
        updateAuthHint();
      });
    }

    // --- Performance Optimization: onBlur Validation (Zero Typing Lag) ---
    if (inputId) {
      inputId.addEventListener('blur', () => {
        const val = inputId.value.trim();
        inputId.value = val;
        if (val && !/^[a-zA-Z0-9_\-\.]+$/.test(val)) {
          showError('Mã ID chỉ nên chứa chữ cái, số, dấu gạch nối hoặc dấu gạch dưới.');
        } else {
          clearError();
        }
      });
    }

    if (inputLabel) {
      inputLabel.addEventListener('blur', () => {
        inputLabel.value = inputLabel.value.trim();
      });
    }

    if (inputCredential) {
      inputCredential.addEventListener('input', () => {
        if (modal.dataset.mode === 'edit' && credentialHint) {
          if (inputCredential.value.trim().length > 0) {
            credentialHint.innerHTML = '<span style="color: #10b981; font-weight: 500;">✓ Sẽ cập nhật:</span> Khóa bảo mật / cookie mới sẽ thay thế khóa cũ khi bấm Lưu.';
          } else {
            credentialHint.innerHTML = '<span style="color: #00f0ff; font-weight: 500;">ℹ️ Giữ nguyên khóa cũ:</span> Để trống nếu bạn không muốn thay đổi khóa bảo mật / cookie token hiện tại.';
          }
        }
      });

      inputCredential.addEventListener('blur', () => {
        inputCredential.value = inputCredential.value.trim();
        if (inputCredential.value.length > 0) {
          clearError();
        }
      });
    }

    // --- Submit Form ---
    if (btnSave) {
      btnSave.addEventListener('click', async () => {
        clearError();

        const isEdit = modal.dataset.mode === 'edit';
        const provider = providerSelect ? providerSelect.value : 'gemini';
        const id = inputId ? inputId.value.trim() : '';
        const label = inputLabel ? inputLabel.value.trim() : '';
        const email = inputEmail ? inputEmail.value.trim() : '';
        const priority = prioritySelect ? parseInt(prioritySelect.value, 10) : 1;
        const auth_type = authTypeSelect ? authTypeSelect.value : 'api_key';
        let credential = inputCredential ? inputCredential.value.trim() : '';

        if (!id) {
          showError('Vui lòng nhập mã định danh (ID) cho tài khoản.');
          if (inputId) inputId.focus();
          return;
        }

        btnSave.disabled = true;
        if (btnSaveSpinner) btnSaveSpinner.style.display = 'inline-block';
        if (btnSaveText) btnSaveText.textContent = isEdit ? 'Đang cập nhật...' : 'Đang lưu...';

        try {
          const res = await fetch('/api/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, provider, label, email, priority, auth_type, credential })
          });

          const data = await res.json();

          if (res.ok) {
            closeModal();

            const fetchAccounts = window.fetchAccounts || window.dashboardFetchAccounts;
            const fetchStats = window.fetchStats || window.dashboardFetchStats;
            if (typeof fetchAccounts === 'function') fetchAccounts();
            if (typeof fetchStats === 'function') fetchStats();
          } else {
            showError(data.error?.message || data.error || 'Không thể lưu tài khoản. Vui lòng thử lại.');
          }
        } catch (err) {
          showError(`Lỗi kết nối máy chủ: ${err.message}`);
        } finally {
          btnSave.disabled = false;
          if (btnSaveSpinner) btnSaveSpinner.style.display = 'none';
          if (btnSaveText) btnSaveText.textContent = isEdit ? 'Lưu Thay Đổi' : 'Lưu Tài Khoản';
        }
      });
    }

    updateAuthHint();
  });
})();
