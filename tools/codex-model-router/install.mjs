import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
/** Install only this integration. Reject unmanaged collisions before any write.
 * Existing config bytes and unrelated skills are preserved; repeated installs are no-ops.
 * @param {{codexHome?:string, repoRoot?:string, nodePath?:string, platform?:string}} options
 * @returns {{changed:boolean, configPath:string, skillPath:string}}
 */
export function install({codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), repoRoot = path.resolve(here, '../..'), nodePath = process.execPath, platform = process.platform} = {}) {
  const configPath = path.join(codexHome, 'config.toml');
  const skillPath = path.join(codexHome, 'skills', 'model-router');
  const begin = '# BEGIN AgentsFullAI Codex Model Router';
  const end = '# END AgentsFullAI Codex Model Router';
  const original = fs.existsSync(configPath) ? fs.readFileSync(configPath, 'utf8') : '';
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const packageRoot = path.join(repoRoot, 'agents-ai-local');
  const devMcpEntry = path.join(packageRoot, 'src/mcp/server.js');
  const releaseExe = path.join(repoRoot, 'AgentsAI-Server.exe');
  const releaseCjs = path.join(repoRoot, 'server.cjs');
  let mcpCmd, mcpArgs, mcpCwd, runMode;
  if (fs.existsSync(devMcpEntry)) {
    mcpCmd = nodePath; mcpArgs = [devMcpEntry]; mcpCwd = packageRoot; runMode = 'mcp-stdio';
  } else if (platform === 'win32' && fs.existsSync(releaseExe)) {
    mcpCmd = releaseExe; mcpArgs = ['--mcp']; mcpCwd = repoRoot; runMode = 'mcp';
  } else if (fs.existsSync(releaseCjs)) {
    mcpCmd = nodePath; mcpArgs = [releaseCjs, '--mcp']; mcpCwd = repoRoot; runMode = 'mcp';
  } else {
    throw new Error('MCP entrypoint missing');
  }
  const block = [begin, '[mcp_servers.agents-ai-local]',
    'command = ' + JSON.stringify(mcpCmd),
    'args = [' + mcpArgs.map(a => JSON.stringify(a)).join(', ') + ']',
    'cwd = ' + JSON.stringify(mcpCwd), 'startup_timeout_sec = 30', 'tool_timeout_sec = 420',
    '[mcp_servers.agents-ai-local.env]', 'RUN_MODE = ' + JSON.stringify(runMode), end].join(eol);
  const start = original.indexOf(begin), finish = original.indexOf(end);
  if ((start < 0) !== (finish < 0) || (start >= 0 && finish < start)) throw new Error('Incomplete managed config block');
  const outside = start < 0 ? original : original.slice(0,start) + original.slice(finish+end.length);
  if (/^\s*\[\s*mcp_servers\s*\.\s*["']?agents-ai-local(?:["']|\s|\.|\])/m.test(outside)) throw new Error('Existing unmanaged agents-ai-local configuration; inspect before replacing');
  const next = start < 0 ? original + (original && !original.endsWith('\n') ? eol : '') + eol + block + eol : original.slice(0,start) + block + original.slice(finish+end.length);
  const files = ['SKILL.md', 'agents/openai.yaml'];
  const owner = path.join(skillPath, '.agentsfullai-managed');
  if (fs.existsSync(skillPath) && !fs.existsSync(owner)) throw new Error('Existing unmanaged model-router skill; inspect before replacing');
  const sources = files.map(name => [name,fs.readFileSync(path.join(here,'skill',name),'utf8')]);
  let changed = false;
  fs.mkdirSync(codexHome,{recursive:true});
  if (next !== original) {
    if (original) fs.copyFileSync(configPath, configPath + '.agentsfullai-' + Date.now() + '.bak');
    fs.writeFileSync(configPath + '.agentsfullai.tmp',next); fs.renameSync(configPath + '.agentsfullai.tmp',configPath); changed = true;
  }
  for (const [name,content] of sources) {
    const dest=path.join(skillPath,name);
    if (!fs.existsSync(dest) || fs.readFileSync(dest,'utf8')!==content) {
      fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,content);changed=true;
    }
  }
  if (!fs.existsSync(owner)) fs.writeFileSync(owner,'Managed by tools/codex-model-router/install.mjs\n');
  return {changed,configPath,skillPath};
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(install()));
