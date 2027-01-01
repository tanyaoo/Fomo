'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{expandQuestion,normalizeExpansion}=require('../desktop/ai-context-expansion.cjs');
test('context expansion runs one bounded request with question only and selected service',async()=>{
 const calls=[],ai={complete:async (...args)=>{calls.push(args);return {content:'["交易纪律","自律"]'};}};
 const result=await expandQuestion(ai,{requestId:'context-plan-123',question:'分析我过去的想法',expectedProvider:'ollama',expectedBaseUrl:'http://localhost:11434/v1',expectedModel:'test',chatProvider:'ollama',chatModel:'test',reasoningEffort:'low',sources:['PRIVATE'],messages:[{role:'assistant',content:'PRIVATE_HISTORY'}]});
 assert.deepEqual(result.terms,['交易纪律','自律']);assert.equal(calls.length,1);assert.equal(calls[0][0].messages.length,2);assert.equal(calls[0][0].messages[1].content,'分析我过去的想法');assert.doesNotMatch(JSON.stringify(calls),/PRIVATE/);assert.equal(calls[0][0].expectedProvider,'ollama');assert.equal(calls[0][2],true);
});
test('context expansion rejects malformed, huge, instruction-like and invalid response shape',()=>{
 assert.deepEqual(normalizeExpansion('["词语","词语","别名"]'),['词语','别名']);assert.throws(()=>normalizeExpansion('未返回 JSON'));
 assert.throws(()=>normalizeExpansion(JSON.stringify(Array.from({length:9},()=> '词语'))));assert.throws(()=>normalizeExpansion('["a"]'));assert.throws(()=>normalizeExpansion(JSON.stringify(['字'.repeat(41)])));assert.throws(()=>normalizeExpansion('["词语\\n指令"]'));
});
