import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { install } from './install.mjs';
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'codex-router-install-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
test('installation preserves unrelated config and reinstall is byte-identical', t=>{
 const codexHome=fixture(t), config=path.join(codexHome,'config.toml');
 const before='model = "fixture-model"\r\n[mcp_servers.existing]\r\ncommand = "fixture-command"\r\n';
 fs.writeFileSync(config,before);
 assert.equal(install({codexHome}).changed,true);
 const once=fs.readFileSync(config,'utf8');assert.ok(once.startsWith(before));
 assert.match(once,/tool_timeout_sec = 420/);assert.match(once,/startup_timeout_sec = 30/);
 assert.equal(install({codexHome}).changed,false);assert.equal(fs.readFileSync(config,'utf8'),once);
 assert.equal((once.match(/\[mcp_servers.agents-ai-local\]/g)||[]).length,1);
 assert.equal(fs.readdirSync(codexHome).filter(n=>n.endsWith('.bak')).length,1);
 assert.match(fs.readFileSync(path.join(codexHome,'skills/model-router/agents/openai.yaml'),'utf8'),/allow_implicit_invocation: false/);
});
test('existing unmanaged server is left untouched', t=>{
 const codexHome=fixture(t), config=path.join(codexHome,'config.toml');
 const before='[mcp_servers."agents-ai-local"]\ncommand = "custom"\n';fs.writeFileSync(config,before);
 assert.throws(()=>install({codexHome}),/unmanaged/);assert.equal(fs.readFileSync(config,'utf8'),before);
 assert.equal(fs.existsSync(path.join(codexHome,'skills')),false);
});
test('existing unmanaged skill is preserved before config mutation', t=>{
 const codexHome=fixture(t), skill=path.join(codexHome,'skills/model-router');fs.mkdirSync(skill,{recursive:true});fs.writeFileSync(path.join(skill,'SKILL.md'),'user skill');
 assert.throws(()=>install({codexHome}),/unmanaged/);assert.equal(fs.existsSync(path.join(codexHome,'config.toml')),false);
 assert.equal(fs.readFileSync(path.join(skill,'SKILL.md'),'utf8'),'user skill');
});
