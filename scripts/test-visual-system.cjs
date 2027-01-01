'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),electron=require('electron');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});
 const timer=setTimeout(()=>child.kill(),120000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js');
 const directory=fs.mkdtempSync(path.join(root,'work/visual-system-')),id='20261227080000-0000000000000001';
 process.env.MEMOFLOW_DATA_DIR=directory;process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';app.setAppPath(root);app.setPath('userData',path.join(directory,'profile'));fs.mkdirSync(path.join(directory,'data'));
 const now=new Date().toISOString(),longTitle='这是用于测试大纲长标题在窄侧栏中显示两行的真实测试文字';
 const html='<h1>写作视觉测试</h1><h2>'+longTitle+'</h2><h3>子章节</h3><p>'+('正文用于检验不同窗口宽度下的连续阅读。'.repeat(15))+'</p>'+Array.from({length:12},(_,n)=>`<h2>第 ${n+1} 节</h2><p>正常正文内容。</p>`).join('')+'<blockquote><p>引用内容</p></blockquote><pre data-language="js"><code>const long = '+('1 + '.repeat(45))+'2;</code></pre><table><tbody><tr><th>甲</th><th>乙</th></tr><tr><td>内容</td><td>内容</td></tr></tbody></table>';
 const notes=[{id,form:'document',content:'写作视觉测试\n'+longTitle+'\n子章节\n正文',html,created:now,updated:now,images:[],starred:true},...Array.from({length:64},(_,n)=>({id:'20261227070000-'+(n+16).toString(16).padStart(16,'0'),form:'document',content:'文稿 '+n+'\n'+('正文段落。'.repeat(40))+'独特关键词',html:'<h1>文稿 '+n+'</h1><p>'+('正文段落。'.repeat(40))+'独特关键词</p>',images:[],created:now,updated:new Date(Date.now()-86400000).toISOString()}))];
 notes[1].html+='<h2>另一篇的章节</h2><p>用于验证双窗口。</p>';
 fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(Core.upgrade({memos:notes})));
 const file=path.join(directory,'真实拖入.md'),original='# 原生拖入 Markdown\n\n**保留原件**\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n';fs.writeFileSync(file,original);
 const ev=(win,code)=>win.webContents.executeJavaScript(code,true),pause=ms=>new Promise(r=>setTimeout(r,ms));
 const wait=async(fn,label)=>{for(let i=0;i<250;i++){if(await fn())return;await pause(30);}throw Error('timeout: '+label);};
 const click=(w,s)=>ev(w,'document.querySelector('+JSON.stringify(s)+').click()');
 const win=async page=>{let w;await wait(()=>w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().endsWith('/'+page+'.html')),page);return w;};
 const shot=async(w,name)=>{fs.writeFileSync(path.join(directory,name+'.png'),(await w.webContents.capturePage()).toPNG());};
 app.whenReady().then(async()=>{
  const main=await win('index');await wait(()=>ev(main,'!!window.memoDesktop'),'main bridge');await ev(main,`memoDesktop.openNote('${id}')`);
  const note=await win('note');await wait(()=>ev(note,'document.body.classList.contains("long-writing")&&!!document.querySelector("#noteContent h1")'),'read note');note.setContentSize(960,760);await pause(150);
  await click(note,'.writing-outline-toggle');await wait(()=>ev(note,'document.querySelectorAll(".writing-outline nav button").length>10'),'outline');
  const heading=()=>ev(note,`(()=>{const b=[...document.querySelectorAll('.writing-outline nav button')].find(b=>b.title===${JSON.stringify(longTitle)}),s=b.querySelector('.writing-outline-title'),c=getComputedStyle(s);return {height:s.getBoundingClientRect().height,line:parseFloat(c.lineHeight),clamp:c.webkitLineClamp}})()`);
  const geom=await heading();assert.equal(geom.clamp,'2');assert.ok(geom.height<=geom.line*2+2);assert.ok(geom.height>geom.line+1,'long title wraps: '+JSON.stringify(geom));
  // Another renderer updates a different document after this outline was initialized.
  await ev(main,`memoDesktop.openNote('${notes[1].id}')`);
  let peer;
  await wait(()=>peer=BrowserWindow.getAllWindows().find(w=>w!==note&&w.webContents.getURL().endsWith('/note.html')),'second note');
  await wait(()=>ev(peer,'!!document.querySelector(".writing-outline-toggle")'),'second outline');
  const openOutline=async w=>{
   await wait(()=>ev(w,'document.body.classList.contains("long-writing")&&!!document.querySelector("#noteContent h2")&&!!document.querySelector(".writing-outline-toggle")'),'outline ready');
   await ev(w,'if(document.querySelector(".writing-outline").hidden)document.querySelector(".writing-outline-toggle").click()');
   await wait(()=>ev(w,'!!document.querySelector(".writing-outline nav button[aria-expanded]")'),'foldable heading');
  };
  await openOutline(peer);
  await Promise.all([
   click(peer,'.writing-outline nav button[aria-expanded] .writing-outline-disclosure'),
   ev(note,`[...document.querySelectorAll('.writing-outline nav button')].find(b=>b.title===${JSON.stringify(longTitle)}).querySelector('.writing-outline-disclosure').click()`)
  ]);
  await wait(()=>ev(note,`JSON.parse(localStorage.getItem('fomo-writing-outline-folds')||'[]').some(([key,values])=>key==='note:${id}'&&values.some(v=>v.includes(${JSON.stringify(longTitle)})))`),'fold saved per document');
  await wait(()=>ev(note,`JSON.parse(localStorage.getItem('fomo-writing-outline-folds')).some(([key,values])=>key==='note:${notes[1].id}'&&values.length)`),'peer fold saved');
  for(const w of [peer,note]){
   const loaded=new Promise(resolve=>w.webContents.once('did-finish-load',resolve));
   w.webContents.reload();await loaded;await openOutline(w);
   await wait(()=>ev(w,'!!document.querySelector(\'.writing-outline nav button[aria-expanded="false"]\')'),'fold restored after reload');
  }
  note.focus();
  await ev(peer,`localStorage.setItem('fomo-writing-library-scroll', JSON.stringify({'favorites|other':135}))`);
  await click(note,'.writing-sidebar-tabs [data-tab=library]');await wait(()=>ev(note,'document.querySelectorAll(".writing-library-rows button").length>=60'),'library');
  await wait(()=>ev(note,'(()=>{const r=document.querySelector(".writing-library-rows");return r.clientHeight>0&&r.scrollHeight>r.clientHeight&&r.getAttribute("aria-busy")==="false"})()'),'library layout');await ev(note,'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))'); await ev(note,'document.querySelector(".writing-library-rows").scrollTop=260');await pause(180);const libraryTop=await ev(note,'document.querySelector(".writing-library-rows").scrollTop');assert.ok(libraryTop>0,'scrollable library');
  await wait(()=>ev(peer,`JSON.parse(localStorage.getItem('fomo-writing-library-scroll'))['recent|']>0`),'library scroll persisted');
  assert.equal(await ev(peer,`JSON.parse(localStorage.getItem('fomo-writing-library-scroll'))['favorites|other']`),135,'other filter scroll preserved');
  peer.close();note.focus();
  await click(note,'.writing-sidebar-tabs button:first-child');await click(note,'.writing-sidebar-tabs [data-tab=library]');await pause(350);const restored=await ev(note,'document.querySelector(".writing-library-rows").scrollTop');assert.ok(Math.abs(restored-libraryTop)<=3,'library scroll restored '+libraryTop+' -> '+restored);
  await ev(note,'const q=document.querySelector(".writing-library input");q.value="独特关键词";q.dispatchEvent(new Event("input"));');await wait(()=>ev(note,'document.querySelectorAll(".writing-library-rows mark").length>0'),'safe search highlights');assert.equal(await ev(note,'document.querySelector(".writing-library-rows mark").textContent'),'独特关键词');
  await click(note,'.writing-sidebar-tabs button:first-child');
  let matrix=0;
  async function measure(w,mode,includeShot=false){
   for(const dark of [false,true])for(const width of [380,460,760,960,1366,1500])for(const zoom of [1,1.25,1.5]){
    w.setContentSize(width,760);w.webContents.setZoomFactor(zoom);await pause(55);
    await ev(w,`document.body.classList.toggle('dark',${dark});document.body.style.setProperty('--memo-font-color',${dark}?MemoCore.displayPreferences({}).fontColorDark:MemoCore.displayPreferences({}).fontColorLight);if(document.querySelector('.writing-outline').hidden)document.querySelector('.writing-outline-toggle').click()`);await pause(55);
    const result=await ev(w,`(()=>{const p=document.querySelector('.writing-outline'),r=p.getBoundingClientRect();return {viewport:innerWidth,overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth,panel:r.right,left:r.left,hidden:p.hidden}})()`);
    if(result.overflow>2){console.log('overflow elements',await ev(w,`[...document.querySelectorAll('body *')].map(e=>{const r=e.getBoundingClientRect();return [e.id||e.className?.baseVal||e.className||e.tagName,r.right,r.width,getComputedStyle(e).display]}).filter(x=>x[2]>0&&x[1]>innerWidth+2).slice(0,20)`));await shot(w,'failure-'+mode+'-'+width+'-'+zoom);}
    assert.ok(result.overflow<=2,`${mode} @ ${width}/${zoom} dark=${dark}: ${JSON.stringify(result)}`);assert.ok(result.hidden||result.left>=-1&&result.panel<=result.viewport+2,`${mode} panel outside viewport: ${JSON.stringify(result)}`);matrix++;
    if(includeShot&&zoom===1&&(width===460||width===960))await shot(w,`${mode}-${width}-${dark?'dark':'light'}`);
    const replace=true;
    await ev(w,`document.dispatchEvent(new KeyboardEvent('keydown',{key:'${replace?'h':'f'}',ctrlKey:true,bubbles:true,cancelable:true}))`);
    await pause(50);
    const controls=await ev(w,`(()=>{
      const bar=document.querySelector('.writing-search-bar:not([hidden])');
      const input=bar?.querySelector('[name=query]');
      const clipped=[...document.querySelectorAll('header .writing-header-actions,.writing-sidebar-tabs,.writing-search-bar,.writing-search-bar>div')].filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width&&(r.left < -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2);
      }).map(el=>el.className||el.tagName);
      return {clipped,query:input?.offsetWidth,height:input?.offsetHeight,replace:!!bar?.querySelector('[data-replace]')?.offsetHeight};
    })()`);
    assert.ok(!controls.clipped.length&&controls.query>=48&&controls.height===30&&controls.replace===replace,
      `${mode} controls @ ${width}/${zoom} dark=${dark}: ${JSON.stringify(controls)}`);
    await click(w,'.writing-search-bar [data-close]');
   }
   w.webContents.setZoomFactor(1);w.setContentSize(960,760);await pause(140);
  }
  await wait(()=>ev(note,'document.body.classList.contains("note-editing")'),'editing');await measure(note,'existing-clean',true);
  await ev(note,'document.querySelector("#noteEditor").memoEditor.focusEnd();document.querySelector("#noteEditor").memoEditor.insertText(" updated")');await measure(note,'existing-edited',true);
  // The generic RPC must not grant path-based access. A real File object via Chromium's file input is required.
  const denied=await ev(note,`localFiles.request('drop',{file:${JSON.stringify(file)}})`);assert.ok(denied.error);
  await ev(note,"const input=document.createElement('input');input.type='file';input.id='dropFixture';document.body.append(input);");
  const debuggerApi=note.webContents.debugger;debuggerApi.attach('1.3');
  const {root:tree}=await debuggerApi.sendCommand('DOM.getDocument');const {nodeId}=await debuggerApi.sendCommand('DOM.querySelector',{nodeId:tree.nodeId,selector:'#dropFixture'});
  await debuggerApi.sendCommand('DOM.setFileInputFiles',{nodeId,files:[file]});debuggerApi.detach();
  await ev(note,"const files=document.querySelector('#dropFixture').files;const dt=new DataTransfer();dt.items.add(files[0]);document.querySelector('#noteEditor').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));");
  await wait(()=>ev(note,'!!document.querySelector(".writing-unsaved-confirm[open]")'),'drop confirmation');await click(note,'.writing-unsaved-confirm [value=save]');
  await wait(()=>ev(note,'document.body.classList.contains("local-active")&&document.querySelector("#noteEditor").textContent.includes("原生拖入 Markdown")'),'native file drop');await ev(note,'document.querySelector("#dropFixture").remove()');assert.equal(fs.readFileSync(file,'utf8'),original);await measure(note,'local-markdown',true);
  await click(note,'#returnToWriting');await wait(()=>ev(note,'!document.body.classList.contains("local-active")'),'return without losing document');assert.equal(fs.readFileSync(file,'utf8'),original);
  // New compose editor has the same geometry and uses its own draft.
  await ev(note,'document.querySelector("#composeNote").click()');const compose=await win('compose');await wait(()=>ev(compose,'!!document.querySelector("#composeEditor")?.memoEditor&&document.querySelector("#composeEditor").getAttribute("aria-busy")==="false"&&!document.querySelector("#writingMode").disabled'),'compose ready');
  await ev(compose,'if(!document.body.classList.contains("long-writing"))document.querySelector("#writingMode").click()');await wait(()=>ev(compose,'document.body.classList.contains("long-writing")'),'compose writing mode');await ev(compose,`document.querySelector('#composeEditor').memoEditor.setHTML(${JSON.stringify(html)})`);await measure(compose,'new-compose',true);
  console.log(`PASS: ${matrix} theme/width/zoom checks, outline wrapping and durable fold, library search and scroll, OS-backed markdown drop, original unchanged. Evidence: ${directory}`);
  app.exit(0);
 }).catch(error=>{console.error(error);console.log('Evidence:',directory);app.exit(1);});
 require('../desktop/main.cjs');
}
