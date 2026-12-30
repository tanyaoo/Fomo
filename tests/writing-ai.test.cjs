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
