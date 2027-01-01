'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),electron=require('electron'),root=path.resolve(__dirname,'..');
if(typeof electron==='string'){const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;const child=require('node:child_process').spawnSync(electron,['--headless','--no-sandbox','--disable-gpu',__filename],{env,stdio:'inherit',windowsHide:true,timeout:90000});if(child.error)throw child.error;process.exitCode=child.status??1;return;}
const {app,BrowserWindow}=electron,Core=require('../dist/core.js'),{FileStore}=require('../desktop/file-store.cjs');
const dir=fs.mkdtempSync(path.join(root,'work/ai-artifact-')),data=path.join(dir,'data');fs.mkdirSync(data);
process.env.MEMOFLOW_DATA_DIR=dir;process.env.MEMOFLOW_ALLOW_MULTI_INSTANCE='1';process.env.MEMOFLOW_SKIP_ID_MIGRATION='1';process.env.FOMO_ISOLATED_TEST='1';app.setAppPath(root);app.setPath('userData',path.join(dir,'profile'));
const doc='20261230070000-0000000000000001',note='20261230070000-0000000000000002',other='20261230070000-0000000000000003',now='2026-12-30T07:00:00Z',entry=(id,form,content)=>({id,form,content,html:'<p>'+content+'</p>',created:now,updated:now,images:[]});
const state=Core.upgrade({memos:[entry(doc,'document','原文不得覆盖'),entry(note,'note','待加入素材'),entry(other,'note','另一素材')]});fs.writeFileSync(path.join(data,'state.json'),JSON.stringify(state));
const store=new FileStore(data),pause=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){let main;for(let i=0;i<300&&!main;i++){main=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/index.html'));await pause(30);}assert.ok(main);const get=()=>store.readState();
 const source=(await get()).memos.find(m=>m.id===note),before=(await get()).memos.find(m=>m.id===doc);
 const attach=s=>main.webContents.executeJavaScript('memoDesktop.aiAttachMaterials('+JSON.stringify({documentId:doc,sources:s})+')');
 await assert.rejects(attach([{id:note,updated:'stale'}]),/来源已变化/);assert.equal((await get()).memos.find(m=>m.id===doc).content,before.content);
 assert.deepEqual(await attach([{id:note,updated:source.updated}]),{added:1});
 const draft=await store.readNoteDraft(doc);assert.ok(draft);assert.deepEqual(draft.materialIds,[note]);assert.equal(draft.content,before.content);assert.deepEqual((await get()).memos.find(m=>m.id===doc),before);
 const second=(await get()).memos.find(m=>m.id===other);await assert.rejects(attach([{id:other,updated:second.updated}]),/正在打开/);assert.deepEqual((await store.readNoteDraft(doc)).materialIds,[note]);assert.deepEqual((await get()).memos.find(m=>m.id===doc),before);
 console.log('PASS AI artifact attachment: rejects stale source, opens isolated document draft, preserves original and guards open draft');app.exit(0);
}
require('../desktop/main.cjs');app.whenReady().then(run).catch(e=>{console.error(e);app.exit(1);});
