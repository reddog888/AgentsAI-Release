/** Offline ownership/lifecycle tests. No IDE connection, draft change or AI prompt. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const shared = path.join(__dirname, '../antigravity-model-router-chat-button/extension');
const root = 'C:/VSCode/resources/app';
const rootUrl = 'vscode-file://vscode-app/C:/VSCode/resources/app/out/vs/code/electron-browser/workbench/workbench.html';
const chatUrl = 'http://127.0.0.1:54355/c/1234-abcd?extensionView=true&extensionVariant=vs-code&workspaceUri=file%3A%2F%2F%2FD%3A%2Fproject';
const targets = [
  { id: 'root', type: 'page', url: rootUrl, webSocketDebuggerUrl: 'root' },
  { id: 'wrapper', type: 'iframe', url: 'vscode-webview://wrapper/index.html', webSocketDebuggerUrl: 'wrapper' },
  { id: 'chat', type: 'iframe', url: chatUrl, webSocketDebuggerUrl: 'chat' }
];
const clients = [], calls = [], logs = [], errors = [], timers = new Map();
let identity = 1, rendererIdentity = 1, parentRoot = 'root', location = chatUrl;
let owner, injected = 0, serial = 0, normalizations = 0, discoveries = 0, pendingDiscovery;
let pauseDiscovery = false;
function connection(id) {
  const client = { closed: false, listener: null,
    close() { this.closed = true; }, onEvent(fn) { this.listener = fn; },
    async call(method, params) {
      if (method === 'Page.getFrameTree') return { frameTree: id === 'wrapper'
        ? { frame: { id: 'wrapper', parentId: parentRoot }, childFrames: [{ frame: { id: 'inner', parentId: 'wrapper' } }] }
        : { frame: { id, parentId: 'inner' } } };
      if (method !== 'Runtime.evaluate') return {};
      let value;
      if (params.expression === 'globalThis.vscodeWindowId') value = identity;
      else if (params.expression === 'location.href') value = location;
      else if (params.expression.includes('const rendererWindowId')) {
        const frame = { URL, location: { href: location }, vscodeWindowId: rendererIdentity,
          __APP_CONFIG__: { productName: 'antigravity' } };
        value = vm.runInNewContext(params.expression, frame);
        assert.equal(frame.vscodeWindowId, rendererIdentity);
        if (value.installed) { injected++; owner = params.expression.match(/"owner":"([^"]+)"/)[1]; }
      } else if (params.expression.includes('().capture()')) value = { mentions: [], route: '/c/1234-abcd' };
      else if (params.expression.includes('().normalize(')) { normalizations++; value = { normalized: false }; }
      else if (params.expression.includes(' ? -2 : ')) value = new URL(location).searchParams.get('workspaceUri') === 'file:///D:/project' ? 1 : -2;
      else value = 1;
      return { result: { value } };
    }
  };
  clients.push({ id, client }); return client;
}
const moduleStub = { exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'composer-session.cjs'), 'utf8'), {
  module: moduleStub, __dirname, URL, Promise,
  setTimeout(fn) { const token = { id: ++serial, unref() {} }; timers.set(token, fn); return token; },
  clearTimeout(token) { timers.delete(token); },
  require(name) {
    if (name === './cdp-client.cjs') return { listTargets: async () => {
      discoveries++;
      if (pauseDiscovery) await new Promise(resolve => { pendingDiscovery = resolve; });
      return targets;
    }, connect: async id => connection(id) };
    if (name === './composer-button.cjs') return { installComposerButton: function installComposerButton(options) {
      return { installed: globalThis.vscodeWindowId === options.windowId, buttons: 1 };
    } };
    if (name === 'node:fs') return { readFileSync: () => fs.readFileSync(path.join(shared, 'ui/composer.css'), 'utf8') };
    if (name === './draft-spacing.cjs') return require('./draft-spacing.cjs');
    if (name.startsWith('./')) return require(path.join(shared, name.includes('composer-view') ? 'ui/composer-view.cjs' : name.slice(2)));
    return require(name);
  }
});
const { isWorkbench, chatWorkspace, belongsTo, createComposerSession, matchesWorkspace } = moduleStub.exports;
const drain = async () => { for (let i = 0; i < 4; i++) await new Promise(setImmediate); };
async function tick() {
  assert.equal(timers.size, 1);
  const [token, callback] = timers.entries().next().value;
  timers.delete(token); callback(); await drain();
}
async function main() {
  assert.equal(isWorkbench(targets[0], root), true);
  assert.equal(isWorkbench({ ...targets[0], url: rootUrl.replace('VSCode', 'Antigravity') }, root), false);
  assert.equal(chatWorkspace(targets[2]), 'file:///D:/project');
  for (const url of [chatUrl.replace('127.0.0.1', 'example.com'), chatUrl.replace('/c/1234-abcd', '/settings-standalone'), chatUrl.replace('vs-code', 'other')]) {
    assert.equal(chatWorkspace({ type: 'iframe', url }), undefined);
  }
  assert.equal(belongsTo('a', 'root', new Map([['a', 'b'], ['b', 'root']])), true);
  assert.equal(belongsTo('a', 'root', new Map([['a', 'b'], ['b', 'a']])), false);
  const vscode = { env: { appRoot: root },
    Uri: { parse(value) { const url = new URL(value); return { scheme: url.protocol.slice(0, -1), fsPath: decodeURIComponent(url.pathname).replace(/^\/(?=[a-z]:)/i, '') }; } },
    workspace: { isTrusted: true, workspaceFolders: [{ uri: { fsPath: 'D:/project' } }] }, window: {
    state: { focused: true }, showErrorMessage: async text => errors.push(text),
    createOutputChannel: () => ({ appendLine: text => logs.push(text), dispose() {} })
  } };
  assert.equal(matchesWorkspace(vscode, 'file:///d%3A/project'), true);
  assert.equal(matchesWorkspace(vscode, 'file:///D:/project-other'), false);
  assert.equal(matchesWorkspace(vscode, 'https://example.com/project'), false);
  const context = { logUri: { path: '/logs/window1/exthost/output' } };
  const session = createComposerSession(vscode, context, async (id, workspace, options) => {
    calls.push({ id, workspace });
    const spacingNormalized = await session.normalizeSpacing(options.spacingBefore);
    return { status: 'attached', id, spacingNormalized };
  });
  await drain(); assert.equal(injected, 1);
  const discoveryCount = discoveries;
  await tick(); await tick();
  assert.equal(discoveries, discoveryCount); assert.equal(injected, 1);
  const client = clients.find(item => item.id === 'chat').client;
  const event = (requestId, documentId = 'model-router', requestOwner = owner) => ({ method: 'Runtime.bindingCalled', params: { name: '__agentsfullaiVscodeDocument', payload: JSON.stringify({ owner: requestOwner, requestId, documentId }) } });
  client.listener(event('one')); client.listener(event('one')); await drain();
  assert.equal(calls.length, 1); assert.equal(calls[0].workspace, 'file:///D:/project');
  assert.equal(normalizations, 1); // false is a safe no-op, never a second formatting attempt.
  const snapshot = await session.captureSpacing();
  assert.equal(await session.normalizeSpacing({ ...snapshot, owner: 'another-frame' }), false);
  assert.equal(await session.normalizeSpacing({ ...snapshot, workspace: 'file:///D:/other' }), false);
  assert.equal(normalizations, 1);
  client.listener(event('two', 'other')); client.listener(event('three', 'model-router', 'wrong-owner')); await drain(); assert.equal(calls.length, 1);
  location = chatUrl.replace('D%3A%2Fproject', 'D%3A%2Fother'); client.listener(event('four')); await drain(); assert.equal(calls.length, 1); assert.equal(errors.length, 1);
  location = chatUrl; vscode.window.state.focused = false; client.listener(event('five')); await drain(); assert.equal(calls.length, 1);
  session.dispose(); await drain(); assert.equal(timers.size, 0); assert.equal(client.closed, true);
  identity = 2; injected = 0;
  const rejected = createComposerSession(vscode, context, async () => { throw new Error('Must not attach'); });
  await drain(); assert.equal(injected, 0); rejected.dispose(); await drain(); assert.equal(timers.size, 0);
  const secondContext = { logUri: { path: '/logs/window2/exthost/output' } };
  const second = createComposerSession(vscode, secondContext, async () => { throw new Error('No click expected'); });
  await drain(); assert.equal(injected, 1); // Host 2, Google-local renderer ID 1.
  let secondClient = clients.filter(item => item.id === 'chat').at(-1).client;
  secondClient.listener({ method: 'Runtime.executionContextsCleared' });
  await tick(); assert.equal(injected, 2);
  await tick(); assert.equal(injected, 2);
  secondClient.close();
  const beforeReconnect = discoveries;
  await tick(); assert.equal(injected, 3); assert.equal(discoveries, beforeReconnect + 1);
  secondClient = clients.filter(item => item.id === 'chat').at(-1).client;
  location = chatUrl.replace('D%3A%2Fproject', 'D%3A%2Fother');
  await tick(); assert.equal(secondClient.closed, true); assert.equal(injected, 3);
  await second.dispose(); assert.equal(timers.size, 0); location = chatUrl;
  injected = 0; parentRoot = 'other-root';
  const foreign = createComposerSession(vscode, secondContext, async () => {});
  await drain(); assert.equal(injected, 0); await foreign.dispose(); parentRoot = 'root';
  targets.push({ ...targets[2], id: 'duplicate', webSocketDebuggerUrl: 'duplicate' });
  const ambiguous = createComposerSession(vscode, secondContext, async () => {});
  await drain(); assert.equal(injected, 0); await ambiguous.dispose(); targets.pop();
  rendererIdentity = undefined;
  const noIdentity = createComposerSession(vscode, secondContext, async () => {});
  await drain(); assert.equal(injected, 0); await noIdentity.dispose(); rendererIdentity = 1;
  const untrusted = createComposerSession(vscode, secondContext, async () => {});
  await drain(); assert.equal(injected, 1);
  vscode.workspace.isTrusted = false; await tick();
  assert.equal(clients.filter(item => item.id === 'chat').at(-1).client.closed, true);
  await untrusted.dispose(); vscode.workspace.isTrusted = true;
  for (const hostId of [3, 8]) {
    identity = hostId; injected = 0;
    const later = createComposerSession(vscode, { logUri: { path: `/logs/window${hostId}/exthost/output` } }, async () => {});
    await drain(); assert.equal(injected, 1); await later.dispose();
  }
  injected = 0; pauseDiscovery = true;
  const closing = createComposerSession(vscode, secondContext, async () => {});
  const disposed = closing.dispose(); pendingDiscovery(); await disposed; await drain();
  assert.equal(injected, 0); assert.equal(timers.size, 0);
  assert.ok(clients.every(item => item.client.closed));
  console.log('PASS: multi-window/local-ID separation, ancestry, project/ambiguity guards, bounded heartbeat, reload and shutdown cleanup');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
