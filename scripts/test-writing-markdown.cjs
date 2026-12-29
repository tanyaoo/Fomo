'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,dialog}=electron,Core=require('../dist/core.js'),directory=fs.mkdtempSync(path.join(root,'work/writing-markdown-')),id='20261210120000-0000000000000012';process.env.MEMOFLOW_DATA_DIR=directory;app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));
 const now='2026-12-10T12:00:00Z';fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,content:'原文',html:'<p>原文</p>',images:[],created:now,updated:now}]})));
 const ev=(w,code)=>w.webContents.executeJavaScript(code,true).catch(error=>{console.error('Renderer code:',code);throw error;}),pause=ms=>new Promise(r=>setTimeout(r,ms));async function wait(check){for(let i=0;i<200;i++){if(await check())return;await pause(30);}throw Error('Markdown test timed out');}
 app.whenReady().then(async()=>{
  let main;await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});await wait(()=>ev(main,'!!document.querySelector("#memos .memo")'));await ev(main,`memoDesktop.openNote('${id}')`);let note;await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});await wait(()=>ev(note,'document.querySelector("#noteContent").textContent.includes("原文")'));await ev(note,'document.querySelector("#editNoteHere").click();document.querySelector("#noteWritingMode").click();document.querySelector("#composeNote").click()');
  let compose;await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html'));return compose;});await wait(()=>ev(compose,'document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
  const image='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',source='---\ntitle: 测试文稿\n---\n\n[TOC]\n\n# 导入标题\n\n前文 **重点** [来源][source] 和脚注[^note]\n\n$$\n\\frac{a}{b}\n$$\n\n![图片]('+image+')\n\n后文\n\n> 引用\n\n```\nconst saved = true;\n```\n\n[^note]: 脚注内容\n\n[source]: https://example.com';
  const openTools="document.querySelector('.writing-window-tools summary').click();";
  for(const [win,selector,menu]of [[note,'#noteEditor','#noteContextMenu'],[compose,'#composeEditor','#composeContextMenu']]){
   await ev(win,`document.querySelector('${selector}').memoEditor.selectAll();${openTools}document.querySelector('.writing-window-tools [data-writing-action=importMarkdown]').click()`);await wait(()=>ev(win,'document.querySelector(".writing-markdown-dialog").open'));
   await ev(win,`document.querySelector('.writing-markdown-dialog textarea').value=${JSON.stringify(source)};document.querySelector('.writing-markdown-dialog form').requestSubmit()`);await wait(()=>ev(win,'!document.querySelector(".writing-markdown-dialog").open'));
   assert.equal(await ev(win,`document.querySelector('${menu}').querySelectorAll('[data-writing-action=find],[data-writing-action=replace],[data-writing-action=importMarkdown],[data-writing-action=exportMarkdown]').length`),0);
   assert.equal(await ev(win,`document.querySelector('${selector} .writing-structure-math math mfrac')!==null`),true);
   assert.equal(await ev(win,`document.querySelector('${selector} .writing-structure-toc nav button').textContent`),'导入标题');
   const html=await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`);assert.match(html,/<h1>导入标题<\/h1>/);assert.doesNotMatch(html,/<p>\s*<\/p>/,'Markdown import must not manufacture empty paragraphs');assert.match(html,/<strong>重点<\/strong>/);assert.match(html,/href="https:\/\/example.com"/);assert.ok(html.indexOf('前文')<html.indexOf('<img')&&html.indexOf('<img')<html.indexOf('后文'));assert.match(html,/<pre><code>const saved/);
   dialog.showSaveDialog=async()=>({canceled:false,filePath:path.join(directory,selector.slice(1)+'.md')});await ev(win,`${openTools}document.querySelector('.writing-window-tools [data-writing-action=exportMarkdown]').click()`);await wait(()=>fs.existsSync(path.join(directory,selector.slice(1)+'.md')));
   const output=fs.readFileSync(path.join(directory,selector.slice(1)+'.md'),'utf8');assert.match(output,/# 导入标题/);assert.ok(output.indexOf('前文')<output.indexOf(image)&&output.indexOf(image)<output.indexOf('后文'));assert.match(output,/\*\*重点\*\*/);
   assert.match(output,/^---\ntitle: 测试文稿\n---/);
   assert.match(output,/\[TOC\]/);
   assert.match(output,/\[来源\]\[source\]/);
   assert.match(output,/\[\^note\]: 脚注内容/);
   assert.match(output,/\$\$\n\\frac\{a\}\{b\}\n\$\$/);
  await ev(win,`${openTools}document.querySelector('.writing-window-tools [data-writing-action=importMarkdown]').click();document.querySelector('.writing-markdown-dialog textarea').value=${JSON.stringify('| A | B |\n| --- | --- |\n| 1 | 2 |')};document.querySelector('.writing-markdown-dialog form').requestSubmit()`);
   await wait(()=>ev(win,'!document.querySelector(".writing-markdown-dialog").open'));const withTable=await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`);assert.match(withTable,/<table>/);assert.match(withTable,/>A<\/p>/);assert.ok(withTable.includes('导入标题'));
   fs.writeFileSync(path.join(directory,selector.slice(1)+'.png'),(await win.webContents.capturePage()).toPNG());
  }
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>ev(note,'document.querySelector("#noteSaveStatus").dataset.state==="committed"&&!!document.querySelector("#noteEditor .writing-structure-math math")'));
  note.close();await wait(()=>note.isDestroyed());
  await ev(main,`memoDesktop.openNote('${id}')`);
  await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});
  await wait(()=>ev(note,'!!document.querySelector("#noteEditor .writing-structure-toc nav button")'));
  assert.equal(await ev(note,`new DOMParser().parseFromString(document.querySelector('#noteEditor').memoEditor.getHTML(),'text/html').querySelector('[data-writing-footnote]').dataset.body`),'脚注内容');
  assert.equal(await ev(note,`document.querySelector('#noteEditor [data-writing-ref=source]').href`),'https://example.com/');
  assert.equal(await ev(note,`new DOMParser().parseFromString(document.querySelector('#noteEditor').memoEditor.getHTML(),'text/html').querySelector('[data-writing-block=yaml]').textContent`),'title: 测试文稿');
  await ev(note,`document.querySelector('#noteContent').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
  assert.equal(await ev(note,`/data-writing-block="math"/.test(document.querySelector('#noteEditor').memoEditor.getHTML())`),true);
  await ev(compose,'document.querySelector("#send").click()');
  let created;
  await wait(()=>{
   created=JSON.parse(fs.readFileSync(path.join(directory,'data/state.json'),'utf8')).memos.find(m=>m.id!==id&&m.html.includes('data-writing-block'));
   return created;
  });
  assert.match(created.html,/data-writing-footnote="note"/);
  assert.match(created.html,/data-writing-ref="source"/);
  assert.match(created.html,/data-writing-block="yaml"/);
  await ev(main,`memoDesktop.openNote(${JSON.stringify(created.id)})`);
  let createdNote;
  await wait(()=>{createdNote=BrowserWindow.getAllWindows().find(w=>w!==note&&w.webContents.getURL().endsWith('/note.html'));return createdNote;});
  await wait(()=>ev(createdNote,'!!document.querySelector("#noteEditor .writing-structure-math math")'));
  assert.equal(await ev(createdNote,`document.querySelector('#noteContent .writing-structure-toc button').textContent`),'导入标题');
  console.log('PASS: both writing windows import and export five structures through the document tools and preserve them across save and reopen');console.log('Evidence: '+directory);app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});require('../desktop/main.cjs');
}
