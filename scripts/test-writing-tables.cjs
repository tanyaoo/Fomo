'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),directory=fs.mkdtempSync(path.join(root,'work/writing-tables-')),id='20261210120000-0000000000000015';process.env.MEMOFLOW_DATA_DIR=directory;app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));const now='2026-12-10T12:00:00Z';fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,content:'表格',html:'<p>表格</p>',images:[],created:now,updated:now}]})));
 const ev=(w,code)=>w.webContents.executeJavaScript(code,true).catch(error=>{console.error('CODE',code);throw error;});const pause=ms=>new Promise(r=>setTimeout(r,ms));async function wait(check){for(let i=0;i<200;i++){if(await check())return;await pause(30);}throw Error('Table test timed out');}
 app.whenReady().then(async()=>{
  let main;await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});await wait(()=>ev(main,'!!document.querySelector("#memos .memo")'));await ev(main,`memoDesktop.openNote('${id}')`);let note;await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});await wait(()=>ev(note,'document.querySelector("#noteContent").textContent.includes("表格")'));await ev(note,'document.querySelector("#editNoteHere").click();document.querySelector("#noteWritingMode").click();document.querySelector("#composeNote").click()');let compose;await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html'));return compose;});await wait(()=>ev(compose,'document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
  for(const [win,selector,menu]of [[note,'#noteEditor','#noteContextMenu'],[compose,'#composeEditor','#composeContextMenu']]){
   win.webContents.on('console-message',(_e,_level,message)=>console.error('RENDERER: '+message));
   await ev(win,`document.querySelector('${selector}').memoEditor.setText('');document.querySelector('${selector}').memoEditor.focusTextBlock(0,0)`);
   const inserted=await ev(win,`(()=>{try{document.querySelector('${selector}').memoEditor.insertTable(3,3);return {tables:document.querySelectorAll('${selector} table').length,html:document.querySelector('${selector}').memoEditor.getHTML()}}catch(e){return e.stack}})()`);if(typeof inserted!=='object'||inserted.tables!==1)throw Error(JSON.stringify(inserted));
   assert.equal(await ev(win,`document.querySelectorAll('${selector} table tr').length`),3);assert.equal(await ev(win,`document.querySelectorAll('${selector} table th').length`),3);assert.equal(await ev(win,`document.querySelectorAll('${selector} table td').length`),6);
   await ev(win,`document.querySelector('${selector}').memoEditor.setHTML('<table><tbody><tr><th><p>项目</p></th><th><p>数值</p></th><th><p>备注</p></th></tr><tr><td><p>甲</p></td><td><p>1</p></td><td><p>测试</p></td></tr><tr><td><p>乙</p></td><td><p>2</p></td><td><p>测试</p></td></tr></tbody></table>',{resolveReferences:false})`);assert.ok(await ev(win,`document.querySelector('${selector} table').textContent.includes('项目')`));
   await ev(win,`document.querySelector('${selector}').memoEditor.tableCommand('rowAfter')`);assert.equal(await ev(win,`document.querySelectorAll('${selector} table tr').length`),4);
   await ev(win,`document.querySelector('${selector}').memoEditor.tableCommand('columnAfter')`);assert.equal(await ev(win,`document.querySelectorAll('${selector} table tr:first-child > *').length`),4);
   await ev(win,`(()=>{const cell=document.querySelector('${selector} table tr:last-child td');const range=document.createRange();range.selectNodeContents(cell.querySelector('p'));range.collapse(true);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);document.querySelector('${selector}').focus();})()`);
   await ev(win,`document.querySelector('${selector}').memoEditor.tableCommand('deleteRow')`);assert.equal(await ev(win,`document.querySelectorAll('${selector} table tr').length`),3);
   const markdown=await ev(win,`MemoMarkdown.toMarkdown(document.querySelector('${selector}').memoEditor.getHTML())`);assert.match(markdown,/\| 项目 \|/);assert.match(markdown,/\| --- \|/);
   const imported=await ev(win,`MemoMarkdown.fromMarkdown('| 甲 | 乙 |\\n| --- | --- |\\n| 1 | 2 |',{tables:true}).html`);assert.match(imported,/<table>/);await ev(win,`document.querySelector('${selector}').memoEditor.setHTML(${JSON.stringify(imported)});document.querySelector('${selector}').memoEditor.focusTextBlock(0,0)`);assert.equal(await ev(win,`document.querySelectorAll('${selector} table').length`),1);
   await ev(win,`document.querySelector('${selector}').memoEditor.tableCommand('deleteTable')`);assert.equal(await ev(win,`document.querySelectorAll('${selector} table').length`),0);
   await ev(win,`document.querySelector('${selector}').memoEditor.setText('待办事项');document.querySelector('${selector}').memoEditor.focusTextBlock(0,0)`);
   assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.taskList()`),true);
   assert.equal(await ev(win,`document.querySelectorAll('${selector} ul[data-task-list] li[data-task-item]').length`),1);
   const task=await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`);assert.match(task,/data-checked="false"/);
   await ev(win,`document.querySelector('${selector} .writing-task-check').click()`);
   assert.match(await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`),/data-checked="true"/);
   await ev(win,`document.querySelector('${selector}').memoEditor.command('undo')`);
   assert.match(await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`),/data-checked="false"/);
   await ev(win,`document.querySelector('${selector}').memoEditor.setHTML(${JSON.stringify(task)})`);
   assert.equal(await ev(win,`document.querySelectorAll('${selector} ul[data-task-list]').length`),1);
   assert.match(await ev(win,`MemoMarkdown.toMarkdown(document.querySelector('${selector}').memoEditor.getHTML())`),/- \[ \] 待办事项/);
   fs.writeFileSync(path.join(directory,selector.slice(1)+'.png'),(await win.webContents.capturePage()).toPNG());
  }
  await ev(note,'document.querySelector("#finishNoteEditing").click()');await wait(()=>ev(note,'!document.body.classList.contains("note-editing")'));
  const saved=await ev(note,'window.memoNote.read()');assert.match(saved.memo.html,/data-task-list="true"/);assert.match(saved.memo.html,/data-checked="false"/);
  await pause(600);const draft=await ev(compose,'window.memoCompose.readDraft()');assert.match(draft.html,/data-task-list="true"/);
  console.log('PASS: both writing windows edit tables and tasks; Markdown round trips; saved note and compose draft retain task state');console.log('Evidence: '+directory);await pause(500);app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});require('../desktop/main.cjs');
}
