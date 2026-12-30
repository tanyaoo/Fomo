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
  const main=await host('index');await wait(()=>ev(main,'!!document.querySelector("#editor")?.memoEditor'),'main editor');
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
  remote.download=actualDownload;for(const address of ['127.0.0.1','10.0.1.2','169.254.169.254','192.168.1.2','::1'])assert.equal(remote.publicIPv4(address),false);
  await assert.rejects(actualDownload('http://127.0.0.1/picture.png'));await assert.rejects(actualDownload('file:///C:/example.png'));await assert.rejects(actualDownload('https://name:password@example.com/image.png'));
  console.log('PASS: mixed HTML/embedded data, clipboard file, remote bridge, failed image retains text, one-step undo/redo, portable copy, inline caption, zoom and saved original bytes; evidence '+dir);app.exit(0);
 }).catch(error=>{console.error(error);console.log('Evidence: '+dir);app.exit(1);});
 require('../desktop/main.cjs');
}
