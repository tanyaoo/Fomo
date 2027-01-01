// The two long-writing windows share one compact, context-sensitive menu.
export function buildWritingMenu(menu,icon){
  const codeActions=[...menu.querySelectorAll('[data-writing-action=codeLanguage],[data-writing-action=copyCode]')];
  menu.replaceChildren();
  menu.classList.add('writing-context-menu');
  menu.setAttribute('role','toolbar');
  menu.setAttribute('aria-label','编辑排版');

  function button(parent,key,value,label,hint=''){
    const item=document.createElement('button');
    item.type='button';item.dataset[key]=value;
    item.textContent=label;
    if(hint){
      const shortcut=document.createElement('span');
      shortcut.className='hint';shortcut.textContent=hint;item.append(shortcut);
    }
    parent.append(item);
    return item;
  }
  function row(className,label,parent=menu){
    const group=document.createElement('div');
    group.className=className;
    group.setAttribute('role','group');group.setAttribute('aria-label',label);
    parent.append(group);
    return group;
  }
  function iconOnly(item,label,iconName,labelHint=''){
    item.classList.add('context-icon-button');
    item.title=labelHint?label+'（'+labelHint+'）':label;
    item.setAttribute('aria-label',label);
    item.innerHTML=icon(iconName);
    return item;
  }
  function submenu(id,label,{parent=menu,iconName='',iconOnly:compact=false}={}){
    const group=row('context-submenu-group'+(compact?' context-icon-submenu':''),label,parent);
    const trigger=button(group,'writingAction',id,label);
    trigger.className='context-submenu';
    if(compact)iconOnly(trigger,label,iconName);
    else if(iconName){
      trigger.textContent='';
      trigger.insertAdjacentHTML('afterbegin',icon(iconName));
      const labelElement=document.createElement('span');
      labelElement.className='context-menu-label';labelElement.textContent=label;trigger.append(labelElement);
    }
    trigger.setAttribute('aria-expanded','false');
    const list=document.createElement('div');
    list.className='context-copy-row';list.id=menu.id+'-'+id;
    list.setAttribute('role','group');list.setAttribute('aria-label',label);
    trigger.setAttribute('aria-controls',list.id);
    group.append(list);
    const back=button(list,'back',id,label);
    back.setAttribute('aria-label','返回上一级');
    return list;
  }
  function formatItem(parent,name,label,key=''){
    const item=button(parent,'format',name,label,key);item.dataset.caption=label;
    item.insertAdjacentHTML('afterbegin',icon(name));
    return item;
  }

  // The current block type is always the first row; block formats live here.
  const paragraphs=submenu('paragraphMenu','普通文本',{iconName:'paragraph'});
  const typeGlyph=document.createElement('span');typeGlyph.className='context-type-glyph';typeGlyph.textContent='T';typeGlyph.setAttribute('aria-hidden','true');paragraphs.previousElementSibling.querySelector('svg')?.replaceWith(typeGlyph);
  formatItem(paragraphs,'paragraph','普通文本');
  for(let level=1;level<=6;level++)formatItem(paragraphs,'heading'+level,'一二三四五六'[level-1]+'级标题');
  for(const [name,label,key] of [['quote','引用'],['list','项目列表','Ctrl+Shift+8'],['number','编号列表','Ctrl+Shift+7'],['taskList','待办列表']])formatItem(paragraphs,name,label,key);

  // The common inline actions are visible in two icon-only rows.
  const formats=row('context-format-row','常用格式');
const colorMenu=submenu('colorMenu','文字颜色与高亮',{parent:formats,iconName:'type',iconOnly:true});
  colorMenu.classList.add('context-color-list');colorMenu.previousElementSibling.innerHTML='<span class="context-color-tool-glyph" aria-hidden="true">A</span>';
  const palette=[['gray','灰'],['brown','棕'],['orange','橙'],['yellow','黄'],['green','绿'],['blue','蓝'],['purple','紫'],['pink','粉'],['red','红']];
  function colorSection(kind,label){
    const title=document.createElement('div');title.className='context-color-heading';title.textContent=label;colorMenu.append(title);
    const grid=row('context-color-grid',label,colorMenu);
    const choices=kind==='text'?[['none','默认'],...palette]:[['none','无'],['default','奶油黄'],...palette];
    for(const [value,name] of choices){
      const swatch=button(grid,'writingColor',value,name);swatch.dataset.colorKind=kind;swatch.title=label+'：'+name;swatch.setAttribute('aria-label',swatch.title);
      const chip=document.createElement('span');chip.className='context-color-chip';chip.textContent=kind==='text'?'A':value==='none'?'×':'';chip.dataset.colorKind=kind;chip.dataset.colorValue=value;chip.setAttribute('aria-hidden','true');const labelText=document.createElement('span');labelText.textContent=name+(value==='none'||value==='default'?'':'色');swatch.replaceChildren(chip,labelText);
    }
  }
  colorSection('text','文字颜色');colorSection('background','背景高亮');
  for(const [name,label,key] of [['bold','加粗','Ctrl+B'],['italic','斜体','Ctrl+I'],['underline','下划线','Ctrl+U'],['clear','清除格式'],['link','链接','Ctrl+K'],['strike','删除线'],['inlineCode','行内代码']]){
    const item=iconOnly(button(formats,'format',name,label),label,name,key);if(name==='clear')item.innerHTML='<span class="context-clear-glyph" aria-hidden="true">Tₓ</span>';
  }
  const math=button(formats,'insertItem','inlineMath','行内公式');
  math.classList.add('context-icon-button');math.setAttribute('aria-label','行内公式');math.title='行内公式';
  math.innerHTML='<span aria-hidden="true" class="context-math-glyph">√x</span>';
  const more=submenu('moreMenu','更多格式',{parent:formats,iconName:'more',iconOnly:true});
  formatItem(more,'highlight','切换默认高亮','Ctrl+Shift+H');
  formatItem(more,'codeblock','代码块','Ctrl+Shift+K');
  formatItem(more,'rule','水平分割线');
  for(const item of codeActions){item.textContent=item.title;more.append(item);}

  const review=row('context-review-row','写作批注');
  const comment=button(review,'writingAction','comment','');
  comment.insertAdjacentHTML('afterbegin',icon('chat'));
  const commentLabel=document.createElement('span');commentLabel.className='context-menu-label';commentLabel.textContent='批注';comment.append(commentLabel);
  const reactions=submenu('reactionMenu','表情标记',{parent:review,iconName:'',iconOnly:true});
  reactions.previousElementSibling.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M8.5 14.5c1.5 2 5.5 2 7 0M9 10h.1M15 10h.1"/></svg>';
  const reactionGrid=row('context-reaction-grid','选择表情',reactions);
  for(const [key,emoji,label] of [['like','👍','喜欢'],['heart','❤️','喜欢'],['idea','💡','灵感'],['done','✅','确认'],['question','❓','疑问'],['star','⭐','重点'],['fire','🔥','值得关注'],['note','📝','记录']]){
    const item=button(reactionGrid,'reaction',key,emoji);item.title=label;item.setAttribute('aria-label',label+' '+emoji);
  }
  button(reactions,'writingAction','moreReactions','更多表情');
  button(reactions,'reaction','none','移除表情');
  const revise=iconOnly(button(review,'aiSkill','manual','修订'),'修订','edit');
  const utility=row('context-utility-row','文稿操作');
  const continueAI=button(utility,'writingAction','continueAi','AI 续写');continueAI.title='在光标处生成候选内容';
  const copy=submenu('copyAs','复制',{parent:utility,iconName:'copy'});
  const edit=row('context-edit-row','剪贴板与历史',copy);
  for(const [name,label,key] of [['cut','剪切','X'],['copy','复制','C'],['paste','粘贴','V'],['undo','撤销','Z'],['redo','重做','Y']]){
    iconOnly(button(edit,'editAction',name,label),label,name,'Ctrl+'+key);
  }
  button(copy,'writingAction','copyAsMarkdown','复制为 Markdown','Ctrl+Shift+C');
  button(copy,'writingAction','copyAsHTML','复制为 HTML 源码');
  button(copy,'writingAction','copyAsPlain','复制为纯文本');
  button(copy,'writingAction','pastePlain','粘贴为纯文本','Ctrl+Shift+V').className='context-section';

  const insert=submenu('insertMenu','插入',{parent:utility,iconName:'plus'});
  for(const [name,label,key] of [
    ['image','图片','Ctrl+Shift+I'],['table','表格','Ctrl+T'],['codeblock','代码块','Ctrl+Shift+K'],
    ['inlineMath','行内公式'],['math','公式块'],['rule','水平分割线'],['footnote','脚注'],['linkref','引用链接'],
    ['toc','文内目录'],['frontmatter','文稿元数据 · YAML'],['before','在上方插入段落'],['after','在下方插入段落']
  ]){
    const item=button(insert,'insertItem',name,label,key);
    if(name==='footnote'||name==='before')item.className='context-section';
  }
  // When text is selected, keep the Notion-style menu compact. Fomo-specific
  // clipboard and insert operations remain available under the ellipsis.
  const moreSelected=row('context-more-selected','选区附加操作',more);
  const additionalTitle=label=>{const h=document.createElement('div');h.className='context-color-heading';h.textContent=label;moreSelected.append(h);};
  additionalTitle('复制与粘贴');
  const editCopy=edit.cloneNode(true);for(const b of editCopy.querySelectorAll('[data-edit-action]')){b.dataset.moreEditAction=b.dataset.editAction;delete b.dataset.editAction;}moreSelected.append(editCopy);
  for(const source of copy.querySelectorAll(':scope > button[data-writing-action]')){const item=source.cloneNode(true);item.dataset.moreWritingAction=item.dataset.writingAction;delete item.dataset.writingAction;moreSelected.append(item);}
  additionalTitle('插入内容');
  for(const source of insert.querySelectorAll(':scope > button[data-insert-item]')){const item=source.cloneNode(true);item.dataset.moreInsertItem=item.dataset.insertItem;delete item.dataset.insertItem;moreSelected.append(item);}
  button(more,'writingAction','manageAiSkills','管理 AI 技能');
  const ai=row('context-ai-group','AI 技能');
  const heading=document.createElement('div');heading.className='context-ai-heading';heading.textContent='技能';ai.append(heading);
  const manager=button(heading,'writingAction','manageAiSkills','管理技能');iconOnly(manager,'管理技能','sliders');
  const skillList=row('context-ai-skills','写作技能',ai);
  const customSkills=row('context-custom-skills','自定义技能',skillList);
  for(const [id,label] of [['improve','提升写作'],['proofread','校对'],['explain','解释'],['reformat','重新排版']])button(skillList,'aiSkill',id,label);
  const ask=button(ai,'aiSkill','ask','使用 AI 编辑');ask.className='context-ai-ask';ask.insertAdjacentHTML('afterbegin',icon('sparkles'));
  return {codeActions,paragraphs,customSkills};
}

export function installMenuNavigation(menu,editor){
  let current=null,timer;
  const clamp=(value,extent,limit)=>Math.max(8,Math.min(value,limit-extent-8));
  function closeGroup(focus=false){
    clearTimeout(timer);
    if(!current)return;
    const trigger=current.firstElementChild;
    trigger.setAttribute('aria-expanded','false');
    delete current.dataset.open;
    delete menu.dataset.drill;
    current=null;
    if(focus)trigger.focus({preventScroll:true});
  }
  function openGroup(group,keyboard=false){
    closeGroup();
    current=group;
    const [trigger,list]=group.children;
    trigger.setAttribute('aria-expanded','true');group.dataset.open='true';
    const root=menu.getBoundingClientRect(),side=menu.dataset.side;
    const left=side==='left'?root.left-list.offsetWidth+1:side==='right'?root.right-1:root.left;
    if(side==='inside')menu.dataset.drill='true';
    list.style.left=clamp(left,list.offsetWidth,innerWidth)+'px';
    list.style.top=clamp(side==='inside'?root.top:trigger.getBoundingClientRect().top-6,list.offsetHeight,innerHeight)+'px';
    list.scrollTop=0;
    if(keyboard)list.querySelector('button:not([data-back],[disabled],[hidden])')?.focus();
  }
  for(const group of menu.querySelectorAll('.context-submenu-group')){
    const [trigger,list]=group.children;
    trigger.onclick=event=>openGroup(group,event.detail===0);
    list.querySelector('[data-back]').onclick=()=>closeGroup(true);
    trigger.onpointerenter=event=>{
      clearTimeout(timer);
      if(event.pointerType!=='mouse'||current===group)return;
      // With no room beside the parent, wait for a click before changing pages.
      if(menu.dataset.side==='inside')return;
      timer=setTimeout(()=>openGroup(group),115);
    };
    trigger.onpointerleave=()=>clearTimeout(timer);
    list.onpointerenter=()=>clearTimeout(timer);
  }
  for(const row of menu.querySelectorAll(':scope > .context-format-row,:scope > .context-edit-row')){
    row.onpointerenter=()=>{
      clearTimeout(timer);
      if(current)timer=setTimeout(()=>closeGroup(),180);
    };
  }
  menu.addEventListener('scroll',()=>{if(!menu.dataset.drill)closeGroup();});
  const hide=()=>{closeGroup();menu.hidden=true;};
  function show(x,y,keyboard){
    closeGroup();menu.hidden=false;menu.scrollTop=0;
    menu.style.left=clamp(x,menu.offsetWidth,innerWidth)+'px';
    let top=clamp(y,menu.offsetHeight,innerHeight);
    const selected=editor.selectionRect?.(),left=parseFloat(menu.style.left);
    if(selected&&left<selected.right&&left+menu.offsetWidth>selected.left&&top<selected.bottom&&top+menu.offsetHeight>selected.top){
      if(selected.bottom+6+menu.offsetHeight<=innerHeight-8)top=selected.bottom+6;
      else if(selected.top-6-menu.offsetHeight>=8)top=selected.top-6-menu.offsetHeight;
    }
    menu.style.top=top+'px';
    // The root matches the compact reference, while submenus have room for labels.
    const root=menu.getBoundingClientRect(),panelWidth=Math.min(216,innerWidth-16);
    menu.dataset.side=root.right+panelWidth<=innerWidth-8?'right':root.left>=panelWidth+8?'left':'inside';
    if(keyboard)[...menu.querySelectorAll('button:not(:disabled)')].find(button=>button.getClientRects().length)?.focus({preventScroll:true});
  }
  menu.addEventListener('keydown',event=>{
    clearTimeout(timer);
    const active=document.activeElement,list=active.closest('.context-copy-row');
    if(event.key==='ArrowRight'&&active.matches('.context-submenu')){
      event.preventDefault();openGroup(active.parentElement,true);return;
    }
    if(event.key==='ArrowLeft'&&list){event.preventDefault();closeGroup(true);return;}
    if(event.key==='Tab'){hide();editor.focus();return;}
    const keys=['ArrowDown','ArrowUp','ArrowRight','ArrowLeft','Home','End'];
    if(!keys.includes(event.key))return;
    event.preventDefault();
    if(!list)closeGroup();
    const items=[...(list||menu).querySelectorAll('button:not([disabled],[hidden],[data-back])')]
      .filter(item=>item.closest('.context-copy-row')===list&&item.getClientRects().length);
    const index=items.indexOf(active),step=['ArrowDown','ArrowRight'].includes(event.key)?1:-1;
    const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+items.length+step)%items.length;
    items[next]?.focus();
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||menu.hidden)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(current)closeGroup(true);
    else{hide();editor.focus();}
  },true);
  window.addEventListener('blur',hide);
  return {hide,show};
}
