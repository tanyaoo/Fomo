import {editWritingField} from './writing-structures.js';
export function createCodeTools(element,editor,{menu,enabled}){
 const dialog=document.createElement('dialog');dialog.className='writing-link-dialog writing-language-dialog';dialog.setAttribute('aria-label','代码语言');dialog.innerHTML='<form><label>代码语言<input name="language" maxlength="40" list="writingLanguages" placeholder="例如 javascript；留空为纯文本"></label><datalist id="writingLanguages"><option value="javascript"><option value="typescript"><option value="python"><option value="json"><option value="bash"><option value="css"><option value="html"><option value="sql"><option value="markdown"></datalist><p role="status"></p><div><button type="button" data-cancel>取消</button><button type="submit" class="primary-button">确定</button></div></form>';document.body.append(dialog);
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 const cancel=()=>{dialog.close();editor.focus();};dialog.querySelector('[data-cancel]').onclick=cancel;dialog.oncancel=e=>{e.preventDefault();cancel();};
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();if(!editor.setCodeLanguage(dialog.querySelector('input').value.trim())){dialog.querySelector('[role=status]').textContent='请选择代码块，语言仅允许字母、数字及 _ + -';return;}dialog.close();};
 const actions=[['codeLanguage','设置代码语言','type',()=>{const code=editor.codeBlock();if(!code)return;dialog.querySelector('input').value=code.language;dialog.querySelector('[role=status]').textContent='';dialog.showModal();dialog.querySelector('input').focus();}],['copyCode','复制代码','copy',async()=>{const code=editor.codeBlock();if(!code)return;try{await (window.memoCompose||window.memoNote).copyText(code.text);element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'代码已复制'}));}catch(error){element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'复制失败：'+error.message}));}}]];
 const buttons=[];for(const [action,label,icon,run]of actions){const b=document.createElement('button');b.type='button';b.dataset.writingAction=action;b.title=label;b.setAttribute('aria-label',label);b.innerHTML=window.memoIcons[icon];b.onclick=e=>{e.stopPropagation();menu.hidden=true;if(enabled())run();};menu.insertBefore(b,menu.querySelector('[data-format=clear]'));buttons.push(b);}
 const toolbar=document.createElement('div');toolbar.className='writing-code-toolbar';toolbar.hidden=true;toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','代码块工具');document.body.append(toolbar);
 let target,timer;
 const hide=()=>{toolbar.hidden=true;target=null;};
 const show=pre=>{
  clearTimeout(timer);
  if(!enabled()||!document.body.classList.contains('long-writing'))return hide();
  target=pre;toolbar.hidden=false;
  const language=pre.dataset.language||'text';
  toolbar.querySelector('.writing-code-language').textContent=language==='text'?'纯文本':language;
  const rect=pre.getBoundingClientRect(),size=toolbar.getBoundingClientRect();
  toolbar.style.left=Math.max(8,Math.min(innerWidth-size.width-8,rect.right-size.width-8))+'px';
  toolbar.style.top=Math.max(50,rect.top+5)+'px';
 };
 for(const [action,label,icon,run] of actions){
  const button=document.createElement('button');button.type='button';button.title=label;button.setAttribute('aria-label',label);button.innerHTML=window.memoIcons[icon]||label;
  if(action==='codeLanguage'){
    const label=document.createElement('span');label.className='writing-code-language';button.append(label);
  }
  button.onmousedown=event=>event.preventDefault();
  button.onclick=()=>{if(!target||!enabled()||!editor.focusCodeBlock(target))return;
   if(action==='codeLanguage'){
    editWritingField(target,{label:'代码语言',value:editor.codeBlock()?.language,multiline:false,maxLength:40,suggestions:['text','javascript','typescript','python','json','bash','css','html','sql','markdown','rust','go','java','c','cpp','yaml'],
      apply:value=>{if(!editor.setCodeLanguage(value))throw Error('语言仅允许字母、数字及 _ + -');return true;},
      onClose:()=>editor.focus()});
   }else run();};
  toolbar.append(button);
 }
 element.addEventListener('pointerover',event=>{const pre=event.target.closest('pre');if(pre&&element.contains(pre))show(pre);});
 element.addEventListener('pointerout',event=>{if(event.relatedTarget&&toolbar.contains(event.relatedTarget))return;clearTimeout(timer);timer=setTimeout(hide,180);});
 toolbar.addEventListener('pointerenter',()=>clearTimeout(timer));
 toolbar.addEventListener('pointerleave',()=>{timer=setTimeout(hide,180);});
 const showSelection=()=>{const selection=getSelection(),node=selection?.anchorNode,pre=(node?.nodeType===1?node:node?.parentElement)?.closest('pre');if(pre&&element.contains(pre))show(pre);else if(!toolbar.contains(document.activeElement))hide();};
 element.addEventListener('focusin',showSelection);
 element.addEventListener('writing-selection-change',()=>requestAnimationFrame(showSelection));
 toolbar.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();hide();editor.focus();}});
 element.addEventListener('scroll',hide);element.closest('.note-window-content')?.addEventListener('scroll',hide);window.addEventListener('resize',hide);
 element.addEventListener('writing-document-change',hide);
 new MutationObserver(()=>{if(!document.body.classList.contains('long-writing')||!enabled())hide();}).observe(document.body,{attributes:true,attributeFilter:['class']});

 new MutationObserver(()=>{if(!menu.hidden)for(const b of buttons)b.disabled=!editor.codeBlock();}).observe(menu,{attributes:true,attributeFilter:['hidden']});
}
