'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../dist/core.js');
const { planMemoIdMigration } = require('../desktop/memo-id-migration.cjs');

test('migration maps identities, references, history and review without altering the input', () => {
  const state = Core.blank(), created = '2026-12-02T06:30:52.000Z';
  state.memos = [
    {id:'old-a',created,content:'first',images:[]},
    {id:'old-b',created,content:'fomo://note/old-a',html:'<a data-memo-id="old-a" href="writeboom://note/old-a">x</a>',images:[],references:['old-a'],annotationOf:'old-a',annotationsMigrated:true,annotations:[{id:'annotation',created,content:'fomo://note/old-a'}],history:[{id:'revision',created,content:'memo-flow://note/old-a',html:'',images:[],references:['old-a']}]}
  ];
  state.reviewed = {'2026-12-02':['old-a']};
  let counter = 0; const result = planMemoIdMigration(state, () => `20261202063052-${(++counter).toString(16).padStart(16,'0')}`);
  assert.equal(state.memos[0].id, 'old-a');
  const [a,b] = result.state.memos;
  assert.equal(b.annotationOf,a.id); assert.deepEqual(b.references,[a.id]);
  assert.equal(b.content,`fomo://note/${a.id}`); assert.match(b.html,new RegExp(`data-memo-id="${a.id}"`));
  assert.equal(b.annotations[0].content,`fomo://note/${a.id}`);
  assert.deepEqual(a.legacyIds,['old-a']);
  assert.equal(result.state.version,5);
  assert.equal(Core.validate(result.state).version,5);
  assert.equal(Core.resolveRef(result.state.memos,'old-a').id,a.id);
  assert.deepEqual(Core.validate(result.state).memos[0].legacyIds,['old-a']);
  assert.equal(b.history[0].content,`memo-flow://note/${a.id}`); assert.deepEqual(result.state.reviewed['2026-12-02'],[a.id]);
  const restored=Core.restoreVersion(b,b.history[0],created);
  assert.equal(restored.id,b.id);
  assert.ok(Core.refsOf(restored).includes(a.id));
  assert.deepEqual(restored.legacyIds,['old-b']);
  assert.equal(Object.keys(result.mapping).length,2);
});

test('migration refuses a library with unmigrated legacy annotations', () => {
  const state=Core.blank(),created='2026-12-02T06:30:52.000Z';
  state.memos=[{id:'old',created,content:'note',annotations:[{id:'a',created,content:'annotation'}]}];
  assert.throws(()=>planMemoIdMigration(state),/旧批注尚未升级/);
  assert.equal(state.memos[0].id,'old');
});

test('draft identity migration preserves editable content and maps related draft keys', () => {
  const created='2026-12-02T06:30:52.000Z',state=Core.blank();
  state.memos=[{id:'old',created,content:'原笔记',images:[]}];
  const migrated=planMemoIdMigration(state,()=> '20261202063052-aaaaaaaaaaaaaaaa').state;
  const oldBase=Core.validate(state).memos[0],draft={editing:'old',editingBase:oldBase,current:{content:'草稿 fomo://note/old',html:'<a data-memo-id="old" href="fomo://note/old">引用</a>',images:[],references:['old'],annotationOf:'old'},newDraft:{content:'独立草稿',images:[]},annotationDrafts:{old:{content:'批注',annotationOf:'old',images:[],references:['old']}}};
  const before=JSON.stringify(draft),mapped=Core.migrateDraftIds(draft,migrated.memos),id=migrated.memos[0].id;
  assert.equal(JSON.stringify(draft),before);assert.equal(mapped.editing,id);assert.equal(mapped.editingBase.id,id);
  assert.equal(mapped.current.content,'草稿 fomo://note/'+id);assert.equal(mapped.current.annotationOf,id);
  assert.deepEqual(mapped.current.references,[id]);assert.equal(mapped.annotationDrafts[id].content,'批注');
  assert.equal(mapped.newDraft.content,'独立草稿');assert.deepEqual(mapped.editingBase.legacyIds,['old']);
});
test('old backup imports allocate new IDs and resolve references to existing aliases', () => {
  const created='2026-12-02T06:30:52.000Z',existing=Core.validate({memos:[{id:'20261202063052-aaaaaaaaaaaaaaaa',legacyIds:['old-a'],created,content:'已存在'}]}).memos;
  const incoming={memos:[{id:'old-a',created,content:'旧备份'},{id:'old-b',created,content:'fomo://note/old-a',references:['old-a']}],reviewed:{'2026-12-02':['old-a','old-b']}};
  const result=Core.prepareImportedIds(incoming,existing,()=> '20261202063052-bbbbbbbbbbbbbbbb');
  assert.equal(result.memos.length,1);assert.equal(result.memos[0].id,'20261202063052-bbbbbbbbbbbbbbbb');
  assert.equal(result.memos[0].content,'fomo://note/'+existing[0].id);assert.deepEqual(result.memos[0].references,[existing[0].id]);
  assert.deepEqual(result.reviewed['2026-12-02'],[existing[0].id,result.memos[0].id]);
});

test('ambiguous old identifiers never resolve to the wrong note', () => {
  const created='2026-12-02T06:30:52.000Z';
  const state=Core.validate({memos:[{id:'one',created,content:'a',legacyIds:['shared']},{id:'two',created,content:'b',legacyIds:['shared']}]});
  assert.equal(Core.resolveRef(state.memos,'shared'),null);
  assert.equal(Core.resolveRef(state.memos,'one').content,'a');
  const conflicting=Core.validate({memos:[{id:'one',created,content:'a'},{id:'two',created,content:'b',legacyIds:['one']}]});
  assert.equal(Core.resolveRef(conflicting.memos,'one'),null);
});

test('migration refuses ambiguous aliases and avoids existing aliases when generating IDs', () => {
  const created='2026-12-02T06:30:52.000Z';
  const collision='20261202063052-aaaaaaaaaaaaaaaa',safe='20261202063052-bbbbbbbbbbbbbbbb';
  const state=Core.blank();state.memos=[{id:'one',created,content:'a',sourceSlug:collision},{id:'two',created,content:'b'}];
  const sequence=[collision,safe,'20261202063052-cccccccccccccccc'];
  const result=planMemoIdMigration(state,()=>sequence.shift());
  assert.equal(result.mapping.one,safe);
  state.memos[1].legacyIds=['one'];
  assert.throws(()=>planMemoIdMigration(state),/标识存在冲突/);
});

test('migration is idempotent and leaves timestamps and content untouched', () => {
  const created='2026-12-02T06:30:52.000Z',state=Core.blank();
  state.memos=[{id:'old',created,content:'ordinary text 123',images:[]}];
  const first=planMemoIdMigration(state,()=> '20261202063052-aaaaaaaaaaaaaaaa');
  const second=planMemoIdMigration(first.state,()=>{throw Error('must not allocate');});
  assert.deepEqual(second.state,first.state);
  assert.deepEqual(Object.keys(second.mapping),[]);
  assert.equal(second.state.memos[0].created,created);
  assert.equal(second.state.memos[0].content,'ordinary text 123');
});

test('references to an existing legacy alias resolve to the final migrated ID', () => {
  const state=Core.blank(),created='2026-12-02T06:30:52.000Z';
  state.memos=[{id:'current',legacyIds:['older'],created,content:'first'}, {id:'other',created,content:'fomo://note/older',references:['older']}];
  let n=0;const result=planMemoIdMigration(state,()=>`20261202063052-${(++n).toString(16).padStart(16,'0')}`);
  assert.equal(result.state.memos[1].content,`fomo://note/${result.state.memos[0].id}`);
  assert.deepEqual(result.state.memos[1].references,[result.state.memos[0].id]);
});

test('ordinary text resembling an HTML attribute is not rewritten', () => {
  const state=Core.blank(),created='2026-12-02T06:30:52.000Z';
  state.memos=[{id:'old',created,content:'data-memo-id="old"',images:[]}];
  const result=planMemoIdMigration(state,()=> '20261202063052-aaaaaaaaaaaaaaaa');
  assert.equal(result.state.memos[0].content,'data-memo-id="old"');
});

test('external URLs and unmapped references remain intact', () => {
  const state=Core.blank(),created='2026-12-02T06:30:52.000Z';
  const text='https://example.com/mine/?memo_id=old https://example.com/?redirect=fomo://note/old fomo://note/missing';
  state.memos=[{id:'old',created,content:text,images:[]}];
  const result=planMemoIdMigration(state,()=> '20261202063052-aaaaaaaaaaaaaaaa');
  assert.equal(result.state.memos[0].content,text);
});

test('migration aborts without changing input if unique IDs cannot be generated', () => {
  const state=Core.blank(),created='2026-12-02T06:30:52.000Z';
  state.memos=[{id:'old',created,content:'safe',images:[]}];
  const before=JSON.stringify(state);
  assert.throws(()=>planMemoIdMigration(state,()=> 'invalid'),/无法生成唯一笔记 ID/);
  assert.equal(JSON.stringify(state),before);
});

test('migration retains images, trash and note metadata', () => {
  const state=Core.blank(),created='2026-12-02T06:30:52.000Z';
  state.memos=[{id:'old',created,content:'image',images:['data:image/png;base64,YQ=='],deleted:true,deletedAt:created,starred:true,pinned:true,source:'import',sourceSlug:'external'}];
  const result=planMemoIdMigration(state,()=> '20261202063052-aaaaaaaaaaaaaaaa').state.memos[0];
  assert.deepEqual(result.images,state.memos[0].images);assert.equal(result.deleted,true);assert.equal(result.deletedAt,created);
  assert.equal(result.starred,true);assert.equal(result.pinned,true);assert.equal(result.source,'import');assert.equal(result.sourceSlug,'external');
  assert.equal(Core.resolveRef([result],'old').deleted,true);
});
