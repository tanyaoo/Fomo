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
 fs.writeFileSync(path.join(dir,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,content:'原有文稿',html:'<h1>原有文稿</h1>'+('<p>原文保留</p>'.repeat(55))+'<h2>阅读定位</h2>'+('<p>原文保留</p>'.repeat(55)),images:[],starred:true,created:now,updated:now}]})));
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),ev=(w,c)=>w.webContents.executeJavaScript(c,true);
 async function wait(f){for(let i=0;i<200;i++){if(await f())return;await pause(30);}throw Error('lifecycle timeout');}
 let reopen;electron.globalShortcut.register=(key,callback)=>{if(key==='CommandOrControl+Shift+N')reopen=callback;return true;};
 const state=()=>JSON.parse(fs.readFileSync(path.join(dir,'data/state.json')));
 app.whenReady().then(async()=>{
 let main;await wait(()=>main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html')));await wait(()=>ev(main,'!!window.memoDesktop'));
 await ev(main,`memoDesktop.openNote('${id}')`);let note;await wait(()=>note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html')));await wait(()=>ev(note,'document.querySelector("#noteContent h1")'));
 await ev(note,'document.querySelector("#noteWritingMode").click()');await wait(()=>ev(note,'document.body.classList.contains("long-writing")'));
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
 const apply=command=>ev(compose,`document.querySelector('.writing-quick-format summary').click();document.querySelector('[data-quick-format="${command}"]').click()`);
 for(const [command,selector] of [['heading2','h2'],['list','ul'],['number','ol'],['quote','blockquote'],['table','table']]){
   await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("格式测试");document.querySelector("#composeEditor").memoEditor.focusEnd()');
   await apply(command);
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

 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setText("待续草稿样本")');
 await ev(note,'document.querySelector(".writing-sidebar-tabs button:last-child").click()');
 await wait(()=>ev(note,'document.querySelector(".writing-library-rows").textContent.includes("原有文稿")'));
 await ev(note,'document.querySelector(".writing-library-filters button:last-child").click()');
 await wait(()=>ev(note,'document.querySelector(".writing-library-rows").textContent.includes("原有文稿")'));
 await ev(note,'document.querySelector(".writing-library input").value="不存在的文稿";document.querySelector(".writing-library input").dispatchEvent(new Event("input"))');
 await wait(()=>ev(note,'document.querySelector(".writing-library small").textContent==="没有匹配的文稿"'));
 await ev(note,'document.querySelector(".writing-library input").value="";document.querySelector(".writing-library-filters button:nth-child(2)").click()');
 await wait(()=>ev(note,'document.querySelector(".writing-library-rows").textContent.includes("待续草稿样本")'));
 await ev(note,'document.querySelector(".writing-library-rows button").click()');
 assert.ok(await ev(compose,'document.querySelector("#composeEditor").textContent.includes("待续草稿样本")'));
 await ev(note,'document.querySelector(".writing-sidebar-tabs button:first-child").click()');
 assert.ok(await ev(note,'!document.querySelector(".writing-outline nav").hidden&&document.querySelector(".writing-library").hidden'));
 console.log('PASS: beginner formats and insert controls, shared sidebar, search, recent, favorites and opening an existing draft');
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.setHTML("<h1>新文稿</h1><p>第一段</p>");document.querySelector("#send").click()');await wait(()=>state().memos.length===2);await wait(()=>ev(compose,'document.querySelector("#status").textContent==="文稿已保存"'));
 const savedId=state().memos.find(m=>m.id!==id).id;
 assert.equal(compose.isDestroyed(),false);assert.ok(await ev(compose,'document.querySelector("#composeEditor").textContent.includes("第一段")'));
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.focusEnd();document.querySelector("#composeEditor").memoEditor.insertText("继续写");document.querySelector("#send").click()');await wait(()=>state().memos.find(m=>m.id===savedId)?.content.includes('继续写'));
 await wait(()=>ev(compose,'!document.querySelector("#send").disabled'));assert.equal(state().memos.length,2);assert.equal(state().memos.find(m=>m.id===id).content,'原有文稿');
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText("未提交草稿");document.querySelector("#closeCompose").click()');await wait(()=>compose.isDestroyed());await reopen();await wait(()=>compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html')));await wait(()=>ev(compose,'document.querySelector("#composeEditor").textContent.includes("未提交草稿")'));
 await ev(compose,'document.querySelector("#send").click()');await wait(()=>state().memos.find(m=>m.id===savedId)?.content.includes('未提交草稿'));assert.equal(state().memos.length,2);
 await wait(()=>ev(compose,'!document.querySelector("#send").disabled'));const changed=state();changed.memos.find(m=>m.id===savedId).content='其他窗口修改';changed.memos.find(m=>m.id===savedId).updated=new Date().toISOString();fs.writeFileSync(path.join(dir,'data/state.json'),JSON.stringify(changed));
 await ev(compose,'document.querySelector("#composeEditor").memoEditor.insertText("本窗口修改");document.querySelector("#send").click()');await wait(()=>ev(compose,'document.querySelector("#status").textContent.includes("保存失败")'));assert.equal(state().memos.find(m=>m.id===savedId).content,'其他窗口修改');assert.ok(await ev(compose,'document.querySelector("#composeEditor").textContent.includes("本窗口修改")'));
 console.log('PASS: existing long-form opens read-only; explicit editing works; first and repeat saves retain one document; restart recovers bound draft; conflicts preserve both versions. Evidence: '+dir);app.exit(0);
 }).catch(e=>{console.error(e);app.exit(1);});require('../desktop/main.cjs');
}
