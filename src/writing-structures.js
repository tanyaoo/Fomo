import katex from 'katex';
import {load,JSON_SCHEMA} from 'js-yaml';
import {bindImageRatio} from './writing-images.js';

export const kinds={caption:'图片说明',footnote:'脚注',linkref:'链接引用',math:'公式块',inlineMath:'行内公式',yaml:'YAML Front Matter',toc:'内容目录'};

export const blockSpec={
  group:'block',atom:true,attrs:{kind:{},body:{default:''}},
  parseDOM:[{tag:'div[data-writing-block]',getAttrs:dom=>{
    const kind=dom.dataset.writingBlock;
    return ['math','yaml','toc'].includes(kind)?{kind,body:dom.textContent}:false;
  }}],
  toDOM:node=>['div',{'data-writing-block':node.attrs.kind},node.attrs.body]
};

export const footnoteSpec={
  inline:true,group:'inline',atom:true,marks:'',attrs:{label:{},body:{}},
  parseDOM:[{tag:'span[data-writing-footnote]',getAttrs:dom=>({label:dom.dataset.writingFootnote,body:dom.dataset.body||''})}],
  toDOM:node=>['span',{'data-writing-footnote':node.attrs.label,'data-body':node.attrs.body},'['+node.attrs.label+']']
};

export const inlineMathSpec={
  inline:true,group:'inline',atom:true,selectable:true,marks:'',attrs:{body:{}},
  parseDOM:[{tag:'span[data-writing-inline-math]',getAttrs:dom=>dom.textContent.length<=30000?{body:dom.textContent}:false}],
  toDOM:node=>['span',{'data-writing-inline-math':'true'},node.attrs.body],
  leafText:node=>node.attrs.body
};

export function validateStructure(kind,body){
  if(kind==='math'||kind==='inlineMath'){
    if(/^\s*\$\$\s*$/m.test(body))throw Error('请输入公式内容，外围无需添加 $$');
    formula(body,kind!=='inlineMath');
  }
  if(kind==='yaml'){
    if(/^\s*(?:---|\.\.\.)\s*$/m.test(body))throw Error('请输入 YAML 内容，外围分隔线由编辑器添加');
    const value=load(body,{schema:JSON_SCHEMA});
    if(value!==undefined&&value!==null&&(Array.isArray(value)||typeof value!=='object'))throw Error('请输入键值对形式的 YAML');
  }
}

function formula(body,displayMode=true){
  return katex.renderToString(body,{displayMode,output:'mathml',trust:false,maxExpand:300,maxSize:20});
}

export function paintInlineMath(dom,body){
  dom.replaceChildren();dom.classList.add('writing-inline-math');dom.title=body;
  try{dom.innerHTML=formula(body,false);}catch{dom.textContent=body;}
}
export function paintBlock(dom,kind,body,headings=[],edit){
  dom.replaceChildren();
  dom.className='writing-structure writing-structure-'+kind;
  if(kind==='math'){
    const preview=document.createElement('div');
    try{preview.innerHTML=formula(body);}catch{preview.textContent=body;preview.title='公式语法无法渲染';}
    dom.append(preview);
  }else if(kind==='yaml'){
    const details=document.createElement('details'),title=document.createElement('summary'),value=document.createElement('div');
    title.textContent=kinds.yaml;value.textContent=body;details.append(title,value);dom.append(details);
  }else{
    const title=document.createElement('strong'),list=document.createElement('nav');
    title.textContent=kinds.toc;list.setAttribute('aria-label',kinds.toc);
    for(const heading of headings){
      const link=document.createElement('button');
      link.type='button';link.textContent=heading.text||'未命名标题';
      link.style.paddingInlineStart=((heading.level-1)*12)+'px';link.onclick=heading.go;list.append(link);
    }
    if(!headings.length)list.textContent='添加标题后将在此显示';
    dom.append(title,list);
  }
  if(edit){
    const button=document.createElement('button');button.type='button';button.className='writing-structure-edit';
    button.textContent='编辑';button.setAttribute('aria-label','编辑'+kinds[kind]);button.onclick=edit;dom.append(button);
  }
}

export function renderReadingStructures(root){
 for(const paragraph of root.querySelectorAll('p')){
  const pictures=[...paragraph.children].filter(node=>node.matches('img[data-image-index]'));
  if(!pictures.length||paragraph.textContent.trim()||pictures.length!==paragraph.children.length)continue;
  paragraph.classList.add('image-paragraph');if(pictures.length>1)paragraph.classList.add('writing-image-row');
  for(const image of pictures){
   const frame=document.createElement('span');frame.className='writing-image-frame writing-reading-image';const width=image.dataset.imageWidth;
   if(/^(?:[1-9][0-9]|100)$/.test(width||'')){frame.dataset.resized='true';frame.style.setProperty('--writing-image-width',width+'%');}
   image.before(frame);frame.append(image);bindImageRatio(frame,image);
   const caption=image.getAttribute('alt');if(caption){const label=document.createElement('span');label.className='writing-image-caption';label.textContent=caption;frame.append(label);}
  }
 }
 for(const image of root.querySelectorAll('img[data-image-index][alt]:not(.writing-image-frame img)')){
  const caption=image.getAttribute('alt');if(!caption)continue;const label=document.createElement('span');label.className='writing-image-caption';label.textContent=caption;image.after(label);
 }
  const headings=[...root.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h=>({
    text:h.textContent,level:Number(h.tagName[1]),go:()=>h.scrollIntoView({block:'start'})
  }));
  for(const dom of root.querySelectorAll('[data-writing-block]'))paintBlock(dom,dom.dataset.writingBlock,dom.textContent,headings);
  for(const dom of root.querySelectorAll('[data-writing-inline-math]'))paintInlineMath(dom,dom.textContent);
  for(const dom of root.querySelectorAll('[data-writing-footnote]')){
    const details=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('span');
    details.className='writing-footnote-reading';summary.textContent=dom.textContent;body.textContent=dom.dataset.body;
    details.append(summary,body);dom.replaceWith(details);
    let preview=false,timer;
    details.addEventListener('pointerenter',event=>{
      if(event.pointerType!=='mouse'||details.open)return;
      timer=setTimeout(()=>{preview=true;details.open=true;},180);
    });
    details.addEventListener('pointerleave',()=>{clearTimeout(timer);if(preview){preview=false;details.open=false;}});
    summary.addEventListener('click',event=>{clearTimeout(timer);if(preview){event.preventDefault();preview=false;}});
    details.addEventListener('keydown',event=>{if(event.key==='Escape'&&details.open){event.preventDefault();event.stopPropagation();preview=false;details.open=false;summary.focus({preventScroll:true});}},true);
    details.addEventListener('toggle',()=>{
      if(!details.open)return;
      body.style.left='0';body.style.right='auto';
      const rect=body.getBoundingClientRect();
      if(rect.right>innerWidth-12){body.style.left='auto';body.style.right='0';}
      if(body.getBoundingClientRect().left<12){body.style.left=(12-details.getBoundingClientRect().left)+'px';body.style.right='auto';}
    });
  }
}

export function structureDialog(kind,initial,apply,close){
  const dialog=document.createElement('dialog');
  dialog.className='writing-link-dialog writing-structure-dialog';
  dialog.setAttribute('aria-label',kinds[kind]);
  dialog.innerHTML='<form><label><span></span></label><p role="status"></p><div><button type="button">取消</button><button type="submit" class="primary-button">确定</button></div></form>';
  const label=dialog.querySelector('label'),field=document.createElement(kind==='linkref'?'input':'textarea');
  label.firstChild.textContent={caption:'图片说明',footnote:'脚注内容',linkref:'链接地址',math:'LaTeX 公式',inlineMath:'LaTeX 行内公式',yaml:'YAML 内容'}[kind];
  field.value=initial.body||'';field.maxLength=30000;label.append(field);
  if(kind==='math'||kind==='inlineMath'){
    field.placeholder='例如 x^2 + y^2 = z^2';
    const preview=document.createElement('div');preview.className='writing-inline-preview';preview.setAttribute('aria-label','公式预览');label.after(preview);
    field.oninput=()=>{try{validateStructure(kind,field.value);if(kind==='inlineMath')paintInlineMath(preview,field.value);else paintBlock(preview,'math',field.value);preview.classList.add('writing-inline-preview');dialog.querySelector('[role=status]').textContent='';}catch(error){preview.textContent='';dialog.querySelector('[role=status]').textContent=error.message;}};
    field.oninput();
  }
  let linkText;
  if(kind==='linkref'){
    const name=document.createElement('label');name.textContent='显示文字';linkText=document.createElement('input');
    linkText.value=initial.text||'';linkText.maxLength=2000;name.append(linkText);label.before(name);
  }
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();close();};
  dialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    try{
      const body=field.value.trim();
      if(!body&&!['yaml','caption'].includes(kind))throw Error('请输入内容');
      validateStructure(kind,body);
      if(!apply(body,linkText?.value.trim()))throw Error('无法应用到当前位置，或已达到笔记大小限制');
      dialog.close();
    }catch(error){dialog.querySelector('[role=status]').textContent=error.message;}
  };
  document.body.append(dialog);dialog.showModal();(linkText||field).focus();
}


let closeInlineEditor;
export function editWritingField(anchor,{label,value,multiline=true,maxLength=30000,apply,remove,onClose,suggestions=[],preview,anchorRect}){
  if(!anchor?.isConnected)return false;
  closeInlineEditor?.(false);
  const form=document.createElement('form');
  form.className='writing-inline-field';
  form.setAttribute('aria-label',label);
  form.innerHTML='<label><span></span></label><small role="status"></small><div><button type="button">取消</button><button type="submit">应用</button></div>';
  const field=document.createElement(multiline?'textarea':'input');
  field.value=value||'';field.maxLength=maxLength;
  form.querySelector('label span').textContent=label;
  form.querySelector('label').append(field);
  if(suggestions.length){
    const choices=document.createElement('datalist');choices.id='writingInlineChoices';
    for(const value of suggestions){const option=document.createElement('option');option.value=value;choices.append(option);}
    field.setAttribute('list',choices.id);form.append(choices);
  }
  const feedback=form.querySelector('[role=status]');
  if(preview){
    const output=document.createElement('div');output.className='writing-inline-preview';output.setAttribute('aria-label','公式预览');form.querySelector('div').before(output);
    const render=()=>{if(!form.isConnected)return;try{preview(output,field.value);feedback.textContent='';}catch(error){output.textContent='';feedback.textContent=error.message;}place();};
    field.oninput=render;
    requestAnimationFrame(render);
  }
  document.body.append(form);
  const editor=anchor.closest('#noteEditor,#composeEditor');
  const observer=new MutationObserver(()=>{
    if(!anchor.isConnected||anchor.closest('[hidden]')||editor?.getAttribute('contenteditable')==='false')close(false);
  });
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','contenteditable']});
  const scroller=anchor.closest('.note-window-content,#composeEditor');
  const place=()=>{
    if(!anchor.isConnected){close(false);return;}
    let rect=anchor.getBoundingClientRect();try{rect=anchorRect?.()||rect;}catch{}
    const {width,height}=form.getBoundingClientRect();
    form.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+'px';
    const below=Math.min(rect.bottom,innerHeight)+6;
    form.style.top=Math.max(48,below+height<innerHeight-8?below:Math.min(rect.top-height-6,innerHeight-height-8))+'px';
  };
  const close=(focus=true)=>{
    if(closeInlineEditor!==close)return;
    closeInlineEditor=null;observer.disconnect();
    window.removeEventListener('resize',place);
    scroller?.removeEventListener('scroll',place);
    window.removeEventListener('keydown',onKey,true);
    form.remove();
    if(focus)onClose?.();
  };
  const onKey=event=>{
    if(!form.contains(event.target)||event.isComposing||event.keyCode===229)return;
    event.stopImmediatePropagation();
    if(event.key==='Tab'){
      const controls=[...form.querySelectorAll('input,textarea,button')].filter(control=>!control.disabled);
      const first=controls[0],last=controls.at(-1);
      if(event.shiftKey&&event.target===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&event.target===last){event.preventDefault();first.focus();}
    }
    if(event.key==='Escape'){event.preventDefault();close();}
    if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();form.requestSubmit();}
  };
  closeInlineEditor=close;
  window.addEventListener('resize',place);
  scroller?.addEventListener('scroll',place,{passive:true});
  window.addEventListener('keydown',onKey,true);
  form.querySelector('button').onclick=()=>close();
  if(remove){
    const button=document.createElement('button');button.type='button';button.className='writing-comment-delete';button.dataset.removeComment='true';button.textContent='删除批注';
    form.querySelector('div:last-child').prepend(button);
    button.onclick=()=>{try{if(!remove())throw Error('无法删除当前批注，请重新选择');close();}catch(error){feedback.textContent=error.message;place();}};
  }
  form.onsubmit=event=>{
    event.preventDefault();
    try{
      if(!apply(field.value.trim()))throw Error('无法应用修改，请重新打开编辑');
      close();
    }catch(error){form.querySelector('[role=status]').textContent=error.message;place();}
  };
  place();
  field.focus({preventScroll:true});
  return true;
}
