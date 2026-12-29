'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,clipboard}=electron,Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs'),directory=fs.mkdtempSync(path.join(root,'work/writing-continuity-')),id='20261210120000-0000000000000023',now='2026-12-10T12:00:00Z';process.env.MEMOFLOW_DATA_DIR=directory;app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));const body='长文正文'.repeat(125);fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,form:'document',content:'可接续文稿\n'+body,html:'<h1>可接续文稿</h1><p>'+body+'</p>',images:[],created:now,updated:now}]})));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,code)=>w.webContents.executeJavaScript(code,true);async function wait(check){for(let i=0;i<200;i++){if(await check())return;await pause(30);}throw Error('Writing continuity timed out');}
 app.whenReady().then(async()=>{
  let main;await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});await wait(()=>ev(main,'!!document.querySelector("[data-writing=docs]")'));await ev(main,'document.querySelector("[data-writing=docs]").click()');await wait(()=>ev(main,`!!document.querySelector('[data-writing="open:${id}"]')`));await ev(main,`document.querySelector('[data-writing="open:${id}"]').click()`);let source;await wait(()=>{source=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return source;});await ev(source,'document.querySelector("#composeNote").click()');let compose;await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/compose.html'));return compose;});await wait(()=>ev(compose,'!!document.querySelector("#composeEditor")?.memoEditor&&!document.querySelector("#writingMode").disabled'));await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("继续写作的草稿")');await wait(()=>ev(compose,'document.querySelector("#writingSaveStatus").dataset.state==="unsaved"'));await wait(()=>ev(compose,'window.memoCompose.readDraft().then(d=>d.content==="继续写作的草稿")'));assert.equal(await ev(compose,'document.querySelector("#composeTitle").textContent'),'继续写作的草稿');
  const originalWrite=FileStore.prototype.composeDraft;FileStore.prototype.composeDraft=async function(){throw Error('写盘失败测试');};await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText("失败")');await wait(()=>ev(compose,'document.querySelector("#writingSaveStatus").dataset.state==="error"'));FileStore.prototype.composeDraft=originalWrite;await ev(compose,'document.querySelector("#writingSaveStatus").click()');await wait(()=>ev(compose,'document.querySelector("#writingSaveStatus").dataset.state==="unsaved"'));assert.match((await ev(compose,'window.memoCompose.readDraft()')).content,/失败/);
  assert.doesNotMatch(await ev(compose,'document.querySelector("#status").textContent'),/草稿备份失败/);
  await ev(compose,'(()=>{const e=document.querySelector("#composeEditor");e.memoEditor.setText("复制文本");e.memoEditor.restoreSelection({anchor:1,head:3});e.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:200,clientY:200}));document.querySelector("#composeContextMenu [data-edit-action=copy]").click();})()');await wait(async()=>await clipboard.readText()==='复制');
  await ev(compose,'(()=>{const e=document.querySelector("#composeEditor");e.memoEditor.restoreSelection({anchor:1,head:3});e.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:200,clientY:200}));document.querySelector("#composeContextMenu [data-edit-action=cut]").click();})()');await wait(()=>ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()==="文本"'));
  await ev(compose,'(()=>{const e=document.querySelector("#composeEditor");e.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:200,clientY:200}));document.querySelector("#composeContextMenu [data-edit-action=paste]").click();})()');await wait(()=>ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()==="复制文本"'));
  await pause(600);await ev(compose,'document.querySelector("#composeEditor").memoEditor.focusEnd();document.querySelector("#composeEditor").memoEditor.insertText("追加")');await wait(()=>ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()==="复制文本追加"'));
  await ev(compose,'(()=>{const e=document.querySelector("#composeEditor");e.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:200,clientY:200}));document.querySelector("#composeContextMenu [data-edit-action=undo]").click();})()');await wait(()=>ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()==="复制文本"'));
  await ev(compose,'(()=>{const e=document.querySelector("#composeEditor");e.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:200,clientY:200}));document.querySelector("#composeContextMenu [data-edit-action=redo]").click();})()');await wait(()=>ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()==="复制文本追加"'));
  await ev(compose,'document.querySelector("#recentWriting").click()');await wait(()=>ev(compose,'!!document.querySelector("#recentWritingMenu [role=menuitem]")'));assert.match(await ev(compose,'document.querySelector("#recentWritingMenu").textContent'),/可接续文稿/);await ev(compose,'document.querySelector("#recentWritingMenu [role=menuitem]").click();document.querySelector(".writing-unsaved-confirm [value=save]").click()');let note;await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});await wait(()=>ev(note,'document.querySelector("#noteContent").textContent.includes("可接续文稿")'));assert.ok(!compose.isDestroyed());
  await ev(note,'document.querySelector("#editNoteHere").click()');await wait(()=>ev(note,'document.body.classList.contains("long-writing")&&document.body.classList.contains("note-editing")'));await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText("续")');await wait(()=>ev(note,'document.querySelector("#noteSaveStatus").dataset.state==="unsaved"'));await wait(()=>ev(note,'window.memoNote.read().then(x=>!!x.draft?.content.includes("续"))'));const saved=await ev(note,'window.memoNote.read()');assert.match(saved.draft.content,/续/);
  const expectedCopy=await ev(note,'(()=>{const e=document.querySelector("#noteEditor");e.memoEditor.restoreSelection({anchor:1,head:3});return e.memoEditor.selectedText();})()');await ev(note,'(()=>{const e=document.querySelector("#noteEditor");e.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:200,clientY:200}));document.querySelector("#noteContextMenu [data-edit-action=copy]").click();})()');await wait(async()=>await clipboard.readText()===expectedCopy);
  electron.dialog.showMessageBox=async(_win,{buttons})=>{
   const response=buttons.indexOf('保留草稿并关闭');
   assert.ok(response>=0);
   return {response};
  };
  async function reopenDraft(){
   note.destroy();await wait(()=>note.isDestroyed());
   await ev(main,`memoDesktop.openNote('${id}')`);
   await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});
   await wait(()=>ev(note,'document.querySelector("#noteEditor")?.textContent.includes("恢复定位")'));
   await pause(400);
  }
  await ev(note,`(()=>{
   const editor=document.querySelector('#noteEditor').memoEditor;
   editor.setHTML('<h1>测试恢复</h1>'+'<p>继续写作</p>'.repeat(110)+'<p>恢复定位</p>');
   editor.focusEnd();editor.insertText('在这里继续');
   const view=document.querySelector('.note-window-content');
   view.scrollTop=view.scrollHeight;
  })()`);
  await wait(()=>ev(note,'window.memoNote.read().then(({draft})=>draft?.scrollTop>350&&draft.viewport?.caretVisible)'));
  const library=()=>require('../desktop/writing-library.cjs').listWriting(new FileStore(path.join(directory,'data')),'recent','');
  const edited=(await library()).rows.filter(r=>r.id===id);
  assert.equal(edited.length,1);
  assert.doesNotMatch(edited[0].summary,/在这里继续/);
  await reopenDraft();
  const resumed=await ev(note,`(()=>{
   const view=document.querySelector('.note-window-content'),box=view.getBoundingClientRect();
   const caret=document.querySelector('#noteEditor').memoEditor.caretRect();
   return view.scrollTop>350&&caret.top>=box.top&&caret.bottom<=box.bottom;
  })()`);
  assert.ok(resumed,'draft caret stays visible after the initial window resize');
  const committedAt=(await library()).rows.find(r=>r.id===id).updated;
  await ev(note,'document.querySelector(".note-window-content").scrollTop=350');
  await wait(()=>ev(note,'window.memoNote.read().then(x=>Math.abs((x.draft?.scrollTop||0)-350)<=2)'));await reopenDraft();
  assert.equal((await library()).rows.find(r=>r.id===id).updated,committedAt);
  assert.ok(Math.abs(await ev(note,'document.querySelector(".note-window-content").scrollTop')-350)<=2,'reading above the caret survives a second reopen');
  console.log('PASS: long drafts show actual write status and retry; recent articles resume; both windows use native clipboard actions and writing undo/redo');console.log('Evidence: '+directory);
  note.destroy();await wait(()=>note.isDestroyed());
  app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});require('../desktop/main.cjs');
}
