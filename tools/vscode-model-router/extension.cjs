const vscode = require('vscode');
const path = require('node:path');
const { DOCUMENTS, createInstructionController } = require('./instruction-controller.cjs');
const { createComposerSession } = require('./composer-session.cjs');

/** Register draft-only commands; never start a new chat, send, or alter login/MCP. */
function activate(context) {
  const resolver = createInstructionController(vscode);
  let busy = false;
  let suspended = false;
  let activeSession = null;

  /** Resolve against an explicitly selected workspace, then use Google's context API. */
  async function attach(id, workspaceUri, options = {}) {
    if (busy || suspended) return { status: 'busy' };
    busy = true;
    try {
      if (!vscode.workspace.isTrusted) throw new Error('Hãy tin cậy workspace trước khi đính kèm tài liệu.');
      const folders = vscode.workspace.workspaceFolders || [];
      if (!folders.length) throw new Error('Hãy mở project trước khi chọn tài liệu.');
      // A composer click carries its verified frame's project, never the last opened project.
      const key = uri => path.resolve(uri.fsPath).replaceAll('\\', '/').toLowerCase();
      const scoped = workspaceUri ? folders.filter(folder => key(folder.uri) === key(vscode.Uri.parse(workspaceUri))) : undefined;
      if (scoped && scoped.length !== 1) throw new Error('Project của khung chat không khớp workspace hiện tại; chưa đính kèm.');
      const folder = scoped ? scoped[0] : folders.length === 1 ? folders[0] : (await vscode.window.showQuickPick(
        folders.map(folder => ({ label: folder.name, description: folder.uri.fsPath, folder })),
        { placeHolder: 'Chọn project hiện tại' }
      ))?.folder;
      if (!folder) return { status: 'cancelled' };
      const result = await resolver.resolve(folder, id);
      if (!result) return { status: 'cancelled' };
      const google = vscode.extensions.getExtension('google.google-antigravity');
      if (!google) throw new Error('Chưa cài Google Antigravity.');
      await google.activate();
      // Runtime command verified in Google extension 1.9.0. Fail closed if removed:
      // do not fall back to triggerSend, clipboard, DOM injection or a debug port.
      if (!(await vscode.commands.getCommands(true)).includes('antigravity.addContext')) {
        throw new Error('Bản Google Antigravity này chưa cung cấp lệnh đính kèm tương thích.');
      }
      // Capture spacing before attachment if not already provided by caller.
      const spacingBefore = options.spacingBefore !== undefined ? options.spacingBefore : (activeSession ? await activeSession.captureSpacing() : null);
      // Google already adds a trailing space at both its host and editor layers.
      // Keep our leading separator only; composer-session merges the generated pair.
      await vscode.commands.executeCommand('antigravity.addContext', ' ', { type: 'file', uri: result.uri.toString() });
      let spacingNormalized = false;
      if (spacingBefore && activeSession) {
        try { spacingNormalized = await activeSession.normalizeSpacing(spacingBefore); }
        catch { /* Optional formatting cannot undo delivery or trigger an attachment retry. */ }
      }
      vscode.window.setStatusBarMessage(`Đã đính kèm ${result.label} (${result.source}) — chưa gửi`, 4000);
      return { status: 'attached', id, label: result.label, source: result.source, spacingNormalized };
    } catch (error) {
      const msg = `AgentsFullAI: ${error.message}`;
      const summary = String(error.message || '').split(/\r?\n/).find(Boolean);
      if (summary) vscode.window?.setStatusBarMessage?.(`AgentsFullAI: ${summary}`, 6000);
      Promise.resolve(vscode.window?.showErrorMessage?.(msg)).catch(err => globalThis.console?.warn?.(err?.message || String(err)));
      return { status: 'error' };
    } finally { busy = false; }
  }
  /** QuickPick groups mirror the catalog without making “Khác” attachable. */
  async function pickDocument() {
    const children = new Set(DOCUMENTS.flatMap(item => item.children || []));
    const items = DOCUMENTS.filter(item => !children.has(item.id)).map(item => ({ label: item.label, id: item.id }));
    const picked = await vscode.window.showQuickPick(items, { placeHolder: 'Tài liệu AI — project trước, lõi nếu thiếu' });
    if (!picked) return;
    const doc = DOCUMENTS.find(item => item.id === picked.id);
    if (!doc.children) return attach(doc.id);
    const options = doc.children.map(id => ({ label: DOCUMENTS.find(item => item.id === id).label, id }));
    if (doc.selectable !== false) options.unshift({ label: `Đính kèm ${doc.label}`, id: doc.id });
    const child = await vscode.window.showQuickPick(options, { placeHolder: doc.label });
    if (child) await attach(child.id);
  }
  context.subscriptions.push(
    vscode.commands.registerCommand('agentsfullai.vscode.pickDocument', pickDocument),
    vscode.commands.registerCommand('agentsfullai.vscode.modelRouter', () => attach('model-router'))
  );
  if (vscode.env?.uriScheme === 'vscode' && context.logUri) {
    activeSession = createComposerSession(vscode, context, attach);
    context.subscriptions.push(activeSession, vscode.commands.registerCommand('agentsfullai.vscode.reconnect', () => activeSession.reconnect()));
  }
  return {
    isBusy: () => busy || Boolean(activeSession?.isBusy?.()),
    suspend() { suspended = true; },
    resume() { suspended = false; }
  };
}
module.exports = { activate };
