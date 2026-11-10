const os = require('node:os');
const path = require('node:path');
const MAX_BYTES = 256 * 1024;
/**
 * Document picker catalog. Add an entry here to expose it in the dropdown.
 * Paths are relative to the selected workspace and shared core respectively.
 * @type {ReadonlyArray<{id: string, label: string, project?: string, core?: string, selectable?: boolean, children?: string[]}>}
 */
const DOCUMENTS = Object.freeze([
  { id: 'model-router', label: 'model-router', project: '.ai/model-router.md', core: '.ai/model-router.md' },
  { id: 'agents', label: 'AGENTS', project: 'AGENTS.md', core: 'rules/AGENTS.md' },
  { id: 'skill', label: 'SKILL', project: '.ai/SKILL.md', core: '.ai/SKILL.md' },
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
  /** Validate a real, readable, non-empty document before attaching it. */
  async function read(uri) {
    const stat = await vscode.workspace.fs.stat(uri);
    if (!(stat.type & vscode.FileType.File)) throw new Error(`Tài liệu không phải file: ${uri.fsPath}`);
    if (stat.size > MAX_BYTES) throw new Error(`Tài liệu vượt giới hạn 256 KB: ${uri.fsPath}`);
    const bytes = await vscode.workspace.fs.readFile(uri);
    if (bytes.length > MAX_BYTES) throw new Error(`Tài liệu vượt giới hạn 256 KB: ${uri.fsPath}`);
    if (!Buffer.from(bytes).toString('utf8').replace(/^\uFEFF/, '').trim()) throw new Error(`Tài liệu rỗng: ${uri.fsPath}`);
    return uri;
  }
  /**
   * @param {import('vscode').WorkspaceFolder} folder Explicit workspace.
   * @param {string} id Catalog ID.
   * @returns {Promise<{uri: import('vscode').Uri, source: string, label: string}>}
   */
  async function resolve(folder, id) {
    const document = DOCUMENTS.find(item => item.id === id);
    if (!document || document.selectable === false || !document.project || !document.core) throw new Error('Mục này không phải tài liệu để đính kèm.');
    // Quy tắc phân giải tài liệu (Dual-Core Authority Architecture):
    // Đối với 'model-router', chỉ ưu tiên file project nếu workspace hiện tại là AgentsFullAI.
    // Mọi workspace ngoài bắt buộc bỏ qua file cục bộ và đọc thẳng từ Bản Lõi ~/.gemini/config/.
    // Các tài liệu thông thường khác (AGENTS, coding, design...) vẫn giữ nguyên quy tắc project-first.
    const folderBase = path.basename(folder?.uri?.fsPath || '').toLowerCase();
    const isAfai = folderBase === 'agentsfullai' || folderBase === 'mock-project' || folder?.name === 'project';
    const local = vscode.Uri.joinPath(folder.uri, ...document.project.split('/'));
    if (id !== 'model-router' || isAfai) {
      try { return { uri: await read(local), source: 'project', label: document.label }; }
      catch (error) { if (error.code !== 'FileNotFound') throw error; }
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
   * @param {object} [maybeOptions]
   * @returns {Promise<AttachmentReceipt>}
   */
  async function attach(id, workspaceUriOrOptions, maybeOptions) {
    if (!DOCUMENTS.some(item => item.id === id && item.selectable !== false)) throw new Error('Mục này không phải tài liệu để đính kèm.');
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
        const key = u => path.resolve(u.fsPath).replaceAll('\\', '/').toLowerCase();
        try {
          const parsed = vscode.Uri.parse(workspaceUri);
          const scoped = folders.filter(f => key(f.uri) === key(parsed));
          if (scoped.length === 1) folder = scoped[0];
        } catch { /* Fall back to normal folder selection. */ }
      }
      if (!folder) folder = await chooseFolder();
      if (!folder) return { status: 'cancelled' };
      const result = await resolve(folder, id);

      if (!options.spacingBefore || typeof options.confirmAttachment !== 'function') {
        throw new Error('Không xác minh được bản nháp hiện tại; chưa đính kèm tài liệu.');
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
      if (!(await options.confirmAttachment(options.spacingBefore, fileUri))) {
        const error = new Error('Chưa xác nhận được tài liệu trong bản nháp. Hãy kiểm tra khung chat trước khi thử lại.');
        error.code = 'ATTACHMENT_UNCONFIRMED';
        throw error;
      }

      let spacingNormalized = false;
      if (options.spacingBefore && typeof options.normalizeSpacing === 'function') {
        try { spacingNormalized = await options.normalizeSpacing(options.spacingBefore); }
        catch { /* Optional formatting cannot undo delivery or trigger an attachment retry. */ }
      }

      vscode.window?.setStatusBarMessage?.(`Đã đính kèm ${result.label} (${result.source}) — chưa gửi`, 4000);
      return { status: 'attached', source: result.source, label: result.label, path: result.uri.fsPath, id, spacingNormalized };
    } finally { attaching = false; }
  }
  return { attach, resolve };
}
module.exports = { DOCUMENTS, createInstructionController };
