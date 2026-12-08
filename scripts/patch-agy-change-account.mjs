/**
 * @file scripts/patch-agy-change-account.mjs
 * @description Idempotent patcher for Antigravity IDE to enable Native 'Change Account'
 * from Settings -> Account and Status Bar.
 * Target: Antigravity IDE v2.8.0+ / v2.9.0+ / v2.10.0+
 */
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const patcher = require('../tools/antigravity-model-router-chat-button/extension/host/agy-change-account-patcher.cjs');
const defaultScriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function patchAgyIde(customDir = null, options = {}) {
  return patcher.patchAgyIde(customDir, { scriptRoot: defaultScriptRoot, ...options });
}

export function ensureAgyIdePatched(customDir = null, options = {}) {
  return patcher.ensureAgyIdePatched(customDir, { scriptRoot: defaultScriptRoot, ...options });
}

export function isAgyChangeAccountPatched(customDir = null) {
  return patcher.isAgyChangeAccountPatched(customDir);
}

// CLI auto-run when invoked directly
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  try {
    const res = patchAgyIde(null, { cliSyntaxCheck: true });
    console.log(`[PASS] Successfully verified/patched Antigravity IDE agy extension at:\n  ${res.agyDir}`);
    console.log(`  - Server Manager: ${res.smVar}.AntigravityServerManager`);
    console.log(`  - Status Container: ${res.statusContainerFn}`);
    console.log(`  - Settings Opener: ${res.openSetFn}`);
    console.log(`  - VSCode API Var: ${res.vscodeVar}`);
  } catch (err) {
    console.error(`[FAIL] Patch error: ${err.message}`);
    process.exit(1);
  }
}
