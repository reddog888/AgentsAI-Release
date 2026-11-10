/** Stable entry: one manual runtime update command, no watchers or window restart. */
const vscode = require('vscode');
const path = require('node:path');
async function activate(context) {
  const root = path.resolve(context.extensionPath);
  let running, updating = false, disposed = false;
  function freshModule() {
    module.children = module.children.filter(child => !child.id.startsWith(root + path.sep));
    for (const id of Object.keys(require.cache)) if (id.startsWith(root + path.sep) && id !== __filename) delete require.cache[id];
    const loaded = require(path.join(root, 'extension.cjs'));
    if (typeof loaded.activate !== 'function') throw new Error('Runtime thiếu hàm activate.');
    return loaded;
  }
  async function start(loaded) {
    // Do not enumerate ExtensionContext: VS Code exposes proposal-gated getters.
    // Forward only properties the runtime actually reads, with the original receiver.
    // VS Code freezes the original context; use a separate target so overriding
    // subscriptions does not violate frozen-property Proxy invariants.
    const child = new Proxy({ subscriptions: [] }, { get(target, name) { return name === 'subscriptions' ? target.subscriptions : Reflect.get(context, name, context); } });
    try { return { control: await loaded.activate(child), subscriptions: child.subscriptions }; }
    catch (error) { await stop({ subscriptions: child.subscriptions }); throw error; }
  }
  async function stop(runtime) {
    if (!runtime || runtime.stopped) return;
    runtime.stopped = true;
    let failure;
    for (const item of [...runtime.subscriptions].reverse()) {
      try { await item.dispose?.(); } catch (error) { failure = error; }
    }
    if (failure) throw failure;
  }
  running = await start(freshModule());
  context.subscriptions.push({ async dispose() { disposed = true; running?.control?.suspend(); if (!updating) await stop(running); } });
  context.subscriptions.push(vscode.commands.registerCommand('agentsfullai.vscode.update', async () => {
    if (updating || disposed) return;
    if (!vscode.workspace.isTrusted) return vscode.window.showErrorMessage('Hãy tin cậy workspace trước khi cập nhật extension.');
    if (running?.control?.isBusy()) return vscode.window.showInformationMessage('Đang đính kèm tài liệu. Hãy chờ hoàn tất rồi cập nhật.');
    updating = true; running.control?.suspend();
    const previous = running;
    const previousCache = new Map(Object.entries(require.cache).filter(([id]) => id.startsWith(root + path.sep) && id !== __filename));
    let transaction, stopped = false;
    try {
      const updater = require('./runtime-updater.cjs');
      const source = await updater.findSource(vscode);
      if (!source || disposed) return;
      transaction = await updater.applyBatch(await updater.prepare(source, root));
      const loaded = freshModule(); // Validate imports/CSS while old runtime is still intact.
      await stop(previous); stopped = true;
      if (disposed) return;
      running = await start(loaded);
      vscode.window.setStatusBarMessage(`AgentsFullAI: đã cập nhật ${transaction.count} file JS/CSS, không reload cửa sổ`, 5000);
    } catch (error) {
      let message = error.message;
      try {
        if (transaction) await transaction.rollback();
        for (const id of Object.keys(require.cache)) if (id.startsWith(root + path.sep) && id !== __filename) delete require.cache[id];
        for (const [id, value] of previousCache) require.cache[id] = value;
        if (stopped && !disposed) running = await start(require(path.join(root, 'extension.cjs')));
      } catch (rollbackError) { message += '\n' + rollbackError.message; }
      await vscode.window.showErrorMessage('Chưa cập nhật extension: ' + message);
    } finally {
      updating = false;
      if (disposed) await stop(running);
      else running?.control?.resume();
    }
  }));
}
module.exports = { activate };
