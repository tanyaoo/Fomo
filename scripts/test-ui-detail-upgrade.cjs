'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:90000});
 if(child.error)throw child.error;process.exitCode=child.status??1;
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
 const dir=fs.mkdtempSync(path.join(root,'work/detail-polish-')),data=path.join(dir,'data');
 process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.FOMO_ISOLATED_TEST='1';
 app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(data);
 const doc='20261230090000-0000000000000001',note='20261230090000-0000000000000002',now=new Date().toISOString();
 const initial=Core.upgrade({theme:'light',memos:[{id:doc,form:'document',content:'排版测试\n原有文稿',html:'<h1>排版测试</h1><p>原有文稿</p>',created:now,updated:now,images:[]},{id:note,form:'note',content:'原有笔记 #测试',html:'<p>原有笔记 #测试</p>',created:now,updated:now,images:[]}]});
 fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(initial));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
 async function wait(check,label){for(let i=0;i<300;i++){if(await check())return;await pause(25);}throw Error('timeout: '+label)}
 async function host(page){let w;await wait(()=>w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().endsWith('/'+page+'.html')),page);return w;}
 const click=(w,s)=>ev(w,'document.querySelector('+JSON.stringify(s)+').click();true');
 const capture=async(w,n)=>{await pause(140);fs.writeFileSync(path.join(dir,n+'.png'),(await w.webContents.capturePage()).toPNG());};
 app.whenReady().then(async()=>{
  const main=await host('index');main.setContentSize(1120,820);
  await wait(()=>ev(main,'!!document.querySelector("article.memo")'),'notes');
  let writes=[],refreshes=0;
  const original=FileStore.prototype.setTheme,refresh=FileStore.prototype.refreshMarkdown;
  FileStore.prototype.setTheme=async function(theme){writes.push(theme);await pause(250);return original.call(this,theme)};
  FileStore.prototype.refreshMarkdown=function(...args){refreshes++;return refresh.apply(this,args)};
  try{
   const first=await ev(main,'(()=>{const start=performance.now();document.querySelector("#sidebarTheme").click();return {dark:document.body.classList.contains("dark"),ms:performance.now()-start}})()');
   assert.ok(first.dark,'theme responds before slow write');
   await pause(40);
   const second=await ev(main,'document.querySelector("#sidebarTheme").click();document.body.classList.contains("dark")');
   assert.equal(second,false,'second click is not lost');
   await wait(()=>writes.length===2,'coalesced last theme');await wait(async()=>JSON.parse(fs.readFileSync(path.join(data,'state.json'),'utf8')).theme==='light','last theme persisted');
   assert.equal(refreshes,0,'theme does not rebuild derived Markdown');
   assert.deepEqual(writes,['dark','light']);
   assert.equal(await ev(main,'document.body.classList.contains("dark")'),false);
   console.log('PASS: immediate theme UI, last click wins, no Markdown refresh; first click JS '+first.ms+'ms');
  }finally{FileStore.prototype.setTheme=original;FileStore.prototype.refreshMarkdown=refresh;}
  // Set a non-default writing appearance, then check all entry points inherit it.
  await ev(main,'memoDesktop.openNote("'+doc+'")');const w=await host('note');w.setContentSize(960,760);
  await wait(()=>ev(w,'document.body.classList.contains("long-writing")&&!!document.querySelector("#noteEditor")?.memoEditor'),'writing ready');
  await click(w,'[data-writing-action=readingSettings]');await wait(()=>ev(w,'!!document.querySelector(".writing-reading-settings[open]")'),'reading settings');
  await ev(w,'(()=>{for(const [name,value] of [["font","20"],["line","2"],["letter","0.7"],["paragraph","1"]]){const e=document.querySelector(".writing-reading-settings [name="+name+"]");e.value=value;e.dispatchEvent(new Event("input"));}const family=document.querySelector(".writing-reading-settings [name=family]");family.value="system";family.dispatchEvent(new Event("change"));const a=document.querySelector("[data-inherit=light]");a.click();const color=document.querySelector(".writing-reading-settings [name=light]");color.value="#1c2520";color.dispatchEvent(new Event("input"));return true;})()');
  await capture(w,'reading-settings');
  await ev(w,'document.querySelector(".writing-reading-settings").close();true');
  await wait(()=>ev(w,'getComputedStyle(document.querySelector("#noteEditor")).fontSize==="20px"&&getComputedStyle(document.querySelector("#noteEditor")).lineHeight==="40px"&&getComputedStyle(document.querySelector("#noteEditor")).letterSpacing==="0.7px"'),'writing display');
  await wait(()=>fs.existsSync(path.join(dir,'writing-display.json')),'shared preference saved');const pref=JSON.parse(fs.readFileSync(path.join(dir,'writing-display.json'),'utf8'));assert.equal(pref.font,20);assert.equal(pref.letter,.7);assert.equal(pref.light,'#1c2520');
  assert.equal(await ev(w,'getComputedStyle(document.querySelector("#noteEditor")).color'),'rgb(28, 37, 32)');
  await ev(main,'memoDesktop.newDocument()');const c=await host('compose');
  await wait(()=>ev(c,'document.body.classList.contains("long-writing")&&getComputedStyle(document.querySelector("#composeEditor")).fontSize==="20px"&&getComputedStyle(document.querySelector("#composeEditor")).letterSpacing==="0.7px"'),'cross-origin compose prefs').catch(async error=>{console.log('compose state',await ev(c,'({body:document.body.className,origin:location.origin,local:localStorage.getItem("fomo-reading-settings"),var:document.body.style.getPropertyValue("--writing-font-size"),letter:document.body.style.getPropertyValue("--writing-letter-spacing"),font:getComputedStyle(document.querySelector("#composeEditor")).fontSize,computedLetter:getComputedStyle(document.querySelector("#composeEditor")).letterSpacing,bridge:typeof window.memoCompose.writingDisplay})'));throw error;});
  await capture(c,'new-long');
  await click(c,'#writingMode');await wait(()=>ev(c,'!document.body.classList.contains("long-writing")'),'short mode');
  assert.equal(await ev(c,'getComputedStyle(document.querySelector("#composeEditor")).fontSize'),'14px','short capture isolated');
  assert.equal(await ev(main,'getComputedStyle(document.querySelector("#editor")).fontSize'),'14px','main notes isolated');
  await ev(main,'memoDesktop.openNote("'+note+'")');let short;await wait(()=>short=BrowserWindow.getAllWindows().find(x=>x!==w&&x.webContents.getURL().endsWith('/note.html')),'short note window');await wait(()=>ev(short,'document.querySelector("#noteContent,#noteEditor")&&!!document.querySelector("#noteEditor")?.memoEditor&&!document.body.classList.contains("long-writing")'),'short note ready');const shortStyle=await ev(short,'(()=>{const e=[...document.querySelectorAll("#noteContent,#noteEditor")].find(x=>x.getClientRects().length);const s=getComputedStyle(e);return {font:s.fontSize,line:parseFloat(s.lineHeight)}})()');assert.equal(shortStyle.font,'14px');assert.ok(shortStyle.line>=24&&shortStyle.line<=26,'short note line height must not inherit long form: '+JSON.stringify(shortStyle));
  assert.equal(JSON.parse(fs.readFileSync(path.join(data,'state.json'),'utf8')).memos.find(m=>m.id===doc).content,'排版测试\n原有文稿','display prefs do not modify document');
  console.log('PASS: shared writing preferences, independent font/letter/line/color, no document modifications');
  await ev(main,'document.querySelector("[data-manage-tag]").click();true');await click(main,'[data-tag-command=edit]');await wait(()=>ev(main,'document.querySelector("#tagEditFloating").matches(":popover-open")'),'tag edit');
  const tagColor=await ev(main,'getComputedStyle(document.querySelector(".tag-edit-save")).backgroundColor');assert.equal(tagColor,'rgb(114, 185, 142)');await capture(main,'tag-edit');
  await ev(main,'document.querySelector("#tagEditFloating").hidePopover();true');
  console.log('PASS: brand primary button and writing display screenshots: '+dir);
  app.exit(0);
 }).catch(e=>{console.error(e);console.log('Evidence: '+dir);app.exit(1)});
 require('../desktop/main.cjs');
}
