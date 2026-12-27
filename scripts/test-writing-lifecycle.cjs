'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const visible=process.env.FOMO_LIFECYCLE_VISIBLE==='1';
 const child=require('node:child_process').spawn(electron,visible?['--no-sandbox','--disable-gpu',__filename,'--fomo-dev-preview']:['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 child.on('exit',code=>process.exitCode=code??1);
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js');
 const dir=fs.mkdtempSync(path.join(root,'work/writing-lifecycle-'));process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';app.setAppPath(root);fs.mkdirSync(path.join(dir,'data'));
 const id='20261213080000-0000000000000001',now=new Date().toISOString();
 fs.writeFileSync(path.join(dir,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,form:'document',content:'原有文稿',html:'<h1>原有文稿</h1>'+('<p>原文保留</p>'.repeat(55))+'<h2>阅读定位</h2>'+('<p>原文保留</p>'.repeat(55)),images:[],starred:true,created:now,updated:now}]})));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true).catch(error=>{console.error(c.slice(0,500));throw error;});
 async function wait(f){for(let i=0;i<200;i++){if(await f())return;await pause(30);}throw Error('lifecycle timeout');}
 let reopen;electron.globalShortcut.register=(key,callback)=>{if(key==='CommandOrControl+Shift+N')reopen=callback;return true;};
 const state=()=>JSON.parse(fs.readFileSync(path.join(dir,'data/state.json')));
 app.whenReady().then(async()=>{
 let main;await wait(()=>main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html')));await wait(()=>ev(main,'!!window.memoDesktop'));
 await ev(main,`memoDesktop.openNote('${id}')`);let note;await wait(()=>note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html')));await wait(()=>ev(note,'document.querySelector("#noteContent h1")'));
 await wait(()=>ev(note,'document.body.classList.contains("long-writing")'));
 assert.ok(await ev(note,'!document.body.classList.contains("note-editing")&&document.querySelector("#noteEditor").hidden&&!document.querySelector("#noteContent").hidden'));
 await ev(note,'document.querySelector(".writing-outline-toggle").click()');assert.equal(await ev(note,'document.querySelectorAll(".writing-outline nav button").length'),2);
 await ev(note,'document.querySelector(".writing-outline nav button:last-child").click()');
 const chapterTop=selector=>ev(note,`document.querySelector('${selector} h2').getBoundingClientRect().top-document.querySelector('.note-window-content').getBoundingClientRect().top`);
 const readingTop=await chapterTop('#noteContent');
 await ev(note,'document.querySelector("#editNoteHere").click()');await wait(()=>ev(note,'document.body.classList.contains("note-editing")'));assert.equal(await ev(note,'document.querySelector("#noteEditor").getAttribute("contenteditable")'),'true');
 assert.ok(Math.abs(await chapterTop('#noteEditor')-readingTop)<=8,'read to edit keeps the same chapter');
 await ev(note,'document.querySelector("#finishNoteEditing").click()');
 await wait(()=>ev(note,'!document.body.classList.contains("note-editing")&&!document.querySelector("#noteContent").hidden'));
 await wait(async()=>Math.abs(await chapterTop('#noteContent')-readingTop)<=8);
 await ev(note,'document.querySelector("#composeNote").click()');let compose;await wait(()=>compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html')));await wait(()=>ev(compose,'document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));
 await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
 const apply=command=>ev(compose,`(()=>{
   document.querySelector('#composeEditor').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
   const menu=document.querySelector('#composeContextMenu');
   const button=menu.querySelector('[data-format="${command}"],[data-insert-item="${command}"]');
   button.closest('.context-submenu-group')?.querySelector('.context-submenu').click();
   if(!button.getClientRects().length)throw Error('context action hidden');
   button.click();
 })()`);
 for(const [command,selector] of [['heading2','h2'],['list','ul'],['number','ol'],['quote','blockquote'],['table','table']]){
   await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("格式测试");document.querySelector("#composeEditor").memoEditor.focusEnd()');
   await apply(command);
   if(command==='table')await ev(compose,'document.querySelector(".writing-table-picker form").requestSubmit()');
   assert.ok(await ev(compose,`!!document.querySelector('#composeEditor ${selector}')`),command);
 }
 await apply('link');
 assert.ok(await ev(compose,'document.querySelector(".writing-link-dialog").open'));
 await ev(compose,'document.querySelector(".writing-link-dialog input").value="https://example.com/";document.querySelector(".writing-link-dialog form").requestSubmit()');
 assert.ok(await ev(compose,'!!document.querySelector(\'#composeEditor a[href=\"https://example.com/\"]\')'));
 await ev(compose,'window.imageRequested=false;document.querySelector("#composeEditor").addEventListener("writing-insert-image",()=>window.imageRequested=true,{once:true});document.querySelector("#composeImageInput").addEventListener("click",e=>e.preventDefault(),{once:true})');
 await apply('image');
 assert.ok(await ev(compose,'window.imageRequested'));
 await ev(compose,`(()=>{const input=document.querySelector('#composeImageInput'),data=new DataTransfer(),bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKZEAAAAASUVORK5CYII='),char=>char.charCodeAt(0));data.items.add(new File([bytes],'fixture.png',{type:'image/png'}));input.files=data.files;input.dispatchEvent(new Event('change'));})()`);
 await wait(()=>ev(compose,'document.querySelector("#composeEditor").memoEditor.getImageIndexes().length===1'));

 const applyInline=value=>ev(compose,`document.querySelector('.writing-inline-field :is(input,textarea)').value=${JSON.stringify(value)};document.querySelector('.writing-inline-field').requestSubmit()`);
 await ev(compose,'document.querySelector(".writing-caption-edit").click()');
 await applyInline('就地图片说明');
 assert.ok(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML().includes("就地图片说明")'));
 await ev(compose,`document.querySelector('#composeEditor').memoEditor.setHTML('<p>脚注<span data-writing-footnote="1" data-body="原说明">[1]</span></p><div data-writing-block="math">x^2</div><pre data-language="text"><code>示例</code></pre>')`);
 for(const width of [460,1080])for(const dark of [false,true]){
   compose.setContentSize(width,750);
   await ev(compose,`document.body.classList.toggle('dark',${dark});document.querySelector('.writing-structure-math .writing-structure-edit').click()`);
   assert.ok(await ev(compose,'(()=>{const r=document.querySelector(".writing-inline-field").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})()'));
   if(process.env.FOMO_LIFECYCLE_VISIBLE==='1'){
     await ev(compose,`document.body.classList.toggle('dark',${dark})`);
     assert.equal(await ev(compose,'document.body.classList.contains("dark")'),dark);
     fs.writeFileSync(path.join(dir,`formula-${width}-${dark?'dark':'light'}.png`),(await compose.webContents.capturePage()).toPNG());
   }
   await applyInline('x^' +(dark?'3':'4'));
 }
 await ev(compose,'document.querySelector(".writing-footnote").click()');
 await applyInline('新脚注');
 assert.ok(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML().includes("新脚注")'));
 await ev(compose,'document.querySelector("#composeEditor pre").dispatchEvent(new MouseEvent("pointerover",{bubbles:true}));document.querySelector(".writing-code-toolbar button").click()');
 await applyInline('python');
 assert.ok(await ev(compose,'document.querySelector("#composeEditor").memoEditor.getHTML().includes("python")'));
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("");document.querySelector("#composeEditor").memoEditor.insertTable()');
 await ev(compose,'(()=>{const editor=document.querySelector("#composeEditor").memoEditor;editor.focusTextBlock(3,0);editor.tableCell()?.scrollIntoView({block:"nearest"});})()');
 try{await wait(()=>ev(compose,'!document.querySelector(".writing-table-tools").hidden'));}catch(error){console.error(await ev(compose,'(()=>{const e=document.querySelector("#composeEditor"),c=e.memoEditor.tableCell();return {className:document.body.className,cell:c?.outerHTML,rect:c?.getBoundingClientRect().toJSON(),editor:e.getBoundingClientRect().toJSON(),active:document.activeElement?.id}})()'));throw error;}
 await ev(compose,'document.querySelector(".writing-table-tools summary").click();document.querySelector(".writing-table-tools button").click()');
 assert.equal(await ev(compose,'document.querySelectorAll("#composeEditor tr").length'),4);
 console.log('PASS: inline image captions, formula, footnote, code language and table tools in visible editor');
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("待续草稿样本")');
 await ev(note,'document.querySelector(".writing-sidebar-tabs button:last-child").click()');
 await wait(()=>ev(note,'document.querySelector(".writing-library-rows").textContent.includes("原有文稿")'));
 await ev(note,'document.querySelector(".writing-library-filters button:last-child").click()');
 await wait(()=>ev(note,'document.querySelector(".writing-library-rows").textContent.includes("原有文稿")'));
 await ev(note,'document.querySelector(".writing-library input").value="不存在的文稿";document.querySelector(".writing-library input").dispatchEvent(new Event("input"))');
 await wait(()=>ev(note,'document.querySelector(".writing-library small").textContent==="没有匹配的文稿"'));
 await wait(async()=>JSON.stringify(await ev(compose,'window.memoCompose.readDraft()')).includes("待续草稿样本"));
 await ev(note,'document.querySelector(".writing-library input").value="";document.querySelector(".writing-library-filters button:nth-child(2)").click()');
 await wait(()=>ev(note,'document.querySelector(".writing-library-rows").textContent.includes("待续草稿样本")'));
 await ev(note,'document.querySelector(".writing-library-rows button").click()');
 assert.ok(await ev(compose,'document.querySelector("#composeEditor").textContent.includes("待续草稿样本")'));
 await ev(note,'document.querySelector(".writing-sidebar-tabs button:first-child").click()');
 assert.ok(await ev(note,'!document.querySelector(".writing-outline nav").hidden&&document.querySelector(".writing-library").hidden'));
 console.log('PASS: beginner formats and insert controls, shared sidebar, search, recent, favorites and opening an existing draft');
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<h1>新文稿</h1><p>第一段</p>");document.querySelector("#send").click()');await wait(()=>state().memos.length===2);await wait(()=>ev(compose,'document.querySelector("#writingSaveStatus").dataset.state==="committed"&&document.querySelector("#status").textContent===""'));
 const savedId=state().memos.find(m=>m.id!==id).id;
 assert.equal(compose.isDestroyed(),false);assert.ok(await ev(compose,'document.querySelector("#composeEditor").textContent.includes("第一段")'));
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.focusEnd();document.querySelector("#composeEditor").memoEditor.insertText("继续写");document.querySelector("#send").click()');await wait(()=>state().memos.find(m=>m.id===savedId)?.content.includes('继续写'));
 await wait(()=>ev(compose,'!document.querySelector("#send").disabled'));assert.equal(state().memos.length,2);assert.equal(state().memos.find(m=>m.id===id).content,'原有文稿');
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText("未提交草稿");document.querySelector("#closeCompose").click()');await wait(()=>compose.isDestroyed());await reopen();await wait(()=>compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html')));await wait(()=>ev(compose,'document.querySelector("#composeEditor").textContent.includes("未提交草稿")'));
 await ev(compose,'document.querySelector("#send").click()');await wait(()=>state().memos.find(m=>m.id===savedId)?.content.includes('未提交草稿'));assert.equal(state().memos.length,2);
 await wait(()=>ev(compose,'!document.querySelector("#send").disabled'));const changed=state();changed.memos.find(m=>m.id===savedId).content='其他窗口修改';changed.memos.find(m=>m.id===savedId).updated=new Date().toISOString();fs.writeFileSync(path.join(dir,'data/state.json'),JSON.stringify(changed));
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText("本窗口修改");document.querySelector("#send").click()');await wait(()=>ev(compose,'document.querySelector("#status").textContent.includes("保存失败")'));assert.equal(state().memos.find(m=>m.id===savedId).content,'其他窗口修改');assert.ok(await ev(compose,'document.querySelector("#composeEditor").textContent.includes("本窗口修改")'));
 if(process.env.FOMO_WRITING_PERF==='1'){
   await ev(compose,'document.querySelector("#newCompose").click()');
   let perf;await wait(()=>perf=BrowserWindow.getAllWindows().find(w=>w!==compose&&w.webContents.getURL().includes('compose.html')));
   await wait(()=>ev(perf,'document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));
   await ev(perf,'document.querySelector("#writingMode").click()');await wait(()=>ev(perf,'document.body.classList.contains("long-writing")'));
   const image='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
   await ev(perf,`(()=>{const data=new DataTransfer();data.items.add(new File([Uint8Array.from(atob('${image}'.split(',')[1]),c=>c.charCodeAt(0))],'performance.gif',{type:'image/gif'}));document.querySelector('#composeImageInput').files=data.files;document.querySelector('#composeImageInput').dispatchEvent(new Event('change'));})()`);
   await wait(()=>ev(perf,'document.querySelector("#composeEditor").memoEditor.getImageIndexes().length===1'));
   const table='<table><tbody><tr><th><p>项目</p></th><th><p>说明</p></th></tr>'+Array.from({length:8},(_,i)=>'<tr><td><p>'+i+'</p></td><td><p>混排关键词</p></td></tr>').join('')+'</tbody></table>';
   const code='<pre data-language="javascript"><code>'+('const mixed = "混排关键词";\n'.repeat(12))+'</code></pre>';
   const sample='<h1>性能样稿</h1>'+Array.from({length:1000},(_,i)=>'<p>'+i+' 段落 '+('用于测量中文长文的输入、滚动和保存。'.repeat(6))+'</p>'+(i%40===0?'<h2>混排章节 '+i+'</h2>'+table+code+'<p><img data-image-index="0" alt="性能图示"></p>':'')).join('');

   await ev(perf,`document.querySelector('#composeEditor').memoEditor.setHTML(${JSON.stringify(sample)});document.querySelector('#composeEditor').memoEditor.focusEnd()`);
   const measured=await ev(perf,`(async()=>{const e=document.querySelector('#composeEditor'),api=e.memoEditor,inputs=[],frames=[];
     const frame=()=>new Promise(requestAnimationFrame);
     for(let i=0;i<30;i++){await frame();const start=performance.now();api.insertText('字');await frame();inputs.push(performance.now()-start);}
     document.querySelector('.writing-outline-toggle').click();
     for(let i=0;i<30;i++){const a=await frame();e.scrollTop=(e.scrollHeight-e.clientHeight)*i/29;frames.push((await frame())-a);}
     const p95=a=>a.sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1];const searchStart=performance.now();const found=api.setSearch('混排关键词');const searchMs=performance.now()-searchStart;api.setSearch('');
     return {characters:api.getText().length,tables:e.querySelectorAll('table').length,codeBlocks:e.querySelectorAll('pre').length,images:e.querySelectorAll('img').length,searchMatches:found.count,searchMs,inputToFrameP95Ms:p95(inputs),scrollToFrameP95Ms:p95(frames)};
   })()`);
   const start=Date.now();await ev(perf,'document.querySelector("#send").click()');
   await wait(()=>ev(perf,'document.querySelector("#writingSaveStatus").dataset.state==="committed"&&document.querySelector("#status").textContent===""'));
   measured.saveMs=Date.now()-start;
   assert.ok(state().memos.some(m=>m.content.startsWith('性能样稿')&&m.content.length>90000));
   fs.writeFileSync(path.join(dir,'performance.json'),JSON.stringify(measured,null,2));
   console.log('PERF: '+JSON.stringify(measured));
 }
 console.log('PASS: existing long-form opens read-only; explicit editing works; first and repeat saves retain one document; restart recovers bound draft; conflicts preserve both versions. Evidence: '+dir);app.exit(0);
 }).catch(e=>{console.error(e);app.exit(1);});require('../desktop/main.cjs');
}
