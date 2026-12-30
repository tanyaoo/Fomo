'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const child=require('node:child_process').spawn(electron,process.env.FOMO_NAV_VISIBLE==='1'?['--no-sandbox','--disable-gpu',__filename,'--fomo-dev-preview']:['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),directory=fs.mkdtempSync(path.join(root,'work/writing-navigation-')),id='20261210120000-0000000000000013';process.env.MEMOFLOW_DATA_DIR=directory;app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));
 const now='2026-12-10T12:00:00Z';fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:[{id,content:'测试文稿',html:'<p>测试文稿</p>',images:[],created:now,updated:now}]})));
 const ev=(w,code)=>w.webContents.executeJavaScript(code,true),pause=ms=>new Promise(r=>setTimeout(r,ms));async function wait(check){for(let i=0;i<220;i++){if(await check())return;await pause(30);}throw Error('Navigation test timed out');}
 async function press(w,key,modifiers=[]){w.focus();w.webContents.sendInputEvent({type:'keyDown',keyCode:key,modifiers});w.webContents.sendInputEvent({type:'keyUp',keyCode:key,modifiers});await pause(50);}
 app.whenReady().then(async()=>{
  let main;await wait(()=>{main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/index.html'));return main;});await wait(()=>ev(main,'!!document.querySelector("#memos .memo")'));await ev(main,`memoDesktop.openNote('${id}')`);let note;await wait(()=>{note=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/note.html'));return note;});await wait(()=>ev(note,'document.querySelector("#noteContent").textContent.includes("测试文稿")'));await ev(note,'document.querySelector("#editNoteHere").click();document.querySelector("#noteWritingMode").click();document.querySelector("#composeNote").click()');let compose;await wait(()=>{compose=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('compose.html'));return compose;});await wait(()=>ev(compose,'document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("contenteditable")==="true"'));await ev(compose,'document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'));
  const html='<h1>写作</h1><p>Alpha alpha a.b axb</p><p>重点<strong>目标</strong>词 目标词</p><p>左<img data-image-index="0">右 <a data-memo-id="'+id+'" href="fomo://note/'+id+'">↗ 内部引用</a></p>';
  for(const [win,selector]of [[note,'#noteEditor'],[compose,'#composeEditor']]){
   await ev(win,`document.querySelector('${selector}').memoEditor.setHTML(${JSON.stringify(html)});document.querySelector('${selector}').memoEditor.focusTextBlock(1,0)`);
   const baseline=await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`);
   await press(win,'F',['control']);await wait(()=>ev(win,'!document.querySelector(".writing-search-bar").hidden'));
   await ev(win,'document.querySelector(".writing-search-bar [name=query]").value="alpha";document.querySelector(".writing-search-bar [name=query]").dispatchEvent(new Event("input"))');await wait(()=>ev(win,`document.querySelector('${selector}').memoEditor.searchState().count===2`));
   await press(win,'Enter');assert.equal((await ev(win,`document.querySelector('${selector}').memoEditor.searchState()`)).active,1);await press(win,'Enter',['shift']);assert.equal((await ev(win,`document.querySelector('${selector}').memoEditor.searchState()`)).active,0);
   await ev(win,'document.querySelector(".writing-search-bar [name=caseSensitive]").click()');assert.equal((await ev(win,`document.querySelector('${selector}').memoEditor.searchState()`)).count,1);
   await press(win,'H',['control']);assert.ok(await ev(win,'!document.querySelector(".writing-search-bar [data-replace]").hidden'));
   await ev(win,'document.querySelector(".writing-search-bar [name=query]").value="a.b";document.querySelector(".writing-search-bar [name=query]").dispatchEvent(new Event("input"));document.querySelector(".writing-search-bar [name=replacement]").value="已修正";document.querySelector(".writing-search-bar [data-one]").click()');assert.ok(await ev(win,`document.querySelector('${selector}').memoEditor.getText().includes('已修正 axb')`));
   await ev(win,`document.querySelector('${selector}').memoEditor.command('undo')`);assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`),baseline);
   await ev(win,`const editor=document.querySelector('${selector}').memoEditor;editor.setSearch('目标词');window.replaced=editor.replaceSearch('结论',true)`);assert.equal(await ev(win,'window.replaced'),2);assert.ok(await ev(win,`document.querySelector('${selector}').memoEditor.getText().includes('重点结论 结论')`));
   assert.equal(await ev(win,`document.querySelectorAll('${selector} .editor-inline-image').length`),1);assert.deepEqual(await ev(win,`document.querySelector('${selector}').memoEditor.getReferenceIds()`),[id]);await ev(win,`document.querySelector('${selector}').memoEditor.command('undo')`);assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`),baseline);
   const beforeLimit=await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`);assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.setSearch('目标词');document.querySelector('${selector}').memoEditor.replaceSearch('超'.repeat(600000),true)`),false);assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`),beforeLimit);
   assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.setSearch('左'+String.fromCharCode(0xfffc)+'右').count`),0);
   await press(win,'Escape');assert.ok(await ev(win,`document.querySelector('.writing-search-bar').hidden&&document.activeElement===document.querySelector('${selector}')`));
   await ev(win,`document.querySelector('${selector}').dispatchEvent(new KeyboardEvent('keydown',{key:'h',ctrlKey:true,isComposing:true,bubbles:true,cancelable:true}))`);assert.ok(await ev(win,'document.querySelector(".writing-search-bar").hidden'));
   const outlineHtml='<h1>文章标题</h1><p>'+('正文内容。'.repeat(100))+'</p><h2>第一节</h2><p>论点</p><h3>补充材料</h3><p>材料</p><h2>第二节</h2><p>结论</p>';
   await ev(win,`document.querySelector('${selector}').memoEditor.setHTML(${JSON.stringify(outlineHtml)})`);assert.ok(await ev(win,'document.querySelector(".writing-outline").hidden'));
   win.setContentSize(1360,800);await ev(win,'document.querySelector(".writing-outline-toggle").click()');await wait(()=>ev(win,'document.querySelectorAll(".writing-outline nav button").length===4'));
   assert.ok(await ev(win,'document.activeElement.matches(".writing-outline nav button")'),'opening outline focuses a heading for keyboard navigation');
   await ev(win,`document.querySelector('${selector}').memoEditor.focusTextBlock(0,4);document.querySelector('${selector}').memoEditor.insertText('已改')`);await wait(()=>ev(win,'document.querySelector(".writing-outline nav button").textContent.includes("已改")'));
   await ev(win,'document.querySelector(".writing-outline nav button:last-child").click()');assert.ok(await ev(win,`document.querySelector('${selector}').memoEditor.getSelection().anchor>10`));assert.ok(await ev(win,'!document.querySelector(".writing-outline").hidden&&document.querySelector(".writing-outline-toggle").getAttribute("aria-expanded")==="true"'),'outline stays open after navigating to a heading');
   await ev(win,`document.querySelector('${selector}').memoEditor.command('undo')`);assert.equal(await ev(win,`document.querySelector('${selector}').memoEditor.getHTML()`),outlineHtml);
   const overlayEdges=new Map();
   for(const width of [selector==='#noteEditor'?360:420,759,760,1360])for(const dark of [false,true]){win.setContentSize(width,800);await wait(()=>ev(win,`innerWidth===${width}`));await pause(100);await ev(win,`document.body.classList.toggle('dark',${dark});if(document.querySelector('.writing-outline').hidden)document.querySelector('.writing-outline-toggle').click()`);assert.ok(await ev(win,'document.documentElement.scrollWidth<=innerWidth'));const geometry=await ev(win,`(()=>{const panel=document.querySelector('.writing-outline').getBoundingClientRect(),body=document.querySelector('${selector}').getBoundingClientRect();return {left:panel.left,right:panel.right,width:body.width,editorLeft:body.left,viewport:innerWidth,panelBottom:panel.bottom,editorTop:(document.querySelector('.note-window-content')||document.querySelector('#trayComposer')).getBoundingClientRect().top};})()`);assert.ok(geometry.left>=0&&geometry.right<=geometry.viewport);if(width>=1360){assert.ok(geometry.width<=680.1);assert.ok(geometry.right<=geometry.editorLeft,JSON.stringify(geometry));}else assert.ok(geometry.panelBottom>geometry.editorTop&&geometry.right>geometry.editorLeft,JSON.stringify(geometry));await ev(win,'document.querySelector(".writing-outline nav button:first-child").click()');assert.equal(await ev(win,'document.querySelector(".writing-outline").hidden'),width<1360,'outline adapts at '+width+'px in '+(dark?'dark':'light')+' mode');
    if(width===759)overlayEdges.set(dark,[geometry.left,geometry.right]);
    if(width===760)assert.deepEqual([geometry.left,geometry.right],overlayEdges.get(dark),'overlay edges stay stable across the responsive boundary');
    assert.equal(await ev(win,'document.querySelector(".writing-outline-toggle").getAttribute("aria-expanded")'),String(width>=1360));
    if(width<1360){
     assert.equal(await ev(win,'document.activeElement.id'),selector.slice(1),'jump returns focus to the editor');
     await ev(win,'document.querySelector(".writing-outline-toggle").click()');
     await press(win,'Escape');
     assert.ok(await ev(win,'document.querySelector(".writing-outline").hidden'));
     assert.equal(await ev(win,'document.activeElement.id'),selector.slice(1),'Escape returns focus to the editor');
    }
    const clipped=await ev(win,`(()=>{
     const button=document.querySelector('#noteSaveStatus,#writingSaveStatus');
     const failures=[];
     for(const state of ['saving','saved','committed','conflict','saveError','error']){
       MemoEditor.setWritingSaveStatus(button,state);
       const rect=button.getBoundingClientRect(),more=document.querySelector('.writing-window-tools summary').getBoundingClientRect();
       if(!rect.width||button.scrollWidth>button.clientWidth+1||rect.right>more.left+1||rect.left<0||document.documentElement.scrollWidth>innerWidth)failures.push(state);
     }
     MemoEditor.setWritingSaveStatus(button,'');
     return failures;
    })()`);
    assert.deepEqual(clipped,[],'save feedback fits the header at '+width+'px');
    if(!dark)fs.writeFileSync(path.join(directory,selector.slice(1)+'-outline-'+width+'-light.png'),(await win.webContents.capturePage()).toPNG());}
   await ev(win,'document.querySelector(".writing-outline nav button").focus()');
   await ev(win,'document.querySelector(".writing-outline nav button").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowLeft",bubbles:true,cancelable:true}))');
   assert.equal(await ev(win,'document.querySelectorAll(".writing-outline nav button:not([hidden])").length'),1);
   await ev(win,'document.querySelector(".writing-outline nav button").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true,cancelable:true}))');
   assert.equal(await ev(win,'document.querySelectorAll(".writing-outline nav button:not([hidden])").length'),4);
   const chapters=Array.from({length:36},(_,i)=>'<h2>章节 '+i+'</h2>'+('<p>用于验证定位的正文段落。</p>'.repeat(12))).join('');
   await ev(win,`document.querySelector('${selector}').memoEditor.setHTML(${JSON.stringify(chapters)})`);
   await wait(()=>ev(win,'document.querySelectorAll(".writing-outline nav button").length===36'));
   // A wheel over the document does not transfer focus away from the sidebar.
   await ev(win,`(()=>{
     const mount=document.querySelector('${selector}'),scroll=mount.closest('.note-window-content')||mount;
     const nav=document.querySelector('.writing-outline nav');
     nav.querySelector('button').focus();nav.scrollTop=0;
     nav.dispatchEvent(new WheelEvent('wheel',{bubbles:true}));
     scroll.dispatchEvent(new WheelEvent('wheel',{bubbles:true}));
   })()`);
   for(const index of [9,18,31,15,2]){
    await ev(win,`(()=>{
      const mount=document.querySelector('${selector}'),scroll=mount.closest('.note-window-content')||mount;
      scroll.scrollTop+=mount.querySelectorAll('h2')[${index}].getBoundingClientRect().top-scroll.getBoundingClientRect().top-24;
    })()`);
    await wait(()=>ev(win,`(()=>{
      const nav=document.querySelector('.writing-outline nav'),a=nav.querySelector('[aria-current]');
      if(a?.title!=='章节 ${index}')return false;
      const box=nav.getBoundingClientRect(),r=a.getBoundingClientRect();
      return r.top>=box.top&&r.bottom<=box.bottom;
    })()`));
   }
   await ev(win,'document.querySelector(".writing-sidebar-resize").focus()');
   await press(win,'Home');
   assert.equal(await ev(win,'document.querySelector(".writing-outline").offsetWidth'),168);
   await press(win,'Right');
   assert.equal(await ev(win,'document.querySelector(".writing-outline").offsetWidth'),176);
   await press(win,'Enter');
   assert.equal(await ev(win,'document.querySelector(".writing-outline").offsetWidth'),264);
   const preeditCount=await ev(win,`document.querySelectorAll('.writing-outline nav button:not([hidden])').length`);await ev(win,`(()=>{const input=document.querySelector('.outline-tools input');input.focus();input.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));input.value='zhangjie';input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,inputType:'insertCompositionText'}));})()`);assert.equal(await ev(win,`document.querySelectorAll('.writing-outline nav button:not([hidden])').length`),preeditCount,'outline keeps prior chapters during preedit');assert.equal(await ev(win,`(()=>{const input=document.querySelector('.outline-tools input');input.value='章节 5';input.dispatchEvent(new CompositionEvent('compositionend',{data:'章节 5',bubbles:true}));return document.querySelectorAll('.writing-outline nav button:not([hidden])').length})()`),1);
   await ev(win,`document.querySelector('.outline-tools input').value='';document.querySelector('.outline-tools input').dispatchEvent(new Event('input'))`);
   const filterChapters=value=>ev(win,`(()=>{const q=document.querySelector('.outline-tools input');q.focus();q.value=${JSON.stringify(value)};q.dispatchEvent(new Event('input'));})()`);
   await filterChapters('章节 1');
   assert.ok(await ev(win,`['ArrowDown','Enter','Escape'].every(key=>{
     const input=document.querySelector('.outline-tools input');
     return input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,isComposing:true}))
       &&input===document.activeElement&&input.value==='章节 1'&&document.querySelector('.outline-match')?.title==='章节 1';
   })`),'IME candidate keys stay with the outline filter');
   await press(win,'Down');
   assert.equal(await ev(win,'document.querySelector(".outline-match").title'),'章节 10');
   await press(win,'Up');
   assert.equal(await ev(win,'document.querySelector(".outline-match").title'),'章节 1');
   await press(win,'Escape');
   assert.ok(await ev(win,'!document.querySelector(".writing-outline").hidden&&!document.querySelector(".outline-tools input").value'),'first Escape only clears the filter');
   await press(win,'Escape');
   assert.ok(await ev(win,'document.querySelector(".writing-outline").hidden'));
   await ev(win,'document.querySelector(".writing-outline-toggle").click()');
   await filterChapters('章节 5');
   await press(win,'Enter');
   assert.ok(await ev(win,'document.activeElement.matches(".ProseMirror")'),'chapter selection returns focus to writing');
   await wait(()=>ev(win,'document.querySelector(".writing-outline [aria-current=location]")?.textContent==="章节 5"'));
   await press(win,'F',['control']);
   assert.ok(await ev(win,'!document.querySelector(".writing-search-bar").hidden&&!document.querySelector(".writing-outline").hidden'),'find keeps the outline open');
   await press(win,'Escape');
   assert.ok(await ev(win,'document.querySelector(".writing-search-bar").hidden&&!document.querySelector(".writing-outline").hidden'),'Escape closes only find');
   const offset=await ev(win,`(()=>{const mount=document.querySelector('${selector}');const scroll=mount.closest('.note-window-content')||mount;return mount.querySelectorAll('h2')[5].getBoundingClientRect().top-scroll.getBoundingClientRect().top;})()`);
   assert.ok(Math.abs(offset-24)<=2,'chapter top offset '+offset);
   const chapterTop=()=>ev(win,`(()=>{const e=document.querySelector('${selector}'),s=e.closest('.note-window-content')||e;return e.querySelectorAll('h2')[5].getBoundingClientRect().top-s.getBoundingClientRect().top})()`);
   await ev(win,'document.querySelector(".writing-outline>div button").click()');
   assert.ok(Math.abs(await chapterTop()-offset)<=2,'closing outline preserves chapter position');
   await ev(win,'document.querySelector(".writing-outline-toggle").click()');
   assert.ok(Math.abs(await chapterTop()-offset)<=2,'opening outline preserves chapter position');
   win.setContentSize(800,720);
   await wait(()=>ev(win,'innerWidth===800'));
   await pause(100);
   assert.ok(Math.abs(await chapterTop()-offset)<=8,'resizing preserves chapter position');
   fs.writeFileSync(path.join(directory,selector.slice(1)+'-outline.png'),(await win.webContents.capturePage()).toPNG());
   await ev(win,'document.querySelector(".writing-outline>div button").click()');assert.ok(await ev(win,'document.querySelector(".writing-outline").hidden'));
   fs.writeFileSync(path.join(directory,selector.slice(1)+'.png'),(await win.webContents.capturePage()).toPNG());
  }
  for(const [win,selector]of [[note,'#noteEditor'],[compose,'#composeEditor']]){
   assert.ok(await ev(win,`document.querySelector('${selector}').getAttribute('contenteditable')==='true'&&!document.querySelector('#writingReadEdit').getClientRects().length`));
   await press(win,'F',['control']);
   await ev(win,'document.querySelector(".writing-search-bar [name=query]").value="用于验证";document.querySelector(".writing-search-bar [name=query]").dispatchEvent(new Event("input"))');
   await pause(150);
   assert.ok(await ev(win,'!document.querySelector(".writing-search-bar").hidden'));
   assert.ok(await ev(win,`document.querySelector('${selector}').memoEditor.searchState().count>0`));
   await press(win,'H',['control']);
   assert.ok(await ev(win,'!document.querySelector(".writing-search-bar [data-replace]").hidden'),'auto-edit supports replace');
   for(const width of [460,1080])for(const dark of [false,true]){
    win.setContentSize(width,800);await pause(100);
    await ev(win,'document.body.classList.toggle("dark",'+dark+');if(document.querySelector(".writing-outline").hidden)document.querySelector(".writing-outline-toggle").click()');
    await pause(120);
    await ev(win,'document.body.classList.toggle("dark",'+dark+');var preferences=MemoCore.displayPreferences({});document.body.style.setProperty("--memo-font-color",'+dark+'?preferences.fontColorDark:preferences.fontColorLight)');
    const geometry=await ev(win,`(()=>{const bar=document.querySelector(".writing-search-bar").getBoundingClientRect(),body=document.querySelector(".note-window-content,#trayComposer").getBoundingClientRect();return {outlineTop:document.querySelector(".writing-outline").getBoundingClientRect().top,barBottom:bar.bottom,bodyTop:body.top,overflow:document.documentElement.scrollWidth>innerWidth}})()`);
    assert.equal(geometry.overflow,false);
    assert.ok(geometry.barBottom<=geometry.bodyTop+1,JSON.stringify(geometry));
    assert.ok(geometry.barBottom<=geometry.outlineTop+1,JSON.stringify(geometry));
    assert.equal(await ev(win,'document.querySelector(".writing-search-bar [name=query]").focus();getComputedStyle(document.querySelector(".writing-outline")).visibility'),width<1008?'hidden':'visible');
    assert.equal(await ev(win,'getComputedStyle(document.body).backgroundColor===getComputedStyle(document.querySelector("header")).backgroundColor'),true);
    fs.writeFileSync(path.join(directory,selector.slice(1)+'-reading-'+width+'-'+dark+'.png'),(await win.webContents.capturePage()).toPNG());
   }
   await press(win,'Escape');
   assert.ok(await ev(win,`document.querySelector('${selector}').getAttribute('contenteditable')==='true'`));
  }
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd();document.querySelector("#noteEditor").memoEditor.insertText("撤销历史检查")');
  await ev(note,'document.dispatchEvent(new KeyboardEvent("keydown",{key:"s",ctrlKey:true,bubbles:true,cancelable:true}))');
  await wait(()=>ev(note,'document.querySelector("#noteSaveStatus").dataset.state==="committed"'));
  assert.ok(await ev(note,'document.querySelector("#noteEditor").memoEditor.command("undo")&&!document.querySelector("#noteEditor").textContent.includes("撤销历史检查")'),'autosave preserves undo history');
  console.log('PASS: direct edit, hidden read/save controls and find/replace in both themes and window sizes');
  console.log('PASS: both writing windows search literals and formatted runs, navigate matches, replace once/all with one undo, preserve image/reference atoms and respect IME; outline updates headings and navigates without changing undo or overflowing at minimum width, 759/760 and 1360px in both themes');console.log('Evidence: '+directory);
  electron.dialog.showMessageBox=async(_win,{buttons})=>({response:buttons.indexOf('保留草稿并关闭')});
  note.close();await wait(()=>ev(note,'!!document.querySelector(".writing-unsaved-confirm[open]")'));await ev(note,'document.querySelector(".writing-unsaved-confirm [value=discard]").click()');await wait(()=>note.isDestroyed());
  app.exit(0);
 }).catch(error=>{console.error(error);app.exit(1);});require('../desktop/main.cjs');
}
