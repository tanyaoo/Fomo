(()=> {
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const dir=fs.mkdtempSync(path.join(root,'work/inline-tools-')),env={...process.env,FOMO_INLINE_TOOLS_DIR:dir};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:120000});if(child.error)throw child.error;process.exitCode=child.status??1;return;
}
const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),dir=process.env.FOMO_INLINE_TOOLS_DIR,data=path.join(dir,'data'),id='20261230090000-0000000000000091',now='2026-12-30T07:30:00Z';
process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.FOMO_ISOLATED_TEST='1';app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(data);
const stateFile=path.join(data,'state.json');fs.writeFileSync(stateFile,JSON.stringify(Core.upgrade({theme:'light',display:{accentTheme:'green'},memos:[{id,form:'document',content:'文字颜色 背景公式 x^2',html:'<p>文字颜色 背景公式 x^2</p>',created:now,updated:now,images:[]}]})));
const wait=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true),click=(w,q)=>ev(w,'document.querySelector('+JSON.stringify(q)+').click()');
async function until(check,label){for(let i=0;i<240;i++){if(await check())return;await wait(35);}throw Error('timeout '+label);}
async function host(name){let w;await until(()=>w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().endsWith('/'+name+'.html')),name);return w;}
async function shot(w,name){for(let i=0;i<3;i++){try{await wait(200);w.webContents.invalidate();await w.webContents.capturePage();await wait(100);const img=await w.webContents.capturePage();if(img.isEmpty())throw Error('empty');fs.writeFileSync(path.join(dir,name+'.png'),img.toPNG());return;}catch(e){if(i===2)throw e}}}
const select=(w,anchor,head)=>ev(w,'document.querySelector("#noteEditor").memoEditor.restoreSelection('+JSON.stringify({anchor,head})+')');
const menu=async(w)=>{await ev(w,'document.querySelector("#noteEditor").dispatchEvent(new KeyboardEvent("keydown",{key:"F10",shiftKey:true,bubbles:true,cancelable:true}))');await until(()=>ev(w,'!document.querySelector("#noteContextMenu").hidden'),'menu');};
app.whenReady().then(async()=>{
 const main=await host('index');await until(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor'),'main');
 await ev(main,'memoDesktop.openNote("'+id+'")');const doc=await host('note');doc.setContentSize(1090,850);await until(()=>ev(doc,'document.body.classList.contains("long-writing")&&!!document.querySelector("#noteEditor")?.memoEditor&&!document.querySelector("#noteEditor").hidden'),'document editor');
 doc.focus();await until(()=>ev(doc,'document.hasFocus()'),'focused document');await wait(250);
 await select(doc,1,5);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=colorMenu]');
 await until(()=>ev(doc,'!!document.querySelector("[data-color-kind=text][data-writing-color=red]")?.getClientRects().length'),'color grid');
 await shot(doc,'color-picker-light');
 await click(doc,'#noteContextMenu button[data-color-kind=text][data-writing-color=red]');
 assert.ok(await ev(doc,'document.querySelector("#noteEditor").memoEditor.getHTML().includes(\'data-writing-color="red"\')'));
 await select(doc,1,5);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=colorMenu]');await click(doc,'#noteContextMenu button[data-color-kind=background][data-writing-color=blue]');
 const marked=await ev(doc,'document.querySelector("#noteEditor").memoEditor.getHTML()');
 assert.ok(marked.includes('data-writing-color="red"')&&marked.includes('data-writing-highlight="blue"'),marked);
 assert.ok(await ev(doc,'(()=>{const m=document.querySelector("#noteEditor mark"),s=document.querySelector("#noteEditor span[data-writing-color]");return getComputedStyle(m).backgroundColor==="rgb(220, 234, 245)"&&getComputedStyle(s).color==="rgb(152, 60, 54)"})()'),'actual color styles');
 assert.ok(await ev(doc,'(()=>{const e=document.querySelector("#noteEditor").memoEditor;e.command("undo");return e.getHTML().includes(\'data-writing-color="red"\')&&!e.getHTML().includes(\'data-writing-highlight="blue"\')&&e.command("redo")&&e.getHTML().includes(\'data-writing-highlight="blue"\')})()'),'color changes undo individually');
 await ev(doc,'(()=>{const e=document.querySelector("#noteEditor").memoEditor,t=e.getText(),i=t.indexOf("x^2")+1;e.restoreSelection({anchor:i,head:i+3})})()');await menu(doc);await click(doc,'#noteContextMenu .context-format-row [data-insert-item=inlineMath]');
 await until(()=>ev(doc,'!!document.querySelector(".writing-structure-dialog[open]")'),'inline equation dialog');
 assert.equal(await ev(doc,'document.querySelector(".writing-structure-dialog textarea").value'),'x^2');
 await ev(doc,'document.querySelector(".writing-structure-dialog form").requestSubmit()');
 await until(()=>ev(doc,'!!document.querySelector("#noteEditor .writing-inline-math math")'),'rendered inline math');
 const converted=await ev(doc,'document.querySelector("#noteEditor").memoEditor.getHTML()');
 assert.match(converted,/<span data-writing-inline-math="true">x\^2<\/span>/);
 await click(doc,'#noteEditor .writing-inline-math');await until(()=>ev(doc,'!!document.querySelector(".writing-inline-field textarea")'),'edit inline math');
 await ev(doc,'document.querySelector(".writing-inline-field textarea").value="x^3";document.querySelector(".writing-inline-field").requestSubmit()');
 await until(()=>ev(doc,'document.querySelector("#noteEditor").memoEditor.getHTML().includes("x^3")'),'updated inline formula');
 const final=await ev(doc,'document.querySelector("#noteEditor").memoEditor.getHTML()');
 const md=await ev(doc,'MemoMarkdown.toMarkdown(document.querySelector("#noteEditor").memoEditor.getHTML())');
 assert.ok(md.includes('$x^3$')&&md.includes('data-writing-color="red"')&&md.includes('data-writing-highlight="blue"'),md);
 const round=await ev(doc,'MemoMarkdown.fromMarkdown('+JSON.stringify(md)+').html');
 assert.ok(round.includes('data-writing-inline-math="true"')&&round.includes('data-writing-color="red"')&&round.includes('data-writing-highlight="blue"'),round);
 assert.ok(await ev(doc,'(()=>{const safe=MemoMarkup.clean(\'<span data-writing-color="javascript:alert(1)" onclick="alert(1)">safe</span><mark data-writing-highlight="url(evil)">safe</mark><span data-writing-inline-math="true"><script>evil()</script>x</span>\');return !safe.includes("javascript")&&!safe.includes("onclick")&&!safe.includes("url(evil)")&&!safe.includes("evil()")})()'));
 await shot(doc,'inline-tools-light');
 await click(doc,'#saveNote');await until(()=>JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.find(m=>m.id===id)?.html.includes('x^3'),'saved inline formula');
 const saved=JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.find(m=>m.id===id).html;assert.equal(saved,final,'saved document preserves color marks and formula');
 await select(doc,1,5);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=comment]');
 await until(()=>ev(doc,'!!document.querySelector(".writing-inline-field textarea")'),'annotation field');
 await ev(doc,'document.querySelector(".writing-inline-field textarea").value="补充来源";document.querySelector(".writing-inline-field").requestSubmit()');
 await until(()=>ev(doc,'!!document.querySelector("#noteEditor span[data-writing-comment]")'),'annotation mark');
 const annotation=await ev(doc,'document.querySelector("#noteEditor span[data-writing-comment]").dataset.writingComment');
 assert.ok(annotation);await shot(doc,'annotation-added');
 await select(doc,2,2);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=comment]');await until(()=>ev(doc,'!!document.querySelector(".writing-inline-field [data-remove-comment]")'),'edit existing annotation');
 assert.equal(await ev(doc,'document.querySelector(".writing-inline-field textarea").value'),'补充来源');
 await ev(doc,'document.querySelector(".writing-inline-field textarea").value="核对原始资料";document.querySelector(".writing-inline-field").requestSubmit()');
 assert.equal(await ev(doc,'document.querySelector("#noteEditor span[data-writing-comment]").dataset.writingComment'),annotation);
 await select(doc,1,5);await ev(doc,'document.querySelector("#noteEditor").memoEditor.clearFormatting()');
 assert.ok(await ev(doc,'!!document.querySelector("#noteEditor span[data-writing-comment]")'),'clear formatting preserves annotations');
 await ev(doc,'document.querySelector("#noteEditor").memoEditor.command("undo")');
 await select(doc,2,2);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=comment]');await until(()=>ev(doc,'!!document.querySelector(".writing-inline-field [data-remove-comment]")'),'remove annotation control');
 await click(doc,'.writing-inline-field [data-remove-comment]');assert.ok(await ev(doc,'!document.querySelector("#noteEditor span[data-writing-comment]")'));await ev(doc,'document.querySelector("#noteEditor").memoEditor.command("undo")');
 const commentMD=await ev(doc,'MemoMarkdown.toMarkdown(document.querySelector("#noteEditor").memoEditor.getHTML())');assert.match(commentMD,/data-writing-comment-body="核对原始资料"/);
 const commentRound=await ev(doc,'MemoMarkdown.fromMarkdown('+JSON.stringify(commentMD)+').html');assert.ok(commentRound.includes('data-writing-comment="'+annotation+'"')&&commentRound.includes('核对原始资料'));
 await click(doc,'#saveNote');await until(()=>JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.find(m=>m.id===id)?.html.includes('核对原始资料'),'saved annotation');
 await select(doc,1,5);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=reactionMenu]');await click(doc,'#noteContextMenu [data-reaction=idea]');
 assert.ok(await ev(doc,'!!document.querySelector("#noteEditor span[data-writing-reaction=idea]")&&!!document.querySelector("#noteEditor span[data-writing-comment]")'),'reaction coexists with comment');
 await select(doc,2,2);await menu(doc);await click(doc,'#noteContextMenu [data-writing-action=reactionMenu]');await click(doc,'#noteContextMenu [data-reaction=none]');assert.ok(await ev(doc,'!document.querySelector("#noteEditor span[data-writing-reaction]")&&!!document.querySelector("#noteEditor span[data-writing-comment]")'));
 await ev(doc,'document.querySelector("#noteEditor").memoEditor.command("undo")');assert.ok(await ev(doc,'!!document.querySelector("#noteEditor span[data-writing-reaction=idea]")'));
 const reactionMarkdown=await ev(doc,'MemoMarkdown.toMarkdown(document.querySelector("#noteEditor").memoEditor.getHTML())');assert.ok(reactionMarkdown.includes('data-writing-reaction="idea"'));const reactionRound=await ev(doc,'MemoMarkdown.fromMarkdown('+JSON.stringify(reactionMarkdown)+').html');assert.ok(reactionRound.includes('data-writing-reaction="idea"'));
 await click(doc,'#saveNote');await until(()=>JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.find(m=>m.id===id)?.html.includes('data-writing-reaction="idea"'),'saved reaction');
 await click(main,'#workspaceSettings');await until(()=>ev(main,'!!document.querySelector("#themeInput")?.getClientRects().length'),'settings');await ev(main,'document.querySelector("#themeInput").value="dark";document.querySelector("#themeInput").dispatchEvent(new Event("change",{bubbles:true}))');await until(()=>ev(doc,'document.body.classList.contains("dark")'),'dark doc');await click(main,'#closeDialog');
 assert.ok(await ev(doc,'(()=>{const m=document.querySelector("#noteEditor mark"),s=document.querySelector("#noteEditor span[data-writing-color]");return getComputedStyle(m).backgroundColor==="rgb(48, 68, 90)"&&getComputedStyle(s).color==="rgb(241, 180, 173)"})()'),'dark palette styles');
 await shot(doc,'inline-tools-dark');
 await ev(main,'memoDesktop.newDocument()');const tray=await host('compose');await until(()=>ev(tray,'document.body.classList.contains("long-writing")&&!!document.querySelector("#composeEditor")?.memoEditor'),'compose long');await wait(250);
 await ev(tray,'(()=>{const e=document.querySelector("#composeEditor").memoEditor;e.setHTML("<p>可选颜色 x^2</p>");e.restoreSelection({anchor:1,head:5});e.setWritingColor("text","green");e.setWritingColor("background","default");e.restoreSelection({anchor:6,head:9});})()');
 assert.ok(await ev(tray,'(()=>{const e=document.querySelector("#composeEditor").memoEditor;return e.getHTML().includes(\'data-writing-color="green"\')&&e.getHTML().includes("<mark>")})()'),'compose long formatting');
 console.log('PASS: Notion-style text/background color picker, independent undo, inline math edit, actual colors, safe markup, markdown roundtrip, local document persistence '+dir);app.exit(0);
}).catch(e=>{console.error(e);console.log('Evidence '+dir);app.exit(1)});
require('../desktop/main.cjs');
})()
