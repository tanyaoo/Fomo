'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
if(!process.versions.electron){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(process.env.FOMO_TEST_ELECTRON||require('electron'),['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
const {app,BrowserWindow,Tray}=require('electron');
const Core=require(path.join(root,'dist/core.js'));
fs.mkdirSync(path.join(root,'work'),{recursive:true});
const dir=fs.mkdtempSync(path.join(root,'work','dot-icon-audit-'));
process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';
app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(path.join(dir,'data'));
const now=new Date().toISOString(),doc='20261228080000-0000000000000001',short='20261228080000-0000000000000002';
const memos=[{id:doc,form:'document',content:'图标设计验收\n统一风格，保留操作语义。',html:'<h1>图标设计验收</h1><p>统一风格，保留操作语义。</p><h2>设计原则</h2><p>编辑器、菜单和侧栏保持同样的轮廓。</p>',created:now,updated:now,images:[]},{id:short,form:'note',content:'统一视觉风格 #测试/图标',html:'<p>统一视觉风格 #测试/图标</p>',created:now,updated:now,images:[]}];
fs.writeFileSync(path.join(dir,'data/state.json'),JSON.stringify(Core.upgrade({memos,theme:'light',profile:'隔离验收'})));
const errors=[];app.on('web-contents-created',(_,wc)=>wc.on('console-message',d=>{if(d.level==='error')errors.push(d.message)}));
const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
async function wait(fn,label){for(let i=0;i<200;i++){if(await fn())return;await pause(35)}throw Error('timeout '+label)}
const get=async page=>{let w;await wait(()=>w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().endsWith('/'+page+'.html')),page);return w;};
const click=(w,s)=>ev(w,'document.querySelector('+JSON.stringify(s)+').click()');
const shot=async(w,n)=>{await pause(220);fs.writeFileSync(path.join(dir,n+'.png'),(await w.webContents.capturePage()).toPNG());};
const inventory=async(w,sel)=>ev(w,'(()=>[...document.querySelectorAll('+JSON.stringify(sel)+')].filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=="hidden").map(x=>({name:x.dataset.uiIcon||x.getAttribute("class"),view:x.getAttribute("viewBox"),width:x.getBoundingClientRect().width,stroke:x.querySelector("g")?.getAttribute("stroke-width")||x.getAttribute("stroke-width"),label:x.closest("button,summary")?.getAttribute("aria-label")})))()');
const visualMetrics=async w=>ev(w,'(()=>{const names=["#addImage svg","#insertTag svg","#linkMemo svg",".sidebar-trash svg",".sidebar-bottom [data-view=review] svg","#sidebarTheme svg"];return names.map(name=>{const el=document.querySelector(name),shape=el?.querySelector("path,rect,circle"),r=el?.getBoundingClientRect(),s=shape&&getComputedStyle(shape);return {name,width:r?.width,strokeWidth:s?.strokeWidth,stroke:s?.stroke,color:s?.color,viewBox:el?.getAttribute("viewBox"),opacity:el&&getComputedStyle(el.closest(".format-tools")||el).opacity}})})()');
const opticalMetrics=async w=>ev(w,'(()=>{const nodes=[...document.querySelectorAll("#composer .format-tools button svg,.sidebar-bottom button svg")];return nodes.filter(svg=>svg.getBoundingClientRect().width>0&&svg.closest("button").getClientRects().length).map(svg=>{const b=svg.getBBox(),r=svg.getBoundingClientRect(),v=svg.viewBox.baseVal,shape=svg.querySelector("path,rect,circle"),style=getComputedStyle(shape),stroke=style.stroke==="none"?0:parseFloat(style.strokeWidth)||0,k=r.width/v.width;return {name:svg.closest("button").id||svg.closest("button").dataset.uiIcon||svg.closest("button").dataset.format||svg.closest("button").dataset.view,w:r.width,h:r.height,paintedWidth:+((b.width+stroke)*k).toFixed(2),paintedHeight:+((b.height+stroke)*k).toFixed(2),effectiveStroke:+(stroke*k).toFixed(2)}})})()');
const navFootprint=async w=>ev(w,'(()=>["short","docs"].map(k=>{const button=document.querySelector("[data-writing="+k+"]"),svg=button.querySelector("svg"),r=svg.getBoundingClientRect(),b=svg.getBBox(),v=svg.viewBox.baseVal,shape=svg.querySelector("path,rect"),stroke=parseFloat(getComputedStyle(shape).strokeWidth),k2=r.width/v.width;return {name:k,size:r.width,paintedWidth:+((b.width+stroke)*k2).toFixed(2),paintedHeight:+((b.height+stroke)*k2).toFixed(2),stroke:+(stroke*k2).toFixed(2),center:r.left+r.width/2}}))()');
function assertSameToolStyle(metrics,theme){
 const reference=metrics[0];
 for(const footer of metrics.slice(3)){
  assert.equal(footer.width,17,theme+' '+footer.name+' legible canvas');
  assert.equal(footer.strokeWidth,'1.5px',theme+' '+footer.name+' calibrated F stroke');
  assert.equal(footer.stroke,reference.stroke,theme+' '+footer.name+' ink');
  assert.equal(footer.viewBox,reference.viewBox,theme+' '+footer.name+' drawing grid');
 }
}
let tray;const on=Tray.prototype.on;Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return on.call(this,event,...args);};
require(path.join(root,'desktop/main.cjs'));
app.whenReady().then(async()=>{
 const main=await get('index');main.setContentSize(1040,860);
 await wait(()=>ev(main,'!!document.querySelector("[data-writing=docs]")&&!!document.querySelector("#sidebarTheme svg")&&!!document.querySelector("#memos .memo")'),'ready');
 await shot(main,'01-main-light');const nav=await navFootprint(main);console.log('NAV OPTICAL '+JSON.stringify(nav));
 assert.ok(Math.abs(nav[1].paintedWidth-nav[0].paintedWidth)<.5&&Math.abs(nav[1].stroke-nav[0].stroke)<.1&&Math.abs(nav[1].center-nav[0].center)<1,'document and memo symbols optically balanced: '+JSON.stringify(nav));const lightMetrics=await visualMetrics(main);assertSameToolStyle(lightMetrics,'light');console.log('LIGHT METRICS '+JSON.stringify(lightMetrics));const footprint=await opticalMetrics(main);console.log('OPTICAL METRICS '+JSON.stringify(footprint));
 const referenceStroke=footprint.find(x=>x.name==='addImage').effectiveStroke;
 for(const glyph of footprint.filter(x=>['trash','review','sidebarTheme'].includes(x.name))){
  assert.ok(glyph.paintedWidth>=13&&glyph.paintedHeight>=13&&Math.abs(glyph.effectiveStroke-referenceStroke)<.05,'calibrated optical footprint: '+JSON.stringify(glyph));
 }
 const light=await inventory(main,'#sidebar svg.fomo-ui-icon,#composer svg.fomo-ui-icon,.topbar svg.fomo-ui-icon');
 assert.ok(light.some(x=>x.name==='sidebarDocument'));assert.ok(light.some(x=>x.name==='sidebarTrash'));assert.ok(light.some(x=>x.name==='sidebarMoon'));assert.ok(light.some(x=>x.name==='sidebarReview'));
 assert.ok(light.every(x=>x.view==='0 0 18 18'&&x.stroke==='1.5'));
 const footer=await inventory(main,'#sidebar .sidebar-bottom svg');
 assert.deepEqual(footer.map(x=>x.name),['sidebarTrash','sidebarReview','sidebarMoon']);
 assert.ok(footer.every(x=>Math.abs(x.width-17)<.5),'footer glyphs use a legible 17px canvas');
 assert.ok(await ev(main,'(()=>{const centers=[...document.querySelectorAll(".sidebar-bottom>button")].map(b=>{const r=b.getBoundingClientRect();return r.x+r.width/2});return centers.length===3&&centers[1]-centers[0]>60&&Math.abs(centers[1]-centers[0]-(centers[2]-centers[1]))<1})()'),'F keeps the original evenly spaced layout');
 assert.ok(await ev(main,'[...document.querySelectorAll(".sidebar-bottom>button")].every(b=>{const a=b.getBoundingClientRect(),g=b.querySelector("svg").getBoundingClientRect();return a.width>=36&&a.height>=36&&Math.abs(a.x+a.width/2-g.x-g.width/2)<1&&Math.abs(a.y+a.height/2-g.y-g.height/2)<1})'),'footer hit targets and glyphs are centered');
 assert.equal(await ev(main,'document.querySelector("#lightboxDownload svg")?.dataset.uiIcon'), 'download');
 assert.equal(await ev(main,'document.querySelector("#editorExpandBtn svg")?.dataset.uiIcon'),'expandWriting');
 await click(main,'#sidebarTheme');await wait(()=>ev(main,'document.body.classList.contains("dark")&&!!document.querySelector("#sidebarTheme [data-ui-icon=sidebarSun]")'),'dark theme');await shot(main,'02-main-dark');const darkMetrics=await visualMetrics(main);assertSameToolStyle(darkMetrics,'dark');console.log('DARK METRICS '+JSON.stringify(darkMetrics));
 await click(main,'#sidebar .sidebar-bottom [data-view=trash]');await wait(()=>ev(main,'document.body.dataset.view==="trash"'),'footer trash click');
 await click(main,'#sidebar .sidebar-bottom [data-view=review]');await wait(()=>ev(main,'document.body.dataset.view==="review"'),'footer review click');
 await click(main,'[data-writing=short]');await wait(()=>ev(main,'document.body.dataset.view==="all"'),'return to notes');
 await click(main,'[data-writing=docs]');await wait(()=>ev(main,'!!document.querySelector(".docline")'),'documents');await shot(main,'03-documents-dark');
 await click(main,'[data-writing=libraryMenu]');await wait(()=>ev(main,'document.querySelector("#writingActions").matches(":popover-open")'),'menu');await shot(main,'04-document-menu-dark');
 await click(main,'#sidebarTheme');await wait(()=>ev(main,'!document.body.classList.contains("dark")'),'light theme');
 await ev(main,'memoDesktop.openNote("'+doc+'")');const note=await get('note');note.setContentSize(1230,760);
 await wait(()=>ev(note,'document.body.classList.contains("long-writing")&&!!document.querySelector(".writing-outline-toggle")'),'long note');
 await shot(note,'05-long-editor');await click(note,'.writing-outline-toggle');await shot(note,'05b-outline');
 const chrome=await inventory(note,'header svg.fomo-ui-icon');assert.ok(chrome.some(x=>x.name==='panel'));assert.ok(chrome.every(x=>x.view==='0 0 18 18'&&x.stroke==='1.5'));
 assert.ok(tray);tray.emit('click');Tray.prototype.on=on;
 const compose=await get('compose');compose.setContentSize(520,500);
 await wait(()=>ev(compose,'!!document.querySelector("#composeEditor")?.memoEditor&&!!document.querySelector("#pinCompose svg")'),'tray');
 await shot(compose,'06-short-tray');await click(compose,'#writingMode');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'),'long tray');compose.setContentSize(850,700);await shot(compose,'07-long-tray');
 const c=await inventory(compose,'header svg.fomo-ui-icon');
 assert.ok(c.some(x=>x.name==='compactWriting'));assert.ok(c.every(x=>x.view==='0 0 18 18'&&x.stroke==='1.5'));
 assert.deepEqual(errors,[],'no renderer errors during icon workflow');
 console.log('PASS: shared UI glyphs in light/dark sidebar, document menu, long editor and tray; screenshots: '+dir);fs.writeFileSync(path.join(dir,'audit.json'),JSON.stringify({light,chrome,c,errors},null,2));
 for(const w of BrowserWindow.getAllWindows())w.destroy();app.exit(0);
}).catch(e=>{console.error(dir,e);app.exit(1)});


}
