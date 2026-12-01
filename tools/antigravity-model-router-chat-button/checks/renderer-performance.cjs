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
      const attribute = selector.match(/^(button)?\[([\w-]+)(\^?=)"([^"]+)"\]$/);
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
  cloneNode() { return new Element(this.tagName); }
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
native.append(new Element('svg'));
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

trigger().events.click(event);
const cachedMain = menu();
assert.equal(cachedMain.children.length, 7); // Heading + six root entries, including the non-selectable group.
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
assert.equal(created, warmCreated);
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
console.log('PASS: Khác last, non-selectable parent, five exact children, keyboard and zero-allocation warm reuse');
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
console.log('PASS: cached selection, one attachment, keyboard, React remount and full cleanup');
