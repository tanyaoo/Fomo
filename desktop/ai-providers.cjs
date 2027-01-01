'use strict';
const R=require('../dist/ai-reasoning.js');
const PROVIDERS=Object.freeze([
 {id:'chatgpt',name:'ChatGPT（套餐授权）',baseUrl:'https://api.openai.com/v1',model:'',oauth:true,docs:'https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites'},
 {id:'deepseek',name:'DeepSeek',baseUrl:'https://api.deepseek.com',model:'deepseek-flash',docs:'https://api-docs.deepseek.com/'},
 {id:'qwen',name:'通义千问 · 阿里云百炼',baseUrl:'https://dashscope.aliyuncs.com/compatible-mode/v1',model:'qwen-plus',docs:'https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope'},
 {id:'siliconflow',name:'硅基流动',baseUrl:'https://api.siliconflow.cn/v1',model:'',docs:'https://docs.siliconflow.cn/docs/userguide/quickstart'},
 {id:'glm',name:'智谱 GLM',baseUrl:'https://open.bigmodel.cn/api/paas/v4',model:'',docs:'https://docs.bigmodel.cn/'},
 {id:'kimi',name:'Kimi · 月之暗面',baseUrl:'https://api.moonshot.cn/v1',model:'kimi-k3.1-pro',docs:'https://platform.kimi.com/docs/get-api-key'},
 {id:'doubao',name:'豆包 · 火山方舟',baseUrl:'https://ark.cn-beijing.volces.com/api/v3',model:'',docs:'https://docs.volcengine.com/docs/ark/compatible-with-openai-sdk?lang=zh'},
 {id:'openai',name:'OpenAI（API Key）',baseUrl:'https://api.openai.com/v1',model:'',docs:'https://platform.openai.com/docs/api-reference/chat/create'},
 {id:'openrouter',name:'OpenRouter',baseUrl:'https://openrouter.ai/api/v1',model:'',docs:'https://openrouter.ai/docs/quickstart'},
 {id:'claude',name:'Claude（兼容接口）',baseUrl:'https://api.anthropic.com/v1',model:'',docs:'https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk'},
 {id:'gemini',name:'Gemini（兼容接口）',baseUrl:'https://generativelanguage.googleapis.com/v1beta/openai',model:'',docs:'https://aistudio.google.com/docs/openai'},
 {id:'ollama',name:'Ollama（本机）',baseUrl:'http://localhost:11434/v1',model:'',local:true,docs:'https://docs.ollama.com/api/openai-models'},
 {id:'custom',name:'自定义 OpenAI 兼容',baseUrl:'',model:'',docs:''}
].map(Object.freeze));
const getProvider=id=>PROVIDERS.find(p=>p.id===id);
const loopback=url=>/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname);
function normalizeBase(value){
 const raw=String(value||'').trim();if(raw.length>400)throw Error('API 地址过长');let url;
 try{url=new URL(raw);}catch{throw Error('API 地址格式不正确');}
 if(url.username||url.password||url.search||url.hash)throw Error('API 地址不可包含用户凭据、查询参数或片段');
 if(url.protocol!=='https:'&&!(url.protocol==='http:'&&loopback(url)))throw Error('API 地址必须使用 HTTPS，或本机 localhost');
 return url.href.replace(/\/+$/,'').replace(/\/(?:chat\/completions|models)$/i,'');
}
function normalizeModel(value){
 const model=String(value||'').trim();
 if(!/^[a-zA-Z0-9._:/~+@-]{1,160}$/.test(model))throw Error('请输入有效的模型 ID');
 return model;
}
function inferProvider(base){
 let url;try{url=new URL(normalizeBase(base));}catch{return 'custom';}
 for(const p of PROVIDERS.filter(p=>p.id!=='custom'&&p.id!=='chatgpt')){
  const preset=new URL(p.baseUrl);
  if(url.host===preset.host&&(url.pathname.replace(/\/$/,'')===preset.pathname.replace(/\/$/,'')||(p.id==='deepseek'&&url.pathname==='/v1')))return p.id;
 }
 return 'custom';
}
function normalizeProviderBase(provider,base){
 const url=normalizeBase(base);
 if(provider==='chatgpt'&&url!=='https://api.openai.com/v1')throw Error('ChatGPT 套餐授权只能使用 OpenAI 官方接口');
 if(provider==='ollama'&&!loopback(new URL(url)))throw Error('Ollama 本机配置只允许 localhost；其他地址请选择自定义服务商');
 return url;
}
function localWithoutKey(data){return data.provider==='ollama'&&loopback(new URL(normalizeProviderBase(data.provider,data.baseUrl)));}
function headers(key){return {'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})};}
function chatBody(data,model,messages,maxTokens,stream,temperature,override){
 const provider=data.provider||inferProvider(data.baseUrl);
 const body={model,messages,stream};
 if(provider==='openai'){body.max_completion_tokens=maxTokens;}
 else{body.max_tokens=maxTokens;if(provider!=='kimi'&&Number.isFinite(temperature))body.temperature=temperature;}
 if(provider==='deepseek'&&/^(deepseek-flash|deepseek-v4(?:[.\w-]*))$/i.test(model))body.thinking={type:'disabled'};
 const effort=R.resolve({...data,provider},model,override);
 if(effort!=='default'){
  delete body.temperature;
  if(provider==='deepseek'){body.thinking={type:effort==='none'?'disabled':'enabled'};body.reasoning_effort=effort;}
  else if(provider==='qwen'){body.enable_thinking=effort!=='none';body.reasoning_effort=effort;}
  else if(provider==='openrouter'){body.reasoning={effort};}
  else if(provider==='siliconflow'){body.enable_thinking=true;body.reasoning_effort=effort;}
  else body.reasoning_effort=effort;
  if(effort!=='none'&&provider!=='siliconflow'){const budget={minimal:2048,low:4096,medium:8192,high:16384,xhigh:32768,max:65536}[effort]||4096;const field=provider==='openai'?'max_completion_tokens':'max_tokens';body[field]=Math.max(body[field],provider==='gemini'&&effort==='high'?32768:budget);}
 }
 return body;
}
function modelRows(payload,provider='',baseUrl=''){
 if(!Array.isArray(payload?.data))throw Error('服务商未返回兼容的模型列表，请手动填写模型 ID');
 const seen=new Set(),rows=[];
 for(const entry of payload.data){
  if(typeof entry?.id!=='string'||seen.has(entry.id))continue;
  try{normalizeModel(entry.id);}catch{continue;}
  const output=entry.architecture?.output_modalities;
  if(Array.isArray(output)&&!output.includes('text'))continue;
  if(/(?:embed(?:ding)?|rerank|moderation|whisper|tts|text-to-speech|speech-to-text|image-generation|text-to-image|text-to-video|dall-e)(?:[-_/:.]|$)/i.test(entry.id)||['embedding','reranker','image','audio','video'].includes(entry.type))continue;
  seen.add(entry.id);rows.push({id:entry.id,name:typeof entry.name==='string'?entry.name.slice(0,150):entry.id,...(typeof entry.description==='string'?{description:entry.description.slice(0,240)}:{}),...(provider==='openrouter'&&baseUrl==='https://openrouter.ai/api/v1'?{reasoningLevels:R.verifiedLevels(entry.reasoning?.supported_efforts)}:{})});
 }
 return rows.sort((a,b)=>a.id.localeCompare(b.id)).slice(0,1500);
}
function assertExpectedConnection(data,payload={}){if(payload.expectedAccountId&&payload.expectedAccountId!==data.accountId)throw Error('ChatGPT 账户已变化，请重新确认后再发送');if(payload.expectedModel&&(payload.expectedModel!==data.model||(payload.model&&payload.model!==data.model)))throw Error('AI 模型已变化，请重新确认后再发送');if(payload.expectedProvider&&payload.expectedProvider!==(data.provider||inferProvider(data.baseUrl)))throw Error('AI 服务商已变化，请重新确认后再发送');if(payload.expectedBaseUrl&&normalizeBase(payload.expectedBaseUrl)!==normalizeBase(data.baseUrl))throw Error('AI 服务地址已变化，请重新确认后再发送');}
function safeError(value,key=''){
 let text=String(value||'请求失败');if(key)text=text.split(key).join('[已隐藏密钥]');
 return text.replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi,'Bearer [已隐藏密钥]').slice(0,300);
}
module.exports={PROVIDERS,getProvider,normalizeBase,normalizeModel,inferProvider,normalizeProviderBase,localWithoutKey,headers,chatBody,modelRows,safeError,assertExpectedConnection};
