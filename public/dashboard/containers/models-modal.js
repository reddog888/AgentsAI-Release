/**
 * Agents AI Local — Models Modal Container (UI Renderer)
 * Chịu trách nhiệm render danh sách model cards và cập nhật thanh kéo reasoning effort.
 */
(() => {
  'use strict';

  const escapeHtml = window.escapeHtml || (s => String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m])));

  const ICONS = window.ACCOUNT_ICONS || {
    edit: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`,
    delete: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>`
  };

  /**
   * Render single model card (Model tuỳ chỉnh có nút Sửa và Xóa, model chuẩn builtin chỉ cho phép Sửa, 'auto' không có nút thao tác)
   */
  function renderModelCard(m, { isActive, isEditing }) {
    const card = document.createElement('div');
    card.className = `model-item ${(isActive || isEditing) ? 'is-sticky-active active' : ''}`;
    card.dataset.modelId = m.id;

    const displayName = m.name || (window.formatModelName ? window.formatModelName(m.id) : m.id);
    const canDelete = m.id !== 'auto';
    const canEdit = m.id !== 'auto';

    card.innerHTML = `
      <div class="model-info-block">
        <span class="model-name" title="${escapeHtml(displayName)}">
          ${escapeHtml(displayName)}
        </span>
      </div>

      ${(canEdit || canDelete) ? `
        <div class="acc-actions">
          ${canEdit ? `
            <button type="button" class="btn-acc-action btn-edit" title="Chỉnh sửa model" data-action="edit" data-model-id="${escapeHtml(m.id)}">
              ${ICONS.edit || ''}
              <span>Sửa</span>
            </button>
          ` : ''}
          ${canDelete ? `
            <button type="button" class="btn-acc-action btn-delete" title="Xóa model" data-action="delete" data-model-id="${escapeHtml(m.id)}">
              ${ICONS.delete || ''}
              <span>Xóa</span>
            </button>
          ` : ''}
        </div>
      ` : ''}
    `;
    return card;
  }

  /**
   * Render entire grid using DocumentFragment
   */
  function renderModelGrid(modelGrid, { allModels, activeModelId, editingModelId, modelsCountBadge, reasoningModelName, activeProvider }) {
    if (!modelGrid) return;
    modelGrid.innerHTML = '';

    if (modelsCountBadge) {
      modelsCountBadge.textContent = `${allModels ? allModels.length : 0}`;
    }

    if (!Array.isArray(allModels) || allModels.length === 0) return;

    const fragment = document.createDocumentFragment();
    const currentActiveLower = String(activeModelId || '').toLowerCase();
    const currentEditLower = String(editingModelId || '').toLowerCase();

    allModels.forEach(m => {
      const modelIdLower = String(m.id || '').toLowerCase();
      const isActive = currentActiveLower === modelIdLower;
      const isEditing = currentEditLower === modelIdLower;
      fragment.appendChild(renderModelCard(m, { isActive, isEditing }));
    });
    modelGrid.appendChild(fragment);

    // Update Reasoning Model header label
    if (reasoningModelName) {
      const selectedOpt = allModels.find(m => String(m.id || '').toLowerCase() === currentActiveLower);
      const defaultName = window.DEFAULT_REGISTRY?.[activeProvider]?.name || 'Auto';
      const displayName = selectedOpt ? (selectedOpt.name || (window.formatModelName ? window.formatModelName(selectedOpt.id) : selectedOpt.id)) : defaultName;
      reasoningModelName.textContent = selectedOpt && selectedOpt.id !== 'auto'
        ? (displayName.split('(')[0].trim() || defaultName)
        : defaultName;
    }
  }

  /**
   * Update reasoning slider track & badge UI
   */
  function updateReasoningUI(step, { reasoningEffortBadge, reasoningTrackFill, isDisabled = false }) {
    const ticks = document.querySelectorAll('#reasoning-effort-section .reasoning-ticks [data-step]');
    if (isDisabled) {
      if (reasoningEffortBadge) {
        reasoningEffortBadge.textContent = 'Mặc định (Auto)';
        reasoningEffortBadge.className = 'acc-tier-tag tier-badge-disabled';
      }
      if (reasoningTrackFill) {
        reasoningTrackFill.style.width = '0%';
      }
      ticks.forEach(t => t.classList.remove('is-active'));
      return;
    }

    const s = parseInt(step, 10) || 3;
    const levels = window.EFFORT_LEVELS || {};
    const info = levels[s] || levels[3] || { text: 'Vừa', fill: '40%', tierClass: 'tier-badge-plus' };

    if (reasoningEffortBadge) {
      reasoningEffortBadge.textContent = `[${s}/6] ${info.text}`;
      reasoningEffortBadge.className = `acc-tier-tag ${info.tierClass}`;
    }
    if (reasoningTrackFill) {
      reasoningTrackFill.style.width = info.fill;
    }
    ticks.forEach(t => {
      const tickStep = parseInt(t.dataset.step, 10);
      t.classList.toggle('is-active', tickStep === s);
    });
  }

  window.renderModelCard = renderModelCard;
  window.renderModelGrid = renderModelGrid;
  window.updateReasoningUI = updateReasoningUI;
})();
