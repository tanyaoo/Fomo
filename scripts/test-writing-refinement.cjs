'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..');
if(!process.versions.electron){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';
 const args=['--no-sandbox','--disable-gpu',__filename,'--fomo-dev-preview'];
 if(env.FOMO_ISOLATED_TEST==='1'&&env.FOMO_REFINEMENT_VISIBLE!=='1')args.unshift('--headless');
 const child=require('node:child_process').spawn(require('electron'),args,{env,stdio:'inherit',windowsHide:true});
 let timedOut=false;const timer=setTimeout(()=>{timedOut=true;console.error('Writing refinement timed out');child.kill();},120000);
 child.on('exit',code=>{clearTimeout(timer);process.exitCode=timedOut?1:code??1;});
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
  const {dialog}=require('electron'),exportPath=path.join(directory,'reading.md');
  const originalSave=dialog.showSaveDialog;
  dialog.showSaveDialog=async(_win,options)=>{
   assert.equal(options.defaultPath,'原有文稿.md');
   return {canceled:false,filePath:exportPath};
  };
  const checkMenu=async(win,selector)=>{
   await ev(win,`document.querySelector('${selector} summary').click()`);
   await pause(100);
   assert.ok(await ev(win,`(()=>{const panel=document.querySelector('${selector}[open]>div'),rect=panel.getBoundingClientRect();return rect.left>=7&&rect.right<=innerWidth-7&&rect.bottom<=innerHeight&&rect.height>100&&panel.scrollWidth<=panel.clientWidth;})()`),selector+' fits window');
   await ev(win,`document.querySelector('${selector}').open=false`);
  };
  for(const width of [380,420,1040]){
   note.setContentSize(width,690);
   await checkMenu(note,'.writing-window-tools');
  }
  await ev(note,'document.querySelector("[data-writing-action=viewMarkdown]").click()');
  const source=await ev(note,'document.querySelector(".writing-source-dialog[open] textarea").value');
  assert.match(source,/# 原有文稿/);assert.match(source,/正文保留/);
  await ev(note,'document.querySelector(".writing-source-dialog button").click()');
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,shiftKey:true,cancelable:true}))');
  await wait(()=>fs.existsSync(exportPath));dialog.showSaveDialog=originalSave;
  assert.equal(fs.readFileSync(exportPath,'utf8'),source);
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"m",altKey:true,ctrlKey:true,cancelable:true}))');
  assert.ok(await ev(note,'!document.querySelector(".writing-markdown-dialog[open] [type=submit]").hidden'));
  const input='# 独立打开\n\n| A | B |\n| --- | --- |\n| 1 | 2 |';
  await ev(note,`(()=>{
   const picker=document.querySelector('.writing-markdown-dialog input'),data=new DataTransfer();
   data.items.add(new File([${JSON.stringify(input)}],'独立打开.md',{type:'text/markdown'}));
   picker.files=data.files;picker.dispatchEvent(new Event('change'));
  })()`);
  await wait(()=>ev(note,`document.querySelector('.writing-markdown-dialog textarea').value===${JSON.stringify(input)}`));
  await ev(note,'document.querySelector(".writing-markdown-dialog [data-new]").click()');
  const findLong=async exclude=>{
   let win;await wait(()=>win=BrowserWindow.getAllWindows().find(w=>w!==exclude&&w.webContents.getURL().includes('compose.html')));
   await wait(()=>ev(win,'document.body.classList.contains("long-writing")&&!!document.querySelector("#composeEditor").memoEditor'));
   return win;
  };
  const opened=await findLong();
  assert.ok(await ev(opened,'document.querySelector("#composeEditor h1")?.textContent==="独立打开"&&!!document.querySelector("#composeEditor table")'));
  opened.setContentSize(420,650);
  for(const win of [note,opened])assert.ok(await ev(win,'!document.querySelector(".writing-quick-format,header [title=段落与插入]")'));
  await checkMenu(opened,'.writing-window-tools');
  const menuTest=await ev(opened,`(()=>{
    const root=document.querySelector('#composeEditor'),menu=document.querySelector('#composeContextMenu');
    root.memoEditor.restoreSelection({anchor:1,head:3});
    const key=(node,key,shiftKey=false)=>node.dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true}));
    const trigger=menu.querySelector('[data-writing-action=moreMenu]');
    const initial=root.memoEditor.getSelection();
    root.dispatchEvent(new MouseEvent('contextmenu',{clientX:Math.round(innerWidth/4),clientY:innerHeight-1,bubbles:true,cancelable:true}));
    trigger.click();
    const panel=trigger.nextElementSibling,rect=panel.getBoundingClientRect();
    const geometry={side:menu.dataset.side,drill:menu.dataset.drill,viewport:[innerWidth,innerHeight],trigger:trigger.getBoundingClientRect().toJSON(),menu:menu.getBoundingClientRect().toJSON(),panel:rect.toJSON(),panelStyle:getComputedStyle(panel).display,hasImage:!!panel.querySelector('[data-more-insert-item=image]')}; const inside=menu.dataset.drill==='true'&&!!panel.querySelector('[data-more-insert-item=image]')&&rect.left>=7&&rect.top>=7&&rect.right<=innerWidth-7&&rect.bottom<=innerHeight-7&&rect.width>150;
    panel.querySelector('[data-back]').click();
    const returned=!menu.hidden&&document.activeElement===trigger&&!menu.dataset.drill;
    key(trigger,'ArrowRight');key(document.activeElement,'Escape');
    const firstEscape=!menu.hidden&&trigger.getAttribute('aria-expanded')==='false'&&document.activeElement===trigger;
    key(trigger,'Escape');
    const restored=menu.hidden&&JSON.stringify(root.memoEditor.getSelection())===JSON.stringify(initial);
    return {inside,returned,firstEscape,restored,geometry};
  })()`);
  const {geometry,...menuAssertions}=menuTest;assert.deepEqual(menuAssertions,{inside:true,returned:true,firstEscape:true,restored:true},JSON.stringify(geometry));
  const secondPath=path.join(directory,'draft.md');
  dialog.showSaveDialog=async()=>({canceled:false,filePath:secondPath});
  opened.focus();await pause(100);
  opened.webContents.sendInputEvent({type:'keyDown',keyCode:'S',modifiers:['control','shift']});
  opened.webContents.sendInputEvent({type:'keyUp',keyCode:'S',modifiers:['control','shift']});
  await wait(()=>fs.existsSync(secondPath));dialog.showSaveDialog=originalSave;
  assert.match(fs.readFileSync(secondPath,'utf8'),/# 独立打开/);
  await pause(200);
  assert.ok(JSON.parse(fs.readFileSync(path.join(directory,'data/state.json'),'utf8')).memos.length<=2,'export does not duplicate the autosaved document');
  await ev(opened,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"n",ctrlKey:true,cancelable:true}))');
  const blank=await findLong(opened);
  assert.equal(await ev(blank,'document.querySelector("#composeEditor").memoEditor.getText().trim()'),'');
  assert.match(await ev(opened,'document.querySelector("#composeEditor").memoEditor.getText()'),/独立打开/);
  for(const child of [blank,opened]){
   await ev(child,'document.querySelector("#closeCompose").click()');
   if(child===opened){
    await wait(()=>ev(child,'!!document.querySelector(".writing-unsaved-confirm[open]")'));
    await ev(child,'document.querySelector(".writing-unsaved-confirm [value=discard]").click()');
   }
   await wait(()=>child.isDestroyed());
  }
  assert.ok(await ev(note,'document.body.classList.contains("note-editing")&&document.querySelector("#noteEditor").textContent.includes("正文保留")'));
  console.log('PASS: menu bounds, reading source and export, independent Markdown import, blank long document and original note');
  note.show();note.focus();
  await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText("未提交的修改");document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  assert.ok(await ev(note,'document.body.classList.contains("note-editing")&&document.querySelector("#noteEditor").textContent.includes("未提交的修改")'),'Escape preserves editing');
  assert.ok(await ev(note,'!document.querySelector("#cancelNote").getClientRects().length'));
  await ev(note,'document.querySelector("#noteEditor").memoEditor.command("undo")');
  assert.ok(await ev(note,'!document.querySelector("#noteEditor").textContent.includes("未提交的修改")'));
  await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText("未提交的修改")');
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
  await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText(" 保存失败测试");document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');await wait(()=>ev(note,'!!document.querySelector(".writing-save-failure:not([hidden])")'));
  FileStore.prototype.save=save;
  const store=new FileStore(path.join(directory,'data')),state=await store.readState();await store.save(state,{...state,memos:state.memos.map(memo=>memo.id===id?({...memo,content:'其他窗口已保存',html:'<h1>其他窗口已保存</h1>'}):memo)});
  await ev(note,'document.querySelector(".writing-save-failure button").click()');await wait(()=>ev(note,'document.querySelector(".writing-save-failure").textContent.includes("其他窗口修改")'));
  await ev(note,'document.querySelectorAll(".writing-save-failure button")[2].click()');await wait(()=>ev(note,'!!document.querySelector("dialog[aria-label=已保存版本][open]")'));
  assert.ok(await ev(note,'document.querySelector("dialog[aria-label=已保存版本]").textContent.includes("其他窗口已保存")'));
  await ev(note,'document.querySelector("dialog[aria-label=已保存版本] button").click();document.querySelectorAll(".writing-save-failure button")[1].click()');
  await wait(async()=>(await store.readState()).memos.some(m=>m.id!==id&&m.content.includes('保存失败测试')));
  await wait(async()=>{const other=BrowserWindow.getAllWindows().find(win=>win!==note&&win.webContents.getURL().endsWith('/note.html'));return other&&await ev(other,'!!document.querySelector("#noteContent h1")');});
  await wait(()=>ev(note,'!document.querySelectorAll(".writing-save-failure button")[1].disabled'));
  const result=await store.readState();assert.equal(result.memos.find(memo=>memo.id===id).content,'其他窗口已保存');assert.match(result.memos.find(memo=>memo.id!==id&&memo.content.includes('保存失败测试')).content,/未提交的修改/);assert.match((await store.readNoteDraft(id)).content,/未提交的修改/);
  await ev(note,'document.querySelector("#composeNote").click()');let compose;await wait(()=>compose=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('compose.html')));await wait(()=>ev(compose,'document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));
  await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("新建副本保留内容");document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');assert.ok(!compose.isDestroyed());
  FileStore.prototype.save=async()=>{throw Error('新建保存故障测试');};
  await ev(compose,'document.querySelector("#send").click()');await wait(()=>ev(compose,'!!document.querySelector(".writing-save-failure:not([hidden])")'));FileStore.prototype.save=save;
  await ev(compose,'document.querySelectorAll(".writing-save-failure button")[1].click()');await wait(async()=>(await store.readState()).memos.some(m=>m.content==='新建副本保留内容'));await wait(()=>ev(compose,'!document.querySelectorAll(".writing-save-failure button")[1].disabled'));
  assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getText()'),'新建副本保留内容');
  // Simulate loss of the editor window without acknowledging the conflict or discarding the draft.
  note.destroy();
  assert.match((await store.readNoteDraft(id)).content,/未提交的修改/);
  const remaining=new Set(BrowserWindow.getAllWindows());
  await ev(main,`memoDesktop.openNote('${id}')`);
  await wait(()=>note=BrowserWindow.getAllWindows().find(win=>!remaining.has(win)&&win.webContents.getURL().endsWith('/note.html')));
  await wait(()=>ev(note,'document.querySelector("#noteEditor")?.textContent.includes("未提交的修改")'));
  assert.equal((await store.readState()).memos.find(memo=>memo.id===id).content,'其他窗口已保存');
  note.destroy();
  console.log('PASS: Escape, autosave undo, rename undo, reading settings at both widths/themes, persistent save retry, conflict version and copy preserve original plus recovery draft');console.log('Evidence: '+directory);app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});
 require('../desktop/main.cjs');
}
