const path = require('node:path');

/**
 * Match workbench targets from this Antigravity IDE installation only.
 * @param {{url: string, type: string, webSocketDebuggerUrl?: string}} target
 * @param {string} appRoot Installed resources/app path.
 * @returns {boolean}
 */
function isIdeTarget(target, appRoot) {
  try {
    const url = new URL(target.url);
    const expected = path.join(appRoot, 'out/vs/code/electron-browser/workbench/workbench.html').replaceAll('\\', '/');
    const localWorkbench = (url.protocol === 'file:' && !url.hostname) ||
      (url.protocol === 'vscode-file:' && url.hostname === 'vscode-app');
    return target.type === 'page' && localWorkbench && !url.port && !url.username && !url.password &&
      decodeURIComponent(url.pathname).replace(/^\/(?=[a-z]:)/i, '').toLowerCase() === expected.toLowerCase() &&
      typeof target.webSocketDebuggerUrl === 'string';
  } catch { return false; }
}

/**
 * Match only the Google local chat iframe, not settings, artifacts or unrelated pages.
 * @param {{url: string, type: string}} target
 * @returns {string|undefined}
 */
function chatWorkspace(target) {
  try {
    const url = new URL(target.url);
    if (target.type !== 'iframe' || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' ||
        !url.port || url.username || url.password || url.searchParams.get('extensionVariant') !== 'vs-code' ||
        url.searchParams.get('extensionView') !== 'true' || !/^\/(?:c\/[0-9a-f-]+)?\/?$/i.test(url.pathname)) return;
    return url.searchParams.get('workspaceUri') || undefined;
  } catch { return; }
}

/**
 * Check ancestry with cycle protection, including intermediate frames inside a webview.
 * @param {string} frameId
 * @param {string} rootId
 * @param {Map<string, string>} parents
 * @returns {boolean}
 */
function belongsTo(frameId, rootId, parents) {
  const seen = new Set();
  while (frameId && !seen.has(frameId)) {
    if (frameId === rootId) return true;
    seen.add(frameId);
    frameId = parents.get(frameId);
  }
  return false;
}

/**
 * Match the frame's explicit project to this host; ancestry alone is not a project grant.
 * @param {typeof import('vscode')} vscode
 * @param {string} uri
 * @returns {boolean}
 */
function matchesWorkspace(vscode, uri) {
  try {
    const key = value => path.resolve(value).replaceAll('\\', '/').toLowerCase();
    const parsed = vscode.Uri.parse(uri);
    if (parsed.scheme !== 'file') return false;
    return (vscode.workspace.workspaceFolders || []).some(folder => key(folder.uri.fsPath) === key(parsed.fsPath));
  } catch { return false; }
}

module.exports = { isIdeTarget, chatWorkspace, belongsTo, matchesWorkspace };
