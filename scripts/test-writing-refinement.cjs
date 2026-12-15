'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..');
if(!process.versions.electron){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(require('electron'),['--no-sandbox','--disable-gpu',__filename,'--fomo-dev-preview'],{env,stdio:'inherit',windowsHide:true});
 child.on('exit',code=>process.exitCode=code??1);
}else{
 const {app,BrowserWindow}=require('electron'),Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
 const directory=fs.mkdtempSync(path.join(root,'work/writing-refinement-'));process.env.MEMOFLOW_DATA_DIR=directory;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));
 const id='20261215080000-0000000000000001',now=new Date().toISOString();
 fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,content:'原有文稿',html:'<h1>原有文稿</h1><p>正文保留</p>',images:[],created:now,updated:now}]})));
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),ev=(win,code)=>win.webContents.executeJavaScript(code,true);
 async function wait(check){for(let i=0;i<250;i++){if(await check())return;await pause(30);}throw Error('refinement timeout');}
 app.whenReady().then(async()=>{
  let main,note;await wait(()=>main=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('/index.html')));await wait(()=>ev(main,'!!window.memoDesktop'));
  await ev(main,`memoDesktop.openNote('${id}')`);await wait(()=>note=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().endsWith('/note.html')));await wait(()=>ev(note,'!!document.querySelector("#noteContent h1")'));
  note.show();note.focus();await ev(note,'document.querySelector("#noteWritingMode").click()');await wait(()=>ev(note,'document.body.classList.contains("long-writing")'));
  await ev(note,'document.querySelector("#writingReadEdit").click();document.querySelector("#noteEditor").memoEditor.insertText("未提交的修改");document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  assert.ok(await ev(note,'document.body.classList.contains("note-editing")&&document.querySelector("#noteEditor").textContent.includes("未提交的修改")'),'Escape preserves editing');
  await ev(note,'document.querySelector("#cancelNote").click()');await wait(()=>ev(note,'!!document.querySelector(".writing-discard-dialog[open]")'));
  await ev(note,'document.querySelector(".writing-discard-dialog button").click()');await wait(()=>ev(note,'!document.querySelector(".writing-discard-dialog")'));
  assert.ok(await ev(note,'document.querySelector("#noteEditor").textContent.includes("未提交的修改")'),'cancel discard preserves text');
  await ev(note,'document.querySelector("[data-writing-action=rename]").click()');await wait(()=>ev(note,'!!document.querySelector("dialog[aria-label=重命名文稿][open]")'));
  await ev(note,'document.querySelector("dialog[aria-label=重命名文稿] input").value="新的标题";document.querySelector("dialog[aria-label=重命名文稿] form").requestSubmit()');
  assert.equal(await ev(note,'document.querySelector("#noteEditor h1").textContent'),'新的标题');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.command("undo")');assert.ok(await ev(note,'document.querySelector("#noteEditor").textContent.includes("未提交的修改")'),'rename undo preserves body');
  for(const width of [460,1080])for(const dark of [false,true]){
   note.setContentSize(width,780);await ev(note,`document.body.classList.toggle('dark',${dark});document.querySelector('[data-writing-action=readingSettings]').click()`);
   await wait(()=>ev(note,'!!document.querySelector(".writing-reading-settings[open]")'));
   await ev(note,'var range=document.querySelector(".writing-reading-settings [name=font]");range.value="22";range.dispatchEvent(new Event("input"));var line=document.querySelector(".writing-reading-settings [name=line]");line.value="2";line.dispatchEvent(new Event("input"))');
   assert.equal(await ev(note,'JSON.parse(localStorage.getItem("fomo-reading-settings")).font'),22);
   assert.ok(await ev(note,'document.documentElement.scrollWidth<=innerWidth'),'settings fit window');
   assert.equal(await ev(note,'getComputedStyle(document.querySelector("#noteEditor")).fontSize'),'22px');
   note.show();note.focus();await pause(220);fs.writeFileSync(path.join(directory,`reading-${width}-${dark}.png`),(await note.webContents.capturePage()).toPNG());
   await ev(note,'document.querySelector(".writing-reading-settings [data-reset]").click()');assert.equal(await ev(note,'JSON.parse(localStorage.getItem("fomo-reading-settings")).font'),null);
   await ev(note,'document.querySelector(".writing-reading-settings").close()');
  }
  const save=FileStore.prototype.save;FileStore.prototype.save=async()=>{throw Error('保存故障测试');};
  await ev(note,'document.querySelector("#saveNote").click()');await wait(()=>ev(note,'!!document.querySelector(".writing-save-failure:not([hidden])")'));
  FileStore.prototype.save=save;
  const store=new FileStore(path.join(directory,'data')),state=await store.readState();await store.save(state,{...state,memos:state.memos.map(memo=>({...memo,content:'其他窗口已保存',html:'<h1>其他窗口已保存</h1>'}))});
  await ev(note,'document.querySelector(".writing-save-failure button").click()');await wait(()=>ev(note,'document.querySelector(".writing-save-failure").textContent.includes("其他窗口修改")'));
  await ev(note,'document.querySelectorAll(".writing-save-failure button")[2].click()');await wait(()=>ev(note,'!!document.querySelector("dialog[aria-label=已保存版本][open]")'));
  assert.ok(await ev(note,'document.querySelector("dialog[aria-label=已保存版本]").textContent.includes("其他窗口已保存")'));
  await ev(note,'document.querySelector("dialog[aria-label=已保存版本] button").click();document.querySelectorAll(".writing-save-failure button")[1].click()');
  await wait(async()=>(await store.readState()).memos.length===2);
  await wait(async()=>{const other=BrowserWindow.getAllWindows().find(win=>win!==note&&win.webContents.getURL().endsWith('/note.html'));return other&&await ev(other,'!!document.querySelector("#noteContent h1")');});
  await wait(()=>ev(note,'!document.querySelectorAll(".writing-save-failure button")[1].disabled'));
  const result=await store.readState();assert.equal(result.memos.find(memo=>memo.id===id).content,'其他窗口已保存');assert.match(result.memos.find(memo=>memo.id!==id).content,/未提交的修改/);assert.match((await store.readNoteDraft(id)).content,/未提交的修改/);
  await ev(note,'document.querySelector("#composeNote").click()');let compose;await wait(()=>compose=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('compose.html')));await wait(()=>ev(compose,'document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));
  await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("新建副本保留内容");document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');assert.ok(!compose.isDestroyed());
  FileStore.prototype.save=async()=>{throw Error('新建保存故障测试');};
  await ev(compose,'document.querySelector("#send").click()');await wait(()=>ev(compose,'!!document.querySelector(".writing-save-failure:not([hidden])")'));FileStore.prototype.save=save;
  await ev(compose,'document.querySelectorAll(".writing-save-failure button")[1].click()');await wait(async()=>(await store.readState()).memos.length===3);await wait(()=>ev(compose,'!document.querySelectorAll(".writing-save-failure button")[1].disabled'));
  assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()'),'新建副本保留内容');
  console.log('PASS: Escape, discard cancellation, rename undo, reading settings at both widths/themes, persistent save retry, conflict version and copy preserve original plus recovery draft');console.log('Evidence: '+directory);app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});
 require('../desktop/main.cjs');
}
