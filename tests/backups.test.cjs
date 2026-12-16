'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {FileStore}=require('../desktop/file-store.cjs'),Core=require('../dist/core.js');
async function fixture(t){const parent=path.resolve(__dirname,'../work');await fs.mkdir(parent,{recursive:true});const directory=await fs.mkdtemp(path.join(parent,'backup-test-'));t.after(async()=>{if(!path.resolve(directory).startsWith(parent+path.sep))throw Error('Unsafe test cleanup');await fs.rm(directory,{recursive:true,force:true});});let time=Date.parse('2026-10-22T00:00:00Z');const store=new FileStore(directory,{now:()=>time});await store.init();return {store,directory,tick:minutes=>time+=minutes*60000};}
const memo=(id,text)=>({id,content:text,html:'<p>'+text+'</p>',images:[],created:'2026-10-22T00:00:00.000Z',updated:'2026-10-22T00:00:00.000Z',deleted:false,starred:false});
async function add(store,id,text){const base=await store.readState();return store.save(base,{...Core.clone(base),memos:[...base.memos,memo(id,text)]});}
test('writing forms round trip without reclassifying legacy notes or creating body history',async t=>{
 const {store}=await fixture(t),empty=await store.readState();
 const short={...memo('short','记'.repeat(1000)),form:'note',references:['document']};
 const doc={...memo('document','十字以内'),form:'document',starred:true};
 const old=memo('legacy','旧笔记');
 const original=await store.save(empty,{...Core.clone(empty),memos:[short,doc,old]});
 assert.deepEqual(original.memos.filter(Core.isDocument).map(m=>m.id),['document']);
 assert.equal(Core.resolveRef(original.memos,'legacy').form,undefined);
 const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;
 const changed=Core.clone(original);changed.memos.find(m=>m.id==='legacy').form='document';
 const classified=await store.save(original,changed);
 assert.deepEqual(classified.history,original.history);
 assert.deepEqual(classified.memos.find(m=>m.id==='legacy'),{...original.memos.find(m=>m.id==='legacy'),form:'document'});
 const restored=await store.restoreBackup(await store.previewBackup(id));
 assert.deepEqual(restored.memos,original.memos);
 assert.equal(Core.relationships(restored.memos,'short').outgoing[0].id,'document');
 assert.throws(()=>Core.validate({memos:[{...short,form:'other'}]}),/分类/);
});
test('backup and restore preserve old ID aliases',async t=>{
 const {store}=await fixture(t),base=await store.readState(),note={...memo('20261202063052-abababababababab','保留'),legacyIds:['old-id']};
 await store.save(base,{...base,memos:[note]});const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;
 const snapshot=await store.backups.read(id);assert.deepEqual(snapshot.state.memos[0].legacyIds,['old-id']);
 await store.restoreBackup(await store.previewBackup(id));const restored=await store.readState();
 assert.equal(Core.resolveRef(restored.memos,'old-id').id,note.id);
});
test('restoring a pre-migration backup retains the current identity and old links',async t=>{
 const {store}=await fixture(t);await add(store,'old-id','旧内容');const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;
 const migrated=await store.commitMemoIdMigration((await store.previewMemoIdMigration()).fingerprint),canonical=migrated.state.memos[0].id;
 const state=await store.readState(),changed=Core.clone(state);changed.memos[0].content='后来修改';await store.save(state,changed);
 const restored=await store.restoreBackup(await store.previewBackup(id));
 assert.equal(restored.memos[0].id,canonical);assert.equal(restored.memos[0].content,'旧内容');assert.equal(Core.resolveRef(restored.memos,'old-id').id,canonical);
});
test('automatic snapshots include an independent composer draft even with an empty library',async t=>{
 const {store,tick}=await fixture(t),draft={submissionId:'12345678-1234-1234-1234-123456789abc',content:'未发布',html:'<p><strong>未发布</strong></p>',images:['data:image/png;base64,YQ==']};
 await store.composeDraft(draft);await store.autoBackup();let info=await store.backupInfo();assert.equal(info.snapshots.length,1);
 const snapshot=await store.backups.read(info.snapshots[0].id);assert.equal(snapshot.version,3);assert.deepEqual(snapshot.composeDraft,draft);
 tick(61);await store.autoBackup();assert.equal((await store.backupInfo()).snapshots.length,1);
 await store.composeDraft({...draft,content:'继续编辑',html:'<p>继续编辑</p>'});tick(61);await store.autoBackup();assert.equal((await store.backupInfo()).snapshots.length,2);
});
test('independent draft recovery protects the current draft and rejects stale previews',async t=>{
 const {store,tick}=await fixture(t),old={content:'旧草稿',html:'<p>旧草稿</p>',images:[]},current={content:'当前草稿',html:'<p>当前草稿</p>',images:['data:image/png;base64,YQ==']};
 await store.composeDraft(old);const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;await store.composeDraft(current);
 const stale=await store.previewComposeDraftBackup(id);await store.composeDraft({...current,content:'修改后的草稿'});await assert.rejects(store.restoreComposeDraftBackup(stale),/变化/);
 await store.composeDraft(current);const preview=await store.previewComposeDraftBackup(id);tick(1);await store.restoreComposeDraftBackup(preview);assert.deepEqual(await store.readComposeDraft(),old);
 const safety=(await store.backupInfo()).snapshots.find(s=>s.kind==='before-restore');assert.deepEqual((await store.backups.read(safety.id)).composeDraft,current);
});
test('independent draft recovery refuses replacement when the safety snapshot cannot be written',async t=>{
 const {store,tick}=await fixture(t),old={content:'旧草稿',html:'<p>旧草稿</p>',images:[]},current={content:'当前草稿',html:'<p>当前草稿</p>',images:[]};
 await store.composeDraft(old);const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;await store.composeDraft(current);const preview=await store.previewComposeDraftBackup(id);tick(1);
 const io=store.io;store.io={...io,rename:async(from,to)=>{if(to.includes('before-restore-'))throw Error('disk full');return io.rename(from,to);}};
 await assert.rejects(store.restoreComposeDraftBackup(preview),/disk full/);store.io=io;assert.deepEqual(await store.readComposeDraft(),current);
});
test('a historical composer draft remains recoverable after its note was published',async t=>{
 const {store}=await fixture(t),old={submissionId:'12345678-1234-1234-1234-123456789abc',content:'最初草稿',html:'<p>最初草稿</p>',images:['data:image/png;base64,YQ==']};
 await store.composeDraft(old);const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;
 await add(store,old.submissionId,'之后发布的内容');await store.composeDraft({content:'当前草稿',html:'<p>当前草稿</p>',images:[]});
 await store.restoreComposeDraftBackup(await store.previewComposeDraftBackup(id));const restored=await store.readComposeDraft();
 assert.equal(restored.content,old.content);assert.equal(restored.html,old.html);assert.deepEqual(restored.images,old.images);assert.notEqual(restored.submissionId,old.submissionId);
 assert.equal((await store.readState()).memos[0].content,'之后发布的内容');
});
test('restoring a draft whose old ID is a migrated alias assigns a new ID',async t=>{
 const {store}=await fixture(t),old={submissionId:'12345678-1234-1234-1234-123456789abc',content:'草稿',html:'<p>草稿</p>',images:[]};
 await store.composeDraft(old);const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;
 const base=await store.readState(),note={...memo('20261202063052-abababababababab','已发布'),legacyIds:[old.submissionId]};
 await store.save(base,{...base,memos:[note]});await store.restoreComposeDraftBackup(await store.previewComposeDraftBackup(id));
 const restored=await store.readComposeDraft();assert.match(restored.submissionId,/^\d{14}-[a-f0-9]{16}$/);assert.equal(restored.content,old.content);
});
test('automatic snapshots obey schedule, preserve image/draft data and skip unchanged content',async t=>{const {store,tick}=await fixture(t);await store.draft({current:{content:'草稿',images:['data:image/png;base64,YQ==']}});await add(store,'a','第一条');let info=await store.backupInfo();assert.equal(info.snapshots.length,1);const snapshot=await store.backups.read(info.snapshots[0].id);assert.equal(snapshot.draft.current.content,'草稿');assert.equal(snapshot.draft.current.images[0],'data:image/png;base64,YQ==');await add(store,'b','第二条');assert.equal((await store.backupInfo()).snapshots.length,1);tick(61);await store.autoBackup();assert.equal((await store.backupInfo()).snapshots.length,2);tick(61);await store.autoBackup();assert.equal((await store.backupInfo()).snapshots.length,2);await store.configureBackups({enabled:false,minutes:15,keep:10});tick(61);await add(store,'c','第三条');assert.equal((await store.backupInfo()).snapshots.length,2);assert.equal((await new FileStore(store.directory).backupInfo()).policy.enabled,false);});
test('retention removes only known regular snapshots and keeps restore protection and other files',async t=>{const {store,tick,directory}=await fixture(t);await store.configureBackups({enabled:false,minutes:60,keep:10});await add(store,'a','笔记');await fs.writeFile(path.join(directory,'backups','user-important.json'),'keep');await store.backups.create('before-restore');for(let i=0;i<12;i++){tick(1);await store.backupNow();}const info=await store.backupInfo();assert.equal(info.snapshots.filter(s=>s.kind==='manual').length,10);assert.equal(info.snapshots.filter(s=>s.kind==='before-restore').length,1);assert.equal(await fs.readFile(path.join(directory,'backups','user-important.json'),'utf8'),'keep');});
test('individual snapshot deletion removes the selected backup, including a protection copy',async t=>{const {store,directory}=await fixture(t);await add(store,'a','当前笔记');await store.backupNow();const safety=await store.backups.create('before-restore');await fs.writeFile(path.join(directory,'backups','user-important.json'),'keep');let info=await store.backupInfo(),target=info.snapshots.find(row=>row.kind==='automatic')||info.snapshots.find(row=>row.kind==='manual'),remaining=info.snapshots.length-1;assert.ok(target);await store.deleteBackup(target.id);info=await store.backupInfo();assert.equal(info.snapshots.length,remaining);assert.equal(info.snapshots.some(row=>row.id===target.id),false);assert.equal(info.snapshots.some(row=>row.id===safety.id),true);assert.equal((await store.readState()).memos.length,1);await assert.rejects(store.deleteBackup('../state.json'),/标识/);await store.deleteBackup(safety.id);assert.equal((await store.backupInfo()).snapshots.some(row=>row.id===safety.id),false);assert.equal((await store.readState()).memos.length,1);assert.equal(await fs.readFile(path.join(directory,'backups','user-important.json'),'utf8'),'keep');});
test('restore previews changes and commits only after a protected copy; current draft remains',async t=>{const {store,tick}=await fixture(t);await add(store,'a','旧版本');let id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;tick(1);await add(store,'b','后来新增');await store.draft({current:{content:'当前不应丢失的草稿',images:[]}});const preview=await store.previewBackup(id);assert.equal(preview.removed,1);assert.equal((await store.readState()).memos.length,2);const restored=await store.restoreBackup(preview);assert.equal(restored.memos.length,1);assert.equal((await store.readDraft()).current.content,'当前不应丢失的草稿');const safety=(await store.backupInfo()).snapshots.find(s=>s.kind==='before-restore');assert.equal((await store.backups.read(safety.id)).state.memos.length,2);});
test('stale previews, tampered snapshots and path traversal are rejected without changing notes',async t=>{const {store,directory,tick}=await fixture(t);await add(store,'a','旧笔记');const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id,preview=await store.previewBackup(id);tick(1);await add(store,'b','新笔记');await assert.rejects(store.restoreBackup(preview),/改变/);const before=await store.readState(),file=path.join(directory,'backups',id),snapshot=JSON.parse(await fs.readFile(file,'utf8'));snapshot.state.memos[0].content='tampered';await fs.writeFile(file,JSON.stringify(snapshot));await assert.rejects(store.previewBackup(id),/校验失败/);await assert.rejects(store.previewBackup('../state.json'),/标识/);assert.deepEqual(await store.readState(),before);});
test('failed automatic backup does not turn a saved note into a failed save, and failed safety backup blocks restore',async t=>{const {store,tick}=await fixture(t);await add(store,'a','旧笔记');const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;tick(61);const io=store.io;store.io={...io,rename:async(from,to)=>{if(/(?:automatic|before-restore)-/.test(to))throw Error('disk full');return io.rename(from,to);}};await add(store,'b','已成功保存');assert.equal((await store.readState()).memos.length,2);assert.match((await store.backupInfo()).warning,/自动备份失败/);const preview=await store.previewBackup(id);await assert.rejects(store.restoreBackup(preview),/disk full/);assert.equal((await store.readState()).memos.length,2);store.io=io;await store.autoBackup();assert.equal((await store.backupInfo()).warning,'');});
test('restore removes obsolete app-owned Markdown projections from both folders but keeps unrelated files',async t=>{const {store,directory}=await fixture(t);await add(store,'a','保留');const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;await add(store,'b','后来移入回收站');let base=await store.readState(),next=Core.clone(base);next.memos.find(m=>m.id==='b').deleted=true;await store.save(base,next);await fs.writeFile(path.join(directory,'Trash','independent.md'),'keep');await fs.access(path.join(directory,'Trash','b.md'));await store.restoreBackup(await store.previewBackup(id));await assert.rejects(fs.access(path.join(directory,'Trash','b.md')));assert.equal(await fs.readFile(path.join(directory,'Trash','independent.md'),'utf8'),'keep');});
test('restore state-write failure leaves current data intact and an exact safety snapshot',async t=>{const {store,tick}=await fixture(t);await add(store,'a','旧状态');const id=(await store.backupNow()).snapshots.find(s=>s.kind==='manual').id;tick(1);await add(store,'b','当前状态');const before=await store.readState(),preview=await store.previewBackup(id),io=store.io;store.io={...io,rename:async(from,to)=>{if(to===store.file)throw Error('state write failed');return io.rename(from,to);}};await assert.rejects(store.restoreBackup(preview),/state write failed/);assert.deepEqual(await store.readState(),before);const safety=(await store.backupInfo()).snapshots.find(s=>s.kind==='before-restore');assert.deepEqual((await store.backups.read(safety.id)).state,before);});
