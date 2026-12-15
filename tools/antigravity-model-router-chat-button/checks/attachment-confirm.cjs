/** Isolated Lexical receipt checks; no actual IDE, draft, or network access. */
const assert = require('node:assert/strict');
const { createDraftSpacing } = require('../extension/draft-spacing.cjs');
const expected = 'file:///fixture/project/.ai/model-router.md';
const nodes = new Map();
const api = { getEditorState: () => ({ _nodeMap: nodes }), update() {}, read(fn) { fn(); } };
const root = { __lexicalEditor: api };
global.document = { querySelectorAll: () => [root] };
global.location = { pathname: '/fixture' };
const mention = (key, uri) => ({ getType: () => 'contextScopeItemMention', getKey: () => key,
  __data: { data: JSON.stringify({ file: { absoluteUri: uri } }) } });

(async () => {
  const service = createDraftSpacing();
  nodes.set('existing', mention('existing', 'file:///fixture/old.md'));
  const before = { ...service.capture(), route: '/fixture' };
  assert.equal(await service.confirmFile(before, expected, 0), false);
  nodes.set('new', mention('new', expected));
  assert.equal(await service.confirmFile(before, expected, 0), true);
  assert.equal(await service.confirmFile(before, 'file:///fixture/other.md', 0), false);
  location.pathname = '/different';
  assert.equal(await service.confirmFile(before, expected, 0), false);
  location.pathname = '/fixture';
  nodes.delete('existing');
  assert.equal(await service.confirmFile(before, expected, 0), false);
  // Diagnostics: every failure of capture() must explain itself; capture() itself stays strict.
  const realQuery = document.querySelectorAll;
  assert.equal(service.why(), 'state_unreadable', 'a single valid editor reports state_unreadable only if capture failed');
  document.querySelectorAll = () => [];
  assert.equal(service.capture(), undefined); assert.equal(service.why(), 'editor_count_0');
  document.querySelectorAll = () => [root, root];
  assert.equal(service.capture(), undefined); assert.equal(service.why(), 'editor_count_2_usable_0[v0l1,v0l1]');
  document.querySelectorAll = () => [{}];
  assert.equal(service.capture(), undefined); assert.equal(service.why(), 'lexical_missing');
  // Several composers (e.g. multi-root/other-workspace conversation): only the usable one is trusted.
  const live = { __lexicalEditor: api, getClientRects: () => [{}], getAttribute: () => null };
  const hidden = { __lexicalEditor: api, getClientRects: () => [], getAttribute: () => null };
  const disabled = { __lexicalEditor: api, getClientRects: () => [{}], getAttribute: name => (name === 'aria-disabled' ? 'true' : null) };
  document.querySelectorAll = () => [hidden, live];
  assert.deepEqual(service.capture(), { mentions: ['new'] });
  document.querySelectorAll = () => [live, disabled, hidden];
  assert.deepEqual(service.capture(), { mentions: ['new'] });
  document.querySelectorAll = () => [live, { ...live }];
  assert.equal(service.capture(), undefined, 'two usable composers stay ambiguous and fail closed');
  assert.equal(service.why(), 'editor_count_2_usable_2[v1l1,v1l1]');
  document.querySelectorAll = realQuery;
  assert.deepEqual(service.capture(), { mentions: ['new'] });
  console.log('PASS: receipt confirms only a new matching file in the same draft; capture failures report a reason');
})().catch(error => { console.error(error); process.exitCode = 1; });
