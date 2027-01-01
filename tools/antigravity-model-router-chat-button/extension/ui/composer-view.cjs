/**
 * Build DOM only. Serialized into the renderer; keep independent of host closures.
 * @param {string} cssText Styles loaded once per extension activation.
 * @returns {{style: HTMLStyleElement, trigger: Function, menu: Function, position: Function, positionSubmenu: Function}}
 */
function createComposerView(cssText) {
  const el = (tag, className = '', text = '') => {
    const node = globalThis.document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const style = el('style', '', cssText);
  document.head.appendChild(style);
  /** Copy native font onto content mounted outside the chat subtree. */
  function inheritNativeFont(element, native) {
    const font = typeof globalThis.getComputedStyle === 'function' ? globalThis.getComputedStyle(native) : null;
    if (font) {
      for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing']) {
        if (font[name]) element.style[name] = font[name];
      }
    }
  }

  let tooltipWrap = null;
  let tooltipBox = null;
  let tooltipSpan = null;

  function ensureTooltip() {
    if (tooltipWrap?.isConnected) return tooltipWrap;
    const doc = globalThis.document;
    if (!doc?.body) return null;
    tooltipWrap = el('div', 'agentsfullai-tooltip-wrapper pointer-events-none');
    tooltipWrap.setAttribute('role', 'presentation');
    tooltipWrap.style.cssText = 'position:fixed;z-index:2147483600;pointer-events:none;display:none;left:0;top:0;';
    tooltipBox = el('div', 'compact-tooltip surface-glass bg-card text-secondary-foreground border border-border rounded-md px-2 py-1 text-xs leading-[1.4] select-none max-w-[320px] break-words [overflow-wrap:anywhere] pointer-events-none shadow-md');
    tooltipBox.setAttribute('role', 'tooltip');
    const inner = el('div', 'text-xs');
    tooltipSpan = el('span');
    inner.appendChild(tooltipSpan);
    tooltipBox.appendChild(inner);
    tooltipWrap.appendChild(tooltipBox);
    doc.body.appendChild(tooltipWrap);
    return tooltipWrap;
  }

  function hideTooltip(destroy = false) {
    if (!tooltipWrap) return;
    if (destroy || !style.isConnected) {
      tooltipWrap.remove();
      tooltipWrap = null;
      tooltipBox = null;
      tooltipSpan = null;
    } else {
      tooltipWrap.style.display = 'none';
    }
  }

  function showTooltip(target, text, maxWidth = '') {
    if (!text || !target?.isConnected) {
      hideTooltip();
      return;
    }
    const wrap = ensureTooltip();
    if (!wrap) return;

    tooltipSpan.textContent = text;
    tooltipBox.style.maxWidth = maxWidth;
    wrap.style.left = '0px';
    wrap.style.top = '0px';
    wrap.style.display = 'block';

    const bRect = target.getBoundingClientRect();
    const tRect = tooltipBox.getBoundingClientRect();
    const left = Math.round(Math.max(8, Math.min((globalThis.innerWidth || 800) - tRect.width - 8, bRect.left + bRect.width / 2 - tRect.width / 2)));
    const fitsAbove = bRect.top - tRect.height - 6 >= 8;
    const top = Math.round(fitsAbove ? bRect.top - tRect.height - 6 : bRect.bottom + 6);
    wrap.style.left = left + 'px';
    wrap.style.top = top + 'px';
  }

  function setTooltip(target, text) {
    if (!target) return;
    target.setAttribute('data-tooltip', text);
    if (target.getAttribute('data-tooltip-open') === '1') {
      if (tooltipWrap?.style.display === 'block' && tooltipSpan) {
        if (text) tooltipSpan.textContent = text;
        else hideTooltip();
      }
      return;
    }
    if (target.title !== text) target.title = text;
  }

  const isSymbolIcon = c => Boolean(c?.classList?.contains?.('google-symbols') || c?.classList?.contains?.('material-symbols-outlined'));
  const isGraphicSlot = c => {
    const tag = String(c?.tagName || '').toLowerCase();
    return tag === 'svg' || tag === 'img' || c?.getAttribute?.('data-icon') != null || isSymbolIcon(c);
  };

  /**
   * @param {HTMLElement} native Native model selector.
   * @param {string} title Tooltip.
   * @param {string} className Button class name.
   * @param {string} ariaLabel Accessibility label.
   * @param {boolean} [fontMono=false] Whether to use monospace font on label.
   * @returns {{button: HTMLButtonElement, label: HTMLSpanElement}}
   */
  function createTrigger(native, title, className, ariaLabel, fontMono = false) {
    const button = el('button', className + ' flex min-w-0 max-w-full cursor-pointer items-center h-7 gap-1 rounded-lg pr-1 pl-2 text-xs outline-none hover:bg-secondary');
    button.type = 'button';
    inheritNativeFont(button, native);
    button.title = title;
    button.setAttribute('aria-label', ariaLabel);
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('data-tooltip', title);

    const onEnter = () => {
      if (button.getAttribute('aria-expanded') === 'true') return;
      const text = button.getAttribute('data-tooltip') || button.title;
      if (!text) return;
      button.setAttribute('data-tooltip-open', '1');
      if (typeof button.removeAttribute === 'function') button.removeAttribute('title');
      else button.title = '';
      showTooltip(button, text);
    };
    const onLeave = () => {
      button.removeAttribute?.('data-tooltip-open');
      hideTooltip();
      const text = button.getAttribute('data-tooltip');
      if (text) button.title = text;
    };
    for (const evt of ['mouseenter', 'focus']) button.addEventListener(evt, onEnter);
    for (const evt of ['mouseleave', 'blur', 'click']) button.addEventListener(evt, onLeave);

    const label = el('span', 'min-w-0 select-none overflow-hidden text-ellipsis whitespace-nowrap text-xs text-secondary-foreground' + (fontMono ? ' font-mono' : ''));
    const arrow = el('span', 'flex shrink-0 items-center text-secondary-foreground');
    const nativeChildren = Array.from(native.children || []).filter(c => !c.classList?.contains?.('agentsfullai-mod-trigger-label'));
    const trailingChild = nativeChildren.length > 1 ? nativeChildren.at(-1) : null;
    const nativeArrow = trailingChild?.querySelector?.('svg') ||
      (trailingChild && (trailingChild.tagName?.toLowerCase?.() === 'svg' || trailingChild.classList?.contains?.('shrink-0') || isSymbolIcon(trailingChild)) ? trailingChild : null) ||
      Array.from(native.querySelectorAll('svg')).at(-1) ||
      nativeChildren.slice(1).findLast?.(child => child.classList?.contains?.('shrink-0'));
    if (nativeArrow) arrow.appendChild(nativeArrow.cloneNode(true));
    arrow.setAttribute('aria-hidden', 'true');
    arrow.style.transform = 'none';
    button.append(label, arrow);
    return { button, label };
  }

  function trigger(native, title) {
    return createTrigger(native, title, 'agentsfullai-model-router-button', 'Select AI Document');
  }

  function contextTrigger(native, title) {
    return createTrigger(native, title, 'agentsfullai-context-button', 'Select Context (@model-router)', true);
  }
  function createSvgIcon(width, height, viewBox, d, className, attrs = {}) {
    const doc = globalThis.document;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = typeof doc.createElementNS === 'function'
      ? doc.createElementNS(ns, 'svg')
      : doc.createElement('svg');
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', attrs.fill || 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    for (const [key, value] of Object.entries(attrs)) {
      if (key !== 'fill') svg.setAttribute(key, value);
    }
    if (className) {
      svg.setAttribute('class', className);
      svg.className = className;
    }
    const path = typeof doc.createElementNS === 'function'
      ? doc.createElementNS(ns, 'path')
      : doc.createElement('path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }

  function createCheckIcon() {
    return createSvgIcon(14, 14, '0 0 24 24', 'M20 6 9 17l-5-5', 'agentsfullai-menu-check', {
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    });
  }

  function createSubmenuArrow() {
    const arrow = el('span', 'agentsfullai-submenu-arrow');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.appendChild(createSvgIcon(14, 14, '0 -960 960 960', 'M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z'));
    return arrow;
  }

  /**
   * @param {Array<{id: string, label: string, children?: string[], selectable?: boolean}>} documents Visible entries.
   * @param {string} selectedId Last successfully attached document ID.
   * @param {HTMLElement} button Native font source.
   * @param {(id: string, event: MouseEvent) => void} choose Selection callback.
   * @param {string} [title] Menu heading; empty hides the visible heading.
   * @returns {{menu: HTMLDivElement, items: HTMLButtonElement[], branches: Map<HTMLButtonElement, string[]>, entries: object[], selectedId: string}}
   */
  function createMenu(documents, selectedId, button, choose, title = 'Tài liệu AI') {
    const menu = el('div', 'agentsfullai-instruction-menu bg-card text-foreground rounded-lg border border-border shadow-md outline-none no-focus-ring min-w-64 max-w-80 !w-max p-1 flex flex-col gap-px scrollbar-none');
    inheritNativeFont(menu, button);
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', title || 'Quy tắc AI');
    if (title) menu.appendChild(el('div', 'text-xs px-2 pb-1 text-muted-foreground font-medium select-none', title));
    const items = [];
    const branches = new Map();
    for (const entry of documents) {
      // Selection is styled by aria-checked in CSS, including cached menu reuse.
      const item = el('button', 'w-full px-2 py-1 text-left text-[13px] outline-none select-none flex items-center justify-between gap-1.5 rounded-md cursor-pointer text-secondary-foreground hover:text-foreground focus:text-foreground');
      item.type = 'button';
      item.setAttribute('role', entry.selectable === false ? 'menuitem' : 'menuitemradio');
      if (entry.title) item.title = entry.title;
      item.append(el('span', 'min-w-0 flex-1 truncate text-xs text-left', entry.label));
      if (entry.selectable !== false) {
        item.setAttribute('aria-checked', String(entry.id === selectedId));
        item.append(createCheckIcon());
      }
      if (entry.children?.length) {
        item.append(createSubmenuArrow());
        item.setAttribute('aria-haspopup', 'menu');
        item.setAttribute('aria-expanded', 'false');
        branches.set(item, entry.children);
      }
      item.addEventListener('click', e => {
        if (entry.selectable === false) { e.preventDefault(); e.stopPropagation(); return; }
        choose(entry.id, e);
      });
      menu.appendChild(item);
      items.push(item);
    }
    return { menu, items, branches, entries: documents, selectedId };
  }
  /**
   * Prefer bottom when the menu fits; otherwise use top if it fits.
   * When neither side fits, choose the larger space and enable existing scrolling.
   * Measure the CSS-constrained height so user max-height edits stay effective.
   * @param {HTMLDivElement} menu Menu already mounted in document.body.
   * @param {HTMLElement} button Trigger used as the placement anchor.
   */
  function position(menu, button) {
    const margin = 4;
    const gap = 4;
    const rect = button.getBoundingClientRect();
    menu.style.maxHeight = '';
    const height = menu.getBoundingClientRect().height;
    const below = Math.max(0, globalThis.innerHeight - rect.bottom - gap - margin);
    const above = Math.max(0, rect.top - gap - margin);
    const bottom = below >= height || (above < height && below >= above);
    menu.style.maxHeight = Math.min(height, bottom ? below : above) + 'px';
    const size = menu.getBoundingClientRect();
    const top = bottom ? rect.bottom + gap : rect.top - gap - size.height;
    menu.style.left = Math.max(margin, Math.min(rect.left, globalThis.innerWidth - size.width - margin)) + 'px';
    menu.style.top = Math.max(margin, Math.min(top, globalThis.innerHeight - size.height - margin)) + 'px';
    menu.setAttribute('data-placement', bottom ? 'bottom' : 'top');
  }
  /**
   * Place a portaled submenu beside its row; flip left at the right edge.
   * @param {HTMLDivElement} menu
   * @param {HTMLButtonElement} item
   */
  function positionSubmenu(menu, item) {
    const margin = 6;
    const gap = 4;
    const rect = item.getBoundingClientRect();
    const viewportWidth = Math.max(0, globalThis.innerWidth - margin * 2);
    const customMin = parseInt(menu.getAttribute?.('data-min-width') || '', 10) || 160;
    const customMax = parseInt(menu.getAttribute?.('data-max-width') || '', 10) || viewportWidth;
    menu.style.minWidth = Math.min(customMin, viewportWidth) + 'px';
    menu.style.maxWidth = Math.min(customMax, viewportWidth) + 'px';
    menu.style.maxHeight = Math.max(120, globalThis.innerHeight - margin * 2) + 'px';
    const size = menu.getBoundingClientRect();
    const right = globalThis.innerWidth - rect.right - gap - margin;
    const left = rect.left - gap - margin;
    const placeRight = right >= size.width || (left < size.width && right >= left);
    const x = placeRight ? rect.right + gap : rect.left - gap - size.width;
    const desiredTop = menu.classList?.contains?.('agentsfullai-mod-submenu') ? rect.top - 5 : rect.top;
    menu.style.left = Math.max(margin, Math.min(x, globalThis.innerWidth - size.width - margin)) + 'px';
    menu.style.top = Math.max(margin, Math.min(desiredTop, globalThis.innerHeight - Math.ceil(size.height) - margin)) + 'px';
    menu.setAttribute('data-placement', placeRight ? 'right' : 'left');
  }

  /**
   * Measure the leading icon width on Antigravity IDE's native model selector trigger so Mod matches it 1:1.
   * Defaults to 14px (Tailwind w-3.5 h-3.5), matching AGY IDE's trigger icon slot.
   * @param {HTMLElement|null} nativeBtn
   * @returns {number}
   */
  function resolveTriggerIconSize(nativeBtn) {
    const directLead = Array.from(nativeBtn?.children || []).find(c => !c.classList?.contains?.('agentsfullai-mod-trigger-label'));
    if (!directLead || (nativeBtn.children?.length || 0) <= 1) return 14;
    const lead = isGraphicSlot(directLead) ? directLead : unwrapLeftContainer(directLead)?.children?.[0];
    if (!lead || (!isGraphicSlot(lead) && (String(lead.textContent || '').trim() !== '' || !lead.querySelector?.('svg, img')))) return 14;
    const graphic = /^(?:svg|img)$/i.test(lead.tagName || '') ? lead : (lead.querySelector?.('svg, img') || lead);
    const rectW = typeof graphic.getBoundingClientRect === 'function' ? graphic.getBoundingClientRect().width : 0;
    if (rectW >= 12 && rectW <= 20) return Math.round(rectW);
    const cls = String(graphic.className || '') + ' ' + String(lead.className || '');
    return (/\b(?:w-4|size-4)\b/.test(cls) || parseFloat(graphic.getAttribute?.('width')) === 16) ? 15 : 14;
  }

  /**
   * Build the owned trigger label shown on `[data-testid="model-selector-trigger"]` when Orchestrator [Mod] is active.
   * Never mutates React's own label node or copies native trim/height utility classes; CSS hides native children while Mod is active.
   * @param {HTMLElement|null} [nativeBtn] Native model selector trigger used to mirror leading icon sizing.
   * @param {string} [subtitleText] Active Web Local `<Model> <Effort>` summary shown in muted opacity-70.
   * @returns {HTMLSpanElement}
   */
  function modTriggerLabel(nativeBtn, subtitleText = '') {
    const iconPx = resolveTriggerIconSize(nativeBtn);
    const wrap = el('span', 'agentsfullai-mod-trigger-label flex items-center gap-1.5 min-w-0 max-w-full');
    const iconSlot = el('span', 'agentsfullai-mod-trigger-icon inline-flex shrink-0 items-center justify-center');
    iconSlot.setAttribute('aria-hidden', 'true');
    iconSlot.setAttribute('data-icon', '');
    iconSlot.style.width = iconSlot.style.height = iconPx + 'px';
    iconSlot.appendChild(createRouterLogoIcon(iconPx));
    const text = el('span', 'agentsfullai-mod-trigger-text min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-xs');
    text.append(
      el('span', '', 'Orchestrator'),
      el('span', 'agentsfullai-mod-trigger-sub opacity-70', subtitleText ? ' ' + subtitleText : '')
    );
    wrap.append(iconSlot, text, el('span', 'agentsfullai-mod-badge bg-secondary opacity-70 flex items-center rounded-full px-1.5 text-xs', 'Mod'));
    return wrap;
  }

  const ROUTER_LOGO_SRC = 'data:image/png;base64,' +
    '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';

  function createRouterLogoIcon(size = 15) {
    const px = String(size);
    const img = el('img', 'agentsfullai-mod-logo shrink-0');
    for (const [k, v] of [['src', ROUTER_LOGO_SRC], ['width', px], ['height', px], ['alt', ''], ['aria-hidden', 'true'], ['decoding', 'async']]) {
      img.setAttribute(k, v);
    }
    return img;
  }

  function unwrapLeftContainer(row) {
    let cur = row;
    while (cur?.children?.length) {
      const first = cur.children[0];
      const tag = String(first?.tagName || '').toLowerCase();
      if ((tag === 'span' || tag === 'div') &&
          (first.children?.length || 0) > 0 &&
          String(first.textContent || '').trim() !== '' &&
          !first.classList?.contains?.('rounded-full') &&
          first.getAttribute?.('data-icon') == null &&
          !first.classList?.contains?.('agentsfullai-mod-icon-slot')) {
        cur = first;
      } else break;
    }
    return cur;
  }

  function cloneCleanGraphic(node) {
    if (!node || typeof node.cloneNode !== 'function') return null;
    const tag = String(node.tagName || '').toLowerCase();
    const hasContent = tag === 'img'
      ? Boolean(node.getAttribute?.('src'))
      : ((node.children?.length || 0) > 0 || Boolean(String(node.textContent || '').trim()));
    if (!hasContent) return null;
    const copy = node.cloneNode(true);
    copy.setAttribute?.('aria-hidden', 'true');
    copy.removeAttribute?.('title');
    copy.removeAttribute?.('data-tooltip-id');
    copy.querySelector?.('title')?.remove?.();
    return copy;
  }

  function sanitizeNativeRowClasses(className, stripDeepIndent = false) {
    if (!className || typeof className !== 'string') return '';
    return className
      .split(/\s+/)
      .filter(token => token &&
        token !== 'bg-secondary' &&
        token !== 'text-foreground' &&
        !token.startsWith('data-[highlighted]:') &&
        !token.startsWith('data-[popup-open]:') &&
        !token.startsWith('data-[selected]:') &&
        (!stripDeepIndent || !/^pl-(?:[5-9]|1\d)$/.test(token)))
      .join(' ');
  }

  function inspectRowLead(row) {
    const lead = unwrapLeftContainer(row)?.children?.[0];
    if (!lead) return null;
    const tag = String(lead.tagName || '').toLowerCase();
    const hasDataIcon = lead.getAttribute?.('data-icon') !== undefined && lead.getAttribute?.('data-icon') !== null;
    return { lead, tag, hasDataIcon };
  }

  function findLeadingIconSlot(referenceEl, popup) {
    const pick = row => {
      const info = inspectRowLead(row);
      return info && (info.tag === 'svg' || info.tag === 'img' || info.hasDataIcon || String(info.lead.textContent || '').trim() === '') ? info : null;
    };
    const direct = pick(referenceEl);
    if (direct) return direct;
    for (const sib of referenceEl?.parentElement?.children || popup?.querySelectorAll?.('[role="menuitem"], [role="menuitemradio"], button') || []) {
      if (sib === referenceEl || sib.classList?.contains?.('agentsfullai-mod-model-row')) continue;
      const hit = pick(sib);
      if (hit) return hit;
    }
    return null;
  }

  const MOD_INFO_TOOLTIP = 'Ủy quyền suy luận (Bộ Não) qua tài khoản ghim trên Web Local, giữ Model Native làm Chân Tay thực thi mà không cần đính kèm file.';

  const createInfoIcon = () => createSvgIcon(
    12, 12, '0 0 24 24', 'M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
    'agentsfullai-mod-info-icon h-3 w-3 flex-none',
    { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
  );

  function findNativePillInfo(popup) {
    for (const node of popup?.querySelectorAll?.('div, span') || []) {
      if (node.classList?.contains?.('agentsfullai-mod-badge')) continue;
      if (node.classList?.contains?.('rounded-full') && /^New\b/i.test(String(node.textContent || '').trim())) {
        const cls = String(node.className || '');
        const nativeIcon = Array.from(node.children || []).find(
          c => c.tagName?.toLowerCase?.() === 'svg' || isSymbolIcon(c) || c.classList?.contains?.('h-3')
        );
        return { className: /\bgap-/.test(cls) ? cls : (cls + ' gap-1').trim(), icon: cloneCleanGraphic(nativeIcon) };
      }
    }
    return { className: 'bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5 text-xs', icon: null };
  }

  const findRowTitleEl = row => Array.from(unwrapLeftContainer(row)?.children || [])
    .find(c => !isGraphicSlot(c) && !c.classList?.contains?.('rounded-full') && String(c.textContent || '').trim());

  function findNativeLabelClass(referenceEl) {
    const cls = String(findRowTitleEl(referenceEl)?.className || '').replace(/\bopacity-\d+\b/g, '').trim();
    return cls || 'truncate text-xs text-left';
  }

  /**
   * Build the `Orchestrator <Model> <Effort> [Mod (i)] >` row injected inside Antigravity IDE's native Select Model dropdown.
   * Mirrors native Select Model row classes, renders the official AgentsFullAI logo in the icon column,
   * and matches `New (i)` pill + `>` submenu styling directly from the live DOM.
   * @param {boolean} checked Whether Orchestrator [Mod] is currently enabled.
   * @param {HTMLElement|null} referenceEl Native model row used to mirror layout & icon-slot alignment.
   * @param {(event: MouseEvent) => void} onSelect Click handler activating Orchestrator [Mod].
   * @param {HTMLElement|null} [popup] Native Select Model panel container for pill/sibling inspection.
   * @param {string} [subtitleText] Active `<Model> <Effort>` label mirrored from Web Local.
   * @returns {HTMLButtonElement}
   */
  function modModelRow(checked, referenceEl, onSelect, popup = null, subtitleText = '') {
    const isMenuRow = Boolean(referenceEl && referenceEl !== popup && String(referenceEl.getAttribute?.('role') || '').startsWith('menuitem'));
    const iconSlotInfo = findLeadingIconSlot(isMenuRow ? referenceEl : null, popup);
    const showLogoSlot = Boolean(iconSlotInfo || popup?.matches?.('[data-testid="model-selector-panel"]'));
    const clonedRowCls = isMenuRow ? sanitizeNativeRowClasses(referenceEl.className, showLogoSlot) : '';
    const hoverCls = 'text-secondary-foreground hover:bg-secondary hover:text-foreground focus:bg-secondary focus:text-foreground';
    const row = el('button', 'agentsfullai-mod-model-row ' + (clonedRowCls
      ? clonedRowCls + ' ' + hoverCls
      : 'group w-full px-2 py-1 text-left text-[13px] outline-none select-none flex items-center justify-between gap-1.5 rounded-md cursor-pointer ' + hoverCls));
    row.type = 'button';
    for (const [k, v] of [['role', 'menuitemradio'], ['aria-checked', String(Boolean(checked))], ['aria-haspopup', 'menu'], ['aria-expanded', 'false'], ['aria-label', 'Orchestrator Mod']]) {
      row.setAttribute(k, v);
    }

    const refContainer = isMenuRow ? unwrapLeftContainer(referenceEl) : null;
    const main = el('span', 'agentsfullai-mod-model-row-main ' + ((refContainer && refContainer !== referenceEl && refContainer.className) || 'flex items-center gap-1.5 min-w-0 flex-1 truncate'));

    if (showLogoSlot) {
      const lead = iconSlotInfo?.lead;
      const sizeTokens = String(lead?.className || '').split(/\s+/).filter(t => /^(?:w-|h-|size-|shrink-0|mr-|ml-)/.test(t)).join(' ');
      const hasWidthToken = /\b(?:w-|size-)\S+/.test(sizeTokens);
      const slot = el('span', 'agentsfullai-mod-icon-slot inline-flex shrink-0 items-center justify-center ' + (hasWidthToken ? sizeTokens : (sizeTokens ? sizeTokens + ' w-4 h-4' : 'w-4 h-4')));
      slot.setAttribute('aria-hidden', 'true');
      slot.setAttribute('data-icon', '');
      if (!hasWidthToken) {
        const rectW = typeof lead?.getBoundingClientRect === 'function' ? lead.getBoundingClientRect().width : 0;
        const attrW = parseFloat(lead?.getAttribute?.('width'));
        const px = (rectW >= 8 && rectW <= 32) ? Math.round(rectW) : ((attrW >= 8 && attrW <= 32) ? attrW : 16);
        slot.style.width = slot.style.height = px + 'px';
      }
      slot.appendChild(createRouterLogoIcon());
      main.appendChild(slot);
    }

    const pillInfo = findNativePillInfo(popup || referenceEl?.parentElement);
    const badge = el('span', 'agentsfullai-mod-badge ' + pillInfo.className);
    const infoIcon = pillInfo.icon || createInfoIcon();
    infoIcon.classList?.add?.('agentsfullai-mod-info-icon');
    badge.append(el('span', 'agentsfullai-mod-badge-text', 'Mod'), infoIcon);
    badge.addEventListener('mouseenter', () => showTooltip(badge, MOD_INFO_TOOLTIP, '220px'));
    badge.addEventListener('mouseleave', () => hideTooltip());

    main.append(
      el('span', 'agentsfullai-mod-row-title shrink-0 ' + findNativeLabelClass(isMenuRow ? referenceEl : null), 'Orchestrator'),
      el('span', 'agentsfullai-mod-row-sub truncate opacity-70 text-xs', subtitleText || 'Router'),
      badge
    );
    row.append(main, createCheckIcon(), createSubmenuArrow());
    row.addEventListener('click', onSelect);
    return row;
  }

  const PROVIDER_ROW_RE = { gemini: /^Gemini\b/i, claude: /^Claude\b/i, openai: /^(?:GPT|OpenAI)\b/i };
  const OPENAI_LOGO_PATH = 'M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365 2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z';

  function createProviderIcon(provider, popup) {
    const slot = el('span', 'inline-flex w-4 h-4 shrink-0 items-center justify-center');
    slot.setAttribute('aria-hidden', 'true');
    slot.setAttribute('data-icon', '');
    const pattern = PROVIDER_ROW_RE[provider];
    if (popup && pattern) {
      for (const row of popup.querySelectorAll?.('[role="menuitem"], [role="menuitemradio"], [role="option"], button') || []) {
        if (row.classList?.contains?.('agentsfullai-mod-model-row') || !pattern.test(String(row.textContent || '').trim())) continue;
        const info = inspectRowLead(row);
        const graphic = info && ((info.tag === 'svg' || info.tag === 'img')
          ? info.lead
          : (info.lead.querySelector?.('svg, img') || (info.hasDataIcon ? info.lead.firstElementChild : null)));
        const cloned = cloneCleanGraphic(graphic);
        if (cloned) { slot.appendChild(cloned); return slot; }
      }
    }
    if (provider === 'openai') {
      slot.appendChild(createSvgIcon(14, 14, '0 0 24 24', OPENAI_LOGO_PATH, 'w-3.5 h-3.5 shrink-0'));
    }
    return slot;
  }

  function createModSubmenuPanel(ariaLabel, minWidth = 176, onEnterPanel, onLeavePanel) {
    const panel = el('div', 'agentsfullai-instruction-menu agentsfullai-mod-submenu bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring p-1 flex flex-col gap-px scrollbar-none');
    panel.setAttribute('data-min-width', String(minWidth));
    panel.setAttribute('data-max-width', '280');
    panel.style.minWidth = minWidth + 'px';
    panel.style.maxWidth = '280px';
    panel.setAttribute('role', 'menu');
    panel.setAttribute('aria-label', ariaLabel);
    const stop = e => e.stopPropagation();
    panel.addEventListener('pointerdown', stop);
    panel.addEventListener('mousedown', stop);
    if (onEnterPanel) panel.addEventListener('mouseenter', onEnterPanel);
    if (onLeavePanel) panel.addEventListener('mouseleave', onLeavePanel);
    return panel;
  }

  function createModSubmenuRow({ label, sub = '', icon = null, checked = false, hasSubmenu = false, disabled = false, title = '', attr, onHover, onClick }) {
    const btn = el('button', 'w-full px-2 py-1 text-left text-[13px] outline-none select-none flex items-center justify-between gap-1.5 rounded-md cursor-pointer text-secondary-foreground hover:text-foreground focus:text-foreground');
    btn.type = 'button';
    btn.setAttribute('role', hasSubmenu ? 'menuitem' : 'menuitemradio');
    btn.setAttribute('aria-checked', String(Boolean(checked)));
    if (hasSubmenu) {
      btn.setAttribute('aria-haspopup', 'menu');
      btn.setAttribute('aria-expanded', 'false');
    }
    if (disabled) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
    }
    if (title) btn.title = title;
    if (attr) btn.setAttribute(attr[0], attr[1]);
    const left = el('span', 'flex items-center gap-1.5 min-w-0 flex-1 truncate');
    if (icon) left.appendChild(icon);
    left.appendChild(el('span', 'truncate text-xs text-left', label));
    if (sub) left.appendChild(el('span', 'shrink-0 opacity-70 text-xs', sub));
    btn.append(left, createCheckIcon());
    if (hasSubmenu) btn.appendChild(createSubmenuArrow());
    if (typeof onHover === 'function') btn.addEventListener('mouseenter', e => onHover(btn, e));
    if (typeof onClick === 'function') {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        onClick(btn, e);
      });
    }
    return btn;
  }

  /**
   * Build Level 1 submenu with segmented provider tabs (`Gemini | GPT | Claude`) and in-place Model list.
   * Keeps the floating hierarchy to 2 levels max (Models -> Effort) with zero account switching inside IDE.
   * @param {object} config
   * @returns {HTMLDivElement}
   */
  function modRouterMenu({ available, providers, initialProvider, popup, renderTabData, onSwitchTab, onSelectModel, onHoverModel, onHoverNonModel, onEnterPanel, onLeavePanel }) {
    const panel = createModSubmenuPanel('Model Router', 236, onEnterPanel, onLeavePanel);
    if (!available) {
      panel.appendChild(el('div', 'px-2 py-1.5 text-xs text-muted-foreground select-none', 'Chưa kết nối Web Local (:8787)'));
      return panel;
    }
    const tabsWrap = el('div', 'agentsfullai-mod-tabs');
    tabsWrap.setAttribute('role', 'tablist');
    const hintWrap = el('div', 'agentsfullai-mod-pin-hint text-muted-foreground');
    const listWrap = el('div', 'agentsfullai-mod-list scrollbar-none');
    const tabButtons = new Map();
    let currentProv = null;

    const activateTab = provId => {
      if (currentProv === provId && listWrap.children.length > 0) return;
      currentProv = provId;
      for (const [id, tabBtn] of tabButtons) {
        tabBtn.setAttribute('aria-selected', String(id === provId));
      }
      onSwitchTab?.(provId);
      while (hintWrap.children.length) hintWrap.children[0].remove();
      while (listWrap.children.length) listWrap.children[0].remove();
      const data = renderTabData(provId);
      if (data.pinLabel) {
        hintWrap.append(el('span', 'truncate', data.pinLabel), el('span', 'shrink-0 font-mono', data.pinMode));
      } else {
        hintWrap.appendChild(el('span', 'truncate', 'Chưa ghim Acc trên Web Local'));
      }
      for (const model of data.models || []) {
        const isAuto = String(model.id || '').toLowerCase() === 'auto';
        const isDisabled = Boolean(model.disabled);
        const isSaved = String(data.activeModelId || 'auto').toLowerCase() === String(model.id).toLowerCase();
        const isChecked = Boolean(!isDisabled && data.isActiveProvider && isSaved);
        const hasEffort = Boolean(!isAuto && !isDisabled && (model.hasEffort ?? model.supports_reasoning !== false));
        const sub = isDisabled
          ? String(model.subLabel || '')
          : (isAuto ? 'Mặc định' : (hasEffort ? (isSaved ? data.activeEffortLabel : model.defaultEffortLabel) : ''));
        listWrap.appendChild(createModSubmenuRow({
          label: isAuto ? 'Auto' : (model.name || model.id),
          sub,
          checked: isChecked,
          hasSubmenu: hasEffort,
          disabled: isDisabled,
          attr: ['data-afai-model-id', model.id],
          onHover: isDisabled ? () => onHoverNonModel() : (row => (hasEffort ? onHoverModel(provId, model, row) : onHoverNonModel())),
          onClick: isDisabled ? undefined : (() => onSelectModel(provId, model))
        }));
      }
      if (panel.isConnected) {
        const margin = 6;
        const vh = globalThis.innerHeight || 800;
        panel.style.maxHeight = Math.max(120, vh - margin * 2) + 'px';
        const h = Math.ceil(panel.getBoundingClientRect().height);
        const curTop = parseFloat(panel.style.top) || margin;
        if (curTop + h > vh - margin) {
          panel.style.top = Math.max(margin, vh - h - margin) + 'px';
        }
      }
    };

    for (const entry of providers) {
      const tabBtn = el('button', 'cursor-pointer select-none outline-none' + (entry.hasPin ? '' : ' opacity-60'));
      tabBtn.type = 'button';
      tabBtn.setAttribute('role', 'tab');
      tabBtn.setAttribute('data-afai-tab-provider', entry.id);
      tabBtn.setAttribute('aria-selected', 'false');
      tabBtn.append(createProviderIcon(entry.id, popup), el('span', 'truncate text-xs', entry.label));
      tabBtn.addEventListener('mouseenter', () => activateTab(entry.id));
      tabBtn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        activateTab(entry.id);
      });
      tabButtons.set(entry.id, tabBtn);
      tabsWrap.appendChild(tabBtn);
    }

    panel.append(tabsWrap, hintWrap, listWrap);
    activateTab(initialProvider || providers[0]?.id || 'gemini');
    return panel;
  }

  /**
   * Build Level 2 submenu (Reasoning Effort steps for one model).
   * @param {object} config
   * @returns {HTMLDivElement}
   */
  function modEffortMenu({ model, steps, activeStep, isActiveModel, onSelectStep, onEnterPanel, onLeavePanel }) {
    const panel = createModSubmenuPanel('Mức suy luận', 136, onEnterPanel, onLeavePanel);
    const listWrap = el('div', 'agentsfullai-mod-list scrollbar-none');
    for (const entry of steps) {
      listWrap.appendChild(createModSubmenuRow({
        label: entry.label,
        checked: Boolean(isActiveModel && activeStep === entry.step),
        attr: ['data-afai-effort-step', String(entry.step)],
        onClick: () => onSelectStep(model, entry.step)
      }));
    }
    panel.appendChild(listWrap);
    return panel;
  }

  /**
   * Align the Mod row's title text to match the exact rendered X-coordinate of its native anchor row's title.
   * No-op when elements are unmeasured or already aligned within 0.5px.
   * @param {HTMLElement|null} modRow
   * @param {HTMLElement|null} anchorRow
   */
  function alignModRowTitle(modRow, anchorRow) {
    if (!modRow?.isConnected || !anchorRow?.isConnected || anchorRow === modRow) return;
    const modTitle = modRow.querySelector?.('.agentsfullai-mod-row-title');
    if (!modTitle || typeof modTitle.getBoundingClientRect !== 'function') return;
    const anchorTitle = findRowTitleEl(anchorRow);
    if (!anchorTitle || typeof anchorTitle.getBoundingClientRect !== 'function') return;
    const anchorLeft = anchorTitle.getBoundingClientRect().left;
    const modLeft = modTitle.getBoundingClientRect().left;
    const delta = anchorLeft - modLeft;
    if (!Number.isFinite(delta) || Math.abs(delta) < 0.5 || Math.abs(delta) > 48) return;
    const slot = modRow.querySelector?.('.agentsfullai-mod-icon-slot');
    if (slot && typeof slot.getBoundingClientRect === 'function') {
      const nextWidth = Math.max(14, slot.getBoundingClientRect().width + delta);
      slot.style.width = nextWidth + 'px';
      slot.style.minWidth = nextWidth + 'px';
    } else if (delta > 0) {
      modTitle.style.marginLeft = delta + 'px';
    }
  }

  return { style, trigger, contextTrigger, menu: createMenu, position, positionSubmenu, hideTooltip, setTooltip, modTriggerLabel, modModelRow, alignModRowTitle, modRouterMenu, modEffortMenu };
}
module.exports = { createComposerView };
