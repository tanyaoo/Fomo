'use strict';
// Independent fresh Electron processes measure first and repeat user-visible AI interactions.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),electron=require('electron'),root=path.resolve(__dirname,'..');
const hostMode=process.env.FOMO_LATENCY_HOST|| (process.argv.includes('--writing')?'writing':process.argv.includes('--detached')?'detached':'main');
// Optional stress profile. Keep the default acceptance fixture and thresholds unchanged.
const fixtureNotes=Math.min(5000,Math.max(36,Number(process.env.FOMO_LATENCY_NOTES)||36));
const Core=require('../dist/core.js'),docId='20261230090000-0000000000009999';
function seedData(data){fs.mkdirSync(data,{recursive:true});
const now=Date.now(),notes=Array.from({length:fixtureNotes},(_,i)=>({id:'test-'+i,content:'隔离测试笔记 '+i+' 写作与记录 #测试',created:new Date(now-i*86400000).toISOString(),updated:new Date(now-i*86400000).toISOString(),deleted:false,images:[]}));
if(hostMode==='writing')notes.push({id:docId,form:'document',content:'长文隔离测试，保留原文。',html:'<p>长文隔离测试，保留原文。</p>',created:new Date(now).toISOString(),updated:new Date(now).toISOString(),images:[],deleted:false});const state=Core.upgrade({theme:'light',memos:notes});fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(state));return state;
}
const p95=values=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1];
if(typeof electron==='string'){
 async function benchmark(){
 const dir=fs.mkdtempSync(path.join(root,'work/ai-entry-latency-'+(hostMode==='main'?'':hostMode+'-'))),rows=[];
 for(let i=0;i<5;i++){
  const runDir=path.join(dir,'run-'+i);fs.mkdirSync(runDir);
  if(fixtureNotes>36){const data=path.join(runDir,'data'),fixture=seedData(data),store=new (require('../desktop/file-store.cjs').FileStore)(data);const t=performance.now();await store.refreshMarkdown(fixture);assert.equal(fs.readdirSync(path.join(data,'Memos')).filter(name=>name.endsWith('.md')).length,fixture.memos.length,'complete synthetic Markdown projection');console.log('MATURE FIXTURE',fixture.memos.length,Math.round(performance.now()-t)+'ms');}
  const env={...process.env,FOMO_LATENCY_DIR:runDir,FOMO_LATENCY_HOST:hostMode};delete env.ELECTRON_RUN_AS_NODE;
  const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:90000});
  if(child.error)throw child.error;if(child.status!==0){process.exitCode=child.status??1;return;}
  rows.push(JSON.parse(fs.readFileSync(path.join(runDir,'metrics.json'),'utf8')));
 }
 const paths={};for(const kind of Object.keys(rows[0].cold)){
  paths[kind]={};
  for(const pass of ['cold','hot']){
   const values=rows.map(row=>row[pass][kind]);
   paths[kind][pass]={samples:values,feedbackP95:p95(values.map(v=>v.feedback)),readyP95:p95(values.map(v=>v.ready)),pass:p95(values.map(v=>v.feedback))<=100&&p95(values.map(v=>v.ready))<=300};
  }
 }
 const report={definition:'Five independently launched isolated Electron profiles; first opening of each surface after startup and repeated opening in same session. Trusted pointer/input event to rendered-frame visible feedback and local usable control; no remote model request. Model directory latency is deliberately simulated and excluded once existing model controls are usable.',fixture:{host:hostMode,notes:fixtureNotes,viewport:'1280x850',theme:'light',model:'gpt-oss:20b'},paths};
 fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(report,null,2));console.log('AI ENTRY LATENCY '+dir+' '+JSON.stringify(paths));
 if(!Object.values(paths).every(row=>row.cold.pass&&row.hot.pass))process.exitCode=1;
 }
 benchmark().catch(e=>{console.error(e);process.exitCode=1;});
 return;
}
const {app,BrowserWindow}=electron,dir=process.env.FOMO_LATENCY_DIR,data=path.join(dir,'data');
assert.ok(dir&&path.resolve(dir).startsWith(path.join(root,'work')+path.sep));fs.mkdirSync(data,{recursive:true});
Object.assign(process.env,{MEMOFLOW_DATA_DIR:dir,MEMOFLOW_ALLOW_MULTI_INSTANCE:'1',MEMOFLOW_SKIP_ID_MIGRATION:'1',FOMO_ISOLATED_TEST:'1'});
app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));
if(fixtureNotes<=36)seedData(data);else assert.ok(fs.existsSync(path.join(data,'state.json')),'prebuilt mature synthetic library');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const nativeStages=new Map(),profileNative=hostMode==='detached';if(profileNative)app.on('browser-window-created',(_event,win)=>{const times={created:performance.now()},mark=name=>{if(times[name]==null)times[name]=performance.now();};nativeStages.set(win.id,times);for(const name of ['did-start-navigation','dom-ready','did-finish-load'])win.webContents.once(name,()=>mark(name));for(const name of ['ready-to-show','show'])win.once(name,()=>mark(name));});
global.fetch=async url=>{assert.match(String(url),/localhost:11434\/v1\/models$/);await pause(400);return new Response(JSON.stringify({data:[{id:'gpt-oss:20b',name:'GPT-OSS 20B'},{id:'test-reasoner'}]}));};
async function run(){
 let w;for(let i=0;i<250&&!w;i++){w=BrowserWindow.getAllWindows().find(v=>v.webContents.getURL().endsWith('/index.html'));await pause(35);}assert.ok(w);w.setContentSize(1280,850);w.webContents.setBackgroundThrottling(false);w.focus();w.webContents.focus();w.webContents.debugger.attach('1.3');
 const ev=s=>w.webContents.executeJavaScript(s,true),until=async s=>{for(let i=0;i<300;i++){const v=await ev(s);if(v)return v;await pause(15);}throw Error('timeout '+s);};
 const visible=id=>'!!document.querySelector('+JSON.stringify(id)+')?.getClientRects().length&&getComputedStyle(document.querySelector('+JSON.stringify(id)+')).visibility!=="hidden"&&Number(getComputedStyle(document.querySelector('+JSON.stringify(id)+')).opacity)>.02';
 const waitVisible=async id=>until(visible(id));
 await until('!!document.querySelector("#aiFindFab")?.onclick&&document.querySelectorAll(".memo").length>0');
 await ev('memoDesktop.saveAiSettings({provider:"ollama",baseUrl:"http://localhost:11434/v1",model:"gpt-oss:20b",enabled:true})');
 async function click(selector,beforeDispatch=null){const q=JSON.stringify(selector),target=await ev('(()=>{const e=document.querySelector('+q+'),r=e?.getBoundingClientRect();if(!r)return null;const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);return{x,y,valid:r.width>0&&r.height>0&&e.contains(document.elementFromPoint(x,y))};})()');assert.ok(target?.valid,'visible hit target '+selector);for(const type of ['mouseMoved','mousePressed','mouseReleased']){if(type==='mouseReleased')beforeDispatch?.();await w.webContents.debugger.sendCommand('Input.dispatchMouseEvent',{type,x:target.x,y:target.y,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});}}
 async function escape(){for(const type of ['keyDown','keyUp'])await w.webContents.debugger.sendCommand('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});}
 async function measure(selector,feedback,ready,mode='click',beforeDispatch=null){
  const expected=JSON.stringify(selector),event=mode==='input'?'beforeinput':'click';
  await ev('(()=>{window.__entryMeasure=null;const f=()=>('+feedback+'),r=()=>('+ready+');document.addEventListener('+JSON.stringify(event)+',function start(e){if(!e.target.closest('+expected+'))return;document.removeEventListener('+JSON.stringify(event)+',start,true);const base=performance.now(),trusted=e.isTrusted;let first=null;function frame(){const ms=performance.now()-base;if(first===null&&f())first=ms;if(first!==null&&r()){window.__entryMeasure={trusted,feedback:first,ready:ms};return;}if(ms>2000){window.__entryMeasure={trusted,feedback:first,ready:ms,timeout:true};return;}requestAnimationFrame(frame);}requestAnimationFrame(frame);},true);})()');
  if(mode==='input')await w.webContents.debugger.sendCommand('Input.insertText',{text:'隔离输入'});else await click(selector,beforeDispatch);
  const value=await until('window.__entryMeasure');assert.ok(value.trusted&&!value.timeout,selector+' '+JSON.stringify(value));return value;
 }
 const result={};
 async function adopt(target){if(w.webContents.debugger.isAttached())w.webContents.debugger.detach();w=target;if(hostMode!=='detached')w.setContentSize(1280,850);w.webContents.setBackgroundThrottling(false);w.focus();w.webContents.focus();w.webContents.debugger.attach('1.3');await pause(120);}
 async function shot(pass,name){if(path.basename(dir)!=='run-0')return;await pause(240);await w.webContents.capturePage();await pause(20);fs.writeFileSync(path.join(dir,pass+'-'+name+'.png'),(await w.webContents.capturePage()).toPNG());}

 if(hostMode==='writing'){
  const main=w;await ev('memoDesktop.openNote('+JSON.stringify(docId)+')');let doc;for(let i=0;i<250&&!doc;i++){doc=BrowserWindow.getAllWindows().find(v=>v!==main&&v.webContents.getURL().endsWith('/note.html'));await pause(30);}assert.ok(doc,'actual native note window');await adopt(doc);await until('document.body.classList.contains("long-writing")&&!!document.querySelector("#writingAIDockToggle")');
  for(const pass of ['cold','hot']){
   const row=result[pass]={};
   row.writingChat=await measure('#writingAIDockToggle',visible('.writing-ai-dock[open]'),visible('[data-ai-prompt]')+'&&!document.querySelector("[data-ai-prompt]").disabled');await shot(pass,'writing-chat');
   row.writingModel=await measure('[data-ai-model-name]',visible('#writingAiModelOptions'),visible('#writingAiModelOptions')+'&&[...document.querySelectorAll("[data-writing-model]")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'writing-model');await escape();await until('!document.querySelector("#writingAiModelOptions").matches(":popover-open")');
   row.writingMention=await measure('[data-ai-mention]',visible('.fomo-writing-mention-menu'),visible('.fomo-writing-mention-menu')+'&&[...document.querySelectorAll(".fomo-writing-mention-results button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'writing-mention');await escape();await until('!document.querySelector(".fomo-writing-mention-menu").matches(":popover-open")');
   row.writingSkill=await measure('[data-ai-skill-trigger]',visible('#writingAiSkillOptions'),visible('#writingAiSkillOptions')+'&&[...document.querySelectorAll("#writingAiSkillOptions button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'writing-skill');await escape();await until('!document.querySelector("#writingAiSkillOptions").matches(":popover-open")');
   await click('[data-ai-prompt]');row.writingInput=await measure('[data-ai-prompt]','document.querySelector("[data-ai-prompt]").value.includes("隔离输入")','document.querySelector("[data-ai-prompt]").value.includes("隔离输入")','input');await ev('document.querySelector("[data-ai-prompt]").value="";document.querySelector("[data-ai-prompt]").dispatchEvent(new Event("input",{bubbles:true}))');
   await click('[data-ai-close]');await until('!document.querySelector(".writing-ai-dock[open]")');await pause(120);console.log(path.basename(dir)+' '+pass+' '+JSON.stringify(row));
  }
 }else if(hostMode==='detached'){
  const main=w;
  for(const pass of ['cold','hot']){
   const row=result[pass]={};await click('#aiFindFab');await until(visible('#agentMore'));await click('#agentMore');await until(visible('#agentPopout'));
   let start;const first=await measure('#agentPopout','document.querySelector("#agentPopout").disabled||document.querySelector("#agentPanel").hidden','document.querySelector("#agentPopout").disabled||document.querySelector("#agentPanel").hidden','click',()=>{start=performance.now();});
   let child;for(let i=0;i<250&&!child;i++){child=BrowserWindow.getAllWindows().find(v=>v!==main&&v.webContents.getURL().endsWith('/index.html'));await pause(15);}assert.ok(child,'actual independent Agent window');let ready=false;for(let i=0;i<250&&!ready;i++){try{ready=await child.webContents.executeJavaScript('!!window.memoDesktop?.agentDetached&&!!document.querySelector("#agentInput")&&!document.querySelector("#agentInput").disabled',true);}catch{}if(!ready)await pause(15);}assert.ok(ready,'independent first usable input');row.detachedOpen={trusted:first.trusted,feedback:first.feedback,ready:performance.now()-start};if(profileNative){let nav;for(let attempt=0;attempt<100;attempt++){nav=await child.webContents.executeJavaScript('(()=>{const n=performance.getEntriesByType("navigation")[0];return {now:performance.now(),responseEnd:n?.responseEnd,domInteractive:n?.domInteractive,domContentLoadedEventEnd:n?.domContentLoadedEventEnd,loadEventEnd:n?.loadEventEnd,timeOrigin:performance.timeOrigin,resources:performance.getEntriesByType("resource").map(e=>[e.name.split("/").at(-1),Math.round(e.startTime),Math.round(e.responseEnd),e.transferSize]),usable:performance.getEntriesByName("fomo-agent-input-usable")[0]?.startTime,frame:performance.getEntriesByName("fomo-agent-input-frame")[0]?.startTime}})()',true);if(Number.isFinite(nav.frame))break;await pause(10);}assert.ok(Number.isFinite(nav?.frame),'real visible input rendered frame');const stages=Object.fromEntries(Object.entries(nativeStages.get(child.id)||{}).map(([k,v])=>[k,Math.round((v-start)*10)/10]));for(const k of ['usable','frame'])if(Number.isFinite(nav[k]))stages[k]=Math.round((nav.timeOrigin+nav[k]-(performance.timeOrigin+start))*10)/10;assert.ok(Number.isFinite(stages.show),'native window shown');row.detachedOpen.pollReady=row.detachedOpen.ready;row.detachedOpen.renderedReady=Math.max(stages.show,stages.frame);row.detachedOpen.ready=Math.max(row.detachedOpen.pollReady,row.detachedOpen.renderedReady);console.log('NATIVE STARTUP STAGES',pass,JSON.stringify({stages,nav,inputReady:row.detachedOpen.ready,pollReady:row.detachedOpen.pollReady}));fs.appendFileSync(path.join(dir,'native-stages.jsonl'),JSON.stringify({pass,stages,nav,inputReady:row.detachedOpen.ready})+'\n');}await adopt(child);await shot(pass,'detached-chat');
   row.detachedModel=await measure('#agentProviderSetup',visible('#agentModelMenu'),visible('#agentModelMenu')+'&&[...document.querySelectorAll("#agentModelChoices button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'detached-model');await click('#agentProviderSetup');await until('document.querySelector("#agentModelMenu").hidden');
   row.detachedMention=await measure('#agentMention',visible('#agentNotePicker'),visible('#agentNotePicker')+'&&[...document.querySelectorAll("#agentNoteResults button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'detached-mention');await escape();await until('document.querySelector("#agentNotePicker").hidden');
   row.detachedSkill=await measure('#agentSkill',visible('#agentSkillMenu'),visible('#agentSkillMenu')+'&&[...document.querySelectorAll("#agentSkillChoices button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'detached-skill');await escape();await until('document.querySelector("#agentSkillMenu").hidden');
   await click('#agentInput');row.detachedInput=await measure('#agentInput','document.querySelector("#agentInput").value.includes("隔离输入")','document.querySelector("#agentInput").value.includes("隔离输入")','input');await ev('document.querySelector("#agentInput").value="";document.querySelector("#agentInput").dispatchEvent(new Event("input",{bubbles:true}))');await click('#agentMore');await until(visible('#agentPopout'));await click('#agentPopout');for(let i=0;i<250&&!child.isDestroyed();i++)await pause(20);assert.ok(child.isDestroyed());w=main;w.focus();w.webContents.focus();w.webContents.debugger.attach('1.3');await until(visible('#agentClose'));await click('#agentClose');await until('document.querySelector("#agentPanel").hidden||!document.querySelector("#agentPanel").getClientRects().length');console.log(path.basename(dir)+' '+pass+' '+JSON.stringify(row));
  }
 }else for(const pass of ['cold','hot']){
  const row=result[pass]={};
  row.chat=await measure('#aiFindFab',visible('#agentPanel'),visible('#agentInput')+'&&!document.querySelector("#agentInput").disabled');await shot(pass,'chat');
  await waitVisible('#agentProviderSetup');
  row.model=await measure('#agentProviderSetup',visible('#agentModelMenu'),visible('#agentModelMenu')+'&&[...document.querySelectorAll("#agentModelChoices button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'model');await click('#agentProviderSetup');await until('document.querySelector("#agentModelMenu").hidden');
  row.mention=await measure('#agentMention',visible('#agentNotePicker'),visible('#agentNotePicker')+'&&[...document.querySelectorAll("#agentNoteResults button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'mention');await escape();await until('document.querySelector("#agentNotePicker").hidden');
  row.skill=await measure('#agentSkill',visible('#agentSkillMenu'),visible('#agentSkillMenu')+'&&[...document.querySelectorAll("#agentSkillChoices button")].some(b=>!b.disabled&&b.getClientRects().length)');await shot(pass,'skill');await escape();await until('document.querySelector("#agentSkillMenu").hidden');
  await click('#agentInput');row.input=await measure('#agentInput','document.querySelector("#agentInput").value.includes("隔离输入")','document.querySelector("#agentInput").value.includes("隔离输入")','input');
  await ev('document.querySelector("#agentInput").value="";document.querySelector("#agentInput").dispatchEvent(new Event("input",{bubbles:true}))');
  await click('#agentClose');await until('getComputedStyle(document.querySelector("#agentPanel")).display==="none"||!document.querySelector("#agentPanel").getClientRects().length');
  await click('#profile');await until('document.querySelector("#accountMenu").matches(":popover-open")');
  row.settings=await measure('[data-account=settings]','document.querySelector("#dialog").open',visible('#tabAi')+'&&'+visible('.settings-content'));await shot(pass,'settings');
  if(await ev('document.querySelector("#tabAi").getAttribute("aria-selected")==="true"')){await click('#tabGeneral');await until('document.querySelector("#tabGeneral").getAttribute("aria-selected")==="true"');}
  row.aiSettingsTab=await measure('#tabAi','document.querySelector("#tabAi").getAttribute("aria-selected")==="true"',visible('#aiConsoleTabs'));await shot(pass,'ai-settings');
  if(await ev('!document.querySelector("#aiPanelSettings").hidden')){}else{await click('#aiTabSettings');await waitVisible('#aiPanelSettings');}
  row.memoryTab=await measure('#aiTabMemory',visible('#aiPanelMemory'),visible('#aiMemoryRange')+'&&'+visible('#aiRegenerateMemory'));await shot(pass,'memory');
  await click('#closeDialog');await until('!document.querySelector("#dialog").open');await pause(80);
  console.log(path.basename(dir)+' '+pass+' '+JSON.stringify(row));
 }
 fs.writeFileSync(path.join(dir,'metrics.json'),JSON.stringify(result,null,2));w.webContents.debugger.detach();app.exit(0);
}
require('../desktop/main.cjs');app.whenReady().then(run).catch(e=>{console.error(e);app.exit(1);});
