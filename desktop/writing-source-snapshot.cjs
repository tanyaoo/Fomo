'use strict';
// Only the bounded, explicitly selected excerpt that was sent may be retained.
function cleanWritingSources(value){
 if(!Array.isArray(value)||value.length>10)throw Error('文稿对话来源格式无效');
 const seen=new Set();if(value.reduce((n,s)=>n+(typeof s?.text==='string'?s.text.length:0),0)>12000)throw Error('文稿对话来源总长度超限');
 return value.map(s=>{
  if(!s||typeof s.id!=='string'||!s.id||s.id.length>200||seen.has(s.id)||typeof s.updated!=='string'||!s.updated||s.updated.length>100||typeof s.created!=='string'||!s.created||s.created.length>100||!['note','document'].includes(s.kind)||typeof s.text!=='string'||!s.text.trim()||s.text.length>1500||typeof s.truncated!=='boolean'||typeof s.title!=='string'||s.title.length>160||(s.fullRead!==undefined||s.readChars!==undefined)&&(s.fullRead!==true||s.truncated||!Number.isSafeInteger(s.readChars)||s.readChars<s.text.length||s.readChars>420000))throw Error('文稿对话来源格式无效');
  seen.add(s.id);return {id:s.id,updated:s.updated,created:s.created,kind:s.kind,text:s.text,truncated:s.truncated,title:s.title,...(s.fullRead?{fullRead:true,readChars:s.readChars}:{})};
 });
}
module.exports={cleanWritingSources};
