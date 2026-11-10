/** Read composer metadata only. Optional --menu opens/closes the picker, never selects a file. */
const { listTargets, connect } = require('../antigravity-model-router-chat-button/extension/cdp-client.cjs');
async function main() {
  const targets = await listTargets(9338);
  const candidates = targets.filter(target => {
    try {
      const url = new URL(target.url);
      return target.type === 'iframe' && url.hostname === '127.0.0.1' && url.searchParams.get('extensionVariant') === 'vs-code' && /^\/(?:c\/[0-9a-f-]+)?\/?$/i.test(url.pathname);
    } catch { return false; }
  });
  if (candidates.length !== 1) throw new Error('Expected one Google chat iframe for this explicit live check.');
  const client = await connect(candidates[0].webSocketDebuggerUrl, 9338);
  async function evaluate(expression) {
    const result = await client.call('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Live inspection failed.');
    return result.result?.value;
  }
  try {
    if (process.argv.includes('--native-style')) {
      await evaluate(`document.querySelector('[data-testid="model-selector-trigger"]').focus()`);
      await client.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await client.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      console.log(JSON.stringify(await evaluate(`Array.from(document.querySelectorAll('[role="menu"], [role="menuitem"], [role="menuitemradio"]')).filter(e => !e.closest('.agentsfullai-instruction-menu')).slice(0,4).map(e => {const s=getComputedStyle(e);return {role:e.getAttribute('role'),classes:e.className,background:s.backgroundColor,color:s.color,border:s.border,radius:s.borderRadius,padding:s.padding,font:s.font,shadow:s.boxShadow};})`)));
      await client.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await client.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    }
    const result = await evaluate(`(() => {
      const button = document.querySelector('.agentsfullai-model-router-button');
      const native = document.querySelector('[data-testid="model-selector-trigger"]');
      const box = element => { const r = element?.getBoundingClientRect(); return r && {x:r.x,y:r.y,width:r.width,height:r.height}; };
      return { buttons:document.querySelectorAll('.agentsfullai-model-router-button').length,
        label:button?.textContent,button:box(button),model:box(native),
        state:!!globalThis.__agentsfullaiComposerButton,
        font:button && getComputedStyle(button).fontFamily,
        nativeFont:native && getComputedStyle(native).fontFamily };
    })()`);
    console.log(JSON.stringify(result));
    if (result.buttons !== 1 || !result.state) throw new Error('Dropdown is not mounted exactly once.');
    if (process.argv.includes('--menu')) {
      // OOPIF mouse coordinates are relative to the root viewport. Keyboard testing
      // avoids mixing root coordinates with this frame's local bounding rectangle.
      await evaluate(`document.querySelector('.agentsfullai-model-router-button').focus()`);
      await client.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await client.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      console.log(JSON.stringify(await evaluate(`Array.from(document.querySelectorAll('.agentsfullai-instruction-menu')).map(menu => ({placement:menu.dataset.placement,background:getComputedStyle(menu).backgroundColor,items:Array.from(menu.querySelectorAll('button')).map(item => item.textContent)}))`)));
      for (const label of ['experience.md', 'Khác']) {
        await evaluate(`Array.from(document.querySelectorAll('.agentsfullai-instruction-menu:not(.agentsfullai-instruction-submenu) button')).find(item => item.textContent.startsWith(${JSON.stringify(label)}))?.focus()`);
        await client.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
        await client.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
        console.log(label, JSON.stringify(await evaluate(`Array.from(document.querySelectorAll('.agentsfullai-instruction-submenu button')).map(item => item.textContent)`)));
        await client.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await client.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      }
      await client.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await client.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    }
  } finally { client.close(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
