'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),electron=require('electron'),root=path.resolve(__dirname,'..');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,screen}=electron,Core=require('../dist/core.js');
 const dir=fs.mkdtempSync(path.join(root,'work/note-window-layout-'));process.env.MEMOFLOW_DATA_DIR=dir;app.setAppPath(root);fs.mkdirSync(path.join(dir,'data'));
 const now='2026-12-10T08:00:00Z';const state=Core.upgrade({profile:'独立窗口验证',display:{font:'harmony',fontSize:15},memos:[{id:'20261210080000-0000000000000001',content:'# 测试笔记\n'+('长文内容，验证阅读与编辑。\n'.repeat(40)),html:'',images:[],created:now,updated:now,deleted:false}]});fs.writeFileSync(path.join(dir,'data/state.json'),JSON.stringify(state));
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 async function wait(check){for(let i=0;i<160;i++){if(await check())return;await pause(35);}throw Error('Timed out');}
 async function run(){
 let main;await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});
 await wait(()=>main.webContents.executeJavaScript('!!window.memoDesktop&&!!document.querySelector("#memos .memo")'));
 await main.webContents.executeJavaScript('memoDesktop.openNote("20261210080000-0000000000000001")');
 let note;await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});
 const ev=code=>note.webContents.executeJavaScript(code,true);await wait(()=>ev('document.querySelector("#noteContent").textContent.includes("长文")'));
 assert.equal(await ev('document.querySelector("#composeNote").title'),'新建');assert.deepEqual({width:note.getBounds().width,height:note.getBounds().height},{width:Math.min(544,screen.getPrimaryDisplay().workArea.width),height:Math.min(460,screen.getPrimaryDisplay().workArea.height)});console.log('PASS: new note windows match default tray compose dimensions');
 for(const width of [360,700])for(const dark of [false,true]){
 note.setContentSize(width,720);await ev(`document.body.classList.toggle('dark',${dark})`);await pause(50);
 const r=await ev(`(()=>{const c=document.querySelector('.note-window-content'),r=c.getBoundingClientRect();return {left:r.left,right:innerWidth-r.right,bottom:innerHeight-r.bottom,font:getComputedStyle(document.querySelector('#noteContent')).fontSize,overflow:document.documentElement.scrollWidth>innerWidth,pin:document.querySelector('#floatNote svg')?.dataset.chromeIcon==='pin'&&document.querySelector('#floatNote path').getAttribute('d')===new DOMParser().parseFromString(MemoEditor.writingHeaderIcon('pin'),'text/html').querySelector('path').getAttribute('d')};})()`);
 assert.ok(r.left>=10&&r.right>=10&&r.bottom>=14,JSON.stringify(r));assert.equal(r.font,'15px');assert.equal(r.overflow,false);assert.ok(r.pin);
 }
 const timestamp=await ev(`(()=>{const date=document.querySelector('#noteDate'),card=document.querySelector('.note-window-content'),r=date.getBoundingClientRect(),c=card.getBoundingClientRect(),s=getComputedStyle(date);return {inside:card.contains(date)&&r.left>=c.left&&r.top>=c.top&&r.bottom<=c.bottom,size:s.fontSize,weight:s.fontWeight,color:s.color,header:document.querySelector('#noteWindowTitle').textContent};})()`);
 assert.ok(timestamp.inside);assert.equal(timestamp.size,'12px');assert.equal(timestamp.weight,'400');assert.equal(timestamp.header,'');assert.notEqual(timestamp.color,await ev('getComputedStyle(document.querySelector("#noteContent")).color'));console.log('PASS: timestamp is small muted metadata inside the card and is not repeated in the title bar');
 console.log('PASS: card margins, shared typography, pin icon and no overflow at narrow/wide sizes in both themes');
 await ev('document.body.classList.remove("dark");document.querySelector("#editNoteHere").click()');
 assert.ok(await ev('document.body.classList.contains("note-editing")'));
 const bar=await ev(`(()=>{const b=getComputedStyle(document.querySelector('#noteFormatBar')),s=getComputedStyle(document.querySelector('#saveNote'));return {border:b.borderTopWidth,radius:s.borderRadius,height:s.height,icons:['noteTag','noteImage','noteList','noteNumber','saveNote'].every(id=>document.querySelector('#'+id+' path')?.getAttribute('d')===new DOMParser().parseFromString(memoIcons[document.querySelector('#'+id).dataset.icon],'text/html').querySelector('path')?.getAttribute('d'))};})()`);
 assert.equal(bar.border,'0px');assert.equal(bar.radius,'6px');assert.equal(bar.height,'28px');assert.ok(bar.icons);console.log('PASS: direct Edit button opens the editor with shared icons, rectangular send button and no toolbar divider');
 fs.writeFileSync(path.join(dir,'editing.png'),(await note.webContents.capturePage()).toPNG());
 await ev('document.querySelector("#cancelNote").click();document.querySelector(".writing-discard-dialog [data-confirm-discard]")?.click()');
 await wait(()=>ev('!document.body.classList.contains("note-editing")&&!document.querySelector("#saveNote").disabled'));
 const bounds=note.getBounds();await ev('document.querySelector("#noteWritingMode").click()');await wait(()=>ev('document.body.classList.contains("long-writing")'));
 assert.ok(await ev('document.body.classList.contains("note-editing")&&!document.querySelector("#writingReadEdit").getClientRects().length&&!document.querySelector("#saveNote").getClientRects().length'));
 assert.ok(await ev('document.body.classList.contains("note-editing")&&document.querySelector("#noteEditor").textContent.includes("长文")'));
 const layout=await ev(`(()=>{const r=document.querySelector('#noteEditor').getBoundingClientRect();return {width:r.width,center:(r.left+r.right)/2,viewport:innerWidth};})()`);assert.ok(layout.width<=680.1,JSON.stringify(layout));assert.ok(Math.abs(layout.center-layout.viewport/2)<2,JSON.stringify(layout));
 const quietPage=await ev(`(()=>{const card=document.querySelector('.note-window-content'),s=getComputedStyle(card),meta=document.querySelector('.note-reading-meta'),date=document.querySelector('#noteDate'),editor=document.querySelector('#noteEditor').getBoundingClientRect();return {background:s.backgroundColor,radius:s.borderRadius,shadow:s.boxShadow,border:s.borderWidth,rowHidden:!meta.getClientRects().length,dateHidden:!date.getClientRects().length,start:editor.top-card.getBoundingClientRect().top,expected:parseFloat(s.paddingTop)};})()`);assert.equal(quietPage.background,'rgba(0, 0, 0, 0)');assert.equal(quietPage.radius,'0px');assert.equal(quietPage.shadow,'none');assert.equal(quietPage.border,'0px');assert.ok(quietPage.rowHidden&&quietPage.dateHidden&&Math.abs(quietPage.start-quietPage.expected)<2,JSON.stringify(quietPage));console.log('PASS: long writing starts with its document without an empty date row or card border');
 fs.writeFileSync(path.join(dir,'long-writing.png'),(await note.webContents.capturePage()).toPNG());
 await ev('document.querySelector(".writing-window-tools summary").click()');
 await wait(()=>ev('!!document.querySelector(".writing-document-meta time[data-document-time=created]")?.getClientRects().length'));
 const info=await ev('(()=>{const a=document.querySelector(".writing-document-meta time[data-document-time=created]"),b=document.querySelector(".writing-document-meta time[data-document-time=updated]");return {created:a.dateTime,updated:b.dateTime,date:a.textContent,visible:!!a.getClientRects().length}})()');assert.equal(Date.parse(info.created),Date.parse(now));assert.equal(Date.parse(info.updated),Date.parse(now));assert.ok(info.date&&info.visible);
 fs.writeFileSync(path.join(dir,'long-writing-more.png'),(await note.webContents.capturePage()).toPNG());
 const longSize=note.getContentSize();note.setContentSize(380,700);await ev('document.body.classList.add("dark")');await pause(120);assert.ok(await ev('(()=>{const m=document.querySelector(".writing-window-tools>div").getBoundingClientRect(),d=document.querySelector(".writing-document-meta").getBoundingClientRect();return m.left>=0&&m.right<=innerWidth+1&&d.width<=m.width&&!document.querySelector("#noteDate").getClientRects().length})()'));fs.writeFileSync(path.join(dir,"long-writing-more-dark.png"),(await note.webContents.capturePage()).toPNG());note.setContentSize(...longSize);await ev('document.body.classList.remove("dark")');
 await ev('document.querySelector(".writing-window-tools summary").click()');
 console.log('PASS: created and modified times are accessible in the existing more menu');
 await ev('document.querySelector("#noteWritingMode").click()');await wait(()=>ev('!document.body.classList.contains("long-writing")'));const restored=note.getBounds(),screenArea=screen.getDisplayMatching(bounds).workArea;assert.equal(restored.width,Math.min(bounds.width,screenArea.width));assert.equal(restored.height,Math.min(bounds.height,screenArea.height));assert.ok(await ev('!!document.querySelector("#noteDate").getClientRects().length'));console.log('PASS: long mode opens existing notes directly for editing with centered 680px content and restores previous bounds and compact timestamp');
 await ev('document.querySelector("#composeNote").click()');let compose;await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html'));return compose;});
 await wait(()=>!compose.webContents.isLoading());await wait(()=>compose.webContents.executeJavaScript('!!document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));assert.ok(await ev('document.querySelector("#noteWritingMode svg")&&document.querySelector("#noteWritingMode").textContent.trim()===""'));const n=note.getBounds(),c=compose.getBounds(),area=screen.getDisplayMatching(n).workArea;assert.equal(c.x,Math.min(Math.max(n.x+n.width+12,area.x),area.x+area.width-c.width));assert.ok(compose!==main&&compose!==note);
 const ce=code=>compose.webContents.executeJavaScript(code,true);
 assert.ok(await ce('!!document.querySelector("#writingMode svg")&&document.querySelector("#writingMode").textContent.trim()===""'));
 await ce('document.querySelector("#writingMode").click()');await wait(()=>ce('document.body.classList.contains("long-writing")'));
 assert.ok(await ce('!!document.querySelector("#writingMode svg")&&document.querySelector("#writingMode").textContent.trim()===""'));
 await ce('document.querySelector("#writingMode").click()');await wait(()=>ce('!document.body.classList.contains("long-writing")'));
 for(const [w,id] of [[note,'#noteWritingMode'],[compose,'#writingMode']]){const glyph=await w.webContents.executeJavaScript(`(()=>{const b=document.querySelector('${id}'),s=b.querySelector('svg').getBoundingClientRect(),r=b.getBoundingClientRect();return {width:s.width,height:s.height,hit:r.width};})()`);assert.equal(glyph.width,12);assert.equal(glyph.height,12);assert.ok(glyph.hit>=28);}console.log('PASS: mode glyphs are 12px in both windows and retain their full button hit areas');
 console.log('PASS: both composer modes use semantic icon buttons without visible mode labels');console.log('PASS: quick record opens a separate composer beside the note, clamped to available screen');
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'data/state.json'))).memos,state.memos);console.log('PASS: browsing and switching modes preserve saved content');console.log('Evidence: '+dir);app.exit(0);
 }
 require('../desktop/main.cjs');app.whenReady().then(run).catch(e=>{console.error(e);app.exit(1);});
}
