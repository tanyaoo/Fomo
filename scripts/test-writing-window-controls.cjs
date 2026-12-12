'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
if(!process.versions.electron){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(process.env.FOMO_TEST_ELECTRON||require('electron'),['--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timer=setTimeout(()=>child.kill(),60000);
 child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,Tray}=require('electron');
 const directory=fs.mkdtempSync(path.join(root,'work/window-controls-'));
 process.env.MEMOFLOW_DATA_DIR=directory;
 process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';
 process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';
 app.setAppPath(root);
 fs.mkdirSync(path.join(directory,'data'));
 const now=new Date().toISOString();
 fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(require('../dist/core.js').upgrade({memos:[{id:'window-controls',content:'测试文稿',html:'<p>测试文稿</p>',images:[],created:now,updated:now}]})));
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function wait(check,message){
  for(let i=0;i<200;i++){if(await check())return;await pause(40);}
  throw Error(message);
 }
 const ev=(win,code)=>win.webContents.executeJavaScript(code,true);
 let tray;
 const originalOn=Tray.prototype.on;
 Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return originalOn.call(this,event,...args);};
 require('../desktop/main.cjs');
 app.whenReady().then(async()=>{
  let main,note,compose;
  await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;},'main window');
  await wait(()=>ev(main,'!!document.querySelector("#memos .memo")'),'main ready');
  const editorFocused="document.querySelector('#editor').contains(document.activeElement)||document.activeElement.id==='editor'";
  assert.equal(await ev(main,editorFocused),false,'cold startup must not focus composer');
  await ev(main,"document.querySelector('#editor').focus()");
  app.emit('second-instance',{},[]);
  await wait(async()=>!await ev(main,editorFocused),'reopening application leaves composer unfocused');
  main.webContents.send('desktop:focus-editor');
  await wait(()=>ev(main,editorFocused),'explicit start-writing still focuses composer');
  app.emit('activate');
  await wait(async()=>!await ev(main,editorFocused),'application activation does not focus composer');
  console.log('PASS: cold startup, reopening and activation do not focus composer; explicit writing action still does');
  await ev(main,'memoDesktop.openNote("window-controls")');
  await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;},'note window');
  await wait(()=>ev(note,'!!document.querySelector(".writing-window-control")'),'note controls');
  assert.ok(tray);tray.emit('click');Tray.prototype.on=originalOn;
  await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html'));return compose;},'tray window');
  await wait(()=>ev(compose,'!!document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'),'tray ready');
  for(const [win,bridge,selector,mode] of [[compose,'memoCompose','#composeEditor','#writingMode'],[note,'memoNote','#noteEditor','#noteWritingMode']]){
   win.show();win.focus();
   if(win===compose)await ev(win,'document.querySelector("#writingMode").click()');
   else await ev(win,'document.querySelector("#noteWritingMode").click()');
   await wait(()=>ev(win,'document.body.classList.contains("long-writing")'),'long mode');
   await ev(win,`document.querySelector('${selector}').memoEditor.setText('窗口操作保留草稿')`);
   win.setBounds({x:80,y:80,width:700,height:650});await pause(250);
   const normal=win.getBounds();
   await ev(win,"document.querySelector('[aria-label=最大化窗口]').click()");
   await wait(()=>win.isMaximized(),bridge+' maximize');
   await wait(()=>ev(win,"!!document.querySelector('[aria-label=还原窗口]')"),'restore label');
   await ev(win,"document.querySelector('[aria-label=还原窗口]').click()");
   await wait(()=>!win.isMaximized(),bridge+' restore');
   await pause(250);assert.deepEqual(win.getBounds(),normal);
   await ev(win,`document.querySelector('${mode}').click()`);
   await wait(()=>ev(win,'!document.body.classList.contains("long-writing")'),'short mode');
   await ev(win,"document.querySelector('[aria-label=最小化窗口]').click()");
   await wait(()=>win.isMinimized(),bridge+' minimize');
   win.restore();win.focus();await wait(()=>!win.isMinimized(),'native restore');
   await ev(win,`document.querySelector('${mode}').click()`);
   await wait(()=>ev(win,'document.body.classList.contains("long-writing")'),'long restored');
   assert.ok(await ev(win,"document.querySelector('#writingMode,#noteWritingMode').getClientRects().length>0"),'mode toggle stays outside menu');
   assert.ok(await ev(win,"[...document.querySelectorAll('#newCompose,#composeNote,#pinCompose,#floatNote')].every(b=>!b.getClientRects().length)"),'secondary header actions hidden in long mode');
   await ev(win,"document.querySelector('.writing-window-tools').open=true");await pause(60);
   await ev(win,"document.querySelector('.writing-window-tools summary').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}))");
   assert.ok(await ev(win,"!!document.activeElement.dataset.headerAction"),'keyboard enters more actions');
   const pin=bridge==='memoCompose'?'pinCompose':'floatNote';
   await ev(win,`document.querySelector('[data-header-action=${pin}]').click()`);
   await wait(()=>win.isAlwaysOnTop(),'menu pins native window');
   await ev(win,"document.querySelector('.writing-window-tools').open=true");await pause(60);
   assert.equal(await ev(win,`document.querySelector('[data-header-action=${pin}]').textContent`),'取消窗口置顶');
   await ev(win,`document.querySelector('[data-header-action=${pin}]').click()`);
   await wait(()=>!win.isAlwaysOnTop(),'menu unpins native window');
   const beforeFull=win.getBounds();
   await ev(win,"document.querySelector('[data-writing-action=fullscreen]').click()");
   await wait(()=>win.isFullScreen(),bridge+' fullscreen');
   await ev(win,"document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))");
   await wait(()=>!win.isFullScreen(),bridge+' escape fullscreen');
   await pause(250);assert.deepEqual(win.getBounds(),beforeFull);
   await ev(win,"document.dispatchEvent(new KeyboardEvent('keydown',{key:'F11',bubbles:true,cancelable:true}))");
   await wait(()=>win.isFullScreen(),'F11 enters');
   await ev(win,"document.dispatchEvent(new KeyboardEvent('keydown',{key:'F11',bubbles:true,cancelable:true}))");
   await wait(()=>!win.isFullScreen(),'F11 exits');
   assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.getText()`),'窗口操作保留草稿');
   assert.ok(await ev(win,'document.documentElement.scrollWidth<=innerWidth'),'header overflow');
   fs.writeFileSync(path.join(directory,bridge+'.png'),(await win.webContents.capturePage()).toPNG());
  }
  console.log('PASS: tray and existing note windows minimize, maximize, restore, fullscreen, F11 and Escape without losing drafts');
  console.log('Evidence: '+directory);app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});
}
