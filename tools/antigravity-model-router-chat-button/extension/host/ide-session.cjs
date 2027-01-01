const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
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
    const postData = body !== undefined && body !== null ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: 8787,
      path: reqPath,
      method,
      headers: {
        'x-agentsfullai-action': 'context-discovery',
        ...(postData !== null ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(postData) } : {})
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
 * Chuẩn hóa khóa workspace khớp 100% với `normalizeWorkspaceId` của `agents-ai-local`
 * để SHA-256 của tệp `router-modes/<hash>.json` đồng nhất giữa Extension Host và PreInvocation Hook.
 *
 * @param {string} raw
 * @returns {string}
 */
function normalizeWorkspaceKey(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const looksLikePath = path.isAbsolute(trimmed) || /^\.{1,2}([\\/]|$)/.test(trimmed);
  if (!looksLikePath) return trimmed;
  const resolved = path.resolve(trimmed);
  const { root } = path.parse(resolved);
  let out = resolved.length > root.length ? resolved.replace(/[\\/]+$/, '') : root;
  if (process.platform === 'win32') out = out.replace(/^[a-z]:/, d => d.toUpperCase());
  return out;
}

function routerModeFilePath(wsPath, customRoot) {
  const normWs = normalizeWorkspaceKey(wsPath);
  if (!normWs || normWs === 'default') return null;
  const key = createHash('sha256').update(normWs).digest('hex');
  return path.join(customRoot || path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'AgentsFullAI', 'router-modes'), `${key}.json`);
}

function readRouterModeState(wsPath, customRoot) {
  const normWs = normalizeWorkspaceKey(wsPath);
  if (!normWs || normWs === 'default') return { enabled: false, revision: 0, workspace: '' };
  let cur = normWs;
  for (let depth = 0; depth <= 4; depth++) {
    const file = routerModeFilePath(cur, customRoot);
    if (!file) break;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      return {
        enabled: Boolean(parsed?.enabled),
        revision: Number.isSafeInteger(parsed?.revision) && parsed.revision >= 0 ? parsed.revision : 0,
        workspace: String(parsed?.workspace || cur)
      };
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        // Existing unreadable or corrupt state defaults safely to Native mode.
        return { enabled: false, revision: 0, workspace: cur };
      }
    }
    const parent = normalizeWorkspaceKey(path.dirname(cur));
    if (!parent || parent === cur) break;
    cur = parent;
  }
  return { enabled: false, revision: 0, workspace: normWs };
}

function writeRouterModeState(wsPath, enabled, customRoot) {
  const normWs = normalizeWorkspaceKey(wsPath);
  const file = routerModeFilePath(normWs, customRoot);
  if (!file) throw new Error('Workspace không hợp lệ để lưu trạng thái Router Mode.');
  const prev = readRouterModeState(normWs, customRoot);
  const next = {
    enabled: Boolean(enabled),
    workspace: normWs,
    revision: prev.revision + 1,
    updatedAt: Date.now()
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}`;
  try {
    fs.writeFileSync(temp, JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return next;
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
function createIdeSession(vscode, context, output, windowId, selectedId = 'agents') {
  selectedId = DOCUMENTS.some(document => document.id === selectedId && document.selectable !== false) ? selectedId : 'agents';
  const controller = createInstructionController(vscode);
  const modeRoot = context?.routerModeRoot;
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

  const ROUTER_PROVIDERS = ['gemini', 'openai', 'claude'];
  const ROUTER_TRANSPORTS = ['web', 'api', 'ide'];

  function notifyRouterWarning(text) {
    const msg = `Model Router: ${text}`;
    vscode.window?.setStatusBarMessage?.(msg, 6000);
    if (typeof vscode.window?.showWarningMessage === 'function') {
      Promise.resolve(vscode.window.showWarningMessage(msg)).catch(e => output.warn(e?.message || String(e)));
    }
  }

  /**
   * Resolve display mode (`ide`/`cli`/`api`/`web`) and wire transport (`web`/`api`/`ide`) matching backend `transportForAccount`.
   * @param {object} acc Account row returned by `/api/accounts?skip_live=1`.
   * @returns {{executionMode: string, transport: string}}
   */
  function resolveAccountTransport(acc) {
    const rawMode = String(acc?.execution_mode || '').trim().toLowerCase();
    if (['ide', 'web', 'api', 'cli'].includes(rawMode)) {
      return { executionMode: rawMode, transport: rawMode === 'cli' ? 'ide' : rawMode };
    }
    const authType = String(acc?.auth_type || '').trim().toLowerCase();
    if (authType === 'api_key') return { executionMode: 'api', transport: 'api' };
    if (authType === 'oauth_refresh' || authType === 'ide_token') return { executionMode: 'ide', transport: 'ide' };
    return { executionMode: 'web', transport: 'web' };
  }

  function formatStoredApiWalletBadge(acc, transport) {
    if (transport !== 'api') return '';
    const tq = acc?.quota?.token_quota;
    if (tq && typeof tq === 'object') {
      if (tq.unlimited_quota === true) return 'Unlimited';
      if (typeof tq.remain_cny === 'number' && Number.isFinite(tq.remain_cny)) {
        const cur = String(acc?.quota?.billing_profile?.currency || 'CNY').toUpperCase();
        const sym = cur === 'USD' ? '$' : '¥';
        return `${tq.remain_cny.toFixed(2)}${sym}`;
      }
    }
    const limits = acc?.quota?.provider_usage?.limits;
    if (Array.isArray(limits)) {
      const totalLim = limits.find(l => l && l.window === 'total' && typeof l.remaining_usd === 'number' && Number.isFinite(l.remaining_usd));
      if (totalLim) return `${totalLim.remaining_usd.toFixed(2)}$`;
    }
    return '';
  }

  /**
   * Read compact Web Local accounts, per-provider pins, model catalog, and provider model configs for the Select Model Mod submenu.
   * Uses `?skip_live=1` so reads stay pure SQLite (<5ms) and never trigger upstream quota network calls.
   * @returns {Promise<{available: boolean, stickyAccountId: string|null, providerPins: object, accounts: object[], models: object[], configs: object}>}
   */
  async function readRouterCatalog() {
    const empty = { available: false, stickyAccountId: null, providerPins: {}, accounts: [], models: [], configs: {} };
    try {
      const [accRes, modRes, ...cfgRes] = await Promise.all([
        httpJsonRequest({ method: 'GET', path: '/api/accounts?skip_live=1' }),
        httpJsonRequest({ method: 'GET', path: '/api/models' }),
        ...ROUTER_PROVIDERS.map(p => httpJsonRequest({ method: 'GET', path: `/api/accounts/model-config?provider=${p}` }))
      ]);
      if (accRes.status !== 200 || !Array.isArray(accRes.data?.accounts)) return empty;
      if (modRes.status !== 200 || !Array.isArray(modRes.data?.models)) return empty;
      if (cfgRes.some(r => r?.status !== 200 || !r.data || r.data.success === false || !Object.hasOwn(r.data, 'config') ||
        (r.data.config !== null && (typeof r.data.config !== 'object' || Array.isArray(r.data.config))))) return empty;
      const accounts = accRes.data.accounts
        .filter(a => a && ROUTER_PROVIDERS.includes(String(a.provider || '').toLowerCase()))
        .map(a => {
          const modeInfo = resolveAccountTransport(a);
          const walletBadge = formatStoredApiWalletBadge(a, modeInfo.transport);
          return {
            id: String(a.id),
            provider: String(a.provider).toLowerCase(),
            label: String(a.label || ''),
            email: String(a.email || ''),
            execution_mode: modeInfo.executionMode,
            transport: modeInfo.transport,
            status: String(a.status || 'active').toLowerCase(),
            is_sticky: Boolean(a.is_sticky),
            is_provider_sticky: Boolean(a.is_sticky || a.is_provider_sticky),
            ...(walletBadge ? { wallet_badge: walletBadge } : {})
          };
        });
      const providerPins = Object.fromEntries(ROUTER_PROVIDERS.map(provider => [
        provider,
        accounts.find(a => a.provider === provider && a.is_sticky) ||
          accounts.find(a => a.provider === provider && a.is_provider_sticky) || null
      ]));
      const rawModels = modRes.status === 200 && Array.isArray(modRes.data?.models) ? modRes.data.models : [];
      const seenModels = new Set();
      const models = [];
      for (const m of rawModels) {
        if (!m) continue;
        const provider = String(m.provider || '').toLowerCase();
        const id = String(m.id || '').trim();
        if (!id || !ROUTER_PROVIDERS.includes(provider)) continue;
        const dedupKey = `${provider}:${id.toLowerCase()}`;
        if (seenModels.has(dedupKey)) continue;
        seenModels.add(dedupKey);
        const isAuto = id.toLowerCase() === 'auto';
        const supportsReasoning = !isAuto && m.supports_reasoning !== false;
        const rawTransports = m.transports && typeof m.transports === 'object' && !Array.isArray(m.transports) ? m.transports : null;
        const supportedTransports = [];
        const transportEfforts = {};
        const union = new Set();
        if (isAuto) {
          supportedTransports.push('web');
          for (const t of ROUTER_TRANSPORTS) transportEfforts[t] = [];
        } else if (rawTransports) {
          for (const t of ROUTER_TRANSPORTS) {
            const cfg = rawTransports[t];
            const slug = cfg ? (cfg.wireSlug === undefined ? id : cfg.wireSlug) : null;
            if (slug) supportedTransports.push(t);
            const effs = (cfg && supportsReasoning && cfg.reasoningType !== 'none')
              ? (Array.isArray(cfg.reasoningEfforts) ? cfg.reasoningEfforts.map(e => String(e).toLowerCase()) : ['low', 'medium', 'high'])
              : [];
            transportEfforts[t] = effs;
            effs.forEach(e => union.add(e));
          }
        } else {
          supportedTransports.push(...ROUTER_TRANSPORTS);
          const fallbackEffs = supportsReasoning ? ['low', 'medium', 'high', 'xhigh', 'max'] : [];
          transportEfforts.web = fallbackEffs.slice(0, 3);
          transportEfforts.api = transportEfforts.ide = fallbackEffs;
          fallbackEffs.forEach(e => union.add(e));
        }
        models.push({
          id,
          provider,
          name: String(m.name || id),
          supports_reasoning: supportsReasoning,
          default_effort: String(m.default_effort || 'medium').toLowerCase(),
          supportedTransports,
          efforts: Array.from(union),
          transportEfforts
        });
      }
      const configs = Object.fromEntries(ROUTER_PROVIDERS.map((provider, idx) => {
        const cfg = cfgRes[idx]?.status === 200 && cfgRes[idx].data?.config ? cfgRes[idx].data.config : null;
        return [provider, {
          provider,
          modelId: String(cfg?.modelId || 'auto'),
          reasoningStep: Number.isInteger(cfg?.reasoningStep) ? cfg.reasoningStep : 3
        }];
      }));
      return {
        available: true,
        stickyAccountId: accounts.find(a => a.is_sticky)?.id || null,
        providerPins,
        accounts,
        models,
        configs
      };
    } catch { /* Local server offline: renderer degrades cleanly to offline hint. */ }
    return empty;
  }

  function resolveWindowWorkspaceTargets(current) {
    const wsPath = resolveWorkspaceFsPath(current.workspace, vscode);
    return {
      wsPath,
      targets: Array.from(new Set([
        wsPath,
        ...(vscode.workspace.workspaceFolders || []).map(f => f?.uri?.fsPath).filter(Boolean)
      ].filter(Boolean)))
    };
  }

  function readWindowRouterMode(current) {
    const { targets } = resolveWindowWorkspaceTargets(current);
    let routerMode = { enabled: false, revision: 0 };
    for (const p of targets) {
      const candidate = readRouterModeState(p, modeRoot);
      if (candidate.enabled) { routerMode = candidate; break; }
      if (candidate.revision > routerMode.revision) routerMode = candidate;
    }
    return routerMode;
  }

  function persistWindowRouterMode(current, enabled) {
    const { wsPath, targets } = resolveWindowWorkspaceTargets(current);
    if (!targets.length) return null;
    let saved = null;
    for (const targetWs of targets) {
      const next = writeRouterModeState(targetWs, enabled, modeRoot);
      if (!saved || targetWs === wsPath) saved = next;
    }
    return { saved, targets };
  }

  async function syncCurrentCatalog(current, { preserveOnError = false } = {}) {
    const catalog = await readRouterCatalog();
    if (!catalog.available && preserveOnError) return catalog;
    current.routerCatalogConfirmed = Boolean(catalog.available);
    current.lastRouterCatalogJson = JSON.stringify(catalog);
    return catalog;
  }

  /** Inject button and CSS into the matching chat iframe. */
  async function inject(current) {
    if (stopped || !vscode.workspace.isTrusted || !matchesWorkspace(vscode, current.workspace)) {
      throw new Error('Project của khung chat không còn thuộc cửa sổ này.');
    }
    const [setting, routerCatalog] = await Promise.all([
      readContextSetting(current),
      syncCurrentCatalog(current)
    ]);
    current.contextConfirmed = Boolean(setting);
    current.catalogTick = 0;
    const routerMode = readWindowRouterMode(current);
    const expression = createRendererExpression({
      owner: current.owner,
      binding: BINDING,
      documents,
      selectedId,
      workspace: current.workspace,
      contextLevel: setting?.level,
      contextRevision: setting?.revision,
      contextAvailable: Boolean(setting),
      routerModeEnabled: Boolean(routerMode.enabled),
      routerModeRevision: routerMode.revision ?? 0,
      routerModeSeq: Number.isSafeInteger(current.latestRouterSeq) && current.latestRouterSeq > 0 ? current.latestRouterSeq : 0,
      routerCatalog
    });
    const result = await evaluate(current.client, expression);
    if (!result?.installed) throw new Error('Composer button not installed in Anti IDE chat iframe.');
    current.ready = true;
    report(`Connected to Anti IDE window ${windowId}; composer buttons: ${result.buttons}. No prompt sent.`);
  }

  let captureFailure = '';

  /**
   * Capture the composer's mention baseline before attaching a document.
   *
   * @note Read-only (nothing is dispatched). Single attempt by design: the observed failure (`editor_count_2`)
   * was a persistent UI state, not a timing race, and is handled by composer selection in draft-spacing.cjs.
   * Safety is unchanged: attaching still requires a verified baseline. The failure reason is kept in
   * `captureFailure` so the error/log show the real cause instead of a generic message.
   *
   * @returns {Promise<object|null>} Baseline with owner/workspace, or `null` (reason in `captureFailure`).
   */
  async function captureSpacing() {
    captureFailure = '';
    const current = entry;
    if (stopped || !current || current.client.closed) captureFailure = 'session_closed';
    else if (!current.ready) captureFailure = 'renderer_not_ready';
    else {
      try {
        const before = await evaluate(current.client, `(() => { const draft = (${createDraftSpacing.toString()})(); const before = draft.capture(); return before ? { ...before, route: location.pathname } : { failure: draft.why() }; })()`);
        if (entry === current && Array.isArray(before?.mentions)) return { ...before, owner: current.owner, workspace: current.workspace };
        captureFailure = entry === current ? (before?.failure || 'unknown') : 'session_changed';
      } catch (error) { captureFailure = `evaluate_failed: ${String(error?.message || error).slice(0, 80)}`; }
    }
    output.warn(`Không chụp được bản nháp (${captureFailure}).`);
    return null;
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

    if (payload.action === 'refresh_router_catalog') {
      await syncCurrentCatalog(current);
      await evalIfLive(current, `globalThis.${KEY}?.updateRouterCatalog(${current.lastRouterCatalogJson})`);
      return;
    }

    if (payload.action === 'select_router_target') {
      const provider = String(payload.provider || '').trim().toLowerCase();
      if (!ROUTER_PROVIDERS.includes(provider)) return;
      const seq = Number.isSafeInteger(payload.seq) && payload.seq > 0 ? payload.seq : 0;
      if (seq && seq < (current.latestRouterSeq || 0)) return;
      if (seq) current.latestRouterSeq = seq;
      const opToken = (current.latestRouterOp = (current.latestRouterOp || 0) + 1);
      const isSuperseded = () => stopped || entry !== current || opToken !== current.latestRouterOp;
      const modelId = String(payload.modelId || 'auto').trim() || 'auto';
      const reasoningStep = Number.isInteger(payload.reasoningStep) ? payload.reasoningStep : 3;
      try {
        const res = await httpJsonRequest({
          method: 'POST',
          path: '/api/accounts/model-config',
          body: { provider, activateProvider: true, config: { modelId, reasoningStep } }
        });
        if (isSuperseded()) return;
        if (res.status === 200 && res.data?.success !== false) {
          const catalog = await syncCurrentCatalog(current, { preserveOnError: true });
          if (isSuperseded()) return;
          const activeAcc = catalog.available ? catalog.accounts.find(a => a.is_sticky) : null;
          const activated = res.data?.activated !== false && (!catalog.available || Boolean(activeAcc && activeAcc.provider === provider));
          let modeState = readWindowRouterMode(current);
          let localPersistError = null;
          if (activated) {
            try {
              modeState = persistWindowRouterMode(current, true)?.saved || modeState;
            } catch (diskErr) {
              localPersistError = diskErr;
              output.warn(`Router target committed on server, but failed to persist Mod state: ${diskErr.message}`);
            }
          }
          output.info(`Updated Router via Select Model: ${provider}/${modelId} (step ${reasoningStep}, activated=${activated})`);
          let resultCatalog = catalog;
          if (!catalog.available) {
            try { resultCatalog = current.lastRouterCatalogJson ? JSON.parse(current.lastRouterCatalogJson) : null; } catch { resultCatalog = null; }
          }
          await evalIfLive(current, `globalThis.${KEY}?.applyRouterMutationResult(${JSON.stringify({
            ok: true,
            seq,
            enabled: Boolean(modeState?.enabled),
            revision: modeState?.revision ?? 0,
            ...(resultCatalog ? { catalog: resultCatalog } : {})
          })})`);
          const fallbackWarn = localPersistError
            ? `Đã cập nhật Router trên Web Local nhưng lỗi lưu trạng thái [Mod] cục bộ: ${localPersistError.message}`
            : (!catalog.available
              ? 'Đã cập nhật Router trên Web Local nhưng tạm thời không tải lại được danh mục để đồng bộ UI.'
              : (!activated
                ? (!catalog.providerPins?.[provider]
                  ? `Chưa có tài khoản ${provider.toUpperCase()} nào được ghim trên Web Local (:8787). Đã lưu cấu hình Model; hãy ghim 1 tài khoản ${provider.toUpperCase()} trên Web Local để kích hoạt.`
                  : `Máy chủ Web Local (:8787) chưa chuyển sang ${provider.toUpperCase()} — hãy khởi động lại Server Fastify để nạp cơ chế ghim 1:1 mới.`)
                : ''));
          const warningText = res.data?.warning || fallbackWarn;
          if (warningText) notifyRouterWarning(warningText);
          return;
        }
        const errMsg = String(res.data?.error || `Web Local từ chối cập nhật (HTTP ${res.status}).`);
        output.warn(`Router submenu mutation rejected (${res.status}): ${errMsg}`);
        notifyRouterWarning(errMsg);
      } catch (err) {
        if (isSuperseded()) return;
        const errMsg = `Không kết nối được Web Local (:8787): ${err.message}`;
        output.warn(errMsg);
        vscode.window?.setStatusBarMessage?.(`Model Router: ${errMsg}`, 6000);
      }
      if (isSuperseded()) return;
      const prevMode = readWindowRouterMode(current);
      const fallbackCatalog = await syncCurrentCatalog(current, { preserveOnError: true });
      if (isSuperseded()) return;
      await evalIfLive(current, `globalThis.${KEY}?.applyRouterMutationResult(${JSON.stringify({
        ok: false, seq, enabled: Boolean(prevMode.enabled), revision: prevMode.revision, ...(fallbackCatalog.available ? { catalog: fallbackCatalog } : {})
      })})`);
      return;
    }

    if (payload.action === 'set_router_mode') {
      const enabled = Boolean(payload.enabled);
      const seq = Number.isSafeInteger(payload.seq) && payload.seq > 0 ? payload.seq : 0;
      if (seq && seq < (current.latestRouterSeq || 0)) return;
      if (seq) current.latestRouterSeq = seq;
      current.latestRouterOp = (current.latestRouterOp || 0) + 1;
      try {
        const persisted = persistWindowRouterMode(current, enabled);
        if (!persisted) return;
        const { saved, targets } = persisted;
        output.info(`Updated Orchestrator [Mod] router mode: ${saved.enabled ? 'ON' : 'OFF'} (rev ${saved.revision}) for ${targets.join(', ')}`);
        await evalIfLive(current, `globalThis.${KEY}?.updateRouterMode(${saved.enabled}, ${saved.revision}, 'saved', ${seq})`);
      } catch (err) {
        output.warn(`Failed to persist Orchestrator [Mod] router mode: ${err.message}`);
        await evalIfLive(current, `globalThis.${KEY}?.updateRouterMode(null, null, 'error', ${seq})`);
      }
      return;
    }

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
      receipt = await controller.attach(payload.documentId, current.workspace, { captureSpacing, spacingFailure: () => captureFailure, confirmAttachment, normalizeSpacing });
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
          else {
            const current = entry;
            if (!current.contextConfirmed) {
              const setting = await readContextSetting(current);
              if (setting && entry === current && !stopped) {
                await evaluate(current.client, `globalThis.${KEY}?.updateSlider(${setting.level}, ${setting.revision})`);
                if (entry === current && !stopped) current.contextConfirmed = true;
              }
            }
            if (entry === current && !stopped && (!current.routerCatalogConfirmed || ((current.catalogTick = (current.catalogTick || 0) + 1) % (vscode.window?.state?.focused === false ? 5 : 2) === 0))) {
              const catalog = await readRouterCatalog();
              if (catalog.available && entry === current && !stopped) {
                const nextJson = JSON.stringify(catalog);
                if (nextJson !== current.lastRouterCatalogJson) {
                  await evaluate(current.client, `globalThis.${KEY}?.updateRouterCatalog(${nextJson})`);
                  if (entry === current && !stopped) current.lastRouterCatalogJson = nextJson;
                }
                if (entry === current && !stopped) current.routerCatalogConfirmed = true;
              }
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

module.exports = { createIdeSession, normalizeWorkspaceKey, readRouterModeState, writeRouterModeState };
