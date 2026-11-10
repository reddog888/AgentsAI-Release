/**
 * Renderer controller: selection, trusted clicks, receipt matching and cleanup.
 * Serialized with the DOM factory; never reference host-side module closures.
 * @param {{windowId: number, owner: string, binding: string, cssText: string,
 *   documents: Array<{id: string, label: string, children?: string[], selectable?: boolean}>, selectedId?: string}} options
 * @param {Function} createComposerView Self-contained DOM factory.
 * @returns {{installed: boolean, buttons?: number, reason?: string}}
 */
function installComposerButton(options, createComposerView) {
  const KEY = '__agentsfullaiComposerButton';
  if (globalThis.vscodeWindowId !== options.windowId) return { installed: false, reason: 'window-mismatch' };
  globalThis[KEY]?.dispose();
  const buttons = new Set();
  const labels = new Map();
  const documentById = new Map(options.documents.map(entry => [entry.id, entry]));
  let disposed = false, scanTimer, leaseTimer, pending, menu, opener;
  let submenu, subopener, submenuTimer;
  let mainCache, subCache;
  const composerSelector = '[id="antigravity.agentSidePanelInputBox"]';
  const mountSelector = composerSelector + ', [data-testid="model-selector-trigger"], button[data-tooltip-id^="input-send-button-"]';
  const ownedSelector = '.agentsfullai-model-router-button, .agentsfullai-instruction-menu, .agentsfullai-context-slider, .agentsfullai-context-button, .agentsfullai-context-menu';
  const nestedIds = new Set(options.documents.flatMap(entry => entry.children || []));
  const rootDocuments = options.documents.filter(entry => !nestedIds.has(entry.id));
  const LEVEL_NAMES = { 1: 'Low', 2: 'Medium', 3: 'High', 4: 'Max' };
  const CONTEXT_ENTRIES = Object.freeze([
    { id: '1', level: 1, label: 'Low', title: 'Mức 1: Chỉ thu thập tệp nêu đích danh trong prompt' },
    { id: '2', level: 2, label: 'Medium (Mặc định)', title: 'Mức 2: Thu thập tệp hạt giống + phụ thuộc trực tiếp (Mặc định)' },
    { id: '3', level: 3, label: 'High', title: 'Mức 3: Mở rộng ngữ cảnh 2 cấp + stylesheet' },
    { id: '4', level: 4, label: 'Max', title: 'Mức 4: Toàn bộ ngữ cảnh đồ thị phụ thuộc dự án' }
  ]);
  const contextButtons = new Set();
  const contextLabels = new Map();
  let contextMenu, contextOpener, contextMenuCache;
  let currentLevel = Number.isInteger(options.contextLevel) ? options.contextLevel : 2;
  let currentRevision = Number.isInteger(options.contextRevision) ? options.contextRevision : 0;
  let confirmedLevel = currentLevel;
  let confirmedRevision = currentRevision;
  let pendingLevel = currentLevel;
  let sliderSeq = 0;
  let lastProcessedSeq = 0;
  let sliderTimer;

  function formatContextLabel(level) {
    if (options.contextAvailable === false) return 'Chưa xác minh';
    return LEVEL_NAMES[level] || 'Medium';
  }

  function formatContextTooltip(level, status = 'saved') {
    if (options.contextAvailable === false) return 'Ngữ cảnh cho @model-router: Chưa kết nối máy chủ';
    const name = LEVEL_NAMES[level] || 'Medium';
    if (status === 'saving') return `Ngữ cảnh cho @model-router: ${name} (Đang lưu...)`;
    if (status === 'conflict') return `Ngữ cảnh cho @model-router: ${name} (Đã đồng bộ máy chủ)`;
    if (status === 'error') return 'Ngữ cảnh cho @model-router: Lưu thất bại';
    return `Ngữ cảnh cho @model-router: ${name} (Mức 1-4)`;
  }

  function onContextLevelChange(level) {
    pendingLevel = level;
    currentLevel = level;
    const text = formatContextLabel(level);
    const tooltip = formatContextTooltip(level, 'saving');
    for (const btn of contextButtons) {
      const lbl = contextLabels.get(btn);
      if (lbl && lbl.textContent !== text) lbl.textContent = text;
      btn.title = tooltip;
      btn.setAttribute('data-tooltip', tooltip);
      btn.setAttribute('data-status', 'saving');
    }
    clearTimeout(sliderTimer);
    const reqSeq = ++sliderSeq;
    sliderTimer = setTimeout(() => {
      sliderTimer = undefined;
      let sent = false;
      if (typeof globalThis[options.binding] === 'function') {
        try {
          globalThis[options.binding](JSON.stringify({
            owner: options.owner,
            action: 'set_context_level',
            level: pendingLevel,
            expectedRevision: confirmedRevision,
            seq: reqSeq
          }));
          sent = true;
        } catch { }
      }
      if (!sent) {
        pendingLevel = confirmedLevel;
        currentLevel = confirmedLevel;
        const text = formatContextLabel(currentLevel);
        const tooltip = formatContextTooltip(currentLevel, 'error');
        for (const btn of contextButtons) {
          const lbl = contextLabels.get(btn);
          if (lbl && lbl.textContent !== text) lbl.textContent = text;
          if (btn.getAttribute('data-status') !== 'error') btn.setAttribute('data-status', 'error');
          if (btn.title !== tooltip) {
            btn.title = tooltip;
            btn.setAttribute('data-tooltip', tooltip);
          }
        }
        if (contextMenu && contextMenuCache) syncMenu(contextMenuCache, String(currentLevel));
      }
    }, 300);
  }
  let selectedId = documentById.has(options.selectedId) && documentById.get(options.selectedId).selectable !== false
    ? options.selectedId : 'model-router';
  let expiresAt = Date.now() + 16000;
  const view = createComposerView(options.cssText);
  const title = 'Đính kèm tài liệu AI vào bản nháp (model-router, rules...)';
  function paint() {
    const text = documentById.get(selectedId)?.label || 'model-router';
    const busy = Boolean(pending);
    for (const button of buttons) {
      if (button.disabled !== busy) button.disabled = busy;
      if (button.getAttribute('aria-busy') !== String(busy)) button.setAttribute('aria-busy', String(busy));
      const expanded = String(button === opener);
      if (button.getAttribute('aria-expanded') !== expanded) button.setAttribute('aria-expanded', expanded);
      const label = labels.get(button);
      if (label.textContent !== text) label.textContent = text;
    }
    const ctxText = formatContextLabel(currentLevel);
    for (const ctxBtn of contextButtons) {
      const expanded = String(ctxBtn === contextOpener);
      if (ctxBtn.getAttribute('aria-expanded') !== expanded) ctxBtn.setAttribute('aria-expanded', expanded);
      const ctxLbl = contextLabels.get(ctxBtn);
      if (ctxLbl && ctxLbl.textContent !== ctxText) ctxLbl.textContent = ctxText;
    }
  }
  /** Update cached selection only when selection changed. */
  function syncMenu(rendered, targetId = selectedId) {
    if (rendered.selectedId === targetId) return;
    rendered.items.forEach((item, index) => {
      if (rendered.entries[index].selectable !== false) {
        const checked = String(rendered.entries[index].id === targetId);
        if (item.getAttribute('aria-checked') !== checked) item.setAttribute('aria-checked', checked);
      }
    });
    rendered.selectedId = targetId;
  }
  function closeMenu() {
    view.hideTooltip?.();
    if (!menu && !opener && !submenu) return;
    closeSubmenu();
    menu?.remove();
    menu = undefined;
    opener = undefined;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('scroll', onScroll, true);
    globalThis.removeEventListener('resize', closeMenu);
    paint();
  }
  function closeContextMenu() {
    view.hideTooltip?.();
    if (!contextMenu && !contextOpener) return;
    contextMenu?.remove();
    contextMenu = undefined;
    contextOpener = undefined;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('scroll', onScroll, true);
    globalThis.removeEventListener('resize', closeContextMenu);
    paint();
  }
  function chooseContext(levelId, event) {
    event.preventDefault();
    event.stopPropagation();
    closeContextMenu();
    if (disposed) return;
    const level = parseInt(levelId, 10);
    if (!Number.isInteger(level) || level < 1 || level > 4) return;
    if (level === currentLevel && level === confirmedLevel && sliderTimer === undefined) {
      const hasError = Array.from(contextButtons).some(b => b.getAttribute('data-status') === 'error');
      if (!hasError) return;
    }
    onContextLevelChange(level);
  }
  function openContextMenu(button, event) {
    view.hideTooltip?.();
    event.preventDefault();
    event.stopPropagation();
    if (!event.isTrusted || disposed || button.disabled) return;
    const wasOpen = contextOpener === button;
    closeMenu();
    closeContextMenu();
    if (wasOpen) return;
    contextOpener = button;
    if (contextMenuCache?.button !== button) {
      contextMenuCache = {
        ...view.menu(CONTEXT_ENTRIES, String(currentLevel), button, chooseContext, 'Ngữ cảnh cho @model-router'),
        button
      };
      contextMenuCache.menu.classList.add('agentsfullai-context-menu');
      wireMenu(contextMenuCache);
    }
    const rendered = contextMenuCache;
    syncMenu(rendered, String(currentLevel));
    contextMenu = rendered.menu;
    document.body.appendChild(contextMenu);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', onScroll, true);
    globalThis.addEventListener('resize', closeContextMenu);
    view.position(contextMenu, button);
    paint();
    (rendered.items.find(item => item.getAttribute('aria-checked') === 'true') || rendered.items[0])?.focus?.();
    if (!button.isConnected && contextMenu) closeContextMenu();
  }
  /** Submenus are portaled so the scrollable main menu cannot clip them. */
  function closeSubmenu() {
    clearTimeout(submenuTimer);
    submenuTimer = undefined;
    subopener?.setAttribute('aria-expanded', 'false');
    submenu?.remove();
    submenu = undefined;
    subopener = undefined;
  }
  function cancelSubmenuClose() {
    clearTimeout(submenuTimer);
    submenuTimer = undefined;
  }
  function scheduleSubmenuClose(event) {
    if (submenu?.contains(event.relatedTarget) || subopener?.contains(event.relatedTarget)) return;
    cancelSubmenuClose();
    // Allow crossing the small gap between the parent row and the submenu.
    submenuTimer = setTimeout(closeSubmenu, 150);
  }
  function openSubmenu(item, ids, focus = false) {
    if (disposed || pending || Date.now() >= expiresAt) return;
    cancelSubmenuClose();
    if (subopener !== item) {
      closeSubmenu();
      const entries = ids.map(id => documentById.get(id)).filter(Boolean);
      if (!entries.length) return;
      subopener = item;
      if (subCache?.button !== item) {
        subCache = { ...view.menu(entries, selectedId, item, choose, ''), button: item };
        wireMenu(subCache, item);
      }
      const rendered = subCache;
      syncMenu(rendered);
      submenu = rendered.menu;
      submenu.classList.add('agentsfullai-instruction-submenu');
      document.body.appendChild(submenu);
      view.positionSubmenu(submenu, item);
      item.setAttribute('aria-expanded', 'true');
    }
    if (focus) submenu.querySelector('button')?.focus();
  }
  /**
   * Shared pointer/keyboard behavior for both menu levels.
   * @param {{menu: HTMLElement, items: HTMLButtonElement[], branches: Map}} rendered
   * @param {HTMLButtonElement} [parentItem] Parent row for ArrowLeft/Escape.
   */
  function wireMenu(rendered, parentItem) {
    const { menu: panel, items, branches } = rendered;
    for (const item of items) {
      item.addEventListener('mouseenter', () => {
        const ids = branches.get(item);
        if (ids) openSubmenu(item, ids);
        else if (!parentItem) closeSubmenu();
      });
    }
    panel.addEventListener('mouseenter', cancelSubmenuClose);
    panel.addEventListener('mouseleave', scheduleSubmenuClose);
    panel.addEventListener('keydown', event => {
      const focused = globalThis.document.activeElement;
      const index = items.indexOf(focused);
      let next;
      if (event.key === 'ArrowDown') next = (index + 1) % items.length;
      else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      else if (event.key === 'ArrowRight' && branches.has(focused)) {
        event.preventDefault(); event.stopPropagation();
        openSubmenu(focused, branches.get(focused), true);
      } else if ((event.key === 'ArrowLeft' || event.key === 'Escape') && parentItem) {
        event.preventDefault(); event.stopPropagation();
        closeSubmenu(); parentItem.focus();
      } else if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation();
        if (panel === contextMenu || (contextMenu && !menu)) {
          const button = contextOpener;
          closeContextMenu();
          button?.focus?.();
        } else {
          const button = opener;
          closeMenu();
          button?.focus?.();
        }
      } else if (event.key === 'Tab') {
        closeMenu();
        closeContextMenu();
      }
      if (next !== undefined) {
        event.preventDefault(); event.stopPropagation();
        if (!parentItem && subopener !== items[next]) closeSubmenu();
        items[next].focus();
      }
    });
  }
  /** Send one attachment request and wait for its matching receipt. */
  function choose(documentId, event) {
    event.preventDefault();
    event.stopPropagation();
    if (!documentById.has(documentId) || documentById.get(documentId).selectable === false) return;
    if (!event.isTrusted || pending || disposed || Date.now() >= expiresAt) return;
    if (typeof globalThis[options.binding] !== 'function') { closeMenu(); return; }
    closeMenu();
    pending = Date.now() + '-' + Math.random().toString(36).slice(2);
    paint();
    try {
      globalThis[options.binding](JSON.stringify({ owner: options.owner, requestId: pending, documentId }));
    } catch {
      pending = undefined;
      for (const button of buttons) {
        button.title = 'Mất kết nối với IDE — Hãy chờ kết nối lại';
        button.setAttribute('data-tooltip', button.title);
      }
      paint();
    }
  }
  function openMenu(button, event) {
    view.hideTooltip?.();
    event.preventDefault();
    event.stopPropagation();
    if (!event.isTrusted || pending || disposed) return;
    const wasOpen = opener === button;
    closeMenu();
    closeContextMenu();
    if (wasOpen) return;
    opener = button;
    if (mainCache?.button !== button) {
      mainCache = { ...view.menu(rootDocuments, selectedId, button, choose), button };
      subCache = undefined;
      wireMenu(mainCache);
    }
    const rendered = mainCache;
    syncMenu(rendered);
    menu = rendered.menu;
    const { items } = rendered;
    const activeMenu = menu;
    document.body.appendChild(menu);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', onScroll, true);
    globalThis.addEventListener('resize', closeMenu);
    view.position(menu, button);
    paint();
    (items.find(item => item.getAttribute('aria-checked') === 'true') || items[0])?.focus?.();
    // If React removed the initiating composer during mounting, do not leave a floating menu.
    if (!button.isConnected && menu === activeMenu) closeMenu();
  }
  /** Reconcile at most one trigger per composer after React renders. */
  function scan() {
    scanTimer = undefined;
    if (disposed) return;
    if (opener && !opener.isConnected) closeMenu();
    if (contextOpener && !contextOpener.isConnected) closeContextMenu();
    for (const button of buttons) if (!button.isConnected) {
      buttons.delete(button); labels.delete(button);
      if (mainCache?.button === button) { mainCache = undefined; subCache = undefined; }
    }
    for (const ctxBtn of contextButtons) if (!ctxBtn.isConnected) {
      contextButtons.delete(ctxBtn); contextLabels.delete(ctxBtn);
      if (contextMenuCache?.button === ctxBtn) contextMenuCache = undefined;
    }
    for (const root of document.querySelectorAll(composerSelector)) {
      const existingBtn = root.querySelector('.agentsfullai-model-router-button');
      const existingCtxBtn = root.querySelector('.agentsfullai-context-button');
      if (existingBtn && existingCtxBtn) continue;
      existingBtn?.remove();
      existingCtxBtn?.remove();
      const send = root.querySelector('button[data-tooltip-id="input-send-button-send-tooltip"], button[data-tooltip-id="input-send-button-record-tooltip"], button[data-tooltip-id="input-send-button-cancel-tooltip"]');
      const footer = send?.closest('div.justify-between');
      const toolbar = footer?.firstElementChild;
      if (!footer || !root.contains(footer) || !toolbar?.classList.contains('flex-1')) continue;
      const native = root.querySelector('[data-testid="model-selector-trigger"]');
      if (!native) continue;
      const { button, label } = view.trigger(native, title);
      labels.set(button, label);
      button.addEventListener('click', event => openMenu(button, event));
      button.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') openMenu(button, event);
      });
      buttons.add(button);
      toolbar.appendChild(button);

      const contextTitle = formatContextTooltip(currentLevel, options.contextAvailable === false ? 'error' : 'saved');
      const { button: ctxButton, label: ctxLabel } = view.contextTrigger
        ? view.contextTrigger(native, contextTitle)
        : view.trigger(native, contextTitle);
      if (typeof ctxButton.classList?.remove === 'function') {
        ctxButton.classList.remove('agentsfullai-model-router-button');
      } else if (ctxButton.className) {
        ctxButton.className = ctxButton.className.split(' ').filter(c => c !== 'agentsfullai-model-router-button').join(' ');
      }
      if (typeof ctxButton.classList?.add === 'function') {
        ctxButton.classList.add('agentsfullai-context-button');
      } else if (!ctxButton.className?.includes('agentsfullai-context-button')) {
        ctxButton.className = (ctxButton.className ? ctxButton.className + ' ' : '') + 'agentsfullai-context-button';
      }
      contextLabels.set(ctxButton, ctxLabel);
      ctxButton.addEventListener('click', event => openContextMenu(ctxButton, event));
      ctxButton.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') openContextMenu(ctxButton, event);
      });
      if (options.contextAvailable === false) {
        ctxButton.disabled = true;
        ctxButton.setAttribute('data-status', 'error');
        ctxButton.title = formatContextTooltip(currentLevel, 'error');
        ctxButton.setAttribute('data-tooltip', ctxButton.title);
      }
      contextButtons.add(ctxButton);
      toolbar.appendChild(ctxButton);
    }
    paint();
  }
  function outside(event) {
    if (menu && !menu.contains(event.target) && !submenu?.contains(event.target) && !opener?.contains(event.target)) closeMenu();
    if (contextMenu && !contextMenu.contains(event.target) && !contextOpener?.contains(event.target)) closeContextMenu();
  }
  function onScroll(event) {
    if (menu?.contains(event.target)) { closeSubmenu(); return; }
    if (!submenu?.contains(event.target)) closeMenu();
    if (!contextMenu?.contains(event.target)) closeContextMenu();
  }
  const observer = new MutationObserver(records => {
    if (disposed || scanTimer !== undefined) return;
    let needsScan = false;
    for (const button of buttons) if (!button.isConnected) { needsScan = true; break; }
    if (!needsScan) {
      for (const ctxBtn of contextButtons) if (!ctxBtn.isConnected) { needsScan = true; break; }
    }
    if (!needsScan) {
      outer: for (const record of records) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (target?.closest?.(ownedSelector)) continue;
        for (const node of record.addedNodes) {
          // Streaming output text and our own menu DOM cannot create a composer.
          if (node.nodeType !== 1 || node.matches(ownedSelector)) continue;
          if (node.matches(mountSelector) || node.querySelector(mountSelector)) { needsScan = true; break outer; }
        }
      }
    }
    if (needsScan) scanTimer = requestAnimationFrame(scan);
  });
  /** Release all owned timers, listeners, observer, styles and DOM. */
  function dispose() {
    disposed = true;
    view.hideTooltip?.(true);
    observer.disconnect();
    if (scanTimer !== undefined) cancelAnimationFrame(scanTimer);
    clearTimeout(leaseTimer);
    clearTimeout(sliderTimer);
    closeMenu();
    closeContextMenu();
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('scroll', onScroll, true);
    globalThis.removeEventListener('resize', closeMenu);
    globalThis.removeEventListener('resize', closeContextMenu);
    for (const button of buttons) button.remove();
    for (const ctxBtn of contextButtons) ctxBtn.remove();
    buttons.clear();
    labels.clear();
    contextButtons.clear();
    contextLabels.clear();
    mainCache = undefined;
    subCache = undefined;
    contextMenuCache = undefined;
    view.style.remove();
    if (globalThis[KEY]?.owner === options.owner) delete globalThis[KEY];
  }
  function checkLease() {
    if (Date.now() >= expiresAt) dispose();
    else leaseTimer = setTimeout(checkLease, 4000);
  }
  const state = {
    owner: options.owner,
    renew() { expiresAt = Date.now() + 16000; return buttons.size; },
    complete(requestId, receipt) {
      if (pending !== requestId) return;
      pending = undefined;
      const attached = receipt?.status === 'attached' && documentById.has(receipt.id) && documentById.get(receipt.id).selectable !== false;
      if (attached) selectedId = receipt.id;
      for (const button of buttons) {
        button.title = attached
          ? 'Đã đính kèm ' + receipt.label + ' — Bấm để chọn tài liệu khác'
          : title;
        button.setAttribute('data-tooltip', button.title);
      }
      paint();
    },
    updateSlider(level, revision, status = 'saved', seq = 0) {
      if (seq && seq < lastProcessedSeq) return;
      if (seq) lastProcessedSeq = seq;

      const isStale = Boolean((seq && seq < sliderSeq) || (!seq && sliderTimer !== undefined));

      if (status === 'error') {
        if (!isStale) {
          pendingLevel = confirmedLevel;
          currentLevel = confirmedLevel;
          currentRevision = confirmedRevision;
          const text = formatContextLabel(currentLevel);
          const tooltip = formatContextTooltip(currentLevel, 'error');
          for (const btn of contextButtons) {
            const lbl = contextLabels.get(btn);
            if (lbl && lbl.textContent !== text) lbl.textContent = text;
            if (btn.getAttribute('data-status') !== 'error') btn.setAttribute('data-status', 'error');
            if (btn.title !== tooltip) {
              btn.title = tooltip;
              btn.setAttribute('data-tooltip', tooltip);
            }
          }
          if (contextMenu && contextMenuCache) syncMenu(contextMenuCache, String(currentLevel));
        }
        return;
      }

      if (Number.isInteger(revision)) {
        confirmedRevision = revision;
        currentRevision = revision;
      }
      if (Number.isInteger(level) && level >= 1 && level <= 4) {
        confirmedLevel = level;
        options.contextAvailable = true;
      }

      if (isStale) {
        return;
      }

      currentLevel = confirmedLevel;
      pendingLevel = confirmedLevel;

      const text = formatContextLabel(currentLevel);
      const tooltip = formatContextTooltip(currentLevel, status);
      for (const btn of contextButtons) {
        if (btn.disabled !== false) btn.disabled = false;
        const lbl = contextLabels.get(btn);
        if (lbl && lbl.textContent !== text) lbl.textContent = text;
        if (btn.getAttribute('data-status') !== status) btn.setAttribute('data-status', status);
        if (btn.title !== tooltip) {
          btn.title = tooltip;
          btn.setAttribute('data-tooltip', tooltip);
        }
      }
      if (contextMenu && contextMenuCache) syncMenu(contextMenuCache, String(currentLevel));
    },
    dispose
  };
  globalThis[KEY] = state;
  observer.observe(document.body, { childList: true, subtree: true });
  scan();
  checkLease();
  return { installed: true, buttons: buttons.size };
}
module.exports = { installComposerButton };
