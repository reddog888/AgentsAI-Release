/**
 * Google 1.9.x inserts one space in its host command and another in Lexical's
 * mention insertion. Normalize ONLY the newly inserted mention's generated tail.
 * No DOM text replacement, global trim, synthetic Backspace or draft reserialization.
 * Private editor discovery is capability-checked: a changed editor simply skips
 * normalization rather than risking user text. All writes use Lexical's update API.
 * Serialized into the verified Google frame; keep independent of module closures.
 */
function createDraftSpacing() {
  const SELECTOR = '[id="antigravity.agentSidePanelInputBox"] [contenteditable="true"]';
  const hasLexical = el => typeof el?.__lexicalEditor?.getEditorState === 'function' &&
    typeof el.__lexicalEditor.update === 'function' && typeof el.__lexicalEditor.read === 'function';
  /** A composer the user can actually type in: laid out, not hidden and not disabled/read-only. */
  function usable(el) {
    if (typeof el.getClientRects !== 'function' || el.getClientRects().length === 0) return false;
    if (el.getAttribute?.('aria-disabled') === 'true' || el.getAttribute?.('aria-readonly') === 'true') return false;
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
    return !style || (style.visibility !== 'hidden' && style.display !== 'none');
  }
  /**
   * Composer candidates. A single match is used as-is (previous behaviour).
   * @note With several matches (observed: one chat session kept a second composer mounted, reported as
   * `editor_count_2`; cause inside the Google chat UI is unknown) only the usable ones count, so a leftover
   * hidden/disabled composer cannot block attaching; if more than one remains usable the result stays
   * ambiguous and attaching fails closed.
   */
  function roots() {
    const all = [...document.querySelectorAll(SELECTOR)];
    return all.length > 1 ? all.filter(usable) : all;
  }
  function editor() {
    const list = roots();
    if (list.length !== 1) return;
    const root = list[0], api = root.__lexicalEditor;
    if (!hasLexical(root)) return;
    return { root, api };
  }
  /**
   * Reason code explaining why `editor()`/`capture()` returned nothing.
   * @note Read-only diagnostics so the host can report an actionable cause instead of a generic failure.
   * For several matches the code carries per-composer flags: `v` = usable/visible, `l` = Lexical ready.
   * @returns {string} `editor_count_N[_usable_M[flags]]` | `lexical_missing` | `state_unreadable`.
   */
  function why() {
    const all = [...document.querySelectorAll(SELECTOR)];
    const list = roots();
    if (list.length !== 1) {
      if (all.length <= 1) return `editor_count_${all.length}`;
      return `editor_count_${all.length}_usable_${list.length}[${all.map(el => `v${usable(el) ? 1 : 0}l${hasLexical(el) ? 1 : 0}`).join(',')}]`;
    }
    return hasLexical(list[0]) ? 'state_unreadable' : 'lexical_missing';
  }
  function capture() {
    const current = editor();
    if (!current) return;
    let mentions;
    try {
      current.api.read(() => {
        const state = current.api.getEditorState();
        if (state?._nodeMap instanceof Map) {
          mentions = [...state._nodeMap.values()]
            .filter(node => node.getType?.() === 'contextScopeItemMention')
            .map(node => node.getKey());
        }
      });
    } catch { return; }
    return mentions && { mentions };
  }
  /** Confirm only a new file mention for the requested URI; do not read draft text. */
  async function confirmFile(before, expectedUri, maxWaitMs = 1200) {
    if (!Array.isArray(before?.mentions) || typeof expectedUri !== 'string') return false;
    const current = editor();
    if (!current) return false;
    const deadline = Date.now() + Math.min(1200, Math.max(0, maxWaitMs));
    while (true) {
      if (editor()?.api !== current.api || (before.route !== undefined && location.pathname !== before.route)) return false;
      let result = 'pending';
      try {
        current.api.read(() => {
          const map = current.api.getEditorState()?._nodeMap;
          if (!(map instanceof Map)) { result = 'unknown'; return; }
          const all = [...map.values()].filter(node => node.getType?.() === 'contextScopeItemMention');
          if (!before.mentions.every(key => all.some(node => node.getKey() === key))) { result = 'unknown'; return; }
          const added = all.filter(node => !before.mentions.includes(node.getKey()));
          if (added.length === 0) return;
          if (added.length !== 1) { result = 'unknown'; return; }
          try {
            const item = JSON.parse(added[0].__data?.data);
            const actual = item?.file?.absoluteUri;
            result = typeof actual === 'string' && actual === expectedUri ? 'confirmed' : 'unknown';
          } catch { result = 'unknown'; }
        });
      } catch { return false; }
      if (result === 'confirmed') return true;
      if (result !== 'pending' || Date.now() >= deadline) return false;
      await new Promise(resolve => setTimeout(resolve, Math.min(40, deadline - Date.now())));
    }
  }
  /** Read-only inspection: wait only for IPC insertion, never for unsafe user state. */
  function inspect(current, before, inUpdate = false) {
    let result = { status: 'skip' };
    const read = () => {
      const state = current.api.getEditorState();
      if (!(state?._nodeMap instanceof Map)) return;
      const all = [...state._nodeMap.values()].filter(node => node.getType?.() === 'contextScopeItemMention');
      if (!before.mentions.every(key => all.some(node => node.getKey() === key))) return;
      if (all.length === before.mentions.length) { result = { status: 'pending' }; return; }
      if (all.length !== before.mentions.length + 1) return;
      const newMention = all.find(node => !before.mentions.includes(node.getKey()));
      if (!newMention) return;
      const tail = state._nodeMap.get(newMention.__next);
      if (tail?.getType?.() !== 'text' || tail.__prev !== newMention.getKey() ||
          tail.__parent !== newMention.__parent || typeof tail.setTextContent !== 'function' || typeof tail.select !== 'function') return;
      // A serialized link can have two spaces even when each Lexical text node
      // has only one. Inspect the contiguous boundary, not just the first node.
      const parts = [];
      let node = tail, previous = newMention, spaces = 0;
      while (node?.getType?.() === 'text' && parts.length < 8) {
        if (node.__prev !== previous.getKey() || node.__parent !== newMention.__parent ||
            typeof node.setTextContent !== 'function') return;
        const text = node.getTextContent(), count = text.match(/^ */)[0].length;
        if (!count) break;
        parts.push({ node, text, count }); spaces += count;
        if (count !== text.length) break;
        previous = node; node = state._nodeMap.get(node.__next);
      }
      if (spaces < 2 || parts.length === 8) return;
      const { anchor, focus } = state._selection || {};
      const caretPart = parts.find(part => part.node.getKey() === anchor?.key);
      if (anchor?.type !== 'text' || focus?.type !== 'text' ||
          anchor.key !== focus.key || anchor.offset !== focus.offset ||
          !caretPart || anchor.offset < 1 || anchor.offset > caretPart.count ||
          (caretPart.node === tail && anchor.offset < 2)) return;
      result = { status: 'edit', tail, parts };
    };
    if (inUpdate) read(); else current.api.read(read);
    return result;
  }
  async function normalize(before, maxWaitMs = 800) {
    if (!Array.isArray(before?.mentions)) return { normalized: false };
    const current = editor();
    if (!current) return { normalized: false };
    const budget = Number.isFinite(maxWaitMs) ? Math.min(800, Math.max(0, maxWaitMs)) : 800;
    const deadline = Date.now() + budget;
    while (true) {
      const latest = editor();
      if (latest?.root !== current.root || latest.api !== current.api ||
          (before.route !== undefined && typeof location !== 'undefined' && location.pathname !== before.route)) break;
      const candidate = inspect(current, before);
      if (candidate.status === 'edit') {
        let normalized = false;
        // Google can leave the model/menu button focused after insertion. Focus
        // is not proof of whether delivery happened: use the NEW mention and its
        // collapsed insertion caret, without pulling OS/DOM focus to the editor.
        current.api.update(() => {
          // Recheck in the transaction: selection/editor state may have changed.
          const checked = inspect(current, before, true);
          if (checked.status !== 'edit' || checked.tail !== candidate.tail || checked.parts.length !== candidate.parts.length ||
              checked.parts.some((part, index) => part.node !== candidate.parts[index].node || part.text !== candidate.parts[index].text)) return;
          for (const [index, part] of checked.parts.entries()) {
            part.node.setTextContent((index === 0 ? ' ' : '') + part.text.slice(part.count));
          }
          checked.tail.select(1, 1);
          normalized = true;
        }, { discrete: true, tag: document.activeElement !== current.root || (typeof document.hasFocus === 'function' && !document.hasFocus())
          ? ['history-merge', 'skip-dom-selection'] : 'history-merge' });
        return { normalized };
      }
      if (candidate.status !== 'pending' || Date.now() >= deadline) break;
      // Only delayed Google IPC warrants a bounded read-only wait. Correct spacing,
      // moved caret, existing mentions and invalid state all stop immediately.
      await new Promise(resolve => setTimeout(resolve, Math.min(40, deadline - Date.now())));
    }
    return { normalized: false };
  }
  /** Restore typing only for this new mention's unchanged insertion caret. */
  function restoreFocus(before) {
    const current = editor();
    if (!current || !Array.isArray(before?.mentions) ||
        (before.route !== undefined && location.pathname !== before.route)) return false;
    const active = document.activeElement;
    if (active && active !== current.root && active !== document.body &&
        !active.closest?.('.agentsfullai-instruction-menu, .agentsfullai-model-router-button')) return false;
    let safe = false;
    current.api.read(() => {
      const state = current.api.getEditorState();
      if (!(state?._nodeMap instanceof Map)) return;
      const mentions = [...state._nodeMap.values()].filter(n => n.getType?.() === 'contextScopeItemMention');
      if (mentions.length !== before.mentions.length + 1 ||
          !before.mentions.every(key => mentions.some(n => n.getKey() === key))) return;
      const added = mentions.find(n => !before.mentions.includes(n.getKey()));
      const { anchor, focus } = state._selection || {};
      const tail = state._nodeMap.get(added?.__next);
      safe = tail?.getType?.() === 'text' && tail.__prev === added.getKey() &&
        anchor?.type === 'text' && focus?.type === 'text' && anchor.key === tail.getKey() &&
        focus.key === anchor.key && anchor.offset === focus.offset && anchor.offset === 1 &&
        tail.getTextContent().startsWith(' ');
    });
    if (!safe || typeof current.api.focus !== 'function' || typeof current.root.focus !== 'function') return false;
    // Lexical.focus dirties its selection; it does not itself focus the DOM root.
    // An OOPIF may retain activeElement while the actual typing focus is outside.
    // Focus once now, then after Lexical commits; no timer/polling or end-of-draft move.
    current.root.focus({ preventScroll: true });
    current.api.focus(() => {
      const latest = editor();
      if (latest?.root === current.root && latest.api === current.api &&
          (before.route === undefined || location.pathname === before.route) &&
          document.activeElement === current.root) current.root.focus({ preventScroll: true });
    });
    return true;
  }
  return { capture, why, confirmFile, normalize, restoreFocus };
}
module.exports = { createDraftSpacing };

