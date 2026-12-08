const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { listTargets, connect } = require('../cdp-client.cjs');
const { DOCUMENTS, createInstructionController } = require('../instruction-controller.cjs');
const { isIdeTarget, chatWorkspace, belongsTo, matchesWorkspace } = require('./ide-target.cjs');
const { createDraftSpacing } = require('../draft-spacing.cjs');
const { createRendererExpression } = require('./renderer-payload.cjs');
const { syncSettingsAccount, disposeSettingsInjector } = require('./settings-injector.cjs');

const KEY = '__agentsfullaiComposerButton';
const BINDING = '__agentsfullaiAttachModelRouter';

function httpJsonRequest({ method, path: reqPath, body }) {
  return new Promise((resolve, reject) => {
    const postData = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: 8787,
      path: reqPath,
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-agentsfullai-action': 'context-discovery',
        ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {})
      },
      timeout: 3000
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', err => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    if (postData) req.write(postData);
    req.end();
  });
}

function resolveWorkspaceFsPath(workspaceUri, vscode) {
  try {
    if (workspaceUri?.startsWith('file:')) {
      return vscode.Uri.parse(workspaceUri).fsPath;
    }
  } catch { /* fallback to raw URI string */ }
  return workspaceUri || '';
}

/**
 * Own CDP connection, attachment delivery and renewal for one Anti IDE chat window.
 * Discovers the exact Google Antigravity chat iframe matching this host's window and workspace.
 * @param {typeof import("vscode")} vscode Host API.
 * @param {import("vscode").ExtensionContext} context
 * @param {import("vscode").LogOutputChannel} output
 * @param {number} windowId Exact renderer ID derived from this host log URI.
 * @param {string} [selectedId] Preserve the last document across a runtime refresh.
 * @returns {{start: Function, reconnect: Function, dispose: Function,
 *   suspend: Function, resume: Function, isBusy: Function, selection: Function,
 *   captureSpacing: Function, normalizeSpacing: Function}}
 */
function createIdeSession(vscode, context, output, windowId, selectedId = 'model-router') {
  const controller = createInstructionController(vscode);
  const documents = DOCUMENTS.map(({ id, label, children, selectable }) => ({ id, label, children, selectable }));
  let stopped = false;
  let suspended = false;
  let timer;
  let refreshTask;
  let entry;
  let state;
  let attempts = 0;

  function report(message) {
    if (state !== message) {
      state = message;
      output.info(message);
    }
  }

  async function evaluate(client, expression) {
    const result = await client.call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Renderer script failed.');
    return result.result?.value;
  }

  async function release(current) {
    if (!current) return;
    if (!current.client.closed) {
      try {
        await evaluate(current.client, `if(globalThis.${KEY}?.owner===${JSON.stringify(current.owner)})globalThis.${KEY}.dispose()`);
      } catch { /* A closed/reloaded renderer has already removed its DOM. */ }
    }
    current.client.close();
  }

  /** Fetch a confirmed setting, or leave the slider unavailable until recovery. */
  async function readContextSetting(current) {
    try {
      const wsPath = resolveWorkspaceFsPath(current.workspace, vscode);
      if (wsPath) {
        const res = await httpJsonRequest({
          method: 'GET',
          path: `/api/context-discovery/settings?workspace=${encodeURIComponent(wsPath)}`
        });
        if (res.status === 200 && Number.isInteger(res.data?.level) && res.data.level >= 1 && res.data.level <= 4 && Number.isSafeInteger(res.data.revision) && res.data.revision >= 0) {
          return { level: res.data.level, revision: res.data.revision };
        }
      }
    } catch { /* No confirmed setting: retry on the normal host refresh. */ }
    return null;
  }

  async function evalIfLive(current, expression) {
    if (stopped || entry !== current || current.client.closed) return;
    try { return await evaluate(current.client, expression); }
    catch { /* Ignore transient disconnect while renderer closes or reloads. */ }
  }

  /** Inject button and CSS into the matching chat iframe. */
  async function inject(current) {
    if (stopped || !vscode.workspace.isTrusted || !matchesWorkspace(vscode, current.workspace)) {
      throw new Error('Project của khung chat không còn thuộc cửa sổ này.');
    }
    const setting = await readContextSetting(current);
    current.contextConfirmed = Boolean(setting);
    const expression = createRendererExpression({
      owner: current.owner,
      binding: BINDING,
      documents,
      selectedId,
      workspace: current.workspace,
      contextLevel: setting?.level,
      contextRevision: setting?.revision,
      contextAvailable: Boolean(setting)
    });
    const result = await evaluate(current.client, expression);
    if (!result?.installed) throw new Error('Composer button not installed in Anti IDE chat iframe.');
    current.ready = true;
    report(`Connected to Anti IDE window ${windowId}; composer buttons: ${result.buttons}. No prompt sent.`);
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
      output.warn('Tài liệu đã đính kèm; bỏ qua chuẩn hóa khoảng trắng để bảo toàn bản nháp.');
      return false;
    }
  }

  /** Verify the selected file mention in the same renderer and route, without reading draft text. */
  async function confirmAttachment(before, uri) {
    const current = entry;
    if (stopped || !current?.ready || current.client.closed || !before ||
      before.owner !== current.owner || before.workspace !== current.workspace) return false;
    try {
      const confirmed = await evaluate(current.client,
        `(${createDraftSpacing.toString()})().confirmFile(${JSON.stringify(before)},${JSON.stringify(uri)})`);
      return Boolean(confirmed && !stopped && entry === current && current.ready);
    } catch { return false; }
  }

  async function handleClick(current, event) {
    if (event.method === 'Runtime.executionContextsCleared') { current.ready = false; return; }
    if (event.method !== 'Runtime.bindingCalled' || event.params?.name !== BINDING || stopped || entry !== current) return;
    let payload;
    try { payload = JSON.parse(event.params.payload); } catch { return; }
    if (stopped || suspended || !vscode.workspace.getConfiguration('agentsfullai.chatButton').get('enabled', true) ||
      payload.owner !== current.owner) return;

    if (payload.action === 'set_context_level') {
      const level = payload.level;
      const expectedRevision = payload.expectedRevision;
      const seq = Number.isSafeInteger(payload.seq) ? payload.seq : 0;
      const wsPath = resolveWorkspaceFsPath(current.workspace, vscode);
      if (!wsPath || !Number.isInteger(level)) return;
      try {
        const res = await httpJsonRequest({
          method: 'PUT',
          path: '/api/context-discovery/settings',
          body: { workspace: wsPath, level, expected_revision: expectedRevision }
        });
        if (res.status === 200) {
          output.info(`Updated context discovery level: ${level} (rev ${res.data.revision}) for ${wsPath}`);
          await evalIfLive(current, `globalThis.${KEY}?.updateSlider(${level}, ${res.data.revision}, 'saved', ${seq})`);
        } else if (res.status === 409) {
          output.warn(`Conflict updating context discovery level: current is ${res.data.current_level} (rev ${res.data.current_revision})`);
          await evalIfLive(current, `globalThis.${KEY}?.updateSlider(${res.data.current_level}, ${res.data.current_revision}, 'conflict', ${seq})`);
        } else {
          output.warn(`HTTP error updating context discovery settings: ${res.status}`);
          await evalIfLive(current, `globalThis.${KEY}?.updateSlider(null, null, 'error', ${seq})`);
        }
      } catch (err) {
        output.warn(`Failed to update context discovery settings: ${err.message}`);
        await evalIfLive(current, `globalThis.${KEY}?.updateSlider(null, null, 'error', ${seq})`);
      }
      return;
    }

    if (typeof payload.requestId !== 'string' || payload.requestId.length > 100 ||
      !DOCUMENTS.some(document => document.id === payload.documentId && document.selectable !== false) || current.busy || current.seen.has(payload.requestId)) return;
    current.seen.add(payload.requestId);
    if (current.seen.size > 32) current.seen.delete(current.seen.values().next().value);
    current.busy = true;
    let receipt = { status: 'error' };
    let pendingError = null;
    try {
      if (!vscode.window.state.focused || !vscode.workspace.isTrusted) throw new Error('Hãy focus đúng cửa sổ Anti IDE và tin cậy project trước khi đính kèm.');
      const actual = await evaluate(current.client, 'location.href');
      if (chatWorkspace({ type: 'iframe', url: actual }) !== current.workspace) throw new Error('Project của khung chat đã thay đổi; chưa đính kèm.');
      const spacingBefore = await captureSpacing();
      receipt = await controller.attach(payload.documentId, current.workspace, { spacingBefore, confirmAttachment, normalizeSpacing });
      if (receipt.status === 'attached') {
        selectedId = receipt.id;
        output.info(`Attached ${receipt.label} (${receipt.source}): ${receipt.path}. No prompt sent.`);
      }
    } catch (error) {
      output.error(error);
      pendingError = error;
    } finally {
      current.busy = false;
      if (!current.client.closed) {
        try { await evaluate(current.client, `globalThis.${KEY}?.complete(${JSON.stringify(payload.requestId)},${JSON.stringify(receipt)})`); }
        catch (error) { output.warn(error.message); }
      }
      if (pendingError) {
        const isMissing = pendingError.code === 'INSTRUCTION_NOT_FOUND';
        const showFn = isMissing ? vscode.window?.showWarningMessage : vscode.window?.showErrorMessage;
        const msg = isMissing ? pendingError.message : `Tài liệu AI: ${pendingError.message}`;
        if (typeof showFn === 'function') Promise.resolve(showFn.call(vscode.window, msg)).catch(err => output.warn(err?.message || String(err)));
        const summary = String(pendingError.message || '').split(/\r?\n/).find(Boolean);
        if (summary) vscode.window?.setStatusBarMessage?.(`Tài liệu AI: ${summary}`, 6000);
      }
    }
  }

  async function discover() {
    if (!Number.isInteger(windowId) || windowId <= 0) throw new Error('Cannot identify this Anti IDE window; injection disabled.');
    const config = vscode.workspace.getConfiguration('agentsfullai.chatButton');
    const port = config.get('cdpPort', 9337);
    let targets;
    try {
      targets = await listTargets(port);
    } catch {
      throw new Error(`Chưa tìm thấy Anti IDE trên cổng local ${port}. Hãy đảm bảo khởi động Anti IDE với --remote-debugging-port=${port}.`);
    }

    let rootId;
    for (const target of targets.filter(item => isIdeTarget(item, vscode.env.appRoot))) {
      const client = await connect(target.webSocketDebuggerUrl, port);
      try {
        if (await evaluate(client, 'globalThis.vscodeWindowId') === windowId) {
          rootId = target.id;
          break;
        }
      } finally {
        client.close();
      }
    }
    if (!rootId) throw new Error(`Chưa tìm thấy cửa sổ Anti IDE ${windowId} trên cổng local ${port}.`);
    if (stopped) throw new Error('IDE session stopped.');

    const parents = new Map(), candidates = [];
    function collect(tree) {
      if (!tree) return;
      parents.set(tree.frame.id, tree.frame.parentId);
      for (const child of tree.childFrames || []) collect(child);
    }

    try {
      for (const target of targets.filter(item => item.type === 'iframe')) {
        const workspace = chatWorkspace(target);
        if ((!workspace || !matchesWorkspace(vscode, workspace)) && !target.url.startsWith('vscode-webview://')) continue;
        const client = await connect(target.webSocketDebuggerUrl, port);
        try {
          const result = await client.call('Page.getFrameTree');
          collect(result.frameTree);
          if (workspace) {
            candidates.push({ client, workspace, frameId: result.frameTree.frame.id, owner: randomUUID(), seen: new Set(), port });
            continue;
          }
        } finally {
          if (!candidates.some(item => item.client === client)) client.close();
        }
      }

      const matches = candidates.filter(item => belongsTo(item.frameId, rootId, parents));
      if (matches.length !== 1) throw new Error('Chưa có một khung chat Google Antigravity duy nhất trong cửa sổ Anti IDE này.');
      if (stopped || !vscode.workspace.isTrusted) throw new Error('IDE session stopped.');

      entry = matches[0];
      for (const item of candidates) if (item !== entry) item.client.close();

      const current = entry;
      current.client.onEvent(event => { handleClick(current, event).catch(error => output.error(error)); });
      await current.client.call('Runtime.enable');
      await current.client.call('Runtime.addBinding', { name: BINDING });
      await inject(current);
    } catch (error) {
      for (const item of candidates) item.client.close();
      entry = undefined;
      throw error;
    }
  }

  async function refresh() {
    try {
      const config = vscode.workspace.getConfiguration('agentsfullai.chatButton');
      if (!config.get('enabled', true)) {
        await disable();
        return;
      }
      if (!vscode.workspace.isTrusted || (entry && !matchesWorkspace(vscode, entry.workspace))) {
        const previous = entry; entry = undefined;
        await release(previous);
        return;
      }
      const port = config.get('cdpPort', 9337);
      if (entry && !entry.client.closed && entry.port === port) {
        if (!entry.ready) await inject(entry);
        else {
          const count = await evaluate(entry.client, `(${chatWorkspace.toString()})({type:'iframe',url:location.href}) !== ${JSON.stringify(entry.workspace)} ? -2 : (globalThis.${KEY}?.owner===${JSON.stringify(entry.owner)}?globalThis.${KEY}.renew():-1)`);
          if (count === -2) throw new Error('Project của khung chat đã thay đổi; đang xác minh lại cửa sổ.');
          if (count === -1 || count === undefined) await inject(entry);
          else if (!entry.contextConfirmed) {
            const current = entry;
            const setting = await readContextSetting(current);
            if (setting && entry === current && !stopped) {
              await evaluate(current.client, `globalThis.${KEY}?.updateSlider(${setting.level}, ${setting.revision})`);
              if (entry === current && !stopped) current.contextConfirmed = true;
            }
          }
        }
      } else {
        const previous = entry; entry = undefined;
        await release(previous);
        await discover();
      }
      attempts = 0;
    } catch (error) {
      const previous = entry; entry = undefined;
      await release(previous);
      attempts++;
      report(error.message);
    } finally {
      if (!stopped) {
        try {
          const config = vscode.workspace.getConfiguration('agentsfullai.chatButton');
          if (config.get('enabled', true)) {
            const port = config.get('cdpPort', 9337);
            await syncSettingsAccount(port, vscode);
          }
        } catch { /* Silent */ }
      }
    }
  }

  async function disable() {
    const previous = entry; entry = undefined;
    await release(previous);
    disposeSettingsInjector();
    report('Chat instruction menu disabled.');
  }

  function schedule() {
    if (stopped) return;
    if (!refreshTask) {
      refreshTask = refresh().finally(() => {
        refreshTask = undefined;
        if (!stopped) {
          timer = setTimeout(schedule, entry ? 4000 : Math.min(30000, 2000 * 2 ** Math.min(attempts, 4)));
          timer.unref?.();
        }
      });
    }
  }

  async function dispose() {
    stopped = true; clearTimeout(timer);
    await refreshTask;
    const previous = entry; entry = undefined;
    await release(previous);
    disposeSettingsInjector();
  }

  return {
    start() { schedule(); },
    dispose,
    suspend() { suspended = true; },
    resume() { suspended = false; },
    isBusy: () => Boolean(entry?.busy),
    selection: () => selectedId,
    captureSpacing,
    normalizeSpacing,
    async reconnect() {
      clearTimeout(timer);
      await refreshTask?.catch(() => {});
      if (stopped) return state || 'IDE session stopped.';
      const previous = entry; entry = undefined;
      await release(previous);
      schedule();
      return state || 'Reconnecting CDP discovery.';
    }
  };
}

module.exports = { createIdeSession };
