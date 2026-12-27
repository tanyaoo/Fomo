import {captureWritingPosition,restoreWritingPosition} from './writing-navigation.js';

export function installReadingSettings(fontZoom){
  const panel=document.querySelector('.writing-window-tools>div');if(!panel)return;
  let settings={};
  try{const value=JSON.parse(localStorage.getItem('fomo-reading-settings')||'{}');if(value&&typeof value==='object')settings=value;}catch{}
  const valid=(value,min,max,fallback)=>Number.isFinite(value)&&value>=min&&value<=max?value:fallback;
  settings={font:valid(settings.font,13,32,null),width:valid(settings.width===708?680:settings.width,540,960,680),line:valid(settings.line,1.4,2.2,1.8)};
  const apply=()=>{
    const scroller=document.querySelector('.note-window-content,#composeEditor');
    const root=scroller?.querySelector('#noteContent:not([hidden]),.ProseMirror')||scroller;
    const position=scroller?captureWritingPosition(scroller,root):null;
    document.body.style.setProperty('--writing-column-width',settings.width+'px');
    document.body.style.setProperty('--writing-line-height',settings.line);
    document.dispatchEvent(new Event('writing-column-width-changed'));
    if(settings.font!==null)fontZoom.setSize(settings.font);
    if(position)restoreWritingPosition(scroller,root,position);
  };
  const persist=()=>{try{localStorage.setItem('fomo-reading-settings',JSON.stringify(settings));}catch{}};
  apply();
  document.addEventListener('writing-preferences-applied',apply);
  document.addEventListener('writing-font-size-change',event=>{settings.font=event.detail.reset?null:event.detail.size;persist();});
  const button=document.createElement('button');button.type='button';button.textContent='阅读设置';button.dataset.writingAction='readingSettings';
  const group=document.createElement('div');group.className='writing-menu-group';group.append(button);panel.prepend(group);
  button.onclick=()=>{
    panel.parentElement.open=false;
    const dialog=document.createElement('dialog');dialog.className='writing-link-dialog writing-reading-settings';dialog.setAttribute('aria-label','阅读设置');
    dialog.innerHTML='<form method="dialog"><strong>阅读设置</strong><p>调整即时生效。</p><div data-fields></div><div><button type="button" data-reset>恢复默认</button><button value="done">完成</button></div></form>';
    const refresh=()=>{for(const input of dialog.querySelectorAll('input')){input.value=settings[input.name]??parseFloat(getComputedStyle(document.querySelector('#noteEditor,#composeEditor')).fontSize);input.nextElementSibling.textContent=input.value;}};
    for(const [name,label,min,max,step] of [['font','字号',13,32,1],['width','正文宽度',540,960,1],['line','行距',1.4,2.2,.05]]){
      const row=document.createElement('label');row.textContent=label;
      const input=document.createElement('input'),output=document.createElement('output');input.name=name;input.type='range';input.min=min;input.max=max;input.step=step;
      input.oninput=()=>{settings[name]=Number(input.value);output.textContent=input.value;apply();persist();};row.append(input,output);dialog.querySelector('[data-fields]').append(row);
    }
    dialog.querySelector('[data-reset]').onclick=()=>{settings={font:null,width:680,line:1.8};fontZoom.reset();apply();persist();refresh();};
    dialog.addEventListener('keydown',event=>event.stopPropagation());dialog.onclose=()=>{dialog.remove();button.closest('details')?.querySelector('summary')?.focus();};
    document.body.append(dialog);refresh();dialog.showModal();
  };
}
