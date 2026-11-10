/** Explicit local draft-only verification. Refuses to touch a nonempty composer. */
const { listTargets, connect } = require('../antigravity-model-router-chat-button/extension/cdp-client.cjs');
async function main() {
  const targets = await listTargets(9338);
  const chats = targets.filter(t => t.type === 'iframe' && t.url.includes('extensionVariant=vs-code') && !t.url.includes('settings-standalone'));
  const pages = targets.filter(t => t.type === 'page' && t.url.startsWith('vscode-file://vscode-app/'));
  if (chats.length !== 1 || pages.length !== 1) throw new Error('Ambiguous window; no draft changed.');
  const client = await connect(chats[0].webSocketDebuggerUrl, 9338);
  async function evaluate(expression) {
    const result = await client.call('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Inspection failed.');
    return result.result?.value;
  }
  try {
    const empty = await evaluate(`(() => {const all=document.querySelectorAll('[contenteditable="true"]');return all.length===1 && all[0].textContent.length===0 && !!document.querySelector('.agentsfullai-model-router-button');})()`);
    if (!empty) throw new Error('Composer is not empty; no draft changed.');
    const page = await connect(pages[0].webSocketDebuggerUrl, 9338);
    try { await page.call('Page.bringToFront'); } finally { page.close(); }
    // Exercise the exact host attachment handler directly over its existing CDP
    // binding. Never send Enter: that key can submit a focused native composer.
    await evaluate(`(() => {const state=globalThis.__agentsfullaiComposerButton,original=state.complete,id='spacing-verification-'+Date.now();globalThis.__agentsfullaiSpacingCheck={id};state.complete=function(requestId,receipt){if(requestId===id){globalThis.__agentsfullaiSpacingCheck.receipt={status:receipt?.status,spacingNormalized:receipt?.spacingNormalized};state.complete=original;}return original.call(this,requestId,receipt);};globalThis.__agentsfullaiVscodeDocument(JSON.stringify({owner:state.owner,requestId:id,documentId:'model-router'}));})()`);
    // Completion is asynchronous; inspect state, never click again or send the prompt.
    let result;
    for (let count=0;count<12;count++) {
      await new Promise(resolve=>setTimeout(resolve,250));
      result = await evaluate(`(() => {const root=document.querySelector('[contenteditable="true"]'),s=root?.__lexicalEditor?.getEditorState();return s?.read(()=>({receipt:globalThis.__agentsfullaiSpacingCheck?.receipt,hasFocus:document.hasFocus(),activeRoot:document.activeElement===root,types:[...s._nodeMap.values()].map(n=>n.getType?.()),mentions:[...s._nodeMap.values()].filter(n=>n.getType?.()==='contextScopeItemMention').map(n=>{let t=s._nodeMap.get(n.__next),v='';for(let i=0;i<8&&t?.getType?.()==='text';i++){v+=t.getTextContent();t=s._nodeMap.get(t.__next);}return {followingSpaces:v.match(/^ */)[0].length};})}));})()`);
      if (result?.receipt) break;
    }
    console.log(JSON.stringify(result));
    if (result?.receipt?.status !== 'attached' || result.mentions?.length !== 1 || result.mentions[0].followingSpaces !== 1) {
      throw new Error('Live spacing contract failed after host receipt.');
    }
  } finally { client.close(); }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
