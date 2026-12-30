// Bounded character-level comparison. Large rewrites fall back to a middle
// replacement, keeping the preview responsive and never editing the document.
export function writingDelta(before,after){
 const a=Array.from(before),b=Array.from(after),out=[];
 const emit=(type,chars)=>{const text=Array.isArray(chars)?chars.join(''):chars;if(!text)return;const last=out.at(-1);if(last?.type===type)last.text+=text;else out.push({type,text});};
 let prefix=0,suffix=0;while(prefix<a.length&&prefix<b.length&&a[prefix]===b[prefix])prefix++;while(suffix<a.length-prefix&&suffix<b.length-prefix&&a[a.length-1-suffix]===b[b.length-1-suffix])suffix++;
 emit('same',a.slice(0,prefix));const x=a.slice(prefix,a.length-suffix),y=b.slice(prefix,b.length-suffix);
 if(x.length*y.length>250000){emit('delete',x);emit('add',y);}
 else{const width=y.length+1,dp=new Uint16Array((x.length+1)*width);for(let i=x.length-1;i>=0;i--)for(let j=y.length-1;j>=0;j--)dp[i*width+j]=x[i]===y[j]?1+dp[(i+1)*width+j+1]:Math.max(dp[(i+1)*width+j],dp[i*width+j+1]);let i=0,j=0;while(i<x.length||j<y.length){if(i<x.length&&j<y.length&&x[i]===y[j]){emit('same',x[i]);i++;j++;}else if(j<y.length&&(i===x.length||dp[i*width+j+1]>dp[(i+1)*width+j])){emit('add',y[j++]);}else emit('delete',x[i++]);}}
 if(suffix)emit('same',a.slice(-suffix));return out;
}
// A writing preview is opt-in: the selected text is sent only when Generate is pressed.
export function openWritingAI({bridge,text='',initialSkill='ask',apply,copy,onClose,anchor,manage=false,canReplace=true}){
  const prior=document.querySelector('.writing-ai-dialog[open]');if(prior){prior.focus();return false;}document.querySelectorAll('.writing-ai-dialog:not([open])').forEach(old=>old.remove());
  const dialog=document.createElement('dialog');dialog.className='writing-link-dialog writing-ai-dialog';dialog.setAttribute('aria-label','AI 写作与修订');
  dialog.innerHTML='<div class="writing-ai-head"><strong>AI 写作与修订</strong><button type="button" data-ai-close aria-label="关闭">×</button></div><label class="writing-ai-skill-label">技能<select data-ai-skill-select></select></label><label data-ai-prompt-row hidden>编辑要求<textarea data-ai-prompt maxlength="2000" placeholder="例如：精简为三句话"></textarea></label><details data-ai-manage><summary>管理自定义技能</summary><label>技能名称<input data-skill-name maxlength="40"></label><label>技能指令<textarea data-skill-prompt maxlength="2000"></textarea></label><div class="writing-ai-manage-actions"><button type="button" data-skill-delete hidden>删除</button><button type="button" data-skill-new>新建</button><button type="button" data-skill-save>保存技能</button></div></details><label>原文选区<textarea data-ai-source readonly></textarea></label><p class="writing-ai-disclosure">仅在点击生成后，将选中的文字发送到你已配置的 AI 接口；不会自动修改原文。接受替换时仅替换所选文字；复杂内容需使用插入或复制。</p><div class="writing-ai-actions"><button type="button" data-ai-generate>生成</button><button type="button" data-ai-cancel hidden>取消生成</button><button type="button" data-ai-manual>手动修订</button></div><p role="status" aria-live="polite"></p><label data-ai-result-row hidden>候选内容<textarea data-ai-result maxlength="30000"></textarea></label><div class="writing-ai-diff" data-ai-diff hidden><strong>修订对照</strong><div data-ai-diff-content></div></div><div class="writing-ai-result-actions" hidden><button type="button" data-ai-copy>复制</button><button type="button" data-ai-insert>插入到选区后</button><button type="button" class="writing-ai-primary" data-ai-replace>替换选区</button></div>';
  const $=q=>dialog.querySelector(q),select=$('[data-ai-skill-select]'),status=$('[role=status]'),source=$('[data-ai-source]'),result=$('[data-ai-result]'),resultRow=$('[data-ai-result-row]'),resultActions=$('.writing-ai-result-actions'),prompt=$('[data-ai-prompt]'),manager=$('[data-ai-manage]'),name=$('[data-skill-name]'),instruction=$('[data-skill-prompt]');
  let skills=[],ready=false,busy=false,epoch=0,infoEpoch=0,customId=null,loaded=false,skillBusy=false;
  const announce=(message,level='info')=>{status.textContent=message;status.dataset.level=level;};
  source.value=text;manager.open=manage;dialog.dataset.manualMode=String(initialSkill==='manual');if(initialSkill==='manual'){dialog.setAttribute('aria-label','修订建议');dialog.querySelector('.writing-ai-head strong').textContent='修订建议';}
  function refreshControls(){
    $('[data-ai-generate]').disabled=busy||!ready||!text.trim()||text.length>12000||select.value==='manual';
    $('[data-ai-cancel]').hidden=!busy;
    $('[data-ai-manual]').disabled=busy||!text.trim();
    select.disabled=busy;
    for(const b of dialog.querySelectorAll('[data-skill-save],[data-skill-delete],[data-skill-new]'))b.disabled=skillBusy||!loaded;
    $('[data-ai-prompt-row]').hidden=select.value!=='ask';
    $('[data-ai-replace]').disabled=busy||!canReplace||!result.value.trim();
    $('[data-ai-insert]').disabled=busy||!result.value.trim();
    $('[data-ai-copy]').disabled=busy||!result.value.trim();
  }
  function renderSkills(selected){
    select.replaceChildren();
    for(const skill of [...skills,{id:'ask',name:'自定义编辑要求'},{id:'manual',name:'手动修订'}]){
      const option=document.createElement('option');option.value=skill.id;option.textContent=skill.name;select.append(option);
    }
    if([...select.options].some(item=>item.value===selected))select.value=selected;else select.value='ask';
    refreshControls();
  }
  function setManager(id){const skill=skills.find(s=>s.id===id&&s.custom);customId=skill?.id||null;name.value=skill?.name||'';instruction.value=skill?.prompt||'';$('[data-skill-delete]').hidden=!customId;}
  function renderDiff(){
    const area=$('[data-ai-diff]'),content=$('[data-ai-diff-content]');
    if(resultRow.hidden||result.value===text){area.hidden=true;return;}
    content.replaceChildren();
    for(const part of writingDelta(text,result.value)){const node=document.createElement(part.type==='add'?'ins':part.type==='delete'?'del':'span');node.textContent=part.text;content.append(node);}
    area.hidden=false;
  }
  function showResult(value){result.value=String(value||'');resultRow.hidden=false;resultActions.hidden=false;refreshControls();renderDiff();result.focus();}
  async function info(selected=select.value){const token=++infoEpoch;
    try{const state=await bridge.writingAIInfo();if(!dialog.isConnected||token!==infoEpoch)return;skills=state.skills||[];ready=state.ready===true;loaded=true;renderSkills(selected);if(selected==='manual')announce('手动修订不会发送文本。');else if(!ready)announce('AI 尚未配置，请在 Fomo 主界面的 AI 设置中启用并填写 API Key。仍可手动修订或管理技能。','warning');else announce('使用模型：'+state.model);}
    catch(error){if(dialog.isConnected&&token===infoEpoch){loaded=true;announce('无法读取 AI 设置：'+error.message,'error');refreshControls();}}
  }
  result.oninput=()=>{refreshControls();renderDiff();};
  select.onchange=()=>{refreshControls();if(manager.open)setManager(select.value);if(select.value==='manual'&&text.trim())showResult(text);};
  manager.addEventListener('toggle',()=>{if(manager.open&&!name.value&&!instruction.value)setManager(select.value);});
  $('[data-skill-new]').onclick=()=>{setManager(null);name.focus();};
  $('[data-skill-save]').onclick=async()=>{if(skillBusy||!loaded)return;skillBusy=true;refreshControls();try{const skill=await bridge.writingAISaveSkill({id:customId,name:name.value,prompt:instruction.value});++infoEpoch;skills=[...skills.filter(item=>item.id!==skill.id),skill];renderSkills(skill.id);setManager(skill.id);announce('自定义技能已保存');}catch(error){announce(error.message,'error');}finally{skillBusy=false;refreshControls();}};
  $('[data-skill-delete]').onclick=async()=>{if(skillBusy||!loaded)return;skillBusy=true;refreshControls();try{if(customId&&await bridge.writingAIRemoveSkill(customId)){++infoEpoch;skills=skills.filter(item=>item.id!==customId);renderSkills('ask');setManager(null);announce('已删除自定义技能');}}catch(error){announce(error.message,'error');}finally{skillBusy=false;refreshControls();}};
  $('[data-ai-generate]').onclick=async()=>{
    if(busy||!ready||!text.trim()||text.length>12000)return;
    if(select.value==='ask'&&!prompt.value.trim()){announce('请先输入编辑要求','warning');prompt.focus();return;}
    const token=++epoch;busy=true;resultRow.hidden=true;resultActions.hidden=true;$('[data-ai-diff]').hidden=true;announce('正在生成候选内容…');refreshControls();
    try{const response=await bridge.writingAIPreview({skill:select.value,text,prompt:prompt.value});if(!dialog.isConnected||token!==epoch)return;busy=false;announce('候选内容已生成，原文尚未修改。');showResult(response.content);}
    catch(error){if(dialog.isConnected&&token===epoch){busy=false;announce(error.message,'error');refreshControls();}}
  };
  $('[data-ai-cancel]').onclick=async()=>{if(!busy)return;++epoch;busy=false;await bridge.writingAICancel().catch(()=>{});announce('已取消生成，原文未修改。');refreshControls();};
  $('[data-ai-manual]').onclick=()=>{select.value='manual';announce('编辑候选内容后，再选择是否替换原文。不会发送到 AI。');showResult(text);};
  for(const [selector,mode] of [['[data-ai-replace]','replace'],['[data-ai-insert]','insert']]){
    $(selector).onclick=()=>{try{if(!apply(result.value,mode))throw Error('原选区已经变化，请重新选择文字。');closeDialog();}catch(error){announce(error.message,'error');}};
  }
  $('[data-ai-copy]').onclick=async()=>{try{await copy(result.value);announce('已复制候选内容。');}catch(error){announce(error.message,'error');}};
  $('[data-ai-close]').onclick=()=>closeDialog();
  function place(){
    if(!dialog.open)return;
    const rect=anchor?.()||{left:innerWidth/2,top:innerHeight/2,bottom:innerHeight/2},box=dialog.getBoundingClientRect();
    const left=Math.max(8,Math.min(rect.left,innerWidth-box.width-8));
    const below=rect.bottom+6,above=rect.top-box.height-6;
    const top=below+box.height<=innerHeight-8?below:above>=8?above:Math.max(8,innerHeight-box.height-8);
    dialog.style.left=left+'px';dialog.style.top=top+'px';
  }
  const outside=event=>{if(dialog.open&&!dialog.contains(event.target))closeDialog();};
  const observer=new ResizeObserver(place);
  let finished=false;
  function finish(){if(finished)return;finished=true;++epoch;if(busy)bridge.writingAICancel().catch(()=>{});observer.disconnect();window.removeEventListener('resize',place);document.removeEventListener('pointerdown',outside,true);dialog.remove();onClose?.();}
  function closeDialog(){if(dialog.open)dialog.close();finish();}
  dialog.onclose=finish;
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();closeDialog();}event.stopPropagation();});
  document.body.append(dialog);dialog.show();observer.observe(dialog);window.addEventListener('resize',place);document.addEventListener('pointerdown',outside,true);place();renderSkills(initialSkill);if(text.length>12000)announce('选区较长，请缩小到 12000 字以内。','warning');
  if(initialSkill==='manual'){$('[data-ai-manual]').click();}else select.focus();
  if(initialSkill!=='manual')info(initialSkill);
  return true;
}
