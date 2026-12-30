'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
if(!process.versions.electron){
  const directory=fs.mkdtempSync(path.join(root,'work/compose-windows-'));
  for(const phase of ['seed','recover']){
    const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
    const result=require('node:child_process').spawnSync(require('electron'),['--headless','--no-sandbox','--disable-gpu',__filename,phase,directory],{env,stdio:'inherit',windowsHide:true,timeout:60000});
    if(result.error)throw result.error;if(result.status!==0){process.exitCode=1;break;}
  }
}else{
  const {app,screen}=require('electron'),phase=process.argv.at(-2),directory=process.argv.at(-1);
  app.setPath('userData',path.join(directory,'profile-'+phase));app.on('window-all-closed',()=>{});
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function wait(check){for(let i=0;i<180;i++){if(await check())return;await pause(30);}throw Error('Timed out');}
  const ev=(session,code)=>session.window.webContents.executeJavaScript(code,true);
  const ready=session=>wait(()=>ev(session,'!!document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));
  const text=session=>ev(session,'document.querySelector("#composeEditor").memoEditor.getText()');
  const set=(session,value)=>ev(session,`document.querySelector('#composeEditor').memoEditor.setText(${JSON.stringify(value)})`);
  app.whenReady().then(async()=>{
    const {FileStore}=require('../desktop/file-store.cjs'),{ComposeWindow}=require('../desktop/compose-window.cjs');
    const store=new FileStore(path.join(directory,'data'));await store.init();
    const boundsFile=path.join(directory,'bounds.json');
    if(phase==='seed'){const area=screen.getPrimaryDisplay().workArea;fs.writeFileSync(boundsFile,JSON.stringify({x:area.x,y:area.y,width:420,height:600}));}
    if(phase==='seed')await store.composeDraft({content:'',html:'',images:[],longMode:true});
    const compose=new ComposeWindow({root,getStore:()=>store,boundsFile,getNewNoteCloseAfterPublish:()=>true});
    if(phase==='seed'){
      const received=compose.detachDraft({content:'展开窗口草稿',html:'<p>展开窗口草稿</p>',images:[]});
      await wait(()=>!!compose.window);await received;await ready(compose);
      assert.ok(!compose.window.webContents.getURL().includes('?draft='),'consumed token removed');
      const loaded=new Promise(resolve=>compose.window.webContents.once('did-finish-load',resolve));
      compose.window.webContents.send('dev-preview:reload');await loaded;await ready(compose);
      assert.equal(await text(compose),'展开窗口草稿');
      await ev(compose,'document.querySelector("#closeCompose").click()');await wait(()=>!compose.window);
      await compose.open();await ready(compose);
      await compose.window.loadFile(path.join(root,'dist/compose.html'),{query:{draft:'expired-transfer-token'}});await ready(compose);
      assert.equal(await text(compose),'展开窗口草稿','legacy stale URL recovers persisted draft');
      compose.window.close();await wait(()=>!compose.window);
      await store.composeDraft({content:'',html:'',images:[],longMode:true});
      console.log('PASS: detached draft survives preview reload and stale URL; close button and native close both work');
    }
    if(phase === 'seed') await compose.open(); else {compose.toggle();await wait(()=>!!compose.window);}
    await ready(compose);
    if(phase==='seed'){
      await pause(200);
      assert.equal(compose.longMode,false,'an empty draft must open in short-note mode');
      assert.equal(compose.window.getBounds().width,420);
      assert.equal(await ev(compose,'document.querySelector("#newCompose").title'),'新建');
      await set(compose,'第一篇未发布草稿');
      const original=compose.window.getBounds(),selection=await ev(compose,'document.querySelector("#composeEditor").memoEditor.getSelection()');
      await ev(compose,'document.querySelector("#newCompose").click()');await wait(()=>compose.sessions.size===2);
      const second=[...compose.sessions].find(s=>s!==compose);await ready(second);
      assert.equal(await text(second),'');assert.equal(await text(compose),'第一篇未发布草稿');
      assert.deepEqual(compose.window.getBounds(),original);assert.deepEqual(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getSelection()'),selection);
      const next=second.window.getBounds(),area=screen.getDisplayMatching(original).workArea;
      assert.equal(next.x,Math.min(original.x+original.width+12,area.x+area.width-next.width));
      await set(second,'第二篇独立草稿');
      await ev(second,'document.querySelector("#writingMode").click()');await wait(()=>second.longMode);
      assert.deepEqual(compose.window.getBounds(),original);
      await ev(second,'document.querySelector("#newCompose").click()');await wait(()=>compose.sessions.size===3);
      const third=[...compose.sessions].find(s=>s!==compose&&s!==second);await ready(third);assert.equal(await text(third),'');await set(third,'第三篇独立草稿');
      await wait(async()=>{const values=await Promise.all([...compose.sessions].map(s=>s.getStore().readComposeDraft()));return values.map(d=>d?.content).sort().join('|')===['第一篇未发布草稿','第二篇独立草稿','第三篇独立草稿'].sort().join('|');});
      assert.equal((await store.readState()).memos.length,0,'background recovery must not publish a note');
      console.log('PASS: plus opens independent blank windows beside their owner without changing existing content, selection or bounds');
      console.log('PASS: two short drafts and one unsaved long document remain isolated before simulated abnormal exit');
      app.exit(0);return;
    }
    await pause(700);
    assert.equal(compose.sessions.size,1,'tray quick capture must not reopen secondary drafts');
    assert.equal(await text(compose),'第一篇未发布草稿');
    compose.toggle();assert.equal(compose.window.isVisible(),false);compose.toggle();await pause(350);
    assert.equal(compose.sessions.size,1,'repeated tray toggle must not open historical windows');
    const {listWriting}=require('../desktop/writing-library.cjs');
    const recovered=await listWriting(store,'drafts','',60);
    assert.equal(recovered.rows.length,3,'all drafts remain explicitly recoverable');
    for(const row of recovered.rows.filter(row=>row.id)){
      const before=compose.sessions.size;await compose.openWritingDraft(row.id,null);
      assert.equal(compose.sessions.size,before+1,'only selected draft is opened');
    }
    assert.equal(compose.sessions.size,3);await Promise.all([...compose.sessions].map(ready));
    const sessions=[...compose.sessions],contents=await Promise.all(sessions.map(text));
    assert.deepEqual(contents.sort(),['第一篇未发布草稿','第二篇独立草稿','第三篇独立草稿'].sort());
    const second=sessions.find(s=>s.longMode);assert.ok(second,'long writing mode recovers with its draft');
    compose.close();await wait(()=>!compose.window);assert.ok(compose.hasOpenWindows(),'secondary windows still prevent shutdown/data-location changes');
    assert.equal(await compose.focusOpenWindow(),true);assert.equal(compose.window,null,'quit warning focuses an existing draft instead of creating a primary capture');
    await compose.open();await ready(compose);
    assert.ok(await ev(second,'!document.querySelector("#send").getClientRects().length'));
    await Promise.all([...compose.sessions].filter(s=>s!==second).map(s=>ev(s,'document.querySelector("#send").click()')));
    await ev(second,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
    await wait(async()=>(await store.readState()).memos.length===3);
    await wait(()=>[...compose.sessions].filter(session=>session.window).length===1&&!!second.window);
    await ready(second);
    assert.equal(await text(second),'第二篇独立草稿');
    await wait(()=>ev(second,'document.querySelector("#writingSaveStatus").dataset.state==="committed"'));
    second.window.close();
    await wait(()=>!compose.hasOpenWindows());
    const saved=(await store.readState()).memos;assert.equal(new Set(saved.map(m=>m.id)).size,3);
    assert.deepEqual(saved.map(m=>m.content).sort(),contents);
    await compose.open();await ready(compose);assert.equal(compose.sessions.size,1);assert.equal(await text(compose),'');
    compose.closeAll();console.log('PASS: tray only opens the primary draft; explicit recovery restores each secondary draft; concurrent publishing saves three distinct notes, retaining the long document until closed');
    console.log('Evidence: '+directory);app.exit(0);
  }).catch(error=>{console.error(error);app.exit(1);});
}
