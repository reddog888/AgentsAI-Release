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

  const httpCalls = [];
  let lockNextMutation = false;
  let simulateOffline = false;
  let stickyId = 'acc-claude-1';
  const modelConfigs = {
    gemini: { provider: 'gemini', modelId: 'auto', reasoningStep: 3 },
    openai: { provider: 'openai', modelId: 'gpt-5.4', reasoningStep: 3 },
    claude: { provider: 'claude', modelId: 'claude-sonnet-4-6', reasoningStep: 4 }
  };

  Module._load = function (request, parent, isMain) {
    if (request === 'node:http') {
      return {
        request(opts, cb) {
          let reqBody = '';
          const req = {
            on() { return req; },
            write(chunk) { reqBody += String(chunk); },
            destroy() {},
            end() {
              httpCalls.push({ method: opts.method, path: opts.path, body: reqBody, headers: opts.headers });
              let statusCode = 404;
              let bodyObj = {};
              if (opts.method === 'GET' && opts.path === '/api/accounts?skip_live=1') {
                if (simulateOffline) {
                  statusCode = 503;
                  bodyObj = { error: 'Offline' };
                } else {
                  statusCode = 200;
                  bodyObj = {
                    accounts: [
                      { id: 'acc-gpt-1', provider: 'openai', label: 'API 10$', email: '', execution_mode: 'api', status: 'active', is_sticky: stickyId === 'acc-gpt-1', is_provider_sticky: true },
                      { id: 'acc-gpt-cli', provider: 'openai', label: 'Codex CLI', email: '', execution_mode: 'cli', status: 'active', is_sticky: false, is_provider_sticky: false },
                      { id: 'acc-claude-1', provider: 'claude', label: 'Mwapi', email: '', execution_mode: 'api', status: 'active', is_sticky: stickyId === 'acc-claude-1', is_provider_sticky: true }
                    ]
                  };
                }
              } else if (opts.method === 'GET' && opts.path === '/api/models') {
                statusCode = 200;
                bodyObj = {
                  ok: true,
                  models: [
                    { id: 'auto', provider: 'openai', name: 'Mặc định (Auto)', supports_reasoning: false, transports: { web: { wireSlug: 'auto' }, api: { wireSlug: 'auto' } } },
                    { id: 'gpt-5.4', provider: 'openai', name: 'GPT-5.4', supports_reasoning: true, default_effort: 'medium', transports: { api: { reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'] }, ide: { wireSlug: 'gpt-5.4' } } },
                    { id: 'claude-sonnet-4-6', provider: 'claude', name: 'Claude Sonnet 4.6', supports_reasoning: true, default_effort: 'high', transports: { api: { reasoningEfforts: ['low', 'medium', 'high', 'max'] } } }
                  ]
                };
              } else if (opts.method === 'GET' && opts.path.startsWith('/api/accounts/model-config?provider=')) {
                const prov = opts.path.split('provider=')[1];
                statusCode = 200;
                bodyObj = { success: true, provider: prov, config: modelConfigs[prov] };
              } else if (opts.method === 'POST' && opts.path.startsWith('/api/accounts/') && opts.path.endsWith('/switch')) {
                if (lockNextMutation) {
                  lockNextMutation = false;
                  statusCode = 409;
                  bodyObj = { success: false, code: 'ACCOUNT_MUTATION_LOCKED', error: 'Đang có tác vụ hoạt động.' };
                } else {
                  stickyId = decodeURIComponent(opts.path.slice('/api/accounts/'.length, -'/switch'.length));
                  statusCode = 200;
                  bodyObj = { success: true, active_id: stickyId };
                }
              } else if (opts.method === 'POST' && opts.path === '/api/accounts/model-config') {
                const parsed = JSON.parse(reqBody || '{}');
                if (lockNextMutation) {
                  lockNextMutation = false;
                  statusCode = 409;
                  bodyObj = { success: false, code: 'ACCOUNT_MUTATION_LOCKED', error: 'Đang có tác vụ hoạt động.' };
                } else {
                  modelConfigs[parsed.provider] = { provider: parsed.provider, ...parsed.config };
                  if (parsed.activateProvider && parsed.provider === 'gemini') {
                    statusCode = 200;
                    bodyObj = { success: true, provider: 'gemini', activated: false, warningCode: 'PROVIDER_PIN_MISSING', warning: 'Chưa ghim GEMINI trên Web Local.', config: modelConfigs.gemini };
                  } else {
                    if (parsed.activateProvider && parsed.provider === 'openai') stickyId = 'acc-gpt-1';
                    if (parsed.activateProvider && parsed.provider === 'claude') stickyId = 'acc-claude-1';
                    statusCode = 200;
                    bodyObj = { success: true, provider: parsed.provider, activated: Boolean(parsed.activateProvider), active_id: stickyId, config: modelConfigs[parsed.provider] };
                  }
                }
              }
              const payloadStr = JSON.stringify(bodyObj);
              const res = {
                statusCode,
                on(ev, fn) { if (ev === 'data') fn(payloadStr); if (ev === 'end') fn(); return res; }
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
    const fs = require('node:fs');
    const os = require('node:os');
    const {
      createIdeSession,
      normalizeWorkspaceKey,
      readRouterModeState,
      writeRouterModeState
    } = require('../extension/host/ide-session.cjs');
    const routerModeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'afai-router-mode-'));
    assert.equal(normalizeWorkspaceKey('d:/project/'), normalizeWorkspaceKey('D:\\project'));
    assert.equal(readRouterModeState('D:/project', routerModeRoot).enabled, false);
    const persisted = writeRouterModeState('d:/project', true, routerModeRoot);
    assert.equal(persisted.enabled, true);
    assert.equal(readRouterModeState('D:\\project', routerModeRoot).enabled, true);
    writeRouterModeState('D:\\project', false, routerModeRoot);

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
    const session = createIdeSession(sessionVscode, { routerModeRoot }, output, 1);
    session.start();
    await new Promise(r => setTimeout(r, 40));

    const injectExpr = evalCalls.find(e => e.includes('owner'));
    const ownerMatch = injectExpr.match(/"owner":"([^"]+)"/);
    assert.ok(ownerMatch, 'session must have injected button owner');
    assert.match(injectExpr, /"id":"acc-gpt-cli"[^}]*"execution_mode":"cli","transport":"ide"/,
      'cli execution_mode must normalize to transport ide while preserving cli badge');
    assert.match(injectExpr, /"id":"auto","provider":"openai"[^}]*"supportedTransports":\["web"\]/,
      'builtin auto model must only list web in supportedTransports');
    assert.match(injectExpr, /"id":"gpt-5\.4"[^}]*"ide":\["low","medium","high"\]/,
      'ide transport without explicit reasoningEfforts must default to [low, medium, high] matching model-engine.js');

    evalCalls.length = 0;
    eventListener({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agentsfullaiAttachModelRouter',
        payload: JSON.stringify({ owner: ownerMatch[1], action: 'set_router_mode', enabled: true, seq: 1 })
      }
    });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(readRouterModeState('D:/project', routerModeRoot).enabled, true);
    const modAckExpr = evalCalls.find(e => /updateRouterMode\(true,\s*\d+,\s*'saved',\s*1\)/.test(e));
    assert.ok(modAckExpr, 'renderer updateRouterMode() must be evaluated after persisting set_router_mode');

    // Test select_router_target: set_model with activateProvider (200) -> updates model-config & switches active sticky to provider pin
    evalCalls.length = 0;
    eventListener({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agentsfullaiAttachModelRouter',
        payload: JSON.stringify({ owner: ownerMatch[1], action: 'select_router_target', subAction: 'set_model', provider: 'openai', modelId: 'gpt-5.4', reasoningStep: 5, seq: 2 })
      }
    });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(stickyId, 'acc-gpt-1', 'Selecting model in IDE must activate that provider pinned account');
    assert.equal(modelConfigs.openai.reasoningStep, 5);
    assert.ok(evalCalls.find(e => e.includes('applyRouterMutationResult(') && e.includes('"ok":true')));

    // Test 409 ACCOUNT_MUTATION_LOCKED -> shows non-blocking warning and rolls back via ok:false
    evalCalls.length = 0;
    lockNextMutation = true;
    const warningsBeforeLock = warnings.length;
    eventListener({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agentsfullaiAttachModelRouter',
        payload: JSON.stringify({ owner: ownerMatch[1], action: 'select_router_target', subAction: 'set_model', provider: 'claude', modelId: 'claude-sonnet-4-6', reasoningStep: 4, seq: 3 })
      }
    });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(stickyId, 'acc-gpt-1', '409 lock must not mutate sticky account');
    assert.equal(warnings.length, warningsBeforeLock + 1, '409 lock must surface warning message');
    assert.ok(evalCalls.find(e => e.includes('applyRouterMutationResult(') && e.includes('"ok":false')));

    // Test PROVIDER_PIN_MISSING (activated:false) -> saves model-config, warns user, preserves prior routerMode (OFF)
    writeRouterModeState('D:/project', false, routerModeRoot);
    evalCalls.length = 0;
    const warningsBeforeUnpinned = warnings.length;
    eventListener({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agentsfullaiAttachModelRouter',
        payload: JSON.stringify({ owner: ownerMatch[1], action: 'select_router_target', subAction: 'set_model', provider: 'gemini', modelId: 'auto', reasoningStep: 3, seq: 4 })
      }
    });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(readRouterModeState('D:/project', routerModeRoot).enabled, false, 'Unpinned provider must not flip Mod ON');
    assert.equal(warnings.length, warningsBeforeUnpinned + 1, 'Unpinned provider must surface warning');
    assert.ok(evalCalls.find(e => e.includes('applyRouterMutationResult(') && e.includes('"enabled":false')));

    // Test offline -> recovery on refresh_router_catalog updates lastRouterCatalogJson cleanly without sticking offline
    evalCalls.length = 0;
    simulateOffline = true;
    eventListener({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agentsfullaiAttachModelRouter',
        payload: JSON.stringify({ owner: ownerMatch[1], action: 'refresh_router_catalog' })
      }
    });
    await new Promise(r => setTimeout(r, 30));
    assert.ok(evalCalls.find(e => e.includes('updateRouterCatalog(') && e.includes('"available":false')),
      'Offline refresh_router_catalog must report available:false to renderer');
    evalCalls.length = 0;
    simulateOffline = false;
    eventListener({
      method: 'Runtime.bindingCalled',
      params: {
        name: '__agentsfullaiAttachModelRouter',
        payload: JSON.stringify({ owner: ownerMatch[1], action: 'refresh_router_catalog' })
      }
    });
    await new Promise(r => setTimeout(r, 30));
    assert.ok(evalCalls.find(e => e.includes('updateRouterCatalog(') && e.includes('"available":true')),
      'Recovery refresh_router_catalog must restore available:true cleanly');

    evalCalls.length = 0;
    const warningsBeforeMissing = warnings.length;
    const statusBeforeMissing = statusMessages.length;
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
    assert.equal(warnings.length, warningsBeforeMissing + 1);
    assert.equal(statusMessages.length, statusBeforeMissing + 1);
    await session.dispose();
    fs.rmSync(routerModeRoot, { recursive: true, force: true });
  } finally {
    Module._load = origLoad;
  }

  console.log('PASS: Anti IDE discovery, ancestry cycle protection, workspace scoping, and non-blocking missing-doc error unlock verified');
})().catch(err => { console.error(err); process.exitCode = 1; });


// 6. "Apply Workspace Changes" must also work from an unrelated project via the remembered AgentsFullAI root.
(async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { findWorkspaceSource } = require('../extension/host/workspace-reload.cjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'afai-source-'));
  const makeRoot = (name, manifest) => {
    const root = path.join(tmp, name);
    const ext = path.join(root, 'tools', 'antigravity-model-router-chat-button', 'extension');
    fs.mkdirSync(ext, { recursive: true });
    fs.writeFileSync(path.join(ext, 'package.json'), JSON.stringify(manifest));
    return { root, ext };
  };
  const valid = { name: 'model-router-chat-button', publisher: 'agentsfullai-local' };
  const registry = (scriptRoot) => {
    const file = path.join(tmp, `registry-${Math.random().toString(16).slice(2)}.json`);
    fs.writeFileSync(file, JSON.stringify({ scriptRoot }));
    return file;
  };
  const vscodeFor = (...folders) => ({
    workspace: { workspaceFolders: folders.map(fsPath => ({ name: path.basename(fsPath), uri: { fsPath } })) },
    window: { showQuickPick: async () => { throw new Error('QuickPick must not open for a single source'); } }
  });
  try {
    const afai = makeRoot('AgentsFullAI', valid);
    const other = path.join(tmp, 'OtherProject'); fs.mkdirSync(other);
    // Another project open + remembered root -> falls back to the remembered AgentsFullAI source.
    assert.equal(await findWorkspaceSource(vscodeFor(other), registry(afai.root)), afai.ext);
    // An open workspace that has the source always wins over the remembered root.
    const local = makeRoot('LocalCopy', valid);
    assert.equal(await findWorkspaceSource(vscodeFor(local.root), registry(afai.root)), local.ext);
    // No source anywhere / missing registry / foreign manifest -> explicit error, never a guess.
    await assert.rejects(findWorkspaceSource(vscodeFor(other), path.join(tmp, 'missing.json')), /Không tìm thấy/);
    const foreign = makeRoot('Foreign', { name: 'something-else', publisher: 'someone' });
    await assert.rejects(findWorkspaceSource(vscodeFor(other), registry(foreign.root)), /Không tìm thấy/);
    await assert.rejects(findWorkspaceSource(vscodeFor(other), registry('relative/path')), /Không tìm thấy/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('PASS: Apply Workspace Changes falls back to the remembered AgentsFullAI root only when no open workspace has the source');
})().catch(err => { console.error(err); process.exitCode = 1; });
