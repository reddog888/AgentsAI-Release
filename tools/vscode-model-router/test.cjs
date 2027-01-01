const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createInstructionController, DOCUMENTS } = require('../antigravity-model-router-chat-button/extension/instruction-controller.cjs');
async function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
  assert.equal(manifest.icon, 'assets/agentsfullai-logo.png');
  const logo = fs.readFileSync(path.join(__dirname, manifest.icon));
  assert.equal(logo.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual(logo, fs.readFileSync(path.join(__dirname, '../antigravity-model-router-chat-button/extension/assets/agentsfullai-logo.png')));
  const commands = new Map(), calls = [], errors = [];
  let missing = false, available = true, choice = null;
  const folder = { name: 'AgentsFullAI', uri: { fsPath: 'D:/AgentsFullAI' } };
  const uri = p => ({ fsPath: p, toString: () => `file:///${p}` });
  const vscode = {
    FileType: { File: 1 }, Uri: { joinPath: (base, ...parts) => uri([base.fsPath, ...parts].join('/')), file: uri },
    workspace: { isTrusted: true, workspaceFolders: [folder], getConfiguration: () => ({ get: (_, fallback) => fallback }), fs: {
      stat: async () => { if (missing) { const e = new Error('missing'); e.code = 'FileNotFound'; throw e; } return { type: 1, size: 10 }; },
      readFile: async () => Buffer.from('# rules')
    } },
    extensions: { getExtension: () => ({ activate: async () => {} }) },
    commands: { registerCommand: (id, fn) => { commands.set(id, fn); return { dispose() {} }; }, getCommands: async () => available ? ['antigravity.addContext'] : [], executeCommand: async (...args) => calls.push(args) },
    window: { showQuickPick: async items => items.find(item => item.id === choice), setStatusBarMessage() {}, showErrorMessage: async message => errors.push(message) }
  };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'extension.cjs'), 'utf8'), {
    require: name => name === 'vscode' ? vscode : name === 'node:path' ? path : { DOCUMENTS, createInstructionController }, module
  });
  module.exports.activate({ subscriptions: [] });
  await commands.get('agentsfullai.vscode.modelRouter')();
  assert.equal(calls.length, 1); assert.equal(calls[0][0], 'antigravity.addContext');
  assert.equal(calls[0][1], ' '); assert.equal(calls[0].length, 3); // No explicit trailing space: Google supplies it.
  assert.equal(calls[0][2].uri, 'file:///D:/AgentsFullAI/.ai/model-router.md');
  missing = true; await commands.get('agentsfullai.vscode.modelRouter')(); assert.equal(calls.length, 1); assert.equal(errors.length, 1);
  missing = false; available = false; await commands.get('agentsfullai.vscode.modelRouter')(); assert.equal(calls.length, 1);
  available = true; vscode.workspace.isTrusted = false; await commands.get('agentsfullai.vscode.modelRouter')(); assert.equal(calls.length, 1);
  vscode.workspace.isTrusted = true; choice = 'other'; await commands.get('agentsfullai.vscode.pickDocument')(); assert.equal(calls.length, 1); // Group itself cannot be attached.
  // Exercise the actual extension's shared formatting owner for both entry points.
  // A false result (safely skipped) must not become an error or another attempt.
  let captures = 0, normalizations = 0, attachFromComposer, failFormatting = false;
  const session = {
    captureSpacing: async () => { captures++; return { mentions: [] }; },
    normalizeSpacing: async () => { normalizations++; if (failFormatting) throw new Error('Optional editor changed'); return false; },
    reconnect() {}, dispose() {}
  };
  vscode.env = { uriScheme: 'vscode' };
  const activeModule = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'extension.cjs'), 'utf8'), {
    module: activeModule,
    require: name => name === 'vscode' ? vscode : name === 'node:path' ? path : name === './composer-session.cjs'
      ? { createComposerSession: (_vscode, _context, attach) => { attachFromComposer = attach; return session; } }
      : { DOCUMENTS, createInstructionController }
  });
  activeModule.exports.activate({ subscriptions: [], logUri: { path: '/logs/window1/exthost' } });
  await commands.get('agentsfullai.vscode.modelRouter')();
  assert.equal(captures, 1); assert.equal(normalizations, 1);
  const receipt = await attachFromComposer('model-router', undefined, { spacingBefore: { mentions: [] } });
  assert.equal(receipt.status, 'attached'); assert.equal(receipt.spacingNormalized, false);
  assert.equal(captures, 1); assert.equal(normalizations, 2);
  failFormatting = true;
  const errorsBefore = errors.length;
  const delivered = await attachFromComposer('model-router', undefined, { spacingBefore: { mentions: [] } });
  assert.equal(delivered.status, 'attached'); assert.equal(errors.length, errorsBefore);
  assert.equal(calls.length, 4); // Exactly one draft command per successful request.
  const origShowErr = vscode.window.showErrorMessage;
  vscode.window.showErrorMessage = message => { errors.push(message); return new Promise(() => {}); };
  missing = true;
  await commands.get('agentsfullai.vscode.modelRouter')();
  assert.equal(errors.length, errorsBefore + 1);
  missing = false;
  await commands.get('agentsfullai.vscode.modelRouter')();
  assert.equal(calls.length, 5); // busy must unlock immediately even if error toast never resolves.
  vscode.window.showErrorMessage = origShowErr;

  // Cancelling a sub-project QuickPick (resolve -> null) must return cancelled without throwing or showing an error toast.
  const cancelErrorsBefore = errors.length;
  const cancelCallsBefore = calls.length;
  const cancelModule = { exports: {} };
  let attachForCancel;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'extension.cjs'), 'utf8'), {
    module: cancelModule,
    require: name => name === 'vscode' ? vscode : name === 'node:path' ? path : name === './composer-session.cjs'
      ? { createComposerSession: (_vscode, _context, attach) => { attachForCancel = attach; return session; } }
      : { DOCUMENTS, createInstructionController: () => ({ resolve: async () => null }) }
  });
  cancelModule.exports.activate({ subscriptions: [], logUri: { path: '/logs/window1/exthost' } });
  const cancelledReceipt = await attachForCancel('coding');
  assert.equal(cancelledReceipt.status, 'cancelled');
  assert.equal(errors.length, cancelErrorsBefore);
  assert.equal(calls.length, cancelCallsBefore);
}
main().then(() => console.log('VS Code attachment safety checks PASS')).catch(error => { console.error(error); process.exitCode = 1; });
