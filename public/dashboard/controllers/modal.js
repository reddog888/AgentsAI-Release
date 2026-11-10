/**
 * Agents AI Local — Minimalist Account Modal Controller
 * Tối ưu hóa cực hạn: Hỗ trợ cả chế độ THÊM và CHỈNH SỬA tài khoản.
 * Tự động nhận diện và đồng bộ 2 cookies thông minh từ Tiện ích Chrome.
 */
(() => {
  'use strict';

  function initAccountModal() {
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
    const groupUserPrefix = document.getElementById('form-group-user-prefix');
    const inputUserPrefix = document.getElementById('modal-user-prefix');
    const tierSelect = document.getElementById('modal-tier');
    const prioritySelect = document.getElementById('modal-priority');
    const authTypeSelect = document.getElementById('modal-auth-type');
    const executionModeSelect = document.getElementById('modal-execution-mode');
    const inputCredential = document.getElementById('modal-credential');
    const authHint = document.getElementById('modal-auth-hint');
    const credentialHint = document.getElementById('credential-default-hint');
    const groupProxyToggle = document.getElementById('form-group-proxy-toggle');
    const toggleProxy = document.getElementById('modal-toggle-proxy');
    const groupBaseUrl = document.getElementById('form-group-base-url');
    const inputBaseUrl = document.getElementById('modal-base-url');
    const errorBox = document.getElementById('modal-error-msg');

    if (!modal) return;
    if (modal.dataset.initialized === 'true') return;
    modal.dataset.initialized = 'true';

    let modalOpenedAt = 0;

    // --- State & Visibility ---
    function syncProxyVisibility() {
      if (!authTypeSelect) return;
      const isApiKey = authTypeSelect.value === 'api_key';
      const proxyDisplay = isApiKey ? 'block' : 'none';
      if (groupProxyToggle && groupProxyToggle.style.display !== proxyDisplay) {
        groupProxyToggle.style.display = proxyDisplay;
      }
      const showBaseUrl = isApiKey && Boolean(toggleProxy && toggleProxy.checked);
      const baseDisplay = showBaseUrl ? 'block' : 'none';
      if (groupBaseUrl && groupBaseUrl.style.display !== baseDisplay) {
        groupBaseUrl.style.display = baseDisplay;
      }
      if (inputBaseUrl && inputBaseUrl.disabled !== !showBaseUrl) {
        inputBaseUrl.disabled = !showBaseUrl;
      }
    }

    function syncUserPrefixVisibility() {
      const show = modal.dataset.mode === 'edit' && providerSelect?.value === 'gemini';
      const prefixDisplay = show ? 'block' : 'none';
      if (groupUserPrefix && groupUserPrefix.style.display !== prefixDisplay) {
        groupUserPrefix.style.display = prefixDisplay;
      }
      if (inputUserPrefix && inputUserPrefix.disabled !== !show) {
        inputUserPrefix.disabled = !show;
      }
    }

    function syncProviderFields(selectedMode) {
      if (!providerSelect) return;
      const provider = providerSelect.value;
      const isGemini = provider === 'gemini';

      // 1. Đồng bộ Loại xác thực (IDE Token vs CLI Token)
      const optIdeToken = document.getElementById('opt-auth-ide-token') || authTypeSelect?.querySelector('option[value="ide_token"]');
      const ideText = isGemini ? 'IDE Token' : 'CLI Token';
      if (optIdeToken && optIdeToken.textContent !== ideText) {
        optIdeToken.textContent = ideText;
      }
      const optOauth = authTypeSelect?.querySelector('option[value="oauth_refresh"]');
      if (optOauth) {
        const isOauthHidden = provider !== 'openai';
        if (optOauth.hidden !== isOauthHidden) {
          optOauth.hidden = isOauthHidden;
          optOauth.disabled = isOauthHidden;
        }
        if (isOauthHidden && authTypeSelect.value === 'oauth_refresh') {
          authTypeSelect.value = 'cli_token';
        }
      }

      // 2. Đồng bộ Chế độ thực thi (IDE vs CLI)
      const optExec = document.getElementById('opt-exec-ide-cli') || executionModeSelect?.querySelector('option[value="ide"], option[value="cli"]');
      const targetExecVal = isGemini ? 'ide' : 'cli';
      const targetExecText = isGemini ? 'IDE' : 'CLI';
      if (optExec) {
        if (optExec.value !== targetExecVal) optExec.value = targetExecVal;
        if (optExec.textContent !== targetExecText) optExec.textContent = targetExecText;
      }

      if (executionModeSelect) {
        const current = selectedMode || executionModeSelect.value;
        if (current === 'ide' || current === 'cli') {
          if (executionModeSelect.value !== targetExecVal) executionModeSelect.value = targetExecVal;
        } else if (current && executionModeSelect.value !== current) {
          executionModeSelect.value = current;
        }
      }

      // 3. Cập nhật gợi ý hint
      const modeHint = document.getElementById('modal-mode-hint');
      if (modeHint) {
        const hintText = isGemini
          ? 'Chế độ IDE cho Gemini.'
          : (provider === 'openai' ? 'Chế độ CLI cho OpenAI.' : 'Chế độ CLI cho Claude.');
        if (modeHint.textContent !== hintText) modeHint.textContent = hintText;
      }
    }

    function syncAllFields() {
      updateAuthHint();
      syncUserPrefixVisibility();
      syncProviderFields();
      syncProxyVisibility();
    }

    function openModal(mode = 'add', accData = null) {
      clearError();
      modal.dataset.mode = mode;
      const endpointHint = document.getElementById('base-url-hint');
      if (endpointHint) endpointHint.textContent = accData?.base_url && !accData.api_endpoint_exact
        ? 'Tài khoản đang lưu Base URL kiểu cũ. Khi lưu lại, hãy nhập endpoint đầy đủ từ nhà cung cấp; hệ thống không tự chuyển đổi.'
        : 'Dán URL endpoint đầy đủ từ nhà cung cấp. Gửi đúng URL đã nhập, không tự nối đường dẫn.';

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
        if (inputUserPrefix) inputUserPrefix.value = accData.provider === 'gemini' ? (accData.user_prefix || '') : '';
        if (tierSelect) tierSelect.value = (accData.detected_tier || 'free').toLowerCase();
        if (prioritySelect) prioritySelect.value = String(accData.priority || 1);
        if (authTypeSelect) authTypeSelect.value = accData.auth_type || 'cli_token';
        const rawMode = accData.execution_mode || (accData.auth_type === 'api_key' ? 'api' : (accData.provider === 'openai' && accData.auth_type === 'oauth_refresh' ? 'cli' : 'web'));
        syncProviderFields(rawMode);
        const hasProxy = Boolean(accData.base_url && String(accData.base_url).trim());
        if (toggleProxy) toggleProxy.checked = hasProxy;
        if (inputBaseUrl) inputBaseUrl.value = accData.base_url || '';
        if (inputCredential) {
          inputCredential.value = '';
          inputCredential.placeholder = '•••••••• (Để trống nếu không đổi khóa)';
        }
        if (credentialHint) {
          credentialHint.innerHTML = 'Để trống nếu giữ nguyên khóa cũ.';
        }
        if (btnSaveText) btnSaveText.textContent = 'Lưu Thay Đổi';
      } else {
        if (modalTitle) modalTitle.textContent = 'Thêm Tài Khoản Mới';
        if (inputId) {
          inputId.value = '';
          inputId.readOnly = false;
          inputId.style.opacity = '1';
          inputId.style.cursor = 'text';
          inputId.placeholder = 'Ví dụ: gemini_acc_xxx';
        }
        if (providerSelect) providerSelect.value = 'gemini';
        if (inputLabel) inputLabel.value = '';
        if (inputEmail) inputEmail.value = '';
        if (inputUserPrefix) inputUserPrefix.value = '';
        if (tierSelect) tierSelect.value = 'free';
        if (prioritySelect) prioritySelect.value = '1';
        if (authTypeSelect) authTypeSelect.value = 'cli_token';
        syncProviderFields('web');
        if (toggleProxy) toggleProxy.checked = false;
        if (inputBaseUrl) inputBaseUrl.value = '';
        if (inputCredential) {
          inputCredential.value = '';
          inputCredential.placeholder = '__Secure-xxx=... hoặc session cookies / sk-...';
        }
        if (credentialHint) {
          credentialHint.innerHTML = 'Mã hóa AES-256 an toàn trong SQLite local.';
        }
        if (btnSaveText) btnSaveText.textContent = 'Lưu Tài Khoản';
      }

      updateAuthHint();
      syncProxyVisibility();
      syncUserPrefixVisibility();

      modalOpenedAt = Date.now();
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      if (mode === 'add') {
        setTimeout(() => inputId && inputId.focus(), 50);
      } else {
        setTimeout(() => inputLabel && inputLabel.focus(), 50);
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
        e.preventDefault?.();
        e.stopPropagation?.();
        openModal('add');
      });
    }

    if (btnClose) btnClose.addEventListener('click', closeModal);
    if (btnCancel) btnCancel.addEventListener('click', closeModal);

    // Backdrop click with safe pointer-down tracking (no accidental close when selecting or clicking dropdowns)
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

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('open')) {
        closeModal();
      }
    });

    function updateAuthHint() {
      if (!authHint || !authTypeSelect || !providerSelect) return;
      const isCookie = authTypeSelect.value === 'cli_token';
      const provider = providerSelect.value;
      const isEdit = modal.dataset.mode === 'edit';

      const targetHtml = isCookie
        ? (provider === 'gemini'
            ? 'Dán cookie <code>__Secure-xxx</code> từ Extension.'
            : 'Dán session cookie từ Extension.')
        : 'Dán API Key chính thức.';

      if (authHint.innerHTML !== targetHtml) {
        authHint.innerHTML = targetHtml;
      }

      if (inputCredential && !inputCredential.value) {
        const targetPlaceholder = isCookie
          ? (isEdit ? '•••••••• (Để trống nếu không đổi khóa)' : '__Secure-xxx=... hoặc session cookies')
          : (isEdit ? '•••••••• (Để trống nếu không đổi khóa)' : 'sk-... (Nhập API Key)');
        if (inputCredential.placeholder !== targetPlaceholder) {
          inputCredential.placeholder = targetPlaceholder;
        }
      }
    }

    if (providerSelect) {
      providerSelect.addEventListener('change', () => {
        syncAllFields();
        if (modal.dataset.mode !== 'edit' && inputId && !inputId.value) {
          const prov = providerSelect.value;
          inputId.placeholder = `Ví dụ: ${prov}_acc_1`;
        }
      });
    }

    if (authTypeSelect) {
      authTypeSelect.addEventListener('change', () => {
        if (authTypeSelect.value !== 'api_key') {
          if (toggleProxy) toggleProxy.checked = false;
          if (inputBaseUrl) inputBaseUrl.value = '';
        }
        syncAllFields();
      });
    }

    if (toggleProxy) {
      toggleProxy.addEventListener('change', () => {
        syncProxyVisibility();
        if (toggleProxy.checked && inputBaseUrl) {
          inputBaseUrl.focus();
        } else if (!toggleProxy.checked && inputBaseUrl) {
          inputBaseUrl.value = '';
        }
      });
    }

    if (inputBaseUrl) {
      inputBaseUrl.addEventListener('blur', () => {
        inputBaseUrl.value = inputBaseUrl.value.trim();
      });
    }

    // --- Performance Optimization: onBlur Validation (Zero Typing Lag) ---
    if (inputId) {
      inputId.addEventListener('blur', () => {
        const val = inputId.value.trim();
        inputId.value = val;
        if (val && !/^[a-zA-Z0-9_\-\.]+$/.test(val)) {
          showError('Mã ID chỉ gồm chữ cái, số, gạch dưới hoặc gạch ngang.');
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

    if (inputUserPrefix) {
      inputUserPrefix.addEventListener('blur', () => {
        inputUserPrefix.value = inputUserPrefix.value.trim();
        const value = inputUserPrefix.value;
        if (value && !/^\/u\/\d+$/.test(value)) {
          showError('Gemini Profile Prefix phải có định dạng /u/N, ví dụ /u/0 hoặc /u/1.');
        } else {
          clearError();
        }
      });
    }

    if (inputCredential) {
      inputCredential.addEventListener('change', () => {
        if (modal.dataset.mode === 'edit' && credentialHint) {
          if (inputCredential.value.trim().length > 0) {
            credentialHint.innerHTML = '<span style="color: #10b981;">✓ Sẽ cập nhật khóa mới khi Lưu.</span>';
          } else {
            credentialHint.innerHTML = 'Để trống nếu giữ nguyên khóa cũ.';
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
        const user_prefix = inputUserPrefix ? inputUserPrefix.value.trim() : '';
        const detected_tier = tierSelect ? tierSelect.value : 'free';
        const priority = prioritySelect ? parseInt(prioritySelect.value, 10) : 1;
        const auth_type = authTypeSelect ? authTypeSelect.value : 'api_key';
        const execution_mode = executionModeSelect ? executionModeSelect.value : 'web';
        let credential = inputCredential ? inputCredential.value.trim() : '';
        let base_url = '';
        if (auth_type === 'api_key' && toggleProxy && toggleProxy.checked) {
          base_url = inputBaseUrl ? inputBaseUrl.value.trim() : '';
          if (!base_url) {
            showError('Vui lòng nhập endpoint API đầy đủ hoặc tắt công tắc.');
            if (inputBaseUrl) inputBaseUrl.focus();
            return;
          }
        }

        const planNameMap = {
          gemini: { free: 'Gemini Free', go: 'Gemini Go', k12: 'Gemini K12', plus: 'Gemini Plus', pro: 'Gemini Advanced', ultra: 'Gemini Ultra' },
          openai: { free: 'ChatGPT Free', go: 'ChatGPT Go', k12: 'ChatGPT K12 / Edu', plus: 'ChatGPT Plus', pro: 'ChatGPT Pro', ultra: 'ChatGPT Team / Enterprise' },
          claude: { free: 'Claude Free', go: 'Claude Go', k12: 'Claude K12', plus: 'Claude Plus', pro: 'Claude Pro', ultra: 'Claude Team' }
        };
        const api_endpoint_exact = auth_type === 'api_key' && execution_mode === 'api' && Boolean(toggleProxy?.checked);
        if (api_endpoint_exact) {
          try {
            const endpoint = new URL(base_url);
            if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.pathname === '/' || /^\/v\d+[a-z]*\/?$/i.test(endpoint.pathname)) throw new Error();
          } catch {
            showError('Nhập endpoint đầy đủ, ví dụ https://api.mwapi.dev/v1/messages; không chỉ domain hoặc /v1.');
            inputBaseUrl?.focus(); return;
          }
        }
        const plan_name = planNameMap[provider]?.[detected_tier] || `${provider.toUpperCase()} ${detected_tier.toUpperCase()}`;

        if (!id) {
          showError('Vui lòng nhập mã định danh (ID) cho tài khoản.');
          if (inputId) inputId.focus();
          return;
        }

        if (isEdit && provider === 'gemini' && user_prefix && !/^\/u\/\d+$/.test(user_prefix)) {
          showError('Gemini Profile Prefix phải có định dạng /u/N, ví dụ /u/0 hoặc /u/1.');
          if (inputUserPrefix) inputUserPrefix.focus();
          return;
        }

        btnSave.disabled = true;
        if (btnSaveSpinner) btnSaveSpinner.style.display = 'inline-block';
        if (btnSaveText) btnSaveText.textContent = isEdit ? 'Đang cập nhật...' : 'Đang lưu...';

        try {
          const res = await fetch(api_endpoint_exact ? '/api/accounts/exact-endpoint' : '/api/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id, provider, label, email, priority, auth_type, credential,
              detected_tier, plan_name, base_url, execution_mode,
              api_endpoint_exact,
              ...(isEdit && provider === 'gemini' ? { user_prefix } : {}),
            })
          });

          const data = await res.json();

          if (api_endpoint_exact && res.status === 404) {
            showError('Server chưa nạp chế độ endpoint chính xác. Hãy restart Server rồi lưu lại; chưa có thay đổi nào được gửi tới route cũ.');
            return;
          }

          if (res.ok) {
            closeModal();

            const fetchAccounts = window.fetchAccounts || window.dashboardFetchAccounts;
            if (typeof fetchAccounts === 'function') fetchAccounts();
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
  }

  window.initAccountModal = initAccountModal;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAccountModal);
  } else {
    initAccountModal();
  }
})();
