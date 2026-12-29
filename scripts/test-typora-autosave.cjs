'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..');
if(!process.versions.electron){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(process.env.FOMO_TEST_ELECTRON||require('electron'),['--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timeout=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timeout);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,Tray,screen,dialog}=require('electron'),Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
 const dir=fs.mkdtempSync(path.join(root,'work/typora-autosave-'));
 process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';
 app.setAppPath(root);fs.mkdirSync(path.join(dir,'data'));
 const id='20261227080000-0000000000000001',now=new Date().toISOString(),statePath=path.join(dir,'data/state.json');
 fs.writeFileSync(statePath,JSON.stringify(Core.upgrade({memos:[{id,form:'document',content:'Existing original',html:'<h1>Existing original</h1><p>Keep this.</p>',images:[],created:now,updated:now}]})));
 // Reproduce the real tray regression: a previous blank long-form heading survives in the draft.
 fs.writeFileSync(path.join(dir,'data','compose-draft.json'),JSON.stringify({content:'',html:'<h1></h1>',images:[],longMode:true,scrollTop:0,selection:{anchor:1,head:1}}));
 const state=()=>JSON.parse(fs.readFileSync(statePath,'utf8'));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
 async function wait(f,msg){for(let i=0;i<240;i++){if(await f())return;await pause(40);}throw Error(msg);}
 async function click(w,selector){
  w.show();w.focus();const r=await ev(w,`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);return {x,y,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(x,y)),region:getComputedStyle(e).getPropertyValue('-webkit-app-region')};})()`);
  assert.ok(r.w>=16&&r.h>=16&&r.hit,JSON.stringify({selector,r}));
  w.webContents.sendInputEvent({type:'mouseMove',x:r.x,y:r.y});w.webContents.sendInputEvent({type:'mouseDown',button:'left',x:r.x,y:r.y,clickCount:1});w.webContents.sendInputEvent({type:'mouseUp',button:'left',x:r.x,y:r.y,clickCount:1});await pause(100);
 }
 let tray;const on=Tray.prototype.on;Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return on.call(this,event,...args);};
 require('../desktop/main.cjs');
 app.whenReady().then(async()=>{
  let main,note,compose;
  await wait(()=>main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html')),'main');
  await wait(()=>ev(main,'!!window.memoDesktop'),'main ready');
  await ev(main,`memoDesktop.openNote('${id}')`);
  await wait(()=>note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html')),'note');
  await wait(()=>ev(note,'document.body.classList.contains("long-writing")&&document.body.classList.contains("note-editing")&&document.querySelector("#noteEditor")?.getAttribute("contenteditable")==="true"'),'existing editable');
  const checkHidden=w=>ev(w,`[...document.querySelectorAll('#writingReadEdit,#finishNoteEditing,#noteSaveActions,.send-wrap')].every(e=>!e.getClientRects().length)`);
  assert.ok(await checkHidden(note));assert.equal(state().memos[0].content,'Existing original');
  const area=screen.getDisplayMatching(note.getBounds()).workArea;assert.equal(note.getBounds().width,Math.min(1031,area.width));assert.equal(note.getBounds().height,Math.min(1300,area.height));
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd();document.querySelector("#noteEditor").memoEditor.insertText(" AUTO")');
  await pause(1400);assert.equal(state().memos[0].content,'Existing original');
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>state().memos.find(m=>m.id===id).content.includes('AUTO'),'existing autosave persisted');
  assert.ok(await checkHidden(note));assert.ok(await ev(note,'document.body.classList.contains("note-editing")'));
  const originalSave=FileStore.prototype.save;
  let delayed=false;
  FileStore.prototype.save=async function(base,next,...args){if(!delayed&&next.memos.some(m=>m.id===id&&m.content.includes(' delayed'))){delayed=true;await pause(500);}return originalSave.call(this,base,next,...args);};
  await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText(" delayed")');
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>delayed,'note save in flight');
  await wait(()=>state().memos.find(m=>m.id===id).content.includes("delayed"),'delayed manual save completes');
  FileStore.prototype.save=originalSave;
  // Header controls must receive native mouse input.
  await click(note,'.writing-window-tools summary');await wait(()=>ev(note,'document.querySelector(".writing-window-tools").open'),'More click');await click(note,'.writing-window-tools summary');
  await click(note,'[aria-label="最大化窗口"]');await wait(()=>note.isMaximized(),'maximize native click');await click(note,'[aria-label="还原窗口"]');await wait(()=>!note.isMaximized(),'restore native click');
  for(const width of [1031,850,630]){
   note.setContentSize(width,650);await pause(130);
   const css=()=>ev(note,`(()=>{const p=document.querySelector('.note-window-content'),r=p.getBoundingClientRect(),s=getComputedStyle(p);return {width:r.width,l:r.left,r:innerWidth-r.right,padL:s.paddingLeft,padR:s.paddingRight,dock:document.body.classList.contains('writing-outline-docked')};})()`);
   const before=await css();await click(note,'.writing-outline-toggle');await pause(200);const after=await css();if(width===1031)fs.writeFileSync(path.join(dir,'typora-docked.png'),(await note.webContents.capturePage()).toPNG());
   assert.ok(Math.abs(before.width-after.width)<=1,JSON.stringify({width,before,after}));assert.equal(after.padL,after.padR);
   if(!after.dock)assert.ok(Math.abs(after.l-after.r)<=2,JSON.stringify(after));
   await click(note,'.writing-outline-toggle');
  }
  assert.ok(tray);tray.emit('click');Tray.prototype.on=on;
  await wait(()=>compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html')),'compose');
  await wait(()=>ev(compose,'document.querySelector("#composeEditor")?.getAttribute("contenteditable")==="true"'),'compose ready');
  await wait(()=>ev(compose,'document.querySelector("#composeEditor").contains(document.activeElement)||document.activeElement.id==="composeEditor"'),'tray caret focused');
  assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getSelection().anchor'),1);
  const firstLine=await ev(compose,`(()=>{const e=document.querySelector('#composeEditor'),hint=document.querySelector('#composePlaceholder'),r=document.createRange();r.selectNodeContents(hint);const h=r.getBoundingClientRect(),c=e.memoEditor.caretRect();return {block:e.firstElementChild.tagName,hidden:hint.hidden,caret:c,hint:{top:h.top,bottom:h.bottom,left:h.left}}})()`);
  assert.equal(firstLine.block,'P','an abandoned blank heading must not leak into a new short memo');
  assert.equal(firstLine.hidden,false);assert.ok(Math.abs(firstLine.caret.top-firstLine.hint.top)<=1&&Math.abs(firstLine.caret.bottom-firstLine.hint.bottom)<=1&&Math.abs(firstLine.caret.left-firstLine.hint.left)<=1,JSON.stringify(firstLine));
  fs.writeFileSync(path.join(dir,'tray-short-caret.png'),(await compose.webContents.capturePage()).toPNG());
  await compose.webContents.insertText('First line');
  assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML()'),'<p>First line</p>');
  assert.ok(await ev(compose,'document.querySelector("#composePlaceholder").hidden'));
  const firstGlyph=await ev(compose,`(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector('#composeEditor p'));return r.getBoundingClientRect().top})()`);
  assert.ok(Math.abs(firstGlyph-firstLine.caret.top)<=1,'typing stays on the initial visible caret line');
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("")');
  console.log('PASS: tray short-note restored blank heading becomes a paragraph; caret, placeholder and typed text share the same first line');
  await click(compose,'#writingMode');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'),'tray native layout toggle');
  assert.ok(await checkHidden(compose));await pause(1500);assert.equal(state().memos.length,1,'blank does not create record');
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText("First auto document")');
  await ev(compose,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>state().memos.some(m=>m.content.includes("First auto document")),'new autosave');
  const saved=state().memos.find(m=>m.id!==id);assert.equal(saved.form,'document');
  delayed=false;FileStore.prototype.save=async function(base,next,...args){if(!delayed&&next.memos.some(m=>m.id===saved.id&&m.content.includes(' second'))){delayed=true;await pause(500);}return originalSave.call(this,base,next,...args);};
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText(" second")');
  await ev(compose,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>delayed,'compose save in flight');
  await wait(()=>ev(compose,'document.querySelector("#writingSaveStatus").dataset.state==="committed"'),'compose manual save completed');
  FileStore.prototype.save=originalSave;

  await wait(()=>state().memos.find(m=>m.id===saved.id).content.includes("second"),'same document updated');
  assert.equal(state().memos.length,2);
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText(" close flush")');
  await click(compose,'#closeCompose');await wait(()=>ev(compose,'!!document.querySelector(".writing-unsaved-confirm[open]")'),'close confirmation');await click(compose,'.writing-unsaved-confirm [value=save]');await wait(()=>compose.isDestroyed(),'close flush');
  assert.ok(state().memos.find(m=>m.id===saved.id).content.includes('close flush'));
  // Test local Markdown through the actual native file-dialog bridge; opening alone must never rewrite it.
  const file=path.join(dir,'fixture.md'),original='# Local original\n\nUntouched line.\n';
  fs.writeFileSync(file,original);dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"o",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>ev(note,'document.body.classList.contains("local-active")'),'local opened');
  await pause(1500);assert.equal(fs.readFileSync(file,'utf8'),original);
  assert.ok(await ev(note,'!document.querySelector("#saveFile").getClientRects().length'));
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd();document.querySelector("#noteEditor").memoEditor.insertText(" Local autosave")');
  await pause(1400);assert.equal(fs.readFileSync(file,'utf8'),original);
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>fs.readFileSync(file,'utf8').includes('Local autosave'),'safe Markdown autosave');
  fs.writeFileSync(file,'# External version\n');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText(" local conflict")');
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>ev(note,'document.querySelector("#fileSaveStatus").dataset.state==="conflict"'),'local conflict');
  assert.equal(fs.readFileSync(file,'utf8'),'# External version\n');assert.ok(await ev(note,'document.querySelector("#noteEditor").textContent.includes("local conflict")'));
  await ev(note,'document.querySelector("#later").click();document.querySelector("#returnToWriting").click()');
  await wait(()=>ev(note,'!!document.querySelector(".writing-unsaved-confirm[open]")'),'local leave prompt');await click(note,'.writing-unsaved-confirm [value=discard]');
  await wait(()=>ev(note,'!document.body.classList.contains("local-active")'),'return after preserved file conflict');
  const changed=state();changed.memos.find(m=>m.id===id).content='External note version';changed.memos.find(m=>m.id===id).html='<p>External note version</p>';changed.memos.find(m=>m.id===id).updated=new Date().toISOString();fs.writeFileSync(statePath,JSON.stringify(changed));
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd();document.querySelector("#noteEditor").memoEditor.insertText(" note conflict")');
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>ev(note,'document.querySelector("#noteWindowStatus").textContent.includes("其他窗口")'),'note conflict');
  assert.equal(state().memos.find(m=>m.id===id).content,'External note version');
  assert.ok((await ev(note,'window.memoNote.read()')).draft.content.includes('note conflict'));
  fs.writeFileSync(path.join(dir,'note.png'),(await note.webContents.capturePage()).toPNG());
  dialog.showMessageBox=async(_owner,options)=>({response:options.buttons.indexOf('保留草稿并关闭')});await click(note,'#closeNote');await wait(()=>ev(note,'!!document.querySelector(".writing-unsaved-confirm[open]")'),'note leave prompt');await click(note,'.writing-unsaved-confirm [value=cancel]');assert.ok(!note.isDestroyed());
  console.log('PASS existing/new manual save, stable identity, blank safety, close flush, tray focus, native controls, layout, local Markdown and conflicts');console.log('Evidence: '+dir);app.exit(0);
 }).catch(e=>{console.error(e);app.exit(1);});
}
