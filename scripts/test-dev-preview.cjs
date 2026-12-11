const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..');
if(!process.versions.electron){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(process.env.FOMO_TEST_ELECTRON||require('electron'),['--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timer=setTimeout(()=>child.kill(),60000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,Tray}=require('electron'),Core=require('../dist/core.js');
 const data=fs.mkdtempSync(path.join(root,'work/dev-preview-test-'));
 process.env.MEMOFLOW_DATA_DIR=data;process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.WRITEOOM_DEV_PREVIEW='1';app.setAppPath(root);
 fs.mkdirSync(path.join(data,'data'));const id='preview-test',now=new Date().toISOString();
 fs.writeFileSync(path.join(data,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,content:'原笔记',html:'<p>原笔记</p>',images:[],created:now,updated:now}]})));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,js)=>w.webContents.executeJavaScript(js,true);
 const wait=async check=>{for(let i=0;i<240;i++){if(await check())return;await pause(30);}throw Error('Preview regression timed out');};
 const css=path.join(root,'dist/long-writing.css'),original=fs.readFileSync(css,'utf8');
 const source=path.join(root,'src/writing-navigation.js'),sourceOriginal=fs.readFileSync(source,'utf8');
 let tray;const onTray=Tray.prototype.on;Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return onTray.call(this,event,...args);};
 app.whenReady().then(async()=>{
  let main,note,compose;
  await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});
  await wait(()=>ev(main,'!!document.querySelector("#memos .memo")'));
  await ev(main,'memoDesktop.openNote("preview-test")');
  await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});
  await wait(()=>ev(note,'document.querySelector("#noteContent").textContent.includes("原笔记")'));
  await ev(note,'document.querySelector("#noteWritingMode").click()');
  assert.ok(tray);tray.emit('click');Tray.prototype.on=onTray;
  await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html'));return compose;});
  await wait(()=>ev(compose,'document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));
  assert.equal(await ev(compose,'document.body.classList.contains("long-writing")'),false);
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("刷新保留的新建草稿");document.body.classList.add("preview-test-class");window.previewMarker=true');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.setText("刷新保留的已有文稿");window.previewMarker=true');
  // Allow a renderer timer to fire after a short-mode body class mutation.
  assert.equal(await ev(compose,'new Promise(resolve=>setTimeout(()=>resolve(true),50))'),true);
  const loaded={main:0,note:0,compose:0};
  for(const [name,win]of Object.entries({main,note,compose}))win.webContents.on('did-finish-load',()=>loaded[name]++);
  fs.writeFileSync(css,original+'\n/* development preview regression */\n');
  await wait(()=>Object.values(loaded).every(value=>value>0));
  await wait(()=>ev(compose,'document.querySelector("#composeEditor")?.memoEditor?.getText().includes("刷新保留的新建草稿")'));
  await wait(()=>ev(note,'document.querySelector("#noteEditor")?.memoEditor?.getText().includes("刷新保留的已有文稿")'));
  assert.equal(await ev(compose,'document.body.classList.contains("long-writing")'),false);
  assert.equal(await ev(compose,'new Promise(resolve=>setTimeout(()=>resolve(true),50))'),true);
  await ev(compose,'document.querySelector("#writingMode").click()');
  await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
  const snapshots=[];
  for(const [win,id,scroller] of [[compose,'#composeEditor','#composeEditor'],[note,'#noteEditor','.note-window-content']]){
    const expected=await ev(win,`(()=>{const editor=document.querySelector('${id}').memoEditor;
      editor.setHTML(Array.from({length:240},(_,i)=>'<p>第 '+i+' 段，长篇正文用于校验滚动位置。</p>').join(''));
      editor.focusTextBlock(120,4);
      const before=editor.getHTML();
      if(!editor.pasteText('粘贴第一行'+String.fromCharCode(10)+'第二行'))throw Error('paste failed');
      const after=editor.getHTML();
      if(!after.includes('粘贴第一行')||!after.includes('第二行'))throw Error('multiline paste missing');
      if(!editor.command('undo')||editor.getHTML()!==before)throw Error('paste undo failed');
      if(!editor.command('redo')||editor.getHTML()!==after)throw Error('paste redo failed');
      const selection=editor.getSelection();
      if(selection.anchor<1000)throw Error('caret moved out of middle of document');
      document.querySelector('${scroller}').scrollTop=2100;
      return {html:after,selection,scroll:document.querySelector('${scroller}').scrollTop};
    })()`);
    assert.equal(expected.scroll,2100);
    snapshots.push({win,id,scroller,expected});
  }
  const beforeSource={...loaded};
  fs.writeFileSync(source,sourceOriginal+'\n// development preview rebuild regression\n');
  await wait(()=>Object.keys(loaded).every(name=>loaded[name]>beforeSource[name]));
  for(const {win,id,scroller,expected} of snapshots){
    await wait(()=>ev(win,`document.querySelector('${id}')?.memoEditor?.getText().includes("粘贴第一行")`));
    await wait(()=>ev(win,`Math.abs(document.querySelector('${scroller}').scrollTop-2100)<=2`));
    assert.deepEqual(await ev(win,`(()=>{const editor=document.querySelector('${id}').memoEditor;return {html:editor.getHTML(),selection:editor.getSelection()}})()`),{html:expected.html,selection:expected.selection});
  }
  fs.writeFileSync(source,sourceOriginal);
  console.log('PASS: short tray window remains responsive; 240-paragraph drafts restore content, caret and scroll after live reload; multiline paste undo/redo works in both windows');
  fs.writeFileSync(css,original);app.exit(0);
 }).catch(error=>{fs.writeFileSync(source,sourceOriginal);fs.writeFileSync(css,original);console.error(error);app.exit(1);});
 require('../desktop/main.cjs');
}
