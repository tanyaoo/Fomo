(()=> {
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const dir=fs.mkdtempSync(path.join(root,'work/author-highlight-')),env={...process.env,FOMO_AUTHOR_HIGHLIGHT_DIR:dir};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:120000});if(child.error)throw child.error;process.exitCode=child.status??1;return;
}
const {app,BrowserWindow,Tray}=electron,Core=require('../dist/core.js'),dir=process.env.FOMO_AUTHOR_HIGHLIGHT_DIR,data=path.join(dir,'data'),noteId='20261230090000-0000000000000011',docId='20261230090000-0000000000000012',now='2026-12-30T07:30:00Z';
process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.FOMO_ISOLATED_TEST='1';app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(data);
const html='<p>让文字成为主角，<mark>重要的内容</mark>才值得强调。</p><p>高亮应该有辨识度，而不是抢占注意力。</p>';
const note={id:noteId,form:'note',content:'让文字成为主角，重要的内容才值得强调。',html,created:now,updated:now,images:[]};
const doc={...note,id:docId,form:'document',html:'<h1>专注写作</h1>'+html,content:'专注写作\n'+note.content};
const stateFile=path.join(data,'state.json');fs.writeFileSync(stateFile,JSON.stringify(Core.upgrade({theme:'light',display:{accentTheme:'green'},memos:[note,doc]})));
const before=JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.map(m=>({id:m.id,html:m.html,content:m.content}));
let tray;const on=Tray.prototype.on;Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return on.call(this,event,...args);};
const wait=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true),click=(w,q)=>ev(w,'document.querySelector('+JSON.stringify(q)+').click()');
async function until(check,label){for(let i=0;i<240;i++){if(await check())return;await wait(35);}throw Error('timeout '+label);}
async function host(name,exclude=[]){let w;await until(()=>w=BrowserWindow.getAllWindows().find(x=>!exclude.includes(x)&&x.webContents.getURL().endsWith('/'+name+'.html')),name);return w;}
const expected={light:'rgb(240, 229, 210)',dark:'rgb(73, 62, 50)'},evidence={};
const rgb=s=>s.match(/\d+/g).slice(0,3).map(Number);
const contrast=(a,b)=>{const l=x=>rgb(x).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const x=l(a),y=l(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
async function check(w,q,appearance,label){const code='(()=>{const e=document.querySelector('+JSON.stringify(q+' mark:not(.search-hit)')+');if(!e||!e.getClientRects().length)return null;const c=getComputedStyle(e),p=getComputedStyle(e.parentElement);return {background:c.backgroundColor,ink:c.color,originalInk:p.color,radius:c.borderTopLeftRadius,wrap:c.boxDecorationBreak,text:e.textContent}})()';await until(()=>ev(w,code),label);const m=await ev(w,code);assert.equal(m.background,expected[appearance],label);assert.equal(m.ink,m.originalInk,label+' preserves ink');assert.equal(m.radius,'3px',label+' rounded highlight');assert.equal(m.wrap,'clone',label+' line wrapping');assert.ok(contrast(m.background,m.ink)>=4.5,label+' contrast');evidence[label]=m;console.log('PASS '+label+' '+m.background+' contrast '+contrast(m.background,m.ink).toFixed(2));}
async function shot(w,name){for(let i=0;i<3;i++){try{await wait(200);w.webContents.invalidate();await w.webContents.capturePage();await wait(100);const img=await w.webContents.capturePage();if(img.isEmpty())throw Error('empty');fs.writeFileSync(path.join(dir,name+'.png'),img.toPNG());return;}catch(e){if(i===2)throw e}}}
async function selectTheme(main,theme,accent){await click(main,'#workspaceSettings');await until(()=>ev(main,'!!document.querySelector("#themeInput")?.getClientRects().length'),'settings');await ev(main,'document.querySelector("#themeInput").value='+JSON.stringify(theme)+';document.querySelector("#themeInput").dispatchEvent(new Event("change",{bubbles:true}));document.querySelector('+JSON.stringify('input[name=accent-theme][value="'+accent+'"]')+').click()');await until(()=>{const s=JSON.parse(fs.readFileSync(stateFile,'utf8'));return s.theme===theme&&s.display.accentTheme===accent},'theme save');await click(main,'#closeDialog');}
async function mode(w,q,long){if(await ev(w,'document.body.classList.contains("long-writing")')!==long)await click(w,q);await until(()=>ev(w,'document.body.classList.contains("long-writing")==='+long+'&&!document.querySelector('+JSON.stringify(q)+').disabled'),'mode');await wait(80);}
async function highlightByCommand(w,q){await ev(w,'(()=>{const e=document.querySelector('+JSON.stringify(q)+').memoEditor;e.setText("低饱和高亮和原始文字");e.restoreSelection({anchor:1,head:6});if(!e.command("highlight"))throw Error("command failed");if(!e.getHTML().includes("<mark>"))throw Error("mark missing");e.focusEnd()})()');}
app.whenReady().then(async()=>{
 const main=await host('index');main.setContentSize(1100,820);await until(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor&&!!document.querySelector("#memos .memo-content mark")'),'main');
 await wait(350);await highlightByCommand(main,'#editor');await check(main,'#editor','light','light main editor');await check(main,'#memos .memo-content','light','light note card');await shot(main,'light-notes');
 await ev(main,'memoDesktop.openNote("'+noteId+'")');const nw=await host('note');await until(()=>ev(nw,'!!document.querySelector("#noteContent mark")'),'saved note');
 await check(nw,'#noteContent','light','light note read');await click(nw,'#editNoteHere');await check(nw,'#noteEditor','light','light note edit');
 await ev(main,'memoDesktop.openNote("'+docId+'")');const dw=await host('note',[nw]);dw.setContentSize(1050,850);await until(()=>ev(dw,'document.body.classList.contains("long-writing")&&!!document.querySelector("#noteContent mark")'),'saved document');
 if(!await ev(dw,'document.body.classList.contains("note-editing")')){await check(dw,'#noteContent','light','light document read');await click(dw,'#editNoteHere');}await check(dw,'#noteEditor','light','light document edit');await shot(dw,'light-document');
 assert.ok(tray);tray.emit('click');const cw=await host('compose');await until(()=>ev(cw,'!!document.querySelector("#composeEditor")?.memoEditor'),'tray editor');await wait(250);await highlightByCommand(cw,'#composeEditor');await check(cw,'#composeEditor','light','light tray short');await mode(cw,'#writingMode',true);await check(cw,'#composeEditor','light','light tray long');
 await selectTheme(main,'dark','terracotta');for(const w of [main,nw,dw,cw])await until(()=>ev(w,'document.body.classList.contains("dark")&&document.body.dataset.accentTheme==="terracotta"'),'dark terracotta');
 await check(main,'#editor','dark','dark main editor');await check(main,'#memos .memo-content','dark','dark note card');await shot(main,'dark-notes');await check(nw,'#noteEditor','dark','dark note edit');await check(dw,'#noteEditor','dark','dark document edit');await shot(dw,'dark-document');await check(cw,'#composeEditor','dark','dark tray long');await mode(cw,'#writingMode',false);await check(cw,'#composeEditor','dark','dark tray short');
 await ev(cw,'(()=>{const e=document.querySelector("#composeEditor").memoEditor;e.restoreSelection({anchor:1,head:6});if(!e.command("highlight")||e.getHTML().includes("<mark>"))throw Error("unmark failed");if(!e.command("undo")||!e.getHTML().includes("<mark>"))throw Error("undo failed")})()');await check(cw,'#composeEditor','dark','dark undo highlight');
 assert.deepEqual(JSON.parse(fs.readFileSync(stateFile,'utf8')).memos.map(m=>({id:m.id,html:m.html,content:m.content})),before,'saved content is unchanged');
 fs.writeFileSync(path.join(dir,'metrics.json'),JSON.stringify(evidence,null,2));console.log('PASS '+Object.keys(evidence).length+' authored highlight states, saved data unchanged '+dir);app.exit(0);
}).catch(e=>{console.error(e);console.log('Evidence '+dir);app.exit(1)});
require('../desktop/main.cjs');
})()
