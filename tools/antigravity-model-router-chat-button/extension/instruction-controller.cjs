const os = require('node:os');
const path = require('node:path');
const MAX_BYTES = 256 * 1024;
const IGNORED_SUBPROJECT_DIRS = new Set([
  'node_modules', 'dist', 'build', 'out', 'coverage', 'public', 'old', 'backup',
  'logs', 'tmp', 'temp', 'vendor', 'ai-core', 'plugins', 'tools', 'docs', 'plans', 'changelog', 'docker',
  'src', 'app', 'pages', 'components', 'modules', 'controllers', 'routes', 'services',
  'middleware', 'middlewares', 'mongo_backups', 'data', 'assets', 'styles'
]);

function normalizeFsKey(fsPath) {
  return path.resolve(fsPath || '').replaceAll('\\', '/').toLowerCase();
}
/**
 * Document picker catalog. Add an entry here to expose it in the dropdown.
 * Paths are relative to the selected workspace and shared core respectively.
 * @note `model-router` is activated from the native Select Model dropdown (`Orchestrator (Router) [Mod]`)
 * and kept only in `RESOLVABLE_DOCUMENTS` for backward compatibility with legacy direct-command callers.
 * @type {ReadonlyArray<{id: string, label: string, project?: string, core?: string, selectable?: boolean, children?: string[]}>}
 */
const DOCUMENTS = Object.freeze([
  { id: 'agents', label: 'AGENTS', project: 'AGENTS.md', core: 'rules/AGENTS.md' },
  { id: 'skill', label: 'SKILL', project: '.ai/SKILL.md', core: '.ai/SKILL.md' },
  { id: 'frontend', label: 'frontend', project: '.ai/rules/frontend.md', core: '.ai/rules/frontend.md' },
  { id: 'backend', label: 'backend', project: '.ai/rules/backend.md', core: '.ai/rules/backend.md' },
  { id: 'fullstack', label: 'fullstack', project: '.ai/rules/fullstack.md', core: '.ai/rules/fullstack.md', children: ['frontend', 'backend'] },
  { id: 'coding', label: 'coding', project: '.ai/rules/coding.md', core: '.ai/rules/coding.md' },
  { id: 'design', label: 'design', project: '.ai/rules/design.md', core: '.ai/rules/design.md' },
  { id: 'general', label: 'general', project: '.ai/rules/general.md', core: '.ai/rules/general.md' },
  { id: 'experience', label: 'experience', project: '.ai/rules/experience.md', core: '.ai/rules/experience.md', children: ['coding', 'design', 'general'] },
  { id: 'peak-verification', label: 'peak-verification', project: '.ai/rules/peak-verification.md', core: '.ai/rules/peak-verification.md' },
  { id: 'ai-standards', label: 'ai-standards', project: '.ai/rules/ai-standards.md', core: '.ai/rules/ai-standards.md' },
  { id: 'docker', label: 'docker', project: '.ai/rules/docker.md', core: '.ai/rules/docker.md' },
  { id: 'seo', label: 'seo', project: '.ai/rules/seo.md', core: '.ai/rules/seo.md' },
  { id: 'ui-generator', label: 'ui-generator', project: '.ai/rules/ui-generator.md', core: '.ai/rules/ui-generator.md' },
  { id: 'recover-chat-history', label: 'recover-chat-history', project: '.ai/skills/recover-chat-history.md', core: '.ai/skills/recover-chat-history.md' },
  { id: 'other', label: 'Khác', selectable: false, children: ['ai-standards', 'docker', 'seo', 'ui-generator', 'recover-chat-history'] }
]);
const LEGACY_HIDDEN_DOCUMENTS = Object.freeze([
  { id: 'model-router', label: 'model-router', project: '.ai/model-router.md', core: '.ai/model-router.md' }
]);
const RESOLVABLE_DOCUMENTS = Object.freeze([...DOCUMENTS, ...LEGACY_HIDDEN_DOCUMENTS]);

/**
 * @typedef {object} AttachmentReceipt
 * @property {'attached'|'busy'|'cancelled'|'error'} status
 * @property {string} [id]
 * @property {string} [label]
 * @property {string} [path]
 * @property {'project'|'core'} [source]
 */

/**
 * Resolve project-first documents and attach via the native IDE API.
 * Only a missing project file permits core fallback; never auto-send.
 * @param {typeof import('vscode')} vscode
 * @returns {{attach: (id: string) => Promise<AttachmentReceipt>, resolve: Function}}
 */
function createInstructionController(vscode) {
  let attaching = false;
  /** Validate file type and size before reading bytes (avoids eager readFile on unpicked sub-projects). */
  async function statFile(uri) {
    const stat = await vscode.workspace.fs.stat(uri);
    if (!(stat.type & vscode.FileType.File)) throw new Error(`Tài liệu không phải file: ${uri.fsPath}`);
    if (stat.size > MAX_BYTES) throw new Error(`Tài liệu vượt giới hạn 256 KB: ${uri.fsPath}`);
    return uri;
  }
  /** Validate a real, readable, non-empty document before attaching it. */
  async function read(uri) {
    await statFile(uri);
    const bytes = await vscode.workspace.fs.readFile(uri);
    if (bytes.length > MAX_BYTES) throw new Error(`Tài liệu vượt giới hạn 256 KB: ${uri.fsPath}`);
    if (!Buffer.from(bytes).toString('utf8').replace(/^\uFEFF/, '').trim()) throw new Error(`Tài liệu rỗng: ${uri.fsPath}`);
    return uri;
  }
  /**
   * Discover depth 1..3 sub-project roots that contain a `.ai` folder (e.g. FullStack `Frontend*`/`Backend*` or monorepo `FE/main-setup`, `projects/App/App_Frontend`).
   * Scans each directory level in parallel (`Promise.all`) and stops descending once a folder owns `.ai` so `src/` trees are never scanned.
   * @param {import('vscode').Uri} rootUri
   * @param {number} [maxDepth=3]
   * @returns {Promise<Array<{uri: import('vscode').Uri, rel: string, isFrontend: boolean, isBackend: boolean}>>}
   */
  async function discoverSubProjects(rootUri, maxDepth = 3) {
    if (typeof vscode.workspace.fs?.readDirectory !== 'function') return [];
    const dirMask = vscode.FileType?.Directory || 2;
    const readDirSafe = async (targetUri) => {
      try { return await vscode.workspace.fs.readDirectory(targetUri); }
      catch { return []; }
    };
    const isScannableDir = (name, type) => Boolean(type & dirMask) && !name.startsWith('.') && !IGNORED_SUBPROJECT_DIRS.has(name.toLowerCase());
    const hasAiDir = (entries) => entries.some(([name, type]) => name === '.ai' && Boolean(type & dirMask));
    const sorted = (entries) => [...entries].sort((a, b) => a[0].localeCompare(b[0]));
    const classify = (rel) => {
      const segments = rel.toLowerCase().split('/');
      return {
        isFrontend: segments.some((s) => /(?:^|[-_.])(?:frontend|fe)(?:$|[-_.])/.test(s)),
        isBackend: segments.some((s) => /(?:^|[-_.])(?:backend|be)(?:$|[-_.])/.test(s)),
      };
    };

    const subProjects = [];
    const walk = async (parentUri, parentRel, depth) => {
      if (depth > maxDepth) return;
      const dirs = sorted(await readDirSafe(parentUri)).filter(([name, type]) => isScannableDir(name, type));
      await Promise.all(dirs.map(async ([name]) => {
        const childUri = vscode.Uri.joinPath(parentUri, name);
        const rel = parentRel ? `${parentRel}/${name}` : name;
        const entries = await readDirSafe(childUri);
        if (hasAiDir(entries)) {
          subProjects.push({ uri: childUri, rel, ...classify(rel) });
          return;
        }
        if (depth < maxDepth) {
          await walk(childUri, rel, depth + 1);
        }
      }));
    };
    await walk(rootUri, '', 1);
    subProjects.sort((a, b) => a.rel.localeCompare(b.rel));
    return subProjects;
  }

  /**
   * @param {import('vscode').WorkspaceFolder} folder Explicit workspace.
   * @param {string} id Catalog ID.
   * @returns {Promise<{uri: import('vscode').Uri, source: string, label: string}|null>}
   */
  async function resolve(folder, id) {
    const document = RESOLVABLE_DOCUMENTS.find(item => item.id === id);
    if (!document || document.selectable === false || !document.project || !document.core) throw new Error('Mục này không phải tài liệu để đính kèm.');
    // Quy tắc phân giải tài liệu (Dual-Core Authority Architecture):
    // Đối với 'model-router', chỉ ưu tiên file project nếu workspace hiện tại là AgentsFullAI.
    // Mọi workspace ngoài bắt buộc bỏ qua file cục bộ và đọc thẳng từ Bản Lõi ~/.gemini/config/.
    // Các tài liệu thông thường khác (AGENTS, coding, design, experience...) ưu tiên project trước:
    // kiểm tra cấp gốc trước, nếu thiếu mới dò nhánh con có `.ai/` (cấp 1..3) theo phạm vi FE/BE, file đang mở hoặc QuickPick.
    const folderBase = path.basename(folder?.uri?.fsPath || '').toLowerCase();
    const isAfai = folderBase === 'agentsfullai' || folderBase === 'mock-project' || folder?.name === 'project';
    const local = vscode.Uri.joinPath(folder.uri, ...document.project.split('/'));
    if (id !== 'model-router' || isAfai) {
      try { return { uri: await read(local), source: 'project', label: document.label }; }
      catch (error) { if (error.code !== 'FileNotFound') throw error; }

      const subProjects = await discoverSubProjects(folder.uri);
      const checkedSubs = await Promise.all(subProjects.map(async (sub) => {
        const candidate = vscode.Uri.joinPath(sub.uri, ...document.project.split('/'));
        try {
          return { uri: await statFile(candidate), subFsPath: sub.uri.fsPath, rel: sub.rel, isFrontend: sub.isFrontend, isBackend: sub.isBackend };
        } catch (error) {
          if (error.code !== 'FileNotFound') throw error;
          return null;
        }
      }));
      let matches = checkedSubs.filter(Boolean);
      if (matches.length > 1) {
        if (['frontend', 'design', 'seo', 'ui-generator'].includes(id)) {
          const feOnly = matches.filter(m => m.isFrontend);
          if (feOnly.length) matches = feOnly;
        } else if (id === 'backend') {
          const beOnly = matches.filter(m => m.isBackend && !m.isFrontend);
          const beFallback = beOnly.length ? beOnly : matches.filter(m => m.isBackend);
          if (beFallback.length) matches = beFallback;
        }
      }
      if (matches.length === 1) {
        return { uri: await read(matches[0].uri), source: 'project', label: document.label };
      }
      if (matches.length > 1) {
        const activePath = vscode.window?.activeTextEditor?.document?.uri?.fsPath;
        if (activePath) {
          const activeNorm = normalizeFsKey(activePath);
          const containing = matches
            .filter(m => {
              const subNorm = normalizeFsKey(m.subFsPath);
              return activeNorm === subNorm || activeNorm.startsWith(subNorm + '/');
            })
            .sort((a, b) => b.rel.length - a.rel.length);
          if (containing.length > 0) {
            return { uri: await read(containing[0].uri), source: 'project', label: document.label };
          }
        }
        if (typeof vscode.window?.showQuickPick === 'function') {
          const picked = await vscode.window.showQuickPick(
            matches.map(m => ({ label: m.rel, description: `${m.rel}/${document.project}`, match: m })),
            { placeHolder: `Chọn nhánh dự án cho ${document.label} (ưu tiên dự án trước lõi)` }
          );
          if (!picked) return null;
          return { uri: await read(picked.match.uri), source: 'project', label: document.label };
        }
        return { uri: await read(matches[0].uri), source: 'project', label: document.label };
      }
    }
    const config = vscode.workspace.getConfiguration('agentsfullai.chatButton');
    const coreRoot = config.get('coreRoot', '') || path.join(os.homedir(), '.gemini', 'config');
    const routerCorePath = config.get('routerCorePath', '') ||
      vscode.workspace.getConfiguration('agentsfullai.modelRouter').get('corePath', '');
    const corePath = id === 'model-router' && routerCorePath ? routerCorePath : path.join(coreRoot, ...document.core.split('/'));
    if (!path.isAbsolute(corePath)) throw new Error('Đường dẫn tài liệu lõi phải là đường dẫn tuyệt đối.');
    const core = vscode.Uri.file(corePath);
    try { return { uri: await read(core), source: 'core', label: document.label }; }
    catch (error) {
      if (error.code === 'FileNotFound') {
        const missing = new Error(`Không tìm thấy ${document.project} trong project hoặc lõi.\nProject: ${local.fsPath}\nLõi: ${core.fsPath}\nChưa đính kèm tài liệu. Hãy bổ sung file hoặc chỉnh đường dẫn lõi trong Settings.`);
        missing.code = 'INSTRUCTION_NOT_FOUND';
        throw missing;
      }
      throw error;
    }
  }
  async function chooseFolder() {
    const folders = vscode.workspace.workspaceFolders || [];
    if (!folders.length) throw new Error('Hãy mở project trước khi chọn tài liệu AI.');
    if (folders.length === 1) return folders[0];
    const selected = await vscode.window.showQuickPick(folders.map(folder => ({ label: folder.name, description: folder.uri.fsPath, folder })), {
      placeHolder: 'Chọn project để tìm tài liệu (project trước, lõi nếu thiếu)'
    });
    return selected?.folder;
  }
  /**
   * @param {string} id Catalog ID.
   * @param {string|object} [workspaceUriOrOptions] Explicit workspace URI or options.
   * @param {object} [maybeOptions] Options when a workspace URI is given first.
   * @param {object} [maybeOptions.spacingBefore] Prebuilt draft baseline (mainly tests); wins over `captureSpacing`.
   * @param {() => Promise<object|null>} [maybeOptions.captureSpacing] Lazily captures the baseline after the
   *   document resolved, so a missing document fails fast without touching the composer.
   * @param {string|(() => string)} [maybeOptions.spacingFailure] Reason shown when no baseline exists
   *   (e.g. `editor_count_2_usable_2[...]`); a function is read after `captureSpacing` ran.
   * @param {(before: object, uri: string) => Promise<boolean>} [maybeOptions.confirmAttachment] Required receipt check.
   * @param {(before: object) => Promise<boolean>} [maybeOptions.normalizeSpacing] Optional spacing cleanup.
   * @note Without a verified baseline and `confirmAttachment` nothing is dispatched; an unconfirmed receipt is
   *   never retried (single send).
   * @returns {Promise<AttachmentReceipt>}
   */
  async function attach(id, workspaceUriOrOptions, maybeOptions) {
    if (!RESOLVABLE_DOCUMENTS.some(item => item.id === id && item.selectable !== false)) throw new Error('Mục này không phải tài liệu để đính kèm.');
    if (attaching) return { status: 'busy' };
    const workspaceUri = typeof workspaceUriOrOptions === 'string' ? workspaceUriOrOptions : undefined;
    const options = (typeof workspaceUriOrOptions === 'object' && workspaceUriOrOptions !== null)
      ? workspaceUriOrOptions : (maybeOptions || {});
    attaching = true;
    try {
      let folder;
      const folders = vscode.workspace.workspaceFolders || [];
      if (!folders.length) throw new Error('Hãy mở project trước khi chọn tài liệu AI.');
      if (workspaceUri) {
        try {
          const parsed = vscode.Uri.parse(workspaceUri);
          const scoped = folders.filter(f => normalizeFsKey(f.uri.fsPath) === normalizeFsKey(parsed.fsPath));
          if (scoped.length === 1) folder = scoped[0];
        } catch { /* Fall back to normal folder selection. */ }
      }
      if (!folder) folder = await chooseFolder();
      if (!folder) return { status: 'cancelled' };
      const result = await resolve(folder, id);
      if (!result) return { status: 'cancelled' };

      // Baseline is captured only after the document resolved (missing/invalid files fail fast, without waiting
      // on the composer) and as close as possible to the dispatch. A prebuilt baseline is still accepted.
      const spacingBefore = options.spacingBefore ||
        (typeof options.captureSpacing === 'function' ? await options.captureSpacing() : null);
      if (!spacingBefore || typeof options.confirmAttachment !== 'function') {
        // Tài liệu đã được tìm thấy ở bước resolve; lỗi này chỉ nghĩa là chưa đọc được khung soạn thảo để đính kèm an toàn.
        const reason = typeof options.spacingFailure === 'function' ? options.spacingFailure() : options.spacingFailure;
        const detail = reason ? ` (${reason})` : '';
        throw new Error(`Không xác minh được bản nháp hiện tại${detail}; chưa đính kèm tài liệu. Tài liệu vẫn có sẵn — hãy bấm vào khung chat rồi thử lại.`);
      }
      if (typeof vscode.commands?.getCommands !== 'function' ||
        !(await vscode.commands.getCommands(true)).includes('antigravity.addContext')) {
        throw new Error('API đính kèm của Anti IDE chưa sẵn sàng.');
      }
      // Anti IDE 2.6's Google chat registers addContext; sendToAgentPanel uses
      // a different panel route and may resolve without updating this composer.
      // Dispatch once only: an uncertain receipt must never cause a retry.
      const fileUri = result.uri.toString();
      await vscode.commands.executeCommand('antigravity.addContext', ' ', { type: 'file', uri: fileUri }, ' ');
      if (!(await options.confirmAttachment(spacingBefore, fileUri))) {
        const error = new Error('Chưa xác nhận được tài liệu trong bản nháp. Hãy kiểm tra khung chat trước khi thử lại.');
        error.code = 'ATTACHMENT_UNCONFIRMED';
        throw error;
      }

      let spacingNormalized = false;
      if (spacingBefore && typeof options.normalizeSpacing === 'function') {
        try { spacingNormalized = await options.normalizeSpacing(spacingBefore); }
        catch { /* Optional formatting cannot undo delivery or trigger an attachment retry. */ }
      }

      vscode.window?.setStatusBarMessage?.(`Đã đính kèm ${result.label} (${result.source}) — chưa gửi`, 4000);
      return { status: 'attached', source: result.source, label: result.label, path: result.uri.fsPath, id, spacingNormalized };
    } finally { attaching = false; }
  }
  return { attach, resolve };
}
module.exports = { DOCUMENTS, createInstructionController };
