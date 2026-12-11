export function createSearchBar(element,editor,{menu,enabled,toolPanel}){
 const bar=document.createElement('section');bar.className='writing-search-bar';bar.hidden=true;bar.setAttribute('role','search');bar.setAttribute('aria-label','当前文章查找与替换');
 bar.innerHTML='<div><input name="query" aria-label="查找内容" maxlength="2000" placeholder="在当前文章中查找"><span data-count role="status" aria-live="polite"></span><button type="button" data-prev aria-label="上一处" title="上一处（Shift+Enter）"></button><button type="button" data-next aria-label="下一处" title="下一处（Enter）"></button><button type="button" data-close aria-label="关闭查找" title="关闭（Esc）"></button></div><div data-replace hidden><input name="replacement" aria-label="替换为" placeholder="替换为"><button type="button" data-one>替换</button><button type="button" data-all>全部替换</button></div><label><input type="checkbox" name="caseSensitive">区分大小写</label><span data-result role="status"></span>';
 document.body.append(bar);let timer,originalSelection;
 const query=bar.querySelector('[name=query]'),replacement=bar.querySelector('[name=replacement]'),sensitive=bar.querySelector('[name=caseSensitive]');
 bar.querySelector('[data-prev]').innerHTML=window.memoIcons.down;bar.querySelector('[data-prev]').className='writing-up';bar.querySelector('[data-next]').innerHTML=window.memoIcons.down;bar.querySelector('[data-close]').innerHTML=window.memoIcons.close;
 const refresh=()=>{if(bar.hidden)return;const found=editor.searchState();bar.querySelector('[data-count]').textContent=(found.active<0?0:found.active+1)+' / '+found.count+(found.truncated?'+':'');for(const b of bar.querySelectorAll('[data-prev],[data-next],[data-one],[data-all]'))b.disabled=!found.count;};
 const apply=()=>{clearTimeout(timer);editor.setSearch(query.value,sensitive.checked);bar.querySelector('[data-result]').textContent='';refresh();};
 const close=()=>{clearTimeout(timer);const found=editor.searchState();bar.hidden=true;editor.setSearch('');if(!found.count)editor.restoreSelection(originalSelection);editor.focus();};
 const open=(replace=false)=>{if(!enabled())return;menu.hidden=true;if(bar.hidden){originalSelection=editor.getSelection();const text=editor.selectedText();if(text&&!/[\n\ufffc]/.test(text)&&text.length<=2000)query.value=text;}bar.hidden=false;bar.querySelector('[data-replace]').hidden=!replace;apply();query.focus();query.select();};
 query.oninput=()=>{clearTimeout(timer);timer=setTimeout(apply,80);};sensitive.onchange=apply;
 bar.querySelector('[data-close]').onclick=close;bar.querySelector('[data-prev]').onclick=()=>{editor.nextSearch(-1);refresh();};bar.querySelector('[data-next]').onclick=()=>{editor.nextSearch(1);refresh();};
 for(const [selector,all]of [['[data-one]',false],['[data-all]',true]])bar.querySelector(selector).onclick=()=>{if(!enabled())return;if(editor.searchState().query!==query.value)apply();const count=editor.replaceSearch(replacement.value,all);bar.querySelector('[data-result]').textContent=count===false?'替换未完成，原文已保留':'已替换 '+count+' 处';refresh();};
 bar.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();clearTimeout(timer);if(editor.searchState().query!==query.value)apply();editor.nextSearch(e.shiftKey?-1:1);refresh();}};
 element.addEventListener('writing-search-change',refresh);
 document.addEventListener('keydown',e=>{if(!enabled()||e.isComposing||e.keyCode===229||document.querySelector('dialog[open]'))return;if(e.key==='Escape'&&!bar.hidden&&menu.hidden){e.preventDefault();e.stopImmediatePropagation();close();return;}if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey)return;const key=e.key.toLowerCase();if(key==='f'||key==='h'){e.preventDefault();e.stopPropagation();open(key==='h');}},true);
 for(const [action,label,replace] of [['find','查找（Ctrl+F）',false],['replace','替换（Ctrl+H）',true]]){
  const button=document.createElement('button');button.type='button';button.dataset.writingAction=action;button.textContent=label;
  button.onclick=()=>{toolPanel.parentElement.open=false;open(replace);};
  toolPanel.append(button);
 }
 return {open,close};
}

export function createOutline(element,editor,{enabled}){
 const mode=document.querySelector('#writingMode,#noteWritingMode');if(!mode)return;
 const toggle=document.createElement('button');toggle.type='button';toggle.className='writing-outline-toggle';toggle.title='文章大纲';toggle.setAttribute('aria-label','文章大纲');toggle.setAttribute('aria-expanded','false');toggle.innerHTML=window.memoIcons.list;mode.before(toggle);
 const panel=document.createElement('aside');panel.className='writing-outline';panel.hidden=true;panel.setAttribute('aria-label','文章大纲');panel.innerHTML='<div><strong>文章大纲</strong><button type="button" aria-label="关闭大纲"></button></div><nav aria-label="章节"></nav><p>添加标题后，会在这里显示章节。</p>';panel.querySelector('button').innerHTML=window.memoIcons.close;document.body.append(panel);
 const nav=panel.querySelector('nav'),scroller=element.closest('.note-window-content')||element;let headings=[],signature='',timer,frame;
 const mark=()=>{if(panel.hidden)return;const position=editor.visiblePosition();let active=-1;headings.forEach((heading,i)=>{if(heading.pos<=position)active=i;});for(const [i,b]of [...nav.children].entries()){if(i===active)b.setAttribute('aria-current','location');else b.removeAttribute('aria-current');}};
 const refresh=()=>{if(panel.hidden)return;headings=editor.headings();const next=JSON.stringify(headings);if(next!==signature){signature=next;const selected=[...nav.children].indexOf(document.activeElement);nav.replaceChildren();for(const heading of headings){const b=document.createElement('button');b.type='button';b.textContent=heading.text||'未命名标题';b.style.paddingInlineStart=(10+(heading.level-1)*12)+'px';b.dataset.position=String(heading.pos);b.onclick=()=>{if(innerWidth<1200)close();editor.goToHeading(heading.pos);mark();};nav.append(b);}if(selected>=0)nav.children[Math.min(selected,headings.length-1)]?.focus();}panel.querySelector('p').hidden=headings.length>0;mark();};
 const close=()=>{document.body.classList.remove('writing-outline-open');panel.hidden=true;toggle.setAttribute('aria-expanded','false');panel.removeAttribute('aria-modal');panel.setAttribute('role','complementary');toggle.focus();};
 const syncMode=()=>{toggle.hidden=!document.body.classList.contains('long-writing');if(toggle.hidden){panel.hidden=true;if(document.body.classList.contains('writing-outline-open'))document.body.classList.remove('writing-outline-open');}if(panel.hidden)toggle.setAttribute('aria-expanded','false');};
 toggle.onclick=()=>{if(!enabled())return;if(!panel.hidden){close();return;}panel.hidden=false;document.body.classList.add('writing-outline-open');toggle.setAttribute('aria-expanded','true');refresh();syncPanel();};panel.querySelector('button').onclick=close;
 nav.onkeydown=e=>{const buttons=[...nav.children],index=buttons.indexOf(document.activeElement);let next;if(e.key==='ArrowDown')next=Math.min(index+1,buttons.length-1);if(e.key==='ArrowUp')next=Math.max(index-1,0);if(e.key==='Home')next=0;if(e.key==='End')next=buttons.length-1;if(next!==undefined){e.preventDefault();buttons[next]?.focus();}};
 const syncPanel=()=>{
   if(panel.hidden)return;
   const modal=innerWidth<1200;
   panel.setAttribute('role',modal?'dialog':'complementary');
   if(modal)panel.setAttribute('aria-modal','true');else panel.removeAttribute('aria-modal');
   if(modal&&!panel.contains(document.activeElement))panel.querySelector('button').focus();
 };
 window.addEventListener('resize',syncPanel);
 document.addEventListener('pointerdown',event=>{if(innerWidth<1200&&!panel.hidden&&!panel.contains(event.target)&&!toggle.contains(event.target))close();});
 panel.addEventListener('keydown',e=>{
   if(e.key==='Tab'&&innerWidth<1200){const buttons=[...panel.querySelectorAll('button')],first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
 element.addEventListener('writing-document-change',()=>{clearTimeout(timer);if(!panel.hidden)timer=setTimeout(refresh,120);});
 scroller.addEventListener('scroll',()=>{if(panel.hidden||frame)return;frame=requestAnimationFrame(()=>{frame=null;mark();});},{passive:true});
 new MutationObserver(syncMode).observe(document.body,{attributes:true,attributeFilter:['class']});syncMode();
 return {toggle,close,refresh};
}
