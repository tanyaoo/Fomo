'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const args=['--no-sandbox','--disable-gpu',__filename];
  if(env.FOMO_FORMS_VISIBLE==='1')args.push('--fomo-dev-preview');else args.unshift('--headless');
  const child=require('node:child_process').spawn(electron,args,{env,stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,dialog}=electron,Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
 fs.mkdirSync(path.join(root,'work'),{recursive:true});
 const directory=fs.mkdtempSync(path.join(root,'work/writing-forms-')),data=path.join(directory,'data');
 process.env.MEMOFLOW_DATA_DIR=directory;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';
 app.setAppPath(root);app.setPath('userData',path.join(directory,'profile'));fs.mkdirSync(data);
 const ids=[1,2,3,4].map(i=>'20261214080000-000000000000000'+i);
 const [short,doc,legacy,inline]=ids;
 const initial=Core.upgrade({memos:ids.map((id,i)=>({
   id,created:'2026-12-14T00:00:00Z',updated:'2026-12-14T00:00:00Z',images:[],starred:i<2,
   ...[{form:'note',content:'晨间随想 #写作',references:[doc],pinned:true},{form:'document',content:'写作时的节奏\n第一段 #写作',html:'<h1>写作时的节奏</h1><p>第一段 #写作</p>'},
   {content:'旧笔记\n整理前',html:'<h1>旧笔记</h1><p>整理前</p>'},{content:'临时记录'}][i]
 }))});
 fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(initial));
 const store=new FileStore(data),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const state=()=>store.readState(),memo=async id=>(await state()).memos.find(m=>m.id===id);
 const ev=(w,code)=>w.webContents.executeJavaScript(code,true);
 const click=(w,s)=>ev(w,'(()=>{const el=document.querySelector('+JSON.stringify(s)+');if(!el)throw Error("Missing control: "+'+JSON.stringify(s)+');el.click()})()');
 const wait=async(fn,label)=>{for(let i=0;i<180;i++){if(await fn())return;await pause(45);}throw Error('timeout '+(label||fn.toString()));};
 const until=(w,code)=>wait(()=>ev(w,code),code);
 const win=async page=>{let found;await wait(()=>found=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/'+page+'.html')),page);return found;};
 const shot=async(w,name)=>{
  for(let attempt=0;attempt<3;attempt++){
   await pause(250);
   try{fs.writeFileSync(path.join(directory,name+'.png'),(await w.webContents.capturePage()).toPNG());return;}
   catch(error){if(attempt===2||w.isDestroyed())throw error;}
  }
 };
 const writing=(w,a)=>click(w,'[data-writing="'+a+'"]');
 const menuRowsAligned=`(()=>{
  const menu=document.querySelector('#writingActions');
  return menu?.matches(':popover-open')&&[...menu.querySelectorAll('button')].every(button=>{
   const style=getComputedStyle(button),icon=button.querySelector('svg').getBoundingClientRect();
   const text=document.createRange();text.selectNode(button.lastChild);const rect=text.getBoundingClientRect();
   return style.display==='flex'&&rect.left>=icon.right+7&&Math.abs((icon.top+icon.bottom)-(rect.top+rect.bottom))<=4;
  });
 })()`;
 const edit='document.body.matches(".long-writing.note-editing")';
 console.log(directory);
 app.on('web-contents-created',(_,wc)=>wc.on('console-message',details=>{if(details.level==='error')console.error(details.message,details.lineNumber);}));
 app.whenReady().then(async()=>{
  const main=await win('index');await until(main,'!!document.querySelector("[data-writing=short]")');
  await pause(1000);main.setSize(1050,850);
  await store.composeDraft({content:'原有托盘草稿',html:'<p>原有托盘草稿</p>',images:[]});
  await writing(main,'short');await until(main,'document.querySelectorAll("#memos>.memo").length===3');await shot(main,'short');
  await click(main,'#tags [data-tag="写作"]');await until(main,'document.querySelectorAll("#memos>.memo").length===2');
  main.setContentSize(993,850);await until(main,'innerWidth===993');await pause(100);
  const contentScopeLayout=await ev(main,'(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),editor=r("#composer"),bar=r("#scopebar"),list=r("#memos");return {below:bar.top>=editor.bottom-1,before:bar.bottom<=list.top+1,aligned:Math.abs(bar.left-editor.left)<1,visible:bar.height>0,controls:[...document.querySelectorAll("#scopebar button")].map(b=>b.dataset.writing)}})()');
  assert.deepEqual(contentScopeLayout,{below:true,before:true,aligned:true,visible:true,controls:['scope:all','scope:short','scope:docs']});await shot(main,'tag-scope-below-editor');
  const tagLayout=()=>ev(main,'(()=>{const c=document.querySelector("#composer"),b=document.querySelector("#scopebar"),r=c.getBoundingClientRect(),t=b.getBoundingClientRect();return {visible:getComputedStyle(c).display!=="none"&&r.height>0,position:[r.x,r.y,r.width,r.height,t.x,t.y,t.width].map(Math.round),inPlace:t.top>=r.bottom&&!document.body.classList.contains("documentLibrary")}})()');
  const tagAll=await tagLayout();assert.ok(tagAll.visible&&tagAll.inPlace);
  await writing(main,'scope:docs');await until(main,'document.querySelectorAll(".docline").length===1');
  assert.deepEqual(await tagLayout(),tagAll,'tag document filter changes only the results, not capture geometry');await shot(main,'tag-docs-keeps-composer');
  await ev(main,"document.querySelector('#editor').memoEditor.setText('筛选切换保留草稿')");
  await until(main,'document.querySelector("#editor").value==="筛选切换保留草稿"');
  await writing(main,'scope:short');await until(main,'document.querySelectorAll("#memos>.memo").length===1');
  assert.ok(await ev(main,'document.querySelector("#editor").value==="筛选切换保留草稿" && document.querySelector("#composer").getBoundingClientRect().height>0'));
  await writing(main,'scope:all');await until(main,'document.querySelectorAll("#memos>.memo").length===2');
  assert.ok(await ev(main,'document.querySelector("#editor").value==="筛选切换保留草稿"'));
  await ev(main,"document.querySelector('#editor').memoEditor.setText('')");
  await until(main,'!document.querySelector("#editor").value');main.setContentSize(1050,850);await until(main,'innerWidth===1050');
  await writing(main,'docs');await until(main,'document.querySelectorAll(".docline").length===1');
  assert.ok(await ev(main,'(()=>{const e=document.querySelector("#composer"),bar=document.querySelector("#scopebar"),r=bar.getBoundingClientRect(),top=document.querySelector(".topbar").getBoundingClientRect();return getComputedStyle(e).display==="none"&&r.top>=top.bottom&&r.top-top.bottom<=20&&!!bar.querySelector("[data-writing=new]")})()'),'library controls stay under the top bar when composer is hidden');await shot(main,'docs');
  const rowLayout = () => ev(main, '(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),title=r(".doc-open strong"),date=r(".doc-open time"),summary=r(".doc-open small"),icon=r(".doc-open>svg"),fav=r(".docfav"),more=r(".docline .docmore");return {titleDate:Math.abs(title.top-date.top),summaryAlign:Math.abs(title.left-summary.left),iconTop:Math.abs(icon.top-title.top),favCenter:Math.abs(fav.top+fav.height/2-title.top-title.height/2),moreCenter:Math.abs(more.top+more.height/2-title.top-title.height/2),summaryRight:summary.right,dateRight:date.right,width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth};})()');
  const layout=await rowLayout();assert.ok(layout.titleDate<=3&&layout.summaryAlign<1&&layout.iconTop<=3&&layout.favCenter<=3&&layout.moreCenter<=3&&Math.abs(layout.summaryRight-layout.dateRight)<2&&!layout.overflow,JSON.stringify(layout));console.log('PASS: title, date, icon and actions share first row; synopsis spans content width');
  const previousMinimum=main.getMinimumSize();main.setMinimumSize(360,500);main.setContentSize(420,720);await until(main,'innerWidth===420');await pause(150);
  assert.ok(await ev(main,'(()=>{const t=document.querySelector(".doc-open time"),s=document.querySelector(".doc-open strong"),r=t.getBoundingClientRect(),b=s.getBoundingClientRect();return r.width>0&&r.top>=b.bottom-1&&r.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth})()'),'compact list keeps date visible without overflow');await shot(main,'docs-aligned-narrow');
  main.setContentSize(993,850);await until(main,'innerWidth===993');await pause(100);await shot(main,'docs-aligned-desktop');
  main.setContentSize(1050,850);await until(main,'innerWidth===1050');main.setMinimumSize(...previousMinimum);

  const saveDialog=dialog.showSaveDialog,exportNames=[];let exportTarget=path.join(directory,'中文文稿导出.md');dialog.showSaveDialog=async(_win,options)=>{exportNames.push(path.basename(options.defaultPath));return {canceled:false,filePath:exportTarget};};await writing(main,'rowMenu:'+doc);await until(main,"!!document.querySelector('#writingActions:popover-open')");await writing(main,'exportDoc:'+doc);await wait(()=>fs.existsSync(exportTarget),'Chinese document export');assert.equal(exportNames[0],'写作时的节奏.md');assert.match(fs.readFileSync(exportTarget,'utf8'),/# 写作时的节奏/);assert.equal(await ev(main,'memoDesktop.exportFile("../escape.md","must not write").then(()=>false,()=>true)'),true);assert.equal(exportNames.length,1,'path-like input never opens the save dialog');exportTarget=path.join(directory,'reserved-export.md');assert.equal(await ev(main,'memoDesktop.exportFile("CON.md","reserved name test")'),true);assert.equal(exportNames[1],'_CON.md');assert.equal(fs.readFileSync(exportTarget,'utf8'),'reserved name test');dialog.showSaveDialog=saveDialog;console.log('PASS: Chinese titled row export and filename safety including traversal and reserved device names');
   await ev(main,'document.querySelector("#search").focus()');main.webContents.sendInputEvent({type:'char',keyCode:'x'});await pause(25);main.webContents.sendInputEvent({type:'char',keyCode:'z'});const menuPoint=await ev(main,'(()=>{const r=document.querySelector("[data-writing=libraryMenu]").getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)};})()');for(const type of ['mouseMove','mouseDown','mouseUp'])main.webContents.sendInputEvent({type,x:menuPoint.x,y:menuPoint.y,...(type==='mouseMove'?{}:{button:'left',clickCount:1})});await pause(300);assert.ok(await ev(main,'document.querySelector("#search").value==="xz"&&document.querySelector("#writingActions")?.matches(":popover-open")'),'a real library-menu click after rapid search stays open when search settles');await ev(main,'document.querySelector("#writingActions").hidePopover()');
   await ev(main,'document.querySelector("#search").value="不会匹配";document.querySelector("#search").dispatchEvent(new Event("input",{bubbles:true}))');
  await until(main,'document.querySelectorAll(".docline").length===0');
  await ev(main,'document.querySelector("#search").value="";document.querySelector("#search").dispatchEvent(new Event("input",{bubbles:true}))');
  await until(main,'document.querySelectorAll(".docline").length===1');
  await writing(main,'libraryMenu');await until(main,menuRowsAligned);await shot(main,'library-menu-aligned');await writing(main,'organize');assert.equal(await ev(main,'document.querySelector("#searchMenu").hidden'),true);await until(main,'document.querySelectorAll(".writing-candidates input").length===1');
  await click(main,'#selectWriting');await click(main,'#confirmWriting');await until(main,'document.querySelectorAll(".docline").length===2');
  assert.deepEqual(await memo(legacy),{...initial.memos.find(m=>m.id===legacy),form:'document'});
  await click(main,'#undoAction');await until(main,'document.querySelectorAll(".docline").length===1');
  assert.equal((await memo(legacy)).form,undefined);
  await writing(main,'fav:'+doc);await wait(async()=>!(await memo(doc)).starred);
  await until(main,'!!document.querySelector(".docfav:not(.chosen)")');
  await writing(main,'fav:'+doc);await until(main,'!!document.querySelector(".docfav.chosen")');
  await writing(main,'tab:star');assert.equal(await ev(main,'document.querySelectorAll(".docline").length'),1);
  await writing(main,'libraryMenu');await writing(main,'recover');await until(main,'document.querySelector(".docline")?.innerText.includes("原有托盘草稿")');
  await writing(main,'short');
  assert.equal(await ev(main,`!!document.querySelector('[data-id="${short}"] .expand-note')`),false,'short notes have no writing shortcut in the card header');
  await click(main,'[data-id="'+short+'"] [data-action=menu]');
  await click(main,'[data-id="'+short+'"] [data-action=expand-writing]');
  let note=await win('note');await until(note,edit);await shot(note,'expand');
  assert.equal((await memo(short)).form,'note');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.insertText(" 继续写");document.querySelector("#saveNote").click()');
  await wait(async()=>(await memo(short)).form==='document');
  await until(note,'!document.querySelector("#classificationNotice").hidden');
  const saved=await memo(short);assert.ok(saved.starred&&saved.pinned&&saved.references.includes(doc));assert.match(saved.content,/继续写/);
  assert.equal(saved.created,initial.memos[0].created);assert.equal((await state()).memos.length,4);
  await until(note,'!document.querySelector("#classificationNotice").hidden');
  await click(note,'#undoClassification');
  await wait(async()=>(await memo(short)).form==='note');
  assert.deepEqual(await memo(short),{...saved,form:'note'});
  await until(note,'document.querySelector("#saveNote").title==="保存短笔记"');
  await ev(note,'document.querySelector("[data-header-action=expandWriting]").click()');
  await until(note,'document.querySelector("#saveNote").title==="保存为文稿"');
  await click(note,'#saveNote');
  await wait(async()=>(await memo(short)).form==='document');
  await wait(async()=>!(await store.readNoteDraft(short)));await pause(200);await click(note,'#closeNote');await wait(()=>note.isDestroyed());
  await writing(main,'docs');await writing(main,'tab:all');await until(main,'document.querySelectorAll(".docline").length===2');
  await writing(main,'open:'+short);note=await win('note');await until(note,'document.body.matches(".long-writing.note-editing")');
  await click(note,'#noteWritingMode');await until(note,'!document.body.classList.contains("long-writing")');
  await click(note,'#closeNote');await wait(()=>note.isDestroyed());assert.equal((await memo(short)).form,'document');
  await writing(main,'rowMenu:'+short);await writing(main,'demote:'+short);await wait(async()=>(await memo(short)).form==='note');
  assert.equal((await memo(short)).content,saved.content);
  await writing(main,'rowMenu:'+doc);await writing(main,'trashDoc:'+doc);await wait(async()=>(await memo(doc)).deleted);
  await until(main,'!document.querySelector('+JSON.stringify('[data-writing="open:'+doc+'"]')+')&&document.querySelector("#toast").textContent.includes("移入回收站")');await click(main,'[data-view=trash]');await until(main,'document.body.dataset.view==="trash"&&!!document.querySelector('+JSON.stringify('[data-id="'+doc+'"] [data-action=restore]')+')');await click(main,'[data-id="'+doc+'"] [data-action=restore]');
  await wait(async()=>!(await memo(doc)).deleted);
  assert.equal((await memo(doc)).html,initial.memos[1].html);
  await writing(main,'short');await click(main,'[data-id="'+inline+'"] [data-action=edit]');
  await until(main,'!!document.querySelector("#composer.inline-composer")');
  await ev(main,'document.querySelector("#editor").memoEditor.setText("原位编辑未保存");document.querySelector("#editor").memoEditor.focusEnd()');
  await until(main,'document.querySelector("#editorExpandBtn").getBoundingClientRect().width>0');
  const protectedDraft={base:await memo(inline),content:'另一窗口的独立草稿',html:'<p>另一窗口的独立草稿</p>',images:[]};
  await store.writeNoteDraft(inline,protectedDraft);
  await click(main,'#editorExpandBtn');await until(main,'!document.querySelector("#editorExpandBtn").disabled');
  assert.deepEqual(await store.readNoteDraft(inline),protectedDraft);
  assert.equal(await ev(main,'document.querySelector("#editor").value'),'原位编辑未保存');
  assert.ok(await store.clearNoteDraftIfMatches(inline,protectedDraft));
  await shot(main,'inline');await click(main,'#editorExpandBtn');
  note=await win('note');await until(note,edit);assert.match(await ev(note,'document.querySelector("#noteEditor").innerText'),/原位编辑未保存/);
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');await wait(async()=>(await memo(inline)).form==='document');
  await until(main,'!document.querySelector("#composer.inline-composer")');
  await ev(main,'document.querySelector("#editor").memoEditor.setText("新文稿标题");document.querySelector("#editor").memoEditor.focusEnd()');
  await click(main,'#editorExpandBtn');const compose=await win('compose');await until(compose,'document.body.classList.contains("long-writing")');
  await until(main,'document.querySelector("#editor").value===""');
  await ev(compose,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');await wait(async()=>(await state()).memos.length===5);
  assert.equal((await state()).memos.find(m=>m.content==='新文稿标题').form,'document');
  await until(compose,'!document.querySelector("#send").disabled');
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText("继续输入")');
  await ev(compose,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');await wait(async()=>(await state()).memos.some(m=>m.content.includes('继续输入')));
  assert.equal((await state()).memos.length,5);
  assert.equal((await store.readComposeDraft()).content,'原有托盘草稿');
  await writing(main,'docs');await until(main,'document.querySelectorAll(".docline").length===3');await shot(main,'library');
  await writing(main,'new');
  await wait(()=>BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL().endsWith('/compose.html')).length===2);
  const blank=BrowserWindow.getAllWindows().find(w=>w!==compose&&w.webContents.getURL().endsWith('/compose.html'));
  await until(blank,'document.body.classList.contains("long-writing")');
  await ev(blank,'document.querySelector("#composeEditor").memoEditor.setText("十字以内");document.querySelector("#writingMode").click()');
  await until(blank,'!document.body.classList.contains("long-writing")');
  await ev(blank,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true}))');
  await wait(async()=>(await state()).memos.some(m=>m.content==='十字以内'&&m.form==='document'));
  assert.equal((await store.readComposeDraft()).content,'原有托盘草稿');
  await until(main,'document.querySelectorAll(".docline").length===4');
  for(const w of [compose,blank]){if(!w.isDestroyed()){await click(w,'#closeCompose');await wait(()=>w.isDestroyed());}}
  await ev(main,`(async()=>{const base=await memoDesktop.readState();await memoDesktop.save(base,{...base,theme:'dark'});})()`);
  await pause(1100);main.setSize(760,680);await pause(500);
  const reload=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('main reload timed out')),8000);main.webContents.once('did-finish-load',()=>{clearTimeout(timer);resolve();});});
  main.webContents.reload();await reload;await pause(600);
  await until(main,'document.body.matches(".dark.documentList")&&document.querySelectorAll(".docline").length===4');
  assert.ok(await ev(main,'document.documentElement.scrollWidth<=innerWidth&&document.querySelector(".createDoc").getBoundingClientRect().right<=innerWidth'));
  await shot(main,'dark-narrow');
  await writing(main,'rowMenu:'+doc);
  await until(main,'document.querySelector("#writingActions").matches(":popover-open")');
  await ev(main,'document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  await until(main,`!document.querySelector("#writingActions").matches(":popover-open")&&document.activeElement.dataset.writing==="rowMenu:${doc}"`);
  await writing(main,'rowMenu:'+doc);
  main.setMinimumSize(400,500);main.setContentSize(560,660);
  await until(main,'innerWidth<=560&&!document.querySelector("#writingActions").matches(":popover-open")');
  main.setContentSize(760,680);
  await until(main,'innerWidth===760');await pause(180); // Let the resize-dismiss event finish before opening the menu.
  await writing(main,'rowMenu:'+doc);await until(main,menuRowsAligned);await shot(main,'document-menu-aligned');await writing(main,'renameDoc:'+doc);
  await ev(main,'document.querySelector("#writingRename").value="写作节奏";document.querySelector("#confirmWritingRename").click()');
  await wait(async()=>Core.documentTitle(await memo(doc))==='写作节奏');
  assert.match((await memo(doc)).html,/<p>第一段 #写作<\/p>/);
  await writing(main,'short');
  await until(main,'!!document.querySelector("#composer .format-tools").getClientRects().length && getComputedStyle(document.querySelector("#composer .format-tools")).opacity==="1"');
  await shot(main,'capture-dark-idle');
  await ev(main,'document.querySelector("#editor").focus();document.querySelector("#editor").memoEditor.insertText("随手记验收 #写作")');
  await until(main,'!!document.querySelector(".composer-bottom").getClientRects().length');
  await shot(main,'capture-dark');
  await click(main,'#saveMemo');
  await wait(async()=>(await state()).memos.some(m=>m.content==='随手记验收 #写作'&&m.form!=='document'));
  assert.equal((await store.readComposeDraft()).content,'原有托盘草稿');
  console.log('PASS writing forms, history, undo, reclassification, recovery, compact view, inline and new drafts');app.exit(0);
 }).catch(async error=>{
  console.error(error);for(const w of BrowserWindow.getAllWindows())if(!w.isDestroyed())await shot(w,'fail-'+w.id).catch(()=>{});app.exit(1);
 });
 require('../desktop/main.cjs');
}
