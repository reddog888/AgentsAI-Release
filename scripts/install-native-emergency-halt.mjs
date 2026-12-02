import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Only installs a named official hook and official plugin folder; never patches IDE binaries or histories.
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const configDir = path.join(os.homedir(), '.gemini', 'config');
const configFile = path.join(configDir, 'hooks.json');
const cjsHook = path.join(scriptDir, 'native-emergency-halt.cjs');
const mjsHook = path.join(scriptDir, 'native-emergency-halt.mjs');
const hookScript = fs.existsSync(cjsHook) ? cjsHook : mjsHook;
const existing = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : {};
const makeHandler = event => ({ type: 'command', command: `"${process.execPath}" "${hookScript}" ${event}`, timeout: 3 });
const definition = {};
for (const event of ['PreToolUse', 'PostToolUse']) {
  definition[event] = [{ matcher: '*', hooks: [makeHandler(event)] }];
}
for (const event of ['PreInvocation', 'PostInvocation', 'Stop']) definition[event] = [makeHandler(event)];
const updated = { ...existing, 'agentsfullai-emergency-halt': definition };
fs.mkdirSync(configDir, { recursive: true });
if (fs.existsSync(configFile)) fs.copyFileSync(configFile, `${configFile}.backup-${Date.now()}`);
fs.writeFileSync(configFile, JSON.stringify(updated, null, 2) + '\n');
console.log(`Installed IDE-only safety hook (${path.basename(hookScript)}): ${configFile}`);

// Sync bundled agentsfullai-local plugin (including Logo, skill & rule) if shipped alongside scripts/
const candidatePluginRoots = [
  path.resolve(scriptDir, '..', 'plugins', 'agentsfullai-local'),
  path.resolve(scriptDir, '..', '..', 'plugins', 'agentsfullai-local'),
];
const pluginSrc = candidatePluginRoots.find(dir => fs.existsSync(path.join(dir, 'plugin.json')));
if (pluginSrc) {
  const pluginDest = path.join(configDir, 'plugins', 'agentsfullai-local');
  fs.cpSync(pluginSrc, pluginDest, { recursive: true, force: true });
  console.log(`Installed AgentsFullAI plugin & logo: ${pluginDest}`);
}
