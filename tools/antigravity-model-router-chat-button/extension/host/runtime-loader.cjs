const path = require('node:path');

/**
 * Load fresh extension modules and CSS without restarting the host or window.
 * Keep the live entry module; restore its dependency cache if loading fails.
 * @param {string} extensionPath Installed extension root.
 * @returns {typeof import('./ide-session.cjs')}
 */
function loadFreshSession(extensionPath) {
  const prefix = path.resolve(extensionPath) + path.sep;
  const entry = path.join(extensionPath, 'extension.cjs');
  const belongs = id => id.startsWith(prefix) && id !== entry;
  const previous = new Map(Object.entries(require.cache).filter(([id]) => belongs(id)));
  module.children = module.children.filter(child => !belongs(child.id));
  for (const id of previous.keys()) delete require.cache[id];
  try {
    const loaded = require(path.join(extensionPath, 'host', 'ide-session.cjs'));
    if (typeof loaded.createIdeSession !== 'function') throw new Error('Module ide-session thiếu createIdeSession.');
    return loaded;
  } catch (error) {
    for (const id of Object.keys(require.cache)) if (belongs(id)) delete require.cache[id];
    for (const [id, module] of previous) require.cache[id] = module;
    throw error;
  }
}
module.exports = { loadFreshSession };
