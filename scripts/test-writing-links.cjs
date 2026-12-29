'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),directory=fs.mkdtempSync(path.join(root,'work/writing-links-')),id='20261210120000-0000000000000011';
 process.env.MEMOFLOW_DATA_DIR=directory;app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));
 const html='<h1>来源</h1><p>参考<a href="https://example.com/research?a=1&amp;b=2">来源网站</a>和<a href="mailto:writer@example.com">邮件</a>。</p>',now='2026-12-10T12:00:00Z';
 fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,content:'来源\n参考来源网站和邮件。',html,images:[],created:now,updated:now}]})));
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),ev=(w,code)=>w.webContents.executeJavaScript(code,true);
 async function wait(check){for(let i=0;i<200;i++){if(await check())return;await pause(30);}throw Error('Link test timed out');}
 app.whenReady().then(async()=>{
  let main;await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});await wait(()=>ev(main,'!!document.querySelector("#memos .memo")'));
  await ev(main,`memoDesktop.openNote('${id}')`);let note;await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});await wait(()=>ev(note,'!!document.querySelector("#noteContent a")'));
  await ev(note,'document.querySelector("#editNoteHere").click();document.querySelector("#noteWritingMode").click()');await wait(()=>ev(note,'document.body.classList.contains("note-editing")'));
  const links=()=>ev(note,'Array.from(document.querySelectorAll("#noteEditor a")).map(a=>({text:a.textContent,href:a.getAttribute("href")}))');
  assert.deepEqual(await links(),[{text:'来源网站',href:'https://example.com/research?a=1&b=2'},{text:'邮件',href:'mailto:writer@example.com'}]);
  note.webContents.sendInputEvent({type:'keyDown',keyCode:'S',modifiers:['control']});note.webContents.sendInputEvent({type:'keyUp',keyCode:'S',modifiers:['control']});
  await pause(1400);assert.ok(await ev(note,'document.body.classList.contains("note-editing")'));
  const stored=JSON.parse(fs.readFileSync(path.join(directory,'data/state.json'))).memos[0];assert.ok(stored.html.includes('https://example.com/research?a=1&amp;b=2'));assert.ok(stored.html.includes('mailto:writer@example.com'));
  console.log('PASS: entering long writing and saving an unchanged note preserves external URLs, labels and mailto links');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusTextBlock(1,3)');
  note.webContents.sendInputEvent({type:'keyDown',keyCode:'K',modifiers:['control']});note.webContents.sendInputEvent({type:'keyUp',keyCode:'K',modifiers:['control']});
  await wait(()=>ev(note,'document.querySelector(".writing-link-dialog").open'));
  assert.equal(await ev(note,'document.querySelector(".writing-link-dialog input").value'),'https://example.com/research?a=1&b=2');
  await ev(note,'document.querySelector(".writing-link-dialog input").value="https://example.com/updated";document.querySelector(".writing-link-dialog form").requestSubmit()');
  assert.equal((await links())[0].text,'来源网站');assert.equal((await links())[0].href,'https://example.com/updated');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.command("undo")');assert.equal((await links())[0].href,'https://example.com/research?a=1&b=2');
  await ev(note,'document.querySelector("#noteEditor").memoEditor.command("redo")');assert.equal((await links())[0].href,'https://example.com/updated');
  assert.equal(await ev(note,'document.querySelector("#noteEditor").memoEditor.setLink("javascript:alert(1)")'),false);
  assert.equal(await ev(note,'document.querySelector("#noteEditor").memoEditor.setLink("data:text/html,test")'),false);
  await ev(note,'document.querySelector("#noteEditor").memoEditor.setHTML(\'<p><a href="javascript:alert(1)">危险</a><a href="https://example.com/safe">安全</a></p>\')');
  assert.deepEqual(await links(),[{text:'安全',href:'https://example.com/safe'}]);
  await ev(note,`document.querySelector('#noteEditor').memoEditor.insertReference({id:'${id}',content:'引用来源',created:'${now}'})`);
  assert.deepEqual(await ev(note,'document.querySelector("#noteEditor").memoEditor.getReferenceIds()'),[id]);
  assert.ok(await ev(note,'!document.querySelector("#noteEditor a a")'));
  fs.writeFileSync(path.join(directory,'links.png'),(await note.webContents.capturePage()).toPNG());
  console.log('PASS: Ctrl+K edits the whole link without changing its label, supports undo/redo, rejects unsafe URLs and preserves memo references');console.log('Evidence: '+directory);
  electron.dialog.showMessageBox=async(_win,{buttons})=>({response:buttons.indexOf('保留草稿并关闭')});
  await ev(note,'document.querySelector("#noteEditor").memoEditor.command("undo")');
  note.close();await wait(()=>ev(note,'!!document.querySelector(".writing-unsaved-confirm[open]")'));await ev(note,'document.querySelector(".writing-unsaved-confirm [value=discard]").click()');await wait(()=>note.isDestroyed());
  app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});
 require('../desktop/main.cjs');
}
