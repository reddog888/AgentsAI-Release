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

console.log('PASS: Anti IDE discovery, ancestry cycle protection, and workspace scoping verified');

