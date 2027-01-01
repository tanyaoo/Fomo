import {relationGroups} from './note-relations.js';
import {applyDisplayPreferences,sourceLabel,referenceGroup} from './display-preferences.js';
import {createFeedback} from './feedback.js';
import {openShareImage} from './share-image.js';
import {menuEditedDate} from './note-metadata.js';
import {installMediaFeedback} from './media-feedback.js';
installMediaFeedback();
window.MemoFeedback=createFeedback(document.getElementById('toast'));
window.MemoDisplay={apply:applyDisplayPreferences};
(() => {
  'use strict';
  const $=selector=>document.querySelector(selector),esc=value=>MemoMarkup.escape(value),icon=name=>window.memoIcons[name]||window.memoIcons.notes;
  const menuGlyph=name=>icon(name==='delete'?'trash':name==='edit'?'menuEdit':name).replace('class="bi ','class="menu-svg bi ');

  let api,selecting=false,context='',selected=new Set(),relatedExpanded=new Set(),lastReferenceCollapse=null,selectionAnchor='';
  const date=value=>new Date(value).toLocaleString('zh-CN');
  const cardDate=value=>{const d=new Date(value),pad=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;};
  const note=id=>MemoCore.resolveRef(api.state().memos,id);
  const title=m=>m.content.trim().replace(/\s+/g,' ').slice(0,140)||'图片笔记';
  const selectedRows=()=>api.filtered().filter(m=>selected.has(m.id));
  const memoCopyText=m=>String(m.content||'').replace(/(?:fomo|writeboom|memo-flow):\/\/note\/([a-zA-Z0-9-]{1,100})/g,(_,id)=>'fomo://note/'+id);
  const memoCopyHTML=m=>{const holder=document.createElement('div');holder.innerHTML=MemoMarkup.clean(m.html||MemoMarkup.plainHTML(m.content||''));holder.querySelectorAll('a[data-memo-id]').forEach(link=>link.replaceWith(document.createTextNode('fomo://note/'+link.dataset.memoId)));return holder.innerHTML;};
  async function copyValue(text,html){try{if(html&&navigator.clipboard.write&&window.ClipboardItem)await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})]);else await navigator.clipboard.writeText(text);api.toast('已复制');}catch{api.modal('复制内容','<textarea id="noteCopyValue" readonly rows="8"></textarea><p>请选择文字并复制。</p>');$('#noteCopyValue').value=text;$('#noteCopyValue').select();}}
  function copyReference(m){const id=esc(m.id),label=esc(window.MemoEditor.referenceLabel(m));return copyValue('fomo://note/'+m.id,`<a href="fomo://note/${id}" data-memo-id="${id}">↗ ${label}</a>`);}
  function toggleMore(menu,open,preferRight=false,explicit=true){
    const sub=menu.querySelector('.memo-more-menu'),trigger=menu.querySelector('[data-action=more]');if(!sub||!trigger)return;
    const drill=menu.classList.contains('memo-submenu-only');
    if(!open){sub.hidden=true;trigger.setAttribute('aria-expanded','false');if(drill){menu.classList.remove('memo-submenu-only');sub.querySelector('[data-action=more-back]')?.remove();menu.scrollTop=Number(menu.dataset.moreScroll)||0;}return;}
    if(drill)return;
    sub.hidden=false;const r=trigger.getBoundingClientRect(),s=sub.getBoundingClientRect(),anchor=preferRight?menu.getBoundingClientRect():r,right=anchor.right+1,left=anchor.left-s.width-1;
    if(menu.matches('.memo-menu')&&left<8&&right+s.width>innerWidth-8){
      if(!explicit){sub.hidden=true;return;}
      menu.dataset.moreScroll=String(menu.scrollTop);menu.classList.add('memo-submenu-only');const back=document.createElement('button');back.type='button';back.dataset.action='more-back';back.className='memo-submenu-back';back.innerHTML=menuGlyph('back')+'<span>返回笔记操作</span>';back.onclick=event=>{event.preventDefault();event.stopPropagation();toggleMore(menu,false);trigger.focus({preventScroll:true});};sub.prepend(back);menu.scrollTop=0;back.focus({preventScroll:true});
    }else{const preferred=preferRight?(right+s.width<=innerWidth-8?right:left):(left>=8?left:right);sub.style.left=Math.max(8,Math.min(innerWidth-s.width-8,preferred))+'px';sub.style.top=Math.max(8,Math.min(innerHeight-s.height-8,r.top))+'px';}
    trigger.setAttribute('aria-expanded','true');
  }
  const FLOAT_KEY='writeboom-float-notes',FLOAT_POS_KEY='writeboom-float-dock-y';let floatIds=[];try{const value=JSON.parse(localStorage.getItem(FLOAT_KEY)||'[]');if(Array.isArray(value))floatIds=[...new Set(value.filter(id=>typeof id==='string'))];}catch{}let floatDockY=null;try{const value=Number(localStorage.getItem(FLOAT_POS_KEY));if(Number.isFinite(value))floatDockY=value;}catch{}
  let floatDock=null,floatOverlay=null,floatCards=null,floatCount=null,floatStatus=null,floatOpen=false,floatUndo=[],floatUndoTimer=0;
  function saveFloat(){try{localStorage.setItem(FLOAT_KEY,JSON.stringify(floatIds));}catch{}}
  function dockY(value){return Math.max(8,Math.min(innerHeight-64,value));}
  function positionFloatDock(){if(!floatDock)return;const y=dockY(floatDockY==null?innerHeight/2-26:floatDockY);floatDock.style.top=y+'px';}
  function floatUndoButton(){return floatOverlay?floatOverlay.querySelector('#floatUndo'):null;}
  function showFloatUndo(){const b=floatUndoButton();if(!b)return;b.hidden=false;clearTimeout(floatUndoTimer);floatUndoTimer=setTimeout(()=>{b.hidden=true;if(!floatIds.length)closeFloat();},6000);}
  function hideFloatUndo(){const b=floatUndoButton();if(b)b.hidden=true;clearTimeout(floatUndoTimer);}
  function ensureFloat(){
    if(floatDock)return;
    floatDock=document.createElement('div');floatDock.className='float-dock';floatDock.innerHTML='<button type="button" aria-label="展开浮窗" title="展开浮窗"><i></i><i></i><i></i></button>';
    floatOverlay=document.createElement('div');floatOverlay.className='float-overlay';
    floatOverlay.innerHTML='<section class="float-panel" role="dialog" aria-label="浮窗笔记"><header class="float-head"><strong id="floatCount"></strong><nav><button type="button" id="floatUndo" hidden>撤销</button><button type="button" id="floatCopy">复制全部</button><button type="button" id="floatClear">清空</button></nav></header><div class="float-cards" id="floatCards"></div><p class="float-status" id="floatStatus" role="status"></p></section>';
    document.body.append(floatDock,floatOverlay);
    floatCards=floatOverlay.querySelector('#floatCards');floatCount=floatOverlay.querySelector('#floatCount');floatStatus=floatOverlay.querySelector('#floatStatus');
    const dockButton=floatDock.querySelector('button');let dockDrag=null,dockMoved=false;
    dockButton.addEventListener('mousedown',event=>{if(event.button!==0)return;dockDrag={y:event.clientY,start:floatDock.getBoundingClientRect().top};dockMoved=false;event.preventDefault();});
    document.addEventListener('mousemove',event=>{if(!dockDrag)return;const y=dockY(dockDrag.start+event.clientY-dockDrag.y);floatDockY=y;floatDock.style.top=y+'px';if(Math.abs(event.clientY-dockDrag.y)>4)dockMoved=true;});
    document.addEventListener('mouseup',()=>{if(!dockDrag)return;dockDrag=null;floatDockY=dockY(parseFloat(floatDock.style.top)||innerHeight/2-26);try{localStorage.setItem(FLOAT_POS_KEY,String(floatDockY));}catch{}if(!dockMoved){floatOpen=true;renderFloat();}dockMoved=false;});
    floatOverlay.addEventListener('wheel',event=>{if(!floatOpen||!event.target.closest('.float-cards'))return;event.preventDefault();if(floatCards.scrollHeight>floatCards.clientHeight+1)floatCards.scrollTop+=event.deltaY;},{passive:false});
    floatOverlay.addEventListener('mousedown',event=>{if(event.target===floatOverlay)closeFloat();});
    floatOverlay.querySelector('#floatCopy').onclick=()=>copyValue(floatIds.map(id=>note(id)?.content||'').filter(Boolean).join('\n\n---\n\n'));
    floatOverlay.querySelector('#floatUndo').onclick=()=>{if(!floatUndo.length)return;floatIds=floatUndo.slice();floatUndo=[];hideFloatUndo();saveFloat();floatOpen=true;renderFloat();api.toast('撤销成功');};
    floatOverlay.querySelector('#floatClear').onclick=()=>{const count=floatIds.length;if(!count)return;floatUndo=floatIds.slice();floatIds=[];saveFloat();floatOpen=true;renderFloat();showFloatUndo();api.toast('已清空浮窗中的 '+count+' 条笔记');};
  }
  function closeFloat(){floatOpen=false;renderFloat();}
  function renderFloat(){
    ensureFloat();floatIds=floatIds.filter(id=>{const m=note(id);return m&&!m.deleted;});saveFloat();
    const open=floatOpen&&(floatIds.length>0||floatUndo.length>0);
    floatDock.classList.toggle('show',!open&&floatIds.length>0);floatOverlay.classList.toggle('show',open);positionFloatDock();
    floatCount.textContent=floatIds.length+'条笔记';floatCards.replaceChildren();
    for(const id of floatIds){const m=note(id);if(!m)continue;const text=String(m.content||'').replace(/\s+/g,' ').trim()||'图片笔记',preview=esc(text).replace(/(^|\s)(#[^\s#]+)/g,'$1<span class="tag">$2</span>');const card=document.createElement('article');card.className='float-card';card.dataset.floatId=id;card.innerHTML=`<span class="text">${preview}</span><button type="button" class="remove" aria-label="移出浮窗" title="移出浮窗">×</button>`;card.onclick=()=>{closeFloat();openDetail(id);};card.querySelector('.remove').onclick=e=>{e.stopPropagation();floatIds=floatIds.filter(x=>x!==id);saveFloat();renderFloat();};floatCards.append(card);}
    if(!floatIds.length){const p=document.createElement('p');p.className='float-empty';p.textContent='浮窗里还没有笔记';floatCards.append(p);}
  }
  function addFloat(id){if(!note(id))return;api.closeMenu?.();floatUndo=[];hideFloatUndo();if(!floatIds.includes(id)){if(floatIds.length>=7){api.toast('浮窗内笔记已满，最多支持 7 条笔记，整理一下再添加吧');return;}floatIds.push(id);}saveFloat();floatOpen=true;renderFloat();}
  window.addEventListener('resize',()=>positionFloatDock());
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&floatOpen)closeFloat();});
  function buildNoteMenu(menu,m){
    menu.replaceChildren();menu.dataset.refined='true';
    const add=(root,action,label,glyph)=>{const b=document.createElement('button');b.type='button';b.dataset.action=action;b.innerHTML=(glyph?menuGlyph(glyph):'')+`<span>${label}</span>`;root.append(b);return b;};
    if(!m.deleted){
      add(menu,'share','分享','share');
      add(menu,'edit','编辑','edit');add(menu,'copy','复制','copy');menu.append(document.createElement('hr'));
      if(window.memoDesktop?.expandWriting){
        if(window.MemoCore.isDocument(m))add(menu,'demote','移回短笔记','compactWriting');
        else add(menu,'expand-writing','展开写作','expandWriting');
      }
      add(menu,'pin',m.pinned?'取消置顶':'置顶',m.pinned?'pinOff':'pin');
      const star=add(menu,'star',m.starred?'取消收藏':'收藏','star');star.setAttribute('aria-pressed',String(!!m.starred));
      add(menu,'related','相关笔记','linkedMemo');if(window.memoDesktop&&String(m.content||'').trim()){add(menu,'ai-insight','AI 洞察','insight');add(menu,'ask-ai','询问 AI','chat');}add(menu,'discover','发现相关记录','sparkles');add(menu,'annotate','批注','quote');
    }else add(menu,'restore','恢复笔记','refresh');
    const more=add(menu,'more','更多','ellipsis');more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-expanded','false');more.insertAdjacentHTML('beforeend',icon('next').replace('class="bi ','class="more-chevron bi '));
    const sub=document.createElement('div');sub.className='memo-more-menu';sub.setAttribute('role','menu');sub.setAttribute('aria-label','更多笔记操作');sub.hidden=true;
    if(!m.deleted){if(window.memoDesktop){add(sub,'window','新窗口打开','window');add(sub,'float','加入浮窗','float');}add(sub,'copy-link','复制链接','link');sub.append(document.createElement('hr'));}
    add(sub,'history','历史版本','history');if(!m.deleted)add(sub,'change-date','修改日期','calendar');menu.append(sub);
    more.onpointerenter=()=>toggleMore(menu,true,false,false);
    if(!m.deleted)add(menu,'delete','删除','delete').className='danger';else add(menu,'purge','永久删除','delete').className='danger';
    const meta=document.createElement('div');meta.className='menu-meta';
    const count=document.createElement('span');count.textContent=`字数统计: ${api.wordCount(m)}`;
    const edited=document.createElement('span'),stamp=m.updated||m.created;
    edited.textContent=`编辑于 ${menuEditedDate(stamp)}`;edited.title=cardDate(stamp);
    meta.append(count,edited);sub.append(meta);for(const b of menu.querySelectorAll(':scope>button'))if(b!==more)b.onpointerenter=()=>toggleMore(menu,false);
  }


  const shortDate=value=>{const d=new Date(value),pad=n=>String(n).padStart(2,'0');return `${d.getMonth()+1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;};
  const tokenText=text=>String(text).replace(/(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]+|https?:\/\/[^/\s]+\/mine\/\?[^\s<>]*memo_id=[a-zA-Z0-9_-]+/g,'关联笔记');
  function row(m,{label='',open=openDetail}={}){
    const b=document.createElement('button');b.className='related-choice';b.type='button';
    const tags=MemoCore.tagsOf(m.content).slice(0,3).map(tag=>'#'+tag).join(' '),meta=m.missing?(label||'引用暂不可用'):[label||shortDate(m.created),tags,m.deleted?'在回收站中':''].filter(Boolean).join(' · ');
    const small=document.createElement('small');small.textContent=meta||'';
    const text=document.createElement('span');text.textContent=tokenText(title(m));b.append(small,text);b.disabled=!!m.missing;b.onclick=()=>open(m.id);return b;
  }
  function emptyNote(root,text){const p=document.createElement('p');p.className='detail-empty';p.textContent=text;root.append(p);}
  let detailEditSession=null;
  function startDetailEditing(m){
    if(detailEditSession&&api.editingId()){api.toast('请先保存或取消当前编辑');return false;}
    detailEditSession=null;
    const section=$('#dialog .note-detail'),card=section?.dataset.detailId===m.id?section.querySelector('.detail-current-card'):section?.querySelector(`[data-relation-id="${CSS.escape(m.id)}"]`);if(!card)return false;
    const saved=captureDetail(),scroller=card.closest('.detail-primary-scroll,#detailTabContent'),scrollTop=scroller?.scrollTop||0,slot=document.createElement('div');slot.id='detailEditSlot';slot.dataset.editSlot=m.id;card.append(slot);
    const hiddenChildren=[...card.children].filter(child=>child!==slot&&!child.matches('.detail-card-head,.relation-card-head')&&!child.hidden);hiddenChildren.forEach(child=>child.hidden=true);
    if(!api.edit(m)&&!api.isEditingId(m.id)){slot.remove();hiddenChildren.forEach(child=>child.hidden=false);return false;}if(api.editingId()!==m.id)api.restoreInlineDraft?.(m.id);
    detailEditSession=saved;
    section.querySelectorAll('button').forEach(button=>{if(!button.closest('#composer'))button.disabled=true;});
    if($('#composer').parentElement!==slot)slot.append($('#composer'));$('#composer').hidden=false;$('#editor').focus({preventScroll:true});if(scroller)scroller.scrollTop=scrollTop;return true;
  }
  function finishDetailEdit(){if(!detailEditSession)return;const saved=detailEditSession;detailEditSession=null;openDetail(saved.id,saved.tab,true,saved);}
  function shareFromDetail(m){const saved=captureDetail();if(!saved){openShareImage(m,api);return;}saved.returnContext={origin:detailOrigin,trail:[...detailTrail]};detailOrigin=null;detailTrail.length=0;openShareImage(m,api,{onClose:()=>openDetail(saved.id,saved.tab,true,saved)});}
  function openDatePicker(m,anchor){
    if(!m||m.deleted||api.busy())return;
    document.getElementById('detailDatePicker')?.remove();
    const section=$('#dialog[open] .note-detail'),detail=!!section&&section.dataset.detailId===m.id;
    const pad=n=>String(n).padStart(2,'0');
    const keyOf=value=>{const d=new Date(value);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
    const initial=new Date(m.created),base=Number.isFinite(initial.getTime())?initial:new Date();
    let selected=new Date(base.getFullYear(),base.getMonth(),base.getDate());
    let month=new Date(selected.getFullYear(),selected.getMonth(),1);
    let timeValue=`${pad(base.getHours())}:${pad(base.getMinutes())}`;
    const picker=document.createElement('section');
    picker.id='detailDatePicker';picker.className='detail-date-picker';picker.setAttribute('popover','auto');picker.setAttribute('role','dialog');picker.setAttribute('aria-label','修改笔记日期');
    document.body.append(picker);
    const close=(focus=true)=>{if(picker.matches(':popover-open'))picker.hidePopover();picker.remove();if(focus&&anchor?.isConnected)anchor.focus({preventScroll:true});};
    picker.addEventListener('toggle',()=>{if(!picker.matches(':popover-open'))picker.remove();});
    picker.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}});
    const draw=()=>{
      const year=month.getFullYear(),monthIndex=month.getMonth(),first=new Date(year,monthIndex,1),offset=first.getDay(),days=new Date(year,monthIndex+1,0).getDate(),today=keyOf(new Date()),selectedKey=keyOf(selected);
      let cells='';
      for(let i=0;i<42;i++){
        const day=i-offset+1,date=new Date(year,monthIndex,day),key=keyOf(date),outside=date.getMonth()!==monthIndex,isSelected=key===selectedKey,isToday=key===today;
        cells+=`<button type="button" class="detail-date-day${outside?' other':''}${isSelected?' selected':''}${isToday?' today':''}" data-detail-date="${key}" aria-label="${key}" aria-pressed="${isSelected}" ${outside?'tabindex="-1"':''}>${date.getDate()}</button>`;
      }
      picker.innerHTML=`<header class="detail-date-head"><div><strong>修改日期</strong><span>${year}年 ${monthIndex+1}月</span></div><div class="detail-date-nav"><button type="button" data-detail-date-nav="-1" aria-label="上个月">‹</button><button type="button" data-detail-date-nav="1" aria-label="下个月">›</button></div></header><div class="detail-date-week">${['日','一','二','三','四','五','六'].map(day=>`<span>${day}</span>`).join('')}</div><div class="detail-date-grid" role="grid" aria-label="${year}年 ${monthIndex+1}月">${cells}</div><label class="detail-date-time"><span>时间</span><input id="detailDateTime" type="time" value="${timeValue}" step="60" aria-label="笔记时间"></label><p class="detail-date-status" id="detailDateStatus" role="status"></p><footer class="detail-date-actions"><button type="button" id="detailDateCancel">取消</button><button type="button" id="detailDateSave" class="primary-button">保存</button></footer>`;
      picker.querySelectorAll('[data-detail-date-nav]').forEach(button=>button.onclick=()=>{month.setMonth(month.getMonth()+Number(button.dataset.detailDateNav));draw();});
      picker.querySelectorAll('[data-detail-date]').forEach(button=>button.onclick=()=>{const [y,mo,da]=button.dataset.detailDate.split('-').map(Number);selected=new Date(y,mo-1,da);month=new Date(y,mo-1,1);draw();requestAnimationFrame(()=>picker.querySelector('.detail-date-day.selected')?.focus({preventScroll:true}));});
      $('#detailDateTime').oninput=event=>{timeValue=event.target.value;};$('#detailDateCancel').onclick=()=>close();
      $('#detailDateSave').onclick=async()=>{
        if(api.busy())return;
        const status=$('#detailDateStatus');
        if(!/^\d{2}:\d{2}$/.test(timeValue)){status.textContent='请选择有效时间';return;}
        const [hours,minutes]=timeValue.split(':').map(Number),created=new Date(selected.getFullYear(),selected.getMonth(),selected.getDate(),hours,minutes,0,0);
        if(!Number.isFinite(created.getTime())){status.textContent='请选择有效日期';return;}
        const desired=MemoCore.clone(api.state()),target=desired.memos.find(item=>item.id===m.id);
        if(!target||target.deleted){status.textContent='笔记已移入回收站，请先恢复';return;}
        const saved=captureDetail(),save=$('#detailDateSave'),cancel=$('#detailDateCancel');save.disabled=cancel.disabled=true;status.textContent='正在保存…';
        target.created=created.toISOString();target.updated=new Date().toISOString();
        try{
          if(!await api.commit(desired)){status.textContent='未保存，请重试';return;}
          close(false);
          if(detail){if(saved)openDetail(saved.id,saved.tab,true,saved);else openDetail(m.id,$('#detailTabContent')?.dataset.relationView||'auto');}
          else{api.render();const button=document.querySelector(`#memos [data-id="${CSS.escape(m.id)}"] .memo-menu-button`);button?.focus({preventScroll:true});}
          api.toast('笔记日期已修改');
        }catch(error){status.textContent='保存失败：'+error.message;}
        finally{if(picker.isConnected){save.disabled=false;cancel.disabled=false;}}
      };
    };
    draw();
    picker.showPopover();
    const position=()=>{const rect=anchor?.getBoundingClientRect(),width=picker.offsetWidth||300,height=picker.offsetHeight||360;const left=rect?(rect.left<=12?12:Math.min(innerWidth-width-8,rect.left)):Math.max(8,(innerWidth-width)/2);let top=rect?rect.bottom+6:12;if(top+height>innerHeight-8)top=Math.max(8,(rect?.top||innerHeight)-height-6);picker.style.left=left+'px';picker.style.top=top+'px';};
    position();requestAnimationFrame(()=>{position();picker.querySelector('.detail-date-day.selected')?.focus({preventScroll:true});});
  }
  const RELATED_FEEDBACK_KEY='fomo-related-feedback-v1';
  function relatedFeedback(){try{const rows=JSON.parse(localStorage.getItem(RELATED_FEEDBACK_KEY)||'[]');return Array.isArray(rows)?rows.filter(r=>Array.isArray(r)&&r.length===4&&r.every(v=>typeof v==='string')).slice(-2000):[];}catch{return [];}}
  const relatedPair=(a,b)=>[a.id,String(a.updated||a.created),b.id,String(b.updated||b.created)];
  const isDismissed=(a,b,rows=relatedFeedback())=>{if(!a||!b)return false;const key=relatedPair(a,b);return rows.some(r=>r.every((v,i)=>v===key[i]));};
  function storeRelatedFeedback(rows){localStorage.setItem(RELATED_FEEDBACK_KEY,JSON.stringify(rows.slice(-2000)));discoveryCache.clear();}
  function dismissRelated(a,b){const key=relatedPair(a,b),rows=relatedFeedback();if(!isDismissed(a,b,rows))storeRelatedFeedback([...rows,key]);return ()=>storeRelatedFeedback(relatedFeedback().filter(r=>!r.every((v,i)=>v===key[i])));}
  function restoreRelated(a){const rows=relatedFeedback(),own=rows.filter(r=>r[0]===a.id),remaining=rows.filter(r=>r[0]!==a.id);if(own.length)storeRelatedFeedback(remaining);return own.length;}
  function openRelationMenu(trigger){
    const m=note(trigger.dataset.relationMenu),section=trigger.closest('.note-detail');if(!m||!section)return;
    let menu=section.querySelector('#relationActions');if(!menu){menu=document.createElement('div');menu.id='relationActions';menu.className='detail-actions-menu relation-actions-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','关联笔记操作');menu.setAttribute('popover','auto');section.append(menu);}
    if(menu.matches(':popover-open')&&menu.dataset.relationTarget===m.id){menu.hidePopover();return;}
    section.querySelectorAll('[data-relation-menu][aria-expanded=true]').forEach(button=>button.setAttribute('aria-expanded','false'));
    menu.dataset.relationTarget=m.id;menu.replaceChildren();
    const close=()=>{if(menu.isConnected&&menu.matches(':popover-open'))menu.hidePopover();};
    const add=(action,label,run)=>{const b=document.createElement('button');b.type='button';b.dataset.relationAction=action;b.setAttribute('role','menuitem');b.textContent=label;b.onclick=async()=>{if(api.busy())return;close();try{await run();}catch(error){api.toast(error.message);}};menu.append(b);return b;};
    const refresh=()=>{const saved=captureDetail();if(saved)openDetail(saved.id,saved.tab,true,saved);};
    if(!m.deleted){
      add('edit','编辑',()=>startDetailEditing(m));
      add('pin',m.pinned?'取消置顶':'置顶',async()=>{const desired=MemoCore.clone(api.state()),target=desired.memos.find(item=>item.id===m.id);target.pinned=!target.pinned;if(await api.commit(desired))refresh();});
      add('related','相关笔记',()=>openDetail(m.id));
      if(section.dataset.relationView==='similar'){const source=note(section.dataset.detailId);if(source&&!source.deleted&&source.id!==m.id)add('dismiss-related','标记为不相关',()=>{const undo=dismissRelated(source,m);refresh();api.toast('已隐藏此条推荐，原笔记未修改',()=>{undo();if(document.querySelector('.note-detail')?.dataset.detailId===source.id)refresh();return true;});});}

      menu.append(document.createElement('hr'));
      add('share','生成分享图',()=>shareFromDetail(m));
      add('copy-link','复制链接',()=>copyReference(m));
      add('annotate','批注',()=>api.annotate(m.id));
      add('delete','删除',async()=>{if(api.editingId()===m.id){api.toast('请先保存或取消这条笔记的编辑');return;}const before=MemoCore.clone(api.state());if(await api.commit(MemoCore.batch(before,[m.id],'delete'))){const after=MemoCore.clone(api.state());refresh();api.toast('已移入回收站',async()=>{const result=await api.undo(before,after);if(result!==false)refresh();return result;});}}).className='danger';
    }else add('detail','查看详情',()=>openDetail(m.id));
    const meta=document.createElement('div');meta.className='menu-meta';meta.innerHTML='<span>字数统计: '+api.wordCount(m)+'</span><span>编辑于 '+esc(menuEditedDate(m.updated||m.created))+'</span>';const info=document.createElement('details'),infoTitle=document.createElement('summary');info.className='menu-info-disclosure';infoTitle.textContent='笔记信息';info.append(infoTitle,meta);menu.append(info);
    trigger.setAttribute('aria-controls',menu.id);trigger.setAttribute('aria-expanded','true');menu.ontoggle=()=>{trigger.setAttribute('aria-expanded',String(menu.matches(':popover-open')));};
    menu.showPopover();const anchor=trigger.getBoundingClientRect(),rect=menu.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-rect.width-8,anchor.right-rect.width))+'px';menu.style.top=Math.max(8,Math.min(innerHeight-rect.height-8,anchor.bottom+4))+'px';menu.querySelector('button')?.focus({preventScroll:true});
    menu.onkeydown=e=>{const buttons=[...menu.querySelectorAll('button,summary')],index=buttons.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();trigger.focus({preventScroll:true});}};
  }
  function appendGroup(root,label,rows){
    if(!rows.length)return;
    root=referenceGroup(root,label+' '+rows.length,label.includes('引用')&&api.state().display.collapseReferences);
    const heading=document.createElement('h3');heading.textContent=label+' '+rows.length;root.append(heading);
    for(const m of rows)root.append(row(m));
  }
  const detailTrail=[];
  let detailOrigin=null;
  const scrollSelectors=['#dialogBody','.detail-primary-scroll','#detailTabContent'];
  const detailScroll=el=>el?.closest('[hidden]')?Number(el.dataset.savedScroll)||0:el?.scrollTop||0;
  function captureDetail(){
    const section=$('#dialog[open] .note-detail');if(!section)return null;
    section.saveTabPosition?.();
    const focus=document.activeElement;
    return {id:section.dataset.detailId,tab:section.dataset.relationView||'similar',hideSharedTags:section.dataset.hideSharedTags==='true',expandedRelations:[...(section.expandedRelations||[])],
      tabPositions:JSON.parse(JSON.stringify(section.tabPositions||{})),relatedResult:section.relatedResult?JSON.parse(JSON.stringify(section.relatedResult)):null,
      scroll:scrollSelectors.map(selector=>detailScroll($(selector))),
      bodies:[...section.querySelectorAll('.relation-body')].map(detailScroll),
      folds:[...section.querySelectorAll('.reference-fold')].map(group=>group.open),
      focus:section.contains(focus)?{panel:focus.closest('[role=region]')?.id,id:focus.id,reference:focus.dataset.memoId,relation:focus.dataset.relationOpen,provenance:!!focus.closest('#detailProvenance')}:null};
  }
  function restoreDetail(entry){
    const section=$('#dialog .note-detail');
    const apply=()=>{
      if(!$('#dialog').open||$('#dialog .note-detail')!==section||(section.dataset.relationView||'similar')!==entry.tab)return;
      section.querySelectorAll('.reference-fold').forEach((group,index)=>{group.open=!!entry.folds?.[index];});
      const target=entry.focus,scope=target?.panel?document.getElementById(target.panel):section;
      const focus=target&&(target.id?document.getElementById(target.id):target.provenance?$('#detailProvenance button'):
        target.reference?scope.querySelector(`[data-memo-id="${CSS.escape(target.reference)}"]`):target.relation?scope.querySelector(`[data-relation-open="${CSS.escape(target.relation)}"]`):null);
      if(focus&&!focus.disabled)focus.focus({preventScroll:true});
      scrollSelectors.forEach((selector,index)=>{const el=$(selector);if(el){el.dataset.savedScroll=entry.scroll[index];el.scrollTop=entry.scroll[index];}});
      section.querySelectorAll('.relation-body').forEach((body,index)=>{body.dataset.savedScroll=entry.bodies[index]||0;body.scrollTop=entry.bodies[index]||0;});
    };
    apply();requestAnimationFrame(apply);
  }
  function restoreDetailOrigin(){
    if($('#dialog').open)return;
    if(detailEditSession){detailEditSession=null;api.render();}
    const origin=detailOrigin;detailOrigin=null;detailTrail.length=0;
    if(!origin||origin.context!==api.context()||origin.editing!==api.editingId())return;
    if(origin.resume)origin.resume();else if(origin.focus?.isConnected&&!origin.focus.disabled)origin.focus.focus({preventScroll:true});
    $('#memos').scrollTop=origin.scroll;
    window.scrollTo({left:origin.left,top:origin.top,behavior:'instant'});
  }
  function openDetail(id,tab='auto',back=false,restore=null,resume=null){
    if(detailEditSession&&api.editingId()){api.toast('请先保存或取消当前编辑');return;}
    // Entering a note from "关联自" or an inline reference means the user is
    // following a backlink, so the app opens the target on its "被引用" view.
    // Legacy callers still use "links"; normalise it before choosing tabs.
    if(tab==='links')tab='quoted';
    document.getElementById('detailDatePicker')?.remove();
    const m=note(id);if(!m){api.toast('原笔记暂不可用，引用仍然保留');return;}id=m.id;
    const previous=captureDetail();
    if(!previous){
      detailTrail.length=0;
      if(restore?.returnContext){detailTrail.push(...restore.returnContext.trail);detailOrigin=restore.returnContext.origin;}
      else detailOrigin={context:api.context(),editing:api.editingId(),scroll:$('#memos').scrollTop,left:scrollX,top:scrollY,focus:document.activeElement,resume:resume||api.detailReturn?.()};
    }else if(previous.id!==id&&!back)detailTrail.push(previous);
    else if(previous.id===id&&!restore)restore={...previous,tab};
    const links=MemoCore.relationships(api.state().memos,id),groups=relationGroups(links);
    const incoming=[...new Map([...groups.annotations,...groups.incoming].map(n=>[n.id,n])).values()];
    const related=MemoCore.related(api.state().memos,id).slice(0,20),hasText=!m.deleted&&!MemoCore.isDocument(m)&&String(m.content||'').trim(),initialMode=hasText?'内容词项、标签、引用':'标签、引用',restoredRelated=restore?.relatedResult?.anchorUpdated===m.updated?restore.relatedResult:null,largeRelated=hasText&&!restoredRelated?largeLocalRelations(id):null,defaultRelated=hasText&&!largeRelated&&!restoredRelated?MemoCore.recommendMemos(api.state().memos.filter(n=>!n.deleted&&!MemoCore.isDocument(n)),id,{limit:20,minimum:.12,strictContent:true}):hasText?related.filter(x=>!MemoCore.isDocument(x.memo)):related,initialRelated=restoredRelated?restoredRelated.ids.map(id=>note(id)).filter(n=>n&&!n.deleted&&!MemoCore.isDocument(n)):defaultRelated.map(item=>item.memo);
    const tabs=[];
    if(tab==='similar')tabs.push({key:'similar',label:'相关',count:initialRelated.length,notes:initialRelated});
    if(groups.outgoing.length)tabs.push({key:'quote',label:'引用',count:groups.outgoing.length,notes:groups.outgoing});
    if(incoming.length)tabs.push({key:'quoted',label:'被引用',count:incoming.length,notes:incoming});
    if(!tabs.length)tabs.push({key:'similar',label:'相关',count:initialRelated.length,notes:initialRelated});
    if(!tabs.some(item=>item.key===tab))tab=groups.outgoing.length?'quote':(incoming.length?'quoted':'similar');
    const relationHeading='';
    api.modal('笔记详情',`<section class="note-detail" data-detail-id="${m.id}">
      <div class="detail-primary">
        <div class="detail-section-row"><h3 class="detail-section-label">当前笔记</h3></div>
        <div class="detail-primary-scroll" id="detailCurrentScroll" tabindex="0">
        <article class="detail-current-card">
        <div class="detail-card-head"><time class="detail-meta" datetime="${m.created}">${esc(cardDate(m.created))}${m.deleted?' · 在回收站中':''}</time><span class="note-origin">${sourceLabel(m)}</span><button id="detailActionsToggle" type="button" aria-label="当前笔记操作" aria-haspopup="menu" aria-controls="detailActions" aria-expanded="false">···</button></div>
        ${m.annotationOf?'<div class="detail-provenance" id="detailProvenance"></div>':''}
        ${m.deleted?'<p class="detail-source-status" id="detailTrashStatus">笔记位于回收站，恢复后可继续编辑。</p>':''}
        <div class="memo-content">${api.rich(m)}</div>
        <div class="detail-images">${m.images.map((src,i)=>`<button data-detail-image="${i}" aria-label="查看图片 ${i+1}"><img src="${src}" alt="笔记图片 ${i+1}"></button>`).join('')}</div>${m.audio?`<audio class="detail-audio" controls preload="metadata" src="${m.audio}" aria-label="笔记语音"></audio>`:""}${m.video?`<video class="detail-video" controls preload="metadata" src="${m.video}" aria-label="笔记视频"></video>`:""}
        <div id="detailActions" class="detail-tools detail-actions-menu" role="menu" aria-label="当前笔记操作" popover="auto"><button id="detailShare"><span class="detail-tool-icon" data-icon="share"></span>分享</button>${!m.deleted?'<button id="detailEdit"><span class="detail-tool-icon" data-icon="edit"></span>编辑</button>':''}<button id="detailCopy"><span class="detail-tool-icon" data-icon="copy"></span>复制</button><hr>${window.memoDesktop?'<button id="detailWindow">新窗口打开</button>':''}${!m.deleted?'<button id="detailPin">'+(m.pinned?'取消置顶':'置顶')+'</button><button id="detailFloat">加入浮窗</button>':''}${!m.deleted&&String(m.content||'').trim()&&window.memoDesktop?'<button id="detailInsight">AI 洞察</button>':''}<button id="detailRelated">相关笔记</button><button id="detailCopyLink">复制链接</button>${!m.deleted?'<button id="detailAnnotate">'+(api.legacyDraft(id)?'恢复批注草稿':'批注')+'</button>':''}<button id="detailMore" data-action="more" aria-haspopup="menu" aria-expanded="false">更多 ${icon('next').replace('class="bi ','class="more-chevron bi ')}</button><div class="memo-more-menu detail-more-menu" role="menu" aria-label="更多笔记操作" hidden><button id="detailHistory">历史版本</button>${!m.deleted?'<button id="detailChangeDate">修改日期</button>':''}<div class="menu-meta"><span>字数统计: ${api.wordCount(m)}</span><span>编辑于 ${esc(menuEditedDate(m.updated||m.created))}</span></div></div>${!m.deleted?'<button id="detailDelete" class="danger">删除</button>':''}</div>
        <div id="annotationList"></div>
        </article>
        </div>
      </div>
      <aside class="detail-relations"${tabs.length?'':' hidden'}>
        <div id="detailRelationHeader" class="memo-detail-header"></div>
        <div id="detailTabContent" class="detail-tab-content" role="tabpanel" tabindex="0"></div>
      </aside>
    </section>`);
    $('#dialog').classList.remove('has-relations','single-pane');
    $('#dialog').classList.add('note-detail-dialog',tabs.length?'has-relations':'single-pane');
    const header=$('#dialog .dialog-header');header.querySelector('#detailBack')?.remove();header.querySelector('.detail-switcher')?.remove();
    if(detailTrail.length){const b=document.createElement('button');b.id='detailBack';b.type='button';b.setAttribute('aria-label','返回上一条笔记');b.innerHTML=icon('back');b.onclick=()=>{let previous=detailTrail.pop();while(previous&&!note(previous.id))previous=detailTrail.pop();if(previous)openDetail(previous.id,previous.tab,true,previous);else{b.remove();api.toast('之前的笔记暂不可用');}};header.prepend(b);}
    const switcher=document.createElement('div');switcher.className='detail-switcher';switcher.innerHTML='<button id="detailSwitch" type="button" aria-haspopup="menu" aria-expanded="false">↻ <span>切换内容</span></button><div class="detail-tabs" id="detailTabs" role="menu" aria-label="切换内容" hidden></div>';header.insertBefore(switcher,header.querySelector('#closeDialog'));switcher.hidden=tabs.length<=1;const switchButton=switcher.querySelector('#detailSwitch'),switchMenu=switcher.querySelector('#detailTabs');switchButton.onclick=event=>{switchMenu.hidden=!switchMenu.hidden;switchButton.setAttribute('aria-expanded',String(!switchMenu.hidden));if(!switchMenu.hidden&&event.detail===0)switchMenu.querySelector('[aria-checked=true]')?.focus();};switcher.addEventListener('keydown',event=>{if(switchMenu.hidden)return;if(event.key==='Escape'){event.preventDefault();event.stopPropagation();switchMenu.hidden=true;switchButton.setAttribute('aria-expanded','false');switchButton.focus();return;}if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){const items=[...switchMenu.querySelectorAll('[role=menuitemradio]')],index=items.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;event.preventDefault();items[next]?.focus();}});const detailDialog=$('#dialog');detailDialog.detailSwitchController?.abort();const switchController=new AbortController();detailDialog.detailSwitchController=switchController;detailDialog.addEventListener('click',event=>{if(!switchMenu.hidden&&!switcher.contains(event.target)){switchMenu.hidden=true;switchButton.setAttribute('aria-expanded','false');}},{signal:switchController.signal});detailDialog.addEventListener('close',()=>{if(!detailDialog.open)switchController.abort();},{signal:switchController.signal});
    const relationSection=$('.note-detail');let relatedMode=restoredRelated?'上次 '+restoredRelated.mode:largeRelated?'标签、引用 · 正在计算内容关系':initialMode,relatedRequest=null,relatedIndexed=restoredRelated?.indexed||0;relationSection.relatedResult=restoredRelated;const detailRelatedStatus=()=>$('#detailRelationHeader .relation-hint');
    relationSection.expandedRelations=new Set(restore?.expandedRelations||relationSection.expandedRelations||[]);
    const attachRelationLinks=()=>{
      document.querySelectorAll('#detailTabContent [data-relation-menu]').forEach(b=>b.onclick=()=>openRelationMenu(b));
      document.querySelectorAll('#detailTabContent [data-relation-open]').forEach(b=>b.onclick=()=>openDetail(b.dataset.relationOpen,b.matches('.relation-parent,.relation-source')?'quoted':'auto'));
      document.querySelectorAll('#detailTabContent [data-relation-image]').forEach(b=>b.onclick=()=>{const source=note(b.dataset.relationId),index=Number(b.dataset.relationImage);if(source)api.image(source.images[index],source.images,index);});
      document.querySelectorAll('#detailTabContent [data-relation-expand]').forEach(btn=>{
        const id=btn.dataset.relationExpand,body=btn.closest('.relation-card')?.querySelector('.relation-body');if(!body)return;
        const apply=()=>{const expanded=relationSection.expandedRelations.has(id),overflow=body.scrollHeight>240;body.classList.toggle('is-collapsed',overflow&&!expanded);btn.hidden=!expanded&&!overflow;btn.textContent=expanded?'收起':'展开';btn.setAttribute('aria-expanded',String(expanded));};
        btn.onclick=()=>{if(relationSection.expandedRelations.has(id))relationSection.expandedRelations.delete(id);else relationSection.expandedRelations.add(id);apply();};
        requestAnimationFrame(apply);
      });
    };
    relationSection.dataset.hideSharedTags=String(restore?.hideSharedTags===true);
    relationSection.tabPositions=JSON.parse(JSON.stringify(restore?.tabPositions||{}));
    relationSection.saveTabPosition=()=>{
      const key=relationSection.dataset.relationView;if(!key)return;
      const panel=$('#detailTabContent');
      relationSection.tabPositions[key]={scroll:panel.scrollTop,body:$('#dialogBody').scrollTop,
        cards:[...panel.querySelectorAll('[data-relation-id] .relation-body')].map(body=>({id:body.closest('[data-relation-id]').dataset.relationId,scroll:body.scrollTop}))};
    };
    const restoreTabPosition=key=>{
      const position=relationSection.tabPositions[key],panel=$('#detailTabContent');
      for(const body of panel.querySelectorAll('[data-relation-id] .relation-body')){
        body.scrollTop=position?.cards.find(card=>card.id===body.closest('[data-relation-id]').dataset.relationId)?.scroll||0;
      }
      panel.scrollTop=position?.scroll||0;
      if(innerWidth<760)$('#dialogBody').scrollTop=position?.body||0;
    };
    if(!m.deleted){const discovery=document.createElement('button');discovery.type='button';discovery.id='detailDiscover';discovery.textContent='发现相关记录';discovery.className='discovery-link';discovery.onclick=()=>showDiscovery(m.id);$('#dialog .detail-section-row')?.append(discovery);discoveryHint(discovery,id,'发现相关记录');const walk=document.createElement('button');walk.type='button';walk.id='detailWalk';walk.textContent='继续探索';walk.className='discovery-link';walk.onclick=()=>openWalk(id);$('#dialog .detail-section-row')?.append(walk);}
    const selectTab=(key,focus=false,force=false)=>{const selected=tabs.find(item=>item.key===key)||tabs[0];const current=selected?.key||'';if(current!=='similar'&&relatedRequest){window.memoDesktop?.aiSemanticCancel?.(relatedRequest.requestId);relatedRequest=null;}if(relationSection.dataset.relationView===current&&!force){if(focus)$('#detailTabs [aria-selected="true"]')?.focus({preventScroll:true});return;}const relationMenu=$('#relationActions');if(relationMenu?.matches(':popover-open'))relationMenu.hidePopover();const previousRelatedMenu=$('#detailRelatedMenu');if(previousRelatedMenu?.matches(':popover-open'))previousRelatedMenu.hidePopover();relationSection.saveTabPosition();relationSection.dataset.relationView=current;const tabsRoot=$('#detailTabs');tabsRoot.replaceChildren();for(const item of tabs){const b=document.createElement('button');b.type='button';b.className='detail-tab';b.dataset.detailTab=item.key;b.id='detail-tab-'+item.key;b.setAttribute('role','menuitemradio');b.setAttribute('aria-controls','detailTabContent');b.setAttribute('aria-checked',String(item.key===current));b.setAttribute('aria-selected',String(item.key===current));b.tabIndex=0;b.textContent=item.label;b.onclick=()=>{tabsRoot.hidden=true;switchButton.setAttribute('aria-expanded','false');selectTab(item.key);switchButton.focus({preventScroll:true});};tabsRoot.append(b);}if(focus)tabsRoot.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});const content=$('#detailTabContent');content.replaceChildren();content.setAttribute('aria-label',selected?selected.label+'笔记':'笔记关系');if(!selected){$('#detailRelationHeader').replaceChildren();emptyNote(content,'还没有引用、被引用或相关笔记。');return;}const sourceTags=MemoCore.tagsOf(m.content),hideSharedTags=relationSection.dataset.hideSharedTags==='true',feedbackRows=relatedFeedback(),visibleNotes=current==='similar'?selected.notes.filter(item=>!isDismissed(m,item,feedbackRows)&&(!hideSharedTags||!MemoCore.tagsOf(item.content).some(tag=>sourceTags.includes(tag)))):selected.notes;const heading=current==='similar'?`${visibleNotes.length} 条相关笔记`:current==='quote'?`${selected.count} 条引用笔记`:`被 ${selected.count} 条笔记引用`;const relationHeader=$('#detailRelationHeader');relationHeader.innerHTML=current==='similar'?`<h3 class="relation-count">${heading}</h3><div class="relation-meta"><span class="relation-hint" role="status">${/正在计算|未完成/.test(relatedMode)?esc(relatedMode):''}</span><details id="detailRelatedDetails" class="local-ai-meta-details"><summary>匹配详情</summary><p id="detailRelatedMethod">本机 ${esc(relatedMode)}${relatedIndexed?' · 已索引 '+relatedIndexed+' 条':''}，仅供参考</p></details></div><div class="detail-relation-actions"><button id="detailRelatedShare" type="button" aria-label="分享相关笔记" title="生成分享图" ${relatedMode.includes("正在计算")?"disabled":""}>${menuGlyph('share')}</button><button id="detailRelatedMore" type="button" aria-label="相关笔记更多操作" aria-haspopup="menu" aria-expanded="false" title="更多">${icon('ellipsis')}</button></div><div id="detailRelatedMenu" class="detail-related-menu" role="menu" popover="auto"><button id="hideRelatedSameTags" type="button" role="menuitemcheckbox" aria-checked="${hideSharedTags}"><span class="menu-check" aria-hidden="true">${hideSharedTags?'✓':''}</span><span>隐藏同标签笔记</span></button><button id="detailRelatedRestoreDismissed" type="button" role="menuitem" ${relatedFeedback().some(r=>r[0]===m.id)?'':'hidden'}>恢复隐藏的推荐</button>${!m.deleted&&!MemoCore.isDocument(m)&&String(m.content||'').trim()?'<button id="detailRelatedText" type="button" role="menuitem">查找内容关联</button><button id="detailRelatedVector" type="button" role="menuitem">本机语义向量检索</button><button id="detailRelatedReset" type="button" role="menuitem">恢复标签与引用</button>':''}</div>`:`<h3 class="relation-count">${heading}</h3>`;if(current==='similar'){$('#detailRelatedShare').onclick=()=>shareFromDetail(m);const relatedMore=$('#detailRelatedMore'),relatedMenu=$('#detailRelatedMenu');relatedMore.onclick=event=>{if(relatedMenu.matches(':popover-open')){relatedMenu.hidePopover();return;}relatedMenu.showPopover();const a=relatedMore.getBoundingClientRect(),r=relatedMenu.getBoundingClientRect();relatedMenu.style.left=Math.max(8,Math.min(innerWidth-r.width-8,a.right-r.width))+'px';relatedMenu.style.top=Math.max(8,Math.min(innerHeight-r.height-8,a.bottom+4))+'px';relatedMenu.tabIndex=-1;(event.detail===0?relatedMenu.querySelector('button'):relatedMenu).focus({preventScroll:true});};relatedMenu.addEventListener('toggle',()=>relatedMore.setAttribute('aria-expanded',String(relatedMenu.matches(':popover-open'))));$('#hideRelatedSameTags').onclick=()=>{const checked=!$('#hideRelatedSameTags').getAttribute('aria-checked').startsWith('true');relationSection.dataset.hideSharedTags=String(checked);relatedMenu.hidePopover();selectTab(current,false,true);$('#detailRelatedMore')?.focus({preventScroll:true});};$('#detailRelatedRestoreDismissed').onclick=()=>{try{const n=restoreRelated(m);relatedMenu.hidePopover();selectTab(current,false,true);api.toast('已恢复 '+n+' 条隐藏推荐');}catch(e){api.toast('无法恢复本机推荐设置');}};const shortNotes=()=>api.state().memos.filter(x=>!x.deleted&&!MemoCore.isDocument(x));const setRelated=(rows,mode,indexed=0)=>{if(!relationSection.isConnected)return;selected.notes=rows;selected.count=rows.length;relatedMode=mode;relatedIndexed=indexed;relationSection.relatedResult=mode==='标签与引用'?null:{mode,indexed,ids:rows.map(r=>r.id),anchorUpdated:m.updated};selectTab('similar',false,true);};const cancelRelated=()=>{if(relatedRequest){window.memoDesktop?.aiSemanticCancel?.(relatedRequest.requestId);relatedRequest=null;}};const reset=$('#detailRelatedReset'),text=$('#detailRelatedText'),vector=$('#detailRelatedVector');if(reset)reset.onclick=()=>{cancelRelated();relatedMenu.hidePopover();setRelated(related.map(r=>r.memo),'标签与引用');};if(text)text.onclick=()=>{cancelRelated();relatedMenu.hidePopover();const results=MemoCore.recommendMemos(shortNotes(),id,{limit:20,minimum:.12});setRelated(results.map(r=>r.memo),'内容词项、标签与引用');};if(vector)vector.onclick=async()=>{relatedMenu.hidePopover();if(relatedRequest){cancelRelated();vector.textContent='本机语义向量检索';if(detailRelatedStatus())detailRelatedStatus().textContent='本机语义检索已停止；保留现有结果';return;}if(!window.memoDesktop?.aiRelatedSemantic){api.toast('当前版本不支持本机语义模型');return;}const status=detailRelatedStatus();status.textContent='检查本机 Ollama 与 bge-m3 模型…';const request=window.memoDesktop.aiRelatedSemantic(id,p=>{if(!relationSection.isConnected){window.memoDesktop.aiSemanticCancel?.(request.requestId);return;}if(relatedRequest===request&&relationSection.dataset.relationView==='similar'&&detailRelatedStatus())detailRelatedStatus().textContent=p.stage==='index'?'本机向量索引 '+p.indexed+'/'+p.total+' 条 · 再次选择可停止':'检查本机模型…';});relatedRequest=request;vector.textContent='停止本机语义检索';try{const result=await request.result;if(relatedRequest!==request||!relationSection.isConnected)return;if(note(id)?.updated!==m.updated){api.toast('笔记已变化，请重新打开详情');return;}setRelated(result.ids.map(id=>shortNotes().find(m=>m.id===id)).filter(Boolean),'语义向量检索',result.indexed);}catch(e){if(relatedRequest===request&&relationSection.isConnected&&detailRelatedStatus())detailRelatedStatus().textContent='本机向量不可用，保留现有结果。'+String(e.message||e).replace(/^Error invoking remote method.*?Error: /,'');}finally{if(relatedRequest===request){relatedRequest=null;if(vector.isConnected)vector.textContent='本机语义向量检索';}}};}
        if(!visibleNotes.length)emptyNote(content,'暂无符合条件的相关笔记。');for(const item of visibleNotes)content.insertAdjacentHTML('beforeend',relationCard(item));attachRelationLinks();restoreTabPosition(current);};selectTab(tab);if(largeRelated)largeRelated.then(result=>{if(!relationSection.isConnected||!detailDialog.open||relatedRequest||relatedMode!=='标签、引用 · 正在计算内容关系')return;const similar=tabs.find(t=>t.key==='similar');if(!similar)return;similar.notes=result.strict.slice(0,20).map(r=>r.memo);similar.count=similar.notes.length;relatedMode=initialMode;if(relationSection.dataset.relationView==='similar')selectTab('similar',false,true);}).catch(()=>{if(relationSection.isConnected&&detailDialog.open&&relatedMode==='标签、引用 · 正在计算内容关系'){relatedMode='内容计算未完成，仅标签与引用';if(relationSection.dataset.relationView==='similar')selectTab('similar',false,true);}});detailDialog.addEventListener('close',()=>{if(relatedRequest){window.memoDesktop?.aiSemanticCancel?.(relatedRequest.requestId);relatedRequest=null;}},{once:true});
    const glyphMap={edit:'edit',copy:'copy'};document.querySelectorAll('#dialogBody .detail-tool-icon[data-icon]').forEach(el=>{el.innerHTML=menuGlyph(glyphMap[el.dataset.icon]||el.dataset.icon);});
    const actions=$('#detailActions'),actionsToggle=$('#detailActionsToggle');
    actions.querySelectorAll('button').forEach(b=>b.setAttribute('role','menuitem'));
    actionsToggle.onclick=e=>{if(actions.matches(':popover-open')){actions.hidePopover();return;}actions.showPopover();const a=actionsToggle.getBoundingClientRect(),r=actions.getBoundingClientRect();actions.style.left=Math.max(8,Math.min(innerWidth-r.width-8,a.left))+'px';actions.style.top=Math.max(8,Math.min(innerHeight-r.height-8,a.bottom+4))+'px';actions.tabIndex=-1;(e.detail===0?actions.querySelector('button'):actions).focus({preventScroll:true});};
    actions.addEventListener('toggle',()=>actionsToggle.setAttribute('aria-expanded',String(actions.matches(':popover-open'))));
    const more=$('#detailMore'),sub=actions.querySelector('.detail-more-menu');more.onpointerenter=()=>toggleMore(actions,true,true);more.onclick=()=>toggleMore(actions,sub.hidden,true);actions.querySelectorAll(':scope>button:not(#detailMore)').forEach(button=>button.onpointerenter=()=>toggleMore(actions,false));actions.addEventListener('toggle',()=>{if(!actions.matches(':popover-open'))toggleMore(actions,false);});actions.addEventListener('click',e=>{if(e.target.closest('button')!==more&&e.target.closest('button')&&actions.isConnected&&actions.matches(':popover-open'))actions.hidePopover();});
    actions.onkeydown=e=>{const inside=sub.contains(document.activeElement),items=[...(inside?sub:actions).querySelectorAll(inside?'button':':scope>button')],i=items.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}else if(e.key==='ArrowRight'&&document.activeElement===more){e.preventDefault();toggleMore(actions,true,true);sub.querySelector('button')?.focus();}else if(e.key==='ArrowLeft'&&inside){e.preventDefault();toggleMore(actions,false);more.focus();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(inside){toggleMore(actions,false);more.focus();}else{actions.hidePopover();actionsToggle.focus({preventScroll:true});}}};
    const closeActions=()=>{const relationMenu=$('#relationActions');if(relationMenu?.matches(':popover-open'))relationMenu.hidePopover();const relatedMenu=$('#detailRelatedMenu');if(relatedMenu?.matches(':popover-open'))relatedMenu.hidePopover();if(actions.isConnected&&actions.matches(':popover-open'))actions.hidePopover();};$('#dialogBody').onscroll=closeActions;$('.detail-primary-scroll').addEventListener('scroll',closeActions,{passive:true});$('#detailTabContent').addEventListener('scroll',closeActions,{passive:true});
    $('#detailEdit')?.addEventListener('click',()=>startDetailEditing(m));
    $('.detail-current-card .memo-content').ondblclick=event=>{if(!event.target.closest('a,button,[contenteditable]'))startDetailEditing(m);};
    $('#detailAnnotate')?.addEventListener('click',()=>api.annotate(id));
    $('#detailChangeDate')?.addEventListener('click',()=>openDatePicker(m,actionsToggle));$('#detailDelete')?.addEventListener('click',async()=>{if(api.busy())return;if(api.editingId()===id){api.toast('请先保存或取消这条笔记的编辑');return;}const before=MemoCore.clone(api.state());if(await api.commit(MemoCore.batch(before,[id],'delete'))){const after=MemoCore.clone(api.state());$('#dialog').close();api.toast('已移入回收站',()=>api.undo(before,after));}});$('#detailShare').onclick=()=>shareFromDetail(m);$('#detailHistory').onclick=()=>showHistory(id);$('#detailCopy').onclick=()=>copyValue(memoCopyText(m),memoCopyHTML(m));
    $('#detailWindow')?.addEventListener('click',()=>openWindow(id,false));
    $('#detailPin')?.addEventListener('click',async()=>{if(api.busy())return;const desired=MemoCore.clone(api.state()),target=desired.memos.find(item=>item.id===id);if(!target||target.deleted)return;target.pinned=!target.pinned;if(await api.commit(desired)){const saved=captureDetail();if(saved)openDetail(saved.id,saved.tab,true,saved);}});
    $('#detailFloat')?.addEventListener('click',()=>addFloat(id));const insight=$('#detailInsight');if(insight)insight.onclick=()=>{if(actions.matches(':popover-open'))actions.hidePopover();window.MemoShell?.insightAbout(m.id);};$('#detailRelated').onclick=()=>openDetail(id);$('#detailCopyLink').onclick=()=>copyReference(m);
    document.querySelectorAll('[data-detail-image]').forEach(b=>b.onclick=()=>api.image(m.images[Number(b.dataset.detailImage)],m.images,Number(b.dataset.detailImage)));
    const provenance=$('#detailProvenance');if(provenance){const parent=note(m.annotationOf),b=document.createElement('button');b.type='button';b.innerHTML='<span class="detail-source-label">关联自：</span><span class="ref-arrow" aria-hidden="true">'+icon('external')+'</span>'+(parent?.deleted?'<span class="source-state">回收站</span>':!parent?'<span class="source-state">原笔记暂不可用</span>':'');b.title=parent?sourceSummary(parent):'本地暂时找不到原笔记，引用关系仍保留。';b.setAttribute('aria-label','查看批注来源：'+b.title);b.disabled=!parent||parent.deleted;b.onclick=()=>openDetail(m.annotationOf,'links');provenance.append(b);}
    document.querySelectorAll('[data-relation-open]').forEach(b=>b.onclick=()=>openDetail(b.dataset.relationOpen,b.matches('.relation-parent,.relation-source')?'quoted':'auto'));
    document.querySelectorAll('[data-relation-image]').forEach(b=>b.onclick=()=>{const source=note(b.dataset.relationId),index=Number(b.dataset.relationImage);if(source)api.image(source.images[index],source.images,index);});
    if(restore)restoreDetail(restore);else scrollSelectors.forEach(selector=>{const el=$(selector);if(el)el.scrollTop=0;});
  }
  const sourceSummary=m=>m.missing?'原笔记暂不可用':(m.created?cardDate(m.created).slice(0,10)+': ':'')+tokenText(m.content.trim().replace(/\s+/g,' ')||'图片笔记')+(m.deleted?'（回收站）':'');
  function referenceSources(m){
    return MemoCore.relationships(api.state().memos,m.id).outgoing.map(source=>`<button type="button" class="relation-source${source.missing?' is-missing':''}" ${source.missing?'disabled':'data-relation-open="'+source.id+'"'} title="${esc(sourceSummary(source))}" aria-label="查看引用来源：${esc(sourceSummary(source))}"><span class="ref-arrow" aria-hidden="true">${icon('linkedMemo')}</span><span class="detail-source-summary">${esc(sourceSummary(source))}</span></button>`).join('');
  }
  function relationCard(m,current=false){
    if(m.missing)return `<article class="relation-card is-missing" data-missing-source="${esc(m.id)}"><p class="detail-empty">原笔记暂不可用</p><p class="detail-source-status">本地暂时找不到原笔记，引用关系仍保留。</p></article>`;
    const parentId=m.annotationOf||m.relatedTo,parent=parentId?note(parentId):null,tmp=document.createElement('template');tmp.innerHTML=api.rich(m);
    return `<article class="relation-card${current?' relation-card-current':''}" data-relation-id="${m.id}">
      <div class="relation-card-head"><button class="relation-date" type="button" data-relation-open="${m.id}" aria-label="打开笔记详情"><time datetime="${m.created}">${esc(cardDate(m.created))}${m.deleted?' · 回收站':''}</time></button><button class="relation-more" type="button" data-relation-menu="${m.id}" aria-label="笔记操作" aria-haspopup="menu" aria-expanded="false">···</button></div>
      ${m.annotationOf?`<button class="relation-parent" type="button" ${parent&&!parent.deleted?'data-relation-open="'+parentId+'"':'disabled'} aria-label="查看批注来源：${esc(parent?sourceSummary(parent):'原笔记暂不可用，引用关系仍保留')}" title="${esc(parent?sourceSummary(parent):'本地暂时找不到原笔记，引用关系仍保留。')}"><span class="detail-source-label">关联自：</span><span class="ref-arrow" aria-hidden="true">${icon('external')}</span>${parent?.deleted?'<span class="source-state">回收站</span>':!parent?'<span class="source-state">原笔记暂不可用</span>':''}</button>`:''}
      <div class="relation-body-wrap"><div class="relation-body">${tmp.innerHTML}</div><button class="relation-expand" type="button" data-relation-expand="${m.id}" aria-expanded="false" hidden>展开</button></div>
      ${m.images?.length?`<div class="memo-images">${m.images.map((src,i)=>`<button type="button" data-relation-image="${i}" data-relation-id="${m.id}" aria-label="查看图片 ${i+1}"><img src="${src}" alt="笔记图片 ${i+1}" loading="lazy"></button>`).join('')}</div>`:''}
      ${m.audio?`<audio class="relation-audio" controls preload="metadata" src="${esc(m.audio)}" aria-label="笔记语音"></audio>`:''}
      ${m.video?`<video class="relation-video" controls preload="metadata" playsinline src="${esc(m.video)}" aria-label="笔记视频"></video>`:''}
    </article>`;
  }
  function relatedMarkup(m,links){
    const outgoing=links.outgoing.filter(row=>row.id!==m.annotationOf&&!row.deleted),incoming=[...new Map(links.incoming.map(row=>[row.id,row])).values()];
    if(!outgoing.length&&!incoming.length)return '';
    const collapse=api.state().display?.collapseReferences!==false,simple=outgoing.length+incoming.length<=2&&(outgoing.length===1||incoming.length===1),expanded=relatedExpanded.has(m.id),showRows=!collapse||simple||expanded;
    const counts=[outgoing.length?`引用 ${outgoing.length} 条`:'',incoming.length?`被 ${incoming.length} 条笔记引用`:''].filter(Boolean).join(' · ');
    const relationRow=(item,kind,firstIncoming=false)=>`<button type="button" class="related-memo ${kind==='incoming'?'reference-incoming':''} ${firstIncoming?'reference-group-start':''}" data-related-open="${esc(item.id)}" data-related-kind="${kind}" ${item.missing?'disabled':''} title="${esc(sourceSummary(item))}" aria-label="${esc(sourceSummary(item))}"><span class="ref-arrow" aria-hidden="true">${icon(kind==='incoming'?'backlinkedMemo':'linkedMemo')}</span><span class="related-memo-text">${esc(sourceSummary(item))}</span></button>`;
    let html='<div class="related-memos">';
    if(collapse&&!simple)html+=`<button type="button" class="related-memos-toggle" data-related-toggle="${esc(m.id)}" aria-expanded="${expanded}"><span>${counts}</span>${icon('down')}</button>`;
    if(showRows)html+=`<div class="related-list">${outgoing.map(item=>relationRow(item,'outgoing')).join('')}${incoming.map((item,index)=>relationRow(item,'incoming',index===0&&(!collapse||!simple))).join('')}</div>`;
    return html+'</div>';
  }
  async function startMaterialWriting(ids,startLong=true){
    const chosen=[...new Set(ids)].filter(id=>{const m=note(id);return m&&!m.deleted&&!MemoCore.isDocument(m);});
    if(!chosen.length){api.toast('请选择可用的短笔记');return false;}
    if(chosen.length>200){api.toast('一次最多选择 200 条素材');return false;}
    if(!window.memoDesktop?.newDocument){api.toast('当前环境无法打开写作窗口');return false;}
    try{if(!await window.memoDesktop.newDocument(startLong?{materialIds:chosen}:{startLong:false,references:chosen}))throw Error('暂时无法打开新窗口');return true;}catch(error){api.toast(error.message);return false;}
  }
  let discoveryList=null;const discoveryCache=new Map();
  let largeRelatedList=null,largeRelatedVersion='';const largeRelatedCache=new Map(),relatedVersion=list=>list.map(m=>[m.id,m.updated,m.deleted===true,m.form||''].join('|')).join('\n');
  function largeLocalRelations(id){
    const bridge=window.memoDesktop,list=api.state().memos,anchor=note(id);if(!bridge?.localRelated||list.length<600||!anchor||anchor.deleted)return null;
    const version=relatedVersion(list);if(largeRelatedList!==list||largeRelatedVersion!==version){for(const e of largeRelatedCache.values())if(e.pending)bridge.localRelatedCancel?.(e.request.requestId).catch(()=>{});largeRelatedCache.clear();largeRelatedList=list;largeRelatedVersion=version;}
    const cached=largeRelatedCache.get(anchor.id);if(cached)return cached.promise;
    const pending=[...largeRelatedCache].filter(([,e])=>e.pending);if(pending.length>=2){const [key,entry]=pending[0];largeRelatedCache.delete(key);bridge.localRelatedCancel?.(entry.request.requestId).catch(()=>{});}
    if(largeRelatedCache.size>=24){for(const [key,e] of largeRelatedCache)if(!e.pending){largeRelatedCache.delete(key);break;}}
    const request=bridge.localRelated(anchor.id),entry={request,pending:true,promise:null};entry.promise=request.result.then(result=>{if(api.state().memos!==list||relatedVersion(list)!==version||note(anchor.id)?.updated!==result.sourceUpdated)throw Error('记录已变化，请重新打开相关记录');const byId=new Map(list.filter(m=>!m.deleted).map(m=>[m.id,m])),expected=list.filter(m=>!m.deleted&&(m.id===anchor.id||!MemoCore.isDocument(m))).length;if(result.total!==expected)throw Error('记录范围已变化，请重新打开相关记录');const map=rows=>rows.map(r=>{const memo=byId.get(r.id);if(!memo||memo.updated!==r.updated)throw Error('相关记录已更新，请重新打开相关记录');return {memo,similarity:r.similarity,reasons:r.reasons};});return {normal:map(result.normal),strict:map(result.strict)};}).catch(error=>{if(largeRelatedCache.get(anchor.id)===entry)largeRelatedCache.delete(anchor.id);throw error;}).finally(()=>{entry.pending=false;});largeRelatedCache.set(anchor.id,entry);return entry.promise;
  }
  function discoveryCandidatesAsync(id){const result=largeLocalRelations(id);return result?result.then(r=>r.normal.slice(0,12).filter(x=>!isDismissed(note(id),x.memo)).slice(0,5)):Promise.resolve(discoveryCandidates(id));}
  function discoveryCandidates(id){const list=api.state().memos;if(list!==discoveryList){discoveryList=list;discoveryCache.clear();}if(!discoveryCache.has(id)){const anchor=note(id),pool=list.filter(m=>!m.deleted&&(m.id===anchor?.id||!MemoCore.isDocument(m)&&String(m.content||'').trim()));discoveryCache.set(id,MemoCore.recommendMemos(pool,id,{limit:12,minimum:.12}).filter(x=>!isDismissed(anchor,x.memo)).slice(0,5));}return discoveryCache.get(id);}
  function localFeedback(root,text='',detail=''){root.replaceChildren();root.hidden=!text;if(!text)return;const label=document.createElement('span');label.textContent=text;root.append(label);if(detail){const more=document.createElement('details'),head=document.createElement('summary'),body=document.createElement('small');head.textContent='查看原因';body.textContent=String(detail).replace(/^Error invoking remote method.*?Error: /,'').replace(/^Error: /,'');more.append(head,body);root.append(more);}}
  // An explicit, reversible trail; no network/model calls unless requested.
  function openTopicMap(restored=null){
    if(api.editingId()){api.toast('请先保存或取消当前编辑');return;}
    const eligible=()=>api.state().memos.filter(m=>!m.deleted&&!MemoCore.isDocument(m)&&String(m.content||'').trim()&&Number.isFinite(Date.parse(m.created))).map(m=>({id:m.id,content:m.content,created:m.created,updated:m.updated}));
    api.closeMenu();api.modal('认知地图','<section id="topicMapPanel" class="topic-map-panel"><div id="topicMapEmpty" class="topic-map-empty" role="status" hidden><strong>还没有可分析的文字笔记</strong><p>继续记录，主题会自然浮现。</p></div><header class="topic-map-top"><div><strong>你的想法，逐渐形成主题</strong><p id="topicMapCoverage" role="status">正在本机计算主题…</p><div id="topicMapFeedback" class="local-ai-feedback" role="status" hidden></div></div><div class="topic-map-actions"><button id="topicMapRebuild" type="button">重新计算</button><button id="topicMapVector" type="button">本机语义聚类</button></div></header><div class="topic-map-layout"><div class="topic-map-graphic"><svg id="topicMapSvg" viewBox="0 0 800 440" role="group" aria-label="内容相似度主题地图"></svg><p id="topicMapDenseHint" class="topic-map-dense-hint" hidden>主题较多，图中用编号表示，可点击主题查看原文。</p><div class="topic-map-time"><label for="topicMapMonth">记录足迹</label><input id="topicMapMonth" type="range" min="0" max="0" value="0" aria-label="记录月份"><output id="topicMapDate"></output></div></div><aside class="topic-map-detail"><strong id="topicMapHeading">主题</strong><div id="topicMapGroups" class="topic-map-groups"></div><div id="topicMapSources" class="topic-map-sources"></div></aside></div><div class="topic-map-note"><span>主题由记录相似度计算，仅供探索。</span> <details id="topicMapDetails" class="local-ai-meta-details" hidden><summary>计算详情</summary><p id="topicMapMethod"></p><p>距离不是客观分类；月份仅展示当时已记录的笔记。未聚类记录也可查看，数据仅在本机处理。</p></details></div></section>');
    const panel=$('#topicMapPanel'),dialog=$('#dialog'),status=$('#topicMapCoverage'),time=$('#topicMapMonth'),svg=$('#topicMapSvg'),groupsRoot=$('#topicMapGroups'),sourcesRoot=$('#topicMapSources'),heading=$('#topicMapHeading'),bridge=window.memoDesktop,ns='http://www.w3.org/2000/svg';let model=null,selected='',month='',months=[],request=null,epoch=0,notes=new Map(),sourceLimit=50,busy=false,draining=Promise.resolve();const feedback=$('#topicMapFeedback'),tell=(text,detail)=>localFeedback(feedback,text,detail),compactMap=matchMedia('(max-width:340px)'),resizeMap=()=>{if(model&&panel.isConnected)render();};compactMap.addEventListener('change',resizeMap);
    const stop=()=>{++epoch;busy=false;if(request){const old=request;request=null;draining=Promise.allSettled([old.result,bridge?.topicMapCancel?.(old.requestId)]);}};
    async function calculate(mode='text'){const run=++epoch,input=eligible();if(!input.length){model={total:0,sampled:0,groups:[],ungrouped:[],months:{},method:'local-text-clustering'};notes=new Map();months=[];month='';selected='other';time.max='0';time.value='0';busy=false;tell('');$('#topicMapVector').disabled=true;render();return;}if(!bridge?.topicMap){status.textContent='当前环境不支持本机主题聚类';return;}busy=true;const loading=mode==='vector'?'正在检查本机 Ollama 的 bge-m3 模型…':'正在本机计算主题…';if(!model)status.textContent='尚未生成认知地图';tell(loading);$('#topicMapVector').textContent='停止计算';$('#topicMapVector').disabled=false;try{await draining;if(run!==epoch||!panel.isConnected)return;request=bridge.topicMap(mode,p=>{if(run===epoch&&panel.isConnected)tell(p.stage==='index'?'正在本机索引 '+p.indexed+'/'+p.total+' 条':'正在检查本机模型');});const result=await request.result;if(run!==epoch||!panel.isConnected)return;const latest=eligible(),previous=new Map(input.map(m=>[m.id,m.updated]));if(result.total!==input.length||latest.length!==input.length||latest.some(m=>previous.get(m.id)!==m.updated))throw Error('笔记已变化，请重新计算地图');model=result;sourceLimit=50;notes=new Map(input.map(m=>[m.id,m]));months=Object.keys(model.months).sort();time.max=String(Math.max(0,months.length-1));time.value=time.max;month=months.at(-1)||'';selected=model.groups[0]?.label?0:'other';tell('');render();}catch(e){if(run===epoch&&panel.isConnected)tell(mode==='vector'?(model?'本机向量不可用，已保留现有地图。':'本机向量不可用，请先使用文字聚类。'):(model?'主题计算未完成，已保留现有地图。':'本机主题计算失败。'),e.message||e);}finally{if(run===epoch&&panel.isConnected){request=null;busy=false;$('#topicMapVector').textContent='本机语义聚类';$('#topicMapVector').disabled=!input.length;}}}
    const active=ids=>ids.filter(id=>{const m=notes.get(id);return m&&(!month||(new Date(m.created).getFullYear()+'-'+String(new Date(m.created).getMonth()+1).padStart(2,'0'))<=month);});
    const add=(tag,props,parent=svg,text='')=>{const el=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(props))el.setAttribute(k,String(v));if(text)el.textContent=text;parent.append(el);return el;};
    function render(){if(!model||!panel.isConnected)return;svg.replaceChildren();groupsRoot.replaceChildren();sourcesRoot.replaceChildren();$('#topicMapDate').textContent=month||'暂无记录';time.disabled=months.length<2;time.hidden=months.length<2;$('#topicMapPanel .topic-map-time').hidden=!months.length;$('#topicMapPanel .topic-map-time label').textContent=months.length<2?'记录月份':'记录足迹';time.setAttribute('aria-valuetext',month||'暂无记录');time.style.setProperty('--topic-progress',(Number(time.max)?100*Number(time.value)/Number(time.max):0)+'%');const covered=Object.entries(model.months).filter(([key])=>!month||key<=month).reduce((n,[,v])=>n+v,0);status.textContent=model.total?'累计 '+covered+' 条记录'+(model.sampled<model.total?' · 采样 '+model.sampled+' / '+model.total+' 条':''):'暂无可分析的笔记';$('#topicMapDetails').hidden=!model.total;const empty=!model.total;panel.classList.toggle('is-empty',empty);$('#topicMapEmpty').hidden=!empty;panel.querySelector('.topic-map-top').hidden=empty;panel.querySelector('.topic-map-layout').hidden=empty;panel.querySelector('.topic-map-note').hidden=empty;if(empty)return;$('#topicMapMethod').textContent=(model.method==='local-vector-clustering'?'本机向量聚类':'本机文字聚类')+' · '+model.sampled+' / '+model.total+' 条'+(model.sampled<model.total?'（均匀时间采样）':'（完整覆盖）');const activeGroups=model.groups.map(g=>active(g.ids)),many=activeGroups.filter(ids=>ids.length>0).length>9,dense=many||compactMap.matches&&activeGroups.some(ids=>ids.length);svg.classList.toggle('is-dense-map',dense);$('#topicMapDenseHint').hidden=!dense;$('#topicMapDenseHint').textContent=many?'主题较多，图中用编号表示，可点击主题查看原文。':'当前窗口较窄，图中用编号表示，下方可按主题查看原文。';const max=Math.max(1,...activeGroups.map(a=>a.length));for(const [index,g] of model.groups.entries()){const ids=activeGroups[index],on=ids.length>0;const group=add('g',{transform:'translate('+(g.x*800)+' '+(g.y*440)+')',role:'button',tabindex:on?0:-1,'aria-label':g.label+'，'+ids.length+' 条笔记','aria-pressed':String(selected===index),class:'topic-peak'+(selected===index?' selected':'')+(on?'':' inactive')});const radius=(dense?12:18)+(dense?26:44)*Math.sqrt(ids.length/max),rings=on?Math.min(6,Math.max(2,Math.ceil(Math.sqrt(ids.length)))):1;for(let r=rings;r>=1;r--){const scale=r/rings;add('ellipse',{cx:0,cy:0,rx:radius*scale,ry:radius*.64*scale,class:'topic-contour',opacity:on?.25+.11*(rings-r):.2},group);}if(on){add('title',{},group,g.label+' · '+ids.length+' 条');if(dense){add('text',{x:0,y:0,'text-anchor':'middle','dominant-baseline':'central',class:'topic-label topic-index'},group,String(index+1));}else{add('circle',{cx:0,cy:0,r:4,class:'topic-point'},group);add('text',{x:0,y:-radius*.64-10,'text-anchor':'middle',class:'topic-label topic-label-full'},group,g.label);const chars=Array.from(g.label);add('text',{x:0,y:-radius*.64-10,'text-anchor':'middle',class:'topic-label topic-label-compact'},group,chars.length>7?chars.slice(0,6).join('')+'…':g.label);add('text',{x:0,y:radius*.64+16,'text-anchor':'middle',class:'topic-count'},group,String(ids.length));}group.onclick=()=>{selected=index;sourceLimit=50;render();};group.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selected=index;sourceLimit=50;render();groupsRoot.querySelector('[aria-pressed=true]')?.focus();}};}const b=document.createElement('button');b.type='button';b.disabled=!on;b.textContent=(dense?(index+1)+'. ':'')+g.label+' · '+ids.length;b.setAttribute('aria-pressed',String(selected===index));b.onclick=()=>{selected=index;sourceLimit=50;render();groupsRoot.querySelector('[aria-pressed=true]')?.focus();};groupsRoot.append(b);}
      const others=active(model.ungrouped),b=document.createElement('button');b.type='button';b.textContent='其他记录 · '+others.length;b.disabled=!others.length;b.setAttribute('aria-pressed',String(selected==='other'));b.onclick=()=>{selected='other';sourceLimit=50;render();groupsRoot.querySelector('[aria-pressed=true]')?.focus();};if(others.length||(selected==='other'&&model.ungrouped.length))groupsRoot.append(b);
      if(!model.groups.length)add('text',{x:400,y:220,'text-anchor':'middle',class:'topic-label'},svg,model.total?'尚未形成重复主题，继续积累记录':'尚无可分析的文字笔记');
      const ids=selected==='other'?others:activeGroups[selected]||[];heading.textContent=model.total?(selected==='other'?'其他记录':model.groups[selected]?.label||'主题')+' · '+ids.length+' 条':'暂无记录';if(!ids.length){const empty=document.createElement('p');empty.className='topic-source-empty';empty.textContent=model.total?'这个月份暂无该主题的记录。':'继续记录后即可探索主题。';sourcesRoot.append(empty);}
      for(const id of ids.slice(0,sourceLimit)){const m=notes.get(id),b=document.createElement('button'),small=document.createElement('small'),body=document.createElement('span');b.type='button';b.className='topic-source';b.dataset.topicId=id;small.textContent=shortDate(m.created);body.textContent=m.content;b.append(small,body);b.onclick=()=>{if(!note(id)||note(id).deleted){api.toast('该笔记已不在当前库');return;}const saved={model,selected,month,months:[...months],notes:new Map(notes),sourceLimit,bodyScroll:$('#dialogBody').scrollTop,sourceScroll:sourcesRoot.scrollTop,focus:id};stop();openDetail(id,'auto',false,null,()=>openTopicMap(saved));};sourcesRoot.append(b);}if(ids.length>sourceLimit){const more=document.createElement('button');more.className='topic-source-more';more.textContent='显示更多（'+sourceLimit+' / '+ids.length+'）';more.onclick=()=>{const previous=sourceLimit;sourceLimit+=50;render();sourcesRoot.querySelectorAll('.topic-source')[previous]?.focus({preventScroll:true});};sourcesRoot.append(more);}
    }
    time.oninput=()=>{month=months[Number(time.value)]||'';sourceLimit=50;render();};
    $('#topicMapRebuild').onclick=()=>{if(busy)stop();calculate('text');};
    $('#topicMapVector').onclick=()=>{if(busy){stop();$('#topicMapVector').textContent='本机语义聚类';tell(model?'本机计算已停止，保留现有地图。':'本机计算已停止。');return;}calculate('vector');};
    if(!bridge?.topicMap)$('#topicMapVector').hidden=true;const finish=()=>{stop();compactMap.removeEventListener('change',resizeMap);observer.disconnect();dialog.removeEventListener('close',onClose);},onClose=()=>{if(dialog.open&&panel.isConnected)return;finish();},observer=new MutationObserver(()=>{if(!panel.isConnected)finish();});observer.observe(dialog,{childList:true,subtree:true});dialog.addEventListener('close',onClose);const current=eligible();if(restored&&current.length===restored.notes.size&&current.every(m=>{const old=restored.notes.get(m.id);return old&&old.updated===m.updated&&old.created===m.created&&old.content===m.content;})){model=restored.model;selected=restored.selected;month=restored.month;months=restored.months;notes=restored.notes;sourceLimit=restored.sourceLimit;time.max=String(Math.max(0,months.length-1));time.value=String(Math.max(0,months.indexOf(month)));render();$('#dialogBody').scrollTop=restored.bodyScroll;sourcesRoot.scrollTop=restored.sourceScroll;[...sourcesRoot.querySelectorAll('.topic-source')].find(b=>b.dataset.topicId===restored.focus)?.focus({preventScroll:true});}else calculate();
  }
  function openWalk(startId='',restored=null){
    if(api.editingId()){api.toast('请先保存或取消当前编辑');return;}
    const eligible=()=>api.state().memos.filter(m=>!m.deleted&&!MemoCore.isDocument(m)&&String(m.content||'').trim()&&Number.isFinite(Date.parse(m.created)));
    const seen=new Set(restored?.seen||[]),trail=[];let vectors=null,request=null,epoch=0,current=null,hideSame=!!restored?.hideSame,busy=false,draining=Promise.resolve();
    api.closeMenu();api.modal('随机漫步','<section id="walkPanel" class="walk-panel"><header class="walk-top"><div><strong>沿着旧想法，发现新的联系</strong><p>只展示真实存在的记录和检索线索；不自动调用 AI。</p></div><button id="walkRestart" type="button">换一个起点</button></header><nav id="walkTrail" class="walk-trail" aria-label="探索足迹"></nav><div class="walk-board"><article class="walk-anchor" id="walkAnchor" tabindex="-1" aria-label="当前焦点笔记"></article><section class="walk-neighbors"><div class="walk-neighbor-head"><strong>相关笔记</strong><label><input type="checkbox" id="walkHideTags"> 隐藏同标签</label><button id="walkVector" type="button">本机语义检索</button></div><div class="walk-scope"><p id="walkStatus" role="status"></p><details id="walkMethodDetails" class="local-ai-meta-details" hidden><summary>匹配详情</summary><p id="walkMethod"></p></details></div><div id="walkFeedback" class="local-ai-feedback" role="status" hidden></div><div id="walkCandidates" class="walk-candidates"></div></section></div><footer class="walk-foot"><button id="walkBack" type="button">返回上一步</button><button id="walkInsight" type="button">洞察这条足迹</button><button id="walkSource" type="button">查看原笔记</button></footer></section>');
    const panel=$('#walkPanel'),dialog=$('#dialog'),status=$('#walkStatus'),candidateRoot=$('#walkCandidates'),bridge=window.memoDesktop,feedback=$('#walkFeedback'),tell=(text,detail)=>localFeedback(feedback,text,detail);
    const stop=()=>{++epoch;busy=false;if(request){const old=request;request=null;draining=Promise.allSettled([old.result,bridge?.aiSemanticCancel?.(old.requestId)]);}};
    const safeNote=id=>eligible().find(m=>m.id===id);
    const label=m=>title(m).slice(0,52);
    const focusWalkAnchor=()=>{const target=$('#walkAnchor');if(!target||!panel.isConnected)return;$('#dialogBody').scrollTop=0;candidateRoot.scrollTop=0;target.focus({preventScroll:true});};const restart=(user=false)=>{stop();tell('');vectors=null;const notes=eligible(),pool=notes.filter(m=>!seen.has(m.id)&&m.id!==current);const take=pool.length?pool:notes.filter(m=>m.id!==current);trail.length=0;current=(take[Math.floor(Math.random()*take.length)]||notes[0])?.id||null;if(current){seen.add(current);trail.push(current);}render();if(user)focusWalkAnchor();};
    const step=id=>{if(!safeNote(id))return;stop();tell('');vectors=null;current=id;seen.add(id);trail.push(id);render();focusWalkAnchor();};
    const go=index=>{if(index<0||index>=trail.length)return;stop();tell('');vectors=null;trail.splice(index+1);current=trail.at(-1);render();focusWalkAnchor();};
    let renderGeneration=0;function render(){
      const renderToken=++renderGeneration;if(!panel.isConnected)return;const notes=eligible(),anchor=safeNote(current),trailRoot=$('#walkTrail'),anchorRoot=$('#walkAnchor');trailRoot.replaceChildren();anchorRoot.replaceChildren();candidateRoot.replaceChildren();const validTrail=trail.filter(id=>safeNote(id)).length;$('#walkBack').hidden=$('#walkBack').disabled=validTrail<2;$('#walkInsight').hidden=$('#walkInsight').disabled=!anchor||validTrail<2;$('#walkSource').hidden=$('#walkSource').disabled=!anchor;$('#walkVector').hidden=$('#walkVector').disabled=!anchor||notes.length<2||!bridge?.aiRelatedSemantic;$('#walkRestart').hidden=$('#walkRestart').disabled=notes.length<2;$('#walkHideTags').closest('label').hidden=!anchor||notes.length<2;trailRoot.hidden=validTrail<2;$('#walkPanel .walk-foot').hidden=!anchor;$('#walkVector').textContent=busy?'停止检索':'本机语义检索';
      for(const [index,id] of trail.entries()){const m=safeNote(id);if(!m)continue;const b=document.createElement('button');b.type='button';b.textContent=(index+1)+'. '+label(m);b.title=label(m);b.setAttribute('aria-current',String(index===trail.length-1));b.onclick=()=>go(index);trailRoot.append(b);}
      $('#walkMethodDetails').hidden=true;$('#walkMethodDetails').open=false;if(!anchor){anchorRoot.textContent='暂时没有可探索的文字笔记。';status.textContent='写下一条想法再回来。';return;}
      const meta=document.createElement('small');meta.textContent='当前焦点 · '+shortDate(anchor.created);const body=document.createElement('div');body.className='memo-content walk-body';body.textContent=anchor.content;anchorRoot.append(meta,body);
      const finishRows=(candidates,mode)=>{if(renderToken!==renderGeneration||!panel.isConnected||!dialog.open)return;const tags=MemoCore.tagsOf(anchor.content),exclude=new Set(trail),feedbackRows=relatedFeedback(),rows=candidates.filter(r=>r.memo&&!exclude.has(r.memo.id)&&!isDismissed(anchor,r.memo,feedbackRows)&&(!hideSame||!MemoCore.tagsOf(r.memo.content).some(t=>tags.includes(t)))).slice(0,8);candidateRoot.replaceChildren();status.textContent=(mode.startsWith('内容计算未完成')?mode+' · ':'')+rows.length+' 条新线索';$('#walkMethodDetails').hidden=false;$('#walkMethod').textContent=mode;if(!rows.length)status.textContent+=notes.length<2?'。继续记录后再探索。':validTrail>1?'。可以回退或更换起点。':'。可以更换起点。';for(const r of rows){const b=document.createElement('button');b.type='button';b.className='walk-card';b.dataset.walkId=r.memo.id;const date=document.createElement('small');date.textContent=shortDate(r.memo.created);const text=document.createElement('span');text.className='walk-excerpt';text.textContent=r.memo.content;const why=document.createElement('small');why.textContent=r.reasons?.join(' · ')||'本机内容匹配';why.className='walk-reason';b.append(date,text);if(!vectors&&r.reasons?.length)b.append(why);if(vectors)b.setAttribute('aria-description','本机语义匹配');b.onclick=()=>step(r.memo.id);candidateRoot.append(b);}};
      if(vectors){finishRows(vectors.ids.map(id=>({memo:safeNote(id),reasons:['本机向量匹配']})),'本机向量 · 已索引 '+vectors.indexed+' 条');return;}
      const large=largeLocalRelations(current);if(large){status.textContent='正在本机计算内容关系…';large.then(r=>{if(!busy)finishRows(r.normal.slice(0,40),'本机内容和标签匹配');}).catch(()=>{if(!busy)finishRows(MemoCore.related(notes,current).map(r=>({...r,reasons:[...(r.direct?['显式引用']:[]),...(r.shared.length?['相同标签']:[])]})),'内容计算未完成 · 仅标签与引用');});}else finishRows(MemoCore.recommendMemos(notes,current,{limit:40,minimum:.12}),'本机内容和标签匹配');
    }
    $('#walkRestart').onclick=()=>restart(true);$('#walkBack').onclick=()=>go(trail.length-2);$('#walkHideTags').onchange=e=>{hideSame=e.target.checked;render();};
    const captureWalk=focus=>({seen:[...seen],trail:[...trail],current,hideSame,vectors,version:relatedVersion(api.state().memos),scroll:$('#dialogBody').scrollTop,candidateScroll:candidateRoot.scrollTop,trailScroll:$('#walkTrail').scrollLeft,focus});
    $('#walkSource').onclick=()=>{const m=safeNote(current);if(m){const saved=captureWalk('walkSource');stop();openDetail(m.id,'auto',false,null,()=>openWalk(m.id,saved));}};
    $('#walkInsight').onclick=()=>{const ids=trail.filter(id=>safeNote(id));if(ids.length<2)return;const saved=captureWalk('walkInsight');stop();window.MemoShell?.insightSelection(ids.slice(-200));if(!$('#dialogBody .agent-insight-catalog'))return;const body=$('#dialogBody');let finished=false;const cleanup=()=>{if(finished)return;finished=true;watch.disconnect();dialog.removeEventListener('close',onInsightClose);};const resume=()=>{cleanup();openWalk(saved.current,saved);};const onInsightClose=()=>{if(dialog.open)return;const back=!!body.querySelector('.agent-insight-catalog,.agent-insight-config');cleanup();if(back)resume();};const connect=()=>{if(finished)return;const catalog=body.querySelector('.agent-insight-catalog');if(catalog&&!catalog.querySelector('#walkInsightReturn')){const back=document.createElement('button');back.type='button';back.id='walkInsightReturn';back.className='agent-insight-back';back.textContent='‹ 返回漫步足迹';back.onclick=resume;catalog.prepend(back);}if(!body.querySelector('.agent-insight-workspace'))cleanup();};const watch=new MutationObserver(connect);watch.observe(body,{childList:true,subtree:true});dialog.addEventListener('close',onInsightClose);connect();};
    $('#walkVector').onclick=async()=>{if(busy){stop();render();tell('本机检索已停止，保留现有线索。');return;}const m=safeNote(current);if(!m||!bridge?.aiRelatedSemantic)return;const run=++epoch;busy=true;$('#walkVector').textContent='停止检索';tell('正在检查本机 Ollama 模型…');try{await draining;if(run!==epoch||!panel.isConnected)return;request=bridge.aiRelatedSemantic(m.id,p=>{if(run===epoch&&panel.isConnected)tell(p.stage==='index'?'正在索引 '+p.indexed+'/'+p.total+' 条':'正在检查本机模型');});const result=await request.result;if(run!==epoch||!panel.isConnected)return;if(safeNote(m.id)?.updated!==m.updated){vectors=null;request=null;busy=false;render();tell('当前笔记已变化，请重新检索。');return;}vectors=result;request=null;busy=false;tell('');render();}catch(e){if(run===epoch&&panel.isConnected){request=null;busy=false;render();tell('本机模型未能完成，保留现有线索。',e.message||e);}}finally{if(run===epoch){request=null;busy=false;$('#walkVector')&&($('#walkVector').textContent='本机语义检索');}}};
    const finish=()=>{stop();observer.disconnect();dialog.removeEventListener('close',onClose);},onClose=()=>{if(dialog.open&&panel.isConnected)return;finish();},observer=new MutationObserver(()=>{if(!panel.isConnected)finish();});observer.observe(dialog,{childList:true,subtree:true});dialog.addEventListener('close',onClose);$('#walkHideTags').checked=hideSame;if(restored&&restored.trail.some(id=>safeNote(id))){trail.push(...restored.trail.filter(id=>safeNote(id)));current=trail.at(-1);vectors=restored.current===current&&restored.version===relatedVersion(api.state().memos)?restored.vectors:null;render();$('#dialogBody').scrollTop=restored.scroll;candidateRoot.scrollTop=restored.candidateScroll;$('#walkTrail').scrollLeft=restored.trailScroll;$('#'+(restored.focus||'walkSource'))?.focus({preventScroll:true});}else if(safeNote(startId)){current=startId;seen.add(startId);trail.push(startId);render();}else restart();
  }
  function discoveryHint(button,id,label){if(!button||button.dataset.discoveryChecked)return;button.dataset.discoveryChecked='true';const run=async()=>{if(!button.isConnected)return;try{const rows=await discoveryCandidatesAsync(id);if(!button.isConnected)return;if(rows.length){button.textContent=label+' · '+rows.length;button.title='有 '+rows.length+' 条可供参考的旧记录';}}catch{}};if(typeof requestIdleCallback==='function')requestIdleCallback(run,{timeout:450});else setTimeout(run,35);}
  function installDiscoveryAI(panel,rows,chosen,update){
    const bridge=window.memoDesktop,dialog=$('#dialog'),pane=panel.querySelector('#discoveryAiPane'),toggle=panel.querySelector('#discoveryAiToggle'),generate=pane.querySelector('#discoveryAiGenerate'),stop=pane.querySelector('#discoveryAiStop'),focus=pane.querySelector('#discoveryAiFocus'),message=pane.querySelector('#discoveryAiStatus'),result=pane.querySelector('#discoveryAiResult'),content=pane.querySelector('#discoveryAiContent'),scope=pane.querySelector('#discoveryAiScope');
    let ready=false,connection=null,opened=false,busy=false,disposed=false,epoch=0,openSeq=0,last=null,activeId=null,sourceFocus=null;const back=pane.querySelector('#discoveryAiBack'),sourceBack=panel.querySelector('#discoverySourceBack'),dialogTitle=$('#dialogTitle'),selectionTitle=dialogTitle.textContent;
    const snapshots=()=>[...rows.values()].filter(m=>chosen.has(m.id)).map(m=>({id:m.id,updated:m.updated,content:m.content}));
    function valid(values){return values.length>=2&&values.length<=6&&values.every(m=>m.content?.trim()&&!MemoCore.isDocument(rows.get(m.id)))&&values.reduce((sum,m)=>sum+m.content.length,0)<=12000;}
    function status(value){message.textContent=value;}
    function render(){
      const values=snapshots(),count=values.length,chars=values.reduce((sum,m)=>sum+(m.content?.length||0),0);
      toggle.disabled=busy||!valid(values)||!bridge?.discoveryAIPreview;
      scope.hidden=!!last;pane.querySelector('#discoveryAiScopeSummary').textContent='已选 '+count+' 条笔记';pane.querySelector('#discoveryAiScopeDetails').textContent=chars+' 字 · 仅文字'+(connection?.model?' · '+(connection.name?connection.name+' · ':'')+connection.model:'');pane.querySelector('#discoveryAiConsent').textContent='点击「开始梳理」后，仅发送所选笔记文字至'+(ready&&connection?.name?connection.name:'配置的 AI 服务')+'，不发送图片或其他笔记。';
      generate.disabled=busy||!ready||!valid(values);
      stop.hidden=!busy||!activeId;focus.disabled=busy;back.disabled=busy;
      panel.querySelectorAll('#discoveryRows input').forEach(b=>b.disabled=busy||panel.classList.contains('discovery-show-sources'));
      if(last&&JSON.stringify(last.sources)!==JSON.stringify(values)){last=null;result.hidden=true;content.textContent='';status('选材已变化，请重新梳理。');if(opened){opened=false;openSeq++;pane.hidden=true;toggle.setAttribute('aria-expanded','false');api.toast('选材已变化，请重新梳理。');}}
      panel.classList.toggle('discovery-show-result',opened&&!!last);panel.classList.toggle('discovery-ai-open',opened);if(!last||!opened)panel.classList.remove('discovery-show-sources');const sourceButton=pane.querySelector('#discoveryAiSources');sourceButton.hidden=!last;sourceButton.textContent=panel.classList.contains('discovery-show-sources')?'收起来源':last?'查看 '+last.sources.length+' 条来源':'查看来源';
      if(panel.isConnected)dialogTitle.textContent=opened?(panel.classList.contains('discovery-show-sources')?'实际发送的 '+count+' 条笔记':'AI 梳理'):selectionTitle;
      if(opened&&!valid(values)&&!busy)status('请选择 2–6 条文字笔记，总计不超过 12000 字。');
    }
    function renderAnswer(){content.classList.add('ai-find-answer');content.innerHTML=window.MemoMarkdown?.renderAI?MemoMarkdown.renderAI(last.text):MemoMarkup.plainHTML(last.text);const walker=document.createTreeWalker(content,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);for(const node of nodes){if(node.parentElement.closest('a,pre,code,button'))continue;const text=node.nodeValue,re=/\[(\d{1,2})\]/g,fragment=document.createDocumentFragment();let m,start=0,found=false;while((m=re.exec(text))){const source=last.sources[Number(m[1])-1];if(!source)continue;found=true;fragment.append(document.createTextNode(text.slice(start,m.index)));const button=document.createElement('button');button.type='button';button.className='agent-inline-citation';button.textContent=m[0];button.setAttribute('aria-label','查看来源 '+m[1]);button.onclick=()=>{const card=panel.querySelector('[data-discovery-id="'+CSS.escape(source.id)+'"]');if(!card)return;sourceFocus=button;panel.classList.add('discovery-show-sources');pane.querySelector('#discoveryAiSources').textContent='收起来源';card.querySelector('.discovery-text')?.classList.remove('is-collapsed');const expand=card.querySelector('.discovery-expand');if(expand)expand.textContent='收起';render();const sourceText=card.querySelector('.discovery-text');if(sourceText){sourceText.tabIndex=0;sourceText.focus({preventScroll:true});}card.scrollIntoView({block:'center',behavior:'instant'});};fragment.append(button);start=re.lastIndex;}if(found){fragment.append(document.createTextNode(text.slice(start)));node.replaceWith(fragment);}}}
    async function verifyResult(accepted){const state=await bridge.readState(),notes=accepted.sources.map(s=>state.memos.find(m=>m.id===s.id));if(notes.some((m,i)=>!m||m.deleted||MemoCore.isDocument(m)||m.updated!==accepted.sources[i].updated||m.content!==accepted.sources[i].content))throw Error('原笔记已变化，请重新打开并确认选材');return notes;}
    async function open(){
      const token=++openSeq;opened=true;pane.hidden=false;toggle.setAttribute('aria-expanded','true');status('正在检查 AI 设置…');render();back.focus({preventScroll:true});
      try{const info=await bridge.aiSettings();if(disposed||!opened||token!==openSeq)return;ready=info.enabled===true&&(info.ready??info.keyUsable)===true;connection=info;status(last||ready?'':'AI 尚未启用或连接未配置，请先在设置中完成配置。');}
      catch{if(!disposed&&opened&&token===openSeq)status('暂时无法读取 AI 设置。');}
      if(disposed||!opened||token!==openSeq)return;render();pane.scrollIntoView({block:'nearest'});
    }
    toggle.onclick=open;back.onclick=()=>{if(busy)return;openSeq++;opened=false;pane.hidden=true;toggle.setAttribute('aria-expanded','false');render();toggle.focus({preventScroll:true});panel.closest('#dialogBody').scrollTop=0;};
    generate.onclick=async()=>{
      const sources=snapshots();if(disposed||busy||!ready||!valid(sources))return;
      const token=++epoch,requestId='discovery-'+crypto.randomUUID();activeId=requestId;busy=true;last=null;result.hidden=true;content.textContent='';status('正在梳理选中的记录…');render();update();
      try{
        const response=await bridge.discoveryAIPreview({requestId,sources,focus:focus.value,expectedProvider:connection?.provider,expectedBaseUrl:connection?.baseUrl,expectedModel:connection?.model,expectedAccountId:connection?.accountId});
        if(disposed||token!==epoch)return;
        if(!response?.content)throw Error('AI 没有返回内容');
        last={sources,text:response.content};renderAnswer();result.hidden=false;status('');panel.classList.remove('discovery-show-sources');requestAnimationFrame(()=>{if(!disposed&&!result.hidden){dialog.scrollTop=0;panel.closest('#dialogBody').scrollTop=0;}});
      }catch(error){if(!disposed&&token===epoch)status(String(error.message||'梳理失败，请重试。').replace(/^Error invoking remote method '[^']+': (?:Error: )?/,''));}
      finally{if(!disposed&&token===epoch){activeId=null;busy=false;render();update();}}
    };
    stop.onclick=async()=>{if(!busy||!activeId)return;const requestId=activeId;activeId=null;++epoch;busy=false;try{await bridge.discoveryAICancel(requestId);}catch{}if(!disposed){status('已停止梳理，原笔记没有变化。');render();update();}};
    const sourceToggle=pane.querySelector('#discoveryAiSources');function closeSources(){panel.classList.remove('discovery-show-sources');sourceToggle.textContent='查看来源';render();const target=sourceFocus?.isConnected?sourceFocus:sourceToggle;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest',behavior:'instant'});}sourceToggle.onclick=()=>{if(panel.classList.contains('discovery-show-sources')){closeSources();return;}sourceFocus=sourceToggle;panel.classList.add('discovery-show-sources');sourceToggle.textContent='收起来源';render();sourceBack.focus({preventScroll:true});sourceBack.scrollIntoView({block:'start',behavior:'instant'});};sourceBack.onclick=closeSources;
    pane.querySelector('#discoveryAiAgain').onclick=()=>{if(busy)return;last=null;result.hidden=true;content.textContent='';status('可返回选材或调整思考方向，再点击开始梳理。');render();update();};
    pane.querySelector('#discoveryAiCopy').onclick=async event=>{if(!last||busy)return;const copy=event.currentTarget,accepted=last;try{await verifyResult(accepted);if(disposed||last!==accepted)return;await navigator.clipboard.writeText(accepted.text+'\n\n来源：\n'+accepted.sources.map((m,i)=>'['+(i+1)+'] fomo://note/'+m.id).join('\n'));window.FomoChatShell?.copied(copy);}catch(e){if(!disposed)status(String(e.message||e).includes('原笔记已变化')?e.message:'无法自动复制，请选择结果文字后复制。');}};
    async function accept(startLong){
      if(!last||busy||disposed)return;const accepted=last;busy=true;render();update();
      try{
        const notes=await verifyResult(accepted);
        const ids=notes.map(m=>m.id),sourceText=notes.map((m,i)=>'['+(i+1)+'] '+ 'fomo://note/'+m.id).join('\n');
        const draft=accepted.text+'\n\n来源：\n'+sourceText;
        const html=MemoMarkup.clean(window.MemoMarkdown?.renderAI?MemoMarkdown.renderAI(accepted.text):MemoMarkup.plainHTML(accepted.text),{tables:startLong})+'<p>来源：</p>'+notes.map((m,i)=>'<p>['+(i+1)+'] <a data-memo-id="'+esc(m.id)+'" href="fomo://note/'+esc(m.id)+'">↗ '+esc(MemoEditor.referenceLabel(m))+'</a></p>').join('');
        if(!await bridge.newDocument({startLong,content:draft,html,references:ids,...(startLong?{materialIds:ids}:{})}))throw Error('暂时无法打开新窗口');
        if(!disposed&&panel.isConnected)dialog.close();
      }catch(error){if(!disposed)status(error.message);}
      finally{if(!disposed){busy=false;render();update();}}
    }
    pane.querySelector('#discoveryAiNote').onclick=()=>accept(false);
    pane.querySelector('#discoveryAiWrite').onclick=()=>accept(true);
    function dispose(){if(disposed)return;disposed=true;++epoch;if(activeId){bridge?.discoveryAICancel?.(activeId).catch(()=>{});activeId=null;}observer.disconnect();dialog.removeEventListener('close',onClose);}
    const onClose=()=>{if(dialog.open&&panel.isConnected)return;dispose();},observer=new MutationObserver(()=>{if(!panel.isConnected)dispose();});observer.observe(dialog,{childList:true,subtree:true});dialog.addEventListener('close',onClose);
    return {render,isBusy:()=>busy,number:id=>snapshots().findIndex(s=>s.id===id)+1};
  }
  function showDiscovery(id,explicitIds=null){
    const source=note(id);if(!source||source.deleted)return;
    const explicit=Array.isArray(explicitIds),explicitRows=explicit?explicitIds.map(note):[];
    if(explicit&&explicitRows.some(m=>!m||m.deleted||MemoCore.isDocument(m)||!m.content?.trim())){api.toast('部分选中的笔记已不可用');return;}
    api.closeMenu();api.modal(explicit?'梳理所选记录':'发现相关记录','<div id="discoveryPanel" class="discovery-panel"><p class="discovery-intro">'+(explicit?'把你主动选择的记录放在一起，寻找新的思考线索。':'从这条记录出发，看看以前有哪些相近的思考。选择值得放在一起的内容，不必现在决定写什么。')+'</p><button id="discoverySourceBack" type="button" class="discovery-source-back">‹ 返回梳理结果</button><div id="discoveryRows"></div><p id="discoveryStatus" role="status">正在寻找相关记录…</p><div class="dialog-actions discovery-actions"><button id="discoveryAiToggle" type="button" aria-expanded="false">AI 梳理</button><button id="discoveryInsight" type="button" title="按洞察视角分析已勾选的笔记">AI 洞察</button><button id="discoveryNote" type="button">记录新想法</button><button id="discoveryWrite" type="button" class="primary-button">开始写作</button></div><section id="discoveryAiPane" class="discovery-ai-pane" hidden><div class="discovery-ai-result-head discovery-ai-nav"><button id="discoveryAiBack" type="button" class="discovery-ai-back">‹ 返回选材</button><button id="discoveryAiSources" type="button" hidden>查看来源</button></div><details id="discoveryAiScope" class="discovery-ai-scope local-ai-meta-details"><summary id="discoveryAiScopeSummary"></summary><p id="discoveryAiScopeDetails"></p></details><div class="discovery-ai-input"><p id="discoveryAiConsent">点击「开始梳理」后，仅发送所选笔记文字至配置的 AI 服务，不发送图片或其他笔记。</p><label for="discoveryAiFocus">想从什么角度思考？（选填）</label><textarea id="discoveryAiFocus" maxlength="500" rows="2" placeholder="例如：这些想法之间有什么矛盾？"></textarea><div class="discovery-ai-controls"><button id="discoveryAiGenerate" type="button" class="primary-button">开始梳理</button><button id="discoveryAiStop" type="button" hidden>停止</button></div></div><p id="discoveryAiStatus" role="status"></p><div id="discoveryAiResult" hidden><div id="discoveryAiContent" class="discovery-ai-content" tabindex="0"></div><div class="discovery-ai-controls"><button id="discoveryAiAgain" type="button">重新梳理</button><button id="discoveryAiCopy" type="button">复制</button><button id="discoveryAiNote" type="button">存为新笔记草稿</button><button id="discoveryAiWrite" type="button" class="primary-button">以此开始写作</button></div></div></section></div>');
    const panel=$('#discoveryPanel'),root=$('#discoveryRows'),status=$('#discoveryStatus'),chosen=new Set(explicit?explicitIds:[id]),rows=new Map();let ai=null,loadingCandidates=!explicit;
    function card(m,label,checked=false){
      rows.set(m.id,m);const item=document.createElement('article');item.className='discovery-card';item.dataset.discoveryId=m.id;const line=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=checked;check.setAttribute('aria-label','选择笔记 '+title(m));check.onchange=()=>{check.checked?chosen.add(m.id):chosen.delete(m.id);update();};
      const number=document.createElement('span');number.className='discovery-source-number';number.hidden=true;const info=document.createElement('span');info.textContent=label+' · '+shortDate(m.created);line.append(check,number,info);const body=document.createElement('div');body.className='memo-content discovery-text';body.textContent=tokenText(m.content||'图片笔记');item.append(line,body);
      if(body.textContent.length>220){body.classList.add('is-collapsed');const button=document.createElement('button');button.type='button';button.className='discovery-expand';button.textContent='展开全文';button.onclick=()=>{body.classList.toggle('is-collapsed');button.textContent=body.classList.contains('is-collapsed')?'展开全文':'收起';};item.append(button);}root.append(item);
    }
    function update(){status.textContent=(chosen.size?'已选 '+chosen.size+' 条记录':'未选择记录')+(loadingCandidates?' · 正在本机寻找相关记录…':'');panel.querySelectorAll('#discoveryNote,#discoveryWrite,#discoveryInsight').forEach(b=>b.disabled=!chosen.size||ai?.isBusy());for(const item of root.querySelectorAll('.discovery-card')){const number=item.querySelector('.discovery-source-number'),n=ai?.number(item.dataset.discoveryId)||0;number.hidden=!n;number.textContent=n?'['+n+']':'';}ai?.render();}
    if(explicit)explicitRows.forEach(m=>card(m,'已选记录',true));else card(source,'当前记录',true);panel.querySelector('#discoveryInsight').onclick=()=>window.MemoShell?.insightSelection([...chosen]);ai=installDiscoveryAI(panel,rows,chosen,update);update();
    const run=async long=>{panel.querySelectorAll('button').forEach(b=>b.disabled=true);const opened=await startMaterialWriting([...chosen],long);if(opened&&$('#discoveryPanel')===panel)$('#dialog').close();else if($('#discoveryPanel')===panel){panel.querySelectorAll('button').forEach(b=>b.disabled=false);update();}};
    $('#discoveryWrite').onclick=()=>run(true);$('#discoveryNote').onclick=()=>run(false);
    // Explicit cross-topic selections are already complete; don't add suggestions.
    if(explicit){panel.querySelector('#discoveryAiToggle').click();return;}
    // Compute only on demand. Suggested relationships never mutate any records.
    setTimeout(async()=>{if($('#discoveryPanel')!==panel)return;let candidates;try{candidates=await discoveryCandidatesAsync(id);}catch(e){if($('#discoveryPanel')===panel){loadingCandidates=false;const empty=document.createElement('p');empty.className='detail-empty';empty.textContent='本机相关记录计算未完成，请重新打开重试。';root.append(empty);update();}return;}if($('#discoveryPanel')!==panel)return;loadingCandidates=false;
      for(const entry of candidates)card(entry.memo,entry.reasons.map(reason=>reason==='语义相近'?'文字相似':reason).join(' · '));
      if(!candidates.length){const empty=document.createElement('p');empty.className='detail-empty';empty.textContent='暂未发现足够相关的记录，继续记录即可。';root.append(empty);}update();
    },0);
  }
  function showSimilar(id){
    openDetail(id,'similar');
  }
  function showRelated(id){
    openDetail(id,'auto');
  }
  function chooseRelation(){
    api.modal('关联笔记','<div class="relation-picker"><label class="relation-search" aria-label="搜索笔记"><span data-icon="search"></span><input id="relationSearch" placeholder="搜索笔记内容或标签" autocomplete="off"></label><p id="relationCount" role="status"></p><div id="relationChoices" role="listbox" aria-label="可关联的笔记"></div></div>');
    const draw=()=>{
      const query=$('#relationSearch').value.trim(),rows=api.state().memos.filter(m=>!m.deleted&&m.id!==api.editingId()&&MemoCore.matches(m.content,query)).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created)),root=$('#relationChoices');root.replaceChildren();
      $('#relationCount').textContent=rows.length>100?`找到 ${rows.length} 条，显示前 100 条；继续输入可缩小范围`:`找到 ${rows.length} 条笔记`;
      for(const m of rows.slice(0,100)){const item=row(m,{open:id=>api.link(id)});item.setAttribute('role','option');root.append(item);}
      if(!rows.length)root.innerHTML='<p class="detail-empty">没有匹配的笔记，试试其他关键词。</p>';
    };
    $('#relationSearch').oninput=draw;$('#relationSearch').onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();$('#relationChoices button')?.focus();}};draw();$('#relationSearch').focus();
  }
  function historyWhen(value){
    const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';
    const day=date=>{const x=new Date(date);return new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();};
    const days=Math.floor((day(Date.now())-day(d))/86400000);
    const pad=n=>String(n).padStart(2,'0'),clock=`${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    if(days===0)return '今日 '+clock;if(days===1)return '昨日 '+clock;if(days>=2&&days<=6)return days+' 天前 '+clock;return historyFull(value);
  }
  function historyFull(value){const d=new Date(value),pad=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;}
  function showHistory(id){
    const m=note(id);if(!m)return;const historyBase=MemoCore.clone(m),editingAtOpen=api.editingId()===id;
    const cutoff=Date.now()-30*86400000,recent=value=>{const time=Date.parse(value.created);return !Number.isFinite(time)||time>=cutoff;};
    const candidates=[...(m.history||[]).map(value=>({kind:'saved',label:'正文变化',value})),...api.draftVersions(id).map(value=>({kind:'draft',label:'本地草稿',value}))].filter(item=>recent(item.value)).sort((a,b)=>Date.parse(b.value.created)-Date.parse(a.value.created));
    const grouped=new Map();
    for(const item of candidates){const time=Date.parse(item.value.created);if(!Number.isFinite(time))continue;const key=Math.floor(time/60000);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(item);}
    // The app aggregates every source that falls in the same minute, then shows the newest saved revision in that minute.
    const allVersions=[...grouped].sort((a,b)=>b[0]-a[0]).map(([,entries])=>{entries.sort((a,b)=>Date.parse(b.value.created)-Date.parse(a.value.created));return entries.find(item=>item.kind==='saved')||entries[0];});
    let chosen=null,loading=false;
    api.modal('历史版本',`<section class="history-panel"><div class="history-layout"><aside class="history-sidebar"><nav id="historyVersions" aria-label="选择历史版本"></nav><p class="history-empty" id="historyEmpty" hidden>暂无历史版本</p><p class="history-tip">系统会自动保存 30 天内编辑过的历史版本，</p></aside><section class="history-document"><div class="history-document-head"><time id="historyLabel" role="status" aria-live="polite"></time><button id="loadHistory" type="button" disabled>恢复</button></div><p class="history-restore-tip">该旧版本只能恢复正文，当前附件会保留</p><article class="history-preview-card"><div id="historyPreview" class="memo-content"></div></article><p id="historyStatus" role="status"></p></section></div><div id="historyRestoreConfirm" class="history-restore-confirm" hidden><section class="history-restore-card" role="alertdialog" aria-modal="true" aria-labelledby="historyRestoreTitle" aria-describedby="historyRestoreText"><h3 id="historyRestoreTitle">恢复</h3><p id="historyRestoreText"></p><div><button id="historyRestoreCancel" type="button">取消</button><button id="historyRestoreContinue" class="primary-button" type="button">恢复</button></div></section></div></section>`);
    const panel=$('.history-panel'),title=$('#dialogTitle'),header=title.parentElement,back=document.createElement('button'),narrow=matchMedia('(max-width:419px)');
    back.type='button';back.className='history-back';back.setAttribute('aria-label','返回历史版本列表');back.textContent='‹';header.insertBefore(back,title);
    let mobileDetail=false;
    const syncHistoryLayout=()=>{if(!panel.isConnected)return;panel.classList.toggle('history-mobile-detail',narrow.matches&&mobileDetail);back.hidden=!(narrow.matches&&mobileDetail);title.textContent=narrow.matches&&mobileDetail&&chosen?historyWhen(chosen.value.created):'历史版本';};
    back.onclick=()=>{mobileDetail=false;syncHistoryLayout();$('#historyVersions [aria-pressed=true]')?.focus({preventScroll:true});};
    const onResize=()=>{if(!narrow.matches)mobileDetail=false;syncHistoryLayout();};narrow.addEventListener('change',onResize);
    $('#dialog').addEventListener('close',()=>{narrow.removeEventListener('change',onResize);back.remove();},{once:true});
    const preview=item=>{
      if(loading)return;chosen=item;$('#historyStatus').textContent='';
      $('#historyLabel').textContent=historyFull(item.value.created);$('#historyLabel').dateTime=item.value.created;
      $('#historyPreview').innerHTML=api.rich(item.value);
      $('#loadHistory').disabled=m.deleted||editingAtOpen;
      if(editingAtOpen)$('#historyStatus').textContent='请先保存或取消当前编辑，再恢复历史版本';
      $('#historyVersions').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.index)===allVersions.indexOf(item))));
      $('.history-document').scrollTop=0;
    };
    const draw=()=>{
      const visible=allVersions;
      $('#historyEmpty').hidden=visible.length>0;
      const nav=$('#historyVersions');nav.replaceChildren();
      visible.forEach(item=>{const index=allVersions.indexOf(item),b=document.createElement('button');b.type='button';b.dataset.index=index;b.dataset.kind=item.kind;b.className='history-version';b.setAttribute('aria-pressed',String(item===chosen));b.setAttribute('aria-controls','historyPreview');b.innerHTML=`<time datetime="${item.value.created}">${esc(historyWhen(item.value.created))}</time><span>${esc(item.label||(item.value.content.length+' 字'))}</span>`;b.onclick=()=>{preview(item);if(narrow.matches){mobileDetail=true;syncHistoryLayout();$('#loadHistory').focus({preventScroll:true});}};nav.append(b);});
      if(!chosen||!visible.includes(chosen))chosen=visible[0]||null;if(chosen)preview(chosen);else{$('#historyLabel').textContent='';$('#historyPreview').replaceChildren();$('#loadHistory').disabled=true;}
    };
    $('#historyVersions').onkeydown=e=>{if(loading||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;const items=[...$('#historyVersions').querySelectorAll('button')],index=items.indexOf(document.activeElement);e.preventDefault();const next=items[e.key==='Home'?0:e.key==='End'?items.length-1:(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length];next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});next.click();};
    const restoreVersion=async()=>{
      if(loading||api.busy()||!chosen||m.deleted)return;
      loading=true;$('#loadHistory').disabled=true;$('#historyVersions').querySelectorAll('button').forEach(b=>b.disabled=true);
      try{if(!await api.restoreHistoryCommit(id,chosen.value,historyBase)&&$('#historyStatus'))$('#historyStatus').textContent='恢复未完成，请重试';}
      catch(error){if($('#historyStatus'))$('#historyStatus').textContent=error.message;}
      finally{loading=false;if($('#loadHistory')){$('#loadHistory').disabled=m.deleted||!chosen;$('#historyVersions').querySelectorAll('button').forEach(b=>b.disabled=false);}}
    };
    const hideRestore=()=>{const box=$('#historyRestoreConfirm');if(!box||box.hidden)return;box.hidden=true;if($('#loadHistory'))$('#loadHistory').focus({preventScroll:true});};
    $('#loadHistory').onclick=()=>{if(loading||api.busy()||!chosen||m.deleted)return;const box=$('#historyRestoreConfirm');$('#historyRestoreText').textContent=`恢复到此版本？${historyFull(chosen.value.created)} · ${chosen.value.content.length} 字`;box.hidden=false;$('#historyRestoreCancel').focus({preventScroll:true});};
    $('#historyRestoreCancel').onclick=hideRestore;
    $('#historyRestoreContinue').onclick=async()=>{const box=$('#historyRestoreConfirm');box.hidden=true;await restoreVersion();};
    $('#historyRestoreConfirm').onclick=event=>{if(event.target.id==='historyRestoreConfirm')hideRestore();};
    $('#historyRestoreConfirm').onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();hideRestore();}};
    draw();syncHistoryLayout();
  }
  async function openWindow(id,floating){try{await window.memoDesktop.openNote(id,floating);}catch(error){const message=(error&&error.message)||'';api.toast(message.startsWith('浮窗内笔记已满')?message:'无法打开笔记窗口：'+message);}}
  function positionMenu(menu){const rect=menu.closest('.memo').querySelector('.memo-menu-button').getBoundingClientRect();positionMenuAt(menu,rect.right-menu.getBoundingClientRect().width,rect.bottom+5);}
  function positionMenuAt(menu,left,top){if(!menu)return;menu.style.position='fixed';menu.style.top='0';menu.style.left='0';menu.style.maxHeight=(innerHeight-16)+'px';const size=menu.getBoundingClientRect(),x=Math.max(8,Math.min(innerWidth-size.width-8,left)),fab=document.querySelector('#aiFindFab'),r=fab?.getBoundingClientRect(),bottom=r&&r.width&&x+size.width>r.left-6&&x<r.right+6?Math.min(innerHeight-8,r.top-6):innerHeight-8;menu.style.left=x+'px';menu.style.maxHeight=Math.max(80,bottom-8)+'px';menu.style.top=Math.max(8,Math.min(bottom-menu.getBoundingClientRect().height,top))+'px';menu.style.overflowY='auto';if(menu.querySelector('.memo-more-menu:not([hidden])'))toggleMore(menu,true);}

  function exitSelection(){selecting=false;selected.clear();selectionAnchor='';drawSelection();($('#multiSelect').getClientRects().length?$('#multiSelect'):$('#sortButton')).focus({preventScroll:true});}
  function selectNote(id,checked,range=false){
    const ids=api.filtered().map(m=>m.id),start=ids.indexOf(selectionAnchor),end=ids.indexOf(id);
    const targets=range&&start>=0&&end>=0?ids.slice(Math.min(start,end),Math.max(start,end)+1):[id];
    for(const target of targets)checked?selected.add(target):selected.delete(target);
    selectionAnchor=id;drawSelection();
  }
  function drawSelection(){
    const selectable=api.view()!=='find';$('#multiSelect').hidden=!selectable;if(!selectable){selecting=false;selected.clear();}
    document.body.classList.toggle('selecting-notes',selecting);$('#bulkBar').hidden=!selecting;$('#multiSelect').setAttribute('aria-pressed',String(selecting));
    $('#bulkCount').textContent='已选择 '+selected.size+' 条';const count=api.filtered().length;$('#bulkSelectAll').textContent=count&&selected.size===count?'取消全选':'全选当前结果（'+count+'）';
    const loaded=document.querySelectorAll('#memos>.memo').length;$('#bulkScope').textContent=`当前结果 ${count} 条${count>loaded?' · 已加载 '+loaded+' 条':''} · 全选包含未加载笔记`;
    $('#bulkSelectAll').disabled=!count||api.busy();
    for(const name of ['bulkTag','bulkCopy','bulkDelete'])$('#'+name).disabled=!selected.size||api.busy();
    let write=$('#bulkMaterialWriting');if(!write){write=document.createElement('button');write.id='bulkMaterialWriting';write.type='button';write.textContent='开始写作';$('#bulkCopy').after(write);write.onclick=async()=>{if(await startMaterialWriting([...selected],true))exitSelection();};}write.hidden=api.view()==='trash';write.disabled=!selected.size||api.busy();
    let aiButton=$('#bulkDiscoveryAI');if(!aiButton){aiButton=document.createElement('button');aiButton.id='bulkDiscoveryAI';aiButton.type='button';aiButton.textContent='AI 梳理';write.after(aiButton);aiButton.onclick=()=>{const ids=selectedRows().map(m=>m.id);if(ids.length>=2)showDiscovery(ids[0],ids);};}
    const aiRows=selectedRows();aiButton.hidden=api.view()==='trash'||!window.memoDesktop?.discoveryAIPreview;aiButton.disabled=api.busy()||aiRows.length<2||aiRows.length>6||aiRows.some(m=>m.deleted||MemoCore.isDocument(m)||!m.content?.trim())||aiRows.reduce((sum,m)=>sum+(m.content?.length||0),0)>12000;aiButton.title='选择 2–6 条文字笔记，最多 12000 字';
    $('#bulkTag').hidden=api.view()==='trash';$('#bulkDelete').textContent=api.view()==='trash'?'批量恢复':'移入回收站';
    document.querySelectorAll('.memo').forEach(article=>{const checked=selected.has(article.dataset.id);article.classList.toggle('is-selected',checked);const box=article.querySelector('.memo-selection');if(box){box.hidden=!selecting;box.querySelector('input').checked=checked;}});
  }
  function beginSelection(id){context=api.context();selecting=true;if(id)selected.add(id);api.closeMenu();api.render();}
  function batchTagDialog(){
    api.modal('批量添加标签',`<p>为所选 ${selected.size} 条笔记添加标签。已有标签不会重复添加。</p><label for="bulkTagInput">标签名称</label><input id="bulkTagInput" list="bulkTagOptions" placeholder="例如：阅读/摘录 工作"><datalist id="bulkTagOptions"></datalist><p class="dialog-hint">多个标签用空格或逗号分隔。只添加所填标签，不替换原有标签。</p><div id="bulkTagPreview" class="bulk-tag-preview" role="status" aria-live="polite"></div><p id="bulkStatus" role="status"></p><div class="dialog-actions"><button id="cancelBulkOperation">取消</button><button id="confirmBulkTag" class="primary-button">添加标签</button></div>`);
    const parseTags=()=>[...new Set($('#bulkTagInput').value.split(/[\s,，]+/).filter(Boolean).map(MemoCore.normalizeTag))];
    $('#cancelBulkOperation').onclick=()=>$('#dialog').close();
    $('#bulkTagInput').oninput=()=>{const tags=parseTags(),root=$('#bulkTagPreview');root.replaceChildren();$('#bulkStatus').textContent='';if(!tags.length||tags.some(t=>!MemoCore.validTag(t)))return;for(const tag of tags){const count=selectedRows().filter(m=>!MemoCore.tagsOf(m.content).includes(tag)).length,p=document.createElement('p');p.textContent='#'+tag+' · 将添加到 '+count+' 条笔记'+(count<selected.size?' · '+(selected.size-count)+' 条已包含':'');root.append(p);}};
    const tags=[...new Set([...api.state().extraTags,...api.state().memos.filter(m=>!m.deleted).flatMap(m=>MemoCore.tagsOf(m.content))])];for(const tag of tags){const option=document.createElement('option');option.value=tag;$('#bulkTagOptions').append(option);}
    $('#confirmBulkTag').onclick=async()=>{
      const tags=[...new Set($('#bulkTagInput').value.split(/[\s,，]+/).filter(Boolean).map(MemoCore.normalizeTag))];
      if(!tags.length||tags.some(tag=>!MemoCore.validTag(tag))){$('#bulkStatus').textContent='请输入有效标签，例如 阅读/摘录';return;}
      if(selectedRows().every(m=>tags.every(tag=>MemoCore.tagsOf(m.content).includes(tag)))){$('#bulkStatus').textContent='所选笔记已包含这些标签，无需重复添加。';return;}
      await commitBatch('tag',tags);
    };$('#bulkTagInput').focus();
  }
  function batchDeleteDialog(){
    const restore=api.view()==='trash';api.modal(restore?'批量恢复':'移入回收站',`<p>${restore?'恢复':'将'}所选 ${selected.size} 条笔记${restore?'到全部笔记':'移入回收站'}？${restore?'':'内容仍可在回收站中找回。'}</p><p id="bulkStatus" role="status"></p><div class="dialog-actions"><button id="cancelBulkOperation">取消</button><button id="confirmBulkDelete" class="${restore?'primary-button':'danger'}">${restore?'恢复':'移入回收站'}</button></div>`);
    $('#cancelBulkOperation').onclick=()=>$('#dialog').close();$('#confirmBulkDelete').onclick=()=>commitBatch(restore?'restore':'delete');
  }
  async function commitBatch(operation,tags=[]){
    if(api.busy())return;
    const ids=[...selected];if(ids.includes(api.editingId())){$('#bulkStatus').textContent='所选笔记中有正在编辑的记录，请先保存或取消编辑。';return;}
    const affected=operation==='tag'?selectedRows().filter(m=>tags.some(tag=>!MemoCore.tagsOf(m.content).includes(tag))).length:ids.length;const before=MemoCore.clone(api.state()),controls=[...$('#dialog').querySelectorAll('button,input')],block=e=>e.preventDefault();controls.forEach(b=>b.disabled=true);$('#dialog').addEventListener('cancel',block);$('#bulkStatus').textContent='正在保存…';
    try{
      let desired=before;if(operation==='tag')for(const tag of tags)desired=MemoCore.batch(desired,ids,'tag',tag);else desired=MemoCore.batch(desired,ids,operation);
      if(!await api.commit(desired)){$('#bulkStatus').textContent='操作未完成，所选笔记保留。可刷新后重试。';return;}
      const after=MemoCore.clone(api.state());$('#dialog').close();exitSelection();api.toast(operation==='tag'?'已为 '+affected+' 条笔记添加标签'+(affected<ids.length?'，其余笔记已包含':''):operation==='delete'?'已将 '+ids.length+' 条笔记移入回收站':'已恢复 '+ids.length+' 条笔记',()=>api.undo(before,after));
    }catch(error){$('#bulkStatus').textContent=error.message;}finally{controls.forEach(b=>b.disabled=false);$('#dialog').removeEventListener('cancel',block);drawSelection();}
  }
  async function copySelected(){
    const rows=selectedRows(),text=rows.map(m=>m.content).join('\n\n---\n\n');if(!rows.length)return;
    try{
      if(window.ClipboardItem&&navigator.clipboard?.write){const html=rows.map(m=>api.rich(m)).join('<hr>');await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})]);}
      else await navigator.clipboard.writeText(text);
      exitSelection();api.toast('已复制 '+rows.length+' 条笔记');
    }catch{api.modal('复制所选笔记','<p>请选择下方内容并复制。</p><textarea id="bulkCopyText" readonly rows="12"></textarea>');$('#bulkCopyText').value=text;$('#bulkCopyText').focus();$('#bulkCopyText').select();}
  }

  window.MemoInteractions={
    walk:openWalk,topicMap:openTopicMap,
    shareInsightReport(report,onClose){const m={created:report.created,content:report.content,html:report.html,images:[]};openShareImage(m,{...api,rich:note=>note.html||'<p>'+MemoMarkup.escape(note.content)+'</p>'},{kind:'insight',onClose});},
    init(handlers){
      api=handlers;context=api.context();$('#linkMemo').onclick=chooseRelation;renderFloat();
      const toggle=document.createElement('button');toggle.id='multiSelect';toggle.type='button';toggle.className='multi-select-toggle';toggle.textContent='多选';toggle.setAttribute('aria-pressed','false');toggle.onclick=()=>selecting?exitSelection():beginSelection();$('.title-row').append(toggle);
      const bar=document.createElement('section');bar.id='bulkBar';bar.hidden=true;bar.className='bulk-bar';bar.setAttribute('aria-label','批量操作');bar.innerHTML='<span id="bulkCount" role="status"></span><span id="bulkScope" class="bulk-scope"></span><button id="bulkSelectAll">全选当前结果</button><button id="bulkTag">添加标签</button><button id="bulkCopy">复制</button><button id="bulkDelete">移入回收站</button><button id="bulkExit" aria-label="退出多选">退出</button>';$('#memos').before(bar);
      $('#bulkExit').onclick=exitSelection;$('#bulkSelectAll').onclick=()=>{const ids=api.filtered().map(m=>m.id);selected=selected.size===ids.length?new Set():new Set(ids);selectionAnchor='';drawSelection();};$('#bulkTag').onclick=batchTagDialog;$('#bulkDelete').onclick=batchDeleteDialog;$('#bulkCopy').onclick=copySelected;
      document.addEventListener('pointerdown',e=>{if(!e.target.closest('.memo-menu,.memo-menu-button')&&$('.memo-menu'))api.closeMenu();});
      document.addEventListener('click',e=>{
        const link=e.target.closest('[data-memo-id]');if(link&&!link.closest('#editor')){e.preventDefault();e.stopImmediatePropagation();const target=note(link.dataset.memoId);if(!target||target.deleted){api.toast('关联笔记暂不可用');return;}openDetail(target.id,'quoted');return;}
        const article=e.target.closest('.memo');if(selecting&&article&&!e.target.closest('button,a,input,label')&&getSelection().isCollapsed){e.preventDefault();e.stopImmediatePropagation();selectNote(article.dataset.id,!selected.has(article.dataset.id),e.shiftKey);}
      },true);
      document.addEventListener('keydown',e=>{
        const menu=e.target.closest?.('.memo-menu');if(menu){const scope=e.target.closest('.memo-more-menu')||menu,items=[...scope.querySelectorAll('button')].filter(b=>b.getClientRects().length&&(scope!==menu||!b.closest('.memo-more-menu'))),index=items.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();items[e.key==='Home'?0:e.key==='End'?items.length-1:(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}if(e.key==='ArrowRight'&&e.target.dataset.action==='more'){e.preventDefault();toggleMore(menu,true);menu.querySelector('.memo-more-menu button')?.focus();}if(e.key==='ArrowLeft'&&scope!==menu){e.preventDefault();toggleMore(menu,false);menu.querySelector('[data-action=more]').focus();}if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(scope!==menu){toggleMore(menu,false);menu.querySelector('[data-action=more]')?.focus({preventScroll:true});return;}const id=menu.closest('.memo').dataset.id;api.closeMenu();document.querySelector(`[data-id="${id}"] .memo-menu-button`)?.focus({preventScroll:true});}return;}
        if(!selecting||$('#dialog').open||$('#lightbox').open||e.isComposing)return;
        const editable=e.target.isContentEditable||e.target.closest('input,textarea,select');if(editable)return;
        if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();exitSelection();}
        if((e.key==='Delete'||e.key==='Backspace')&&selected.size){e.preventDefault();e.stopImmediatePropagation();batchDeleteDialog();}
        if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'&&selecting){e.preventDefault();e.stopImmediatePropagation();const ids=api.filtered().map(m=>m.id);selected=selected.size===ids.length?new Set():new Set(ids);selectionAnchor='';drawSelection();}
        if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'&&selected.size){e.preventDefault();copySelected();}
      },true);
      $('#dialog').addEventListener('close',restoreDetailOrigin);
      $('#memos').addEventListener('scroll',()=>{const menu=$('.memo-menu');if(menu)positionMenu(menu);});window.addEventListener('resize',()=>api.closeMenu());
      if(window.memoDesktop){
        window.memoDesktop.onOpenMemo(async id=>{await api.refresh();const m=note(id);if(m&&!m.deleted){openDetail(id);}else api.toast('原笔记已移除');});
        window.memoDesktop.onOpenMemoLinkError?.(()=>api.toast('笔记链接无效，请重新复制完整链接'));
      }
    },
    finishDetailEdit,openDetail,openDatePicker,showRelated,showSimilar,chooseRelation,showHistory,positionMenu,positionMenuAt,toggleMore,isSelecting:()=>selecting,
    async menuAction(action,m){
      if(action==='share'){openShareImage(m,api);return true;}
      if(action==='copy-link'){await copyReference(m);return true;}
      if(action==='related'){showRelated(m.id);return true;}
      if(action==='ask-ai'){api.closeMenu();window.MemoShell?.askAbout(m.id);return true;}if(action==='discover'){showDiscovery(m.id);return true;}
      if(action==='similar'){api.modal('相关笔记','<div id="similarNotes"></div>');const list=MemoCore.related(api.state().memos,m.id),root=$('#similarNotes');for(const item of list)root.append(row(item.memo));if(!list.length)root.textContent='暂无相关笔记，可通过共同标签或引用关联记录。';return true;}
      return false;
    },
    async action(action,m){if(action==='ask-ai'){api.closeMenu();window.MemoShell?.askAbout(m.id);return true;}if(action==='detail'){openDetail(m.id);return true;}if(action==='annotate'){api.annotate(m.id);return true;}if(action==='history'){showHistory(m.id);return true;}if(action==='select'){beginSelection(m.id);return true;}if(action==='window'){await openWindow(m.id,false);return true;}if(action==='float'){addFloat(m.id);return true;}if(action==='related'){showRelated(m.id);return true;}if(action==='discover'){showDiscovery(m.id);return true;}return false;},
    render(){
      if(!api)return;const referenceCollapse=api.state().display?.collapseReferences!==false;if(lastReferenceCollapse!==null&&lastReferenceCollapse!==referenceCollapse)relatedExpanded.clear();lastReferenceCollapse=referenceCollapse;if(context!==api.context()){selected.clear();selectionAnchor='';selecting=false;context=api.context();}
      const visible=new Set(api.filtered().map(m=>m.id));selected=new Set([...selected].filter(id=>visible.has(id)));
      document.querySelectorAll('.memo').forEach(article=>{
        if(article.classList.contains('inline-edit-card'))return;const m=note(article.dataset.id);if(!m)return;if(api.view()==='review')discoveryHint(article.querySelector('.review-actions [data-action=discover]'),m.id,'相关记录');MemoMarkup.highlight(article.querySelector('.memo-content'),api.query());
        const menu=article.querySelector('.memo-menu');
        if(menu&&!menu.dataset.refined){buildNoteMenu(menu,m);}
        if(menu){menu.setAttribute('role','menu');menu.setAttribute('aria-label','笔记操作');menu.querySelectorAll('button').forEach(b=>b.setAttribute('role','menuitem'));positionMenu(menu);}
        const head=article.querySelector('.memo-head');if(head&&!article.querySelector('.memo-selection')){const label=document.createElement('label');label.className='memo-selection';const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.setAttribute('aria-label','选择笔记：'+title(m));checkbox.onclick=e=>selectNote(m.id,checkbox.checked,e.shiftKey);label.append(checkbox);head.prepend(label);}
        article.querySelector('.source-link')?.remove();article.querySelector('.reference-summary')?.remove();article.querySelector('.related-memos')?.remove();
        const links=MemoCore.relationships(api.state().memos,m.id),related=relatedMarkup(m,links);
        if(related){article.insertAdjacentHTML('beforeend',related);const toggle=article.querySelector('[data-related-toggle]');if(toggle)toggle.onclick=e=>{e.stopPropagation();if(relatedExpanded.has(m.id))relatedExpanded.delete(m.id);else relatedExpanded.add(m.id);window.MemoInteractions.render();article.querySelector('[data-related-toggle]')?.focus({preventScroll:true});};for(const button of article.querySelectorAll('[data-related-open]')){button.onclick=e=>{e.stopPropagation();const id=button.dataset.relatedOpen;if(!id)return;openDetail(button.dataset.relatedKind==='incoming'?m.id:id,'quoted');};}}
      });drawSelection();
    },
    focusMenu(keyboard=true){const focus=()=>{const menu=$('.memo-menu');if(!menu)return false;menu.tabIndex=-1;(keyboard?menu.querySelector('button'):menu)?.focus({preventScroll:true});return true;};queueMicrotask(focus);setTimeout(focus,0);},
    isBusy(){return api.busy();}
  };
})();
