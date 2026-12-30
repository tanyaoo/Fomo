'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const dir=fs.mkdtempSync(path.join(root,'work/accent-theme-test-'));
 for(const phase of ['seed','restart']){
  const env={...process.env,FOMO_ACCENT_TEST_DIR:dir,FOMO_ACCENT_TEST_PHASE:phase};delete env.ELECTRON_RUN_AS_NODE;
  const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:90000});
  if(child.error)throw child.error;if(child.status){process.exitCode=child.status;break}
 }
}else{
 const {app,BrowserWindow,Tray}=electron,Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
 const dir=process.env.FOMO_ACCENT_TEST_DIR,phase=process.env.FOMO_ACCENT_TEST_PHASE,data=path.join(dir,'data'),doc='20261230090000-0000000000000001',note='20261230090000-0000000000000002',now='2026-12-30T07:30:00Z';
 process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.FOMO_ISOLATED_TEST='1';
 app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));
 if(phase==='seed'){fs.mkdirSync(data);fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(Core.upgrade({theme:'light',memos:[{id:doc,form:'document',content:'主题测试文稿',html:'<p>主题测试文稿</p>',created:now,updated:now,images:[]},...['交易研究：结构与市场环境','日常记录的意义','写作练习与思考'].map((title,i)=>({id:'20261230090000-000000000000000'+(i+3),form:'document',title,content:title+'\n这是用于检验文稿列表和主题的示例正文。',html:'<h1>'+title+'</h1><p>这是用于检验文稿列表和主题的示例正文。</p>',created:now,updated:'2026-12-'+(29-i)+'T07:30:00Z',images:[],starred:i===0})),{id:note,form:'note',content:'阅读 #写作 高亮示例',html:'<p>阅读 #写作 <mark>高亮示例</mark></p>',created:now,updated:now,images:[]}]})));}
 let tray;const on=Tray.prototype.on;Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return on.call(this,event,...args);};
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
 async function until(check,label){for(let i=0;i<320;i++){if(await check())return;await wait(30);}throw Error('timeout '+label);}
 async function host(name){let w;await until(()=>w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().endsWith('/'+name+'.html')),name);return w;}
 const read=()=>JSON.parse(fs.readFileSync(path.join(data,'state.json'),'utf8'));
 const docMetrics=()=>ev(mainWindow(),`(()=>{const b=document.querySelector(".createDoc"),tab=document.querySelector("#scopebar .on"),svg=document.querySelector(".doc-open>svg"),r=b.getBoundingClientRect(),s=getComputedStyle(document.body),rgb=v=>"rgb("+[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)).join(", ")+")",token=k=>rgb(s.getPropertyValue("--accent-"+k).trim());return {newIcon:b.querySelector("svg")?.dataset.uiIcon,caption:b.textContent.trim(),label:b.getAttribute("aria-label"),w:r.width,h:r.height,tab:getComputedStyle(tab).backgroundColor===token("soft"),tabInk:getComputedStyle(tab).color===token("tag-ink"),glyph:getComputedStyle(svg).color===token("glyph"),button:getComputedStyle(b).backgroundColor===token("soft"),icon:getComputedStyle(b).color===token("tag-ink"),buttonColor:getComputedStyle(b).backgroundColor,docColor:getComputedStyle(svg).color}})()`);
 const mainWindow=()=>BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().endsWith('/index.html'));
 const capture=async(w,n)=>{for(let i=0;i<4;i++){try{await wait(450);w.webContents.invalidate();await w.webContents.capturePage();await wait(150);const shot=await w.webContents.capturePage();if(shot.isEmpty())throw Error('empty shot');fs.writeFileSync(path.join(dir,n+'.png'),shot.toPNG());return;}catch(e){if(i===3)throw Error('capture '+n+': '+e.message);await wait(300);}}};
 const accent=(w)=>ev(w,'document.body.dataset.accentTheme');
 const css=(w,q,prop)=>ev(w,'getComputedStyle(document.querySelector('+JSON.stringify(q)+'))['+JSON.stringify(prop)+']');
 app.whenReady().then(async()=>{
  const main=await host('index');main.setContentSize(1000,850);await until(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor&&!!document.querySelector("#workspaceSettings").onclick'),'main');
  if(phase==='restart'){
   await until(async()=>await accent(main)==='antique','persistent accent on restart');
   assert.equal(read().display.accentTheme,'antique');assert.equal(read().theme,'dark');
   assert.equal(await ev(main,'document.body.classList.contains("dark")'),true);
   await ev(main,'document.querySelector("#workspaceSettings").click()');await until(()=>ev(main,'!!document.querySelector("input[name=accent-theme]:checked")'),'persistent settings');
   assert.equal(await ev(main,'document.querySelector("input[name=accent-theme]:checked").value'),'antique');
   console.log('PASS: app restart restores independently selected accent and appearance');
   app.exit(0);return;
  }
  await until(async()=>await accent(main)==='green','default theme');
  assert.equal(Core.ACCENT_THEMES.length,9);
  assert.equal(await ev(main,`(()=>{for(const t of MemoCore.ACCENT_THEMES){MemoAccent.apply(t.id);const s=getComputedStyle(document.body);for(const mode of ['light','dark']){const v=k=>s.getPropertyValue('--accent-'+mode+'-'+k).trim();if(MemoAccent.contrast(v('color'),v('ink'))<4.5||MemoAccent.contrast(v('color'),v('icon-ink'))<3||MemoAccent.contrast(v('text'),mode==='light'?'#e9e6e0':'#343532')<4.5||MemoAccent.contrast(v('tag-ink'),v('soft'))<4.5||MemoAccent.contrast(v('tag-base-ink'),v('tag-fill'))<4.5||MemoAccent.contrast(v('tag-hover-ink'),v('soft-hover'))<4.5||MemoAccent.contrast(v('tag-hover-text'),v('tag-hover-fill'))<4.5||MemoAccent.contrast(v('glyph'),mode==='light'?'#fffefa':'#202120')<3)return false}}MemoAccent.apply('green');return true})()`),true,'all 18 palette/action foreground pairs have sufficient contrast');assert.equal(Core.displayPreferences({accentTheme:'evil'}).accentTheme,'green');
  const invalid=await ev(main,'memoDesktop.setAccentTheme("evil").then(()=>false,()=>true)');assert.equal(invalid,true);
  await ev(main,'document.querySelector("#editor").memoEditor.setText("未保存的快速记录 #写作");document.querySelector("#editor").memoEditor.focusEnd()');
  const tag=await css(main,'.memo-content .tag-link','backgroundColor'),tagInk=await css(main,'.memo-content .tag-link','color'),mark=await css(main,'.memo-content mark','backgroundColor'),heat=await css(main,'#heatmap .level1','backgroundColor').catch(()=>null);
  await ev(main,'memoDesktop.openNote("'+doc+'")');const writing=await host('note');await until(()=>ev(writing,'document.body.classList.contains("long-writing")&&document.querySelector("#noteEditor").getAttribute("contenteditable")==="true"'),'long note');await ev(writing,'document.querySelector("#noteEditor").memoEditor.focusEnd();document.querySelector("#noteEditor").memoEditor.insertText("未保存修改")');
  assert.ok(tray);tray.emit('click');const compose=await host('compose');await until(()=>ev(compose,'document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"&&!document.querySelector("#imageCompose").disabled'),'quick draft');await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("托盘未保存文字 #写作")');
  const htmls=await Promise.all([[main,'#editor'],[writing,'#noteEditor'],[compose,'#composeEditor']].map(([w,q])=>ev(w,'document.querySelector('+JSON.stringify(q)+').memoEditor.getHTML()')));
  let refreshes=0;const original=FileStore.prototype.refreshMarkdown;FileStore.prototype.refreshMarkdown=function(...args){refreshes++;return original.apply(this,args);};
  await ev(main,'document.querySelector("#workspaceSettings").click()');await until(()=>ev(main,'document.querySelectorAll("input[name=accent-theme]").length===9'),'accent picker');await capture(main,'settings-light');
  await ev(main,'document.querySelector("input[value=terracotta]").click()');assert.equal(await accent(main),'terracotta');
  await until(()=>read().display.accentTheme==='terracotta','disk accent');await until(async()=>await accent(writing)==='terracotta'&&await accent(compose)==='terracotta','other windows sync');await wait(300);
  assert.equal(refreshes,0,'accent change is UI-only');
  assert.notEqual(await css(main,'.memo-content .tag-link','backgroundColor'),tag);assert.notEqual(await css(main,'.memo-content .tag-link','color'),tagInk);assert.equal(await css(main,'#editor .editor-tag','backgroundColor'),await css(main,'.memo-content .tag-link','backgroundColor'));assert.equal(await css(compose,'#composeEditor .editor-tag','backgroundColor'),await css(main,'.memo-content .tag-link','backgroundColor'));assert.equal(await css(main,'.memo-content mark','backgroundColor'),mark);
  if(heat)assert.equal(await css(main,'#heatmap .level1','backgroundColor'),heat);
  assert.deepEqual(await Promise.all([[main,'#editor'],[writing,'#noteEditor'],[compose,'#composeEditor']].map(([w,q])=>ev(w,'document.querySelector('+JSON.stringify(q)+').memoEditor.getHTML()'))),htmls);
  assert.equal(await css(main,'#saveMemo','backgroundColor'),'rgb(205, 146, 122)');assert.equal(await css(compose,'#send','backgroundColor'),'rgb(205, 146, 122)');
  await ev(main,'document.querySelector("#closeDialog").click()');await until(()=>ev(main,'!document.querySelector("#dialog").open'),'light workspace');await capture(main,'workspace-light');
  await ev(main,'document.querySelector("[data-writing=docs]").click()');await until(()=>ev(main,'!!document.querySelector(".doc-open>svg")&&!!document.querySelector(".createDoc")'),'document library');
  const docLight=await docMetrics();assert.deepEqual({...docLight,buttonColor:undefined,docColor:undefined},{newIcon:'newDocument',caption:'',label:'新建文稿',w:34,h:32,tab:true,tabInk:true,glyph:true,button:true,icon:true,buttonColor:undefined,docColor:undefined});await capture(main,'document-light');
  await ev(main,'document.querySelector(".focus-notes").click()');await until(()=>ev(main,'!document.body.classList.contains("documentLibrary")'),'back to notes');
  await ev(main,'document.querySelector("#workspaceSettings").click()');await until(()=>ev(main,'document.querySelectorAll("input[name=accent-theme]").length===9'),'settings reopened');await capture(main,'settings-terracotta');
  await ev(main,'document.querySelector("input[value=mauve]").click();document.querySelector("input[value=wheat]").click();document.querySelector("input[value=antique]").click()');
  assert.equal(await accent(main),'antique');await until(()=>read().display.accentTheme==='antique','latest preference wins');await until(async()=>await accent(writing)==='antique'&&await accent(compose)==='antique','last theme other windows');
  assert.equal(refreshes,0);FileStore.prototype.refreshMarkdown=original;
  // Existing notes and dirty drafts must survive all accent switches.
  await ev(main,'document.querySelector("#themeInput").value="dark";document.querySelector("#themeInput").dispatchEvent(new Event("change",{bubbles:true}))');
  await until(()=>read().theme==='dark','dark appearance persisted');await until(()=>ev(compose,'document.body.classList.contains("dark")')&&ev(writing,'document.body.classList.contains("dark")'),'dark mode applied');await wait(350);
  assert.equal(read().display.accentTheme,'antique');assert.equal(await accent(main),'antique');
  await capture(main,'settings-dark');
  await ev(main,'document.querySelector("#closeDialog").click()');await until(()=>ev(main,'!document.querySelector("#dialog").open'),'dialog closes without unsaved warning');await capture(main,'workspace-dark');
  await ev(main,'document.querySelector("[data-writing=docs]").click()');await until(()=>ev(main,'!!document.querySelector(".doc-open>svg")&&!!document.querySelector(".createDoc")'),'dark documents');const docDark=await docMetrics();assert.ok(docDark.tab&&docDark.tabInk&&docDark.glyph&&docDark.button&&docDark.icon);assert.notEqual(docDark.buttonColor,docLight.buttonColor);assert.notEqual(docDark.docColor,docLight.docColor);await capture(main,'document-dark');
  await ev(main,'document.querySelector(".focus-notes").click()');await until(()=>ev(main,'!document.body.classList.contains("documentLibrary")'),'back from dark docs');
  assert.deepEqual(await Promise.all([[main,'#editor'],[writing,'#noteEditor'],[compose,'#composeEditor']].map(([w,q])=>ev(w,'document.querySelector('+JSON.stringify(q)+').memoEditor.getHTML()'))),htmls);
  assert.equal(read().memos.find(m=>m.id===doc).content,'主题测试文稿');
  console.log('PASS: nine presets, immediate preview, main/quick/long sync, last click wins, no Markdown rebuild, themed tags, neutral heatmap, themed document controls and icon-only new document, unchanged highlight, unchanged drafts, dark independent; evidence '+dir);
  app.exit(0);
 }).catch(e=>{console.error(e);console.log('Evidence '+dir);app.exit(1)});
 require('../desktop/main.cjs');
}
