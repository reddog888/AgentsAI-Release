/** Offline file-resolution/attachment mocks only; no IDE/CDP or real prompt. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { DOCUMENTS, createInstructionController } = require('../extension/instruction-controller.cjs');
const project = path.resolve('C:/mock-project'), core = path.resolve('C:/mock-core');
const files = new Map(), sent = [], checked = [];
const uri = filename => ({ fsPath: path.resolve(filename), toString() { return 'file:///' + this.fsPath.replaceAll('\\', '/'); } });
const missing = () => Object.assign(new Error('Fixture missing'), { code: 'FileNotFound' });
const vscode = {
  FileType: { File: 1 }, Uri: { file: uri, joinPath: (base, ...parts) => uri(path.join(base.fsPath, ...parts)) },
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
      async readFile(target) { if (!files.has(target.fsPath)) throw missing(); return Buffer.from(files.get(target.fsPath)); },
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
  files.set(path.join(project, '.ai/model-router.md'), '# Router');
  const before = sent.length;
  await assert.rejects(controller.attach('model-router', { ...options, confirmAttachment: async () => false }), { code: 'ATTACHMENT_UNCONFIRMED' });
  assert.equal(sent.length, before + 1, 'an uncertain receipt must not cause a retry');
  await assert.rejects(controller.attach('model-router'), /Không xác minh được bản nháp/);
  assert.equal(sent.length, before + 1, 'missing baseline must not dispatch');
  console.log('PASS: Khác never resolves/attaches; all five documents use project/core paths, padded draft insertion, missing/invalid protection');
})().catch(error => { console.error(error); process.exitCode = 1; });
