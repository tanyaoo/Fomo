'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {webReadingResult,validateWebReading}=require('../desktop/ai-web-reading.cjs');
test('real web reading requires completed search and service citation annotations, not model-invented links',()=>{
 const source={type:'url_citation',url:'https://example.com/article',title:'Verified fixture'};
 const valid={content:'结果 [标题](https://invented.example/)',model:'test',output:[{type:'web_search_call',status:'completed'},{type:'message',content:[{type:'output_text',annotations:[source,source,{type:'url_citation',url:'javascript:alert(1)',title:'bad'},{type:'url_citation',url:'https://user:pass@example.com/',title:'secret'}]}]}]};
 const r=webReadingResult(valid);assert.deepEqual(r.citations,[{url:'https://example.com/article',title:'Verified fixture'}]);assert.doesNotMatch(r.content,/invented.example/);assert.equal(validateWebReading({...r,query:'公开检索词'}).citations.length,1);
 assert.throws(()=>webReadingResult({...valid,output:valid.output.slice(1)}),/未执行/);
 assert.throws(()=>webReadingResult({...valid,output:[{type:'web_search_call',status:'completed'}]}),/可核对/);
 assert.throws(()=>validateWebReading({...r,query:'公开检索词',citations:[{url:'http://example.com',title:'不安全来源'}]}),/格式无效/);
});
