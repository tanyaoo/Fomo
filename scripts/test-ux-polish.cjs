'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 for(const theme of ['light','dark']){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const result=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename,theme],{env,stdio:'inherit',windowsHide:true,timeout:90000});
  if(result.error)throw result.error;if(result.status!==0){process.exitCode=1;break;}
 }
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),theme=process.argv.at(-1);
 const directory=fs.mkdtempSync(path.join(root,'work/ux-polish-'));
 process.env.MEMOFLOW_DATA_DIR=directory;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';
 app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));
 const id=i=>'20261229090000-'+i.toString(16).padStart(16,'0'),now=Date.parse('2026-12-29T09:00:00Z');
 const make=(i,form,content,html)=>({id:id(i),form,content,html,images:[],created:new Date(now-i*86400000).toISOString(),updated:new Date(now).toISOString()});
 const initial=Core.upgrade({theme,memos:[make(1,'note','短记录 #测试','<p>短记录 #测试</p>'),make(2,'note','多段内容\n另一个段落。','<p>多段内容</p><p>另一个段落。</p>'),make(3,'note','第三条记录','<p>第三条记录</p>'),make(4,'document','测试文稿\n正文摘要需要清晰。','<h1>测试文稿</h1><p>正文摘要需要清晰。</p>')]});
 const stateFile=path.join(directory,'data/state.json');fs.writeFileSync(stateFile,JSON.stringify(initial));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
 async function wait(check){for(let i=0;i<220;i++){if(await check())return;await pause(30);}throw Error('UX polish timed out: '+theme);}
 const metrics=(w,s)=>ev(w,`(()=>{const el=document.querySelector(${JSON.stringify(s)}),r=el.getBoundingClientRect(),c=getComputedStyle(el);return {x:r.x,y:r.y,w:r.width,h:r.height,color:c.color,font:c.fontSize,outline:c.outlineStyle,transition:c.transitionDuration,before:getComputedStyle(el,'::before').content};})()`);
 const contrast=(a,b)=>{const lin=n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;};const lum=s=>s.match(/[\d.]+/g).slice(0,3).map(Number).map(lin).reduce((x,v,i)=>x+v*[.2126,.7152,.0722][i],0);const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
 async function reduced(w,s){
  w.webContents.debugger.attach('1.3');
  try{
   await w.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await pause(80);
   assert.equal(await ev(w,'matchMedia("(prefers-reduced-motion:reduce)").matches'),true);
   assert.ok((await metrics(w,s)).transition.split(',').every(x=>parseFloat(x)===0),'reduced motion must remove interaction transitions');
  }finally{await w.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[]});w.webContents.debugger.detach();}
 }
 async function shot(w,n){fs.writeFileSync(path.join(directory,n+'.png'),(await w.webContents.capturePage()).toPNG());}
 app.whenReady().then(async()=>{
  let main;await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});
  await wait(()=>ev(main,'document.querySelectorAll("article.memo").length===3'));
  main.setContentSize(1050,850);await pause(150);
  const grid=await metrics(main,'.topbar'),short=await metrics(main,`article[data-id="${id(1)}"]`),multi=await metrics(main,`article[data-id="${id(2)}"]`);
  assert.ok(short.h>=65&&short.h<90&&multi.h>short.h+12,JSON.stringify({short,multi}));
  assert.equal(await ev(main,'document.querySelector("#memoCount").parentElement.querySelector("dt").textContent'),'记录');assert.equal(await ev(main,'document.querySelector("#memoCount").textContent'),'4');
  const toolSizes=await Promise.all(['#insertTag svg','#addImage svg','#linkMemo svg'].map(s=>metrics(main,s)));
  await shot(main,'notes');
  await ev(main,'document.querySelector("[data-writing=docs]").click()');await wait(()=>ev(main,'document.querySelectorAll(".docline").length===1'));
  const docs=await metrics(main,'.topbar');assert.ok(Math.abs(grid.x-docs.x)<1&&Math.abs(grid.w-docs.w)<1,JSON.stringify({grid,docs}));
  const bg=await ev(main,'getComputedStyle(document.body).backgroundColor');assert.ok(contrast((await metrics(main,'.doc-open small')).color,bg)>=4.5,'summary contrast');
  main.focus();await wait(()=>ev(main,'document.hasFocus()'));await ev(main,'document.querySelector(".doc-open").focus()');
  main.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'});main.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'});await pause(120);
  const focused=await ev(main,'({id:document.activeElement.className,visible:document.activeElement.matches(":focus-visible"),outline:getComputedStyle(document.activeElement).outlineStyle})');
  assert.ok(focused.visible&&focused.outline==='solid',JSON.stringify(focused));await reduced(main,'.doc-open');
  await shot(main,'documents');
  for(const zoom of [1.25,1.5]){main.webContents.setZoomFactor(zoom);await pause(200);assert.ok(await ev(main,'document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector(".doc-open time").getBoundingClientRect().right<=innerWidth+1'));}
  main.webContents.setZoomFactor(1);await pause(120);
  await ev(main,'document.querySelector("#workspaceSettings").click()');await wait(()=>ev(main,'!!document.querySelector("dialog[open]")'));
  const caption=await metrics(main,'.settings-caption');const settingsBg=await ev(main,'getComputedStyle(document.querySelector("#dialog")).backgroundColor');assert.ok(contrast(caption.color,settingsBg)>=4.5,JSON.stringify({caption,settingsBg,bg}));await reduced(main,'#themeInput');
  await ev(main,'document.querySelector("dialog[open]").close()');
  await ev(main,`memoDesktop.openNote('${id(4)}')`);let note;await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});
  await wait(()=>ev(note,'!!document.querySelector("#noteEditor")?.memoEditor'));
  await ev(note,'if(!document.body.classList.contains("long-writing"))document.querySelector("#noteWritingMode").click();if(!document.body.classList.contains("note-editing"))document.querySelector("#editNoteHere")?.click()');
  await wait(()=>ev(note,'document.body.classList.contains("note-editing")&&document.body.classList.contains("long-writing")'));
  note.setContentSize(1040,850);await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd();document.querySelector("#noteEditor").memoEditor.insertText(" 真实保存验证")');
  await wait(()=>ev(note,'document.querySelector("#noteSaveStatus").dataset.state==="unsaved"'));
  const status=await metrics(note,'#noteSaveStatus');assert.ok(status.h>=24&&status.font==='12px'&&status.before.includes('●'));
  assert.match(await ev(note,'document.querySelector("#noteSaveStatus").getAttribute("aria-label")'),/Ctrl\+S/i);
  const nbg=await ev(note,'getComputedStyle(document.body).backgroundColor');assert.ok(contrast(status.color,nbg)>=4.5,'unsaved status contrast '+JSON.stringify({theme,status,nbg,body:await ev(note,'document.body.className')}));await reduced(note,'#noteSaveStatus');
  await shot(note,'unsaved');
  note.setContentSize(430,700);
  for(const zoom of [1,1.25,1.5]){
   note.webContents.setZoomFactor(zoom);await pause(200);
   const size=await metrics(note,'#noteSaveStatus'),view=await ev(note,'({w:innerWidth,scroll:document.documentElement.scrollWidth})');
   assert.ok(size.w>=24&&size.h>=24&&size.before.includes('●')&&size.x+size.w<=view.w+1&&view.scroll<=view.w+1,JSON.stringify({size,view,zoom}));
  }
  await shot(note,'unsaved-narrow');
  note.webContents.setZoomFactor(1);note.setContentSize(1040,850);await pause(100);
  // The indicator is actionable only when unsaved; the canonical document is still manually saved.
  await ev(note,'document.querySelector("#noteSaveStatus").click()');await wait(()=>ev(note,'document.querySelector("#noteSaveStatus").dataset.state==="committed"'));
  assert.ok(JSON.parse(fs.readFileSync(stateFile)).memos.find(m=>m.id===id(4)).content.includes('真实保存验证'));
  assert.ok((await metrics(note,'#noteSaveStatus')).before.includes('✓'));
  await shot(note,'committed');
  await ev(note,'MemoEditor.setWritingSaveStatus(document.querySelector("#noteSaveStatus"),"saveError",{action:"点击重试"})');
  const error=await metrics(note,'#noteSaveStatus');assert.ok(error.before.includes('!')&&contrast(error.color,nbg)>=4.5);
  await ev(main,'memoDesktop.newDocument()');let compose;await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes("compose.html"));return compose;});
  await wait(()=>ev(compose,'!!document.querySelector("#composeEditor")?.memoEditor'));
  await ev(compose,'if(document.body.classList.contains("long-writing"))document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'!document.body.classList.contains("long-writing")'));
  const quick=await Promise.all(['#tagCompose svg','#imageCompose svg','#linkCompose svg'].map(s=>metrics(compose,s)));
  assert.deepEqual(quick.map(x=>[x.w,x.h]),toolSizes.map(x=>[x.w,x.h]),'main and tray glyph geometry must match');
  await shot(compose,'quick-capture');
  console.log('PASS: '+theme+' compact notes, matched grid + readable metadata, keyboard focus, reduced motion, 125/150% zoom, unsaved/save/retry cues and matching tray icons; '+directory);app.exit(0);
 }).catch(e=>{console.error(e);console.log('Evidence: '+directory);app.exit(1);});
 require('../desktop/main.cjs');
}