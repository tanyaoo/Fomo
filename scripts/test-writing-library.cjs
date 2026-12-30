'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const args=process.env.FOMO_LIBRARY_VISIBLE==='1'?['--no-sandbox','--disable-gpu',__filename,'--fomo-dev-preview']:['--headless','--no-sandbox','--disable-gpu',__filename];
  const child=require('node:child_process').spawn(electron,args,{env,stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
  const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
  const directory=fs.mkdtempSync(path.join(root,'work/writing-library-')),id='20261214080000-0000000000000001';
  process.env.MEMOFLOW_DATA_DIR=directory;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';app.setAppPath(root);
  fs.mkdirSync(path.join(directory,'data'));
  const notes=Array.from({length:68},(_,i)=>({form:'document',id:i?'20261214070000-'+i.toString(16).padStart(16,'0'):id,content:i?'额外文稿'+i:'当前文稿',html:i?'<p>额外文稿'+i+'</p>':'<h1>当前文稿</h1>'+Array.from({length:160},(_,n)=>'<p>阅读位置 '+n+'，持续写作的正文。</p>').join(''),images:[],starred:i<2,created:'2026-12-14T00:00:00Z',updated:i?'2026-12-13T00:00:00Z':'2026-12-14T00:00:00Z'}));
  fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:notes})));
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),ev=(win,code)=>win.webContents.executeJavaScript(code,true);
  async function wait(check){for(let i=0;i<240;i++){if(await check())return;await pause(30);}throw Error('Writing library timeout');}
  app.whenReady().then(async()=>{
    let main;await wait(()=>main=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().includes('/index.html')));
    await wait(()=>ev(main,'!!window.memoDesktop'));await ev(main,`memoDesktop.openNote('${id}')`);
    let note;await wait(()=>note=BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().endsWith('/note.html')));
    await wait(()=>ev(note,'document.querySelector("#noteContent h1")'));
    await wait(()=>ev(note,'document.body.classList.contains("long-writing")'));
    await ev(note,'document.querySelector(".writing-outline-toggle").click();document.querySelector(".writing-sidebar-tabs [data-tab=library]").click()');
    await wait(()=>ev(note,'document.querySelectorAll(".writing-library-rows button").length===60'));
    assert.ok(await ev(note,'document.querySelector(".writing-library-rows [aria-current=page]").textContent.includes("当前文稿")'));
    await ev(note,'document.querySelector(".writing-library-action").click()');
    await wait(()=>ev(note,'document.querySelectorAll(".writing-library-rows button").length===68'));
    note.show();note.focus();await pause(100);
    await ev(note,'document.querySelector(".writing-library-rows button").focus();document.querySelector(".writing-library-rows").dispatchEvent(new KeyboardEvent("keydown",{key:"End",bubbles:true,cancelable:true}))');
    await wait(()=>ev(note,'document.activeElement===document.querySelector(".writing-library-rows").lastElementChild'));
    await ev(note,'document.querySelector(".writing-library input").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowDown",bubbles:true,cancelable:true}))');
    await wait(()=>ev(note,'document.activeElement===document.querySelector(".writing-library-rows").firstElementChild'));

    if(process.env.FOMO_LIBRARY_VISIBLE==='1'){
      const themeStore=new FileStore(path.join(directory,'data'));
      for(const width of [460,1080])for(const dark of [false,true]){
        const state=await themeStore.readState();await themeStore.save(state,{...state,theme:dark?'dark':'light'});
        note.setContentSize(width,800);note.show();note.focus();await pause(160);
        await ev(note,`document.body.classList.toggle('dark',${dark});var prefs=MemoCore.displayPreferences({});document.body.style.setProperty('--memo-font-color',${dark}?prefs.fontColorDark:prefs.fontColorLight)`);
        await pause(120);
        assert.ok(await ev(note,'document.documentElement.scrollWidth<=innerWidth'));
        fs.writeFileSync(path.join(directory,'library-'+width+'-'+dark+'.png'),(await note.webContents.capturePage()).toPNG());
      }
    }

    const rowsBeforeIme=await ev(note,'document.querySelector(".writing-library-rows").textContent');await ev(note,`(()=>{const q=document.querySelector('.writing-library input');q.focus();q.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));q.value='ewwg';q.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,inputType:'insertCompositionText'}));q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:229,bubbles:true,cancelable:true}));})()`);await pause(250);assert.equal(await ev(note,'document.querySelector(".writing-library-rows").textContent'),rowsBeforeIme,'document search does not filter uncommitted IME text');await ev(note,`(()=>{const q=document.querySelector('.writing-library input');q.value='额外文稿67';q.dispatchEvent(new CompositionEvent('compositionend',{data:'额外文稿67',bubbles:true}));})()`);
    await wait(()=>ev(note,'document.querySelectorAll(".writing-library-rows button").length===1'));
    assert.ok(await ev(note,'document.querySelector(".writing-library-rows").textContent.includes("额外文稿67")'));
    const reloaded=new Promise(resolve=>note.webContents.once('did-finish-load',resolve));note.webContents.reload();await reloaded;
    await wait(()=>ev(note,'!!document.querySelector("#noteContent h1")'));
    await wait(()=>ev(note,'document.body.classList.contains("long-writing")'));
    await ev(note,'document.querySelector(".writing-outline-toggle").click();document.querySelector(".writing-sidebar-tabs [data-tab=library]").click()');
    assert.equal(await ev(note,'document.querySelector(".writing-library input").value'),'额外文稿67');
    await wait(()=>ev(note,'document.querySelectorAll(".writing-library-rows button").length===1'));
    const readState=FileStore.prototype.readState;
    FileStore.prototype.readState=async function(){throw Error('读取失败测试');};
    await ev(note,'document.querySelector(".writing-library-filters button").click()');
    await wait(()=>ev(note,'document.querySelector(".writing-library [role=status]").textContent.includes("读取失败测试")'));
    assert.equal(await ev(note,'document.querySelectorAll(".writing-library-rows button").length'),1);
    FileStore.prototype.readState=readState;
    await ev(note,'document.querySelector(".writing-library-action:last-of-type").click()');
    await wait(()=>ev(note,'document.querySelector(".writing-library [role=status]").textContent===""'));
    await ev(note,'document.querySelector(".writing-library input").value="";document.querySelector(".writing-library-filters button:last-child").click()');
    await wait(()=>ev(note,'document.body.classList.contains("note-editing")&&document.querySelectorAll(".writing-library-rows button").length===2'));
    const writeDraft=FileStore.prototype.writeNoteDraft;
    FileStore.prototype.writeNoteDraft=async function(){throw Error('草稿写入失败测试');};
    await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText("保留的未提交文字");document.querySelectorAll(".writing-library-rows button")[1].click()');
    await wait(()=>ev(note,'!!document.querySelector(".writing-unsaved-confirm[open]")'));
    await ev(note,'document.querySelector(".writing-unsaved-confirm [value=save]").click()');
    await wait(()=>ev(note,'document.querySelector("#noteWindowStatus").textContent.includes("草稿写入失败测试")'));
    assert.equal(BrowserWindow.getAllWindows().filter(win=>win.webContents.getURL().endsWith('/note.html')).length,1);
    FileStore.prototype.writeNoteDraft=writeDraft;
    note.setContentSize(460,800);
    await ev(note,'document.querySelectorAll(".writing-library-rows button")[1].click()');
    await wait(()=>ev(note,'!!document.querySelector(".writing-unsaved-confirm[open]")'));
    await ev(note,'document.querySelector(".writing-unsaved-confirm [value=save]").click()');
    await wait(()=>ev(note,'document.querySelector("#noteContent").textContent.includes("额外文稿1")'));
    await wait(()=>ev(note,'document.querySelector(".writing-outline").hidden'));
    assert.equal(BrowserWindow.getAllWindows().filter(win=>win.webContents.getURL().endsWith('/note.html')).length,1);
    const store=new FileStore(path.join(directory,'data'));
    assert.equal(await store.readNoteDraft(id),null);
    assert.equal((await store.readState()).memos.find(memo=>memo.id===id).content.includes('保留的未提交文字'),true);
    await ev(note,`window.memoNote.openWriting('note','${id}')`);
    await wait(()=>ev(note,'document.body.classList.contains("note-editing")&&document.querySelector("#noteEditor").textContent.includes("保留的未提交文字")'));
    await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText("继续输入验证");');
    assert.ok(await ev(note,'document.querySelector("#noteEditor").textContent.includes("继续输入验证")'));
    await ev(note,'document.querySelector("#cancelNote").click();document.querySelector(".writing-discard-dialog [data-confirm-discard]")?.click()');await wait(()=>ev(note,'!document.body.classList.contains("note-editing")&&!document.querySelector("#saveNote").disabled'));
    await ev(note,'document.querySelector(".note-window-content").scrollTop=1500');await pause(250);
    const position=await ev(note,`JSON.parse(localStorage.getItem('fomo-writing-views'))['${id}']`);
    await ev(note,'window.memoNote.close()');await wait(()=>note.isDestroyed());
    await ev(main,`memoDesktop.openNote('${id}')`);
    // Identify the reopened current article without relying on window creation order.
    await wait(async()=>{for(const win of BrowserWindow.getAllWindows().filter(win=>win.webContents.getURL().endsWith('/note.html'))){if(await ev(win,'!!document.querySelector("#noteContent h1")')){note=win;return true;}}return false;});
    await wait(()=>ev(note,'document.body.classList.contains("long-writing")&&document.querySelector(".note-window-content").scrollTop>0'));
    // Reopening enters the editable document, which can lay out blocks differently.
    const reopened=await ev(note,`(()=>{
      const top=document.querySelector('.note-window-content').getBoundingClientRect().top;
      const root=document.body.classList.contains('note-editing')
        ? (document.querySelector('#noteEditor .ProseMirror')||document.querySelector('#noteEditor'))
        : document.querySelector('#noteContent');
      const blocks=[...root.children]
        .map(block=>block.getBoundingClientRect()).filter(bounds=>bounds.height>0);
      const index=blocks.findIndex(bounds=>bounds.bottom>top+1);
      const bounds=blocks[index];
      return {index,offset:bounds?(top-bounds.top)/bounds.height:0};
    })()`);
    assert.equal(reopened.index,position.index,'reopen keeps the same paragraph at the viewport edge');
    assert.ok(Math.abs(reopened.offset-position.offset)<0.1,JSON.stringify({position,reopened}));
    console.log('PASS: library pagination, current marker, remembered search, retry, draft protection before opening and reading position after reopen');
    console.log('Evidence: '+directory);app.exit(0);
  }).catch(error=>{console.error(error);app.exit(1);});
  require('../desktop/main.cjs');
}
