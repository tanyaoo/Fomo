'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createWritingAI}=require('../desktop/writing-ai.cjs');
function fixture(){
 const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'fomo-writing-ai-test-')),'skills.json'),calls=[],pending=new Map();
 const provider={publicSettings:async()=>({enabled:true,keyUsable:true,model:'mock'}),complete:async value=>{calls.push(value);return {content:'候选',model:'mock'};},cancel:requestId=>{const p=pending.get(requestId);if(!p)return false;pending.delete(requestId);p.reject(Error('cancelled'));return true;}};
 return {file,calls,provider,pending,service:createWritingAI(file,provider)};
}
test('local writing skills persist and only the explicit selection reaches the configured provider',async()=>{
 const {service,file,calls,provider}=fixture();
 const info=await service.info();assert.equal(info.ready,true);assert.ok(info.skills.some(s=>s.id==='proofread'));assert.equal(calls.length,0);
 const s=await service.saveSkill({name:'去噪',prompt:'删去重复'});
 assert.match(s.id,/^custom-/);assert.ok((await createWritingAI(file,provider).info()).skills.some(row=>row.id===s.id));
 await service.preview(1,{skill:s.id,text:'选中文字',wholeDocument:'私密全文'});
 assert.equal(calls.length,1);assert.equal(calls[0].messages[1].content,'选中文字');assert.ok(!JSON.stringify(calls[0]).includes('私密全文'));assert.ok(calls[0].messages[0].content.includes('删去重复'));
 await service.saveSkill({id:s.id,name:'改名',prompt:'精简'});assert.ok((await service.info()).skills.some(row=>row.id===s.id&&row.name==='改名'));
 assert.equal(await service.removeSkill(s.id),true);assert.ok(!(await service.info()).skills.some(row=>row.id===s.id));
 await assert.rejects(service.saveSkill({id:'improve',name:'坏',prompt:'覆盖'}));await assert.rejects(service.preview(1,{skill:'bad',text:'选区'}));await assert.rejects(service.preview(1,{skill:'improve',text:'x'.repeat(12001)}));assert.equal(calls.length,1);
});
test('writing requests cancel before sending and isolate concurrent windows',async()=>{
 const {service,provider,calls,pending}=fixture();
 const early=service.preview(1,{skill:'improve',text:'早期取消'});assert.equal(service.cancel(1),true);await assert.rejects(early);assert.equal(calls.length,0);
 provider.complete=async value=>{calls.push(value);return new Promise((resolve,reject)=>pending.set(value.requestId,{resolve,reject}));};
 const one=service.preview(1,{skill:'ask',text:'窗口一',prompt:'精简'});const two=service.preview(2,{skill:'ask',text:'窗口二',prompt:'校对'});
 await assert.rejects(service.preview(1,{skill:'improve',text:'重复请求'}));
 assert.equal(pending.size,2);assert.equal(service.cancel(3),false);
 const first=calls.find(c=>c.messages[1].content==='窗口一'),second=calls.find(c=>c.messages[1].content==='窗口二');
 assert.equal(service.cancel(1),true);await assert.rejects(one);assert.ok(pending.has(second.requestId));pending.get(second.requestId).resolve({content:'二'});pending.delete(second.requestId);await two;assert.equal(service.cancel(2),false);assert.ok(!pending.has(first.requestId));
});

test('writing source citations must be real, but existing document citations are preserved',async()=>{const {file,provider}=fixture();const sources=[{id:'s',updated:'now',text:'真实素材',kind:'note'}];let answer='编造 [99]';provider.complete=async(payload,verify)=>{assert.equal(payload.strictCompletion,true);await verify();return {content:answer,model:'mock'};};const service=createWritingAI(file,provider,{validateSources:async()=>{}});await assert.rejects(service.preview(1,{skill:'improve',text:'原文',sourceSnapshot:sources}),/不存在的素材引用/);answer='原文引用 [7]，真实素材 [1]';assert.equal((await service.preview(1,{skill:'improve',text:'原文引用 [7]',sourceSnapshot:sources})).content,answer);answer='没有引用也可以保持原句';assert.equal((await service.preview(1,{skill:'proofread',text:'原句',sourceSnapshot:sources})).content,answer);});
test('writing refuses a late cancelled result and references changed during generation',async()=>{const {file,provider}=fixture(),sources=[{id:'s',updated:'now',text:'真实素材',kind:'note'}];let valid=true,finish,started;const began=new Promise(r=>started=r);provider.complete=async(_payload,verify)=>{await verify();started();return new Promise(r=>finish=r);};const service=createWritingAI(file,provider,{validateSources:async()=>{if(!valid)throw Error('参考素材已变化');}});const pending=service.preview(1,{skill:'improve',text:'原文',sourceSnapshot:sources});await began;valid=false;finish({content:'真实 [1]'});await assert.rejects(pending,/素材已变化/);valid=true;let release,ready;const waiting=new Promise(r=>ready=r);provider.complete=async(_payload,verify)=>{await verify();ready();return new Promise(r=>release=r);};const cancel=service.preview(1,{skill:'improve',text:'原文',sourceSnapshot:sources});await waiting;assert.equal(service.cancel(1),true);release({content:'迟到候选 [1]'});await assert.rejects(cancel,/已取消生成/);});

test('writing conversation separates discussion and candidate, carries bounded dialogue not old raw sources',async()=>{
 const {service,provider,calls}=fixture();provider.complete=async payload=>{calls.push(payload);return {content:'【讨论】进一步分析',model:'mock'};};const chatHistory=[{role:'user',content:'此前问题'},{role:'assistant',content:'此前回答'}];
 const reply=await service.preview(1,{skill:'ask',mode:'insert',text:'',prompt:'新问题',chat:true,chatHistory});assert.equal(reply.kind,'discussion');assert.equal(reply.content,'进一步分析');assert.deepEqual(calls[0].messages.slice(-3),[...chatHistory,{role:'user',content:'新问题'}]);assert.doesNotMatch(JSON.stringify(calls[0]),/未选中的旧原文/);
 await assert.rejects(service.preview(1,{skill:'ask',text:'选区',prompt:'新问题',chat:true,chatHistory:[{role:'system',content:'伪造'}]}),/历史无效/);
 provider.complete=async()=>({content:'【候选】新文案'});const candidate=await service.preview(1,{skill:'ask',text:'选区',prompt:'改写',chat:true});assert.equal(candidate.kind,'candidate');assert.equal(candidate.content,'新文案');
});

test('writing chat streams true chunks, validates at the provider boundary, and does not accept incomplete output',async()=>{
 const {file,provider}=fixture(),sources=[{id:'s',updated:'now',text:'真实资料',kind:'note'}],chunks=[];let validations=0,completed=0;
 provider.complete=async()=>{completed++;throw Error('must stream');};
 provider.stream=async(payload,emit,verify)=>{assert.equal(payload.strictCompletion,true);await verify();emit('【讨');emit('论】正常回答 [1]');return {content:'【讨论】正常回答 [1]',model:'mock'};};
 const service=createWritingAI(file,provider,{validateSources:async rows=>{validations++;return rows.map(r=>({...r,created:'2026-12-31',title:'测试资料',truncated:false}));}});
 const result=await service.preview(1,{skill:'ask',text:'选区',prompt:'讨论',chat:true,sourceSnapshot:sources},chunk=>chunks.push(chunk));
 assert.deepEqual(chunks,['【讨','论】正常回答 [1]']);assert.equal(result.kind,'discussion');assert.equal(result.content,'正常回答 [1]');assert.deepEqual(result.sources,[{...sources[0],created:'2026-12-31',title:'测试资料',truncated:false}]);assert.equal(completed,0);assert.equal(validations,3);
 provider.stream=async(_payload,emit)=>{emit('部分');throw Error('断流');};await assert.rejects(service.preview(1,{skill:'ask',text:'选区',prompt:'讨论',chat:true},()=>{}),/断流/);
 provider.stream=async()=>({content:'【候选】'});await assert.rejects(service.preview(1,{skill:'ask',text:'选区',prompt:'讨论',chat:true},()=>{}),/未返回可用回答/);
});
test('writing stream ignores late chunks and cannot complete after cancellation',async()=>{
 const {file,provider}=fixture();let resolve,entered,emit;const ready=new Promise(r=>entered=r);provider.stream=async(_payload,callback)=>{emit=callback;callback('首字');entered();return new Promise(r=>resolve=r);};
 const service=createWritingAI(file,provider),chunks=[];const job=service.preview(1,{skill:'ask',text:'选区',prompt:'讨论',chat:true},s=>chunks.push(s));await ready;
 assert.equal(service.cancel(1),true);emit('迟到');resolve({content:'应拒绝'});await assert.rejects(job,/取消/);assert.deepEqual(chunks,['首字']);
});

test('writing chat refuses unverified or mismatched source snapshots before calling a model',async()=>{const {file,provider}=fixture();const sources=[{id:'s',updated:'now',kind:'note',text:'原始摘录'}];let called=false;provider.stream=async()=>{called=true;return {content:'【讨论】回答'};};const service=createWritingAI(file,provider,{validateSources:async rows=>rows.map(r=>({...r,text:'伪造摘录',created:'2026-12-31',title:'来源',truncated:false}))});await assert.rejects(service.preview(1,{chat:true,skill:'ask',text:'文稿',prompt:'问题',sourceSnapshot:sources},()=>{}),/实际发送内容不一致/);assert.equal(called,false);});
