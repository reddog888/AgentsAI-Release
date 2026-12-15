const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { listTargets, connect } = require('./cdp-client.cjs');
const { installComposerButton } = require('./composer-button.cjs');
const { createComposerView } = require('./composer-view.cjs');
const { DOCUMENTS } = require('./instruction-controller.cjs');
const { createDraftSpacing } = require('./draft-spacing.cjs');
const KEY = '__agentsfullaiComposerButton';
const BINDING = '__agentsfullaiVscodeDocument';
const DEFAULT_PORT = 9338;
const cssText = fs.readFileSync(path.join(__dirname, 'layouts/vscode.css'), 'utf8');

function getPort(vscode) {
  try {
    const cfg = vscode?.workspace?.getConfiguration?.('agentsfullai.vscode');
    return Number(cfg?.get?.('debugPort', DEFAULT_PORT)) || DEFAULT_PORT;
  } catch { return DEFAULT_PORT; }
}

/** Exact local workbench check; never attach to Anti IDE, a browser or another install. */
function isWorkbench(target, appRoot) {
  try {
    const url = new URL(target.url);
    const expected = path.join(appRoot, 'out/vs/code/electron-browser/workbench/workbench.html');
    return target.type === 'page' && url.protocol === 'vscode-file:' && url.hostname === 'vscode-app' &&
      decodeURIComponent(url.pathname).replace(/^\/(?=[a-z]:)/i, '').replaceAll('\\', '/').toLowerCase() === expected.replaceAll('\\', '/').toLowerCase();
  } catch { return false; }
}

/** Match only the Google local chat iframe, not settings, artifacts or unrelated pages. */
function chatWorkspace(target) {
  try {
    const url = new URL(target.url);
    if (target.type !== 'iframe' || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' ||
        !url.port || url.username || url.password || url.searchParams.get('extensionVariant') !== 'vs-code' ||
        url.searchParams.get('extensionView') !== 'true' || !/^\/(?:c\/[0-9a-f-]+)?\/?$/i.test(url.pathname)) return;
    return url.searchParams.get('workspaceUri') || undefined;
  } catch { return; }
}

/** Check ancestry with cycle protection, including intermediate frames inside a webview. */
function belongsTo(frameId, rootId, parents) {
  const seen = new Set();
  while (frameId && !seen.has(frameId)) {
    if (frameId === rootId) return true;
    seen.add(frameId); frameId = parents.get(frameId);
  }
  return false;
}

/** Match the frame's explicit project to this host; ancestry alone is not a project grant. */
function matchesWorkspace(vscode, uri) {
  try {
    const key = value => path.resolve(value).replaceAll('\\', '/').toLowerCase();
    const parsed = vscode.Uri.parse(uri);
    if (parsed.scheme !== 'file') return false;
    return (vscode.workspace.workspaceFolders || []).some(folder => key(folder.uri.fsPath) === key(parsed.fsPath));
  } catch { return false; }
}

/**
 * Own a bounded, loopback-only connection for this extension host's exact window.
 * Reuses the Anti IDE DOM/menu implementation unchanged. A small 4-second renewal
 * keeps its 16-second ownership lease; no repeated DOM scan or HTTP discovery while connected.
 * @param {typeof import('vscode')} vscode
 * @param {import('vscode').ExtensionContext} context
 * @param {(id: string, workspaceUri?: string, options?: object) => Promise<object>} attach
 */
function createComposerSession(vscode, context, attach) {
  const log = vscode.window.createOutputChannel('AgentsFullAI Composer');
  const windowId = Number(context.logUri?.path?.match(/\/window(\d+)\//)?.[1]);
  let stopped = false, timer, work, entry, status, attempts = 0;
  function report(text) { if (status !== text) { status = text; log.appendLine(text); } }
  async function evaluate(client, expression) {
    const result = await client.call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error('Composer evaluation failed; no attachment sent.');
    return result.result?.value;
  }
  async function release(current) {
    if (!current) return;
    if (!current.client.closed) {
      try { await evaluate(current.client, `if(globalThis.${KEY}?.owner===${JSON.stringify(current.owner)})globalThis.${KEY}.dispose()`); } catch { /* Destroyed frame has no surviving DOM. */ }
    }
    current.client.close();
  }
  async function inject(current) {
    if (stopped || !vscode.workspace.isTrusted || !matchesWorkspace(vscode, current.workspace)) throw new Error('Project của khung chat không còn thuộc cửa sổ này.');
    // Workbench ID and CDP frame ancestry prove HOST ownership. Google may reuse
    // iframe ID 1 in host windows 2+. Use that ID only for the shared renderer's
    // local consistency guard; never overwrite Google's global or bypass ancestry.
    const options = { owner: current.owner, binding: BINDING, documents: DOCUMENTS, cssText, documentOnly: true };
    const expression = `(() => {
      if (globalThis.__APP_CONFIG__?.productName !== 'antigravity' ||
          (${chatWorkspace.toString()})({type:'iframe',url:location.href}) !== ${JSON.stringify(current.workspace)}) return {installed:false,reason:'project-mismatch'};
      const rendererWindowId = globalThis.vscodeWindowId;
      if (!Number.isSafeInteger(rendererWindowId) || rendererWindowId <= 0) return {installed:false,reason:'missing-renderer-id'};
      return (${installComposerButton.toString()})({...${JSON.stringify(options)},windowId:rendererWindowId},(${createComposerView.toString()}));
    })()`;
    const result = await evaluate(current.client, expression);
    if (!result?.installed) throw new Error('Google composer is not compatible.');
    current.ready = true;
    report(`Dropdown connected to VS Code window ${windowId}; ${result.buttons} composer(s). Draft only.`);
  }
  async function captureSpacing() {
    const current = entry;
    if (stopped || !current?.ready || current.client.closed) return null;
    try {
      const before = await evaluate(current.client, `(() => { const before = (${createDraftSpacing.toString()})().capture(); return before && { ...before, route: location.pathname }; })()`);
      return entry === current && Array.isArray(before?.mentions)
        ? { ...before, owner: current.owner, workspace: current.workspace } : null;
    } catch { return null; }
  }
  async function normalizeSpacing(before) {
    const current = entry;
    if (stopped || !current?.ready || current.client.closed || !before || before.owner !== current.owner || before.workspace !== current.workspace) return false;
    try {
      const res = await evaluate(current.client, `location.pathname === ${JSON.stringify(before.route)} && (${createDraftSpacing.toString()})().normalize(${JSON.stringify(before)})`);
      if (!stopped && entry === current && vscode.window.state.focused) {
        await evaluate(current.client, `location.pathname === ${JSON.stringify(before.route)} && (${createDraftSpacing.toString()})().restoreFocus(${JSON.stringify(before)})`);
      }
      return Boolean(res?.normalized);
    } catch {
      report('Tài liệu đã đính kèm; bỏ qua chuẩn hóa khoảng trắng để bảo toàn bản nháp.');
      return false;
    }
  }
  async function onEvent(current, event) {
    if (event.method === 'Runtime.executionContextsCleared') { current.ready = false; return; }
    if (event.method !== 'Runtime.bindingCalled' || event.params?.name !== BINDING || stopped || entry !== current) return;
    let request;
    try { request = JSON.parse(event.params.payload); } catch { return; }
    if (request.owner !== current.owner || typeof request.requestId !== 'string' || request.requestId.length > 100 ||
        !DOCUMENTS.some(item => item.id === request.documentId && item.selectable !== false) || current.busy || current.seen.has(request.requestId)) return;
    current.seen.add(request.requestId);
    if (current.seen.size > 32) current.seen.delete(current.seen.values().next().value);
    current.busy = true;
    let receipt = { status: 'error' };
    let pendingError = null;
    try {
      if (!vscode.window.state.focused || !vscode.workspace.isTrusted) throw new Error('Hãy focus đúng cửa sổ VS Code và tin cậy project trước khi đính kèm.');
      const actual = await evaluate(current.client, 'location.href');
      if (chatWorkspace({ type: 'iframe', url: actual }) !== current.workspace) throw new Error('Project của khung chat đã thay đổi; chưa đính kèm.');
      const spacingBefore = await captureSpacing();
      receipt = await attach(request.documentId, current.workspace, { spacingBefore });
      // attach() owns the single optional formatting pass for BOTH entry points.
      // A false result means "safely skipped", not permission for another attempt.
    } catch (error) { pendingError = error; }
    finally {
      current.busy = false;
      if (!current.client.closed) {
        try { await evaluate(current.client, `globalThis.${KEY}?.complete(${JSON.stringify(request.requestId)},${JSON.stringify(receipt)})`); } catch { /* Frame closed after delivery; never repeat attachment. */ }
      }
      if (pendingError) {
        const msg = `AgentsFullAI: ${pendingError.message}`;
        const summary = String(pendingError.message || '').split(/\r?\n/).find(Boolean);
        if (summary) vscode.window?.setStatusBarMessage?.(`AgentsFullAI: ${summary}`, 6000);
        Promise.resolve(vscode.window?.showErrorMessage?.(msg)).catch(err => report(err?.message || String(err)));
      }
    }
  }
  async function discover() {
    if (!Number.isInteger(windowId) || windowId <= 0) throw new Error('Cannot identify this VS Code window; injection disabled.');
    const port = getPort(vscode);
    let targets;
    try {
      targets = await listTargets(port);
    } catch {
      throw new Error(`Chưa tìm thấy cửa sổ VS Code trên cổng local ${port}. Hãy đảm bảo ~/.vscode/argv.json đã có: "remote-debugging-port": ${port} và đã khởi động lại VS Code.`);
    }
    let rootId;
    for (const target of targets.filter(item => isWorkbench(item, vscode.env.appRoot))) {
      const client = await connect(target.webSocketDebuggerUrl, port);
      try { if (await evaluate(client, 'globalThis.vscodeWindowId') === windowId) { rootId = target.id; break; } }
      finally { client.close(); }
    }
    if (!rootId) throw new Error(`Chưa tìm thấy cửa sổ VS Code trên cổng local ${port}.`);
    const parents = new Map(), candidates = [];
    function collect(tree) {
      parents.set(tree.frame.id, tree.frame.parentId);
      for (const child of tree.childFrames || []) collect(child);
    }
    try {
      for (const target of targets.filter(item => item.type === 'iframe')) {
        // Only Google's local chat and VS Code webview wrappers can form the ancestry.
        const workspace = chatWorkspace(target);
        if ((!workspace || !matchesWorkspace(vscode, workspace)) && !target.url.startsWith('vscode-webview://')) continue;
        const client = await connect(target.webSocketDebuggerUrl, port);
        try {
          const result = await client.call('Page.getFrameTree'); collect(result.frameTree);
          if (workspace) { candidates.push({ client, workspace, frameId: result.frameTree.frame.id, owner: randomUUID(), seen: new Set() }); continue; }
        } finally { if (!candidates.some(item => item.client === client)) client.close(); }
      }
      const matches = candidates.filter(item => belongsTo(item.frameId, rootId, parents));
      if (matches.length !== 1) throw new Error('Chưa có một khung chat Google Antigravity duy nhất trong cửa sổ này.');
      if (stopped || !vscode.workspace.isTrusted) throw new Error('Composer session stopped.');
      entry = matches[0];
      for (const item of candidates) if (item !== entry) item.client.close();
      const current = entry;
      current.client.onEvent(event => { void onEvent(current, event).catch(() => report('Composer event failed; no retry.')); });
      await current.client.call('Runtime.enable');
      await current.client.call('Runtime.addBinding', { name: BINDING });
      await inject(current);
    } catch (error) {
      for (const item of candidates) item.client.close();
      entry = undefined; throw error;
    }
  }
  async function refresh() {
    try {
      if (!vscode.workspace.isTrusted || (entry && !matchesWorkspace(vscode, entry.workspace))) {
        const previous = entry; entry = undefined;
        await release(previous);
        return;
      }
      if (entry && !entry.client.closed) {
        if (!entry.ready) await inject(entry);
        else {
          // Validate route in the existing heartbeat: no new polling or DOM scan.
          const count = await evaluate(entry.client, `(${chatWorkspace.toString()})({type:'iframe',url:location.href}) !== ${JSON.stringify(entry.workspace)} ? -2 : (globalThis.${KEY}?.owner===${JSON.stringify(entry.owner)}?globalThis.${KEY}.renew():-1)`);
          if (count === -2) throw new Error('Project của khung chat đã thay đổi; đang xác minh lại cửa sổ.');
          if (count === -1 || count === undefined) await inject(entry);
        }
      } else { entry = undefined; await discover(); }
      attempts = 0;
    } catch (error) {
      const previous = entry; entry = undefined;
      await release(previous); attempts++;
      report(error.message);
    }
  }
  function schedule() {
    if (stopped) return;
    work = refresh().finally(() => {
      work = undefined;
      if (!stopped) { timer = setTimeout(schedule, entry ? 4000 : Math.min(30000, 2000 * 2 ** Math.min(attempts, 4))); timer.unref?.(); }
    });
  }
  schedule();
  return {
    captureSpacing,
    normalizeSpacing,
    isBusy: () => Boolean(entry?.busy),
    reconnect() { clearTimeout(timer); if (!work && !stopped) schedule(); },
    dispose() { stopped = true; clearTimeout(timer); return (work || Promise.resolve()).finally(() => { const previous = entry; entry = undefined; return release(previous); }).finally(() => log.dispose()); }
  };
}
module.exports = { createComposerSession, isWorkbench, chatWorkspace, belongsTo, matchesWorkspace };
