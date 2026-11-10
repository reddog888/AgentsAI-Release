const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createDraftSpacing } = require('./draft-spacing.cjs');

function fixture(text = '  ', offset = 2) {
  const nodes = new Map();
  const state = { _nodeMap: nodes, read: fn => fn(), _selection: { anchor: { key: 'tail', type: 'text', offset }, focus: { key: 'tail', type: 'text', offset } } };
  let writes = 0, updates = 0, waits = 0, onWait, onUpdate, lastOptions;
  const root = {
    __lexicalEditor: {
      getEditorState: () => state,
      read: fn => fn(),
      update: (fn, options) => { updates++; lastOptions = options; onUpdate?.(); fn(); }
    }
  };
  const context = { Map, Set, Promise, Date,
    setTimeout: (fn, ms) => { waits++; onWait?.(); return setTimeout(fn, ms); },
    location: { pathname: '/c/test' },
    document: { querySelectorAll: () => [root], activeElement: root, hasFocus: () => true } };
  const helper = vm.runInNewContext(`(${createDraftSpacing.toString()})()`, context);
  const before = helper.capture();
  const mention = { __parent: 'paragraph', __next: 'tail', getType: () => 'contextScopeItemMention', getKey: () => 'mention' };
  const tail = { __parent: 'paragraph', __prev: 'mention', getType: () => 'text', getTextContent: () => text, getKey: () => 'tail',
    setTextContent: value => { text = value; writes++; }, select: (start, end) => { if (state._selection) { state._selection.anchor.offset = start; state._selection.focus.offset = end; } } };
  nodes.set('mention', mention); nodes.set('tail', tail);
  return { helper, before, state, context, root,
    set onWait(fn) { onWait = fn; }, set onUpdate(fn) { onUpdate = fn; },
    get text() { return text; }, get writes() { return writes; }, get updates() { return updates; }, get waits() { return waits; },
    get lastOptions() { return lastOptions; } };
}

async function run() {
  let focusFixture = fixture(' ', 1), focusCalls = 0, domFocusCalls = 0;
  focusFixture.root.focus = options => { domFocusCalls++; assert.equal(options.preventScroll, true); focusFixture.context.document.activeElement = focusFixture.root; };
  focusFixture.root.__lexicalEditor.focus = callback => { focusCalls++; callback(); };
  focusFixture.context.document.activeElement = { closest: () => true };
  assert.equal(focusFixture.helper.restoreFocus(focusFixture.before), true);
  assert.equal(focusCalls, 1);
  assert.equal(domFocusCalls, 2);
  focusFixture.context.document.activeElement = { closest: () => false };
  assert.equal(focusFixture.helper.restoreFocus(focusFixture.before), false);
  focusFixture.context.document.activeElement = focusFixture.root;
  focusFixture.state._selection.anchor.offset = 0;
  assert.equal(focusFixture.helper.restoreFocus(focusFixture.before), false);
  assert.equal(focusCalls, 1);
  let f = fixture(); assert.equal((await f.helper.normalize(f.before)).normalized, true); assert.equal(f.text, ' '); assert.equal(f.state._selection.anchor.offset, 1); assert.equal(f.updates, 1);
  f = fixture('  untouched suffix'); await f.helper.normalize(f.before); assert.equal(f.text, ' untouched suffix');
  for (const [text, offset] of [['x  ', 2], [' ', 1]]) {
    f = fixture(text, offset); assert.equal((await f.helper.normalize(f.before, 50)).normalized, false); assert.equal(f.text, text); assert.equal(f.writes, 0);
    assert.equal(f.updates, 0); assert.equal(f.waits, 0);
  }
  for (const count of [3, 4]) {
    f = fixture(' '.repeat(count), count); await f.helper.normalize(f.before); assert.equal(f.text, ' ');
  }
  f = fixture(); f.context.document.hasFocus = () => false;
  assert.equal((await f.helper.normalize(f.before)).normalized, true); assert.equal(f.text, ' ');
  assert.ok(f.lastOptions.tag.includes('skip-dom-selection'));
  f = fixture(); f.context.document.activeElement = {}; f.context.document.hasFocus = () => false;
  assert.equal((await f.helper.normalize(f.before)).normalized, true); assert.equal(f.text, ' ');
  assert.ok(f.lastOptions.tag.includes('skip-dom-selection'));
  // The output string, not one text node, is the contract: " [file](...) ".
  f = fixture(' ', 1);
  const first = f.state._nodeMap.get('tail'); first.__next = 'second-tail';
  let secondText = ' suffix';
  f.state._nodeMap.set('second-tail', { __parent: 'paragraph', __prev: 'tail',
    getType: () => 'text', getKey: () => 'second-tail', getTextContent: () => secondText,
    setTextContent: value => { secondText = value; } });
  f.state._selection.anchor.key = f.state._selection.focus.key = 'second-tail';
  assert.equal((await f.helper.normalize(f.before)).normalized, true);
  assert.equal(' [file](...)' + f.text + secondText, ' [file](...) suffix');
  // Each safety scenario must be exercised, not merely claimed in PASS output.
  for (const mutate of [
    f => { f.state._selection.anchor.offset = f.state._selection.focus.offset = 0; },
    f => { f.state._selection.focus.offset = 0; },
    f => { f.state._selection = null; },
    f => { f.state._selection.anchor.key = f.state._selection.focus.key = 'other'; },
    f => { f.state._nodeMap.get('tail').__prev = 'other'; },
    f => { f.before.route = '/c/old'; },
    f => { f.state._nodeMap.set('second', { getType: () => 'contextScopeItemMention', getKey: () => 'second' }); }
  ]) {
    f = fixture(); mutate(f);
    assert.equal((await f.helper.normalize(f.before)).normalized, false);
    assert.equal(f.text, '  '); assert.equal(f.writes, 0); assert.equal(f.updates, 0); assert.equal(f.waits, 0);
  }
  f = fixture(); f.onUpdate = () => { f.state._selection.focus.offset = 0; };
  assert.equal((await f.helper.normalize(f.before)).normalized, false); assert.equal(f.writes, 0);
  // IPC may commit after command completion: only this state may wait.
  f = fixture(); const mention = f.state._nodeMap.get('mention'); f.state._nodeMap.delete('mention');
  f.onWait = () => f.state._nodeMap.set('mention', mention);
  assert.equal((await f.helper.normalize(f.before)).normalized, true); assert.equal(f.waits, 1); assert.equal(f.updates, 1);
  f = fixture(); f.state._nodeMap.delete('mention');
  f.onWait = () => { f.context.document.querySelectorAll = () => [{}]; };
  assert.equal((await f.helper.normalize(f.before)).normalized, false); assert.equal(f.waits, 1); assert.equal(f.updates, 0);
  f = fixture(); f.state._nodeMap.delete('mention');
  assert.equal((await f.helper.normalize(f.before, 0)).normalized, false); assert.equal(f.waits, 0);
  f = fixture(); f.before.mentions.push('mention'); assert.equal((await f.helper.normalize(f.before, 50)).normalized, false);
  f = fixture(); f.state._nodeMap.get('mention').__next = 'different'; assert.equal((await f.helper.normalize(f.before, 50)).normalized, false);
  f = fixture(); assert.equal((await f.helper.normalize(undefined)).normalized, false);
  console.log('PASS: serialized boundary has one space; menu-focused OOPIF does not steal focus; moved caret/ranges, old mentions and non-space suffix remain protected');
}

run().catch(error => { console.error(error); process.exitCode = 1; });
