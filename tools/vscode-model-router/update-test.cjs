/** Temporary fixtures only: verify runtime sync/rollback and bootstrap lifecycle. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { prepare, applyBatch, findSource } = require('./runtime-updater.cjs');

async function main() {
  const tempParent = await fs.realpath(os.tmpdir());
  const temp = await fs.mkdtemp(path.join(tempParent, 'agentsfullai-update-test-'));
  async function write(file, text) { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, text); }
  try {
    const source = path.join(temp, 'vscode-model-router'), installed = path.join(temp, 'installed');
    const shared = path.join(temp, 'antigravity-model-router-chat-button/extension');
    const manifest = { name: 'model-router-vscode', publisher: 'agentsfullai-local', main: './bootstrap.cjs', contributes: { commands: [] } };
    const mapping = { 'extension.cjs': 'extension.cjs', 'composer-session.cjs': 'composer-session.cjs', 'layouts/vscode.css': 'layouts/vscode.css', 'instruction-controller.cjs': '../antigravity-model-router-chat-button/extension/instruction-controller.cjs' };
    await write(path.join(source, 'package.json'), JSON.stringify(manifest));
    await write(path.join(installed, 'package.json'), JSON.stringify(manifest));
    await write(path.join(source, 'bootstrap.cjs'), '// stable bootstrap');
    await write(path.join(installed, 'bootstrap.cjs'), '// stable bootstrap');
    await write(path.join(source, 'runtime-files.json'), JSON.stringify(mapping));
    await write(path.join(source, 'extension.cjs'), 'module.exports.activate = () => 2;');
    await write(path.join(source, 'composer-session.cjs'), 'module.exports = {};');
    await write(path.join(source, 'layouts/vscode.css'), 'body { color: red; }');
    await write(path.join(shared, 'instruction-controller.cjs'), 'module.exports = {};');
    await write(path.join(source, 'bootstrap.cjs'), '// changed bootstrap');
    await assert.rejects(prepare(source, installed), /bootstrap.cjs/);
    await write(path.join(source, 'bootstrap.cjs'), '// stable bootstrap');
    await write(path.join(installed, 'extension.cjs'), 'module.exports.activate = () => 1;');
    const prepared = await prepare(source, installed);
    const transaction = await applyBatch(prepared);
    assert.match(await fs.readFile(path.join(installed, 'extension.cjs'), 'utf8'), /=> 2/);
    await transaction.rollback();
    assert.match(await fs.readFile(path.join(installed, 'extension.cjs'), 'utf8'), /=> 1/);
    await assert.rejects(fs.stat(path.join(installed, 'composer-session.cjs')), { code: 'ENOENT' });
    assert.equal(await fs.readFile(path.join(shared, 'instruction-controller.cjs'), 'utf8'), 'module.exports = {};');
    await write(path.join(source, 'extension.cjs'), 'module.exports = { broken: ;');
    await assert.rejects(prepare(source, installed), SyntaxError);
    assert.match(await fs.readFile(path.join(installed, 'extension.cjs'), 'utf8'), /=> 1/);
    await write(path.join(source, 'extension.cjs'), 'module.exports.activate = () => 2;');
    await write(path.join(source, 'package.json'), JSON.stringify({ ...manifest, main: './other.cjs' }));
    await assert.rejects(prepare(source, installed), /package.json/);
    await write(path.join(source, 'package.json'), JSON.stringify(manifest));
    await write(path.join(source, 'runtime-files.json'), JSON.stringify({ ...mapping, '../escape.cjs': 'extension.cjs' }));
    await assert.rejects(prepare(source, installed), /Đường dẫn/);
    await write(path.join(source, 'runtime-files.json'), JSON.stringify(mapping));
    const outside = path.join(temp, 'not-runtime.cjs'); await write(outside, 'module.exports = {};');
    await write(path.join(source, 'runtime-files.json'), JSON.stringify({ ...mapping, 'escape.cjs': '../not-runtime.cjs' }));
    await assert.rejects(prepare(source, installed), /vượt phạm vi/);
    await write(path.join(source, 'runtime-files.json'), JSON.stringify(mapping));
    // Force a mid-batch failure; the first overwritten file must be restored.
    const conflict = path.join(installed, 'blocked'); await write(conflict, 'not a directory');
    await assert.rejects(applyBatch({ destination: installed, files: new Map([['extension.cjs', Buffer.from('changed')], ['blocked/child.cjs', Buffer.from('bad')]]) }));
    assert.match(await fs.readFile(path.join(installed, 'extension.cjs'), 'utf8'), /=> 1/);
    assert.equal(await findSource({ workspace: { getConfiguration: () => ({ get: () => source }) } }), await fs.realpath(source));

    // Real bootstrap code, mocked module cache/VS Code. No CDP or app restart.
    const code = await fs.readFile(path.join(__dirname, 'bootstrap.cjs'), 'utf8');
    const commands = new Map(), errors = [];
    let starts = 0, stops = 0, busy = false, suspended = false, batches = 0, rollbacks = 0, brokenLoad = false, brokenActivation = false;
    const updater = { findSource: async () => source, prepare: async () => prepared, applyBatch: async () => { batches++; return { count: 4, rollback: async () => { rollbacks++; } }; } };
    const runtimePath = path.join(installed, 'extension.cjs');
    const runtime = { activate(child) {
      starts++;
      assert.equal(commands.has('runtime'), false);
      commands.set('runtime', true);
      child.subscriptions.push({ async dispose() { await Promise.resolve(); commands.delete('runtime'); stops++; } });
      if (brokenActivation) { brokenActivation = false; throw new Error('new activation failed'); }
      return { isBusy: () => busy, suspend() { suspended = true; }, resume() { suspended = false; } };
    } };
    function localRequire(name) {
      if (name === 'vscode') return { workspace: { isTrusted: true }, commands: { registerCommand: (id, fn) => { commands.set(id, fn); return { dispose() { commands.delete(id); } }; } }, window: { showInformationMessage: async () => {}, showErrorMessage: async message => errors.push(message), setStatusBarMessage() {} } };
      if (name === 'node:path') return path;
      if (name === './runtime-updater.cjs') return updater;
      if (name === runtimePath) {
        if (localRequire.cache[name]) return localRequire.cache[name].exports;
        if (brokenLoad) throw new Error('new module import failed');
        localRequire.cache[name] = { exports: runtime }; return runtime;
      }
      throw new Error('Unexpected require: ' + name);
    }
    localRequire.cache = {};
    const moduleStub = { exports: {}, children: [] };
    vm.runInNewContext(code, { require: localRequire, module: moduleStub, __filename: path.join(installed, 'bootstrap.cjs') });
    const context = { extensionPath: installed, subscriptions: [] };
    Object.defineProperty(context, 'extensionRuntime', { enumerable: true, get() { throw new Error('Proposal-gated API must not be read'); } });
    Object.freeze(context); // Actual VS Code context is frozen, including subscriptions property.
    await moduleStub.exports.activate(context);
    const update = commands.get('agentsfullai.vscode.update');
    busy = true; await update(); assert.equal(batches, 0); assert.equal(starts, 1);
    busy = false; await Promise.all([update(), update()]); assert.equal(batches, 1); assert.equal(starts, 2); assert.equal(stops, 1); assert.equal(suspended, false);
    brokenLoad = true; await update(); assert.equal(rollbacks, 1); assert.equal(starts, 2); assert.equal(stops, 1); assert.equal(commands.has('runtime'), true); assert.equal(errors.length, 1); assert.equal(suspended, false);
    brokenLoad = false; brokenActivation = true; await update(); assert.equal(rollbacks, 2); assert.equal(starts, 4); assert.equal(stops, 3); assert.equal(commands.has('runtime'), true); assert.equal(errors.length, 2); assert.equal(suspended, false);
    for (const disposable of context.subscriptions.reverse()) await disposable.dispose();
    assert.equal(stops, 4);
    console.log('PASS: validated source/metadata/syntax/paths; file rollback; busy guard; fresh runtime cleanup; failed imports keep old runtime; Anti IDE untouched');
  } finally {
    const resolved = path.resolve(temp);
    if (path.dirname(resolved) !== tempParent || !path.basename(resolved).startsWith('agentsfullai-update-test-')) throw new Error('Unsafe test cleanup target');
    await fs.rm(resolved, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
