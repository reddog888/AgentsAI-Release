const fs = require('node:fs');
const path = require('node:path');
const { installComposerButton } = require('../composer-button.cjs');
const { createComposerView } = require('../ui/composer-view.cjs');
const { chatWorkspace } = require('./ide-target.cjs');

// Read once per host activation, never on each click or polling pass.
const cssText = fs.readFileSync(path.join(__dirname, '../ui/composer.css'), 'utf8');

/**
 * Serialize both factories explicitly; renderer code needs no host modules.
 * @param {{windowId: number, owner: string, binding: string, documents: object[], workspace?: string, selectedId?: string}} options
 * @returns {string} CDP Runtime.evaluate expression.
 */
function createRendererExpression(options) {
  const isFramed = Boolean(options.workspace);
  return `(() => {
    ${isFramed ? `if (globalThis.__APP_CONFIG__?.productName !== 'antigravity' ||
        (${chatWorkspace.toString()})({type:'iframe',url:location.href}) !== ${JSON.stringify(options.workspace)}) return {installed:false,reason:'project-mismatch'};
    const rendererWindowId = globalThis.vscodeWindowId;
    if (!Number.isSafeInteger(rendererWindowId) || rendererWindowId <= 0) return {installed:false,reason:'missing-renderer-id'};` : `const rendererWindowId = ${JSON.stringify(options.windowId)};`}
    return (${installComposerButton.toString()})({...${JSON.stringify({ ...options, cssText })},windowId:rendererWindowId},(${createComposerView.toString()}));
  })()`;
}

module.exports = { createRendererExpression, cssText };
