'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),C=require('../dist/ai-context.js'),{topicResult,executeWorkspaceQuery}=require('../desktop/workspace-query.cjs');
const stamp='2027-01-01T00:00:00Z',m=(id,content,form='note',deleted=false)=>({id,content,created:stamp,updated:stamp,form,deleted});
const fixture=[m('a','交易纪律 回顾交易 #交易'),m('b','交易纪律 风险控制 #交易'),m('c','写作方法 文章结构','document'),m('d','写作方法 文章表达','document'),m('e',''),m('x','不应读取 删除秘密','note',true)];
test('real workspace theme phrasing and alternatives reach the local tool; ordinary questions stay ordinary',()=>{
 for(const q of ['阅读工作区内容，看看都写了哪些主题','知识库有哪些主题','我都写过什么','梳理全部笔记的主题','工作区主要有哪些方向','文稿库主题分布'])assert.equal(C.routeQuestion(q).kind,'topics',q);
 for(const q of ['如何建立知识库？','什么是工作区？','全网有哪些主题','如何做好笔记？'])assert.equal(C.routeQuestion(q).kind,'conversation',q);
 assert.equal(C.routeQuestion('阅读工作区全部内容并梳理观点').complete,true);
});
test('workspace topic calculation includes documents and untagged records, actual counts, sources, no trash',async()=>{
 const r=await executeWorkspaceQuery(fixture,{kind:'topics',target:'all'});
 assert.match(r.text,/3 条笔记、2 篇文稿/);assert.match(r.text,/4 \/ 4 条有文字记录/);assert.match(r.text,/主要主题/);assert.ok(r.sources.some(x=>x.kind==='document'));assert.ok(r.sources.some(x=>x.kind==='note'));assert.doesNotMatch(r.text,/删除秘密/);assert.ok(r.sources.every(x=>x.id!=='x'));
 const n=topicResult(fixture,{kind:'topics',target:'note',tag:'交易'});assert.match(n.text,/2 条笔记、0 篇文稿/);assert.ok(n.sources.every(x=>['a','b'].includes(x.id)));
 const empty=topicResult([],{kind:'topics'});assert.match(empty.text,/没有记录/);assert.equal(empty.sources.length,0);
});
test('long-document topic terms are processed beyond the old fixed prefix',()=>{
 const raw='常规内容 '.repeat(1000);const r=topicResult([m('a',raw+'交易纪律 风险控制','document'),m('b',raw+'交易纪律 风险控制','document')],{kind:'topics'});
 assert.match(r.text,/交易|纪律|风险/);assert.match(r.text,/2 \/ 2 条有文字记录/);
});
