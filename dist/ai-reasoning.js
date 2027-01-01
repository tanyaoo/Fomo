(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FomoAiReasoning=api;})(typeof globalThis==='object'?globalThis:this,function(){
 const labels={default:'模型默认',none:'关闭思考',minimal:'极低',low:'低',medium:'中',high:'高',xhigh:'极高',max:'最高',ultra:'Ultra'};
 function verifiedLevels(value,allowUltra=false){return Array.isArray(value)?['none','minimal','low','medium','high','xhigh','max',...(allowUltra?['ultra']:[])].filter(e=>value.includes(e)):[];}function levels(provider,model,verified){if(provider==='openrouter')return verifiedLevels(verified);if(provider==='chatgpt'&&Array.isArray(verified)&&verified.length)return verifiedLevels(verified,true);model=String(model||'').toLowerCase().replace(/-\d{4}-\d{2}-\d{2}$/,'');
  if(provider==='deepseek'&&/^(deepseek-flash|deepseek-v4-(flash|pro))$/.test(model))return ['none','low','high','max'];
  if(provider==='openai'||provider==='chatgpt'){
   if(/^(gpt-6\.3-astra|gpt-6\.2-(astra|sol)|gpt-6\.1-(terra|sol)|gpt-6-(astra|sol|luna))$/.test(model))return provider==='chatgpt'?['low','medium','high','xhigh','max',...(/luna$/.test(model)?[]:['ultra'])]:['low','medium','high','xhigh'];
   if(provider==='chatgpt'&&model==='gpt-5.6-luna')return ['low','medium','high','xhigh','max'];
   if(/^(gpt-5\.5|gpt-5\.4|gpt-5\.2)$/.test(model))return ['none','low','medium','high','xhigh'];
   if(/^gpt-5\.1$/.test(model))return ['none','low','medium','high'];
   if(/^gpt-5(-mini|-nano)?$/.test(model))return ['minimal','low','medium','high'];
   if(/^(o3|o3-mini|o4-mini|o1)$/.test(model))return ['low','medium','high'];
   if(provider==='chatgpt'&&/^(gpt-5\.5-pro|gpt-5\.4-pro)$/.test(model))return ['medium','high','xhigh'];
  }
  if(provider==='qwen'){
   if(/^(qwen4-max|qwen4-35b-a3b)$/.test(model))return ['none','low','high','xhigh'];
   if(/^(qwen3\.8-(max|flash|2\.4t-a95b|27b|omni-flash)|qwen3\.8-max-0902|qwen3\.6-flash)$/.test(model))return ['none','low','medium','xhigh'];
   if(model==='kimi-k3.1-pro')return ['low','medium','high','max'];
  }
  if(provider==='siliconflow'&&/^(pro\/deepseek-ai\/deepseek-v4|deepseek-ai\/deepseek-v4-flash|pro\/zai-org\/glm-5\.2)$/.test(model))return ['high','max'];
  if(provider==='gemini'){
   if(model==='gemini-helium')return ['minimal','low','medium','high','xhigh'];
   if(/^gemini-4-(neon|hydrogen)$/.test(model))return ['low','medium','high','xhigh'];
   if(model==='gemini-4-carbon')return ['low','medium','high'];
   if(/^gemini-(3-flash|3\.1-flash-lite)(-preview)?$/.test(model))return ['minimal','low','medium','high'];
   if(/^gemini-(3-pro|3\.1-pro)(-preview)?$/.test(model))return ['low','high'];
   if(/^gemini-2\.5-(flash|flash-lite)$/.test(model))return ['none','low','medium','high'];
   if(model==='gemini-2.5-pro')return ['low','medium','high'];
  }
  if(provider==='ollama'&&/^gpt-oss(?::(?:20b|120b|latest))?$/.test(model))return ['low','medium','high'];
  return [];
 }
 function valid(provider,model,effort,verified){return effort===undefined||effort===null||effort===''||effort==='default'||levels(provider,model,verified).includes(effort);}
 function resolve(data,model,override){const effort=override??(model===data.model?data.reasoningEffort:'default')??'default';if(!valid(data.provider,model,effort,data.requestReasoningLevels??(model===data.model?data.reasoningLevels:undefined)))throw Error('当前模型不支持所选思考等级，请重新选择');return effort||'default';}
 function label(effort,provider){return effort==='default'&&provider==='deepseek'?'默认（快速）':labels[effort]||labels.default;}
 function defaultLevel(provider,model,advertised){if(provider!=='chatgpt')return '';if(typeof advertised==='string'&&levels(provider,model).includes(advertised))return advertised;const id=String(model||'').toLowerCase();if(/^(gpt-6\.3-astra|gpt-6\.2-(astra|sol)|gpt-6\.1-(terra|sol)|gpt-6-astra)$/.test(id))return 'low';if(/^(gpt-6-(sol|luna)|gpt-5\.6-luna)$/.test(id))return 'medium';return '';}
 return {levels,valid,resolve,label,verifiedLevels,defaultLevel};
});
