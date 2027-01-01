'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const Core=require('../dist/core.js'),W=require('../desktop/workspace-edit.cjs'),Markdown=require('../desktop/writing-markdown.cjs');
const {FileStore}=require('../desktop/file-store.cjs');
const now=new Date().toISOString(),make=(extra={})=>({id:'note-edit',form:'note',created:now,updated:now,deleted:false,content:'原标题\n原记录\n#交易',html:'<h2>原标题</h2><p>原记录</p><p>#交易</p>',images:[],...extra});
test('structured candidate Markdown is not flattened and preserves real tags and attachments',()=>{
 const m=make(),candidate=W.decodeCandidate('{"markdown":"## 原标题\\n\\n**新内容**\\n\\n- 条目\\n\\n#交易","summary":"润色"}');
 const parsed=W.convert(m,candidate.markdown);
 assert.match(parsed.html,/<h2>原标题<\/h2>/);assert.match(parsed.html,/<strong>新内容<\/strong>/);assert.match(parsed.html,/<ul>/);assert.match(parsed.content,/#交易/);assert.doesNotMatch(parsed.content,/## 原标题/);
 assert.throws(()=>W.convert(m,'## 新标题\n不保留标签'),/标签/);
 assert.throws(()=>W.decodeCandidate('说明文字\n## 原文'),/结构化/);
 const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';
 const withImage=make({images:[image],html:'<h2>原标题</h2><p>#交易</p><p><img data-image-index="0"></p>'});
 const original=W.info(withImage);assert.match(original.markdown,/fomo-attachment.invalid\/0/);assert.doesNotMatch(original.markdown,/base64/);
 const next=W.convert(withImage,'## 原标题\n\n改进正文\n\n#交易\n\n![原图](https://fomo-attachment.invalid/0)');assert.deepEqual(next.images,[image]);assert.match(next.html,/data-image-index="0"/);assert.throws(()=>W.convert(withImage,'#交易\n没有图片'),/附件/);
});
test('real serialized write and undo are exact and reject stale version or missing approval',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-edit-'));const store=new FileStore(dir),m=make({updated:'2025-01-01T00:00:00Z'});
 await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'state.json'),JSON.stringify(Core.upgrade({memos:[m]})));
 const initial=await store.readState(),original=initial.memos[0],p={id:original.id,fingerprint:W.hash(original),markdown:'## 原标题\n\n**改进后正文**\n\n#交易',summary:'测试修改'};
 await assert.rejects(W.applyEdit(store,p,{mode:'readonly',authorized:true}),/授权/);
 await assert.rejects(W.applyEdit(store,p,{mode:'confirm',authorized:false}),/授权/);
 const receipt=await W.applyEdit(store,p,{mode:'direct',authorized:true});assert.ok(receipt.revisionId);
 let saved=(await store.readState()).memos[0];assert.match(saved.html,/<h2>原标题<\/h2>/);assert.match(saved.html,/<strong>改进后正文<\/strong>/);assert.ok(saved.history.some(x=>x.id===receipt.revisionId));
 await assert.rejects(W.applyEdit(store,p,{mode:'direct',authorized:true}),/更新/);
 await W.undoEdit(store,receipt);saved=(await store.readState()).memos[0];assert.equal(saved.content,original.content);assert.equal(saved.html,original.html);
 await assert.rejects(W.undoEdit(store,receipt),/后续修改/);
});

test('referential followup never aliases explicitly named or different targets',()=>{const ctx=require('../dist/ai-context.js');assert.equal(ctx.editFollowup('替换原笔记'),true);assert.equal(ctx.editFollowup('请直接写回原文'),true);assert.equal(ctx.editFollowup('替换另一条笔记'),false);assert.equal(ctx.editRefersToPrior('润色刚才的笔记'),true);assert.equal(ctx.editRefersToPrior('替换另一条笔记并写回原文'),false);assert.equal(ctx.editTargetsCurrentDocument('参考笔记，润色本文并替换全文'),true);assert.equal(ctx.editTargetsCurrentDocument('润色引用笔记的全文'),false);});

test('ordinary descriptions and analysis with references are not instructions to edit the record',()=>{const ctx=require('../dist/ai-context.js');assert.equal(ctx.editIntent('修改后的分支问题',true),'');assert.equal(ctx.editIntent('请评价修改后的笔记',true),'');assert.equal(ctx.editIntent('这篇文章介绍编辑规范',true),'');assert.equal(ctx.editIntent('润色笔记',true),'revise');assert.equal(ctx.editIntent('帮我把这条笔记的表达改写得更清楚',true),'revise');assert.equal(ctx.editIntent('根据引用笔记，润色本文',true),'revise');assert.equal(ctx.editIntent('再精简一点',true),'revise');assert.equal(ctx.editIntent('润色后替换原笔记',true),'write');assert.equal(ctx.editIntent('写回流程存在问题',true),'');assert.equal(ctx.editIntent('这条笔记的写回操作失败了',true),'');assert.equal(ctx.editIntent('直接修改后的结果',true),'');assert.equal(ctx.editIntent('帮我直接修改原笔记',true),'write');assert.equal(ctx.editIntent('定位写作习惯笔记并直接写回原文',true),'write');assert.equal(ctx.editIntent('把这条笔记的摘要保存到新笔记',true),'');assert.equal(ctx.editIntent('润色后另存为笔记',true),'');assert.equal(ctx.editRefinement('润色后另存为笔记'),false);});
