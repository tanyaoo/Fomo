'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),W=require('../desktop/workspace-analysis.cjs');
const stamp='2027-01-01T00:00:00Z',note=(id,content,form='note',deleted=false)=>({id,content,created:stamp,updated:stamp,form,deleted});
const call={action:'analyze',target:'all',whole:true};
test('full workspace plan counts every record and splits long documents without truncating or sampling',()=>{
 const rows=[note('a','笔记交易纪律'),note('b','长文写作'.repeat(7000),'document'),note('c',''),note('x','删除的秘密','note',true)];
 const p=W.makePlan(rows,call);
 assert.equal(p.summary.matched,3);assert.equal(p.summary.textRecords,2);assert.equal(p.summary.documents,1);
 assert.equal(p.summary.chars,rows[0].content.length+rows[1].content.length);
 for(const s of p.sources){const pieces=p.batches.flat().filter(x=>x.source.id===s.id);assert.equal(pieces.map(x=>s.text.slice(x.start,x.end)).join(''),s.text);}
 assert.ok(p.batches.length>1);assert.ok(!p.sources.some(x=>x.id==='x'));assert.ok(W.makePlan([note('a','文'.repeat(W.MAX_CHARS+1))],call).blocked);
});
test('full workspace execution sends exact approved corpus and only remaps real evidence; changed scope blocks before any send',async()=>{
 let memos=[note('a','旧笔记交易纪律'),note('b','新文稿写作方法','document')];const requests=[],events=[],ai={complete:async(p,check)=>{await check();requests.push(p);return p.messages[0].content.includes('证据整理助手')?{content:'主题A [1] 与主题B [2]'}:{content:'写作 [2]，交易 [1]。',model:'test'};},cancel:()=>{}};
 const svc=W.createWorkspaceAnalysis(ai,async()=>({memos})),preview=await svc.preview(call);
 const payload={requestId:'workspace-full-test',question:'阅读工作区主题',call,fingerprint:preview.summary.fingerprint,expectedProvider:'ollama',expectedBaseUrl:'http://localhost:11434/v1',expectedModel:'test'};
 const report=await svc.run(1,payload,(...x)=>events.push(x));assert.equal(requests.length,preview.summary.requests);assert.equal(report.coverage.analyzed,2);assert.match(requests[0].messages[1].content,/旧笔记交易纪律.*新文稿写作方法/s);assert.equal(report.content,'写作 [1]，交易 [2]。');assert.equal(report.sources[0].kind,'document');assert.equal(events.at(-1)[0],preview.summary.requests);
 memos[0]={...memos[0],content:'已改变'};await assert.rejects(()=>svc.run(1,payload),/范围已变化/);assert.equal(requests.length,preview.summary.requests);
});
test('invalid or fabricated batch citations do not become a completed report',()=>{
 const p=W.makePlan([note('a','真实记录')],call);assert.throws(()=>W.batchEvidence({content:'虚构 [9]'},p.batches[0]));assert.throws(()=>W.finalReport({content:'无依据 [2]'},p,[{text:'参考 [1]',ids:[1]}]));assert.equal(W.batchEvidence({content:'本批无相关证据'},p.batches[0]).ids.length,0);
});

test('stopping from a window prevents the next batch or report synthesis',async()=>{
 const memos=[note('a','完整笔记'),note('b','文稿'.repeat(16000),'document')];let n=0,svc;const ai={complete:async(p,verify)=>{n++;await verify();svc.cancel(2,p.requestId);return {content:'证据 [1]'};},cancel:()=>true};svc=W.createWorkspaceAnalysis(ai,async()=>({memos}));const pre=await svc.preview(call);await assert.rejects(()=>svc.run(2,{requestId:'workspace-full-cancel',question:'主题',call,fingerprint:pre.summary.fingerprint,expectedProvider:'ollama',expectedBaseUrl:'http://localhost:11434/v1',expectedModel:'test'}),/停止/);assert.equal(n,1);
});
