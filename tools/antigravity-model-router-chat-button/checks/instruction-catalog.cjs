/** Offline file-resolution/attachment mocks only; no IDE/CDP or real prompt. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { DOCUMENTS, createInstructionController } = require('../extension/instruction-controller.cjs');
const project = path.resolve('C:/mock-project'), core = path.resolve('C:/mock-core');
const files = new Map(), sent = [], checked = [], readCalls = [];
let quickPickResult = null, quickPickChoices = [];
const uri = filename => ({ fsPath: path.resolve(filename), toString() { return 'file:///' + this.fsPath.replaceAll('\\', '/'); } });
const missing = () => Object.assign(new Error('Fixture missing'), { code: 'FileNotFound' });
const vscode = {
  FileType: { File: 1, Directory: 2 }, Uri: { file: uri, joinPath: (base, ...parts) => uri(path.join(base.fsPath, ...parts)) },
  window: {
    activeTextEditor: undefined,
    async showQuickPick(items) {
      quickPickChoices = items;
      return typeof quickPickResult === 'function' ? quickPickResult(items) : quickPickResult;
    },
  },
  workspace: {
    workspaceFolders: [{ name: 'project', uri: uri(project) }],
    getConfiguration: () => ({ get: (name, fallback) => name === 'coreRoot' ? core : fallback }),
    fs: {
      async stat(target) {
        checked.push(target.fsPath);
        if (!files.has(target.fsPath)) throw missing();
        const content = files.get(target.fsPath);
        if (content instanceof Error) throw content;
        return { type: 1, size: Buffer.byteLength(content) };
      },
      async readFile(target) { readCalls.push(target.fsPath); if (!files.has(target.fsPath)) throw missing(); return Buffer.from(files.get(target.fsPath)); },
      async readDirectory(target) {
        const base = path.resolve(target.fsPath);
        const prefix = base.endsWith(path.sep) ? base : base + path.sep;
        const entries = new Map();
        for (const filePath of files.keys()) {
          if (!filePath.toLowerCase().startsWith(prefix.toLowerCase())) continue;
          const rest = filePath.slice(prefix.length).split(path.sep).filter(Boolean);
          if (!rest.length) continue;
          const isDir = rest.length > 1;
          entries.set(rest[0], isDir ? 2 : (entries.get(rest[0]) || 1));
        }
        return [...entries.entries()];
      },
    },
  },
  antigravityExtensibility: { async sendToAgentPanel() { throw new Error('wrong panel route'); } },
  commands: {
    async getCommands() { return ['antigravity.addContext']; },
    async executeCommand(...args) { sent.push(args); },
  },
};

(async () => {
  const controller = createInstructionController(vscode);
  const options = { spacingBefore: { mentions: [] }, async confirmAttachment(_before, actual) { return actual.startsWith('file:///'); } };
  const group = DOCUMENTS.at(-1);
  assert.equal(group.id, 'other'); assert.equal(group.selectable, false);
  assert.deepEqual(group.children, ['ai-standards', 'docker', 'seo', 'ui-generator', 'recover-chat-history']);
  await assert.rejects(controller.attach('other'), /không phải tài liệu/);
  await assert.rejects(controller.resolve(vscode.workspace.workspaceFolders[0], 'other'), /không phải tài liệu/);
  assert.equal(checked.length, 0); assert.equal(sent.length, 0);
  const fullstack = DOCUMENTS.find(entry => entry.id === 'fullstack');
  assert.ok(fullstack);
  assert.equal(fullstack.selectable, undefined);
  assert.deepEqual(fullstack.children, ['frontend', 'backend']);
  for (const id of ['fullstack', 'frontend', 'backend']) {
    const doc = DOCUMENTS.find(entry => entry.id === id);
    assert.equal(doc.project, `.ai/rules/${id}.md`);
    assert.equal(doc.core, `.ai/rules/${id}.md`);
    const local = path.join(project, doc.project), shared = path.join(core, doc.core);
    files.set(local, `# Project ${id}`); files.set(shared, `# Core ${id}`);
    const receipt = await controller.attach(id, options);
    assert.equal(receipt.source, 'project'); assert.equal(receipt.path, local);
    files.delete(local);
    const fallback = await controller.attach(id, options);
    assert.equal(fallback.source, 'core'); assert.equal(fallback.path, shared);
    files.set(local, ' ');
    await assert.rejects(controller.attach(id), /rỗng/);
    files.clear();
  }
  for (const id of group.children) {
    const doc = DOCUMENTS.find(entry => entry.id === id);
    assert.equal(doc.project, (id === 'recover-chat-history' ? '.ai/skills/' : '.ai/rules/') + id + '.md');
    const local = path.join(project, doc.project), shared = path.join(core, doc.core);
    files.set(local, '# Project'); files.set(shared, '# Core');
    let start = sent.length;
    const receipt = await controller.attach(id, options);
    assert.equal(receipt.source, 'project'); assert.equal(receipt.path, local);
    assert.equal(sent.length, start + 1);
    assert.deepEqual(sent[start], ['antigravity.addContext', ' ', { type: 'file', uri: uri(local).toString() }, ' ']);
    files.delete(local);
    const fallback = await controller.attach(id, options);
    assert.equal(fallback.source, 'core'); assert.equal(fallback.path, shared);
    files.delete(shared); start = sent.length;
    await assert.rejects(controller.attach(id), { code: 'INSTRUCTION_NOT_FOUND' });
    assert.equal(sent.length, start);
    files.set(local, ' '); files.set(shared, '# Valid core');
    await assert.rejects(controller.attach(id), /rỗng/); assert.equal(sent.length, start);
    files.set(local, Object.assign(new Error('Fixture denied'), { code: 'NoPermissions' }));
    await assert.rejects(controller.attach(id), { code: 'NoPermissions' }); assert.equal(sent.length, start);
    files.clear();
  }
  // Dual-Core resolution for model-router: external project (even named 'project'/'mock-project') always reads Core;
  // only AgentsFullAI reads its local .ai/model-router.md.
  const localRouter = path.join(project, '.ai/model-router.md');
  const coreRouter = path.join(core, '.ai/model-router.md');
  files.set(localRouter, '# Stale external router');
  files.set(coreRouter, '# Authoritative core router');
  const extRouter = await controller.attach('model-router', options);
  assert.equal(extRouter.source, 'core');
  assert.equal(extRouter.path, coreRouter);
  const subRouter = path.join(project, 'subapp', '.ai/model-router.md');
  files.set(subRouter, '# Subproject router');
  const afaiFolder = { name: 'AgentsFullAI', uri: uri(path.resolve('C:/AgentsFullAI')) };
  const afaiLocal = path.join(afaiFolder.uri.fsPath, '.ai/model-router.md');
  const origFolders = vscode.workspace.workspaceFolders;
  vscode.workspace.workspaceFolders = [afaiFolder];
  // AgentsFullAI with missing root .ai/model-router.md must fall back to Core without scanning sub-projects.
  files.set(path.join(afaiFolder.uri.fsPath, 'subapp', '.ai/model-router.md'), '# Nested AFAI router');
  const afaiCoreFallback = await controller.attach('model-router', options);
  assert.equal(afaiCoreFallback.source, 'core');
  assert.equal(afaiCoreFallback.path, coreRouter);
  files.set(afaiLocal, '# Local AFAI router');
  const afaiResolved = await controller.attach('model-router', options);
  assert.equal(afaiResolved.source, 'project');
  assert.equal(afaiResolved.path, afaiLocal);
  vscode.workspace.workspaceFolders = origFolders;

  const customRouterPath = path.resolve('C:/custom-core/model-router.md');
  files.set(customRouterPath, '# Override router');
  const origGetConfig = vscode.workspace.getConfiguration;
  vscode.workspace.getConfiguration = () => ({ get: (name, fallback) => name === 'coreRoot' ? core : (name === 'routerCorePath' ? customRouterPath : fallback) });
  const overridden = await controller.attach('model-router', options);
  assert.equal(overridden.source, 'core');
  assert.equal(overridden.path, customRouterPath);
  vscode.workspace.getConfiguration = origGetConfig;

  const before = sent.length;
  await assert.rejects(controller.attach('model-router', { ...options, confirmAttachment: async () => false }), { code: 'ATTACHMENT_UNCONFIRMED' });
  assert.equal(sent.length, before + 1, 'an uncertain receipt must not cause a retry');
  await assert.rejects(controller.attach('model-router'), /Không xác minh được bản nháp/);
  assert.equal(sent.length, before + 1, 'missing baseline must not dispatch');
  await assert.rejects(controller.attach('model-router', { spacingFailure: 'editor_count_0' }), /Không xác minh được bản nháp hiện tại \(editor_count_0\)/);
  assert.equal(sent.length, before + 1, 'a failed baseline with a reason must not dispatch either');
  let captured = 0;
  await assert.rejects(controller.attach('model-router', { captureSpacing: async () => { captured++; return null; }, spacingFailure: () => 'editor_count_2' }), /\(editor_count_2\)/);
  assert.equal(captured, 1); assert.equal(sent.length, before + 1, 'lazy baseline failure must not dispatch');
  files.clear();
  let touched = 0;
  await assert.rejects(controller.attach('model-router', { captureSpacing: async () => { touched++; return null; } }), { code: 'INSTRUCTION_NOT_FOUND' });
  assert.equal(touched, 0, 'a missing document must fail fast without touching or waiting on the composer');

  // FullStack sub-project proximity tests (depth 1 & depth 2 .ai discovery: project sub-repo -> core -> warning)
  const feExp = path.join(project, 'Frontend_NextJS14', '.ai', 'rules', 'experience.md');
  const feCoding = path.join(project, 'Frontend_NextJS14', '.ai', 'rules', 'coding.md');
  const beCoding = path.join(project, 'Backend', '.ai', 'rules', 'coding.md');
  const coreExp = path.join(core, '.ai', 'rules', 'experience.md');
  const corePeak = path.join(core, '.ai', 'rules', 'peak-verification.md');
  files.set(feExp, '# FE Experience');
  files.set(feCoding, '# FE Coding');
  files.set(beCoding, '# BE Coding');
  files.set(coreExp, '# Core Experience');
  files.set(corePeak, '# Core Peak');

  // 1. Unique sub-project match beats Core fallback without prompting
  const subExp = await controller.attach('experience', options);
  assert.equal(subExp.source, 'project');
  assert.equal(subExp.path, feExp);

  // 2. Dual sub-project match uses activeTextEditor proximity first
  vscode.window.activeTextEditor = { document: { uri: uri(path.join(project, 'Frontend_NextJS14', 'src', 'app', 'page.js')) } };
  const activeFe = await controller.attach('coding', options);
  assert.equal(activeFe.source, 'project');
  assert.equal(activeFe.path, feCoding);
  vscode.window.activeTextEditor = { document: { uri: uri(path.join(project, 'Backend', 'modules', 'user', 'controller.js')) } };
  const activeBe = await controller.attach('coding', options);
  assert.equal(activeBe.source, 'project');
  assert.equal(activeBe.path, beCoding);

  // 3. Dual sub-project match without active editor inside either branch prompts QuickPick; cancel never dispatches
  vscode.window.activeTextEditor = undefined;
  quickPickResult = (items) => items.find(i => i.label === 'Frontend_NextJS14');
  const pickedFe = await controller.attach('coding', options);
  assert.equal(pickedFe.source, 'project');
  assert.equal(pickedFe.path, feCoding);
  assert.deepEqual(quickPickChoices.map(i => i.label), ['Backend', 'Frontend_NextJS14']);
  const sentBeforeCancel = sent.length;
  quickPickResult = undefined;
  const cancelled = await controller.attach('coding', options);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(sent.length, sentBeforeCancel);

  // 4. Document missing from both root and sub-projects falls back to Core
  const coreFallback = await controller.attach('peak-verification', options);
  assert.equal(coreFallback.source, 'core');
  assert.equal(coreFallback.path, corePeak);

  // 4b. Lazily reads only the chosen sub-project file (never eager-reads unpicked branches), narrows FE scope & finds depth 3
  const readCountBefore = readCalls.length;
  quickPickResult = (items) => items.find(i => i.label === 'Backend');
  const lazyPicked = await controller.attach('coding', options);
  assert.equal(lazyPicked.path, beCoding);
  assert.equal(readCalls.length - readCountBefore, 1, 'must readFile only the single selected branch');

  const feDesign = path.join(project, 'Frontend_NextJS14', '.ai', 'rules', 'design.md');
  const beDesign = path.join(project, 'Backend', '.ai', 'rules', 'design.md');
  files.set(feDesign, '# FE Design');
  files.set(beDesign, '# BE Design');
  quickPickResult = undefined;
  const feScopedDesign = await controller.attach('design', options);
  assert.equal(feScopedDesign.path, feDesign, 'FE-only rule must auto-narrow to Frontend branch');

  const depth3Seo = path.join(project, 'projects', 'SpaPink', 'SpaPink_Frontend', '.ai', 'rules', 'seo.md');
  files.set(depth3Seo, '# Depth 3 SEO');
  const resolvedDepth3 = await controller.attach('seo', options);
  assert.equal(resolvedDepth3.source, 'project');
  assert.equal(resolvedDepth3.path, depth3Seo);

  // 5. Empty sub-project file stops instead of silently falling back to Core
  files.set(feExp, '   ');
  await assert.rejects(controller.attach('experience', options), /rỗng/);
  files.clear();

  console.log('PASS: Khác never resolves/attaches; sub-project proximity (depth 1..3, lazy readFile, FE/BE scope, activeEditor, QuickPick, core fallback, invalid guard) verified');
})().catch(error => { console.error(error); process.exitCode = 1; });
