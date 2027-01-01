'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),electron=require('electron'),root=path.resolve(__dirname,'..');
if(typeof electron==='string'){const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:90000});if(child.error)throw child.error;process.exitCode=child.status??1;return;}
const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),dir=fs.mkdtempSync(path.join(root,'work/ipc-window-boundary-')),data=path.join(dir,'data');
fs.mkdirSync(data);Object.assign(process.env,{MEMOFLOW_DATA_DIR:dir,MEMOFLOW_ALLOW_MULTI_INSTANCE:'1',MEMOFLOW_SKIP_ID_MIGRATION:'1',FOMO_ISOLATED_TEST:'1'});app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));
const now=new Date().toISOString();fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(Core.upgrade({memos:[{id:'n1',content:'合成笔记：浮窗授权边界 #测试',created:now,updated:now,images:[],deleted:false}]})));
const pause=ms=>new Promise(r=>setTimeout(r,ms));async function until(fn,label){for(let i=0;i<250;i++){const v=await fn();if(v)return v;await pause(35);}throw Error('timeout '+label);}
async function run(){const main=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/index.html')),'main');main.setContentSize(1280,850);const ev=c=>main.webContents.executeJavaScript(c,true);await until(()=>ev('!!document.querySelector(\'.memo[data-id="n1"] .memo-menu-button\')'),'card');
 const state=fs.readFileSync(path.join(data,'state.json'));
 await ev('document.querySelector(\'.memo[data-id="n1"] .memo-menu-button\').click()');await until(()=>ev('!!document.querySelector(\'.memo-menu [data-action="more"]\')'),'menu');await ev('document.querySelector(\'.memo-menu [data-action="more"]\').click()');await until(()=>ev('!!document.querySelector(\'.memo-menu [data-action="float"]\')'),'float entry');await ev('document.querySelector(\'.memo-menu [data-action="float"]\').click()');await until(()=>ev('!!document.querySelector(\'.float-card[data-float-id="n1"]\')'),'actual in-page float route');await ev('memoDesktop.openNote("n1",true)');
 const floating=await until(()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().includes('/float.html')),'float window'),fv=c=>floating.webContents.executeJavaScript(c,true);
 await until(()=>fv('!!document.querySelector(\'.card[data-id="n1"]\')'),'float authorized read');
 assert.equal(await fv('memoFloat.read().then(x=>x.items[0].id)'),'n1');await fv('document.querySelector("#clear").click()');await until(()=>fv('!!document.querySelector("#empty")&&!document.querySelector("#undo").hidden'),'clear only float');await fv('document.querySelector("#undo").click()');await until(()=>fv('!!document.querySelector(\'.card[data-id="n1"]\')'),'undo restores float');assert.deepEqual(fs.readFileSync(path.join(data,'state.json')),state);
 const noteBytes=JSON.stringify(JSON.parse(state).memos);
 for(const mode of ['light','dark','light']){
  await ev('memoDesktop.setTheme('+JSON.stringify(mode)+')');
  await until(()=>fv('document.body.classList.contains("dark")==='+String(mode==='dark')),'native float follows '+mode);
  const colors=await fv('(()=>{const card=document.querySelector(".card"),panel=document.querySelector("#panel"),tag=document.querySelector(".card .tag");return {card:getComputedStyle(card).backgroundColor,panel:getComputedStyle(panel).backgroundColor,ink:getComputedStyle(card).color,tag:tag&&getComputedStyle(tag).backgroundColor};})()');
  assert.equal(colors.card,mode==='dark'?'rgb(34, 36, 35)':'rgb(255, 254, 250)');
  assert.equal(colors.panel,mode==='dark'?'rgb(41, 42, 39)':'rgb(244, 242, 236)');
  assert.equal(colors.ink,mode==='dark'?'rgb(190, 187, 179)':'rgb(81, 78, 71)');
  assert.ok(colors.tag,'actual note tag retained');
  await pause(200);floating.webContents.invalidate();await floating.webContents.capturePage();await pause(80);fs.writeFileSync(path.join(dir,'native-float-'+mode+'.png'),(await floating.webContents.capturePage()).toPNG());
 }
 assert.equal(JSON.stringify(JSON.parse(fs.readFileSync(path.join(data,'state.json'))).memos),noteBytes,'theme change never changes note data');
 console.log('PASS actual in-page float entry and separately authorized native float IPC read, clear/undo, unchanged note file '+dir);app.exit(0);}
require('../desktop/main.cjs');app.whenReady().then(run).catch(e=>{console.error(e);app.exit(1);});

