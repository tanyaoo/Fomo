'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const args=['--no-sandbox','--disable-gpu',__filename];
  if(env.FOMO_LOCAL_VISIBLE==='1')args.push('--fomo-dev-preview');else args.unshift('--headless');
  const child=require('node:child_process').spawn(electron,args,{env,stdio:'inherit',windowsHide:true});
  const timer=setTimeout(()=>child.kill(),90000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow,dialog,Tray}=electron,Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
 fs.mkdirSync(path.join(root,'work'),{recursive:true});
 const directory=fs.mkdtempSync(path.join(root,'work/local-qa-')),data=path.join(directory,'data');
 process.env.MEMOFLOW_DATA_DIR=directory;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';
 app.setAppPath(root);app.setPath('userData',path.join(directory,'profile'));fs.mkdirSync(data);
 let menu;
 const setMenu=Tray.prototype.setContextMenu;
 Tray.prototype.setContextMenu=function(value){menu=value;return setMenu.call(this,value);};
 const ids=[1,2,3,4].map(i=>'20261214080000-000000000000000'+i);
 const doc=ids[1];
 const initial=Core.upgrade({memos:ids.map((id,i)=>({
   id,created:'2026-12-14T00:00:00Z',updated:'2026-12-14T00:00:00Z',images:[],starred:i<2,
   ...[{form:'note',content:'晨间随想 #写作',references:[doc],pinned:true},{form:'document',content:'写作时的节奏\n第一段 #写作',html:'<h1>写作时的节奏</h1><p>第一段 #写作</p>'},
   {content:'旧笔记\n整理前',html:'<h1>旧笔记</h1><p>整理前</p>'},{content:'临时记录'}][i]
 }))});
 fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(initial));
 const store=new FileStore(data),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const ev=(w,code)=>w.webContents.executeJavaScript(code,true);
 const click=(w,s)=>ev(w,'document.querySelector('+JSON.stringify(s)+').click()');
 const wait=async(fn,label)=>{for(let i=0;i<180;i++){if(await fn())return;await pause(45);}throw Error('timeout '+(label||fn.toString()));};
 const until=(w,code)=>wait(()=>ev(w,code),code);
 const win=async page=>{let found;await wait(()=>found=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/'+page+'.html')),page);return found;};
 const shot=async(w,name)=>{
  for(let attempt=0;attempt<3;attempt++){
   await pause(250);
   try{fs.writeFileSync(path.join(directory,name+'.png'),(await w.webContents.capturePage()).toPNG());return;}
   catch(error){if(attempt===2||w.isDestroyed())throw error;}
  }
 };
 const writing=(w,a)=>click(w,'[data-writing="'+a+'"]');

 console.log(directory);
 app.on('web-contents-created',(_,wc)=>wc.on('console-message',details=>{if(details.level==='error')console.error(details.message,details.lineNumber);}));
 app.whenReady().then(async()=>{
  const main=await win('index');await until(main,'!!document.querySelector("[data-writing=short]")');
  await pause(1000);main.setSize(1050,850);
  await store.composeDraft({content:'原有托盘草稿',html:'<p>原有托盘草稿</p>',images:[]});
  const before=(await store.readState()).memos,draft=await store.readComposeDraft();
  const folder=path.join(directory,'写作空间'),sub=path.join(folder,'随笔');
  fs.mkdirSync(sub,{recursive:true});
  const file=path.join(folder,'春天的第一封信.md'),other=path.join(sub,'山野.markdown');
  const original='# 春天的第一封信\n\n清早推开窗，第一场春雨刚刚停下。\n\n## 写在路上\n\n- 听见鸟鸣\n- 看见枝头的新叶\n\n> 好的记录，始于一次停留。\n\n[山野](随笔/山野.markdown)';
  fs.writeFileSync(file,original);fs.writeFileSync(other,'# 山野\n');
  let open=folder,save=path.join(folder,'另一封信.md');
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[open]});
  dialog.showSaveDialog=async()=>({canceled:false,filePath:save});
  dialog.showMessageBox=async()=>({response:1});
  await writing(main,'docs');await until(main,'!!document.querySelector("[data-writing=files]")');
  const launch=async()=>{
    await writing(main,'files');const local=await win('local');
    await until(local,'typeof busy!=="undefined"&&!busy&&!!library');return local;
  };
  let w=await launch();
  const check=code=>until(w,'!busy&&('+code+')');
  const action=async id=>{await click(w,id);await check('true');};
  const input=text=>ev(w,'source.focus();document.execCommand("insertText",false,'+JSON.stringify(text)+')');
  const row=(name,root='#tree')=>root+' .item[data-path$="'+name+'"]';
  await action('#startFolder');await check('!!document.querySelector("#tree .branch .item")');
  await action(row('春天的第一封信.md'));await check('doc?.name==="春天的第一封信.md"');
  await action('[data-mode=split]');await check('!!preview.querySelector("a")');
  await shot(w,'split');
  await action('#preview a');await check('doc?.name==="山野.markdown"');
  await action('[data-mode=edit]');await ev(w,'source.setSelectionRange(source.value.length,source.value.length)');
  await input('草稿保留');await check('dirty');w.close();await wait(()=>w.isDestroyed(),'close checkpoint');
  assert.equal(fs.readFileSync(other,'utf8'),'# 山野\n');
  const state=await store.readState();
  await store.save(state,{...state,theme:'dark'});
  w=await launch();await check('document.body.classList.contains("dark")');
  await action(row('山野.markdown','#recent'));await check('source.value.endsWith("草稿保留")&&dirty');
  await action('#save');assert.equal(fs.readFileSync(other,'utf8'),'# 山野\n草稿保留');
  await action(row('春天的第一封信.md','#recent'));await action('[data-mode=edit]');
  await input('未保存');fs.writeFileSync(file,'# 磁盘更新');
  await action('#save');await check('document.querySelector("#conflict").open');await shot(w,'conflict');
  await action('#copy');assert.equal(fs.readFileSync(file,'utf8'),'# 磁盘更新');
  assert.ok(fs.readFileSync(save,'utf8').includes('未保存'));
  const old=save;save=path.join(sub,'信件.md');
  await action('#move');assert.ok(!fs.existsSync(old)&&fs.existsSync(save));
  open=path.join(sub,'换名.md');fs.renameSync(save,open);await action('#save');await action('#reconnect');
  assert.equal(await ev(w,'doc.path'),open);
  await ev(w,'document.querySelector("#search").value="换名";document.querySelector("#search").dispatchEvent(new Event("input"))');
  await check('document.querySelector("#tree").innerText.includes("换名.md")');
  await action('#close');await action('#new');await input('# 新文件');
  save=path.join(folder,'新文件.md');await action('#save');assert.equal(fs.readFileSync(save,'utf8'),'# 新文件');
  w.setSize(515,640);await pause(280);
  await action('[data-mode=read]');await check('!!preview.querySelector("h1")');
  assert.ok(await ev(w,'document.documentElement.scrollWidth<=innerWidth'));
  await shot(w,'dark');await action('#toggle');await shot(w,'narrow');
  w.close();await wait(()=>w.isDestroyed(),'final close');
  const previous=save;open=path.join(folder,'重新定位.md');fs.renameSync(previous,open);
  menu.items.find(item=>item.label==='本地 Markdown').click();
  w=await win('local');await check('!!library');
  await action(row('新文件.md','#recent'));assert.equal(await ev(w,'doc.path'),open);
  await action('[data-mode=edit]');
  await ev(w,'source.focus();source.setSelectionRange(2,2)');
  await input('键盘');
  const key=(keyCode,modifiers=['control'])=>{
    for(const type of ['keyDown','keyUp'])w.webContents.sendInputEvent({type,keyCode,modifiers});
  };
  key('S');await check('!dirty');
  assert.equal(fs.readFileSync(open,'utf8'),'# 键盘新文件');
  await action('#close');await action('#toggle');await check('!!document.querySelector(".folder .actions")');
  await action('.folder .actions [data-icon=folderPlus]');
  await ev(w,'document.querySelector("#folderName").value="新目录";document.querySelector("#folderDialog .primary").click()');
  await wait(()=>fs.existsSync(path.join(folder,'新目录')),'new directory');
  await check('!busy');
  await ev(w,'window.confirm=()=>true;void 0');await action('.folder .actions [data-icon=close]');
  assert.ok(fs.existsSync(file));assert.equal(await ev(w,'library.roots.length'),0);
  w.close();await wait(()=>w.isDestroyed(),'close after unmount');
  await writing(main,'open:'+doc);
  const note=await win('note');await until(note,'!!document.querySelector(".writing-local-files")');
  await click(note,'.writing-outline-toggle');await click(note,'.writing-sidebar-tabs button:last-child');
  await click(note,'.writing-local-files');w=await win('local');await check('!!library');
  open=other;await action('#start');await check('doc?.path!==null');
  assert.equal(await ev(w,'doc.path'),other);
  await shot(w,'opened');
  const long='---\ntitle: 测试\n---\n# 长文\n'+('一段较长的文字。'.repeat(10)+'\n\n').repeat(240)+'## 下一章\n结语。';
  open=path.join(folder,'测试长文.md');fs.writeFileSync(open,long);
  await action('#quickOpen');await action('[data-mode=split]');await action('#outlineTab');
  await check('document.querySelectorAll("#outline button").length===2');
  await action('#outline button:last-child');
  await check('source.scrollTop>500&&preview.scrollTop>500');
  assert.equal(await ev(w,'source.selectionStart'),long.indexOf('## 下一章'));
  await shot(w,'outline');
  await action('#close');await action(row('测试长文.md','#recent'));
  await check('source.scrollTop>500&&preview.scrollTop>500');
  assert.equal(await ev(w,'source.selectionStart'),long.indexOf('## 下一章'));
  assert.equal(fs.readFileSync(open,'utf8'),long);
  w.close();await wait(()=>w.isDestroyed(),'closed after restore');
  await click(note,'[data-writing-action=localFiles]');
  w=await win('local');await check('!!library');
  await action('#startNew');await input('未命名的第一篇');
  save=path.join(folder,'另一篇.md');await action('#create');await check('doc?.name==="另一篇.md"');
  await action('#recent .item');assert.equal(await ev(w,'source.value'),'未命名的第一篇');
  w.close();await wait(()=>w.isDestroyed(),'scratch close');
  assert.deepEqual((await store.readState()).memos,before);assert.deepEqual(await store.readComposeDraft(),draft);
  console.log('PASS local Markdown, folders, preview, reopen, conflict, save, move, reconnect and isolated Fomo state');app.exit(0);
 }).catch(async error=>{
  console.error(error);for(const w of BrowserWindow.getAllWindows())if(!w.isDestroyed())await shot(w,'fail-'+w.id).catch(()=>{});app.exit(1);
 });
 require('../desktop/main.cjs');
}
