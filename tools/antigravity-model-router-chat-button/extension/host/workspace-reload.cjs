const fs = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');
const { wrap } = require('node:module');
const MANIFEST = 'runtime-files.json';

/**
 * Find source in open roots; multi-root selection stays explicit.
 * @param {typeof import('vscode')} vscode
 * @returns {Promise<string|undefined>} Undefined on cancellation.
 */
async function findWorkspaceSource(vscode) {
  const candidates = [];
  for (const folder of vscode.workspace.workspaceFolders || []) {
    const source = path.join(folder.uri.fsPath, 'tools', 'antigravity-model-router-chat-button', 'extension');
    try {
      const manifest = JSON.parse(await fs.readFile(path.join(source, 'package.json'), 'utf8'));
      if (manifest.name === 'model-router-chat-button' && manifest.publisher === 'agentsfullai-local') {
        candidates.push({ label: folder.name, description: source, source });
      }
    } catch { /* This root does not contain extension source. */ }
  }
  if (!candidates.length) throw new Error('Không tìm thấy tools/antigravity-model-router-chat-button/extension trong workspace đang mở.');
  if (candidates.length === 1) return candidates[0].source;
  return (await vscode.window.showQuickPick(candidates, { placeHolder: 'Chọn mã nguồn extension để áp dụng' }))?.source;
}

/**
 * Validate every declared CJS/JSON file before changing installed files.
 * Relative runtime paths cannot escape the extension or change package metadata.
 * @param {string} sourceRoot
 * @returns {Promise<Map<string, Buffer>>}
 */
async function readRuntimeFiles(sourceRoot) {
  const manifestBytes = await fs.readFile(path.join(sourceRoot, MANIFEST));
  const names = JSON.parse(manifestBytes.toString('utf8'));
  if (!Array.isArray(names) || !names.length || new Set(names).size !== names.length ||
      !names.includes('extension.cjs') || !names.includes('host/workspace-reload.cjs')) {
    throw new Error('runtime-files.json phải liệt kê đầy đủ runtime, không trùng lặp.');
  }
  const files = new Map();
  for (const name of names) {
    if (typeof name !== 'string' || !/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:cjs|css|html|json)$/.test(name) ||
        name === 'package.json' || name === MANIFEST) throw new Error('Đường dẫn runtime không hợp lệ: ' + name);
    const filename = path.join(sourceRoot, ...name.split('/'));
    const bytes = await fs.readFile(filename);
    if (name.endsWith('.cjs')) new vm.Script(wrap(bytes.toString('utf8')), { filename });
    if (name.endsWith('.json')) JSON.parse(bytes.toString('utf8'));
    files.set(name, bytes);
  }
  files.set(MANIFEST, manifestBytes);
  return files;
}

/**
 * Sync runtime without changing version. Restore attempted writes on failure.
 * Caller guards concurrent applies and reloads only when this returns true.
 * @param {typeof import('vscode')} vscode
 * @param {string} extensionPath Installed path from ExtensionContext.
 * @param {{info: (message: string) => void}} output
 * @returns {Promise<boolean>} False on cancelled source selection.
 */
async function applyWorkspaceRuntime(vscode, extensionPath, output) {
  const sourceRoot = await findWorkspaceSource(vscode);
  if (!sourceRoot) return false;
  const files = await readRuntimeFiles(sourceRoot);
  const installed = JSON.parse(await fs.readFile(path.join(extensionPath, 'package.json'), 'utf8'));
  if (installed.name !== 'model-router-chat-button' || installed.publisher !== 'agentsfullai-local') {
    throw new Error('Thư mục đích không phải extension Model Router.');
  }
  const previous = new Map();
  for (const name of files.keys()) {
    try { previous.set(name, await fs.readFile(path.join(extensionPath, name))); }
    catch (error) { if (error.code !== 'ENOENT') throw error; previous.set(name, undefined); }
  }
  const order = [...files.keys()].filter(name => name !== 'extension.cjs').concat('extension.cjs');
  const attempted = [];
  try {
    for (const name of order) {
      const destination = path.join(extensionPath, name);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      attempted.push(name);
      await fs.writeFile(destination, files.get(name));
    }
  } catch (error) {
    const rollback = await Promise.allSettled(attempted.map(name => {
      const destination = path.join(extensionPath, name);
      return previous.get(name) === undefined
        ? fs.rm(destination, { force: true })
        : fs.writeFile(destination, previous.get(name));
    }));
    if (rollback.some(result => result.status === 'rejected')) {
      throw new Error('Đồng bộ lỗi và không khôi phục được hết file. Hãy cài lại VSIX. Chi tiết: ' + error.message);
    }
    throw error;
  }
  output.info('Applied ' + files.size + ' runtime files from ' + sourceRoot + '; ready for in-place refresh.');
  return true;
}
module.exports = { findWorkspaceSource, readRuntimeFiles, applyWorkspaceRuntime };
