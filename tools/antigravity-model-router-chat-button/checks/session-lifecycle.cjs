/**
 * Offline Anti IDE session/discovery tests. No CDP/network, prompt or real draft change.
 * Run: node tools/antigravity-model-router-chat-button/checks/session-lifecycle.cjs
 */
const assert = require('node:assert/strict');
const path = require('node:path');
const { isIdeTarget, chatWorkspace, belongsTo, matchesWorkspace } = require('../extension/host/ide-target.cjs');

const appRoot = 'C:/Users/test/AppData/Local/Programs/Antigravity IDE/resources/app';
const workbenchUrl = 'vscode-file://vscode-app/C:/Users/test/AppData/Local/Programs/Antigravity%20IDE/resources/app/out/vs/code/electron-browser/workbench/workbench.html';
const chatUrl = 'http://127.0.0.1:50698/?extensionView=true&extensionVariant=vs-code&hostVersion=0.0.1&ideVersion=1.107.0&useWebSocket=true&workspaceUri=file%3A%2F%2F%2FD%3A%2Fproject';

// 1. Workbench matcher tests
assert.equal(isIdeTarget({ type: 'page', url: workbenchUrl, webSocketDebuggerUrl: 'ws://127.0.0.1:9337/page' }, appRoot), true);
assert.equal(isIdeTarget({ type: 'page', url: workbenchUrl.replace('Antigravity%20IDE', 'VSCode'), webSocketDebuggerUrl: 'ws://127.0.0.1:9337/page' }, appRoot), false);
assert.equal(isIdeTarget({ type: 'iframe', url: workbenchUrl, webSocketDebuggerUrl: 'ws://127.0.0.1:9337/page' }, appRoot), false);

// 2. Chat workspace matcher tests
assert.equal(chatWorkspace({ type: 'iframe', url: chatUrl }), 'file:///D:/project');
assert.equal(chatWorkspace({ type: 'page', url: chatUrl }), undefined);
assert.equal(chatWorkspace({ type: 'iframe', url: chatUrl.replace('127.0.0.1', '192.168.1.1') }), undefined);
assert.equal(chatWorkspace({ type: 'iframe', url: chatUrl.replace('vs-code', 'browser') }), undefined);
assert.equal(chatWorkspace({ type: 'iframe', url: chatUrl.replace('extensionView=true', 'extensionView=false') }), undefined);

// 3. Ancestry checks
const parents = new Map([
  ['chat', 'inner'],
  ['inner', 'webview'],
  ['webview', 'root']
]);
assert.equal(belongsTo('chat', 'root', parents), true);
assert.equal(belongsTo('chat', 'other-root', parents), false);
// Cycle protection
const cyclicParents = new Map([
  ['a', 'b'],
  ['b', 'a']
]);
assert.equal(belongsTo('a', 'root', cyclicParents), false);

// 4. Workspace matching
const mockVscode = {
  Uri: {
    parse: str => ({ scheme: 'file', fsPath: path.resolve(decodeURIComponent(new URL(str).pathname).replace(/^\/([a-zA-Z]:)/, '$1')) })
  },
  workspace: {
    workspaceFolders: [
      { uri: { fsPath: path.resolve('D:/project') } }
    ]
  }
};
assert.equal(matchesWorkspace(mockVscode, 'file:///D%3A/project'), true);
assert.equal(matchesWorkspace(mockVscode, 'file:///D%3A/other-project'), false);

// 5. Missing-document click must unlock host busy & renderer button immediately even if showWarningMessage never resolves
(async () => {
  const Module = require('node:module');
  const origLoad = Module._load;
  const evalCalls = [];
  const warnings = [];
  const statusMessages = [];
  let eventListener;
  const clientMock = {
    closed: false,
    onEvent(fn) { eventListener = fn; },
    async call(method, params) {
      if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'chat', parentId: 'root' } } };
      if (method === 'Runtime.evaluate') {
        evalCalls.push(params.expression);
        if (params.expression === 'globalThis.vscodeWindowId') return { result: { value: 1 } };
        if (params.expression === 'location.href') return { result: { value: chatUrl } };
        if (params.expression.includes('installComposerButton')) return { result: { value: { installed: true, buttons: 1 } } };
        return { result: { value: true } };
      }
      return {};
    },
    close() { this.closed = true; }
  };

  Module._load = function (request, parent, isMain) {
    if (request === 'node:http') {
      return {
        request(_opts, cb) {
          const req = {
            on() { return req; },
            write() {},
            destroy() {},
            end() {
              const res = {
                statusCode: 404,
                on(ev, fn) { if (ev === 'data') fn('{}'); if (ev === 'end') fn(); return res; }
              };
              if (cb) queueMicrotask(() => cb(res));
            }
          };
          return req;
        }
      };
    }
    if (request === '../cdp-client.cjs') {
      return {
        listTargets: async () => [
          { id: 'root', type: 'page', url: workbenchUrl, webSocketDebuggerUrl: 'ws://127.0.0.1:9337/root' },
          { id: 'chat-frame', type: 'iframe', url: chatUrl, webSocketDebuggerUrl: 'ws://127.0.0.1:9337/chat' }
        ],
        connect: async (url) => ({
          closed: false,
          onEvent(fn) { if (String(url).endsWith('/chat')) eventListener = fn; },
          async call(method, params) { return clientMock.call(method, params); },
          close() { this.closed = true; }
        })
      };
    }
    if (request === './settings-injector.cjs') {
      return { syncSettingsAccount: async () => {}, disposeSettingsInjector: () => {} };
    }
    return origLoad.apply(this, arguments);
  };

  try {
    const { createIdeSession } = require('../extension/host/ide-session.cjs');
    const missingErr = Object.assign(new Error('Fixture missing'), { code: 'FileNotFound' });
    const sessionVscode = {
      FileType: { File: 1 },
      env: { appRoot },
      Uri: {
        parse: mockVscode.Uri.parse,
        file: p => ({ fsPath: path.resolve(p), toString() { return 'file:///' + this.fsPath.replaceAll('\\', '/'); } }),
        joinPath: (base, ...parts) => ({ fsPath: path.join(base.fsPath, ...parts), toString() { return 'file:///' + path.join(base.fsPath, ...parts).replaceAll('\\', '/'); } })
      },
      workspace: {
        isTrusted: true,
        workspaceFolders: [{ name: 'project', uri: { fsPath: path.resolve('D:/project') } }],
        getConfiguration: () => ({ get: (_k, def) => def }),
        fs: { stat: async () => { throw missingErr; }, readFile: async () => { throw missingErr; } }
      },
      window: {
        state: { focused: true },
        setStatusBarMessage(msg) { statusMessages.push(msg); },
        showWarningMessage(msg) { warnings.push(msg); return new Promise(() => {}); },
        showErrorMessage(msg) { warnings.push(msg); return new Promise(() => {}); }
      },
      commands: { getCommands: async () => ['antigravity.addContext'] }
    };
    const output = { info() {}, warn() {}, error() {} };
    const session = createIdeSession(sessionVscode, {}, output, 1);
    session.start();
    await new Promise(r => setTimeout(r, 40));

    const injectExpr = evalCalls.find(e => e.includes('owner'));
    const ownerMatch = injectExpr.match(/"owner":"([^"]+)"/);
    assert.ok(ownerMatch, 'session must have injected button owner');

    evalCalls.length = 0;
    eventListener({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agentsfullaiAttachModelRouter',
        payload: JSON.stringify({ owner: ownerMatch[1], requestId: 'req-missing-1', documentId: 'skill' })
      }
    });
    await new Promise(r => setTimeout(r, 40));

    assert.equal(session.isBusy(), false, 'host busy flag must release immediately even when showWarningMessage never resolves');
    const completeExpr = evalCalls.find(e => e.includes('complete("req-missing-1"'));
    assert.ok(completeExpr, 'renderer complete() must be evaluated immediately without waiting for toast (X)');
    assert.match(completeExpr, /"status":"error"/);
    assert.equal(warnings.length, 1);
    assert.equal(statusMessages.length, 1);
    await session.dispose();
  } finally {
    Module._load = origLoad;
  }

  console.log('PASS: Anti IDE discovery, ancestry cycle protection, workspace scoping, and non-blocking missing-doc error unlock verified');
})().catch(err => { console.error(err); process.exitCode = 1; });

