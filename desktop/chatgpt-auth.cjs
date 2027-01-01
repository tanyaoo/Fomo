'use strict';
// Sign in with ChatGPT for local open-source apps. Implementation based on
// https://developers.openai.com/siwc/token-sharing-open-source/sign-in
const fs=require('node:fs/promises'), http=require('node:http'), crypto=require('node:crypto');
const {safeStorage,shell}=require('electron');
const {atomicWrite}=require('./file-store.cjs'),Reasoning=require('../dist/ai-reasoning.js');
const ISSUER='https://auth.openai.com', RESOURCE='https://api.openai.com/v1';
const SCOPE='openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const SHARE='chatgpt.tokens.use.direct', TOKEN=ISSUER+'/api/accounts/oauth/token';
const uuid=()=>crypto.randomUUID(), random=()=>crypto.randomBytes(32).toString('base64url');
const deadline=()=>AbortSignal.timeout(20000);
function authUrl(value){const url=new URL(value);if(url.origin!==ISSUER||url.username||url.password||url.hash)throw Error('OpenAI 授权服务地址无效');return url.href;}
function errorFrom(response,body){
 const code=typeof body?.error==='string'?body.error:body?.error?.code;
 const known=/^[a-z0-9_.-]{1,100}$/i.test(code||'')?code:'';
 const message=({401:'ChatGPT 连接已失效，请重新登录',403:'ChatGPT 套餐或当前账户不允许此次请求',429:'ChatGPT 使用额度已达限制，请在 ChatGPT 设置中检查用量',503:'ChatGPT 服务暂不可用，请稍后重试'})[response.status]||'ChatGPT 请求失败';
 const e=Error(message+'（HTTP '+response.status+(known?' · '+known:'')+'）');e.code=known;e.status=response.status;return e;
}
async function jsonRequest(url,init={}){
 let res;try{res=await fetch(url,{...init,redirect:'error',signal:init.signal||deadline()});}catch(error){if(error.name==='AbortError'||error.name==='TimeoutError')throw error;throw Error('无法连接 OpenAI 官方服务，请检查网络');}
 let body;try{body=await res.json();}catch{body={};}
 if(!res.ok)throw errorFrom(res,body);return body;
}
const tokenRequest=params=>jsonRequest(TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)});
async function verifyIdentity(jwt,clientId,nonce){
 if(typeof jwt!=='string'||jwt.length>50000)throw Error('ChatGPT 未返回有效身份凭证');
 const pieces=jwt.split('.');if(pieces.length!==3)throw Error('ChatGPT 身份凭证格式无效');
 let head,claims;try{head=JSON.parse(Buffer.from(pieces[0],'base64url'));claims=JSON.parse(Buffer.from(pieces[1],'base64url'));}catch{throw Error('ChatGPT 身份凭证格式无效');}
 if(!['RS256','ES256'].includes(head.alg)||typeof head.kid!=='string')throw Error('ChatGPT 身份签名算法无效');
 const metadata=await jsonRequest(ISSUER+'/.well-known/openid-configuration');
 if(metadata.issuer!==ISSUER)throw Error('ChatGPT 身份签发方无效');
 const jwks=await jsonRequest(authUrl(metadata.jwks_uri));
 const jwk=jwks.keys?.find(k=>k.kid===head.kid&&(k.use===undefined||k.use==='sig')&&(k.alg===undefined||k.alg===head.alg));
 if(!jwk||jwk.kty!==(head.alg==='RS256'?'RSA':'EC'))throw Error('无法验证 ChatGPT 身份签名');
 const key=crypto.createPublicKey({key:jwk,format:'jwk'});
 if(!crypto.verify('sha256',Buffer.from(pieces[0]+'.'+pieces[1]),head.alg==='ES256'?{key,dsaEncoding:'ieee-p1363'}:key,Buffer.from(pieces[2],'base64url')))throw Error('ChatGPT 身份签名无效');
 const aud=Array.isArray(claims.aud)?claims.aud:[claims.aud],now=Date.now()/1000;
 if(claims.iss!==ISSUER||!aud.includes(clientId)||(aud.length>1&&claims.azp!==clientId)||(claims.azp&&claims.azp!==clientId)||!Number.isFinite(claims.exp)||claims.exp<=now||claims.nonce!==nonce||typeof claims.sub!=='string'||!claims.sub)throw Error('ChatGPT 身份验证失败');
 return {subject:claims.sub,email:typeof claims.email==='string'?claims.email.slice(0,320):'',name:typeof claims.name==='string'?claims.name.slice(0,120):''};
}
function tokenRecord(body,previous={}){
 if(typeof body.access_token!=='string'||!body.access_token||String(body.token_type||'').toLowerCase()!=='bearer'||!Number.isFinite(Number(body.expires_in))||Number(body.expires_in)<=0)throw Error('ChatGPT 未提供有效授权');
 return {access:body.access_token,refresh:typeof body.refresh_token==='string'?body.refresh_token:previous.refresh||'',idToken:typeof body.id_token==='string'?body.id_token:previous.idToken||'',scopes:typeof body.scope==='string'?body.scope.split(/\s+/).filter(Boolean):previous.scopes||[],expiry:Date.now()+Number(body.expires_in)*1000};
}
function shared(row){return !!(row?.access&&row.scopes?.includes(SHARE)&&(row.expiry>Date.now()||row.refresh));}
class ChatGPTAuth {
 constructor(file,{openBrowser=url=>shell.openExternal(url),verify=verifyIdentity}={}){this.file=file;this.openBrowser=openBrowser;this.verify=verify;this.queue=Promise.resolve();this.pending=null;}
 lock(fn){const next=this.queue.then(fn);this.queue=next.catch(()=>{});return next;}
 async load(){
  let encrypted;try{encrypted=await fs.readFile(this.file);}catch(e){if(e.code==='ENOENT')return {host:'',accounts:[]};throw Error('ChatGPT 授权文件无法读取');}
  try{if(!safeStorage.isEncryptionAvailable())throw Error();const data=JSON.parse(safeStorage.decryptString(encrypted));if(!Array.isArray(data.accounts)||typeof data.host!=='string')throw Error();return data;}catch{throw Error('ChatGPT 授权无法解密，原文件已保留');}
 }
 async write(data){if(!safeStorage.isEncryptionAvailable())throw Error('系统加密不可用，无法保存 ChatGPT 授权');await atomicWrite(this.file,safeStorage.encryptString(JSON.stringify(data)));}
 async list(){const data=await this.load();return data.accounts.map(a=>({id:a.id,email:a.email,name:a.name,connected:Boolean(a.access),sharing:shared(a)}));}
 signIn(id=''){
  if(this.pending)throw Error('已有 ChatGPT 登录正在进行');
  const cancel=new AbortController();this.pending=cancel;
  return this.lock(async()=>{
   if(!safeStorage.isEncryptionAvailable())throw Error('系统加密不可用，无法启动 ChatGPT 登录');
   const data=await this.load();if(!data.host){data.host='urn:uuid:'+uuid();await this.write(data);}
   const old=id?data.accounts.find(a=>a.id===id):null;if(id&&!old)throw Error('ChatGPT 账户不存在');
   const verifier=random(),state=random(),nonce=random();
   let server,timer,finish,redirectUri;
   const result=new Promise((resolve,reject)=>{finish=(error,value)=>error?reject(error):resolve(value);});result.catch(()=>{});
   const reply=(res,status,msg)=>{res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'"});res.end('<meta charset="utf-8"><title>Fomo</title><p style="font:16px system-ui;padding:24px">'+msg+'</p>');};
   const stop=()=>finish(Error('ChatGPT 登录已取消'));
   cancel.signal.addEventListener('abort',stop,{once:true});
   try{
    if(cancel.signal.aborted)throw Error('ChatGPT 登录已取消');
    server=http.createServer((req,res)=>{
     let u;try{u=new URL(req.url,redirectUri);}catch{return reply(res,400,'无效的回调。');}
     if(req.method!=='GET'||u.pathname!=='/auth/callback'||req.headers.host!==new URL(redirectUri).host||u.searchParams.get('state')!==state)return reply(res,400,'无效的回调。');
     if(u.searchParams.has('error')){reply(res,200,'授权已取消，请返回 Fomo。');return finish(Error('ChatGPT 授权未完成，请在 Fomo 重试'));}
     const code=u.searchParams.get('code'),clientId=u.searchParams.get('client_id')||old?.clientId;
     if(!code||!clientId||clientId==='dynamic_agent_client'||!/^[-A-Za-z0-9_]{1,200}$/.test(clientId)||(old&&clientId!==old.clientId)){reply(res,400,'授权信息不完整。');return finish(Error('ChatGPT 授权注册无效'));}
     reply(res,200,'已收到授权，请返回 Fomo 查看连接结果。');finish(null,{code,clientId});
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    redirectUri='http://127.0.0.1:'+server.address().port+'/auth/callback';
    timer=setTimeout(()=>finish(Error('ChatGPT 登录超时，请重试')),180000);
    const params=new URLSearchParams({client_id:old?.clientId||'dynamic_agent_client',ext_agent_host_id:data.host,response_type:'code',redirect_uri:redirectUri,scope:SCOPE,resource:RESOURCE,state,nonce,code_challenge_method:'S256',code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url')});
    if(!old)params.set('agent_name_hint','Fomo');else{if(old.email)params.set('login_hint',old.email);if(old.idToken)params.set('id_token_hint',old.idToken);if(!shared(old))params.set('prompt','consent');}
    try{await this.openBrowser(ISSUER+'/api/accounts/authorize?'+params);}catch{throw Error('无法打开 ChatGPT 官方登录页面');}
    const callback=await result; if(cancel.signal.aborted)throw Error('ChatGPT 登录已取消');
    const registrationId=old?.id||uuid();if(!old){data.accounts.push({id:registrationId,clientId:callback.clientId,email:'',name:'待完成登录',access:'',refresh:'',idToken:'',expiry:0,scopes:[]});await this.write(data);}
    const body=await tokenRequest({grant_type:'authorization_code',client_id:callback.clientId,code:callback.code,code_verifier:verifier,redirect_uri:redirectUri,resource:RESOURCE});
    const identity=await this.verify(body.id_token,callback.clientId,nonce);
    if(cancel.signal.aborted)throw Error('ChatGPT 登录已取消');
    if(old?.subject&&identity.subject!==old.subject)throw Error('登录账户与原注册不一致，旧账户未修改');
    const row={id:registrationId,clientId:callback.clientId,...identity,...tokenRecord(body)};
    data.accounts=data.accounts.filter(a=>a.id!==row.id);data.accounts.push(row);await this.write(data);
    return {id:row.id,sharing:shared(row)};
   }finally{clearTimeout(timer);cancel.signal.removeEventListener('abort',stop);server?.close();}
  }).finally(()=>{if(this.pending===cancel)this.pending=null;});
 }
 cancel(){if(!this.pending)return false;this.pending.abort();return true;}
 async access(id){return this.lock(async()=>{
  const data=await this.load(),row=data.accounts.find(a=>a.id===id);if(!shared(row))throw Error('请先登录 ChatGPT 并授权使用套餐额度');
  if(row.expiry>Date.now()+90000)return row.access;
  if(!row.refresh)throw Error('ChatGPT 连接已过期，请重新登录');
  let body;try{body=await tokenRequest({grant_type:'refresh_token',client_id:row.clientId,refresh_token:row.refresh,resource:RESOURCE});}catch(e){if(['invalid_grant','invalid_refresh_token','token_expired','refresh_token_expired','refresh_token_invalidated','refresh_token_reused'].includes(e.code)){Object.assign(row,{access:'',refresh:'',idToken:'',expiry:0,scopes:[]});await this.write(data);}throw e;}
  // Never replace the validated identity or client registration on refresh.
  const next=tokenRecord(body,row);next.idToken=row.idToken;Object.assign(row,next);await this.write(data);if(!shared(row))throw Error('ChatGPT 套餐授权未开启');return row.access;
 });}
 async signOut(id){return this.lock(async()=>{
  const data=await this.load(),row=data.accounts.find(a=>a.id===id);if(!row)throw Error('ChatGPT 账户不存在');let revoked=!row.refresh;
  try{if(row.refresh){const meta=await jsonRequest(ISSUER+'/.well-known/openid-configuration');if(meta.issuer!==ISSUER)throw Error('授权服务无效');const endpoint=authUrl(meta.revocation_endpoint);const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:row.refresh,token_type_hint:'refresh_token',client_id:row.clientId}),signal:deadline(),redirect:'error'});revoked=res.ok;}}catch{}
  Object.assign(row,{access:'',refresh:'',idToken:'',expiry:0,scopes:[]});await this.write(data);return {revoked};
 });}
}
async function listModels(token,signal){
 const body=await jsonRequest(RESOURCE+'/models',{headers:{Authorization:'Bearer '+token},signal});
 if(!Array.isArray(body.models))throw Error('ChatGPT 未返回账户模型目录');
 return [...new Map(body.models.filter(m=>m.visibility==='list'&&typeof m.slug==='string'&&/^[a-zA-Z0-9._:/~+@-]{1,160}$/.test(m.slug)).map(m=>[m.slug,{id:m.slug,name:String(m.display_name||m.slug).slice(0,150),...(typeof m.description==='string'?{description:m.description.slice(0,240)}:{}),...(Array.isArray(m.supported_reasoning_levels)?{reasoningLevels:Reasoning.verifiedLevels(m.supported_reasoning_levels.map(x=>typeof x==='string'?x:x?.effort),true)}:{}),...(typeof m.default_reasoning_level==='string'?{defaultReasoningLevel:m.default_reasoning_level}: {})}])).values()];
}
function toInput(messages){return messages.map(m=>({role:m.role==='system'?'developer':m.role,content:m.content}));}
async function responseText(token,model,input,signal,onChunk=()=>{},tools,options={}){
 const body={model,input,store:false,stream:true};if(options.reasoningEffort&&options.reasoningEffort!=='default'){body.reasoning={effort:options.reasoningEffort};}if(tools?.length)body.tools=tools;if(Number.isInteger(options.maxOutputTokens)&&options.maxOutputTokens>=128&&options.maxOutputTokens<=4000)body.max_output_tokens=Math.max(options.maxOutputTokens,({minimal:2048,low:4096,medium:8192,high:16384,xhigh:32768,max:65536,ultra:65536}[options.reasoningEffort]||0));
 const response=await fetch(RESOURCE+'/responses',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal,redirect:'error'});
 if(!response.ok){let detail;try{detail=await response.json();}catch{}throw errorFrom(response,detail);}
 const reader=response.body?.getReader?.();if(!reader)throw Error('ChatGPT 未返回流式数据');
 const decoder=new TextDecoder();let buffer='',content='',final=null;
 function consume(block){const value=block.split(/\r\n|\n|\r/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');if(!value||value==='[DONE]')return;let e;try{e=JSON.parse(value);}catch{throw Error('ChatGPT 流式数据无法解析');}
  if(e.type==='response.output_text.delta'&&typeof e.delta==='string'){content+=e.delta;onChunk(e.delta);}
  else if(e.type==='response.completed')final=e.response;
  else if(['response.failed','response.incomplete','error'].includes(e.type))throw Error('ChatGPT 未完成响应'+(e.response?.error?.code&&/^[a-z0-9_]+$/i.test(e.response.error.code)?' · '+e.response.error.code:''));
 }
 try{while(!final){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});if(buffer.length>5000000)throw Error('ChatGPT 响应过长');let m;while((m=/\r\n\r\n|\n\n|\r\r/.exec(buffer))){const block=buffer.slice(0,m.index);buffer=buffer.slice(m.index+m[0].length);consume(block);if(final)break;}}if(!final){buffer+=decoder.decode();if(buffer.trim())consume(buffer);}if(!final)throw Error('ChatGPT 响应中断，未完成');return {content:content.trim(),model,usage:final.usage||null,output:final.output||[]};}finally{await reader.cancel().catch(()=>{});}
}
module.exports={ChatGPTAuth,RESOURCE,listModels,toInput,responseText,verifyIdentity};
