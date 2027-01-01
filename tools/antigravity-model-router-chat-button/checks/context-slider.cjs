/**
 * Test verify composer context button & menu behavior: labels, events, updateSlider.
 * Run: node tools/antigravity-model-router-chat-button/checks/context-slider.cjs
 */
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createRendererExpression } = require('../extension/host/renderer-payload.cjs');
const { DOCUMENTS } = require('../extension/instruction-controller.cjs');

const timers = new Map(), frames = new Map();
let nextId = 1;
const bindings = [];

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
  get disabled() { return Boolean(this.attrs.disabled); }
  set disabled(v) { this.attrs.disabled = Boolean(v); }
  get title() { return this.attrs.title || ''; }
  set title(v) { this.attrs.title = v; }
  get classList() {
    return {
      contains: name => this.className.split(' ').includes(name),
      add: name => { this.className += ' ' + name; },
      remove: name => { this.className = this.className.split(' ').filter(c => c !== name).join(' '); }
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
  getBoundingClientRect() { return { left: 40, right: 296, top: 200, bottom: 228, width: 256, height: 28 }; }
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

let createdCount = 0;
const document = {
  head, body,
  createElement(tag) { createdCount++; return new Element(tag); },
  querySelectorAll(selector) { return body.querySelectorAll(selector); },
  addEventListener() { }, removeEventListener() { }
};

const sandbox = {
  document, vscodeWindowId: 1, innerWidth: 1000, innerHeight: 800,
  getComputedStyle: () => ({ fontFamily: 'Segoe UI', fontSize: '12px', fontWeight: '400', lineHeight: '16px', letterSpacing: 'normal' }),
  MutationObserver: class { observe() { } disconnect() { } },
  setTimeout(callback) { const id = nextId++; timers.set(id, callback); return id; },
  clearTimeout(id) { timers.delete(id); },
  requestAnimationFrame(callback) { const id = nextId++; frames.set(id, callback); return id; },
  cancelAnimationFrame(id) { frames.delete(id); },
  addEventListener() { }, removeEventListener() { },
  attach(payload) { bindings.push(JSON.parse(payload)); }
};

const context = vm.createContext(sandbox);
const options = {
  windowId: 1,
  owner: 'offline',
  binding: 'attach',
  documents: DOCUMENTS.map(({ id, label, children, selectable }) => ({ id, label, children, selectable })),
  contextLevel: 2,
  contextRevision: 1
};

const installResult = vm.runInContext(createRendererExpression(options), context);
assert.equal(installResult.installed, true);

// 1. Kiểm tra context pill button được mount trong toolbar
const contextBtn = toolbar.querySelector('.agentsfullai-context-button');
assert.ok(contextBtn, 'Context button must be mounted in toolbar');
assert.equal(contextBtn.getAttribute('aria-haspopup'), 'menu');

const label = contextBtn.querySelector('span');
assert.ok(label, 'Label span must exist in context button');
assert.equal(label.textContent, 'Medium');

// Không có nút effort riêng
assert.equal(toolbar.querySelector('.agentsfullai-effort-button'), undefined);

// 2. Click nút mở dropdown menu context
const clickEvent = { isTrusted: true, preventDefault() { }, stopPropagation() { } };
contextBtn.events.click(clickEvent);

const menu = body.children.find(node => node.classList.contains('agentsfullai-context-menu'));
assert.ok(menu, 'Context menu should open and be mounted in body');
assert.equal(menu.getAttribute('role'), 'menu');

const titleHeader = menu.querySelector('div');
assert.ok(titleHeader, 'Menu title header must exist');
assert.equal(titleHeader.textContent, 'Ngữ cảnh cho @model-router');

const items = menu.querySelectorAll('button[role="menuitemradio"]');
assert.equal(items.length, 4, 'Context menu must have 4 level entries');
assert.equal(items[0].querySelector('.truncate')?.textContent, 'Low');
assert.equal(items[1].querySelector('.truncate')?.textContent, 'Medium (Mặc định)');
assert.equal(items[2].querySelector('.truncate')?.textContent, 'High');
assert.equal(items[3].querySelector('.truncate')?.textContent, 'Max');

// Tooltip của từng mức khớp thuật toán Dependency Graph và ghi rõ chỉ dành cho API
assert.match(items[0].title, /1\/4 Low.*API.*Tệp gốc và phụ thuộc\/caller trực tiếp, tối đa 1 cấp\./);
assert.match(items[1].title, /2\/4 Medium.*API.*Mở rộng phụ thuộc và caller tối đa 2 cấp\./);
assert.match(items[2].title, /3\/4 High.*API.*Medium \+ chuỗi phụ thuộc sâu và caller bổ sung có giới hạn\./);
assert.match(items[3].title, /4\/4 Max.*API.*Toàn bộ tệp hợp lệ của đồ thị trong giới hạn ngân sách\./);
assert.match(contextBtn.title, /quét tự động API.*2\/4 Medium/);

// Mỗi item đều có checkmark SVG icon chuẩn Anti IDE
for (const item of items) {
  const check = item.querySelector('.agentsfullai-menu-check');
  assert.ok(check, 'Checkmark element must exist');
  assert.equal(check.tagName, 'svg');
  assert.equal(check.getAttribute('viewBox'), '0 0 24 24');
  assert.equal(check.firstElementChild?.getAttribute('d'), 'M20 6 9 17l-5-5');
}

const activeItem = items.find(it => it.getAttribute('aria-checked') === 'true');
assert.equal(activeItem.querySelector('.truncate')?.textContent, 'Medium (Mặc định)');

// Tooltip của nút phải thể hiện rõ dành cho @model-router
assert.ok(contextBtn.title.includes('@model-router'));

// Test Escape closes menu and restores focus to context button
menu.events.keydown({ key: 'Escape', preventDefault() { }, stopPropagation() { } });
assert.equal(menu.parent, undefined, 'Menu should close on Escape');
assert.equal(document.activeElement, contextBtn, 'Context button should regain focus on Escape');

// Test toggle click: mở lại rồi click tiếp để đóng
contextBtn.events.click(clickEvent);
assert.ok(body.children.find(node => node.classList.contains('agentsfullai-context-menu')), 'Menu should open on click');
contextBtn.events.click(clickEvent);
assert.equal(body.children.find(node => node.classList.contains('agentsfullai-context-menu')), undefined, 'Menu should close on toggle click');

// 3. Mở lại và chọn mức 3 (High)
contextBtn.events.click(clickEvent);
const openedMenu = body.children.find(node => node.classList.contains('agentsfullai-context-menu'));
const newItems = openedMenu.querySelectorAll('button[role="menuitemradio"]');
const item3 = newItems.find(it => it.querySelector('.truncate')?.textContent === 'High');
assert.ok(item3, 'Level 3 menu item must exist');
item3.events.click(clickEvent);

// Menu phải đóng sau khi chọn
assert.equal(openedMenu.parent, undefined, 'Context menu should close after selection');
assert.equal(label.textContent, 'High');
assert.equal(contextBtn.getAttribute('data-status'), 'saving');

// 4. Chạy debounce timer
const allTimers = Array.from(timers.values());
for (const fn of allTimers) {
  try { fn(); } catch { }
}
assert.equal(bindings.length, 1);
assert.equal(bindings[0].action, 'set_context_level');
assert.equal(bindings[0].level, 3);
assert.equal(bindings[0].expectedRevision, 1);

// 5. Cập nhật lại từ host qua updateSlider (ví dụ conflict về level 1)
context.__agentsfullaiComposerButton.updateSlider(1, 2);
assert.equal(label.textContent, 'Low');

// 6. Test Max (level 4)
context.__agentsfullaiComposerButton.updateSlider(4, 3);
assert.equal(label.textContent, 'Max');

// --- Regression: Phản hồi cũ không làm mất lựa chọn mới của context button ---
// 1. Gửi request mức 3 (seq = 2)
contextBtn.events.click(clickEvent);
const menu2 = body.children.find(node => node.classList.contains('agentsfullai-context-menu'));
const item3_2 = menu2.querySelectorAll('button[role="menuitemradio"]').find(it => it.querySelector('.truncate')?.textContent === 'High');
item3_2.events.click(clickEvent);
for (const fn of Array.from(timers.values())) { try { fn(); } catch { } }
const req1 = bindings[bindings.length - 1];
assert.equal(req1.level, 3);
const oldSeq = req1.seq;

// 2. Người dùng chọn về mức 1 (seq = 3), debounce chưa chạy
contextBtn.events.click(clickEvent);
const menu3 = body.children.find(node => node.classList.contains('agentsfullai-context-menu'));
const item1_3 = menu3.querySelectorAll('button[role="menuitemradio"]').find(it => it.querySelector('.truncate')?.textContent === 'Low');
item1_3.events.click(clickEvent);
assert.equal(label.textContent, 'Low');
assert.equal(contextBtn.getAttribute('data-status'), 'saving');

// 3. Response của seq cũ tới với status 'saved' (mức 3, revision 10)
context.__agentsfullaiComposerButton.updateSlider(3, 10, 'saved', oldSeq);
// UI và lựa chọn dự định không bị đổi về 3
assert.equal(label.textContent, 'Low');
assert.equal(contextBtn.getAttribute('data-status'), 'saving');

// 4. Response của seq cũ tới với status 'conflict' (revision 11)
context.__agentsfullaiComposerButton.updateSlider(4, 11, 'conflict', oldSeq);
assert.equal(label.textContent, 'Low');
assert.equal(contextBtn.getAttribute('data-status'), 'saving');

// 5. Response của seq cũ tới với status 'error'
context.__agentsfullaiComposerButton.updateSlider(null, null, 'error', oldSeq);
assert.equal(label.textContent, 'Low');
assert.equal(contextBtn.getAttribute('data-status'), 'saving');

// 6. Debounce của lựa chọn mới (seq = 3) chạy, phải gửi mức 1 với revision mới nhất (11)
for (const fn of Array.from(timers.values())) { try { fn(); } catch { } }
const req2 = bindings[bindings.length - 1];
assert.equal(req2.level, 1, 'Debounce mới phải gửi mức 1, không được bị đổi về 3');
assert.equal(req2.expectedRevision, 11, 'Phải dùng revision 11 được cập nhật từ response cũ');
assert.ok(req2.seq > oldSeq, 'seq mới phải lớn hơn seq cũ');

// 7. Response của seq mới tới thành công
context.__agentsfullaiComposerButton.updateSlider(1, 12, 'saved', req2.seq);
assert.equal(label.textContent, 'Low');
assert.equal(contextBtn.getAttribute('data-status'), 'saved');

// An unavailable settings service must not hide the document button or invent Medium.
vm.runInContext(createRendererExpression({ ...options, contextAvailable: false }), context);
const unavailable = toolbar.querySelector('.agentsfullai-context-button');
assert.ok(toolbar.querySelector('.agentsfullai-model-router-button'));
assert.equal(unavailable.disabled, true);
assert.equal(unavailable.querySelector('span').textContent, 'Chưa xác minh');
assert.equal(unavailable.getAttribute('data-status'), 'error');

context.__agentsfullaiComposerButton.updateSlider(4, 8);
assert.equal(unavailable.disabled, false);
assert.equal(unavailable.querySelector('span').textContent, 'Max');
assert.equal(unavailable.getAttribute('data-status'), 'saved');

// Test: menu đang mở được đồng bộ real-time khi có updateSlider từ host
unavailable.events.click(clickEvent);
const openLiveMenu = body.children.find(node => node.classList.contains('agentsfullai-context-menu'));
assert.ok(openLiveMenu, 'Context menu should be open');
const openRadios = openLiveMenu.querySelectorAll('button[role="menuitemradio"]');
assert.equal(openRadios[3].getAttribute('aria-checked'), 'true');
assert.equal(openRadios[1].getAttribute('aria-checked'), 'false');

context.__agentsfullaiComposerButton.updateSlider(2, 9);
assert.equal(unavailable.querySelector('span').textContent, 'Medium');
assert.equal(openRadios[3].getAttribute('aria-checked'), 'false', 'Max radio should be unchecked after update');
assert.equal(openRadios[1].getAttribute('aria-checked'), 'true', 'Medium radio should be checked after update');
unavailable.events.click(clickEvent);

// Test: chọn lại đúng mức hiện tại đã lưu là 0ms no-op (không dispatch IPC, không đổi sang saving)
const bindingsBeforeSame = bindings.length;
unavailable.events.click(clickEvent);
const menuSame = body.children.find(node => node.classList.contains('agentsfullai-context-menu'));
menuSame.querySelectorAll('button[role="menuitemradio"]')[1].events.click(clickEvent); // Re-select Medium
assert.equal(unavailable.getAttribute('data-status'), 'saved', 'Re-selecting active level must not change status to saving');
assert.equal(bindings.length, bindingsBeforeSame, 'Re-selecting active level must not dispatch binding call');

// Test: updateSlider với level ngoài khoảng 1..4 bị từ chối, không làm sai lệch confirmedLevel
context.__agentsfullaiComposerButton.updateSlider(5, 10);
assert.equal(unavailable.querySelector('span').textContent, 'Medium', 'Invalid level 5 must be rejected');
context.__agentsfullaiComposerButton.updateSlider(0, 11);
assert.equal(unavailable.querySelector('span').textContent, 'Medium', 'Invalid level 0 must be rejected');

// Test: khi host binding bị lỗi hoặc mất kết nối, nút khôi phục về confirmedLevel với data-status='error'
const origAttach = sandbox.attach;
sandbox.attach = () => { throw new Error('Host connection lost'); };
unavailable.events.click(clickEvent);
const menuErrorTest = body.children.find(node => node.classList.contains('agentsfullai-context-menu'));
menuErrorTest.querySelectorAll('button[role="menuitemradio"]')[0].events.click(clickEvent); // Chọn Low
assert.equal(unavailable.getAttribute('data-status'), 'saving');
for (const fn of Array.from(timers.values())) { try { fn(); } catch { } }
assert.equal(unavailable.getAttribute('data-status'), 'error', 'Must recover to error status on dispatch failure');
assert.equal(unavailable.querySelector('span').textContent, 'Medium', 'Must revert to confirmedLevel on dispatch failure');
// Test: 50 warm open/close cycles on context menu allocate 0 new DOM nodes
unavailable.events.click(clickEvent); // opens menu
unavailable.events.click(clickEvent); // closes menu
const warmBefore = createdCount;
for (let i = 0; i < 50; i++) {
  unavailable.events.click(clickEvent);
  unavailable.events.click(clickEvent);
}
assert.equal(createdCount, warmBefore, '50 warm context menu cycles must allocate 0 new DOM elements');

console.log('PASS: context button & menu sync, unavailable state and recovery verified');
