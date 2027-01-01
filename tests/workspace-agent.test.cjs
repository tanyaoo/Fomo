'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),W=require('../desktop/workspace-agent.cjs'),{AiSettings}=require('../desktop/ai-settings.cjs');
const data={provider:'ollama',enabled:true,baseUrl:'http://localhost:11434/v1',model:'test'},stub={requests:new Map(),chatRequestConnection:async()=>data,verifyChatRequestConnection:async()=>{},secretKey:async()=>'',requestModel:()=>data.model,reasoningData:()=>data};
const end='data: [DONE]\n\n',packet=(delta,finish_reason=null)=>'data: '+JSON.stringify({choices:[{delta,finish_reason}]})+'\n\n';
const stream=(extra={})=>AiSettings.prototype.stream.call(stub,{requestId:'test',strictCompletion:true,workspaceTools:true,messages:[{role:'system',content:'聊天规则'},{role:'user',content:'这些文字在反映什么？'}],...extra});
test('workspace tool request validates action, dates and arbitrary parameters',async()=>{
 assert.throws(()=>W.decodeCall('shell','{}'),/未知/);
 for(const p of [{action:'delete'},{action:'search',path:'C:/secret'},{action:'search',start:'2027-02-30'},{action:'search',start:'2027-02-01',end:'2027-01-01'}])assert.throws(()=>W.cleanCall(p));
 const rows=[{id:'a',content:'风险控制与交易纪律',form:'note',created:'2027-01-01T00:00:00Z',updated:'2027-01-01T00:00:00Z'}];
 const r=await W.runWorkspaceCall(rows,{action:'stats'});assert.equal(r.kind,'local');assert.match(r.result.text,/1\*\*/);
 const plan=await W.runWorkspaceCall(rows,{action:'analyze',query:'交易纪律'});assert.equal(plan.kind,'analysis');assert.equal(plan.sources[0].id,'a');
});
test('native tool streaming accepts only a complete validated call and does not send original records',async()=>{
 const old=global.fetch,calls=[];try{
  global.fetch=async(url,init)=>{const b=JSON.parse(init.body);calls.push(b);const args=JSON.stringify({action:'topics',target:'all'});return new Response(packet({tool_calls:[{index:0,id:'call-1',type:'function',function:{name:'workspace_query',arguments:args.slice(0,8)}}]})+packet({tool_calls:[{index:0,function:{arguments:args.slice(8)}}]},'tool_calls')+end);};
  const r=await stream();assert.equal(r.workspaceCall.action,'topics');assert.equal(calls.length,1);assert.equal(calls[0].tools[0].function.name,'workspace_query');assert.doesNotMatch(JSON.stringify(calls),/原始资料ID/);
  global.fetch=async()=>new Response(packet({tool_calls:[{index:0,id:'call-2',function:{name:'workspace_query',arguments:'{"action":"topics"}'}}]})+end);await assert.rejects(()=>stream(),/未完整/);
  global.fetch=async()=>new Response(packet({tool_calls:[{index:0,id:'call-3',function:{name:'delete_note',arguments:'{}'}}]},'tool_calls')+end);await assert.rejects(()=>stream(),/未知/);
 }finally{global.fetch=old;}
});
test('unsupported native tools use one structured question-only fallback without leaking originals',async()=>{
 const old=global.fetch,calls=[];try{
  global.fetch=async(url,init)=>{const b=JSON.parse(init.body);calls.push(b);if(b.tools)return new Response(JSON.stringify({error:{message:'tools not supported by this model'}}),{status:400});return new Response(JSON.stringify({choices:[{message:{content:'{"action":"search","query":"交易纪律","target":"all"}'},finish_reason:'stop'}]}));};
  const r=await stream({messages:[{role:'system',content:'聊天规则'},{role:'user',content:'此前问题'},{role:'assistant',content:'PRIVATE_HISTORY'},{role:'user',content:'这些文字与纪律有什么联系'}]});
  assert.equal(r.workspaceCall.action,'search');assert.equal(calls.length,2);assert.equal(calls[1].messages.length,2);assert.doesNotMatch(JSON.stringify(calls[1]),/PRIVATE_HISTORY/);assert.equal(calls[1].messages.at(-1).content,'这些文字与纪律有什么联系');
 }finally{global.fetch=old;}
});
test('ordinary model answer remains a normal one-request stream, explicit only conversation gets no tools',async()=>{
 const old=global.fetch,calls=[];try{global.fetch=async(url,init)=>{calls.push(JSON.parse(init.body));return new Response(packet({content:'一般知识回答'},'stop')+end);};assert.equal((await stream()).content,'一般知识回答');assert.equal(calls.length,1);assert.ok(calls[0].tools);assert.equal((await stream({workspaceTools:false})).content,'一般知识回答');assert.ok(!calls[1].tools);}finally{global.fetch=old;}
});

test('ChatGPT plan Responses function call is parsed from completed output without a fake answer',async()=>{
 const old=global.fetch,calls=[],chatData={provider:'chatgpt',enabled:true,baseUrl:'https://api.openai.com/v1',model:'gpt-6.3-astra',accountId:'synthetic'},chatStub={...stub,chatRequestConnection:async()=>chatData,requestModel:()=>chatData.model,reasoningData:()=>chatData,chatgpt:{access:async()=>'fake'}};
 try{global.fetch=async(url,init)=>{const body=JSON.parse(init.body);calls.push(body);assert.match(url,/\/responses$/);const response={output:[{type:'function_call',name:'workspace_query',call_id:'call-test',arguments:'{"action":"topics","target":"all"}'}]};return new Response('data: '+JSON.stringify({type:'response.completed',response})+'\n\n');};const r=await AiSettings.prototype.stream.call(chatStub,{requestId:'chatgpt-test',workspaceTools:true,strictCompletion:true,messages:[{role:'user',content:'我写的东西有什么共同点'}]});assert.equal(r.workspaceCall.action,'topics');assert.equal(calls[0].tools[0].name,'workspace_query');assert.ok(calls[0].store===false);}finally{global.fetch=old;}
});

test('a model that ignores the workspace tool and claims it cannot read the library is routed through a compatible plan',async()=>{
 const old=global.fetch,calls=[];try{global.fetch=async(url,init)=>{const b=JSON.parse(init.body);calls.push(b);if(b.tools)return new Response(packet({content:'本轮未收到工作区笔记内容，没有可调用的工作区检索工具，无法直接读取全局笔记。'},'stop')+end);return new Response(JSON.stringify({choices:[{message:{content:'{"action":"topics","target":"all"}'},finish_reason:'stop'}]}));};const result=await stream();assert.equal(result.workspaceCall.action,'topics');assert.equal(calls.length,2);}finally{global.fetch=old;}
});

test('edit tool locates exactly one named record, never authorizes or performs writes',async()=>{const rows=[{id:'a',content:'唯一写作习惯与原始记录',form:'note',created:'2027-01-01T00:00:00Z',updated:'2027-01-01T00:00:00Z'},{id:'b',content:'另一条风险控制记录',form:'note',created:'2027-01-01T00:00:00Z',updated:'2027-01-01T00:00:00Z'}]; assert.ok(W.openAIChatTool().function.parameters.properties.action.enum.includes('edit'));const before=JSON.stringify(rows),exact=await W.runWorkspaceCall(rows,{action:'edit',query:'唯一写作习惯',target:'note'});assert.equal(exact.edit,true);assert.equal(exact.sources[0].id,'a');const broad=await W.runWorkspaceCall(rows,{action:'edit',query:'记录',target:'note'});assert.equal(broad.kind,'local');assert.match(broad.result.text,/唯一/);const full=await W.runWorkspaceCall(rows,{action:'edit',query:'唯一写作习惯',whole:true});assert.equal(full.kind,'local');assert.equal(JSON.stringify(rows),before);});
