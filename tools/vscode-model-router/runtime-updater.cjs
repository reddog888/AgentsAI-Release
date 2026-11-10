/** Manual, bounded runtime sync. Never install packages, reload a window or modify Anti IDE. */
const fs = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');
const { wrap } = require('node:module');
const ID = { name: 'model-router-vscode', publisher: 'agentsfullai-local' };
const MAX_BYTES = 2 * 1024 * 1024;
const inside = (root, file) => { const relative = path.relative(root, file); return relative !== '' && !relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative); };
function identity(manifest) {
  if (manifest.name !== ID.name || manifest.publisher !== ID.publisher) throw new Error('Thư mục không phải extension AgentsFullAI cho VS Code.');
}
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  return value;
}
/** Resolve a configured source, current repository, or one explicit folder selection. */
async function findSource(vscode) {
  const config = vscode.workspace.getConfiguration('agentsfullai.vscode');
  const configured = config.get('sourceRoot', '');
  const verify = async candidate => {
    const root = await fs.realpath(candidate);
    identity(JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')));
    return root;
  };
  if (configured) return verify(configured);
  const candidates = new Set();
  for (const folder of vscode.workspace.workspaceFolders || []) {
    for (const candidate of [path.join(folder.uri.fsPath, 'tools/vscode-model-router'), folder.uri.fsPath]) {
      try { candidates.add(await verify(candidate)); } catch { /* Not extension source. */ }
    }
  }
  let source;
  if (candidates.size === 1) source = [...candidates][0];
  else if (candidates.size > 1) source = (await vscode.window.showQuickPick([...candidates].map(source => ({ label: source, source })), { placeHolder: 'Chọn source extension VS Code' }))?.source;
  else {
    const selected = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: 'Dùng mã nguồn này', title: 'Chọn thư mục tools/vscode-model-router' });
    if (selected?.[0]) source = await verify(selected[0].fsPath);
  }
  if (source) await config.update('sourceRoot', source, vscode.ConfigurationTarget.Global);
  return source;
}
/** Read and validate the complete batch before writing any installed runtime file. */
async function prepare(sourceRoot, extensionPath) {
  const source = await fs.realpath(sourceRoot), destination = await fs.realpath(extensionPath);
  if (source === destination) throw new Error('Source và thư mục cài phải tách biệt.');
  const shared = path.resolve(source, '../antigravity-model-router-chat-button/extension');
  const sharedReal = await fs.realpath(shared);
  const manifest = JSON.parse(await fs.readFile(path.join(source, 'package.json'), 'utf8'));
  const installed = JSON.parse(await fs.readFile(path.join(destination, 'package.json'), 'utf8'));
  identity(manifest); identity(installed);
  const sourceBootstrap = await fs.readFile(path.join(source, 'bootstrap.cjs'));
  const installedBootstrap = await fs.readFile(path.join(destination, 'bootstrap.cjs'));
  if (!sourceBootstrap.equals(installedBootstrap)) throw new Error('bootstrap.cjs đã đổi; hãy cài lại VSIX để cập nhật entry ổn định.');
  for (const key of ['main', 'engines', 'activationEvents', 'extensionDependencies', 'extensionKind', 'capabilities', 'contributes']) {
    if (JSON.stringify(stable(manifest[key])) !== JSON.stringify(stable(installed[key]))) {
      throw new Error(`package.json đã đổi ${key}; hãy đóng gói/cài lại VSIX để nhận khai báo mới. Không áp dụng nửa chừng.`);
    }
  }
  const mapping = JSON.parse(await fs.readFile(path.join(source, 'runtime-files.json'), 'utf8'));
  if (!mapping || Array.isArray(mapping) || typeof mapping !== 'object' || !mapping['extension.cjs'] || !mapping['composer-session.cjs']) throw new Error('Danh sách runtime không hợp lệ.');
  const files = new Map();
  for (const [name, relative] of Object.entries(mapping)) {
    if (!/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:cjs|css)$/.test(name) || name === 'bootstrap.cjs' || typeof relative !== 'string') throw new Error('Đường dẫn runtime không hợp lệ.');
    const input = await fs.realpath(path.resolve(source, relative));
    if (!inside(source, input) && !inside(sharedReal, input)) throw new Error('Source runtime vượt phạm vi cho phép.');
    const bytes = await fs.readFile(input);
    if (bytes.length > MAX_BYTES) throw new Error(`Runtime quá lớn: ${name}`);
    if (name.endsWith('.cjs')) new vm.Script(wrap(bytes.toString('utf8')), { filename: input });
    const output = path.join(destination, ...name.split('/'));
    // Refuse symlink/junction destinations, including existing parent directories.
    let check = output;
    while (check !== destination) {
      try { if ((await fs.lstat(check)).isSymbolicLink()) throw new Error('Đích runtime không được là symbolic link.'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      check = path.dirname(check);
      if (!inside(destination, check) && check !== destination) throw new Error('Đích runtime vượt thư mục extension.');
    }
    files.set(name, bytes);
  }
  return { destination, files };
}
/** Return a rollback handle; caller commits by retaining the new runtime. */
async function applyBatch({ destination, files }) {
  const previous = new Map(), attempted = [];
  for (const name of files.keys()) {
    try { previous.set(name, await fs.readFile(path.join(destination, name))); }
    catch (error) { if (error.code !== 'ENOENT') throw error; previous.set(name, undefined); }
  }
  async function rollback() {
    const outcomes = await Promise.allSettled(attempted.map(async name => {
      const file = path.join(destination, name), bytes = previous.get(name);
      if (bytes === undefined) await fs.rm(file, { force: true });
      else await fs.writeFile(file, bytes);
    }));
    if (outcomes.some(result => result.status === 'rejected')) throw new Error('Khôi phục runtime chưa hoàn tất; hãy cài lại VSIX.');
  }
  try {
    for (const [name, bytes] of files) {
      const file = path.join(destination, name);
      await fs.mkdir(path.dirname(file), { recursive: true });
      attempted.push(name); await fs.writeFile(file, bytes);
    }
  } catch (error) { await rollback(); throw error; }
  return { rollback, count: files.size };
}
module.exports = { findSource, prepare, applyBatch };
