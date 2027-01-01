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
  let mainCache;
  const subCaches = new Map();
  const composerSelector = '[id="antigravity.agentSidePanelInputBox"]';
  const mountSelector = composerSelector + ', [data-testid="model-selector-trigger"], button[data-tooltip-id^="input-send-button-"]';
  const modelPanelSelector = '[data-testid="model-selector-panel"]';
  const modelContentSelector = '[data-testid="model-selector-panel"], [data-testid="model-selector-header"], [data-testid="model-selector-item"], [data-testid="model-selector-effort-group"]';
  const ownedSelector = '.agentsfullai-model-router-button, .agentsfullai-instruction-menu, .agentsfullai-context-button, .agentsfullai-context-menu, .agentsfullai-mod-model-row, .agentsfullai-mod-trigger-label, .agentsfullai-mod-submenu';
  const nestedIds = new Set(options.documents.flatMap(entry => entry.children || []));
  const rootDocuments = options.documents.filter(entry => !nestedIds.has(entry.id));
  const LEVEL_NAMES = { 1: 'Low', 2: 'Medium', 3: 'High', 4: 'Max' };
  const CONTEXT_DESCRIPTIONS = {
    1: 'Tệp gốc và phụ thuộc/caller trực tiếp, tối đa 1 cấp.',
    2: 'Mở rộng phụ thuộc và caller tối đa 2 cấp.',
    3: 'Medium + chuỗi phụ thuộc sâu và caller bổ sung có giới hạn.',
    4: 'Toàn bộ tệp hợp lệ của đồ thị trong giới hạn ngân sách.'
  };
  const CONTEXT_ENTRIES = Object.freeze([
    { id: '1', level: 1, label: 'Low', title: `1/4 Low (quét ngữ cảnh tự động cho API): ${CONTEXT_DESCRIPTIONS[1]}` },
    { id: '2', level: 2, label: 'Medium (Mặc định)', title: `2/4 Medium (quét ngữ cảnh tự động cho API, mặc định): ${CONTEXT_DESCRIPTIONS[2]}` },
    { id: '3', level: 3, label: 'High', title: `3/4 High (quét ngữ cảnh tự động cho API): ${CONTEXT_DESCRIPTIONS[3]}` },
    { id: '4', level: 4, label: 'Max', title: `4/4 Max (quét ngữ cảnh tự động cho API): ${CONTEXT_DESCRIPTIONS[4]}` }
  ]);
  const contextButtons = new Set();
  const contextLabels = new Map();
  let contextMenu, contextOpener, contextMenuCache;
  let currentLevel = Number.isInteger(options.contextLevel) ? options.contextLevel : 2;
  let confirmedLevel = currentLevel;
  let confirmedRevision = Number.isInteger(options.contextRevision) ? options.contextRevision : 0;
  let pendingLevel = currentLevel;
  let sliderSeq = 0;
  let lastProcessedSeq = 0;
  let sliderTimer;

  function formatContextLabel(level) {
    if (options.contextAvailable === false) return 'Chưa xác minh';
    return LEVEL_NAMES[level] || 'Medium';
  }

  function formatContextTooltip(level, status = 'saved') {
    if (options.contextAvailable === false) return 'Ngữ cảnh cho @model-router (quét tự động API): Chưa kết nối máy chủ';
    const normLevel = LEVEL_NAMES[level] ? level : 2;
    const name = `${normLevel}/4 ${LEVEL_NAMES[normLevel]}`;
    if (status === 'saving') return `Ngữ cảnh cho @model-router (quét tự động API): ${name} (Đang lưu...)`;
    if (status === 'conflict') return `Ngữ cảnh cho @model-router (quét tự động API): ${name} (Đã đồng bộ máy chủ)`;
    if (status === 'error') return 'Ngữ cảnh cho @model-router (quét tự động API): Lưu thất bại';
    return `Ngữ cảnh cho @model-router (quét tự động API): ${name} — ${CONTEXT_DESCRIPTIONS[normLevel]}`;
  }

  const view = createComposerView(options.cssText);
  const title = 'Đính kèm tài liệu AI vào bản nháp (model-router, rules...)';

  const updateButtonTooltip = (btn, text) => {
    if (typeof view.setTooltip === 'function') view.setTooltip(btn, text);
    else { btn.title = text; btn.setAttribute('data-tooltip', text); }
  };

  function paintContextButtons(status = 'saved', enableButtons = false) {
    const text = formatContextLabel(currentLevel);
    const tooltip = formatContextTooltip(currentLevel, status);
    for (const btn of contextButtons) {
      if (enableButtons && btn.disabled !== false) btn.disabled = false;
      const lbl = contextLabels.get(btn);
      if (lbl && lbl.textContent !== text) lbl.textContent = text;
      if (btn.getAttribute('data-status') !== status) btn.setAttribute('data-status', status);
      updateButtonTooltip(btn, tooltip);
    }
  }

  function sendBinding(payload) {
    if (typeof globalThis[options.binding] !== 'function') return false;
    try {
      globalThis[options.binding](JSON.stringify({ owner: options.owner, ...payload }));
      return true;
    } catch {
      /* Binding disconnected; caller handles rollback via false return. */
      return false;
    }
  }

  function onContextLevelChange(level) {
    pendingLevel = level;
    currentLevel = level;
    paintContextButtons('saving');
    clearTimeout(sliderTimer);
    const reqSeq = ++sliderSeq;
    sliderTimer = setTimeout(() => {
      sliderTimer = undefined;
      if (!sendBinding({ action: 'set_context_level', level: pendingLevel, expectedRevision: confirmedRevision, seq: reqSeq })) {
        pendingLevel = confirmedLevel;
        currentLevel = confirmedLevel;
        paintContextButtons('error');
        if (contextMenu && contextMenuCache) syncMenu(contextMenuCache, String(currentLevel));
      }
    }, 300);
  }
  const documentOnly = Boolean(options.documentOnly || options.binding === '__agentsfullaiVscodeDocument');
  const defaultDocId = documentById.has('agents') ? 'agents' : (rootDocuments[0]?.id || 'agents');
  let selectedId = documentById.has(options.selectedId) && documentById.get(options.selectedId).selectable !== false
    ? options.selectedId : defaultDocId;
  let expiresAt = Date.now() + 16000;
  let routerMode = Boolean(options.routerModeEnabled);
  let confirmedRouterMode = routerMode;
  let confirmedRouterRevision = Number.isInteger(options.routerModeRevision) ? options.routerModeRevision : 0;
  const initialRouterSeq = Number.isSafeInteger(options.routerModeSeq) && options.routerModeSeq > 0 ? options.routerModeSeq : 0;
  let routerModeSeq = initialRouterSeq;
  let lastRouterModeSeq = initialRouterSeq;
  let baselineNativeModel = '';
  const nativeTriggers = new Set();
  const STEP_LABELS = { 1: 'None', 2: 'Low', 3: 'Medium', 4: 'High', 5: 'Extra', 6: 'Max' };
  const KEY_TO_STEP = { none: 1, low: 2, medium: 3, high: 4, xhigh: 5, max: 6 };
  const EFFORT_KEYS = ['none', 'low', 'medium', 'high', 'xhigh', 'max'];
  const PROVIDER_META = [
    { id: 'gemini', label: 'Gemini' },
    { id: 'openai', label: 'GPT' },
    { id: 'claude', label: 'Claude' }
  ];
  let routerCatalog = options.routerCatalog && typeof options.routerCatalog === 'object'
    ? options.routerCatalog
    : { available: false, stickyAccountId: null, providerPins: {}, accounts: [], models: [], configs: {} };
  let confirmedRouterCatalog = routerCatalog;
  let activeModelPopup = null;
  let hoverBoundPopup = null;
  let modelMenuClickBound = false;
  let modelDisableTimer;
  let modelCloseTimer;
  let modelOpenScanTimer;
  let modelOpenScanFrame;
  let modHoverTimer;
  let modSub1 = null;
  let modSub2 = null;
  let modSub2ModelKey = null;

  const formatShortEmail = email => {
    const raw = String(email || '').trim(), at = raw.indexOf('@');
    return at > 0 ? raw.slice(0, at) : raw;
  };

  function resolveProviderPin(catalog, provider) {
    if (catalog?.providerPins?.[provider]) return catalog.providerPins[provider];
    const accounts = catalog?.accounts || [];
    return accounts.find(a => a.provider === provider && a.is_sticky) ||
      accounts.find(a => a.provider === provider && a.is_provider_sticky) || null;
  }

  const getActiveAccount = (cat = routerCatalog) =>
    (cat?.accounts || []).find(a => a.is_sticky || (cat.stickyAccountId && a.id === cat.stickyAccountId)) || null;

  function resolvePinTransport(pin) {
    const raw = String(pin?.transport || pin?.execution_mode || '').trim().toLowerCase();
    return raw === 'cli' ? 'ide' : raw;
  }

  function resolveSupportedEffortKeys(model, provider, catalog = routerCatalog) {
    if (!model || String(model.id || '').toLowerCase() === 'auto' || model.supports_reasoning === false) return [];
    const transport = resolvePinTransport(resolveProviderPin(catalog, provider));
    if (transport && Array.isArray(model.transportEfforts?.[transport])) {
      return model.transportEfforts[transport];
    }
    return Array.isArray(model.efforts) && model.efforts.length
      ? model.efforts
      : ['low', 'medium', 'high', 'xhigh', 'max'];
  }

  function clampStepForModel(rawStep, model, provider, catalog = routerCatalog) {
    const supported = resolveSupportedEffortKeys(model, provider, catalog);
    const levels = EFFORT_KEYS.filter(k => supported.includes(k));
    if (!levels.length) return null;
    const step = Number.isInteger(rawStep) && rawStep >= 1 && rawStep <= 6 ? rawStep : 3;
    const intent = EFFORT_KEYS[step - 1];
    if (levels.includes(intent)) return KEY_TO_STEP[intent];
    const clamped = [...levels].reverse().find(v => EFFORT_KEYS.indexOf(v) <= step - 1) || levels[0];
    return KEY_TO_STEP[clamped] || null;
  }

  function isModelSupportedOnPin(model, pin) {
    const transport = resolvePinTransport(pin);
    if (!transport) return true;
    if (String(model?.id || '').toLowerCase() === 'auto') return transport === 'web';
    if (Array.isArray(model?.supportedTransports) && model.supportedTransports.length) {
      return model.supportedTransports.includes(transport);
    }
    return true;
  }

  function formatRouterSubtitle(catalog) {
    if (!catalog?.available) return 'Router';
    const pinned = getActiveAccount(catalog);
    if (!pinned) return 'Chưa ghim';
    const prov = String(pinned.provider || '').toLowerCase();
    const provName = PROVIDER_META.find(p => p.id === prov)?.label || prov;
    const cfg = catalog.configs?.[prov] || { modelId: 'auto', reasoningStep: 3 };
    const modelId = String(cfg.modelId || 'auto').trim();
    if (!modelId || modelId.toLowerCase() === 'auto') return provName + ' Auto';
    const model = (catalog.models || []).find(m => m.provider === prov && String(m.id).toLowerCase() === modelId.toLowerCase());
    const modelName = model?.name || modelId;
    const clampedStep = model ? clampStepForModel(cfg.reasoningStep, model, prov, catalog) : (cfg.reasoningStep || 3);
    const effort = clampedStep ? (STEP_LABELS[clampedStep] || '') : '';
    return effort ? (modelName + ' ' + effort) : modelName;
  }

  function resolveModelEfforts(model, provider) {
    const raw = resolveSupportedEffortKeys(model, provider);
    return EFFORT_KEYS
      .filter(k => raw.includes(k))
      .map(key => ({ step: KEY_TO_STEP[key], key, label: STEP_LABELS[KEY_TO_STEP[key]] }));
  }

  function defaultStepForModel(model) {
    return KEY_TO_STEP[String(model?.default_effort || 'medium').toLowerCase()] || 3;
  }

  const NATIVE_ICON_LIGATURE_RE = /^(?:keyboard_arrow_(?:down|up)|expand_(?:more|less)|speed(?:_2)?|warning|error|info)$/;
  const isSymbolEl = node => Boolean(node?.classList?.contains?.('google-symbols') || node?.classList?.contains?.('material-symbols-outlined'));

  function isNativeTriggerIconNode(node) {
    const tag = String(node?.tagName || '').toLowerCase();
    return tag === 'svg' || tag === 'img' || node?.getAttribute?.('data-icon') != null ||
      isSymbolEl(node) || NATIVE_ICON_LIGATURE_RE.test(String(node?.textContent || '').trim());
  }

  function readNativeModelLabel(nativeBtn, arrowChild = findArrowChild(nativeBtn)) {
    if (!nativeBtn) return '';
    const parts = [];
    const pushText = raw => {
      const t = String(raw || '').trim();
      if (t && !NATIVE_ICON_LIGATURE_RE.test(t)) parts.push(t);
    };
    const visit = node => {
      if (!node || node === arrowChild) return;
      if (node.nodeType === 3) { pushText(node.nodeValue); return; }
      if (node.nodeType !== 1 || node.classList?.contains?.('agentsfullai-mod-trigger-label') || isNativeTriggerIconNode(node)) return;
      if (node.childNodes?.length) { for (const c of node.childNodes) visit(c); return; }
      if (node.children?.length) {
        if (typeof node.text === 'string') pushText(node.text);
        for (const c of node.children) visit(c);
        return;
      }
      pushText(node.textContent);
    };
    for (const child of nativeBtn.children || []) visit(child);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  function findArrowChild(nativeBtn) {
    const children = Array.from(nativeBtn?.children || []).filter(c => !c.classList?.contains?.('agentsfullai-mod-trigger-label'));
    const minIdx = children.length > 1 ? 1 : 0;
    for (let i = children.length - 1; i >= minIdx; i--) {
      const c = children[i];
      if (c.tagName?.toLowerCase?.() === 'svg' || c.querySelector?.('svg') || c.classList?.contains?.('shrink-0') || isSymbolEl(c)) return c;
    }
    return null;
  }

  function syncNativeTrigger(nativeBtn) {
    if (!nativeBtn?.isConnected) return;
    const arrowChild = findArrowChild(nativeBtn);
    const nativeText = readNativeModelLabel(nativeBtn, arrowChild);
    if (routerMode) {
      if (nativeText) baselineNativeModel = nativeText;
      let modLabel = nativeBtn.querySelector?.('.agentsfullai-mod-trigger-label');
      const subtitle = formatRouterSubtitle(routerCatalog);
      if (!modLabel && typeof view.modTriggerLabel === 'function') {
        // Measure live native leading icon before hiding native children via CSS.
        modLabel = view.modTriggerLabel(nativeBtn, subtitle);
        if (arrowChild && typeof nativeBtn.insertBefore === 'function') nativeBtn.insertBefore(modLabel, arrowChild);
        else nativeBtn.appendChild(modLabel);
      } else if (modLabel) {
        const subEl = modLabel.querySelector?.('.agentsfullai-mod-trigger-sub');
        const nextSub = subtitle ? ' ' + subtitle : '';
        if (subEl && subEl.textContent !== nextSub) subEl.textContent = nextSub;
      }
      for (const child of nativeBtn.children || []) {
        if (child === arrowChild || child.classList?.contains?.('agentsfullai-mod-trigger-label')) continue;
        if (child.getAttribute('data-afai-native-label') !== '1') child.setAttribute('data-afai-native-label', '1');
      }
      if (nativeBtn.getAttribute('data-afai-router-mod') !== '1') nativeBtn.setAttribute('data-afai-router-mod', '1');
    } else {
      baselineNativeModel = nativeText || baselineNativeModel;
      nativeBtn.removeAttribute?.('data-afai-router-mod');
      for (const child of nativeBtn.children || []) {
        if (child.getAttribute?.('data-afai-native-label') === '1') child.removeAttribute?.('data-afai-native-label');
      }
      nativeBtn.querySelector?.('.agentsfullai-mod-trigger-label')?.remove();
    }
  }

  function paintModelPopup(popup = activeModelPopup) {
    if (!popup?.isConnected) return;
    const modRow = popup.querySelector?.('.agentsfullai-mod-model-row');
    if (modRow) {
      if (modRow.getAttribute('aria-checked') !== String(routerMode)) modRow.setAttribute('aria-checked', String(routerMode));
      const subEl = modRow.querySelector?.('.agentsfullai-mod-row-sub');
      const subtitle = formatRouterSubtitle(routerCatalog);
      if (subEl && subEl.textContent !== subtitle) subEl.textContent = subtitle;
    }
    const modeFlag = routerMode ? '1' : '0';
    if (popup.getAttribute('data-afai-router-mod-menu') !== modeFlag) popup.setAttribute('data-afai-router-mod-menu', modeFlag);
  }

  function paintRouterMode(skipPopup = false) {
    for (const nativeBtn of nativeTriggers) {
      if (!nativeBtn.isConnected) {
        nativeBtn.removeEventListener?.('click', onNativeTriggerClick);
        nativeTriggers.delete(nativeBtn);
        continue;
      }
      syncNativeTrigger(nativeBtn);
    }
    if (!skipPopup) paintModelPopup();
  }

  function setRouterMode(nextEnabled) {
    const target = Boolean(nextEnabled);
    if (target) {
      baselineNativeModel = readNativeModelLabel(nativeTriggers.values().next().value) || baselineNativeModel;
    }
    const unchanged = routerMode === target && confirmedRouterMode === target;
    routerMode = target;
    paintRouterMode();
    if (unchanged) return;
    if (!sendBinding({ action: 'set_router_mode', enabled: target, seq: ++routerModeSeq })) {
      routerMode = confirmedRouterMode;
      paintRouterMode();
    }
  }

  function isPopupHidden(node) {
    return Boolean(!node?.isConnected || node.closest?.('[hidden], [data-closed], [data-ending-style], [aria-hidden="true"]'));
  }

  function closeNativeModelPopup(popup) {
    const fallbackEsc = () => popup?.events?.keydown?.({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
    try {
      const target = document.activeElement?.isConnected ? document.activeElement : popup;
      if (typeof globalThis.KeyboardEvent === 'function' && typeof target?.dispatchEvent === 'function') {
        target.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
      } else fallbackEsc();
    } catch { fallbackEsc(); }
    clearTimeout(modelCloseTimer);
    modelCloseTimer = setTimeout(() => {
      modelCloseTimer = undefined;
      if (disposed || isPopupHidden(popup)) return;
      const triggerBtn = nativeTriggers.values().next().value;
      if (triggerBtn?.isConnected && typeof triggerBtn.click === 'function') triggerBtn.click();
    }, 20);
  }

  function scheduleModelMenuScan() {
    if (disposed || documentOnly) return;
    const run = () => { if (!disposed) { scanModelMenus(); paintRouterMode(true); } };
    if (modelOpenScanFrame !== undefined) cancelAnimationFrame(modelOpenScanFrame);
    modelOpenScanFrame = requestAnimationFrame(() => { modelOpenScanFrame = undefined; run(); });
    clearTimeout(modelOpenScanTimer);
    modelOpenScanTimer = setTimeout(() => { modelOpenScanTimer = undefined; run(); }, 50);
  }

  const clearModHoverTimer = () => { clearTimeout(modHoverTimer); modHoverTimer = undefined; };

  const collapseExpanded = panel => {
    for (const btn of panel?.querySelectorAll?.('button[aria-expanded="true"]') || []) btn.setAttribute('aria-expanded', 'false');
  };

  function closeModSub2() {
    modSub2?.remove();
    modSub2 = modSub2ModelKey = null;
    collapseExpanded(modSub1);
  }

  function closeModSubmenus() {
    view.hideTooltip?.();
    clearModHoverTimer();
    closeModSub2();
    modSub1?.remove();
    modSub1 = null;
    activeModelPopup?.querySelector?.('.agentsfullai-mod-model-row')?.setAttribute?.('aria-expanded', 'false');
  }

  function scheduleCloseModSubmenus() {
    clearModHoverTimer();
    modHoverTimer = setTimeout(() => { modHoverTimer = undefined; closeModSubmenus(); }, 140);
  }

  function applyOptimisticCatalog(provider, modelId, reasoningStep) {
    const configs = Object.fromEntries(PROVIDER_META.map(({ id }) => [
      id,
      id === provider
        ? { provider, modelId, reasoningStep }
        : { ...(routerCatalog.configs?.[id] || { provider: id, modelId: 'auto', reasoningStep: 3 }) }
    ]));
    const pin = resolveProviderPin(routerCatalog, provider);
    const stickyAccountId = pin?.id || routerCatalog.stickyAccountId || null;
    const rawAccounts = routerCatalog.accounts || [];
    const accounts = pin?.id
      ? rawAccounts.map(a => (Boolean(a.is_sticky) === (a.id === pin.id) ? a : { ...a, is_sticky: a.id === pin.id }))
      : rawAccounts;
    routerCatalog = { ...routerCatalog, stickyAccountId, accounts, configs };
  }

  function selectRouterTarget(provider, modelId, reasoningStep) {
    if (disposed) return;
    view.hideTooltip?.();
    const popup = activeModelPopup;
    baselineNativeModel = readNativeModelLabel(nativeTriggers.values().next().value) || baselineNativeModel;
    const hasPin = Boolean(resolveProviderPin(routerCatalog, provider)?.id);
    applyOptimisticCatalog(provider, modelId, reasoningStep);
    if (hasPin) routerMode = true;
    paintRouterMode();
    closeModSubmenus();
    closeNativeModelPopup(popup);
    if (!sendBinding({ action: 'select_router_target', subAction: 'set_model', provider, modelId, reasoningStep, seq: ++routerModeSeq })) {
      routerCatalog = confirmedRouterCatalog;
      routerMode = confirmedRouterMode;
      paintRouterMode();
    }
  }

  function openModSub2(provider, model, anchorBtn) {
    if (disposed || typeof view.modEffortMenu !== 'function') return;
    clearModHoverTimer();
    const steps = resolveModelEfforts(model, provider);
    if (!steps.length) return;
    const key = provider + ':' + model.id;
    if (modSub2 && modSub2ModelKey === key) return;
    closeModSub2();
    modSub2ModelKey = key;
    anchorBtn.setAttribute('aria-expanded', 'true');
    const activeAcc = getActiveAccount();
    const cfg = routerCatalog.configs?.[provider] || { modelId: 'auto', reasoningStep: 3 };
    const isActiveModel = Boolean(activeAcc?.provider === provider && String(cfg.modelId || '').toLowerCase() === String(model.id).toLowerCase());
    const clampedStep = clampStepForModel(cfg.reasoningStep || 3, model, provider);
    modSub2 = view.modEffortMenu({
      model,
      steps,
      activeStep: clampedStep || cfg.reasoningStep || 3,
      isActiveModel,
      onEnterPanel: clearModHoverTimer,
      onLeavePanel: scheduleCloseModSubmenus,
      onSelectStep: (chosenModel, step) => selectRouterTarget(provider, chosenModel.id, step)
    });
    document.body.appendChild(modSub2);
    view.positionSubmenu(modSub2, anchorBtn);
  }

  function openModSub1(modRow) {
    if (disposed || !modRow?.isConnected || typeof view.modRouterMenu !== 'function') return;
    clearModHoverTimer();
    if (modSub1?.isConnected) return;
    closeModSubmenus();
    modRow.setAttribute('aria-expanded', 'true');
    const activeAcc = getActiveAccount();
    const providers = PROVIDER_META.map(p => ({ ...p, hasPin: Boolean(resolveProviderPin(routerCatalog, p.id)) }));
    const initialProvider = activeAcc?.provider || providers.find(p => p.hasPin)?.id || 'gemini';
    modSub1 = view.modRouterMenu({
      available: Boolean(routerCatalog.available),
      providers,
      initialProvider,
      popup: activeModelPopup,
      onEnterPanel: clearModHoverTimer,
      onLeavePanel: scheduleCloseModSubmenus,
      onSwitchTab: closeModSub2,
      onHoverNonModel: closeModSub2,
      onHoverModel: (provId, model, row) => openModSub2(provId, model, row),
      onSelectModel: (provId, model) => {
        const cfg = routerCatalog.configs?.[provId] || { modelId: 'auto', reasoningStep: 3 };
        const isAuto = String(model.id || '').toLowerCase() === 'auto';
        const isCurrent = String(cfg.modelId || '').toLowerCase() === String(model.id).toLowerCase();
        const rawStep = isAuto ? (cfg.reasoningStep || 3) : (isCurrent ? (cfg.reasoningStep || 3) : defaultStepForModel(model));
        const step = isAuto ? rawStep : (clampStepForModel(rawStep, model, provId) || rawStep);
        selectRouterTarget(provId, model.id, step);
      },
      renderTabData: provId => {
        const cfg = routerCatalog.configs?.[provId] || { modelId: 'auto', reasoningStep: 3 };
        const pin = resolveProviderPin(routerCatalog, provId);
        const byId = new Map();
        for (const m of routerCatalog.models || []) {
          if (m?.provider !== provId) continue;
          const key = String(m.id || '').trim().toLowerCase();
          if (key && !byId.has(key)) byId.set(key, m);
        }
        const autoRaw = byId.get('auto') || { id: 'auto', provider: provId, name: 'Auto', supports_reasoning: false, supportedTransports: ['web'], transportEfforts: { web: [] } };
        byId.delete('auto');
        const sourceModels = [autoRaw, ...byId.values()];
        const models = sourceModels.map(m => {
          const isAuto = String(m.id || '').toLowerCase() === 'auto';
          const supported = isModelSupportedOnPin(m, pin);
          const effortKeys = resolveSupportedEffortKeys(m, provId);
          const hasEffort = supported && !isAuto && effortKeys.length > 0;
          const defStep = hasEffort ? (clampStepForModel(defaultStepForModel(m), m, provId) || 3) : null;
          const subLabel = supported
            ? ''
            : (isAuto ? 'Chỉ WEB' : ('Chỉ ' + (m.supportedTransports || []).map(t => t.toUpperCase()).join('/')));
          return {
            ...m,
            disabled: !supported,
            hasEffort,
            subLabel,
            defaultEffortLabel: defStep ? (STEP_LABELS[defStep] || 'Medium') : ''
          };
        });
        const activeModel = models.find(m => String(m.id || '').toLowerCase() === String(cfg.modelId || 'auto').toLowerCase());
        const activeClamped = activeModel ? clampStepForModel(cfg.reasoningStep, activeModel, provId) : null;
        return {
          isActiveProvider: Boolean(activeAcc && activeAcc.provider === provId),
          pinLabel: pin ? (pin.label || formatShortEmail(pin.email) || pin.id) : '',
          pinMode: pin ? (String(pin.execution_mode || 'web').toUpperCase() + (pin.wallet_badge ? ' • ' + pin.wallet_badge : '')) : '',
          activeModelId: cfg.modelId || 'auto',
          activeEffortLabel: activeClamped ? (STEP_LABELS[activeClamped] || 'Medium') : '',
          models
        };
      }
    });
    document.body.appendChild(modSub1);
    view.positionSubmenu(modSub1, modRow);
  }

  function onPopupMouseOver(event) {
    const row = modSub1 && event.target?.closest?.('[role="menuitem"], [role="menuitemradio"], [role="option"], button');
    if (row && !row.classList?.contains?.('agentsfullai-mod-model-row')) closeModSubmenus();
  }

  const onNativeTriggerClick = () => { scheduleModelMenuScan(); sendBinding({ action: 'refresh_router_catalog' }); };

  function onModRowClick(event) {
    view.hideTooltip?.();
    event.preventDefault();
    event.stopPropagation();
    if (!event.isTrusted || disposed) return;
    const popup = activeModelPopup;
    closeModSubmenus();
    setRouterMode(true);
    closeNativeModelPopup(popup);
  }

  function onNativeModelMenuClick(event) {
    if (!routerMode || !event.isTrusted || disposed) return;
    const target = event.target;
    if (!target || target.closest?.(ownedSelector) || target.closest?.('[data-testid="model-selector-trigger"]')) return;
    const linkEl = target.closest?.('a');
    if (linkEl && linkEl.getAttribute?.('href') != null) return;
    if (target.closest?.('[data-testid="model-quota-refreshing"]')) return;
    const nativeTestChoice = target.closest?.(
      '[data-testid="model-selector-item"], [data-testid="model-selector-custom-item"], ' +
      '[data-testid="model-selector-effort-option"], [data-testid="model-selector-context-window-option"], ' +
      '[data-testid="model-selector-effort-group"]'
    );
    const itemEl = nativeTestChoice || target.closest?.('[role="menuitem"], [role="menuitemradio"], [role="option"], button') || target;
    const text = String(itemEl?.textContent || '').trim();
    if (!text) return;
    // Never turn off Mod when clicking non-selectable items (header, View Usage, Refresh, BYOK/API key, plans, or Unavailable models).
    if (/^(?:Model|Usage|Refresh|Refreshing\.{0,3})$/i.test(text) ||
        /(?:View Usage|Unavailable|Weekly limit|5h limit|Edit Model|Add custom model|Add Model|Manage API Key|Using your Gemini API key|View plans)/i.test(text)) return;
    const dataDisabled = itemEl.getAttribute?.('data-disabled');
    if (itemEl.disabled || itemEl.getAttribute?.('aria-disabled') === 'true' || (dataDisabled !== undefined && dataDisabled !== null && dataDisabled !== 'false')) return;
    if (!nativeTestChoice && !activeModelPopup?.contains?.(target)) return;
    const popupBefore = activeModelPopup;
    const baselineBeforeClick = baselineNativeModel;
    clearTimeout(modelDisableTimer);
    modelDisableTimer = setTimeout(() => {
      modelDisableTimer = undefined;
      if (disposed || !routerMode) return;
      const firstTrigger = nativeTriggers.values().next().value;
      const latestNative = readNativeModelLabel(firstTrigger);
      const menuClosed = isPopupHidden(popupBefore);
      if (menuClosed || (latestNative && baselineBeforeClick && latestNative !== baselineBeforeClick)) {
        baselineNativeModel = latestNative || baselineNativeModel;
        setRouterMode(false);
      }
    }, 30);
  }

  function onModelPopupPointerDown(event) {
    if (!modSub1) return;
    const modRow = activeModelPopup?.querySelector?.('.agentsfullai-mod-model-row');
    if (!modSub1.contains(event.target) && !modSub2?.contains(event.target) && !modRow?.contains?.(event.target)) {
      closeModSubmenus();
    }
  }

  function onModelPopupKeyDown(event) {
    if (event.key === 'Escape' && modSub1) closeModSubmenus();
  }

  function syncModelMenuClickListener() {
    const active = Boolean(activeModelPopup?.isConnected);
    if (hoverBoundPopup && hoverBoundPopup !== activeModelPopup) {
      hoverBoundPopup.removeEventListener?.('mouseover', onPopupMouseOver);
      hoverBoundPopup = null;
    }
    if (active && hoverBoundPopup !== activeModelPopup) {
      activeModelPopup.addEventListener?.('mouseover', onPopupMouseOver);
      hoverBoundPopup = activeModelPopup;
    }
    if (active === modelMenuClickBound) return;
    modelMenuClickBound = active;
    const op = active ? 'addEventListener' : 'removeEventListener';
    document[op]('click', onNativeModelMenuClick, true);
    document[op]('pointerdown', onModelPopupPointerDown, true);
    document[op]('keydown', onModelPopupKeyDown, true);
    globalThis[op]('resize', closeModSubmenus);
    globalThis[op]('blur', closeModSubmenus);
  }

  function insertAdjacent(anchor, node, after = false) {
    const fn = after ? anchor.after : anchor.before;
    if (typeof fn === 'function') { fn.call(anchor, node); return; }
    const parent = anchor.parentElement;
    if (!parent) return;
    if (!after && typeof parent.insertBefore === 'function') { parent.insertBefore(node, anchor); return; }
    if (Array.isArray(parent.children)) {
      const idx = parent.children.indexOf(anchor);
      if (idx >= 0) {
        node.remove?.();
        node.parent = parent;
        parent.children.splice(after ? idx + 1 : idx, 0, node);
        return;
      }
    }
    parent.appendChild(node);
  }

  function findNativeModelPopup() {
    for (const node of document.querySelectorAll(modelPanelSelector)) {
      if (!isPopupHidden(node) && !node.querySelector?.('[data-testid="model-selector-loading"]')) return node;
    }
    return null;
  }

  function isOrchestratorLabel(text) {
    return /^[Oo]rchestrator(?![a-z])/.test(String(text || '').trim());
  }

  function findOrchestratorAnchor(popup) {
    let last = null;
    const consider = row => {
      if (row && row !== popup && row.parentElement && !row.matches?.(ownedSelector) && !row.closest?.(ownedSelector)) last = row;
    };
    for (const el of popup.querySelectorAll?.('[data-testid="model-selector-effort-group"]') || []) {
      if (isOrchestratorLabel(el.getAttribute?.('data-model-base') || el.textContent)) {
        consider(el.closest?.('[role="menuitem"], [role="menuitemradio"], [role="option"], button') || el.parentElement);
      }
    }
    for (const el of popup.querySelectorAll?.('[data-testid="model-selector-item"]') || []) {
      if (isOrchestratorLabel(el.getAttribute?.('data-model-label') || el.textContent)) consider(el);
    }
    if (last) return last;
    const semanticRows = Array.from(popup.querySelectorAll?.('[role="menuitem"], [role="menuitemradio"], [role="option"], button') || [])
      .filter(el => el !== popup && el.parentElement && !el.matches?.(ownedSelector) && !el.closest?.(ownedSelector) && isOrchestratorLabel(el.textContent));
    return semanticRows.filter(el => !semanticRows.some(other => other !== el && other.contains?.(el))).at(-1) || null;
  }

  function scanModelMenus() {
    if (disposed || documentOnly || typeof view.modModelRow !== 'function') return;
    const popup = findNativeModelPopup();
    if (!popup) {
      if (activeModelPopup) closeModSubmenus();
      activeModelPopup = null;
      syncModelMenuClickListener();
      return;
    }
    activeModelPopup = popup;
    syncModelMenuClickListener();
    let modRow = popup.querySelector?.('.agentsfullai-mod-model-row');
    if (!modRow) {
      const orchAnchor = findOrchestratorAnchor(popup);
      const anchor = orchAnchor ||
        popup.querySelector?.('[data-testid="model-selector-item"]') ||
        popup.querySelector?.('[data-testid="model-selector-effort-group"]')?.closest?.('[role="menuitem"], button') ||
        Array.from(popup.querySelectorAll?.('[role="menuitem"], [role="menuitemradio"], [role="option"], button') || [])
          .find(el => el !== popup && el.parentElement && !el.matches?.(ownedSelector) && /^View Usage$/i.test(String(el.textContent || '').trim()));
      if (!anchor) return;
      modRow = view.modModelRow(routerMode, anchor, onModRowClick, popup, formatRouterSubtitle(routerCatalog));
      modRow.addEventListener('mouseenter', () => {
        modRow.focus?.({ preventScroll: true });
        openModSub1(modRow);
      });
      modRow.addEventListener('mouseleave', scheduleCloseModSubmenus);
      insertAdjacent(anchor, modRow, Boolean(orchAnchor));
      view.alignModRowTitle?.(modRow, anchor);
    }
    paintModelPopup(popup);
  }
  let listenersBound = false;
  function syncGlobalListeners() {
    const active = Boolean(menu || contextMenu);
    if (active === listenersBound) return;
    listenersBound = active;
    const op = active ? 'addEventListener' : 'removeEventListener';
    document[op]('pointerdown', outside, true);
    document[op]('scroll', onScroll, true);
    globalThis[op]('resize', closeOpenMenus);
    globalThis[op]('blur', closeOpenMenus);
  }
  function paint() {
    const text = documentById.get(selectedId)?.label || defaultDocId;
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
  function focusInitialItem(rendered) {
    (rendered.items.find(item => item.getAttribute('aria-checked') === 'true') || rendered.items[0])?.focus?.();
  }
  function closeMenu() {
    view.hideTooltip?.();
    if (!menu && !opener && !submenu) return;
    closeSubmenu();
    menu?.remove();
    menu = undefined;
    opener = undefined;
    syncGlobalListeners();
    paint();
  }
  function closeContextMenu() {
    view.hideTooltip?.();
    if (!contextMenu && !contextOpener) return;
    contextMenu?.remove();
    contextMenu = undefined;
    contextOpener = undefined;
    syncGlobalListeners();
    paint();
  }
  function closeOpenMenus() {
    closeMenu();
    closeContextMenu();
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
  function mountPopupMenu(rendered, button, targetId, closeFn) {
    syncMenu(rendered, targetId);
    document.body.appendChild(rendered.menu);
    syncGlobalListeners();
    view.position(rendered.menu, button);
    paint();
    focusInitialItem(rendered);
    if (!button.isConnected) closeFn();
  }
  function openContextMenu(button, event) {
    view.hideTooltip?.();
    event.preventDefault();
    event.stopPropagation();
    if (!event.isTrusted || disposed || button.disabled) return;
    const wasOpen = contextOpener === button;
    closeOpenMenus();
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
    contextMenu = contextMenuCache.menu;
    mountPopupMenu(contextMenuCache, button, String(currentLevel), () => { if (contextMenu) closeContextMenu(); });
  }
  /** Submenus are portaled so the scrollable main menu cannot clip them. */
  function cancelSubmenuClose() {
    clearTimeout(submenuTimer);
    submenuTimer = undefined;
  }
  function closeSubmenu() {
    cancelSubmenuClose();
    subopener?.setAttribute('aria-expanded', 'false');
    submenu?.remove();
    submenu = undefined;
    subopener = undefined;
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
      let rendered = subCaches.get(item);
      if (!rendered) {
        rendered = { ...view.menu(entries, selectedId, item, choose, ''), button: item };
        wireMenu(rendered, item);
        subCaches.set(item, rendered);
      }
      syncMenu(rendered);
      submenu = rendered.menu;
      submenu.classList.add('agentsfullai-instruction-submenu');
      document.body.appendChild(submenu);
      view.positionSubmenu(submenu, item);
      item.setAttribute('aria-expanded', 'true');
    }
    if (focus) (submenu.querySelector('button[aria-checked="true"]') || submenu.querySelector('button'))?.focus?.();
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
    if (!sendBinding({ requestId: pending, documentId })) {
      pending = undefined;
      for (const button of buttons) updateButtonTooltip(button, 'Mất kết nối với IDE — Hãy chờ kết nối lại');
      paint();
    }
  }
  function openMenu(button, event) {
    view.hideTooltip?.();
    event.preventDefault();
    event.stopPropagation();
    if (!event.isTrusted || pending || disposed) return;
    const wasOpen = opener === button;
    closeOpenMenus();
    if (wasOpen) return;
    opener = button;
    if (mainCache?.button !== button) {
      mainCache = { ...view.menu(rootDocuments, selectedId, button, choose), button };
      subCaches.clear();
      wireMenu(mainCache);
    }
    menu = mainCache.menu;
    const activeMenu = menu;
    // If React removed the initiating composer during mounting, do not leave a floating menu.
    mountPopupMenu(mainCache, button, selectedId, () => { if (menu === activeMenu) closeMenu(); });
  }
  const bindMenuTrigger = (btn, openFn) => {
    btn.addEventListener('click', e => openFn(btn, e));
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') openFn(btn, e); });
  };
  /** Reconcile at most one trigger per composer after React renders. */
  function scan() {
    scanTimer = undefined;
    if (disposed) return;
    if (opener && !opener.isConnected) closeMenu();
    if (contextOpener && !contextOpener.isConnected) closeContextMenu();
    for (const button of buttons) if (!button.isConnected) {
      buttons.delete(button); labels.delete(button);
      if (mainCache?.button === button) { mainCache = undefined; subCaches.clear(); }
    }
    for (const ctxBtn of contextButtons) if (!ctxBtn.isConnected) {
      contextButtons.delete(ctxBtn); contextLabels.delete(ctxBtn);
      if (contextMenuCache?.button === ctxBtn) contextMenuCache = undefined;
    }
    for (const root of document.querySelectorAll(composerSelector)) {
      const existingNative = root.querySelector('[data-testid="model-selector-trigger"]');
      if (existingNative && !documentOnly && !nativeTriggers.has(existingNative)) {
        nativeTriggers.add(existingNative);
        existingNative.addEventListener?.('click', onNativeTriggerClick);
      }
      const existingBtn = root.querySelector('.agentsfullai-model-router-button');
      const existingCtxBtn = documentOnly ? null : root.querySelector('.agentsfullai-context-button');
      if (existingBtn && (documentOnly || existingCtxBtn)) continue;
      if (existingBtn) { existingBtn.remove(); buttons.delete(existingBtn); labels.delete(existingBtn); }
      if (existingCtxBtn) { existingCtxBtn.remove(); contextButtons.delete(existingCtxBtn); contextLabels.delete(existingCtxBtn); }
      const send = root.querySelector('button[data-tooltip-id="input-send-button-send-tooltip"], button[data-tooltip-id="input-send-button-record-tooltip"], button[data-tooltip-id="input-send-button-cancel-tooltip"]');
      const footer = send?.closest('div.justify-between');
      const toolbar = footer?.firstElementChild;
      if (!footer || !root.contains(footer) || !toolbar?.classList.contains('flex-1')) continue;
      const native = existingNative;
      if (!native) continue;
      const { button, label } = view.trigger(native, title);
      labels.set(button, label);
      bindMenuTrigger(button, openMenu);
      buttons.add(button);
      toolbar.appendChild(button);

      if (!documentOnly) {
        const contextTitle = formatContextTooltip(currentLevel, options.contextAvailable === false ? 'error' : 'saved');
        const { button: ctxButton, label: ctxLabel } = view.contextTrigger(native, contextTitle);
        contextLabels.set(ctxButton, ctxLabel);
        bindMenuTrigger(ctxButton, openContextMenu);
        if (options.contextAvailable === false) {
          ctxButton.disabled = true;
          ctxButton.setAttribute('data-status', 'error');
          updateButtonTooltip(ctxButton, formatContextTooltip(currentLevel, 'error'));
        }
        contextButtons.add(ctxButton);
        toolbar.appendChild(ctxButton);
      }
    }
    paint();
    if (!documentOnly) {
      scanModelMenus();
      paintRouterMode(true);
    }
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
    if (!needsScan && !documentOnly) {
      for (const ctxBtn of contextButtons) if (!ctxBtn.isConnected) { needsScan = true; break; }
    }
    if (!needsScan && !documentOnly && activeModelPopup && !activeModelPopup.isConnected) {
      needsScan = true;
    }
    if (!needsScan) {
      outer: for (const record of records) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (target?.closest?.(ownedSelector)) continue;
        for (const node of record.addedNodes) {
          // Streaming output text and our own menu DOM cannot create a composer or model menu.
          if (node.nodeType !== 1 || node.matches(ownedSelector)) continue;
          if (node.matches(mountSelector) || node.querySelector(mountSelector) ||
              (!documentOnly && (node.matches(modelContentSelector) || node.querySelector(modelContentSelector)))) {
            needsScan = true;
            break outer;
          }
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
    if (modelOpenScanFrame !== undefined) cancelAnimationFrame(modelOpenScanFrame);
    clearTimeout(leaseTimer);
    clearTimeout(sliderTimer);
    clearTimeout(modelDisableTimer);
    clearTimeout(modelCloseTimer);
    clearTimeout(modelOpenScanTimer);
    clearTimeout(modHoverTimer);
    closeModSubmenus();
    closeOpenMenus();
    syncGlobalListeners();
    if (hoverBoundPopup) {
      hoverBoundPopup.removeEventListener?.('mouseover', onPopupMouseOver);
      hoverBoundPopup = null;
    }
    for (const staleRow of document.querySelectorAll?.('.agentsfullai-mod-model-row') || []) staleRow.remove();
    for (const staleMenu of document.querySelectorAll?.('[data-afai-router-mod-menu]') || []) staleMenu.removeAttribute?.('data-afai-router-mod-menu');
    activeModelPopup = null;
    syncModelMenuClickListener();
    routerMode = false;
    for (const nativeBtn of nativeTriggers) {
      nativeBtn.removeEventListener?.('click', onNativeTriggerClick);
      syncNativeTrigger(nativeBtn);
    }
    nativeTriggers.clear();
    for (const button of buttons) button.remove();
    for (const ctxBtn of contextButtons) ctxBtn.remove();
    buttons.clear();
    labels.clear();
    contextButtons.clear();
    contextLabels.clear();
    mainCache = undefined;
    subCaches.clear();
    contextMenuCache = undefined;
    view.style.remove();
    if (globalThis[KEY]?.owner === options.owner) delete globalThis[KEY];
  }
  function checkLease() {
    if (Date.now() >= expiresAt) dispose();
    else leaseTimer = setTimeout(checkLease, 4000);
  }
  const acceptRouterSeq = seq => {
    if (seq && seq < lastRouterModeSeq) return null;
    if (seq) lastRouterModeSeq = seq;
    return Boolean((seq && seq < routerModeSeq) || (!seq && routerModeSeq > lastRouterModeSeq));
  };
  const state = {
    owner: options.owner,
    renew() { expiresAt = Date.now() + 16000; return buttons.size; },
    complete(requestId, receipt) {
      if (pending !== requestId) return;
      pending = undefined;
      const attached = receipt?.status === 'attached' && documentById.has(receipt.id) && documentById.get(receipt.id).selectable !== false;
      if (attached) selectedId = receipt.id;
      for (const button of buttons) {
        updateButtonTooltip(button, attached
          ? 'Đã đính kèm ' + receipt.label + ' — Bấm để chọn tài liệu khác'
          : title);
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
          paintContextButtons('error');
          if (contextMenu && contextMenuCache) syncMenu(contextMenuCache, String(currentLevel));
        }
        return;
      }

      if (Number.isInteger(revision)) confirmedRevision = revision;
      if (Number.isInteger(level) && level >= 1 && level <= 4) {
        confirmedLevel = level;
        options.contextAvailable = true;
      }

      if (isStale) return;

      currentLevel = confirmedLevel;
      pendingLevel = confirmedLevel;

      paintContextButtons(status, true);
      if (contextMenu && contextMenuCache) syncMenu(contextMenuCache, String(currentLevel));
    },
    updateRouterMode(enabled, revision, status = 'saved', seq = 0) {
      const isStale = acceptRouterSeq(seq);
      if (isStale === null) return;
      if (!seq && status !== 'error' && Number.isInteger(revision) && revision < confirmedRouterRevision) return;
      if (status === 'error') {
        if (!isStale) { routerMode = confirmedRouterMode; paintRouterMode(); }
        return;
      }
      if (Number.isInteger(revision) && revision >= confirmedRouterRevision) confirmedRouterRevision = revision;
      if (typeof enabled === 'boolean') confirmedRouterMode = enabled;
      if (isStale) return;
      routerMode = confirmedRouterMode;
      paintRouterMode();
    },
    updateRouterCatalog(catalog) {
      if (!catalog || typeof catalog !== 'object') return;
      confirmedRouterCatalog = catalog;
      if (routerModeSeq > lastRouterModeSeq) return;
      routerCatalog = catalog;
      paintRouterMode();
    },
    applyRouterMutationResult(result) {
      if (!result || typeof result !== 'object') return;
      const isStale = acceptRouterSeq(Number.isSafeInteger(result.seq) ? result.seq : 0);
      if (isStale === null) return;
      if (result.ok && Number.isInteger(result.revision) && result.revision >= confirmedRouterRevision) {
        confirmedRouterRevision = result.revision;
      }
      if (result.catalog && typeof result.catalog === 'object') confirmedRouterCatalog = result.catalog;
      if (typeof result.enabled === 'boolean') confirmedRouterMode = result.enabled;
      if (isStale) return;
      routerCatalog = confirmedRouterCatalog;
      routerMode = confirmedRouterMode;
      paintRouterMode();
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
