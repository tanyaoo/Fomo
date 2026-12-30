(()=> {
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const dir=fs.mkdtempSync(path.join(root,'work/writing-ai-')),env={...process.env,FOMO_WRITING_AI_DIR:dir};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:120000});if(child.error)throw child.error;process.exitCode=child.status??1;return;
}
const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),dir=process.env.FOMO_WRITING_AI_DIR,data=path.join(dir,'data'),id='20261230090000-0000000000000092',now='2026-12-30T07:30:00Z';
process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.FOMO_ISOLATED_TEST='1';app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(data);
const stateFile=path.join(data,'state.json');fs.writeFileSync(stateFile,JSON.stringify(Core.upgrade({theme:'light',display:{accentTheme:'green'},memos:[{id,form:'document',content:'只选这段，其他私人内容不外发。',html:'<p>只选这段，其他私人内容不外发。</p>',created:now,updated:now,images:[]}]})));
// Intercept the existing AI provider in this isolated Electron process. No external request is made.
const {AiSettings}=require('../desktop/ai-settings.cjs'),calls=[],pending=new Map();
AiSettings.prototype.publicSettings=async()=>({enabled:true,keyUsable:true,model:'local-mock'});
AiSettings.prototype.complete=async function(payload){calls.push(payload);return new Promise((resolve,reject)=>{if(payload.messages[1].content==='取消测试')pending.set(payload.requestId,{resolve,reject});else setTimeout(()=>resolve({content:'候选改写',model:'local-mock'}),40);});};
AiSettings.prototype.cancel=function(id){const r=pending.get(id);if(r){pending.delete(id);r.reject(Error('已取消'));return true;}return false;};
const wait=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true),click=(w,q)=>ev(w,'document.querySelector('+JSON.stringify(q)+').click()');
async function until(check,label){for(let i=0;i<240;i++){if(await check())return;await wait(35);}throw Error('timeout '+label);}
async function host(name){let w;await until(()=>w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().endsWith('/'+name+'.html')),name);return w;}
async function shot(w,name){for(let i=0;i<3;i++){try{await wait(200);w.webContents.invalidate();await w.webContents.capturePage();await wait(100);const img=await w.webContents.capturePage();if(img.isEmpty())throw Error('empty');fs.writeFileSync(path.join(dir,name+'.png'),img.toPNG());return;}catch(e){if(i===2)throw e}}}
const select=(w,anchor,head,q='#noteEditor')=>ev(w,'document.querySelector('+JSON.stringify(q)+').memoEditor.restoreSelection('+JSON.stringify({anchor,head})+')');
const menu=async(w,q='#noteEditor',m='#noteContextMenu')=>{await ev(w,'document.querySelector('+JSON.stringify(q)+').dispatchEvent(new KeyboardEvent("keydown",{key:"F10",shiftKey:true,bubbles:true,cancelable:true}))');await until(()=>ev(w,'!document.querySelector('+JSON.stringify(m)+').hidden'),'menu');};
app.whenReady().then(async()=>{
 const main=await host('index');await until(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor'),'main');await ev(main,'memoDesktop.openNote("'+id+'")');
 const doc=await host('note');doc.setContentSize(1090,850);await until(()=>ev(doc,'document.body.classList.contains("long-writing")&&!document.querySelector("#noteEditor").hidden&&!!document.querySelector("#noteEditor")?.memoEditor'),'doc');doc.focus();await until(()=>ev(doc,'document.hasFocus()'),'focus');await wait(250);
 await select(doc,1,5);await menu(doc);await shot(doc,'menu-ai-skills');await click(doc,'#noteContextMenu [data-ai-skill=improve]');
 await until(()=>ev(doc,'!!document.querySelector(".writing-ai-dialog[open]")&&!document.querySelector("[data-ai-generate]").disabled'),'AI preview dialog');
 assert.equal(calls.length,0,'opening the menu and dialog must not send text');
 assert.equal(await ev(doc,'document.querySelector("[data-ai-source]").value'),'只选这段');
 await click(doc,'[data-ai-generate]');await until(()=>ev(doc,'!document.querySelector("[data-ai-result-row]").hidden'),'AI result');assert.equal(calls.length,1);assert.equal(calls[0].messages[1].content,'只选这段');assert.ok(!JSON.stringify(calls[0]).includes('其他私人内容'));
 assert.equal(await ev(doc,'document.querySelector("#noteEditor").memoEditor.getText()'),'只选这段，其他私人内容不外发。','generation never edits document');
 assert.equal(await ev(doc,'getComputedStyle(document.querySelector("[data-ai-replace]")).backgroundColor'),'rgb(81, 76, 69)','writing preview action stays neutral');
 await shot(doc,'ai-preview');
 await click(doc,'[data-ai-replace]');await until(()=>ev(doc,'!document.querySelector(".writing-ai-dialog[open]")'),'accepted');assert.equal(await ev(doc,'document.querySelector("#noteEditor").memoEditor.getText()'),'候选改写，其他私人内容不外发。');
 await ev(doc,'document.querySelector("#noteEditor").memoEditor.command("undo")');assert.equal(await ev(doc,'document.querySelector("#noteEditor").memoEditor.getText()'),'只选这段，其他私人内容不外发。');
 await select(doc,1,5);await menu(doc);await click(doc,'#noteContextMenu [data-ai-skill=manual]');await until(()=>ev(doc,'!!document.querySelector(".writing-ai-dialog[open]")&&!document.querySelector("[data-ai-result-row]").hidden'),'manual review');assert.equal(calls.length,1);
 await ev(doc,'document.querySelector("[data-ai-result]").value="本地修订";document.querySelector("[data-ai-result]").dispatchEvent(new Event("input"))');await click(doc,'[data-ai-replace]');await until(()=>ev(doc,'!document.querySelector(".writing-ai-dialog[open]")'),'manual accepted');assert.match(await ev(doc,'document.querySelector("#noteEditor").memoEditor.getText()'),/^本地修订/);assert.equal(calls.length,1);
 await select(doc,1,5);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=manageAiSkills]');await until(()=>ev(doc,'!!document.querySelector("[data-ai-manage][open]")'),'manage skills');
 await ev(doc,'document.querySelector("[data-skill-name]").value="写作去噪";document.querySelector("[data-skill-prompt]").value="删去重复表达，保留观点"');await click(doc,'[data-skill-save]');await until(()=>ev(doc,'[...document.querySelector("[data-ai-skill-select]").options].some(o=>o.textContent==="写作去噪")'),'custom skill saved').catch(async error=>{console.log('skill state',await ev(doc,'({status:document.querySelector("[role=status]")?.textContent,options:[...document.querySelector("[data-ai-skill-select]").options].map(o=>[o.value,o.textContent])})'));throw error});assert.equal(calls.length,1);
 const skillId=await ev(doc,'document.querySelector("[data-ai-skill-select]").value');assert.match(skillId,/^custom-/);await click(doc,'[data-ai-close]');
 await ev(main,'memoDesktop.newDocument()');const compose=await host('compose');await until(()=>ev(compose,'!!document.querySelector("#composeEditor")?.memoEditor&&document.body.classList.contains("long-writing")'),'tray long');compose.focus();await until(()=>ev(compose,'document.hasFocus()'),'tray focus');await wait(200);
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("取消测试")');await select(compose,1,5,'#composeEditor');await menu(compose,'#composeEditor','#composeContextMenu');await click(compose,'#composeContextMenu [data-ai-skill=ask]');
 await until(()=>ev(compose,'[...document.querySelector("[data-ai-skill-select]").options].some(o=>o.textContent==="写作去噪")'),'shared custom skill');
 await ev(compose,'document.querySelector("[data-ai-skill-select]").value='+JSON.stringify(skillId)+';document.querySelector("[data-ai-skill-select]").dispatchEvent(new Event("change"))');await click(compose,'[data-ai-generate]');await until(()=>calls.length===2&&pending.size===1,'mock pending');assert.equal(calls[1].messages[1].content,'取消测试');assert.ok(calls[1].messages[0].content.includes('删去重复表达'));
 await click(compose,'[data-ai-cancel]');await until(()=>pending.size===0,'cancelled provider');assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()'),'取消测试');await click(compose,'[data-ai-close]');
 console.log('PASS: writing AI selection-only opt-in, preview before replace, undo, manual revision, shared custom skills, cancel; mock provider only '+dir);app.exit(0);
}).catch(e=>{console.error(e);console.log('Evidence '+dir);app.exit(1)});
require('../desktop/main.cjs');
})()
