// A right-hand margin for comments and personal reactions: the saved marks are
// authoritative, while cards track their live document positions.
import {reactionSymbol,reactionValues,openReactionPicker} from './writing-reactions.js';
const rectangle=element=>[...element.getClientRects()].filter(r=>r.width>0&&r.height>0);
const visible=element=>!!element?.getClientRects().length&&!element.hidden;
const relativeTime=value=>{
 const seconds=(Date.now()-Date.parse(value))/1000;
 if(!Number.isFinite(seconds))return '';
 if(seconds<60)return '刚刚';if(seconds<3600)return Math.floor(seconds/60)+' 分钟前';
 if(seconds<86400)return Math.floor(seconds/3600)+' 小时前';if(seconds<604800)return Math.floor(seconds/86400)+' 天前';
 return new Date(value).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'});
};
export function createReviewRail(element,editor,{onEdit,canEdit,documentKey=()=>null}={}){
 const header=document.querySelector('header'),close=header?.querySelector('#closeNote,#closeCompose');if(!header||!close)return null;
 const toggle=document.createElement('button');toggle.type='button';toggle.className='writing-review-toggle';toggle.innerHTML=window.memoIcons.chat;toggle.title='批注与表情';toggle.setAttribute('aria-label','批注与表情');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','writingReviewRail');toggle.hidden=true;
 const actions=close.parentElement,tools=actions.querySelector('.writing-window-tools');actions.insertBefore(toggle,tools||close);
 const panel=document.createElement('aside');panel.id='writingReviewRail';panel.className='writing-review-rail';panel.setAttribute('aria-label','文稿批注与表情');panel.hidden=true;
 const heading=document.createElement('div');heading.className='writing-review-rail-heading';const title=document.createElement('strong');title.textContent='批注与表情';const dismiss=document.createElement('button');dismiss.type='button';dismiss.innerHTML=window.memoIcons.close;dismiss.setAttribute('aria-label','收起批注栏');heading.append(title,dismiss);
 const cards=document.createElement('div');cards.className='writing-review-cards';panel.append(heading,cards);document.body.append(panel);
 let open=true,lastIds=new Set(),lastKey,frame=0,draft=null,opened=false,activeRoot=null,entriesDirty=true,cachedEntries=[];
 const renderers=new Map(),pendingDrafts=new Map();
 const currentKey=()=>JSON.stringify([documentKey?.()??null,element.writingFiles?.active?element.writingFiles.outlineKey??'untitled':null]);
 const cardResize=new ResizeObserver(()=>schedule());
 const active=()=>visible(element)?element:visible(document.querySelector('#noteContent'))?document.querySelector('#noteContent'):null;
 function entries(root){
  if(!root)return [];
  const comments=new Map(),reactions=new Map();let ordinal=0;
  for(const anchor of root.querySelectorAll('span[data-writing-comment]')){
   const id=anchor.dataset.writingComment,body=anchor.dataset.writingCommentBody;if(!id||!body)continue;
   if(!comments.has(id))comments.set(id,{key:'comment:'+id,type:'comment',id,body,created:anchor.dataset.writingCommentCreated,anchors:[],reactions:[]});
   comments.get(id).anchors.push(anchor);
  }
  for(const anchor of root.querySelectorAll('span[data-writing-reaction]')){
   const value=anchor.dataset.writingReaction,values=reactionValues(value,anchor.dataset.writingReactionValues);if(!values.length)continue;
   const id=anchor.dataset.writingReactionId||'legacy-'+ordinal,entryKey='reaction:'+id+':'+values.join(',');
   if(!reactions.has(entryKey))reactions.set(entryKey,{key:entryKey,type:'reaction',id,value,values,ordinal,anchors:[]});
   reactions.get(entryKey).anchors.push(anchor);ordinal++;
  }
  const separate=[];
  for(const reaction of reactions.values()){
   const owner=[...comments.values()].find(comment=>reaction.anchors.every(a=>comment.anchors.some(b=>a.contains(b)||b.contains(a))));
   if(owner)owner.reactions.push(reaction);else separate.push(reaction);
  }
  return [...comments.values(),...separate].sort((a,b)=>a.anchors[0].compareDocumentPosition(b.anchors[0])&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
 }
 function anchorFor(entry,root){
  const all=[...root.querySelectorAll(entry.type==='comment'?'span[data-writing-comment]':'span[data-writing-reaction]')];
  return entry.type==='comment'?all.find(a=>a.dataset.writingComment===entry.id):entry.id.startsWith('legacy-')?all[entry.ordinal]:all.find(a=>a.dataset.writingReactionId===entry.id&&reactionValues(a.dataset.writingReaction,a.dataset.writingReactionValues).join(',')===entry.values.join(','));
 }
 async function selectEntry(entry,action,value){
  const key=currentKey();if(entry.contextKey!==key){schedule();return;}
  let root=active(),anchor=root&&anchorFor(entry,root);
  if(!anchor)return;
  if(root!==element||!editor.isEditable()){
   if(!action){anchor.scrollIntoView({block:'center'});return;}
   const editing=onEdit?.();if(!editing)return;
   await new Promise(requestAnimationFrame);if(currentKey()!==key)return;root=active();anchor=root&&anchorFor(entry,root);
  }
  if(!anchor||!canEdit?.()||!editor.selectReviewAnchor(anchor))return;
  // Clicking a margin card also reveals the matching portion of the text.
  const rect=anchor.getBoundingClientRect();if(rect.top<48||rect.bottom>innerHeight-12)anchor.scrollIntoView({block:'center'});
  if(action==='edit')editor.openWritingComment();
  if(action==='reaction-toggle')editor.setWritingReaction(value,anchor);
 }
 function createButton(label,name,run){const b=document.createElement('button');b.type='button';b.className='writing-review-icon';b.title=label;b.setAttribute('aria-label',label);b.innerHTML=window.memoIcons[name]||'';b.onclick=event=>{event.stopPropagation();run();};return b;}
 function avatar(){const a=document.createElement('span');a.className='writing-review-avatar';a.innerHTML='<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/></svg>';a.setAttribute('aria-hidden','true');return a;}
 function badge(entry,value){
  const b=document.createElement('button');b.type='button';b.className='writing-review-reaction';b.textContent=reactionSymbol(value)+' 1';b.title='移除表情标记';b.setAttribute('aria-label','移除表情 '+reactionSymbol(value));b.onclick=()=>selectEntry(entry,'reaction-toggle',value);return b;
 }
 function addReaction(entry){
  const b=document.createElement('button');b.type='button';b.className='writing-review-emoji-add';b.title='添加表情回应';b.setAttribute('aria-label','添加表情回应');b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 20a8 8 0 1 1 5-6M8 13c1 2 4 3 6 1M9 9h.1M14 9h.1M19 15v6m-3-3h6"/></svg>';
  b.onclick=event=>{event.stopPropagation();openReactionPicker({anchor:b,onPick:value=>selectEntry(entry,'reaction-toggle',value)});};return b;
 }
 function makeCard(entry){
  const card=document.createElement('div');card.className='writing-review-card'+(entry.type==='reaction'?' writing-review-reaction-card':'');
  const update=next=>{
   card.entry=next;card.dataset.reviewEntry=next.key;
   const signature=JSON.stringify([next.contextKey,next.body,next.created,next.values,next.reactions?.map(r=>[r.key,r.values])]);
   if(card.signature===signature)return;card.signature=signature;card.replaceChildren();
   if(next.type==='reaction'){for(const value of next.values)card.append(badge(next,value));card.append(addReaction(next));return;}
   const meta=document.createElement('div');meta.className='writing-review-card-header';const who=document.createElement('strong');who.textContent='我';const time=document.createElement('time');time.textContent=relativeTime(next.created);if(next.created)time.dateTime=next.created;
   const body=document.createElement('button');body.type='button';body.className='writing-review-comment-body';body.textContent=next.body;body.title='定位原文';body.onclick=()=>selectEntry(card.entry,null);
   const edit=createButton('编辑批注','edit',()=>selectEntry(card.entry,'edit'));meta.append(avatar(),who,time,edit);if(!next.reactions.length)meta.append(addReaction(next));card.append(meta,body);
   if(next.reactions.length){const row=document.createElement('div');row.className='writing-review-reactions';for(const r of next.reactions)for(const value of r.values)row.append(badge(r,value));row.append(addReaction(next));card.append(row);}
  };update(entry);cardResize.observe(card);return {card,update};
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;layout();});}
 function abandon(focus=true){if(!draft)return;const old=draft;draft=null;cardResize.unobserve(old.form);old.form.remove();if(focus)old.detail.onClose?.();schedule();}
 function focusDraft(){requestAnimationFrame(()=>{if(!draft||panel.hidden)return;const bounds=panel.getBoundingClientRect(),rect=draft.form.getBoundingClientRect();if(rect.bottom>bounds.bottom)panel.scrollTop+=rect.bottom-bounds.bottom+8;else if(rect.top<bounds.top)panel.scrollTop-=bounds.top-rect.top+8;draft.field.focus({preventScroll:true});});}
 function compose(detail){
  if(draft){
   if(draft.field.value!==draft.detail.body){open=true;draft.form.querySelector('[role=status]').textContent='请先保存或取消当前批注';schedule();focusDraft();return;}
   abandon(false);
  }
  const form=document.createElement('form');form.className='writing-review-card writing-review-form';form.dataset.reviewEntry='draft:'+detail.id;
  const meta=document.createElement('div');meta.className='writing-review-card-header';const who=document.createElement('strong');who.textContent='我';meta.append(avatar(),who);
  const field=document.createElement('textarea');field.placeholder='写下批注…';field.setAttribute('aria-label',detail.existing?'编辑批注':'添加批注');field.maxLength=1000;field.value=detail.body;
  const status=document.createElement('small');status.setAttribute('role','status');
  const buttons=document.createElement('div');buttons.className='writing-review-form-actions';
  if(detail.remove){const remove=document.createElement('button');remove.type='button';remove.textContent='删除';remove.dataset.removeComment='true';remove.className='writing-review-delete';remove.onclick=()=>{try{if(!detail.remove())throw Error('当前批注已变化，请重新选择');abandon();}catch(error){status.textContent=error.message;}};buttons.append(remove);}
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='取消';cancel.onclick=()=>abandon();const save=document.createElement('button');save.type='submit';save.textContent=detail.existing?'保存':'添加';save.className='writing-review-save';buttons.append(cancel,save);
  form.append(meta,field,status,buttons);form.onsubmit=event=>{event.preventDefault();try{if(!detail.apply(field.value.trim()))throw Error('原文选区已变化，请重新选择');abandon();}catch(error){status.textContent=error.message;schedule();}};
  form.addEventListener('keydown',event=>{event.stopPropagation();if(event.isComposing||event.keyCode===229)return;if(event.key==='Escape'){event.preventDefault();abandon();}else if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();form.requestSubmit();}});
  draft={detail,form,field,key:currentKey(),original:editor.captureFileState().doc};open=true;cards.append(form);cardResize.observe(form);schedule();focusDraft();
 }
 element.addEventListener('writing-review-compose',event=>{if(!document.body.classList.contains('long-writing'))return;event.preventDefault();compose(event.detail);});
 function syncDock(dock,width){
  const body=document.body,space=width+32+'px';if(body.style.getPropertyValue('--review-space')!==space)body.style.setProperty('--review-space',space);
  if(body.style.getPropertyValue('--review-width')!==width+'px')body.style.setProperty('--review-width',width+'px');
  const changed=body.classList.contains('writing-review-docked')!==dock;
  body.classList.toggle('writing-review-docked',dock);
  if(changed)document.dispatchEvent(new Event('writing-review-layout-changed'));
 }
 function layout(){
  const root=active(),long=document.body.classList.contains('long-writing');
  if(root!==activeRoot){activeRoot=root;entriesDirty=true;}
  const key=currentKey();
  if(lastKey!==undefined&&key!==lastKey){
   if(draft&&draft.key!==key){
    if(draft.original===editor.captureFileState().doc)draft.key=key;
    else{cardResize.unobserve(draft.form);draft.form.remove();if(draft.field.value!==draft.detail.body)pendingDrafts.set(draft.key,draft);draft=null;}
   }
   if(!draft&&pendingDrafts.has(key)){draft=pendingDrafts.get(key);pendingDrafts.delete(key);cards.append(draft.form);cardResize.observe(draft.form);if(draft.original!==editor.captureFileState().doc)draft.form.querySelector('[role=status]').textContent='原文已变化，请复制批注内容后重新选择文字';focusDraft();}
   open=true;lastIds=new Set();entriesDirty=true;
  }
  lastKey=key;
  if(entriesDirty){cachedEntries=entries(root);for(const entry of cachedEntries){entry.contextKey=key;for(const reaction of entry.reactions||[])reaction.contextKey=key;}entriesDirty=false;}const all=long?cachedEntries:[];
  const ids=new Set(all.flatMap(entry=>[entry.key,...(entry.reactions||[]).map(r=>r.key)]));
  if([...ids].some(id=>!lastIds.has(id)))open=true;
  lastIds=ids;
  const count=ids.size,has=long&&(count>0||!!draft),shown=has&&open;
  toggle.hidden=!has;toggle.setAttribute('aria-expanded',String(shown));toggle.setAttribute('aria-label','批注与表情'+(count?' '+count:''));panel.hidden=!shown;
  if(!shown){syncDock(false,260);document.body.classList.remove('writing-review-open');opened=false;return;}
  const style=getComputedStyle(document.body),column=parseFloat(style.getPropertyValue('--writing-column-width'))||680;
  const ai=document.body.classList.contains('writing-ai-docked-open')?parseFloat(style.getPropertyValue('--writing-ai-space'))||0:0;const width=Math.min(260,Math.max(196,innerWidth-ai-28)),dock=innerWidth>=column+width+ai+64;
  if(!opened){
   const outline=document.querySelector('.writing-outline'),outlineToggle=document.querySelector('.writing-outline-toggle');
   if(outline&&!outline.hidden&&(!dock||innerWidth<column+width+outline.offsetWidth+96))outlineToggle?.click();
  }
  opened=true;document.body.classList.add('writing-review-open');syncDock(dock,width);panel.dataset.docked=String(dock);
  const frameElement=element.id==='composeEditor'?element:document.querySelector('.note-window-content')||element;
  const bounds=frameElement.getBoundingClientRect();
  const top=Math.max(header.getBoundingClientRect().bottom+4,Math.min(bounds.top,innerHeight-60)),bottom=Math.min(innerHeight-10,Math.max(top+60,bounds.bottom));
  panel.style.top=top+'px';panel.style.bottom=Math.max(8,innerHeight-bottom)+'px';
  const toDisplay=[];
  for(const entry of all){
   if(draft?.detail.existing&&entry.id===draft.detail.id&&entry.type==='comment')continue;
   const rects=entry.anchors.flatMap(rectangle),anchor=rects.find(rect=>rect.bottom>=top&&rect.top<=bottom);
   if(dock&&!anchor)continue;
   toDisplay.push({key:entry.key,entry,y:anchor?Math.max(0,anchor.top-top):0});
  }
  if(draft){let rect;try{rect=draft.detail.anchorRect?.();}catch{}toDisplay.push({key:'draft:'+draft.detail.id,draft,y:rect?Math.max(0,Math.min(bottom-top-120,rect.top-top)):0});}
  if(dock)toDisplay.sort((a,b)=>a.y-b.y);
  const wanted=new Set(toDisplay.map(x=>x.key));for(const [key,record] of renderers)if(!wanted.has(key)){cardResize.unobserve(record.card);record.card.remove();renderers.delete(key);}
  for(let i=0;i<toDisplay.length;i++){
   const item=toDisplay[i];let card;
   if(item.draft)card=item.draft.form;
   else{let rendered=renderers.get(item.key);if(!rendered){rendered=makeCard(item.entry);renderers.set(item.key,rendered);}else rendered.update(item.entry);card=rendered.card;}
   item.card=card;const reference=cards.children[i];if(reference!==card)cards.insertBefore(card,reference||null);
  }
  if(dock){
   let cursor=0;for(const {card,y}of toDisplay){const at=Math.max(y,cursor);card.style.top=Math.round(at)+'px';cursor=at+card.getBoundingClientRect().height+10;}cards.style.minHeight=Math.max(0,cursor-10)+'px';
  }else{for(const {card}of toDisplay)card.style.top='';cards.style.minHeight='';}
 }
 toggle.onclick=()=>{open=!open;schedule();if(open&&draft)focusDraft();};dismiss.onclick=()=>{open=false;schedule();};
 const changed=()=>{entriesDirty=true;schedule();};
 element.addEventListener('writing-document-change',changed);document.addEventListener('writing-column-width-changed',schedule);document.addEventListener('writing-ai-layout-changed',schedule);window.addEventListener('resize',schedule);document.addEventListener('scroll',event=>{if(!panel.contains(event.target)){if(panel.dataset.docked==='true')panel.scrollTop=0;schedule();}},true);
 const observer=new MutationObserver(schedule);observer.observe(document.body,{attributes:true,attributeFilter:['class']});observer.observe(element,{attributes:true,attributeFilter:['hidden','contenteditable']});const reading=document.querySelector('#noteContent');if(reading)new MutationObserver(changed).observe(reading,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-writing-comment','data-writing-comment-body','data-writing-reaction','data-writing-reaction-values']});
 new ResizeObserver(schedule).observe(element);if(reading)new ResizeObserver(schedule).observe(reading);
 schedule();return {panel,toggle};
}
