'use strict';
const http=require('node:http'),https=require('node:https'),dns=require('node:dns/promises'),net=require('node:net');
const MB=1024*1024,limit=8*MB;
const deny=new net.BlockList();
for(const [ip,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]])deny.addSubnet(ip,bits,'ipv4');
function publicIPv4(address){return net.isIP(address)===4&&!deny.check(address,'ipv4');}
async function resolveURL(raw){
 if(typeof raw!=='string'||raw.length>8192)throw Error('图片链接无效');
 const url=new URL(raw);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||(url.port&&url.port!==(url.protocol==='https:'?'443':'80')))throw Error('图片链接不受支持');
 const addresses=net.isIP(url.hostname)?[{address:url.hostname}]:await dns.lookup(url.hostname,{family:4,all:true});
 if(!addresses.length||addresses.some(({address})=>!publicIPv4(address)))throw Error('无法导入本地或保留网络地址的图片');
 return {url,address:addresses[0].address};
}
function mimeOf(bytes){
 if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpeg';
 if(/^GIF8[79]a$/.test(bytes.subarray(0,6).toString('ascii')))return 'gif';
 if(bytes.length>=12&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return 'webp';
 throw Error('图片格式不受支持');
}
async function download(raw,redirects=0,signal=AbortSignal.timeout(10000)){
 const {url,address}=await resolveURL(raw);if(signal.aborted)throw Error('图片读取超时');
 return new Promise((resolve,reject)=>{
  const request=(url.protocol==='https:'?https:http).get(url,{signal,agent:false,family:4,lookup:(_host,options,cb)=>options?.all?cb(null,[{address,family:4}]):cb(null,address,4),headers:{Accept:'image/png,image/jpeg,image/webp,image/gif'}},response=>{
   const status=response.statusCode;
   if([301,302,303,307,308].includes(status)&&response.headers.location&&redirects<3){response.destroy();download(new URL(response.headers.location,url).href,redirects+1,signal).then(resolve,reject);return;}
   if(status!==200||Number(response.headers['content-length'])>limit){response.destroy();reject(Error('图片不可访问或超过 8 MB'));return;}
   let count=0;const chunks=[];response.on('error',reject);response.on('aborted',()=>reject(Error('图片传输中断')));
   response.on('data',chunk=>{count+=chunk.length;if(count>limit){response.destroy();reject(Error('图片超过 8 MB'));}else chunks.push(chunk);});
   response.on('end',()=>{try{const bytes=Buffer.concat(chunks);resolve('data:image/'+mimeOf(bytes)+';base64,'+bytes.toString('base64'));}catch(e){reject(e);}});
  });request.on('error',reject);
 });
}
module.exports={download,publicIPv4,mimeOf};
