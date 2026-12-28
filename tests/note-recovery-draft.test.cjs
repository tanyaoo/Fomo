'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {FileStore}=require('../desktop/file-store.cjs'),Core=require('../dist/core.js');
const base=id=>Core.validate({memos:[{id,content:'原文',html:'<p>原文</p>',images:[],created:'2026-12-10T08:00:00Z',updated:'2026-12-10T08:00:00Z'}]}).memos[0];
const draft=id=>({base:base(id),content:'未提交',html:'<h2>未提交</h2>',images:[],selection:{anchor:2,head:4},scrollTop:100,longMode:true});
async function fixture(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-note-draft-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const store=new FileStore(dir);await store.init();return {store,dir};}
test('native recovery drafts survive restart and isolate each memo without changing state or other drafts',async t=>{const {store,dir}=await fixture(t),original=await fs.readFile(store.file,'utf8');await store.composeDraft({content:'新建草稿',html:'<p>新建草稿</p>',images:[]});await store.writeNoteDraft('a',draft('a'));await store.writeNoteDraft('b',draft('b'));const reopened=new FileStore(dir);assert.deepEqual(await reopened.readNoteDraft('a'),draft('a'));assert.deepEqual(await reopened.readNoteDraft('b'),draft('b'));assert.equal(await fs.readFile(store.file,'utf8'),original);assert.equal((await store.readComposeDraft()).content,'新建草稿');assert.equal(await store.clearNoteDraftIfMatches('a',draft('b')),false);assert.ok(await store.readNoteDraft('a'));assert.equal(await store.clearNoteDraftIfMatches('a',draft('a')),true);assert.equal(await store.readNoteDraft('a'),null);assert.ok(await store.readNoteDraft('b'));});
test('corrupt and invalid recovery drafts are preserved and path traversal is rejected',async t=>{const {store}=await fixture(t);await assert.rejects(store.writeNoteDraft('../bad',draft('a')));await assert.rejects(store.writeNoteDraft('a',draft('b')));await store.writeNoteDraft('a',draft('a'));const file=store.noteDraftFile('a');await fs.writeFile(file,'not json');await assert.rejects(store.readNoteDraft('a'));await assert.rejects(store.writeNoteDraft('a',draft('a')));assert.equal(await fs.readFile(file,'utf8'),'not json');});
test('failed atomic replacement preserves the previous recovery snapshot and newer drafts cannot be cleared by stale requests',async t=>{const {store,dir}=await fixture(t),old=draft('a');await store.writeNoteDraft('a',old);const failed=new FileStore(dir,{io:{...fs,rename:async()=>{throw Error('disk denied');}}});await assert.rejects(failed.writeNoteDraft('a',{...old,content:'更新'}),/disk denied/);assert.deepEqual(await store.readNoteDraft('a'),old);const next={...old,content:'新恢复快照'};await store.writeNoteDraft('a',next);assert.equal(await store.clearNoteDraftIfMatches('a',old),false);assert.deepEqual(await store.readNoteDraft('a'),next);});

test('library draft discard rejects stale tokens and preserves saved notes and other drafts',async t=>{
 const {store,dir}=await fixture(t),{listWriting,discardWritingDraft}=require('../desktop/writing-library.cjs');
 const original=await store.readState();await store.save(original,{...original,memos:[base('a'),base('b')]});
 await store.writeNoteDraft('a',draft('a'));await store.writeNoteDraft('b',draft('b'));
 const row=async(kind,id)=>(await listWriting(store,'drafts','',60)).rows.find(r=>r.kind===kind&&r.id===id);
 const old=await row('note','a');await store.writeNoteDraft('a',{...draft('a'),content:'新修改'});
 await assert.rejects(discardWritingDraft(store,'note','a',old.discardToken),/草稿已变化/);
 assert.ok(await discardWritingDraft(store,'note','a',(await row('note','a')).discardToken));
 assert.equal(await store.readNoteDraft('a'),null);assert.ok(await store.readNoteDraft('b'));
 assert.equal((await store.readState()).memos.find(m=>m.id==='a').content,'原文');
 const session='11111111-1111-1111-1111-111111111111',sessionStore=new FileStore(path.join(dir,'compose-drafts',session));
 await store.composeDraft({content:'托盘草稿',html:'<p>托盘草稿</p>',images:[]});
 await sessionStore.composeDraft({content:'新建文稿',html:'<p>新建文稿</p>',images:[],longMode:true});
 assert.ok(await discardWritingDraft(store,'compose',session,(await row('compose',session)).discardToken));
 assert.equal(await sessionStore.readComposeDraft(),undefined);assert.equal((await store.readComposeDraft()).content,'托盘草稿');
});
