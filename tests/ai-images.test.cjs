'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {normalizeImages,withImages}=require('../desktop/ai-images.cjs');
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF1sAAAAASUVORK5CYII=';
test('image inputs are explicitly local encoded images with bounded count and formats',()=>{
 assert.deepEqual(normalizeImages([{data:png}],'ollama','vision'),[png]);
 assert.throws(()=>normalizeImages([{data:png}],'deepseek','chat'),/尚未/);
 assert.throws(()=>normalizeImages([{data:png}],'ollama','vision:cloud'),/云端/);
 assert.throws(()=>normalizeImages([{data:'https://example.test/private.png'}],'openai','vision'),/本地/);
 assert.throws(()=>normalizeImages([{data:'data:image/png;base64,YWJj'}],'openai','vision'),/类型/);
 assert.throws(()=>normalizeImages(Array(5).fill({data:png}),'openai','vision'),/4 张/);
});
test('vision request attaches data only to current user input in each provider format',()=>{
 const messages=[{role:'system',content:'system'},{role:'user',content:'old'},{role:'assistant',content:'answer'},{role:'user',content:'new'}],images=[png];
 const chat=withImages(messages,images),responses=withImages(messages,images,true);
 assert.deepEqual(chat.slice(0,-1),messages.slice(0,-1));assert.deepEqual(responses.slice(0,-1),messages.slice(0,-1));
 assert.deepEqual(chat.at(-1).content,[{type:'text',text:'new'},{type:'image_url',image_url:{url:png}}]);
 assert.equal(responses.at(-1).content[1].type,'input_image');assert.equal(responses.at(-1).content[1].image_url,png);assert.equal(messages.at(-1).content,'new');
});
test('local vision metadata rejects remote or text-only models before image upload',async t=>{
 const {verifyLocalVision}=require('../desktop/ai-images.cjs'),original=global.fetch;t.after(()=>{global.fetch=original;});let calls=[];
 global.fetch=async(url,init)=>{calls.push({url,body:JSON.parse(init.body)});return new Response(JSON.stringify({capabilities:['completion']}));};
 await assert.rejects(verifyLocalVision('http://localhost:11434/v1','text-only'),/未确认支持视觉/);
 assert.deepEqual(calls,[{url:'http://localhost:11434/api/show',body:{model:'text-only'}}]);
 global.fetch=async()=>new Response(JSON.stringify({capabilities:['vision'],remote_host:'https://example.invalid'}));
 await assert.rejects(verifyLocalVision('http://localhost:11434/v1','cloud'),/未确认支持视觉/);
 await assert.rejects(verifyLocalVision('https://example.invalid/v1','vision'),/仅允许本机/);
});
