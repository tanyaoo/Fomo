'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),electron=require('electron'),root=path.resolve(__dirname,'..');
if(typeof electron==='string'){
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const child=require('node:child_process').spawn(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true});const timer=setTimeout(()=>child.kill(),60000);child.on('exit',code=>{clearTimeout(timer);process.exitCode=code??1;});
}else{
 const {app,BrowserWindow}=electron,Core=require('../dist/core.js');fs.mkdirSync(path.join(root,'work'),{recursive:true});const directory=fs.mkdtempSync(path.join(root,'work/note-scrollbar-'));process.env.MEMOFLOW_DATA_DIR=directory;app.setAppPath(root);fs.mkdirSync(path.join(directory,'data'));
 const now='2026-10-25T06:00:00Z',state=Core.upgrade({profile:'滚动验证',memos:Array.from({length:32},(_,index)=>({id:'20261025060000-'+index.toString(16).padStart(16,'0'),content:'滚动示例 '+index+'\n'+('保留笔记内容。'.repeat(20)),html:'',images:[],created:now,updated:now,deleted:false,starred:false}))});fs.writeFileSync(path.join(directory,'data/state.json'),JSON.stringify(state));
 let win;const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),ev=code=>win.webContents.executeJavaScript(code,true);
 async function run(){
  for(let i=0;i<160;i++){win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('app/index.html'));if(win)break;await pause(35);}assert.ok(win);win.webContents.setBackgroundThrottling(false);win.setContentSize(1087,900);for(let i=0;i<160;i++){if(await ev('document.querySelectorAll("#memos .memo").length===32'))break;await pause(35);}
  let layout;for(let i=0;i<160;i++){await ev('document.querySelector("#memos").dispatchEvent(new Event("scroll"))');layout=await ev('(()=>{const list=document.querySelector("#memos"),thumb=document.querySelector("#memoScrollThumb"),r=thumb.getBoundingClientRect();return {width:r.width,height:r.height,expected:Math.min(list.clientHeight,Math.max(24,list.clientHeight**2/list.scrollHeight)),overflow:list.scrollHeight>list.clientHeight,horizontal:list.scrollWidth>list.clientWidth,hidden:thumb.hidden,overflowY:getComputedStyle(list).overflowY};})()');if(layout.width===5&&layout.overflow&&layout.horizontal===false)break;await pause(35);}assert.equal(layout.width,5,JSON.stringify(layout));assert.ok(Math.abs(layout.height-layout.expected)<1);assert.ok(layout.overflow);assert.equal(layout.horizontal,false);console.log('PASS: thumb is five pixels wide and proportional to visible content');
  await ev('document.querySelector("#memos").scrollTop=0;document.querySelector("#memos").dispatchEvent(new WheelEvent("wheel"))');await pause(70);const point=await ev('(()=>{const r=document.querySelector("#memoScrollThumb").getBoundingClientRect();return {x:Math.round(r.left+2),y:Math.round(r.top+8)};})()');
  assert.ok(await ev('document.querySelector("#memos .memo").getBoundingClientRect().right < '+point.x),'drag starts outside cards');
  const mouse=(type,x,y,modifiers=[])=>win.webContents.sendInputEvent({type,x,y,button:'left',clickCount:1,modifiers});
  mouse('mouseMove',point.x,point.y);
  mouse('mouseDown',point.x,point.y);
  await pause(50);
  assert.ok(await ev('document.querySelector("#memoScrollThumb").classList.contains("dragging")'),'pressed thumb captures drag');
  let top=0;
  for(const delta of [25,60,100]){
   mouse('mouseMove',point.x-32,point.y+delta,['leftButtonDown']);
   let next=top;
   for(let i=0;i<50&&next<=top;i++){
    await pause(20);
    next=await ev('document.querySelector("#memos").scrollTop');
   }
   assert.ok(next>top,'drag continues outside the thumb');top=next;
  }
  mouse('mouseUp',point.x-32,point.y+100);
  await pause(100);
  assert.equal(await ev('document.querySelector("#memoScrollThumb").classList.contains("dragging")'),false,'mouse release ends scrollbar dragging');
  win.webContents.sendInputEvent({type:'mouseMove',x:point.x,y:point.y+150});await pause(60);
  assert.equal(await ev('document.querySelector("#memos").scrollTop'),top,'released thumb stops scrolling');
  console.log('PASS: proportional thumb captures off-track drags and releases');
  await ev('document.querySelector("#memoScrollThumb").dispatchEvent(new KeyboardEvent("keydown",{key:"End",bubbles:true}))');await pause(50);assert.ok(await ev('(()=>{const list=document.querySelector("#memos");return Math.abs(list.scrollTop-(list.scrollHeight-list.clientHeight))<2;})()'));await ev('document.querySelector("#memoScrollThumb").dispatchEvent(new KeyboardEvent("keydown",{key:"Home",bubbles:true}))');assert.equal(await ev('document.querySelector("#memos").scrollTop'),0);console.log('PASS: the proportional thumb still reaches both ends');
  win.webContents.sendInputEvent({type:'mouseMove',x:60,y:80});await ev('document.querySelector("#memos").scrollTop+=100');await pause(70);assert.ok(await ev('document.querySelector("#memoScrollThumb").classList.contains("visible")'));console.log('PASS: scrolling reveals the proportional handle');
  fs.writeFileSync(path.join(directory,'scroll-visible.png'),(await win.webContents.capturePage()).toPNG());await ev('(()=>{const thumb=document.querySelector("#memoScrollThumb");thumb.style.pointerEvents="none";thumb.dispatchEvent(new PointerEvent("pointerleave"));})()');let status;for(let i=0;i<50;i++){await pause(100);status=await ev('(()=>{const t=document.querySelector("#memoScrollThumb");return {visible:t.classList.contains("visible"),dragging:t.classList.contains("dragging"),hover:t.matches(":hover")};})()');if(!status.visible)break;}assert.equal(status.visible,false,JSON.stringify(status));await ev('document.querySelector("#memoScrollThumb").style.pointerEvents=""');console.log('PASS: scrolling state clears after inactivity');
  win.setMinimumSize(360,480);win.setContentSize(390,800);let stable=0,edge;
  for(let i=0;i<100&&stable<5;i++){await pause(35);edge=await ev(`(()=>{const t=document.querySelector('#memoScrollThumb'),r=t.getBoundingClientRect(),c=document.querySelector('#memos .memo').getBoundingClientRect();return {viewport:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,left:r.left,right:r.right,cardRight:c.right,hidden:t.hidden}})()`);const fits=edge.viewport<=400&&edge.viewport>=360&&!edge.hidden&&edge.scroll<=edge.viewport&&edge.right+5<=edge.client+0.5&&edge.left>=edge.cardRight;stable=fits?stable+1:0;}
  assert.ok(stable>=5,`narrow scrollbar hit target stays outside cards and inside viewport: ${JSON.stringify(edge)}`);console.log('PASS: narrow scrollbar hit target remains inside viewport');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory,'data/state.json'))).memos,state.memos);console.log('PASS: scrolling preserves saved notes');console.log('Scrollbar: 7 checks passed; isolated evidence: '+directory);await pause(700);app.exit(0);
 }
 require('../desktop/main.cjs');app.whenReady().then(run).catch(error=>{console.error(error);app.exit(1);});
}
