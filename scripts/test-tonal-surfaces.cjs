'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const dir=fs.mkdtempSync(path.join(root,'work/tonal-audit-')),env={...process.env,FOMO_TONAL_AUDIT_DIR:dir};delete env.ELECTRON_RUN_AS_NODE;
 const r=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:150000});
 if(r.error)throw r.error;process.exitCode=r.status??1;
}else{
 const {app,BrowserWindow,Tray}=electron,Core=require('../dist/core.js'),dir=process.env.FOMO_TONAL_AUDIT_DIR,baseline=process.env.FOMO_TONAL_BASELINE==='1';
 const data=path.join(dir,'data'),doc='20261230090000-0000000000000001',short='20261230090000-0000000000000002',second='20261229090000-0000000000000003',trash='20261228090000-0000000000000004',now='2026-12-30T07:30:00Z',yesterday='2026-12-29T07:30:00Z';
 process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.FOMO_ISOLATED_TEST='1';app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(data);
 const note=(id,content,html,extra={})=>({id,content,html,created:yesterday,updated:yesterday,images:[],...extra});
 const documentHtml='<h1>写作与思考</h1><h2>记录日常</h2><p>记录让思考逐渐清晰。<mark>保留正文高亮</mark></p><blockquote><p>这是文稿中的引用。</p></blockquote><table><tbody><tr><th>主题</th><th>内容</th></tr><tr><td>写作</td><td>观察</td></tr></tbody></table><h2>下一段</h2><p>阅读时不应受过多装饰干扰。</p>';
 const notes=[note(doc,'写作与思考\n记录日常\n记录让思考逐渐清晰。',documentHtml,{form:'document',starred:true}),note(short,'#写作 #思考\n保持简单，让真正重要的内容浮现。','<p>#写作 #思考</p><p>保持简单，让真正重要的内容浮现。</p>',{created:now,updated:now}),note(second,'#阅读\n每次记录都是一次对话。','<p>#阅读</p><p>每次记录都是一次对话，写下观察并留下思考的余地。</p>'),note(trash,'#归档 不再保留','<p>不再保留</p>',{deleted:true,deletedAt:now})];
 fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(Core.upgrade({theme:'light',profile:'界面审查',display:{accentTheme:'terracotta'},memos:notes})));
 let tray;const on=Tray.prototype.on;Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return on.call(this,event,...args);};
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
 async function until(check,label){for(let i=0;i<220;i++){if(await check())return;await wait(35);}throw Error('timeout '+label);}
 async function host(page,exclude=[]) {let w;await until(()=>w=BrowserWindow.getAllWindows().find(x=>!exclude.includes(x)&&x.webContents.getURL().endsWith('/'+page+'.html')),page);return w;}
 const click=(w,q)=>ev(w,'document.querySelector('+JSON.stringify(q)+').click()');
 const visible=(w,q)=>ev(w,'(()=>{const el=document.querySelector('+JSON.stringify(q)+');return !!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden"})()');
 const show=async(w,q)=>until(()=>visible(w,q),q);
 const capture=async(w,n)=>{for(let i=0;i<3;i++){try{await wait(240);w.webContents.invalidate();await w.webContents.capturePage();await wait(100);const shot=await w.webContents.capturePage();if(shot.isEmpty())throw Error('empty capture');fs.writeFileSync(path.join(dir,n+'.png'),shot.toPNG());return;}catch(e){if(i===2)throw Error('capture '+n+' '+e.message)}}};
 const measurements={};
 async function record(w,mode,name,selectors,take=true){
  await wait(320);if(take)await capture(w,mode+'-'+name);
  const rows=await ev(w,'('+function(selectors){const out={};for(const q of selectors){const e=document.querySelector(q);if(!e)continue;const c=getComputedStyle(e),r=e.getBoundingClientRect();if(!r.width||!r.height)continue;out[q]={x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),bg:c.backgroundColor,border:c.borderTopColor,borderWidth:c.borderTopWidth,bottom:c.borderBottomColor,bottomWidth:c.borderBottomWidth,shadow:c.boxShadow,radius:c.borderTopLeftRadius,outline:c.outlineColor,outlineWidth:c.outlineWidth,color:c.color,font:c.fontSize};}return out;}.toString()+')('+JSON.stringify(selectors)+')');
  measurements[mode+'-'+name]=rows;
  console.log('AUDIT '+mode+' '+name+' '+Object.keys(rows).length+' surfaces');
  return rows;
 }
 async function closePopover(w,q){await ev(w,'(()=>{const e=document.querySelector('+JSON.stringify(q)+');if(e?.matches(":popover-open"))e.hidePopover();})()');}
 async function theme(main,mode){await click(main,'#workspaceSettings');await show(main,'#themeInput');await ev(main,'document.querySelector("#themeInput").value='+JSON.stringify(mode)+';document.querySelector("#themeInput").dispatchEvent(new Event("change",{bubbles:true}))');await until(()=>ev(main,'document.body.classList.contains("dark")==='+String(mode==='dark')),'theme');await click(main,'#closeDialog');await until(()=>ev(main,'!document.querySelector("#dialog").open'),'settings close');}
 const check=(x,label)=>{if(!baseline)assert.ok(x,label)};
 app.whenReady().then(async()=>{
  const main=await host('index');main.setContentSize(1100,850);await until(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor&&document.querySelectorAll("#memos>.memo").length>=2'),'main');
  for(const mode of ['light','dark']){
   await theme(main,mode);await ev(main,'document.activeElement.blur()');
   const home=await record(main,mode,'home',['body','#sidebar','.nav-item.active','#composer','#memos>.memo','#memos .memo-content .tag-link','.search-wrap','.numbers','#heatmap','#sidebar .activity-panel']);
   check(home['#memos>.memo'].shadow==='none','note cards have no ordinary outline or shadow');
   check(home['#memos .memo-content .tag-link'].radius==='6px','compact 6px tag');check(home['#sidebar .activity-panel'].bg==='rgba(0, 0, 0, 0)','heatmap does not compete as a raised panel');
   await ev(main,'document.querySelector("#editor").memoEditor.focusEnd()');
   await record(main,mode,'focused',['#composer','#editor','.format-tools','#saveMemo']);
   await ev(main,'document.activeElement.blur()');
   await click(main,'.memo-menu-button');await show(main,'.memo-menu');await record(main,mode,'note-menu',['.memo-menu','.memo-menu hr','.memo-menu .menu-meta']);await ev(main,'document.querySelector("#search").click()');
   await click(main,'#profile');await show(main,'#accountMenu:popover-open');await record(main,mode,'account-menu',['#accountMenu']);await closePopover(main,'#accountMenu');
   await click(main,'#searchFilter');await show(main,'.filter-popover');await record(main,mode,'filter',['.filter-popover','.filter-chip','.filter-tag-input','.filter-date-row','.filter-search']);await click(main,'#searchFilter');
   await click(main,'#workspaceSettings');await show(main,'.settings-layout');await record(main,mode,'settings',['#dialog','.settings-tabs','.settings-content','.settings-group','.settings-row+.settings-row','.accent-option','.accent-option:has(input:checked)']);
   for(const [tab,name] of [['#tabMemo','settings-note'],['#tabStorage','settings-storage'],['#tabAi','settings-ai'],['#tabTransfer','settings-transfer']]){
    await click(main,tab);await wait(100);await record(main,mode,name,['#dialog','.settings-content section:not([hidden])','.settings-group','.settings-row','.ai-console','.storage-panel'],mode==='light');
   }
   await click(main,'#closeDialog');await until(()=>ev(main,'!document.querySelector("#dialog").open'),'close');
   await ev(main,'document.querySelector("[data-manage-tag]").click()');await show(main,'#tagMenu:popover-open');await click(main,'#tagMenu [data-tag-command=edit]');await show(main,'#tagEditFloating:popover-open');await click(main,'.tag-edit-icon');await record(main,mode,'tag',['#tagEditFloating','.tag-picker','.tag-edit-icon','.tag-picker-search-wrap','.tag-picker-item','.tag-picker-categories']);await closePopover(main,'#tagEditFloating');
   await ev(main,'MemoInteractions.openDetail("'+short+'")');await show(main,'.note-detail');await record(main,mode,'detail',['#dialog','.note-detail','.note-detail .memo-content','.detail-actions-menu']);await click(main,'#closeDialog');
   await click(main,'#aiFindFab');await show(main,'#agentPanel');await record(main,mode,'agent',['#agentPanel','.agent-composer','#agentInput','#agentSend']);await click(main,'#agentClose');
   await click(main,'.memo-menu-button');await click(main,'.memo-menu [data-action=share]');await show(main,'.share-sheet');await click(main,'#shareSettings');await show(main,'#shareSettingsPanel');await record(main,mode,'share',['#dialog','.share-template-strip','.share-template[aria-selected=true] .share-template-preview','#shareSettingsPanel']);await click(main,'#closeDialog');
   await ev(main,'MemoInteractions.action("float",{id:"'+short+'"})');await show(main,'.float-overlay.show .float-card');const float=await record(main,mode,'float',['.float-panel','.float-card','.float-card .tag','.float-card .text','.float-card .remove','.float-head strong','.float-head button']);check(float['.float-panel'].bg===(mode==='dark'?'rgb(41, 42, 39)':'rgb(244, 242, 236)'),mode+' float control surface has a stable themed background');check(float['.float-head strong'].color===(mode==='dark'?'rgb(190, 187, 179)':'rgb(81, 78, 71)'),mode+' float header remains readable');check(float['.float-card'].bg===(mode==='dark'?'rgb(34, 36, 35)':'rgb(255, 254, 250)'),mode+' float uses shared theme card background');check(float['.float-card .text'].color===(mode==='dark'?'rgb(190, 187, 179)':'rgb(81, 78, 71)'),mode+' float text uses shared theme ink');await click(main,'.float-card .remove');await until(()=>ev(main,'!document.querySelector(".float-overlay").classList.contains("show")'),'float closes');
   await click(main,'[data-writing=docs]');await show(main,'.docline');const docs=await record(main,mode,'documents',['body','.docline','#scopebar .on','.createDoc','.doc-open','.doc-open small']);if(docs['.doc-open small']){const lum=x=>x.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4}).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0),a=lum(docs.body.bg),b=lum(docs['.doc-open small'].color);check((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,'document summary contrast');}await click(main,'.focus-notes');await show(main,'#composer');
   await click(main,'#sidebar [data-view=review]');await wait(150);await record(main,mode,'review',['#memos','.review-card','.memo','.discovery-empty','#reviewNavigation'],mode==='light');
   await click(main,'#sidebar [data-view=trash]');await show(main,'.trash-toolbar');await record(main,mode,'trash',['.trash-toolbar','#emptyTrash','#memos>.memo'],mode==='light');await click(main,'.focus-notes');
  }
  await theme(main,'light');await ev(main,'memoDesktop.openNote("'+short+'")');const shortWin=await host('note');await until(()=>ev(shortWin,'!!document.querySelector("#noteContent .tag-link")'),'short note');
  await record(shortWin,'light','short-window',['body','.note-window-toolbar','.note-window-content','#noteContent .tag-link']);
  await click(shortWin,'#editNoteHere');await show(shortWin,'#noteFormatBar');await record(shortWin,'light','short-edit',['.note-window-content','#noteFormatBar','#noteEditor']);
  await ev(main,'memoDesktop.openNote("'+doc+'")');const long=await host('note',[shortWin]);long.setContentSize(1100,760);await until(()=>ev(long,'document.body.classList.contains("long-writing")&&!!document.querySelector("h1")'),'long');
  await click(long,'.writing-outline-toggle');await show(long,'.writing-outline');await record(long,'light','long-window',['body','.note-window-toolbar','.note-window-content','.writing-outline','#noteContent table td','#noteEditor table td']);
  await ev(long,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"f",ctrlKey:true,bubbles:true,cancelable:true}))');await show(long,'.writing-search-bar');await record(long,'light','long-search',['.writing-search-bar','.writing-search-bar input','.writing-outline']);await click(long,'.writing-search-bar [data-close]');
  assert.ok(tray);tray.emit('click');const compose=await host('compose');await until(()=>ev(compose,'!!document.querySelector("#composeEditor")?.memoEditor'),'tray');await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("快速记录 #写作")');await record(compose,'light','quick-window',['body','#trayComposer','#composeEditor','footer','#composeEditor .editor-tag']);
  await theme(main,'dark');await until(()=>ev(long,'document.body.classList.contains("dark")'),'dark long');await until(()=>ev(compose,'document.body.classList.contains("dark")'),'dark compose');await record(long,'dark','long-window',['body','.note-window-toolbar','.note-window-content','.writing-outline','#noteContent table td','#noteEditor table td']);await record(compose,'dark','quick-window',['body','#trayComposer','#composeEditor','footer','#composeEditor .editor-tag']);await record(shortWin,'dark','short-edit',['.note-window-content','#noteFormatBar','#noteEditor']);
  check(await ev(main,'getComputedStyle(document.body).getPropertyValue("--tonal-edge").trim().length>0'),'shared tonal tokens loaded');
  if(!baseline&&process.env.FOMO_TONAL_REFERENCE){const prior=JSON.parse(fs.readFileSync(process.env.FOMO_TONAL_REFERENCE,'utf8'));for(const key of ['light-home','dark-home','light-documents','dark-documents','light-long-window','dark-long-window','light-quick-window','dark-quick-window']){for(const [selector,value] of Object.entries(prior[key]||{})){if(!measurements[key]?.[selector]||selector.includes('tag-link')||selector.includes('editor-tag')||selector.includes('nav-item'))continue;const next=measurements[key][selector];assert.ok(Math.abs(value.w-next.w)<=2&&Math.abs(value.h-next.h)<=3,key+' geometry '+selector+' '+JSON.stringify({before:value,after:next}));}}}
  fs.writeFileSync(path.join(dir,'metrics.json'),JSON.stringify(measurements,null,2));console.log('PASS tonal surface audit '+Object.keys(measurements).length+' states '+dir);app.exit(0);
 }).catch(e=>{console.error(e);fs.writeFileSync(path.join(dir,'metrics.json'),JSON.stringify(measurements,null,2));console.log('EVIDENCE '+dir);app.exit(1)});
 require('../desktop/main.cjs');
}
