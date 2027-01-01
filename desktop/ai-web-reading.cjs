'use strict';
// Trust only annotations attached to a completed service web-search response.
function citationUrl(raw){try{const url=new URL(raw);if(url.protocol!=='https:'||url.username||url.password||url.href.length>1500)return '';return url.href;}catch{return '';}}
function sanitizeWebText(text,citations){const allowed=new Set(citations.map(a=>a.url));return String(text||'').replace(/\[([^\]\n]{1,400})\]\(([^)\n]{1,1600})\)/g,(m,label,url)=>allowed.has(citationUrl(url))?m:label).replace(/https?:\/\/[^\s<>\x22\x27\)\]]+/gi,m=>{const cleaned=m.replace(/[.,;:!?，。；：！？]+$/,'');return allowed.has(citationUrl(cleaned))?m:'（未获服务标注的链接）'+m.slice(cleaned.length);});}
function webReadingResult(response){
 const output=response?.output;if(!Array.isArray(output)||!output.some(x=>x?.type==='web_search_call'&&x.status==='completed'))throw Error('服务未执行已完成的联网检索，不能生成真实阅读推荐');
 const citations=[],seen=new Set();for(const item of output){if(item?.type!=='message')continue;for(const part of item.content||[]){if(part?.type!=='output_text')continue;for(const a of part.annotations||[]){if(a?.type!=='url_citation')continue;const url=citationUrl(a.url);if(!url||seen.has(url))continue;seen.add(url);citations.push({url,title:String(a.title||new URL(url).hostname).trim().slice(0,180)});if(citations.length>=20)break;}if(citations.length>=20)break;}if(citations.length>=20)break;}
 const content=sanitizeWebText(response.content,citations).trim();if(!content||content.length>12000||!citations.length)throw Error('没有返回可核对的联网出处，未生成阅读推荐');
 return {content,citations,model:String(response.model||''),created:new Date().toISOString()};
}
function validateWebReading(value){if(!value||typeof value.query!=='string'||!value.query.trim()||value.query.length>500||typeof value.content!=='string'||!value.content.trim()||value.content.length>12000||!Array.isArray(value.citations)||!value.citations.length||value.citations.length>20||value.citations.some(a=>!a||typeof a.title!=='string'||a.title.length>180||citationUrl(a.url)!==a.url)||new Set(value.citations.map(a=>a.url)).size!==value.citations.length||typeof value.model!=='string'||value.model.length>160||!Number.isFinite(Date.parse(value.created)))throw Error('联网阅读记录格式无效');if(sanitizeWebText(value.content,value.citations)!==value.content)throw Error('联网阅读包含未经服务标注的链接');return value;}
module.exports={citationUrl,webReadingResult,validateWebReading};
