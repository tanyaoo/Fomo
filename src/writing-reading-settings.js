import {captureWritingPosition,restoreWritingPosition} from './writing-navigation.js';
import display from '../desktop/writing-display-values.cjs';

export function installReadingSettings(fontZoom){
  const panel=document.querySelector('.writing-window-tools>div');if(!panel)return;
  const bridge=window.memoNote||window.memoCompose,normalize=display.normalizeWritingDisplay;
  let legacy=null;
  try{const value=JSON.parse(localStorage.getItem('fomo-reading-settings')||'null');if(value&&typeof value==='object')legacy=value;}catch{}
  let settings=normalize(legacy),revision=0,remoteRefresh=null,writeTail=Promise.resolve(),pendingWrites=0,pendingPatch={},timer=null,lastApplied=null;
  const families={default:'var(--fl-font-memo)',harmony:'"Fomo HarmonyOS Sans","HarmonyOS Sans SC","Microsoft YaHei",sans-serif','source-han':'"Fomo Source Han Sans","Source Han Sans CN","Noto Sans CJK SC","Microsoft YaHei",sans-serif',system:'"Segoe UI","Microsoft YaHei",sans-serif',serif:'"Songti SC","SimSun",serif'};
  function apply(){
    const body=document.body,scroller=document.querySelector('.note-window-content,#composeEditor'),root=scroller?.querySelector('#noteContent:not([hidden]),.ProseMirror')||scroller;
    const inheritedLine=Number(body.style.getPropertyValue('--memo-line-height'))||1.8;const signature=JSON.stringify([settings,inheritedLine,body.style.getPropertyValue('--memo-font-size')]);if(signature===lastApplied)return;lastApplied=signature;const widthChanged=body.style.getPropertyValue('--writing-column-width')!==settings.width+'px';const position=scroller&&body.classList.contains('long-writing')?captureWritingPosition(scroller,root):null;
    body.style.setProperty('--writing-column-width',settings.width+'px');
    body.style.setProperty('--writing-base-line-height',inheritedLine===1.75?1.8:inheritedLine);
    body.style.setProperty('--writing-line-height',settings.line??(inheritedLine===1.75?1.8:inheritedLine));
    body.style.setProperty('--writing-letter-spacing',settings.letter+'px');
    body.style.setProperty('--writing-paragraph-gap',settings.paragraph+'em');
    body.style.setProperty('--writing-font-family',families[settings.family]||'var(--memo-font-family,var(--fl-font-memo))');
    body.style.setProperty('--writing-font-color-light',settings.light||'var(--memo-font-color,var(--writing-ink))');
    body.style.setProperty('--writing-font-color-dark',settings.dark||'var(--memo-font-color,var(--writing-ink))');
    if(settings.font===null)fontZoom.resetWriting();else fontZoom.setSize(settings.font);
    if(widthChanged)document.dispatchEvent(new Event('writing-column-width-changed'));
    if(position)restoreWritingPosition(scroller,root,position);
  }
  const mirror=()=>{try{localStorage.setItem('fomo-reading-settings',JSON.stringify(settings));}catch{}};
  const errorMessage=()=>{const note=document.querySelector('.writing-reading-settings [data-status]');if(note)note.textContent='排版设置未保存，请重试';};
  function send(){
    clearTimeout(timer);timer=null;const patch=pendingPatch;pendingPatch={};if(!Object.keys(patch).length||!bridge?.updateWritingDisplay)return;
    const version=revision;pendingWrites++;
    writeTail=writeTail.then(()=>bridge.updateWritingDisplay(patch)).then(value=>{if(version===revision){settings=normalize(value);mirror();apply();remoteRefresh?.();}}).catch(()=>{pendingPatch={...patch,...pendingPatch};errorMessage();}).finally(()=>pendingWrites--);
  }
  function persist(patch){
    settings=normalize({...settings,...patch});revision++;mirror();apply();pendingPatch={...pendingPatch,...patch};
    clearTimeout(timer);timer=setTimeout(send,120);
  }
  apply();
  if(bridge?.writingDisplay){
    const version=revision;bridge.writingDisplay(legacy).then(value=>{if(value&&version===revision){settings=normalize(value);mirror();apply();remoteRefresh?.();}}).catch(errorMessage);
    bridge.onWritingDisplayChanged?.(value=>{if(pendingWrites||Object.keys(pendingPatch).length)return;settings=normalize(value);mirror();apply();remoteRefresh?.();});
  }
  window.addEventListener('pagehide',send);
  document.addEventListener('writing-preferences-applied',apply);
  document.addEventListener('writing-font-size-change',event=>persist({font:event.detail.reset?null:event.detail.size}));
  const button=document.createElement('button');button.type='button';button.textContent='文稿排版设置';button.dataset.writingAction='readingSettings';
  const group=document.createElement('div');group.className='writing-menu-group';group.append(button);panel.prepend(group);
  button.onclick=()=>{
    panel.parentElement.open=false;
    const dialog=document.createElement('dialog');dialog.className='writing-link-dialog writing-reading-settings';dialog.setAttribute('aria-label','阅读设置');
    dialog.innerHTML='<form method="dialog"><strong>文稿排版设置</strong><p>即时生效，仅影响文稿显示，不改正文。</p><div data-fields></div><p data-contrast role="status"></p><p data-status role="status"></p><div><button type="button" data-reset>恢复默认</button><button value="done">完成</button></div></form>';
    const fields=dialog.querySelector('[data-fields]'),fontValue=()=>parseFloat(getComputedStyle(document.querySelector('#noteEditor,#composeEditor')).fontSize)||14,bodyLine=()=>parseFloat(document.body.style.getPropertyValue('--writing-line-height'))||1.8;
    const luminance=hex=>[0,2,4].map(i=>parseInt(hex.slice(1+i,3+i),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
    const warnContrast=()=>{
      const low=[['light','#fcfbf7','浅色'],['dark','#1c1e1d','深色']].filter(([key,bg])=>settings[key]&&((Math.max(luminance(settings[key]),luminance(bg))+.05)/(Math.min(luminance(settings[key]),luminance(bg))+.05)<4.5)).map(row=>row[2]);
      fields.parentElement.querySelector('[data-contrast]').textContent=low.length?low.join('、')+'正文颜色对比度偏低，可能影响阅读。':'';
    };
    const refresh=()=>{
      warnContrast();
      for(const input of dialog.querySelectorAll('input[type=range]')){input.value=settings[input.name]??(input.name==="line"?Number(bodyLine()):fontValue());input.nextElementSibling.textContent=input.value;}
      const family=fields.querySelector('select[name=family]');family.value=settings.family;
      for(const k of ['light','dark']){const input=fields.querySelector('[name='+k+']');const inherit=fields.querySelector('[data-inherit='+k+']');input.value=settings[k]||(k==='light'?'#353535':'#d9d9d9');inherit.checked=!settings[k];input.disabled=inherit.checked;}
    };
    const familyRow=document.createElement('label');familyRow.textContent='正文字体';const family=document.createElement('select');family.name='family';
    for(const [v,label] of [['inherit','跟随笔记'],['default','默认'],['harmony','鸿蒙字体'],['source-han','思源黑体'],['system','跟随系统'],['serif','衬线']]){const option=document.createElement('option');option.value=v;option.textContent=label;family.append(option);}
    family.onchange=()=>persist({family:family.value});familyRow.append(family);fields.append(familyRow);
    for(const [name,label,min,max,step] of [['font','字号',13,32,1],['width','正文宽度',540,960,1],['line','行距',1.4,2.2,.05],['letter','字间距 (px)',0,1.5,.1],['paragraph','段距 (em)',.4,1.5,.05]]){
      const row=document.createElement('label');row.textContent=label;
      const input=document.createElement('input'),output=document.createElement('output');input.name=name;input.type='range';input.min=min;input.max=max;input.step=step;input.setAttribute('aria-label',label);
      input.oninput=()=>{output.textContent=input.value;persist({[name]:Number(input.value)});};row.append(input,output);fields.append(row);
    }
    for(const [name,label] of [['light','浅色正文颜色'],['dark','深色正文颜色']]){
      const row=document.createElement('div');row.className='writing-color-field';const text=document.createElement('label');text.textContent=label;
      const input=document.createElement('input');input.type='color';input.name=name;input.setAttribute('aria-label',label);
      const inherit=document.createElement('input');inherit.type='checkbox';inherit.dataset.inherit=name;const reset=document.createElement('label');reset.append(inherit,document.createTextNode('跟随笔记'));
      inherit.onchange=()=>{persist({[name]:inherit.checked?'':input.value});refresh();};
      input.oninput=()=>{persist({[name]:input.value});warnContrast();};text.append(input);row.append(text,reset);fields.append(row);
    }
    dialog.querySelector('[data-reset]').onclick=()=>{persist({...display.defaults});refresh();};
    dialog.addEventListener('keydown',event=>event.stopPropagation());dialog.onclose=()=>{send();remoteRefresh=null;dialog.remove();button.closest('details')?.querySelector('summary')?.focus();};
    document.body.append(dialog);remoteRefresh=refresh;refresh();dialog.showModal();
  };
}
