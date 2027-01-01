import {previewWritingImage} from './writing-images.js';
import {captureWritingPosition,restoreWritingPosition,createReadingSearch} from './writing-navigation.js';
import {absoluteNoteDate} from './note-metadata.js';
import {installMediaFeedback} from './media-feedback.js';
installMediaFeedback();
import {relationGroups} from './note-relations.js';
import {applyDisplayPreferences,sourceLabel,referenceGroup} from './display-preferences.js';
(() => {
  'use strict';
  document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=window.memoIcons[el.dataset.icon]||'';});
  const $=selector=>document.querySelector(selector);let lastOpenedId,transferredRefs,promote=false,floating=false,activeTheme='light',loadRevision=0,currentMemo=null,editing=false,saving=false,reading=false,editRevision=0,editImages=[],dirty=false;
  let draftReady=false,draftTimer=null,draftWrites=Promise.resolve(),draftError=null,lastDraft=null,draftRevision=0;
  let materialIds=[];
  const materialMatch=()=>JSON.stringify(materialIds)===JSON.stringify(currentMemo?.materialIds||[]);
  let savedStatusTimer,previewReloading=false,autoTimer=null,autoBlocked=false,autoPending=null,autoSaving=false;
  async function leaveWriting(){
    if(!editing||!dirty)return true;
    const document=MemoEditor.imageDocument(memoEditor,editImages);
    if(!promote&&memoEditor.getText().trim()===currentMemo.content.trim()&&document.html===currentMemo.html&&JSON.stringify(document.images)===JSON.stringify(currentMemo.images)&&materialMatch()){
      clearTimeout(draftTimer);
      await draftWrites;
      if(lastDraft&&!await window.memoNote.discardDraft(lastDraft))throw Error('恢复记录已变化');
      lastDraft=null;draftError=null;dirty=false;syncNativeState();setNoteSaveStatus('');
      return true;
    }
    const action=await MemoEditor.chooseUnsavedAction();
    if(action==='cancel')return false;
    if(action==='save'){await saveEditing({keepEditing:true});return !dirty;}
    await cancelEditing(true);
    return !dirty;
  }
  function setNoteSaveStatus(state){clearTimeout(savedStatusTimer);const button=$('#noteSaveStatus');MemoEditor.setWritingSaveStatus(button,state,{visible:longMode&&editing,action:['error','saveError'].includes(state)?'点击重试':state==='unsaved'?'保存文稿（Ctrl+S）':''});if(state==='saved'||state==='committed')savedStatusTimer=setTimeout(()=>{if(button.dataset.state===state)button.hidden=true;},2200);}
  const inFile=()=>!!$('#noteEditor').writingFiles?.active;
  function queueDraft(){
    if(inFile())return;
    clearTimeout(draftTimer);draftTimer=null;if(!editing||!dirty||!draftReady)return;
    const revision=draftRevision,doc=MemoEditor.imageDocument(memoEditor,editImages),value={base:currentMemo,references:transferredRefs,materialIds:[...materialIds],...(promote?{promote:true}:{}),content:memoEditor.getText(),html:doc.html,images:doc.images,selection:memoEditor.getSelection(),scrollTop:noteScroller.scrollTop,longMode};
    value.edit=memoEditor.editContext();
    if(longMode)value.viewport=$('#noteEditor').writingViewport.capture();
    draftWrites=draftWrites.then(()=>window.memoNote.writeDraft(value)).then(saved=>{lastDraft=saved;if(draftError&&$('#noteWindowStatus').textContent==='恢复草稿保存失败：'+draftError.message)$('#noteWindowStatus').textContent='';draftError=null;if(revision===draftRevision&&!draftTimer&&!autoBlocked)setNoteSaveStatus(longMode?'unsaved':'saved');}).catch(error=>{draftError=error;setNoteSaveStatus('error');$('#noteWindowStatus').textContent='恢复草稿保存失败：'+error.message;});
  }
  function scheduleDraft(){if(inFile())return;if(previewReloading||!editing||!dirty||!draftReady||saving)return;clearTimeout(draftTimer);draftTimer=setTimeout(queueDraft,300);}
  async function flushDraft(){queueDraft();await draftWrites;if(draftError)throw draftError;}
  let noteCloseInFlight=null;function requestClose(){if(noteCloseInFlight)return noteCloseInFlight;const task=performNoteClose();noteCloseInFlight=task;task.then(()=>{if(noteCloseInFlight===task)noteCloseInFlight=null;},()=>{if(noteCloseInFlight===task)noteCloseInFlight=null;});return task;}async function performNoteClose(){if(document.activeElement?.matches('.writing-caption-input'))document.activeElement.blur();if(autoPending)await autoPending;if(saving||reading)return;if($('#noteEditor').writingFiles&&!await $('#noteEditor').writingFiles.leave())return;rememberReadingView();try{if($('#noteEditor').flushWritingAIChat&&!await $('#noteEditor').flushWritingAIChat()){ $('#noteWindowStatus').textContent='AI 对话尚未保存，请打开 AI 侧栏重试后关闭。';return;}if(longMode&&!await leaveWriting())return;await flushDraft();await window.memoNote.close();}catch(error){$('#noteWindowStatus').textContent='关闭失败，内容仍保留：'+error.message;}finally{$('#noteEditor').cancelWritingAIChatClose?.();}}
  function compactReferences(root,links){
    const rows=Object.values(links||{}).flat(),map=new Map(rows.flatMap(item=>[[item.id,item],...(item.sourceSlug?[[item.sourceSlug,item]]:[])]));
    root.querySelectorAll('a[data-memo-id]').forEach(link=>{
      const source=map.get(link.dataset.memoId);if(!source)return;
      const stamp=typeof source.created==='string'?source.created.slice(0,16).replace('T',' '):'';
link.className='memo-reference-link';link.textContent='';const label='查看关联笔记：'+(source.content||'').replace(/\s+/g,' ').slice(0,80);link.setAttribute('aria-label',label);link.title=label;
    });
    root.querySelectorAll('a[href^="http"]:not([data-memo-id])').forEach(link=>{if(!/^https?:\/\//i.test(link.textContent.trim()))return;try{link.textContent=new URL(link.href).hostname+'...';link.className='blank-memo-link';}catch{}});
  }
  const memoEditor=window.MemoEditor?.create($('#noteEditor'),{preserveTablesOnPaste:true,imageSource:index=>editImages[index]||'',imageCollection:()=>editImages,canPasteImages:()=>editing&&!saving&&!reading&&draftReady,onMessage:message=>{$('#noteWindowStatus').textContent=message;},onFiles:files=>addImages(files),onChange:()=>{if(editing){if($('#noteWindowStatus').textContent==='已保存')$('#noteWindowStatus').textContent='';dirty=true;draftRevision++;if(!autoBlocked)setNoteSaveStatus('unsaved');if(longMode)$('#noteWindowTitle').textContent=longDocumentTitle();syncNativeState();$('#noteCharCount').textContent=String(memoEditor.getDisplayText().length);scheduleDraft();}},onSelection:scheduleDraft});
  $('#noteEditor').addEventListener('writing-message',e=>{$('#noteWindowStatus').textContent=e.detail;});
  $('#noteEditor').addEventListener('writing-insert-image',()=>$('#noteImageInput').click());
  const readingHeadings=()=>[...$('#noteContent').querySelectorAll('h1,h2,h3,h4,h5,h6')];
  const outlineEditor={
    headings:()=>editing||inFile()?memoEditor.headings():readingHeadings().map((node,pos)=>({pos,level:Number(node.tagName[1]),text:node.textContent})),
    goToHeading(pos){
      if(editing||inFile())return memoEditor.goToHeading(pos);
      const heading=readingHeadings()[pos];
      if(!heading)return false;
      noteScroller.scrollTop+=heading.getBoundingClientRect().top-noteScroller.getBoundingClientRect().top-24;
      return true;
    },
    visibleHeading(headings){
      if(editing||inFile())return memoEditor.visibleHeading(headings);
      const top=noteScroller.getBoundingClientRect().top+28;
      const nodes=readingHeadings();
      let left=0,right=nodes.length-1,active=0;
      while(left<=right){
        const middle=(left+right)>>1;
        if(nodes[middle].getBoundingClientRect().top<=top){active=middle;left=middle+1;}else right=middle-1;
      }
      return active;
    }
  };
  const readingSearch=createReadingSearch($('#noteContent'),document.querySelector('.note-window-content'));
  const searchEditor=new Proxy(memoEditor,{get(target,key){
    const owner=editing||inFile()?target:readingSearch;
    const value=owner[key];
    return typeof value==='function'?value.bind(owner):value;
  }});
  const formatting=MemoEditor.createFormatMenu($('#noteEditor'),memoEditor,{getImages:()=>editImages,documentKey:()=>currentMemo?.id||null,getSourceDocumentId:()=>inFile()?null:currentMemo?.id,getMaterialIds:()=>materialIds,setMaterialIds:ids=>{if(inFile()||!currentMemo||saving||reading)return false;if(!editing)startEditing();if(!editing)return false;materialIds=MemoCore.materialIds(ids,currentMemo.id);dirty=true;draftRevision++;syncNativeState();setNoteSaveStatus("unsaved");scheduleDraft();return true;},getDocument:()=>editing?MemoEditor.imageDocument(memoEditor,editImages):{html:currentMemo.html||MemoEditor.plainHTML(currentMemo.content),images:currentMemo.images,title:longDocumentTitle()},onMarkdown:parsed=>{editImages=parsed.images;memoEditor.insertHTML(parsed.html);renderEditImages();},enabled:()=>(editing||inFile())&&(!saving||autoSaving)&&!reading,outlineEditor,searchEditor,onRename:()=>{if(saving&&!autoSaving||reading)return null;startEditing();return memoEditor;},beforeOpenWriting:leaveWriting,navigationEnabled:()=>longMode&&(!saving||autoSaving)&&!reading,onClipboard:action=>window.memoNote.editClipboard(action),onFormat:()=>{if(inFile())return;$('#noteCharCount').textContent=String(memoEditor.getDisplayText().length);},onCopyAs:action=>window.memoNote.writeClipboard(action),onReadClipboardText:()=>window.memoNote.readClipboardText()});
  const finishEditing=document.createElement('button');
  finishEditing.id='finishNoteEditing';
  finishEditing.type='button';
  finishEditing.hidden=true;
  const readingToggle=document.createElement('button');
  readingToggle.id='writingReadEdit';readingToggle.type='button';
  readingToggle.onclick=()=>{if(editing)finishEditing.click();else startEditing();};
  $('#noteWritingMode').before(readingToggle);
  $('#closeNote').before(finishEditing);
  function expandWriting(){
    if(!currentMemo||currentMemo.deleted||reading||saving)return;
    promote=!MemoCore.isDocument(currentMemo);
    if(!editing){startEditing();memoEditor.focusEnd();}
    updateWritingMode();if(promote){dirty=true;draftRevision++;syncNativeState();}scheduleDraft();
  }
  MemoEditor.installWritingWindowControls(window.memoNote,{
    available:()=>currentMemo&&!currentMemo.deleted&&!promote&&!MemoCore.isDocument(currentMemo),
    run:expandWriting
  });
  // In long writing, dates belong to document information, not the page itself.
  const writingMenu=$('.writing-window-tools'),documentMeta=document.createElement('div');
  documentMeta.className='writing-document-meta';documentMeta.hidden=true;documentMeta.setAttribute('aria-label','文稿时间');
  const dateRows=[['创建于','created'],['最后修改','updated']].map(([label,key])=>{
    const row=document.createElement('div'),caption=document.createElement('span'),time=document.createElement('time');
    caption.textContent=label;time.dataset.documentTime=key;row.append(caption,time);documentMeta.append(row);return {row,time,key};
  });
  writingMenu?.querySelector(':scope > div')?.append(documentMeta);
  function syncDocumentMeta(){
    documentMeta.hidden=!currentMemo||inFile()||!document.body.classList.contains('long-writing');
    for(const {row,time,key}of dateRows){const value=currentMemo?.[key],formatted=absoluteNoteDate(value);row.hidden=!formatted;time.textContent=formatted;if(formatted)time.dateTime=value;else time.removeAttribute('datetime');}
  }
  writingMenu?.addEventListener('toggle',()=>{if(writingMenu.open)syncDocumentMeta();});
  const fontZoom=MemoEditor.createFontZoom();MemoEditor.installReadingSettings(fontZoom);
  document.addEventListener('keydown',event=>{if(!memoEditor.isComposing())fontZoom.handle(event);},true);
  const systemTheme=matchMedia('(prefers-color-scheme: dark)');
  const applyTheme=()=>document.body.classList.toggle('dark',activeTheme==='dark'||(activeTheme==='system'&&systemTheme.matches));
  systemTheme.addEventListener('change',()=>{if(activeTheme==='system')applyTheme();});
  async function open(id){try{if(longMode&&!await leaveWriting())return;await window.memoNote.open(id);}catch(error){$('#noteWindowStatus').textContent=error.message;}}
  async function load(){
    const revision=++loadRevision;
    try{
      const info=await window.memoNote.read();if(revision!==loadRevision)return;activeTheme=info.theme;applyTheme();window.MemoAccent?.apply(info.display?.accentTheme);if(inFile())return;floating=info.floating;applyDisplayPreferences(info.display);fontZoom.setBase(MemoCore.displayPreferences(info.display).fontSize);document.dispatchEvent(new Event('writing-preferences-applied'));$('#floatNote').setAttribute('aria-pressed',String(floating));$('#floatNote').title=floating?'取消窗口置顶':'窗口置顶';$('#floatNote').setAttribute('aria-label',$('#floatNote').title);
      if(editing){
        if(info.expand&&!saving&&!reading){
          promote=!MemoCore.isDocument(currentMemo);
          longMode=await window.memoNote.writingMode(true);updateWritingMode();memoEditor.focus();if(promote){dirty=true;draftRevision++;syncNativeState();}scheduleDraft();
        }
        return;
      }
      const opening=lastOpenedId!==info.memo?.id;
      if(opening)classificationNotice.hidden=true;
      lastOpenedId=info.memo?.id;
      const previousPosition=currentMemo?.id===info.memo?.id&&longMode?captureWritingPosition(noteScroller,$('#noteContent')):null;
      $('#noteImages').replaceChildren();$('#noteAnnotations').replaceChildren();
      if(!info.memo){$('#editNoteHere').hidden=true;$('#noteDate').textContent='';$('#noteContent').textContent='这条笔记暂不可用。';$('#noteWindowStatus').textContent='';$('#editNote').disabled=true;return;}
      if(editing)return;
      const m=MemoCore.validate({memos:[info.memo]}).memos[0];currentMemo=m;materialIds=[...(m.materialIds||[])];$('#editNoteHere').hidden=editing;$('#noteDate').textContent=absoluteNoteDate(m.created);$('#noteWindowTitle').textContent='';$('#noteDate').dateTime=m.created;document.title='Fomo · '+absoluteNoteDate(m.created);const html=MemoEditor.prepareImages(m.html||MemoEditor.plainHTML(m.content),m.images);$('#noteContent').innerHTML=MemoMarkup.rich({...m,html},{images:true});$('#noteContent').querySelectorAll('img[data-image-index]').forEach(image=>{const index=Number(image.dataset.imageIndex),src=m.images[index];if(!src){image.remove();return;}image.src=src;if(!image.alt)image.alt='';image.className='note-inline-image';});compactReferences($('#noteContent'),info.links);MemoEditor.renderReadingStructures($('#noteContent'));
      document.querySelector('.note-origin')?.remove();const origin=document.createElement('span');origin.className='note-origin';origin.textContent=sourceLabel(m);$('#noteDate').after(origin);
      if(m.audio){const audio=document.createElement('audio');audio.controls=true;audio.preload='metadata';audio.src=m.audio;audio.setAttribute('aria-label','笔记语音');$('#noteImages').append(audio);}
      if(m.video){const video=document.createElement('video');video.controls=true;video.preload='metadata';video.src=m.video;video.setAttribute('aria-label','笔记视频');$('#noteImages').append(video);}
      const groups=relationGroups(info.links);
      for(const [key,label]of [['annotations','批注'],['outgoing','引用的笔记'],['incoming','引用此笔记']]){
        if(key==='annotations')continue;const rows=key==='incoming'?[...new Map([...groups.annotations,...groups.incoming].map(n=>[n.id,n])).values()]:groups[key];if(!rows.length)continue;
        const root=referenceGroup($('#noteAnnotations'),label+' '+rows.length,key!=='annotations'&&info.display?.collapseReferences);
        const heading=document.createElement('h3');heading.textContent=label+' '+rows.length;root.append(heading);
        for(const item of rows){const b=document.createElement('button');b.className='related-choice';b.textContent=(item.content.trim().replace(/\s+/g,' ').slice(0,160)||'图片笔记')+(item.deleted?' · 在回收站中':'');b.disabled=!!item.missing;b.onclick=()=>open(item.id);root.append(b);}
      }
      $('#editNote').disabled=m.deleted;$('#noteWindowStatus').textContent=m.deleted?'原笔记在回收站中，可回主窗口恢复。':info.draftError?'恢复草稿读取失败，原文件已保留：'+info.draftError:'';
      const candidate=readingViews[m.id];
      const remembered=candidate&&Number.isInteger(candidate.index)&&Number.isFinite(candidate.offset)&&Number.isFinite(candidate.scrollTop)?candidate:null;
      if(!longMode&&(info.expand||opening&&(MemoCore.isDocument(m)||remembered?.longMode))){longMode=await window.memoNote.writingMode(true);updateWritingMode();}
      if(longMode)updateWritingMode();
      const readingPosition=previousPosition||remembered;
      if(longMode&&readingPosition&&!info.draft){
        restoreWritingPosition(noteScroller,$('#noteContent'),readingPosition);
        const restoredTop=noteScroller.scrollTop;
        for(const image of $('#noteContent').querySelectorAll('img')){
          image.addEventListener('load',()=>{if(revision===loadRevision&&!editing&&Math.abs(noteScroller.scrollTop-restoredTop)<=2)restoreWritingPosition(noteScroller,$('#noteContent'),readingPosition);},{once:true});
        }
      }
      if(info.draft&&!m.deleted){
        const recovered=info.draft;transferredRefs=recovered.references;
        promote=!MemoCore.isDocument(m)&&(info.expand||!!recovered.promote);
        if(!promote&&!info.expand&&!transferredRefs&&recovered.content===m.content&&recovered.html===(m.html||'')&&JSON.stringify(recovered.images)===JSON.stringify(m.images)&&JSON.stringify(recovered.materialIds??m.materialIds??[])===JSON.stringify(m.materialIds||[])){await window.memoNote.discardDraft(recovered);if(longMode)startEditing();return;}
        currentMemo=recovered.base;materialIds=[...(recovered.materialIds??currentMemo.materialIds??[])];lastDraft=recovered;draftReady=false;editImages=[...recovered.images];showEditing(true);memoEditor.setHTML(MemoEditor.prepareImages(recovered.html||MemoEditor.plainHTML(recovered.content),editImages));memoEditor.restoreEdit(recovered.edit);memoEditor.restoreSelection(recovered.selection);memoEditor.focus();dirty=true;syncNativeState();
        if(recovered.longMode&&!longMode){longMode=await window.memoNote.writingMode(true);updateWritingMode();}
        $('#noteWindowStatus').textContent=JSON.stringify(recovered.base)===JSON.stringify(m)?'已恢复未提交的修改':'已恢复未提交的修改；原笔记已更新，提交时将检查冲突';
        $('#noteEditor').writingViewport.restoreDraft(recovered);
        draftReady=true;autoBlocked=JSON.stringify(recovered.base)!==JSON.stringify(m);setNoteSaveStatus(autoBlocked?'conflict':'saved');if(autoBlocked) saveFailure.show(Error('原笔记已在其他窗口修改，恢复草稿已保留'));
      }else if(info.expand&&!m.deleted&&!info.draftError){
        expandWriting();
      }else if(longMode&&!m.deleted&&!info.draftError){startEditing();if(remembered?.selection&&remembered.updated===m.updated){memoEditor.restoreSelection(remembered.selection);restoreWritingPosition(noteScroller,$('#noteEditor .ProseMirror'),remembered);}}
    }catch(error){if(revision===loadRevision)$('#noteWindowStatus').textContent='无法读取：'+error.message;}
  }
  function showEditing(on){
    memoEditor.setEditable(on&&!saving&&!reading);
    readingSearch.setSearch('');memoEditor.setSearch('');editing=on;if(!on){promote=false;transferredRefs=undefined;}syncReadEdit();finishEditing.hidden=true;if(!on){dirty=false;draftReady=false;clearTimeout(draftTimer);clearTimeout(autoTimer);}syncNativeState();
    $('#editNoteHere').hidden=on||!currentMemo;$('#noteContent').hidden=on;$('#noteImages').hidden=on;$('#noteAnnotations').hidden=on;
    $('#noteEditor').hidden=!on;$('#noteEditImages').hidden=!on;$('#noteFormatBar').hidden=!on;$('#editNote').hidden=on;
    document.body.classList.toggle('note-editing',on);placeSaveActions();
    $('#noteEditor').dispatchEvent(new Event('writing-document-change'));
    if(on)$('#noteCharCount').textContent=String(memoEditor.getDisplayText().length);else setNoteSaveStatus('');
  }
  function textblockPosition(event,content){
    const range=document.caretRangeFromPoint?.(event.clientX,event.clientY);if(!range||!content?.contains(range.startContainer))return null;
    const element=range.startContainer.nodeType===Node.ELEMENT_NODE?range.startContainer:range.startContainer.parentElement;
    const selector='p,h1,h2,h3,h4,h5,h6,pre,li:not(:has(p,h1,h2,h3,h4,h5,h6,pre))',block=element?.closest(selector);if(!block||!content.contains(block))return null;
    const blocks=[...content.querySelectorAll(selector)].filter(node=>!node.closest('.annotation-parent')),index=blocks.indexOf(block);if(index<0)return null;
    const selected=document.createRange();selected.selectNodeContents(block);selected.setEnd(range.startContainer,range.startOffset);const fragment=selected.cloneContents();fragment.querySelectorAll('a[data-memo-id]').forEach(link=>link.textContent='fomo://note/'+link.dataset.memoId);return {index,offset:fragment.textContent.length};
  }
  let retainedEdit=null;
  function startEditing(position=null){
    if(inFile())return;
    if(!currentMemo||currentMemo.deleted||!memoEditor)return;
    if(editing||saving)return;
    const explicitPosition=!!position;
    const anchor=longMode?captureWritingPosition(noteScroller,$('#noteContent')):null;
    if(!position&&anchor?.block){
      const selector='p,h1,h2,h3,h4,h5,h6,pre,li:not(:has(p,h1,h2,h3,h4,h5,h6,pre))';
      const block=anchor.block.matches(selector)?anchor.block:anchor.block.querySelector(selector);
      const index=[...$('#noteContent').querySelectorAll(selector)].filter(node=>!node.closest('.annotation-parent')).indexOf(block);
      if(index>=0)position={index,offset:0};
    }
    let sourceLine=0;
    if(position&&currentMemo.annotationOf){
      const normalized=window.MemoMarkup.referenceBody(currentMemo);
      if(normalized.content!==currentMemo.content){
        if(!currentMemo.html)sourceLine=1;
        else{const template=document.createElement('template');template.innerHTML=window.MemoMarkup.clean(currentMemo.html);const first=template.content.firstElementChild;if(first?.matches('p,div')){const clone=first.cloneNode(true);clone.querySelectorAll('a[data-memo-id]').forEach(link=>link.remove());const text=clone.textContent.trim(),token=text.replace(/^关联自：\s*/, '');if(/^关联自：\s*$/.test(text)||(text.startsWith('关联自：')&&MemoCore.memoIdFromToken(token)===currentMemo.annotationOf))sourceLine=1;}}
      }
    }
    draftReady=false;editRevision++;editImages=[...currentMemo.images];
    memoEditor.setEditable(true);showEditing(true);renderEditImages();
    const resume=retainedEdit&&retainedEdit.id===currentMemo.id&&retainedEdit.html===(currentMemo.html||'');
    if(!resume)memoEditor.setHTML(MemoEditor.prepareImages(currentMemo.html||MemoEditor.plainHTML(currentMemo.content),editImages));
    dirty=false;autoBlocked=false;draftReady=true;setNoteSaveStatus('');syncNativeState();memoEditor.focusTextBlock((position?.index??0)+sourceLine,position?.offset??0);
    if(resume&&!explicitPosition)memoEditor.restoreSelection(retainedEdit.selection);
    if(anchor)restoreWritingPosition(noteScroller,$('#noteEditor').querySelector('.ProseMirror')||$('#noteEditor'),anchor);
  }
  const noteScroller=$('.note-window-content');
  let readingViews={};
  try{const value=JSON.parse(localStorage.getItem('fomo-writing-views')||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))readingViews=value;}catch{}
  function rememberReadingView(){
    if(!longMode||!currentMemo)return;
    const {index,offset,scrollTop}=captureWritingPosition(noteScroller,editing?$('#noteEditor .ProseMirror'):$('#noteContent'));
    delete readingViews[currentMemo.id];
    readingViews[currentMemo.id]={index,offset,scrollTop,longMode:true,...(editing?{selection:memoEditor.getSelection(),updated:currentMemo.updated}:{})};
    const ids=Object.keys(readingViews);for(const id of ids.slice(0,Math.max(0,ids.length-100)))delete readingViews[id];
    try{localStorage.setItem('fomo-writing-views',JSON.stringify(readingViews));}catch{}
  }
  window.addEventListener('beforeunload',rememberReadingView);
  let readingViewTimer;
  noteScroller.addEventListener('scroll',()=>{clearTimeout(readingViewTimer);readingViewTimer=setTimeout(rememberReadingView,180);},{passive:true});

  async function returnToReading(scrollTop){
    const anchor=longMode?captureWritingPosition(noteScroller,$('#noteEditor').querySelector('.ProseMirror')||$('#noteEditor')):null;
    retainedEdit=currentMemo&&MemoEditor.imageDocument(memoEditor,editImages).html===(currentMemo.html||'')?{id:currentMemo.id,html:currentMemo.html||'',selection:memoEditor.getSelection()}:null;
    showEditing(false);
    currentMemo=null;
    await load();
    if(editing||!currentMemo)return;
    updateWritingMode();
    if(anchor)restoreWritingPosition(noteScroller,$('#noteContent'),anchor);else noteScroller.scrollTop=scrollTop;
    $('#noteEditor').dispatchEvent(new Event('writing-document-change'));
    // A toolbar control stays reachable without scrolling the article back up.
    $('#noteWritingMode').focus({preventScroll:true});
  }
  const saveFailure=MemoEditor.createSaveFailure($('#noteWindowStatus'),{
    retry:()=>saveEditing({keepEditing:true}),
    copy:async()=>{
      await flushDraft();
      const document=MemoEditor.imageDocument(memoEditor,editImages);
      const result=await window.memoNote.save({content:memoEditor.getText(),html:document.html,images:document.images,base:currentMemo,draft:lastDraft,materialIds,asCopy:true});
      $('#noteWindowStatus').textContent='已保留为新文稿，原恢复草稿仍保留';
      saveFailure.hide();
      await window.memoNote.openWriting('note',result.memo.id,true);
    },
    view:async()=>{await flushDraft();const info=await window.memoNote.read();const dialog=document.createElement('dialog');dialog.className='writing-link-dialog';dialog.setAttribute('aria-label','已保存版本');const body=document.createElement('pre');body.style.whiteSpace='pre-wrap';body.textContent=info.memo?.content||'原文稿已不可用';const close=document.createElement('button');close.textContent='返回编辑';close.onclick=()=>dialog.close();dialog.append(body,close);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();}
  });
  const classificationNotice=$('#classificationNotice'),undoClassification=$('#undoClassification');
  let noticeTimer;
  function showClassification(message,undoable){
    clearTimeout(noticeTimer);
    classificationNotice.hidden=false;
    classificationNotice.querySelector('span').textContent=message;
    undoClassification.hidden=!undoable;
    noticeTimer=setTimeout(()=>{classificationNotice.hidden=true;},undoable?15000:3500);
  }
  undoClassification.onclick=async()=>{
    if(saving||reading||inFile()||!currentMemo||memoEditor.isComposing())return;
    clearTimeout(noticeTimer);
    saving=true;syncEditControls();memoEditor.setEditable(false);
    try{
      if(dirty)await flushDraft();
      const restored=await window.memoNote.undoPromotion();
      if(!restored){
        classificationNotice.hidden=true;
        $('#noteWindowStatus').textContent='文稿已变化，未撤销分类。可在文稿列表中移回短笔记。';
        return;
      }
      currentMemo=restored;materialIds=[...(restored.materialIds||[])];
      showClassification('已移回短笔记，扩写内容已保留',false);
      // Keep post-save edits as a draft against the new classification.
      if(dirty)await flushDraft();
    }catch(error){
      classificationNotice.hidden=true;
      $('#noteWindowStatus').textContent=error.message.replace(/^Error invoking remote method '[^']+': Error: /,'');
    }finally{
      saving=false;syncEditControls();memoEditor.setEditable(editing);
      if(editing)memoEditor.focus();
      else $('#noteWritingMode').focus({preventScroll:true});
    }
  };
  async function saveEditing({keepEditing=false,auto=false}={}){
    if(inFile())return;
    if(!memoEditor||!currentMemo||!editing||saving||reading)return;
    keepEditing=keepEditing||longMode;clearTimeout(autoTimer);if(!auto)autoBlocked=false;const version=draftRevision;
    const scrollTop=noteScroller.scrollTop;
    const content=memoEditor.getText(),document=MemoEditor.imageDocument(memoEditor,editImages),html=document.html;
    if(!content.trim()&&!document.images.length&&!currentMemo.audio&&!currentMemo.video){if(auto){await flushDraft();setNoteSaveStatus('saved');}else $('#noteWindowStatus').textContent='这里还没有内容，写下一点再保存。';return;}
    try{
      const moving=promote&&!MemoCore.isDocument(currentMemo);
      saving=true;autoSaving=auto;saveFailure.hide();syncEditControls();if(!auto)memoEditor.setEditable(false);if(!auto)$('#noteWindowStatus').textContent='正在保存…';
      await flushDraft();if(auto&&version!==draftRevision)return;const result=await window.memoNote.save({content,html,images:document.images,base:currentMemo,draft:lastDraft,promote,references:transferredRefs,materialIds:[...materialIds]});lastDraft=null;promote=false;transferredRefs=undefined;
      if(keepEditing){currentMemo=result.memo;syncDocumentMeta();dirty=version!==draftRevision;syncNativeState();rememberReadingView();}else await returnToReading(scrollTop);
      if(moving)showClassification('已移入文稿',true);
      else classificationNotice.hidden=true;
      $('#noteWindowStatus').textContent=result?.draftCleared===false?'已保存；恢复草稿暂未清理':moving||longMode&&keepEditing?'':'已保存';setNoteSaveStatus(moving?'':'committed');setTimeout(()=>{if(!editing&&$('#noteWindowStatus').textContent==='已保存')$('#noteWindowStatus').textContent='';},1800);
    }catch(error){autoBlocked=true;$('#noteWindowStatus').textContent='保存失败：'+error.message;setNoteSaveStatus(/原笔记已在其他窗口修改/.test(error.message)?'conflict':'saveError');saveFailure.show(error);}
    finally{saving=false;autoSaving=false;if(!auto)memoEditor.setEditable(editing);syncEditControls();if(dirty){scheduleDraft();}if(keepEditing&&!auto)memoEditor.focus();}
  }
  let confirmingDiscard=false;
  async function cancelEditing(confirmed=false){
    if(saving||confirmingDiscard)return;
    if(dirty&&confirmed!==true){
      confirmingDiscard=true;
      try{if(!await MemoEditor.confirmDiscard()){memoEditor.focus();return;}}
      finally{confirmingDiscard=false;}
    }
    const scrollTop=noteScroller.scrollTop;
    saving=true;memoEditor.setEditable(false);syncEditControls();clearTimeout(draftTimer);
    try{
      await draftWrites;
      if(lastDraft&&!await window.memoNote.discardDraft(lastDraft))throw Error('恢复草稿已变化');
      lastDraft=null;draftError=null;editRevision++;
      await returnToReading(scrollTop);
    }catch(error){$('#noteWindowStatus').textContent='未能放弃修改：'+error.message;}
    finally{saving=false;memoEditor.setEditable(editing);syncEditControls();}
  }
  $('#editNoteHere').onclick=()=>startEditing();
  $('#noteContent').ondblclick=event=>{const image=event.target.closest('img.note-inline-image');if(image){event.preventDefault();event.stopPropagation();previewWritingImage(image.src,$('#noteContent'),image);return;}if(event.target.closest('a,button,input,textarea'))return;startEditing(textblockPosition(event,$('#noteContent')));};
  $('#noteContent').onclick=event=>{const link=event.target.closest('a[data-memo-id]');if(link){event.preventDefault();open(link.dataset.memoId);}};
  $('#floatNote').onclick=async()=>{try{await window.memoNote.setFloating(!floating);await load();}catch(error){$('#noteWindowStatus').textContent=error.message;}};
  let longMode=false;
  function placeSaveActions(){const actions=$('#noteSaveActions');if(longMode){document.querySelector('.note-window-toolbar>div').insertBefore(actions,document.getElementById('noteWritingMode'));actions.hidden=true;formatting.hide();}else{$('#noteFormatBar').append(actions);actions.hidden=false;}}
  function longDocumentTitle(){
    return MemoCore.documentTitle(editing?{headingText:memoEditor.getTitle(),content:memoEditor.getText()}:currentMemo||{});
  }
  function syncReadEdit(){
    const save=$('#saveNote');
    save.classList.toggle('save-as-document',editing&&promote);
    save.title=promote?'保存为文稿':MemoCore.isDocument(currentMemo)?'保存文稿':'保存短笔记';
    save.setAttribute('aria-label',save.title);
    readingToggle.hidden=true;
    readingToggle.disabled=saving||reading||!!currentMemo?.deleted;
    readingToggle.title=editing?'完成编辑并阅读':'编辑文稿';
    readingToggle.setAttribute('aria-label',readingToggle.title);
    readingToggle.innerHTML=MemoEditor.writingHeaderIcon(editing?'read':'edit');
  }
  function updateWritingMode(){
    syncReadEdit();
    finishEditing.hidden=true;placeSaveActions();const button=$('#noteWritingMode');document.body.classList.toggle('long-writing',longMode);button.innerHTML=MemoEditor.writingHeaderIcon(longMode?'compactWriting':'expandWriting');button.title=longMode?'切换编辑布局为短笔记，分类不变':'切换编辑布局为长文，分类不变';button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(longMode));$('#noteWindowTitle').textContent=longMode?longDocumentTitle():'';syncDocumentMeta();setNoteSaveStatus(editing?draftError?'error':dirty?'unsaved':'':'');}
  $('#noteSaveStatus').onclick=()=>{if(draftError){setNoteSaveStatus('saving');queueDraft();}else void saveEditing({keepEditing:true});};
  $('#noteWritingMode').onclick=async()=>{
    const button=$('#noteWritingMode');if(autoPending)await autoPending;if(saving||reading)return;button.disabled=true;
    try{longMode=await window.memoNote.writingMode(!longMode);
      if(!longMode&&currentMemo){delete readingViews[currentMemo.id];try{localStorage.setItem('fomo-writing-views',JSON.stringify(readingViews));}catch{}}
      updateWritingMode();if(longMode&&!editing)startEditing();if(editing)memoEditor.focus();scheduleDraft();}
    catch(error){$('#noteWindowStatus').textContent=error.message;}finally{button.disabled=false;}
  };
  $('#composeNote').onclick=()=>window.memoNote.compose().catch(e=>$('#noteWindowStatus').textContent=e.message);
  $('#closeNote').onclick=requestClose;
  window.memoNote.onRequestClose(requestClose);
  document.querySelector('.note-window-content').addEventListener('scroll',scheduleDraft);
  window.addEventListener('blur',()=>{if(!previewReloading&&!saving)flushDraft().catch(()=>{});});
  document.addEventListener('keydown',e=>{if(e.defaultPrevented||document.querySelector('dialog[open]')||e.isComposing||e.keyCode===229||memoEditor.isComposing())return;if(editing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveEditing({keepEditing:true});return;}if(editing&&(e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();saveEditing({keepEditing:longMode});return;}if(editing&&e.key==='Escape'){formatting.hide();return;}if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='o'){e.preventDefault();$('#editNote').click();}});
  $('#editNote').onclick=async()=>{try{await window.memoNote.edit();}catch(error){$('#noteWindowStatus').textContent=error.message;}};
  finishEditing.onclick=()=>{
    if(saving||reading||!editing)return;
    if(promote&&dirty&&!window.confirm('保存为文稿并进入阅读？取消将继续编辑。'))return;
    if(dirty)void saveEditing();
    else void returnToReading(noteScroller.scrollTop);
  };
  $('#saveNote').onclick=()=>saveEditing({keepEditing:longMode});
  $('#cancelNote').onclick=cancelEditing;
  $('#noteTag').onclick=()=>memoEditor.insertText('#');
  $('#noteBold').setAttribute('aria-label','文字格式');$('#noteBold').title='文字格式';$('#noteBold').onclick=()=>{const r=$('#noteBold').getBoundingClientRect();formatting.show(r.left,r.top-130);};
  $('#noteList').onclick=()=>memoEditor.command('list');
  $('#noteNumber').onclick=()=>memoEditor.command('number');
  function syncNativeState(){window.memoNote.editState({dirty:editing&&(dirty||reading),saving:saving||reading}).catch(()=>{});}
  function syncEditControls(){
    syncNativeState();syncReadEdit();
    undoClassification.disabled=saving||reading;
    $('#saveNote').disabled=saving||reading;$('#cancelNote').disabled=saving;$('#noteImage').disabled=saving||reading;
    $('#noteEditor').setAttribute('aria-busy',String(saving||reading));
    for(const id of ['noteTag','noteBold','noteList','noteNumber'])$('#'+id).disabled=saving&&!autoSaving;
  }
  function renderEditImages(){
    const root=$('#noteEditImages');root.replaceChildren();root.hidden=!editing;
  }
  async function addImages(files){
    if(!editing||saving||reading)return;
    const revision=editRevision,list=Array.from(files),status=$('#noteWindowStatus');
    if(list.reduce((n,f)=>n+f.size,0)>32*1024*1024){status.textContent='单次图片总大小请不超过 32 MB';return;}
    reading=true;syncEditControls();renderEditImages();let added=0,failed=0;
    try{for(let i=0;i<list.length;i++){
      if(revision!==editRevision||!editing)break;
      const file=list[i];if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>8*1024*1024){failed++;continue;}
      try{const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onprogress=e=>{if(revision===editRevision&&editing)status.textContent='图片读取中 '+(i+1)+'/'+list.length+(e.lengthComputable?' · '+Math.round(e.loaded/e.total*100)+'%':'');};reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('图片读取失败'));reader.onabort=()=>reject(Error('图片读取已取消'));reader.readAsDataURL(file);});
        if(revision!==editRevision||!editing)break;const decoded=new Image();decoded.src=src;await decoded.decode();if(revision!==editRevision||!editing)break;editImages.push(src);memoEditor.insertImage(editImages.length-1);dirty=true;syncNativeState();added++;
      }catch{failed++;}
    }
    if(revision===editRevision&&editing)status.textContent=failed?'已添加 '+added+' 张，'+failed+' 张未添加（格式、大小或读取失败）；原内容保留。':'';
    }finally{reading=false;syncEditControls();renderEditImages();}
  }
  $('#noteImage').onclick=()=>$('#noteImageInput').click();
  $('#noteImageInput').onchange=event=>{addImages(event.target.files);event.target.value='';};
  window.memoNote.onWritingSwitch?.(()=>{
    rememberReadingView();showEditing(false);retainedEdit=null;currentMemo=null;lastDraft=null;draftError=null;draftReady=false;saveFailure.hide();void load();
  });
  window.memoNote.onChange(load);load();
  const reloadPreview=async()=>{
    if(previewReloading)return;
    if($('#noteEditor').writingFiles&&!await $('#noteEditor').writingFiles.leave())return;
    if(saving||reading||editing&&!draftReady||memoEditor.isComposing()){setTimeout(reloadPreview,300);return;}
    previewReloading=true;
    if(editing)memoEditor.setEditable(false);
    try{if(editing){queueDraft();await draftWrites;if(draftError)throw draftError;}location.reload();}
    catch(error){previewReloading=false;memoEditor.setEditable(true);$('#noteWindowStatus').textContent='预览刷新前保存草稿失败：'+error.message;}
  };
  window.memoNote.onPreviewReload?.(reloadPreview);
})();
