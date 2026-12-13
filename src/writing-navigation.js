export function captureWritingPosition(scroller, root) {
  const top=scroller.getBoundingClientRect().top;
  const blocks=[...(root?.children||[])].filter(node=>node.getBoundingClientRect().height>0);
  const index=blocks.findIndex(node=>node.getBoundingClientRect().bottom>top+1);
  const block=blocks[index],rect=block?.getBoundingClientRect();
  return {block,index,offset:rect?(top-rect.top)/rect.height:0,scrollTop:scroller.scrollTop};
}

export function restoreWritingPosition(scroller, root, position) {
  const block=position.block?.parentElement===root?position.block:
    [...(root?.children||[])].filter(node=>node.getBoundingClientRect().height>0)[position.index];
  if(!block){scroller.scrollTop=position.scrollTop;return;}
  const rect=block.getBoundingClientRect();
  scroller.scrollTop+=rect.top-scroller.getBoundingClientRect().top+rect.height*position.offset;
}

export function createSearchBar(element,editor,{menu,enabled,toolPanel}){
 const bar=document.createElement('section');bar.className='writing-search-bar';bar.hidden=true;bar.setAttribute('role','search');bar.setAttribute('aria-label','当前文章查找与替换');
 bar.innerHTML='<div><input name="query" aria-label="查找内容" maxlength="2000" placeholder="在当前文章中查找"><span data-count role="status" aria-live="polite"></span><button type="button" data-prev aria-label="上一处" title="上一处（Shift+Enter）"></button><button type="button" data-next aria-label="下一处" title="下一处（Enter）"></button><button type="button" data-close aria-label="关闭查找" title="关闭（Esc）"></button></div><div data-replace hidden><input name="replacement" aria-label="替换为" placeholder="替换为"><button type="button" data-one>替换</button><button type="button" data-all>全部替换</button></div><label><input type="checkbox" name="caseSensitive">区分大小写</label><span data-result role="status"></span>';
 document.body.append(bar);let timer,originalSelection;
 const query=bar.querySelector('[name=query]'),replacement=bar.querySelector('[name=replacement]'),sensitive=bar.querySelector('[name=caseSensitive]');
 bar.querySelector('[data-prev]').innerHTML=window.memoIcons.down;bar.querySelector('[data-prev]').className='writing-up';bar.querySelector('[data-next]').innerHTML=window.memoIcons.down;bar.querySelector('[data-close]').innerHTML=window.memoIcons.close;
 const refresh=()=>{if(bar.hidden)return;const found=editor.searchState();bar.querySelector('[data-count]').textContent=(found.active<0?0:found.active+1)+' / '+found.count+(found.truncated?'+':'');for(const b of bar.querySelectorAll('[data-prev],[data-next],[data-one],[data-all]'))b.disabled=!found.count;};
 const apply=()=>{clearTimeout(timer);editor.setSearch(query.value,sensitive.checked);bar.querySelector('[data-result]').textContent='';refresh();};
 const close=()=>{clearTimeout(timer);const found=editor.searchState();bar.hidden=true;editor.setSearch('');if(!found.count)editor.restoreSelection(originalSelection);const scroll=element.closest('.note-window-content')||element,top=scroll.scrollTop;editor.focus();scroll.scrollTop=top;};
 const open=(replace=false)=>{if(!enabled())return;menu.hidden=true;if(bar.hidden){originalSelection=editor.getSelection();const text=editor.selectedText();if(text&&!/[\n\ufffc]/.test(text)&&text.length<=2000)query.value=text;}bar.hidden=false;bar.querySelector('[data-replace]').hidden=!replace;apply();query.focus();query.select();};
 query.oninput=()=>{clearTimeout(timer);timer=setTimeout(apply,80);};sensitive.onchange=apply;
 bar.querySelector('[data-close]').onclick=close;bar.querySelector('[data-prev]').onclick=()=>{editor.nextSearch(-1);refresh();};bar.querySelector('[data-next]').onclick=()=>{editor.nextSearch(1);refresh();};
 for(const [selector,all]of [['[data-one]',false],['[data-all]',true]])bar.querySelector(selector).onclick=()=>{if(!enabled())return;if(editor.searchState().query!==query.value)apply();const count=editor.replaceSearch(replacement.value,all);bar.querySelector('[data-result]').textContent=count===false?'替换未完成，原文已保留':'已替换 '+count+' 处';refresh();};
 bar.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();clearTimeout(timer);if(editor.searchState().query!==query.value)apply();editor.nextSearch(e.shiftKey?-1:1);refresh();}};
 element.addEventListener('writing-search-change',refresh);
 element.addEventListener('writing-document-change',()=>{if(!bar.hidden&&!enabled()){clearTimeout(timer);bar.hidden=true;editor.setSearch('');}});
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
 const toggle=document.createElement('button');toggle.type='button';toggle.className='writing-outline-toggle';toggle.title='文稿侧栏（大纲与文稿）';toggle.setAttribute('aria-label','文章大纲与文稿');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','writingOutline');toggle.innerHTML=window.memoIcons.list;mode.before(toggle);
 const panel=document.createElement('aside');panel.className='writing-outline';panel.id='writingOutline';panel.hidden=true;panel.setAttribute('aria-label','文章大纲');panel.innerHTML='<div><strong>文章大纲</strong><button type="button" aria-label="关闭大纲"></button></div><nav aria-label="章节"></nav><p>添加标题后，会在这里显示章节。</p>';panel.querySelector('button').innerHTML=window.memoIcons.close;document.body.append(panel);
 const nav=panel.querySelector('nav'),scroller=element.closest('.note-window-content')||element;let headings=[],signature='',timer,frame;
 const welcome=panel.querySelector('p');
 const library=document.createElement('section');
 library.className='writing-library';library.hidden=true;
 library.innerHTML='<input type="search" aria-label="搜索文稿" placeholder="搜索文稿"><div class="writing-library-filters" aria-label="筛选文稿"></div><div class="writing-library-rows"></div><small role="status"></small>';
 panel.append(library);
 const header=panel.firstElementChild,tabs=document.createElement('span');
 tabs.className='writing-sidebar-tabs';
 header.querySelector('strong').remove();
 header.append(tabs);
 const outlineTab=document.createElement('button'),libraryTab=document.createElement('button');
 for(const [button,label] of [[outlineTab,'大纲'],[libraryTab,'文稿']]){
   button.type='button';button.textContent=label;tabs.append(button);
 }
 const bridge=window.memoCompose||window.memoNote;
 const query=library.querySelector('input'),rows=library.querySelector('.writing-library-rows'),status=library.querySelector('small');
 let filter='recent',request=0,searchTimer;
 async function loadLibrary(){
   const revision=++request;
   status.textContent='正在读取…';rows.replaceChildren();
   try{
     const result=await bridge.writingLibrary(filter,query.value);
     if(revision!==request)return;
     for(const row of result.rows){
       const button=document.createElement('button');
       button.type='button';button.textContent=row.title;button.title=row.title;
       button.onclick=async()=>{
         try{if(!await bridge.openWriting(row.kind,row.id))throw Error('当前无法打开文稿');}
         catch(error){status.textContent=error.message;}
       };
       rows.append(button);
     }
     status.textContent=result.failed?'部分草稿无法读取，原文件已保留':result.rows.length?'':'没有匹配的文稿';
   }catch(error){if(revision===request)status.textContent=error.message;}
 }
 const filters=library.querySelector('.writing-library-filters');
 for(const [value,label] of [['recent','最近'],['drafts','草稿'],['favorites','收藏']]){
   const button=document.createElement('button');
   button.type='button';button.textContent=label;button.setAttribute('aria-pressed',String(value===filter));
   button.onclick=()=>{filter=value;for(const other of filters.children)other.setAttribute('aria-pressed',String(other===button));void loadLibrary();};
   filters.append(button);
 }
 query.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(loadLibrary,130);};
 const showTab=showLibrary=>{
   library.hidden=!showLibrary;nav.hidden=showLibrary;welcome.hidden=showLibrary||headings.length>0;
   outlineTab.setAttribute('aria-pressed',String(!showLibrary));libraryTab.setAttribute('aria-pressed',String(showLibrary));
   if(showLibrary)void loadLibrary();else refresh();
 };
 outlineTab.onclick=()=>showTab(false);libraryTab.onclick=()=>showTab(true);
 outlineTab.setAttribute('aria-pressed','true');libraryTab.setAttribute('aria-pressed','false');
 let current=-1, jump=null;
 const root=()=>scroller.querySelector('#noteContent:not([hidden])')||element.querySelector('.ProseMirror')||element;
 const position=()=>captureWritingPosition(scroller,root());
 const restore=anchor=>restoreWritingPosition(scroller,root(),anchor);
 let anchor=null;
 let width=scroller.clientWidth,height=scroller.clientHeight;
 const observer=new ResizeObserver(()=>{
   if(width===scroller.clientWidth&&height===scroller.clientHeight)return;
   width=scroller.clientWidth;height=scroller.clientHeight;
   if(anchor&&document.body.classList.contains('long-writing'))restore(anchor);
   anchor=position();
 });
 observer.observe(scroller);

 const mark=()=>{
   if(panel.hidden)return;
   if(jump&&Math.abs(jump.top-scroller.scrollTop)>2)jump=null;
   const active=jump?headings.findIndex(item=>item.pos===jump.pos):editor.visibleHeading(headings);
   if(current===active&&nav.querySelector('[aria-current]'))return;
   current=active;
   for(const [index,button] of [...nav.children].entries()){
     if(index===active)button.setAttribute('aria-current','location');
     else button.removeAttribute('aria-current');
   }
   if(!panel.contains(document.activeElement)){
     const button=nav.children[active],bounds=panel.getBoundingClientRect();
     if(button){const rect=button.getBoundingClientRect();if(rect.bottom>bounds.bottom)panel.scrollTop+=rect.bottom-bounds.bottom;else if(rect.top<bounds.top)panel.scrollTop+=rect.top-bounds.top;}
   }
 };
 const refresh=()=>{if(panel.hidden)return;headings=editor.headings();const next=JSON.stringify(headings);if(next!==signature){signature=next;current=-1;jump=null;const selected=[...nav.children].indexOf(document.activeElement);nav.replaceChildren();for(const heading of headings){const b=document.createElement('button');b.type='button';b.textContent=heading.text||'未命名标题';b.title=b.textContent;b.dataset.level=String(heading.level);b.style.paddingInlineStart=(10+(heading.level-1)*12)+'px';b.dataset.position=String(heading.pos);b.onclick=()=>{if(editor.goToHeading(heading.pos)){jump={pos:heading.pos,top:scroller.scrollTop};anchor=position();mark();}};nav.append(b);}if(selected>=0)nav.children[Math.min(selected,headings.length-1)]?.focus();}welcome.hidden=!library.hidden||headings.length>0;mark();};
 const close=()=>{const previous=position();document.body.classList.remove('writing-outline-open');panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.focus({preventScroll:true});restore(previous);anchor=position();};
 const syncMode=()=>{toggle.hidden=!document.body.classList.contains('long-writing');if(toggle.hidden){panel.hidden=true;if(document.body.classList.contains('writing-outline-open'))document.body.classList.remove('writing-outline-open');}if(panel.hidden)toggle.setAttribute('aria-expanded','false');};
 toggle.onclick=()=>{if(!enabled())return;if(!panel.hidden){close();return;}const previous=position();panel.hidden=false;document.body.classList.add('writing-outline-open');toggle.setAttribute('aria-expanded','true');restore(previous);anchor=position();showTab(!library.hidden);(library.hidden?(nav.querySelector('[aria-current]')||nav.querySelector('button')||header.querySelector('button')):query).focus({preventScroll:true});};header.querySelector(':scope > button').onclick=close;
 nav.onkeydown=e=>{const buttons=[...nav.children],index=buttons.indexOf(document.activeElement);let next;if(e.key==='ArrowDown')next=Math.min(index+1,buttons.length-1);if(e.key==='ArrowUp')next=Math.max(index-1,0);if(e.key==='Home')next=0;if(e.key==='End')next=buttons.length-1;if(next!==undefined){e.preventDefault();buttons[next]?.focus();}};
 panel.addEventListener('keydown',event=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}
 });
 element.addEventListener('writing-document-change',()=>{clearTimeout(timer);if(!panel.hidden)timer=setTimeout(refresh,120);});
 scroller.addEventListener('scroll',()=>{if(frame||!document.body.classList.contains('long-writing'))return;frame=requestAnimationFrame(()=>{frame=null;anchor=position();mark();});},{passive:true});
 new MutationObserver(syncMode).observe(document.body,{attributes:true,attributeFilter:['class']});syncMode();
 return {toggle,close,refresh};
}
