'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const electron = require('electron');
const root = path.resolve(__dirname, '..');
if (typeof electron === 'string') {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = require('node:child_process').spawn(electron, ['--no-sandbox','--disable-gpu',__filename,'--fomo-dev-preview'], {env,stdio:'inherit'});
  const timeout = setTimeout(() => child.kill(), 60000);
  child.on('exit',code=>{clearTimeout(timeout);process.exitCode=code??1;});
} else {
  const {app,BrowserWindow,dialog}=electron;
  const {FileStore}=require('../desktop/file-store.cjs');
  fs.mkdirSync(path.join(root,'work'),{recursive:true});
  const profile=fs.mkdtempSync(path.join(root,'work','manual-writing-'));
  process.env.MEMOFLOW_DATA_DIR=profile;
  process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';
  process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';
  app.setAppPath(root);
  const store=new FileStore(path.join(profile,'data'));
  const file=path.join(profile,'sample.md');
  const other=path.join(profile,'other.md');
  let selected=file;
  fs.writeFileSync(file,'# Local original\n');
  fs.writeFileSync(other,'# Other file\n');
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[selected]});
  const ev=(win,code)=>win.webContents.executeJavaScript(code,true);
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function wait(check,label){
    for(let i=0;i<240;i++){if(await check())return;await pause(40);}
    throw Error('Timed out: '+label);
  }
  async function find(page){
    let win;
    await wait(()=>win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/'+page+'.html')),page);
    return win;
  }
  const click=(win,selector)=>ev(win,`document.querySelector(${JSON.stringify(selector)}).click()`);
  const pending=win=>ev(win,"!!document.querySelector('.writing-unsaved-confirm[open]')");
  const option=(win,value)=>click(win,`.writing-unsaved-confirm [value="${value}"]`);
  const edit=(win,selector,text)=>ev(win,`document.querySelector(${JSON.stringify(selector)}).memoEditor.setText(${JSON.stringify(text)})`);
  async function key(win,keyCode){
    win.focus();
    for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode,modifiers:['control']});
  }
  app.whenReady().then(async()=>{
    const main=await find('index');
    await wait(()=>ev(main,"!!document.querySelector('[data-writing=docs]')"),'library ready');
    await click(main,'[data-writing=docs]');
    assert.equal(await ev(main,"!!document.querySelector('[data-writing=\"tab:drafts\"]')"),false);
    await click(main,'[data-writing=new]');
    const empty=await find('compose');
    await wait(()=>ev(empty,"document.body.classList.contains('long-writing')"),'blank long window');
    await click(empty,'#closeCompose');
    await wait(()=>empty.isDestroyed(),'blank closes directly');
    await click(main,'[data-writing=new]');
    const compose=await find('compose');
    await wait(()=>ev(compose,"document.body.classList.contains('long-writing')"),'long composer');
    await edit(compose,'#composeEditor','Manual save sample');
    await pause(1600);
    assert.equal((await store.readState()).memos.length,0);
    await click(compose,'#closeCompose');
    await wait(()=>pending(compose),'unsaved close prompt');
    await pause(180);
    assert.equal(await ev(compose,"document.querySelector('.writing-unsaved-confirm').getBoundingClientRect().width>0"),true);
    fs.writeFileSync(path.join(profile,'unsaved-confirmation.png'),(await compose.webContents.capturePage()).toPNG());
    await option(compose,'cancel');
    await wait(async()=>!await pending(compose),'cancel leaves editor open');
    await key(compose,'S');
    await wait(async()=>(await store.readState()).memos[0]?.content==='Manual save sample','Ctrl+S saves');
    await wait(()=>ev(compose,"document.querySelector('#writingSaveStatus').dataset.state==='committed'"),'save completion');
    const saved=(await store.readState()).memos[0];
    await edit(compose,'#composeEditor','Changes to discard');
    await click(compose,'#closeCompose');
    await wait(()=>pending(compose),'discard prompt');
    await option(compose,'discard');
    try{await wait(()=>compose.isDestroyed(),'discard closes');}catch(e){if(!compose.isDestroyed())console.log('discard state',await ev(compose,'JSON.stringify({status:document.querySelector("#status").textContent,save:document.querySelector("#writingSaveStatus").dataset.state,dialog:!!document.querySelector(".writing-unsaved-confirm[open]"),editor:document.querySelector("#composeEditor").memoEditor.getText()})'));throw e;}
    assert.equal((await store.readState()).memos[0].content,saved.content);
    await ev(main,`memoDesktop.openNote(${JSON.stringify(saved.id)})`);
    const note=await find('note');
    await wait(()=>ev(note,"document.body.classList.contains('long-writing')"),'saved note opened');
    await edit(note,'#noteEditor','Unsaved note before switching');
    await key(note,'O');
    await wait(()=>pending(note),'note to Markdown prompt');
    await option(note,'cancel');
    await wait(()=>ev(note,"!document.querySelector('.writing-unsaved-confirm')&&document.querySelector('#noteEditor').getAttribute('contenteditable')==='true'"),'cancel switch');
    assert.equal(await ev(note,"document.body.classList.contains('local-active')"),false);
    await key(note,'O');
    await wait(()=>pending(note),'second note to Markdown prompt');
    await option(note,'discard');
    await wait(()=>ev(note,"document.body.classList.contains('local-active')"),'sample Markdown opened');
    assert.equal((await store.readState()).memos[0].content,saved.content);
    await edit(note,'#noteEditor','Local edit');
    await pause(1600);
    assert.equal(fs.readFileSync(file,'utf8'),'# Local original\n');
    selected=other;
    await key(note,'O');
    await wait(()=>pending(note),'local switch prompt');
    await option(note,'save');
    await wait(()=>ev(note,"document.querySelector('#noteEditor').textContent.includes('Other file')"),'local save switches').catch(async error=>{console.error(await ev(note,"({title:document.title,status:document.querySelector('#fileSaveStatus').textContent,message:document.querySelector('#noteWindowStatus').textContent,dialog:document.querySelector('dialog[open]')?.className})"));throw error;});
    assert.match(fs.readFileSync(file,'utf8'),/Local edit/);
    assert.equal(fs.readFileSync(other,'utf8'),'# Other file\n');
    console.log('PASS: isolated manual save, blank close, cancel/discard, Markdown save on leave',profile);
    app.exit(0);
  }).catch(error=>{console.error(error);app.exit(1);});
  require('../desktop/main.cjs');
}
