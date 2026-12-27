'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {listWriting}=require('../desktop/writing-library.cjs');
const created='2026-12-15T04:00:00Z';
test('document titles follow the same priority in drafts and saved documents',()=>{
  const {documentTitle}=require('../dist/core.js');
  const doc={content:'#观察 #随笔\n\n第一段\n第二段',html:'<h1>山 <em>&amp;</em> 海</h1>'};
  assert.equal(documentTitle({...doc,title:' 手记 ',headingText:'标题'}),'手记');
  assert.equal(documentTitle({...doc,headingText:'标题'}),'标题');
  assert.equal(documentTitle(doc),'山 & 海');
  assert.equal(documentTitle({content:doc.content}),'第一段');
  assert.equal(documentTitle({content:'#标签'}),'无标题文稿');
});
function fixture(){
  const memos=[
    {id:'source',form:'note',content:'林间晨雾 #随笔',created},
    {id:'legacy',content:'春天的第一场雨',created},
    {id:'doc',form:'document',content:'林间的路',created},
    {id:'trash',form:'note',content:'林间小屋',created,deleted:true}
  ];
  return {memos,readState:async()=>({memos})};
}
test('materials keep active short notes separate from documents and drafts',async()=>{
  const store=fixture();
  assert.deepEqual((await listWriting(store,'materials','')).rows.map(m=>m.id),['source','legacy']);
  assert.deepEqual((await listWriting(store,'recent','林间')).rows.map(m=>m.id),['doc']);
  assert.deepEqual((await listWriting(store,'materials','#随笔')).rows.map(m=>m.id),['source']);
  assert.equal((await listWriting(store,'materials','林间')).total,1);
});
test('a suggested source is rechecked at insertion time',async()=>{
  const store=fixture();
  store.memos[0].content='已更新';
  assert.equal((await listWriting(store,'material','source')).source.content,'已更新');
  store.memos[0].form='document';
  for(const id of ['source','trash','unknown'])await assert.rejects(listWriting(store,'material',id),/素材已删除或归入文稿/);
});
