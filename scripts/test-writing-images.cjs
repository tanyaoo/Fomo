'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,Tray}=electron,Core=require('../dist/core.js'),remote=require('../desktop/clipboard-image.cjs');
 const dir=fs.mkdtempSync(path.join(root,'work/writing-images-'));process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));fs.mkdirSync(path.join(dir,'data'));
 const now=new Date().toISOString(),id='20261230090000-0000000000000001',gif='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
 fs.writeFileSync(path.join(dir,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,form:'document',content:'原文',html:'<p>原文</p>',images:[],created:now,updated:now}]})));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
 async function wait(f,label){for(let i=0;i<250;i++){if(await f())return;await pause(30);}throw Error('timeout: '+label);}
 async function host(name){let w;await wait(()=>w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().includes('/'+name+'.html')),name);return w;}
 let tray;const captureTray=Tray.prototype.on;Tray.prototype.on=function(event,...args){if(event==='click')tray=this;return captureTray.call(this,event,...args);};
 let calls=[];const actualDownload=remote.download;remote.download=async url=>{calls.push(url);if(url==='https://example.com/image.png')return gif;throw Error('fixture unavailable');};
 const paste=(w,sel,html,plain,withFile=false)=>ev(w,'(()=>{const root=document.querySelector('+JSON.stringify(sel)+'),data=new DataTransfer();data.setData("text/html",'+JSON.stringify(html)+');data.setData("text/plain",'+JSON.stringify(plain)+');if('+withFile+')data.items.add(new File([Uint8Array.from(atob('+JSON.stringify(gif.split(',')[1])+'),c=>c.charCodeAt(0))],"fixture.gif",{type:"image/gif"}));root.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));return true})()');
 app.whenReady().then(async()=>{
  const main=await host('index');await wait(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor&&!!document.querySelector("#formatToggle").onclick'),'main editor');
  const formatMetrics=id=>{const p=document.querySelector(id),r=p.getBoundingClientRect(),s=getComputedStyle(p);return {w:r.width,h:r.height,padding:s.padding,gap:s.gap,background:s.backgroundColor,radius:s.borderRadius,icons:[...p.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>{const svg=b.querySelector('svg'),style=getComputedStyle(svg),br=b.getBoundingClientRect();return {format:b.dataset.format,svg:svg.outerHTML,w:br.width,h:br.height,fill:style.fill,stroke:style.stroke}})}};
  const measureFormat='('+formatMetrics.toString()+')';
  await ev(main,'document.querySelector("#formatToggle").click()');await wait(()=>ev(main,'!document.querySelector("#formatPopover").hidden'),'main format popup');
  const mainFormats=await ev(main,measureFormat+'("#formatPopover")');
  await ev(main,'document.querySelector("#formatToggle").click()');
  assert.deepEqual(mainFormats.icons.map(i=>i.format),['bold','underline','highlight']);
  await ev(main,'document.querySelector("#editor").memoEditor.setText("");document.querySelector("#editor").memoEditor.focusEnd()');
  const rich='<p><strong>前文</strong></p><p><img src="'+gif+'"></p><p>后文</p>';
  await paste(main,'#editor',rich,'前文\n后文');
  await wait(()=>ev(main,'document.querySelector("#editor").memoEditor.getImageIndexes().length===1'),'main embedded paste');
  assert.ok(await ev(main,'(()=>{const h=document.querySelector("#editor").memoEditor.getHTML();return h.includes("<strong>前文</strong>")&&h.indexOf("前文")<h.indexOf("data-image-index")&&h.indexOf("data-image-index")<h.indexOf("后文")})()'));
  await ev(main,'document.querySelector("#editor").memoEditor.command("undo")');
  assert.equal(await ev(main,'document.querySelector("#editor").memoEditor.getImageIndexes().length'),0);
  await ev(main,'document.querySelector("#editor").memoEditor.command("redo")');
  assert.equal(await ev(main,'document.querySelector("#editor").memoEditor.getImageIndexes().length'),1);
  // The note-card viewer and both writing windows use one shared modal and style.
  const viewerStyle=()=>{const d=document.querySelector('#lightbox'),stage=d.querySelector('.lightbox-stage'),bar=d.querySelector('.lightbox-bar');return {bg:getComputedStyle(d).backgroundColor,backdrop:getComputedStyle(d,'::backdrop').backgroundColor,stage:getComputedStyle(stage).backgroundColor,padding:getComputedStyle(stage).padding,bar:getComputedStyle(bar).backgroundColor,radius:getComputedStyle(bar).borderRadius,height:getComputedStyle(bar).height}};
  const styleExpression='('+viewerStyle.toString()+')()';
  await ev(main,'document.querySelector("#editor .editor-inline-image").dispatchEvent(new MouseEvent("dblclick",{bubbles:true,cancelable:true}))');
  await wait(()=>ev(main,'document.querySelector("#lightbox[open] #lightboxImage")?.naturalWidth===1'),'main shared preview');
  const mainStyle=await ev(main,styleExpression);
  assert.equal(mainStyle.bg,'rgba(0, 0, 0, 0)');assert.equal(mainStyle.stage,'rgba(0, 0, 0, 0.58)');assert.equal(mainStyle.backdrop,'rgba(0, 0, 0, 0)');
  await ev(main,'document.querySelector("#lightbox .lightbox-stage").click()');
  await wait(()=>ev(main,'!document.querySelector("#lightbox").open'),'main preview closes');
  // Capture internal mixed copy without touching the user's system clipboard.
  const copied=await ev(main,'(()=>{const e=document.querySelector("#editor"),data=new DataTransfer();e.memoEditor.selectAll();e.dispatchEvent(new ClipboardEvent("copy",{clipboardData:data,bubbles:true,cancelable:true}));return data.getData("text/html")})()');
  assert.ok(copied.includes('data:image/gif')&&!copied.includes('data-image-index'),copied);
  await ev(main,'memoDesktop.openNote("'+id+'")');const note=await host('note');await wait(()=>ev(note,'document.querySelector("#noteEditor")?.getAttribute("contenteditable")==="true"'),'note editable');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.setText("");document.querySelector("#noteEditor").memoEditor.focusEnd()');
  await paste(note,'#noteEditor','<p>文件前</p><p><img src="file:///old/picture.png"></p><p>文件后</p>','文件前\n文件后',true);
  await wait(()=>ev(note,'document.querySelector("#noteEditor").memoEditor.getImageIndexes().length===1'),'clipboard file');
  assert.ok(await ev(note,'document.querySelector("#noteEditor").memoEditor.getText().includes("文件后")'));
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd()');
  await paste(note,'#noteEditor','<p>远程前</p><p><img src="https://example.com/image.png"></p><p>远程后</p>','远程前\n远程后');
  await wait(()=>ev(note,'document.querySelector("#noteEditor").memoEditor.getImageIndexes().length===2'),'remote through bridge');
  assert.deepEqual(calls,['https://example.com/image.png']);
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd()');
  await paste(note,'#noteEditor','<p>缺图前</p><p><img src="https://example.com/missing.png"></p><p>缺图后</p>','缺图前\n缺图后');
  await wait(()=>ev(note,'document.querySelector("#noteEditor").memoEditor.getText().includes("缺图后")'),'failed image keeps text');
  assert.equal(await ev(note,'document.querySelector("#noteEditor").memoEditor.getImageIndexes().length'),2);
  assert.ok((await ev(note,'document.querySelector("#noteWindowStatus").textContent')).includes('1 张图片无法读取'));
  // Foreign HTML has whitespace between blocks, unlike Fomo's compact persisted HTML.
  // Both supported and inaccessible images must leave ordinary paragraph spacing intact.
  await ev(note,'document.querySelector("#noteEditor").memoEditor.setText("");document.querySelector("#noteEditor").memoEditor.focusEnd()');
  const external='<div>\n  <p><strong>第一段</strong></p>\n  <p>第二段</p>\n  <figure>\n    <div><img src="https://example.com/missing.png"></div>\n    <figcaption>图片说明</figcaption>\n  </figure>\n  <h2>小标题</h2>\n  <div><p>第三段</p></div>\n  <p><br></p>\n  <p>第四段</p>\n</div>';
  await paste(note,'#noteEditor',external,'第一段\n第二段\n图片说明\n小标题\n第三段\n\n第四段');
  await wait(()=>ev(note,'document.querySelector("#noteEditor").memoEditor.getText().includes("第四段")'),'external layout');
  const normalized=await ev(note,'document.querySelector("#noteEditor").memoEditor.getHTML()');
  assert.equal(normalized,'<p><strong>第一段</strong></p><p>第二段</p><p>图片说明</p><h2>小标题</h2><p>第三段</p><p></p><p>第四段</p>',normalized);
  // The actual Notion clipboard had implicit closing p tags, CRLF between some
  // blocks, no image files and attachment: URLs in both HTML and custom MIME.
  await ev(note,'document.querySelector("#noteEditor").memoEditor.setText("");document.querySelector("#noteEditor").memoEditor.focusEnd()');
  const notion='<p><strong>摘要：</strong>示例一\r\n<p>示例二</p>\r\n<p>示例三<p>示例四</p>\r\n<hr>\r\n<h2>标题</h2>\r\n<p>原图前<p><img src="attachment:00000000-0000-0000-0000-000000000000:chart.png" alt="chart.png"></p>\r\n<p>图一说明<p>中间<p><img src="attachment:00000000-0000-0000-0000-000000000001:chart2.png" alt="chart2.png"></p>\r\n<p>图二说明<p>末段';
  await paste(note,'#noteEditor',notion,'摘要：示例一\n示例二\n示例三\n示例四\n标题\n原图前\n图一说明\n中间\n图二说明\n末段');
  await wait(()=>ev(note,'document.querySelector("#noteEditor").memoEditor.getText().includes("末段")'),'Notion attachment layout');
  const notionResult=await ev(note,'(()=>{const e=document.querySelector("#noteEditor");return {html:e.memoEditor.getHTML(),status:document.querySelector("#noteWindowStatus").textContent,blocks:[...e.children].map(n=>({text:n.textContent.trim(),height:n.getBoundingClientRect().height,margin:getComputedStyle(n).marginBottom}))}})()');
  assert.equal(notionResult.html,'<p><strong>摘要：</strong>示例一</p><p>示例二</p><p>示例三</p><p>示例四</p><hr><h2>标题</h2><p>原图前</p><p>[图片待补]</p><p>图一说明</p><p>中间</p><p>[图片待补]</p><p>图二说明</p><p>末段</p>',JSON.stringify(notionResult));
  assert.match(notionResult.status,/Notion 未提供 2 张原图/);
  const paragraphs=notionResult.blocks.filter(x=>x.text.startsWith('示例'));assert.equal(paragraphs.length,3);assert.equal(new Set(paragraphs.map(x=>x.margin)).size,1);
  await pause(100);fs.writeFileSync(path.join(dir,'notion-paste.png'),(await note.webContents.capturePage()).toPNG());
  // An individual image copied with the actual OS image format can replace
  // the marked position without changing the surrounding text or adding blank blocks.
  await ev(note,'(()=>{const e=document.querySelector("#noteEditor").memoEditor;e.setHTML("<p>前文</p><p>[图片待补]</p><p>后文</p>");e.restoreSelection({anchor:5,head:11});e.focus()})()');
  await paste(note,'#noteEditor','','',true);
  await wait(()=>ev(note,'document.querySelector("#noteEditor").memoEditor.getImageIndexes().length===1'),'replace attachment marker by actual image');
  assert.match(await ev(note,'document.querySelector("#noteEditor").memoEditor.getHTML()'),/^<p>前文<\/p><p><img data-image-index="\d+"[^>]*><\/p><p>后文<\/p>$/);
  await ev(note,'document.querySelector("#noteEditor .editor-inline-image").dispatchEvent(new MouseEvent("dblclick",{bubbles:true,cancelable:true}))');
  await wait(()=>ev(note,'document.querySelector("#lightbox[open] #lightboxImage")?.naturalWidth===1'),'note shared preview');
  assert.deepEqual(await ev(note,styleExpression),mainStyle);
  await ev(note,'document.querySelector("#lightbox .lightbox-stage").click()');
  await wait(()=>ev(note,'!document.querySelector("#lightbox").open'),'note preview closes');
  assert.ok(tray);tray.emit('click');const compose=await host('compose');await wait(()=>ev(compose,'document.querySelector("#composeEditor")?.getAttribute("contenteditable")==="true"'),'compose editable');
  await ev(compose,'document.querySelector("#boldCompose").click()');await wait(()=>ev(compose,'!document.querySelector("#composeFormatPopover").hidden'),'tray format popup');
  const trayFormats=await ev(compose,measureFormat+'("#composeFormatPopover")');
  assert.deepEqual(trayFormats.icons,mainFormats.icons,'same controls, icons, hit areas and icon colors');
  for(const key of ['w','h'])assert.ok(Math.abs(trayFormats[key]-mainFormats[key])<2,JSON.stringify({mainFormats,trayFormats}));
  assert.equal(trayFormats.background,mainFormats.background);assert.equal(trayFormats.radius,mainFormats.radius);
  await pause(160);
  assert.ok(await ev(compose,'document.querySelector("#boldCompose").getAttribute("aria-expanded")==="true"&&getComputedStyle(document.querySelector("#boldCompose")).backgroundColor!=="rgba(0, 0, 0, 0)"'));
  console.log('PASS: quick capture Aa uses the same three commands, SVG icons, hit areas, popup dimensions and surface as the workspace');
  await pause(100);fs.writeFileSync(path.join(dir,'tray-format-match.png'),(await compose.webContents.capturePage()).toPNG());
  await ev(compose,'document.querySelector("#boldCompose").click()');
  await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'),'long mode');
  const graphic=await ev(compose,'(()=>{const c=document.createElement("canvas");c.width=1200;c.height=600;const x=c.getContext("2d");x.fillStyle="#f8f8f8";x.fillRect(0,0,1200,600);x.strokeStyle="#39754e";x.lineWidth=5;x.beginPath();x.moveTo(40,480);x.lineTo(320,300);x.lineTo(600,410);x.lineTo(1150,100);x.stroke();return c.toDataURL()})()');
  await paste(compose,'#composeEditor','<p>图表前</p><p><img src="'+graphic+'" /></p><p>图表后</p>','图表前\n图表后');
  await wait(()=>ev(compose,'document.querySelector("#composeEditor").memoEditor.getImageIndexes().length===1'),'compose paste');
  const captionState=await ev(compose,'(()=>{const b=document.querySelector(".writing-caption-edit");b.click();const f=document.querySelector(".writing-caption-input"),s=getComputedStyle(f);f.value="示例图表说明";f.dispatchEvent(new Event("input"));return {focused:document.activeElement===f,inline:!document.querySelector(".writing-inline-field"),center:s.textAlign,background:s.backgroundColor,size:s.fontSize}})()');
  assert.deepEqual(captionState,{focused:true,inline:true,center:'center',background:'rgba(0, 0, 0, 0)',size:'12px'});
  await ev(compose,'document.querySelector(".writing-caption-input").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}))');
  assert.ok(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML().includes(\'alt="示例图表说明"\')'));
  await ev(compose,'document.querySelector(".writing-caption-edit").click();document.querySelector(".writing-caption-input").value="取消";document.querySelector(".writing-caption-input").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true,cancelable:true}))');
  assert.equal(await ev(compose,'document.querySelector(".writing-caption-edit").textContent'),'示例图表说明');
  await pause(100);fs.writeFileSync(path.join(dir,'caption.png'),(await compose.webContents.capturePage()).toPNG());
  await ev(compose,'document.querySelector(".editor-inline-image").dispatchEvent(new MouseEvent("dblclick",{bubbles:true,cancelable:true}))');
  await wait(()=>ev(compose,'document.querySelector("#lightbox[open] #lightboxImage")?.naturalWidth===1200'),'preview loaded');
  const before=await ev(compose,'parseFloat(document.querySelector("#lightbox[open] #lightboxImage").style.width)');
  await ev(compose,'document.querySelector("#lightbox[open] #lightboxZoomIn").click()');
  await wait(async()=>await ev(compose,'parseFloat(document.querySelector("#lightbox[open] #lightboxImage").style.width)')>before,'shared animated zoom');
  assert.deepEqual(await ev(compose,styleExpression),mainStyle);
  await ev(compose,'document.querySelector("#lightboxReset").click();document.querySelector("#lightboxImage").dispatchEvent(new PointerEvent("pointerenter",{bubbles:true}))');
  await pause(250);fs.writeFileSync(path.join(dir,'shared-preview-light.png'),(await compose.webContents.capturePage()).toPNG());
  await ev(compose,'document.body.classList.add("dark")');
  assert.deepEqual(await ev(compose,styleExpression),mainStyle);
  await pause(150);fs.writeFileSync(path.join(dir,'shared-preview-dark.png'),(await compose.webContents.capturePage()).toPNG());
  await ev(compose,'document.body.classList.remove("dark")');
  await pause(100);fs.writeFileSync(path.join(dir,'preview.png'),(await compose.webContents.capturePage()).toPNG());
  compose.focus();await pause(150);
  compose.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});compose.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
  await wait(()=>!compose.isDestroyed()&&ev(compose,'!document.querySelector("#lightbox").open'),'Escape closes only the preview');
  assert.ok(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML().includes("示例图表说明")'));
  await ev(compose,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>{const state=JSON.parse(fs.readFileSync(path.join(dir,'data/state.json'),'utf8'));return state.memos.some(m=>m.content.includes('图表前')&&m.images[0]===graphic&&m.html.includes('alt="示例图表说明"'));},'caption and image saved');

  // Exercise the same pointer gestures used in the actual Windows window.
  await wait(()=>ev(compose,'document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"&&!document.querySelector("#imageCompose").disabled'),'previous save settled');
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("");document.querySelector("#composeEditor").memoEditor.focusEnd()');
  const fixtures=await ev(compose,`[["#e9ece8",480,160],["#d2e3d6",420,210]].map(([color,w,h])=>{const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.fillStyle=color;x.fillRect(0,0,w,h);x.fillStyle="#39754e";x.fillRect(20,20,w-40,3);return c.toDataURL()})`);
  await paste(compose,'#composeEditor','<p>布局前</p><p><img src="'+fixtures[0]+'"></p><p><img src="'+fixtures[1]+'"></p><p>布局后</p>','布局前\\n布局后');
  await wait(()=>ev(compose,'document.querySelectorAll("#composeEditor .editor-inline-image").length===2'),'two images for layout');
  compose.focus();await pause(150);
  let mouseHeld=false;const mouse=async(type,x,y)=>{if(type==='mouseDown')mouseHeld=true;if(type==='mouseUp')mouseHeld=false;compose.webContents.sendInputEvent({type,x:Math.round(x),y:Math.round(y),...(type==='mouseDown'||type==='mouseUp'?{button:'left',clickCount:1}:mouseHeld?{modifiers:['leftButtonDown']}:{} )});await pause(55);};
  const geom=()=>ev(compose,`[...document.querySelectorAll("#composeEditor .writing-image-frame")].map(f=>{const i=f.querySelector("img").getBoundingClientRect(),h=f.querySelector(".writing-image-resize").getBoundingClientRect(),row=f.parentElement.getBoundingClientRect();return {x:i.x,y:i.y,w:i.width,h:i.height,hx:h.x+h.width/2,hy:h.y+h.height/2,rowW:row.width,opacity:getComputedStyle(f.querySelector(".writing-caption-edit")).opacity}})`);
  await mouse('mouseMove',10,12);await pause(160);let g=await geom();assert.equal(g[0].opacity,'0','empty caption invisible away from image');
  await mouse('mouseMove',g[0].x+g[0].w/2,g[0].y+g[0].h/2);await pause(160);g=await geom();assert.equal(g[0].opacity,'1','empty caption shown on image hover');
  // A pointer gesture handler must not swallow the user's existing double-click preview.
  const px=Math.round(g[0].x+g[0].w/2),py=Math.round(g[0].y+g[0].h/2);
  for(const count of [1,2]){compose.webContents.sendInputEvent({type:'mouseDown',x:px,y:py,button:'left',clickCount:count});compose.webContents.sendInputEvent({type:'mouseUp',x:px,y:py,button:'left',clickCount:count});await pause(50);}
  await wait(()=>ev(compose,'document.querySelector("#lightbox")?.open'),'real double click still opens preview');
  compose.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});compose.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await wait(()=>ev(compose,'!document.querySelector("#lightbox").open'),'real preview closes');
  await mouse('mouseMove',px,py);await pause(150);g=await geom();
  const beforeWidth=g[0].w;
  await mouse('mouseMove',g[0].hx,g[0].hy);await mouse('mouseDown',g[0].hx,g[0].hy);await mouse('mouseMove',g[0].hx-160,g[0].hy-50);await mouse('mouseUp',g[0].hx-160,g[0].hy-50);
  await wait(()=>ev(compose,'/data-image-width=/.test(document.querySelector("#composeEditor").memoEditor.getHTML())'),'resize persists');
  g=await geom();assert.ok(g[0].w<beforeWidth*.85,JSON.stringify(g));
  const start={x:g[1].x+g[1].w*.5,y:g[1].y+g[1].h*.5},target={x:g[0].x+g[0].w+4,y:g[0].y+g[0].h*.5};
  await mouse('mouseMove',start.x,start.y);await mouse('mouseDown',start.x,start.y);await mouse('mouseMove',target.x,target.y);
  await wait(()=>ev(compose,'document.querySelector(".writing-image-drop-indicator")?.dataset.direction==="vertical"'),'same-row drop indicator');
  await pause(100);fs.writeFileSync(path.join(dir,'image-drop-guide.png'),(await compose.webContents.capturePage()).toPNG());
  await mouse('mouseUp',target.x,target.y);
  await wait(()=>ev(compose,'document.querySelector("#composeEditor .writing-image-row")?.querySelectorAll("img.editor-inline-image").length===2'),'image joins row');
  g=await geom();assert.ok(Math.abs(g[0].y-g[1].y)<2&&g[1].x>g[0].x+g[0].w&&Math.abs(g[0].w-g[1].w)>20&&Math.abs(g[0].h-g[1].h)<1&&Math.abs(g[0].w+g[1].w+12-g[0].rowW)<2,JSON.stringify(g));
  const rowHtml=await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML()');
  assert.match(rowHtml,/<p><img[^>]*data-image-width="50"[^>]*><img[^>]*data-image-width="50"[^>]*><\/p>/);
  assert.ok(!await ev(compose,'!!document.querySelector(".writing-image-drop-indicator")'));
  await mouse('mouseMove',10,12);await pause(160);fs.writeFileSync(path.join(dir,'image-layout-row.png'),(await compose.webContents.capturePage()).toPNG());
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.command("undo")');
  assert.equal(await ev(compose,'document.querySelectorAll("#composeEditor .writing-image-row").length'),0,'one undo removes grouping');
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.command("redo")');
  assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML()'),rowHtml,'redo restores same image order and width');

  // Move a picture back out of the row using the horizontal block insertion guide.
  g=await geom();const last=await ev(compose,'(()=>{const p=[...document.querySelectorAll("#composeEditor p")].find(p=>p.textContent.trim()==="布局后"),r=p.getBoundingClientRect();return {x:r.left+r.width/2,y:r.bottom-1}})()');
  const second={x:g[1].x+g[1].w/2,y:g[1].y+g[1].h/2};
  await mouse('mouseMove',second.x,second.y);await mouse('mouseDown',second.x,second.y);await mouse('mouseMove',last.x,last.y);
  await wait(()=>ev(compose,'document.querySelector(".writing-image-drop-indicator")?.dataset.direction==="horizontal"'),'vertical move shows horizontal line');
  await compose.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});await compose.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});await mouse('mouseUp',last.x,last.y);
  assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML()'),rowHtml,'Escape cancels move without losing image');
  await mouse('mouseMove',second.x,second.y);await mouse('mouseDown',second.x,second.y);await mouse('mouseMove',last.x,last.y);
  await wait(()=>ev(compose,'document.querySelector(".writing-image-drop-indicator")?.dataset.direction==="horizontal"'),'horizontal guide on repeat drag');
  await mouse('mouseUp',last.x,last.y);
  await wait(()=>ev(compose,'!document.querySelector("#composeEditor .writing-image-row")'),'drop image below text');
  const moved=await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML()');assert.match(moved,/<p>布局后<\/p><p><img[^>]*><\/p>/);
  await ev(compose,'document.querySelector("#composeEditor").memoEditor.command("undo")');assert.equal(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML()'),rowHtml);
  // Both image captions remain independent after grouping.
  await ev(compose,'(()=>{const frames=[...document.querySelectorAll("#composeEditor .writing-image-frame")];frames.forEach((frame,i)=>{frame.querySelector(".writing-caption-edit").click();const f=frame.querySelector(".writing-caption-input");f.value="说明"+(i+1);f.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}))})})()');
  const captions=await ev(compose,'[...document.querySelectorAll("#composeEditor .writing-image-frame .writing-caption-edit")].map(x=>x.textContent)');assert.deepEqual(captions,['说明1','说明2']);
  await mouse('mouseMove',10,12);await pause(150);fs.writeFileSync(path.join(dir,'image-layout-captions.png'),(await compose.webContents.capturePage()).toPNG());
  // Portable Markdown and rich HTML retain dimensions and two-image row.
  const Markdown=require('../src/writing-markdown.cjs'),tmpImages=fixtures;
  const canonical=rowHtml.replace(/data-image-index="\d+"/g,(_m,i)=>'data-image-index="'+(rowHtml.slice(0,i).match(/data-image-index=/g)||[]).length+'"');
  const exported=Markdown.toMarkdown(canonical,{images:tmpImages});assert.match(exported,/fomo-width:/);
  const imported=Markdown.fromMarkdown(exported,{tables:true});assert.equal(imported.images.length,2);assert.match(imported.html,/<p><img[^>]*data-image-width="\d+"[^>]*><img[^>]*data-image-width="\d+"[^>]*><\/p>/);
  await ev(compose,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>{const state=JSON.parse(fs.readFileSync(path.join(dir,'data/state.json'),'utf8'));return state.memos.some(m=>m.content.includes('布局前')&&m.images.length===2&&m.images.every((src,i)=>src===fixtures[i])&&/data-image-width/.test(m.html));},'layout saved without changing original image bytes');
  const savedLayout=JSON.parse(fs.readFileSync(path.join(dir,'data/state.json'),'utf8')).memos.find(m=>m.content.includes('布局前'));
  assert.match(savedLayout.html,/alt="说明1"/);assert.match(savedLayout.html,/alt="说明2"/);
  await wait(()=>ev(compose,'document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"&&!document.querySelector("#imageCompose").disabled'),'layout save settled');
  await ev(main,'memoDesktop.openNote('+JSON.stringify(savedLayout.id)+')');
  let reopened;await wait(async()=>{for(const candidate of BrowserWindow.getAllWindows().filter(w=>w.webContents.getURL().includes('/note.html'))){if(await ev(candidate,'document.querySelector("#noteEditor")?.memoEditor?.getText().includes("布局前")')){reopened=candidate;return true;}}return false;},'reopen saved layout in actual note window');
  const reopenedLayout=await ev(reopened,'(()=>{const e=document.querySelector("#noteEditor"),frames=[...e.querySelectorAll(".writing-image-frame")];return {html:e.memoEditor.getHTML(),count:frames.length,rows:e.querySelectorAll(".writing-image-row").length,src:frames.map(f=>f.querySelector("img").src)}})()');
  assert.equal(reopenedLayout.rows,1);assert.equal(reopenedLayout.count,2);assert.deepEqual(reopenedLayout.src,fixtures);assert.match(reopenedLayout.html,/alt="说明1"/);assert.match(reopenedLayout.html,/alt="说明2"/);
  // Even older rows with unequal stored percentages use equal image heights,
  // including when three/four pictures must fit a narrow document.
  const fitExpression=`(()=>{const root=document.querySelector("#noteEditor"),row=root.querySelector(".writing-image-row"),rr=row.getBoundingClientRect(),images=[...row.querySelectorAll("img.editor-inline-image")].map(i=>{const r=i.getBoundingClientRect();return {x:r.x,right:r.right,w:r.width,h:r.height,ratio:i.naturalWidth/i.naturalHeight}});return {width:rr.width,left:rr.left,right:rr.right,images,handles:[...row.querySelectorAll(".writing-image-resize")].every(h=>getComputedStyle(h).display==="none")}})()`;
  const assertFit=(result,count)=>{assert.equal(result.images.length,count);assert.ok(result.handles);assert.ok(Math.abs(result.images[0].x-result.left)<2);assert.ok(Math.abs(result.images.at(-1).right-result.right)<2);for(const img of result.images){assert.ok(Math.abs(img.h-result.images[0].h)<1,JSON.stringify(result));assert.ok(Math.abs(img.w/img.h-img.ratio)<.03,JSON.stringify(result));}assert.ok(Math.abs(result.images.reduce((sum,img)=>sum+img.w,0)+12*(count-1)-result.width)<2,JSON.stringify(result));};
  assertFit(await ev(reopened,fitExpression),2);
  // The test uses the same available image references twice only in the isolated
  // editor. Source bytes are not altered, and the original saved doc is untouched.
  for(const count of [3,4]){
   await ev(reopened,`(()=>{const e=document.querySelector("#noteEditor").memoEditor;e.setHTML("<p>"+Array.from({length:${count}},(_,i)=>'<img data-image-index="'+(i%2)+'" data-image-width="'+(i===0?75:15)+'">').join("")+"</p>")})()`);
   await wait(()=>ev(reopened,`document.querySelectorAll("#noteEditor .writing-image-row img.editor-inline-image").length===${count}&&[...document.querySelectorAll("#noteEditor .writing-image-row img.editor-inline-image")].every(i=>i.naturalWidth>0)`),'legacy row images decoded');
   for(const size of [380,1000]){reopened.setContentSize(size,760);await pause(120);assertFit(await ev(reopened,fitExpression),count);}
  }
  await ev(reopened,'document.querySelector("#noteEditor").memoEditor.setHTML('+JSON.stringify(reopenedLayout.html)+')');
  assertFit(await ev(reopened,fitExpression),2);
  console.log('PASS: equal-height mixed-aspect two, three and four image rows fill narrow and wide document widths after gutters without cropping, and hide grouped resize handles');
  console.log('PASS: hover caption, real corner resize, both drop guides, Escape cancellation, same-row position, undo/redo, independent captions, Markdown round trip, saved/reopened original bytes');
  remote.download=actualDownload;for(const address of ['127.0.0.1','10.0.1.2','169.254.169.254','192.168.1.2','::1'])assert.equal(remote.publicIPv4(address),false);
  await assert.rejects(actualDownload('http://127.0.0.1/picture.png'));await assert.rejects(actualDownload('file:///C:/example.png'));await assert.rejects(actualDownload('https://name:password@example.com/image.png'));
  console.log('PASS: mixed HTML/embedded data, clipboard file, remote bridge, failed image retains text, one-step undo/redo, portable copy, inline caption, zoom and saved original bytes; evidence '+dir);app.exit(0);
 }).catch(error=>{console.error(error);console.log('Evidence: '+dir);app.exit(1);});
 require('../desktop/main.cjs');
}
