/**
 * Offline checks for Change Account Auto-Heal in the Anti IDE extension.
 * Run: node tools/antigravity-model-router-chat-button/checks/change-account-autoheal.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  ensureAgyIdePatched,
  isAgyChangeAccountPatched,
  healChangeAccountWithPrompt,
} = require('../extension/host/agy-change-account-patcher.cjs');

(async () => {
  const extRoot = path.resolve(__dirname, '../extension');
  const runtimeFiles = JSON.parse(fs.readFileSync(path.join(extRoot, 'runtime-files.json'), 'utf8'));
  assert.ok(runtimeFiles.includes('host/agy-change-account-patcher.cjs'), 'runtime-files.json must ship the auto-heal patcher');
  const entrySource = fs.readFileSync(path.join(extRoot, 'extension.cjs'), 'utf8');
  assert.ok(entrySource.includes('healChangeAccountWithPrompt'), 'extension.cjs must invoke startup auto-heal');
  const settingsSource = fs.readFileSync(path.join(extRoot, 'host', 'settings-injector.cjs'), 'utf8');
  assert.ok(settingsSource.includes('healChangeAccountWithPrompt'), 'settings-injector.cjs must auto-heal on missing command');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ext-autoheal-check-'));
  try {
    const appRoot = path.join(tmpRoot, 'app');
    const agyDir = path.join(appRoot, 'extensions', 'agy');
    fs.mkdirSync(path.join(agyDir, 'vscode'), { recursive: true });
    fs.writeFileSync(path.join(agyDir, 'package.json'), JSON.stringify({
      contributes: { commands: [{ command: 'antigravity.signOut', title: 'Sign Out' }] }
    }, null, 2));
    fs.writeFileSync(path.join(agyDir, 'vscode', 'extension.js'), [
      'var Le={};Le.AntigravityServerManager=class{};',
      'xs.openAntigravitySettings=Gs;',
      'function Es(c,p){}',
      'function Hs(a,b={}){var c=l.window.createStatusBarItem("settings",l.StatusBarAlignment.Right,100);var d;',
      'a.authStatus!==void 0&&(c.push({label:"Account",kind:l.QuickPickItemKind.Separator}),a.authStatus.signedIn?c.push({label:"Sign Out"}):c.push({label:"Sign In"}));',
      'a.subscriptions.push(l.commands.registerCommand("antigravity.signOut",async()=>{return;}));',
      '} xs.TEST_ONLY={applyAuthStatus:Es};'
    ].join('\n'));

    const infos = [];
    const warns = [];
    const executed = [];
    const prompts = [];
    const vscodeMock = {
      env: { appRoot },
      window: {
        async showInformationMessage(msg, ...btns) {
          prompts.push({ msg, btns });
          return 'Reload Window';
        },
        showWarningMessage(msg) { warns.push(msg); },
      },
      commands: {
        async executeCommand(cmd) { executed.push(cmd); },
      },
    };
    const outputMock = {
      info: m => infos.push(m),
      warn: m => warns.push(m),
    };

    const res1 = await healChangeAccountWithPrompt(vscodeMock, { output: outputMock, trigger: 'startup' });
    assert.equal(res1.changed, true);
    assert.equal(isAgyChangeAccountPatched(agyDir), true);
    assert.equal(prompts.length, 1);
    assert.deepEqual(executed, ['workbench.action.reloadWindow']);
    assert.equal(warns.length, 0);

    // Subsequent user click when command isn't active yet must still prompt (even after startup notification)
    const res2 = await healChangeAccountWithPrompt(vscodeMock, { output: outputMock, trigger: 'click' });
    assert.equal(res2.status, 'already_patched');
    assert.equal(res2.changed, false);
    assert.equal(prompts.length, 2);

    // Legacy patch without PATCH_REV_TAG must be upgraded automatically once
    const extFile = path.join(agyDir, 'vscode', 'extension.js');
    fs.writeFileSync(extFile, fs.readFileSync(extFile, 'utf8').replace('/* [AGY_CA_REV:2] */', ''), 'utf8');
    assert.equal(isAgyChangeAccountPatched(agyDir), false);
    const upgraded = ensureAgyIdePatched(agyDir);
    assert.equal(upgraded.status, 'patched');
    assert.equal(upgraded.changed, true);
    assert.equal(isAgyChangeAccountPatched(agyDir), true);

    // Direct ensure check also reports already_patched
    assert.equal(ensureAgyIdePatched(agyDir).status, 'already_patched');
    console.log('PASS: IDE Change Account auto-heal, Reload Window prompt, legacy revision upgrade, and runtime-files parity verified');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
