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
  console.log('PASS: receipt confirms only a new matching file in the same draft');
})().catch(error => { console.error(error); process.exitCode = 1; });
