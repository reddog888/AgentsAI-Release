/**
 * Offline regression checks for menu reuse, mutation filtering and cleanup.
 * Run: node tools/antigravity-model-router-chat-button/checks/renderer-performance.cjs
 * This mock never connects to IDE/CDP or sends an AI prompt.
 */
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createRendererExpression } = require('../extension/host/renderer-payload.cjs');
const { DOCUMENTS } = require('../extension/instruction-controller.cjs');
let created = 0, scans = 0, observer;
const timers = new Map(), frames = new Map(), listeners = new Map(), windowListeners = new Map();
const bindings = [];
let nextId = 1;
let anchorTop = 200;

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.nodeType = 1;
    this.children = [];
    this.attrs = {};
    this.events = {};
    this.style = {};
    this.className = '';
    this.text = '';
  }
  appendChild(node) { node.remove(); node.parent = this; this.children.push(node); return node; }
  insertBefore(node, ref) {
    node.remove();
    node.parent = this;
    const idx = this.children.indexOf(ref);
    if (idx >= 0) this.children.splice(idx, 0, node);
    else this.children.push(node);
    return node;
  }
  append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this);
    this.parent = undefined;
  }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  get isConnected() { return this === head || this === body || Boolean(this.parent?.isConnected); }
  get parentElement() { return this.parent; }
  get firstElementChild() { return this.children[0]; }
  get textContent() { return this.text + this.children.map(child => child.textContent).join(''); }
  set textContent(value) { this.text = value; }
  setAttribute(name, value) { this.attrs[name] = value; }
  getAttribute(name) { return this.attrs[name]; }
  removeAttribute(name) { delete this.attrs[name]; }
  get classList() {
    return {
      contains: name => this.className.split(' ').includes(name),
      add: name => { this.className += ' ' + name; }
    };
  }
  matches(selectors) {
    return selectors.split(',').some(selector => {
      selector = selector.trim();
      if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
      if (selector === 'div.justify-between') return this.tagName === 'div' && this.classList.contains('justify-between');
      const attribute = selector.match(/^([\w-]+)?\[([\w-]+)(\^?=)"([^"]+)"\]$/);
      if (attribute) {
        const [, tag, name, operator, value] = attribute;
        return (!tag || this.tagName === tag) && (operator === '^='
          ? this.attrs[name]?.startsWith(value) : this.attrs[name] === value);
      }
      return this.tagName === selector;
    });
  }
  querySelectorAll(selector) {
    const result = [];
    for (const child of this.children) {
      if (child.matches(selector)) result.push(child);
      result.push(...child.querySelectorAll(selector));
    }
    return result;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0]; }
  closest(selector) {
    for (let node = this; node; node = node.parent) if (node.matches(selector)) return node;
    return undefined;
  }
  cloneNode(deep = false) {
    const copy = new Element(this.tagName);
    copy.className = this.className;
    copy.text = this.text;
    copy.attrs = { ...this.attrs };
    if (deep) {
      for (const child of this.children) copy.appendChild(child.cloneNode(true));
    }
    return copy;
  }
  addEventListener(name, listener) { this.events[name] = listener; }
  focus() { document.activeElement = this; }
  getBoundingClientRect() {
    const naturalHeight = this.attrs.role === 'menu' ? this.children.length * 28 + 8 : 28;
    return {
      left: 40, right: 296, top: anchorTop, bottom: anchorTop + 28, width: 256,
      height: Math.min(naturalHeight, parseFloat(this.style.maxHeight) || Infinity)
    };
  }
}
const head = new Element('head'), body = new Element('body');
const root = new Element('div');
root.setAttribute('id', 'antigravity.agentSidePanelInputBox');
const footer = new Element('div'); footer.className = 'justify-between';
const toolbar = new Element('div'); toolbar.className = 'flex-1';
const send = new Element('button'); send.setAttribute('data-tooltip-id', 'input-send-button-send-tooltip');
const native = new Element('button'); native.setAttribute('data-testid', 'model-selector-trigger');
const nativeLabel = new Element('span'); nativeLabel.textContent = 'Orchestrator (Neon)';
native.append(nativeLabel, new Element('svg'));
toolbar.append(native); footer.append(toolbar, send); root.append(footer); body.append(root);
const document = {
  head, body,
  createElement(tag) { created++; return new Element(tag); },
  querySelectorAll(selector) { scans++; return body.querySelectorAll(selector); },
  addEventListener(name, listener) { listeners.set(name, listener); },
  removeEventListener(name) { listeners.delete(name); }
};
const sandbox = {
  document, vscodeWindowId: 1, innerWidth: 1000, innerHeight: 800,
  getComputedStyle: () => ({ fontFamily: 'Segoe UI', fontSize: '12px', fontWeight: '400', lineHeight: '16px', letterSpacing: 'normal' }),
  MutationObserver: class { constructor(callback) { observer = callback; } observe() { } disconnect() { } },
  setTimeout(callback) { const id = nextId++; timers.set(id, callback); return id; },
  clearTimeout(id) { timers.delete(id); },
  requestAnimationFrame(callback) { const id = nextId++; frames.set(id, callback); return id; },
  cancelAnimationFrame(id) { frames.delete(id); },
  addEventListener(name, listener) { windowListeners.set(name, listener); },
  removeEventListener(name) { windowListeners.delete(name); },
  attach(payload) { bindings.push(JSON.parse(payload)); }
};
const context = vm.createContext(sandbox);
const options = {
  windowId: 1, owner: 'offline', binding: 'attach',
  documents: DOCUMENTS.map(({ id, label, children, selectable }) => ({ id, label, children, selectable }))
};
assert.equal(vm.runInContext(createRendererExpression(options), context).buttons, 1);
// Base/hover styling also applies to non-selectable groups without aria-checked.
assert.match(head.children[0].textContent, /\.agentsfullai-instruction-menu button\s*\{/);
assert.match(head.children[0].textContent, /\.agentsfullai-instruction-menu button:hover\s*\{/);
const event = { isTrusted: true, preventDefault() { }, stopPropagation() { } };
const trigger = () => toolbar.querySelector('.agentsfullai-model-router-button');
const menu = () => body.children.find(node => node.attrs.role === 'menu');
const submenu = () => body.children.find(node => node.classList.contains('agentsfullai-instruction-submenu'));
const experience = () => menu().children.find(node => node.children[0]?.textContent === 'experience');
const fullstack = () => menu().children.find(node => node.children[0]?.textContent === 'fullstack');

assert.equal(trigger().children[0].textContent, 'AGENTS');
trigger().events.click(event);
const cachedMain = menu();
assert.equal(cachedMain.children.length, 8); // Heading + seven root entries including model-router.
assert.deepEqual(cachedMain.children.slice(1).map(node => node.children[0]?.textContent),
  ['model-router', 'AGENTS', 'SKILL', 'fullstack', 'experience', 'peak-verification', 'Khác']);
assert.equal(cachedMain.children.some(node => node.children[0]?.textContent === 'model-router'), true);
const routerItem = cachedMain.children.find(node => node.children[0]?.textContent === 'model-router');
routerItem.events.click(event);
assert.equal(bindings.length, 1);
assert.equal(bindings[0].documentId, 'model-router');
assert.equal(bindings[0].action, undefined);
context.__agentsfullaiComposerButton.complete(bindings[0].requestId, { status: 'attached' });
bindings.length = 0;
trigger().events.click(event);
experience().events.mouseenter(event);
const cachedSubmenu = submenu();
assert.deepEqual(cachedSubmenu.children.map(node => node.children[0].textContent),
  ['coding', 'design', 'general']);
assert.equal(bindings.length, 0);
trigger().events.click(event);
const warmCreated = created;
for (let i = 0; i < 50; i++) {
  trigger().events.click(event);
  assert.equal(menu(), cachedMain);
  experience().events.mouseenter(event);
  assert.equal(submenu(), cachedSubmenu);
  trigger().events.click(event);
}
assert.equal(created, warmCreated);
assert.equal(listeners.size, 0);
assert.equal(windowListeners.size, 0);
console.log('PASS: 50 warm open/hover/close cycles allocate 0 new menu DOM nodes');

trigger().events.click(event);
fullstack().events.mouseenter(event);
const fullstackSubmenu = submenu();
assert.deepEqual(fullstackSubmenu.children.map(node => node.children[0].textContent), ['frontend', 'backend']);
const fullstackWarm = created;
trigger().events.click(event);
for (let i = 0; i < 50; i++) {
  trigger().events.click(event);
  fullstack().events.mouseenter(event);
  assert.equal(submenu(), fullstackSubmenu);
  trigger().events.click(event);
}
assert.equal(created, fullstackWarm);
trigger().events.click(event);
fullstack().events.mouseenter(event);
submenu().children[0].events.click(event);
assert.equal(bindings.at(-1).documentId, 'frontend');
context.__agentsfullaiComposerButton.complete(bindings.at(-1).requestId,
  { status: 'attached', id: 'frontend', label: 'frontend', source: 'core' });
assert.equal(trigger().children[0].textContent, 'frontend');
trigger().events.click(event);
fullstack().events.click(event);
assert.equal(bindings.at(-1).documentId, 'fullstack');
context.__agentsfullaiComposerButton.complete(bindings.at(-1).requestId,
  { status: 'attached', id: 'fullstack', label: 'fullstack', source: 'core' });
assert.equal(trigger().children[0].textContent, 'fullstack');
bindings.length = 0;
trigger().events.click(event);
experience().events.mouseenter(event);
trigger().events.click(event);
const afterFullstackCreated = created;
console.log('PASS: fullstack parent and submenu (frontend, backend) warm reuse and attachment verified');

sandbox.innerHeight = 72;
anchorTop = 20;
trigger().events.click(event);
experience().events.mouseenter(event);
const constrainedHeight = parseFloat(submenu().style.maxHeight);
trigger().events.click(event);
sandbox.innerHeight = 800;
anchorTop = 200;
trigger().events.click(event);
experience().events.mouseenter(event);
assert.ok(parseFloat(submenu().style.maxHeight) > constrainedHeight);
trigger().events.click(event);
assert.equal(created, afterFullstackCreated);
console.log('PASS: reused submenu expands again after the viewport grows');

const scanBaseline = scans;
const output = new Element('p');
for (let i = 0; i < 1000; i++) observer([{ target: output, addedNodes: [{ nodeType: 3 }] }]);
assert.equal(frames.size, 0);
assert.equal(scans, scanBaseline);
observer([{ target: trigger().children[0], addedNodes: [{ nodeType: 3 }] }]);
assert.equal(frames.size, 0);
console.log('PASS: 1000 streamed text mutations and own-label updates schedule 0 composer scans');

trigger().events.click(event);
experience().events.mouseenter(event);
const coding = submenu().children[0];
coding.events.click(event);
assert.equal(bindings.length, 1);
assert.equal(bindings[0].documentId, 'coding');
context.__agentsfullaiComposerButton.complete(bindings[0].requestId,
{ status: 'attached', id: 'coding', label: 'coding', source: 'project' });
trigger().events.click(event);
experience().events.mouseenter(event);
assert.equal(submenu().children[0].getAttribute('aria-checked'), 'true');
assert.equal(submenu().children[1].getAttribute('aria-checked'), 'false');
assert.equal(trigger().children[0].textContent, 'coding');
submenu().events.keydown({ ...event, key: 'Escape' });
assert.equal(submenu(), undefined);
trigger().events.click(event);

const oldTrigger = trigger();
trigger().events.click(event);
const other = menu().children.at(-1);
assert.equal(other.children[0].textContent, 'Khác');
assert.equal(other.getAttribute('role'), 'menuitem');
assert.equal(other.getAttribute('aria-checked'), undefined);
const beforeGroupClick = bindings.length;
other.events.click(event);
assert.equal(bindings.length, beforeGroupClick);
assert.equal(menu(), cachedMain);
other.events.mouseenter(event);
const otherSubmenu = submenu();
const otherDocs = ['ai-standards', 'docker', 'seo', 'ui-generator', 'recover-chat-history'];
assert.deepEqual(otherSubmenu.children.map(node => node.children[0].textContent), otherDocs);
assert.equal(bindings.length, beforeGroupClick);
other.focus(); menu().events.keydown({ ...event, key: 'ArrowRight' });
assert.equal(document.activeElement, otherSubmenu.children[0]);
submenu().events.keydown({ ...event, key: 'ArrowLeft' });
assert.equal(document.activeElement, other);
for (const id of otherDocs) {
  other.events.mouseenter(event);
  const item = submenu().children.find(node => node.children[0].textContent === id);
  item.events.click(event);
  const request = bindings.at(-1);
  assert.equal(request.documentId, id);
  context.__agentsfullaiComposerButton.complete(request.requestId,
  { status: 'attached', id, label: id, source: 'project' });
  trigger().events.click(event);
  assert.equal(other.getAttribute('aria-checked'), undefined);
}
other.events.mouseenter(event);
const otherWarm = created;
trigger().events.click(event);
  for (let i = 0; i < 50; i++) {
  trigger().events.click(event); other.events.mouseenter(event);
  assert.equal(submenu(), otherSubmenu);
  trigger().events.click(event);
}
assert.equal(created, otherWarm);
// Alternating hover across all three submenus (fullstack -> experience -> Khác) allocates 0 new DOM nodes.
trigger().events.click(event);
const crossSubmenuWarm = created;
for (let i = 0; i < 50; i++) {
  fullstack().events.mouseenter(event);
  assert.equal(submenu(), fullstackSubmenu);
  experience().events.mouseenter(event);
  assert.equal(submenu(), cachedSubmenu);
  other.events.mouseenter(event);
  assert.equal(submenu(), otherSubmenu);
}
assert.equal(created, crossSubmenuWarm);
trigger().events.click(event);
console.log('PASS: Khác last, non-selectable parent, five exact children, keyboard and zero-allocation cross-submenu reuse');
oldTrigger.remove();
observer([{ target: toolbar, addedNodes: [] }]);
observer([{ target: toolbar, addedNodes: [] }]);
assert.equal(frames.size, 1);
const [frameId, reconcile] = frames.entries().next().value;
frames.delete(frameId); reconcile();
assert.notEqual(trigger(), oldTrigger);
assert.equal(toolbar.querySelectorAll('.agentsfullai-model-router-button').length, 1);
assert.equal(toolbar.querySelectorAll('.agentsfullai-context-button').length, 1);

const tooltipWrap = () => body.children.find(node => node.classList?.contains?.('agentsfullai-tooltip-wrapper'));
const newTrigger = trigger();
newTrigger.events.mouseenter(event);
const initialTooltip = tooltipWrap();
assert.ok(initialTooltip, 'Tooltip element must exist on hover');
assert.equal(initialTooltip.style.display, 'block');
newTrigger.events.mouseleave(event);
assert.equal(initialTooltip.style.display, 'none');

const warmTooltipCreated = created;
for (let i = 0; i < 50; i++) {
  newTrigger.events.mouseenter(event);
  assert.equal(tooltipWrap(), initialTooltip);
  assert.equal(initialTooltip.style.display, 'block');
  newTrigger.events.mouseleave(event);
  assert.equal(initialTooltip.style.display, 'none');
}
assert.equal(created, warmTooltipCreated);
console.log('PASS: 50 warm tooltip hover/leave cycles allocate 0 new DOM elements');

// IDE Sidebar containing conversation titles mentioning Model/Gemini/Claude + Settings must NEVER receive Mod injection
const ideSidebar = new Element('div');
ideSidebar.setAttribute('role', 'dialog');
const sidebarThread = new Element('div'); sidebarThread.textContent = 'Select Model Gemini 4 Carbon Claude Opus 5.5 Orchestrator (Router)';
const sidebarSettings = new Element('button'); sidebarSettings.textContent = 'Settings';
ideSidebar.append(sidebarThread, sidebarSettings);
body.appendChild(ideSidebar);
observer([{ target: body, addedNodes: [ideSidebar] }]);
assert.equal(frames.size, 0, 'Sidebar mutations with model keywords must NOT schedule Select Model scans');
assert.equal(ideSidebar.querySelector('.agentsfullai-mod-model-row'), undefined, 'Mod row must NEVER inject into IDE Sidebar');
assert.equal(listeners.has('click'), false, 'Sidebar must NOT bind global Select Model capture listeners');
ideSidebar.remove();

// Select Model dropdown injection for Orchestrator (Router) [Mod]
const modelPopup = new Element('div');
modelPopup.setAttribute('role', 'menu');
modelPopup.setAttribute('data-testid', 'model-selector-panel');
const modelHeading = new Element('div'); modelHeading.textContent = 'Model';
const orchRow = new Element('button'); orchRow.setAttribute('role', 'menuitem'); orchRow.textContent = 'Orchestrator (Neon)';
const geminiRow = new Element('button'); geminiRow.setAttribute('role', 'menuitem'); geminiRow.textContent = 'Gemini 3.8 Flash';
const unavailableRow = new Element('button'); unavailableRow.setAttribute('role', 'menuitem'); unavailableRow.textContent = 'Gemini 4 Carbon Unavailable';
const usageRow = new Element('button'); usageRow.setAttribute('role', 'menuitem'); usageRow.textContent = 'View Usage';
modelPopup.append(modelHeading, orchRow, geminiRow, unavailableRow, usageRow);
body.appendChild(modelPopup);
observer([{ target: body, addedNodes: [modelPopup] }]);
assert.equal(frames.size, 1);
const [modFrameId, modScan] = frames.entries().next().value;
frames.delete(modFrameId); modScan();

const modRow = modelPopup.querySelector('.agentsfullai-mod-model-row');
assert.ok(modRow, 'Orchestrator (Router) [Mod] row must be injected into Select Model popup');
assert.equal(modelPopup.children.indexOf(modRow), modelPopup.children.indexOf(orchRow) + 1,
  'Mod row must appear immediately below Orchestrator (Neon)');
assert.match(modRow.textContent, /Orchestrator/);
assert.match(modRow.textContent, /Router/);
assert.match(modRow.textContent, /Mod/);
assert.equal(listeners.has('click'), true, 'Capture click listener binds while Select Model popup is open');

// Clicking Mod row turns Mod ON, shows non-destructive trigger label without touching React nativeLabel or copying native trim/height classes
nativeLabel.className = 'min-w-0 overflow-hidden bleed-contain [text-box-trim:trim-both] h-2 leading-none';
const beforeModBindings = bindings.length;
modRow.events.click(event);
assert.equal(bindings.length, beforeModBindings + 1);
assert.deepEqual(
  { action: bindings.at(-1).action, enabled: bindings.at(-1).enabled },
  { action: 'set_router_mode', enabled: true }
);
assert.equal(native.getAttribute('data-afai-router-mod'), '1');
assert.equal(nativeLabel.getAttribute('data-afai-native-label'), '1');
assert.equal(nativeLabel.textContent, 'Orchestrator (Neon)', 'React native label node must never be mutated');
const modTriggerText = native.querySelector('.agentsfullai-mod-trigger-text');
assert.ok(native.querySelector('.agentsfullai-mod-trigger-label'));
assert.ok(modTriggerText, 'Mod trigger text span must exist');
assert.doesNotMatch(modTriggerText.className, /bleed-contain|text-box-trim|\bh-2\b|leading-none/,
  'Mod trigger text must never inherit native trim/height utility classes that clip glyphs');
context.__agentsfullaiComposerButton.updateRouterMode(true, 1, 'saved', bindings.at(-1).seq);

// Clicking View Usage or Unavailable must NOT turn Mod off
const clickListener = listeners.get('click');
clickListener({ isTrusted: true, target: usageRow });
clickListener({ isTrusted: true, target: unavailableRow });
assert.equal(native.getAttribute('data-afai-router-mod'), '1');

// Clicking a native item with explicit data-disabled="true" must NOT turn Mod off
const disabledAttrRow = new Element('button'); disabledAttrRow.setAttribute('role', 'menuitem'); disabledAttrRow.setAttribute('data-disabled', 'true'); disabledAttrRow.textContent = 'Gemini Locked';
modelPopup.append(disabledAttrRow);
clickListener({ isTrusted: true, target: disabledAttrRow });
assert.equal(native.getAttribute('data-afai-router-mod'), '1');

// Clicking a real native model row (even with explicit data-disabled="false") + closing popup turns Mod OFF automatically
geminiRow.setAttribute('data-disabled', 'false');
clickListener({ isTrusted: true, target: geminiRow });
modelPopup.remove();
for (const [id, fn] of Array.from(timers.entries())) {
  if (id === 1) continue; // keep lease timer untouched
  timers.delete(id); fn();
}
assert.equal(bindings.at(-1).action, 'set_router_mode');
assert.equal(bindings.at(-1).enabled, false);
assert.equal(native.getAttribute('data-afai-router-mod'), undefined);
assert.equal(nativeLabel.getAttribute('data-afai-native-label'), undefined);
assert.equal(native.querySelector('.agentsfullai-mod-trigger-label'), undefined);
observer([{ target: body, addedNodes: [] }]);
if (frames.size) {
  const [closeFrameId, closeScan] = frames.entries().next().value;
  frames.delete(closeFrameId); closeScan();
}
assert.equal(listeners.has('click'), false, 'Capture click listener detaches once Select Model popup closes');
console.log('PASS: Select Model Orchestrator (Router) [Mod] injection, non-destructive trigger overlay and auto-exit verified');

// Real Antigravity IDE DOM: [data-testid="model-selector-panel"] portaled INSIDE composer with async loading -> effort-group -> portaled Effort submenu click
const idePanel = new Element('div');
idePanel.setAttribute('data-testid', 'model-selector-panel');
const loadingBox = new Element('div');
loadingBox.setAttribute('data-testid', 'model-selector-loading');
idePanel.appendChild(loadingBox);
root.appendChild(idePanel); // Portaled inside #antigravity.agentSidePanelInputBox via Bot/dR()
observer([{ target: root, addedNodes: [idePanel] }]);
if (frames.size) {
  const [fId, fn] = frames.entries().next().value;
  frames.delete(fId); fn();
}
assert.equal(idePanel.querySelector('.agentsfullai-mod-model-row'), undefined, 'Must wait while model-selector-loading is present');

// Loading completes -> renders real Antigravity order: Gemini 4 Neon (with icon + New pill) -> Orchestrator (without parentheses!) -> Claude Opus 5.5
loadingBox.remove();
const ideHeader = new Element('div'); ideHeader.setAttribute('data-testid', 'model-selector-header'); ideHeader.textContent = 'Model';
const ideGroup = new Element('div'); ideGroup.className = 'flex flex-col gap-px';

const ideNeonRow = new Element('div');
ideNeonRow.setAttribute('role', 'menuitem');
ideNeonRow.className = 'group w-full pr-2 pl-1.5 py-1 gap-1.5 text-[13px] flex items-center justify-between rounded-md text-secondary-foreground';
const ideNeonWrap = new Element('span'); ideNeonWrap.className = 'flex items-center gap-1.5 min-w-0 flex-1 truncate';
const ideNeonIconSlot = new Element('span'); ideNeonIconSlot.setAttribute('data-icon', ''); ideNeonIconSlot.className = 'flex shrink-0 items-center justify-center';
const ideNeonIcon = new Element('svg'); ideNeonIcon.className = 'w-4 h-4 shrink-0';
const ideNeonPath = new Element('path'); ideNeonPath.setAttribute('data-native-provider', 'gemini');
ideNeonIcon.appendChild(ideNeonPath);
ideNeonIconSlot.appendChild(ideNeonIcon);
const ideNeonName = new Element('span'); ideNeonName.className = 'truncate text-xs text-left'; ideNeonName.textContent = 'Gemini 4 Neon';
const ideNeonPill = new Element('div'); ideNeonPill.className = 'bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5 text-xs'; ideNeonPill.textContent = 'New';
ideNeonWrap.append(ideNeonIconSlot, ideNeonName, ideNeonPill);
ideNeonRow.appendChild(ideNeonWrap);

const ideOrchRow = new Element('div');
ideOrchRow.setAttribute('role', 'menuitem');
ideOrchRow.className = 'group w-full pr-2 pl-1.5 py-1 gap-1.5 text-[13px] flex items-center justify-between rounded-md bg-secondary text-foreground';
// Simulate 2-level nested span wrapper (Rt.SubmenuTrigger outer span + Mqa inner span)
const ideOrchOuter = new Element('span'); ideOrchOuter.className = 'flex items-center gap-1.5 min-w-0 flex-1 truncate';
const ideOrchWrap = new Element('span'); ideOrchWrap.className = 'flex items-center gap-1.5 min-w-0';
const ideOrchSpacer = new Element('span'); ideOrchSpacer.className = 'flex shrink-0';
const ideOrchBase = new Element('span'); ideOrchBase.className = 'truncate text-xs text-left'; ideOrchBase.textContent = 'Orchestrator';
const ideOrchSub = new Element('span'); ideOrchSub.className = 'opacity-70 text-xs'; ideOrchSub.textContent = 'Gemini 4 Carbon High';
const ideOrchNew = new Element('div'); ideOrchNew.className = 'bg-secondary opacity-70 flex items-center gap-1 rounded-full px-1.5 text-xs'; ideOrchNew.textContent = 'New';
ideOrchWrap.append(ideOrchSpacer, ideOrchBase, ideOrchSub, ideOrchNew);
ideOrchOuter.appendChild(ideOrchWrap);
ideOrchRow.appendChild(ideOrchOuter);

const ideClaudeRow = new Element('div');
ideClaudeRow.setAttribute('role', 'menuitem');
ideClaudeRow.setAttribute('data-testid', 'model-selector-item');
ideClaudeRow.setAttribute('data-model-label', 'Claude Opus 5.5');
const ideClaudeIconSlot = new Element('span'); ideClaudeIconSlot.setAttribute('data-icon', ''); ideClaudeIconSlot.className = 'flex shrink-0 items-center justify-center';
const ideClaudeSvg = new Element('svg'); ideClaudeSvg.className = 'w-4 h-4 shrink-0';
const ideClaudePath = new Element('path'); ideClaudePath.setAttribute('data-native-provider', 'claude');
ideClaudeSvg.appendChild(ideClaudePath);
ideClaudeIconSlot.appendChild(ideClaudeSvg);
const ideClaudeName = new Element('span'); ideClaudeName.textContent = 'Claude Opus 5.5';
ideClaudeRow.append(ideClaudeIconSlot, ideClaudeName);
ideGroup.append(ideNeonRow, ideOrchRow, ideClaudeRow);
idePanel.append(ideHeader, ideGroup);
observer([{ target: idePanel, addedNodes: [ideHeader, ideGroup] }]);
assert.equal(frames.size, 1);
{
  const [fId, fn] = frames.entries().next().value;
  frames.delete(fId); fn();
}
const ideModRow = idePanel.querySelector('.agentsfullai-mod-model-row');
assert.ok(ideModRow, 'Mod row must inject into real [data-testid="model-selector-panel"] even when portaled inside composer');
assert.equal(ideModRow.parentElement, ideGroup, 'Mod row must be inserted inside the model group container');
assert.equal(ideGroup.children.indexOf(ideModRow), ideGroup.children.indexOf(ideOrchRow) + 1,
  'Mod row must sit immediately after Orchestrator (NOT above Gemini 4 Neon)');
const iconSlot = ideModRow.querySelector('.agentsfullai-mod-icon-slot');
assert.ok(iconSlot, 'Mod row must include leading icon slot aligned with native model rows');
assert.equal(iconSlot.getAttribute('data-icon'), '', 'Icon slot must carry data-icon to match native pl-1.5 rule');
assert.equal(iconSlot.style.width, '16px', 'Spacer without explicit w-* token must still receive explicit 16px width');
const logoImg = iconSlot.querySelector('.agentsfullai-mod-logo');
assert.ok(logoImg && logoImg.tagName === 'img', 'Icon slot must render the official AgentsFullAI logo image');
assert.match(logoImg.getAttribute('src'), /^data:image\/png;base64,iVBORw0KGgo/);
const modBadge = ideModRow.querySelector('.agentsfullai-mod-badge');
assert.match(modBadge.className, /opacity-70/, 'Mod pill must clone native New pill opacity-70 styling');
assert.ok(modBadge.querySelector('.agentsfullai-mod-info-icon'), 'Mod pill must include the (i) info icon');
assert.equal(ideModRow.classList.contains('bg-secondary'), false, 'Transient native active highlight must not leak onto Mod row');

// Hovering Mod (i) pill shows compact Antigravity glass tooltip with 0 extra DOM allocations on repeat hovers
modBadge.events.mouseenter(event);
const modTooltip = tooltipWrap();
assert.ok(modTooltip && modTooltip.style.display === 'block', 'Mod (i) hover must display tooltip');
assert.match(modTooltip.textContent, /Web Local.*Chân Tay/);
assert.equal(modTooltip.children[0].style.maxWidth, '220px');
modBadge.events.mouseleave(event);
assert.equal(modTooltip.style.display, 'none');
const warmModTipCreated = created;
for (let i = 0; i < 10; i++) {
  modBadge.events.mouseenter(event);
  modBadge.events.mouseleave(event);
}
assert.equal(created, warmModTipCreated, 'Repeated Mod (i) hovers must allocate 0 new DOM nodes');

// Activate Mod -> verify no browser title attribute is set on trigger or Mod row, test 3-level hover submenu, then exit via native Effort submenu
ideModRow.events.click(event);
assert.equal(native.getAttribute('data-afai-router-mod'), '1');
assert.equal(Boolean(native.title), false, 'Native trigger must not receive a redundant browser title attribute');
assert.equal(Boolean(ideModRow.title), false, 'Mod row must not set a redundant browser title attribute');
assert.equal(Boolean(modBadge.title), false, 'Mod (i) pill must rely solely on Antigravity glass tooltip');
context.__agentsfullaiComposerButton.updateRouterMode(true, 2, 'saved', bindings.at(-1).seq);
// Stale background poll (seq=0, older revision) must NOT overwrite confirmed Mod ON state; newer revision applies cleanly
context.__agentsfullaiComposerButton.updateRouterMode(false, 1, 'saved', 0);
assert.equal(native.getAttribute('data-afai-router-mod'), '1', 'Stale seq=0 poll with older revision must NOT turn Mod OFF');
context.__agentsfullaiComposerButton.updateRouterMode(true, 3, 'saved', 0);
assert.equal(native.getAttribute('data-afai-router-mod'), '1');

// Push live Web Local catalog -> verify "Orchestrator <Model> <Effort>" subtitle and 2-level segmented tabs menu (Phương án A)
const sampleCatalog = {
  available: true,
  stickyAccountId: 'acc-claude-1',
  providerPins: {
    gemini: { id: 'acc-gemini-1', label: 'Gemini Pro', email: 'g@example.com', execution_mode: 'ide', status: 'active' },
    openai: { id: 'acc-gpt-1', label: 'API 10$', email: '', execution_mode: 'api', status: 'active' },
    claude: { id: 'acc-claude-1', label: 'Mwapi Claude', email: '', execution_mode: 'api', status: 'active' }
  },
  accounts: [
    { id: 'acc-gemini-1', provider: 'gemini', label: 'Gemini Pro', email: 'g@example.com', execution_mode: 'ide', status: 'active', is_sticky: false, is_provider_sticky: true },
    { id: 'acc-gpt-1', provider: 'openai', label: 'API 10$', email: '', execution_mode: 'api', status: 'active', is_sticky: false, is_provider_sticky: true },
    { id: 'acc-claude-1', provider: 'claude', label: 'Mwapi Claude', email: '', execution_mode: 'api', status: 'active', is_sticky: true, is_provider_sticky: true }
  ],
  models: [
    { id: 'auto', provider: 'gemini', name: 'Mặc định (Auto)', supports_reasoning: false, supportedTransports: ['web'], efforts: [], transportEfforts: { web: [], api: [], ide: [] } },
    { id: 'auto', provider: 'claude', name: 'Mặc định (Auto)', supports_reasoning: false, supportedTransports: ['web'], efforts: [], transportEfforts: { web: [], api: [], ide: [] } },
    { id: 'claude-sonnet-4-6', provider: 'claude', name: 'Claude Sonnet 4.6', supports_reasoning: true, default_effort: 'high', supportedTransports: ['web', 'api'], efforts: ['low', 'medium', 'high', 'max'], transportEfforts: { web: ['low', 'medium', 'high'], api: ['low', 'medium', 'high', 'max'] } },
    { id: 'claude-haiku-5-5', provider: 'claude', name: 'Haiku 5.5', supports_reasoning: true, default_effort: 'medium', supportedTransports: ['api'], efforts: ['low', 'medium', 'high', 'xhigh', 'max'], transportEfforts: { api: ['low', 'medium', 'high', 'xhigh', 'max'] } },
    { id: 'gpt-5.4', provider: 'openai', name: 'GPT-5.4', supports_reasoning: true, default_effort: 'medium', supportedTransports: ['web', 'api', 'ide'], efforts: ['low', 'medium', 'high', 'xhigh', 'max'], transportEfforts: { web: ['low', 'medium', 'high'], api: ['low', 'medium', 'high', 'xhigh', 'max'], ide: ['low', 'medium', 'high'] } }
  ],
  configs: {
    gemini: { provider: 'gemini', modelId: 'auto', reasoningStep: 3 },
    openai: { provider: 'openai', modelId: 'gpt-5.4', reasoningStep: 3 },
    claude: { provider: 'claude', modelId: 'claude-sonnet-4-6', reasoningStep: 4 }
  }
};
context.__agentsfullaiComposerButton.updateRouterCatalog(sampleCatalog);
assert.equal(ideModRow.querySelector('.agentsfullai-mod-row-sub').textContent, 'Claude Sonnet 4.6 High');
assert.equal(native.querySelector('.agentsfullai-mod-trigger-sub').textContent, ' Claude Sonnet 4.6 High');

// Hover Orchestrator Mod row -> Level 1 (Segmented Tabs [Gemini|GPT|Claude] + Models) -> hover GPT-5.4 -> Level 2 (Effort)
const modSubmenus = () => body.children.filter(node => node.classList?.contains?.('agentsfullai-mod-submenu'));
ideModRow.events.mouseenter(event);
assert.equal(modSubmenus().length, 1, 'Level 1 segmented router menu must open on hover');
assert.equal(modSubmenus()[0].style.minWidth, '236px', 'positionSubmenu must preserve modRouterMenu minWidth 236px');
assert.equal(modSubmenus()[0].querySelectorAll('[data-afai-model-id="auto"]').length, 1, 'Auto must appear exactly once even when catalog contains builtin auto');
assert.equal(modSubmenus()[0].querySelector('[data-afai-model-id="auto"]').disabled, true, 'Auto must be disabled when pinned account uses API transport');
assert.match(modSubmenus()[0].querySelector('[data-afai-model-id="auto"]').textContent, /Chỉ WEB/);
const tabButtons = modSubmenus()[0].querySelectorAll('button').filter(b => b.getAttribute('data-afai-tab-provider'));
assert.deepEqual(tabButtons.map(b => b.getAttribute('data-afai-tab-provider')), ['gemini', 'openai', 'claude']);
assert.equal(modSubmenus()[0].querySelector('[data-afai-account-id]'), undefined,
  'Account pinning controls must NOT appear inside AGY IDE Select Model menu');
const geminiTabBtn = modSubmenus()[0].querySelector('[data-afai-tab-provider="gemini"]');
const gptTabBtn = modSubmenus()[0].querySelector('[data-afai-tab-provider="openai"]');
const claudeTabBtn = modSubmenus()[0].querySelector('[data-afai-tab-provider="claude"]');
assert.equal(claudeTabBtn.getAttribute('aria-selected'), 'true', 'Active sticky provider tab (Claude) must be selected initially');
assert.ok(geminiTabBtn.querySelector('path[data-native-provider="gemini"]'),
  'Gemini tab must clone native Gemini SVG even when wrapped inside <span data-icon="">');
assert.ok(claudeTabBtn.querySelector('path[data-native-provider="claude"]'),
  'Claude tab must clone native Claude SVG even when wrapped inside <span data-icon="">');
assert.equal(gptTabBtn.querySelector('svg')?.getAttribute('viewBox'), '0 0 24 24',
  'OpenAI/GPT tab must render official 24x24 OpenAI SVG fallback when Select Model has no GPT row');

// Hover GPT tab -> switches model list in-place (still 1 floating submenu panel, recalculates maxHeight!)
gptTabBtn.events.mouseenter(event);
assert.equal(modSubmenus().length, 1, 'Switching provider tab must update Level 1 in-place without opening a 3rd panel');
assert.equal(gptTabBtn.getAttribute('aria-selected'), 'true');
assert.ok(parseFloat(modSubmenus()[0].style.maxHeight) > 0, 'In-place tab switch must recalculate maxHeight');
assert.match(modSubmenus()[0].querySelector('.agentsfullai-mod-pin-hint').textContent, /API 10\$/);
const gptModelBtn = modSubmenus()[0].querySelector('[data-afai-model-id="gpt-5.4"]');
assert.ok(gptModelBtn, 'GPT tab must list provider models');

// Pressing Escape immediately dismisses floating Mod submenus
listeners.get('keydown')({ key: 'Escape' });
assert.equal(modSubmenus().length, 0, 'Escape must dismiss Mod submenus immediately');
ideModRow.events.mouseenter(event);
modSubmenus()[0].querySelector('[data-afai-tab-provider="openai"]').events.mouseenter(event);
const gptModelBtn2 = modSubmenus()[0].querySelector('[data-afai-model-id="gpt-5.4"]');

// Hover GPT-5.4 -> Level 2 Effort submenu opens (max 2 floating submenus total)
gptModelBtn2.events.mouseenter(event);
assert.equal(modSubmenus().length, 2, 'Level 2 Effort submenu must open on reasoning model hover');
const extraStepBtn = modSubmenus()[1].querySelector('[data-afai-effort-step="5"]');
assert.ok(extraStepBtn, 'Level 2 must include Extra (step 5)');

// Click Extra -> dispatches select_router_target (set_model), activates GPT pinned account optimistically, updates trigger to "GPT-5.4 Extra", closes submenus
extraStepBtn.events.click(event);
assert.equal(bindings.at(-1).action, 'select_router_target');
assert.equal(bindings.at(-1).subAction, 'set_model');
assert.equal(bindings.at(-1).provider, 'openai');
assert.equal(bindings.at(-1).modelId, 'gpt-5.4');
assert.equal(bindings.at(-1).reasoningStep, 5);
assert.equal(modSubmenus().length, 0, 'Selecting Effort must close all Mod submenus');
assert.equal(native.getAttribute('data-afai-router-mod'), '1');
assert.equal(ideModRow.querySelector('.agentsfullai-mod-row-sub').textContent, 'GPT-5.4 Extra');
assert.equal(native.querySelector('.agentsfullai-mod-trigger-sub').textContent, ' GPT-5.4 Extra');
// Background updateRouterCatalog while mutation is still in-flight (seq pending) must not clobber optimistic UI
context.__agentsfullaiComposerButton.updateRouterCatalog(sampleCatalog);
assert.equal(ideModRow.querySelector('.agentsfullai-mod-row-sub').textContent, 'GPT-5.4 Extra',
  'In-flight optimistic catalog must not be clobbered by stale background catalog poll');
context.__agentsfullaiComposerButton.applyRouterMutationResult({
  ok: true,
  seq: bindings.at(-1).seq,
  enabled: true,
  revision: 3,
  catalog: {
    ...sampleCatalog,
    stickyAccountId: 'acc-gpt-1',
    accounts: sampleCatalog.accounts.map(a => ({ ...a, is_sticky: a.id === 'acc-gpt-1' })),
    configs: { ...sampleCatalog.configs, openai: { provider: 'openai', modelId: 'gpt-5.4', reasoningStep: 5 } }
  }
});

// Effort clamping + transport filtering: Claude pinned to WEB with saved step 5 (Extra) clamps to High (step 4), disables API-only Haiku, enables Auto
const claudeWebCatalog = {
  ...sampleCatalog,
  stickyAccountId: 'acc-claude-1',
  providerPins: {
    ...sampleCatalog.providerPins,
    claude: { id: 'acc-claude-1', label: 'CLAUDE Web', email: '', execution_mode: 'web', transport: 'web', status: 'active' }
  },
  accounts: sampleCatalog.accounts.map(a => (a.id === 'acc-claude-1'
    ? { ...a, label: 'CLAUDE Web', execution_mode: 'web', transport: 'web', is_sticky: true }
    : { ...a, is_sticky: false })),
  configs: {
    ...sampleCatalog.configs,
    claude: { provider: 'claude', modelId: 'claude-sonnet-4-6', reasoningStep: 5 }
  }
};
context.__agentsfullaiComposerButton.updateRouterCatalog(claudeWebCatalog);
assert.equal(ideModRow.querySelector('.agentsfullai-mod-row-sub').textContent, 'Claude Sonnet 4.6 High',
  'Saved step 5 (Extra) must clamp to High on WEB transport');
ideModRow.events.mouseenter(event);
assert.equal(modSubmenus()[0].querySelectorAll('[data-afai-model-id="auto"]').length, 1, 'Auto must never duplicate on WEB tab');
assert.equal(Boolean(modSubmenus()[0].querySelector('[data-afai-model-id="auto"]').disabled), false, 'Auto must be enabled on WEB transport');
const haikuRow = modSubmenus()[0].querySelector('[data-afai-model-id="claude-haiku-5-5"]');
assert.equal(haikuRow.disabled, true, 'API-only model must be disabled when pinned account uses WEB');
assert.match(haikuRow.textContent, /Chỉ API/);
const sonnetRow = modSubmenus()[0].querySelector('[data-afai-model-id="claude-sonnet-4-6"]');
assert.match(sonnetRow.textContent, /High/, 'Row effort subtitle must show clamped High');
sonnetRow.events.mouseenter(event);
assert.equal(modSubmenus().length, 2);
assert.equal(modSubmenus()[1].querySelector('[data-afai-effort-step="4"]').getAttribute('aria-checked'), 'true',
  'Level 2 effort submenu must check clamped step 4 (High)');
assert.equal(modSubmenus()[1].querySelector('[data-afai-effort-step="5"]'), undefined,
  'Level 2 on WEB transport must not offer unsupported Extra (step 5)');
// Background catalog push while user hovers Level 2 must NOT tear down open submenus mid-hover
context.__agentsfullaiComposerButton.updateRouterCatalog(claudeWebCatalog);
assert.equal(modSubmenus().length, 2, 'Background catalog update must not close open Mod submenus mid-hover');
listeners.get('keydown')({ key: 'Escape' });

// Selecting a model on an unpinned provider while Mod is OFF must NOT silently arm Mod against another provider
context.__agentsfullaiComposerButton.updateRouterMode(false, 4, 'saved', 99);
context.__agentsfullaiComposerButton.updateRouterCatalog({
  ...sampleCatalog,
  providerPins: { ...sampleCatalog.providerPins, gemini: null },
  accounts: sampleCatalog.accounts.map(a => (a.provider === 'gemini' ? { ...a, is_provider_sticky: false } : a))
});
ideModRow.events.mouseenter(event);
modSubmenus()[0].querySelector('[data-afai-tab-provider="gemini"]').events.mouseenter(event);
assert.equal(modSubmenus()[0].querySelectorAll('[data-afai-model-id="auto"]').length, 1, 'Gemini tab must render exactly 1 Auto row');
assert.match(modSubmenus()[0].querySelector('.agentsfullai-mod-pin-hint').textContent, /Chưa ghim Acc/);
modSubmenus()[0].querySelector('[data-afai-model-id="auto"]').events.click(event);
assert.equal(native.getAttribute('data-afai-router-mod'), undefined,
  'Clicking an unpinned provider model while Mod is OFF must not silently enable Mod on another provider');
context.__agentsfullaiComposerButton.updateRouterMode(true, 5, 'saved', 100);
console.log('PASS: 2-level segmented Mod menu (Tabs [Gemini|GPT|Claude] -> Models -> Effort), Auto dedup, transport gating, effort clamping, Escape cleanup & unpinned guard verified');

// Blur while Select Model + Mod submenu + (i) tooltip are open must close floating Mod UI immediately
ideModRow.events.mouseenter(event);
assert.equal(modSubmenus().length, 1);
modBadge.events.mouseenter(event);
assert.equal(tooltipWrap().style.display, 'block');
windowListeners.get('blur')();
assert.equal(modSubmenus().length, 0, 'Window blur must close floating Mod submenus');
assert.equal(tooltipWrap().style.display, 'none', 'Window blur must hide Mod (i) tooltip');

const effortOpt = new Element('span');
effortOpt.setAttribute('data-testid', 'model-selector-effort-option');
effortOpt.textContent = 'Extra';
const effortPopup = new Element('div');
effortPopup.appendChild(effortOpt);
body.appendChild(effortPopup);
listeners.get('click')({ isTrusted: true, target: effortOpt });
idePanel.remove();
effortPopup.remove();
for (const [id, fn] of Array.from(timers.entries())) {
  if (id === 1) continue;
  timers.delete(id); fn();
}
assert.equal(bindings.at(-1).action, 'set_router_mode');
assert.equal(bindings.at(-1).enabled, false);
assert.equal(native.getAttribute('data-afai-router-mod'), undefined);
observer([{ target: root, addedNodes: [] }]);
if (frames.size) {
  const [fId, fn] = frames.entries().next().value;
  frames.delete(fId); fn();
}
assert.equal(listeners.has('click'), false);
console.log('PASS: Real Antigravity [data-testid="model-selector-panel"] inside composer, async loading and Effort submenu exit verified');

trigger().events.click(event);
assert.notEqual(menu(), cachedMain);
windowListeners.get('blur')();
assert.equal(menu(), undefined);
assert.equal(windowListeners.size, 0);
assert.equal(listeners.size, 0);
trigger().events.click(event);
context.__agentsfullaiComposerButton.dispose();
assert.equal(trigger(), undefined);
assert.equal(tooltipWrap(), undefined);
assert.equal(head.children.length, 0);
assert.equal(timers.size, 0);
assert.equal(frames.size, 0);
assert.equal(listeners.size, 0);
assert.equal(windowListeners.size, 0);
console.log('PASS: cached selection, one attachment, keyboard, React remount and full cleanup');

// documentOnly mode (VS Code extension sharing composer-button.cjs): mounts AI Document picker only, no Context/Mod injection
const docOnlyRes = vm.runInContext(createRendererExpression({ ...options, documentOnly: true }), context);
assert.equal(docOnlyRes.installed, true);
assert.ok(toolbar.querySelector('.agentsfullai-model-router-button'), 'documentOnly must mount AI Document button');
assert.equal(toolbar.querySelector('.agentsfullai-context-button'), undefined, 'documentOnly must NOT mount Context button');
const vsModelPanel = new Element('div');
vsModelPanel.setAttribute('data-testid', 'model-selector-panel');
vsModelPanel.appendChild(ideHeader);
body.appendChild(vsModelPanel);
observer([{ target: body, addedNodes: [vsModelPanel] }]);
assert.equal(frames.size, 0, 'documentOnly must ignore Select Model popups in MutationObserver');
assert.equal(vsModelPanel.querySelector('.agentsfullai-mod-model-row'), undefined, 'documentOnly must NOT inject Mod row');
vsModelPanel.remove();
context.__agentsfullaiComposerButton.dispose();
assert.equal(timers.size, 0);
assert.equal(listeners.size, 0);
assert.equal(windowListeners.size, 0);
console.log('PASS: documentOnly isolation for VS Code verified');

// AGY IDE v1.6.4 / v2.43.x sync: leading model icon on trigger, dynamic quota/chevron ligatures, and new non-selectable menu rows
const v243Trigger = new Element('button');
v243Trigger.setAttribute('data-testid', 'model-selector-trigger');
const v243LeadIcon = new Element('svg');
v243LeadIcon.className = 'w-3.5 h-3.5 shrink-0';
const v243Label = new Element('span');
v243Label.textContent = 'Orchestrator Gemini Carbon High';
const v243Arrow = new Element('span');
v243Arrow.className = 'google-symbols shrink-0';
v243Arrow.textContent = 'keyboard_arrow_down';
v243Trigger.append(v243LeadIcon, v243Label, v243Arrow);
native.remove();
toolbar.append(v243Trigger);

const v243Res = vm.runInContext(createRendererExpression(options), context);
assert.equal(v243Res.installed, true);
assert.match(head.children[0].textContent, /\.agentsfullai-mod-trigger-icon \.agentsfullai-mod-logo\s*\{/);
assert.match(head.children[0].textContent, /\.agentsfullai-mod-tabs \[data-icon\] :is\(svg, img\)\s*\{/);
// createTrigger must clone trailing chevron (NOT leading model icon SVG)
const docTriggerArrow = toolbar.querySelector('.agentsfullai-model-router-button').children[1];
assert.equal(docTriggerArrow.children[0]?.textContent, 'keyboard_arrow_down',
  'AI Document trigger must clone trailing chevron instead of leading model SVG');

// Enable Mod -> trigger must render official AgentsFullAI logo matching native 14px slot, hide native lead+label, keep chevron
context.__agentsfullaiComposerButton.updateRouterMode(true, 10, 'saved', 200);
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), '1');
assert.equal(v243LeadIcon.getAttribute('data-afai-native-label'), '1', 'Native leading icon must be hidden while Mod is active');
assert.equal(v243Label.getAttribute('data-afai-native-label'), '1', 'Native model label must be hidden while Mod is active');
assert.equal(v243Arrow.getAttribute('data-afai-native-label'), undefined, 'Trailing chevron must remain visible');
const modTriggerWrap = v243Trigger.querySelector('.agentsfullai-mod-trigger-label');
assert.ok(modTriggerWrap, 'Mod trigger wrapper must mount');
assert.equal(v243Trigger.children.indexOf(modTriggerWrap) < v243Trigger.children.indexOf(v243Arrow), true,
  'Mod trigger wrapper must mount before trailing chevron');
const modTriggerIcon = modTriggerWrap.querySelector('.agentsfullai-mod-trigger-icon');
assert.ok(modTriggerIcon, 'Mod trigger must render leading AgentsFullAI icon slot');
assert.equal(modTriggerIcon.style.width, '14px');
assert.equal(modTriggerIcon.style.height, '14px');
const modTriggerImg = modTriggerIcon.querySelector('.agentsfullai-mod-logo');
assert.ok(modTriggerImg, 'Mod trigger icon slot must contain AgentsFullAI logo img');
assert.match(modTriggerImg.getAttribute('src'), /^data:image\/png;base64,/);
assert.equal(modTriggerImg.getAttribute('width'), '14');
assert.equal(modTriggerImg.getAttribute('height'), '14');

// Dynamic low-quota warning icon (speed) & chevron ligature flip (keyboard_arrow_up) must NOT falsely disable Mod
const quotaBadge = new Element('span');
quotaBadge.setAttribute('data-tooltip-id', 'model-quota-warning');
quotaBadge.className = 'shrink-0';
const speedGlyph = new Element('span');
speedGlyph.className = 'google-symbols';
speedGlyph.textContent = 'speed';
quotaBadge.appendChild(speedGlyph);
v243Trigger.insertBefore(quotaBadge, v243Arrow);
v243Arrow.textContent = 'keyboard_arrow_up';
context.__agentsfullaiComposerButton.updateRouterCatalog(sampleCatalog);
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), '1',
  'Dynamic quota speed icon or chevron ligature flip must NOT falsely turn Mod OFF');
assert.equal(quotaBadge.getAttribute('data-afai-native-label'), '1',
  'Dynamic native icon injected while Mod is active must also be hidden');

// Background React model/effort label switch (without trusted user click) must NOT turn Mod OFF
const bindingsBeforeReactLabel = bindings.length;
v243Label.textContent = 'Gemini Helium (Low)';
context.__agentsfullaiComposerButton.updateRouterCatalog(sampleCatalog);
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), '1',
  'Passive native trigger text change without a user click must NOT disable Mod');
assert.equal(bindings.length, bindingsBeforeReactLabel,
  'Passive native trigger text change must NOT dispatch set_router_mode: false');
v243Label.textContent = 'Orchestrator Gemini Carbon High';

// Clicking new AGY v2.43.x non-selectable controls (Refresh, quota-refreshing, Manage API Key, View plans link, Add Model) must NOT turn Mod OFF
const v243Panel = new Element('div');
v243Panel.setAttribute('data-testid', 'model-selector-panel');
const v243Header = new Element('div'); v243Header.textContent = 'Model';
const v243OrchRow = new Element('button');
v243OrchRow.setAttribute('role', 'menuitem');
v243OrchRow.setAttribute('data-testid', 'model-selector-item');
v243OrchRow.setAttribute('data-model-label', 'Orchestrator');
const v243OrchMain = new Element('span');
v243OrchMain.className = 'flex items-center gap-1.5 min-w-0';
const v243OrchSvg = new Element('svg');
v243OrchSvg.className = 'w-4 h-4 shrink-0';
const v243OrchSvgTitle = new Element('title');
v243OrchSvgTitle.textContent = 'Orchestrator Icon';
v243OrchSvg.appendChild(v243OrchSvgTitle);
const v243OrchText = new Element('span');
v243OrchText.className = 'truncate text-xs';
v243OrchText.textContent = 'Orchestrator';
v243OrchMain.append(v243OrchSvg, v243OrchText);
v243OrchRow.appendChild(v243OrchMain);
const v243RefreshBtn = new Element('button'); v243RefreshBtn.textContent = 'Refresh';
const v243RefreshingWrap = new Element('div'); v243RefreshingWrap.setAttribute('data-testid', 'model-quota-refreshing');
const v243RefreshingBtn = new Element('button'); v243RefreshingBtn.textContent = 'Refreshing...';
v243RefreshingWrap.appendChild(v243RefreshingBtn);
const v243ApiKeyBtn = new Element('button'); v243ApiKeyBtn.setAttribute('role', 'menuitem'); v243ApiKeyBtn.textContent = 'Manage API Key';
const v243PlansLink = new Element('a'); v243PlansLink.setAttribute('href', 'https://antigravity.google/plans'); v243PlansLink.textContent = 'View plans';
const v243AddModelBtn = new Element('button'); v243AddModelBtn.setAttribute('role', 'menuitem'); v243AddModelBtn.textContent = 'Add Model';
v243Panel.append(v243Header, v243OrchRow, v243RefreshBtn, v243RefreshingWrap, v243ApiKeyBtn, v243PlansLink, v243AddModelBtn);
body.appendChild(v243Panel);
observer([{ target: body, addedNodes: [v243Panel] }]);
if (frames.size) {
  const [fId, fn] = frames.entries().next().value;
  frames.delete(fId); fn();
}
const v243ModTitle = v243Panel.querySelector('.agentsfullai-mod-row-title');
assert.ok(v243ModTitle, 'Mod row must mount after native Orchestrator anchor with SVG <title>');
assert.equal(/\b(?:w-4|h-4)\b/.test(v243ModTitle.className), false,
  'findRowTitleEl must ignore leading <svg><title> so Mod row title never inherits icon width/height classes');
for (const nonSelectTarget of [v243RefreshBtn, v243RefreshingBtn, v243ApiKeyBtn, v243PlansLink, v243AddModelBtn]) {
  listeners.get('click')({ isTrusted: true, target: nonSelectTarget });
  for (const [id, fn] of Array.from(timers.entries())) {
    if (id === 1) continue;
    timers.delete(id); fn();
  }
  assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), '1',
    `Clicking "${nonSelectTarget.textContent}" must NOT turn Mod OFF`);
}
// Clicking a selectable native model row while popup stays open and React updates trigger label before 30ms timer must still exit Mod
listeners.get('click')({ isTrusted: true, target: v243OrchRow });
v243Label.textContent = 'Gemini 4 Carbon';
context.__agentsfullaiComposerButton.updateRouterCatalog(sampleCatalog);
for (const [id, fn] of Array.from(timers.entries())) {
  if (id === 1) continue;
  timers.delete(id); fn();
}
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), undefined,
  'Trusted click on selectable native model row must still exit Mod even if React updates trigger label before 30ms timer');
v243Panel.remove();

// Turning Mod OFF must restore native leading icon & label cleanly
context.__agentsfullaiComposerButton.updateRouterMode(false, 11, 'saved', 201);
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), undefined);
assert.equal(v243LeadIcon.getAttribute('data-afai-native-label'), undefined, 'Native leading icon must be restored when Mod turns OFF');
assert.equal(v243Label.getAttribute('data-afai-native-label'), undefined, 'Native model label must be restored when Mod turns OFF');
assert.equal(v243Trigger.querySelector('.agentsfullai-mod-trigger-label'), undefined, 'Mod trigger wrapper must be removed when Mod turns OFF');

context.__agentsfullaiComposerButton.dispose();
assert.equal(timers.size, 0);
assert.equal(listeners.size, 0);
assert.equal(windowListeners.size, 0);
console.log('PASS: AGY IDE v1.6.4 / v2.43.x trigger logo sync, dynamic quota/chevron ligature guard & non-selectable menu items verified');

// Re-injected renderer seeded with routerModeSeq: 7 continues monotonically with seq 8 and ignores stale seq 6
bindings.length = 0;
assert.equal(vm.runInContext(createRendererExpression({
  ...options,
  owner: 'reinject-seq',
  routerModeEnabled: false,
  routerModeRevision: 5,
  routerModeSeq: 7,
  routerCatalog: sampleCatalog
}), context).buttons, 1);
context.__agentsfullaiComposerButton.updateRouterMode(true, 6, 'saved', 6);
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), undefined, 'Stale seq 6 below initial routerModeSeq 7 must be ignored');
const reinjPanel = new Element('div');
reinjPanel.setAttribute('data-testid', 'model-selector-panel');
const reinjOrch = new Element('button');
reinjOrch.setAttribute('role', 'menuitem');
reinjOrch.setAttribute('data-testid', 'model-selector-item');
reinjOrch.textContent = 'Orchestrator';
reinjPanel.appendChild(reinjOrch);
body.appendChild(reinjPanel);
observer([{ target: body, addedNodes: [reinjPanel] }]);
if (frames.size) {
  const [fId, fn] = frames.entries().next().value;
  frames.delete(fId); fn();
}
const reinjModRow = reinjPanel.querySelector('.agentsfullai-mod-model-row');
assert.ok(reinjModRow, 'Re-injected panel must mount Mod row');
reinjModRow.events.click(event);
assert.equal(bindings.at(-1)?.action, 'set_router_mode');
assert.equal(bindings.at(-1)?.seq, 8, 'First mutation after reinject with routerModeSeq 7 must emit seq 8');
context.__agentsfullaiComposerButton.updateRouterMode(true, 7, 'saved', 8);
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), '1', 'ACK seq 8 must apply on re-injected renderer');
context.__agentsfullaiComposerButton.updateRouterMode(false, 8, 'saved', 7);
assert.equal(v243Trigger.getAttribute('data-afai-router-mod'), '1', 'Stale seq 7 after seq 8 must be ignored');
reinjPanel.remove();
context.__agentsfullaiComposerButton.dispose();
assert.equal(timers.size, 0);
assert.equal(listeners.size, 0);
assert.equal(windowListeners.size, 0);
console.log('PASS: Re-injected renderer routerModeSeq continuity and stale ACK rejection verified');
