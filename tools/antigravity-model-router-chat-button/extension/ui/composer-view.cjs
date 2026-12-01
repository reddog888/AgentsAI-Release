/**
 * Build DOM only. Serialized into the renderer; keep independent of host closures.
 * @param {string} cssText Styles loaded once per extension activation.
 * @returns {{style: HTMLStyleElement, trigger: Function, menu: Function, position: Function, positionSubmenu: Function}}
 */
function createComposerView(cssText) {
  const style = document.createElement('style');
  style.textContent = cssText;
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
    tooltipWrap = doc.createElement('div');
    tooltipWrap.className = 'agentsfullai-tooltip-wrapper pointer-events-none';
    tooltipWrap.setAttribute('role', 'presentation');
    tooltipWrap.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;display:none;left:0;top:0;';

    tooltipBox = doc.createElement('div');
    tooltipBox.className = 'compact-tooltip surface-glass bg-card text-secondary-foreground border border-border rounded-md px-2 py-1 text-xs leading-[1.4] select-none max-w-[320px] break-words [overflow-wrap:anywhere] pointer-events-none shadow-md';
    tooltipBox.setAttribute('role', 'tooltip');

    const inner = doc.createElement('div');
    inner.className = 'text-xs';

    tooltipSpan = doc.createElement('span');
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

  function showTooltip(target, text) {
    if (!text || !target?.isConnected) {
      hideTooltip();
      return;
    }
    const wrap = ensureTooltip();
    if (!wrap) return;

    tooltipSpan.textContent = text;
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

  /**
   * @param {HTMLElement} native Native model selector.
   * @param {string} title Tooltip.
   * @param {string} className Button class name.
   * @param {string} ariaLabel Accessibility label.
   * @param {boolean} [fontMono=false] Whether to use monospace font on label.
   * @returns {{button: HTMLButtonElement, label: HTMLSpanElement}}
   */
  function createTrigger(native, title, className, ariaLabel, fontMono = false) {
    const doc = globalThis.document;
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = className + ' flex min-w-0 max-w-full cursor-pointer items-center h-7 gap-1 rounded-lg pr-1 pl-2 text-xs outline-none hover:bg-secondary';
    inheritNativeFont(button, native);
    button.title = title;
    button.setAttribute('aria-label', ariaLabel);
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('data-tooltip', title);

    function onEnter() {
      if (button.getAttribute('aria-expanded') === 'true') return;
      const text = button.getAttribute('data-tooltip') || button.title;
      if (text) {
        button.setAttribute('data-tooltip-open', '1');
        if (typeof button.removeAttribute === 'function') button.removeAttribute('title');
        else button.title = '';
        showTooltip(button, text);
      }
    }

    function onLeave() {
      button.removeAttribute?.('data-tooltip-open');
      hideTooltip();
      const text = button.getAttribute('data-tooltip');
      if (text) button.title = text;
    }

    button.addEventListener('mouseenter', onEnter);
    button.addEventListener('mouseleave', onLeave);
    button.addEventListener('focus', onEnter);
    button.addEventListener('blur', onLeave);
    button.addEventListener('click', onLeave);

    const label = doc.createElement('span');
    label.className = 'min-w-0 select-none overflow-hidden text-ellipsis whitespace-nowrap text-xs text-secondary-foreground' + (fontMono ? ' font-mono' : '');
    const arrow = doc.createElement('span');
    arrow.className = 'flex shrink-0 items-center text-secondary-foreground';
    const nativeArrow = Array.from(native.querySelectorAll('svg')).at(-1) ||
      Array.from(native.children).findLast?.(child => child.classList?.contains?.('shrink-0'));
    if (nativeArrow) arrow.appendChild(nativeArrow.cloneNode(true));
    arrow.setAttribute('aria-hidden', 'true');
    button.append(label, arrow);
    arrow.style.transform = 'none';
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
    const arrow = globalThis.document.createElement('span');
    arrow.className = 'agentsfullai-submenu-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.appendChild(createSvgIcon(
      14,
      14,
      '0 -960 960 960',
      'M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z'
    ));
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
    const doc = globalThis.document;
    const menu = doc.createElement('div');
    menu.className = 'agentsfullai-instruction-menu bg-card text-foreground rounded-lg border border-border shadow-md outline-none no-focus-ring min-w-64 max-w-80 !w-max p-1 flex flex-col gap-px scrollbar-none';
    inheritNativeFont(menu, button);
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', title || 'Quy tắc AI');
    if (title) {
      const header = doc.createElement('div');
      header.className = 'text-xs px-2 pb-1 text-muted-foreground font-medium select-none';
      header.textContent = title;
      menu.appendChild(header);
    }
    const items = [];
    const branches = new Map();
    for (const entry of documents) {
      const item = doc.createElement('button');
      item.type = 'button';
      // Selection is styled by aria-checked in CSS, including cached menu reuse.
      item.className = 'w-full px-2 py-1 text-left text-[13px] outline-none select-none flex items-center justify-between gap-1.5 rounded-md cursor-pointer text-secondary-foreground hover:text-foreground focus:text-foreground';
      item.setAttribute('role', entry.selectable === false ? 'menuitem' : 'menuitemradio');
      if (entry.title) item.title = entry.title;
      const label = doc.createElement('span');
      label.className = 'min-w-0 flex-1 truncate text-xs text-left';
      label.textContent = entry.label;
      item.append(label);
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
    const margin = 4;
    const gap = 4;
    const rect = item.getBoundingClientRect();
    const viewportWidth = Math.max(0, globalThis.innerWidth - margin * 2);
    menu.style.minWidth = Math.min(160, viewportWidth) + 'px';
    menu.style.maxWidth = viewportWidth + 'px';
    menu.style.maxHeight = '';
    menu.style.maxHeight = Math.min(menu.getBoundingClientRect().height, Math.max(0, globalThis.innerHeight - margin * 2)) + 'px';
    const size = menu.getBoundingClientRect();
    const right = globalThis.innerWidth - rect.right - gap - margin;
    const left = rect.left - gap - margin;
    const placeRight = right >= size.width || (left < size.width && right >= left);
    const x = placeRight ? rect.right + gap : rect.left - gap - size.width;
    menu.style.left = Math.max(margin, Math.min(x, globalThis.innerWidth - size.width - margin)) + 'px';
    menu.style.top = Math.max(margin, Math.min(rect.top, globalThis.innerHeight - size.height - margin)) + 'px';
    menu.setAttribute('data-placement', placeRight ? 'right' : 'left');
  }

  return { style, trigger, contextTrigger, menu: createMenu, position, positionSubmenu, hideTooltip, setTooltip };
}
module.exports = { createComposerView };
