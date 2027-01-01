'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{createDiscoveryAI,selectedSources}=require('../desktop/discovery-ai.cjs');
const time='2026-12-30T00:00:00Z',make=(id,content,extra={})=>({id,content,updated:time,created:time,form:'note',...extra}),records=[make('a','甲：共同的问题'),make('b','乙：不同的判断'),make('secret','未选私人内容'),make('trash','已删除内容',{deleted:true}),make('doc','长文',{form:'document'})];
const snapshot=m=>({id:m.id,updated:m.updated,content:m.content});
test('AI discovery accepts only explicit, current, unique short text records',()=>{
 const state={memos:records};
 assert.deepEqual(selectedSources(state,{sources:records.slice(0,2).map(snapshot)}).map(m=>m.id),['a','b']);
 for(const sources of [[records[0]],[records[0],records[0]],[records[0],records[3]],[records[0],records[4]],[records[0],{...records[1],content:'旧版本'}]])assert.throws(()=>selectedSources(state,{sources:sources.map(snapshot)}));
 assert.throws(()=>selectedSources({memos:[make('a','x'.repeat(12000)),records[1]]},{sources:[snapshot(make('a','x'.repeat(12000))),snapshot(records[1])]}),/12000/);
});
test('AI only receives numbered selected text and explicit question; no IDs, images, deleted or unselected content',async()=>{
 let calls=[];const service=createDiscoveryAI({complete:async p=>{calls.push(p);return {content:'联系 [1] [2]',model:'mock'};},cancel:()=>false},async()=>({memos:records}));
 const result=await service.preview({sources:records.slice(0,2).map(snapshot),focus:'寻找矛盾',entireLibrary:'私人内容'});
 assert.equal(calls.length,1);assert.deepEqual(JSON.parse(calls[0].messages[1].content),{focus:'寻找矛盾',notes:[{number:1,text:records[0].content},{number:2,text:records[1].content}]});
 assert.doesNotMatch(JSON.stringify(calls[0]),/未选私人内容|已删除内容|entireLibrary/);assert.deepEqual(result.sources,[{id:'a',updated:time,number:1},{id:'b',updated:time,number:2}]);
 await assert.rejects(service.preview({sources:[snapshot(records[0]),{...snapshot(records[1]),updated:'old'}]}),/已变化/);assert.equal(calls.length,1);
});
test('cancel before reading state prevents any provider request; one request at a time',async()=>{
 let finish,calls=0;const state=new Promise(resolve=>finish=resolve),service=createDiscoveryAI({complete:async()=>{calls++;return {content:'bad'};},cancel:()=>true},()=>state);
 const request=service.preview({sources:records.slice(0,2).map(snapshot)});
 await assert.rejects(service.preview({sources:records.slice(0,2).map(snapshot)}),/正在梳理/);
 assert.equal(service.cancel(),true);finish({memos:records});await assert.rejects(request,/已停止/);assert.equal(calls,0);
});
test('a cancelled response cannot become a result even when the provider ignores cancellation',async()=>{
 let finish,called;const started=new Promise(resolve=>called=resolve),service=createDiscoveryAI({complete:p=>{called(p);return new Promise(resolve=>finish=resolve);},cancel:()=>false},async()=>({memos:records}));
 const pending=service.preview({sources:records.slice(0,2).map(snapshot)});await started;assert.equal(service.cancel(),true);finish({content:'late response'});await assert.rejects(pending,/已停止/);
});

test('discovery rejects nonexistent or missing citations instead of delivering misleading content',async()=>{let text='不存在 [99]';const service=createDiscoveryAI({complete:async(p,verify)=>{assert.equal(p.strictCompletion,true);await verify();return {content:text,model:'mock'};},cancel:()=>false},async()=>({memos:records}));await assert.rejects(service.preview({sources:records.slice(0,2).map(snapshot)}),/不存在的引用编号/);text='没有可核对的引用';await assert.rejects(service.preview({sources:records.slice(0,2).map(snapshot)}),/缺少可核对/);text='准确 [1] [2]';assert.equal((await service.preview({sources:records.slice(0,2).map(snapshot)})).content,text);});
test('discovery validates exact sources again before sending and after returning',async()=>{const state={memos:structuredClone(records)},sources=state.memos.slice(0,2).map(snapshot);let sent=0,stage='before';const service=createDiscoveryAI({complete:async(_payload,verify)=>{if(stage==='before')state.memos[0].content='发送前变更';await verify();sent++;if(stage==='after')state.memos[1].content='返回前变更';return {content:'来源 [1] [2]',model:'mock'};},cancel:()=>false},async()=>state);await assert.rejects(service.preview({sources}),/已变化/);assert.equal(sent,0);state.memos[0].content=records[0].content;stage='after';await assert.rejects(service.preview({sources}),/已变化/);assert.equal(sent,1);});

test('closing an old discovery dialog cannot cancel a different active request',async()=>{let release,started;const begun=new Promise(r=>started=r);let cancelled=0;const service=createDiscoveryAI({complete:async(p,verify)=>{await verify();started();return new Promise(r=>release=r);},cancel:()=>{cancelled++;return true;}},async()=>({memos:records}));const request=service.preview({requestId:'discovery-new',sources:records.slice(0,2).map(snapshot)});await begun;assert.equal(service.cancel('discovery-old'),false);assert.equal(cancelled,0);release({content:'真实引用 [1]'});assert.equal((await request).content,'真实引用 [1]');});
