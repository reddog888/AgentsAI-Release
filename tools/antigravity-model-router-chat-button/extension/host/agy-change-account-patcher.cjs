/**
 * @file agy-change-account-patcher.cjs
 * @description Shared, idempotent, lock-guarded auto-heal patcher for Antigravity IDE
 * ('Change Account' in Settings -> Account & Status Bar). Safe across Electron Extension Host,
 * Node CLI, and Node SEA bundles.
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { wrap } = require('node:module');
const { execFileSync } = require('node:child_process');

const CA_START = '/* [AGY_CA_START] */';
const CA_END = '/* [AGY_CA_END] */';
const PATCH_REV_TAG = '/* [AGY_CA_REV:2] */';
const HAS_MENU_ITEM_RE = /\w+\.push\(\{label:["']\$\(arrow-swap\) Change Account["'],\s*command:["']antigravity\.changeAccount["']\}\)/;

function getInstallRootRegistryPath() {
  return path.join(os.homedir(), '.gemini', 'config', 'agents-ai-install-root.json');
}

function getActiveInstancePath() {
  return path.join(os.homedir(), '.gemini', 'config', 'agents-ai-active-instance.json');
}

function hasVaultStoreRoot(dirPath) {
  if (!dirPath) return false;
  try {
    return (
      fs.existsSync(path.join(dirPath, 'agents-ai-local', 'data', 'bridge.db')) ||
      fs.existsSync(path.join(dirPath, 'data', 'bridge.db')) ||
      fs.existsSync(path.join(dirPath, 'agents-ai-local', 'package.json')) ||
      fs.existsSync(path.join(dirPath, 'AgentsAI-Server.exe'))
    );
  } catch {
    return false;
  }
}

function normalizeRootForSnippet(candidate) {
  if (!candidate || typeof candidate !== 'string') return '';
  const resolved = path.resolve(candidate);
  if (path.basename(resolved).toLowerCase() === 'agents-ai-local') {
    const parent = path.dirname(resolved);
    if (fs.existsSync(path.join(parent, 'scripts')) || fs.existsSync(path.join(resolved, 'package.json'))) {
      return parent;
    }
  }
  return resolved;
}

function persistKnownInstallRoot(scriptRoot) {
  if (!scriptRoot || process.env.NODE_ENV === 'test') return;
  try {
    const cleanRoot = normalizeRootForSnippet(scriptRoot);
    if (!hasVaultStoreRoot(cleanRoot)) return;
    const regFile = getInstallRootRegistryPath();
    fs.mkdirSync(path.dirname(regFile), { recursive: true });
    let prev = null;
    try {
      prev = JSON.parse(fs.readFileSync(regFile, 'utf8'));
    } catch { /* ignore unreadable prior registry */ }
    if (prev && prev.scriptRoot === cleanRoot) return;
    const tmp = `${regFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ scriptRoot: cleanRoot, updatedAt: Date.now() }, null, 2), 'utf8');
    fs.renameSync(tmp, regFile);
  } catch { /* best-effort install root hint only */ }
}

/**
 * Resolve fallback repository or Release root baked into the QuickPick fallback script.
 * @param {string|null} [explicitRoot=null]
 * @returns {string}
 */
function resolveDefaultScriptRoot(explicitRoot = null) {
  const candidates = [];
  if (explicitRoot) candidates.push(normalizeRootForSnippet(explicitRoot));

  // If running from repo/release scripts or host dir, check ancestor root
  const fourUp = path.resolve(__dirname, '../../../..');
  candidates.push(normalizeRootForSnippet(fourUp));

  try {
    const activeFile = getActiveInstancePath();
    if (fs.existsSync(activeFile)) {
      const parsed = JSON.parse(fs.readFileSync(activeFile, 'utf8'));
      if (parsed && parsed.packageRoot) candidates.push(normalizeRootForSnippet(parsed.packageRoot));
    }
  } catch { /* ignore active instance read error */ }

  try {
    const regFile = getInstallRootRegistryPath();
    if (fs.existsSync(regFile)) {
      const parsed = JSON.parse(fs.readFileSync(regFile, 'utf8'));
      if (parsed && parsed.scriptRoot) candidates.push(normalizeRootForSnippet(parsed.scriptRoot));
    }
  } catch { /* ignore install root read error */ }

  const desktopReleaseCandidates = [
    path.join(os.homedir(), 'OneDrive', 'Desktop', 'AgentsAI-Release'),
    process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'OneDrive', 'Desktop', 'AgentsAI-Release') : '',
    process.env.USERPROFILE ? path.join(process.env.USERPROFILE, 'Desktop', 'AgentsAI-Release') : '',
    path.join(os.homedir(), 'Desktop', 'AgentsAI-Release'),
  ].filter(Boolean);
  candidates.push(...desktopReleaseCandidates);

  const valid = candidates.find(c => hasVaultStoreRoot(c));
  const resolved = valid || candidates[0] || fourUp;
  if (valid) persistKnownInstallRoot(valid);
  return resolved;
}

/**
 * Locate the Antigravity IDE built-in `agy` extension directory.
 * @param {string|null} [customDir=null]
 * @returns {string}
 */
function resolveAgyExtensionDir(customDir = null) {
  if (customDir) return path.resolve(customDir);
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const candidates = [
    path.join(localAppData, 'Programs', 'Antigravity IDE', 'resources', 'app', 'extensions', 'agy'),
    process.env.ProgramFiles ? path.join(process.env.ProgramFiles, 'Antigravity IDE', 'resources', 'app', 'extensions', 'agy') : '',
    process.platform === 'darwin' ? '/Applications/Antigravity IDE.app/Contents/Resources/app/extensions/agy' : '',
  ].filter(Boolean);
  return candidates.find(d => fs.existsSync(path.join(d, 'package.json'))) || candidates[0];
}

function writeFileAtomicSync(filePath, content) {
  const dir = path.dirname(filePath);
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, content, 'utf8');
  try {
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      fs.writeFileSync(filePath, content, 'utf8');
    } finally {
      try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch { /* ignore temp cleanup */ }
    }
    if (!fs.existsSync(filePath)) throw err;
  }
}

function validateExtensionSyntax(code, pkg, extPath) {
  if (pkg && pkg.type === 'module') return;
  // In-memory V8 parse works safely inside Node, Electron Extension Host, and Node SEA without spawning processes.
  new vm.Script(wrap(code), { filename: extPath });
}

function isPidAliveSafe(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err && err.code === 'EPERM';
  }
}

function withPatchLock(agyDir, fn) {
  const hash = crypto.createHash('sha256').update(path.resolve(agyDir)).digest('hex').slice(0, 12);
  const lockPath = path.join(os.tmpdir(), `agentsfullai-agy-ca-${hash}.lock`);
  const waitBuf = new Int32Array(new SharedArrayBuffer(4));
  let acquired = false;

  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      try {
        fs.writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
      } finally {
        fs.closeSync(fd);
      }
      acquired = true;
      break;
    } catch (err) {
      if (!err || err.code !== 'EEXIST') throw err;
      let stale = false;
      try {
        const raw = fs.readFileSync(lockPath, 'utf8');
        const info = JSON.parse(raw);
        const stat = fs.statSync(lockPath);
        if ((Date.now() - stat.mtimeMs > 30000) || (info?.pid && !isPidAliveSafe(Number(info.pid)))) {
          stale = true;
        }
      } catch {
        stale = true;
      }
      if (stale) {
        try { fs.unlinkSync(lockPath); } catch { /* raced another cleanup */ }
        continue;
      }
      Atomics.wait(waitBuf, 0, 0, 50);
    }
  }

  if (!acquired) {
    throw new Error(`Timed out waiting for Change Account patch lock: ${lockPath}`);
  }

  try {
    return fn();
  } finally {
    try { fs.unlinkSync(lockPath); } catch { /* ignore lock unlink error */ }
  }
}

/**
 * Fast read-only check whether the Change Account patch is currently intact on disk.
 * @param {string|null} [customDir=null]
 * @returns {boolean}
 */
function isAgyChangeAccountPatched(customDir = null) {
  const agyDir = resolveAgyExtensionDir(customDir);
  const pkgPath = path.join(agyDir, 'package.json');
  const extPath = path.join(agyDir, 'vscode', 'extension.js');
  if (!fs.existsSync(pkgPath) || !fs.existsSync(extPath)) return false;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const hasCmd = (pkg.contributes?.commands || []).some(c => c.command === 'antigravity.changeAccount');
    if (!hasCmd) return false;
    const extCode = fs.readFileSync(extPath, 'utf8');
    const sIdx = extCode.indexOf(CA_START);
    const eIdx = extCode.indexOf(CA_END);
    return sIdx !== -1 && eIdx > sIdx && extCode.includes(PATCH_REV_TAG) && HAS_MENU_ITEM_RE.test(extCode);
  } catch {
    return false;
  }
}

/**
 * Apply or update the Antigravity IDE 'Change Account' patch in `package.json` and `vscode/extension.js`.
 * @param {string|null} [customDir=null]
 * @param {Object} [options={}]
 * @param {string|null} [options.scriptRoot=null] Explicit repo or release root for fallback DB resolution.
 * @param {boolean} [options.cliSyntaxCheck=false] Also run `node --check` when invoked from Node CLI.
 * @returns {Object}
 */
function patchAgyIde(customDir = null, options = {}) {
  const agyDir = resolveAgyExtensionDir(customDir);
  const pkgPath = path.join(agyDir, 'package.json');
  const extPath = path.join(agyDir, 'vscode', 'extension.js');

  if (!fs.existsSync(pkgPath) || !fs.existsSync(extPath)) {
    throw new Error(`Antigravity IDE agy extension directory not found at: ${agyDir}`);
  }

  const scriptRoot = resolveDefaultScriptRoot(options.scriptRoot || null);
  let changed = false;

  // 1. Clean up any legacy or redundant backup files
  for (const suffix of ['.bak', '.bak_patch', '.bak_v280']) {
    try { if (fs.existsSync(pkgPath + suffix)) fs.unlinkSync(pkgPath + suffix); } catch { /* ignore unlink error */ }
    try { if (fs.existsSync(extPath + suffix)) fs.unlinkSync(extPath + suffix); } catch { /* ignore unlink error */ }
  }

  // 2. Prepare package.json update (validated before writing)
  const origPkgText = fs.readFileSync(pkgPath, 'utf8');
  const pkg = JSON.parse(origPkgText);
  const cmds = pkg.contributes?.commands || [];
  let nextPkgText = null;
  if (!cmds.some(c => c.command === 'antigravity.changeAccount')) {
    const signOutIdx = cmds.findIndex(c => c.command === 'antigravity.signOut');
    const newCmd = {
      command: 'antigravity.changeAccount',
      title: 'Change Account',
      icon: '$(arrow-swap)',
      category: 'Antigravity'
    };
    if (signOutIdx !== -1) {
      cmds.splice(signOutIdx, 0, newCmd);
    } else {
      cmds.push(newCmd);
    }
    nextPkgText = JSON.stringify(pkg, null, 2);
  }

  // 3. Detect Identifiers & Build patched vscode/extension.js
  let extCode = fs.readFileSync(extPath, 'utf8');
  const origExtCode = extCode;

  const smMatch = extCode.match(/(\w+)\.AntigravityServerManager\s*=/);
  const smVar = smMatch ? smMatch[1] : 'Kd';

  const setMatch = extCode.match(/(\w+)\.openAntigravitySettings\s*=\s*(\w+)/);
  const openSetFn = setMatch ? setMatch[2] : 'lq';
  const constObj = setMatch ? setMatch[1] : 'cq';

  const cleanForScan = (() => {
    const sIdx = extCode.indexOf(CA_START);
    const eIdx = extCode.indexOf(CA_END);
    return (sIdx !== -1 && eIdx > sIdx) ? (extCode.slice(0, sIdx) + extCode.slice(eIdx + CA_END.length)) : extCode;
  })();
  const statusMenuMatch = cleanForScan.match(
    /function\s+(\w+)\s*\(\s*(\w+)\s*(?:,\s*(\w+)\s*(?:=[^)]*)?)?\)\s*\{[^}]*?(?:var|let|const)\s+(\w+)\s*=\s*\w+\.window\.createStatusBarItem/
  ) || cleanForScan.match(/function\s+(\w+)\s*\([^)]*\)\s*\{[^}]*StatusBarAlignment\.Right/);
  const statusContainerFn = statusMenuMatch ? statusMenuMatch[1] : 'mq';
  const zqCtxVar = statusMenuMatch?.[2] || 'a';
  const optsVar = statusMenuMatch?.[3] || 'b';
  const statusBarVar = statusMenuMatch?.[4] || 'c';

  const authApplyMatch = cleanForScan.match(/applyAuthStatus:\s*(\w+)/);
  const authApplyFn = authApplyMatch ? authApplyMatch[1] : 'jq';
  const authStatusMatch = cleanForScan.match(/antigravity\.statusMenu[\s\S]{0,250}?authStatus:\s*(\w+)\b/) ||
    cleanForScan.match(/\{\s*authStatus:\s*(\w+)\b/);
  const authStatusVar = authStatusMatch ? authStatusMatch[1] : 'd';

  const regMatch = cleanForScan.match(/(\w+)\.subscriptions\.push\((\w+)\.commands\.registerCommand\(["']antigravity\.signOut["']/);
  if (!regMatch) {
    throw new Error('Target for signOut command registration not found in extension.js');
  }
  const ctxVar = regMatch[1];
  const vscodeVar = regMatch[2];
  const target2 = regMatch[0];

  const target1Re = /(\w+\.authStatus!==(?:void 0|null)\s*&&\s*\((\w+)\.push\(\{label:["']Account["'],\s*kind:\w+\.QuickPickItemKind\.Separator\}\),)(\s*\w+\.authStatus\.signedIn)/;
  const hasChangeAccountMenuItem = HAS_MENU_ITEM_RE.test(extCode);

  if (!hasChangeAccountMenuItem) {
    const target1Match = extCode.match(target1Re);
    if (!target1Match) {
      throw new Error('Target for Account separator in status menu not found in extension.js');
    }
    const menuArrVar = target1Match[2] || 'c';
    const changeAccountMenuItem = `${menuArrVar}.push({label:"$(arrow-swap) Change Account",command:"antigravity.changeAccount"}),`;
    extCode = extCode.replace(target1Re, `$1${changeAccountMenuItem}$3`);
  }

  const markedSnippet = `${CA_START}${PATCH_REV_TAG}${ctxVar}.subscriptions.push(${vscodeVar}.commands.registerCommand("antigravity.changeAccount", async () => {
      if (${statusContainerFn}._switchBusy) {
        ${vscodeVar}.window.setStatusBarMessage("Antigravity Native switch already in progress...", 2500);
        return;
      }
      if (${statusContainerFn}._pickBusy) return;
      ${statusContainerFn}._pickBusy = true;
      try {
        const _cp = require("child_process");
        const _fs = require("fs");
        const _path = require("path");
        const _os = require("os");
        const _readVarint = (buf, o) => {
          let res = 0n, shift = 0n;
          while (o < buf.length) {
            const b = BigInt(buf[o++]);
            res |= (b & 0x7fn) << shift;
            if ((b & 0x80n) === 0n) return [Number(res), o];
            shift += 7n;
          }
          return [Number(res), o];
        };
        const _encodeVarint = (num) => {
          let nVal = BigInt(num >>> 0);
          const out = [];
          while (nVal >= 0x80n) { out.push(Number((nVal & 0x7fn) | 0x80n)); nVal >>= 7n; }
          out.push(Number(nVal));
          return Buffer.from(out);
        };
        const _encodeLD = (fieldNum, bytes) => {
          const b = Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes || ""), "utf8");
          return Buffer.concat([_encodeVarint((fieldNum << 3) | 2), _encodeVarint(b.length), b]);
        };
        const _splitFields = (buf) => {
          const segs = [];
          let o = 0;
          while (o < buf.length) {
            const start = o;
            const [tag, o1] = _readVarint(buf, o);
            const fn = tag >> 3, wt = tag & 7;
            o = o1;
            if (wt === 0) { [, o] = _readVarint(buf, o); }
            else if (wt === 1) { o += 8; }
            else if (wt === 2) { const [len, o2] = _readVarint(buf, o); o = o2 + len; }
            else if (wt === 5) { o += 4; }
            else break;
            segs.push({ fn, wt, raw: buf.subarray(start, o), valStart: o1 });
          }
          return segs;
        };
        const _patchUserStatusB64 = (curB64, acc) => {
          const rawBuf = curB64 ? Buffer.from(curB64, "base64") : Buffer.alloc(0);
          const segs = _splitFields(rawBuf);
          const out = [];
          let foundTierSeg = null;
          for (const s of segs) {
            if (s.fn === 3 || s.fn === 7 || s.fn === 38) continue;
            if (s.fn === 36) { foundTierSeg = s; continue; }
            out.push(s.raw);
          }
          const nextName = acc.name || acc.label || acc.email.split("@")[0];
          out.push(_encodeLD(3, nextName));
          out.push(_encodeLD(7, acc.email));
          const tierStr = String(acc.tier || "pro").toLowerCase();
          const tierId = tierStr === "ultra" ? "g1-ultra-tier" : (tierStr === "free" ? "free-tier" : "g1-pro-tier");
          const planLabel = acc.plan_name || (tierStr === "ultra" ? "Google AI Ultra" : (tierStr === "free" ? "Google AI Free" : "Google AI Pro"));
          const tierSub = [];
          let existingTierPayload = Buffer.alloc(0);
          if (foundTierSeg) {
            let p0 = 0;
            const [, p1] = _readVarint(foundTierSeg.raw, p0);
            const [tLen, p2] = _readVarint(foundTierSeg.raw, p1);
            existingTierPayload = foundTierSeg.raw.subarray(p2, p2 + tLen);
          }
          for (const ts of _splitFields(existingTierPayload)) {
            if (ts.fn === 1 || ts.fn === 2 || ts.fn === 3) continue;
            tierSub.push(ts.raw);
          }
          tierSub.push(_encodeLD(1, tierId), _encodeLD(2, planLabel), _encodeLD(3, planLabel));
          out.push(_encodeLD(36, Buffer.concat(tierSub)));
          return Buffer.concat(out).toString("base64");
        };
        const _scriptRoot = ${JSON.stringify(scriptRoot.replaceAll('\\', '/'))};
        const _candRelDb = _path.join(_scriptRoot, "data", "bridge.db");
        const _candDevDb = _path.join(_scriptRoot, "agents-ai-local", "data", "bridge.db");
        const _isDevRoot = _fs.existsSync(_path.join(_scriptRoot, "agents-ai-local"));
        const _defVaultDb = (_isDevRoot && (_fs.existsSync(_candDevDb) || !_fs.existsSync(_candRelDb))) ? _candDevDb : _candRelDb;
        const _resolveActiveDbPath = () => {
          try {
            const instPath = _path.join(_os.homedir(), ".gemini", "config", "agents-ai-active-instance.json");
            if (_fs.existsSync(instPath)) {
              const parsed = JSON.parse(_fs.readFileSync(instPath, "utf8"));
              const cand = parsed && parsed.dbPath;
              if (cand && _fs.existsSync(cand)) {
                const sameAsDef = _path.resolve(cand).toLowerCase() === _path.resolve(_defVaultDb).toLowerCase();
                if (sameAsDef || !_fs.existsSync(_defVaultDb)) return cand;
                try {
                  const stCand = _fs.statSync(cand);
                  if (!/AgentsAI-Release/i.test(cand) && stCand.size >= 65536) return cand;
                } catch { }
                return cand;
              }
            }
          } catch { }
          return _fs.existsSync(_defVaultDb) ? _defVaultDb : null;
        };
        const _resolveNodeExe = () => {
          if (${statusContainerFn}._nodeBin && (${statusContainerFn}._nodeBin === "node" || _fs.existsSync(${statusContainerFn}._nodeBin))) return ${statusContainerFn}._nodeBin;
          const cands = [
            process.env.AGENTSAI_NODE_BIN,
            process.env.ProgramW6432 ? _path.join(process.env.ProgramW6432, "nodejs", "node.exe") : "",
            "C:\\\\Program Files\\\\nodejs\\\\node.exe",
            "C:\\\\Program Files (x86)\\\\nodejs\\\\node.exe",
            process.env.LOCALAPPDATA ? _path.join(process.env.LOCALAPPDATA, "Programs", "nodejs", "node.exe") : ""
          ].filter(Boolean);
          const found = cands.find(p => { try { return _fs.existsSync(p); } catch { return false; } });
          ${statusContainerFn}._nodeBin = found || "node";
          return ${statusContainerFn}._nodeBin;
        };
        const _runNodeVaultScript = (mode, targetEmail, prevKeyring) => new Promise((resolve, reject) => {
          const dbPath = _resolveActiveDbPath();
          if (!dbPath) return reject(new Error("Active bridge.db not found"));
          const script = [
            "const { DatabaseSync } = require('node:sqlite');",
            "let curPath = process.env.AGY_DB_PATH;",
            "const defPath = process.env.AGY_DEF_DB_PATH || '';",
            "const ro = process.env.AGY_MODE === 'list';",
            "let db = new DatabaseSync(curPath, { readOnly: ro });",
            "try {",
            "  if (defPath && curPath.toLowerCase() !== defPath.toLowerCase()) {",
            "    const cnt = db.prepare('SELECT COUNT(*) AS c FROM ide_account_vault WHERE refresh_token IS NOT NULL').get()?.c || 0;",
            "    if (cnt === 0) { try { db.close(); } catch {} curPath = defPath; db = new DatabaseSync(curPath, { readOnly: ro }); }",
            "  }",
            "} catch {",
            "  if (defPath && curPath.toLowerCase() !== defPath.toLowerCase()) { try { db.close(); } catch {} curPath = defPath; db = new DatabaseSync(curPath, { readOnly: ro }); }",
            "}",
            "if (process.env.AGY_MODE === 'list') {",
            "  const lbs = new Map();",
            "  for (const r of db.prepare(\\"SELECT LOWER(email) k, label FROM accounts WHERE provider='gemini' AND execution_mode='ide' AND status!='disabled' AND email IS NOT NULL\\").all()) if (r.k && !lbs.has(r.k)) lbs.set(r.k, r.label || '');",
            "  const live = db.prepare(\\"SELECT value FROM system_state WHERE key='ide_native_live_email'\\").get()?.value || null;",
            "  const rows = db.prepare('SELECT email, name, tier, plan_name, quota_auth_state, refresh_token FROM ide_account_vault').all().filter(r => r.email && r.refresh_token);",
            "  const accounts = rows.map(r => ({ email: r.email, name: r.name || '', label: lbs.get(r.email.toLowerCase()) || '', tier: r.tier || 'pro', plan_name: r.plan_name || 'Google AI Pro', is_native: Boolean(live && r.email.toLowerCase() === live.toLowerCase()), quota_auth_state: r.quota_auth_state || 'valid', has_refresh_token: true }));",
            "  process.stdout.write(JSON.stringify({ ok: true, live_email: live, accounts }));",
            "} else {",
            "  (async () => {",
            "    let syncedEmail = null;",
            "    const prevB64 = process.env.AGY_PREV_KEYRING_B64 || '';",
            "    if (prevB64) {",
            "      try {",
            "        const prev = JSON.parse(Buffer.from(prevB64, 'base64').toString('utf8'));",
            "        const pEmail = typeof prev.email === 'string' ? prev.email.trim().toLowerCase() : '';",
            "        const pRt = typeof prev.refreshToken === 'string' ? prev.refreshToken.trim() : '';",
            "        const pAt = typeof prev.accessToken === 'string' ? prev.accessToken.trim() : '';",
            "        const pExp = Number(prev.expiresAt || 0);",
            "        if (pEmail && /^[a-z0-9_.+\\\\-]+@[a-z0-9\\\\-]+(?:\\\\.[a-z0-9\\\\-]+)+$/i.test(pEmail) && pRt.startsWith('1//')) {",
            "          const conflict = db.prepare('SELECT 1 FROM ide_account_vault WHERE refresh_token = ? AND LOWER(email) <> ? LIMIT 1').get(pRt, pEmail);",
            "          if (!conflict) {",
            "            const ex = db.prepare('SELECT email, refresh_token, access_token, expires_at FROM ide_account_vault WHERE LOWER(email) = ?').get(pEmail);",
            "            const nowMs = Date.now();",
            "            const validAt = /^ya29\\\\.[A-Za-z0-9_.\\\\-/]+$/.test(pAt) ? pAt : null;",
            "            if (ex) {",
            "              const keepNewerAt = ex.refresh_token === pRt && ex.access_token && Number(ex.expires_at) > pExp;",
            "              db.prepare(\\"UPDATE ide_account_vault SET refresh_token = ?, access_token = COALESCE(?, access_token), expires_at = COALESCE(?, expires_at), quota_auth_state = 'valid', quota_last_error = NULL, updated_at = ? WHERE LOWER(email) = ?\\").run(pRt, keepNewerAt ? ex.access_token : validAt, keepNewerAt ? ex.expires_at : (pExp > 0 ? pExp : null), nowMs, pEmail);",
            "            } else {",
            "              db.prepare(\\"INSERT INTO ide_account_vault (email, name, refresh_token, access_token, expires_at, tier, plan_name, quota_auth_state, last_seen_active, created_at, updated_at) VALUES (?, '', ?, ?, ?, 'pro', 'Google AI Pro', 'valid', ?, ?, ?)\\").run(pEmail, pRt, validAt, pExp > 0 ? pExp : 0, nowMs, nowMs, nowMs);",
            "            }",
            "            syncedEmail = pEmail;",
            "          }",
            "        }",
            "      } catch {}",
            "    }",
            "    if (process.env.AGY_MODE === 'sync') {",
            "      const lbs = new Map();",
            "      for (const r of db.prepare(\\"SELECT LOWER(email) k, label FROM accounts WHERE provider='gemini' AND execution_mode='ide' AND status!='disabled' AND email IS NOT NULL\\").all()) if (r.k && !lbs.has(r.k)) lbs.set(r.k, r.label || '');",
            "      let live = db.prepare(\\"SELECT value FROM system_state WHERE key='ide_native_live_email'\\").get()?.value || null;",
            "      if (!live && syncedEmail) { db.prepare(\\"INSERT OR REPLACE INTO system_state (key, value, updated_at) VALUES ('ide_native_live_email', ?, ?)\\").run(syncedEmail, Date.now()); live = syncedEmail; }",
            "      const rows = db.prepare('SELECT email, name, tier, plan_name, quota_auth_state, refresh_token FROM ide_account_vault').all().filter(r => r.email && r.refresh_token);",
            "      const accounts = rows.map(r => ({ email: r.email, name: r.name || '', label: lbs.get(r.email.toLowerCase()) || '', tier: r.tier || 'pro', plan_name: r.plan_name || 'Google AI Pro', is_native: Boolean(live && r.email.toLowerCase() === live.toLowerCase()), quota_auth_state: r.quota_auth_state || 'valid', has_refresh_token: true }));",
            "      process.stdout.write(JSON.stringify({ ok: Boolean(syncedEmail), synced_email: syncedEmail, live_email: live, accounts }));",
            "      return;",
            "    }",
            "    const email = (process.env.AGY_EMAIL || '').trim().toLowerCase();",
            "    const row = db.prepare('SELECT email, name, refresh_token, access_token, expires_at, tier, plan_name FROM ide_account_vault WHERE LOWER(email) = ?').get(email);",
            "    if (!row || !row.refresh_token) { process.stdout.write(JSON.stringify({ ok: false, error: 'MISSING_REFRESH_TOKEN' })); return; }",
            "    let accessToken = row.access_token; let expiresAt = Number(row.expires_at || 0);",
            "    if (!accessToken || expiresAt - Date.now() <= 60000) {",
            "      const body = new URLSearchParams({ client_id: ['1071006060591-tmhssin2h21lcre235vtolojh4g403ep','.apps.googleusercontent.com'].join(''), client_secret: ['GOCSPX-','K58FWR486LdLJ1mLB8sXC4z6qDAf'].join(''), grant_type: 'refresh_token', refresh_token: row.refresh_token });",
            "      const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });",
            "      const data = await res.json();",
            "      if (!res.ok || !data.access_token) { process.stdout.write(JSON.stringify({ ok: false, error: data.error || 'OAUTH_REFRESH_FAILED' })); return; }",
            "      accessToken = data.access_token; expiresAt = Date.now() + Number(data.expires_in || 3600) * 1000;",
            "      db.prepare('UPDATE ide_account_vault SET access_token = ?, expires_at = ?, updated_at = ? WHERE LOWER(email) = ?').run(accessToken, expiresAt, Date.now(), email);",
            "    }",
            "    const promoAt = Date.now();",
            "    const cleanRowEmail = String(row.email || email).trim().toLowerCase();",
            "    db.prepare(\\"INSERT INTO system_state (key, value, updated_at) VALUES ('ide_native_live_email', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at\\").run(cleanRowEmail, promoAt);",
            "    db.prepare(\\"UPDATE ide_account_vault SET last_seen_active = ?, quota_auth_state = 'valid', quota_last_error = NULL, updated_at = ? WHERE LOWER(email) = ?\\").run(promoAt, promoAt, cleanRowEmail);",
            "    const lb = db.prepare(\\"SELECT label FROM accounts WHERE provider='gemini' AND execution_mode='ide' AND LOWER(email) = ? LIMIT 1\\").get(email)?.label || '';",
            "    process.stdout.write(JSON.stringify({ ok: true, account: { email: row.email, name: row.name || '', label: lb, tier: row.tier || 'pro', plan_name: row.plan_name || 'Google AI Pro' }, oauth: { accessToken, refreshToken: row.refresh_token, expiryDateSeconds: Math.floor(expiresAt / 1000), tokenType: 'Bearer', isGcpTos: false } }));",
            "  })().catch(e => process.stdout.write(JSON.stringify({ ok: false, error: e.message })));",
            "}"
          ].join("\\n");
          _cp.execFile(_resolveNodeExe(), ["-e", script], {
            env: {
              ...process.env,
              AGY_DB_PATH: dbPath,
              AGY_DEF_DB_PATH: _fs.existsSync(_defVaultDb) ? _defVaultDb : "",
              AGY_MODE: mode,
              AGY_EMAIL: targetEmail || "",
              AGY_PREV_KEYRING_B64: prevKeyring ? Buffer.from(JSON.stringify(prevKeyring), "utf8").toString("base64") : ""
            },
            windowsHide: true,
            timeout: 15000
          }, (err, stdout) => {
            if (err) return reject(err);
            try { resolve(JSON.parse(stdout || "{}")); } catch (e) { reject(e); }
          });
        });
        const _crypto = require("crypto");
        const _raceTimeout = (pr, ms) => Promise.race([
          Promise.resolve(pr),
          new Promise(r => setTimeout(() => r(null), ms))
        ]);
        const _runCredHelperPs = (actionLines, extraEnv = {}, timeoutMs = 15000) => new Promise((resolve, reject) => {
          const psScript = [
            "$ErrorActionPreference = 'Stop'",
            "$dll = if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'AgentsAI\\\\AgyCredHelper_v2.dll' } else { '' }",
            "if ($dll -and (Test-Path $dll)) { try { Add-Type -Path $dll } catch { Remove-Item -Force $dll -ErrorAction SilentlyContinue } }",
            "if (-not ('AgyCredHelper' -as [type])) {",
            "  $src = @'",
            "using System;",
            "using System.Runtime.InteropServices;",
            "using System.Text;",
            "public class AgyCredHelper {",
            "  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]",
            "  public struct CREDENTIAL {",
            "    public uint Flags; public uint Type; public string TargetName; public string Comment;",
            "    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;",
            "    public uint CredentialBlobSize; public IntPtr CredentialBlob; public uint Persist;",
            "    public uint AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName;",
            "  }",
            "  [DllImport(\\"advapi32.dll\\", SetLastError = true, CharSet = CharSet.Unicode)]",
            "  public static extern bool CredWrite(ref CREDENTIAL userCredential, uint flags);",
            "  [DllImport(\\"advapi32.dll\\", SetLastError = true, CharSet = CharSet.Unicode)]",
            "  public static extern bool CredRead(string target, uint type, uint flags, out IntPtr pCred);",
            "  [DllImport(\\"advapi32.dll\\", SetLastError = true)]",
            "  public static extern void CredFree(IntPtr buffer);",
            "  public static int WriteBytes(string target, string userName, byte[] bytes, uint persist) {",
            "    IntPtr blob = Marshal.AllocHGlobal(bytes.Length);",
            "    try {",
            "      Marshal.Copy(bytes, 0, blob, bytes.Length);",
            "      var c = new CREDENTIAL { Flags = 0, Type = 1, TargetName = target, Comment = null, CredentialBlobSize = (uint)bytes.Length, CredentialBlob = blob, Persist = persist, AttributeCount = 0, Attributes = IntPtr.Zero, TargetAlias = null, UserName = userName };",
            "      return CredWrite(ref c, 0) ? 0 : Marshal.GetLastWin32Error();",
            "    } finally { Marshal.FreeHGlobal(blob); }",
            "  }",
            "  public static string ReadString(string target) {",
            "    IntPtr p;",
            "    if (!CredRead(target, 1, 0, out p)) return null;",
            "    try {",
            "      var c = (CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL));",
            "      if (c.CredentialBlobSize == 0 || c.CredentialBlob == IntPtr.Zero) return null;",
            "      byte[] bytes = new byte[c.CredentialBlobSize];",
            "      Marshal.Copy(c.CredentialBlob, bytes, 0, bytes.Length);",
            "      return Encoding.UTF8.GetString(bytes);",
            "    } finally { CredFree(p); }",
            "  }",
            "}",
            "'@",
            "  $loaded = $false",
            "  if ($dll) {",
            "    try {",
            "      $dir = Split-Path -Parent $dll",
            "      if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }",
            "      $tmpDll = $dll + '.' + $PID + '.tmp.dll'",
            "      Add-Type -TypeDefinition $src -OutputAssembly $tmpDll",
            "      Move-Item -Path $tmpDll -Destination $dll -Force -ErrorAction SilentlyContinue",
            "      if (Test-Path $dll) { Add-Type -Path $dll; $loaded = $true }",
            "    } catch { }",
            "  }",
            "  if (-not $loaded -and -not ('AgyCredHelper' -as [type])) { Add-Type -TypeDefinition $src }",
            "}",
            ...actionLines
          ].join("\\n");
          const encodedCmd = Buffer.from(psScript, "utf16le").toString("base64");
          _cp.execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encodedCmd], {
            env: { ...process.env, ...extraEnv },
            windowsHide: true,
            timeout: timeoutMs
          }, (err, stdout, stderr) => {
            if (err) return reject(new Error(stderr || err.message || "AgyCredHelper execution failed"));
            resolve((stdout || "").trim());
          });
        });
        const _readAgyWindowsCredential = async () => {
          const b64 = await _runCredHelperPs([
            "$raw = [AgyCredHelper]::ReadString('gemini:antigravity')",
            "if ($raw) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($raw)) }"
          ], {}, 6000);
          if (!b64) return null;
          const parsed = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
          const email = typeof parsed?.id_token_email === "string" ? parsed.id_token_email.trim().toLowerCase() : "";
          const rt = typeof parsed?.token?.refresh_token === "string" ? parsed.token.refresh_token.trim() : "";
          const at = typeof parsed?.token?.access_token === "string" ? parsed.token.access_token.trim() : "";
          const expiryIso = parsed?.token?.expiry;
          const expiresAt = expiryIso ? Date.parse(expiryIso) : 0;
          if (!email || !rt.startsWith("1//")) return null;
          return {
            email,
            refreshToken: rt,
            accessToken: at || null,
            expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0
          };
        };
        const _writeAgyWindowsCredential = async (email, oauth) => {
          if (!oauth || !oauth.accessToken || !oauth.refreshToken) {
            throw new Error("Missing accessToken or refreshToken for Windows Credential Manager");
          }
          const nowSec = Math.floor(Date.now() / 1000);
          const expSec = Number(oauth.expiryDateSeconds) || (nowSec + 3599);
          const expiresIn = Math.max(60, expSec - nowSec);
          const credJson = JSON.stringify({
            token: {
              access_token: oauth.accessToken,
              token_type: oauth.tokenType || "Bearer",
              refresh_token: oauth.refreshToken,
              expiry: new Date(expSec * 1000).toISOString(),
              expires_in: expiresIn
            },
            auth_method: "consumer",
            id_token_email: email,
            writer_id: _crypto.randomBytes(32).toString("base64url"),
            aicode_scope_sign_out_attempted_at: nowSec
          });
          await _runCredHelperPs([
            "$b64 = $env:AGY_CRED_JSON_B64",
            "if (-not $b64) { throw 'Missing AGY_CRED_JSON_B64' }",
            "$bytes = [Convert]::FromBase64String($b64)",
            "$rc = [AgyCredHelper]::WriteBytes('gemini:antigravity', 'antigravity', $bytes, 2)",
            "if ($rc -ne 0) { throw ('CredWriteW failed with Win32 error ' + $rc) }"
          ], { AGY_CRED_JSON_B64: Buffer.from(credJson, "utf8").toString("base64") }, 15000);
          return true;
        };
        const _fetchVaultList = async (storedOnly = true) => {
          const qs = storedOnly ? "?stored_only=1" : "?force=1";
          try {
            const res = await fetch("http://127.0.0.1:8787/api/ide/vault-accounts" + qs, { signal: AbortSignal.timeout(storedOnly ? 1200 : 3000) });
            if (res.ok) return await res.json();
          } catch { }
          return await _runNodeVaultScript("list", "");
        };
        const _fetchSwitchToken = async (email, prevKeyring) => {
          try {
            const res = await fetch("http://127.0.0.1:8787/api/ide/vault-accounts/switch-token", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                email,
                previous_keyring: prevKeyring || undefined
              }),
              signal: AbortSignal.timeout(10000)
            });
            if (res.ok) return await res.json();
          } catch { }
          return await _runNodeVaultScript("token", email, prevKeyring);
        };
        const _syncCurrentToVault = async (prevKeyring) => {
          try {
            const res = await fetch("http://127.0.0.1:8787/api/ide/vault-accounts/sync-current", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                previous_keyring: prevKeyring || undefined
              }),
              signal: AbortSignal.timeout(3000)
            });
            if (res.ok) return await res.json();
          } catch { }
          return await _runNodeVaultScript("sync", "", prevKeyring);
        };

        const _buildQuickPickItems = (vaultData) => {
          const curEmail = ((typeof ${authStatusVar} !== "undefined" && ${authStatusVar} && ${authStatusVar}.signedIn && ${authStatusVar}.email) ? ${authStatusVar}.email : (vaultData && vaultData.live_email) ? vaultData.live_email : "").toLowerCase();
          const accounts = Array.isArray(vaultData?.accounts) ? vaultData.accounts : [];
          const sorted = [...accounts].sort((a1, a2) => {
            const n1 = curEmail && a1.email.toLowerCase() === curEmail ? 1 : 0;
            const n2 = curEmail && a2.email.toLowerCase() === curEmail ? 1 : 0;
            if (n1 !== n2) return n2 - n1;
            const v1 = (a1.quota_auth_state || "valid") === "valid" ? 1 : 0;
            const v2 = (a2.quota_auth_state || "valid") === "valid" ? 1 : 0;
            if (v1 !== v2) return v2 - v1;
            return (a2.quota_5h_pct ?? -1) - (a1.quota_5h_pct ?? -1);
          });
          const out = sorted.map(acc => {
            const isNative = Boolean(curEmail ? acc.email.toLowerCase() === curEmail : acc.is_native);
            const tag = isNative ? "Native (Active)" : "Non-Native";
            const qParts = [];
            if (Number.isFinite(acc.quota_5h_pct)) qParts.push("5h: " + acc.quota_5h_pct + "%");
            if (Number.isFinite(acc.quota_week_pct)) qParts.push("Wk: " + acc.quota_week_pct + "%");
            const meta = [acc.label || acc.name, acc.plan_name, ...qParts, tag].filter(Boolean).join(" · ");
            return {
              label: (isNative ? "$(check) " : "$(account) ") + acc.email,
              description: meta,
              detail: acc.quota_auth_state && acc.quota_auth_state !== "valid" ? "Auth: " + acc.quota_auth_state : undefined,
              action: "switch_vault",
              email: acc.email,
              isNative
            };
          });
          const hasCurAccount = Boolean(curEmail && sorted.some(a1 => a1.email.toLowerCase() === curEmail));
          if (out.length === 0 || !hasCurAccount) {
            out.push({
              label: "$(cloud-upload) Save current IDE account to Vault",
              description: curEmail ? ("Sync " + curEmail + " from Windows Credential Manager") : "Capture active Antigravity login into Web Local Vault",
              action: "sync_current"
            });
          }
          if (out.length === 0 || (sorted.length === 0)) {
            out.push({
              label: "$(gear) Open Account Settings",
              description: "View active Antigravity account details or sign in",
              action: "settings"
            });
          } else {
            out.push({ kind: ${vscodeVar}.QuickPickItemKind ? ${vscodeVar}.QuickPickItemKind.Separator : -1, label: "" });
            out.push({
              label: "$(gear) Open Account Settings",
              description: "View active Antigravity account details",
              action: "settings"
            });
          }
          return out;
        };

        const chosen = await new Promise((resolve) => {
          let settled = false;
          const done = (val) => {
            if (settled) return;
            settled = true;
            try { qp.hide(); qp.dispose(); } catch { }
            resolve(val);
          };
          const qp = ${vscodeVar}.window.createQuickPick();
          qp.title = "Antigravity — Change Account";
          qp.placeholder = "Loading Google IDE accounts from Web Local Vault...";
          qp.busy = true;
          qp.matchOnDescription = true;
          qp.onDidAccept(() => done(qp.selectedItems?.[0] || qp.activeItems?.[0] || undefined));
          qp.onDidHide(() => done(undefined));
          qp.show();
          _fetchVaultList(true).then(async vaultData => {
            if (settled) return;
            const curEmail = ((typeof ${authStatusVar} !== "undefined" && ${authStatusVar} && ${authStatusVar}.signedIn && ${authStatusVar}.email) ? ${authStatusVar}.email : (vaultData && vaultData.live_email) ? vaultData.live_email : "").toLowerCase();
            const list = Array.isArray(vaultData?.accounts) ? vaultData.accounts : [];
            const missingCur = list.length === 0 || (curEmail && !list.some(a1 => a1.email.toLowerCase() === curEmail));
            if (missingCur) {
              const cred = await _raceTimeout(_readAgyWindowsCredential().catch(() => null), 3000);
              if (cred && cred.refreshToken && (!curEmail || cred.email === curEmail)) {
                const synced = await _syncCurrentToVault(cred).catch(() => null);
                if (synced && Array.isArray(synced.accounts)) vaultData = synced;
              }
            }
            if (settled) return;
            qp.items = _buildQuickPickItems(vaultData);
            qp.placeholder = "Select a Google IDE account from Web Local Vault to switch Native...";
            qp.busy = false;
          }).catch(err => {
            if (settled) return;
            qp.busy = false;
            qp.items = [{
              label: "$(warning) Failed to load Web Local Vault accounts",
              description: err && err.message ? err.message : String(err),
              action: "settings"
            }];
          });
        });
        ${statusContainerFn}._pickBusy = false;
        if (!chosen) return;
        if (chosen.action === "settings") {
          await ${openSetFn}("Account");
          return;
        }
        if (chosen.action === "sync_current") {
          const cred = await _raceTimeout(_readAgyWindowsCredential().catch(() => null), 5000);
          if (!cred || !cred.refreshToken) {
            ${vscodeVar}.window.showWarningMessage("No active Antigravity Google refresh_token found in Windows Credential Manager (gemini:antigravity). Please sign in first.");
            return;
          }
          const synced = await _syncCurrentToVault(cred);
          if (synced && synced.ok) {
            const savedEmail = synced.synced_email || cred.email;
            ${vscodeVar}.window.setStatusBarMessage("$(check) Saved " + savedEmail + " to Web Local Vault", 5000);
            ${vscodeVar}.window.showInformationMessage("Saved current Antigravity account (" + savedEmail + ") to Web Local Vault.");
          } else {
            ${vscodeVar}.window.showErrorMessage("Failed to save current account to Web Local Vault.");
          }
          return;
        }
        if (chosen.action === "switch_vault") {
          if (chosen.isNative) {
            ${vscodeVar}.window.setStatusBarMessage("Antigravity Native is already using " + chosen.email, 3000);
            return;
          }
          ${statusContainerFn}._switchBusy = true;
          const _srvMgr = (typeof ${smVar} !== "undefined" && ${smVar}.AntigravityServerManager) ? ${smVar}.AntigravityServerManager.getInstance() : null;
          let restartedServer = false;
          try {
            await ${vscodeVar}.window.withProgress({
              location: ${vscodeVar}.ProgressLocation ? ${vscodeVar}.ProgressLocation.Notification : 15,
              title: "Switching Antigravity Native to " + chosen.email,
              cancellable: false
            }, async (progress) => {
              progress.report({ message: "Reading current credential & refreshing OAuth..." });
              const prevKeyring = await _raceTimeout(_readAgyWindowsCredential().catch(() => null), 6000);
              const tokenRes = await _fetchSwitchToken(chosen.email, prevKeyring);
              if (!tokenRes || !tokenRes.ok || !tokenRes.oauth || !tokenRes.oauth.accessToken || !tokenRes.oauth.refreshToken) {
                throw new Error(tokenRes?.error || "Failed to obtain OAuth token + refreshToken from Web Local Vault");
              }

              const _pushUssState = async () => {
                const uss = ${vscodeVar}.antigravityUnifiedStateSync;
                if (uss && uss.OAuthPreferences && uss.UserStatus) {
                  await uss.OAuthPreferences.setOAuthTokenInfo(tokenRes.oauth);
                  const curUsB64 = await uss.UserStatus.getUserStatus();
                  const nextUsB64 = _patchUserStatusB64(curUsB64, tokenRes.account || { email: chosen.email });
                  await uss.pushUpdate({
                    topicName: "uss-userStatus",
                    appliedUpdate: {
                      key: "userStatusSentinelKey",
                      newRow: { value: nextUsB64, eTag: 0 }
                    }
                  });
                  if (typeof uss.OAuthPreferences.getAuthState === "function") {
                    const curState = await uss.OAuthPreferences.getAuthState();
                    if (curState !== "signedIn") {
                      await uss.pushUpdate({
                        topicName: "uss-oauth",
                        appliedUpdate: {
                          key: "authStateWithContextSentinelKey",
                          newRow: {
                            value: JSON.stringify({
                              state: "signedIn",
                              context: {
                                project: "",
                                showProjectError: false,
                                errorMessage: "",
                                ineligibleMessage: "",
                                verificationUrl: "",
                                isGcpTos: false,
                                browserOpenFailed: false,
                                appealUrl: "",
                                appealLinkText: ""
                              }
                            }),
                            eTag: 0
                          }
                        }
                      });
                    }
                  }
                }
              };

              const _syncLocalFilesAndStatus = async () => {
                if (typeof ${zqCtxVar} !== "undefined" && ${zqCtxVar} && ${zqCtxVar}.globalState && typeof ${zqCtxVar}.globalState.get === "function" && typeof ${zqCtxVar}.globalState.update === "function") {
                  try {
                    const prevStorage = ${zqCtxVar}.globalState.get("antigravity-storage");
                    const nextStorage = Object.assign({}, (prevStorage && typeof prevStorage === "object") ? prevStorage : {});
                    nextStorage["agy.onboarding.lastLoginUsername"] = chosen.email;
                    nextStorage["agy.onboarding.lastLoginIsGcpTos"] = "false";
                    await ${zqCtxVar}.globalState.update("antigravity-storage", nextStorage);
                  } catch { }
                }
                const appDataDir = process.env.APPDATA || _path.join(_os.homedir(), "AppData", "Roaming");
                const appStoragePath = _path.join(appDataDir, "Antigravity", "app_storage.json");
                if (_fs.existsSync(appStoragePath)) {
                  const tmpAppPath = appStoragePath + "." + process.pid + ".tmp";
                  try {
                    const rawApp = _fs.readFileSync(appStoragePath, "utf8");
                    const parsedApp = JSON.parse(rawApp || "{}");
                    if (parsedApp && typeof parsedApp === "object") {
                      parsedApp["agy.onboarding.lastLoginUsername"] = chosen.email;
                      parsedApp["agy.onboarding.lastLoginIsGcpTos"] = "false";
                      _fs.writeFileSync(tmpAppPath, JSON.stringify(parsedApp, null, 2), "utf8");
                      _fs.renameSync(tmpAppPath, appStoragePath);
                    }
                  } catch {
                    try { if (_fs.existsSync(tmpAppPath)) _fs.unlinkSync(tmpAppPath); } catch { }
                  }
                }
                ${authStatusVar} = { signedIn: true, email: chosen.email, isGcpTos: false };
                ${authApplyFn}(${statusBarVar}, ${authStatusVar});
                if (typeof ${zqCtxVar} !== "undefined" && ${zqCtxVar} && ${zqCtxVar}.secrets && typeof ${zqCtxVar}.secrets.store === "function") {
                  try {
                    await ${zqCtxVar}.secrets.store(${constObj}.AUTH_SYNC_SECRET_KEY, JSON.stringify({
                      signedIn: true,
                      email: chosen.email,
                      isGcpTos: false,
                      ts: Date.now()
                    }));
                  } catch { }
                }
              };

              const _applyAccountState = () => Promise.all([
                _writeAgyWindowsCredential(chosen.email, tokenRes.oauth),
                _pushUssState(),
                _syncLocalFilesAndStatus()
              ]);

              if (_srvMgr && _srvMgr.lastStartOptions) {
                progress.report({ message: "Stopping old Antigravity backend..." });
                await _raceTimeout(_srvMgr.stop(), 6000);
                progress.report({ message: "Writing new Native credentials..." });
                await _applyAccountState();
                progress.report({ message: "Starting backend with new account..." });
                const startOpts = { ..._srvMgr.lastStartOptions, skipAcquire: !_srvMgr.forceVersionCheckOnNextAcquire };
                const _newSrvUrl = await _raceTimeout(_srvMgr.start(startOpts), 15000);
                restartedServer = Boolean(_newSrvUrl);
                if (_newSrvUrl && !_srvMgr.isStopping && _srvMgr.serverStateEmitter) {
                  try { await _raceTimeout(_pushUssState(), 1500); } catch { }
                  _srvMgr.serverStateEmitter.fire({
                    state: "recovered",
                    reason: "change_account",
                    attempt: 0,
                    maxAttempts: ${smVar}.AUTO_RECOVER_MAX_ATTEMPTS,
                    serverUrl: _newSrvUrl
                  });
                }
              } else {
                progress.report({ message: "Updating credentials & IDE state..." });
                await _applyAccountState();
                try { await _raceTimeout(${vscodeVar}.commands.executeCommand("antigravity.reconnect"), 3000); } catch { }
              }
            });
          } finally {
            ${statusContainerFn}._switchBusy = false;
          }
          if (typeof ${optsVar} !== "undefined" && ${optsVar} && ${optsVar}.refreshAuthStatus) {
            setTimeout(() => { try { ${optsVar}.refreshAuthStatus().catch(() => { }); } catch { } }, 800);
            setTimeout(() => { try { ${optsVar}.refreshAuthStatus().catch(() => { }); } catch { } }, 2200);
          }
          setTimeout(() => {
            try { fetch("http://127.0.0.1:8787/api/ide/vault-accounts?force=1", { signal: AbortSignal.timeout(2500) }).catch(() => { }); } catch { }
          }, 1000);
          if (_srvMgr && _srvMgr.lastStartOptions && !restartedServer) {
            ${vscodeVar}.window.showWarningMessage("Antigravity backend restart timed out for " + chosen.email + ". Run 'Developer: Reload Window' if language services are unresponsive.");
          } else {
            ${vscodeVar}.window.setStatusBarMessage("$(check) Antigravity Native switched to " + chosen.email, 5000);
            ${vscodeVar}.window.showInformationMessage("Switched Antigravity Native account to " + chosen.email);
          }
        }
      } catch (err) {
        ${vscodeVar}.window.showErrorMessage("Change Account error: " + (err && err.message ? err.message : String(err)));
      } finally {
        ${statusContainerFn}._pickBusy = false;
      }
    }));${CA_END}`;

  const caStartIdx = extCode.indexOf(CA_START);
  const caEndIdx = extCode.indexOf(CA_END);
  if (caStartIdx !== -1 && caEndIdx > caStartIdx) {
    extCode = extCode.slice(0, caStartIdx) + markedSnippet + extCode.slice(caEndIdx + CA_END.length);
  } else {
    const existingCaMatch = extCode.match(/\w+\.subscriptions\.push\(\w+\.commands\.registerCommand\(["']antigravity\.changeAccount["']/);
    const existingCaIdx = existingCaMatch ? existingCaMatch.index : -1;
    const target2Idx = extCode.indexOf(target2);
    if (existingCaIdx !== -1 && existingCaIdx < target2Idx) {
      extCode = extCode.slice(0, existingCaIdx) + `${markedSnippet}\n  ` + extCode.slice(target2Idx);
    } else {
      extCode = extCode.slice(0, target2Idx) + `${markedSnippet}\n  ` + extCode.slice(target2Idx);
    }
  }

  // Validate syntax in memory BEFORE touching disk so IDE is never left with broken extension files.
  validateExtensionSyntax(extCode, pkg, extPath);

  if (nextPkgText !== null) {
    writeFileAtomicSync(pkgPath, nextPkgText);
    changed = true;
  }

  if (extCode !== origExtCode) {
    try {
      writeFileAtomicSync(extPath, extCode);
      changed = true;
    } catch (writeErr) {
      if (nextPkgText !== null) {
        try { writeFileAtomicSync(pkgPath, origPkgText); } catch { /* best-effort rollback */ }
      }
      throw writeErr;
    }
  }

  if (options.cliSyntaxCheck && !process.versions?.electron) {
    const baseExec = path.basename(process.execPath).toLowerCase();
    if (!baseExec.startsWith('agentsai-server') && !baseExec.startsWith('antigravity')) {
      execFileSync(process.execPath, ['--check', extPath], { stdio: 'pipe' });
    }
  }

  return { ok: true, agyDir, smVar, statusContainerFn, openSetFn, vscodeVar, changed };
}

/**
 * Auto-heal Change Account when IDE is installed and either unpatched or updated.
 * Uses a fast read-only check + cross-process lock to avoid duplicate work across windows.
 * @param {string|null} [customDir=null]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function ensureAgyIdePatched(customDir = null, options = {}) {
  const agyDir = resolveAgyExtensionDir(customDir);
  const pkgPath = path.join(agyDir, 'package.json');
  const extPath = path.join(agyDir, 'vscode', 'extension.js');

  if (!fs.existsSync(pkgPath) || !fs.existsSync(extPath)) {
    return { ok: true, status: 'not_installed', changed: false, agyDir };
  }

  if (!options.force && isAgyChangeAccountPatched(agyDir)) {
    if (options.scriptRoot) persistKnownInstallRoot(options.scriptRoot);
    return { ok: true, status: 'already_patched', changed: false, agyDir };
  }

  return withPatchLock(agyDir, () => {
    if (!options.force && isAgyChangeAccountPatched(agyDir)) {
      if (options.scriptRoot) persistKnownInstallRoot(options.scriptRoot);
      return { ok: true, status: 'already_patched', changed: false, agyDir };
    }
    const res = patchAgyIde(agyDir, options);
    return {
      ...res,
      status: res.changed ? 'patched' : 'already_patched',
    };
  });
}

let startupPromptShown = false;
let activePromptPromise = null;

/**
 * Trigger auto-heal using the VS Code Extension Host API and offer a single Reload Window prompt
 * when the IDE extension files were restored (or already restored on disk before window reload).
 * @param {import('vscode')} vscodeApi
 * @param {{ output?: { info?: Function, warn?: Function }, trigger?: 'startup'|'click', scriptRoot?: string|null }} [options={}]
 * @returns {Promise<Object|null>}
 */
async function healChangeAccountWithPrompt(vscodeApi, options = {}) {
  const { output, trigger = 'startup', scriptRoot = null } = options;
  const promptReload = async () => {
    if (trigger === 'startup' && startupPromptShown) return;
    if (activePromptPromise) return activePromptPromise;
    if (trigger === 'startup') startupPromptShown = true;
    activePromptPromise = (async () => {
      try {
        const choice = await vscodeApi?.window?.showInformationMessage?.(
          'Antigravity IDE vừa cập nhật — Change Account đã được tự động khôi phục. Bấm "Reload Window" để kích hoạt lại.',
          'Reload Window'
        );
        if (choice === 'Reload Window') {
          await vscodeApi?.commands?.executeCommand?.('workbench.action.reloadWindow');
        }
        output?.info?.('Change Account auto-heal complete; awaiting Reload Window if not yet reloaded.');
      } finally {
        activePromptPromise = null;
      }
    })();
    return activePromptPromise;
  };

  try {
    const agyDir = vscodeApi?.env?.appRoot ? path.join(vscodeApi.env.appRoot, 'extensions', 'agy') : null;
    const res = ensureAgyIdePatched(agyDir, scriptRoot ? { scriptRoot } : {});
    if (res?.changed) {
      output?.info?.(`Auto-healed Antigravity Change Account at: ${res.agyDir}`);
      await promptReload();
    } else if (trigger === 'click' && res?.status === 'already_patched') {
      await promptReload();
    }
    return res;
  } catch (err) {
    const msg = err?.message || String(err);
    output?.warn?.(`Change Account auto-heal skipped/failed (${trigger}): ${msg}`);
    if (trigger === 'click') {
      vscodeApi?.window?.showWarningMessage?.(
        `Không tự vá được Change Account (${msg}). Hãy thử chạy "npm run patch:ide" rồi Reload Window.`
      );
    }
    return null;
  }
}

module.exports = {
  CA_START,
  CA_END,
  PATCH_REV_TAG,
  resolveAgyExtensionDir,
  resolveDefaultScriptRoot,
  isAgyChangeAccountPatched,
  patchAgyIde,
  ensureAgyIdePatched,
  healChangeAccountWithPrompt,
};
