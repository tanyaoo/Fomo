'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),P=require('../desktop/ai-providers.cjs');
test('provider endpoints are explicit, normalized and reject unsafe credential-bearing URLs',()=>{
 assert.equal(P.PROVIDERS.length,13);assert.equal(P.inferProvider('https://api.deepseek.com/v1/'),'deepseek');
 assert.equal(P.normalizeBase(' https://api.openai.com/v1/chat/completions/ '),'https://api.openai.com/v1');
 assert.equal(P.normalizeBase('http://127.0.0.1:11434/v1/models'),'http://127.0.0.1:11434/v1');
 for(const url of ['http://evil.example/v1','https://u:p@evil.example/v1','https://api.example/v1?key=x','https://api.example/v1#x'])assert.throws(()=>P.normalizeBase(url));
 assert.throws(()=>P.normalizeProviderBase('ollama','https://external.example/v1'));
 assert.equal(P.localWithoutKey({provider:'ollama',baseUrl:'http://localhost:11434/v1'}),true);
 assert.equal(P.localWithoutKey({provider:'custom',baseUrl:'http://localhost:11434/v1'}),false);
 assert.equal(P.normalizeModel('~openai/gpt-sol-latest'),'~openai/gpt-sol-latest');
 assert.throws(()=>P.normalizeModel(''));
});
test('provider request bodies use compatible token parameters and avoid hidden auth',()=>{
 const messages=[{role:'user',content:'test'}];
 assert.deepEqual(P.chatBody({provider:'openai'},'gpt-6-luna',messages,128,true,.4),{model:'gpt-6-luna',messages,stream:true,max_completion_tokens:128});
 assert.deepEqual(P.chatBody({provider:'deepseek'},'deepseek-flash',messages,128,false,.4).thinking,{type:'disabled'});
 assert.equal(P.chatBody({provider:'kimi'},'kimi-k3.1-pro',messages,128,false,.4).temperature,undefined);
 assert.equal(P.headers('').Authorization,undefined);assert.equal(P.headers('sample').Authorization,'Bearer sample');
 assert.equal(P.safeError('failure sample Bearer secret','sample'),'failure [已隐藏密钥] Bearer [已隐藏密钥]');
});
test('model directory is bounded, de-duplicated, and filters explicit non-text models without claiming all remaining models work',()=>{
 assert.deepEqual(P.modelRows({data:[{id:'chat-a'},{id:'chat-a'},{id:'gpt-embedding-1'},{id:'b',architecture:{output_modalities:['image']}},{id:'x/y',name:'Text model'}]}),[{id:'chat-a',name:'chat-a'},{id:'x/y',name:'Text model'}]);
 assert.throws(()=>P.modelRows({models:[]}),/手动填写/);
});
test('reasoning levels reflect specific models and request budget includes reasoning',()=>{
 const R=require('../dist/ai-reasoning.js'),messages=[{role:'user',content:'test'}];
 assert.deepEqual(R.levels('openai','gpt-6.2-sol'),['low','medium','high','xhigh']);
 assert.deepEqual(R.levels('chatgpt','gpt-6.2-sol'),['low','medium','high','xhigh','max','ultra']);assert.deepEqual(R.levels('chatgpt','gpt-6-luna'),['low','medium','high','xhigh','max']);assert.equal(R.defaultLevel('chatgpt','gpt-6.2-astra'),'low');assert.ok(!R.levels('openai','gpt-6.2-sol').includes('ultra'));
 assert.deepEqual(R.levels('openai','gpt-4.1'),[]);
 assert.deepEqual(R.levels('deepseek','deepseek-flash'),['none','low','high','max']);
 assert.throws(()=>P.chatBody({provider:'openai'},'gpt-4.1',messages,1200,true,.4,'high'),/不支持/);
 const openai=P.chatBody({provider:'openai',model:'gpt-6.2-sol',reasoningEffort:'high'},'gpt-6.2-sol',messages,1200,true,.4);
 assert.equal(openai.reasoning_effort,'high');assert.equal(openai.max_completion_tokens,16384);assert.equal(openai.temperature,undefined);
 const ds=P.chatBody({provider:'deepseek',model:'deepseek-flash',reasoningEffort:'max'},'deepseek-flash',messages,1200,true,.4);
 assert.deepEqual(ds.thinking,{type:'enabled'});assert.equal(ds.reasoning_effort,'max');assert.equal(ds.max_tokens,65536);
 assert.equal(P.chatBody({provider:'deepseek',model:'deepseek-flash',reasoningEffort:'high'},'deepseek-flash',messages,1200,true,.4,'default').reasoning_effort,undefined);
});

test('Qwen and SiliconFlow levels use only distinct verified provider capabilities',()=>{const R=require('../dist/ai-reasoning.js'),m=[{role:'user',content:'test'}];assert.deepEqual(R.levels('qwen','qwen4-max'),['none','low','high','xhigh']);assert.deepEqual(R.levels('qwen','qwen3.8-flash'),['none','low','medium','xhigh']);assert.throws(()=>P.chatBody({provider:'qwen'},'qwen4-max',m,1200,true,.4,'medium'),/不支持/);const q=P.chatBody({provider:'qwen'},'qwen4-max',m,1200,true,.4,'xhigh');assert.equal(q.enable_thinking,true);assert.equal(q.reasoning_effort,'xhigh');assert.equal(q.thinking_budget,undefined);const sf=P.chatBody({provider:'siliconflow'},'deepseek-ai/DeepSeek-V4-Flash',m,1200,true,.4,'max');assert.equal(sf.enable_thinking,true);assert.equal(sf.reasoning_effort,'max');assert.equal(sf.max_tokens,1200);assert.deepEqual(R.levels('siliconflow','unknown'),[]);});

test('OpenRouter capability metadata is explicit and only used for the official endpoint',()=>{const R=require('../dist/ai-reasoning.js'),data={data:[{id:'vendor/model',reasoning:{supported_efforts:['high','low','fake','high']}},{id:'vendor/text'}]};const rows=P.modelRows(data,'openrouter','https://openrouter.ai/api/v1');assert.deepEqual(rows[0].reasoningLevels,['low','high']);assert.deepEqual(rows[1].reasoningLevels,[]);assert.equal(P.modelRows(data,'openrouter','https://other.example/v1')[0].reasoningLevels,undefined);assert.deepEqual(R.levels('openrouter','vendor/model'),[]);assert.throws(()=>P.chatBody({provider:'openrouter',model:'vendor/model',reasoningLevels:rows[0].reasoningLevels},'vendor/model',[],1200,true,.4,'max'),/不支持/);const b=P.chatBody({provider:'openrouter',model:'vendor/model',reasoningLevels:rows[0].reasoningLevels},'vendor/model',[],1200,true,.4,'high');assert.deepEqual(b.reasoning,{effort:'high'});assert.equal(b.reasoning_effort,undefined);});
