'use strict';
const MAX_IMAGES=4,MAX_BYTES=2*1024*1024,TOTAL=6*1024*1024;
const supported=['openai','chatgpt','ollama'];
function normalizeImages(value,provider,model){
 if(value===undefined||Array.isArray(value)&&!value.length)return [];
 if(!Array.isArray(value)||value.length>MAX_IMAGES)throw Error('一次最多选择 4 张图片');
 if(!supported.includes(provider))throw Error('当前服务商尚未通过图片输入兼容性验证，请切换支持的服务');
 if(provider==='ollama'&&/[-:]cloud$/i.test(model))throw Error('不支持把图片发给 Ollama 云端模型，请选择已安装的本机视觉模型');
 let total=0;
 return value.map(row=>{
  if(typeof row?.data!=='string'||row.data.length>Math.ceil(MAX_BYTES*4/3)+100)throw Error('图片超出 2 MB 安全限制');
  const m=/^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(row.data);
  if(!m||m[2].length%4!==0)throw Error('图片仅支持本地 PNG、JPEG 或 WebP 数据');
  const b=Buffer.from(m[2],'base64');if(b.toString('base64')!==m[2]||b.length>MAX_BYTES||!b.length)throw Error('图片数据格式或大小无效');total+=b.length;if(total>TOTAL)throw Error('图片总大小不能超过 6 MB');
  const valid=m[1]==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):m[1]==='jpeg'?b.length>3&&b[0]===255&&b[1]===216&&b[2]===255:b.length>12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
  if(!valid)throw Error('图片内容与文件类型不一致');return row.data;
 });
}
function withImages(messages,images,response=false){
 if(!images.length)return messages;
 if(!messages.length||messages.at(-1).role!=='user')throw Error('图片只能附加到当前用户消息');
 const last=messages.at(-1);return [...messages.slice(0,-1),{...last,content:response?[{type:'input_text',text:last.content},...images.map(image_url=>({type:'input_image',image_url,detail:'auto'}))]:[{type:'text',text:last.content},...images.map(url=>({type:'image_url',image_url:{url}}))]}];
}
async function verifyLocalVision(baseUrl,model,signal){const url=new URL('/api/show',baseUrl);if(!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname))throw Error('仅允许本机视觉模型');const response=await fetch(url.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model} ),redirect:'error',signal});if(!response.ok)throw Error('无法确认已安装的本机视觉模型');const metadata=await response.json();if(metadata.remote_host||metadata.remote_model||metadata.details?.remote_model||!Array.isArray(metadata.capabilities)||!metadata.capabilities.includes('vision'))throw Error('所选本机模型未确认支持视觉输入，请选择已安装的视觉模型');}
module.exports={normalizeImages,withImages,supported,verifyLocalVision};
