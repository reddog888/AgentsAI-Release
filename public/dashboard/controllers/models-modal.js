/**
 * Agents AI Local — Models & Reasoning Configuration Controller
 * Chịu trách nhiệm tương tác người dùng, mở/đóng modal, event delegation, scoped account storage và validation.
 */
(() => {
  'use strict';

  let activeProvider = 'openai';
  let activeModelId = 'auto';
  let editingModelId = null;
  let editingTransportsSource = '';

  function initModelsModal() {
    const modal = document.getElementById('modal-manage-models');
    if (!modal) return;
    if (modal.dataset.initialized === 'true') return;
    modal.dataset.initialized = 'true';

    let modalOpenedAt = 0;

    // DOM Elements
    const modalTitle = document.getElementById('models-modal-title');
    const btnClose = document.getElementById('btn-close-models-modal');
    const btnCancel = document.getElementById('btn-cancel-models-modal');
    const btnSave = document.getElementById('btn-save-models-config');
    const btnSaveText = document.getElementById('btn-save-models-text');
    const btnSaveSpinner = document.getElementById('btn-save-models-spinner');
    const alertBox = document.getElementById('models-modal-alert');

    const modelGrid = document.getElementById('model-grid');
    const modelsCountBadge = document.getElementById('models-count-badge');

    const formLabel = document.getElementById('model-form-label');
    const registryModelId = document.getElementById('registry-model-id');
    const registryModelName = document.getElementById('registry-model-name');
    const registryTransports = document.getElementById('registry-model-transports');
    const btnCancelEdit = document.getElementById('btn-cancel-edit-model');
    const btnAddCustomModel = document.getElementById('btn-add-custom-model');
    const btnAddText = document.getElementById('btn-add-model-text');

    const reasoningSection = document.getElementById('reasoning-effort-section');
    const reasoningModelName = document.getElementById('reasoning-model-name');
    const reasoningEffortBadge = document.getElementById('reasoning-effort-badge');
    const reasoningTrackFill = document.getElementById('reasoning-track-fill');
    const reasoningSlider = document.getElementById('reasoning-effort-slider');

    // Helper: Alert box
    function showAlert(msg, isSuccess = false) {
      if (!alertBox) return;
      alertBox.textContent = msg;
      alertBox.className = `modal-alert-box ${isSuccess ? 'alert-success' : 'alert-error'}`;
    }

    function clearAlert() {
      if (!alertBox) return;
      alertBox.textContent = '';
      alertBox.className = 'modal-alert-box';
    }

    // Helper: Query model from registry
    function getTargetModel(modelId) {
      return (window.ModelRegistry?.getModels(activeProvider) || []).find(m => m.id.toLowerCase() === String(modelId || '').toLowerCase());
    }

    // Grid & Slider Renderers
    function refreshGrid() {
      const allModels = window.ModelRegistry?.getModels(activeProvider) || [];
      window.renderModelGrid?.(modelGrid, {
        allModels,
        activeModelId,
        editingModelId,
        modelsCountBadge,
        reasoningModelName,
        activeProvider
      });

      // Nếu đang chọn 'auto' thì khóa thanh range, nếu chọn model cụ thể thì cho phép kéo
      const isAuto = String(activeModelId || '').toLowerCase() === 'auto';

      if (reasoningSection) {
        if (isAuto) {
          reasoningSection.style.opacity = '0.45';
          if (reasoningSlider) reasoningSlider.disabled = true;
          window.updateReasoningUI?.(3, {
            reasoningEffortBadge,
            reasoningTrackFill,
            isDisabled: true
          });
        } else {
          reasoningSection.style.opacity = '1';
          if (reasoningSlider) reasoningSlider.disabled = Boolean(isSaving);
          const currentStep = reasoningSlider ? parseInt(reasoningSlider.value, 10) : 3;
          syncReasoningUI(currentStep);
        }
      }
    }

    function syncReasoningUI(step) {
      const isAuto = String(activeModelId || '').toLowerCase() === 'auto';
      window.updateReasoningUI?.(step, {
        reasoningEffortBadge,
        reasoningTrackFill,
        isDisabled: isAuto
      });
    }

    // Form State Management
    function resetFormState() {
      editingModelId = null;
      if (registryModelId) {
        registryModelId.value = '';
        registryModelId.disabled = false;
      }
      if (registryModelName) registryModelName.value = '';
      if (registryTransports) registryTransports.value = '';
      editingTransportsSource = '';
      if (formLabel) formLabel.textContent = 'Thêm Model Mới';
      if (btnAddText) btnAddText.textContent = '+ Thêm';
      if (btnCancelEdit) btnCancelEdit.style.display = 'none';
      refreshGrid();
    }

    function setEditMode(modelId) {
      if (!modelId || modelId === 'auto') return;
      clearAlert();
      const target = getTargetModel(modelId);
      if (!target) return;

      editingTransportsSource = target.transports ? JSON.stringify(target.transports,null,2) : '';
      if (registryTransports) registryTransports.value = editingTransportsSource;
      isDirty = true;
      editingModelId = modelId;
      activeModelId = modelId;

      if (registryModelId) {
        registryModelId.value = target.id;
        registryModelId.disabled = false;
      }
      if (registryModelName) registryModelName.value = target.name || (window.formatModelName ? window.formatModelName(target.id) : target.id);
      if (formLabel) formLabel.textContent = 'Chỉnh Sửa Model';
      if (btnAddText) btnAddText.textContent = 'Lưu';
      if (btnCancelEdit) btnCancelEdit.style.display = 'inline-flex';

      refreshGrid();
    }

    async function handleDelete(modelId) {
      if (!modelId || modelId === 'auto' || isSaving) return;
      clearAlert();
      const target = getTargetModel(modelId);
      const displayName = target?.name || modelId;

      if (!confirm(`Bạn có chắc chắn muốn xóa model "${displayName}" (${modelId})?`)) return;

      setSavingState(true);
      try {
        const res = await window.ModelRegistry?.remove(activeProvider, modelId);
        if (!res?.success) {
          showAlert(res?.error || 'Không thể xóa model.');
          return;
        }

        isDirty = true;
        if (activeModelId === modelId) activeModelId = 'auto';
        if (editingModelId === modelId) resetFormState();
        else refreshGrid();
        showAlert(`Đã xóa model "${displayName}" thành công.`, true);
      } catch (err) {
        showAlert(err.message || 'Lỗi khi xóa model.');
      } finally {
        setSavingState(false);
      }
    }

    async function handleSaveModel() {
      if (isSaving) return;
      clearAlert();
      const modelId = registryModelId ? registryModelId.value.trim() : '';
      const modelName = registryModelName ? registryModelName.value.trim() : '';

      if (!modelId) {
        showAlert('Vui lòng nhập Mã Model.');
        registryModelId?.focus();
        return;
      }

      const cleanId = window.normalizeLegacyModelId ? window.normalizeLegacyModelId(modelId) : modelId;
      const finalName = modelName || (window.formatModelName ? window.formatModelName(cleanId) : cleanId);
      const isEdit = Boolean(editingModelId);

      let options = {};
      try {
        const advanced = registryTransports?.value.trim();
        // Omit untouched transport metadata so a renamed ID updates only derived slugs on the server.
        if (advanced && (!isEdit || advanced !== editingTransportsSource.trim())) options.transports = JSON.parse(advanced);
      }
      catch { showAlert('Cấu hình kết nối phải là JSON hợp lệ.'); return; }
      setSavingState(true);
      try {
        const res = isEdit
          ? await window.ModelRegistry?.update(activeProvider, editingModelId, cleanId, finalName, options)
          : await window.ModelRegistry?.add(activeProvider, cleanId, finalName, options);

        if (!res?.success) {
          if (res?.alreadyExisted || res?.status === 409) {
            await window.ModelRegistry?.syncRemote?.();
            activeModelId = cleanId;
            resetFormState();
            showAlert(`Model "${finalName}" (${cleanId}) đã có sẵn trong danh mục và đã được cập nhật hiển thị.`, true);
            return;
          }
          showAlert(res?.error || `Không thể ${isEdit ? 'cập nhật' : 'thêm'} model.`);
          return;
        }

        isDirty = true;
        activeModelId = res.modelId || cleanId;
        resetFormState();
        showAlert(`Đã ${isEdit ? 'cập nhật' : 'thêm'} model "${finalName}" thành công!`, true);
      } catch (err) {
        showAlert(err.message || `Lỗi khi ${isEdit ? 'cập nhật' : 'thêm'} model.`);
      } finally {
        setSavingState(false);
      }
    }

    let openGeneration = 0;
    let isDirty = false;
    let isSaving = false;
    let isLoadingConfig = false;

    // Helper to toggle interactive state while saving
    function setSavingState(saving) {
      isSaving = saving;
      if (btnSave) btnSave.disabled = saving || isLoadingConfig;
      if (btnSaveSpinner) btnSaveSpinner.style.display = saving ? 'inline-block' : 'none';
      if (btnSaveText) btnSaveText.textContent = saving ? '...' : 'Lưu';
      if (reasoningSlider) reasoningSlider.disabled = saving || activeModelId === 'auto';
      if (btnAddCustomModel) btnAddCustomModel.disabled = saving;
      if (registryModelId) registryModelId.disabled = saving;
      if (registryModelName) registryModelName.disabled = saving;
    }

    // Modal Lifecycle
    function openModal(provider = 'openai') {
      const currentGen = ++openGeneration;
      modalOpenedAt = Date.now();
      isDirty = false;
      isLoadingConfig = true;
      setSavingState(false);
      if (btnSave) btnSave.disabled = true;
      activeProvider = provider;
      editingModelId = null;
      clearAlert();

      const provData = window.DEFAULT_REGISTRY?.[provider] || { name: provider };

      if (modalTitle) {
        const safeName = (window.escapeHtml ? window.escapeHtml(provData.name) : provData.name).toUpperCase();
        modalTitle.innerHTML = `Cấu hình Models <span id="models-modal-provider" class="provider-tag tag-${provider}">${safeName}</span>`;
      }

      const cfg = window.loadActiveConfig ? window.loadActiveConfig(provider) : { modelId: 'auto', reasoningStep: 3 };
      activeModelId = cfg.modelId || 'auto';
      resetFormState();

      if (reasoningSection) {
        const hasReasoning = Boolean(provData.supportReasoning);
        reasoningSection.style.display = hasReasoning ? 'flex' : 'none';
        if (hasReasoning) {
          const step = cfg.reasoningStep || 3;
          if (reasoningSlider) reasoningSlider.value = step;
          syncReasoningUI(step);
        }
      }

      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      // Đồng bộ danh mục model và nạp cấu hình mới nhất từ backend SQLite phối hợp đồng thời
      const syncTask = window.ModelRegistry?.syncRemote ? window.ModelRegistry.syncRemote().catch(() => null) : Promise.resolve(null);
      const configTask = fetch(`/api/accounts/model-config?provider=${encodeURIComponent(provider)}`)
        .then(async (res) => {
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `HTTP ${res.status}`);
          }
          return res.json();
        });

      Promise.all([syncTask, configTask])
        .then(([_, data]) => {
          if (currentGen !== openGeneration) return;
          isLoadingConfig = false;
          if (btnSave && !isSaving) btnSave.disabled = false;
          if (isDirty || isSaving) return;
          if (data?.success) {
            let targetModelId = 'auto';
            if (data.config) {
              const rawServerModelId = data.config.modelId || 'auto';
              const cleanServerModelId = window.normalizeLegacyModelId ? window.normalizeLegacyModelId(rawServerModelId) : rawServerModelId;
              if (cleanServerModelId !== 'auto' && window.ModelRegistry) {
                const existingModel = (window.ModelRegistry.getModels(provider) || []).find(m => m.id.toLowerCase() === cleanServerModelId.toLowerCase());
                if (existingModel) {
                  targetModelId = existingModel.id;
                } else {
                  targetModelId = cleanServerModelId;
                }
              } else {
                targetModelId = 'auto';
              }
              if (typeof data.config.reasoningStep === 'number' && reasoningSlider) {
                reasoningSlider.value = data.config.reasoningStep;
                syncReasoningUI(data.config.reasoningStep);
              }
              try {
                localStorage.setItem(window.getStorageConfigKey(provider), JSON.stringify(data.config));
              } catch {}
            } else {
              targetModelId = 'auto';
              if (reasoningSlider) {
                reasoningSlider.value = 3;
                syncReasoningUI(3);
              }
              try {
                localStorage.removeItem(window.getStorageConfigKey(provider));
              } catch {}
            }

            activeModelId = targetModelId;
            refreshGrid();
          }
        })
        .catch((err) => {
          if (currentGen === openGeneration) {
            isLoadingConfig = false;
            if (btnSave && !isSaving) btnSave.disabled = false;
            if (!isDirty && !isSaving) {
              console.warn('[ModelsModal] Lỗi nạp cấu hình từ server:', err);
              showAlert('Không thể nạp cấu hình mới nhất từ máy chủ. Đang hiển thị cấu hình cục bộ.');
              refreshGrid();
            }
          }
        });
    }

    function closeModal() {
      openGeneration++;
      isDirty = false;
      setSavingState(false);
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      resetFormState();
      clearAlert();
    }

    window.openModelsModal = openModal;

    // Event Bindings
    if (btnClose) btnClose.addEventListener('click', closeModal);
    if (btnCancel) btnCancel.addEventListener('click', closeModal);

    // Backdrop click with safe pointer-down tracking (no accidental close when dragging slider or text)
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

    btnCancelEdit?.addEventListener('click', () => {
      if (isSaving) return;
      resetFormState();
      clearAlert();
    });

    btnAddCustomModel?.addEventListener('click', handleSaveModel);

    [registryModelId, registryModelName].forEach(inp => {
      inp?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleSaveModel();
        }
      });
    });

    // Model Grid Event Delegation (Select, Edit, Delete)
    modelGrid?.addEventListener('click', (e) => {
      if (isSaving) return;
      const card = e.target.closest('.model-item');
      if (!card) return;

      const actionTrigger = e.target.closest('[data-action]');
      const action = actionTrigger?.dataset?.action;
      const modelId = actionTrigger?.dataset?.modelId || card.dataset.modelId;

      if (action === 'edit') {
        setEditMode(modelId);
        return;
      }
      if (action === 'delete') {
        handleDelete(modelId);
        return;
      }

      if (modelId) {
        isDirty = true;
        activeModelId = modelId;
        if (editingModelId && editingModelId !== modelId) {
          resetFormState();
        } else {
          // Fast in-place class toggle — 0ms lag, zero flickering, no DOM thrashing
          const items = modelGrid.querySelectorAll('.model-item');
          const targetLower = String(modelId).toLowerCase();
          items.forEach(item => {
            const isMatch = String(item.dataset.modelId || '').toLowerCase() === targetLower;
            item.classList.toggle('active', isMatch);
            item.classList.toggle('is-sticky-active', isMatch);
          });
          // Update reasoning slider
          const isAuto = targetLower === 'auto';
          if (reasoningSection) {
            reasoningSection.style.opacity = isAuto ? '0.45' : '1';
            if (reasoningSlider) reasoningSlider.disabled = isAuto || Boolean(isSaving);
            const currentStep = reasoningSlider ? parseInt(reasoningSlider.value, 10) : 3;
            syncReasoningUI(currentStep);
          }
          if (reasoningModelName) {
            const allModels = window.ModelRegistry?.getModels(activeProvider) || [];
            const selectedOpt = allModels.find(m => String(m.id || '').toLowerCase() === targetLower);
            const defaultName = window.DEFAULT_REGISTRY?.[activeProvider]?.name || 'Auto';
            const displayName = selectedOpt ? (selectedOpt.name || (window.formatModelName ? window.formatModelName(selectedOpt.id) : selectedOpt.id)) : defaultName;
            reasoningModelName.textContent = selectedOpt && selectedOpt.id !== 'auto'
              ? (displayName.split('(')[0].trim() || defaultName)
              : defaultName;
          }
        }
      }
    });

    // Slider Input Event (batched via requestAnimationFrame)
    let sliderRaf = null;
    reasoningSlider?.addEventListener('input', (e) => {
      if (isSaving) return;
      isDirty = true;
      const val = e.target.value;
      if (sliderRaf) cancelAnimationFrame(sliderRaf);
      sliderRaf = requestAnimationFrame(() => {
        sliderRaf = null;
        syncReasoningUI(val);
      });
    });

    // Ticks Click Event
    const reasoningTicks = document.querySelector('#reasoning-effort-section .reasoning-ticks');
    reasoningTicks?.addEventListener('click', (e) => {
      const span = e.target.closest('[data-step]');
      if (!span || isSaving || reasoningSlider?.disabled) return;
      const step = parseInt(span.dataset.step, 10);
      if (step && reasoningSlider) {
        reasoningSlider.value = step;
        isDirty = true;
        syncReasoningUI(step);
      }
    });

    // Save Active Config
    btnSave?.addEventListener('click', async () => {
      if (isSaving) return;
      clearAlert();
      const saveGen = openGeneration;
      const saveProv = activeProvider;
      const reasoningStep = reasoningSlider ? parseInt(reasoningSlider.value, 10) : 3;

      setSavingState(true);

      const cfg = {
        provider: saveProv,
        strategy: activeModelId === 'auto' ? 'auto' : 'custom',
        modelId: activeModelId,
        reasoningStep,
        updatedAt: new Date().toISOString()
      };

      try {
        if (!window.saveActiveConfig) {
          throw new Error('Hệ thống lưu trữ cấu hình (saveActiveConfig) chưa sẵn sàng.');
        }
        await window.saveActiveConfig(saveProv, cfg);
        if (saveGen === openGeneration && saveProv === activeProvider) {
          closeModal();
        }
      } catch (err) {
        console.warn('Lỗi lưu cấu hình model:', err);
        if (saveGen === openGeneration && saveProv === activeProvider) {
          showAlert(err.message || 'Không thể lưu cấu hình Model lên máy chủ.');
        }
      } finally {
        if (saveGen === openGeneration && saveProv === activeProvider) {
          setSavingState(false);
        }
      }
    });

    // Global Action Trigger for [data-action="manage-models"]
    document.addEventListener('click', (e) => {
      const btn = e.target.closest?.('[data-action="manage-models"]');
      if (!btn) return;
      e.preventDefault?.();
      e.stopPropagation?.();
      const provider = btn.dataset.provider || 'openai';
      openModal(provider);
    });
  }

  window.initModelsModal = initModelsModal;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initModelsModal);
  } else {
    initModelsModal();
  }
})();
