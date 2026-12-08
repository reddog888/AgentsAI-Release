/** @file Entry point: command registration and lifecycle wiring. */
const vscode = require('vscode');
const { createIdeSession } = require('./host/ide-session.cjs');
const { loadFreshSession } = require('./host/runtime-loader.cjs');
const { healChangeAccountWithPrompt } = require('./host/agy-change-account-patcher.cjs');

/** @param {import("vscode").ExtensionContext} context */
exports.activate = context => {
  const output = vscode.window.createOutputChannel('Model Router Chat Button', { log: true });
  context.subscriptions.push(output);
  if (vscode.env.uriScheme !== 'antigravity-ide') {
    output.warn('Only Antigravity IDE is supported; composer injection was not started.');
    return;
  }
  const windowId = Number(context.logUri.fsPath.match(/[\\/]window(\d+)[\\/]/)?.[1]);
  if (!windowId) { output.error('Cannot identify this IDE window from its log URI; refusing to select another window.'); return; }
  let session = createIdeSession(vscode, context, output, windowId);
  let applying = false;
  let disposed = false;
  context.subscriptions.push({ dispose() { disposed = true; void session.dispose(); } });
  context.subscriptions.push(vscode.commands.registerCommand('agentsfullai.chatButton.reconnect', async () => {
    if (applying) return;
    await vscode.window.showInformationMessage(await session.reconnect());
  }));
  context.subscriptions.push(vscode.commands.registerCommand('agentsfullai.chatButton.applyWorkspaceChanges', async () => {
    if (applying) return;
    if (session.isBusy()) {
      const busyMsg = 'Đang gắn tài liệu. Hãy chờ hoàn tất rồi làm mới.';
      vscode.window?.setStatusBarMessage?.('Model Router: ' + busyMsg, 4000);
      Promise.resolve(vscode.window?.showInformationMessage?.(busyMsg)).catch(err => output.warn(err?.message || String(err)));
      return;
    }
    applying = true;
    session.suspend();
    let applyError = null;
    try {
      const { applyWorkspaceRuntime } = require('./host/workspace-reload.cjs');
      if (await applyWorkspaceRuntime(vscode, context.extensionPath, output)) {
        const { createIdeSession: createFreshSession } = loadFreshSession(context.extensionPath);
        const selection = session.selection();
        const nextSession = createFreshSession(vscode, context, output, windowId, selection);
        await session.dispose();
        if (disposed) { await nextSession.dispose(); return; }
        session = nextSession;
        await session.start();
        output.info('Runtime refreshed in place. Window and chat were not reloaded.');
        vscode.window.setStatusBarMessage('Model Router: đã làm mới mã và CSS', 3000);
      }
    } catch (error) {
      output.error(error);
      applyError = error;
    } finally {
      session.resume();
      applying = false;
      if (applyError) {
        const msg = 'Không thể áp dụng mã Model Router: ' + applyError.message;
        vscode.window?.setStatusBarMessage?.(msg, 6000);
        Promise.resolve(vscode.window?.showErrorMessage?.(msg)).catch(err => output.warn(err?.message || String(err)));
      }
    }
  }));
  context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
    if (!applying && event.affectsConfiguration('agentsfullai.chatButton')) void session.reconnect();
  }));
  void healChangeAccountWithPrompt(vscode, { output, trigger: 'startup' });
  session.start();
};
