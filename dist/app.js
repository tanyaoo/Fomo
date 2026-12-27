(async () => {
'use strict';
const $ = s => document.querySelector(s);
const icons = {
notes:'<rect x="4" y="4" width="6" height="6" rx=".5"/><rect x="14" y="4" width="6" height="6" rx=".5"/><rect x="4" y="14" width="6" height="6" rx=".5"/><rect x="14" y="14" width="6" height="6" rx=".5"/>',
link:'<path d="m10 13 4-4m-6 6-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m0 2 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/>',
sparkles:'<path d="m10 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 2v5m-2-2h5M19 16v5m-2-2h5"/>',
calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2"/>',
shuffle:'<path d="M3 6h3c5 0 6 12 11 12h4m-4-4 4 4-4 4M3 18h3c2 0 3-2 5-6m3-4c1-1 2-2 3-2h4m-4-4 4 4-4 4"/>',
star:'<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4L2.8 9.7l6.4-.9z"/>',
search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
settings:'<path d="m9 3 1 2h4l1-2 3 2v3l3 2v4l-3 2v3l-3 2-1-2h-4l-1 2-3-2v-3l-3-2v-4l3-2V5z"/><circle cx="12" cy="12" r="3"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 2m0 3h.01"/>',
refresh:'<path d="M20 10a8 8 0 0 0-14-5L3 8m0-5v5h5M4 14a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',
sliders:'<path d="M3 7h9m5 0h4M3 17h4m5 0h9"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
list:'<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
ordered:'<path d="M9 6h12M9 12h12M9 18h12M3 4h1v4M3 11c3-1 3 2 0 3h3M3 17h3l-2 2h2v2H3"/>',
quote:'<path d="M4 6h6v7H4zM14 6h6v7h-6zM10 13c0 4-2 5-4 5m14-5c0 4-2 5-4 5"/>',
image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-7 5 6"/>',
send:'<path d="m4 4 17 8-17 8 3-8zm3 8h14"/>',
down:'<path d="m6 9 6 6 6-6"/>',
close:'<path d="m6 6 12 12M6 18 18 6"/>',
edit:'<path d="m16 3 5 5-12 12-6 1 1-6zM13 6l5 5"/>',
share:'<path d="M12 16V3m-4 4 4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
check:'<path d="m5 12 4 4L19 6"/>'
};
const icon = name => window.memoIcons[name] || window.memoIcons.notes;
function fillIcons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));}
fillIcons();
const KEY='fomo-replica-v1';
const previousStorageValue=(storage,currentKey,suffix)=>{try{const current=storage.getItem(currentKey);if(current)return current;const oldKey=Object.keys(storage).find(key=>key!==currentKey&&key.endsWith(suffix));return oldKey?storage.getItem(oldKey)||'':'';}catch{return'';}};
const desktop = window.memoDesktop;
const AI_MEMORY_KEY='fomo-ai-memory';
function readAiMemory(){try{const value=JSON.parse(localStorage.getItem(AI_MEMORY_KEY)||'{}');return value&&typeof value==='object'?value:{};}catch{return{};}}
function writeAiMemory(value){try{localStorage.setItem(AI_MEMORY_KEY,JSON.stringify(value||{}));}catch{}return value;}
window.FomoAiMemory={context:()=>{const value=readAiMemory();if(!value.connected||(!value.memory&&!value.user))return'';return `\n\n用户画像：\n${String(value.user||'').slice(0,2500)}\n\nAI 记忆档案：\n${String(value.memory||'').slice(0,5000)}`;}};

if(desktop){document.body.classList.add('desktop');document.title='Fomo';$('#search').placeholder='搜索笔记';$('.search-wrap kbd').hidden=true;$('.tag-heading>span').textContent='全部标签';}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tagsOf = MemoCore.tagsOf;
const dayKey=date=>{const d=new Date(date);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const stamp=d=>new Date(d).toLocaleString('sv-SE').replace('T',' ');
const timeOf=d=>new Date(d).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
function dayLabel(value){const d=new Date(value),today=new Date(),yesterday=new Date(today.getFullYear(),today.getMonth(),today.getDate()-1),key=dayKey(d);if(key===dayKey(today))return '今天';if(key===dayKey(yesterday))return '昨天';if(d.getFullYear()===today.getFullYear())return `${d.getMonth()+1}月${d.getDate()}日`;return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日`;}
function cardStamp(value){const d=new Date(value),pad=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;}
const uid=()=>crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2);
const newMemoId=(created=new Date())=>{const date=new Date(created);if(!Number.isFinite(date.getTime()))throw Error('笔记创建时间无效');const bytes=new Uint8Array(8);crypto.getRandomValues(bytes);return date.toISOString().slice(0,19).replace(/[-:T]/g,'')+'-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');};
let state, base, busy=false, uploads=0,attachmentRevision=0,imageReadProgress='',lastPersistConflict=false,saveFailed=false;
let tabId; try {tabId=previousStorageValue(sessionStorage,'fomo-tab-id','-tab-id'); if(!tabId){tabId=uid();}sessionStorage.setItem('fomo-tab-id',tabId);} catch {tabId=uid();}
if(desktop)tabId='desktop';
let legacy='';try{legacy=previousStorageValue(localStorage,KEY,'-replica-v1');if(legacy)localStorage.setItem(KEY,legacy);}catch{}
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
let titlebarState=null;
function syncTitlebar(){if(!desktop?.titlebarOverlay)return;const dark=document.body.classList.contains('dark'),dimmed=!!document.querySelector('dialog[open],.float-overlay.show'),imagePreview=!!document.querySelector('#lightbox[open]'),key=dark+':'+dimmed+':'+imagePreview;if(titlebarState===key)return;titlebarState=key;desktop.setTitlebarTheme(dark,dimmed,imagePreview).catch(()=>{titlebarState=null;});}
function applyTheme(){const theme=$('#dialog')?.open&&$('#themeInput')?$('#themeInput').value:state.theme,dark=theme==='dark'||(theme==='system'&&systemTheme.matches);document.body.classList.toggle('dark',dark);if(desktop?.titlebarOverlay){document.body.classList.add('native-titlebar');syncTitlebar();}window.MemoDisplay?.apply(state.display);}
if(desktop?.titlebarOverlay)new MutationObserver(syncTitlebar).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','class']});
systemTheme.addEventListener('change',()=>{if(state.theme==='system')applyTheme();});
try {state=await MemoStore.init(legacy);if(/^WriteBoom(?: |$)/.test(state.profile))state.profile=state.profile.replace(/^WriteBoom/,'Fomo');base=MemoCore.clone(state);} catch(error) {
 $('#memos').innerHTML='<div class="empty"><h3>数据暂时无法读取</h3><p>'+escape(error.message)+'。原始数据保留，请导出后检查，避免覆盖。</p><button id="recoverData" class="primary-button">导出原始数据</button></div>';$('#bootStatus')?.remove();
 $('#composer').hidden=true;$('#recoverData').textContent=desktop?'打开原始数据目录':'导出原始数据';$('#recoverData').onclick=()=>{if(desktop){desktop.openData().catch(e=>alert(e.message));return;}const url=URL.createObjectURL(new Blob([legacy||'{}'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='fomo-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};if(desktop)desktop.onClose(()=>desktop.finishClose(true));return;
}
if(window.FomoPreviewBridge?.readOnly){document.body.classList.add('preview-read-only');const previewEditor=$('#editor');previewEditor.setAttribute('contenteditable','false');previewEditor.setAttribute('aria-readonly','true');previewEditor.dataset.placeholder='现在的想法是...';$('#composer').querySelectorAll('button,input').forEach(control=>{control.disabled=true;});}
const TRASH_RETENTION_DAYS=30;
const writingEnabled=!!desktop?.expandWriting;
let includeLocal=true;
let writingScope=writingEnabled?'short':'all',libraryTab='all',libraryRevision=0;
if(writingEnabled){
 try{const last=localStorage.getItem('fomo.writingScope');if(['short','docs'].includes(last))writingScope=last;}catch{}
}
const scopeText={short:'笔记',docs:'文稿',all:'全部内容'};
const writingGlyph=(key)=>key==='doc'?'<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path fill-rule="evenodd" d="M4 1h8l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zm8 1.8V7h4L12 2.8zM6 10v1.4h8V10zm0 3.5v1.4h6v-1.4z"/></svg>':window.memoIcons[key];
const writingButton=(key,txt,icon='',cls='')=>'<button class="'+cls+'" data-writing="'+key+'">'+(icon?writingGlyph(icon):'')+txt+'</button>';
function setupWriting(){
 document.body.classList.add('writing-enabled');
 $('#editorExpandBtn').innerHTML=writingGlyph('expandWriting');
 const nav=$('.nav-all-row');
 const shortcuts=$('#quickFilters');
 nav.insertAdjacentHTML('afterbegin',writingButton('short','笔记','notes','nav-item writing-choice focus-notes'));
 const all=nav.querySelector('[data-view=all]');
 all.hidden=true;
 shortcuts.insertAdjacentHTML('afterbegin',writingButton('all','全部内容','notes'));
 shortcuts.insertAdjacentHTML('afterend','<div class="docs-entry">'+writingButton('docs','文稿','fileText','nav-item writing-choice')+'</div>');
 for(let n of document.querySelectorAll('.writing-choice')){let b=document.createElement('span');b.append(n.firstChild);n.prepend(b)}
 const review=document.querySelector('.main-nav [data-view=review]');
 const random=document.querySelector('.main-nav [data-view=random]');
 const reviewActions=document.createElement('details');
 reviewActions.className='focus-review';
 reviewActions.innerHTML='<summary class="nav-item">'+icon('sparkles')+'回顾</summary>';
 review.before(reviewActions);
 reviewActions.append(review,random,$('#aiInsight'));
 reviewActions.insertAdjacentHTML('beforeend','<button type="button" data-view="stats" class="nav-item">'+icon('calendar')+'记录统计</button>');
 const activity=document.createElement('details');
 activity.className='focus-activity';
 activity.innerHTML='<summary class="nav-item">近期记录</summary>';
 activity.append($('#sidebar .numbers'),$('#sidebar .activity-panel'));
 reviewActions.append(activity);
 activity.addEventListener('toggle',()=>{if(activity.open)scheduleHeatmapSync();});
 reviewActions.addEventListener('toggle',()=>{if(reviewActions.open&&activity.open)scheduleHeatmapSync();});
 reviewActions.addEventListener('click',event=>{
  if(event.target.closest('button[data-view],#aiInsight,button[data-day]'))reviewActions.open=false;
 });
 $('.topbar').insertAdjacentHTML('afterend','<nav id="scopebar" aria-label="文稿筛选与操作" hidden></nav>');
 window.addEventListener('resize',()=>dismissWritingMenu(true));
 $('#memos').addEventListener('scroll',()=>dismissWritingMenu(true),{passive:true});

 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-writing]');
  if(!button)return;
  event.preventDefault();event.stopImmediatePropagation();closeSearchMenu();
  const [action,id]=button.dataset.writing.split(':');
  try{
   if(['all','short','docs'].includes(action)){setView('all','',{writingScope:action});return;}
   if(action==='libraryMenu'){showWritingMenu(button);return;}
   if(action==='rowMenu'){showWritingMenu(button,id);return;}
   if(button.closest('#writingActions'))dismissWritingMenu(true);
   if(action==='scope'){if(!['all','short','docs'].includes(id))return;writingScope=id;try{localStorage.setItem('fomo.writingScope',writingScope);}catch{}libraryTab='all';pageSize=50;render();$('#memos').scrollTop=0;return;}
   if(action==='tab'){libraryTab=id;pageSize=50;render();$('#memos').scrollTop=0;return;}
   if(action==='resumeLocal'){await desktop.resumeLocal(id);return;}
   if(action==='localResult'){await desktop.openLocalResult(id);return;}
   if(action==='files'){await desktop.localWriting();return;}
   if(action==='new'){if(!await desktop.newDocument())toast('暂时无法新建文稿');return;}
   if(action==='organize'){organizeWriting();return;}
   if(action==='resume'){if(!await desktop.resumeWriting(id))toast('未能打开草稿');return;}
   const m=state.memos.find(m=>m.id===id&&!m.deleted);
   if(!m||busy)return;
   if(action==='open'){await desktop.openNote(id);return;}
   if(action==='expand'){await openWriting(m);return;}
   if(action==='fav'){m.starred=!m.starred;if(await persist()){render();document.querySelector('[data-writing="fav:'+CSS.escape(id)+'"]')?.focus({preventScroll:true});}return;}
   if(action==='demote')await changeForms([id],'note');
   if(action==='trashDoc')await trashMemo(m);
   if(action==='renameDoc')renameWriting(m);
   if(action==='exportDoc'){const name=MemoCore.documentTitle(m).replace(/[<>:"/\\|?*]/g,'_');download(name+'.md',MemoMarkdown.toMarkdown(m.html,{content:m.content,images:m.images||[]}),'text/markdown');}
  }catch(error){toast(error.message);}
 },true);
 desktop.onShowDocuments?.(()=>setView('all','',{writingScope:'docs'}));
 window.addEventListener('focus',()=>{if(isWritingList()&&!query)renderWriting(filtered());});
}
function isWritingList(){return writingEnabled&&writingScope==='docs'&&['tag','all'].includes(view);}
function writingShortcut(m){
 if(!writingEnabled||m.deleted||!['all','tag','starred','untagged'].includes(view))return '';
 const doc=MemoCore.isDocument(m),label=doc?'打开文稿':'展开写作';
 return '<button type="button" class="expand-note'+(doc?' is-document':'')+'" title="'+label+'" aria-label="'+label+'" data-writing="expand:'+escape(m.id)+'">'+writingGlyph(doc?'doc':'expandWriting')+'</button>';
}
async function openWriting(m){
 if(inlineDrafts.has(m.id)){activateInlineDraft(m.id);toast('已恢复原位草稿，请从编辑区展开写作');return;}
 try{
  if(MemoCore.isDocument(m))await desktop.openNote(m.id);
  else await desktop.expandWriting(m.id);
 }catch(error){toast(error.message);}
}
function dismissWritingMenu(restoreFocus=false){
 const menu=$('#writingActions');
 if(!menu?.matches(':popover-open'))return;
 const anchor=menu.anchor,focused=menu.contains(document.activeElement);
 menu.hidePopover();
 anchor?.setAttribute('aria-expanded','false');
 if(restoreFocus&&focused&&anchor?.isConnected)anchor.focus({preventScroll:true});
}
function showWritingMenu(anchor,id){
 let popover=$('#writingActions');
 if(!popover){
  popover=document.createElement('div');
  popover.id='writingActions';popover.className='docs-entry-menu writing-actions';popover.popover='auto';
  popover.setAttribute('role','menu');popover.setAttribute('aria-label','文稿操作');
  document.body.append(popover);
  popover.addEventListener('keydown',event=>{
   if(event.isComposing||event.keyCode===229)return;
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismissWritingMenu(true);return;}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
   const buttons=[...popover.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
   const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
   event.preventDefault();buttons[next]?.focus({preventScroll:true});
  });
  popover.addEventListener('toggle',event=>{
   if(event.newState==='closed'){popover.anchor?.setAttribute('aria-expanded','false');return;}
   popover.querySelector('button')?.focus({preventScroll:true});
  });
 }
 if(popover.matches(':popover-open')){
  const same=popover.anchor===anchor;dismissWritingMenu();
  if(same){anchor.focus();return;}
 }
 const actions=id?[
  ['renameDoc:'+id,'重命名','menuEdit'],['exportDoc:'+id,'导出 Markdown','fileText'],
  ['demote:'+id,'移回短笔记','compactWriting'],['trashDoc:'+id,'移到回收站','trash']
 ]:[['files','打开本地 Markdown','fileText'],['organize','整理历史文稿','notes']];
 popover.innerHTML=actions.map(([key,label,glyph])=>writingButton(escape(key),label,glyph,key.startsWith('trashDoc:')?'danger':'')).join('');
 for(const button of popover.querySelectorAll('button'))button.setAttribute('role','menuitem');
 popover.anchor=anchor;
 anchor.setAttribute('aria-expanded','true');
 popover.showPopover();
 const rect=anchor.getBoundingClientRect();
 const bottom=rect.bottom+popover.offsetHeight+8;
 popover.style.left=Math.max(8,Math.min(rect.right-popover.offsetWidth,innerWidth-popover.offsetWidth-8))+'px';
 popover.style.top=(bottom<=innerHeight?rect.bottom+4:Math.max(8,rect.top-popover.offsetHeight-4))+'px';
}
function renameWriting(memo){
 if(busy||editing===memo.id||inlineDrafts.has(memo.id)){toast('请先处理原位草稿');return;}
 const id=memo.id;
 modal('重命名文稿','<label for="writingRename">文稿名称</label><input id="writingRename" maxlength="80" value="'+escape(MemoCore.documentTitle(memo))+'"><div class="dialog-actions"><button id="cancelWritingRename">取消</button><button id="confirmWritingRename" class="primary-button">完成</button></div>');
 const field=$('#writingRename'),commit=$('#confirmWritingRename');
 $('#cancelWritingRename').onclick=()=>$('#dialog').close();
 commit.onclick=async()=>{
  const title=field.value.trim(),current=state.memos.find(m=>m.id===id&&!m.deleted&&MemoCore.isDocument(m));
  if(!title||busy||!current)return;
  const doc=document.createElement('template');doc.innerHTML=current.html||MemoEditor.plainHTML(current.content);
  let heading=doc.content.querySelector('h1');
  if(heading?.querySelector('a,img,input,code,[data-memo-id]')){toast('标题含有结构内容，请在长文编辑器中修改');return;}
  if(!heading){heading=document.createElement('h1');doc.content.prepend(heading);}
  heading.textContent=title;
  current.html=doc.innerHTML;
  current.content=MemoEditor.documentText(current.html);
  current.updated=new Date().toISOString();
  if(await persist()){$('#dialog').close();render();toast('文稿已重命名');}
 };
 field.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();commit.click();}};
 field.focus();field.select();
}
async function trashMemo(memo){
 if(busy||memo.deleted||editing===memo.id||inlineDrafts.has(memo.id)){toast('请先处理当前笔记的编辑');return;}
 memo.deleted=true;memo.deletedAt=new Date().toISOString();
 if(!await persist())return;
 const id=memo.id,label=MemoCore.isDocument(memo)?'文稿':'笔记';
 render();toast(label+'已移入回收站',async()=>{
  if(busy)return;
  const current=state.memos.find(item=>item.id===id&&item.deleted);
  if(!current)return;
  current.deleted=false;delete current.deletedAt;
  if(await persist()){render();toast('已恢复'+label);}
 });
}
function organizeWriting(){
 const candidates=active().filter(m=>!m.form&&(m.content.length>=500||/<h[1-6]\b/i.test(m.html)||/^#{1,6}\s/m.test(m.content)));
 const rows=candidates.map(m=>'<label><input type="checkbox" value="'+escape(m.id)+'"><span><strong>'+escape(MemoCore.documentTitle(m))+'</strong><small>'+escape(m.content.slice(0,100))+'</small></span></label>').join('');
 modal('整理历史文稿',rows?'<p>以下旧笔记含标题或达到 500 字。只将勾选的笔记归入文稿，保留原文、日期、标签和引用。</p><div class="writing-candidates">'+rows+'</div><div class="writing-confirm"><button id="selectWriting">全选</button><button disabled class="primary" id="confirmWriting">移入文稿</button></div>':'<p>没有待整理的历史长笔记。也可以在任意短笔记上选择「展开写作」。</p>');
 if(!rows)return;
 const inputs=[...document.querySelectorAll('.writing-candidates input')],confirm=$('#confirmWriting'),select=$('#selectWriting');
 const selected=()=>inputs.filter(b=>b.checked).map(b=>b.value);
 const update=()=>{const count=selected().length;confirm.disabled=!count;confirm.textContent=count?'移入文稿（'+count+'）':'移入文稿';select.textContent=count===inputs.length?'取消全选':'全选';};
 $('.writing-candidates').onchange=update;
 select.onclick=()=>{const checked=selected().length<inputs.length;inputs.forEach(b=>b.checked=checked);update();};
 confirm.onclick=async()=>{if(await changeForms(selected(),'document'))$('#dialog').close();};
}
async function changeForms(ids,form){
 if(busy||!ids.length)return false;
 if(ids.some(id=>editing===id||inlineDrafts.has(id))){toast('请先处理所选笔记的原位草稿');return false;}
 const targets=ids.map(id=>state.memos.find(m=>m.id===id&&!m.deleted));
 if(targets.some(m=>!m||(form==='document'?!!m.form:!MemoCore.isDocument(m)))){toast('分类已变化，请重新选择');return false;}
 const before=MemoCore.clone(state);
 targets.forEach(m=>m.form=form);
 if(!await persist())return false;
 const after=MemoCore.clone(state);
 render();toast(form==='document'?'已归入文稿':'已移回短笔记',()=>undoChange(before,after,'已撤销分类调整'));
 return true;
}
function writingRow(m,draft,lead=false,base=null){
 const title=draft?m.title:MemoCore.documentTitle(m),id=escape(m.id);
 const summary=draft?m.summary:m.content.slice(0,260).replace(title,'').trim();
 const stamp=cardStamp(m.updated||m.created);
 const hint=draft?stamp.slice(5):stamp.slice(0,10);
 const label=draft?(m.kind==='local'?'本地文件 · 草稿':m.baseId?'文稿 · 草稿':'新建草稿'):'';
 const action=draft&&m.kind==='local'?'resumeLocal:':draft&&m.kind==='compose'?'resume:':'open:';
 const source=base||m,sourceId=escape(source.id);
 const favorite=source.starred?'取消收藏':'收藏';
 return '<div class="docline'+(lead?' resume-line':'')+'"><button class="doc-open" data-writing="'+action+id+'">'+writingGlyph('doc')+'<span>'+(draft?'<span class="resume-meta">'+(lead?'继续写作　':'')+label+' · '+escape(hint)+'</span>':'')+'<strong>'+escape(title)+'</strong><small>'+escape(summary.replace(/\s+/g,' '))+'</small></span>'+(draft?'':'<time>'+escape(hint)+'</time>')+'</button>'+
 (draft&&!base?'':'<button class="docfav '+(source.starred?'chosen':'')+'" data-writing="fav:'+sourceId+'" title="'+favorite+'" aria-label="'+favorite+'">'+writingGlyph('star')+'</button><button class="docmore" data-writing="rowMenu:'+sourceId+'" title="文稿操作" aria-label="文稿操作" aria-haspopup="true" aria-expanded="false">'+icon('more')+'</button>')+'</div>';
}
function localMatches(container,revision){
 const section=document.createElement('section');
 section.className='local-matches';section.setAttribute('aria-label','本地文件');
 section.innerHTML='<div class="writing-sources" role="status">正在搜索本地文件名…</div>';
 container.append(section);
 desktop.searchLocal(query).then(result=>{
   if(!result||revision!==libraryRevision)return;
   const {rows,limited,skipped,roots}=result;
   section.firstElementChild.textContent=!roots?'还没有添加文件夹':rows.length?'本地文件 · '+rows.length+(limited?'，请缩小搜索范围':''):'没有匹配的本地文件名';
   if(skipped)section.firstElementChild.textContent+=' · '+skipped+' 个目录无法读取';
   if(!roots)section.insertAdjacentHTML('beforeend',writingButton('files','打开本地写作，添加文件夹','','local-add'));
   for(const row of rows){
     const line=document.createElement('div');
     line.className='docline local-result';
     line.innerHTML='<button class="doc-open" data-writing="localResult:'+row.id+'">'+writingGlyph('doc')+'<span><strong>'+escape(row.name)+'</strong><small>'+escape(row.location)+'</small></span></button>';
     section.append(line);
   }
 }).catch(error=>{section.textContent='本地文件搜索失败，'+error.message;});
}
function renderWriting(list){
 if(!writingEnabled)return;
 dismissWritingMenu();
 const revision=++libraryRevision,bar=$('#scopebar'),inTag=view==='tag'||dateFilter&&view==='all',lib=isWritingList()&&!inTag,root=view==='all'&&!dateFilter;
 document.body.classList.toggle('documentList',isWritingList());
 if(view==='all'&&!searchFilters.media){$('#viewTitle').textContent=scopeText[writingScope];$('#breadcrumbDivider').hidden=$('#breadcrumbHome').hidden=true;}
 for(const b of document.querySelectorAll('.writing-choice,.nav-all-row [data-view=all]')){
  const on=root&&!searchFilters.media&&((b.dataset.writing||'all')===writingScope||b.classList.contains('focus-notes')&&writingScope==='all');
  b.classList.toggle('active',on);b.setAttribute('aria-current',on?'page':'false');
 }
 bar.hidden=!(inTag||lib);
 bar.innerHTML=lib?['all','star','drafts'].map((t,i)=>writingButton('tab:'+t,['全部','收藏','草稿'][i],'',libraryTab===t?'on':'')).join('')+writingButton('new','新建文稿','plus','createDoc')+'<button type="button" class="docmore" data-writing="libraryMenu" aria-label="文稿区操作" title="文稿区操作" aria-haspopup="true" aria-expanded="false">'+icon('more')+'</button>':inTag?['all','short','docs'].map(t=>writingButton('scope:'+t,scopeText[t],'',writingScope===t?'on':'')).join(''):'';
 for(const b of bar.querySelectorAll('[data-writing^="tab:"],[data-writing^="scope:"]'))b.setAttribute('aria-pressed',String(b.classList.contains('on')));
 const offerLocal=lib&&libraryTab==='all'&&!!query&&!!desktop.searchLocal;
 if(!offerLocal&&desktop.searchLocal)desktop.searchLocal('').catch(()=>{});
 if(!isWritingList())return;
 const drafts=lib&&libraryTab==='drafts',star=lib&&libraryTab==='star';
 const items=drafts?[]:list.filter(m=>!star||m.starred).sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated));
 const rootList=$('#memos');
 const show=(rows,total,failures=0)=>{
  rootList.innerHTML=(failures?'<p>有 '+failures+' 份草稿无法读取，原文件已保留。</p>':'')+(rows||'<div class="empty"><h3>'+(query?'没有匹配的内容':drafts?'暂无草稿':star?'还没有收藏的文稿':'暂无文稿')+'</h3></div>')+(total>pageSize?'<button id="loadMore" class="load-more">加载更多</button>':'');
  if(offerLocal){
    const heading=$('#filterBar .querybar-left');
    heading.classList.add('writing-sources');
    heading.innerHTML='<span class="querybar-count" role="status">文稿正文（'+total+'）</span><label><input type="checkbox">本地文件名</label>';
    const box=heading.querySelector('input');box.checked=includeLocal;
    box.onchange=()=>{
      includeLocal=box.checked;
      if(includeLocal){rootList.querySelector('.empty')?.remove();localMatches(rootList,revision);}
      else{rootList.querySelector('.local-matches')?.remove();desktop.searchLocal('').catch(()=>{});if(!total)rootList.innerHTML='<div class="empty"><h3>没有匹配的文稿</h3></div>';}
    };
    if(!total&&includeLocal)rootList.querySelector('.empty')?.remove();
    if(includeLocal)localMatches(rootList,revision);
  }
  if($('#loadMore'))$('#loadMore').onclick=()=>{pageSize+=50;render(true);};
  $('#listSubtitle').textContent='共 '+total+' 篇'+(drafts?'草稿':'文稿');
 };
 const ordinary=()=>show(items.slice(0,pageSize).map(m=>writingRow(m,false)).join(''),items.length);
 if(offerLocal)rootList.querySelector('.local-matches')?.remove();
 if(!rootList.querySelector('.docline'))rootList.innerHTML='<div class="empty">正在读取文稿…</div>';
 desktop.writingDrafts(drafts||offerLocal?query:'',drafts?Math.max(60,pageSize):0).then(result=>{
  if(revision!==libraryRevision)return;
  if(drafts)show(result.rows.slice(0,pageSize).map(m=>writingRow(m,true)).join(''),result.total,result.failed);
  else{
   const byId=new Map(items.map(m=>[m.id,m])),seen=new Set(),recent=[];
   for(const row of result.rows||[]){
     if(row.kind==='local'?!!query:!row.longMode)continue;
     const key=row.baseId||row.id;
     if(seen.has(key)||((!lib||star)&&!byId.has(key)))continue;
     seen.add(key);recent.push({row,base:byId.get(key),draft:true});
   }
   for(const row of items)if(!seen.has(row.id))recent.push({row});
   recent.sort((a,b)=>Date.parse(b.row.updated||b.row.created)-Date.parse(a.row.updated||a.row.created));
   show(recent.slice(0,pageSize).map(({row,draft,base},i)=>writingRow(row,draft,draft&&i===0&&lib&&!star,base)).join(''),recent.length,result.failed);
  }
 }).catch(error=>{if(revision!==libraryRevision)return;if(drafts)rootList.textContent='无法读取草稿：'+error.message;else ordinary();});
}

let view='all',activeTag='',query='',dateFilter='',anniversaryFilter=false,appliedFilterPreset='',sortMode='created',sortAscending=false,noteSource='all',editing='',editingBase=null,draftImages=[],draftAudio='',newDraft={content:'',html:'',images:[],audio:''},randomCurrent='',randomGraph=null,randomNodeSeq=0,randomPan={x:0,y:0},randomZoom=1,searchFilters={starred:false,noTags:false,from:'',to:'',media:'',include:'',exclude:''};
let statsMonth=(()=>{const date=new Date();return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');})(),statsPickerYear=null;
const statsTreeCollapsed=new Set();
const statsTreemapPath=[];
let referencePrefill=false;
let zenModeEnabled=false;try{zenModeEnabled=localStorage.getItem('writeboom-zen-mode')==='1';}catch{}
function syncZenFocus(){const focused=!!composer?.contains(document.activeElement)&&!$('#dialog')?.open;document.body.classList.toggle('zen-focus',!!zenModeEnabled&&focused);}

let draftRefs=[],annotationOf='',draftEditHistory=[],checkpointTimer=null,caretTimer=null,suggestionIndex=-1,suggestionSignature='',dismissedSuggestion='',suppressInitialTagSuggestions=false;
let lastPersistError='';
let pageSize=50,reflectionOf='',searchComposeOpen=false,searchReturnScroll=null,overviewCollapsed=false,annotationDrafts=Object.create(null);try{overviewCollapsed=localStorage.getItem('memo-flow-overview-collapsed')==='true';}catch{}
let searchTimer=null,searchHistoryTimer=null,searchComposing=false,lastSearchRender='',searchHistory=[];try{const h=JSON.parse(localStorage.getItem('writeboom-search-history')||'[]');if(Array.isArray(h))searchHistory=[...new Set(h.filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))].slice(0,10);}catch{}
let lightboxImages=[],lightboxIndex=0,lightboxZoom=1,lightboxZoomTarget=1,lightboxZoomFrame=0,lightboxOrigin=null,lightboxDrag=null;

const expanded=new Set(),collapsedTags=new Set();let openMenu='',renamingTag='',knownTagParents=null,hasSavedTagFolds=false;let imageView='gallery';try{if(localStorage.getItem('fomo-image-view')==='list')imageView='list';}catch{}
try{const saved=localStorage.getItem('memo-flow-collapsed-tags');hasSavedTagFolds=saved!==null;const folds=JSON.parse(saved||'[]');if(Array.isArray(folds))folds.filter(t=>typeof t==='string').forEach(t=>collapsedTags.add(t));const known=JSON.parse(localStorage.getItem('memo-flow-known-tag-parents')||'null');if(Array.isArray(known))knownTagParents=new Set(known.filter(t=>typeof t==='string'));}catch{}
function rememberTagFolds(){try{localStorage.setItem('memo-flow-collapsed-tags',JSON.stringify([...collapsedTags]));}catch{}}
function rememberTagParents(){try{localStorage.setItem('memo-flow-known-tag-parents',JSON.stringify([...knownTagParents]));}catch{}}
function reconcileTagParents(tags){const parents=new Set();for(const tag of tags){const parts=tag.split('/');for(let i=1;i<parts.length;i++)parents.add(parts.slice(0,i).join('/'));}const first=knownTagParents===null;if(first)knownTagParents=new Set();let changed=first;for(const parent of parents)if(!knownTagParents.has(parent)){knownTagParents.add(parent);if((!first||!hasSavedTagFolds)&&!(view==='tag'&&activeTag.startsWith(parent+'/')))collapsedTags.add(parent);changed=true;}if(changed){rememberTagParents();rememberTagFolds();}}
function tagHasCollapsedAncestor(tag){const parts=tag.split('/');for(let i=1;i<parts.length;i++){if(collapsedTags.has(parts.slice(0,i).join('/')))return true;}return false;}
function applyTagFoldVisibility(){const searching=!!$('#tagSearch').value.trim();for(const row of document.querySelectorAll('#tags .tag-row')){const tag=row.dataset.tagPath;if(!tag)continue;row.classList.toggle('is-fold-hidden',!searching&&tagHasCollapsedAncestor(tag));}}

function visibleSidebarTags(tags,query){if(!query)return tags;const matches=tags.filter(t=>t.toLocaleLowerCase().includes(query));return tags.filter(t=>matches.some(match=>match===t||match.startsWith(t+'/')||t.startsWith(match+'/')));}
const active=()=>state.memos.filter(m=>!m.deleted);
const allTags=()=>[...new Set([...state.extraTags,...active().flatMap(m=>tagsOf(m.content))].flatMap(t=>t.split('/').map((_,i)=>t.split('/').slice(0,i+1).join('/'))))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
const channel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('fomo-replica-updates'):null;
async function refreshState(){if(busy)return;try{const latest=MemoCore.validate(await MemoStore.readState());if(busy)return;state=latest;base=MemoCore.clone(state);render();}catch(e){toast('读取失败：'+e.message);}}
if(channel)channel.onmessage=refreshState;
if(window.FomoPreviewBridge){let previewRefreshTimer;const refreshPreview=()=>{clearTimeout(previewRefreshTimer);if(busy||editing||document.activeElement?.closest('#composer,[contenteditable]')){previewRefreshTimer=setTimeout(refreshPreview,1000);return;}refreshState();};window.addEventListener('fomo-preview-state-change',refreshPreview);}
async function persist(editBase=null){if(busy)return false;lastPersistConflict=false;busy=true;const desired=MemoCore.clone(state),before=MemoCore.clone(base);if(editBase){const i=before.memos.findIndex(m=>m.id===editBase.id);if(i>=0)before.memos[i]=editBase;}
 try{state=await MemoStore.save(before,desired);base=MemoCore.clone(state);channel?.postMessage('saved');try{localStorage.setItem('fomo-change',uid());}catch{}return true;}
 catch(e){lastPersistError=String(e?.message||e);lastPersistConflict=String(e.message).includes('其他窗口');state=MemoCore.clone(base);toast(e.name==='QuotaExceededError'?'存储空间不足，草稿保留，请先导出备份':e.message,null,{error:true});return false;}
 finally{busy=false;}
}
let draftWrites=Promise.resolve(),draftPending=0,draftFailed=false,draftTimer=null,draftRecoveryBlocked=false;
function rememberAnnotationDraft(){if(annotationOf&&!editing)annotationDrafts[annotationOf]=captureDraft();}
function syncSaveStatusVisibility(){const row=$("#saveStatusRow");if(!row)return;row.hidden=!saveFailed&&!$("#draftStatus").textContent.trim()&&!$("#noteStatus").textContent.trim()&&$("#retryDraft").hidden&&$("#retrySaveMemo").hidden;}
function queueDraft(){if(draftRecoveryBlocked){draftFailed=true;return;}rememberAnnotationDraft();clearTimeout(draftTimer);draftTimer=null;const value={editing,editingBase,newDraft:MemoCore.clone(newDraft),inlineDrafts:Object.fromEntries(inlineDrafts),annotationDrafts:MemoCore.clone(annotationDrafts),current:captureDraft()};try{sessionStorage.setItem('fomo-draft-v2',JSON.stringify(value));}catch{}draftPending++;$('#draftStatus').textContent='';$('#draftStatus').dataset.state='pending';$('#draftStatus').classList.remove('is-error');$('#retryDraft').hidden=true;draftWrites=draftWrites.then(()=>MemoStore.draft(tabId,value)).then(()=>{draftFailed=false;}).catch(()=>{draftFailed=true;toast('草稿备份失败，请及时保存或复制内容',null,{error:true});}).finally(()=>{draftPending--;if(!draftPending){$('#draftStatus').textContent=draftFailed?'草稿备份失败':'';$('#draftStatus').dataset.state=draftFailed?'error':'saved';$('#draftStatus').classList.toggle('is-error',draftFailed);$('#retryDraft').hidden=!draftFailed;syncSaveStatusVisibility();const status=$('#annotationStatus');if(status?.textContent==='正在备份批注草稿…')status.textContent=draftFailed?'批注草稿备份失败，请复制内容后重试':'批注草稿已备份';}});}
window.addEventListener('beforeunload',e=>{if(draftRecoveryBlocked)return;if(draftTimer){queueDraft();}if(draftPending||draftFailed){e.preventDefault();e.returnValue='';}});
function toast(message,undo,options){window.MemoFeedback.show(message,undo?()=>busy?false:undo():undefined,options);}
if(desktop){desktop.onShowMain?.(()=>{if(editor===document.activeElement||editor.contains(document.activeElement))document.activeElement.blur();});desktop.onFocusEditor(()=>{if($('#dialog').open)$('#dialog').close();setView('all');editor.focus();});desktop.onSettings(()=>settings());desktop.onClose(async()=>{
 if(draftRecoveryBlocked){await desktop.finishClose(true);return;}
 let frozen=false,timer;const deadline=Date.now()+25000;
 try{while(busy||uploads){if(Date.now()>deadline)throw Error('操作尚未完成');await new Promise(resolve=>setTimeout(resolve,25));}
 busy=true;frozen=true;richEditor.setEditable(false);clearTimeout(caretTimer);checkpointDraft();queueDraft();
 await Promise.race([draftWrites,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('草稿保存超时')),Math.max(1,deadline-Date.now()));})]);
 await desktop.finishClose(!draftFailed);
 }catch{await desktop.finishClose(false);}finally{clearTimeout(timer);if(frozen){busy=false;richEditor.setEditable(!draftRecoveryBlocked);}}
});}
function setView(next,tag='',options={}){
 const originScope=writingScope,originTab=libraryTab;
 writingScope=options.writingScope||'all';libraryTab='all';
 if(next==='all'&&writingEnabled)try{localStorage.setItem('fomo.writingScope',writingScope);}catch{}
 if(['review','random'].includes(next)&&!['review','random'].includes(view))discoveryOrigin={...captureDiscoveryOrigin(),writingScope:originScope,libraryTab:originTab};else if(!['review','random'].includes(next))discoveryOrigin=null;if(next==='tag'){if(!window.MemoTagSidebar?.searching())$('#tagSearch').value='';[...collapsedTags].filter(t=>tag.startsWith(t+'/')).forEach(t=>collapsedTags.delete(t));rememberTagFolds();}pageSize=50;noteSource='all';view=next;activeTag=tag;dateFilter='';anniversaryFilter=false;appliedFilterPreset='';query='';$('#search').value='';lastSearchRender='';clearTimeout(searchTimer);searchTimer=null;searchFilters={starred:false,noTags:false,from:'',to:'',media:'',include:'',exclude:''};openMenu='';renamingTag='';searchComposeOpen=false;searchReturnScroll=null;$('#tagMenu').hidePopover();if(next==='random')pickRandom(options.randomStartId);if($('#dialog').open)$('#dialog').close();render();$('#memos').scrollTop=0;closeSidebar();window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
let discoveryOrigin=null;
function captureDiscoveryOrigin(){return {view,activeTag,query,dateFilter,anniversaryFilter,appliedFilterPreset,searchFilters:MemoCore.clone(searchFilters),noteSource,sortMode,sortAscending,pageSize,scroll:$('#memos').scrollTop,focus:document.activeElement};}
function endDiscovery(){const origin=discoveryOrigin;discoveryOrigin=null;if(!origin){setView('all');return;}writingScope=origin.writingScope||'all';libraryTab=origin.libraryTab||'all';view=origin.view;activeTag=origin.activeTag;query=origin.query;dateFilter=origin.dateFilter;anniversaryFilter=!!origin.anniversaryFilter;appliedFilterPreset=origin.appliedFilterPreset||'';searchFilters=origin.searchFilters;noteSource=origin.noteSource;sortMode=origin.sortMode;sortAscending=origin.sortAscending;pageSize=origin.pageSize;lastSearchRender=query;$('#search').value=query;render();$('#memos').scrollTop=origin.scroll;if(origin.focus?.isConnected&&!origin.focus.closest('[inert]'))origin.focus.focus({preventScroll:true});}
const RANDOM_MIN_NOTES=15,RANDOM_MIN_CHILDREN=5,RANDOM_MAX_CHILDREN=10,RANDOM_ANIMATION_MS=400;
function randomActive(){return active();}
function resetRandomState(){randomGraph=null;randomNodeSeq=0;randomCurrent='';randomPan={x:0,y:0};randomZoom=1;}
function pickRandom(startId=''){resetRandomState();const list=randomActive();if(list.length<RANDOM_MIN_NOTES)return;const memo=list.find(item=>item.id===startId)||list[Math.floor(Math.random()*list.length)],node={uid:randomNodeSeq++,id:memo.id,parentUid:null,children:[],depth:0,expanded:false,similarity:0,x:0,y:0,dx:0,dy:0};randomGraph={nodes:[node],rootUid:node.uid,focusedUid:node.uid};randomCurrent=memo.id;expandRandomNode(node,false);}
function startRandomWalk(id){const memo=state.memos.find(item=>item.id===id&&!item.deleted),count=randomActive().length;if(!memo){toast('这条笔记暂不可用');return false;}if(count<RANDOM_MIN_NOTES){toast(`需至少 ${RANDOM_MIN_NOTES} 条笔记才能开启随机漫步`);return false;}setView('random','',{randomStartId:id});return true;}
// Search text is cached per memo; in-place edits bump updated, and the content/length guard covers unsaved mutations.
const searchTextCache=new WeakMap();
function searchTextOf(m){const cached=searchTextCache.get(m);if(cached&&cached.updated===m.updated&&cached.content===m.content&&cached.images===(m.images?.length||0))return cached.text;const text=MemoCore.searchText(m).toLocaleLowerCase();searchTextCache.set(m,{updated:m.updated,content:m.content,images:m.images?.length||0,text});return text;}
const searchEscape=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const orderedSearchTerms=value=>[...new Set(value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean))].sort((a,b)=>b.length-a.length);
const searchTerms=()=>orderedSearchTerms(query);
function markSearch(root,terms){if(!terms.length)return;const pattern=new RegExp('('+terms.map(searchEscape).join('|')+')','giu');const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(node){return node.parentElement?.closest('a,button,code,pre')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT;}});const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);for(const node of nodes){const text=node.textContent;pattern.lastIndex=0;if(!pattern.test(text))continue;const fragment=document.createDocumentFragment();let cursor=0,match;pattern.lastIndex=0;while((match=pattern.exec(text))){if(match.index>cursor)fragment.append(text.slice(cursor,match.index));const mark=document.createElement('mark');mark.className='search-hit';mark.textContent=match[0];fragment.append(mark);cursor=match.index+match[0].length;if(!match[0].length)pattern.lastIndex++;}if(cursor<text.length)fragment.append(text.slice(cursor));node.replaceWith(fragment);}}
function filtered(){let list=state.memos.filter(m=>view==='trash'?m.deleted:!m.deleted);
 if(['tag','all'].includes(view)&&writingScope!=='all'&&!(query&&writingScope==='short'))list=list.filter(m=>MemoCore.isDocument(m)===(writingScope==='docs'));
 if(noteSource!=='all')list=list.filter(m=>MemoCore.sourceOf(m)===noteSource);
 if(view==='tag')list=list.filter(m=>tagsOf(m.content).some(t=>t===activeTag||t.startsWith(activeTag+'/')));
 if(view==='starred')list=list.filter(m=>m.starred);
 if(view==='untagged')list=list.filter(m=>!tagsOf(m.content).length);
 if(view==='random')list=list.filter(m=>m.id===randomCurrent);
 if(view==='review'){list=list.filter(m=>dayKey(m.created)<dayKey(new Date()));const r=state.review;if(r.period!=='all'){const from=new Date(),day=from.getDate();from.setDate(1);from.setMonth(from.getMonth()-Number(r.period));from.setDate(Math.min(day,new Date(from.getFullYear(),from.getMonth()+1,0).getDate()));list=list.filter(m=>new Date(m.created)>=from);}if(r.noTags)list=list.filter(m=>!tagsOf(m.content).length);if(r.include)list=list.filter(m=>tagsOf(m.content).some(t=>t===r.include||t.startsWith(r.include+'/')));if(r.exclude)list=list.filter(m=>!tagsOf(m.content).some(t=>t===r.exclude||t.startsWith(r.exclude+'/')));}
 let searchScores=null;
 if(query){const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);searchScores=new Map();list=list.filter(m=>{const text=searchTextOf(m);return terms.every(term=>text.includes(term));});for(const m of list){const text=searchTextOf(m);let score=0;for(const term of terms){let index=text.indexOf(term),hits=0;while(index>=0&&hits<20){hits++;index=text.indexOf(term,index+term.length);}score+=hits*2;if(text.startsWith(term))score+=6;if(text.includes('#'+term))score+=4;}searchScores.set(m,score);}}
 if(mediaFilters(searchFilters.media).includes('images'))list=list.filter(m=>m.images.length);if(mediaFilters(searchFilters.media).includes('links'))list=list.filter(m=>MemoCore.hasLinks(m));if(mediaFilters(searchFilters.media).includes('voice'))list=list.filter(m=>!!m.audio);if(searchFilters.include)list=list.filter(m=>filterTagValues(searchFilters.include).some(wanted=>tagsOf(m.content).some(t=>t===wanted||t.startsWith(wanted+'/'))));if(searchFilters.exclude)list=list.filter(m=>!filterTagValues(searchFilters.exclude).some(wanted=>tagsOf(m.content).some(t=>t===wanted||t.startsWith(wanted+'/'))));
 if(dateFilter)list=list.filter(m=>dayKey(m.created)===dateFilter);
 if(anniversaryFilter){const today=dayKey(new Date());list=list.filter(m=>{const day=dayKey(m.created);return day.slice(5)===today.slice(5)&&day.slice(0,4)<today.slice(0,4);});}
 if(searchFilters.starred)list=list.filter(m=>m.starred);
 if(searchFilters.noTags)list=list.filter(m=>!tagsOf(m.content).length);
 if(searchFilters.from)list=list.filter(m=>dayKey(m.created)>=searchFilters.from);
 if(searchFilters.to)list=list.filter(m=>dayKey(m.created)<=searchFilters.to);
 if(view==='review')return MemoCore.daily(list,dayKey(new Date()),state.review.count);if(view==='random')return list.filter(m=>m.id===randomCurrent);if(searchScores)return list.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||searchScores.get(b)-searchScores.get(a)||new Date(b.created)-new Date(a.created));return list.sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(sortAscending?1:-1)*(new Date(a[sortMode])-new Date(b[sortMode])));
}
function inline(text){
 let html='',cursor=0;for(const match of MemoCore.tokens(text)){html+=escape(text.slice(cursor,match.index));const raw=match[0],url=raw.startsWith('http')?raw.replace(/[.,!?;:，。！？；：)）\]】}]+$/,'') :raw,trailing=raw.slice(url.length),tag=MemoCore.normalizeTag(raw.slice(1)),memoId=MemoCore.memoIdFromToken(raw);html+=raw[0]==='#'&&MemoCore.validTag(tag)?`<button class="tag-link" data-tag="${escape(tag)}">#${escape(tag)}</button>`:memoId?`<a href="fomo://note/${escape(memoId)}" data-memo-id="${escape(memoId)}" class="memo-token">MEMO&gt;</a>`:raw.startsWith('http')?`<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(url)}</a>`:escape(raw);html+=escape(trailing);cursor=match.index+raw.length;}return html+escape(text.slice(cursor));
}
function markdownMedia(m){return (m.audio?'\n\n[语音附件](\x3c'+m.audio+'\x3e)':'')+(m.video?'\n\n[视频附件](\x3c'+m.video+'\x3e)':'');}
function contentHTML(content){const lines=content.split('\n');let result='',list='';for(const line of lines){const type=/^[-*] /.test(line)?'ul':/^\d+[.)] /.test(line)?'ol':'';if(type){if(list!==type){if(list)result+=`</${list}>`;result+=type==='ol'?`<ol start="${parseInt(line,10)}">`:'<ul>';list=type;}result+=`<li>${inline(line.replace(/^([-*]|\d+[.)]) /,''))}</li>`;}else{if(list){result+=`</${list}>`;list='';}result+=line.startsWith('> ')?`<blockquote>${inline(line.slice(2))}</blockquote>`:`<p>${line?inline(line):'<br>'}</p>`;}}if(list)result+=`</${list}>`;return result;}
function cleanHTML(html){return MemoMarkup.clean(html);}
function cardContentHTML(m,terms=[]){const html=richHTML(m,terms);if(!m.content.trim()){const holder=document.createElement('div');holder.innerHTML=html;if(!holder.textContent.trim()&&!holder.querySelector('a,ul,ol,hr'))return '';}return html;}
function tokenizeMemos(html){
 const holder=document.createElement('div');holder.innerHTML=html;
 holder.querySelectorAll('a[href]').forEach(link=>{
  const href=link.getAttribute('href')||'',id=MemoCore.memoIdFromToken(href);
  if(id){const source=MemoCore.resolveRef(state.memos,id);link.dataset.memoId=id;link.className='memo-reference-link';link.textContent='';const title=source?'查看关联笔记：'+(source.content||'').replace(/\s+/g,' ').slice(0,80):'查看关联笔记';link.setAttribute('aria-label',title);link.title=title;return;}
  if(!/^https?:\/\//i.test(href)||!/^https?:\/\//i.test(link.textContent.trim()))return;try{link.textContent=new URL(href).hostname+'...';link.className='blank-memo-link';}catch{}
 });
 return holder.innerHTML;
}
function annotationEditorDraft(m){
 if(!m?.annotationOf)return m;
 const id=m.annotationOf,url=`fomo://note/${id}`,prefix=`关联自：${url}`;
 let normalized=MemoMarkup.referenceBody(m),content=String(normalized.content||''),html=normalized.html||contentHTML(content);
 const tokenRE=/https?:\/\/[^\s<>]+|(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]+/g;
 content=content.replace(tokenRE,token=>MemoCore.memoIdFromToken(token)===id?'':token).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').replace(/^\s+/, '');
 const template=document.createElement('template');template.innerHTML=cleanHTML(html);
 template.content.querySelectorAll('a[href]').forEach(link=>{if(MemoCore.memoIdFromToken(link.getAttribute('href'))===id)link.remove();});
 for(const block of [...template.content.querySelectorAll('p,div')])if(!block.textContent.trim()&&!block.querySelector('img,hr,a,ul,ol'))block.remove();
 html=`<p>关联自：${escape(url)}</p>${template.innerHTML||'<p></p>'}`;
 return {...m,content:prefix+(content?`\n${content}`:''),html,annotationOf:id,referencePrefill:true};
}
function memoDisplayCount(m){if(m.annotationOf){const draft=annotationEditorDraft(m),prefix=`关联自：fomo://note/${m.annotationOf}`;return draft.content.slice(prefix.length).trim().length;}if(!MemoCore.refsOf(m).length)return MemoCore.memoWordCount(m);const html=m.html||contentHTML(m.content).replace(/<button[^>]*>(.*?)<\/button>/g,'$1');return MemoEditor.displayText(html,id=>MemoCore.resolveRef(state.memos,id)).trim().length;}
function legacyReferenceHTML(m){
 if(!m.references?.length)return m;
 const id=m.references.find(value=>typeof value==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(value));
 if(!id)return m;
 const content=String(m.content||'').replace(/(?:关联自|引用)\s*[↗➜→]\s*\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?/g,`fomo://note/${id}`);
 return content===m.content?m:{...m,content,html:''};
}
function richHTML(m,terms=[]){m=legacyReferenceHTML(MemoMarkup.referenceBody(m));if(!m.html){if(!terms.length)return tokenizeMemos(contentHTML(m.content));const plain=document.createElement('template');plain.innerHTML=contentHTML(m.content);markSearch(plain.content,terms);return tokenizeMemos(plain.innerHTML);}const template=document.createElement('template');template.innerHTML=cleanHTML(m.html);const walker=document.createTreeWalker(template.content,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())if(!walker.currentNode.parentElement?.closest('a,code,pre'))nodes.push(walker.currentNode);nodes.forEach(node=>{const temp=document.createElement('template');temp.innerHTML=inline(node.textContent,false);node.replaceWith(temp.content);});if(terms.length)markSearch(template.content,terms);return tokenizeMemos(template.innerHTML);}
const editor=$('#editor');
const profileSignature=document.createElement('span');profileSignature.id='profileSignature';profileSignature.className='profile-signature';profileSignature.hidden=true;profileSignature.setAttribute('aria-hidden','true');$('#profile .brand-name').append(profileSignature);
const composer=$('#composer'),composerHome=document.createComment('new-note-composer');composer.before(composerHome);
let composerPlaceholder=null,topComposerHeight=null;
// Inactive inline drafts are snapshots of the live editor. Only the focused
// editor owns ProseMirror; switching cards restores the matching snapshot.
const inlineDrafts=new Map();
function rememberInlineDraft(){if(!editing)return;inlineDrafts.set(editing,{base:MemoCore.clone(editingBase),draft:captureDraft()});}
function inactiveInlinePreview(id){
 const entry=inlineDrafts.get(id);if(!entry)return '';
 const copy=composer.cloneNode(true),body=copy.querySelector('#editor');
 copy.removeAttribute('id');copy.classList.add('inline-composer','is-expanded','inactive-inline-composer');copy.classList.remove('is-focused');
 copy.querySelector('#selectionToolbar')?.remove();copy.querySelector('#tagSuggestions')?.remove();
 if(body){body.innerHTML=entry.draft.html?cleanHTML(entry.draft.html):MemoEditor.plainHTML(entry.draft.content||'');body.removeAttribute('contenteditable');body.classList.add('note-editor','inline-preview-editor');}
 const attachments=copy.querySelector('#attachments');if(attachments)attachments.innerHTML=(entry.draft.images||[]).map((src,i)=>`<div class="attachment"><img src="${escape(src)}" alt="待保存的图片 ${i+1}"></div>`).join('');
 const cancel=copy.querySelector('#cancelEdit'),save=copy.querySelector('#saveMemo'),count=copy.querySelector('#charCount');if(cancel){cancel.hidden=false;cancel.dataset.inlineAction='cancel';}copy.querySelector('#cancelCompose')?.remove();if(save){save.dataset.inlineAction='save';save.disabled=!(entry.draft.content||'').trim()&&!entry.draft.images?.length&&!entry.draft.audio;save.querySelector('#saveMemoLabel')?.remove();}if(count){count.classList.add('inline-preview-count');count.textContent=String((entry.draft.content||'').trim().length)+' 字';}
 copy.querySelectorAll('.format-tools button').forEach(button=>{if(button.id)button.dataset.inlineControl=button.id;else if(button.dataset.format)button.dataset.inlineFormat=button.dataset.format;});
 copy.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
 copy.querySelectorAll('button,input,textarea,select').forEach(node=>{node.tabIndex=-1;});
 copy.setAttribute('aria-label','点击继续编辑');return copy.outerHTML;
}
function activateInlineDraft(id,options={}){
 if(!inlineDrafts.has(id)||busy||uploads||richEditor.isComposing())return false;
 if(editing)rememberInlineDraft();else if(annotationOf)return false;else newDraft=captureDraft();
 const entry=inlineDrafts.get(id);inlineDrafts.delete(id);editing=id;editingBase=MemoCore.clone(entry.base);inlinePreviousCard=null;
 restoreEditor(entry.draft);$('#cancelEdit').hidden=false;$('#cancelEdit').textContent='取消';if($('#detailEditSlot')&&$('#dialog').open)syncComposer();else if(options.fromDetail&&!composer.closest('#memos')){newDraft=captureDraft();syncComposer();}else if(composer.closest('#memos'))syncComposer();else render();richEditor.focus();queueDraft();return true;
}
document.addEventListener('pointerdown',event=>{if(event.target.closest?.('.inactive-inline-card'))event.preventDefault();},true);
document.addEventListener('click',event=>{const card=event.target.closest?.('.inactive-inline-card');if(!card)return;event.preventDefault();event.stopPropagation();const id=card.dataset.id,button=event.target.closest?.('button'),action=button?.dataset.inlineAction,control=button?.dataset.inlineControl,format=button?.dataset.inlineFormat,body=card.querySelector('.inline-preview-editor'),position=body&&body.contains(event.target)?doubleClickPosition(event,body):null;if(button?.disabled)return;if(action==='cancel'){if(busy||uploads)return;const memo=state.memos.find(item=>item.id===id);if(!memo)return;inlineDrafts.delete(id);const t=document.createElement('template');t.innerHTML=memoHTML(memo);const replacement=t.content.firstElementChild;card.replaceWith(replacement);measureCards(replacement);queueDraft();return;}if(activateInlineDraft(id)){if(position)richEditor.focusTextBlock(position.index,position.offset);if(action==='save')saveMemo();else if(control)document.getElementById(control)?.click();else if(format)composer.querySelector(`[data-format="${CSS.escape(format)}"]`)?.click();}},true);
document.addEventListener('pointerdown',event=>{if(event.target.closest?.('.composer-snapshot'))event.preventDefault();},true);
document.addEventListener('click',event=>{if(!event.target.closest?.('.composer-snapshot')||!editing||busy||uploads||richEditor.isComposing())return;event.preventDefault();event.stopPropagation();rememberInlineDraft();editing='';editingBase=null;inlinePreviousCard=null;draftEditHistory=[];$('#cancelEdit').hidden=true;const draft=MemoCore.clone(newDraft);newDraft={content:'',html:'',images:[],audio:''};restoreEditor(draft);render();resetComposerExpansion();richEditor.focus();queueDraft();},true);
let composerPreviousExpanded=null;
let inlinePreviousCard=null;
function mountComposer(){
 const inline=!!editing;
 const referenceSlot=$('#dialog').open?($('#detailEditSlot')||annotationOf&&$('#referenceComposerSlot')):null;
 if(inline&&!referenceSlot&&composer.parentElement&&!composer.closest('#memos')&&!composerPlaceholder&&!composer.hidden){
  const topDraft=newDraft||{},hasTopDraft=!!String(topDraft.content||'').trim()||!!topDraft.images?.length||!!topDraft.audio;
  composerPreviousExpanded=topComposerHeight===null?hasTopDraft:composer.classList.contains('is-expanded');
  composerPlaceholder=composer.cloneNode(true);const phBody=composerPlaceholder.querySelector('#editor');
  if(phBody){phBody.innerHTML=topDraft.html?cleanHTML(topDraft.html):MemoEditor.plainHTML(topDraft.content||'');phBody.dataset.empty=String(!String(topDraft.content||'').trim());phBody.classList.add('composer-snapshot-editor');phBody.style.removeProperty('height');phBody.style.removeProperty('min-height');phBody.style.removeProperty('max-height');}
  const attachments=composerPlaceholder.querySelector('#attachments');if(attachments)attachments.innerHTML=(topDraft.images||[]).map((src,i)=>`<div class="attachment"><img src="${escape(src)}" alt="待保存的图片 ${i+1}"></div>`).join('');
  composerPlaceholder.removeAttribute('id');composerPlaceholder.classList.add('composer-snapshot');composerPlaceholder.classList.remove('inline-composer','is-focused','is-editor-expanded');composerPlaceholder.classList.toggle('is-expanded',composerPreviousExpanded);if(topComposerHeight!==null){composerPlaceholder.style.height=topComposerHeight+'px';composerPlaceholder.style.minHeight='0';composerPlaceholder.style.boxSizing='border-box';}else composerPlaceholder.style.removeProperty('height');
  for(const selector of ['#cancelEdit','#selectionToolbar','#tagSuggestions','#formatPopover','#editorExpandWrap','#saveStatusRow'])composerPlaceholder.querySelector(selector)?.remove();
  const cancelTop=composerPlaceholder.querySelector('#cancelCompose'),saveTop=composerPlaceholder.querySelector('#saveMemo');if(cancelTop)cancelTop.hidden=!hasTopDraft;if(saveTop)saveTop.disabled=!hasTopDraft;
  const count=composerPlaceholder.querySelector('#charCount');if(count)count.textContent='';
  phBody?.removeAttribute('contenteditable');composerPlaceholder.querySelectorAll('button,input,textarea,select').forEach(el=>el.tabIndex=-1);composerPlaceholder.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));composerPlaceholder.setAttribute('aria-label','点击继续记录');composerHome.after(composerPlaceholder);
 }
 if((!inline||referenceSlot)&&composerPlaceholder){composer.classList.add('composer-restoring');composerPlaceholder.remove();composerPlaceholder=null;topComposerHeight=null;requestAnimationFrame(()=>requestAnimationFrame(()=>composer.classList.remove('composer-restoring')));}
 composer.classList.toggle('inline-composer',inline);editor.setAttribute('aria-label',inline?'修改笔记':'记录想法');
 if(referenceSlot){if(composer.parentElement!==referenceSlot)referenceSlot.append(composer);if(editor.previousElementSibling!==$('#reflectionBanner'))editor.before($('#reflectionBanner'));composer.hidden=false;}
 else if(inline){let slot=[...document.querySelectorAll('#memos [data-edit-slot]')].find(el=>el.dataset.editSlot===editing);if(!slot){const card=document.createElement('article');card.className='memo inline-edit-card';card.dataset.id=editing;slot=document.createElement('div');slot.dataset.editSlot=editing;card.append(slot);$('#memos').prepend(card);}if(composer.parentElement!==slot)slot.append(composer);composer.hidden=false;}
 else{if($('#reflectionBanner').previousElementSibling!==editor)editor.after($('#reflectionBanner'));if(composer.previousSibling!==composerHome)composerHome.after(composer);}
}
function editAnchor(){const card=[...$('#memos').querySelectorAll('.memo')].find(el=>el.dataset.id===editing);return card?{id:editing,top:card.getBoundingClientRect().top}:null;}
function restoreEditAnchor(anchor){if(!anchor)return;const scroller=$('#memos'),card=[...scroller.querySelectorAll('.memo')].find(el=>el.dataset.id===anchor.id);if(!card)return;scroller.scrollTop+=card.getBoundingClientRect().top-anchor.top;const bounds=scroller.getBoundingClientRect(),rect=card.getBoundingClientRect();if(rect.bottom<=bounds.top+28)scroller.scrollTop+=rect.top-bounds.top-12;}
function positionInlineSuggestions(){const menu=$('#tagSuggestions');if(menu.hidden){menu.style.position='';menu.style.left='';menu.style.top='';menu.style.width='';menu.style.maxHeight='';return;}if(composer.hidden){menu.style.position='';return;}if(menu.dataset.kind==='tag'){const request=richEditor.queryAtCursor();if(request?.kind==='tag'){menu.style.position='fixed';menu.style.width='max-content';menu.style.maxWidth=Math.max(0,innerWidth-24)+'px';menu.style.maxHeight=(innerHeight<=400?Math.min(260,innerHeight*.6):260)+'px';const point=MemoMarkup.tagPopupPosition(richEditor.positionRect(request.from),menu.offsetWidth,menu.offsetHeight,innerWidth,innerHeight);menu.style.left=point.left+'px';menu.style.top=point.top+'px';return;}}const r=richEditor.caretRect?.()||editor.getBoundingClientRect(),below=Math.max(0,innerHeight-r.bottom-14),above=Math.max(0,r.top-14),opensBelow=below>=Math.min(menu.scrollHeight,260)||below>=above;menu.style.position='fixed';menu.style.width=menu.dataset.kind==='reference'?Math.min(380,innerWidth<=500?innerWidth*.9:innerWidth-24)+'px':'max-content';menu.style.maxWidth=Math.max(0,innerWidth-24)+'px';menu.style.maxHeight=Math.max(0,Math.min(menu.dataset.kind==='tag'?260:innerHeight<=500?innerHeight*.6:450,opensBelow?below:above))+'px';menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.left))+'px';menu.style.top=Math.max(8,opensBelow?r.bottom+6:r.top-menu.offsetHeight-6)+'px';}
document.addEventListener('scroll',positionInlineSuggestions,true);window.addEventListener('resize',positionInlineSuggestions);
document.addEventListener('pointerdown',event=>{const bar=$('#selectionToolbar');if(bar&&!editor.contains(event.target)&&!bar.contains(event.target))bar.hidden=true;},true);
editor.addEventListener('blur',event=>{if(!$('#selectionToolbar')?.contains(event.relatedTarget))$('#selectionToolbar').hidden=true;});
function updateSelectionToolbar(){const bar=$('#selectionToolbar');if(!bar)return;const rect=richEditor?.selectionRect?.();if(!rect||document.activeElement!==editor||richEditor.isComposing()||!$('#formatPopover').hidden||!$('#tagSuggestions').hidden){bar.hidden=true;return;}bar.hidden=false;const width=bar.offsetWidth,height=bar.offsetHeight,left=Math.max(8,Math.min(innerWidth-width-8,(rect.left+rect.right)/2-width/2));let top=rect.top-height-8;if(top<8)top=rect.bottom+8;bar.style.left=left+'px';bar.style.top=top+'px';syncFormatState();}
// Thumb length reflects the visible fraction of the scrollable note list.
{
 const list=$('#memos'),shell=$('.app-shell'),thumb=document.createElement('div');
 thumb.id='memoScrollThumb';thumb.className='memo-scroll-thumb';thumb.tabIndex=0;thumb.setAttribute('role','scrollbar');thumb.setAttribute('aria-label','滚动笔记列表');thumb.setAttribute('aria-controls','memos');thumb.setAttribute('aria-orientation','vertical');thumb.setAttribute('aria-valuemin','0');thumb.setAttribute('aria-valuemax','100');shell.append(thumb);
 let timer=null,frame=0,dragging=false;
 const hideLater=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!dragging&&!thumb.matches(':hover'))thumb.classList.remove('visible');},1100);};
 const reveal=()=>{if(thumb.hidden)return;thumb.classList.add('visible');hideLater();};
 function update(){
  frame=0;const track=list.clientHeight,scrollHeight=list.scrollHeight,max=scrollHeight-track,overflow=getComputedStyle(list).overflowY,hidden=max<=1||track<=0||!['auto','scroll'].includes(overflow);
  if(hidden){thumb.hidden=true;return;}
  const scrollTop=list.scrollTop,rect=list.getBoundingClientRect(),parent=shell.getBoundingClientRect(),height=Math.min(track,Math.max(24,track*track/scrollHeight)),travel=Math.max(0,track-height),ratio=Math.max(0,Math.min(1,scrollTop/max));
  // Five-pixel thumb plus its 4px hit slop / 5px focus outline must fit the viewport.
  const desiredLeft=rect.right+(list.matches('.memo-list')&&!['review','random'].includes(view)?5:-7),viewportLeft=Math.max(0,Math.min(desiredLeft,document.documentElement.clientWidth-10));
  thumb.hidden=false;thumb.style.height=height+'px';thumb.style.left=(viewportLeft-parent.left)+'px';thumb.style.top=(rect.top-parent.top+ratio*travel)+'px';thumb.setAttribute('aria-valuenow',String(Math.round(ratio*100)));
 }
 const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
 list.addEventListener('scroll',()=>{update();reveal();},{passive:true});list.addEventListener('wheel',reveal,{passive:true});list.addEventListener('mouseenter',reveal);list.addEventListener('load',schedule,true);
 thumb.addEventListener('pointerenter',()=>{clearTimeout(timer);reveal();});thumb.addEventListener('pointerleave',hideLater);
 thumb.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;event.preventDefault();dragging=true;clearTimeout(timer);thumb.classList.add('visible','dragging');thumb.setPointerCapture(event.pointerId);
  const startY=event.clientY,start=list.scrollTop;
  const move=e=>{const max=list.scrollHeight-list.clientHeight,travel=list.clientHeight-thumb.offsetHeight;list.scrollTop=Math.max(0,Math.min(max,start+(travel>0?(e.clientY-startY)/travel*max:0)));update();};
  const end=()=>{if(!dragging)return;dragging=false;thumb.classList.remove('dragging');thumb.removeEventListener('pointermove',move);thumb.removeEventListener('pointerup',end);thumb.removeEventListener('pointercancel',end);thumb.removeEventListener('lostpointercapture',end);window.removeEventListener('pointerup',end,true);window.removeEventListener('mouseup',end,true);window.removeEventListener('blur',end);hideLater();};
  thumb.addEventListener('pointermove',move);thumb.addEventListener('pointerup',end);thumb.addEventListener('pointercancel',end);thumb.addEventListener('lostpointercapture',end);window.addEventListener('pointerup',end,true);window.addEventListener('mouseup',end,true);window.addEventListener('blur',end);
 });
 thumb.addEventListener('keydown',event=>{const delta={ArrowDown:40,ArrowUp:-40,PageDown:list.clientHeight*.9,PageUp:-list.clientHeight*.9};if(event.key==='Home')list.scrollTop=0;else if(event.key==='End')list.scrollTop=list.scrollHeight;else if(event.key in delta)list.scrollTop+=delta[event.key];else return;event.preventDefault();reveal();});
 thumb.addEventListener('focus',reveal);thumb.addEventListener('blur',hideLater);
 new ResizeObserver(schedule).observe(list);new MutationObserver(schedule).observe(list,{childList:true,subtree:true,characterData:true});window.addEventListener('resize',schedule);update();
}

$('#memos').addEventListener('scroll',()=>{$('#selectionToolbar').hidden=true;});window.addEventListener('resize',()=>{$('#selectionToolbar').hidden=true;});
const richEditor=MemoEditor.create(editor,{
 imageSource:index=>draftImages[index]||'',
 resolveReference:id=>MemoCore.resolveRef(state.memos,id),
 onChange:()=>{suppressInitialTagSuggestions=false;dismissedSuggestion='';updateEditor();suggestTags();syncFormatState();scheduleCheckpoint();},onSelection:()=>{suggestTags();syncFormatState();updateSelectionToolbar();clearTimeout(caretTimer);if(document.activeElement===editor&&!richEditor.isComposing())caretTimer=setTimeout(()=>{if(!busy)queueDraft();},300);},
 onFiles:files=>addImages(files),onMessage:toast,
 onKeyDown:event=>{if(event.isComposing||event.keyCode===229)return false;const suggestions=$('#tagSuggestions'),buttons=[...suggestions.querySelectorAll('button')];if(!suggestions.hidden&&buttons.length){if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();suggestionIndex=suggestionIndex<0?(event.key==='ArrowDown'?0:buttons.length-1):(suggestions.dataset.kind==='tag'?Math.max(0,Math.min(buttons.length-1,suggestionIndex+(event.key==='ArrowDown'?1:-1))):(suggestionIndex+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length);buttons.forEach((button,i)=>{button.setAttribute('aria-selected',String(i===suggestionIndex));button.classList.toggle('selected',i===suggestionIndex);});editor.setAttribute('aria-activedescendant',buttons[suggestionIndex].id);buttons[suggestionIndex].scrollIntoView({block:'nearest'});return true;}if((event.key==='Enter'&&suggestionIndex>=0||event.key==='Tab')&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();buttons[Math.max(0,suggestionIndex)].click();return true;}if(event.key==='Escape'){event.preventDefault();hideSuggestions(true);return true;}}if(event.key==='Escape'&&annotationOf&&!editing&&$('#dialog').open){event.preventDefault();cancelEditing();return true;}if((event.ctrlKey||event.metaKey||event.shiftKey)&&event.key==='Enter'){event.preventDefault();saveMemo();return true;}return false;}
});
Object.defineProperty(editor,'value',{get:()=>richEditor.getText(),set:value=>richEditor.setText(value)});
const leaveComposer=()=>{if(composer.contains(document.activeElement))return;composer.classList.remove('is-focused');syncEditorExpand();syncZenFocus();};
const expandComposer=()=>{composer.classList.add('is-focused','is-expanded');syncEditorExpand();if(zenModeEnabled&&!$('#dialog').open)document.body.classList.add('zen-focus');};
editor.addEventListener('pointerdown',expandComposer);editor.addEventListener('focus',expandComposer);editor.addEventListener('blur',()=>setTimeout(leaveComposer,0));composer.addEventListener('focusin',expandComposer);composer.addEventListener('focusout',()=>setTimeout(leaveComposer,0));
function syncEditorExpand(){const wrap=$('#editorExpandWrap'),button=$('#editorExpandBtn');if(!wrap||!button)return;const allowed=(writingEnabled||innerWidth>780)&&(composer.classList.contains('is-focused')||writingEnabled&&editing)&&(!editing||writingEnabled)&&!annotationOf&&!['trash','stats','review','random'].includes(view);wrap.hidden=!allowed;if(!allowed)return;const detachable=!!desktop?.detachComposer,expanded=!detachable&&composer.classList.contains('is-editor-expanded');wrap.dataset.mode=detachable?'detach':'expand';wrap.classList.toggle('is-expanded',expanded);const label=writingEnabled?'展开写作':detachable?'在新窗口打开':expanded?'收起编辑区':'展开编辑区';button.title=label;button.setAttribute('aria-label',label);}
async function detachComposerDraft(){if(busy||uploads||!desktop?.detachComposer)return;if(richEditor.isComposing()||annotationOf)return;if(draftAudio&&!editing){toast('语音草稿暂不支持转到独立窗口，原内容已保留');return;}if(reflectionOf&&!editing){toast('联想草稿暂不支持转到独立窗口，原内容已保留');return;}const draftValue=()=>{const {selection,...draft}=captureDraft();return JSON.stringify(draft);},original=draftValue(),payload={content:editor.value,html:editorHTML(),images:editorImages()};const button=$('#editorExpandBtn');button.disabled=true;try{const id=editing;
 if(writingEnabled){
  payload.selection=richEditor.getSelection();
  payload.references=[...draftRefs];
  const opened=id?await desktop.expandWriting(id,{...payload,base:editingBase}):await desktop.newDocument(payload);
  if(!opened||editing!==id||draftValue()!==original){toast('当前输入仍保留在这里');return;}
  if(id){cancelEditing();return;}
 }
 const result=writingEnabled?{ok:true}:await desktop.detachComposer(payload);if(!result?.ok){toast(result?.reason==='compose-open'?'请先保存或关闭已打开的新建笔记窗口':result?.reason==='compose-draft'?'已打开先前的草稿；当前输入仍保留在这里':'草稿未能转到新窗口，原内容已保留');return;}if(draftValue()!==original){toast('新窗口已打开，期间修改的草稿仍保留在这里');return;}newDraft={content:'',html:'',images:[],audio:'',references:[]};restoreEditor(newDraft);queueDraft();render();syncComposer();toast('草稿已在新窗口打开');}catch(error){toast(error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/,''));}finally{button.disabled=false;syncEditorExpand();}}
function resetComposerExpansion(){const restored=!editing&&composerPreviousExpanded!==null?composerPreviousExpanded:null;if(restored!==null)composerPreviousExpanded=null;composer.classList.toggle('is-expanded',restored??(!!editor.value.trim()||!!richEditor.getImageIndexes().length||!!draftAudio||!!editing||!!annotationOf||!!reflectionOf));syncEditorExpand();}

document.addEventListener('focusin',syncZenFocus);document.addEventListener('focusout',()=>setTimeout(syncZenFocus,0));window.addEventListener('blur',()=>setTimeout(syncZenFocus,0));composer.addEventListener('pointerdown',()=>setTimeout(syncZenFocus,0));$('#dialog').addEventListener('close',()=>setTimeout(syncZenFocus,0));
function syncFormatState(){document.querySelectorAll('[data-format]').forEach(b=>b.setAttribute('aria-pressed',String(!!richEditor.isActive(b.dataset.format))));}
function composeRefs(){return [...new Set([...draftRefs,...richEditor.getReferenceIds(),reflectionOf,referencePrefill?'':annotationOf].filter(id=>id&&id!==editing&&(!referencePrefill||id!==annotationOf)))];}
function captureDraft(){return {reflectionOf,annotationOf,referencePrefill,references:composeRefs(),history:MemoCore.clone(draftEditHistory),content:editor.value,html:editorHTML(),images:editorImages(),audio:draftAudio,selection:richEditor.getSelection()};}
function checkpointDraft(){
 clearTimeout(checkpointTimer);checkpointTimer=null;if(!editing)return;
 const saved=state.memos.find(m=>m.id===editing);if(!saved)return;
 const document={content:editor.value,html:editorHTML(),images:editorImages(),audio:draftAudio,references:composeRefs()};
 const last=draftEditHistory.at(-1)||{content:saved.content,html:saved.html,images:saved.images,audio:saved.audio||'',references:MemoCore.refsOf(saved)};
 if(['content','html','images','audio','references'].every(key=>JSON.stringify(document[key])===JSON.stringify(last[key])))return;
 draftEditHistory.push(MemoCore.snapshot({...document,updated:new Date().toISOString()}));draftEditHistory=draftEditHistory.slice(-50);queueDraft();
}
function scheduleCheckpoint(){if(editing&&!checkpointTimer&&!richEditor.isComposing())checkpointTimer=setTimeout(checkpointDraft,2000);}
function linkMemo(id,range){
 const m=state.memos.find(m=>m.id===id&&!m.deleted);if(!m||id===editing){toast('不能引用当前笔记或已移除的笔记');return;}
 if(composeRefs().length>=200&&!composeRefs().includes(id)){toast('一条笔记最多引用 200 条');return;}
 const returnToAnnotation=!!annotationOf;$('#dialog').close();if(returnToAnnotation)openAnnotationDialog();richEditor.insertReference(m,range);$('#tagSuggestions').hidden=true;editor.setAttribute('aria-expanded','false');editor.removeAttribute('aria-activedescendant');editor.focus();
}
function openAnnotationDialog(){modal('批注','<div id="referenceComposerSlot"></div>');$('#dialog').classList.add('reference-compose-dialog');syncComposer();}
function startAnnotation(id){
 if(draftRecoveryBlocked){toast('请先恢复草稿后再编辑');return;}const m=MemoCore.resolveRef(state.memos,id);if(!m||m.deleted)return;id=m.id;
 if(editing||annotationOf){toast('请先保存或取消当前编辑');return;}
 newDraft=captureDraft();if($('#dialog').open)$('#dialog').close();setView('all');
 const recovered=MemoCore.annotationDraft(id,annotationDrafts[id]);restoreEditor(recovered||{content:'',html:'',images:[],annotationOf:id,references:[id]});
 openAnnotationDialog();
 $('#cancelEdit').hidden=false;$('#cancelEdit').textContent='取消';editor.focus();if(!recovered)richEditor.focusTextBlock(1,0);
}
async function loadHistory(id,revision,{keepOpen=false,historyBase=null}={}){
 const m=state.memos.find(m=>m.id===id&&!m.deleted);if(!m||busy)return false;
 if(editing===id)checkpointDraft();else{if(!editMemo(m))return false;if(historyBase?.id===id)editingBase=MemoCore.clone(historyBase);}
 const restored=MemoCore.restoreVersion(m,revision);
 restoreEditor({...restored,audio:m.audio||'',annotationOf:m.annotationOf||'',references:MemoCore.refsOf(restored),history:[...draftEditHistory]});
 editor.focus();if(!keepOpen){$('#dialog').close();toast('已载入历史版本，点击保存后生效；当前编辑已保留在草稿历史');}return true;
}
async function restoreHistoryCommit(id,revision,historyBase){if(!await loadHistory(id,revision,{keepOpen:true,historyBase}))return false;await saveMemo();const restored=!editing&&!saveFailed;if(restored&&$('#dialog').open)$('#dialog').close();return restored;}
function editorHTML(){return MemoEditor.imageDocument(richEditor,draftImages).html;}
function editorImages(){return MemoEditor.imageDocument(richEditor,draftImages).images;}
function restoreEditor(draft){
 if(draft?.annotationOf&&!draft.referencePrefill)draft=annotationEditorDraft(draft);
 attachmentRevision++;
 saveFailed=false;$('#retrySaveMemo').hidden=true;
 dismissedSuggestion='';hideSuggestions();clearTimeout(caretTimer);
 clearTimeout(checkpointTimer);checkpointTimer=null;
 const valid=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(id);
 reflectionOf=valid(draft.reflectionOf)?draft.reflectionOf:'';annotationOf=valid(draft.annotationOf)?draft.annotationOf:'';const draftSource=(/^关联自：((?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]{1,100}|https?:\/\/[^/\s]+\/mine\/\?(?:[^\s#]*&)?memo_id=[a-zA-Z0-9_-]{1,100})/.exec(String(draft.content||''))||[])[1];referencePrefill=!!annotationOf&&(draft.referencePrefill===true||MemoCore.memoIdFromToken(draftSource)===annotationOf);
 draftEditHistory=[];try{if(Array.isArray(draft.history))draftEditHistory=MemoCore.validate({memos:[{id:editing||'draft',content:'',created:new Date().toISOString(),history:draft.history}]}).memos[0].history||[];}catch{toast('部分草稿历史无法读取，正文仍然保留');}
 draftRefs=[...new Set((Array.isArray(draft.references)?draft.references:[]).filter(id=>valid(id)&&id!==editing))];
 draftImages=[...(draft.images||[])];draftAudio=typeof draft.audio==='string'&&/^data:audio\/(?:webm|ogg|mp4|mpeg|wav);base64,[a-zA-Z0-9+/=]+$/.test(draft.audio)?draft.audio:'';richEditor.setHTML(MemoEditor.prepareImages(draft.html||MemoEditor.plainHTML(draft.content||''),draftImages),{resolveReferences:!!editing||!!annotationOf});
 const embedded=richEditor.getReferenceIds();draftRefs=draftRefs.filter(id=>!embedded.includes(id));
 renderAttachments();
 if(draft.selection)richEditor.restoreSelection(draft.selection);
}
function measureCards(onlyCard=null){
 const records=[];
 for(const article of onlyCard?[onlyCard]:document.querySelectorAll('#memos>.memo')){
  if(article.classList.contains('inline-edit-card')||article.classList.contains('gallery-card'))continue;
  const content=article.querySelector('.memo-content'),footer=article.querySelector('.memo-footer'),id=article.dataset.id;
  content.id='memo-body-'+id;content.classList.remove('collapsed','has-hidden-before','no-hidden-after');content.scrollTop=0;
  records.push({content,footer,id});
 }
 // Batch layout reads and writes across cards to avoid repeated full-list reflows.
 for(const r of records){r.scrollHeight=r.content.scrollHeight;r.long=state.display?.collapseNotes&&view!=='review'&&r.scrollHeight>161;r.open=expanded.has(r.id);}
 for(const r of records){
  const {content,footer,id,long,open}=r;content.classList.toggle('collapsed',long&&!open);
  let button=footer.querySelector('.expand-button');if(long&&!button){button=document.createElement('button');button.className='expand-button';button.dataset.action='expand';footer.prepend(button);}
  if(!long&&button){button.remove();button=null;}if(button){button.textContent=open?'收起':'展开';button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-controls',content.id);}
  footer.classList.toggle('has-detail',long||view==='trash');
 }
 for(const r of records){const hit=r.long&&!r.open&&query?r.content.querySelector('.search-hit'):null;if(hit){const offset=hit.getBoundingClientRect().top-r.content.getBoundingClientRect().top;if(offset>=124)r.targetScroll=Math.max(0,offset-60);}}
 for(const r of records)if(r.targetScroll!==undefined)r.content.scrollTop=r.targetScroll;
 for(const r of records){
  const {content,long,open}=r;r.scrollTop=content.scrollTop;const bounds=content.getBoundingClientRect();r.links=[...content.querySelectorAll('button,a')].map(link=>{const rect=link.getBoundingClientRect();return {link,hidden:long&&!open&&(rect.bottom>bounds.bottom||rect.top<bounds.top)};});
 }
 for(const r of records){
  const {content,long,open,scrollTop}=r;if(long&&!open&&query){content.classList.toggle('has-hidden-before',scrollTop>0);content.classList.toggle('no-hidden-after',r.scrollHeight-scrollTop<=161);}
  for(const {link,hidden} of r.links){if(hidden){if(!link.hasAttribute('data-card-tab'))link.dataset.cardTab=link.getAttribute('tabindex')??'';link.tabIndex=-1;}else if(link.hasAttribute('data-card-tab')){const old=link.dataset.cardTab;if(old)link.setAttribute('tabindex',old);else link.removeAttribute('tabindex');delete link.dataset.cardTab;}}
 }
}
const cardFoldAnimations=new Map();
const cardReducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
cardReducedMotion.addEventListener?.('change',event=>{if(event.matches)for(const animation of cardFoldAnimations.values())animation.finish();});
function cancelCardFold(content){
 const previous=cardFoldAnimations.get(content);if(previous){cardFoldAnimations.delete(content);previous.cancel();}content.style.removeProperty('overflow');content.style.removeProperty('max-height');
}
function animateCardFold(content,from,to,fromScroll=0,toScroll=0){
 cancelCardFold(content);
 if(!content.animate||matchMedia('(prefers-reduced-motion: reduce)').matches||Math.abs(from-to)<1)return;
 content.style.overflow='hidden';content.style.maxHeight='none';const animation=content.animate([{height:from+'px'},{height:to+'px'}],{duration:250,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'});cardFoldAnimations.set(content,animation);
 let frame=0;if(fromScroll!==toScroll){const tick=()=>{if(cardFoldAnimations.get(content)!==animation)return;const progress=animation.effect.getComputedTiming().progress;if(progress!==null)content.scrollTop=fromScroll+(toScroll-fromScroll)*progress;frame=requestAnimationFrame(tick);};content.scrollTop=fromScroll;frame=requestAnimationFrame(tick);}
 const finish=()=>{if(cardFoldAnimations.get(content)!==animation)return;cardFoldAnimations.delete(content);cancelAnimationFrame(frame);content.scrollTop=toScroll;content.style.removeProperty('overflow');content.style.removeProperty('max-height');animation.cancel();$('#memos').dispatchEvent(new Event('scroll'));};animation.onfinish=finish;animation.oncancel=finish;
}
function memoListHTML(rows,gallery=$('#memos').classList.contains('gallery-view')){
 return rows.map(m=>{const html=memoHTML(m,false);return gallery?html.replace('<article class="memo ','<article class="memo gallery-card '):html;}).join('');
}
let windowResizeTimer=0;
window.addEventListener('resize',()=>{clearTimeout(windowResizeTimer);windowResizeTimer=setTimeout(()=>{windowResizeTimer=0;measureCards();if(view==='random')layoutRandomGraph({fit:true,animate:false});},120);});
function annotationSourceHTML(m){if(!m.annotationOf)return {parent:'',preview:''};const source=state.memos.find(note=>note.id===m.annotationOf);if(!source)return {parent:'<div class="annotation-parent is-missing"><span>关联自：</span><span>原笔记暂不可用</span></div>',preview:'<div class="annotation-source is-missing"><span class="ref-arrow" aria-hidden="true">'+icon('linkedMemo')+'</span><span>关联笔记暂不可用</span></div>'};if(source.deleted)return {parent:'<button class="annotation-parent" data-action="annotation-source" aria-label="查看批注来源"><span>关联自：</span><span class="memo-token">'+icon('external')+'</span></button>',preview:''};const summary=dayKey(source.created)+': '+(source.content.replace(/\s+/g,' ').trim()||'图片笔记')+(source.deleted?'（回收站）':''),preview=escape(summary).replace(/#([^\s#<]+)/g,'<span class="source-tag">#$1</span>');return {parent:'<button class="annotation-parent" data-action="annotation-source" aria-label="查看批注来源" title="'+escape(summary)+'"><span>关联自：</span><span class="memo-token">'+icon('external')+'</span>'+(source.deleted?'<span class="source-state">回收站</span>':'')+'</button>',preview:`<button class="annotation-source" data-action="annotation-source" title="${escape(summary)}"><span class="ref-arrow" aria-hidden="true">${icon('linkedMemo')}</span><span>${preview}</span></button>`};}
let referenceHover=null;
document.addEventListener('pointerover',event=>{const link=event.target.closest?.('.memo-content .memo-reference-link');if(!link||link.contains(event.relatedTarget))return;const memo=MemoCore.resolveRef(state.memos,link.dataset.memoId);if(!memo)return;referenceHover?.remove();link.removeAttribute('title');const panel=document.createElement('div');panel.className='reference-hover-preview';panel.textContent=memo.content||'图片笔记';document.body.append(panel);referenceHover=panel;const anchor=link.getBoundingClientRect(),rect=panel.getBoundingClientRect(),margin=12;panel.style.left=Math.max(margin,Math.min(innerWidth-rect.width-margin,anchor.left))+'px';panel.style.top=Math.max(margin,Math.min(innerHeight-rect.height-margin,anchor.bottom+8))+'px';});
document.addEventListener('pointerout',event=>{const link=event.target.closest?.('.memo-content .memo-reference-link');if(link&&!link.contains(event.relatedTarget)){referenceHover?.remove();referenceHover=null;}});
function memoHTML(m,compactTime=false){if(editing===m.id)return `<article class="memo inline-edit-card" data-id="${m.id}"><div data-edit-slot="${m.id}"></div></article>`;if(inlineDrafts.has(m.id))return `<article class="memo inline-edit-card inactive-inline-card" data-id="${m.id}">${inactiveInlinePreview(m.id)}</article>`;const long=m.content.length>1000||m.content.split('\n').length>24,annotation=annotationSourceHTML(m);
 return `<article class="memo ${m.annotationOf?'annotation-card':''}${view==='review'&&isReviewed(m.id)?' is-reviewed':''}" data-id="${m.id}"><div class="memo-head">${view==='review'?`<span class="memo-time"><time datetime="${m.created}">${compactTime?timeOf(m.created):cardStamp(m.created)}</time></span>`:`<button type="button" class="memo-time" data-action="detail" aria-label="查看笔记详情"><time datetime="${m.created}">${compactTime?timeOf(m.created):cardStamp(m.created)}</time></button>`}<div class="memo-head-right">${writingShortcut(m)}${view!=='trash'?`<div class="memo-quick-actions"><button data-action="edit" aria-label="编辑笔记" title="编辑笔记">${icon('edit')}</button><button data-action="star" aria-label="${m.starred?'取消收藏':'收藏笔记'}" aria-pressed="${m.starred}" title="${m.starred?'取消收藏':'收藏笔记'}">${icon('star')}</button></div>`:''}<button class="memo-menu-button" data-action="menu" aria-label="更多笔记操作" aria-haspopup="menu" aria-expanded="${openMenu===m.id}" title="更多操作">${icon('ellipsis')}</button></div></div><div class="memo-content ${long&&!expanded.has(m.id)?'collapsed':''}">${annotation.parent}${cardContentHTML(m,query?searchTerms():[])}</div>${m.relatedTo?'<button class="source-link" data-action="source">查看联想来源</button>':''}${annotation.preview}<div class="memo-footer ${long||view==='trash'?'has-detail':''}">${long?`<button class="expand-button" data-action="expand">${expanded.has(m.id)?'收起':'展开'}</button>`:''}<div class="memo-footer-actions">${view==='trash'?`<span class="trash-expiry">${Math.max(0,TRASH_RETENTION_DAYS-trashAgeDays(m))} 天后永久删除</span><button data-action="restore">${icon('refresh')}恢复</button>`:`<button data-action="star" class="${m.starred?'starred':''}" aria-label="${m.starred?'取消收藏':'收藏'}">${icon('star')}</button><button data-action="edit" aria-label="编辑笔记">${icon('edit')}</button>`}</div></div>${m.images?.length?`<div class="memo-images" data-count="${m.images.length}">${m.images.map((src,i)=>`<button data-action="image" data-index="${i}" aria-label="查看图片 ${i+1}"><img src="${src}" alt="笔记图片 ${i+1}" loading="lazy">${m.video&&i===0?`<span class="memo-live-badge" aria-hidden="true">LIVE</span>`:''}</button>`).join('')}</div>`:''}${m.audio?`<div class="memo-audio"><audio controls preload="metadata" src="${m.audio}" aria-label="笔记语音"></audio></div>`:''}${m.video?`<div class="memo-video"><video controls preload="metadata" src="${m.video}" aria-label="笔记视频"></video></div>`:''}${view==='review'?`<div class="review-actions"><button data-action="reviewed" ${isReviewed(m.id)?'disabled':''}>${isReviewed(m.id)?'已回顾':'标记已回顾'}</button><button data-action="reflect">写下联想</button></div>`:''}${openMenu===m.id?`<div class="memo-menu">${view==='trash'?`<button data-action="restore">${icon('refresh')}恢复笔记</button><button data-action="purge" class="danger">永久删除</button>`:`<button data-action="edit">${icon('edit')}编辑</button><button data-action="star">${icon('star')}${m.starred?'取消收藏':'收藏'}</button><button data-action="copy">${icon('copy')}复制内容</button><button data-action="related">${icon('notes')}相关笔记</button><button data-action="delete" class="danger">${icon('trash')}移入回收站</button>`}</div>`:''}</article>`;
}
let finishTagFold=()=>{};
function toggleTagFold(tag){
 const button=document.querySelector(`#tags .tag-collapse[data-collapse-tag="${CSS.escape(tag)}"]`);if(!button)return;
 const expanding=collapsedTags.has(tag);
 if(expanding)collapsedTags.delete(tag);else collapsedTags.add(tag);
 rememberTagFolds();
 button.classList.toggle('is-collapsed',!expanding);
 button.setAttribute('aria-expanded',String(expanding));
 button.setAttribute('aria-label',(expanding?'收起':'展开')+'标签 '+tag);
 applyTagFoldVisibility();
 requestAnimationFrame(()=>{const scroller=$('#tagScroll'),row=button.closest('.tag-row');if(!scroller||!row)return;const bounds=scroller.getBoundingClientRect(),rect=row.getBoundingClientRect(),inset=8;if(rect.bottom>bounds.bottom-inset)scroller.scrollTop+=rect.bottom-(bounds.bottom-inset);else if(rect.top<bounds.top+inset)scroller.scrollTop-=bounds.top+inset-rect.top;});
 button.focus({preventScroll:true});
}
function renderSidebar(){
 const scroller=$('#tagScroll'),scrollTop=scroller.scrollTop;
 finishTagFold();
 const memos=active(),tags=allTags(),tagCounts=new Map();reconcileTagParents(tags);for(const m of memos){const ancestors=new Set(tagsOf(m.content).flatMap(t=>t.split('/').map((_,i)=>t.split('/').slice(0,i+1).join('/'))));for(const t of ancestors)tagCounts.set(t,(tagCounts.get(t)||0)+1);}$('#profileName').textContent=state.profile;const signature=$('#profileSignature');if(signature){signature.textContent=state.profile;signature.hidden=!state.display.showProfileSignature;}$('#profile .avatar').textContent=state.profile.slice(0,1);$('#memoCount').textContent=memos.length;$('#navCount').textContent=memos.length;$('#dayCount').textContent=MemoCore.usedDayCount(state);$('#tagCount').textContent=tags.length;$('#untaggedCount').textContent=memos.filter(m=>!tagsOf(m.content).length).length;
 document.body.dataset.view=view;
document.querySelectorAll('.main-nav [data-view],.sidebar-bottom [data-view],.sidebar-scroll [data-view]').forEach(btn=>{const selected=btn.dataset.view===view&&(view!=='all'||!searchFilters.media);btn.classList.toggle('active',selected);btn.setAttribute('aria-current',selected?'page':'false');});
 document.querySelectorAll('[data-quick]').forEach(btn=>{const selected=btn.dataset.quick==='untagged'?view==='untagged'||searchFilters.noTags:view==='all'&&searchFilters.media===btn.dataset.quick;btn.classList.toggle('active',selected);btn.setAttribute('aria-current',selected?'page':'false');});
 const pendingRename=$('#inlineTagForm')?.dataset.renamingTag===renamingTag?$('#inlineTagName').value:undefined;
 const tagQuery=$('#tagSearch').value.trim().toLowerCase();$('#tags').innerHTML=visibleSidebarTags(tags,tagQuery).map(t=>{const depth=t.split('/').length-1;const count=tagCounts.get(t)||0;const children=tags.some(x=>x.startsWith(t+'/'));return `<div class="tag-row ${depth?'child':''} ${view==='tag'&&activeTag===t?'active':''}" data-tag-path="${escape(t)}" style="margin-left:${Math.min(depth,5)*29}px">${children?`<button class="tag-collapse${collapsedTags.has(t)?' is-collapsed':''}" data-collapse-tag="${escape(t)}" aria-label="${collapsedTags.has(t)?'展开':'收起'}标签 ${escape(t)}" aria-expanded="${!collapsedTags.has(t)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 5h11L8 12Z"/></svg></button>`:''}<button class="tag-select" data-tag="${escape(t)}" title="${escape(t)}" aria-current="${view==='tag'&&activeTag===t?'page':'false'}"><span class="hash">#</span><span class="label">${escape(t.split('/').at(-1))}</span>${count?`<span class="count">${count}</span>`:''}</button><button class="tag-more" data-manage-tag="${escape(t)}" aria-label="管理标签 ${escape(t)}" aria-haspopup="menu" aria-expanded="false">${icon('ellipsis')}</button></div>${renamingTag===t?`<form class="tag-rename" id="inlineTagForm" data-renaming-tag="${escape(t)}" aria-label="重命名标签 ${escape(t)}"><div><input id="inlineTagName" aria-label="标签名称" value="${escape(pendingRename??t)}" autocomplete="off" spellcheck="false"><button class="primary-button" type="submit">保存</button></div><p>用 标签/子标签 形式创建多级标签</p><button type="button" id="cancelTagRename">取消</button></form>`:''}`;}).join('');
 applyTagFoldVisibility();if($('#inlineTagForm'))$('#inlineTagForm').onsubmit=async e=>{e.preventDefault();if(await renameTag(renamingTag,$('#inlineTagName').value)){renamingTag='';render();}};
 renderHeat();renderInsights();applyTheme();window.MemoShell?.render();window.MemoTagSidebar?.render();
 scroller.scrollTop=scrollTop;
 requestAnimationFrame(()=>{const max=Math.max(0,scroller.scrollHeight-scroller.clientHeight);if(scroller.scrollTop>max)scroller.scrollTop=max;});
}
function syncComposer(){mountComposer();const hasDraft=!!editor.value.trim()||!!richEditor.getImageIndexes().length||!!draftAudio||!!draftRefs.length||!!reflectionOf;$('#cancelCompose').hidden=!!editing||!!annotationOf||!hasDraft;if(hasDraft||editing||annotationOf)composer.classList.add('is-expanded');const allowed=!['trash','stats','review','random'].includes(view);const collapsed=allowed&&!!query.trim()&&!hasDraft&&!editing&&!searchComposeOpen;$('#composer').hidden=!editing&&(!allowed||collapsed);$('#searchComposerHint').hidden=!collapsed;$('#clearSearch').hidden=!query;syncEditorExpand();}
function restoreSearchScroll(){if(searchReturnScroll){const origin=searchReturnScroll;searchReturnScroll=null;if(origin.pageSize>pageSize){pageSize=origin.pageSize;render();}$('#memos').scrollTop=origin.list;window.scrollTo({top:origin.page,behavior:'instant'});}}
function clearSearch(){clearTimeout(searchHistoryTimer);clearTimeout(searchTimer);searchTimer=null;lastSearchRender='';query='';$('#search').value='';searchComposeOpen=false;pageSize=50;render();restoreSearchScroll();$('#search').focus();}
function clearSearchAndFilters(){clearTimeout(searchTimer);clearTimeout(searchHistoryTimer);searchTimer=null;lastSearchRender='';query='';dateFilter='';anniversaryFilter=false;appliedFilterPreset='';noteSource='all';if(view==='untagged')view='all';$('#search').value='';searchFilters={starred:false,noTags:false,from:'',to:'',media:'',include:'',exclude:''};filterDraft={...searchFilters};filterSource='all';filterTagMode='';filterTagQuery='';filterPreset='';pageSize=50;render();restoreSearchScroll();$('#search').focus();}
function applySearchInput(){searchTimer=null;const before=query;query=$('#search').value.trim();if(!before&&query)searchReturnScroll={list:$('#memos').scrollTop,page:window.scrollY,pageSize};searchComposeOpen=false;openMenu='';pageSize=50;lastSearchRender=$('#search').value;render(true);if(!query)restoreSearchScroll();else if(before!==query)$('#memos').scrollTop=0;clearTimeout(searchHistoryTimer);if(query&&!searchComposing)searchHistoryTimer=setTimeout(recordSearchHistory,900);}
function queueSearchInput(){if(searchTimer===null)applySearchInput();else clearTimeout(searchTimer);searchTimer=setTimeout(()=>{searchTimer=null;if($('#search').value!==lastSearchRender)applySearchInput();},140);}
function saveSearchHistory(){try{localStorage.setItem('writeboom-search-history',JSON.stringify(searchHistory));}catch{}}
function recordSearchHistory(){clearTimeout(searchHistoryTimer);const value=$('#search').value.trim();if(!value||value!==query||searchComposing)return;searchHistory=[value,...searchHistory.filter(q=>q!==value)].slice(0,10);saveSearchHistory();}
function positionSearchMenu(){const menu=$('#searchMenu'),wrap=$('.search-wrap');if(!menu||menu.hidden)return;const r=wrap.getBoundingClientRect(),w=Math.min(Math.max(300,r.width),innerWidth-24);menu.style.width=w+'px';menu.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';menu.style.top=(r.bottom+6)+'px';menu.style.maxHeight=Math.max(80,innerHeight-r.bottom-18)+'px';}
function renderSearchMenu(){const menu=$('#searchMenu');if(!menu)return;const needle=$('#search').value.trim().toLocaleLowerCase();const history=searchHistory.filter(q=>!needle||q.toLocaleLowerCase().includes(needle)).map(q=>`<button role="menuitem" data-search-history="${escape(q)}" title="${escape(q)}">${escape(q)}</button>`).join('');menu.innerHTML=`<div class="search-menu-title">快捷搜索</div><div class="search-quick-list"><button role="menuitem" data-search-quick="lastYear">那年今日</button></div><div class="search-menu-title search-recent-title">最近搜索${searchHistory.length?`<button id="clearSearchHistory" type="button" aria-label="清除最近搜索" title="清除最近搜索">${icon('trash')}</button>`:''}</div><div class="search-recent-list">${history||'<p class="search-history-empty">'+(needle?'没有匹配的最近搜索':'暂无最近搜索')+'</p>'}</div>`;}
function openSearchMenu(){const menu=$('#searchMenu');if(!menu)return;renderSearchMenu();menu.hidden=false;$('#search').setAttribute('aria-expanded','true');positionSearchMenu();}
function closeSearchMenu(){const menu=$('#searchMenu');if(menu)menu.hidden=true;$('#search').setAttribute('aria-expanded','false');}
function applySearchQuick(kind){clearTimeout(searchTimer);applySearchInput();recordSearchHistory();closeSearchMenu();if(kind==='lastYear'){setView('all');anniversaryFilter=true;render();$('#memos').scrollTop=0;return;}if(!['all','tag','starred','untagged','trash'].includes(view)){view='all';activeTag='';}if(kind==='untagged'){view='untagged';activeTag='';searchFilters.noTags=false;}else searchFilters.media=kind;pageSize=50;render();$('#memos').scrollTop=0;}
function removeSearchFilter(key){if(key==='query'){clearSearch();return;}if(key==='date')dateFilter='';else if(key==='anniversary')anniversaryFilter=false;else if(key==='source')noteSource='all';else if(key.startsWith('media:'))searchFilters.media=mediaFilters(searchFilters.media).filter(value=>value!==key.slice(6)).join(',');else if(key==='range'){searchFilters.from='';searchFilters.to='';appliedFilterPreset='';}else if(key==='scope-untagged')view='all';else if(Object.hasOwn(searchFilters,key))searchFilters[key]=typeof searchFilters[key]==='boolean'?false:'';pageSize=50;render();const first=$('#filterBar [data-remove-search-filter]');if(first)first.focus({preventScroll:true});else $('#search').focus({preventScroll:true});}
let reviewEditReturn=null;
function syncReviewStage(){
 const stage=document.querySelector('#reviewStage'), special=$('#specialPanel'), memos=$('#memos');
 if(!special||!memos)return;
 if(view==='review'){
  let box=stage;
  if(!box){box=document.createElement('section');box.id='reviewStage';special.before(box);const surface=document.createElement('div');surface.id='reviewSurface';box.append(special,surface);surface.append(memos);}
  let nav=box.querySelector('#reviewNavigation');
  if(!nav){
   nav=document.createElement('nav');nav.id='reviewNavigation';nav.className='review-navigation';nav.setAttribute('aria-label','每日回顾翻页');
   nav.innerHTML='<div class="review-tools"><button type="button" id="reviewDetail" aria-label="查看笔记详情" title="查看笔记详情">'+icon('notes')+'</button><button type="button" id="reviewShare" aria-label="分享当前笔记" title="分享">'+icon('share')+'</button><button type="button" id="reviewEdit" aria-label="编辑当前笔记" title="编辑">'+icon('edit')+'</button><button type="button" id="reviewMore" aria-label="更多笔记操作" title="更多操作">'+icon('ellipsis')+'</button><button type="button" id="reviewReviewed" aria-label="标记已回顾" title="标记已回顾">'+icon('check')+'</button><button type="button" id="reviewReflect" aria-label="写下联想" title="写下联想">'+icon('sparkles')+'</button></div><div class="review-pages"><button type="button" id="reviewPrevious" aria-label="上一条回顾">‹</button><span id="reviewPage" role="status" aria-live="polite"></span><button type="button" id="reviewNext" aria-label="下一条回顾">›</button></div>';
   box.querySelector('#reviewSurface').append(nav);
   const cards=()=>[...memos.querySelectorAll(':scope > .memo')];
   const current=()=>{const items=cards();if(!items.length)return 0;const left=memos.getBoundingClientRect().left;let index=0,distance=Infinity;items.forEach((item,i)=>{const d=Math.abs(item.getBoundingClientRect().left-left);if(d<distance){distance=d;index=i;}});return index;};
   const update=()=>{if(view!=='review'||!nav.isConnected)return;const items=cards(),index=current();nav.hidden=!items.length;$('#reviewPage').textContent=items.length?`${index+1} / ${items.length}`:'';$('#reviewPrevious').disabled=index===0;$('#reviewNext').disabled=index>=items.length-1;const reviewed=items[index]?.querySelector('[data-action=reviewed]');nav.querySelector('#reviewReviewed').disabled=!reviewed||reviewed.disabled;nav.querySelector('#reviewReviewed').setAttribute('aria-label',reviewed?.disabled?'已回顾':'标记已回顾');nav.querySelector('#reviewReviewed').title=reviewed?.disabled?'已回顾':'标记已回顾';};
   const move=direction=>{const items=cards(),target=items[Math.max(0,Math.min(items.length-1,current()+direction))];if(!target)return;const delta=target.getBoundingClientRect().left-memos.getBoundingClientRect().left-parseFloat(getComputedStyle(memos).paddingLeft);memos.scrollBy({left:delta,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};
   nav.querySelector('#reviewPrevious').onclick=()=>move(-1);nav.querySelector('#reviewNext').onclick=()=>move(1);
   nav.querySelector('#reviewDetail').onclick=()=>{const id=cards()[current()]?.dataset.id;if(id)window.MemoInteractions?.openDetail(id);};
   nav.querySelector('#reviewEdit').onclick=()=>cards()[current()]?.querySelector('[data-action="edit"]')?.click();
   nav.querySelector('#reviewReviewed').onclick=()=>cards()[current()]?.querySelector('[data-action=reviewed]')?.click();
   nav.querySelector('#reviewReflect').onclick=()=>cards()[current()]?.querySelector('[data-action=reflect]')?.click();
   nav.querySelector('#reviewMore').onclick=event=>{event.stopPropagation();const button=nav.querySelector('#reviewMore'),rect=button.getBoundingClientRect();cards()[current()]?.querySelector('.memo-menu-button')?.click();requestAnimationFrame(()=>{const menu=document.querySelector('#memos .memo-menu');if(menu)window.MemoInteractions?.positionMenuAt(menu,rect.left,rect.top-menu.getBoundingClientRect().height-6);});};
   nav.querySelector('#reviewShare').onclick=()=>{const card=cards()[current()],memo=state.memos.find(m=>m.id===card?.dataset.id);if(memo)window.MemoInteractions?.menuAction('share',memo);};
   box.addEventListener('keydown',event=>{if(event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.target.closest('input,textarea,select,[contenteditable="true"]'))return;if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowLeft'?-1:1);}});
   box.updateReviewNavigation=update;
  }
  box.updateReviewNavigation?.();
 }else if(stage){stage.before(special);special.after(memos);stage.remove();}
}
$('#memos').addEventListener('scroll',()=>document.querySelector('#reviewStage')?.updateReviewNavigation?.(),{passive:true});
function randomPlain(m){return String(m.content||'').replace(/#[^\s#]+/g,'').replace(/\s+/g,' ').trim();}
function randomNodeByUid(uid){return randomGraph?.nodes.find(node=>node.uid===Number(uid))||null;}
function randomMemoOf(node){return node?state.memos.find(memo=>memo.id===node.id&&!memo.deleted)||null:null;}
function randomRecommendations(sourceId,limit){
 const used=randomGraph?.nodes.map(node=>node.id)||[];
 return MemoCore.recommendMemos(randomActive(),sourceId,{limit,exclude:used});
}
function expandRandomNode(node,announce=true){
 if(!node||!randomGraph||node.expanded)return;
 const count=RANDOM_MIN_CHILDREN+Math.floor(Math.random()*(RANDOM_MAX_CHILDREN-RANDOM_MIN_CHILDREN+1));
 const recommendations=randomRecommendations(node.id,count);node.expanded=true;
 for(const item of recommendations){const child={uid:randomNodeSeq++,id:item.memo.id,parentUid:node.uid,children:[],depth:node.depth+1,expanded:false,similarity:item.similarity,x:0,y:0,dx:node.dx,y:node.dy};node.children.push(child.uid);randomGraph.nodes.push(child);}
 if(announce&&!recommendations.length)toast('这条笔记暂时没有可继续展开的相关记录');
}
function randomAncestorPath(uid){const path=new Set();let node=randomNodeByUid(uid),guard=0;while(node&&guard++<100){path.add(node.uid);node=node.parentUid===null?null:randomNodeByUid(node.parentUid);}return path;}
function randomVisibleNodes(){
 if(!randomGraph)return [];
 const focus=randomNodeByUid(randomGraph.focusedUid),path=randomAncestorPath(randomGraph.focusedUid),focusChildren=new Set(focus?.children||[]),parent=focus?.parentUid===null?null:randomNodeByUid(focus?.parentUid),siblings=new Set(parent?.children||[]),grandparent=parent?.parentUid===null?null:randomNodeByUid(parent?.parentUid),parentSiblings=new Set(grandparent?.children||[]);
 return randomGraph.nodes.filter(node=>node.parentUid===null||path.has(node.uid)||focusChildren.has(node.uid)||(node.uid===focus?.uid)||siblings.has(node.uid)||parentSiblings.has(node.uid));
}
function randomNodeHTML(node,focused,onPath=false){
 const memo=randomMemoOf(node);if(!memo)return '';const percent=Math.round((node.similarity||0)*100);
 const gallery=focused?(memo.images||[]):(memo.images||[]).slice(0,3);
 return `<article class="memo rw-node${focused?' focused':onPath?' on-path':''}" data-uid="${node.uid}" data-id="${memo.id}" data-parent-uid="${node.parentUid??''}" data-depth="${node.depth}" data-similarity="${node.similarity||0}" tabindex="0" aria-label="${focused?'当前笔记':'相关笔记'}：${escape(randomPlain(memo).slice(0,60)||'空白笔记')}">
  <div class="rw-node-body"><div class="rw-node-date">${escape(timeOf(memo.created))}</div><div class="memo-content rw-node-content">${cardContentHTML(memo,[])}</div>${gallery.length?`<div class="rw-node-images${focused?' is-focused':''}">${gallery.map((src,i)=>`<button type="button" data-rw-action="image" data-index="${i}" aria-label="查看图片 ${i+1}"><img src="${src}" alt="笔记图片 ${i+1}" loading="lazy"></button>`).join('')}</div>`:''}${focused&&memo.audio?`<div class="rw-node-audios"><audio controls preload="metadata" src="${memo.audio}" aria-label="笔记语音"></audio></div>`:''}</div>
  <div class="rw-node-footer">${percent?`<span class="rw-node-sim-label">${percent}% 相关度</span>`:''}<span class="rw-node-expand-label">展开相关 ${icon('next')}</span></div>
  <div class="rw-toolbar" aria-label="当前笔记操作"><button type="button" data-rw-action="share">${icon('share')}分享</button><button type="button" data-rw-action="quote">${icon('quote')}批注</button><button type="button" data-rw-action="edit">${icon('edit')}编辑</button><button${focused?' id="rwDelete"':''} type="button" data-rw-action="delete" class="rw-delete danger">${icon('trash')}删除</button>${percent?`<span class="rw-node-similarity" tabindex="0">${percent}% 相关度<span class="rw-sim-tip">本地依据语义词重合、引用和标签估算；不同于云端 AI 推荐。</span></span>`:''}</div>
 </article>`;
}
function randomCanvasHTML(){
 if(!randomGraph)return `<div class="random-locked" id="randomLocked"><div class="random-locked-icon">${icon('shuffle')}</div><h3>需至少 ${RANDOM_MIN_NOTES} 条笔记才能开启</h3><p>随机进入一条笔记，再顺着相关记录继续探索。当前有 ${randomActive().length} 条笔记。</p><button type="button" id="randomLockedEnd">返回笔记</button></div>`;
 const path=randomAncestorPath(randomGraph.focusedUid),nodes=randomVisibleNodes().map(node=>randomNodeHTML(node,node.uid===randomGraph.focusedUid,path.has(node.uid))).join('');
 return `<div class="rw-tree" id="randomTree" role="application" aria-label="随机漫步画布。拖动空白处移动，滚轮缩放，点击相关笔记继续探索。"><div class="rw-grid" aria-hidden="true"></div><div class="rw-world" id="rwWorld"><svg class="rw-lines" id="rwLines" aria-hidden="true"><g id="rwLineGroup"></g></svg>${nodes}</div><div class="rw-bottom-bar"><div class="rw-controls"><button type="button" id="rwZoomOut" class="rw-ctrl-btn" aria-label="缩小">−</button><button type="button" id="rwZoomValue" class="rw-ctrl-level" title="恢复 100%">100%</button><button type="button" id="rwZoomIn" class="rw-ctrl-btn" aria-label="放大">+</button></div><span class="rw-ai-disclaimer">相关度由本地语义估算</span></div></div>`;
}
function applyRandomTransform(){
 const world=$('#rwWorld');if(world){const x=Math.round(randomPan.x),y=Math.round(randomPan.y),resting=Math.abs(randomZoom-1)<.001;if(resting){world.style.left=x+'px';world.style.top=y+'px';world.style.transform='none';}else{world.style.left='0';world.style.top='0';world.style.transform=`translate(${x}px,${y}px) scale(${randomZoom})`;}}
 const value=$('#rwZoomValue');if(value)value.textContent=Math.round(randomZoom*100)+'%';
 const tree=$('#randomTree');if(tree){const tile=Math.max(12,Math.min(120,30*randomZoom));tree.style.setProperty('--rw-grid-tile',tile+'px');tree.style.setProperty('--rw-grid-pan-x',(randomPan.x-tile/2)+'px');tree.style.setProperty('--rw-grid-pan-y',(randomPan.y-tile/2)+'px');}
}
function randomPath(parent,child){
 const x1=parent.dx+(parent.w||0),y1=parent.dy+(parent.h||0)/2,x2=child.dx,y2=child.dy+(child.h||0)/2,mid=(x1+x2)/2,dy=y2-y1,bend=Math.min(8,Math.abs(dy)/2,Math.max(0,Math.abs(mid-x1)-2));
 if(Math.abs(dy)<2)return `M${x1},${y1} L${x2},${y2}`;if(bend<1)return `M${x1},${y1} L${mid},${y1} L${mid},${y2} L${x2},${y2}`;const direction=dy>0?1:-1;return `M${x1},${y1} L${mid-bend},${y1} Q${mid},${y1} ${mid},${y1+bend*direction} L${mid},${y2-bend*direction} Q${mid},${y2} ${mid+bend},${y2} L${x2},${y2}`;
}
function redrawRandomLines(){
 const group=$('#rwLineGroup');if(!group||!randomGraph)return;const visible=new Set(randomVisibleNodes().map(node=>node.uid)),path=randomAncestorPath(randomGraph.focusedUid);
 const existing=new Map([...group.querySelectorAll('path[data-child-uid]')].map(line=>[Number(line.dataset.childUid),line]));
 for(const node of randomGraph.nodes){if(node.parentUid===null||!visible.has(node.uid)||!visible.has(node.parentUid))continue;const parent=randomNodeByUid(node.parentUid);if(!parent)continue;let line=existing.get(node.uid);if(line)existing.delete(node.uid);else{line=document.createElementNS('http://www.w3.org/2000/svg','path');line.dataset.parentUid=String(parent.uid);line.dataset.childUid=String(node.uid);group.append(line);}line.classList.toggle('on-focus-path',path.has(node.uid)&&path.has(parent.uid));line.setAttribute('d',randomPath(parent,node));}
 for(const line of existing.values())line.remove();
}
function alignRandomTreePixels(tree){
 const rect=tree.getBoundingClientRect(),ratio=Math.max(1,window.devicePixelRatio||1),appliedLeft=parseFloat(tree.style.left)||0,appliedTop=parseFloat(tree.style.top)||0,baseLeft=rect.left-appliedLeft,baseTop=rect.top-appliedTop,left=Math.round(baseLeft*ratio)/ratio-baseLeft,top=Math.round(baseTop*ratio)/ratio-baseTop;
 tree.style.left=left+'px';tree.style.top=top+'px';
}
function layoutRandomGraph(options={}){
 const tree=$('#randomTree'),world=$('#rwWorld');if(!tree||!world||!randomGraph)return;
 const graph=randomGraph;
 alignRandomTreePixels(tree);
 const visible=randomVisibleNodes(),visibleSet=new Set(visible.map(node=>node.uid)),root=randomNodeByUid(randomGraph.rootUid);if(!root)return;
 for(const node of visible){const el=world.querySelector(`.rw-node[data-uid="${node.uid}"]`);if(!el)continue;node.w=el.offsetWidth;node.h=el.offsetHeight;}
 const childrenOf=node=>node.children.map(randomNodeByUid).filter(child=>child&&visibleSet.has(child.uid));
 const focus=randomNodeByUid(randomGraph.focusedUid),availableHeight=tree.clientHeight-96;
 const layoutChildren=node=>{
   const children=childrenOf(node);if(!children.length)return;
   const rowGap=16,gap=innerWidth<=768?80:160,singleHeight=children.reduce((sum,child)=>sum+(child.h||0),0)+Math.max(0,children.length-1)*rowGap;
   const childWidth=Math.max(...children.map(child=>child.w||0)),twoColumnGap=96,twoColumnWidth=(node.w||0)+twoColumnGap+childWidth*2+rowGap;
   const twoColumns=node.uid===focus?.uid&&children.length>=4&&singleHeight>availableHeight&&twoColumnWidth<=tree.clientWidth-48;
   if(twoColumns){
     const rows=Math.ceil(children.length/2),groups=[children.slice(0,rows),children.slice(rows)];
     groups.forEach((group,column)=>{const total=group.reduce((sum,child)=>sum+(child.h||0),0)+Math.max(0,group.length-1)*rowGap;let y=node.y+(node.h||0)/2-total/2,x=node.x+(node.w||0)+twoColumnGap+column*(childWidth+rowGap);for(const child of group){child.x=x;child.y=y;y+=(child.h||0)+rowGap;layoutChildren(child);}});
     return;
   }
   const x=node.x+(node.w||0)+gap;let y=node.y+(node.h||0)/2-singleHeight/2;for(const child of children){child.x=x;child.y=y;y+=(child.h||0)+rowGap;layoutChildren(child);}
 };
 root.x=0;root.y=0;layoutChildren(root);
 const breadth={};for(const node of visible){if(!breadth[node.depth])breadth[node.depth]=[];breadth[node.depth].push(node);}for(const row of Object.values(breadth)){row.sort((a,b)=>a.y-b.y);for(let i=1;i<row.length;i++){let min=row[i].y;for(let j=0;j<i;j++){const other=row[j],overlap=row[i].x<other.x+(other.w||0)&&row[i].x+(row[i].w||0)>other.x;if(overlap)min=Math.max(min,other.y+(other.h||0)+16);}row[i].y=min;}}
 const animate=options.animate!==false&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 const from=visible.map(node=>({node,x:node.dx,y:node.dy,el:world.querySelector(`.rw-node[data-uid="${node.uid}"]`)}));
 let targetPan=options.center&&focus?{x:tree.clientWidth/2-((focus.x+(focus.w||0)/2)*randomZoom),y:tree.clientHeight/2-((focus.y+(focus.h||0)/2)*randomZoom)}:{...randomPan};
 if(options.fit&&visible.length){const left=Math.min(...visible.map(n=>n.x)),right=Math.max(...visible.map(n=>n.x+(n.w||0))),top=Math.min(...visible.map(n=>n.y)),bottom=Math.max(...visible.map(n=>n.y+(n.h||0))),padding=32;randomZoom=Math.max(.15,Math.min(1,(tree.clientWidth-padding*2)/Math.max(1,right-left),(tree.clientHeight-padding*2)/Math.max(1,bottom-top)));targetPan={x:(tree.clientWidth-(left+right)*randomZoom)/2,y:(tree.clientHeight-(top+bottom)*randomZoom)/2};}
 if(options.keepRelatedVisible&&focus){
   const cluster=[focus,...focus.children.map(randomNodeByUid).filter(child=>child&&visibleSet.has(child.uid))];
   const padding=24,left=Math.min(...cluster.map(node=>node.x))*randomZoom,right=Math.max(...cluster.map(node=>node.x+(node.w||0)))*randomZoom;
   if(right-left<=tree.clientWidth-padding*2){
     if(right+targetPan.x>tree.clientWidth-padding)targetPan.x=tree.clientWidth-padding-right;
     if(left+targetPan.x<padding)targetPan.x=padding-left;
   }
 }
 const fromPan={...randomPan};if(randomGraph.animationFrame)cancelAnimationFrame(randomGraph.animationFrame);clearTimeout(randomGraph.animationTimer);
 for(const item of from){if(item.el){item.el.style.left='0px';item.el.style.top='0px';}}
 const snapRestingNodes=()=>{for(const item of from){const el=item.el;if(!el)continue;el.style.left=item.node.dx+'px';el.style.top=item.node.dy+'px';el.style.transform='none';}};
 const drawFrame=t=>{const eased=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;for(const item of from){const fromX=Number.isFinite(item.x)?item.x:0,fromY=Number.isFinite(item.y)?item.y:0,targetX=Number.isFinite(item.node.x)?item.node.x:fromX,targetY=Number.isFinite(item.node.y)?item.node.y:fromY;item.node.dx=Math.round(fromX+(targetX-fromX)*eased);item.node.dy=Math.round(fromY+(targetY-fromY)*eased);if(item.el)item.el.style.transform=`translate(${item.node.dx}px,${item.node.dy}px)`;}randomPan={x:fromPan.x+(targetPan.x-fromPan.x)*eased,y:fromPan.y+(targetPan.y-fromPan.y)*eased};applyRandomTransform();redrawRandomLines();};
 if(!animate){drawFrame(1);snapRestingNodes();graph.animationFrame=0;return;}const finish=()=>{clearTimeout(graph.animationTimer);cancelAnimationFrame(graph.animationFrame);graph.animationTimer=0;if(randomGraph!==graph||!world.isConnected){graph.animationFrame=0;return;}drawFrame(1);snapRestingNodes();graph.animationFrame=0;};const start=performance.now();const tick=now=>{if(randomGraph!==graph||!world.isConnected){cancelAnimationFrame(graph.animationFrame);clearTimeout(graph.animationTimer);graph.animationFrame=0;graph.animationTimer=0;return;}const t=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(now-start)/RANDOM_ANIMATION_MS);drawFrame(t);if(t<1)graph.animationFrame=requestAnimationFrame(tick);else finish();};graph.animationFrame=requestAnimationFrame(tick);graph.animationTimer=setTimeout(finish,RANDOM_ANIMATION_MS+80);
}
function setRandomZoom(value,anchor){
 const tree=$('#randomTree'),old=randomZoom;randomZoom=Math.max(.15,Math.min(2,value));
 if(anchor&&tree){randomPan.x=anchor.x-(anchor.x-randomPan.x)*(randomZoom/old);randomPan.y=anchor.y-(anchor.y-randomPan.y)*(randomZoom/old);}
 applyRandomTransform();redrawRandomLines();
}
function focusRandomNode(uid){
 const node=randomNodeByUid(uid);if(!node)return;randomGraph.focusedUid=node.uid;randomCurrent=node.id;if(!node.expanded)expandRandomNode(node,true);
 renderRandomCanvas({center:true,animate:true});
}
async function deleteRandomNode(node){
 const memo=randomMemoOf(node);if(!memo||busy||editing===memo.id)return;const graph=randomGraph,focus=graph.focusedUid,parent=randomNodeByUid(node.parentUid),childIds=[];const collect=item=>{childIds.push(item.uid);for(const id of item.children)collect(randomNodeByUid(id));};collect(node);
 memo.deleted=true;memo.deletedAt=new Date().toISOString();if(!await persist())return;
 if(node.parentUid===null){pickRandom();render();toast('笔记已移入回收站',async()=>{const current=state.memos.find(item=>item.id===memo.id);if(current){current.deleted=false;delete current.deletedAt;if(await persist()){randomGraph=graph;randomCurrent=memo.id;render();toast('已恢复笔记');}}});return;}
 randomGraph.nodes=randomGraph.nodes.filter(item=>!childIds.includes(item.uid));parent.children=parent.children.filter(id=>id!==node.uid);randomGraph.focusedUid=parent.uid;randomCurrent=parent.id;render();
 toast('笔记已移入回收站',async()=>{const current=state.memos.find(item=>item.id===memo.id);if(current){current.deleted=false;delete current.deletedAt;if(await persist()){randomGraph=graph;randomGraph.focusedUid=focus;randomCurrent=state.memos.find(item=>item.id===randomNodeByUid(focus)?.id)?.id||memo.id;render();toast('已恢复笔记');}}});
}
async function randomNodeAction(action,node){
 const memo=randomMemoOf(node);if(!memo)return;
 if(action==='share'){await window.MemoInteractions?.menuAction('share',memo);return;}
 if(action==='edit'){editMemo(memo);return;}
 if(action==='quote'){const handled=await window.MemoInteractions?.action('annotate',memo);if(!handled)toast('当前无法打开批注编辑器');return;}
 if(action==='delete'){await deleteRandomNode(node);return;}
 if(action==='image')return;
}
function bindRandomCanvas(){
 $('#randomLockedEnd')?.addEventListener('click',endDiscovery,{once:true});
 const tree=$('#randomTree'),world=$('#rwWorld');if(!tree||!world)return;
 const pointers=new Map();let drag=null,pinch=null;
 const highlightLines=(uid,on)=>{const group=$('#rwLineGroup'),line=group?.querySelector(`path[data-child-uid="${uid}"]`);if(!line)return;group.querySelectorAll('.hover-line').forEach(item=>item.classList.remove('hover-line'));if(on)line.classList.add('hover-line');};
 tree.querySelectorAll('.rw-node [data-rw-action]').forEach(button=>{button.onclick=e=>{e.preventDefault();e.stopPropagation();const node=randomNodeByUid(button.closest('.rw-node')?.dataset.uid),memo=randomMemoOf(node),action=button.dataset.rwAction;if(!node||!memo)return;if(action==='image'){openLightbox(memo.images,Number(button.dataset.index)||0);return;}if(action==='expand'){focusRandomNode(node.uid);return;}randomNodeAction(action,node).catch(error=>{console.error('随机漫步操作失败',error);toast('随机漫步操作失败：'+error.message,null,{error:true});});};});
 tree.addEventListener('click',e=>{
  const nodeEl=e.target.closest('.rw-node');if(!nodeEl)return;const node=randomNodeByUid(nodeEl.dataset.uid),memo=randomMemoOf(node);if(!node||!memo)return;
  const actionButton=e.target.closest('[data-rw-action]'),action=actionButton?.dataset.rwAction;
  if(action){e.preventDefault();e.stopPropagation();return;}
  if(node.uid!==randomGraph.focusedUid){e.preventDefault();focusRandomNode(node.uid);return;}
  const tag=e.target.closest('.tag');if(tag){e.preventDefault();e.stopPropagation();const value=tag.textContent.trim().replace(/^#/,'');if(value){view='tag';activeTag=value;discoveryOrigin=null;render();}return;}
  const linked=e.target.closest('[data-memo-id]');if(linked){e.preventDefault();e.stopPropagation();window.MemoInteractions?.openDetail(linked.dataset.memoId);}
 });
 tree.addEventListener('keydown',e=>{const nodeEl=e.target.closest('.rw-node');if(!nodeEl||!['Enter',' '].includes(e.key))return;e.preventDefault();focusRandomNode(nodeEl.dataset.uid);});
 tree.addEventListener('pointerover',e=>{const nodeEl=e.target.closest('.rw-node');if(!nodeEl||nodeEl.contains(e.relatedTarget))return;highlightLines(nodeEl.dataset.uid,true);});
 tree.addEventListener('pointerout',e=>{const nodeEl=e.target.closest('.rw-node');if(!nodeEl||nodeEl.contains(e.relatedTarget))return;highlightLines(nodeEl.dataset.uid,false);});
 tree.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&e.target.closest('.rw-node'))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=[...pointers.values()];pinch={distance:Math.hypot(a.x-b.x,a.y-b.y),zoom:randomZoom};drag=null;tree.setPointerCapture(e.pointerId);return;}if(e.target.closest('.rw-node,.rw-bottom-bar'))return;drag={x:e.clientX,y:e.clientY,px:randomPan.x,py:randomPan.y};tree.setPointerCapture(e.pointerId);tree.classList.add('dragging');});
 tree.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2&&pinch){const [a,b]=[...pointers.values()],distance=Math.hypot(a.x-b.x,a.y-b.y),rect=tree.getBoundingClientRect();setRandomZoom(pinch.zoom*(distance/Math.max(1,pinch.distance)),{x:(a.x+b.x)/2-rect.left,y:(a.y+b.y)/2-rect.top});return;}if(!drag)return;randomPan={x:drag.px+e.clientX-drag.x,y:drag.py+e.clientY-drag.y};applyRandomTransform();});
 const end=e=>{pointers.delete(e.pointerId);if(pointers.size<2)pinch=null;if(!drag)return;drag=null;tree.classList.remove('dragging');try{tree.releasePointerCapture(e.pointerId);}catch{}};
 tree.addEventListener('pointerup',end);tree.addEventListener('pointercancel',end);tree.addEventListener('pointerleave',e=>{if(e.buttons===0)end(e);});
 tree.addEventListener('wheel',e=>{const focusedBody=e.target.closest('.rw-node.focused .rw-node-body');if(focusedBody&&!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const rect=tree.getBoundingClientRect(),delta=(e.ctrlKey||e.metaKey?.005:.003)*e.deltaY;setRandomZoom(randomZoom-delta,{x:e.clientX-rect.left,y:e.clientY-rect.top});},{passive:false});
 tree.addEventListener('dblclick',e=>{if(e.target.closest('.rw-node,.rw-bottom-bar'))return;const rect=tree.getBoundingClientRect();setRandomZoom(Math.min(2,randomZoom*1.5),{x:e.clientX-rect.left,y:e.clientY-rect.top});});
 $('#rwZoomIn')?.addEventListener('click',()=>{const treeBox=tree.getBoundingClientRect();setRandomZoom(randomZoom+.15,{x:treeBox.width/2,y:treeBox.height/2});});
 $('#rwZoomOut')?.addEventListener('click',()=>{const treeBox=tree.getBoundingClientRect();setRandomZoom(randomZoom-.15,{x:treeBox.width/2,y:treeBox.height/2});});
 $('#rwZoomValue')?.addEventListener('click',()=>{const focus=randomNodeByUid(randomGraph?.focusedUid);randomZoom=1;if(focus)randomPan={x:tree.clientWidth/2-((focus.x+(focus.w||0)/2)),y:tree.clientHeight/2-((focus.y+(focus.h||0)/2))};applyRandomTransform();redrawRandomLines();});
}
function renderRandomCanvas(options={}){
 const list=randomActive();
 if(list.length<RANDOM_MIN_NOTES)randomGraph=null;
 else if(!randomGraph||!randomGraph.nodes.some(node=>node.id===randomCurrent))pickRandom();
 $('#memos').innerHTML=randomCanvasHTML();bindRandomCanvas();
 if(!randomGraph)return;
 if($('#randomTree'))layoutRandomGraph({fit:options.center!==false,center:options.center!==false,animate:options.animate!==false,keepRelatedVisible:false});
}
function syncOverview(){document.body.classList.toggle('overview-collapsed',overviewCollapsed);const hidden=innerWidth<=1190||overviewCollapsed;$('#insights').inert=hidden;$('#insights').setAttribute('aria-hidden',String(hidden));if(innerWidth>1190){$('#workspaceOverview').setAttribute('aria-controls','insights');$('#workspaceOverview').removeAttribute('aria-haspopup');$('#workspaceOverview').setAttribute('aria-expanded',String(!hidden));}else{$('#workspaceOverview').setAttribute('aria-controls','dialog');$('#workspaceOverview').setAttribute('aria-haspopup','dialog');$('#workspaceOverview').removeAttribute('aria-expanded');}$('#workspaceOverview .overview-label').textContent=innerWidth<=1190?'记录概览':overviewCollapsed?'展开概览':'收起概览';}
function toggleOverview(){overviewCollapsed=!overviewCollapsed;try{localStorage.setItem('memo-flow-overview-collapsed',String(overviewCollapsed));}catch{toast('本次已调整概览，浏览器未允许记住偏好');}syncOverview();if(overviewCollapsed)$('#workspaceOverview').focus();}
function isReviewed(id){return (state.reviewed[dayKey(new Date())]||[]).includes(id);}
function reviewScope(){const r=state.review;return [r.period==='all'?'全部时间':'最近 '+r.period+' 个月',r.noTags?'仅无标签':'',r.include?'包含 #'+r.include:'',r.exclude?'排除 #'+r.exclude:'','最多 '+r.count+' 条'].filter(Boolean).join(' · ');}
function showSource(id){const source=state.memos.find(m=>m.id===id);modal('联想来源',source?`<p>${stamp(source.created)}${source.deleted?' · 在回收站中':''}</p><div class="memo-content">${richHTML(source)}</div><div class="source-images">${source.images.map(src=>`<img src="${src}" alt="原笔记图片">`).join('')}</div>`:'<p>原笔记暂不可用，联想内容仍然保留。</p>');}
function lightboxFit(){const image=$('#lightboxImage'),stage=$('.lightbox-stage'),availableWidth=Math.max(120,stage.clientWidth-96),availableHeight=Math.max(160,stage.clientHeight-140);return Math.min(1,availableWidth/(image.naturalWidth||1),availableHeight/(image.naturalHeight||1));}
function updateLightbox(){const total=lightboxImages.length,image=$('#lightboxImage'),stage=$('.lightbox-stage'),src=lightboxImages[lightboxIndex]||'';image.alt=`笔记图片 ${lightboxIndex+1} / ${total}`;if(image.getAttribute('src')!==src){image.hidden=true;image.src=src;}const count=$('#lightboxCount');if(count)count.textContent=total?`${lightboxIndex+1} / ${total}`:'';const status=$('#lightboxStatus');if(status&&src)status.textContent='';if(stage)stage.setAttribute('aria-busy',src?'false':'true');const ready=image.complete&&image.naturalWidth>0;image.dataset.zoom=String(lightboxZoom);if(ready){image.hidden=false;if(status)status.textContent='';if(stage)stage.setAttribute('aria-busy','false');image.style.width=(image.naturalWidth*lightboxFit()*lightboxZoom)+'px';image.style.maxWidth='none';image.style.maxHeight='none';}const scale=$('#lightboxScale');if(scale)scale.textContent=Math.round(lightboxZoom*100)+'%';const prev=$('#lightboxPrev'),next=$('#lightboxNext'),zoomOut=$('#lightboxZoomOut'),zoomIn=$('#lightboxZoomIn'),original=$('#lightboxOriginal');if(prev)prev.disabled=total<2;if(next)next.disabled=total<2;if(zoomOut)zoomOut.disabled=!ready||lightboxZoom<=0.25;if(zoomIn)zoomIn.disabled=!ready||lightboxZoom>=16;if(original)original.disabled=!ready;}
function openLightbox(images,index=0){if(!images?.length)return;if(!$('#lightbox').open)lightboxOrigin={focus:document.activeElement,scroll:$('#memos').scrollTop};lightboxImages=[...images];lightboxIndex=Math.max(0,Math.min(Number(index)||0,lightboxImages.length-1));lightboxZoom=lightboxZoomTarget=1;cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;const image=$('#lightboxImage'),src=lightboxImages[lightboxIndex]||'';if(image){image.alt=`笔记图片 ${lightboxIndex+1} / ${lightboxImages.length}`;if(image.getAttribute('src')!==src)image.src=src;}if(!$('#lightbox').open)$('#lightbox').showModal();try{updateLightbox();}catch(error){console.error(error);}$('.lightbox-stage')?.scrollTo(0,0);$('#closeLightbox')?.focus({preventScroll:true});}
function stepLightbox(delta){if(lightboxImages.length<2)return;lightboxIndex=(lightboxIndex+delta+lightboxImages.length)%lightboxImages.length;lightboxZoom=lightboxZoomTarget=1;cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;updateLightbox();$('.lightbox-stage').scrollTo(0,0);}
function applyLightboxZoom(value){
 const stage=$('.lightbox-stage'),before=lightboxZoom,x=stage.scrollLeft+stage.clientWidth/2,y=stage.scrollTop+stage.clientHeight/2;
 lightboxZoom=value;updateLightbox();
 stage.scrollLeft=x*(lightboxZoom/before)-stage.clientWidth/2;stage.scrollTop=y*(lightboxZoom/before)-stage.clientHeight/2;
}
function animateLightboxZoom(){
  cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=requestAnimationFrame(function step(){
    if(!$('#lightbox').open){lightboxZoomFrame=0;return;}const diff=lightboxZoomTarget-lightboxZoom;
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){applyLightboxZoom(lightboxZoomTarget);lightboxZoomFrame=0;return;}
    if(Math.abs(diff)<.002){applyLightboxZoom(lightboxZoomTarget);lightboxZoomFrame=0;return;}
    applyLightboxZoom(lightboxZoom+diff*.32);
    lightboxZoomFrame=requestAnimationFrame(step);
  });
}
function setLightboxZoom(value,instant=false){
  lightboxZoomTarget=Math.max(.25,Math.min(16,value));
  if(instant||matchMedia('(prefers-reduced-motion: reduce)').matches){cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;applyLightboxZoom(lightboxZoomTarget);return;}
  if(!lightboxZoomFrame)animateLightboxZoom();
}
function zoomLightbox(delta){setLightboxZoom(lightboxZoomTarget+delta);}
function downloadLightbox(){const src=lightboxImages[lightboxIndex];if(!src)return;const extension=((/^data:image\/(\w+)/.exec(src)||[])[1]||'png').replace('jpeg','jpg');const link=document.createElement('a');link.href=src;link.download='writeboom-image-'+Date.now()+'.'+extension;document.body.append(link);link.click();link.remove();}
function renderReflection(){
 const id=annotationOf||reflectionOf;$('#reflectionBanner').hidden=!id;
 if(!id){$('#reflectionBanner').replaceChildren();return;}
 if(annotationOf){$('#reflectionBanner').replaceChildren();$('#reflectionBanner').hidden=true;return;}
 const label='引用：',source=state.memos.find(m=>m.id===id),summary=source?(dayKey(source.created)+': '+(source.content.replace(/\s+/g,' ').trim()||'图片笔记')+(source.deleted?'（回收站）':'')):'原笔记暂不可用';
 const sourceDisplay=`<span class="ref-arrow" aria-hidden="true">${icon('linkedMemo')}</span><span class="composer-source-summary">${escape(summary)}</span>`;
 $('#reflectionBanner').innerHTML=`<span class="composer-reference${annotationOf?' is-annotation':''}"><button type="button" data-view-reference="${id}" ${source?'':'disabled'} title="${escape(summary)}" aria-label="查看来源：${escape(summary)}"><span>${label}</span>${sourceDisplay}</button>${annotationOf?'':`<button type="button" data-unlink-reference="${id}" aria-label="取消此引用">×</button>`}</span>`;
 $('#reflectionBanner').querySelectorAll('[data-view-reference]').forEach(b=>b.onclick=()=>window.MemoInteractions.openDetail(b.dataset.viewReference));
 $('#reflectionBanner').querySelectorAll('[data-unlink-reference]').forEach(b=>b.onclick=()=>{const id=b.dataset.unlinkReference;draftRefs=draftRefs.filter(ref=>ref!==id);if(reflectionOf===id)reflectionOf='';richEditor.removeReference(id);updateEditor();});
}
function startReflection(m){if(editor.value.trim()||richEditor.getImageIndexes().length||draftAudio||editing||annotationOf){toast('输入框中已有草稿，请先保存后再写联想');return;}setView('all');restoreEditor({content:'',html:'',images:[],reflectionOf:m.id,references:[m.id]});editor.focus();toast('写下新的联想，保存后会关联原笔记');}
function renderInsights(){
 const memos=active(),today=new Date();
 $('#workspaceDate').textContent=today.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
 const days=Array.from({length:7},(_,i)=>{const date=new Date(today);date.setDate(date.getDate()-6+i);const count=memos.filter(m=>dayKey(m.created)===dayKey(date)).length;return {date,count};});
 const maximum=Math.max(1,...days.map(d=>d.count)),total=days.reduce((n,d)=>n+d.count,0);
 $('#weekRange').textContent=(days[0].date.getMonth()+1)+'.'+days[0].date.getDate()+' – '+(today.getMonth()+1)+'.'+today.getDate();
 $('#weekTotal').textContent=total;$('#todayTotal').textContent='今天 '+days[6].count+' 条';$('#weekDays').textContent=days.filter(d=>d.count).length+' 天有记录';
 $('#weekChart').innerHTML=days.map(({date,count},i)=>`<button class="week-day ${i===6?'is-today':''}" data-day="${dayKey(date)}" ${count?'':'disabled'} aria-label="${dayKey(date)} ${count} 条笔记" title="${dayKey(date)} · ${count} 条"><span class="week-track"><i style="height:${count?Math.max(10,count/maximum*100):2}%"></i></span><span>${i===6?'今天':['日','一','二','三','四','五','六'][date.getDay()]}</span></button>`).join('');
 const ranked=allTags().map(tag=>({tag,count:memos.filter(m=>tagsOf(m.content).some(t=>t===tag||t.startsWith(tag+'/'))).length})).filter(t=>t.count).sort((a,b)=>b.count-a.count||a.tag.localeCompare(b.tag,'zh-CN')).slice(0,5);
 $('#usedTagCount').textContent=ranked.length?'前 '+ranked.length+' 个':'0 个';
 $('#frequentTags').innerHTML=ranked.length?ranked.map(({tag,count})=>`<button data-tag="${escape(tag)}"><span><i>#</i> ${escape(tag)}</span><span>${count}</span></button>`).join(''):'<p class="quiet-empty">用 #标签 连接相似的想法。<br>常用标签会出现在这里。</p>';
}
let heatColumns=10;
function renderHeat(){
 const counts={};active().forEach(m=>{const key=dayKey(m.created);counts[key]=(counts[key]||0)+1;});
 const today=dayKey(new Date()),end=new Date();end.setHours(0,0,0,0);end.setDate(end.getDate()+6-(end.getDay()+6)%7);
 const days=heatColumns*7,start=new Date(end);start.setDate(start.getDate()-(days-1));let html='';const months=[];
 for(let i=0;i<days;i++){const d=new Date(start);d.setDate(d.getDate()+i);const key=dayKey(d),n=counts[key]||0;
 if(i%7===6&&(!months.length||months.at(-1).month!==d.getMonth()))months.push({index:Math.floor(i/7),month:d.getMonth()});
 html+=`<button data-day="${key}" class="${n?'level'+(n<5?1:n<10?2:3):''} ${dateFilter===key?'selected':''} ${key===today?'today':''} ${key>today?'future':''}" ${!n?'disabled':''} title="${key} · ${n} 条笔记" aria-label="${key} ${n} 条笔记" ${key===today?'aria-current="date"':''}></button>`;
 }
 const labels=[];for(let i=months.length-1;i>=0;i--)if(!labels.length||labels.at(-1).index-months[i].index>=2)labels.push(months[i]);labels.reverse();$('#heatmap').style.setProperty('--heat-columns',heatColumns);$('#heatmap').innerHTML=html;$('#heatMonth').innerHTML=labels.map(m=>`<span data-week="${m.index}">${['一','二','三','四','五','六','七','八','九','十','十一','十二'][m.month]}月</span>`).join('');positionHeatMonths();
}
function positionHeatMonths(){const cells=$('#heatmap').children;if(!cells.length)return;const first=cells[0].getBoundingClientRect(),second=cells[7]?.getBoundingClientRect(),gap=second?Math.max(0,Math.round(second.left-first.right)):8,mapWidth=$('#heatmap').getBoundingClientRect().width;for(const label of $('#heatMonth').children){const week=Number(label.dataset.week);label.style.left=Math.min(mapWidth-36,week*(first.width+gap)-(week===heatColumns-1?10:0))+'px';}}
let heatResizeFrame=0;
function syncHeatmapToSidebar(){heatResizeFrame=0;if(document.body.classList.contains('is-resizing-sidebar'))return;const width=$('#sidebar').getBoundingClientRect().width;if(!width)return;const columns=Math.max(1,Math.floor((width-312)/24)+12);if(columns!==heatColumns){const focused=document.activeElement?.closest?.('#heatmap button')?.dataset.day;heatColumns=columns;renderHeat();if(focused)$('#heatmap button[data-day="'+focused+'"]')?.focus({preventScroll:true});}else positionHeatMonths();}
const scheduleHeatmapSync=()=>{clearTimeout(heatResizeFrame);heatResizeFrame=setTimeout(syncHeatmapToSidebar,120);};
new ResizeObserver(scheduleHeatmapSync).observe($('#sidebar'));window.addEventListener('fomo:sidebar-resize-end',scheduleHeatmapSync);

function render(skipSidebar=false){inlinePreviousCard=null;if(view==='random'&&!(randomGraph&&randomGraph.nodes.some(node=>node.id===randomCurrent&&!state.memos.find(memo=>memo.id===node.id)?.deleted)))pickRandom();$('#bootStatus')?.remove();const listScroll=$('#memos').scrollTop,focused=composer.contains(document.activeElement),selection=focused?richEditor.getSelection():null;if(composer.closest('#memos'))composerHome.after(composer);if(!skipSidebar)renderSidebar();const titles={all:'全部笔记',tag:'# '+activeTag,review:'每日回顾',random:'随机漫步',starred:'收藏笔记',untagged:'无标签',trash:'回收站',stats:'记录统计'};$('#viewTitle').textContent=titles[view];$('.search-wrap').hidden=view==='random';$('#composer').hidden=['trash','stats','review','random'].includes(view);$('#sortButton').hidden=['stats','random'].includes(view);$('#sortButton').innerHTML=icon('down');$('#sortButton').title='笔记列表菜单';$('#sortButton').setAttribute('aria-label',$('#sortButton').title);$('#searchFilter').classList.toggle('active',noteSource!=='all'||Object.values(searchFilters).some(Boolean));
 const imageFilter=view==='all'&&searchFilters.media==='images';$('#memos').classList.toggle('gallery-view',imageFilter&&imageView==='gallery'&&!editing);const imageViewSwitch=$('#imageViewSwitch');if(imageViewSwitch){imageViewSwitch.hidden=!imageFilter;imageViewSwitch.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.imageView===imageView)));}
 const list=filtered();if(editing){const index=list.findIndex(m=>m.id===editing);if(index>=pageSize)pageSize=Math.ceil((index+1)/50)*50;}$('#listSubtitle').textContent=query?`找到 ${list.length} 条相关笔记`:view==='all'?`共 ${list.length} 条笔记`:view==='trash'?'删除的笔记可在这里恢复。':`共 ${list.length} 条笔记`;
 const filterEntries=[['date',dateFilter],['anniversary',anniversaryFilter?'那年今日':''],['scope-untagged',view==='untagged'?'无标签':''],['starred',searchFilters.starred?'仅收藏':''],['noTags',searchFilters.noTags?'无标签':''],...mediaFilters(searchFilters.media).map(value=>['media:'+value,({images:'有图片',links:'有链接',voice:'有语音'})[value]||'']),['include',searchFilters.include?'包含：'+filterTagSummary(searchFilters.include):''],['exclude',searchFilters.exclude?'不包含：'+filterTagSummary(searchFilters.exclude):''],['source',noteSource!=='all'?({direct:'直接记录',annotation:'批注',reflection:'联想',import:'导入'})[noteSource]:''],['range',searchFilters.from||searchFilters.to?`${searchFilters.from||'最早'} 至 ${searchFilters.to||'今天'}`:'']].filter(([,label])=>label),extraFilter=filterEntries.length>0;$('#filterBar').hidden=!query&&!extraFilter;$('.list-heading').hidden=!!query||extraFilter;const countLabel=(view==='trash'?'回收站 · ':'')+'笔记（'+list.length+'）';$('#filterBar').innerHTML=`<div class="querybar-left"><span class="querybar-count" role="status" aria-live="polite">${countLabel}</span></div><div class="querybar-right"><div class="search-filter-chips">${filterEntries.map(([key,label])=>`<button type="button" class="querybar-chip" data-open-filter="${key}" aria-label="编辑筛选：${escape(label)}"><span class="querybar-chip-label">${escape(label)}</span><span class="querybar-chip-close" role="button" tabindex="0" data-remove-search-filter="${key}" aria-label="移除：${escape(label)}">${icon('close')}</span></button>`).join('')}</div><button id="queryFilterButton" type="button" class="querybar-filter-btn${filterEntries.length?' is-icon-only':''}" data-open-filter="all" aria-label="筛选" title="筛选">${icon('sliders')}${filterEntries.length?'':'<span>筛选</span>'}</button><button id="clearFilters" type="button" ${extraFilter?'':'hidden'}>清除全部</button></div>`;$('.search-wrap').classList.toggle('is-searching',!!query);const status=$('#searchResultsStatus');status.hidden=true;status.textContent=countLabel;
 if(view==='all'&&searchFilters.media==='images'&&!query&&!dateFilter&&!anniversaryFilter&&noteSource==='all'&&Object.entries(searchFilters).every(([key,value])=>key==='media'||!value)){$('#filterBar').hidden=true;status.hidden=true;}
 $('#specialPanel').innerHTML=view==='random'?`<div class="review-banner random-banner"><div class="random-actions"><button id="randomAgain">随机换起点</button><button id="randomCenter">居中当前</button><button id="randomEnd">退出</button></div></div>`:view==='review'?'<div class="review-banner"><div><h2>温故，知新。 <span id="reviewProgress" role="status"></span></h2><p>从今天以前的记录中固定选取；搜索和筛选会缩小范围。</p></div><div class="review-toolbar-actions"><button id="reviewSettings">回顾设置</button><button id="reviewEnd">返回列表</button></div></div>':view==='trash'?`<div class="trash-toolbar"><div class="trash-summary"><strong id="trashSummary" tabindex="-1">${state.memos.filter(m=>m.deleted).length} 条笔记</strong><span>移入回收站 ${TRASH_RETENTION_DAYS} 天后自动永久删除。</span></div><button id="emptyTrash" type="button" ${state.memos.some(m=>m.deleted)?'':'disabled'}>清空回收站</button></div>`:view==='stats'?statsHTML():'';
 if(!isWritingList())$('#memos').innerHTML=['stats','insight'].includes(view)?'':list.length?memoListHTML(list.slice(0,pageSize))+(list.length>pageSize?'<button id="loadMore" class="load-more">加载更多（还有 '+(list.length-pageSize)+' 条）</button>':''):`<div class="empty">${icon(view==='trash'?'trash':'notes')}<h3>${query||extraFilter?'没有找到相关笔记':view==='trash'?'回收站是空的':'这里还没有笔记'}</h3><p>${query||extraFilter?'试试其他关键词，或清除搜索与筛选。':view==='trash'?'删除的笔记会显示在这里，可恢复或彻底删除。':'在输入框里写下此刻的想法。'}</p>${query||extraFilter?'<button id="emptyClear" class="empty-clear" type="button">清除搜索与筛选</button>':view==='trash'?'':`<div class="empty-actions"><button id="emptyImport" class="empty-clear" type="button">导入备份</button></div>`}</div>`;
 document.querySelectorAll('#memos.gallery-view .gallery-card .memo-content').forEach(content=>{content.classList.remove('collapsed');content.tabIndex=0;content.setAttribute('role','button');content.setAttribute('aria-label','查看笔记详情');});
 if(['review','random'].includes(view)&&!list.length){const review=view==='review';$('#memos').innerHTML=`<div class="empty discovery-empty"><h3>${review?'当前范围暂无可回顾的笔记':'还没有可以漫步的笔记'}</h3><p>${review?'只回顾今天以前的记录。可以调整回顾设置，或清除搜索筛选后再试。':'先保存一条笔记，再从记录之间发现联系。'}</p><div class="empty-actions">${review?'<button id="emptyReviewSettings" class="primary-button">调整回顾设置</button>':''}<button id="emptyDiscoveryEnd">返回列表</button></div></div>`;$('#emptyReviewSettings')?.addEventListener('click',reviewDialog);$('#emptyDiscoveryEnd').onclick=endDiscovery;}
 if(view==='review'){const scope=document.createElement('div');scope.className='review-scope';scope.id='reviewScope';scope.textContent=reviewScope();$('#specialPanel .review-banner>div').append(scope);const done=list.filter(m=>isReviewed(m.id)).length;if(list.length){const progress=document.createElement('progress');progress.id='reviewMeter';progress.max=list.length;progress.value=done;progress.setAttribute('aria-label','今日回顾进度');$('#specialPanel .review-banner').append(progress);if(done===list.length){const complete=document.createElement('div');complete.id='reviewCompletion';complete.setAttribute('role','status');complete.textContent='当前范围已全部回顾';$('#specialPanel .review-banner>div').append(complete);}}}
 if(view==='random'){syncReviewStage();renderRandomCanvas();}
 renderWriting(list);
 if($('#loadMore'))$('#loadMore').onclick=()=>{pageSize+=50;render(true);};
 if(view==='review'){$('#reviewSettings').onclick=reviewDialog;$('#reviewEnd').onclick=endDiscovery;}
 if(view==='random'){const ready=randomActive().length>=RANDOM_MIN_NOTES;$('#randomAgain').disabled=!ready;$('#randomCenter').disabled=!randomGraph;$('#randomEnd').onclick=endDiscovery;$('#randomAgain').onclick=()=>{if(busy)return;pickRandom();render();$('#randomAgain')?.focus({preventScroll:true});};$('#randomCenter').onclick=()=>{const focus=randomNodeByUid(randomGraph?.focusedUid),tree=$('#randomTree');if(!focus||!tree)return;clearTimeout(windowResizeTimer);windowResizeTimer=0;randomZoom=1;layoutRandomGraph({center:true,animate:true});$('#randomCenter')?.focus({preventScroll:true});};}if(view==='review'){const reviewedCount=list.filter(m=>isReviewed(m.id)).length;$('#reviewProgress').textContent=list.length?`已回顾 ${reviewedCount} / ${list.length}`:'';}syncReviewStage();syncComposer();syncOverview();window.MemoShell?.render();window.MemoInteractions?.render();measureCards();$('#memos').scrollTop=listScroll;if(focused){editor.focus({preventScroll:true});richEditor.restoreSelection(selection);}
}
const statsNumber=value=>Number(value||0).toLocaleString('zh-CN');
const statsKey=date=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
const statsMonthName=key=>{const [year,month]=String(key).split('-').map(Number);return `${year}年${month}月`;};
function statsFirstMonth(){const dates=active().map(m=>new Date(m.created)).filter(d=>Number.isFinite(d.getTime())).sort((a,b)=>a-b);return dates.length?statsKey(dates[0]):statsMonth;}
function statsPickerHTML(){const pickerYear=statsPickerYear??Number(statsMonth.slice(0,4)),earliest=statsFirstMonth(),current=statsKey(new Date());
 const firstYear=Number(earliest.slice(0,4)),lastYear=Number(current.slice(0,4));
 return `<div class="stats-month-picker" role="dialog" aria-label="选择统计月份"><div class="stats-picker-head"><button type="button" class="stats-year-prev" data-stats-picker-year="${pickerYear-1}" aria-label="上一年" ${pickerYear<=firstYear?'disabled':''}>‹</button><strong>${pickerYear} 年</strong><button type="button" class="stats-year-next" data-stats-picker-year="${pickerYear+1}" aria-label="下一年" ${pickerYear>=lastYear?'disabled':''}>›</button></div><div class="stats-picker-months">${Array.from({length:12},(_,i)=>{const key=pickerYear+'-'+String(i+1).padStart(2,'0'),disabled=key>current||key<earliest,selected=key===statsMonth;return `<button type="button" data-stats-select-month="${key}" ${disabled?'disabled':''} ${selected?'class="active" aria-current="date"':''}>${i+1}月</button>`;}).join('')}</div></div>`;
}
function statsTicks(max){if(!max)return [0];const rough=max/4,magnitude=10**Math.floor(Math.log10(rough)),normal=rough/magnitude,step=Math.max(1,(normal<=1?1:normal<=2?2:normal<=5?5:10)*magnitude),top=Math.ceil(max/step)*step,values=[];for(let value=top;value>=0;value-=step)values.push(Math.round(value));return values;}
function statsDayChart(month){const max=Math.max(0,...month.days.map(day=>day.count)),ticks=statsTicks(max),top=ticks[0]||0;return `<div class="stats-daily-plot"><div class="stats-daily-chart" style="--stats-days:${month.days.length}" role="img" aria-label="${escape(statsMonthName(month.monthKey))}每日笔记分布">${month.days.map(day=>{const height=day.count&&top?Math.max(5,day.count/top*124):1;return `<i style="height:${height}px" class="${day.count?'has-value':'is-zero'}" title="${day.key} · ${day.count} 条笔记"></i>`;}).join('')}</div><div class="stats-daily-y" aria-hidden="true">${ticks.map(value=>`<span>${statsNumber(value)}</span>`).join('')}</div></div>`;}
const statsHeatLevel=count=>MemoCore.statsHeatLevel(count);
function statsHeatmap(data){const now=new Date(),today=dayKey(now),leading=new Date(data[0]?.key+'T00:00:00').getDay();let cells=Array.from({length:leading},()=>'<i class="blank" aria-hidden="true"></i>').join('');data.forEach(item=>{const level=statsHeatLevel(item.count),label=`${item.key} ${item.count} 条笔记`;cells+=`<span class="cell level${level} ${item.key===today?'today':''}" title="${label}" aria-label="${label}"></span>`;});const trailing=(7-((leading+data.length)%7))%7;cells+='<i class="blank" aria-hidden="true"></i>'.repeat(trailing);
  const marks=new Map();for(let index=0;index<data.length;index++){const date=new Date(data[index].key+'T00:00:00');if(!marks.has(date.getMonth()))marks.set(date.getMonth(),{month:date.getMonth(),column:Math.floor((leading+index)/7)+1});}const labels=[...marks.values()].sort((a,b)=>a.column-b.column).map(item=>`<span data-short="${item.month+1}月" style="grid-column:${item.column}">${['一','二','三','四','五','六','七','八','九','十','十一','十二'][item.month]}月</span>`).join('');
  const columns=Math.max(1,Math.ceil((leading+data.length)/7)),weekdays=['日','','二','','四','','六'];return `<div class="stats-heatmap-plot"><div class="stats-calendar" style="grid-template-columns:repeat(${columns},minmax(0,1fr))">${cells}</div><div class="stats-weekdays" aria-hidden="true">${weekdays.map(day=>`<span>${day}</span>`).join('')}</div></div><div class="stats-month-labels" style="grid-template-columns:repeat(${columns},minmax(0,1fr))">${labels}</div>`;}
function statsCategoryColors(rows,kind=''){if(kind==='media'){const map={'文本':'#00b6e3','图片':'#ff8833','音频':'#8aba56','链接':'#ea4c89'};return rows.map(row=>map[row.name]||'#9774d0');}if(kind==='platform'){const map={'客户端':'#fc636b','导入':'#6a67ce'};return rows.map(row=>map[row.name]||'#1aafd0');}return rows.map((_,index)=>statsPalette[index%statsPalette.length]);}
function statsDonut(rows,size='56px',kind=''){const palette=statsCategoryColors(rows,kind),total=rows.reduce((sum,row)=>sum+row.count,0),r=45,inner=27,gap=rows.filter(row=>row.count>0).length>1?2:0;if(!total)return `<span class="stats-mini-donut" style="width:${size};height:${size}" role="img" aria-label="暂无分布数据"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="stats-donut-empty" cx="50" cy="50" r="36"/></svg></span>`;const point=(angle,radius)=>[50+Math.cos(angle*Math.PI/180)*radius,50+Math.sin(angle*Math.PI/180)*radius],active=rows.map((row,index)=>({row,index})).filter(item=>item.row.count>0);if(active.length===1){const {row,index}=active[0];return `<span class="stats-mini-donut" style="width:${size};height:${size}" role="img" aria-label="${escape(row.name)} ${statsNumber(row.count)} 条"><svg viewBox="0 0 100 100"><circle class="stats-donut-slice" cx="50" cy="50" r="36" stroke="${palette[index]}" stroke-width="18"><title>${escape(row.name)}：${statsNumber(row.count)} 条 · 100%</title></circle></svg></span>`;}let cursor=-90;const paths=[];for(const {row,index} of active){const span=row.count/total*360,start=cursor+gap/2,end=cursor+span-gap/2,large=span-gap>180?1:0,[x1,y1]=point(start,r),[x2,y2]=point(end,r),[x3,y3]=point(end,inner),[x4,y4]=point(start,inner);cursor+=span;paths.push(`<path class="stats-donut-slice" d="M${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2} L${x3} ${y3} A${inner} ${inner} 0 ${large} 0 ${x4} ${y4}Z" fill="${palette[index]}"><title>${escape(row.name)}：${statsNumber(row.count)} 条 · ${Math.round(row.count/total*100)}%</title></path>`);}return `<span class="stats-mini-donut" style="width:${size};height:${size}" role="img" aria-label="共 ${statsNumber(total)} 条"><svg viewBox="0 0 100 100">${paths.join('')}</svg></span>`;}
function statsPreviewSvg(body,label){return `<svg class="stats-preview-svg" viewBox="0 0 100 100" role="img" aria-label="${escape(label)}">${body}</svg>`;}
function statsMiniTree(data){const rows=data.tags.filter(row=>row.count>0),roots=rows.filter(row=>row.level===1).sort((a,b)=>b.count-a.count).slice(0,8);if(!roots.length)return '<span class="stats-preview-empty">暂无标签</span>';const point=(angle,radius)=>[50+Math.cos(angle)*radius,50+Math.sin(angle)*radius],branches=[],nodes=[],span=Math.PI*2/roots.length;let cursor=-Math.PI/2;roots.forEach(root=>{const angle=cursor+span/2,[rx,ry]=point(angle,30),stem=point(angle,14);branches.push(`<path d="M50 50 Q${stem[0]} ${stem[1]} ${rx} ${ry}"><title>#${escape(root.name)} · ${root.count} 条</title></path>`);nodes.push(`<circle cx="${rx}" cy="${ry}" r="1.35"><title>#${escape(root.name)} · ${root.count} 条</title></circle>`);const leaves=rows.filter(row=>row.level>1&&row.name.startsWith(root.name+'/')).sort((a,b)=>b.count-a.count).slice(0,30),usable=span*.82;if(!leaves.length){const [x,y]=point(angle,46);branches.push(`<path d="M${rx} ${ry} L${x} ${y}"><title>#${escape(root.name)} · ${root.count} 条</title></path>`);nodes.push(`<circle cx="${x}" cy="${y}" r="1"/>`);}else leaves.forEach((leaf,index)=>{const leafAngle=cursor+span*.09+(index+1)*usable/(leaves.length+1),[x,y]=point(leafAngle,44+(index%3)*1.2),bend=point(leafAngle,37);branches.push(`<path d="M${rx} ${ry} Q${bend[0]} ${bend[1]} ${x} ${y}"><title>#${escape(leaf.name)} · ${leaf.count} 条</title></path>`);nodes.push(`<circle cx="${x}" cy="${y}" r=".72"/>`);});cursor+=span;});return statsPreviewSvg(`<g class="stats-tree-preview">${branches.join('')}${nodes.join('')}<circle class="stats-preview-core" cx="50" cy="50" r="2.2"/></g>`,'标签树缩略图');}
function statsMiniTreemap(data){const rows=data.tags.filter(row=>row.count>0).slice(0,48);if(!rows.length)return '<span class="stats-preview-empty">暂无标签</span>';const rects=[],colors=['#7c8c88','#12b96b','#25c477','#63d398','#0daa5d','#9bdbac','#3bc886','#7a8f89','#b3e6c2'];const split=(items,x,y,w,h,start=0)=>{if(!items.length)return;if(items.length===1){const row=items[0],gap=w>2&&h>2?.45:0;rects.push(`<rect x="${x+gap}" y="${y+gap}" width="${Math.max(.6,w-gap*2)}" height="${Math.max(.6,h-gap*2)}" fill="${colors[(start+row.level)%colors.length]}"><title>#${escape(row.name)} · ${row.count} 条</title></rect>`);return;}const sum=items.reduce((value,row)=>value+Math.max(1,row.count),0);let left=[],right=[],leftSum=0,best=Infinity;for(let index=0;index<items.length-1;index++){leftSum+=Math.max(1,items[index].count);const rightSum=sum-leftSum,difference=Math.abs(leftSum-rightSum);if(difference<best){best=difference;left=items.slice(0,index+1);right=items.slice(index+1);}}if(!left.length){left=items.slice(0,1);right=items.slice(1);}const ratio=left.reduce((value,row)=>value+Math.max(1,row.count),0)/sum;if(w>=h){const width=w*ratio;split(left,x,y,width,h,start);split(right,x+width,y,w-width,h,start+left.length);}else{const height=h*ratio;split(left,x,y,w,height,start);split(right,x,y+height,w,h-height,start+left.length);}};split(rows,0,0,100,100);return statsPreviewSvg(`<g>${rects.join('')}</g>`,'标签矩阵缩略图');}
function statsMiniWords(data){const rows=data.wordDistribution,max=Math.max(1,...rows.map(row=>row.count)),n=rows.length,span=Math.PI*2/n,gap=.08,paths=[],rings=[1,2,3].map(ring=>`<circle cx="50" cy="50" r="${10+ring*12}"/>`).join('');rows.forEach((row,index)=>{const start=-Math.PI/2+index*span+gap,end=-Math.PI/2+(index+1)*span-gap,outer=11+Math.max(.06,row.count/max)*37,inner=7,[x1,y1]=[50+Math.cos(start)*outer,50+Math.sin(start)*outer],[x2,y2]=[50+Math.cos(end)*outer,50+Math.sin(end)*outer],[x3,y3]=[50+Math.cos(end)*inner,50+Math.sin(end)*inner],[x4,y4]=[50+Math.cos(start)*inner,50+Math.sin(start)*inner];paths.push(`<path d="M${x4} ${y4} L${x1} ${y1} A${outer} ${outer} 0 0 1 ${x2} ${y2} L${x3} ${y3} A${inner} ${inner} 0 0 0 ${x4} ${y4}Z" fill="${statsPalette[index%statsPalette.length]}"><title>${escape(row.label||'字数')} · ${row.count} 条</title></path>`);});return statsPreviewSvg(`<g class="stats-words-preview"><g class="stats-preview-rings">${rings}</g>${paths.join('')}</g>`,'字数分布缩略图');}
function statsMiniTime(data){const lookup=new Map(data.timeDistribution.map(row=>[row.weekday+'-'+row.hour,row.count])),max=Math.max(1,...data.timeDistribution.map(row=>row.count)),dots=[];for(let weekday=1;weekday<=7;weekday++)for(let hour=0;hour<24;hour++){const count=lookup.get(weekday+'-'+hour)||0,r=count?1+Math.sqrt(count/max)*3.2:.42;dots.push(`<circle cx="${3+hour*4.08}" cy="${6+(weekday-1)*14}" r="${r}" opacity="${count?Math.max(.45,count/max):.18}"><title>${['周一','周二','周三','周四','周五','周六','周日'][weekday-1]} ${hour}h · ${count} 条</title></circle>`);}return statsPreviewSvg(`<g class="stats-time-preview"><g class="stats-preview-grid">${[0,6,12,18,23].map(hour=>`<line x1="${3+hour*4.08}" y1="2" x2="${3+hour*4.08}" y2="96"/>`).join('')}</g>${dots.join('')}</g>`,'时间分布缩略图');}
function statsMini(kind,data){if(kind==='tags')return statsMiniTree(data);if(kind==='tagContent')return statsMiniTreemap(data);if(kind==='words')return statsMiniWords(data);if(kind==='time')return statsMiniTime(data);if(kind==='platform')return statsDonut(data.platformDistribution,'100px','platform');return statsDonut(data.mediaDistribution,'100px','media');}
function statsAnalysisCards(data){const cards=[['tags','标签树','树状图，展示标签层级关系'],['tagContent','标签矩阵','矩阵图，展示标签层级关系'],['words','字数分布','极坐标柱状图，展示笔记字数分布'],['time','时间分布','散点图，展示记录时间分布'],['platform','平台分布','饼状图，展示记录平台分布'],['media','媒体分布','饼状图，展示笔记媒体分布']];return cards.map(([kind,title,description])=>`<button type="button" class="stats-analysis-card" data-stats-chart="${kind}"><span class="stats-analysis-visual">${statsMini(kind,data)}</span><span class="stats-analysis-copy"><strong><span>${title}</span></strong><small>${description}</small><em>查看</em></span></button>`).join('');}
function statsHTML(){const month=MemoCore.statsForMonth(state,statsMonth),calendar=MemoCore.statsCalendar(state,new Date()),yearCount=calendar.reduce((sum,day)=>sum+day.count,0),data=MemoCore.allStatistics(state);
 return `<div class="stats-page"><section class="stats-card stats-month-card"><header class="stats-card-head"><div class="stats-month-control"><button type="button" class="stats-month-button" data-stats-month aria-haspopup="dialog" aria-expanded="${statsPickerYear!==null}">${month.monthKey}<span aria-hidden="true">⌄</span></button>${statsPickerYear!==null?statsPickerHTML():''}</div><button type="button" class="stats-share" data-stats-share>分享</button></header><div class="stats-kpis" aria-label="${escape(statsMonthName(month.monthKey))}统计"><div><strong>${statsNumber(month.count)}</strong><span>笔记</span></div><div><strong>${statsNumber(month.wordCount)}</strong><span>字数</span></div><div><strong>${statsNumber(month.maxDay)}</strong><span>单日最多条数</span></div><div><strong>${statsNumber(month.maxWordDay)}</strong><span>单日最多字数</span></div><div><strong>${statsNumber(month.recordDays)}</strong><span>坚持记录天数</span></div></div>${statsDayChart(month)}</section><section class="stats-card stats-year-card"><header class="stats-card-head"><h2>最近一年记录 ${statsNumber(yearCount)} 条笔记</h2><button type="button" class="stats-share" data-stats-year-share>分享</button></header>${statsHeatmap(calendar)}</section><section class="stats-analysis-grid" aria-label="更多统计分析">${statsAnalysisCards(data)}</section></div>`;}
const statsPalette=['#1ec46f','#5966c6','#f06b82','#efa13d','#40aecb','#9774d0','#55b96d','#76a48b'];
function statsLegend(rows,kind=''){const total=rows.reduce((sum,row)=>sum+row.count,0),palette=statsCategoryColors(rows,kind);return `<div class="stats-chart-legend">${rows.length?rows.map((row,index)=>`<div><i style="background:${palette[index]}"></i><span>${escape(row.name)}</span><b>${statsNumber(row.count)}</b><small>${total?Math.round(row.count/total*100):0}%</small></div>`).join(''):'<p>暂无数据</p>'}</div>`;}
function statsDirectTagChildren(rows,parent){const prefix=parent.name+'/';return rows.filter(row=>row.level===parent.level+1&&row.name.startsWith(prefix)&&!row.name.slice(prefix.length).includes('/')).sort((a,b)=>b.count-a.count||a.leaf.localeCompare(b.leaf,'zh-CN'));}
function statsRadialTree(rows){const roots=rows.filter(row=>row.level===1).sort((a,b)=>b.count-a.count).slice(0,8);if(!roots.length)return '<p class="stats-chart-empty">还没有可统计的标签。</p>';const width=900,height=650,cx=450,cy=325,total=roots.reduce((sum,row)=>sum+row.count,0)||1;let cursor=-Math.PI/2;const branches=[],labels=[],nodes=[];const point=(angle,radius)=>[cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius];
 const draw=(row,start,end,depth,parentPoint)=>{const angle=(start+end)/2,radius=Math.min(312,98+(depth-1)*55),[x,y]=point(angle,radius),children=statsDirectTagChildren(rows,row),expanded=!statsTreeCollapsed.has(row.name),toggle=children.length?`data-stats-tree-toggle="${escape(row.name)}" role="button" tabindex="0" aria-expanded="${expanded}"`:'',source=parentPoint||[cx,cy],curve=point(angle,(Math.hypot(source[0]-cx,source[1]-cy)+radius)/2);branches.push(`<path d="M${source[0]} ${source[1]} Q${curve[0]} ${curve[1]} ${x} ${y}"><title>#${escape(row.name)} · ${row.count} 条</title></path>`);nodes.push(`<circle cx="${x}" cy="${y}" r="${depth===1?3.5:2.5}"><title>#${escape(row.name)} · ${row.count} 条</title></circle>`);const degrees=angle*180/Math.PI,flip=Math.cos(angle)<0,tx=depth===1?x:x+Math.cos(angle)*5,ty=depth===1?y-8:y+Math.sin(angle)*5;labels.push(`<text ${toggle} class="${depth===1?'stats-radial-root':'stats-radial-leaf'}" x="${tx}" y="${ty}" ${depth===1?'text-anchor="middle"':`transform="rotate(${degrees} ${tx} ${ty})" text-anchor="${flip?'end':'start'}"`}>${escape(row.leaf).slice(0,14)}</text>`);if(!expanded||!children.length)return;const sum=children.reduce((value,child)=>value+Math.max(1,child.count),0),usable=(end-start)*.9;let childCursor=start+(end-start)*.05;for(const child of children){const childSpan=usable*Math.max(1,child.count)/sum;draw(child,childCursor,childCursor+childSpan,depth+1,[x,y]);childCursor+=childSpan;}};
 for(const root of roots){const span=Math.PI*2*root.count/total;draw(root,cursor,cursor+span,1,null);cursor+=span;}
 return `<div class="stats-radial-wrap"><svg class="stats-radial-tree" viewBox="0 0 ${width} ${height}" role="img" aria-label="标签层级径向树图"><g class="stats-radial-branches">${branches.join('')}</g><g class="stats-radial-nodes">${nodes.join('')}</g><g>${labels.join('')}</g><circle class="stats-radial-core" cx="${cx}" cy="${cy}" r="6"/></svg></div>`;}
function statsTreemap(rows){const byName=new Map(rows.map(row=>[row.name,row]));while(statsTreemapPath.length){const node=byName.get(statsTreemapPath.at(-1));if(node&&statsDirectTagChildren(rows,node).length)break;statsTreemapPath.pop();}const focus=statsTreemapPath.length?byName.get(statsTreemapPath.at(-1)):null,roots=focus?[focus]:rows.filter(row=>row.level===1).sort((a,b)=>b.count-a.count).slice(0,8);if(!roots.length)return '<p class="stats-chart-empty">还没有可统计的标签。</p>';const tones=['#7c8c88','#08ae64','#16bd6e','#22c874','#62ce94','#0daa5d','#92dbae','#46c985','#7bd7a4'];const renderNode=(row,index)=>{const children=statsDirectTagChildren(rows,row),interactive=children.length>0,name=escape(row.name),nodeAttrs=interactive?`data-stats-treemap-node="${name}" role="button" tabindex="0" aria-expanded="true"`:'',arrow=interactive?'▶ ':'';return `<section class="stats-treemap-root${focus?' is-focused':''}" style="--weight:${Math.max(1,row.count)};--tone:${tones[index%tones.length]}"><b data-stats-treemap-label="${name}" ${nodeAttrs} title="#${name} · ${row.count} 条"><span>${arrow}</span>${escape(row.leaf)}</b>${children.length?`<div>${children.map((child,childIndex)=>{const nested=statsDirectTagChildren(rows,child).length>0;return `<i data-stats-treemap-label="${escape(child.name)}" ${nested?`data-stats-treemap-node="${escape(child.name)}" role="button" tabindex="0" aria-expanded="true"`:'tabindex="-1"'} style="--weight:${Math.max(1,child.count)};--tone:${tones[(index+childIndex+1)%tones.length]}" title="#${escape(child.name)} · ${child.count} 条"><span>${nested?'▶ ':''}${escape(child.leaf)}</span></i>`;}).join('')}</div>`:''}</section>`;};const crumbs=statsTreemapPath.map((name,index)=>{const row=byName.get(name);return `<span aria-hidden="true">›</span><button type="button" data-stats-treemap-step="${index}">#${escape(row?.leaf||name.split('/').pop())}</button>`;}).join('');return `<div class="stats-treemap-wrap"><nav class="stats-treemap-breadcrumb" aria-label="标签矩阵路径" ${statsTreemapPath.length?'':'hidden'}><button type="button" data-stats-treemap-step="-1">全部标签</button>${crumbs}</nav><div class="stats-treemap${focus?' has-focus':''}" role="img" aria-label="标签层级矩形树图">${roots.map(renderNode).join('')}</div></div>`;}
function statsPolarBars(rows){const cx=330,cy=330,inner=42,maxRadius=274,max=Math.max(1,...rows.map(row=>row.count)),n=Math.max(1,rows.length),span=Math.PI*2/n,gap=.07,paths=[],rings=[];for(let ring=1;ring<=5;ring++){const r=inner+(maxRadius-inner)*ring/5,value=Math.round(max*ring/5);rings.push(`<circle cx="${cx}" cy="${cy}" r="${r}"/><text x="${cx+6}" y="${cy-r+4}">${statsNumber(value)}</text>`);}const point=(angle,radius)=>[cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius];rows.forEach((row,index)=>{const start=-Math.PI/2+index*span+gap/2,end=-Math.PI/2+(index+1)*span-gap/2,r=inner+(maxRadius-inner)*Math.max(.04,row.count/max),[x1,y1]=point(start,r),[x2,y2]=point(end,r),[xi1,yi1]=point(end,inner),[xi2,yi2]=point(start,inner);paths.push(`<path d="M${xi2} ${yi2} L${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2} L${xi1} ${yi1} A${inner} ${inner} 0 0 0 ${xi2} ${yi2}Z" fill="${statsPalette[index%statsPalette.length]}"><title>${escape(row.label)}：${row.count} 条</title></path>`);});return `<div class="stats-polar-wrap"><svg class="stats-polar-chart" viewBox="0 0 660 660" role="img" aria-label="字数分布极坐标柱状图"><g class="stats-polar-rings">${rings.join('')}</g><g>${paths.join('')}</g></svg></div>`;}
function statsBubbleChart(rows){const days=[[6,'周六'],[5,'周五'],[4,'周四'],[3,'周三'],[2,'周二'],[1,'周一'],[7,'周日']],lookup=new Map(rows.map(row=>[row.weekday+'-'+row.hour,row.count]));return `<div class="stats-bubble-layout"><div class="stats-bubble-weekdays">${days.map(([,label])=>`<span>${label}</span>`).join('')}</div><div class="stats-bubble-plot" role="img" aria-label="按星期和小时展示的记录时间气泡图">${days.flatMap(([weekday,label])=>Array.from({length:24},(_,hour)=>{const count=lookup.get(weekday+'-'+hour)||0,size=Math.min(35,count*.7);return `<span class="stats-bubble-cell"><i class="${count?'has-value':'is-zero'}" style="--size:${size}px" title="${label} ${String(hour).padStart(2,'0')}h · ${count} 条"></i></span>`;})).join('')}</div><div></div><div class="stats-bubble-hours">${Array.from({length:24},(_,hour)=>`<span>${hour}</span>`).join('')}</div></div>`;}
function openStatsChart(kind){if(!$('#dialog').open){statsTreeCollapsed.clear();statsTreemapPath.length=0;}const data=MemoCore.allStatistics(state),titles={tags:'标签树',tagContent:'标签矩阵',words:'字数分布',time:'时间分布',platform:'平台分布',media:'媒体分布'},title=titles[kind]||'统计分析';let body='';
 if(kind==='tags')body=statsRadialTree(data.tags);
 else if(kind==='tagContent')body=statsTreemap(data.tags);
 else if(kind==='words')body=statsPolarBars(data.wordDistribution);
 else if(kind==='time')body=statsBubbleChart(data.timeDistribution);
  else {const rows=kind==='platform'?data.platformDistribution:data.mediaDistribution;body=`<div class="stats-chart-pie">${statsDonut(rows,'360px',kind)}${statsLegend(rows,kind)}</div>`;}
 modal(title,body);$('#dialog').classList.add('statistics-dialog');$('#dialogBody').scrollTop=0;attachStatsChartInteractions(kind,data);attachStatsZoom(kind);}
function attachStatsChartInteractions(kind,data){if(kind==='tags'){const focusName=document.activeElement?.dataset?.statsTreeToggle;const bind=el=>{const toggle=()=>{const name=el.dataset.statsTreeToggle;if(statsTreeCollapsed.has(name))statsTreeCollapsed.delete(name);else statsTreeCollapsed.add(name);openStatsChart('tags');queueMicrotask(()=>[...document.querySelectorAll('[data-stats-tree-toggle]')].find(item=>item.dataset.statsTreeToggle===name)?.focus({preventScroll:true}));};el.addEventListener('click',toggle);el.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();toggle();}});};document.querySelectorAll('[data-stats-tree-toggle]').forEach(bind);if(focusName)queueMicrotask(()=>[...document.querySelectorAll('[data-stats-tree-toggle]')].find(item=>item.dataset.statsTreeToggle===focusName)?.focus({preventScroll:true}));return;}
 if(kind==='tagContent'){const drill=element=>{const name=element.dataset.statsTreemapNode,index=statsTreemapPath.indexOf(name);if(index>=0)statsTreemapPath.length=index+1;else statsTreemapPath.push(name);openStatsChart('tagContent');queueMicrotask(()=>document.querySelector(`[data-stats-treemap-node="${CSS.escape(name)}"]`)?.focus({preventScroll:true}));};document.querySelectorAll('[data-stats-treemap-node]').forEach(element=>{element.addEventListener('click',()=>drill(element));element.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();drill(element);}});});document.querySelectorAll('[data-stats-treemap-step]').forEach(button=>button.addEventListener('click',()=>{const step=Number(button.dataset.statsTreemapStep);statsTreemapPath.length=step+1;openStatsChart('tagContent');queueMicrotask(()=>document.querySelector(`[data-stats-treemap-step="${step}"]`)?.focus({preventScroll:true}));}));return;}
}
function attachStatsZoom(kind){if(kind!=='tags')return;const svg=document.querySelector('.stats-radial-tree');if(!svg)return;let box={x:0,y:0,w:900,h:650},drag=null;const apply=()=>svg.setAttribute('viewBox',box.x+' '+box.y+' '+box.w+' '+box.h),clamp=()=>{const minX=Math.min(0,900-box.w),maxX=Math.max(0,900-box.w),minY=Math.min(0,650-box.h),maxY=Math.max(0,650-box.h);box.x=Math.max(minX,Math.min(maxX,box.x));box.y=Math.max(minY,Math.min(maxY,box.y));};svg.addEventListener('wheel',event=>{event.preventDefault();const point=svg.createSVGPoint();point.x=event.clientX;point.y=event.clientY;const local=point.matrixTransform(svg.getScreenCTM()?.inverse()),factor=event.deltaY<0?.88:1.12,width=Math.max(112.5,Math.min(1800,box.w*factor)),height=width*(650/900),ratio=width/box.w;box.x=local.x-(local.x-box.x)*ratio;box.y=local.y-(local.y-box.y)*ratio;box.w=width;box.h=height;clamp();apply();},{passive:false});svg.addEventListener('pointerdown',event=>{if(event.button!==0)return;drag={x:event.clientX,y:event.clientY,box:{...box},width:svg.getBoundingClientRect().width,height:svg.getBoundingClientRect().height};svg.classList.add('is-panning');svg.setPointerCapture?.(event.pointerId);});svg.addEventListener('pointermove',event=>{if(!drag)return;box.x=drag.box.x-(event.clientX-drag.x)*drag.box.w/Math.max(1,drag.width);box.y=drag.box.y-(event.clientY-drag.y)*drag.box.h/Math.max(1,drag.height);clamp();apply();});const endPan=event=>{if(!drag)return;drag=null;svg.classList.remove('is-panning');svg.releasePointerCapture?.(event.pointerId);};svg.addEventListener('pointerup',endPan);svg.addEventListener('pointercancel',endPan);}
async function openStatsShare(){const month=MemoCore.statsForMonth(state,statsMonth);modal('分享记录统计',`<div class="stats-share-preview" aria-busy="true"><p id="statsShareStatus" role="status">正在生成统计图片…</p><img id="statsSharePreview" alt="${escape(statsMonthName(month.monthKey))}记录统计图片" hidden></div><div class="dialog-actions"><button type="button" id="closeStatsShare">关闭</button><button type="button" id="saveStatsShare" class="primary-button" disabled>保存图片</button></div>`);$('#dialog').classList.add('statistics-dialog','stats-share-dialog');$('#closeStatsShare').onclick=()=>$('#dialog').close();
 try{await document.fonts?.ready;const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1440;const context=canvas.getContext('2d');if(!context)throw Error('当前环境无法绘制图片');context.fillStyle='#f3f3f1';context.fillRect(0,0,canvas.width,canvas.height);context.fillStyle='#ffffff';context.beginPath();context.roundRect(48,48,984,1344,28);context.fill();context.fillStyle='#19ba67';context.beginPath();context.roundRect(96,96,54,54,16);context.fill();context.fillStyle='#ffffff';context.font='700 34px Inter, "Microsoft YaHei", sans-serif';context.textAlign='center';context.fillText('F',123,134);context.textAlign='left';context.fillStyle='#232323';context.font='700 56px Inter, "Microsoft YaHei", sans-serif';context.fillText('记录统计',176,144);context.fillStyle='#8b8b8b';context.font='400 26px Inter, "Microsoft YaHei", sans-serif';context.fillText(statsMonthName(month.monthKey),96,218);
 const metrics=[['笔记',month.count],['字数',month.wordCount],['单日最多条数',month.maxDay],['单日最多字数',month.maxWordDay],['坚持记录天数',month.recordDays]];metrics.forEach(([label,value],index)=>{const x=96+index*182;context.fillStyle='#222222';context.font='700 42px Inter, "Microsoft YaHei", sans-serif';context.fillText(statsNumber(value),x,320);context.fillStyle='#8e8e8e';context.font='400 21px Inter, "Microsoft YaHei", sans-serif';context.fillText(label,x,360);});context.strokeStyle='#ededed';context.lineWidth=1;context.beginPath();context.moveTo(96,410);context.lineTo(984,410);context.stroke();context.fillStyle='#777777';context.font='400 22px Inter, "Microsoft YaHei", sans-serif';context.fillText('每日记录',96,462);
 const max=Math.max(1,...month.days.map(day=>day.count)),left=112,right=968,top=520,bottom=940,step=(right-left)/month.days.length;month.days.forEach((day,index)=>{const height=day.count?Math.max(16,day.count/max*390):5;context.fillStyle=day.count?'#a9e5c6':'#ececec';context.fillRect(left+index*step, bottom-height, Math.max(4,step-8), height);});context.fillStyle='#9b9b9b';context.font='400 18px Inter, "Microsoft YaHei", sans-serif';context.fillText('1',left,990);context.textAlign='right';context.fillText(String(month.days.length),right,990);context.textAlign='left';context.fillStyle='#6c6c6c';context.font='500 24px Inter, "Microsoft YaHei", sans-serif';context.fillText('最近一年记录 '+statsNumber(MemoCore.statsCalendar(state,new Date()).reduce((sum,day)=>sum+day.count,0))+' 条笔记',96,1080);context.fillStyle='#b1b1b1';context.font='400 20px Inter, "Microsoft YaHei", sans-serif';context.fillText('持续记录，意义自然浮现。',96,1290);context.textAlign='right';context.fillStyle='#19ba67';context.font='700 24px Inter, sans-serif';context.fillText('Fomo',984,1290);
 const preview=$('#statsSharePreview'),status=$('#statsShareStatus'),save=$('#saveStatsShare');if(!preview||!status||!save)return;preview.src=canvas.toDataURL('image/png');preview.hidden=false;status.hidden=true;$('.stats-share-preview').setAttribute('aria-busy','false');save.disabled=false;save.onclick=()=>{const link=document.createElement('a');link.download='fomo-stats-'+month.monthKey+'.png';link.href=preview.src;link.click();};}catch(error){const status=$('#statsShareStatus');if(status){status.hidden=false;status.textContent='图片生成失败：'+error.message;}}
}
async function showStatsShareCanvas({title,alt,filename,draw}){modal(title,`<div class="stats-share-preview" aria-busy="true"><p id="statsShareStatus" role="status">正在生成统计图片…</p><img id="statsSharePreview" alt="${escape(alt)}" hidden></div><div class="dialog-actions"><button type="button" id="closeStatsShare">关闭</button><button type="button" id="saveStatsShare" class="primary-button" disabled>保存图片</button></div>`);$('#dialog').classList.add('statistics-dialog','stats-share-dialog');$('#closeStatsShare').onclick=()=>$('#dialog').close();try{await document.fonts?.ready;const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1440;const context=canvas.getContext('2d');if(!context)throw Error('当前环境无法绘制图片');draw(context,canvas);const preview=$('#statsSharePreview'),status=$('#statsShareStatus'),save=$('#saveStatsShare');if(!preview||!status||!save)return;preview.src=canvas.toDataURL('image/png');preview.hidden=false;status.hidden=true;$('.stats-share-preview').setAttribute('aria-busy','false');save.disabled=false;save.onclick=()=>{const link=document.createElement('a');link.download=filename;link.href=preview.src;link.click();};}catch(error){const status=$('#statsShareStatus');if(status){status.hidden=false;status.textContent='图片生成失败：'+error.message;}}}
async function openStatsYearShare(){const calendar=MemoCore.statsCalendar(state,new Date()),first=calendar[0]?.key||dayKey(new Date()),last=calendar.at(-1)?.key||first,yearly=active().filter(memo=>{const key=dayKey(memo.created);return key>=first&&key<=last;}),wordCount=yearly.reduce((sum,memo)=>sum+MemoCore.memoWordCount(memo),0),tagCount=new Set(yearly.flatMap(memo=>tagsOf(memo.content||''))).size,today=dayKey(new Date());
 await showStatsShareCanvas({title:'分享记录统计',alt:'最近一年记录统计图片',filename:'fomo-stats-year-'+last+'.png',draw:(context,canvas)=>{context.fillStyle='#f3f3f1';context.fillRect(0,0,canvas.width,canvas.height);context.fillStyle='#ffffff';context.beginPath();context.roundRect(48,48,984,1344,28);context.fill();context.fillStyle='#19ba67';context.beginPath();context.roundRect(96,96,54,54,16);context.fill();context.fillStyle='#ffffff';context.font='700 34px Inter, "Microsoft YaHei", sans-serif';context.textAlign='center';context.fillText('F',123,134);context.textAlign='left';context.fillStyle='#232323';context.font='700 56px Inter, "Microsoft YaHei", sans-serif';context.fillText('记录统计',176,144);context.fillStyle='#8b8b8b';context.font='400 24px Inter, "Microsoft YaHei", sans-serif';context.fillText('最近一年 · '+first+' 至 '+last,96,218);
 const metrics=[['笔记',yearly.length],['字数',wordCount],['记录天数',calendar.filter(day=>day.count>0).length],['标签',tagCount]];metrics.forEach(([label,value],index)=>{const x=96+index*232;context.fillStyle='#222222';context.font='700 42px Inter, "Microsoft YaHei", sans-serif';context.fillText(statsNumber(value),x,320);context.fillStyle='#8e8e8e';context.font='400 21px Inter, "Microsoft YaHei", sans-serif';context.fillText(label,x,360);});context.strokeStyle='#ededed';context.lineWidth=1;context.beginPath();context.moveTo(96,410);context.lineTo(984,410);context.stroke();context.fillStyle='#777777';context.font='400 22px Inter, "Microsoft YaHei", sans-serif';context.fillText('热力图',96,462);
 const leading=new Date(first+'T00:00:00').getDay(),columns=Math.ceil((leading+calendar.length)/7),cell=13,gap=4,left=96,top=505,colors=['#EFEFEF','#DEF0E4','#B5E0C6','#7DCC9E','#4EA87A','#2E8B57'];for(let index=0;index<calendar.length;index++){const position=leading+index,column=Math.floor(position/7),row=position%7,item=calendar[index],x=left+column*(cell+gap),y=top+row*(cell+gap);context.fillStyle=colors[statsHeatLevel(item.count)];context.beginPath();context.roundRect(x,y,cell,cell,3);context.fill();if(item.key===today){context.strokeStyle='#55bb8e';context.lineWidth=2;context.stroke();}}const marks=new Map();calendar.forEach((item,index)=>{const date=new Date(item.key+'T00:00:00');if(!marks.has(date.getMonth()))marks.set(date.getMonth(),{month:date.getMonth(),column:Math.floor((leading+index)/7)});});context.fillStyle='#9d9d9d';context.font='400 17px Inter, "Microsoft YaHei", sans-serif';for(const mark of marks.values())context.fillText(String(mark.month+1)+'月',left+mark.column*(cell+gap),top+7*(cell+gap)+24);context.fillStyle='#b1b1b1';context.font='400 20px Inter, "Microsoft YaHei", sans-serif';context.fillText('持续记录，意义自然浮现。',96,1290);context.textAlign='right';context.fillStyle='#19ba67';context.font='700 24px Inter, sans-serif';context.fillText('Fomo',984,1290);}});
}
function scheduleDraftBackup(){clearTimeout(draftTimer);draftTimer=setTimeout(()=>{draftTimer=null;queueDraft();},300);}
function annotationBody(content){if(!referencePrefill||!annotationOf)return content;const match=/^关联自：([^\s]+)(?:\s|$)/.exec(content);return match&&MemoCore.memoIdFromToken(match[1])===annotationOf?content.slice(match[0].length).replace(/^\s+/, ''):content;}
function updateEditor(){const content=editor.value,body=annotationBody(content),displayLength=referencePrefill&&annotationOf?body.trim().length:richEditor.getDisplayText().trim().length;$('#saveMemoLabel').textContent=editing?'保存修改':annotationOf?'保存批注':'保存笔记';$('#noteStatus').classList.toggle('is-error',saveFailed);$('#noteStatus').textContent=saveFailed?'笔记未保存，输入内容保留':'';$('#noteStatus').dataset.state=saveFailed?'error':content.trim()||editorImages().length||draftAudio?'dirty':'idle';$('#retrySaveMemo').hidden=!saveFailed;$('#retrySaveMemo').disabled=busy||uploads>0;syncSaveStatusVisibility();syncComposer();renderReflection();$('#saveMemo').disabled=busy||uploads>0||(!body.trim()&&!editorImages().length&&!draftAudio);$('#charCount').textContent=uploads?(imageReadProgress||'图片读取中…'):displayLength?displayLength+(annotationOf?'':' 字'):'';scheduleDraftBackup();composer.classList.toggle('has-draft',!!(editor.value.trim()||editorImages().length));}
function renderAttachments(){$('#attachments').innerHTML=draftAudio?`<div class="attachment audio-attachment"><audio controls preload="metadata" src="${draftAudio}"></audio><button data-remove-audio aria-label="移除语音">×</button></div>`:'';updateEditor();}
function purgeDialog(m){
 const links=MemoCore.relationships(state.memos,m.id),incoming=links.incoming.length,outgoing=links.outgoing.length;
 modal('永久删除笔记',`<p>确定永久删除这条笔记吗？删除后无法从回收站恢复。</p>${incoming||outgoing?`<p class="dialog-hint">${incoming} 条笔记引用它，${outgoing} 条笔记被它引用；删除后这些引用会显示为暂不可用。</p>`:''}<p class="dialog-hint">删除前会自动创建一份保护快照。</p><div class="dialog-actions"><button id="cancelPurge">取消</button><button id="confirmPurge" class="primary-button danger">永久删除</button></div>`);
 $('#cancelPurge').onclick=()=>$('#dialog').close();
 $('#confirmPurge').onclick=async()=>{if(busy)return;busy=true;try{state=await MemoStore.purge([m.id]);base=MemoCore.clone(state);$('#dialog').close();render();toast('笔记已永久删除');}catch(error){toast('永久删除失败：'+error.message);}finally{busy=false;}};
}
function trashAgeDays(m){const time=Date.parse(m.deletedAt||m.updated||m.created);return Number.isFinite(time)?Math.floor((Date.now()-time)/86400000):0;}
async function purgeExpiredTrash(){
 if(busy)return;
 const expired=state.memos.filter(m=>m.deleted&&m.deletedAt&&Number.isFinite(Date.parse(m.deletedAt))&&Date.now()-Date.parse(m.deletedAt)>=TRASH_RETENTION_DAYS*86400000);
 if(!expired.length)return;
 busy=true;
 try{
  if(desktop?.backupNow)await desktop.backupNow();
  state=await MemoStore.purge(expired.map(m=>m.id));base=MemoCore.clone(state);render();toast(`已自动清理 ${expired.length} 条超过 ${TRASH_RETENTION_DAYS} 天的回收站笔记`);
 }catch(error){toast('自动清理回收站失败：'+error.message,null,{error:true});}
 finally{busy=false;}
}
function emptyTrashDialog(){
 const ids=state.memos.filter(m=>m.deleted).map(m=>m.id);
 if(!ids.length){toast('回收站已经是空的');return;}
 modal('清空回收站',`<p>将永久删除 ${ids.length} 条回收站笔记，无法恢复。</p><p class="dialog-hint">删除前会自动创建一份保护快照。</p><div class="dialog-actions"><button id="cancelEmptyTrash" autofocus>取消</button><button id="confirmEmptyTrash" class="primary-button danger">清空回收站</button></div>`);
 $('#cancelEmptyTrash').onclick=()=>$('#dialog').close();
 $('#confirmEmptyTrash').onclick=async()=>{if(busy)return;busy=true;try{state=await MemoStore.purge(ids);base=MemoCore.clone(state);$('#dialog').close();render();$('#trashSummary')?.focus({preventScroll:true});toast('回收站已清空');}catch(error){toast('清空失败：'+error.message);}finally{busy=false;}};
}
async function saveMemo(){
 if(draftRecoveryBlocked||busy||uploads||richEditor.isComposing())return;const content=editor.value.trim();if(!annotationBody(content).trim()&&!editorImages().length&&!draftAudio)return;
 const resolvedSource=referencePrefill?(MemoCore.memoIdFromToken((/^关联自：((?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]{1,100}|https?:\/\/[^/\s]+\/mine\/\?(?:[^\s#]*&)?memo_id=[a-zA-Z0-9_-]{1,100})/.exec(content)||[])[1]||'')||''):annotationOf;
 const anchor=editAnchor(),wasEditing=!!editing,wasAnnotation=!editing&&!!annotationOf,annotationSource=annotationOf,now=new Date().toISOString(),references=composeRefs();
 if(editing){const m=state.memos.find(m=>m.id===editing);if(!m||m.deleted){toast('原笔记已移除，草稿保留。请复制后新建');return;}if(referencePrefill){delete m.annotationOf;if(resolvedSource&&resolvedSource!==editing){m.annotationOf=resolvedSource;m.source='annotation';}else if(m.source==='annotation')m.source='direct';}m.content=content;m.html=editorHTML();m.images=editorImages();if(draftAudio)m.audio=draftAudio;else delete m.audio;m.updated=now;delete m.references;delete m.relatedTo;if(references.length)m.references=references;}
 else state.memos.unshift({id:newMemoId(now),form:"note",content,html:editorHTML(),images:editorImages(),...(draftAudio?{audio:draftAudio}:{}),created:now,updated:now,starred:false,deleted:false,...(references.length?{references}:{}),...(reflectionOf?{relatedTo:reflectionOf}:{}),...(resolvedSource?{annotationOf:resolvedSource}:{}),source:resolvedSource?'annotation':reflectionOf?'reflection':'direct'});
 $('#saveMemo').disabled=true;$('#retrySaveMemo').disabled=true;$('#saveMemoLabel').textContent='保存中…';$('#noteStatus').textContent='';$('#noteStatus').dataset.state='saving';$('#retrySaveMemo').hidden=true;syncSaveStatusVisibility();richEditor.setEditable(false);
 const saved=await persist(editingBase);richEditor.setEditable(true);
 if(!saved){saveFailed=true;updateEditor();$('#noteStatus').textContent='笔记未保存，输入内容保留';$('#noteStatus').classList.add('is-error');$('#noteStatus').dataset.state='error';$('#retrySaveMemo').hidden=false;syncSaveStatusVisibility();if(editing&&lastPersistConflict)await showConflict();return;}
 clearTimeout(checkpointTimer);checkpointTimer=null;reviewEditReturn=null;editing='';editingBase=null;draftEditHistory=[];annotationOf='';reflectionOf='';draftRefs=[];
 if(wasAnnotation){delete annotationDrafts[annotationSource];$('#dialog').classList.remove('reference-compose-dialog');if($('#dialog').open)$('#dialog').close();}$('#cancelEdit').hidden=true;$('#cancelEdit').textContent='取消';
 const returnDraft=wasEditing||wasAnnotation?MemoCore.clone(newDraft):{content:'',html:'',images:[],audio:''};newDraft={content:'',html:'',images:[],audio:''};restoreEditor(returnDraft);
 render();restoreEditAnchor(anchor);resetComposerExpansion();if(!wasEditing&&!wasAnnotation&&!annotationOf&&!['trash','stats','review','random'].includes(view)&&!editing){editor.focus({preventScroll:true});richEditor.focusTextBlock(0,0);}$('#noteStatus').classList.remove('is-error');$('#noteStatus').textContent='';$('#noteStatus').dataset.state='saved';syncSaveStatusVisibility();toast(wasEditing?'笔记已更新，已恢复新笔记草稿':wasAnnotation?'批注已保存，原草稿已恢复':'笔记已保存');window.MemoInteractions?.finishDetailEdit();
}
async function showConflict(){const latest=MemoCore.validate(await MemoStore.readState());const current=latest.memos.find(m=>m.id===editing);if(!current)return;state=latest;base=MemoCore.clone(latest);render();modal('比较笔记版本',`<p>保存未完成，草稿仍在输入框。请先比较当前记录。</p><h3>当前已保存版本</h3><div class="memo-content">${richHTML(current)}</div><h3>本窗口草稿</h3><div class="memo-content">${richHTML({content:editor.value,html:editorHTML()})}</div><div class="dialog-actions"><button id="keepDraft">继续修改草稿</button><button id="copyDraftAsNew">草稿另存为新笔记</button><button id="useLatest">载入当前版本</button></div>`);$('#keepDraft').onclick=()=>$('#dialog').close();$('#copyDraftAsNew').onclick=()=>{editing='';editingBase=null;draftEditHistory=[];$('#cancelEdit').hidden=true;$('#dialog').close();render();queueDraft();toast('草稿已转为新笔记，请点击保存');};$('#useLatest').onclick=()=>{editingBase=MemoCore.clone(current);restoreEditor({content:current.content,html:current.html||contentHTML(current.content).replace(/<button[^>]*>(.*?)<\/button>/g,'$1'),images:current.images,audio:current.audio||'',annotationOf:current.annotationOf||'',references:MemoCore.refsOf(current)});$('#dialog').close();toast('已载入当前版本');};}
function editMemo(m){
 if(draftRecoveryBlocked){toast('请先恢复草稿后再编辑');return false;}if(busy||uploads||richEditor.isComposing())return false;if(!editing&&annotationOf){toast('请先保存或取消当前编辑');return false;}
 if(editing===m.id){editor.focus({preventScroll:true});return true;}if(inlineDrafts.has(m.id))return activateInlineDraft(m.id,{fromDetail:!!$('#detailEditSlot')&&$('#dialog').open});const card=[...$('#memos').querySelectorAll('.memo')].find(el=>el.dataset.id===m.id),anchor=card?{id:m.id,top:card.getBoundingClientRect().top}:null;reviewEditReturn=view==='review'?{id:m.id}:null;if(editing){rememberInlineDraft();const previous=[...$('#memos').querySelectorAll('.inline-edit-card')].find(el=>el.dataset.id===editing);if(previous){const t=document.createElement('template');t.innerHTML=`<article class="memo inline-edit-card inactive-inline-card" data-id="${editing}">${inactiveInlinePreview(editing)}</article>`;composerHome.after(composer);previous.replaceWith(t.content.firstElementChild);}inlinePreviousCard=null;}else{topComposerHeight=composer.getBoundingClientRect().height;newDraft=captureDraft();}editing=m.id;editingBase=MemoCore.clone(m);draftEditHistory=[];
 const detailEdit=!!$('#detailEditSlot')&&$('#dialog').open,canSwap=!!card&&!$('#dialog').open&&!$('#memos').classList.contains('gallery-view')&&!['review','random','trash','stats'].includes(view);if(detailEdit)syncComposer();else if(canSwap){const placeholder=document.createElement('template');placeholder.innerHTML=memoHTML(m);inlinePreviousCard={id:m.id,card};card.replaceWith(placeholder.content.firstElementChild);syncComposer();}else{if(['review','random','trash','stats'].includes(view))view='all';render();}$('#cancelEdit').hidden=false;$('#cancelEdit').textContent='取消';
 restoreEditor({content:m.content,html:m.html||contentHTML(m.content).replace(/<button[^>]*>(.*?)<\/button>/g,'$1'),images:m.images,audio:m.audio||'',annotationOf:m.annotationOf||'',references:MemoCore.refsOf(m)});
 suppressInitialTagSuggestions=true;hideSuggestions();if(!detailEdit){restoreEditAnchor(anchor);richEditor.focusEnd();}
 const editId=m.id;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(editing!==editId||!composer.closest('#memos'))return;const list=$('#memos'),bounds=list.getBoundingClientRect(),pad=12,viewport=bounds.bottom-bounds.top,card=[...list.querySelectorAll('.memo')].find(el=>el.dataset.id===editId);if(card){const rect=card.getBoundingClientRect();if(rect.height<=viewport-2*pad){if(rect.bottom>bounds.bottom-pad)list.scrollTop+=rect.bottom-bounds.bottom+pad;else if(rect.top<bounds.top+pad)list.scrollTop+=rect.top-bounds.top-pad;}else{const caret=richEditor.caretRect();if(caret?.bottom>bounds.bottom-pad)list.scrollTop+=caret.bottom-bounds.bottom+pad;else if(caret?.top<bounds.top+pad)list.scrollTop+=caret.top-bounds.top-pad;}}}));return true;
}
function doubleClickPosition(event,content){
 if(!content)return null;
 const range=document.caretRangeFromPoint?.(event.clientX,event.clientY);if(!range||!content.contains(range.startContainer))return null;
 const element=range.startContainer.nodeType===Node.ELEMENT_NODE?range.startContainer:range.startContainer.parentElement;
 const selector='p,h1,h2,h3,h4,h5,h6,pre,li:not(:has(p,h1,h2,h3,h4,h5,h6,pre))',block=element.closest(selector);
 if(!block||!content.contains(block)||block.closest('.annotation-parent'))return null;
 const blocks=[...content.querySelectorAll(selector)].filter(node=>!node.closest('.annotation-parent')),index=blocks.indexOf(block);if(index<0)return null;
 const prefix=document.createRange();prefix.selectNodeContents(block);prefix.setEnd(range.startContainer,range.startOffset);
 const fragment=prefix.cloneContents();fragment.querySelectorAll('a[data-memo-id]').forEach(link=>link.textContent='fomo://note/'+link.dataset.memoId);
 return {index,offset:fragment.textContent.length};
}
function cancelEditing(){if(busy)return;if(uploads){toast('图片读取中，请稍后关闭编辑');return;}rememberAnnotationDraft();const returnReview=reviewEditReturn;reviewEditReturn=null;const anchor=editAnchor(),slot=editing&&[...$('#memos').querySelectorAll('.inline-edit-card')].find(card=>card.dataset.id===editing),savedCard=inlinePreviousCard&&inlinePreviousCard.id===editing&&slot&&!$('#dialog').open?inlinePreviousCard.card:null,wasAnnotation=!editing&&!!annotationOf,hasAnnotationDraft=wasAnnotation&&!!(annotationBody(editor.value).trim()||richEditor.getImageIndexes().length||draftAudio||composeRefs().some(id=>id!==annotationOf));clearTimeout(checkpointTimer);checkpointTimer=null;editing='';editingBase=null;draftEditHistory=[];annotationOf='';$('#cancelEdit').hidden=true;$('#cancelEdit').textContent='取消';if(wasAnnotation){$('#dialog').classList.remove('reference-compose-dialog');if($('#dialog').open)$('#dialog').close();}const previous=MemoCore.clone(newDraft);newDraft={content:'',html:'',images:[]};if(returnReview)view='review';if(savedCard&&!returnReview){composerHome.after(composer);slot.replaceWith(savedCard);inlinePreviousCard=null;restoreEditor(previous);syncComposer();}else{inlinePreviousCard=null;restoreEditor(previous);render();}if(returnReview){requestAnimationFrame(()=>{const list=$('#memos'),card=[...list.querySelectorAll('.memo')].find(item=>item.dataset.id===returnReview.id);if(card){list.scrollLeft+=card.getBoundingClientRect().left-list.getBoundingClientRect().left-parseFloat(getComputedStyle(list).paddingLeft);document.querySelector('#reviewStage')?.updateReviewNavigation?.();}});}else restoreEditAnchor(anchor);resetComposerExpansion();if(hasAnnotationDraft)toast('批注草稿已保留，可从原笔记继续编辑');window.MemoInteractions?.finishDetailEdit();}
$('#cancelCompose').onclick=()=>{if(busy)return;if(editing||annotationOf){cancelEditing();return;}const cleared=captureDraft();const hadContent=!!(cleared.content.trim()||cleared.images.length||cleared.audio);newDraft={content:'',html:'',images:[],audio:'',references:[]};restoreEditor(newDraft);syncComposer();render();editor.focus();resetComposerExpansion();if(hadContent)toast('已清空输入框',()=>{restoreEditor(cleared);syncComposer();render();editor.focus();}, {actionLabel:'恢复草稿'});};
function insert(text,before='',after=''){if(busy)return;richEditor.insertText(before+text+after);}
let dialogOrigin=null,dialogBaseline=new Map(),dialogRevision=0;
let settingsWriteQueue=Promise.resolve(),settingsPending=0;
function queueSettingsWrite(work){settingsPending++;const task=settingsWriteQueue.then(async()=>{while(busy)await new Promise(resolve=>setTimeout(resolve,25));return work();});settingsWriteQueue=task.catch(error=>{toast('设置保存失败：'+error.message,null,{error:true});}).finally(()=>{settingsPending--;});return task;}
const dialogContext=()=>JSON.stringify([view,activeTag,query,dateFilter,anniversaryFilter,searchFilters,noteSource,editing]);
const dialogFieldValue=el=>el.type==='checkbox'||el.type==='radio'?el.checked:el.value;
const dialogFields=()=>[...$('#dialogBody').querySelectorAll('.settings-layout input:not([readonly]),.settings-layout select,#editTagForm input,#moveTagForm select,#moveTagForm input,#mergeTagForm select,#bulkTagInput,#memoDateInput,#reviewCount,#reviewPeriod,#reviewNoTags,#reviewInclude,#reviewExclude,#reviewNotify,#reviewAt')].filter(el=>el.type!=='file');
function clearDialogDismiss(){const box=$('#dialogDiscardPrompt');if(!box)return;$('.dialog-header').inert=false;$('#dialogBody').inert=false;const focus=box.returnFocus;box.remove();if(focus?.isConnected)focus.focus({preventScroll:true});}
function closeCurrentDialog(){if($('#dialog').classList.contains('note-detail-dialog')||$('#dialog').classList.contains('note-relation-dialog')){$('#dialog').close();return;}if(annotationOf&&!editing){if($('#dialogTitle').textContent==='引用笔记'){openAnnotationDialog();editor.focus();}else cancelEditing();return;}$('#dialog').close();}
function requestDialogClose(){
 if(!$('#dialog').open)return;if(settingsPending){settingsWriteQueue.then(()=>{if($('#dialog').open)requestDialogClose();});return;}if(busy||$('#closeDialog').disabled){toast('正在保存，请稍候');return;}
 if($('#dialogDiscardPrompt'))return;
 if(dialogFields().some(el=>dialogBaseline.has(el)&&dialogFieldValue(el)!==dialogBaseline.get(el))){
  const box=document.createElement('div');box.id='dialogDiscardPrompt';box.returnFocus=document.activeElement;box.innerHTML='<section role="alertdialog" aria-modal="true" aria-labelledby="dialogDiscardTitle" aria-describedby="dialogDiscardText"><h3 id="dialogDiscardTitle">放弃尚未保存的修改？</h3><p id="dialogDiscardText">这些修改还未保存。继续编辑可以保留当前输入。</p><div><button id="dialogKeepEditing" type="button">继续编辑</button><button id="dialogDiscard" type="button" class="danger">放弃修改</button></div></section>';$('#dialog').append(box);$('.dialog-header').inert=true;$('#dialogBody').inert=true;
  $('#dialogKeepEditing').onclick=clearDialogDismiss;$('#dialogDiscard').onclick=()=>{clearDialogDismiss();closeCurrentDialog();};box.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();clearDialogDismiss();}else if(event.key==='Tab'){event.preventDefault();const buttons=[...box.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);buttons[(index+(event.shiftKey?-1:1)+buttons.length)%buttons.length].focus();}});$('#dialogKeepEditing').focus();return;
 }
 closeCurrentDialog();
}
 function modal(title,body){disposeSettingsSelects();if(!$('#dialog').open)dialogOrigin={context:dialogContext(),focus:document.activeElement,scroll:$('#memos').scrollTop};clearDialogDismiss();const revision=++dialogRevision;dialogBaseline=new Map();openMenu='';if(composer.closest('#dialogBody'))composerHome.after(composer);$('#dialog').classList.remove('reference-compose-dialog','note-detail-dialog','note-relation-dialog','statistics-dialog','stats-share-dialog','ai-settings-mode','ai-template-dialog');$('#detailBack')?.remove();$('.detail-switcher')?.remove();document.querySelectorAll('.memo-menu').forEach(menu=>menu.remove());document.querySelectorAll('.shell-menu:popover-open').forEach(menu=>menu.hidePopover());$('#dialogTitle').textContent=title;$('#dialogBody').innerHTML=body;fillIcons($('#dialogBody'));if(!$('#dialog').open)$('#dialog').showModal();queueMicrotask(()=>{if(revision===dialogRevision)dialogBaseline=new Map(dialogFields().map(el=>[el,dialogFieldValue(el)]));});}
function changeMemoDate(m,anchor){
 if(busy||editing===m.id){toast('请先保存或取消正在编辑的笔记');return;}
 if(window.MemoInteractions?.openDatePicker){window.MemoInteractions.openDatePicker(m,anchor);return;}
 const local=new Date(m.created),pad=n=>String(n).padStart(2,'0'),value=`${local.getFullYear()}-${pad(local.getMonth()+1)}-${pad(local.getDate())}T${pad(local.getHours())}:${pad(local.getMinutes())}`;
 modal('修改日期',`<label for="memoDateInput">笔记创建日期</label><input id="memoDateInput" type="datetime-local" value="${value}" required><p class="dialog-hint">使用本地时间，修改后会按新日期排列。</p><p id="memoDateStatus" role="status"></p><div class="dialog-actions"><button id="cancelMemoDate">取消</button><button id="saveMemoDate" class="primary-button">保存</button></div>`);
 $('#cancelMemoDate').onclick=()=>$('#dialog').close();$('#saveMemoDate').onclick=async()=>{
  const input=$('#memoDateInput');if(!input.reportValidity())return;const date=new Date(input.value);if(!Number.isFinite(date.getTime()))return;
  const memo=state.memos.find(n=>n.id===m.id);if(!memo||memo.deleted){$('#memoDateStatus').textContent='笔记已移入回收站，请先恢复';return;}
  const controls=[$('#saveMemoDate'),$('#cancelMemoDate'),$('#closeDialog')],prevent=e=>e.preventDefault();controls.forEach(b=>b.disabled=true);$('#dialog').addEventListener('cancel',prevent);memo.created=date.toISOString();memo.updated=new Date().toISOString();
  try{if(await persist()){$('#dialog').close();render();toast('笔记日期已修改');}else{$('#memoDateStatus').textContent='未保存，请重试';}}finally{controls.forEach(b=>b.disabled=false);$('#dialog').removeEventListener('cancel',prevent);}
 };
}
let disposeSettingsSelects=()=>{};
function bindSettingsSelects(){
 const controller=new AbortController(),signal=controller.signal,menus=[],wrappers=[];let active=null;
 const close=(focus=false)=>{if(!active)return;const {button,menu}=active;menu.hidePopover();button.setAttribute('aria-expanded','false');button.removeAttribute('aria-activedescendant');active=null;if(focus)button.focus();};
 for(const select of document.querySelectorAll('.settings-row select')){
  const label=document.querySelector(`label[for="${select.id}"]`),wrapper=document.createElement('span'),button=document.createElement('button'),menu=document.createElement('div');
  wrapper.className='settings-select';select.after(wrapper);wrapper.append(select,button,menu);wrappers.push({wrapper,select});select.classList.add('settings-native-select');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  button.type='button';button.className='settings-select-trigger';button.id=select.id+'Trigger';button.setAttribute('role','combobox');button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');
  menu.id=select.id+'Options';menu.className='settings-select-menu';menu.setAttribute('popover','manual');menu.setAttribute('role','listbox');menu.setAttribute('aria-label',label?.textContent||'选项');button.setAttribute('aria-controls',menu.id);menus.push(menu);
  let cursor=select.selectedIndex;
  const sync=()=>{button.innerHTML='<span>'+escape(select.selectedOptions[0]?.textContent||'')+'</span>'+icon('down');button.disabled=select.disabled;button.setAttribute('aria-label',(label?.textContent||'选项')+'：'+(select.selectedOptions[0]?.textContent||''));for(const [i,option]of [...menu.children].entries()){const selected=i===select.selectedIndex;option.setAttribute('aria-selected',String(selected));option.classList.toggle('is-current',i===cursor);}};
  for(const [i,option]of [...select.options].entries()){
   const item=document.createElement('button');item.type='button';item.id=menu.id+'-'+i;item.setAttribute('role','option');item.tabIndex=-1;item.disabled=option.disabled;item.innerHTML='<span>'+escape(option.textContent)+'</span>'+icon('check');
   item.onclick=()=>{if(option.disabled)return;select.selectedIndex=i;cursor=i;sync();close(true);select.dispatchEvent(new Event('change',{bubbles:true}));sync();};menu.append(item);
  }
  const highlight=()=>{[...menu.children].forEach((item,i)=>item.classList.toggle('is-current',i===cursor));button.setAttribute('aria-activedescendant',menu.children[cursor]?.id||'');menu.children[cursor]?.scrollIntoView({block:'nearest'});};
  const open=()=>{close();cursor=select.selectedIndex;sync();active={button,menu};menu.showPopover();button.setAttribute('aria-expanded','true');const r=button.getBoundingClientRect(),width=Math.min(Math.max(196,r.width),innerWidth-24);menu.style.width=width+'px';menu.style.maxHeight=Math.min(280,innerHeight-32)+'px';const height=menu.getBoundingClientRect().height;menu.style.left=Math.max(12,Math.min(innerWidth-width-12,r.right-width))+'px';menu.style.top=Math.max(12,r.bottom+height+6<=innerHeight-12?r.bottom+6:r.top-height-6)+'px';highlight();};
  button.onclick=()=>active?.button===button?close():open();
  button.onkeydown=e=>{
   if(['ArrowDown','ArrowUp','Home','End','Enter',' ','Escape','Tab'].includes(e.key)){
    if(e.key==='Tab'){close();return;}if(e.key==='Escape'){if(active?.button===button){e.preventDefault();e.stopPropagation();close(true);}return;}
    e.preventDefault();e.stopPropagation();if(active?.button!==button){open();return;}
    if(e.key==='Enter'||e.key===' '){menu.children[cursor]?.click();return;}
    const direction=e.key==='ArrowUp'?-1:1;cursor=e.key==='Home'?0:e.key==='End'?select.options.length-1:(cursor+direction+select.options.length)%select.options.length;
    for(let n=0;n<select.options.length&&select.options[cursor]?.disabled;n++)cursor=(cursor+direction+select.options.length)%select.options.length;highlight();
   }
  };
  select.addEventListener('change',sync,{signal});const observer=new MutationObserver(sync);observer.observe(select,{attributes:true,attributeFilter:['disabled']});signal.addEventListener('abort',()=>observer.disconnect(),{once:true});sync();
 }
 document.addEventListener('pointerdown',e=>{if(active&&!active.menu.contains(e.target)&&!active.button.contains(e.target))close();},{signal});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.preventDefault();e.stopImmediatePropagation();close(true);}},{capture:true,signal});
 $('#dialog').addEventListener('cancel',e=>{if(!active)return;e.preventDefault();e.stopImmediatePropagation();close(true);},{capture:true,signal});
 document.querySelector('.settings-content')?.addEventListener('scroll',()=>close(),{signal});window.addEventListener('resize',()=>close(),{signal});
 const dispose=()=>{close();controller.abort();for(const {wrapper,select} of wrappers){if(wrapper.isConnected){wrapper.before(select);wrapper.remove();}}for(const menu of menus)menu.remove();if(disposeSettingsSelects===dispose)disposeSettingsSelects=()=>{};};
 $('#dialog').addEventListener('close',()=>{if(!$('#dialog').open)dispose();},{signal});
 disposeSettingsSelects=dispose;
}
function settingsMarkup(info,localFonts=[]){
 const native=!!info,p=MemoCore.displayPreferences(state.display);
 return `<div class="settings-layout"><nav class="settings-tabs" role="tablist" aria-orientation="vertical" aria-label="设置分类"><button id="tabAppearance" role="tab" aria-selected="true" aria-controls="settingsAppearance">${icon('settings')}通用</button><button id="tabShortcuts" role="tab" aria-selected="false" aria-controls="settingsShortcuts" tabindex="-1">${icon('keyboard')}快捷键</button><button id="tabReview" role="tab" aria-selected="false" aria-controls="settingsReview" tabindex="-1">${icon('clock')}每日回顾</button><button id="tabMemo" role="tab" aria-selected="false" aria-controls="settingsMemo" tabindex="-1">${icon('notes')}笔记</button><button id="tabAi" role="tab" aria-selected="false" aria-controls="settingsAi" tabindex="-1">${icon('sparkles')}Fomo AI</button><button id="tabTransfer" role="tab" aria-selected="false" aria-controls="settingsTransfer" tabindex="-1">${icon('transfer')}导入导出</button><button id="tabStorage" role="tab" aria-selected="false" aria-controls="settingsStorage" tabindex="-1">${icon('storage')}存储与备份</button><button id="tabAbout" role="tab" aria-selected="false" aria-controls="settingsAbout" tabindex="-1">${icon('help')}关于</button></nav><div class="settings-content">
 <section id="settingsAppearance" role="tabpanel" aria-labelledby="tabAppearance"><h3>通用</h3><p class="settings-caption">显示偏好</p><div class="settings-group"><div class="settings-row"><label for="themeInput">外观</label><select id="themeInput"><option value="light" ${state.theme==='light'?'selected':''}>浅色</option><option value="dark" ${state.theme==='dark'?'selected':''}>深色</option><option value="system" ${state.theme==='system'?'selected':''}>跟随系统</option></select></div><div class="settings-row"><label for="noteFontInput">字体</label><select id="noteFontInput">${[['default','默认'],['system','跟随系统'],...(p.font==='serif'?[['serif','衬线字体（旧版设置）']]:[])].map(([v,t])=>`<option value="${v}" ${p.font===v?'selected':''}>${t}</option>`).join('')}</select></div><div class="settings-row"><label for="noteFontSizeInput">正文字体大小</label><select id="noteFontSizeInput">${[...new Set([13,14,15,16,20,24,28,p.fontSize])].sort((a,b)=>a-b).map(v=>`<option value="${v}" ${p.fontSize===v?'selected':''}>${v}</option>`).join('')}</select></div><div class="settings-row"><label for="noteLineHeightInput">正文字体行高</label><select id="noteLineHeightInput">${[[1.6,'紧凑'],[1.8,'默认'],[2,'宽松'],...(p.lineHeight===2.2?[[2.2,'更宽松（旧版设置）']]:[])].map(([v,t])=>`<option value="${v}" ${p.lineHeight===v?'selected':''}>${t}</option>`).join('')}</select></div><div class="settings-row"><label for="showHeatmapInput">显示热力图</label><input id="showHeatmapInput" type="checkbox" role="switch" ${p.showHeatmap?'checked':''}></div></div>${native?`<p class="settings-caption">客户端设置</p><div class="settings-group"><div class="settings-row"><label for="trayActionInput">托盘图标操作</label><select id="trayActionInput">${[["compose","新建笔记"],["main","打开 Fomo"],["agent","打开洞察"],["none","关闭"]].map(([v,t])=>`<option value="${v}" ${info.trayAction===v?"selected":""}>${t}</option>`).join('')}</select></div><div class="settings-row"><label for="newNoteAfterPublishInput">新建笔记窗口</label><select id="newNoteAfterPublishInput"><option value="show" ${info.newNoteCloseAfterPublish?'':'selected'}>发布后展示</option><option value="close" ${info.newNoteCloseAfterPublish?'selected':''}>发布后关闭</option></select></div><div class="settings-row"><label for="closeToTrayInput">关闭主窗口时最小化到托盘</label><input id="closeToTrayInput" type="checkbox" role="switch" ${info.closeToTray?'checked':''}></div><div class="settings-row"><div><label for="autoLaunchInput">开机自启</label>${!info.autoLaunchSupported?'<small class="settings-row-note">安装版 Windows 应用可设置</small>':''}</div><input id="autoLaunchInput" type="checkbox" role="switch" ${info.autoLaunch?'checked':''} ${!info.autoLaunchSupported?'disabled':''}></div></div>`:''}<p class="settings-caption">个人资料</p><div class="settings-group"><div class="settings-row"><label for="nameInput">显示名称</label><input id="nameInput" value="${escape(state.profile)}" maxlength="30"></div></div><p class="dialog-hint">外观与正文设置实时预览，点击保存后保留；禅定模式与客户端设置即时生效。</p><div class="dialog-actions"><button id="saveSettings" class="primary-button">保存设置</button></div></section>
 <section id="settingsMemo" role="tabpanel" aria-labelledby="tabMemo" hidden><h3>笔记</h3><p class="settings-caption">显示偏好</p><div class="settings-group"><div class="settings-row"><label for="showSourcesInput">显示笔记来源</label><input id="showSourcesInput" type="checkbox" role="switch" ${p.showSources?'checked':''}></div></div><p class="settings-caption">笔记</p><div class="settings-group"><div class="settings-row"><label for="collapseNotesInput">笔记折叠</label><input id="collapseNotesInput" type="checkbox" role="switch" ${p.collapseNotes?'checked':''}></div><div class="settings-row"><label for="collapseReferencesInput">引用/被引用折叠</label><input id="collapseReferencesInput" type="checkbox" role="switch" ${p.collapseReferences?'checked':''}></div><div class="settings-row"><div><label for="originalImageInput">原图上传</label><small class="settings-row-note">本地版始终保留原图</small></div><input id="originalImageInput" type="checkbox" role="switch" checked disabled></div><div class="settings-row"><label for="spellcheckInput">拼写检查</label><input id="spellcheckInput" type="checkbox" role="switch" ${p.spellcheck?'checked':''}></div><div class="settings-row"><label for="zenModeInput">禅定模式</label><input id="zenModeInput" type="checkbox" role="switch" ${zenModeEnabled?'checked':''}></div></div><p class="dialog-hint">笔记相关设置点击保存后生效；禅定模式即时生效。</p><div class="dialog-actions"><button id="saveNoteSettings" class="primary-button">保存设置</button></div></section><section id="settingsReview" role="tabpanel" aria-labelledby="tabReview" hidden>${reviewSettingsMarkup()}</section>
 <section id="settingsAi" role="tabpanel" aria-labelledby="tabAi" hidden>
<div class="ai-console" data-view="memory">
<div class="ai-console-tabs" id="aiConsoleTabs" role="tablist" aria-label="Fomo AI"><button id="aiTabMemory" role="tab" aria-selected="true" aria-controls="aiPanelMemory">记忆</button><button id="aiTabMcp" role="tab" aria-selected="false" aria-controls="aiPanelMcp" tabindex="-1">MCP 连接</button><button id="aiTabSettings" role="tab" aria-selected="false" aria-controls="aiPanelSettings" tabindex="-1">设置</button></div>
<div id="aiPanelMemory" class="ai-console-panel" role="tabpanel" aria-labelledby="aiTabMemory">
<div class="ai-memory-intro"><h3>AI 记忆档案</h3><p>把你在 Fomo 中的记录，变成一份 AI 能读懂的画像与记忆。生成后，Fomo Agent 和使用记忆的功能可以带上它。</p></div>
<p class="ai-section-label">记忆档案</p>
<div class="ai-memory-card">
<div class="ai-memory-row"><div><strong>记忆</strong><small>memory.md</small><div class="ai-memory-preview" id="aiMemoryPreview"></div></div><div class="ai-memory-row-actions"><button id="copyAiMemory" type="button">复制</button><button id="editAiMemory" type="button" aria-expanded="false">编辑</button></div></div>
<div class="ai-memory-editor" id="aiMemoryEditor" hidden><textarea id="aiMemoryMd" aria-label="编辑记忆档案" placeholder="还没有生成记忆档案。"></textarea><div><button id="cancelAiMemory" type="button">取消</button><button id="saveAiMemory" class="primary-button" type="button">保存</button></div></div>
<div class="ai-memory-row"><div><strong>用户画像</strong><small>user.md</small><div class="ai-memory-preview" id="aiUserPreview"></div></div><div class="ai-memory-row-actions"><button id="copyAiUser" type="button">复制</button><button id="editAiUser" type="button" aria-expanded="false">编辑</button></div></div>
<div class="ai-memory-editor" id="aiUserEditor" hidden><textarea id="aiUserMd" aria-label="编辑用户画像" placeholder="还没有生成用户画像。"></textarea><div><button id="cancelAiUser" type="button">取消</button><button id="saveAiUser" class="primary-button" type="button">保存</button></div></div>
</div>
<button id="aiMemoryFragments" class="ai-memory-fragments" type="button"><span><strong>记忆碎片</strong><small id="aiMemoryCount">共 0 条 · 记忆档案的生成依据</small></span><span class="ai-chevron" aria-hidden="true">›</span></button>
<div class="ai-memory-actions"><button id="aiConnectMemory" class="primary-button" type="button">将记忆连接到 AI</button><button id="aiCompareMemory" type="button">对比记忆效果</button><button id="aiRegenerateMemory" type="button">重新生成</button></div>
<p id="aiMemoryStatus" role="status" aria-live="polite"></p>
</div>
<div id="aiPanelMcp" class="ai-console-panel ai-mcp-panel" role="tabpanel" aria-labelledby="aiTabMcp" hidden>
<div class="ai-memory-intro"><h3>连接你的 AI 工具</h3><p>Fomo 的记忆保存在本机。生成后可以连接到 Fomo Agent，也可以复制为标准 Markdown 上下文，交给支持自定义提示词的 AI 工具。</p></div>
<div class="ai-mcp-status"><span class="ai-status-dot"></span><div><strong id="aiMcpStatus">尚未连接</strong><small>连接后可让 Fomo Agent 自动携带记忆档案。</small></div></div>
<div class="ai-mcp-card"><div><strong>复制到其他 AI</strong><small>同时复制用户画像与记忆档案，作为对话开头的上下文。</small></div><button id="copyAiContext" type="button">复制完整记忆</button></div>
<div class="ai-mcp-card"><div><strong>Fomo Agent</strong><small>只在本机处理；关闭连接后，日常对话不再自动携带记忆。</small></div><button id="toggleAiConnection" type="button">连接</button></div>
<p class="ai-mcp-note">当前本地版不启动 MCP 服务。这里提供等价的剪贴板连接能力，不会上传笔记或记忆。</p>
</div>
<div id="aiPanelSettings" class="ai-console-panel" role="tabpanel" aria-labelledby="aiTabSettings" hidden>
<div class="ai-memory-intro"><h3>记忆生成设置</h3><p>选择哪些记录可以成为记忆档案的依据。至少需要 30 条笔记，记忆不会在此过程中自动更新。</p></div>
<p class="ai-section-label">生成范围</p>
<div class="settings-group ai-generation-settings">
<div class="settings-row"><label for="aiScopeMode">内容范围</label><select id="aiScopeMode"><option value="all">全部内容</option><option value="include">包含指定标签</option><option value="exclude">排除指定标签</option><option value="untagged">无标签</option></select></div>
<div class="settings-row" id="aiScopeTagsRow" hidden><label for="aiScopeTags">标签</label><input id="aiScopeTags" placeholder="多个标签用逗号分隔"></div>
<div class="settings-row"><label for="aiTimeRange">时间范围</label><select id="aiTimeRange"><option value="all">全部时间</option><option value="1y">1 年内</option><option value="6m">6 个月内</option><option value="3m">3 个月内</option><option value="1m">1 个月内</option></select></div>
</div>
<p class="ai-source-count" id="aiSourceCount">可纳入 0 条笔记</p>
<div class="ai-generation-progress" id="aiGenerationProgress" hidden><div class="ai-progress-track"><i id="aiProgressBar"></i></div><span id="aiProgressLabel">准备生成</span></div>
<p class="ai-section-label">模型与连接</p>
<div class="settings-group"><div class="settings-row"><label for="aiEnabledInput">AI 功能</label><input id="aiEnabledInput" type="checkbox" role="switch"></div></div>
<div class="settings-group">
<div class="settings-row"><label for="aiBaseInput">API 地址</label><input id="aiBaseInput" value="https://api.deepseek.com" placeholder="https://api.deepseek.com" autocomplete="off" spellcheck="false"></div>
<div class="settings-row"><label for="aiModelInput">模型</label><input id="aiModelInput" value="deepseek-chat" placeholder="deepseek-chat" autocomplete="off" spellcheck="false"></div>
<div class="settings-row"><label for="aiKeyInput">API Key</label><input id="aiKeyInput" type="password" placeholder="留空表示不修改已保存的 Key" autocomplete="new-password" spellcheck="false"></div>
</div>
<p class="dialog-hint">Key 由系统加密后保存在本机，不会出现在笔记或导出文件中。只有你主动使用 AI 功能时才会发送内容。</p>
<div class="settings-actions"><button id="testAi" type="button">测试连接</button><button id="saveAi" class="primary-button" type="button">保存 AI 设置</button><button id="clearAiKey" type="button">清除 Key</button></div>
<p id="aiStatus" role="status" aria-live="polite"></p>
</div>
<section id="aiMemoryFragmentsView" class="ai-subpage" hidden aria-labelledby="aiFragmentsTitle">
<header class="ai-subpage-head"><button id="aiFragmentsBack" type="button" aria-label="返回 Fomo AI">‹</button><h3 id="aiFragmentsTitle">记忆碎片</h3><span></span></header>
<div class="ai-fragments-summary"><strong id="aiFragmentTotal">0</strong><span>条记忆碎片</span><div class="ai-fragment-kinds"><span data-kind="preference"><i></i>偏好 <b>0</b></span><span data-kind="fact"><i></i>事实 <b>0</b></span><span data-kind="event"><i></i>事件 <b>0</b></span></div><small>从笔记中由 AI 自动提取，可能存在偏差；重新生成记忆时会同步重置。</small></div>
<div class="ai-fragment-filters" id="aiFragmentFilters" role="toolbar" aria-label="记忆分类"></div>
<div class="ai-fragment-list" id="aiFragmentList"></div>
<p class="ai-fragment-empty" id="aiFragmentEmpty" hidden>还没有生成记忆碎片。</p>
</section>
<section id="aiMemoryCompareView" class="ai-subpage" hidden aria-labelledby="aiCompareTitle">
<header class="ai-subpage-head"><button id="aiCompareBack" type="button" aria-label="返回 Fomo AI">‹</button><h3 id="aiCompareTitle">对比记忆效果</h3><span></span></header>
<div class="ai-compare-intro"><strong>记忆让 AI 真正「认识」你</strong><p>左侧回答基于你的笔记记忆，结合经历、偏好和思考方式；右侧是没有记忆的通用回答。同一个问题，感受一下差别。</p></div>
<div class="ai-compare-question"><small>从你的记忆中涌现的问题</small><p id="aiCompareQuestion">请用三句话概括你对我的了解，以及你建议我最近优先关注什么。</p></div>
<div class="ai-compare-grid" id="aiCompareGrid"><section><h3>答案 A（有记忆）</h3><div id="aiCompareWithMemory">等待生成</div></section><section><h3>答案 B（无记忆）</h3><div id="aiCompareWithoutMemory">等待生成</div></section></div>
<div class="ai-compare-actions"><button id="aiRunCompare" class="primary-button" type="button">重新对比</button><p id="aiCompareStatus" role="status" aria-live="polite"></p></div>
</section>
</div>
</section>
<section id="settingsShortcuts" role="tabpanel" aria-labelledby="tabShortcuts" hidden><h3>快捷键</h3><dl class="shortcut-reference settings-group">${[...(native?[['新增笔记窗口','Ctrl + Shift + N'],['打开主界面','Ctrl + Shift + O'],['打开洞察','Alt + Shift + A'],['打开偏好设置','Ctrl + ,'],['退出应用','Ctrl + Q']]:[]),['快速输入','Ctrl + /'],['换行','Enter'],['保存笔记','Ctrl / Shift + Enter'],['搜索','Ctrl + K'],['收缩 / 展开侧边栏','Ctrl + \\'],['回到首页','Ctrl + Shift + F'],['加粗','Ctrl + B'],['下划线','Ctrl + U'],['高亮','Ctrl + Shift + H'],['无序列表','Ctrl + Shift + 8'],['有序列表','Ctrl + Shift + 7'],['撤销','Ctrl + Z'],['显示快捷键总览','?'],...(native?[['唤起桌面端并记录','Ctrl + Alt + N']]:[])].map(([label,key])=>'<div><dt>'+label+'</dt><dd><kbd>'+key+'</kbd></dd></div>').join('')}</dl><p class="dialog-hint">${native?'唤起桌面端的快捷键在应用后台也可使用。':'此页列出本地网页预览支持的快捷键。'} 输入文字和使用输入法时不会触发“?”总览。</p></section>
 <section id="settingsTransfer" role="tabpanel" aria-labelledby="tabTransfer" hidden><h3>导入导出</h3><div class="settings-segment" role="tablist" aria-label="导入导出"><button id="transferImportTab" role="tab" aria-selected="true" aria-controls="transferImport">导入笔记</button><button id="transferExportTab" role="tab" aria-selected="false" aria-controls="transferExport" tabindex="-1">导出笔记</button></div><div id="transferImport" role="tabpanel" aria-labelledby="transferImportTab"><div class="settings-group transfer-upload"><button id="importBackup" type="button" class="transfer-upload-trigger"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 16V3m-4 4 4-4 4 4M4 14v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/></svg><strong>上传笔记备份</strong><span>支持 CSV、HTML、ZIP 文件</span></button><button id="downloadCsvSample" type="button" class="transfer-text-action">下载 CSV 示例文件</button><button id="importBackupFolder" type="button" class="transfer-text-action">选择已解压的笔记备份文件夹</button></div><p class="settings-caption">其他备份</p><div class="settings-group"><div class="settings-row"><div><strong>Fomo 备份</strong><small class="settings-row-note">导入 JSON 备份，确认预览后合并笔记</small></div><button id="importData" class="transfer-text-action">选择文件</button></div></div><p class="dialog-hint">导入前会显示预览。同 ID 笔记保留当前内容；桌面版先创建保护快照。</p></div><div id="transferExport" role="tabpanel" aria-labelledby="transferExportTab" hidden><div class="settings-group transfer-export-card"><div class="settings-row"><div><strong>导出全部笔记</strong><small class="settings-row-note">离线 HTML 阅读副本，含正文、图片及可用音视频</small></div><button id="exportHtml" class="transfer-text-action">导出</button></div><p class="dialog-hint">支持基本富文本和内嵌附件；完整恢复请使用 JSON 备份。</p></div><div class="settings-group"><div class="settings-row"><div><strong>备份全部笔记</strong><small class="settings-row-note">导出 JSON，包含已保存笔记、图片、设置和回顾进度</small></div><button id="exportData" class="transfer-text-action">导出</button></div></div><div class="settings-group transfer-export-card"><div class="settings-row"><div><strong>导出 Markdown</strong><small class="settings-row-note">导出当前搜索和筛选范围内的有效笔记</small></div><button id="exportMarkdown" class="transfer-text-action">导出</button></div></div><div class="settings-group transfer-export-card"><strong>如何导出部分笔记</strong><ol><li>在笔记列表搜索或筛选需要的内容。</li><li>进入设置 → 导入导出 → 导出笔记。</li><li>选择导出 Markdown，并保存文件。</li></ol></div><p class="dialog-hint">草稿请先保存为笔记。Markdown 是供阅读和检索的派生副本，外部修改暂不回写。</p></div></section>
 <section id="settingsStorage" role="tabpanel" aria-labelledby="tabStorage" hidden><h3>数据位置</h3>${native?`<label for="dataDirectory">仅保存在本机；图片保留原文件，不压缩或降采样</label><input id="dataDirectory" class="data-path" readonly value="${escape(info.directory)}"><div class="settings-actions"><button id="copyDataDirectory">复制路径</button><button id="openDataFolder">打开数据目录</button><button id="changeDataDirectory">更换存储位置</button></div><p class="dialog-hint">更换位置会立即迁移，无需保存外观设置。请选择专用空文件夹；成功后使用新目录，旧目录保留。</p><p id="migrationStatus" role="status"></p>${info.warning?'<p class="storage-warning">'+escape(info.warning)+'</p>':''}`:'<p>笔记保存在当前浏览器中。清理浏览器或更换设备前，请先导出备份。</p>'}<h3>备份与恢复</h3><p id="backupStatus">${native?(info.lastBackup?'最近成功备份：'+escape(stamp(info.lastBackup)):'暂无已记录的手动备份'):'浏览器下载完成后，请确认备份文件已保留。'}</p><div class="settings-actions"><button id="openTransferFromStorage">导入与导出备份</button></div><p class="dialog-hint">自动备份与恢复保留在此页。手动备份、导入与 Markdown 导出请进入导入导出。</p></section>
 <section id="settingsAbout" role="tabpanel" aria-labelledby="tabAbout" hidden><h3>Fomo ${native?escape(info.version):'网页版'}</h3>${native&&info.build?`<p id="buildIdentity" class="dialog-hint">${info.build.release?'正式构建':'本地构建'} · ${escape(info.build.commitShort||'未知提交')}${info.build.dirty?'（含未提交修改）':''}</p>`:''}<p>本地笔记、标签与每日回顾。</p><p>界面使用 HarmonyOS Sans 字体，版权归华为设备有限公司所有；字体许可见随附的第三方许可文件。</p><p>手机同步、云盘同步和 Obsidian 双向编辑尚未接入。AI 功能需单独配置服务，AI 搜索尚未接入。</p>${native?'<button id="openReleases" class="secondary-button">查看新版安装包</button>':''}</section></div></div>`;
}
function bindSettings(info,localFonts=[]){
 const preferences=MemoCore.displayPreferences(state.display),fontInput=$('#noteFontInput');
 const options=[['default','PingFang SC（默认）'],['harmony','鸿蒙字体'],['source-han','思源黑体'],['system','跟随系统'],...(preferences.font==='serif'?[['serif','衬线字体（旧版设置）']]:[]),...localFonts.map(name=>['local:'+name,name])];
 if(preferences.font.startsWith('local:')&&!options.some(([value])=>value===preferences.font))options.push([preferences.font,preferences.font.slice(6)]);
 if(fontInput){fontInput.replaceChildren(...options.map(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;option.selected=value===preferences.font;return option;}));}
 const colorGroup=fontInput?.closest('.settings-group');
 if(colorGroup){const makeColor=(id,label,value)=>{const row=document.createElement('div');row.className='settings-row';row.innerHTML=`<label for="${id}">${label}</label><input id="${id}" type="color" value="${value}">`;return row;};fontInput.closest('.settings-row').after(makeColor('noteFontColorLightInput','浅色正文颜色',preferences.fontColorLight),makeColor('noteFontColorDarkInput','深色正文颜色',preferences.fontColorDark));}
 const memoSettings=$('#settingsMemo');
 if(memoSettings){
  const heading=document.createElement('p');heading.className='settings-caption';heading.textContent='正文显示';
  const group=document.createElement('div');group.className='settings-group';
  for(const id of ['noteFontInput','noteFontColorLightInput','noteFontColorDarkInput','noteFontSizeInput','noteLineHeightInput']){const row=$('#'+id)?.closest('.settings-row');if(row)group.append(row);}
  memoSettings.querySelector('h3').after(heading,group);
  const composeRow=$('#newNoteAfterPublishInput')?.closest('.settings-row');
  if(composeRow)memoSettings.querySelectorAll('.settings-group')[2]?.append(composeRow);
 }
 const transferTabs=[$('#transferImportTab'),$('#transferExportTab')];
 const selectTransfer=index=>{transferTabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;$('#'+tab.getAttribute('aria-controls')).hidden=i!==index;});};
 transferTabs.forEach((tab,i)=>{tab.onclick=()=>selectTransfer(i);tab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();const next=e.key==='Home'?0:e.key==='End'?1:1-i;selectTransfer(next);transferTabs[next].focus();};});
 $('#openTransferFromStorage').onclick=()=>{$('#tabTransfer').click();selectTransfer(1);$('#transferExportTab').focus();};

 bindReviewSettings();
 const native=!!info;
 const tabs=[...document.querySelectorAll('#dialogBody .settings-tabs [role=tab]')];
 function selectTab(index){tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;$('#'+tab.getAttribute('aria-controls')).hidden=i!==index;});const aiMode=tabs[index]?.id==='tabAi';$('#dialog').classList.remove('ai-settings-mode');$('#dialogTitle').textContent='设置';$('#dialogBody .settings-layout')?.classList.toggle('ai-settings-active',aiMode);$('#aiConsoleTabs').hidden=false;document.querySelectorAll('.ai-subpage').forEach(page=>page.hidden=true);$('.ai-console')?.setAttribute('data-view','memory');if(aiMode)selectAiPanel('memory');const content=$('#dialogBody .settings-content');if(content)content.scrollTop=0;}
 tabs.forEach((tab,index)=>{tab.onclick=()=>selectTab(index);tab.onkeydown=e=>{let next=index;if(['ArrowRight','ArrowDown'].includes(e.key))next=(index+1)%tabs.length;else if(['ArrowLeft','ArrowUp'].includes(e.key))next=(index+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();selectTab(next);tabs[next].focus();};});
 const previewSettings=()=>{if(!$('#dialog').open)return;const theme=$('#themeInput').value,dark=theme==='dark'||(theme==='system'&&systemTheme.matches);document.body.classList.toggle('dark',dark);syncTitlebar();window.MemoDisplay?.apply({...state.display,font:$('#noteFontInput').value,fontColorLight:$('#noteFontColorLightInput').value,fontColorDark:$('#noteFontColorDarkInput').value,fontSize:Number($('#noteFontSizeInput').value),lineHeight:Number($('#noteLineHeightInput').value),showHeatmap:$('#showHeatmapInput').checked,showSources:$('#showSourcesInput').checked});};
 for(const id of ['themeInput','noteFontInput','noteFontColorLightInput','noteFontColorDarkInput','noteFontSizeInput','noteLineHeightInput','showHeatmapInput','showSourcesInput'])$('#'+id)?.addEventListener('change',previewSettings);
 const signatureRow=document.createElement('div');signatureRow.className='settings-row';signatureRow.innerHTML='<label for="showProfileSignatureInput">在 logo 显示名称</label><input id="showProfileSignatureInput" type="checkbox" role="switch">';$('#nameInput').closest('.settings-group').append(signatureRow);$('#showProfileSignatureInput').checked=!!state.display.showProfileSignature;
 const settingKeys={themeInput:'theme',nameInput:'profile',showProfileSignatureInput:'showProfileSignature',noteFontInput:'font',noteFontColorLightInput:'fontColorLight',noteFontColorDarkInput:'fontColorDark',noteFontSizeInput:'fontSize',noteLineHeightInput:'lineHeight',showHeatmapInput:'showHeatmap',showSourcesInput:'showSources',collapseNotesInput:'collapseNotes',collapseReferencesInput:'collapseReferences',spellcheckInput:'spellcheck'};
 for(const [id,key] of Object.entries(settingKeys)){const input=$('#'+id);if(!input)continue;input.addEventListener('change',()=>{const raw=dialogFieldValue(input),value=input.type==='checkbox'?input.checked:['fontSize','lineHeight'].includes(key)?Number(input.value):key==='profile'?(input.value.trim()||'我的笔记'):input.value;queueSettingsWrite(async()=>{const previous=state.display.collapseNotes;if(key==='theme'||key==='profile')state[key]=value;else state.display=MemoCore.displayPreferences({...state.display,[key]:value});if(!await persist())return;if(previous!==state.display.collapseNotes)expanded.clear();dialogBaseline.set(input,raw);render();});});}
 $('#saveSettings').closest('.dialog-actions').hidden=true;$('#saveNoteSettings').closest('.dialog-actions').hidden=true;$('#settingsAppearance .dialog-hint')?.remove();$('#settingsMemo .dialog-hint')?.remove();
 const aiStatus=$('#aiStatus');
 const setAiStatus=(text,error=false)=>{if(aiStatus){aiStatus.textContent=text;aiStatus.dataset.error=String(error);}};
 let aiReady=false;
 const loadAiSettings=async()=>{if(!native||!window.memoDesktop?.aiSettings)return;setAiStatus('正在读取 AI 设置…');try{const value=await window.memoDesktop.aiSettings(),keyUsable=value.hasKey===true&&value.keyUsable!==false;aiReady=value.enabled===true&&keyUsable;$('#aiEnabledInput').checked=value.enabled===true;$('#aiBaseInput').value=value.baseUrl||'https://api.deepseek.com';$('#aiModelInput').value=value.model||'deepseek-chat';$('#aiKeyInput').value='';for(const id of ['aiEnabledInput','aiBaseInput','aiModelInput','aiKeyInput']){const input=$('#'+id);if(input)dialogBaseline.set(input,dialogFieldValue(input));}$('#aiKeyInput').placeholder=!value.hasKey?'请输入 DeepSeek API Key':keyUsable?'已保存，留空表示不修改':'已保存的 Key 无法读取，请重新填写';setAiStatus(!value.hasKey?'未配置 API Key':!keyUsable?'已保存的 API Key 无法读取，请重新填写':value.enabled?'AI 服务已就绪':'AI 服务未启用',!keyUsable);if(!value.encryptionAvailable)setAiStatus('当前系统无法加密保存 Key',true);}catch(error){aiReady=false;setAiStatus('读取 AI 设置失败：'+error.message,true);}};
 loadAiSettings();
  const aiMemoryStatusEl=$('#aiMemoryStatus');
  const setAiMemoryStatus=(text,error=false)=>{if(aiMemoryStatusEl){aiMemoryStatusEl.textContent=text;aiMemoryStatusEl.dataset.error=String(error);}};
  const aiTabs=[$('#aiTabMemory'),$('#aiTabMcp'),$('#aiTabSettings')];
  const aiPanelIds={memory:'aiPanelMemory',mcp:'aiPanelMcp',settings:'aiPanelSettings'};
  let aiFragmentFilter='all';
  const selectAiPanel=key=>{aiTabs.forEach(tab=>{const active=tab.id==='aiTab'+key[0].toUpperCase()+key.slice(1);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;});Object.entries(aiPanelIds).forEach(([name,id])=>$('#'+id).hidden=name!==key);document.querySelectorAll('.ai-subpage').forEach(page=>page.hidden=true);$('#aiConsoleTabs').hidden=false;$('.ai-console')?.setAttribute('data-view',key);$('#dialog').dataset.aiView=key;if(key==='memory')refreshAiSourceCount();};
  const openAiSubpage=key=>{Object.values(aiPanelIds).forEach(id=>$('#'+id).hidden=true);$('#aiConsoleTabs').hidden=true;document.querySelectorAll('.ai-subpage').forEach(page=>page.hidden=true);$(key==='fragments'?'#aiMemoryFragmentsView':'#aiMemoryCompareView').hidden=false;$('.ai-console')?.setAttribute('data-view',key);$('#dialog').dataset.aiView=key;if(key==='fragments')renderAiFragments(aiFragmentFilter);};
  const closeAiSubpage=()=>selectAiPanel('memory');
  aiTabs.forEach((tab,index)=>{tab.onclick=()=>selectAiPanel(['memory','mcp','settings'][index]);tab.onkeydown=e=>{let next=index;if(['ArrowRight','ArrowDown'].includes(e.key))next=(index+1)%aiTabs.length;else if(['ArrowLeft','ArrowUp'].includes(e.key))next=(index+aiTabs.length-1)%aiTabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=aiTabs.length-1;else return;e.preventDefault();selectAiPanel(['memory','mcp','settings'][next]);aiTabs[next].focus();};});
  const aiKindLabel={preference:'偏好',fact:'事实',event:'事件'};
  const normalizeAiKind=value=>/偏好|preference/i.test(String(value))?'preference':/事件|event/i.test(String(value))?'event':'fact';
  const aiFragmentsOf=value=>{
    if(Array.isArray(value.fragments)&&value.fragments.length)return value.fragments.map(item=>({text:String(item.text||'').trim(),kind:normalizeAiKind(item.kind),categories:[...new Set((Array.isArray(item.categories)?item.categories:[]).map(String).map(x=>x.trim()).filter(Boolean))],noteIds:(item.noteIds||[]).filter(Boolean)})).filter(item=>item.text);
    return (Array.isArray(value.sources)?value.sources:[]).map(item=>({text:String(item.preview||'').trim(),kind:'fact',categories:['来源笔记'],noteIds:item.id?[item.id]:[]})).filter(item=>item.text);
  };
  const aiPreview=value=>{const text=String(value||'').replace(/\s+/g,' ').trim();return text.length>90?text.slice(0,90)+'…':text;};
  const persistAiGenerationSettings=()=>{
    const generation={scope:$('#aiScopeMode').value,tags:$('#aiScopeTags').value.trim(),range:$('#aiTimeRange').value};writeAiMemory({...readAiMemory(),generation});$('#aiScopeTagsRow').hidden=!['include','exclude'].includes(generation.scope);refreshAiSourceCount();
  };
  const aiSourceNotes=()=>{
    const generation=readAiMemory().generation||{},scope=generation.scope||'all',range=generation.range||'all',needles=String(generation.tags||'').split(/[,，\n]/).map(tag=>MemoCore.normalizeTag(tag.trim())).filter(Boolean);
    const now=new Date(),cutoff=new Date(now);if(range==='1y')cutoff.setFullYear(cutoff.getFullYear()-1);else if(range==='6m')cutoff.setMonth(cutoff.getMonth()-6);else if(range==='3m')cutoff.setMonth(cutoff.getMonth()-3);else if(range==='1m')cutoff.setMonth(cutoff.getMonth()-1);else cutoff.setTime(0);
    return state.memos.filter(memo=>{if(memo.deleted||Date.parse(memo.created)<cutoff.getTime())return false;const tags=tagsOf(memo.content);if(scope==='untagged')return !tags.length;if(scope==='include'||scope==='exclude'){if(!needles.length)return false;const hit=needles.some(tag=>tags.some(value=>value===tag||value.startsWith(tag+'/')));return scope==='include'?hit:!hit;}return true;});
  };
  function refreshAiSourceCount(){const count=aiSourceNotes().length,el=$('#aiSourceCount');if(!el)return;el.textContent=count>=30?`可纳入 ${count} 条笔记`:`可纳入 ${count} 条笔记 · 至少需要 30 条`;el.dataset.short=String(count<30);}
  const setAiProgress=(percent,label,error=false)=>{const wrap=$('#aiGenerationProgress');if(!wrap)return;wrap.hidden=false;wrap.dataset.error=String(error);$('#aiProgressBar').style.width=Math.max(0,Math.min(100,percent))+'%';$('#aiProgressLabel').textContent=label;};
  const renderAiMemory=()=>{
    const value=readAiMemory(),fragments=aiFragmentsOf(value),connected=!!value.connected;
    const memoryPreview=aiPreview(value.memory),userPreview=aiPreview(value.user);
    $('#aiMemoryMd').value=value.memory||'';$('#aiUserMd').value=value.user||'';$('#aiMemoryPreview').textContent=memoryPreview;$('#aiMemoryPreview').hidden=!memoryPreview;$('#aiUserPreview').textContent=userPreview;$('#aiUserPreview').hidden=!userPreview;$('#aiMemoryCount').textContent=`共 ${fragments.length} 条 · 记忆档案的生成依据`;
    $('#aiConnectMemory').textContent=connected?'已连接到 AI':'将记忆连接到 AI';$('#aiConnectMemory').disabled=!value.memory;$('#toggleAiConnection').textContent=connected?'断开连接':'连接';$('#toggleAiConnection').disabled=!value.memory;$('#aiMcpStatus').textContent=connected?'已连接到 Fomo Agent':'尚未连接';
    const generation=value.generation||{};$('#aiScopeMode').value=generation.scope||'all';$('#aiTimeRange').value=generation.range||'all';$('#aiScopeTags').value=generation.tags||'';$('#aiScopeTagsRow').hidden=!['include','exclude'].includes($('#aiScopeMode').value);refreshAiSourceCount();
    setAiMemoryStatus('');
  };
  const toggleDocEditor=(field,open)=>{const editor=$(field==='memory'?'#aiMemoryEditor':'#aiUserEditor'),button=$(field==='memory'?'#editAiMemory':'#editAiUser');editor.hidden=!open;button.setAttribute('aria-expanded',String(open));if(open)$(field==='memory'?'#aiMemoryMd':'#aiUserMd').focus();else renderAiMemory();};
  const copyAiText=async(text,label)=>{try{await navigator.clipboard.writeText(text);toast(label+'已复制');}catch{toast('复制失败');}};
  const toggleAiConnection=()=>{const value=readAiMemory();if(!value.memory)return setAiMemoryStatus('还没有可连接的记忆');writeAiMemory({...value,connected:!value.connected});renderAiMemory();toast(value.connected?'已断开 AI 记忆':'记忆已连接到 AI');};
  function renderAiFragments(filter=aiFragmentFilter){aiFragmentFilter=filter;const fragments=aiFragmentsOf(readAiMemory()),labels={preference:'偏好',fact:'事实',event:'事件'},counts={preference:0,fact:0,event:0};fragments.forEach(item=>counts[item.kind]++);$('#aiFragmentTotal').textContent=String(fragments.length);for(const [kind,count]of Object.entries(counts))$(`.ai-fragment-kinds [data-kind="${kind}"] b`).textContent=String(count);const categories=[...new Set(fragments.flatMap(item=>item.categories))];const filters=$('#aiFragmentFilters');filters.replaceChildren();for(const [key,label]of [['all','全部'],...categories.map(category=>[category,category])]){const button=document.createElement('button');button.type='button';button.dataset.aiFragmentFilter=key;button.setAttribute('aria-pressed',String(filter===key));button.textContent=label+(key==='all'?` ${fragments.length}`:'');filters.append(button);}const list=$('#aiFragmentList');list.replaceChildren();const visible=fragments.filter(item=>filter==='all'||item.categories.includes(filter));for(const item of visible){const card=document.createElement('article');card.className='ai-fragment-card';const text=document.createElement('p');text.textContent=item.text;const meta=document.createElement('div');meta.className='ai-fragment-meta';meta.textContent=[labels[item.kind],...item.categories,...(item.noteIds.length?[`相关笔记 ${item.noteIds.length}`]:[])].join(' · ');card.append(text,meta);if(item.noteIds[0]){card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label','打开相关笔记');card.onclick=()=>window.MemoInteractions?.openDetail(item.noteIds[0]);card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();window.MemoInteractions?.openDetail(item.noteIds[0]);}};}list.append(card);}$('#aiFragmentEmpty').hidden=!!visible.length;}
  selectAiPanel('memory');
  const saveMemoryDoc=(field,value)=>{const current=readAiMemory();writeAiMemory({...current,[field]:value,updated:new Date().toISOString()});renderAiMemory();};
  $('#editAiMemory').onclick=()=>toggleDocEditor('memory',$('#aiMemoryEditor').hidden);
  $('#editAiUser').onclick=()=>toggleDocEditor('user',$('#aiUserEditor').hidden);
  $('#cancelAiMemory').onclick=()=>toggleDocEditor('memory',false);
  $('#cancelAiUser').onclick=()=>toggleDocEditor('user',false);
  $('#saveAiMemory').onclick=()=>{saveMemoryDoc('memory',$('#aiMemoryMd').value.trim());toggleDocEditor('memory',false);toast('记忆档案已保存');};
  $('#saveAiUser').onclick=()=>{saveMemoryDoc('user',$('#aiUserMd').value.trim());toggleDocEditor('user',false);toast('用户画像已保存');};
  $('#copyAiMemory').onclick=()=>copyAiText($('#aiMemoryMd').value,'memory.md ');
  $('#copyAiUser').onclick=()=>copyAiText($('#aiUserMd').value,'user.md ');
  $('#aiConnectMemory').onclick=toggleAiConnection;$('#toggleAiConnection').onclick=toggleAiConnection;
  $('#copyAiContext').onclick=()=>{const value=readAiMemory();copyAiText(`# 用户画像\n\n${value.user||'（未生成）'}\n\n# 记忆档案\n\n${value.memory||'（未生成）'}`,'完整记忆');};
  $('#aiScopeMode').addEventListener('change',persistAiGenerationSettings);$('#aiTimeRange').addEventListener('change',persistAiGenerationSettings);$('#aiScopeTags').addEventListener('input',persistAiGenerationSettings);
  const runAiCompare=async()=>{
    const value=readAiMemory();if(!value.memory){$('#aiCompareStatus').textContent='还没有可对比的记忆';return;}
    if(!desktop?.aiComplete){$('#aiCompareStatus').textContent='对比记忆需要桌面版 AI';return;}
    const memoryContext=`用户画像：\n${value.user||''}\n\nAI 记忆档案：\n${value.memory||''}`,button=$('#aiRunCompare');button.disabled=true;$('#aiCompareWithMemory').textContent='生成中…';$('#aiCompareWithoutMemory').textContent='生成中…';$('#aiCompareStatus').textContent='正在从记忆中生成问题…';
    let question=$('#aiCompareQuestion').textContent.trim()||'请用三句话概括你对我的了解，以及你建议我最近优先关注什么。';
    try{
      const generated=await desktop.aiComplete({temperature:0.45,maxTokens:100,messages:[{role:'system',content:'你是 Fomo 的 Agent。请只根据下面的用户画像和记忆档案，提出一个具体、克制、开放的问题，帮助用户看见自己最近的矛盾、选择或取舍。只输出一句问题，不要解释，不要替用户下结论，不要编造记忆里没有的经历。'}, {role:'user',content:memoryContext}]});
      const candidate=String(generated.content||'').replace(/\s+/g,' ').trim().replace(/^[“\"']|[”\"']$/g,'').slice(0,180);if(candidate){question=candidate;$('#aiCompareQuestion').textContent=question;}
    }catch{}
    $('#aiCompareStatus').textContent='正在对比有记忆与无记忆的回答…';
    try{const [withMemory,withoutMemory]=await Promise.all([desktop.aiComplete({temperature:0.4,maxTokens:420,messages:[{role:'system',content:'你是 Fomo 的 Agent。'+`\n\n${memoryContext}`},{role:'user',content:question}]}),desktop.aiComplete({temperature:0.4,maxTokens:420,messages:[{role:'system',content:'你是 Fomo 的 Agent。'},{role:'user',content:question}]})]);$('#aiCompareWithMemory').textContent=withMemory.content||'没有返回内容';$('#aiCompareWithoutMemory').textContent=withoutMemory.content||'没有返回内容';$('#aiCompareStatus').textContent='';}catch(error){$('#aiCompareWithMemory').textContent='生成失败';$('#aiCompareWithoutMemory').textContent='生成失败';$('#aiCompareStatus').textContent='对比失败：'+String(error?.message||error);}finally{button.disabled=false;}
  };
  $('#aiCompareMemory').onclick=()=>{openAiSubpage('compare');runAiCompare();};$('#aiRunCompare').onclick=runAiCompare;
  $('#aiMemoryFragments').onclick=()=>openAiSubpage('fragments');$('#aiFragmentsBack').onclick=closeAiSubpage;$('#aiCompareBack').onclick=closeAiSubpage;
  $('#aiFragmentFilters').onclick=event=>{const button=event.target.closest('[data-ai-fragment-filter]');if(button)renderAiFragments(button.dataset.aiFragmentFilter);};
  $('#aiRegenerateMemory').onclick=async()=>{
    if(!desktop?.aiComplete)return void setAiMemoryStatus('AI 记忆仅在桌面版可用',true);
    const generation={scope:$('#aiScopeMode').value,tags:$('#aiScopeTags').value.trim(),range:$('#aiTimeRange').value};writeAiMemory({...readAiMemory(),generation});
    const notes=aiSourceNotes().sort((a,b)=>Date.parse(b.created)-Date.parse(a.created));
    if(notes.length<30)return void setAiMemoryStatus(`至少需要 30 条笔记；当前范围只有 ${notes.length} 条`,true);
    $('#aiRegenerateMemory').disabled=true;setAiProgress(12,'读取笔记…');setAiMemoryStatus('正在读取符合条件的笔记…');
    const records=notes.map((m,index)=>`[笔记 ${index+1}] [${m.created.slice(0,10)}] ${String(m.content||'').slice(0,1600)}`).join('\n\n').slice(0,80000);
    try{
      setAiProgress(34,'提取记忆碎片…');
      const result=await desktop.aiComplete({temperature:0.35,maxTokens:2600,messages:[
        {role:'system',content:'你是 Fomo 的 AI 记忆整理助手。只根据用户提供的笔记整理记忆，不编造事实。输出严格 JSON：{"memory":"Markdown 记忆档案，包含反复出现的主题、正在推进的事、重要项目/人物/偏好、反复出现的困扰","user":"Markdown 用户画像，描述长期目标、工作与生活状态、希望 AI 如何帮助","fragments":[{"text":"一条可独立理解、以用户为主语的记忆碎片","kind":"preference|fact|event","categories":["兴趣","工作","目标"],"noteIndexes":[1,2]}]}。fragments 最多 120 条，偏好表示稳定倾向，事实表示当前身份/项目/关系，事件表示带时间或经历的片段；noteIndexes 使用输入笔记前的编号。'},
        {role:'user',content:`笔记：\n${records}`}
      ]});
      setAiProgress(78,'整合档案…');let parsed=null;const text=String(result.content||''),match=text.match(/\{[\s\S]*\}/);try{parsed=JSON.parse(match?match[0]:text);}catch{}
      const memory=typeof parsed?.memory==='string'?parsed.memory.trim():text.trim(),user=typeof parsed?.user==='string'?parsed.user.trim():'';if(!memory)throw Error('AI 没有返回记忆内容');
      const fragments=(Array.isArray(parsed?.fragments)?parsed.fragments:[]).slice(0,120).map(item=>{const indexes=(Array.isArray(item.noteIndexes)?item.noteIndexes:[]).map(Number).filter(index=>Number.isInteger(index)&&index>0&&index<=notes.length);return {text:String(item.text||'').trim(),kind:normalizeAiKind(item.kind),categories:(Array.isArray(item.categories)?item.categories:[item.categories]).map(String).map(x=>x.trim()).filter(Boolean).slice(0,4),noteIds:indexes.map(index=>notes[index-1]?.id).filter(Boolean)};}).filter(item=>item.text);
      const sources=notes.map((m,index)=>({id:m.id,created:m.created.slice(0,10),preview:String(m.content||'').replace(/\s+/g,' ').slice(0,120),index:index+1}));
      writeAiMemory({...readAiMemory(),memory,user,fragments,sources,generation,updated:new Date().toISOString(),connected:false});setAiProgress(100,'完成');renderAiMemory();setAiMemoryStatus('记忆已生成。确认内容后连接到 AI。');
    }catch(error){setAiProgress(100,'生成失败',true);setAiMemoryStatus('生成记忆失败：'+String(error?.message||error),true);}
    finally{$('#aiRegenerateMemory').disabled=false;}
  };
  renderAiMemory();

 $('#saveAi')?.addEventListener('click',async()=>{if(busy)return;setAiStatus('保存中…');try{const value=await window.memoDesktop.saveAiSettings({enabled:$('#aiEnabledInput').checked,baseUrl:$('#aiBaseInput').value.trim(),model:$('#aiModelInput').value.trim(),key:$('#aiKeyInput').value}),keyUsable=value.hasKey===true&&value.keyUsable!==false;aiReady=value.enabled===true&&keyUsable;$('#aiKeyInput').value='';for(const id of ['aiEnabledInput','aiBaseInput','aiModelInput','aiKeyInput']){const input=$('#'+id);if(input)dialogBaseline.set(input,dialogFieldValue(input));}$('#aiKeyInput').placeholder=!value.hasKey?'请输入 DeepSeek API Key':keyUsable?'已保存，留空表示不修改':'已保存的 Key 无法读取，请重新填写';setAiStatus(!value.hasKey?'AI 设置已保存，尚未填写 Key':!keyUsable?'API Key 无法读取，请重新填写':'AI 设置已保存',!keyUsable);}catch(error){setAiStatus(error.message,true);}});
 $('#testAi')?.addEventListener('click',async()=>{setAiStatus('测试连接中…');try{const value=await window.memoDesktop.testAi({baseUrl:$('#aiBaseInput').value.trim(),model:$('#aiModelInput').value.trim(),key:$('#aiKeyInput').value});setAiStatus(value.ok?`连接成功 · ${value.latency}ms · ${value.model}`:`连接失败：${value.message}`,!value.ok);}catch(error){setAiStatus('连接失败：'+error.message,true);}});
 $('#clearAiKey')?.addEventListener('click',async()=>{if(!confirm('确定清除已保存的 API Key？'))return;try{const value=await window.memoDesktop.saveAiSettings({enabled:$('#aiEnabledInput').checked,baseUrl:$('#aiBaseInput').value.trim(),model:$('#aiModelInput').value.trim(),clearKey:true});aiReady=value.enabled===true&&value.hasKey===true;$('#aiKeyInput').value='';for(const id of ['aiEnabledInput','aiBaseInput','aiModelInput','aiKeyInput']){const input=$('#'+id);if(input)dialogBaseline.set(input,dialogFieldValue(input));}$('#aiKeyInput').placeholder='请输入 DeepSeek API Key';setAiStatus('已清除 API Key');}catch(error){setAiStatus(error.message,true);}});
$('#zenModeInput')?.addEventListener('change',e=>{zenModeEnabled=e.target.checked;try{localStorage.setItem('writeboom-zen-mode',zenModeEnabled?'1':'0');}catch{toast('禅定模式设置未保存');return;}syncZenFocus();dialogBaseline.set(e.target,dialogFieldValue(e.target));});
$('#autoLaunchInput')?.addEventListener('change',async e=>{const previous=info.autoLaunch===true;e.target.disabled=true;try{info.autoLaunch=await desktop.setAutoLaunch(e.target.checked);e.target.checked=info.autoLaunch;dialogBaseline.set(e.target,dialogFieldValue(e.target));}catch(error){e.target.checked=previous;toast('设置失败：'+error.message);}finally{e.target.disabled=false;}});
$('#trayActionInput')?.addEventListener('change',async e=>{const previous=info.trayAction||'compose';e.target.disabled=true;try{info.trayAction=await desktop.setTrayAction(e.target.value);dialogBaseline.set(e.target,dialogFieldValue(e.target));}catch(error){e.target.value=previous;toast('保存失败：'+error.message);}finally{e.target.disabled=false;}});$('#newNoteAfterPublishInput')?.addEventListener('change',async e=>{const previous=info.newNoteCloseAfterPublish===true;e.target.disabled=true;try{info.newNoteCloseAfterPublish=await desktop.setNewNoteCloseAfterPublish(e.target.value==='close');e.target.value=info.newNoteCloseAfterPublish?'close':'show';dialogBaseline.set(e.target,dialogFieldValue(e.target));}catch(error){e.target.value=previous?'close':'show';toast('保存失败：'+error.message);}finally{e.target.disabled=false;}});
$('#closeToTrayInput')?.addEventListener('change',async e=>{e.target.disabled=true;try{await desktop.setCloseToTray(e.target.checked);dialogBaseline.set(e.target,dialogFieldValue(e.target));}catch(error){e.target.checked=!e.target.checked;toast('保存失败：'+error.message);}finally{e.target.disabled=false;}});
 $('#downloadCsvSample').onclick=()=>download('fomo-import-example.csv',MemoExport.csvSample(),'text/csv;charset=utf-8');
 $('#exportHtml').onclick=()=>download('fomo-notes-'+dayKey(new Date())+'.html',MemoExport.html(active(),state.profile,m=>m.html?cleanHTML(m.html):''),'text/html;charset=utf-8');
 $('#exportData').onclick=async()=>{if(await download('fomo-backup-'+dayKey(new Date())+'.json',JSON.stringify(state,null,2),'application/json')){if(desktop){const latest=await desktop.info();if($('#backupStatus'))$('#backupStatus').textContent=latest.lastBackup?'最近成功备份：'+stamp(latest.lastBackup):'备份已导出，请妥善保留文件';}}};
 $('#exportMarkdown').onclick=()=>download('fomo-notes-'+dayKey(new Date())+'.md',filtered().filter(m=>!m.deleted).map(m=>`## ${stamp(m.created)}\n\n${MemoMarkdown.toMarkdown(m.html,{content:m.content,images:m.images||[]})}`+markdownMedia(m)+(MemoCore.refsOf(m).length?'\n\n'+MemoCore.refsOf(m).map(id=>'引用：[['+id+']]').join('\n'):'')+(m.annotations?.length&&!m.annotationsMigrated?'\n\n### 旧批注\n\n'+m.annotations.map(a=>`${stamp(a.created)}\n\n${a.content}`).join('\n\n'):'')).join('\n\n---\n\n'),'text/markdown');$('#importData').onclick=()=>$('#importInput').click();$('#importBackup')?.addEventListener('click',()=>importBackupData(false));$('#importBackupFolder')?.addEventListener('click',()=>importBackupData(true));
 if(!info)return;
 $('#openDataFolder').onclick=()=>desktop.openData().catch(e=>toast(e.message));$('#openReleases').onclick=()=>desktop.openReleases().catch(e=>toast(e.message));bindUpdates();bindBackups();bindStorageUsage();bindObsidianPreview();
 $('#copyDataDirectory').onclick=async()=>{try{await navigator.clipboard.writeText($('#dataDirectory').value);toast('数据路径已复制');}catch{$('#dataDirectory').focus();$('#dataDirectory').select();toast('已选中路径，请按 Ctrl+C 复制');}};
 $('#changeDataDirectory').onclick=async()=>{if(busy||uploads)return;busy=true;const controls=[...$('#dialog').querySelectorAll('button,input,select')];const previous=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);const preventCancel=e=>e.preventDefault();$('#dialog').addEventListener('cancel',preventCancel);try{queueDraft();await draftWrites;if(draftFailed)throw Error('草稿尚未安全保存，请先保存或复制后重试');$('#migrationStatus').textContent='选择空文件夹后自动迁移，请稍候…';const result=await desktop.changeDataDirectory();$('#dataDirectory').value=result.directory;$('#migrationStatus').textContent=result.changed?'已切换到新位置。原目录保留：'+result.previousDirectory:'存储位置未改变';toast(result.changed?'存储位置已更换，原目录已保留':'存储位置未改变');}catch(e){$('#migrationStatus').textContent=e.message;toast(e.message);}finally{busy=false;controls.forEach((el,i)=>el.disabled=previous[i]);$('#dialog').removeEventListener('cancel',preventCancel);}};
}
async function settings(){try{const info=desktop?await desktop.info():null;modal('设置',settingsMarkup(info));bindSettings(info);bindSettingsSelects();if(desktop?.fonts){desktop.fonts().then(fonts=>{if(!$('#dialog').open||!$('#noteFontInput')||!Array.isArray(fonts))return;disposeSettingsSelects();const select=$('#noteFontInput'),sorted=fonts.filter(name=>typeof name==='string').sort((a,b)=>Number(/[\u3400-\u9fff]/.test(b))-Number(/[\u3400-\u9fff]/.test(a))||a.localeCompare(b,'zh-CN'));for(const name of sorted){const value='local:'+name;if([...select.options].some(option=>option.value===value))continue;const option=document.createElement('option');option.value=value;option.textContent=name;select.append(option);}bindSettingsSelects();}).catch(()=>{});}}catch(e){toast('无法打开设置：'+e.message);}}
function bindObsidianPreview(){
 if(!desktop?.previewObsidian)return;
 const panel=document.createElement('div');panel.id='obsidianPreview';panel.innerHTML='<h3>Obsidian 同步（实验性）</h3><p class="dialog-hint">选择 Obsidian 库中的 Fomo 专用文件夹，先检查双方差异；当前支持部分纯文本和 Fomo 管理图片，复杂格式仍需人工处理。</p><div class="settings-actions"><button type="button" id="previewObsidian">选择文件夹并检查</button><button type="button" id="applyObsidian" hidden>执行本次同步</button></div><p><label>Obsidian 临时配对码 <input id="obsidianPairCode" type="password" autocomplete="off"></label> <button type="button" id="connectObsidian">使用配对码</button> <button type="button" id="disconnectObsidian">断开连接</button></p><p role="status"></p><div class="obsidian-conflicts"></div>';
 panel.querySelector('.settings-actions').insertAdjacentHTML('beforeend','<button type="button" id="previewObsidianReview">检查回顾进度</button><button type="button" id="applyObsidianReview" hidden>同步回顾进度</button>');
 const heading=[...$('#settingsStorage').querySelectorAll('h3')].find(h=>h.textContent==='备份与恢复');if(heading)heading.before(panel);else $('#settingsStorage').append(panel);
 const button=panel.querySelector('button'),apply=panel.querySelector('#applyObsidian'),reviewPreview=panel.querySelector('#previewObsidianReview'),reviewApply=panel.querySelector('#applyObsidianReview'),status=panel.querySelector('[role=status]'),details=panel.querySelector('.obsidian-conflicts');
 let previewActions=[];const connect=panel.querySelector('#connectObsidian'),pairCode=panel.querySelector('#obsidianPairCode');
 connect.onclick=async()=>{connect.disabled=true;apply.hidden=true;reviewApply.hidden=true;details.replaceChildren();try{await desktop.connectObsidian(pairCode.value);pairCode.value='';status.textContent='配对码已接收；选择同一 Fomo 文件夹后验证连接。';}catch(error){status.textContent='配对失败：'+error.message;}finally{connect.disabled=false;}};
 const disconnect=panel.querySelector('#disconnectObsidian');disconnect.onclick=async()=>{disconnect.disabled=true;try{await desktop.disconnectObsidian();pairCode.value='';apply.hidden=true;reviewApply.hidden=true;details.replaceChildren();status.textContent='已断开连接；请重新检查同步目录。';}catch(error){status.textContent='无法断开：'+error.message;}finally{disconnect.disabled=false;}};
 reviewPreview.onclick=async()=>{reviewPreview.disabled=true;button.disabled=true;apply.hidden=true;reviewApply.hidden=true;details.replaceChildren();const previous=status.textContent;status.textContent='正在检查回顾进度…';try{const result=await desktop.previewObsidianReview();if(!result){status.textContent=previous||'未选择文件夹';return;}status.textContent='文件夹：'+result.root+'。已配对笔记 '+result.notes+' 条；需补充到 Fomo '+result.toFomo+' 条、补充到 Obsidian '+result.toObsidian+' 条。';reviewApply.hidden=!(result.toFomo||result.toObsidian);}catch(error){status.textContent='回顾进度检查失败：'+error.message;}finally{reviewPreview.disabled=false;button.disabled=false;}};
 reviewApply.onclick=async()=>{if(busy||uploads||!window.confirm('合并已配对笔记的回顾进度？两边已有标记会保留。'))return;reviewApply.disabled=true;reviewApply.hidden=true;reviewPreview.disabled=true;button.disabled=true;try{const result=await desktop.applyObsidianReview();await refreshState();status.textContent='回顾进度已同步：补充到 Fomo '+result.toFomo+' 条，补充到 Obsidian '+result.toObsidian+' 条。';}catch(error){await refreshState();status.textContent='回顾进度未完成：'+error.message+'。请重新检查。';}finally{reviewApply.disabled=false;reviewPreview.disabled=false;button.disabled=false;}};
 const reasons={identity_migration_required:'笔记 ID 尚未在两边完成更新，已暂停该笔记同步以保护内容',invalid:'文件不是受支持的 Fomo 笔记',duplicate:'多份文件使用相同的笔记 ID',untracked_collision:'双方存在相同 ID 但内容不同的笔记',rich_content_requires_review:'富文本或附件需要人工处理',image_sync_not_ready:'图片附件同步尚未完成，请保留双方原件',image_asset_invalid:'图片附件缺失或内容已变化，请检查原文件',pending_deletion_requires_review:'未完成的删除状态已变化，请人工检查',ambiguous_deletion_receipt:'存在多个或不一致的删除记录，需要人工检查',missing_fomo:'Fomo 中找不到对应笔记',both_changed:'双方都修改了同一条笔记',missing_file_requires_confirmation:'文件消失，无法确认是否已删除',deleted_modified:'一侧删除而另一侧修改了笔记',created_changed:'笔记创建时间发生变化'};
 function showMissingDeletion(note){const section=document.createElement('section'),title=document.createElement('h4'),hint=document.createElement('p'),text=document.createElement('pre'),action=document.createElement('button');section.className='obsidian-comparison';title.textContent='核对缺失的笔记'+(note.remaining?'（另有 '+note.remaining+' 条待核对）':'');hint.textContent='Fomo 中的笔记 · '+stamp(note.created)+' · 图片 '+note.images+' 张。请先在 Obsidian 中检查；文件移动或暂不可用时不要确认删除。';text.textContent=note.content+(note.truncated?'\n…':'');action.type='button';action.textContent='确认已在 Obsidian 删除';action.onclick=async()=>{if(busy||uploads||!window.confirm('确认这条笔记已在 Obsidian 中删除，而不是移动或暂时不可用？确认后，Fomo 副本会先备份，再移入 Fomo 回收站。'))return;action.disabled=true;button.disabled=true;reviewPreview.disabled=true;try{await desktop.confirmMissingObsidianDeletion();await refreshState();status.textContent='已将 Fomo 笔记移入回收站，请重新检查同步。';details.replaceChildren();}catch(error){await refreshState();status.textContent='删除未完成：'+error.message+'。请重新检查。';details.replaceChildren();}finally{button.disabled=false;reviewPreview.disabled=false;}};section.append(title,hint,text,action);details.append(section);}
 function showPendingTrash(pending){const section=document.createElement('section'),message=document.createElement('p');message.textContent='未完成的删除：'+(pending.path||pending.id||'未知笔记')+(pending.canFinalize?'。原文件不在同步文件夹中，可核对回收站凭据。':'。仅当原文件和删除记录均未变化时，才能取消待处理状态。');section.append(message);if(pending.canCancel&&desktop.cancelObsidianTrash){const cancel=document.createElement('button');cancel.type='button';cancel.textContent='取消待处理删除';cancel.onclick=async()=>{if(busy||uploads||!window.confirm('取消这条待处理删除？不会删除或修改两侧笔记。'))return;cancel.disabled=true;button.disabled=true;try{await desktop.cancelObsidianTrash();status.textContent='待处理状态已取消，请重新检查同步。';details.replaceChildren();}catch(error){status.textContent='无法取消：'+error.message+'。请重新检查。';details.replaceChildren();}finally{button.disabled=false;}};section.append(cancel);}else if(pending.canFinalize&&desktop.finalizeObsidianTrash){const finalize=document.createElement('button');finalize.type='button';finalize.textContent='核对并完成删除同步';finalize.onclick=async()=>{if(busy||uploads)return;finalize.disabled=true;button.disabled=true;try{await desktop.finalizeObsidianTrash();status.textContent='删除记录已确认，请重新检查同步。';details.replaceChildren();}catch(error){status.textContent='无法确认删除：'+error.message+'。请检查保护记录。';details.replaceChildren();}finally{button.disabled=false;}};section.append(finalize);}else{const hint=document.createElement('p');hint.textContent='请先连接 Obsidian 插件，然后重新检查。';section.append(hint);}details.append(section);}
 function showComparison(comparison){
  const box=document.createElement('section');box.className='obsidian-comparison';const title=document.createElement('h4');title.textContent='比较冲突笔记：'+comparison.path+(comparison.remaining?'（另有 '+comparison.remaining+' 条冲突）':'');box.append(title);
  for(const [label,version] of [['Fomo',comparison.fomo],['Obsidian',comparison.obsidian]]){const heading=document.createElement('strong');heading.textContent=label;const text=document.createElement('pre');text.textContent=version.content;const meta=document.createElement('p');meta.textContent='收藏：'+(version.metadata.starred?'是':'否')+'；图片：'+version.metadata.images+' 张；引用：'+(version.metadata.references.join('、')||'无')+'；关联：'+(version.metadata.relatedTo||'无')+'；批注来源：'+(version.metadata.annotationOf||'无')+'；笔记来源：'+(version.metadata.source||'无');box.append(heading,text,meta);}
  const actions=document.createElement('div');actions.className='settings-actions';for(const [choice,label] of [['fomo','保留 Fomo 版本'],['obsidian','保留 Obsidian 版本']]){const control=document.createElement('button');control.type='button';control.textContent=label;if(choice==='fomo'&&!comparison.canKeepFomo){control.disabled=true;control.title='请先连接 Obsidian 插件';}control.onclick=async()=>{if(busy||uploads||!window.confirm(label+'？两侧原文会先保存保护副本，另一侧将被更新。'))return;button.disabled=true;apply.hidden=true;actions.querySelectorAll('button').forEach(item=>item.disabled=true);try{await desktop.resolveObsidianConflict(choice);await refreshState();status.textContent='冲突已处理，请重新检查同步。';details.replaceChildren();}catch(error){await refreshState();status.textContent='冲突未完成：'+error.message+'。请重新检查。';details.replaceChildren();}finally{button.disabled=false;}};actions.append(control);}box.append(actions);details.append(box);
 }
 button.onclick=async()=>{previewActions=[];button.disabled=true;reviewPreview.disabled=true;apply.disabled=true;apply.hidden=true;reviewApply.hidden=true;const previous=status.textContent;status.textContent='正在检查…';try{const result=await desktop.previewObsidian();if(!result){status.textContent=previous||'未选择文件夹';return;}previewActions=result.actions.map(action=>action.type);const counts={};for(const action of result.actions)counts[action.type]=(counts[action.type]||0)+1;const names={register:'为普通笔记建立 Fomo 身份',export:'从 Fomo 导出',import:'导入 Fomo',update_fomo:'更新 Fomo',adopt:'建立同步记录',adopt_deleted:'确认双方已删除',trash_fomo:'移入 Fomo 回收站',trash_obsidian:'移入 Obsidian 回收站'};const summary=Object.entries(counts).map(([type,count])=>(names[type]||type)+' '+count+' 条').join('；')||'没有待处理的笔记';status.textContent='文件夹：'+result.root+'。'+summary+'；冲突 '+result.conflicts.length+' 条。'+(result.remaining?'另有 '+result.remaining+' 条将在下一批检查。':'')+(result.blocker||(result.actions.length?'可执行以上操作。':'双方没有待处理的变更。'))+(result.canApply&&result.conflicts.length&&previewActions.includes('trash_fomo')?'其他缺失笔记仍需重新检查。':'');apply.hidden=!result.canApply||!result.actions.length;details.replaceChildren();if(result.conflicts.length){const title=document.createElement('p');title.textContent='需要处理的项目：';details.append(title);const list=document.createElement('ul');for(const conflict of result.conflicts.slice(0,50)){const item=document.createElement('li');item.textContent=(conflict.path||conflict.id||'未知笔记')+'：'+(reasons[conflict.reason]||'需要人工检查')+(conflict.detail?'（'+conflict.detail+'）':'');list.append(item);}details.append(list);if(result.conflicts.length>50){const more=document.createElement('p');more.textContent='仅显示前 50 项，共 '+result.conflicts.length+' 项。';details.append(more);}}if(result.pendingObsidianTrash)showPendingTrash(result.pendingObsidianTrash);if(result.missingDeletion)showMissingDeletion(result.missingDeletion);if(result.comparison)showComparison(result.comparison);}catch(error){status.textContent='检查失败：'+error.message;details.replaceChildren();apply.hidden=true;}finally{button.disabled=false;reviewPreview.disabled=false;apply.disabled=false;}};
 apply.onclick=async()=>{if(busy||uploads)return;const prompt=previewActions.includes('trash_obsidian')?'将预览中的笔记移入 Obsidian 库内回收站？执行前会保存保护副本。':previewActions.includes('trash_fomo')?'将预览中的笔记移入 Fomo 回收站？执行前会保存保护副本。':'执行预览中的同步操作？如需登记普通笔记，会在文件属性中添加 Fomo 身份信息；执行前会保存保护备份。';if(!window.confirm(prompt))return;button.disabled=true;reviewPreview.disabled=true;apply.disabled=true;apply.hidden=true;try{const result=await desktop.applyObsidian();await refreshState();status.textContent='同步完成：登记 '+(result.registered||0)+' 条，导出 '+(result.exported||0)+' 条，导入 '+(result.imported||0)+' 条，更新 '+(result.updated||0)+' 条，建立同步记录 '+(result.adopted||0)+' 条，确认双方已删除 '+(result.adoptedDeleted||0)+' 条，移入 Fomo 回收站 '+(result.trashed||0)+' 条，移入 Obsidian 回收站 '+(result.trashedObsidian||0)+' 条。请重新检查。';}catch(error){await refreshState();status.textContent='同步未完成：'+error.message+'。请重新检查。';}finally{button.disabled=false;reviewPreview.disabled=false;apply.disabled=false;}};
}
async function bindBackups(){
 if(!desktop?.backupInfo)return;
 const panel=document.createElement('div');panel.id='automaticBackups';const manualHeading=[...$('#settingsStorage').querySelectorAll('h3')].find(h=>h.textContent==='备份与恢复');if(manualHeading)manualHeading.before(panel);else $('#settingsStorage').append(panel);
 const label=kind=>({'automatic':'自动备份','manual':'手动快照','before-restore':'恢复前保护副本'}[kind]||'备份');
 async function refresh(){const info=await desktop.backupInfo();if(!panel.isConnected)return;panel.innerHTML=`<h3>自动备份</h3><p>最近成功写入：${info.lastSaved?escape(stamp(info.lastSaved)):'尚无记录'}</p><label class="update-auto"><input id="enableBackups" type="checkbox" ${info.policy.enabled?'checked':''}>启用自动备份</label><div class="backup-options"><label>备份间隔<select id="backupMinutes">${[[15,'15 分钟'],[60,'1 小时'],[360,'6 小时'],[1440,'每天']].map(([v,t])=>`<option value="${v}" ${v===info.policy.minutes?'selected':''}>${t}</option>`).join('')}</select></label><label>保留快照<select id="backupKeep">${[10,30,60,100].map(v=>`<option value="${v}" ${v===info.policy.keep?'selected':''}>最近 ${v} 份</option>`).join('')}</select></label></div><div class="settings-actions"><button id="saveBackupOptions">保存备份设置</button><button id="createBackup">立即创建快照</button></div><p class="dialog-hint">应用运行时定期备份有变化的数据，快照随数据目录保存；恢复前保护副本单独保留。删除快照不会影响当前笔记。同一磁盘损坏时仍需依靠导出的外部备份。</p><p id="autoBackupStatus" role="status">${escape(info.warning||(info.lastBackup?'最近快照：'+stamp(info.lastBackup):'尚无快照，首次保存后自动创建'))}</p><div class="backup-list">${info.snapshots.length?info.snapshots.map(row=>`<div class="backup-row"><button class="backup-open" data-preview-backup="${row.id}"><span>${escape(label(row.kind))}</span><time>${escape(stamp(row.created))}</time><span>预览恢复 →</span></button><button class="backup-delete" type="button" data-delete-backup="${row.id}" aria-label="删除 ${escape(label(row.kind))} ${escape(stamp(row.created))}">删除</button></div>`).join(''):'<p>暂无可恢复快照</p>'}</div>`;
  $('#saveBackupOptions').onclick=async()=>{try{await desktop.configureBackups({enabled:$('#enableBackups').checked,minutes:Number($('#backupMinutes').value),keep:Number($('#backupKeep').value)});await refresh();toast('自动备份设置已保存');}catch(e){toast(e.message);}};
  $('#createBackup').onclick=async()=>{if(busy||uploads)return;try{checkpointDraft();queueDraft();await draftWrites;if(draftFailed)throw Error('草稿保存失败，请先重试');await desktop.backupNow();await refresh();toast('备份快照已保存');}catch(e){toast('备份未完成：'+e.message);}};
  panel.querySelectorAll('[data-preview-backup]').forEach(button=>button.onclick=()=>previewBackup(button.dataset.previewBackup));
  panel.querySelectorAll('[data-delete-backup]').forEach(button=>button.onclick=async()=>{if(busy)return;const row=info.snapshots.find(item=>item.id===button.dataset.deleteBackup);if(!row)return;if(!window.confirm(`删除 ${label(row.kind)}（${stamp(row.created)}）？\n\n删除后无法再用这份快照恢复，当前笔记不会受影响。`))return;button.disabled=true;button.textContent='删除中…';try{await desktop.deleteBackup(row.id);await refresh();const usage=$('#storageUsage');if(usage){usage.remove();await bindStorageUsage();}toast('备份快照已删除');}catch(error){button.disabled=false;button.textContent='删除';toast('删除备份失败：'+error.message);}});
 }
 try{await refresh();}catch(e){panel.textContent='备份列表暂不可用：'+e.message;}
}
function formatBytes(bytes){let value=Number(bytes)||0,unit=0;while(value>=1024&&unit<3){value/=1024;unit++;}return (unit?value.toFixed(1):Math.round(value))+' '+['B','KB','MB','GB'][unit];}
async function bindStorageUsage(){
 if(!desktop?.storageInfo)return;
 const panel=document.createElement('div');panel.id='storageUsage';
 const heading=[...$('#settingsStorage').querySelectorAll('h3')].find(h=>h.textContent==='备份与恢复');
 if(heading)heading.before(panel);else $('#settingsStorage').append(panel);
 const refresh=async()=>{
  const info=await desktop.storageInfo();
  if(!panel.isConnected)return;
  const orphaned=Number(info.attachments.orphanedFiles)||0, orphanedBytes=Number(info.attachments.orphanedBytes)||0;
  panel.innerHTML=`<h3>占用空间</h3><div class="storage-grid"><div><span>笔记库</span><strong>${formatBytes(info.state.bytes)}</strong></div><div><span>图片附件</span><strong>${formatBytes(info.attachments.bytes)}</strong><small>${info.attachments.files} 个文件 · 已引用 ${info.attachments.referencedFiles||0} 个</small></div><div><span>自动备份</span><strong>${formatBytes(info.backups.bytes)}</strong><small>${info.backups.files} 个快照</small></div><div><span>Markdown</span><strong>${formatBytes(info.memos.bytes+info.trash.bytes)}</strong><small>有效笔记与回收站副本</small></div><div><span>配置与草稿</span><strong>${formatBytes(info.misc?.bytes||0)}</strong><small>${info.misc?.files||0} 个文件</small></div><div><span>合计</span><strong>${formatBytes(info.total)}</strong></div></div><div class="storage-cleanup"><div><strong>${orphaned?'可清理 '+orphaned+' 个未引用附件':'没有未引用附件'}</strong><small>${orphaned?`预计释放 ${formatBytes(orphanedBytes)}，仅处理应用生成的附件文件`:'当前附件均仍被笔记引用，或不属于应用管理范围'}</small></div><div class="storage-actions"><button id="attachmentDetails" type="button">查看附件明细</button><button id="cleanupAttachments" ${orphaned?'':'disabled'}>${orphaned?'选择附件清理':'无需清理'}</button></div></div><p class="dialog-hint">清理时可逐项勾选；执行前会保留保护快照，并再次检查附件是否仍被引用。</p>`;
  $('#attachmentDetails').onclick=()=>showAttachmentDetails();
  $('#cleanupAttachments').onclick=()=>showAttachmentDetails({filter:'orphan'});
 };
 try{await refresh();}catch(error){panel.innerHTML='<h3>占用空间</h3><p class="dialog-hint">'+escape(error.message)+'</p>';}
}
async function showAttachmentDetails(options={}){
 try{
  let rows=await desktop.attachmentInfo();const selected=new Set();
  const initialFilter=options.filter==='orphan'?'orphan':'all';
  modal('附件明细',`<p class="dialog-hint">仅显示 Fomo 管理的图片附件；未引用附件会先列出供你勾选。删除前会创建保护快照并重新核实引用状态。</p><div class="attachment-detail-toolbar"><input id="attachmentDetailSearch" type="search" placeholder="搜索文件名或笔记摘要" aria-label="搜索附件"><div id="attachmentDetailFilters" class="attachment-detail-filters" role="tablist" aria-label="附件筛选"><button type="button" role="tab" aria-selected="${initialFilter==='all'}" data-attachment-filter="all">全部</button><button type="button" role="tab" aria-selected="${initialFilter==='orphan'}" data-attachment-filter="orphan">仅未引用</button><button type="button" role="tab" aria-selected="false" data-attachment-filter="trash">回收站</button></div></div><div class="attachment-detail-select"><label><input id="selectVisibleAttachments" type="checkbox">选择当前可清理附件</label><span id="attachmentSelectionSummary" aria-live="polite">已选择 0 个</span></div><div id="attachmentDetailList" class="attachment-detail-list"></div><div class="dialog-actions"><button id="cleanupSelectedAttachments" type="button" disabled>清理所选附件</button><button id="closeAttachmentDetails">返回设置</button></div>`);
  const list=$('#attachmentDetailList'),search=$('#attachmentDetailSearch'),selectVisible=$('#selectVisibleAttachments'),summary=$('#attachmentSelectionSummary'),cleanup=$('#cleanupSelectedAttachments');let filter=initialFilter;
  const visibleRows=()=>{const query=search.value.trim().toLowerCase();return rows.filter(row=>(filter==='all'||filter==='orphan'&&!row.referenced||filter==='trash'&&row.deleted)&&(!query||`${row.name} ${row.memoPreview}`.toLowerCase().includes(query)));};
  const draw=()=>{const visible=visibleRows(),candidates=visible.filter(row=>!row.referenced&&!row.deleted),chosen=candidates.filter(row=>selected.has(row.name));list.innerHTML=visible.length?visible.map(row=>`<article class="attachment-detail-row">${!row.referenced&&!row.deleted?`<label class="attachment-detail-check"><input type="checkbox" data-attachment-select="${escape(row.name)}" aria-label="选择 ${escape(row.name)}" ${selected.has(row.name)?'checked':''}></label>`:''}<div><strong>${escape(row.name)}</strong><small>${formatBytes(row.bytes)} · ${row.referenced?(row.deleted?'属于回收站笔记':'已被笔记引用'):'未被当前笔记引用'}</small>${row.referenced?`<p>${escape(row.memoPreview||row.memoId)}</p>`:''}</div><span class="attachment-detail-state ${row.referenced?'is-used':'is-orphan'}">${row.referenced?'已使用':'可清理'}</span></article>`).join(''):'<p class="history-empty">没有匹配的附件</p>';selectVisible.disabled=!candidates.length;selectVisible.checked=candidates.length>0&&chosen.length===candidates.length;summary.textContent=`已选择 ${selected.size} 个 · ${formatBytes([...selected].reduce((total,name)=>total+(rows.find(row=>row.name===name)?.bytes||0),0))}`;cleanup.disabled=!selected.size;cleanup.textContent=selected.size?`清理所选附件（${selected.size}）`:'清理所选附件';};
  list.onchange=event=>{const input=event.target.closest('[data-attachment-select]');if(!input)return;if(input.checked)selected.add(input.dataset.attachmentSelect);else selected.delete(input.dataset.attachmentSelect);draw();};
  selectVisible.onchange=()=>{for(const row of visibleRows())if(!row.referenced&&!row.deleted){if(selectVisible.checked)selected.add(row.name);else selected.delete(row.name);}draw();};
  search.oninput=draw;document.querySelectorAll('[data-attachment-filter]').forEach(button=>button.onclick=()=>{filter=button.dataset.attachmentFilter;document.querySelectorAll('[data-attachment-filter]').forEach(item=>{const active=item===button;item.setAttribute('aria-selected',String(active));});draw();});
  cleanup.onclick=async()=>{if(busy||!selected.size)return;const names=[...selected].filter(name=>rows.some(row=>row.name===name&&!row.referenced&&!row.deleted));if(!names.length){selected.clear();draw();return;}busy=true;cleanup.disabled=true;cleanup.textContent='正在备份并清理…';try{if(desktop?.backupNow){checkpointDraft();queueDraft();await draftWrites;if(draftFailed)throw Error('草稿保存失败，请先重试');await desktop.backupNow();}const result=await desktop.cleanupAttachments(names);selected.clear();rows=await desktop.attachmentInfo();draw();toast(result.removed?`已清理 ${result.removed} 个附件（${formatBytes(result.bytes)}）${result.skipped?'；'+result.skipped+' 个已跳过':''}`:'附件已被引用状态保护，未删除任何文件');}catch(error){toast('附件清理失败：'+error.message);}finally{busy=false;draw();}};
  draw();
  $('#closeAttachmentDetails').onclick=()=>settings().then(()=>$('#tabStorage')?.click());
 }catch(error){toast('无法读取附件明细：'+error.message);}
}
async function previewBackup(id){
 try{const [preview,composePreview]=await Promise.all([desktop.previewBackup(id),desktop.previewComposeDraftBackup(id)]);modal('恢复前预览',`<p>${escape(stamp(preview.created))} · ${preview.active} 条有效笔记 · ${preview.total-preview.active} 条回收站笔记 · ${preview.images} 张图片</p><div class="restore-summary"><span>恢复 ${preview.added} 条</span><span>更改 ${preview.changed} 条</span><span>从当前列表移除 ${preview.removed} 条</span></div><p class="dialog-hint">确认后将笔记库恢复到此时的状态。先自动保存一份当前笔记库，当前编辑草稿和 AI 对话保留；快照创建失败时不会恢复。</p>${preview.conversationCount===null?'<p class="dialog-hint">此快照未包含 AI 对话记录。</p>':`<p class="dialog-hint">此快照包含 ${preview.conversationCount} 个 AI 对话。对话可单独恢复。</p><button id="restoreAiConversations" type="button">恢复 AI 对话</button>`}<div class="backup-preview">${preview.samples.map(m=>`<article><time>${escape(stamp(m.created))}</time><p>${escape(m.content)}</p></article>`).join('')||'<p>此快照中没有有效笔记。</p>'}</div>${preview.draftText?`<details><summary>查看快照中的草稿文字</summary><p class="backup-draft-preview">${escape(preview.draftText.slice(0,800))}</p><button id="copyBackupDraft">复制当时草稿文字</button></details>`:''}<p id="restoreBackupStatus" role="status"></p><div class="dialog-actions"><button id="cancelBackupRestore">返回设置</button><button id="confirmBackupRestore" class="primary-button">确认恢复笔记库</button></div>`);
  const composeSection=document.createElement('div');composeSection.className='dialog-hint';
  composeSection.textContent=!composePreview.recorded?'此快照未记录新建窗口草稿。':!composePreview.available?'此快照没有新建窗口草稿。':`此快照包含新建窗口草稿（${composePreview.images} 张图片）：${composePreview.content||'图片草稿'}`;
  if(composePreview.available){const button=document.createElement('button');button.id='restoreComposeDraft';button.type='button';button.textContent='恢复新建窗口草稿';button.onclick=async()=>{if(busy)return;if(!window.confirm('恢复将替换当前新建窗口草稿。系统会先保存恢复前保护快照。确定继续吗？'))return;button.disabled=true;try{await desktop.restoreComposeDraftBackup(composePreview);toast('新建窗口草稿已恢复，恢复前副本已保留');await settings();$('#tabStorage')?.click();}catch(error){$('#restoreBackupStatus').textContent='未恢复新建窗口草稿：'+error.message;button.disabled=false;}};composeSection.append(document.createElement('br'),button);}
  $('#restoreBackupStatus').before(composeSection);
  if($('#copyBackupDraft'))$('#copyBackupDraft').onclick=()=>navigator.clipboard.writeText(preview.draftText).then(()=>toast('草稿文字已复制，当前输入内容保留')).catch(()=>toast('无法访问剪贴板，请手动选中文字复制'));
  if($('#restoreAiConversations'))$('#restoreAiConversations').onclick=async()=>{if(busy)return;if(document.querySelector('#agentPanel')){toast('请重启 Fomo，并在打开 Agent 前恢复对话，避免覆盖当前会话');return;}if(!window.confirm('恢复 AI 对话将替换当前对话记录。系统会先保存恢复前保护快照，笔记和草稿保持不变。确定继续吗？'))return;const button=$('#restoreAiConversations');button.disabled=true;document.body.dataset.aiRestoreInProgress='1';try{const count=await desktop.restoreAiConversationBackup(preview);toast('已恢复 '+count+' 个 AI 对话；恢复前副本已保留');await settings();$('#tabStorage')?.click();}catch(error){$('#restoreBackupStatus').textContent='未恢复 AI 对话：'+error.message;button.disabled=false;}finally{delete document.body.dataset.aiRestoreInProgress;}};
  $('#cancelBackupRestore').onclick=()=>settings().then(()=>$('#tabStorage')?.click());
  $('#confirmBackupRestore').onclick=async()=>{if(busy||uploads)return;busy=true;richEditor.setEditable(false);const buttons=[...$('#dialog').querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);const prevent=e=>e.preventDefault();$('#dialog').addEventListener('cancel',prevent);try{checkpointDraft();queueDraft();await draftWrites;if(draftFailed)throw Error('当前草稿未能保存，恢复已暂停');state=MemoCore.validate(await desktop.restoreBackup(preview));base=MemoCore.clone(state);render();$('#dialog').close();toast('笔记库已恢复；恢复前副本与当前草稿均已保留');}catch(e){$('#restoreBackupStatus').textContent='未恢复：'+e.message;}finally{busy=false;richEditor.setEditable(true);updateEditor();buttons.forEach(b=>b.disabled=false);$('#dialog').removeEventListener('cancel',prevent);}};
 }catch(e){toast('无法预览备份：'+e.message);}
}
let updateState=null, updatePreparingUI=false, updateFrozen=false,updateAttempt=0;
function renderUpdates(value){
 updateState=value;const panel=$('#updatesPanel');if(!panel)return;
 $('#updateStatus').textContent=value.message+(value.version?' · '+value.version:'');
 $('#autoUpdates').checked=value.auto;
 $('#updateProgress').value=value.percent;$('#updateProgress').hidden=value.phase!=='downloading';
 $('#checkUpdates').disabled=['disabled','checking','downloading','ready','preparing','installing'].includes(value.phase);
 $('#downloadUpdate').hidden=!(value.phase==='available'||value.phase==='error'&&value.version);
 $('#installUpdate').hidden=!['ready','preparing','installing'].includes(value.phase);
 $('#installUpdate').disabled=value.phase!=='ready';
 $('#autoUpdates').disabled=['preparing','installing'].includes(value.phase);
}
function bindUpdates(){
 if(!desktop?.updateStatus||!$('#settingsAbout'))return;
 $('#settingsAbout').insertAdjacentHTML('beforeend',`<div id="updatesPanel"><h3>应用更新</h3><label class="update-auto"><input id="autoUpdates" type="checkbox">自动检查并下载新版</label><p id="updateStatus" role="status" aria-live="polite">读取更新状态…</p><progress id="updateProgress" max="100" hidden aria-label="更新下载进度"></progress><div class="settings-actions"><button id="checkUpdates">检查更新</button><button id="downloadUpdate" hidden>下载更新</button><button id="installUpdate" class="primary-button" hidden>重启并更新</button></div><p class="dialog-hint">仅下载正式版。安装前会保存当前草稿；普通退出不会自动安装。</p></div>`);
 const run=action=>action().then(renderUpdates).catch(e=>toast(e.message));
 $('#checkUpdates').onclick=()=>run(()=>desktop.checkUpdates());
 $('#downloadUpdate').onclick=()=>run(()=>desktop.downloadUpdate());
 $('#installUpdate').onclick=()=>run(()=>desktop.installUpdate());
 $('#autoUpdates').onchange=()=>run(()=>desktop.updatePreference($('#autoUpdates').checked));
 if(updateState)renderUpdates(updateState);desktop.updateStatus().then(renderUpdates).catch(e=>toast(e.message));
}
if(desktop?.onUpdateState){
 desktop.onUpdateState(value=>{const previous=updateState?.phase;renderUpdates(value);if(value.phase==='ready'&&previous!=='ready'&&previous!=='preparing')toast('新版已下载，打开设置可重启更新',()=>settings().then(()=>$('#tabAbout')?.click()));});
 desktop.onShowUpdates(()=>settings().then(()=>$('#tabAbout')?.click()));
 desktop.onUpdateAborted(()=>{updateAttempt++;updatePreparingUI=false;if(updateFrozen){busy=false;updateFrozen=false;richEditor.setEditable(!draftRecoveryBlocked);}toast('更新已暂停，笔记仍保留，请稍后重试');});
 desktop.onPrepareUpdate(async requestId=>{
   const attempt=++updateAttempt;updatePreparingUI=true;
   try{
     if(draftRecoveryBlocked)throw Error('草稿尚未恢复');
     const deadline=Date.now()+25000;
     while(busy||uploads){if(!updatePreparingUI||attempt!==updateAttempt)return;if(Date.now()>deadline)throw Error('当前操作尚未完成');await new Promise(resolve=>setTimeout(resolve,25));}
     if(!updatePreparingUI||attempt!==updateAttempt)return;
     busy=true;updateFrozen=true;richEditor.setEditable(false);checkpointDraft();queueDraft();await draftWrites;
     if(!updatePreparingUI||attempt!==updateAttempt)return;
     await desktop.updatePrepared(!draftFailed,requestId);
   }catch{if(updatePreparingUI&&attempt===updateAttempt)await desktop.updatePrepared(false,requestId);}
 });
 desktop.updateStatus().then(renderUpdates).catch(()=>{});
}
async function download(name,content,type){if(desktop){try{if(await desktop.exportFile(name,content)){toast('备份已导出');return true;}}catch(e){toast('导出失败：'+e.message);}return;}const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已发起备份下载');return true;}
async function renameTag(oldTag, rawName, merging=false){
 if(busy)return false;const name=MemoCore.normalizeTag(rawName.trim());
 if(!MemoCore.validTag(name)){toast('请使用文字、数字、emoji、下划线或 / 命名');$('#inlineTagName')?.focus();return false;}
 if(name===oldTag)return true;
 if(editing||inlineDrafts.size){toast('请先保存或取消当前笔记编辑，再修改标签');return false;}
 if(name.startsWith(oldTag+'/')){toast('不能将标签移动到自己的子标签');return false;}
 if(!merging&&allTags().includes(name)){toast('目标标签已存在，请使用“合并至…”');return false;}
 state.memos.forEach(m=>{const next=MemoCore.replaceTag(m.content,oldTag,name);if(next!==m.content){m.content=next;m.html=replaceRichTag(m.html,oldTag,name);m.updated=new Date().toISOString();}});
 state.extraTags=[...new Set(state.extraTags.map(t=>t===oldTag||t.startsWith(oldTag+'/')?name+t.slice(oldTag.length):t))];
 for(const key of ['include','exclude'])if(state.review[key]===oldTag||state.review[key].startsWith(oldTag+'/'))state.review[key]=name+state.review[key].slice(oldTag.length);
 if(!await persist())return false;
 if(activeTag===oldTag||activeTag.startsWith(oldTag+'/'))activeTag=name+activeTag.slice(oldTag.length);
 for(const key of ['include','exclude'])if(searchFilters[key]===oldTag||searchFilters[key].startsWith(oldTag+'/'))searchFilters[key]=name+searchFilters[key].slice(oldTag.length);
 const nextCollapsed=[...collapsedTags].map(t=>t===oldTag||t.startsWith(oldTag+'/')?name+t.slice(oldTag.length):t);collapsedTags.clear();nextCollapsed.forEach(t=>collapsedTags.add(t));rememberTagFolds();if(knownTagParents){knownTagParents=new Set([...knownTagParents].map(t=>t===oldTag||t.startsWith(oldTag+'/')?name+t.slice(oldTag.length):t));rememberTagParents();}window.MemoShell?.remapTags(oldTag,name);toast(merging?'标签已合并':'标签已重命名');return true;
}
function mergeTagDialog(oldTag){
 if(busy)return;if(editing||inlineDrafts.size){toast('请先保存或取消当前笔记编辑，再合并标签');return;}
 const candidates=allTags().filter(t=>t!==oldTag&&!t.startsWith(oldTag+'/'));
 $('#tagMenu').hidePopover();
 const affected=state.memos.filter(m=>tagsOf(m.content).some(t=>t===oldTag||t.startsWith(oldTag+'/'))),deleted=affected.filter(m=>m.deleted).length;
 modal('合并标签',`<form id="mergeTagForm"><p>将 <strong>#${escape(oldTag)}</strong> 合并到已有标签，子标签会保留层级。</p><label for="mergeTagTarget">目标标签</label><select id="mergeTagTarget" required><option value="">请选择目标标签</option>${candidates.map(t=>`<option value="${escape(t)}">#${escape(t)}</option>`).join('')}</select><div id="mergeTagPreview" class="tag-merge-preview" role="status">${candidates.length?'选择目标后查看合并结果。':'暂无可用目标，请先创建另一个标签。'}</div><p id="mergeTagStatus" role="status"></p><p class="dialog-hint">影响 ${affected.length} 条笔记${deleted?'，其中 '+deleted+' 条在回收站中':''}。笔记内容和格式保留，修改前正文可在历史版本中查看。</p><div class="dialog-actions"><button type="button" id="cancelTagMerge">取消</button><button type="submit" id="confirmTagMerge" class="primary-button" disabled>确认合并</button></div></form>`);
 const select=$('#mergeTagTarget'),confirm=$('#confirmTagMerge');
 select.onchange=()=>{confirm.disabled=!select.value;$('#mergeTagStatus').textContent='';$('#mergeTagPreview').innerHTML=select.value?window.MemoTagSidebar.changePreviewHTML(oldTag,select.value):'选择目标后查看合并结果。';};
 $('#cancelTagMerge').onclick=()=>$('#dialog').close();
 $('#mergeTagForm').onsubmit=async event=>{event.preventDefault();if(busy||!select.value)return;const target=select.value;if(!allTags().includes(target)||target===oldTag||target.startsWith(oldTag+'/')){toast('目标标签已变化，请重新选择');return;}const controls=[...$('#mergeTagForm').querySelectorAll('button,input,select'),$('#closeDialog')],disabled=controls.map(el=>el.disabled);controls.forEach(el=>el.disabled=true);$('#mergeTagStatus').textContent='正在保存…';try{if(await renameTag(oldTag,target,true)){renamingTag='';$('#dialog').close();render();}else if($('#mergeTagStatus'))$('#mergeTagStatus').textContent='未保存，所选目标已保留。请检查提示后重试。';}finally{controls.forEach((el,i)=>{if(el.isConnected)el.disabled=disabled[i];});}};
 select.focus();
}
async function removeTag(oldTag){
 if(busy)return;if(editing||inlineDrafts.size){toast('请先保存或取消当前笔记编辑，再移除标签');return false;}const before=MemoCore.clone(state);
 state.memos.forEach(m=>{const next=MemoCore.replaceTag(m.content,oldTag,'');if(next!==m.content){m.content=next;m.html=replaceRichTag(m.html,oldTag,'');m.updated=new Date().toISOString();}});
 state.extraTags=state.extraTags.filter(t=>t!==oldTag&&!t.startsWith(oldTag+'/'));if(!await persist())return;
 if(activeTag===oldTag||activeTag.startsWith(oldTag+'/')){view='all';activeTag='';}
 renamingTag='';[...collapsedTags].filter(t=>t===oldTag||t.startsWith(oldTag+'/')).forEach(t=>collapsedTags.delete(t));rememberTagFolds();const after=MemoCore.clone(state);render();$('#dialog').close();toast('已移除标签，笔记保留',()=>undoChange(before,after));
}
async function deleteTagNotes(tag){
 if(busy)return false;const before=MemoCore.clone(state),matches=t=>t===tag||t.startsWith(tag+'/'),ids=active().filter(m=>tagsOf(m.content).some(matches)).map(m=>m.id);
 if(ids.some(id=>id===editing||inlineDrafts.has(id))){toast('正在编辑该标签下的笔记，请先保存或取消编辑');return false;}
 if(ids.length)state=MemoCore.batch(state,ids,'delete');
 state.extraTags=state.extraTags.filter(t=>!matches(t));if(!await persist())return false;
 if(matches(activeTag)){view='all';activeTag='';}const after=MemoCore.clone(state);render();$('#dialog').close();toast('标签下的笔记已移入回收站',()=>undoChange(before,after,'笔记已恢复'));return true;
}
function tagDialog(oldTag=''){
 if(oldTag){beginTagRename(oldTag);return;}
 modal('新建标签',`<label for="tagName">标签名称</label><input id="tagName" placeholder="例如：读书/摘录"><p>用 / 创建多级标签。</p><div class="dialog-actions"><button id="saveTag" class="primary-button">创建标签</button></div>`);
 $('#saveTag').onclick=async()=>{if(busy)return;const name=MemoCore.normalizeTag($('#tagName').value.trim());if(!MemoCore.validTag(name)){toast('请使用文字、数字、emoji、下划线或 / 命名');return;}if(!state.extraTags.includes(name))state.extraTags.push(name);if(!await persist())return;render();$('#dialog').close();toast('标签已创建');};
}
function beginTagRename(tag){$('#tagSearch').value='';[...collapsedTags].filter(t=>tag.startsWith(t+'/')).forEach(t=>collapsedTags.delete(t));renamingTag=tag;$('#tagMenu').hidePopover();renderSidebar();const form=$('#inlineTagForm'),scroller=$('#tagScroll');if(form){const r=form.getBoundingClientRect(),bounds=scroller.getBoundingClientRect();if(r.bottom>bounds.bottom)scroller.scrollTop+=r.bottom-bounds.bottom+8;else if(r.top<bounds.top)scroller.scrollTop-=bounds.top-r.top+8;$('#inlineTagName').focus({preventScroll:true});$('#inlineTagName').setSelectionRange(0,$('#inlineTagName').value.length);}}
function showTagMenu(button){window.MemoTagSidebar.showMenu(button);}
$('#tagMenu').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();const {tag,scope}=$('#tagMenu').dataset;$('#tagMenu').hidePopover();[...document.querySelectorAll('#'+scope+' [data-manage-tag]')].find(b=>b.dataset.manageTag===tag)?.focus({preventScroll:true});}});
$('#tagMenu').addEventListener('toggle',e=>{if(e.newState==='closed')document.querySelectorAll('[data-manage-tag]').forEach(b=>b.setAttribute('aria-expanded','false'));});
$('#tagMenu').addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;e.preventDefault();const scope=document.activeElement.closest('#tagDeleteMenu')||$('#tagMenu');const items=[...scope.querySelectorAll('button')].filter(b=>b.getClientRects().length&&!b.disabled&&b.closest('#tagDeleteMenu')===(scope.id==='tagDeleteMenu'?scope:null)),i=items.indexOf(document.activeElement);items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();});
$('#tagScroll').addEventListener('scroll',()=>$('#tagMenu').hidePopover());
window.addEventListener('resize',()=>$('#tagMenu').hidePopover());
async function undoChange(before,after,message='标签已恢复'){if(busy)return false;busy=true;try{state=await MemoStore.save(after,before);base=MemoCore.clone(state);channel?.postMessage('saved');render();toast(message);return true;}catch(error){toast('无法撤销：'+error.message,null,{error:true});return false;}finally{busy=false;}}
function replaceRichTag(html,oldTag,newTag){
 if(!html)return '';const t=document.createElement('template');t.innerHTML=cleanHTML(html);
 const nodes=[];let text='';const walk=parent=>{for(const n of parent.childNodes){if(n.nodeType===Node.TEXT_NODE){nodes.push({node:n,start:text.length,end:text.length+n.textContent.length});text+=n.textContent;}else if(n.nodeType===Node.ELEMENT_NODE){const block=/^(P|DIV|LI|BR|H[1-6]|PRE|BLOCKQUOTE)$/.test(n.tagName);if(block)text+='\n';walk(n);if(block)text+='\n';}}};walk(t.content);
 for(const token of MemoCore.tokens(text).reverse()){const replacement=MemoCore.replaceTag(token[0],oldTag,newTag);if(replacement===token[0])continue;const start=token.index,end=start+token[0].length;const touched=nodes.filter(n=>n.start<end&&n.end>start);for(let i=touched.length-1;i>=0;i--){const {node,start:offset}=touched[i],a=Math.max(0,start-offset),b=Math.min(node.textContent.length,end-offset);node.textContent=node.textContent.slice(0,a)+(i===0?replacement:'')+node.textContent.slice(b);}}
 return t.innerHTML;
}
function reviewSettingsMarkup(){
 const r=state.review,condition=r.noTags?'noTags':r.include&&r.exclude?'custom':r.include?'include':r.exclude?'exclude':'all';
 return `<h3>每日回顾</h3><div class="settings-group review-settings-intro"><strong>每日回顾</strong><p>让过去的记录，重新带来启发。</p></div><p class="settings-caption">回顾范围</p><div class="settings-group"><div class="settings-row"><label for="reviewCondition">回顾条件</label><select id="reviewCondition">${[['all','全部内容'],['include','包含指定标签'],['exclude','排除指定标签'],['noTags','无标签'],...(condition==='custom'?[['custom','自定义组合（旧版设置）']]:[])].map(([v,t])=>`<option value="${v}" ${v===condition?'selected':''}>${t}</option>`).join('')}</select></div><div class="settings-row" id="reviewIncludeRow"><label for="reviewInclude">包含标签</label><input id="reviewInclude" value="${escape(r.include)}" placeholder="标签/子标签"></div><div class="settings-row" id="reviewExcludeRow"><label for="reviewExclude">排除标签</label><input id="reviewExclude" value="${escape(r.exclude)}" placeholder="标签/子标签"></div><div class="settings-row"><label for="reviewPeriod">时间范围</label><select id="reviewPeriod">${[['all','全部时间'],['12','1年内'],['6','6个月内'],['3','3个月内'],['1','1个月内']].map(([v,t])=>`<option value="${v}" ${v===r.period?'selected':''}>${t}</option>`).join('')}</select></div><div class="settings-row"><label for="reviewCount">回顾条数</label><select id="reviewCount">${[4,8,12,16,20,24].map(n=>`<option value="${n}" ${n===r.count?'selected':''}>${n} 条/天</option>`).join('')}</select></div></div><p class="settings-caption">每日更新</p><div class="settings-group"><div class="settings-row"><div><label for="reviewAt">系统提醒</label><small class="settings-row-note">使用本机通知提醒每日回顾</small></div><select id="reviewAt" data-previous-time="${escape(r.at||'20:00')}">${[...new Set([...Array.from({length:48},(_,i)=>String(Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00')),r.at||'20:00'])].sort().map(t=>`<option value="${escape(t)}" ${r.notify&&r.at===t?'selected':''}>${escape(t)}</option>`).join('')}<option value="off" ${!r.notify?'selected':''}>不提醒</option></select></div></div><p class="dialog-hint">保存后生效。仅回顾今天以前的记录；提醒使用本地系统通知。</p><div class="dialog-actions"><button id="cancelReview">取消</button><button id="saveReview" class="primary-button">保存回顾设置</button></div>`;
}
function bindReviewSettings(){
 const syncCondition=()=>{const mode=$('#reviewCondition').value;$('#reviewIncludeRow').hidden=!['include','custom'].includes(mode);$('#reviewExcludeRow').hidden=!['exclude','custom'].includes(mode);};
 $('#reviewCondition').addEventListener('change',syncCondition);syncCondition();
 const at=$('#reviewAt');at.addEventListener('change',()=>{if(at.value!=='off')at.dataset.previousTime=at.value;});$('#saveReview').closest('.dialog-actions').hidden=true;$('#settingsReview .dialog-hint')?.remove();
 for(const id of ['reviewCondition','reviewInclude','reviewExclude','reviewPeriod','reviewCount','reviewAt'])$('#'+id).addEventListener('change',()=>{const mode=$('#reviewCondition').value,include=['include','custom'].includes(mode)?MemoCore.normalizeTag($('#reviewInclude').value.trim()):'',exclude=['exclude','custom'].includes(mode)?MemoCore.normalizeTag($('#reviewExclude').value.trim()):'';if((mode==='include'&&!include)||(mode==='exclude'&&!exclude))return;if([include,exclude].some(t=>t&&!MemoCore.validTag(t))){toast('标签格式不正确');return;}const next={count:Number($('#reviewCount').value),period:$('#reviewPeriod').value,include,exclude,noTags:mode==='noTags',at:at.value==='off'?(at.dataset.previousTime||'20:00'):at.value,notify:at.value!=='off'};queueSettingsWrite(async()=>{state.review=next;if(!await persist())return;try{await desktop?.scheduleReview?.({enabled:next.notify,at:next.at});}catch(error){toast('回顾规则已保存，提醒设置失败：'+error.message);return;}for(const key of ['reviewCondition','reviewInclude','reviewExclude','reviewPeriod','reviewCount','reviewAt']){const el=$('#'+key);if(el)dialogBaseline.set(el,dialogFieldValue(el));}render();});});
}
async function reviewDialog(){await settings();$('#tabReview')?.click();}
function filtersDialog(){modal('搜索筛选',`<label for="filterType">筛选内容</label><select id="filterType"><option value="all">全部</option><option value="starred" ${searchFilters.starred?'selected':''}>仅收藏</option><option value="noTags" ${searchFilters.noTags?'selected':''}>无标签</option></select><label for="mediaFilter">附件</label><select id="mediaFilter"><option value="">不限</option><option value="images" ${searchFilters.media==='images'?'selected':''}>有图片</option><option value="links" ${searchFilters.media==='links'?'selected':''}>有链接</option><option value="voice" ${searchFilters.media==='voice'?'selected':''}>有语音</option></select><label for="sourceFilter">来源</label><select id="sourceFilter">${[['all','全部'],['direct','原创'],['annotation','批注'],['reflection','联想']].map(([value,label])=>`<option value="${value}" ${noteSource===value?'selected':''}>${label}</option>`).join('')}</select><label for="includeTag">包含标签（可空）</label><input id="includeTag" value="${escape(searchFilters.include||'')}"><label for="excludeTag">排除标签（可空）</label><input id="excludeTag" value="${escape(searchFilters.exclude||'')}"><label for="dateFrom">开始日期</label><input id="dateFrom" type="date" value="${searchFilters.from}"><label for="dateTo">结束日期</label><input id="dateTo" type="date" value="${searchFilters.to}"><div class="dialog-actions"><button id="applyFilters" class="primary-button">应用筛选</button></div>`);$('#applyFilters').onclick=()=>{const from=$('#dateFrom').value,to=$('#dateTo').value,include=MemoCore.normalizeTag($('#includeTag').value.trim()),exclude=MemoCore.normalizeTag($('#excludeTag').value.trim());if(from&&to&&from>to){toast('开始日期不能晚于结束日期');return;}if([include,exclude].some(t=>t&&!MemoCore.validTag(t))){toast('标签格式不正确');return;}searchFilters={starred:$('#filterType').value==='starred',noTags:$('#filterType').value==='noTags',from,to,media:$('#mediaFilter').value,include,exclude};noteSource=$('#sourceFilter').value;pageSize=50;render();$('#dialog').close();};}
function syncSidebar(){const mobile=innerWidth<=780,opened=$('#sidebar').classList.contains('open'),collapsed=!mobile&&document.body.classList.contains('sidebar-collapsed');$('#sidebar').inert=collapsed||(mobile&&!opened);$('#sidebar').setAttribute('aria-hidden',String(collapsed||(mobile&&!opened)));$('#mobileMenu').setAttribute('aria-expanded',String(mobile?opened:!collapsed));$('.main').inert=mobile&&opened;}function openSidebar(){$('#sidebar').classList.add('open');$('#mobileOverlay').hidden=false;syncSidebar();$('#profile').focus();}function closeSidebar(){const wasOpen=$('#sidebar').classList.contains('open');$('#sidebar').classList.remove('open');$('#mobileOverlay').hidden=true;syncSidebar();if(wasOpen)$('#mobileMenu').focus();}window.addEventListener('resize',()=>{syncOverview();if(innerWidth>780){$('#sidebar').classList.remove('open');$('#mobileOverlay').hidden=true;}syncSidebar();});
document.addEventListener('click',async e=>{const remove=e.target.closest('[data-remove-search-filter]');if(remove&&!busy){e.preventDefault();e.stopPropagation();removeSearchFilter(remove.dataset.removeSearchFilter);return;}const target=e.target.closest('button,a');if(!target||busy)return;
 if(statsPickerYear!==null&&!target.closest('.stats-month-picker,[data-stats-month]')){statsPickerYear=null;render();}
 if(target.dataset.renameTag){beginTagRename(target.dataset.renameTag);return;}
 if(target.dataset.mergeTag){mergeTagDialog(target.dataset.mergeTag);return;}
 if(target.dataset.removeTag){$('#tagMenu').hidePopover();await removeTag(target.dataset.removeTag);return;}
 if(target.id==='cancelTagRename'){const oldTag=renamingTag;renamingTag='';renderSidebar();[...document.querySelectorAll('[data-manage-tag]')].find(b=>b.dataset.manageTag===oldTag)?.focus({preventScroll:true});return;}
 if(target.dataset.collapseTag){toggleTagFold(target.dataset.collapseTag);return;}
 if(target.dataset.quick){const kind=target.dataset.quick;if(kind==='lastYear'){setView('all');anniversaryFilter=true;render();return;}setView(kind==='untagged'?'untagged':'all');if(kind!=='untagged'){searchFilters.media=kind;render();}return;}
 if(target.dataset.view){setView(target.dataset.view);return;}
 if(target.hasAttribute('data-stats-month')){statsPickerYear=statsPickerYear===null?Number(statsMonth.slice(0,4)):null;render();queueMicrotask(()=>{$('.stats-month-button')?.setAttribute('aria-expanded',String(statsPickerYear!==null));if(statsPickerYear!==null)$('.stats-month-picker [aria-current=date]')?.focus({preventScroll:true});});return;}
 if(target.dataset.statsPickerYear){statsPickerYear=Number(target.dataset.statsPickerYear);render();queueMicrotask(()=>$('.stats-month-picker .stats-year-next')?.focus({preventScroll:true}));return;}
 if(target.dataset.statsSelectMonth){statsMonth=target.dataset.statsSelectMonth;statsPickerYear=null;render();queueMicrotask(()=>$('.stats-month-button')?.focus({preventScroll:true}));return;}
 if(target.dataset.statsChart){openStatsChart(target.dataset.statsChart);return;}
 if(target.hasAttribute('data-stats-share')){openStatsShare();return;}
  if(target.hasAttribute('data-stats-year-share')){openStatsYearShare();return;}
 if(target.dataset.tag){const tag=target.dataset.tag;if(target.closest('#tags')&&view==='tag'&&activeTag===tag&&allTags().some(t=>t.startsWith(tag+'/'))){toggleTagFold(tag);}else setView('tag',tag);return;}
 if(target.dataset.manageTag){showTagMenu(target);return;}
 if(target.dataset.day){writingScope='all';libraryTab='all';if($('#dialog').open)$('#dialog').close();dateFilter=target.dataset.day;anniversaryFilter=false;noteSource='all';searchFilters.media='';view='all';render();closeSidebar();return;}
 if(target.id==='clearFilters'||target.id==='emptyClear'){clearSearchAndFilters();return;}
 if(target.dataset.removeSearchFilter){removeSearchFilter(target.dataset.removeSearchFilter);return;}
 if(target.closest('[data-open-filter]')){const trigger=target.closest('[data-open-filter]');closeSearchMenu();if($('#filterPopover').hidden)openFilterPopover(trigger);else closeFilterPopover();return;}
 if(target.id==='emptyImport'){$('#importInput').click();return;}
 if(target.id==='emptyTrash'){emptyTrashDialog();return;}
 if(target.dataset.removeImage!==undefined){if(busy||uploads)return;draftImages.splice(Number(target.dataset.removeImage),1);renderAttachments();return;}
 if(target.dataset.removeAudio!==undefined){if(busy||uploads)return;draftAudio='';renderAttachments();return;}
 if(target.dataset.moveImage!==undefined){if(busy||uploads)return;const from=Number(target.dataset.moveImage),to=from+Number(target.dataset.direction);if(to>=0&&to<draftImages.length){[draftImages[from],draftImages[to]]=[draftImages[to],draftImages[from]];renderAttachments();editor.focus();}return;}
 const stButton=target.closest('#selectionToolbar [data-action]');if(stButton){if(stButton.dataset.action==='tag')$('#insertTag').click();else if(stButton.dataset.action==='image')$('#addImage').click();return;}
 if(target.dataset.format){richEditor.command(target.dataset.format);syncFormatState();updateSelectionToolbar();return;}
  const article=target.closest('.memo');if(!article){if(openMenu&&!target.closest('.memo-menu')){openMenu='';render();}return;}
  const m=state.memos.find(m=>m.id===article.dataset.id),action=target.dataset.action;if(!action)return;
 if(action==='more'){window.MemoInteractions?.toggleMore(target.closest('.memo-menu'),true);return;}if(action==='menu'){openMenu=openMenu===m.id?'':m.id;render();if(openMenu)window.MemoInteractions?.focusMenu(e.detail===0);return;}openMenu='';
 if(action==='expand-writing'||action==='demote'){render();if(action==='demote')await changeForms([m.id],'note');else await openWriting(m);return;}
 if(action==='change-date'){changeMemoDate(m,target.closest('.memo')?.querySelector('.memo-menu-button')||target);return;}if(await window.MemoInteractions?.menuAction(action,m))return;
 if(['detail','annotate','window','float','related','history','select'].includes(action)&&await window.MemoInteractions?.action(action,m))return;
 if(action==='source'){showSource(m.relatedTo);return;}
 if(action==='annotation-source'){const source=state.memos.find(item=>item.id===m.annotationOf);if(!source||source.deleted){toast('关联笔记暂不可用');return;}window.MemoInteractions?.openDetail(m.annotationOf,'quoted');return;}
 if(action==='pin'){m.pinned=!m.pinned;if(await persist())render();return;}
 if(action==='reviewed'){if(isReviewed(m.id))return;const scroller=$('#memos'),position={top:scroller.scrollTop,left:scroller.scrollLeft},cards=[...scroller.querySelectorAll('.memo')].map(card=>({id:card.dataset.id,top:card.scrollTop})),day=dayKey(new Date());state.reviewed[day]=[...new Set([...(state.reviewed[day]||[]),m.id])];if(await persist()){render();for(const saved of cards){const card=$('#memos [data-id="'+CSS.escape(saved.id)+'"]');if(card)card.scrollTop=saved.top;}$('#memos').scrollTop=position.top;$('#memos').scrollLeft=position.left;$('#reviewReflect')?.focus({preventScroll:true});toast($('#reviewCompletion')?'当前范围已全部回顾':'已记录今天的回顾进度');}return;}
 if(action==='reflect'){startReflection(m);return;}
 if(action==='edit'){editMemo(m);return;}
 if(action==='star'){m.starred=!m.starred;if(await persist())render();return;}
 if(action==='delete'){await trashMemo(m);return;}
 if(action==='restore'){const restoreButtons=[...document.querySelectorAll('#memos .memo-footer-actions [data-action=restore]')],restoreIndex=restoreButtons.findIndex(button=>button.closest('.memo')===article);m.deleted=false;delete m.deletedAt;if(!await persist())return;render();if(view==='trash'){const remaining=document.querySelectorAll('#memos .memo-footer-actions [data-action=restore]');(remaining[Math.min(Math.max(0,restoreIndex),remaining.length-1)]||$('#trashSummary'))?.focus({preventScroll:true});}const id=m.id;toast('笔记已恢复',async()=>{if(busy)return;const current=state.memos.find(n=>n.id===id);if(current){current.deleted=true;current.deletedAt=new Date().toISOString();if(await persist()){render();toast('已放回回收站');}}});return;}
 if(action==='purge'){purgeDialog(m);return;}
 if(action==='copy'){const plain=String(m.content||'').replace(/(?:fomo|writeboom|memo-flow):\/\/note\/([a-zA-Z0-9-]{1,100})/g,(_,id)=>'fomo://note/'+id),holder=document.createElement('div');holder.innerHTML=MemoMarkup.clean(m.html||MemoMarkup.plainHTML(m.content||''));holder.querySelectorAll('a[data-memo-id]').forEach(link=>link.replaceWith(document.createTextNode('fomo://note/'+link.dataset.memoId)));const html=holder.innerHTML;try{if(navigator.clipboard?.write&&window.ClipboardItem)await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([plain],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})]);else await navigator.clipboard.writeText(plain);toast('已复制');}catch{modal('复制内容',`<textarea id="copyText" style="width:100%;min-height:180px">${escape(plain)}</textarea><p>请选择文本并复制。</p>`);$('#copyText').select();}return;}
 if(action==='expand'){const wasOpen=expanded.has(m.id),card=target.closest('.memo'),content=card.querySelector('.memo-content'),from=content.getBoundingClientRect().height,fromScroll=content.scrollTop;cancelCardFold(content);wasOpen?expanded.delete(m.id):expanded.add(m.id);const scroller=$('#memos'),scroll=scroller.scrollTop;measureCards(card);const to=content.getBoundingClientRect().height,toScroll=content.scrollTop;scroller.scrollTop=scroll;if(wasOpen&&card.getBoundingClientRect().top<scroller.getBoundingClientRect().top)scroller.scrollTop+=card.getBoundingClientRect().top-scroller.getBoundingClientRect().top;animateCardFold(content,from,to,fromScroll,toScroll);card.querySelector('[data-action=expand]')?.focus({preventScroll:true});return;}
 if(action==='image'){openLightbox(m.images,Number(target.dataset.index));return;}
});
$('#imageViewSwitch').addEventListener('click',event=>{const button=event.target.closest('[data-image-view]');if(!button||button.dataset.imageView===imageView)return;if(editing&&composer.closest('#memos')){toast('请先保存或取消正在编辑的笔记');return;}imageView=button.dataset.imageView;try{localStorage.setItem('fomo-image-view',imageView);}catch{}render();$('#memos').scrollTop=0;$('#imageViewSwitch [data-image-view="'+imageView+'"]')?.focus({preventScroll:true});});
$('#memos').addEventListener('click',event=>{const content=event.target.closest('.gallery-card .memo-content');if(!content||event.target.closest('button,a')||window.MemoInteractions?.isSelecting()||!getSelection()?.isCollapsed)return;window.MemoInteractions?.openDetail(content.closest('.gallery-card').dataset.id);});
$('#memos').addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key)||!event.target.matches('.gallery-card .memo-content')||window.MemoInteractions?.isSelecting())return;event.preventDefault();window.MemoInteractions?.openDetail(event.target.closest('.gallery-card').dataset.id);});
$('#memos').addEventListener('scroll',()=>{if(!composer.classList.contains('is-editor-expanded'))return;composer.classList.remove('is-editor-expanded');syncEditorExpand();},{passive:true});
$('#editorExpandBtn').addEventListener('mousedown',event=>event.preventDefault());$('#editorExpandBtn').onclick=()=>{if(desktop?.detachComposer){detachComposerDraft();return;}composer.classList.toggle('is-editor-expanded');syncEditorExpand();editor.focus();};
$('.brand').onclick=e=>{e.preventDefault();setView('all');};$('.workspace-brand').onclick=e=>{e.preventDefault();setView('all');};$('#workspaceSettings').onclick=settings;$('#workspaceOverview').onclick=()=>{if(innerWidth>1190){toggleOverview();return;}modal('记录概览','<div class="overview-copy">'+$('#insights').innerHTML.replace(/\sid="[^"]*"/g,'')+'</div>');};$('#collapseInsights').onclick=toggleOverview;$('#saveMemo').onclick=saveMemo;$('#search').oninput=()=>{queueSearchInput();if($('#search').value.trim())closeSearchMenu();else openSearchMenu();};$('#search').onfocus=()=>openSearchMenu();$('#search').onclick=()=>openSearchMenu();$('#clearSearch').onclick=clearSearch;$('#resumeWriting').onclick=()=>{searchComposeOpen=true;syncComposer();editor.focus();};$('#retryDraft').onclick=async()=>{queueDraft();await draftWrites;if(!draftFailed)toast('草稿已安全备份');};$('#tagSearch').oninput=renderSidebar;$('#sortButton').onclick=()=>{sortMode=sortMode==='created'?'updated':'created';render();};$('#calendarReset').onclick=()=>{dateFilter='';render();};$('#refresh').onclick=async()=>{await refreshState();toast('笔记已刷新，编辑草稿保留');};$('#settings').onclick=settings;$('#profile').onclick=settings;$('#toggleTagSearch').onclick=()=>{$('#tagSearch').hidden=!$('#tagSearch').hidden;if(!$('#tagSearch').hidden)$('#tagSearch').focus();else{$('#tagSearch').value='';renderSidebar();}};$('#toggleQuickFilters').onclick=()=>{const panel=$('#quickFilters');panel.hidden=!panel.hidden;$('#toggleQuickFilters').setAttribute('aria-expanded',String(!panel.hidden));$('#toggleQuickFilters').setAttribute('aria-label',panel.hidden?'展开笔记类型':'收起笔记类型');};$('#addTag').onclick=()=>tagDialog();$('#manageTags').onclick=()=>tagDialog(activeTag);$('#closeDialog').onclick=()=>{if(annotationOf&&!editing){cancelEditing();return;}$('#dialog').close();};$('#lightbox').addEventListener('keydown',event=>{if(event.key==='ArrowLeft'){event.preventDefault();stepLightbox(-1);}else if(event.key==='ArrowRight'){event.preventDefault();stepLightbox(1);}else if(event.key==='+'||event.key==='='){event.preventDefault();zoomLightbox(0.25);}else if(event.key==='-'){event.preventDefault();zoomLightbox(-0.25);}else if(event.key==='0'){event.preventDefault();setLightboxZoom(1,true);}});
$('#lightboxImage').addEventListener('wheel',event=>{event.preventDefault();const factor=Math.exp(-event.deltaY*(event.deltaMode===1?0.04:0.0015));setLightboxZoom(lightboxZoomTarget*factor);},{passive:false});
$('#lightboxImage').addEventListener('load',updateLightbox);
$('#lightboxImage').addEventListener('error',()=>{$('#lightboxImage').hidden=true;$('.lightbox-stage').setAttribute('aria-busy','false');$('#lightboxStatus').textContent='图片无法加载，请切换图片或关闭后重试。';for(const id of ['lightboxZoomIn','lightboxZoomOut','lightboxOriginal'])$('#'+id).disabled=true;});
$('#lightbox').addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});
$('#lightboxImage').addEventListener('dblclick',()=>{if(!$('#lightboxImage').naturalWidth)return;setLightboxZoom(lightboxZoom===1?1/lightboxFit():1,true);$('.lightbox-stage').scrollTo(0,0);});
$('#lightboxOriginal').onclick=()=>{setLightboxZoom(1/lightboxFit(),true);$('.lightbox-stage').scrollTo(0,0);};
const lightboxStage=$('.lightbox-stage');
const lightboxDialog=$('#lightbox'),lightboxBar=$('.lightbox-bar');
let lightboxControlsTimer;
function showLightboxControls(){clearTimeout(lightboxControlsTimer);lightboxDialog.classList.add('show-controls');}
function hideLightboxControls(){clearTimeout(lightboxControlsTimer);lightboxControlsTimer=setTimeout(()=>lightboxDialog.classList.remove('show-controls'),700);}
$('#lightboxImage').addEventListener('pointerenter',showLightboxControls);
$('#lightboxImage').addEventListener('pointerleave',hideLightboxControls);
lightboxBar.addEventListener('pointerenter',showLightboxControls);
lightboxBar.addEventListener('pointerleave',hideLightboxControls);
lightboxDialog.addEventListener('close',()=>{clearTimeout(lightboxControlsTimer);cancelAnimationFrame(lightboxZoomFrame);lightboxZoomFrame=0;lightboxDialog.classList.remove('show-controls');});
lightboxStage.addEventListener('pointerdown',event=>{if(event.target!==document.querySelector('#lightboxImage')||event.button!==0||!$('#lightboxImage').naturalWidth||lightboxStage.scrollWidth<=lightboxStage.clientWidth&&lightboxStage.scrollHeight<=lightboxStage.clientHeight)return;lightboxDrag={id:event.pointerId,x:event.clientX,y:event.clientY,left:lightboxStage.scrollLeft,top:lightboxStage.scrollTop};lightboxStage.setPointerCapture(event.pointerId);lightboxStage.classList.add('is-dragging');event.preventDefault();});
lightboxStage.addEventListener('pointermove',event=>{if(!lightboxDrag||event.pointerId!==lightboxDrag.id)return;lightboxStage.scrollLeft=lightboxDrag.left+lightboxDrag.x-event.clientX;lightboxStage.scrollTop=lightboxDrag.top+lightboxDrag.y-event.clientY;});
const endLightboxDrag=()=>{lightboxDrag=null;lightboxStage.classList.remove('is-dragging');};
lightboxStage.addEventListener('pointerup',endLightboxDrag);lightboxStage.addEventListener('pointercancel',endLightboxDrag);lightboxStage.addEventListener('lostpointercapture',endLightboxDrag);
$('#lightbox').addEventListener('close',()=>{endLightboxDrag();const origin=lightboxOrigin;lightboxOrigin=null;if(origin){$('#memos').scrollTop=origin.scroll;if(origin.focus?.isConnected)origin.focus.focus({preventScroll:true});}});
window.addEventListener('resize',()=>{if($('#lightbox').open)updateLightbox();});
$('#lightboxPrev').onclick=()=>stepLightbox(-1);$('#lightboxNext').onclick=()=>stepLightbox(1);$('#lightboxZoomIn').onclick=()=>zoomLightbox(0.25);$('#lightboxZoomOut').onclick=()=>zoomLightbox(-0.25);$('#lightboxReset').onclick=()=>setLightboxZoom(1,true);$('#lightboxDownload').onclick=downloadLightbox;
let filterSections={tags:true,content:true,source:true},filterTagMode='',filterTagQuery='',filterDraft={...searchFilters},filterSource=noteSource,filterPreset='',filterMore=false,filterTrigger=null,filterCalendarTarget='',filterCalendarMonth=new Date();
function mediaFilters(value){return String(value||'').split(',').filter(Boolean);}
function filterTagValues(value){return String(value||'').split('\n').filter(Boolean);}
function filterTagSummary(value){const tags=filterTagValues(value);return tags.length?'#'+tags[0]+(tags.length>1?' +'+(tags.length-1):''):'';}
function filterTagSuggestions(){const query=filterTagQuery.trim().replace(/^#/,'').toLocaleLowerCase();if(!query||!filterTagMode)return '';const selected=filterTagValues(filterDraft[filterTagMode]);return allTags().filter(tag=>!selected.includes(tag)&&tag.toLocaleLowerCase().includes(query)).slice(0,20).map(tag=>`<button type="button" class="filter-tag-option" data-filter-tag-option="${escape(tag)}">#${escape(tag)}</button>`).join('');}
function filterRange(kind){
  const today=new Date();today.setHours(0,0,0,0);
  const start=new Date(today),end=new Date(today);
  if(kind==='month')start.setDate(1);
  if(kind==='lastMonth'){start.setMonth(start.getMonth()-1,1);end.setDate(0);}
  if(kind==='week')start.setDate(start.getDate()-6);
  if(kind==='month30')start.setDate(start.getDate()-29);
  if(kind==='month90')start.setDate(start.getDate()-89);
  if(kind==='thisWeek'){const offset=(start.getDay()+6)%7;start.setDate(start.getDate()-offset);}
  if(kind==='lastWeek'){const offset=(end.getDay()+6)%7;end.setDate(end.getDate()-offset-1);start.setDate(start.getDate()-offset-7);}
  return {from:dayKey(start),to:dayKey(end)};
}
function hasFilterDraft(){return !!(filterDraft.from||filterDraft.to||filterDraft.include||filterDraft.exclude||filterDraft.noTags||filterDraft.media||filterSource!=='all'||filterPreset==='yearToday');}
function filterSection(title,key,body){
  const open=!!filterSections[key];
  return `<section class="filter-section"><button type="button" class="filter-label" data-filter-section="${key}" aria-expanded="${open}">${title}${icon('down')}</button>${open?body:''}</section>`;
}
function renderFilterPopover(){
  const pop=$('#filterPopover');if(!pop)return;
  const ranges=[['month','本月'],['lastMonth','上月'],['week','近 7 天'],['month30','近 30 天']];
  const moreRanges=[['thisWeek','本周'],['lastWeek','上周'],['month90','近 90 天'],['yearToday','那年今日']];
  const chip=([key,label])=>`<button type="button" class="filter-chip${filterPreset===key?' active':''}" data-filter-range="${key}">${label}</button>`;
  const timeChips=ranges.slice(0,3).map(chip).join(''),timeLast=chip(ranges[3]);
  const moreChips=filterMore?`<div class="filter-chips filter-more">${moreRanges.map(chip).join('')}</div>`:'',
   moreToggleRow=`<div class="filter-more-row"><button type="button" class="filter-more-toggle${filterMore?' open':''}" data-filter-more aria-expanded="${filterMore}">更多条件${icon('down')}</button></div>`;
  const dateButton=(key,label)=>{const value=filterPreset?'':filterDraft[key];return `<button type="button" class="filter-date-button${value?' has-value':''}" data-filter-date-open="${key}">${value||label}</button>`;};
  const selectedTags=filterTagMode?filterTagValues(filterDraft[filterTagMode]):[];
  const tagsBody=`<div class="filter-chips"><button type="button" class="filter-chip${(filterTagMode==='include'||filterDraft.include)?' active':''}" data-filter-tag-mode="include">包含</button><button type="button" class="filter-chip${(filterTagMode==='exclude'||filterDraft.exclude)?' active':''}" data-filter-tag-mode="exclude">不包含</button><button type="button" class="filter-chip${filterDraft.noTags?' active':''}" data-filter-no-tags>无标签</button></div>${filterTagMode?`<div class="filter-tag-field">${selectedTags.map(tag=>`<button type="button" class="filter-tag-selected" data-filter-tag-remove="${escape(tag)}" aria-label="移除标签 ${escape(tag)}">#${escape(tag)} ×</button>`).join('')}<input class="filter-tag-input" data-filter-tag-input="${filterTagMode}" value="${escape(filterTagQuery)}" placeholder="${selectedTags.length?'继续添加标签':'输入标签名搜索'}" autocomplete="off"></div><div class="filter-tag-options">${filterTagSuggestions()}</div>`:''}`;
  const contentBody=`<div class="filter-chips">${[['images','图片'],['links','链接'],['voice','语音']].map(([value,label])=>`<button type="button" class="filter-chip${mediaFilters(filterDraft.media).includes(value)?' active':''}" data-filter-media="${value}">${label}</button>`).join('')}</div>`;
  const sourceBody=`<div class="filter-chips">${[['direct','直接记录'],['annotation','批注'],['reflection','联想'],['import','导入']].map(([value,label])=>`<button type="button" class="filter-chip${filterSource===value?' active':''}" data-filter-source="${value}">${label}</button>`).join('')}</div>`;
  const actions=hasFilterDraft()?'<div class="filter-actions"><button type="button" class="filter-search" data-filter-search>搜索</button><button type="button" class="filter-reset" data-filter-reset>重置</button></div>':'';
  pop.innerHTML=`<section class="filter-section"><div class="filter-label">时间范围</div><div class="filter-time-grid">${timeChips}</div><div class="filter-time-bottom">${timeLast}<div class="filter-date-row">${dateButton('from','开始日期')}<span>-</span>${dateButton('to','结束日期')}</div></div>${moreToggleRow}${moreChips}</section>${filterSection('标签','tags',tagsBody)}${filterSection('包含内容','content',contentBody)}${filterSection('来源','source',sourceBody)}${actions}`;
}
function positionFilterPopover(){
  const pop=$('#filterPopover');if(!pop||pop.hidden)return;
  const anchors=[$('#queryFilterButton'),$('#searchFilter')],anchor=anchors.find(element=>element&&element.getClientRects().length)||$('#searchFilter'),button=anchor.getBoundingClientRect(),width=Math.min(320,innerWidth-24);
  pop.style.width=width+'px';pop.style.right=Math.max(12,innerWidth-button.right-4)+'px';pop.style.top=(button.bottom+8)+'px';
}
function positionFilterCalendar(){
  const cal=$('#filterCalendar');if(!cal||cal.hidden)return;
  const anchor=document.querySelector(`[data-filter-date-open="${filterCalendarTarget}"]`);if(!anchor)return;
  const rect=anchor.getBoundingClientRect(),width=300,height=330;
  cal.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+'px';
  cal.style.top=(rect.bottom+6+height>innerHeight?rect.top-height-6:rect.bottom+6)+'px';
}
function renderFilterCalendar(){
  const cal=$('#filterCalendar');if(!cal)return;
  const year=filterCalendarMonth.getFullYear(),month=filterCalendarMonth.getMonth(),first=new Date(year,month,1),offset=first.getDay(),days=new Date(year,month+1,0).getDate(),today=dayKey(new Date());
  const week=['日','一','二','三','四','五','六'];
  let cells='';
  for(let i=0;i<42;i++){const day=i-offset+1,date=new Date(year,month,day),key=dayKey(date),other=day<1||day>days,from=filterDraft.from,to=filterDraft.to;const selected=key===from||key===to;const range=from&&to&&key>=from&&key<=to;cells+=`<button type="button" class="filter-cal-day${other?' other':''}${selected?' selected':''}${range&&!selected?' in-range':''}${key===today?' today':''}" data-filter-day="${key}" ${other?'tabindex="-1"':''}>${date.getDate()}</button>`;}
  cal.innerHTML=`<div class="filter-cal-head"><button type="button" data-filter-cal-nav="-12" aria-label="上一年">«</button><button type="button" data-filter-cal-nav="-1" aria-label="上个月">‹</button><strong>${year}年 ${month+1}月</strong><button type="button" data-filter-cal-nav="1" aria-label="下个月">›</button><button type="button" data-filter-cal-nav="12" aria-label="下一年">»</button></div><div class="filter-cal-week">${week.map(day=>`<span>${day}</span>`).join('')}</div><div class="filter-cal-grid">${cells}</div>`;
  cal.hidden=false;positionFilterCalendar();
}
function closeFilterCalendar(){const cal=$('#filterCalendar');if(cal)cal.hidden=true;filterCalendarTarget='';}
function openFilterCalendar(target){
  filterCalendarTarget=target;const value=filterDraft[target];filterCalendarMonth=value?new Date(value+'T12:00:00'):new Date();if(!Number.isFinite(filterCalendarMonth.getTime()))filterCalendarMonth=new Date();renderFilterCalendar();
}
function openFilterPopover(trigger=null){
  const pop=$('#filterPopover');if(!pop)return;
  filterDraft={...searchFilters};filterSource=noteSource;filterTagQuery='';filterPreset=appliedFilterPreset;if(filterPreset){const range=filterRange(filterPreset);if(range.from!==filterDraft.from||range.to!==filterDraft.to)filterPreset='';}filterTagMode=filterDraft.include?'include':filterDraft.exclude?'exclude':'';closeFilterCalendar();filterTrigger=trigger instanceof HTMLElement?trigger:(document.activeElement instanceof HTMLElement?document.activeElement:null);pop.hidden=false;renderFilterPopover();positionFilterPopover();
}
function closeFilterPopover(){const pop=$('#filterPopover');if(pop)pop.hidden=true;closeFilterCalendar();}
function applyFilterPopover(){
  searchFilters={...filterDraft};noteSource=filterSource;appliedFilterPreset=filterPreset;anniversaryFilter=filterPreset==='yearToday';pageSize=50;
  try{render();}finally{closeFilterPopover();}
}
function resetFilterPopover(){
  filterDraft={starred:false,noTags:false,from:'',to:'',media:'',include:'',exclude:''};filterSource='all';filterTagMode='';filterTagQuery='';filterPreset='';appliedFilterPreset='';anniversaryFilter=false;searchFilters={...filterDraft};noteSource='all';pageSize=50;try{render();}finally{renderFilterPopover();positionFilterPopover();}
}
function setFilterRange(kind){if(kind==='yearToday'){filterPreset=filterPreset==='yearToday'?'':'yearToday';if(filterPreset){filterDraft.from='';filterDraft.to='';}renderFilterPopover();positionFilterPopover();return;}if(filterPreset===kind){filterPreset='';filterDraft.from='';filterDraft.to='';}else{const r=filterRange(kind);filterPreset=kind;filterDraft.from=r.from;filterDraft.to=r.to;}renderFilterPopover();positionFilterPopover();}
function chooseCalendarDay(key){
  filterPreset='';
  if(filterCalendarTarget==='from'){filterDraft.from=key;if(filterDraft.to&&filterDraft.to<key)filterDraft.to=key;}
  else{filterDraft.to=key;if(filterDraft.from&&filterDraft.from>key)filterDraft.from=key;}
  closeFilterCalendar();renderFilterPopover();positionFilterPopover();
}
$('#filterPopover').addEventListener('click',event=>{
  const section=event.target.closest('[data-filter-section]');if(section){const key=section.dataset.filterSection;filterSections[key]=!filterSections[key];renderFilterPopover();positionFilterPopover();return;}
  const range=event.target.closest('[data-filter-range]');if(range){setFilterRange(range.dataset.filterRange);return;}
  if(event.target.closest('[data-filter-more]')){filterMore=!filterMore;renderFilterPopover();positionFilterPopover();return;}
  const mode=event.target.closest('[data-filter-tag-mode]');if(mode){const key=mode.dataset.filterTagMode;if(filterTagMode===key){filterDraft[key]='';filterTagMode='';}else{filterTagMode=key;filterDraft.noTags=false;}filterTagQuery='';renderFilterPopover();positionFilterPopover();$('#filterPopover [data-filter-tag-input]')?.focus();return;}
  const tagOption=event.target.closest('[data-filter-tag-option]');if(tagOption&&filterTagMode){const selected=filterTagValues(filterDraft[filterTagMode]);filterDraft[filterTagMode]=[...new Set([...selected,tagOption.dataset.filterTagOption])].join('\n');filterTagQuery='';renderFilterPopover();positionFilterPopover();$('#filterPopover [data-filter-tag-input]')?.focus();return;}
  const tagRemove=event.target.closest('[data-filter-tag-remove]');if(tagRemove&&filterTagMode){filterDraft[filterTagMode]=filterTagValues(filterDraft[filterTagMode]).filter(tag=>tag!==tagRemove.dataset.filterTagRemove).join('\n');renderFilterPopover();positionFilterPopover();$('#filterPopover [data-filter-tag-input]')?.focus();return;}
  const noTags=event.target.closest('[data-filter-no-tags]');if(noTags){filterDraft.noTags=!filterDraft.noTags;if(filterDraft.noTags){filterDraft.include='';filterDraft.exclude='';filterTagMode='';}renderFilterPopover();positionFilterPopover();return;}
  const media=event.target.closest('[data-filter-media]');if(media){const selected=mediaFilters(filterDraft.media),value=media.dataset.filterMedia;filterDraft.media=(selected.includes(value)?selected.filter(item=>item!==value):[...selected,value]).join(',');renderFilterPopover();positionFilterPopover();return;}
  const source=event.target.closest('[data-filter-source]');if(source){filterSource=filterSource===source.dataset.filterSource?'all':source.dataset.filterSource;renderFilterPopover();positionFilterPopover();return;}
  const date=event.target.closest('[data-filter-date-open]');if(date){if(filterCalendarTarget===date.dataset.filterDateOpen&&!$('#filterCalendar').hidden)closeFilterCalendar();else openFilterCalendar(date.dataset.filterDateOpen);return;}
  if(event.target.closest('[data-filter-search]')){applyFilterPopover();return;}
  if(event.target.closest('[data-filter-reset]')){resetFilterPopover();return;}
});
$('#filterPopover').addEventListener('input',event=>{
  const input=event.target.closest('[data-filter-tag-input]');if(!input)return;
  filterTagQuery=input.value;const options=$('#filterPopover .filter-tag-options');if(options)options.innerHTML=filterTagSuggestions();positionFilterPopover();
});
$('#filterPopover').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!$('#filterCalendar').hidden){closeFilterCalendar();return;}closeFilterPopover();const back=filterTrigger&&filterTrigger.getClientRects().length?filterTrigger:$('#search');back?.focus({preventScroll:true});return;}if(event.key==='Enter'&&event.target.matches('[data-filter-tag-input]')){const first=$('#filterPopover [data-filter-tag-option]');if(first){event.preventDefault();first.click();}}});
$('#filterCalendar').addEventListener('keydown',event=>{if(event.key!=='Escape')return;event.preventDefault();event.stopPropagation();closeFilterCalendar();});
$('#filterCalendar').addEventListener('click',event=>{
  const nav=event.target.closest('[data-filter-cal-nav]');if(nav){filterCalendarMonth.setMonth(filterCalendarMonth.getMonth()+Number(nav.dataset.filterCalNav));renderFilterCalendar();return;}
  const day=event.target.closest('[data-filter-day]');if(day)chooseCalendarDay(day.dataset.filterDay);
});
document.addEventListener('pointerdown',event=>{
  const pop=$('#filterPopover'),cal=$('#filterCalendar');if(!pop)return;
  if(pop.hidden&&(!cal||cal.hidden))return;
  if(pop.contains(event.target)||event.target.closest('#searchFilter')||cal?.contains(event.target))return;
  closeFilterPopover();
},true);
document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;if(!$('#filterCalendar').hidden){event.preventDefault();closeFilterCalendar();}else if(!$('#filterPopover').hidden){event.preventDefault();closeFilterPopover();}},true);
document.addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key)||!event.target.matches?.('[data-remove-search-filter]'))return;event.preventDefault();removeSearchFilter(event.target.dataset.removeSearchFilter);});
window.addEventListener('resize',()=>{positionFilterPopover();positionFilterCalendar();});


$('#lightbox').addEventListener('click',event=>{const stage=event.target.closest?.('.lightbox-stage');if(event.target===$('#lightbox')||(stage&&event.target===stage))$('#lightbox').close();});$('#searchFilter').addEventListener('mousedown',event=>event.preventDefault());$('#searchFilter').onclick=()=>{closeSearchMenu();if($('#filterPopover').hidden)openFilterPopover($('#searchFilter'));else closeFilterPopover();};$('#searchMenu').addEventListener('click',e=>{const quick=e.target.closest('[data-search-quick]'),recent=e.target.closest('[data-search-history]');if(quick){applySearchQuick(quick.dataset.searchQuick);return;}if(recent){$('#search').value=recent.dataset.searchHistory;clearTimeout(searchTimer);applySearchInput();recordSearchHistory();$('#search').focus();closeSearchMenu();return;}if(e.target.closest('#clearSearchHistory')){searchHistory=[];saveSearchHistory();$('#search').focus();renderSearchMenu();}});
$('#searchMenu').addEventListener('pointerdown',e=>{if(e.target.closest('[data-search-quick],[data-search-history],#clearSearchHistory'))e.preventDefault();});
window.addEventListener('resize',()=>{if(!$('#searchMenu').hidden)positionSearchMenu();});
const searchInput=$('#search'),searchMenu=$('#searchMenu');
let searchMode='memo';
const searchModes=document.createElement('div');searchModes.className='search-modes';searchModes.setAttribute('role','tablist');searchModes.setAttribute('aria-label','搜索方式');
searchModes.innerHTML='<button type="button" id="submitSearch" class="active" role="tab" aria-selected="true" aria-label="搜索">搜索</button><button type="button" id="aiSearch" role="tab" aria-selected="false" aria-disabled="true" aria-label="AI 搜索暂未接入" title="AI 搜索暂未接入">AI 搜索</button>';
const searchTabHint=document.createElement('span');searchTabHint.className='search-tab-hint';searchTabHint.textContent='AI 搜索暂未接入';
$('.search-wrap').insertBefore(searchModes,$('#searchFilter'));
$('.search-wrap').insertBefore(searchTabHint,searchModes);
searchModes.addEventListener('mousedown',event=>{if(event.target.closest('button'))event.preventDefault();});
const setSearchMode=(mode,announce=false)=>{searchMode=mode==='ai'?'ai':'memo';$('#submitSearch').classList.toggle('active',searchMode==='memo');$('#submitSearch').setAttribute('aria-selected',String(searchMode==='memo'));$('#aiSearch').classList.toggle('active',searchMode==='ai');$('#aiSearch').setAttribute('aria-selected',String(searchMode==='ai'));if(announce&&searchMode==='ai')toast('AI 搜索需要联网服务，当前本地版本尚未接入');};
$('#submitSearch').onclick=()=>{setSearchMode('memo');searchInput.focus();};
$('#aiSearch').onclick=()=>{toast('AI 搜索暂未接入，当前使用普通搜索');searchInput.focus();};
document.body.appendChild(searchMenu);
searchMenu.setAttribute('role','menu');searchMenu.setAttribute('aria-label','搜索建议');searchInput.setAttribute('aria-controls','searchMenu');searchInput.setAttribute('aria-haspopup','menu');searchInput.setAttribute('aria-expanded','false');
searchInput.oninput=e=>{if(searchComposing||e.isComposing)return;$('.search-wrap').classList.toggle('has-value',!!searchInput.value);queueSearchInput();if(searchInput.value.trim())closeSearchMenu();else openSearchMenu();};
searchInput.addEventListener('compositionstart',()=>{searchComposing=true;clearTimeout(searchTimer);clearTimeout(searchHistoryTimer);searchTimer=null;});
searchInput.addEventListener('compositionend',()=>{searchComposing=false;queueSearchInput();if(searchInput.value.trim())closeSearchMenu();else openSearchMenu();});
searchInput.addEventListener('focus',()=>{searchInput.dataset.idlePlaceholder=searchInput.placeholder||'搜索';searchInput.placeholder='';});
searchInput.addEventListener('blur',()=>{if(!searchInput.value)searchInput.placeholder='搜索';});
searchInput.onkeydown=e=>{if(searchComposing||e.isComposing||e.keyCode===229)return;if(e.key==='ArrowDown'){e.preventDefault();openSearchMenu();searchMenu.querySelector('[data-search-quick],[data-search-history]')?.focus();}else if(e.key==='Escape'&&!searchMenu.hidden){e.preventDefault();closeSearchMenu();}else if(e.key==='Enter'){e.preventDefault();if(searchMode==='ai'){toast('AI 搜索需要联网服务，当前本地版本尚未接入');return;}clearTimeout(searchTimer);applySearchInput();recordSearchHistory();closeSearchMenu();}};
searchMenu.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;const items=[...searchMenu.querySelectorAll('[data-search-quick],[data-search-history]')],index=items.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();if(e.key==='ArrowUp'&&index===0){searchInput.focus();return;}items[e.key==='Home'?0:e.key==='End'?items.length-1:(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();searchInput.focus();closeSearchMenu();}};
searchInput.addEventListener('blur',()=>setTimeout(()=>{if(!searchMenu.contains(document.activeElement)&&document.activeElement!==searchInput)closeSearchMenu();},0));
$('.search-wrap').addEventListener('transitionend',e=>{if(e.propertyName==='width'&&!searchMenu.hidden)positionSearchMenu();});

$('#dialog').addEventListener('cancel',event=>{event.preventDefault();requestDialogClose();});
$('#retrySaveMemo').onclick=()=>editing&&lastPersistConflict?showConflict():saveMemo();
$('#closeDialog').onclick=requestDialogClose;
let dialogBackdropDown=false;
const outsideDialog=event=>{const r=$('#dialog').getBoundingClientRect();return event.target===$('#dialog')&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom);};
$('#dialog').addEventListener('pointerdown',event=>{dialogBackdropDown=outsideDialog(event);});
$('#dialog').addEventListener('pointerup',event=>{const dismiss=dialogBackdropDown&&outsideDialog(event);dialogBackdropDown=false;if(dismiss)requestDialogClose();});
$('#dialog').addEventListener('pointercancel',()=>{dialogBackdropDown=false;});
$('#dialog').addEventListener('close',()=>{if($('#dialog').open)return;if($('#dialogBody .settings-layout')){if(settingsPending)settingsWriteQueue.finally(()=>{if(!$('#dialog').open)applyTheme();});else applyTheme();}clearDialogDismiss();const origin=dialogOrigin;dialogOrigin=null;dialogBaseline.clear();if(origin&&origin.context===dialogContext()){$('#memos').scrollTop=origin.scroll;const target=origin.focus?.isConnected&&!origin.focus.disabled&&!origin.focus.closest('[inert]')&&origin.focus.getClientRects().length?origin.focus:[$('#mobileMenu'),$('#sortButton')].find(el=>el.getClientRects().length&&!el.closest('[inert]'));target?.focus({preventScroll:true});}});
 $('#cancelEdit').onclick=cancelEditing;$('#mobileMenu').onclick=()=>{if(innerWidth<=780){document.body.classList.remove('sidebar-collapsed');openSidebar();}else{document.body.classList.remove('sidebar-collapsed');syncSidebar();$('#sidebarLayout').focus();}};$('#mobileOverlay').onclick=closeSidebar;
function highlightTerms(text,query){const terms=orderedSearchTerms(query);if(!terms.length)return escape(text);const pattern=new RegExp(terms.map(searchEscape).join('|'),'giu');let html='',cursor=0;for(const match of String(text).matchAll(pattern)){html+=escape(String(text).slice(cursor,match.index))+'<mark>'+escape(match[0])+'</mark>';cursor=match.index+match[0].length;}return html+escape(String(text).slice(cursor));}
function hideSuggestions(dismiss=false){if(dismiss)dismissedSuggestion=suggestionSignature;const menu=$('#tagSuggestions');menu.hidden=true;menu.classList.remove('tag-suggestions--animate');editor.setAttribute('aria-expanded','false');editor.removeAttribute('aria-activedescendant');suggestionIndex=-1;richEditor.setTagHint(null);positionInlineSuggestions();}
function suggestTags(){
 if(suppressInitialTagSuggestions){hideSuggestions();return;}
 const request=richEditor.queryAtCursor();if(!request){dismissedSuggestion='';hideSuggestions();return;}if(richEditor.isComposing()||document.activeElement!==editor){hideSuggestions();return;}
 const signature=request.kind+':'+request.from+':'+request.query;if(signature===dismissedSuggestion){hideSuggestions();return;}dismissedSuggestion='';
 let choices=[];
 if(request.kind==='tag'){
   const needle=request.query.toLowerCase();const tags=needle?MemoCore.matchTagSuggestions(allTags(),request.query):MemoCore.recentTagSuggestions(state.memos);
   choices=tags.map(tag=>({label:tag,tag}));const proposed=MemoCore.normalizeTag(request.query);if(proposed&&MemoCore.validTag(proposed)&&!tags.some(tag=>tag.toLowerCase()===proposed.toLowerCase()))choices.push({label:proposed,tag:proposed,isNew:true});
 }else {const candidates=active().filter(m=>m.id!==editing).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)),matches=request.query.trim()?candidates.filter(m=>m.content&&MemoCore.matches(m.content,request.query)):candidates.slice(0,10).filter(m=>m.content);choices=matches.map(m=>({label:MemoMarkup.referenceSnippet(m.content,request.query),date:stamp(m.created),memo:m}));}
 richEditor.setTagHint(request);const suggestions=$('#tagSuggestions'),wasHidden=suggestions.hidden;suggestions.hidden=!choices.length;suggestions.replaceChildren();suggestions.dataset.kind=request.kind;if(choices.length&&wasHidden){suggestions.classList.remove('tag-suggestions--animate');void suggestions.offsetWidth;suggestions.classList.add('tag-suggestions--animate');}else if(!choices.length)suggestions.classList.remove('tag-suggestions--animate');
 if(choices.length)$('#selectionToolbar').hidden=true;
 if(signature!==suggestionSignature||suggestionIndex<0||suggestionIndex>=choices.length){suggestionIndex=choices.length?0:-1;suggestionSignature=signature;}$('#tagSuggestions').setAttribute('role','listbox');$('#tagSuggestions').setAttribute('aria-label',request.kind==='tag'?'标签建议':'引用建议');editor.setAttribute('aria-controls','tagSuggestions');editor.setAttribute('aria-autocomplete','list');editor.setAttribute('aria-expanded',String(choices.length>0));if(suggestionIndex>=0)editor.setAttribute('aria-activedescendant','suggestion-'+suggestionIndex);else editor.removeAttribute('aria-activedescendant');
 for(const [index,choice]of choices.entries()){const b=document.createElement('button');b.type='button';b.id='suggestion-'+index;b.tabIndex=-1;b.setAttribute('role','option');b.setAttribute('aria-selected',String(index===suggestionIndex));b.classList.toggle('selected',index===suggestionIndex);if(choice.memo){b.classList.add('suggestion-memo');const date=document.createElement('span');date.className='suggestion-date';date.textContent=choice.date;const text=document.createElement('span');text.className='suggestion-title';text.innerHTML=highlightTerms(choice.label,request.query);b.append(date,text);}else{const name=document.createElement('span');name.innerHTML=MemoMarkup.tagLabel(choice.tag,request.query);b.append(name);if(choice.isNew){const badge=document.createElement('span');badge.className='tag-new';badge.textContent='新建';b.append(badge);}}b.onmousedown=e=>e.preventDefault();b.onclick=()=>{if(choice.memo)linkMemo(choice.memo.id,request);else{richEditor.insertText('#'+choice.tag+' ',request);try{let recent=JSON.parse(localStorage.getItem('memo-flow-recent-tags')||'[]');localStorage.setItem('memo-flow-recent-tags',JSON.stringify([choice.tag,...(Array.isArray(recent)?recent:[]).filter(t=>t!==choice.tag)].slice(0,30)));}catch{}}hideSuggestions();};b.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();hideSuggestions(true);editor.focus();}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const buttons=[...$('#tagSuggestions').children],i=buttons.indexOf(b);buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();}};$('#tagSuggestions').append(b);}positionInlineSuggestions();
 for(const [index,button]of [...$('#tagSuggestions').children].entries())button.title=choices[index].memo?.content||choices[index].label;
 if(choices.length&&suggestionIndex===0)suggestions.scrollTop=0;
}
editor.addEventListener('keydown',event=>{
 if(event.isComposing||event.keyCode===229||event.key!=='Enter'||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 const request=richEditor.queryAtCursor();if(!request?.query||!$('#tagSuggestions').hidden)return;
 if(dismissedSuggestion===request.kind+':'+request.from+':'+request.query)return;
 event.preventDefault();event.stopImmediatePropagation();richEditor.insertText(' ');
},true);
$('#insertTag').innerHTML=icon('hash');$('#insertTag').onclick=()=>{insert('','#');suggestTags();};$('#linkMemo').onclick=()=>{if(busy)return;richEditor.insertText('@');suggestTags();};
const formatToggle=$('#formatToggle');if(formatToggle)formatToggle.textContent='Aa';
const toolbar=$('.format-tools');if(toolbar){const buttons=new Map([...toolbar.querySelectorAll(':scope>button')].map(b=>[b.id||b.dataset.format,b]));for(const key of ['insertTag','addImage','formatToggle','list','number','quote','linkMemo']){const button=buttons.get(key);if(button)toolbar.append(button);}}
const formatIconMap={bold:'bold',underline:'underline',highlight:'highlight'};document.querySelectorAll('#formatPopover [data-format],#selectionToolbar [data-format]').forEach(button=>{const name=formatIconMap[button.dataset.format];if(name)button.innerHTML=icon(name);});document.querySelectorAll('.format-tools button,#formatPopover button,#selectionToolbar button').forEach(b=>b.onmousedown=e=>e.preventDefault());
$('.format-tools').setAttribute('role','toolbar');$('.format-tools').setAttribute('aria-label','笔记编辑工具');
const formatHints={bold:['加粗','Ctrl + B'],underline:['下划线','Ctrl + U'],highlight:['高亮','Ctrl + Shift + H'],list:['无序列表','Ctrl + Shift + 8'],number:['有序列表','Ctrl + Shift + 7']};
document.querySelectorAll('[data-format]').forEach(button=>{const hint=formatHints[button.dataset.format];if(!hint)return;button.title=hint[0]+'（'+hint[1]+'）';button.setAttribute('aria-keyshortcuts',hint[1].replaceAll(' + ','+').replace('Ctrl','Control'));});

function readImageData(file,onProgress){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||Error('附件读取失败'));reader.onabort=()=>reject(Error('附件读取已取消'));reader.onprogress=e=>{if(e.lengthComputable)onProgress?.(Math.round(e.loaded/e.total*100));};reader.readAsDataURL(file);});}
function audioDataURL(blob,onProgress){return readImageData(blob,onProgress).then(String);}
function audioMime(value){const type=String(value||'').split(';')[0].toLowerCase();if(type==='audio/x-m4a')return 'audio/mp4';if(/^audio\/(webm|ogg|mp4|mpeg|wav)$/.test(type))return type;const ext=String(value||'').toLowerCase();if(/\.m4a$/.test(ext))return 'audio/mp4';if(/\.mp3$/.test(ext))return 'audio/mpeg';if(/\.wav$/.test(ext))return 'audio/wav';if(/\.ogg$/.test(ext))return 'audio/ogg';if(/\.webm$/.test(ext))return 'audio/webm';return '';}
async function audioDialog(){
 if(busy)return;
 modal('添加语音',`<p class="dialog-hint">录音或选择音频文件，保存后会作为这条笔记的语音附件。</p><div class="audio-recorder"><button id="startAudio" class="primary-button" type="button">开始录音</button><button id="stopAudio" type="button" disabled>停止录音</button><span id="audioStatus" role="status"></span></div><label class="audio-file-label" for="audioFile">或选择音频文件</label><input id="audioFile" type="file" accept="audio/*"><audio id="audioPreview" controls hidden></audio><div class="dialog-actions"><button id="cancelAudio">取消</button><button id="useAudio" class="primary-button" hidden>使用这段语音</button></div>`);
 let audioRecorder=null,audioStream=null,pending='',timer=null,started=0,closed=false,readVersion=0;
 const status=$('#audioStatus'),preview=$('#audioPreview'),use=$('#useAudio'),start=$('#startAudio'),stop=$('#stopAudio');
 const isCurrent=()=>!closed&&status.isConnected&&$('#dialog').open;
 const cleanup=()=>{clearInterval(timer);timer=null;try{if(audioRecorder&&audioRecorder.state!=='inactive')audioRecorder.stop();}catch{}audioRecorder=null;try{audioStream?.getTracks().forEach(track=>track.stop());}catch{}audioStream=null;};
 const setPending=url=>{if(!isCurrent())return;if(!/^data:audio\/(?:webm|ogg|mp4|mpeg|wav);base64,[a-zA-Z0-9+/=]+$/.test(url)){status.textContent='音频格式不支持，请换一个文件。';return;}pending=url;preview.src=url;preview.hidden=false;use.hidden=false;status.textContent='已准备好，可以使用这段语音。';};
 $('#audioFile').onchange=async event=>{const file=event.target.files?.[0];event.target.value='';if(!file)return;if(file.size>12*1024*1024){status.textContent='音频请不超过 12 MB，已有语音保留。';return;}const mime=audioMime(file.type)||audioMime(file.name);if(!mime){status.textContent='请选择 WebM、MP3、M4A、WAV 或 OGG 音频。';return;}const version=++readVersion;use.disabled=true;start.disabled=true;status.textContent='音频读取中…';try{const raw=await audioDataURL(file,percent=>{if(isCurrent()&&version===readVersion)status.textContent='音频读取中… '+percent+'%';});if(isCurrent()&&version===readVersion)setPending(raw.replace(/^data:[^;]*/i,'data:'+mime));}catch(error){if(isCurrent()&&version===readVersion)status.textContent='音频读取失败，已有语音保留。';}finally{if(isCurrent()&&version===readVersion){use.disabled=false;start.disabled=false;}}};
 use.onclick=()=>{if(!pending||!isCurrent()||use.disabled)return;draftAudio=pending;renderAttachments();$('#dialog').close();editor.focus();};
 $('#cancelAudio').onclick=()=>$('#dialog').close();
 start.onclick=async()=>{
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){status.textContent='当前环境不支持录音，请选择音频文件。';return;}
  try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(!isCurrent()){stream.getTracks().forEach(track=>track.stop());return;}audioStream=stream;const mime=MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm':MediaRecorder.isTypeSupported('audio/mp4')?'audio/mp4':'audio/webm';audioRecorder=new MediaRecorder(audioStream,{mimeType:mime});const chunks=[];audioRecorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};audioRecorder.onstop=async()=>{clearInterval(timer);timer=null;started=0;audioStream?.getTracks().forEach(track=>track.stop());audioStream=null;start.disabled=false;stop.disabled=true;const actual=audioRecorder?.mimeType?.split(';')[0]||mime;audioRecorder=null;const blob=new Blob(chunks,{type:actual});if(blob.size>12*1024*1024){status.textContent='录音超过 12 MB，请缩短录音。';return;}try{setPending(await audioDataURL(blob));}catch(error){status.textContent=error.message;}};audioRecorder.start();started=Date.now();start.disabled=true;stop.disabled=false;status.textContent='正在录音… 0 秒';timer=setInterval(()=>{status.textContent='正在录音… '+Math.floor((Date.now()-started)/1000)+' 秒';},500);}catch(error){cleanup();start.disabled=false;stop.disabled=true;status.textContent='无法开始录音：'+error.message;}
 };
 stop.onclick=()=>{try{audioRecorder?.stop();}catch(error){status.textContent=error.message;}};
 const onClose=()=>{if(status.isConnected&&$('#dialog').open)return;closed=true;readVersion++;cleanup();$('#dialog').removeEventListener('close',onClose);};$('#dialog').addEventListener('close',onClose);
}
async function addImages(files){
 if(busy||uploads){toast('附件正在读取，请稍候');return;}
 if(files.reduce((total,file)=>total+file.size,0)>32*1024*1024){toast('单次图片总大小请不超过 32 MB，已有草稿保留');return;}
 const revision=attachmentRevision;let failed=0,added=0;uploads++;composer.setAttribute('aria-busy','true');
 try{for(const [index,file]of files.entries()){
  if(revision!==attachmentRevision)break;
  imageReadProgress='图片 '+(index+1)+'/'+files.length;updateEditor();
  if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)){failed++;continue;}
  if(file.size>8*1024*1024){failed++;continue;}
  try{const data=await readImageData(file,percent=>{if(revision!==attachmentRevision)return;imageReadProgress='图片 '+(index+1)+'/'+files.length+' · '+percent+'%';$('#charCount').textContent=imageReadProgress;});if(revision!==attachmentRevision)break;draftImages.push(data);richEditor.insertImage(draftImages.length-1);added++;renderAttachments();}catch{failed++;}
 }}finally{uploads--;imageReadProgress='';composer.setAttribute('aria-busy','false');renderAttachments();}
 if(revision!==attachmentRevision)toast('已停止向原草稿添加图片');else if(failed)toast('已添加 '+added+' 张，'+failed+' 张未添加；仅支持 PNG、JPEG、WebP、GIF，单张不超过 8 MB。已有草稿保留');
}
$('#addAudio').onclick=audioDialog;$('#addImage').onclick=()=>$('#imageInput').click();$('#imageInput').onchange=async e=>{await addImages([...e.target.files]);e.target.value='';};
// Clipboard parsing and format-preserving paste are owned by the structured editor.
editor.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault();});editor.addEventListener('drop',e=>{if(e.dataTransfer?.files.length){e.preventDefault();addImages([...e.dataTransfer.files]);}});
function parseBackupDate(value){const text=String(value||'').trim().replace(/[年]/g,'-').replace(/[月]/g,'-').replace(/日/g,'').replace(/\//g,'-');const time=Date.parse(text);return Number.isFinite(time)?new Date(time).toISOString():new Date().toISOString();}
function backupAsset(assets,src){const raw=String(src||'').trim();if(!raw||/^https?:/i.test(raw)||raw.startsWith('blob:'))return '';if(raw.startsWith('data:image/'))return /^data:image\/(?:jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(raw)?raw:'';const key=raw.replace(/^\.\//,'').replace(/\\/g,'/');const asset=assets?.[key]||assets?.[key.split('/').pop()]||'';return /^data:image\/(?:jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(asset)?asset:'';}
function backupVideo(assets,src){const raw=String(src||'').trim();if(!raw||/^https?:/i.test(raw)||raw.startsWith('blob:'))return '';if(raw.startsWith('data:video/'))return /^data:video\/(?:mp4|webm|quicktime);base64,[a-zA-Z0-9+/=]+$/.test(raw)?raw:'';const key=raw.replace(/^\.\//,'').replace(/\\/g,'/');const asset=assets?.[key]||assets?.[key.split('/').pop()]||'';return /^data:video\/(?:mp4|webm|quicktime);base64,[a-zA-Z0-9+/=]+$/.test(asset)?asset:'';}
function backupAudio(assets,src){const raw=String(src||'').trim();if(!raw||/^https?:/i.test(raw)||raw.startsWith('blob:'))return '';if(raw.startsWith('data:audio/'))return /^data:audio\/(?:webm|ogg|mp4|mpeg|wav);base64,[a-zA-Z0-9+/=]+$/.test(raw)?raw:'';const key=raw.replace(/^\.\//,'').replace(/\\/g,'/');const asset=assets?.[key]||assets?.[key.split('/').pop()]||'';return /^data:audio\/(?:webm|ogg|mp4|mpeg|wav);base64,[a-zA-Z0-9+/=]+$/.test(asset)?asset:'';}
function backupText(element){if(!element)return '';const clone=element.cloneNode(true);clone.querySelectorAll('br').forEach(node=>node.replaceWith('\n'));clone.querySelectorAll('p,div,li,blockquote').forEach(node=>node.append('\n'));return clone.textContent.replace(/\n{3,}/g,'\n\n').trim();}
function backupImportSlug(value){const text=String(value||'').trim();return /^[a-zA-Z0-9_-]{1,100}$/.test(text)?text:'';}
const backupEscape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function parseBackupHtml(html,assets,report){
 const documentHtml=new DOMParser().parseFromString(String(html||''),'text/html');
 const nodes=[...documentHtml.querySelectorAll('.memo')];
 if(!nodes.length)nodes.push(...documentHtml.querySelectorAll('[class*="memo"]'));
 return nodes.map(node=>{
  const time=backupText(node.querySelector('.time'))||node.querySelector('time')?.getAttribute('datetime')||'';
  const contentNode=node.querySelector('.content')||node.querySelector('.memo-content');
  const ownTimeLink=node.querySelector('a.time[href],.time a[href]')?.getAttribute('href')||'';
  let timeSlug='';try{const u=new URL(ownTimeLink,'https://import.invalid/');if(u.pathname==='/mine/'&&u.searchParams.getAll('memo_id').length===1)timeSlug=backupImportSlug(u.searchParams.get('memo_id'));}catch{}
  const sourceSlug=backupImportSlug(node.getAttribute('data-memo-slug')||node.getAttribute('data-slug')||node.getAttribute('data-memo-id'))||timeSlug;
  const html=contentNode?cleanHTML(contentNode.innerHTML):'',safeContent=document.createElement('div');safeContent.innerHTML=html;const content=backupText(safeContent);
  const images=[],missing=[];let audio='',video='';const collect=(kind,src)=>{const raw=String(src||'').trim();if(!raw)return;const url=kind==='image'?backupAsset(assets,raw):kind==='audio'?backupAudio(assets,raw):backupVideo(assets,raw);if(url){if(kind==='image')images.push(url);else if(kind==='audio')audio=url;else video=url;return;}if(!/^(?:https?:|blob:|data:)/i.test(raw))missing.push({kind,src:raw});};for(const el of node.querySelectorAll('.files img,.content img'))collect('image',el.getAttribute('src')||el.getAttribute('data-src'));for(const el of node.querySelectorAll('.files source,.content source')){const parent=(el.parentElement?.tagName||'').toLowerCase();if(parent==='audio'||parent==='video')collect(parent,el.getAttribute('src'));else collect('image',el.getAttribute('src'));}collect('audio',node.querySelector('.files audio,.content audio')?.getAttribute('src'));collect('video',node.querySelector('.files video,.content video')?.getAttribute('src'));if(missing.length&&report){report.notes+=1;for(const entry of missing)report.missing.push(entry);}return {content,html,created:parseBackupDate(time),images,audio,video,missing,sourceSlug};
 }).filter(item=>item.content||item.images.length||item.audio||item.video);
}
function parseCsv(text){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=ch;}else if(ch==='"')quoted=true;else if(ch===','){row.push(cell);cell='';}else if(ch==='\n'){row.push(cell);rows.push(row);row=[];cell='';}else if(ch!=='\r')cell+=ch;}
 if(cell||row.length){row.push(cell);rows.push(row);}
 if(!rows.length)return [];
 const header=rows.shift().map(value=>value.replace(/^\uFEFF/,'').trim().toLowerCase());
 return rows.filter(values=>values.some(Boolean)).map(values=>Object.fromEntries(header.map((key,index)=>[key,values[index]??''])));
}
function parseBackupCsv(text,assets,report){
 const rows=parseCsv(text);
 return rows.map(row=>{const content=String(row.content??row.text??row.note??'').trim();const images=[],missing=[];let audio='',video='';const pick=(kind,src)=>{const raw=String(src||'').trim();if(!raw)return;const url=kind==='image'?backupAsset(assets,raw):kind==='audio'?backupAudio(assets,raw):backupVideo(assets,raw);if(url){if(kind==='image')images.push(url);else if(kind==='audio')audio=url;else video=url;return;}if(!/^(?:https?:|blob:|data:)/i.test(raw))missing.push({kind,src:raw});};for(const src of String(row.images??row.image??'').split(/[,\n|;]+/))pick('image',src);pick('audio',row.audio??row.voice??'');pick('video',row.video??'');if(missing.length&&report){report.notes+=1;report.missing.push(...missing);}return {content,created:parseBackupDate(row.created_at??row.created??row.time),images,audio,video,missing,sourceSlug:backupImportSlug(row.slug??row.memo_id)};}).filter(item=>item.content||item.images.length||item.audio||item.video);
}
async function importBackupData(folder=false){
 if(!desktop?.importBackup)return void toast('备份导入仅在桌面版可用');
 try{
  const data=await desktop.importBackup({folder});if(!data)return;
  const attachReport={missing:[],notes:0};
  const parsed=data.html?parseBackupHtml(data.html,data.assets,attachReport):parseBackupCsv(data.csv,data.assets,attachReport);
  if(!parsed.length)throw Error('没有解析到可导入的笔记');
  const existingContent=new Map();for(const m of state.memos.filter(m=>!m.deleted&&!m.images?.length&&!m.audio&&!m.video)){const key=m.content.replace(/\s+/g,' ').trim();if(key&&!existingContent.has(key))existingContent.set(key,m);}
  const seen=new Set(),allMemos=[],newMemos=[],formatUpgrades=[],upgradeTargets=new Set();let duplicates=0,missingMedia=0;
  for(const item of parsed){
   const content=String(item.content||'').trim();const key=!item.images.length&&!item.audio&&!item.video?content.replace(/\s+/g,' ').trim():'';
   if(!content&&!item.images.length&&!item.audio&&!item.video){missingMedia++;continue;}
   const existing=key?existingContent.get(key):null,duplicate=!!key&&(!!existing||seen.has(key));if(key)seen.add(key);
   const sourceHTML=cleanHTML(item.html||''),structuredHTML=/<(?:u|mark|strong|b|em|i|ul|ol|li|blockquote|h[1-6]|pre|code|hr)\b/i.test(sourceHTML);
   if(existing&&!existing.html&&structuredHTML&&!upgradeTargets.has(existing.id)){formatUpgrades.push({note:existing,html:sourceHTML,contentKey:key});upgradeTargets.add(existing.id);}
   const images=[...item.images];
   let memo={id:newMemoId(item.created),content,html:item.html||'',images,...(item.sourceSlug?{sourceSlug:item.sourceSlug}:{}),...(item.audio?{audio:item.audio}:{}),...(item.video?{video:item.video}:{}),created:item.created,updated:item.created,starred:false,deleted:false};
   try{memo=MemoCore.validate({memos:[memo]}).memos[0];}catch{throw Error('有笔记或附件无法完整读取，已暂停导入，原文件未改动');}
   allMemos.push(memo);if(duplicate)duplicates++;else newMemos.push(memo);
  }
  if(!allMemos.length)throw Error('没有可导入的内容');
  // Restore old imports only from a unique explicit source ID and an exact note match.
  const slugCounts=new Map();for(const item of parsed)if(item.sourceSlug)slugCounts.set(item.sourceSlug,(slugCounts.get(item.sourceSlug)||0)+1);
  const relationBindings=[];
  for(const item of parsed){
   if(!item.sourceSlug||slugCounts.get(item.sourceSlug)!==1)continue;
   const matches=state.memos.filter(m=>!m.deleted&&m.content===item.content&&m.created===item.created&&JSON.stringify(m.images||[])===JSON.stringify(item.images||[])&&(m.audio||'')===(item.audio||'')&&(m.video||'')===(item.video||''));
   if(matches.length!==1||matches[0].sourceSlug||state.memos.some(m=>m.id===item.sourceSlug||m.sourceSlug===item.sourceSlug))continue;
   relationBindings.push({id:matches[0].id,slug:item.sourceSlug});
  }
  const bindingCounts=new Map();for(const binding of relationBindings)bindingCounts.set(binding.id,(bindingCounts.get(binding.id)||0)+1);
  for(let i=relationBindings.length-1;i>=0;i--)if(bindingCounts.get(relationBindings[i].id)!==1)relationBindings.splice(i,1);
  const importSlugCounts=new Map();for(const m of allMemos)if(m.sourceSlug)importSlugCounts.set(m.sourceSlug,(importSlugCounts.get(m.sourceSlug)||0)+1);
  for(const m of allMemos)if(m.sourceSlug&&(importSlugCounts.get(m.sourceSlug)!==1||state.memos.some(old=>old.id===m.sourceSlug||old.sourceSlug===m.sourceSlug)||relationBindings.some(b=>b.slug===m.sourceSlug)))delete m.sourceSlug;
  const defaultMode='skip';
  const attachFiles=Number(data.assetCount)||0,
   restoredRefs=parsed.reduce((total,item)=>total+item.images.length+(item.audio?1:0)+(item.video?1:0),0),
   missingList=[...new Set(attachReport.missing.map(entry=>entry.src))],
   missingText=missingList.length?`${attachReport.notes} 条笔记引用的 ${missingList.length} 个附件在导出包中找不到，这些笔记仍会导入，但会缺少附件：${missingList.slice(0,5).map(entry=>backupEscape(entry)).join('、')}${missingList.length>5?` 等 ${missingList.length} 项`:''}。`:'正文引用的附件都能在导出包中找到。',
   attachNote=`<p class="dialog-hint">导出包内读取到 ${attachFiles} 个附件文件，正文中恢复 ${restoredRefs} 处附件引用。${missingText}</p><p class="dialog-hint">${relationBindings.length?`可根据原始标识及完全一致的内容、时间和附件，为 ${relationBindings.length} 条已有笔记恢复关联标识。`:parsed.some(item=>item.sourceSlug)?'已保留文件中可识别的原始笔记标识。':'该文件未提供原始笔记标识；无法仅凭正文确定失效链接的目标。'}</p>`;
  modal('导入备份数据',`<p>已解析 ${allMemos.length} 条外部笔记，其中 ${duplicates} 条纯文字笔记与现有笔记或本文件内其他记录重复。</p><p class="dialog-hint">导入采用合并方式，已有笔记不会被删除或覆盖；请选择重复内容的处理方式。含附件的笔记不会仅因文字相同而自动跳过。</p><div class="backup-import-mode"><label for="backupImportMode">重复内容</label><select id="backupImportMode"><option value="skip" ${defaultMode==='skip'?'selected':''}>只导入不重复的（${newMemos.length} 条）</option><option value="all" ${defaultMode==='all'?'selected':''}>全部导入（${allMemos.length} 条）</option></select></div>${formatUpgrades.length?`<label class="update-auto"><input id="repairBackupFormat" type="checkbox">为 ${formatUpgrades.length} 条同内容旧笔记补全原格式（不改文字，写入前备份）</label>`:''}${missingMedia?`<p class="dialog-hint">${missingMedia} 条笔记只有缺失的附件、没有正文，已跳过导入。</p>`:''}${attachNote}<p id="backupImportSummary" class="dialog-hint"></p><div id="backupImportPreview" class="backup-preview"></div><p id="backupImportStatus" role="status" aria-live="polite"></p><div class="dialog-actions"><button id="cancelBackupImport">取消</button><button id="confirmBackupImport" class="primary-button">确认导入</button></div>`);
  const mode=$('#backupImportMode'),confirm=$('#confirmBackupImport');
  const update=()=>{const rows=mode.value==='all'?allMemos:newMemos,count=rows.length,repair=$('#repairBackupFormat')?.checked?formatUpgrades.length:0,bindings=relationBindings.length;confirm.textContent=repair&&!count&&!bindings?`补全 ${repair} 条格式`:`确认导入 ${count} 条${repair?'并补全 '+repair+' 条格式':''}${bindings?'，恢复 '+bindings+' 条关联标识':''}`;confirm.disabled=!count&&!repair&&!bindings;$('#backupImportSummary').textContent=count||repair||bindings?`将新增 ${count} 条笔记${repair?'，并为 '+repair+' 条正文相同的旧笔记补全来源格式':''}${bindings?'，为 '+bindings+' 条已有笔记恢复关联标识':''}${count?'，以下预览前 '+Math.min(5,count)+' 条。':''}`:'没有不重复的笔记。可以取消，或明确选择全部导入以创建重复副本。';$('#backupImportPreview').innerHTML=rows.slice(0,5).map(m=>`<article><time>${escape(stamp(m.created))}</time><p>${escape(m.content.slice(0,400)||'图片笔记')}</p></article>`).join('');};
  mode.onchange=update;$('#repairBackupFormat')?.addEventListener('change',update);update();
  $('#cancelBackupImport').onclick=()=>$('#dialog').close();
  confirm.onclick=async()=>{
   if(busy||uploads)return;const selected=mode.value==='all'?allMemos:newMemos,repair=!!$('#repairBackupFormat')?.checked,upgrades=repair?formatUpgrades:[];if(!selected.length&&!upgrades.length&&!relationBindings.length)return;
   busy=true;const buttons=[...$('#dialog').querySelectorAll('button,select,input')];buttons.forEach(button=>button.disabled=true);const prevent=e=>e.preventDefault();$('#dialog').addEventListener('cancel',prevent);$('#backupImportStatus').textContent='正在保护草稿并创建导入前备份…';
   try{
    checkpointDraft();queueDraft();await draftWrites;if(draftFailed)throw Error('当前草稿未保存，导入已暂停');if(desktop?.backupNow)await desktop.backupNow();$('#backupImportStatus').textContent='正在合并并保存笔记…';
    busy=false;
    state.memos.push(...selected);for(const binding of relationBindings){const actual=state.memos.find(m=>m.id===binding.id);if(actual&&!actual.sourceSlug)actual.sourceSlug=binding.slug;}for(const upgrade of upgrades){const actual=state.memos.find(m=>m.id===upgrade.note.id);if(!actual||actual.deleted||actual.html||actual.content.replace(/\s+/g,' ').trim()!==upgrade.contentKey)continue;actual.history=[MemoCore.snapshot(actual),...(actual.history||[])].slice(0,100);actual.html=upgrade.html;}if(!await persist())throw Error(lastPersistError||'保存失败');$('#dialog').close();render();toast(`已导入 ${selected.length} 条笔记${upgrades.length?'，补全 '+upgrades.length+' 条格式':''}${relationBindings.length?'，恢复 '+relationBindings.length+' 条关联标识':''}`);
   }catch(error){if($('#backupImportStatus'))$('#backupImportStatus').textContent='导入失败：'+error.message;}
   finally{busy=false;buttons.forEach(button=>button.disabled=false);$('#dialog').removeEventListener('cancel',prevent);if($('#backupImportMode'))update();}
  };
 }catch(error){toast('无法导入备份数据：'+error.message);}
}
$('#importInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>50*1024*1024)throw Error('备份不能超过 50 MB');let raw=JSON.parse(await file.text()),isSnapshot=false;if(raw.format==='writeboom-backup'||raw.format==='memo-flow-backup'){isSnapshot=true;if(![1,2,3].includes(raw.version))throw Error('备份版本不受支持');const bytes=new TextEncoder().encode(JSON.stringify({state:raw.state,draft:raw.draft??null,...(raw.version>=2?{conversations:raw.conversations}:{}),...(raw.version===3?{composeDraft:raw.composeDraft}:{})})),digest=await crypto.subtle.digest('SHA-256',bytes),hash=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');if(hash!==raw.fingerprint)throw Error('备份校验失败，文件可能已损坏');raw=raw.state;}const imported=MemoCore.upgrade(Array.isArray(raw)?{memos:raw}:raw),existing=new Map(imported.memos.map(m=>[m.id,MemoCore.resolveRef(state.memos,m.id)])),added=imported.memos.filter(m=>!existing.get(m.id)),duplicates=imported.memos.length-added.length,changed=imported.memos.filter(m=>existing.get(m.id)&&JSON.stringify(m)!==JSON.stringify(existing.get(m.id))).length;modal('导入前预览',`<p>发现 ${imported.memos.length} 条笔记，将新增 ${added.length} 条；${duplicates} 条相同 ID 保留当前记录，其中 ${changed} 条内容有差异。</p><p class="dialog-hint">${isSnapshot?'此操作仅导入笔记，不导入快照中的草稿或 AI 对话。':''}导入采用合并方式，不覆盖现有同 ID 笔记。桌面版会先创建当前数据的保护快照。要回到某个历史时点，请使用自动备份中的“预览恢复”。</p><div class="backup-preview">${imported.memos.slice(0,5).map(m=>`<article><time>${escape(stamp(m.created))}</time><p>${escape(m.content.slice(0,400))}</p></article>`).join('')}</div>${!Array.isArray(raw)?'<label class="update-auto"><input id="restoreSettings" type="checkbox">同时恢复名称、主题和回顾设置</label>':''}<p id="importStatus" role="status"></p><div class="dialog-actions"><button id="cancelImport">取消</button><button id="confirmImport" class="primary-button">确认合并导入</button></div>`);$('#cancelImport').onclick=()=>$('#dialog').close();$('#confirmImport').onclick=async()=>{if(busy||uploads)return;const restoreSettings=$('#restoreSettings')?.checked,controls=[...$('#dialog').querySelectorAll('button,input')],prevent=e=>e.preventDefault();controls.forEach(el=>el.disabled=true);$('#dialog').addEventListener('cancel',prevent);try{if(desktop?.backupNow){busy=true;checkpointDraft();queueDraft();await draftWrites;if(draftFailed)throw Error('当前草稿未保存，导入已暂停');await desktop.backupNow();busy=false;}const prepared=MemoCore.prepareImportedIds(imported,state.memos,newMemoId);let count=0;for(const m of prepared.memos){state.memos.push({...m,html:cleanHTML(m.html)});count++;}state.extraTags=[...new Set([...state.extraTags,...imported.extraTags])];for(const [day,ids]of Object.entries(prepared.reviewed))state.reviewed[day]=[...new Set([...(state.reviewed[day]||[]),...ids])];if(restoreSettings){state.profile=imported.profile;state.theme=imported.theme;state.review=imported.review;}if(!await persist())throw Error(lastPersistError||'保存失败');$('#dialog').close();render();toast(`已导入 ${count} 条笔记，标签已恢复`);}catch(error){if($('#importStatus'))$('#importStatus').textContent='未导入：'+error.message;}finally{busy=false;controls.forEach(el=>el.disabled=false);$('#dialog').removeEventListener('cancel',prevent);}};}catch(error){toast('无法导入：'+error.message);}e.target.value='';};
document.addEventListener('keydown',e=>{if(e.defaultPrevented||e.isComposing||e.keyCode===229)return;if(e.key==='Escape'&&statsPickerYear!==null&&!$('#dialog').open){e.preventDefault();statsPickerYear=null;render();queueMicrotask(()=>$('.stats-month-button')?.focus({preventScroll:true}));return;}if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.code==='Backslash'&&!$('#dialog').open){e.preventDefault();if(innerWidth<=780){if($('#sidebar').classList.contains('open'))closeSidebar();else openSidebar();}else{const focusInSidebar=$('#sidebar').contains(document.activeElement);document.body.classList.toggle('sidebar-collapsed');syncSidebar();if(focusInSidebar)$('#mobileMenu').focus();else if(document.activeElement===$('#mobileMenu')&&!document.body.classList.contains('sidebar-collapsed'))$('#profile').focus();}return;}if(e.key==='?'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest?.('input,textarea,[contenteditable]')&&!$('#dialog').open){e.preventDefault();settings().then(()=>$('#tabShortcuts')?.click());return;}if(e.key==='Escape'&&document.activeElement===$('#search')&&query){e.preventDefault();clearSearch();return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#search').focus();return;}if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='n'){e.preventDefault();if(editing||annotationOf){editor.focus();return;}if($('#dialog').open)$('#dialog').close();setView('all');requestAnimationFrame(()=>editor.focus());return;}if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==='/'||e.key==='?')){e.preventDefault();if(editing||annotationOf){editor.focus();return;}if(!$('#dialog').open&&!['trash','stats','review','random'].includes(view)){searchComposeOpen=true;syncComposer();requestAnimationFrame(()=>editor.focus());return;}if($('#dialog').open)$('#dialog').close();setView('all');requestAnimationFrame(()=>editor.focus());return;}if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='f'){e.preventDefault();if(!busy)setView('all');return;}// Editor key bindings are handled before document shortcuts.
if(!e.defaultPrevented&&e.key==='ArrowDown'&&document.activeElement===editor&&!$('#tagSuggestions').hidden){e.preventDefault();$('#tagSuggestions button')?.focus();}if(e.key==='Escape'&&renamingTag){e.preventDefault();const oldTag=renamingTag;renamingTag='';renderSidebar();[...document.querySelectorAll('[data-manage-tag]')].find(b=>b.dataset.manageTag===oldTag)?.focus({preventScroll:true});return;}if(e.key==='Escape'&&$('#tagMenu').matches(':popover-open'))return;if(e.key==='Escape'&&$('#dialog').open)return;if(e.key==='Escape'){closeSearchMenu();$('#tagSuggestions').hidden=true;editor.setAttribute('aria-expanded','false');editor.removeAttribute('aria-activedescendant');openMenu='';closeSidebar();render();}
 if($('#sidebar').classList.contains('open')&&innerWidth<=780&&e.key==='Tab'){const focusable=[...$('#sidebar').querySelectorAll('button,a,input'),...($('#tagMenu').matches(':popover-open')?$('#tagMenu').querySelectorAll('button'):[])].filter(n=>!n.disabled&&n.getClientRects().length);const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.search-wrap,#searchMenu'))closeSearchMenu();});
document.addEventListener('pointerdown',e=>{if(!composer.contains(e.target)){composer.classList.remove('is-focused');resetComposerExpansion();syncEditorExpand();syncZenFocus();}if(!e.target.closest('#editor,#tagSuggestions'))hideSuggestions();},true);
editor.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==editor&&!$('#tagSuggestions').contains(document.activeElement))hideSuggestions();},0));
document.addEventListener('dblclick',e=>{const article=e.target.closest('.memo');if(!article||e.target.closest('button,a,input,label,[contenteditable]')||window.MemoInteractions?.isSelecting()||view==='trash')return;const position=doubleClickPosition(e,article.querySelector('.memo-content')),m=state.memos.find(m=>m.id===article.dataset.id);if(!m)return;e.preventDefault();if(editMemo(m)&&position)richEditor.focusTextBlock(position.index+(m.annotationOf?1:0),position.offset);});
document.addEventListener('contextmenu',e=>{const article=e.target.closest('.memo');if(!article||e.target.closest('#editor,[contenteditable],input,textarea,select,a,button,label,.memo-menu')||article.classList.contains('inline-edit-card')||editing===article.dataset.id)return;e.preventDefault();openMenu=article.dataset.id;render();requestAnimationFrame(()=>{const menu=document.querySelector('.memo-menu');if(menu){window.MemoInteractions?.positionMenuAt(menu,e.clientX,e.clientY);window.MemoInteractions?.focusMenu(e.button===0);}});});
window.addEventListener('storage',e=>{if(e.key==='fomo-change')refreshState();});
try{
 let d;const savedDraft=previousStorageValue(sessionStorage,'fomo-draft-v2','-draft-v2');try{d=JSON.parse(savedDraft);}catch{}d ||= await MemoStore.readDraft(tabId);if(d)d=MemoCore.migrateDraftIds(d,state.memos);
 const validDraft=value=>value&&typeof value.content==='string'&&Array.isArray(value.images)&&value.images.every(src=>typeof src==='string'&&/^data:image\/(jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(src));
 if(d!==undefined&&d!==null&&(!validDraft(d.current)||(d.newDraft!==undefined&&!validDraft(d.newDraft))||(d.editing&&(typeof d.editing!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(d.editing)))))throw Error('草稿结构无效');
 if(d?.inlineDrafts!==undefined){if(!d.inlineDrafts||typeof d.inlineDrafts!=='object'||Array.isArray(d.inlineDrafts))throw Error('原位编辑草稿结构无效');for(const [id,entry] of Object.entries(d.inlineDrafts)){if(!/^[a-zA-Z0-9-]{1,100}$/.test(id)||id===d.editing||!entry||!validDraft(entry.draft)||!entry.base||entry.base.id!==id)throw Error('原位编辑草稿结构无效');inlineDrafts.set(id,{base:MemoCore.validate({memos:[entry.base]}).memos[0],draft:entry.draft});}}
 if(d?.annotationDrafts&&(typeof d.annotationDrafts!=='object'||Array.isArray(d.annotationDrafts)||Object.entries(d.annotationDrafts).some(([id,value])=>!MemoCore.annotationDraft(id,value))))throw Error('批注草稿结构无效');
 if(d?.annotationDrafts&&typeof d.annotationDrafts==='object'&&!Array.isArray(d.annotationDrafts))for(const [id,value]of Object.entries(d.annotationDrafts)){const draft=MemoCore.annotationDraft(id,value);if(draft)annotationDrafts[id]=draft;}
 if(d?.current&&typeof d.current.content==='string'&&Array.isArray(d.current.images)&&d.current.images.every(src=>typeof src==='string'&&/^data:image\/(jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(src))&&(d.current.audio===undefined||d.current.audio===''||typeof d.current.audio==='string'&&/^data:audio\/(?:webm|ogg|mp4|mpeg|wav);base64,[a-zA-Z0-9+/=]+$/.test(d.current.audio))&&(!d.editing||typeof d.editing==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(d.editing))){editing=d.editing||'';editingBase=d.editingBase?MemoCore.validate({memos:[d.editingBase]}).memos[0]:null;if(d.newDraft&&typeof d.newDraft.content==='string'&&Array.isArray(d.newDraft.images)&&d.newDraft.images.every(src=>typeof src==='string'&&/^data:image\/(jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(src)))newDraft=d.newDraft;restoreEditor(d.current);$('#cancelEdit').hidden=!editing&&!annotationOf;$('#cancelEdit').textContent=editing?'取消':'取消批注';}else{editor.value=previousStorageValue(sessionStorage,'fomo-draft','-draft')||'';}
}catch(e){
 draftRecoveryBlocked=true;draftFailed=true;richEditor.setEditable(false);composer.inert=true;
 composer.insertAdjacentHTML('beforebegin','<section id="draftRecoveryNotice" class="draft-recovery-notice" role="alert"><p>草稿暂时无法恢复，已暂停编辑和自动覆盖。已保存的笔记仍可浏览，原始草稿文件保持不变。</p><div><button id="retryDraftRecovery">重试恢复</button>'+ (desktop?'<button id="openDraftRecoveryData">打开数据目录</button>':'')+'</div></section>');
 $('#retryDraftRecovery').onclick=()=>location.reload();$('#openDraftRecoveryData')?.addEventListener('click',()=>desktop.openData().catch(error=>toast(error.message)));
 toast('草稿恢复失败，原始数据已保留');
}
window.MemoShell?.init({state:()=>state,currentView:()=>({view,tag:activeTag}),collapseSidebar:()=>{document.body.classList.add('sidebar-collapsed');syncSidebar();$('#mobileMenu').focus();},tags:tagsOf,allTags,render,toast,settings,modal,setView,draft:()=>editor.value.trim()||richEditor.getImageIndexes().length,prepareAiEdit:(id,original,proposed)=>{const m=state.memos.find(item=>item.id===id&&!item.deleted);if(!m||m.content!==original.content||m.updated!==original.updated||m.html!==original.html){toast('原笔记已变化，请重新查看后再试');return false;}if(editing||annotationOf){toast('请先保存或取消当前编辑');return false;}if(!editMemo(m))return false;richEditor.setHTML(MemoEditor.prepareImages(MemoEditor.plainHTML(proposed),draftImages),{resolveReferences:true});queueDraft();toast('AI 建议已载入编辑器，请检查后手动保存');return true;},sort:value=>{sortMode=value;render();},listOptions:options=>{if(options){if(['created','updated'].includes(options.order))sortMode=options.order;if(options.ascending!==undefined)sortAscending=options.ascending==='true';if(['all','direct','annotation','reflection'].includes(options.source))noteSource=options.source;pageSize=50;render();}return {sort:sortMode,ascending:sortAscending,source:noteSource};},exportList:()=>{const list=filtered();if(!list.length){toast('当前没有可导出的笔记');return;}download('fomo-notes-'+dayKey(new Date())+'.md',list.map(m=>`## ${stamp(m.created)}\n\n${MemoMarkdown.toMarkdown(m.html,{content:m.content,images:m.images||[]})}`).join('\n\n---\n\n'),'text/markdown');},link:linkMemo});
window.MemoInteractions?.init({state:()=>state,query:()=>query,rich:richHTML,wordCount:memoDisplayCount,render,toast,modal,edit:editMemo,refresh:refreshState,setView,startRandomWalk,openSettings:settings,
 busy:()=>busy,editingId:()=>editing,restoreInlineDraft:id=>{const entry=inlineDrafts.get(id);if(!entry)return false;inlineDrafts.delete(id);editing=id;editingBase=MemoCore.clone(entry.base);inlinePreviousCard=null;restoreEditor(entry.draft);$('#cancelEdit').hidden=false;$('#cancelEdit').textContent='取消';syncComposer();richEditor.focus();queueDraft();return true;},isEditingId:id=>id===editing||inlineDrafts.has(id),legacyDraft:id=>!!(annotationDrafts[id]?.content||annotationDrafts[id]?.images?.length||annotationDrafts[id]?.references?.some(ref=>ref!==id)),undo:(before,after)=>undoChange(before,after,'批量操作已撤销'),filtered:()=>filtered(),view:()=>view,context:()=>JSON.stringify([view,activeTag,query,dateFilter,anniversaryFilter,searchFilters,noteSource]),
 image:(src,images,index)=>{openLightbox(images||[src],index||0);},
 closeMenu:()=>{if(!openMenu&&!$('.memo-menu'))return;const scroll=$('#memos').scrollTop;openMenu='';render();$('#memos').scrollTop=scroll;},
 detailReturn:()=>{if(!annotationOf||editing)return null;const source=annotationOf,selection=richEditor.getSelection();return()=>{if(annotationOf!==source||editing)return;openAnnotationDialog();editor.focus();richEditor.restoreSelection(selection);requestAnimationFrame(()=>{if(annotationOf===source&&!editing&&composer.closest("#referenceComposerSlot")&&document.activeElement===editor)richEditor.restoreSelection(selection);});};},
 link:linkMemo,annotate:startAnnotation,changeDate:changeMemoDate,
 draftVersions:id=>editing===id?MemoCore.clone(draftEditHistory):[],restoreHistory:loadHistory,restoreHistoryCommit,
 commit:async next=>{if(busy)return false;try{state=MemoCore.validate(next);if(!await persist())return false;render();return true;}catch(error){toast(error.message);return false;}}
});
window.MemoTagSidebar.init({captureTagSearch:()=>({collapsed:[...collapsedTags],selection:JSON.stringify([view,activeTag]),scroll:$('#tagScroll').scrollTop}),restoreTagSearch:snapshot=>{if(!snapshot)return null;const available=new Set(allTags()),same=snapshot.selection===JSON.stringify([view,activeTag]);collapsedTags.clear();snapshot.collapsed.filter(t=>available.has(t)).forEach(t=>collapsedTags.add(t));if(!same&&view==='tag')for(const tag of [...collapsedTags])if(activeTag.startsWith(tag+'/'))collapsedTags.delete(tag);rememberTagFolds();return same?snapshot.scroll:null;},allTags,state:()=>state,busy:()=>busy,renderTags:renderSidebar,renderAll:render,renameTag,mergeTag:mergeTagDialog,modal,toast,removeTag,deleteNotes:deleteTagNotes,revealCurrentTag:()=>{for(const t of [...collapsedTags])if(activeTag.startsWith(t+'/'))collapsedTags.delete(t);rememberTagFolds();}});
$('#linkMemo').onclick=()=>{if(busy)return;richEditor.insertText('@');suggestTags();};
desktop?.onNoteSaved?.(()=>refreshState());desktop?.onOpenInsight?.(()=>$('#aiInsight')?.click());
desktop?.onEditorCommand(command=>{if(document.activeElement===editor&&(!$('#dialog').open||$('#dialog').classList.contains('reference-compose-dialog')))richEditor.command(command);else document.execCommand(command);});
const baseRenderAttachments=renderAttachments;let attachmentDragIndex=-1;
const reorderAttachment=(from,to)=>{
 if(busy||uploads||!Number.isInteger(from)||!Number.isInteger(to)||from===to||from<0||to<0||from>=draftImages.length||to>=draftImages.length)return false;
 draftImages.splice(to,0,draftImages.splice(from,1)[0]);attachmentDragIndex=-1;renderAttachments();
 const focusMoved=()=>$('#attachments .attachment[data-image-index="'+to+'"]')?.focus({preventScroll:true});focusMoved();requestAnimationFrame(focusMoved);return true;
};
renderAttachments=function(){
 baseRenderAttachments();const items=[...document.querySelectorAll('#attachments .attachment')];
 items.forEach((item,index)=>{item.querySelector('.image-order')?.remove();if(item.classList.contains('audio-attachment'))return;item.dataset.imageIndex=String(index);item.draggable=true;item.tabIndex=0;item.setAttribute('aria-label',`图片 ${index+1}，共 ${draftImages.length} 张。拖动排序，或按 Alt 加左右方向键移动`);});
};
$('#attachments').addEventListener('dragstart',event=>{const item=event.target.closest?.('.attachment:not(.audio-attachment)');if(!item||event.target.closest?.('button')){event.preventDefault();return;}attachmentDragIndex=Number(item.dataset.imageIndex);item.classList.add('is-dragging');event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',String(attachmentDragIndex));});
$('#attachments').addEventListener('dragover',event=>{const target=event.target.closest?.('.attachment:not(.audio-attachment)');if(!target||attachmentDragIndex<0)return;event.preventDefault();event.dataTransfer.dropEffect='move';document.querySelectorAll('#attachments .is-drop-target').forEach(item=>item.classList.remove('is-drop-target'));target.classList.add('is-drop-target');});
$('#attachments').addEventListener('dragleave',event=>{event.target.closest?.('.attachment')?.classList.remove('is-drop-target');});
$('#attachments').addEventListener('drop',event=>{const target=event.target.closest?.('.attachment:not(.audio-attachment)');if(!target||attachmentDragIndex<0)return;event.preventDefault();reorderAttachment(attachmentDragIndex,Number(target.dataset.imageIndex));});
$('#attachments').addEventListener('dragend',()=>{attachmentDragIndex=-1;document.querySelectorAll('#attachments .is-dragging,#attachments .is-drop-target').forEach(item=>item.classList.remove('is-dragging','is-drop-target'));});
$('#attachments').addEventListener('keydown',event=>{const item=event.target.closest?.('.attachment:not(.audio-attachment)');if(!item||!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();const from=Number(item.dataset.imageIndex),to=from+(event.key==='ArrowLeft'?-1:1);reorderAttachment(from,to);});
if(writingEnabled)setupWriting();
render();updateEditor();syncSidebar();desktop?.scheduleReview?.({enabled:!!state.review.notify,at:state.review.at});desktop?.onOpenReview?.(()=>setView('review'));setTimeout(()=>purgeExpiredTrash(),1200);setInterval(()=>purgeExpiredTrash(),6*3600*1000);if(annotationOf&&!editing)openAnnotationDialog();
})();

