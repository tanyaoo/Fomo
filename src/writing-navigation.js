import {readPreference,updatePreference} from './writing-preferences.js';

export function createReadingSearch(root,scroller){
 let query='',caseSensitive=false,matches=[],active=-1,truncated=false;
 const paint=()=>{
   CSS.highlights.set('writing-reading-hits',new Highlight(...matches));
   CSS.highlights.set('writing-reading-current',new Highlight(...(active>=0?[matches[active]]:[])));
 };
 return {
   searchState:()=>({query,caseSensitive,count:matches.length,active,truncated}),
   setSearch(value,sensitive=false){
     query=value;caseSensitive=sensitive;matches=[];active=-1;truncated=false;
     if(query){
       const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:node=>node.parentElement.closest('button,script,style,.katex-mathml')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
       const nodes=[];let text='',node,previousBlock;
       while(node=walker.nextNode()){
         const block=node.parentElement.closest('p,h1,h2,h3,h4,h5,h6,pre,li,td,th');
         if(previousBlock&&block!==previousBlock)text+='\n';
         previousBlock=block;
         nodes.push({node,start:text.length});text+=node.textContent;
       }
       // Escaped literals preserve original offsets for Unicode case-insensitive matches.
       const escaped=Array.from(query,character=>'\\^$.*+?()[]{}|'.includes(character)?'\\'+character:character).join('');
       const pattern=new RegExp(escaped,sensitive?'gu':'giu');
       let firstIndex=0,lastIndex=0;
       for(const match of text.matchAll(pattern)){
         if(matches.length===2000){truncated=true;break;}
         const from=match.index,to=from+match[0].length;
         while(firstIndex+1<nodes.length&&nodes[firstIndex+1].start<=from)firstIndex++;
         lastIndex=Math.max(firstIndex,lastIndex);
         while(lastIndex+1<nodes.length&&nodes[lastIndex+1].start<to)lastIndex++;
         const first=nodes[firstIndex],last=nodes[lastIndex];
         if(!first||!last)continue;
         const range=document.createRange();range.setStart(first.node,from-first.start);range.setEnd(last.node,to-last.start);matches.push(range);
       }
       active=matches.length?0:-1;
     }
     paint();return this.searchState();
   },
   nextSearch(direction=1){
     if(!matches.length)return false;
     active=(active+direction+matches.length)%matches.length;paint();
     scroller.scrollTop+=matches[active].getBoundingClientRect().top-scroller.getBoundingClientRect().top-32;
     return true;
   },
   getSelection:()=>null,restoreSelection:()=>{},selectedText:()=>getSelection()?.toString()||'',
   focus(){root.setAttribute('tabindex','-1');root.focus({preventScroll:true});}
 };
}

export function captureWritingPosition(scroller, root) {
  const top=scroller.getBoundingClientRect().top;
  const blocks=root?.children||[];
  let index=-1,block,rect;
  for(const node of blocks){
    const bounds=node.getBoundingClientRect();
    if(!bounds.height)continue;
    index++;
    if(bounds.bottom>top+1){block=node;rect=bounds;break;}
  }
  if(!block)index=-1;
  return {block,index,offset:rect?(top-rect.top)/rect.height:0,scrollTop:scroller.scrollTop};
}

export function restoreWritingPosition(scroller, root, position) {
  const block=position.block?.parentElement===root?position.block:
    [...(root?.children||[])].filter(node=>node.getBoundingClientRect().height>0)[position.index];
  if(!block){scroller.scrollTop=position.scrollTop;return;}
  const rect=block.getBoundingClientRect();
  scroller.scrollTop+=rect.top-scroller.getBoundingClientRect().top+rect.height*position.offset;
}

export function createSearchBar(element,editor,{menu,enabled,toolPanel,canReplace=enabled}){
 const bar=document.createElement('section');bar.className='writing-search-bar';bar.hidden=true;bar.setAttribute('role','search');bar.setAttribute('aria-label','当前文章查找与替换');
 bar.innerHTML='<div><input name="query" aria-label="查找内容" maxlength="2000" placeholder="在当前文章中查找"><span data-count role="status" aria-live="polite"></span><button type="button" data-prev aria-label="上一处" title="上一处（Shift+Enter）"></button><button type="button" data-next aria-label="下一处" title="下一处（Enter）"></button><button type="button" data-close aria-label="关闭查找" title="关闭（Esc）"></button></div><div data-replace hidden><input name="replacement" aria-label="替换为" placeholder="替换为"><button type="button" data-one>替换</button><button type="button" data-all>全部替换</button></div><label><input type="checkbox" name="caseSensitive">区分大小写</label><span data-result role="status"></span>';
 const row=bar.firstElementChild,replaceRow=bar.querySelector('[data-replace]');
 const toggleReplace=document.createElement('button');
 toggleReplace.type='button';toggleReplace.innerHTML=window.memoIcons.down;
 toggleReplace.title='展开或收起替换（Ctrl+H）';toggleReplace.setAttribute('aria-label','替换');
 row.prepend(toggleReplace);
 const caseLabel=bar.querySelector('label');
 caseLabel.lastChild.textContent='Aa';
 caseLabel.title='区分大小写';caseLabel.firstChild.setAttribute('aria-label',caseLabel.title);
 row.insertBefore(caseLabel,row.querySelector('[data-prev]'));
 function setReplace(expand){
   toggleReplace.hidden=!canReplace();
   replaceRow.hidden=!expand||toggleReplace.hidden;
   toggleReplace.setAttribute('aria-expanded',String(!replaceRow.hidden));
 }
 toggleReplace.onclick=()=>{setReplace(replaceRow.hidden);layout();(replaceRow.hidden?query:replacement).focus();};
 document.body.append(bar);let timer,originalSelection;
 const scroller=element.closest('.note-window-content')||element;
 const content=()=>scroller.querySelector('#noteContent:not([hidden])')||element.querySelector('.ProseMirror')||element;
 const layout=()=>{
   const anchor=captureWritingPosition(scroller,content());
   document.body.style.setProperty('--writing-search-height',bar.hidden?'0px':bar.getBoundingClientRect().height+'px');
   document.body.classList.toggle('writing-search-open',!bar.hidden);
   restoreWritingPosition(scroller,content(),anchor);
 };
 new ResizeObserver(layout).observe(bar);

 const query=bar.querySelector('[name=query]'),replacement=bar.querySelector('[name=replacement]'),sensitive=bar.querySelector('[name=caseSensitive]');
 bar.querySelector('[data-prev]').innerHTML=window.memoIcons.down;bar.querySelector('[data-prev]').className='writing-up';bar.querySelector('[data-next]').innerHTML=window.memoIcons.down;bar.querySelector('[data-close]').innerHTML=window.memoIcons.close;
 const refresh=()=>{if(bar.hidden)return;const found=editor.searchState();bar.querySelector('[data-count]').textContent=(found.active<0?0:found.active+1)+' / '+found.count+(found.truncated?'+':'');for(const b of bar.querySelectorAll('[data-prev],[data-next],[data-one],[data-all]'))b.disabled=!found.count;};
 const apply=()=>{clearTimeout(timer);editor.setSearch(query.value,sensitive.checked);bar.querySelector('[data-result]').textContent='';refresh();};
 const close=()=>{clearTimeout(timer);const found=editor.searchState();bar.hidden=true;layout();editor.setSearch('');if(!found.count)editor.restoreSelection(originalSelection);const scroll=element.closest('.note-window-content')||element,top=scroll.scrollTop;editor.focus();scroll.scrollTop=top;};
 const open=(replace=false)=>{if(!enabled())return;menu.hidden=true;if(bar.hidden){originalSelection=editor.getSelection();const text=editor.selectedText();if(text&&!/[\n\ufffc]/.test(text)&&text.length<=2000)query.value=text;}bar.hidden=false;toolPanel.parentElement.open=false;setReplace(replace);layout();apply();query.focus();query.select();};
 query.oninput=e=>{clearTimeout(timer);if(!e.isComposing)timer=setTimeout(apply,80);};
 query.oncompositionend=()=>{clearTimeout(timer);timer=setTimeout(apply,80);};sensitive.onchange=apply;
 bar.querySelector('[data-close]').onclick=close;bar.querySelector('[data-prev]').onclick=()=>{editor.nextSearch(-1);refresh();};bar.querySelector('[data-next]').onclick=()=>{editor.nextSearch(1);refresh();};
 for(const [selector,all]of [['[data-one]',false],['[data-all]',true]])bar.querySelector(selector).onclick=()=>{if(!canReplace())return;if(editor.searchState().query!==query.value)apply();const count=editor.replaceSearch(replacement.value,all);bar.querySelector('[data-result]').textContent=count===false?'替换未完成，原文已保留':'已替换 '+count+' 处';refresh();};
 bar.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}else if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();e.stopPropagation();clearTimeout(timer);if(editor.searchState().query!==query.value)apply();editor.nextSearch(e.shiftKey?-1:1);refresh();}};
 element.addEventListener('writing-search-change',refresh);
 element.addEventListener('writing-document-change',()=>{
   if(bar.hidden)return;
   if(!enabled()){close();return;}
   setReplace(!replaceRow.hidden);
   apply();
 });
 document.addEventListener('keydown',e=>{if(!enabled()||e.isComposing||e.keyCode===229||document.querySelector('dialog[open]'))return;if(e.key==='Escape'&&!e.target.closest?.('.writing-outline')&&!bar.hidden&&menu.hidden&&!toolPanel.parentElement.open&&!document.querySelector(':popover-open')){e.preventDefault();e.stopImmediatePropagation();close();return;}if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey)return;const key=e.key.toLowerCase();if(key==='f'||key==='h'){e.preventDefault();e.stopPropagation();open(key==='h');}},true);
 for(const [action,label,replace] of [['find','查找',false],['replace','替换',true]]){
  const button=document.createElement('button');button.type='button';button.dataset.writingAction=action;button.textContent=label;
  const hint=document.createElement('kbd');hint.textContent=replace?'Ctrl+H':'Ctrl+F';button.append(hint);
  button.onclick=()=>{toolPanel.parentElement.open=false;open(replace);};
  if(replace){const sync=()=>{button.hidden=!canReplace();};toolPanel.parentElement.addEventListener('toggle',sync);element.addEventListener('writing-document-change',sync);sync();}
  toolPanel.append(button);
 }
 return {open,close};
}

export function createOutline(element,editor,{enabled,canInsert,editorView,installFiles,beforeOpenWriting=()=>Promise.resolve(),documentKey=()=>null,getMaterialIds=()=>[],setMaterialIds=()=>false}){
 const mode=document.querySelector('#writingMode,#noteWritingMode');if(!mode)return;
 const toggle=document.createElement('button');toggle.type='button';toggle.className='writing-outline-toggle';toggle.title='文稿侧栏（大纲、文件与文稿）';toggle.setAttribute('aria-label','文章大纲与文稿');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','writingOutline');toggle.innerHTML=window.memoIcons.panel;mode.closest('header').prepend(toggle);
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
 const fileTab=document.createElement('button');
 const outlineTab=document.createElement('button'),libraryTab=document.createElement('button'),materialTab=document.createElement('button');
 for(const [button,label,tab] of [[outlineTab,'大纲','outline'],[materialTab,'素材','materials'],[libraryTab,'文稿','library'],[fileTab,'文件','files']]){
   button.type='button';button.textContent=label;button.dataset.tab=tab;tabs.append(button);
 }
 materialTab.dataset.filter='materials';
 const sources=document.createElement('div');
 sources.className='writing-document-sources';sources.hidden=true;
 sources.setAttribute('role','group');sources.setAttribute('aria-label','文档来源');
 const noteSource=document.createElement('button');
 noteSource.type=fileTab.type='button';
 noteSource.textContent='Fomo 文稿';
 sources.append(noteSource);panel.insertBefore(sources,library);
 const bridge=window.memoCompose||window.memoNote;
 const query=library.querySelector('input'),rows=library.querySelector('.writing-library-rows'),status=library.querySelector('small');
 let libraryComposing=false;
 let savedSidebar={};
 try{const value=JSON.parse(localStorage.getItem('fomo-writing-sidebar')||'{}');if(value&&typeof value==='object')savedSidebar=value;}catch{}
 let materialQuery='',materialContext=null,lastDocumentFilter='recent',previewSource=null,previewRevision=0,previewMention=null;
 const contextKey=()=>JSON.stringify([documentKey?.()??null,element.writingFiles?.active?element.writingFiles.outlineKey:null]);
 let filter=['recent','favorites'].includes(savedSidebar.filter)?savedSidebar.filter:'recent',request=0,searchTimer,limit=60,opening=false;
 query.value=typeof savedSidebar.query==='string'?savedSidebar.query.slice(0,200):'';
 let documentQuery=query.value;lastDocumentFilter=filter;
 const scrollPreference='fomo-writing-library-scroll';
 let displayedKey=null,scrollDirty=false;
 let scrollTimer,restoringScroll=false;
 const scrollKey=()=>filter+'|'+query.value.trim().slice(0,200);
 function rememberScroll(){
   if(!displayedKey||restoringScroll||library.hidden||!rows.clientHeight||!scrollDirty)return;
   scrollDirty=false;
   const key=displayedKey,top=rows.scrollTop;
   updatePreference(scrollPreference,stored=>{
     const prefs=Object.assign(Object.create(null),stored);
     delete prefs[key];prefs[key]=top;
     return Object.fromEntries(Object.entries(prefs).slice(-24));
   });
 }
 rows.addEventListener('scroll',()=>{if(restoringScroll)return;scrollDirty=true;clearTimeout(scrollTimer);scrollTimer=setTimeout(rememberScroll,100);},{passive:true});
 window.addEventListener('pagehide',rememberScroll);
 function highlight(node,text,term){
   text=String(text||'');term=term.trim();
   if(!term){node.textContent=text;return;}
   const lower=text.toLocaleLowerCase(),terms=[...new Set(term.toLocaleLowerCase().split(/\s+/).filter(Boolean))].sort((a,b)=>b.length-a.length);let start=0;while(start<text.length){let at=-1,needle='';for(const word of terms){const i=lower.indexOf(word,start);if(i>=0&&(at<0||i<at)){at=i;needle=word;}}if(at<0)break;node.append(document.createTextNode(text.slice(start,at)));const mark=document.createElement('mark');mark.textContent=text.slice(at,at+needle.length);node.append(mark);start=at+needle.length;}
   node.append(document.createTextNode(text.slice(start)));
 }
 function relativeTime(value){
   const ms=Date.parse(value);if(!Number.isFinite(ms))return '';
   const minutes=Math.max(0,Math.floor((Date.now()-ms)/60000));
   if(minutes<1)return '刚刚';if(minutes<60)return minutes+' 分钟前';if(minutes<1440)return Math.floor(minutes/60)+' 小时前';if(minutes<10080)return Math.floor(minutes/1440)+' 天前';
   return new Date(ms).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric',...(new Date(ms).getFullYear()===new Date().getFullYear()?{}:{year:'numeric'})});
 }
 const remember=()=>{
   if(filter==='materials'){materialQuery=query.value;return;}
   documentQuery=query.value;
   try{localStorage.setItem('fomo-writing-sidebar',JSON.stringify({filter,query:documentQuery}));}catch{}
 };
 const more=document.createElement('button'),retry=document.createElement('button');
 more.type=retry.type='button';more.className=retry.className='writing-library-action';
 more.hidden=retry.hidden=true;retry.textContent='重试';status.setAttribute('role','status');
 library.append(more,retry);
 const materialTools=document.createElement('div');materialTools.className='writing-material-tools';materialTools.hidden=true;
 const contextButton=document.createElement('button');contextButton.type='button';contextButton.textContent='找相关记录';contextButton.title='根据当前选区或正文段落寻找相关笔记';materialTools.append(contextButton);query.after(materialTools);
 const preview=document.createElement('section');preview.className='writing-material-preview';preview.hidden=true;library.append(preview);
 const esc=value=>String(value??'');
 const getUsed=()=>[...new Set(editorView.getReferenceIds())];let draggedMaterial=null;
 function closePreview(){previewRevision++;previewSource=null;previewMention=null;preview.hidden=true;library.classList.remove('material-preview-open');preview.replaceChildren();}
 const canCollect=()=>!element.writingFiles?.active;
 function toggleMaterial(id){if(!canCollect())return false;const old=getMaterialIds();return setMaterialIds(old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
 function materialButton(label,run,primary=false){const b=document.createElement('button');b.type='button';b.textContent=label;if(primary)b.className='material-primary';b.onpointerdown=e=>e.preventDefault();b.onclick=run;return b;}
 function showPreviewToolbar(source,content){
   const actions=document.createElement('div');actions.className='material-preview-actions';
   const result=document.createElement('small');result.setAttribute('role','status');
   const report=message=>result.textContent=message;
   const insert=(mode)=>{
     if(!canInsert()){if(viewing())document.querySelector('#editNoteHere')?.click();if(!canInsert()){report('当前文稿暂时不可编辑');return;}}
     let ok;const position=editorView.getSelection();const replacement=previewMention&&editorView.captureFileState().doc===previewMention.doc&&position.anchor===previewMention.to&&position.head===previewMention.to?{from:previewMention.from,to:previewMention.to}:null;
     if(mode==='link')ok=replacement?editorView.insertReference(source,replacement):editorView.insertMaterial(source);
     else if(mode==='associate')ok=editorView.associateMaterial?.(source);
     else{
       let html;
       if(mode==='full')html=content.innerHTML;
       else{
         const selection=window.getSelection(),range=selection?.rangeCount?selection.getRangeAt(0):null;
         if(!range||range.collapsed||!content.contains(range.commonAncestorContainer)){const image=content.querySelector('img.material-image-active');if(!image){report('请先选中需要摘录的正文或图片');return;}html=image.outerHTML;}
         else{const holder=document.createElement('div');holder.append(range.cloneContents());html=holder.innerHTML;}
       }
       ok=editorView.insertMaterialExcerpt(source,html,replacement);
     }
     if(!ok){report('当前选区无法完成该操作，请在正文中重新定位');return;}
     previewMention=null;report('已插入，可用 Ctrl+Z 撤销');if(!docked())close();editorView.focus();if(filter==='materials'&&!query.value)void loadLibrary();
   };
   const use=materialButton('插入摘录',()=>insert('excerpt'),true),link=materialButton('引用链接',()=>insert('link'));
   const full=materialButton('插入全文',()=>insert('full')),attach=materialButton('关联所选文字',()=>insert('associate'));
   const collect=materialButton(getMaterialIds().includes(source.id)?'移出本篇素材':'加入本篇素材',()=>{if(toggleMaterial(source.id)){collect.textContent=getMaterialIds().includes(source.id)?'移出本篇素材':'加入本篇素材';report('本篇素材已更新');}else report('本地 Markdown 不保存本篇素材清单');});
   collect.disabled=!canCollect();const original=materialButton('打开原笔记 ↗',()=>bridge.openWriting('note',source.id,true).catch(error=>report(error.message)));
   const locate=materialButton('定位正文引用',()=>{if(!editorView.focusReference(source.id))report('尚未在正文使用');else if(!docked())close();});locate.hidden=!getUsed().includes(source.id);
   actions.append(use,link,full,attach,collect,locate,original);preview.append(actions,result);const locations=editorView.referenceLocations?.(source.id)||[];if(locations.length>1){const group=document.createElement('details'),summary=document.createElement('summary');group.className='material-reference-locations';summary.textContent='正文引用 · '+locations.length+' 处';group.append(summary);for(const [index,item]of locations.entries())group.append(materialButton((index+1)+'. '+item.text,()=>{if(editorView.focusReference(source.id,index)&&!docked())close();}));preview.append(group);}
 }
 async function openMaterialPreview(row,mention=null){
   const revision=++previewRevision,key=contextKey();preview.replaceChildren();preview.hidden=false;library.classList.add('material-preview-open');
   const bar=document.createElement('div');bar.className='material-preview-header';const back=materialButton('‹ 返回素材',()=>{closePreview();void loadLibrary();query.focus({preventScroll:true});});bar.append(back);preview.append(bar);
   const loading=document.createElement('p');loading.textContent='读取中…';preview.append(loading);
   try{
     const {source}=await bridge.writingLibrary('material-preview',row.id);
     if(revision!==previewRevision||key!==contextKey()||panel.hidden||filter!=='materials')return;
     previewSource=source;previewMention=mention;loading.remove();const title=document.createElement('h3');title.textContent='笔记预览';const stamp=document.createElement('small');stamp.textContent=new Date(source.created).toLocaleDateString('zh-CN');const dates=editorView.referenceVersions?.(source.id)||[];if(dates.some(date=>Date.parse(date)!==Date.parse(source.updated)))stamp.textContent+=' · 原笔记已更新，正文保持原样';
     const content=document.createElement('div');content.className='material-preview-content memo-content';content.innerHTML=window.MemoMarkup.rich(source,{images:true});
     for(const img of content.querySelectorAll('img[data-image-index]')){const src=source.images?.[Number(img.dataset.imageIndex)];if(!src){img.remove();continue;}img.src=src;img.addEventListener('click',()=>{content.querySelectorAll('.material-image-active').forEach(n=>n.classList.remove('material-image-active'));img.classList.add('material-image-active');});}
     content.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();});preview.append(title,stamp,content);showPreviewToolbar(source,content);
   }catch(error){if(revision===previewRevision)loading.textContent=error.message;}
 }
 contextButton.onclick=()=>{const text=editorView.contextText().trim();if(!text){status.textContent='先在正文中写下或选中一段想法';return;}closePreview();materialContext=text;query.value='';void loadLibrary();};

 const placement=document.createElement('div');
 placement.className='material-placement';placement.hidden=true;
 placement.innerHTML='<span role="status"></span><button type="button" title="在光标处引用（Alt+Enter）" aria-keyshortcuts="Alt+Enter">插入引用</button><button type="button" title="取消引用（Esc）">取消</button>';
 mode.closest('header').after(placement);
 const [confirmInsert,cancelInsert]=placement.querySelectorAll('button'),hint=placement.firstElementChild;
 let pending=null;
 const viewing=()=>document.body.matches('.writing-reading:not(.local-active),.note-window:not(.note-editing):not(.local-active)');
 function clearPlacement(){
   pending=null;placement.hidden=true;hint.textContent='';hint.title='';
 }
 cancelInsert.onclick=()=>{clearPlacement();syncMaterials();editorView.focus();};
 document.addEventListener('keydown',event=>{
   if(!pending||event.isComposing||event.keyCode===229||event.defaultPrevented||document.querySelector('dialog[open],.writing-context-menu:not([hidden]),.writing-inline-field,.writing-window-tools[open]'))return;
   if(!element.contains(event.target)&&!placement.contains(event.target))return;
   if(event.key==='Escape'||(event.key==='Enter'&&event.altKey)){
     event.preventDefault();event.stopImmediatePropagation();
     (event.key==='Escape'?cancelInsert:confirmInsert).click();
   }
 },true);
 function syncMaterials(){
   const read=viewing();
   if(pending&&(read||!document.body.matches('.long-writing:not(.local-active)')))clearPlacement();
   for(const button of rows.querySelectorAll('.insert-material')){
     const label=button.dataset.current?'不能引用当前笔记':read?'编辑后引用':pending?'选择此素材':'在光标处插入引用';
     if(button.title===label)continue;
     button.title=label;button.setAttribute('aria-label',label+' · '+button.dataset.sourceTitle);
     if(read&&!button.dataset.current)button.textContent=label;
     else button.innerHTML=window.memoIcons.link;
   }
 }
 async function insertSource(row,button){
   if(opening||!canInsert())return;
   const placing=button===confirmInsert,revision=request,key=contextKey(),original=editorView.captureFileState().doc,selection=editorView.getSelection();
   const valid=()=>key===contextKey()&&editorView.captureFileState().doc===original&&(placing?pending===row:revision===request&&!panel.hidden&&!library.hidden&&filter==='materials');
   const feedback=placing?hint:status;
   opening=true;button.disabled=true;
   try{
     const result=await bridge.writingLibrary('material',row.id);
     if(!valid()||!canInsert())return;
     editorView.restoreSelection(selection);if(result.current?.id===row.id||!element.memoEditor.insertMaterial(result.source)){
       feedback.textContent='请把光标放在可编辑的正文段落中';editorView.focus();return;
     }
     clearPlacement();syncMaterials();
     if(filter==='materials')status.textContent='已插入引用，可用 Ctrl+Z 撤销';
     if(!docked()&&!panel.hidden)close();
     editorView.focus();
   }catch(error){if(valid())feedback.textContent=error.message.replace(/^Error invoking remote method '[^']+': Error: /,'');}
   finally{opening=false;button.disabled=false;}
 }
 confirmInsert.onclick=()=>{if(pending)void insertSource(pending,confirmInsert);};
 function materialRow(row,button,current){
   const group=document.createElement('div'),insert=document.createElement('button');
   group.className='writing-material';
   button.title='预览笔记 · '+row.title;
   button.setAttribute('aria-label',button.title);button.disabled=!!row.missing;
   button.onclick=async event=>{if(event.shiftKey)try{await bridge.openWriting('note',row.id,true);}catch(error){status.textContent=error.message;}else void openMaterialPreview(row);};
   insert.type='button';insert.className='insert-material';insert.dataset.sourceTitle=row.title;
   if(current)insert.dataset.current='true';
   insert.disabled=current||!!row.missing;
   insert.onclick=()=>{
     if(opening||current)return;
     if(!viewing()&&!pending)return insertSource(row,insert);
     if(viewing())document.querySelector('#editNoteHere')?.click();
     if(!canInsert()){status.textContent='暂时无法编辑，请稍后重试';return;}
     pending=row;placement.hidden=false;syncMaterials();
     hint.textContent='选择引用位置 · '+row.title;hint.title=row.title;
     if(!docked())close();
     editorView.focus();
   };
   const pin=document.createElement('button');pin.type='button';pin.className='material-pin';const pinned=getMaterialIds().includes(row.id);pin.textContent=pinned?'−':'+';pin.setAttribute('aria-label',pinned?'移出本篇素材':'加入本篇素材');pin.title=pin.getAttribute('aria-label');pin.hidden=!canCollect();pin.onclick=()=>{if(toggleMaterial(row.id))void loadLibrary();};if(row.group==='待用素材'&&!row.missing&&canCollect()){group.draggable=true;group.addEventListener('dragstart',event=>{draggedMaterial={id:row.id,key:contextKey()};event.dataTransfer.setData('application/x-fomo-material',row.id);event.dataTransfer.effectAllowed='move';});group.addEventListener('dragover',event=>{if(draggedMaterial?.key!==contextKey()||draggedMaterial.id===row.id)return;event.preventDefault();event.dataTransfer.dropEffect='move';group.classList.add('material-drop-target');});group.addEventListener('dragleave',()=>group.classList.remove('material-drop-target'));group.addEventListener('dragend',()=>{draggedMaterial=null;group.classList.remove('material-drop-target');});group.addEventListener('drop',event=>{event.preventDefault();group.classList.remove('material-drop-target');const drag=draggedMaterial;draggedMaterial=null;if(!drag||drag.key!==contextKey()||drag.id===row.id)return;const ids=getMaterialIds().filter(id=>id!==drag.id),target=ids.indexOf(row.id);if(target>=0){ids.splice(target+(event.clientY>group.getBoundingClientRect().top+group.offsetHeight/2?1:0),0,drag.id);if(setMaterialIds(ids))void loadLibrary();}});}group.append(button,insert,pin);
   return group;
 }
 async function loadLibrary(){
   const revision=++request,focused=document.activeElement?.dataset.writingKey,key=scrollKey(),top=key===displayedKey&&!library.hidden&&rows.clientHeight?rows.scrollTop:Number(readPreference(scrollPreference)?.[key])||0;
   status.textContent='正在读取…';rows.setAttribute('aria-busy','true');retry.hidden=true;more.disabled=true;
   try{
     let result=await bridge.writingLibrary(filter==='materials'&&materialContext?'context-materials':filter,filter==='materials'&&materialContext?materialContext:query.value,limit);
     if(revision!==request)return;
     if(filter==='materials'&&!query.value.trim()&&!materialContext){
       const used=getUsed(),picked=canCollect()?getMaterialIds():[],ids=[...new Set([...picked,...used])];
       if(ids.length){const saved=await bridge.writingLibrary('material-rows',ids);if(revision!==request)return;const selected=saved.rows.map(row=>({...row,group:used.includes(row.id)?'已引用':'待用素材'}));result={...result,total:selected.length,rows:[...selected.filter(x=>x.group==='待用素材'),...selected.filter(x=>x.group==='已引用')]};}
     }
     const fragment=document.createDocumentFragment();let lastGroup=null;
     for(const row of result.rows){
       if(row.group&&row.group!==lastGroup){lastGroup=row.group;const label=document.createElement('div');label.className='material-group-label';label.textContent=row.group;fragment.append(label);}
       const button=document.createElement('button'),title=document.createElement('span');
       button.type='button';highlight(title,row.title,query.value);title.className='writing-library-title';button.append(title);button.title=row.title+'（Shift+单击在新窗口打开）';
       button.dataset.writingKey=row.kind+':'+row.id;
       const current=result.current?.kind===row.kind&&result.current.id===row.id;
       if(current){button.setAttribute('aria-current','page');button.setAttribute('aria-label',row.title+'，当前文稿');}
       const meta=document.createElement('span');meta.className='writing-library-meta';
       const date=relativeTime(row.updated);
       if(current)meta.textContent='当前文稿';else{
         if(row.draft||row.starred){const badge=document.createElement('span');badge.className='writing-library-badge';badge.innerHTML=row.draft?window.memoIcons.fileText:window.memoIcons.star;badge.setAttribute('aria-label',row.draft?'草稿':'收藏');badge.title=row.draft?'草稿':'收藏';meta.append(badge,document.createTextNode(row.draft?'草稿 · ':'收藏 · '));}
         if(date){const time=document.createElement('time');time.dateTime=row.updated;time.title=new Date(row.updated).toLocaleString('zh-CN');time.textContent=date;meta.append(time);if(row.summary)meta.append(' · ');}
         if(row.summary)highlight(meta.appendChild(document.createElement('span')),row.summary,query.value);if(row.reason){const reason=document.createElement('span');reason.className='material-reason';reason.textContent=row.reason;button.append(reason);}
       }
       if(meta.textContent)button.append(meta);
       if(filter==='materials'){
         fragment.append(materialRow(row,button,current));continue;
       }
       button.onclick=async event=>{
         if(opening)return;
         if(files?.active&&!event.shiftKey&&!await files.leave())return;
         if(current)return;
         opening=true;const editable=element.getAttribute('contenteditable')==='true';
         if(editable)element.memoEditor?.setEditable(false);
         button.disabled=true;status.textContent='正在打开…';
         try{
           if(!event.shiftKey&&await beforeOpenWriting()===false)return;
           if(!event.shiftKey)clearPlacement();
           if(!await bridge.openWriting(row.kind,row.id,event.shiftKey))throw Error('当前无法打开文稿');
           status.textContent='';
           if(!event.shiftKey&&!docked())close();
           else if(!event.shiftKey)void loadLibrary();
         }catch(error){status.textContent=error.message;}
         finally{opening=false;button.disabled=false;if(editable&&!element.hidden)element.memoEditor?.setEditable(true);}
       };
       fragment.append(button);
     }
     displayedKey=key;scrollDirty=false;restoringScroll=true;rows.replaceChildren(fragment);
     requestAnimationFrame(()=>{if(revision===request&&!library.hidden)rows.scrollTop=top;requestAnimationFrame(()=>{if(revision===request)restoringScroll=false;});});
     if(filter==='materials')syncMaterials();
     if(focused)[...rows.querySelectorAll('[data-writing-key]')].find(button=>button.dataset.writingKey===focused)?.focus({preventScroll:true});
     more.hidden=!Number.isInteger(result.total)||result.rows.length>=result.total||result.rows.length>=600;
     more.textContent='显示更多（'+result.rows.length+'/'+result.total+'）';
     status.textContent=filter==='materials'&&materialContext?(result.rows.length?'按当前正文找到的相关记录':'没有足够相关的记录'):result.failed?'部分草稿无法读取，原文件已保留':result.rows.length?result.total>600&&result.rows.length>=600?'请用搜索缩小范围，以查看其余文稿':'':filter==='materials'?'没有匹配的短笔记':'没有匹配的文稿';
     retry.hidden=!result.failed;
   }catch(error){if(revision===request){restoringScroll=false;status.textContent=error.message;retry.hidden=false;}}
   finally{if(revision===request){rows.setAttribute('aria-busy','false');more.disabled=false;}}
 }
 more.onclick=()=>{rememberScroll();limit+=60;void loadLibrary();};
 retry.onclick=()=>void loadLibrary();
 rows.onkeydown=event=>{
   if(event.isComposing||event.keyCode===229||libraryComposing)return;
   if(event.key==='Enter'&&event.shiftKey&&document.activeElement?.dataset.writingKey){event.preventDefault();document.activeElement.dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:true}));return;}
   const actions=document.activeElement?.closest('.writing-material');
   if(actions&&event.key==='Enter'&&!event.isComposing&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
     event.preventDefault();
     if(!event.repeat)document.activeElement.click();
     return;
   }
   if(actions&&['ArrowLeft','ArrowRight'].includes(event.key)){
     event.preventDefault();actions.querySelector(event.key==='ArrowLeft'?'[data-writing-key]':'.insert-material').focus();return;
   }
   const buttons=[...rows.querySelectorAll('[data-writing-key]')],index=buttons.indexOf(actions?.firstElementChild||document.activeElement);
   if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key)||!buttons.length)return;
   event.preventDefault();
   const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:event.key==='ArrowDown'?Math.min(index+1,buttons.length-1):Math.max(0,index-1);
   buttons[next]?.focus();
 };
 query.onkeydown=async event=>{
   if(libraryComposing||event.isComposing||event.keyCode===229||event.repeat)return;
   if(event.key==='ArrowDown'||event.key==='Enter'){
     event.preventDefault();
     if(rows.getAttribute('aria-busy')==='true'){
       clearTimeout(searchTimer);const revision=request+1;
       await loadLibrary();
       if(revision!==request||!retry.hidden||document.activeElement!==query)return;
     }
     if(!retry.hidden)return;
     const first=rows.querySelector('[data-writing-key]');
     if(event.key==='Enter'&&first)first.click();else first?.focus();
   }
 };
 const files=window.localFiles&&installFiles(element,editorView,{panel,enabled,close:()=>close(),beforeOpenWriting,show:()=>{
   if(panel.hidden)toggle.click();
   fileTab.click();
 }});
 fileTab.hidden=!files;
 fileTab.className='writing-local-files';
 fileTab.onclick=()=>showTab(false,true);
 const filters=library.querySelector('.writing-library-filters');
 for(const [value,label] of [['recent','最近'],['favorites','收藏']]){
   const button=document.createElement('button');
   button.type='button';button.textContent=label;button.setAttribute('aria-pressed',String(value===filter));
   button.dataset.filter=value;
   if(value==='materials')button.title='搜索短笔记并引用原文';
   button.onclick=()=>{
     clearTimeout(searchTimer);clearTimeout(scrollTimer);rememberScroll();remember();filter=value;lastDocumentFilter=value;materialContext=null;closePreview();limit=60;
     query.value=value==='materials'?materialQuery:documentQuery;
     query.placeholder=value==='materials'?'搜索短笔记素材':'搜索文稿';
     query.setAttribute('aria-label',query.placeholder);
     remember();for(const other of filters.children)other.setAttribute('aria-pressed',String(other===button));void loadLibrary();};
   filters.append(button);
 }
 const queueLibrarySearch=()=>{materialContext=null;closePreview();clearTimeout(searchTimer);clearTimeout(scrollTimer);rememberScroll();request++;rows.setAttribute('aria-busy','true');limit=60;remember();searchTimer=setTimeout(loadLibrary,130);};
 query.oninput=event=>{if(!libraryComposing&&!event?.isComposing)queueLibrarySearch();};
 query.addEventListener('compositionstart',()=>{libraryComposing=true;clearTimeout(searchTimer);});
 query.addEventListener('compositionend',()=>{libraryComposing=false;queueLibrarySearch();});
 let idle;
 function endTyping(){
   clearTimeout(idle);
   document.body.classList.remove('writing-typing');
 }
 element.addEventListener('input',event=>{
   if(!enabled()||!document.body.classList.contains('long-writing')||!event.target.closest('.ProseMirror'))return;
   clearTimeout(idle);
   document.body.classList.add('writing-typing');
   idle=setTimeout(endTyping,1450);
 });
 element.addEventListener('focusout',endTyping);
 document.addEventListener('pointerdown',endTyping,true);
 document.addEventListener('keydown',event=>{if(event.key==='Escape'||event.key==='Tab')endTyping();},true);
 const grip=document.createElement('div');
 grip.className='writing-sidebar-resize';
 grip.tabIndex=0;grip.title='拖动调整侧栏宽度，双击恢复默认';
 for(const [attr,value] of Object.entries({role:'separator','aria-orientation':'vertical','aria-controls':panel.id,'aria-label':'侧栏宽度','aria-valuemin':168}))grip.setAttribute(attr,value);
 document.body.append(grip);
 let widthKey,drag;
 const maxRailWidth=()=>Math.min(400,Math.floor(innerWidth*.4));
 const docked=()=>{
   const style=getComputedStyle(document.body),pref=parseFloat(style.getPropertyValue('--rail-pref'))||264;
   const column=parseFloat(style.getPropertyValue('--writing-column-width'))||680;
   const rail=Math.max(168,Math.min(maxRailWidth(),pref));
   const review=document.body.classList.contains('writing-review-docked')?parseFloat(style.getPropertyValue('--review-space'))||0:0;const ai=document.body.classList.contains('writing-ai-docked-open')?parseFloat(style.getPropertyValue('--writing-ai-space'))||0:0;return !panel.hidden&&innerWidth>=Math.max(760,rail+column+review+ai+64);
 };
 function syncRailLayout(){
   const next=docked();
   if(document.body.classList.contains('writing-outline-docked')!==next)document.body.classList.toggle('writing-outline-docked',next);
 }
 window.addEventListener('resize',syncRailLayout);
 document.addEventListener('writing-column-width-changed',syncRailLayout);document.addEventListener('writing-review-layout-changed',syncRailLayout);document.addEventListener('writing-ai-layout-changed',syncRailLayout);
 function resizeRail(value,persist=false){
   const px=Math.max(168,Math.min(400,Math.round(value)||264));
   const before=drag?.anchor||position();
   document.body.style.setProperty('--rail-pref',px+'px');syncRailLayout();
   restore(before);anchor=before;
   if(persist)try{localStorage.setItem(widthKey,String(px));}catch{}
 }
 new ResizeObserver(()=>{
   grip.setAttribute('aria-valuemax',maxRailWidth());
   grip.setAttribute('aria-valuenow',panel.offsetWidth);
 }).observe(panel);
 grip.onpointerdown=e=>{
   if(e.button!==0||drag)return;
   e.preventDefault();grip.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX,width:panel.offsetWidth,anchor:position()};
 };
 grip.onpointermove=e=>{
   if(drag?.id===e.pointerId)resizeRail(Math.min(maxRailWidth(),Math.max(168,drag.width+e.clientX-drag.x)));
 };
 grip.onlostpointercapture=e=>{
   if(drag?.id===e.pointerId){drag=null;resizeRail(panel.offsetWidth,true);}
 };
 grip.ondblclick=()=>resizeRail(264,true);
 grip.onkeydown=e=>{
   const step=e.shiftKey?32:8;
   const target={ArrowLeft:panel.offsetWidth-step,ArrowRight:panel.offsetWidth+step,Home:168,End:maxRailWidth(),Enter:264}[e.key];
   if(typeof target==='number'){e.preventDefault();resizeRail(Math.max(168,Math.min(maxRailWidth(),target)),true);}
 };
 const tools=document.createElement('section');
 tools.className='outline-tools';
 tools.innerHTML='<input type="search" placeholder="搜索章节" aria-label="搜索章节"><button type="button"></button><small hidden>没有匹配的章节</small>';
 nav.before(tools);
 const filterHeading=tools.firstChild,foldAll=tools.children[1];
 let match=null,headingComposing=false,headingCommitted='';
 function selectMatch(button){
   match?.classList.remove('outline-match');
   match=button||null;
   match?.classList.add('outline-match');
   if(match)filterHeading.setAttribute('aria-activedescendant',match.id);
   else filterHeading.removeAttribute('aria-activedescendant');
 }
 filterHeading.setAttribute('aria-controls','outlineChapters');
 nav.id='outlineChapters';
 const filterOutline=()=>{nav.scrollTop=0;fold();};
 filterHeading.oninput=e=>{if(!headingComposing&&!e?.isComposing)filterOutline();};
 filterHeading.addEventListener('compositionstart',()=>{headingComposing=true;headingCommitted=filterHeading.value;});
 filterHeading.addEventListener('compositionend',()=>{headingComposing=false;filterOutline();});
 filterHeading.onkeydown=e=>{
   if(headingComposing||e.isComposing||e.keyCode===229)return;
   if(!['Enter','ArrowDown','ArrowUp'].includes(e.key))return;
   e.preventDefault();
   const results=[...nav.querySelectorAll('button:not([hidden])')];
   if(!results.length)return;
   if(!filterHeading.value.trim()&&e.key!=='Enter'){
     results[e.key==='ArrowUp'?results.length-1:0].focus();return;
   }
   if(e.key==='Enter'){(match||results[0]).click();return;}
   const i=results.indexOf(match);
   const next=e.key==='ArrowDown'?i+1:i<0?results.length-1:i-1;
   selectMatch(results[(next+results.length)%results.length]);
   match.scrollIntoView({block:'nearest'});
 };
 foldAll.onclick=()=>{
   const keys=[...nav.querySelectorAll('[aria-expanded]')].map(b=>b.dataset.key);
   if(keys.some(k=>collapsed.has(k)))collapsed.clear();else keys.forEach(k=>collapsed.add(k));
   rememberFolds();fold();
 };
 const showTab=(showLibrary,showFiles=false)=>{
   if(!showLibrary){rememberScroll();displayedKey=null;}
   if(!showLibrary&&!showFiles)resume();
   widthKey='fomo-writing-width-'+(showLibrary?'library':showFiles?'files':'outline');
   let preferred;
   try{preferred=Number(localStorage.getItem(widthKey));}catch{}
   resizeRail(preferred);
   tools.hidden=showLibrary||showFiles||headings.length<10;
   sources.hidden=true;materialTools.hidden=!showLibrary||filter!=='materials';filters.hidden=showLibrary&&filter==='materials';if(!showLibrary)closePreview();
   noteSource.setAttribute('aria-pressed',String(showLibrary));
   fileTab.setAttribute('aria-pressed',String(showFiles));
   if(files)files.side.hidden=!showFiles;
   document.body.classList.toggle('writing-library-open',showLibrary||showFiles);
   library.hidden=!showLibrary;nav.hidden=showLibrary||showFiles;welcome.hidden=nav.hidden||headings.length>0;
   outlineTab.setAttribute('aria-pressed',String(!showLibrary&&!showFiles));libraryTab.setAttribute('aria-pressed',String(showLibrary&&filter!=='materials'));materialTab.setAttribute('aria-pressed',String(showLibrary&&filter==='materials'));fileTab.setAttribute('aria-pressed',String(showFiles));
   if(showFiles)files.refresh();else if(showLibrary)void loadLibrary();else refresh();
 };
 const selectLibrary=material=>{rememberScroll();remember();closePreview();materialContext=null;filter=material?'materials':lastDocumentFilter;query.value=material?materialQuery:documentQuery;query.placeholder=material?'搜索笔记素材':'搜索文稿';query.setAttribute('aria-label',query.placeholder);limit=60;for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));showTab(true);};
 outlineTab.onclick=()=>showTab(false);libraryTab.onclick=()=>selectLibrary(false);materialTab.onclick=()=>selectLibrary(true);noteSource.onclick=()=>selectLibrary(false);
 outlineTab.setAttribute('aria-pressed','true');libraryTab.setAttribute('aria-pressed','false');
 let current=-1, jump=null;
 const foldPreference='fomo-writing-outline-folds';
 const foldEntries=items=>Array.isArray(items)?items.filter(row=>Array.isArray(row)&&typeof row[0]==='string'&&Array.isArray(row[1])).slice(-20):[];
 const loadFolds=key=>new Set((foldEntries(readPreference(foldPreference)).find(row=>row[0]===key)?.[1]||[]).filter(v=>typeof v==='string'&&v.length<512).slice(-200));
 let collapsed=new Set(),outlineKey;
 function rememberFolds(){
   if(!outlineKey)return;
   const key=outlineKey,values=[...collapsed].slice(-200);
   updatePreference(foldPreference,stored=>[...foldEntries(stored).filter(row=>row[0]!==key).slice(-19),[key,values]]);
 }
 let browsingUntil=0;
 panel.addEventListener('wheel',()=>{browsingUntil=Date.now()+2500;},{passive:true});
 panel.addEventListener('pointerdown',()=>{browsingUntil=Date.now()+2500;});
 function fold(){
   tools.hidden=nav.hidden||headings.length<10;
   const term=tools.hidden?'':(headingComposing?headingCommitted:filterHeading.value).trim().toLocaleLowerCase();
   const someFolded=[...nav.querySelectorAll('[aria-expanded]')].some(b=>collapsed.has(b.dataset.key));
   foldAll.textContent=someFolded?'展开':'折叠';
   foldAll.title=foldAll.textContent+'全部章节';
   foldAll.disabled=!!term||!nav.querySelector('[aria-expanded]');
   let parentLevel=Infinity;
   for(const button of nav.children){
     const level=Number(button.dataset.level);
     if(level<=parentLevel)parentLevel=Infinity;
     button.hidden=term?!button.title.toLocaleLowerCase().includes(term):level>parentLevel;
     if(collapsed.has(button.dataset.key)&&!button.hidden)parentLevel=level;
     if(button.hasAttribute('aria-expanded'))button.setAttribute('aria-expanded',String(!collapsed.has(button.dataset.key)));
   }
   const first=nav.querySelector('button:not([hidden])');
   tools.lastChild.hidden=!term||!!first;
   selectMatch(term?first:null);
 }

 const root=()=>scroller.querySelector('#noteContent:not([hidden])')||element.querySelector('.ProseMirror')||element;
 const position=()=>captureWritingPosition(scroller,root());
 const restore=anchor=>restoreWritingPosition(scroller,root(),anchor);
 let anchor=null,followRestoredCaret=false;
 function revealRestoredCaret(){
   const caret=editorView.caretRect(),bounds=scroller.getBoundingClientRect();
   if(caret.top<bounds.top)scroller.scrollTop+=caret.top-bounds.top-24;
   else if(caret.bottom>bounds.bottom)scroller.scrollTop+=caret.bottom-bounds.bottom+24;
 }
 // Restore the viewport and the resize observer's anchor together. Otherwise
 // the initial window resize can reapply the empty editor's position.
 element.writingViewport={
   capture(){
     const {index,offset}=position();
     const caret=editorView.caretRect(),bounds=scroller.getBoundingClientRect();
     return {index,offset,caretVisible:caret.top>=bounds.top&&caret.bottom<=bounds.bottom};
   },
   restoreDraft(draft){
     const saved=draft.viewport;
     if(saved&&Number.isInteger(saved.index)&&saved.index>=0&&Number.isFinite(saved.offset)){
       restore({...saved,scrollTop:draft.scrollTop||0});
     }else scroller.scrollTop=draft.scrollTop||0;
     followRestoredCaret=saved?.caretVisible===true;
     if(followRestoredCaret)revealRestoredCaret();
     anchor=position();
   }
 };
 let width=scroller.clientWidth,height=scroller.clientHeight;
 const observer=new ResizeObserver(()=>{
   if(width===scroller.clientWidth&&height===scroller.clientHeight)return;
   width=scroller.clientWidth;height=scroller.clientHeight;
   if(anchor&&document.body.classList.contains('long-writing')){
     restore(anchor);
     if(followRestoredCaret&&!element.hidden)revealRestoredCaret();
   }
   anchor=position();
 });
 observer.observe(scroller);
 // Only follow the caret through initial layout changes, never after navigation.
 for(const event of ['wheel','pointerdown','keydown','touchstart','writing-selection-change','writing-document-change']){
   document.addEventListener(event,()=>{followRestoredCaret=false;},{capture:true,passive:true});
 }

 let resumeFollow=false;
 const resume=()=>{browsingUntil=0;resumeFollow=true;};
 for(const event of ['wheel','pointerdown','keydown','touchstart']){
   scroller.addEventListener(event,resume,{passive:true});
 }
 nav.addEventListener('keydown',()=>{browsingUntil=Date.now()+2500;});
 const mark=()=>{
   if(panel.hidden||nav.hidden)return;
   if(jump&&Math.abs(jump.top-scroller.scrollTop)>2)jump=null;
   const active=jump?headings.findIndex(item=>item.pos===jump.pos):editor.visibleHeading(headings);
   const button=nav.children[active];
   if(current!==active||!button?.hasAttribute('aria-current')){
     nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
     current=active;button?.setAttribute('aria-current','location');
   }else if(!resumeFollow)return;
   resumeFollow=false;
   if(!button||button.hidden||Date.now()<browsingUntil||filterHeading.value)return;
   const bounds=nav.getBoundingClientRect(),rect=button.getBoundingClientRect();
   const offset=(rect.top+rect.bottom-bounds.top-bounds.bottom)/2;
   if(Math.abs(offset)>bounds.height*.27)nav.scrollTop+=offset;
 };
 const refresh=()=>{
   if(panel.hidden)return;
   const activeKey=files?.outlineKey?'file:'+files.outlineKey:(documentKey()?'note:'+documentKey():null);
   if(activeKey!==outlineKey){
     nav.scrollTop=0;outlineKey=activeKey;signature='';filterHeading.value='';
     collapsed=loadFolds(activeKey);
   }
   headings=editor.headings();
   const next=JSON.stringify(headings);
   if(next!==signature){
     signature=next;current=-1;jump=null;
     const selected=[...nav.children].indexOf(document.activeElement);
     const occurrences=new Map(),slugs=new Set();
     nav.replaceChildren();
     headings.forEach((heading,index)=>{
       const button=document.createElement('button');
       button.id='outline-chapter-'+index;
       button.type='button';button.title=heading.text||'未命名标题';
       const title=document.createElement('span');title.className='writing-outline-title';title.textContent=button.title;button.append(title);
       if(index===0&&heading.level===1&&document.querySelector('#composeTitle,#noteWindowTitle')?.textContent.trim()===button.title)button.classList.add('is-document-title');
       const slug=button.title.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}_\s-]/gu,'').replace(/\s/g,'-')||'section';
       let fragment=slug,n=0;
       while(slugs.has(fragment))fragment=slug+'-'+(++n);
       slugs.add(fragment);
       button.oncontextmenu=event=>{
         event.preventDefault();
         const copy=document.createElement('button');
         copy.popover='auto';copy.className='outline-copy';copy.textContent='复制章节链接（Markdown）';
         document.body.append(copy);copy.showPopover();
         const rect=button.getBoundingClientRect();
         copy.style.left=Math.max(4,Math.min(event.clientX||rect.left,innerWidth-copy.offsetWidth-6))+'px';
         copy.style.top=Math.max(4,Math.min(event.clientY||rect.bottom,innerHeight-copy.offsetHeight-6))+'px';
         copy.focus();
         copy.ontoggle=()=>{if(!copy.matches(':popover-open'))copy.remove();};
         copy.onclick=async()=>{
           try{await navigator.clipboard.writeText('['+button.title.replace(/[\\[\]]/g,'\\$&')+'](#'+fragment+')');copy.hidePopover();}
           catch{copy.textContent='复制失败，点击重试';}
         };
       };
       button.dataset.level=String(heading.level);
       button.style.paddingInlineStart=(10+(heading.level-1)*12)+'px';
       button.dataset.position=String(heading.pos);
       const name=heading.level+':'+heading.text,count=occurrences.get(name)||0;
       occurrences.set(name,count+1);button.dataset.key=name+':'+count;
       if(headings[index+1]?.level>heading.level){
         button.setAttribute('aria-expanded',String(!collapsed.has(button.dataset.key)));
         const disclosure=document.createElement('span');
         disclosure.className='writing-outline-disclosure';disclosure.setAttribute('aria-hidden','true');
         disclosure.innerHTML=window.memoIcons.down;button.prepend(disclosure);
       }
       button.onclick=event=>{
         if(event.target.closest('.writing-outline-disclosure')){
           if(collapsed.has(button.dataset.key))collapsed.delete(button.dataset.key);else collapsed.add(button.dataset.key);
           rememberFolds();fold();return;
         }
         if(editor.goToHeading(heading.pos)){
           if(filterHeading.value){
             filterHeading.value='';
             // Reveal the chosen heading even if a parent was folded before search.
             let level=heading.level;
             for(let i=index-1;i>=0&&level>1;i--){
               if(headings[i].level<level){
                 collapsed.delete(nav.children[i].dataset.key);level=headings[i].level;
               }
             }
             fold();
           }
           resume();jump={pos:heading.pos,top:scroller.scrollTop};anchor=position();mark();
           if(!docked())close();
           const content=root();
           if(content.id==='noteContent'){content.tabIndex=-1;content.focus({preventScroll:true});}
         }
       };
       nav.append(button);
     });
     fold();
     if(selected>=0)nav.children[Math.min(selected,headings.length-1)]?.focus();
   }
   welcome.hidden=nav.hidden||headings.length>0;mark();
 };
 const close=()=>{
   closePreview();
   rememberScroll();displayedKey=null;
   const previous=position();
   document.body.classList.remove('writing-outline-open');
   panel.hidden=true;syncRailLayout();toggle.setAttribute('aria-expanded','false');
   if(!element.hidden&&element.isContentEditable)editorView.focus();
   else toggle.focus({preventScroll:true});
   restore(previous);anchor=position();
 };
 const syncMode=()=>{syncMaterials();toggle.hidden=!document.body.classList.contains('long-writing');if(toggle.hidden){panel.hidden=true;if(document.body.classList.contains('writing-outline-open'))document.body.classList.remove('writing-outline-open');}if(panel.hidden)toggle.setAttribute('aria-expanded','false');syncRailLayout();};
 toggle.onclick=()=>{if(!enabled())return;if(!panel.hidden){close();return;}const previous=position();panel.hidden=false;document.body.classList.add('writing-outline-open');toggle.setAttribute('aria-expanded','true');restore(previous);anchor=position();showTab(!library.hidden,files?.side.hidden===false);(files?.side.hidden===false?fileTab:library.hidden?(nav.querySelector('[aria-current]')||nav.querySelector('button')||header.querySelector('button')):query).focus({preventScroll:true});};header.querySelector(':scope > button').onclick=close;
 nav.onkeydown=e=>{const buttons=[...nav.children].filter(button=>!button.hidden),index=buttons.indexOf(document.activeElement);let next;
 const button=buttons[index];
 if(button&&['ArrowLeft','ArrowRight'].includes(e.key)&&button.hasAttribute('aria-expanded')){
   e.preventDefault();
   if(e.key==='ArrowLeft')collapsed.add(button.dataset.key);else collapsed.delete(button.dataset.key);
   rememberFolds();fold();return;
 }if(e.key==='ArrowDown')next=Math.min(index+1,buttons.length-1);if(e.key==='ArrowUp')next=Math.max(index-1,0);if(e.key==='Home')next=0;if(e.key==='End')next=buttons.length-1;if(next!==undefined){e.preventDefault();buttons[next]?.focus();}};
 document.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229||libraryComposing||headingComposing||files?.composing||panel.hidden)return;
   if(docked()&&!panel.contains(event.target))return;
   if(document.querySelector('dialog[open],.writing-inline-field,.writing-window-tools[open],.writing-context-menu:not([hidden]),.writing-mention-list:not([hidden])'))return;
   if(!tools.hidden&&filterHeading.value&&(event.target===filterHeading||nav.contains(event.target))){
     event.preventDefault();event.stopImmediatePropagation();
     filterHeading.value='';fold();resume();mark();filterHeading.focus({preventScroll:true});return;
   }
   if(event.target.matches?.('input[type=search]')&&event.target.value)return;
   event.preventDefault();event.stopImmediatePropagation();close();
 },true);
 document.addEventListener('pointerdown',event=>{
   if(docked()||panel.hidden||document.querySelector('dialog[open]'))return;
   if(!panel.contains(event.target)&&!toggle.contains(event.target))close();
 });
 let usedSignature='',materialKey=contextKey();
 element.addEventListener('writing-document-change',()=>{clearTimeout(timer);if(!panel.hidden)timer=setTimeout(refresh,120);const key=contextKey();if(materialKey!==key){materialKey=key;closePreview();}const signature=getUsed().join(',');if(signature!==usedSignature){usedSignature=signature;if(!panel.hidden&&!library.hidden&&filter==='materials'&&!query.value.trim()&&!materialContext&&!previewSource)void loadLibrary();}});
 scroller.addEventListener('scroll',()=>{if(frame||!document.body.classList.contains('long-writing'))return;frame=requestAnimationFrame(()=>{frame=null;anchor=position();mark();});},{passive:true});
 new MutationObserver(syncMode).observe(document.body,{attributes:true,attributeFilter:['class']});syncMode();
 const previewReference=value=>{if(!enabled())return;const id=typeof value==='string'?value:value?.id;if(!id)return;if(panel.hidden)toggle.click();selectLibrary(true);void openMaterialPreview({id},value?.mention);};
 element.addEventListener('writing-preview-material',event=>previewReference(event.detail));
 return {toggle,close,refresh,previewReference};
}
