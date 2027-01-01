'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{createChatProfiles}=require('../desktop/chat-profiles.cjs');
test('chat profiles persist, validate model and effort, preserve active provider and refuse duplicate names',async t=>{
 const dir=await fs.mkdtemp(path.join(process.cwd(),'work','chat-profile-unit-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const file=path.join(dir,'profiles.json');
 let state={provider:'ollama',baseUrl:'http://localhost:11434/v1',enabled:true,ready:true,model:'gpt-oss:20b'};const service={publicSettings:async()=>({...state}),models:async()=>({models:[{id:'gpt-oss:120b'}]})};const store=createChatProfiles(file,service);
 const input={name:'读者',description:'反馈',model:'gpt-oss:120b',effort:'high',permission:'readonly',prompt:'给出明确反馈'};
 const profile=await store.save(input);assert.equal(profile.model,'gpt-oss:120b');assert.equal(state.model,'gpt-oss:20b');assert.deepEqual(await createChatProfiles(file,service).list(),[profile]);
 await assert.rejects(store.save({...input,name:'读者'}),/名称已存在/);await assert.rejects(store.save({...input,name:'无效',model:'missing'}),/模型不在/);await assert.rejects(store.save({...input,name:'无效',effort:'max'}),/思考等级/);
 const changed=await store.save({...input,id:profile.id,prompt:'更新提示词'});assert.equal(changed.id,profile.id);assert.equal(changed.prompt,'更新提示词');state={...state,baseUrl:'http://localhost:11435/v1'};await assert.rejects(store.save({...input,id:profile.id}),/对应的服务连接/);
 assert.equal(await store.remove(profile.id),true);assert.deepEqual(await store.list(),[]);await fs.writeFile(file,'invalid');await assert.rejects(store.list(),/原文件已保留/);
});
