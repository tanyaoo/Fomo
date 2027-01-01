(() => {
  'use strict';
  const $=s=>document.querySelector(s);document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=window.memoIcons[el.dataset.icon]||'';});
  let editor=null,pinned=false,busy=false,reading=false,disposed=false,images=[],tagsCache=[],tagChoices=[],tagIndex=-1,tagRequest=null,tagRevision=0,dismissedSelection='',dismissedTag='';
  let savedBase=null,readMode=false,changingMode=false,autoTimer,autoPending=null,autoBlocked=false,autoDirty=false,autoSaving=false,saveInFlight=null,closeInFlight=null,discarding=false;
  async function leaveWriting(){
    if(!longWriting)return true;
    const content=editor.getText().trim(),document=MemoEditor.imageDocument(editor,images);
    if(!savedBase&&!content&&!document.images.length&&materialIds.length){queueComposeDraft();await draftWrites;if(draftError)throw draftError;return true;}
    if(!savedBase&&!content&&!document.images.length){
      return discardCurrentDraft(false);
    }
    if(savedBase&&(!autoDirty||(content===savedBase.content&&document.html===savedBase.html&&JSON.stringify(document.images)===JSON.stringify(savedBase.images)&&materialMatch())))return true;
    const action=await MemoEditor.chooseUnsavedAction();
    if(action==='cancel')return false;
    if(action==='save'){await save();return !!savedBase&&!autoDirty;}
    return discardCurrentDraft(true);
  }
  async function discardCurrentDraft(restore){discarding=true;clearTimeout(draftTimer);draftTimer=null;let failed=false;try{await draftWrites;if(submissionId)await window.memoCompose.discardChanges(submissionId);if(restore){const base=savedBase;images=base?.images||[];materialIds=[...(base?.materialIds||[])];editor.setHTML(MemoEditor.prepareImages(base?.html||MemoEditor.plainHTML(base?.content||''),images));renderImages();autoDirty=false;draftError=null;update();setDraftStatus('');}return true;}catch(error){failed=true;throw error;}finally{discarding=false;if(failed)scheduleComposeDraft();}}

  let submissionId='',draftReady=false,draftTimer=null,draftWrites=Promise.resolve(),draftError=null,draftRevision=0;
  let savedStatusTimer;
  function setDraftStatus(state){clearTimeout(savedStatusTimer);const button=$('#writingSaveStatus');MemoEditor.setWritingSaveStatus(button,state,{visible:longWriting,action:['error','saveError'].includes(state)?'点击重试':state==='conflict'?'查看冲突':state==='unsaved'?'保存文稿（Ctrl+S）':''});if(state==='saved'||state==='committed')savedStatusTimer=setTimeout(()=>{if(button.dataset.state===state)button.hidden=true;},2200);}
  function updateDraftTitle(){const first=editor?.getDisplayText().split(/\r?\n/).map(line=>line.replace(/^\s*#+\s*/,'').trim()).find(Boolean);const title=longWriting?(MemoCore.documentTitle({headingText:editor?.getTitle(),content:editor?.getText()})):(first?.slice(0,32)||'新建');$('#composeTitle').textContent=longWriting?title:'新建';document.title='Fomo · '+title;}
  let startLong=false,extraReferences=[],materialIds=[];
  const materialMatch=()=>JSON.stringify(materialIds)===JSON.stringify(savedBase?.materialIds||[]);
  // A discarded empty title is not an article. A new short memo starts as a normal paragraph.
  function normalizeBlankShortHeading(){if(!startLong&&!savedBase&&!images.length&&!extraReferences.length&&/^<h([1-6])><\/h\1>$/.test(editor.getHTML()))editor.setHTML('<p></p>');}
  function queueComposeDraft(){if(discarding||$('#composeEditor').writingFiles?.active)return;if(!draftReady||disposed)return;clearTimeout(draftTimer);draftTimer=null;const revision=draftRevision,document=MemoEditor.imageDocument(editor,images),value={content:editor.getText(),html:document.html,images:document.images,submissionId,selection:editor.getSelection(),scrollTop:$('#composeEditor').scrollTop,longMode:longWriting,...(startLong?{startLong:true}:{}),...(extraReferences.length?{references:extraReferences}:{}),...(materialIds.length||savedBase?.materialIds?.length?{materialIds:[...materialIds]}:{}),...(savedBase?{base:savedBase}:{})};
    if(value.content||value.images.length)value.edit=editor.editContext();
    if(longWriting&&(value.content||value.images.length))value.viewport=$('#composeEditor').writingViewport.capture();
    draftWrites=draftWrites.then(()=>window.memoCompose.writeDraft(value)).then(()=>{if(draftError&&$('#status').textContent==='草稿备份失败：'+draftError.message)$('#status').textContent='';draftError=null;if(revision===draftRevision&&!draftTimer&&!autoBlocked)setDraftStatus(longWriting?(autoDirty?'unsaved':''):value.content.trim()||value.images.length?'saved':'');}).catch(error=>{draftError=error;setDraftStatus('error');$('#status').textContent='草稿备份失败：'+error.message;});}
  function scheduleComposeDraft(){if(discarding||$('#composeEditor').writingFiles?.active)return;if(!draftReady||disposed||busy)return;clearTimeout(draftTimer);draftTimer=setTimeout(queueComposeDraft,300);}
  const menu=$('#tagMenu');
  const update=()=>{syncReadEdit();$('#newCompose').disabled=busy||reading||!draftReady;$('#writingMode').disabled=!draftReady||busy&&!autoSaving||reading||changingMode;const imageCount=editor?editor.getImageIndexes().length:0,count=editor?editor.getDisplayText().trim().length:0;$('#charCount').textContent=count+' 字';$('#charCount').hidden=count===0;$('#cancelCompose').hidden=count===0&&!imageCount;$('#cancelCompose').disabled=busy||reading;$('#composePlaceholder').hidden=$('#composeEditor').dataset.empty!=='true';$('#send').disabled=busy||reading||!draftReady||(count===0&&!imageCount);$('#imageCompose').disabled=busy||reading||!draftReady;$('#composeImageInput').disabled=busy||reading||!draftReady;$('#composeEditor').setAttribute('aria-busy',String(reading||busy&&!draftReady));if(editor){for(const [id,command]of [['listCompose','list'],['numberCompose','number'],['quoteCompose','quote']])$('#'+id).setAttribute('aria-pressed',String(editor.isActive(command)));for(const button of document.querySelectorAll('#composeFormatPopover [data-format],#composeSelectionToolbar [data-format]'))button.setAttribute('aria-pressed',String(editor.isActive(button.dataset.format)));updateSelectionToolbar();}};
  function selectionKey(){const selection=editor?.getSelection();return selection?selection.anchor+':'+selection.head:'';}
  function hideSelection(dismiss=false){$('#composeSelectionToolbar').hidden=true;if(dismiss)dismissedSelection=selectionKey();}
  function updateSelectionToolbar(){
    const bar=$('#composeSelectionToolbar'),root=$('#composeEditor'),active=document.activeElement;
    if(!editor||readMode||busy||disposed||editor.isComposing()||!$('#composeFormatPopover').hidden||!menu.hidden||(!root.contains(active)&&active!==root&&!bar.contains(active))){bar.hidden=true;return;}
    const rect=editor.selectionRect(),key=selectionKey(),bounds=root.getBoundingClientRect();
    if(!rect||key===dismissedSelection||rect.bottom<bounds.top||rect.top>bounds.bottom){bar.hidden=true;return;}
    dismissedSelection='';bar.hidden=false;const width=bar.offsetWidth,height=bar.offsetHeight;
    bar.style.left=Math.max(8,Math.min(innerWidth-width-8,(rect.left+rect.right-width)/2))+'px';
    const top=rect.top-height-8;bar.style.top=Math.max(48,Math.min(innerHeight-height-8,top>=48?top:rect.bottom+8))+'px';
  }
  function hideTagMenu(dismiss=false){if(dismiss&&tagRequest)dismissedTag=tagRequest.kind+':'+tagRequest.from+':'+tagRequest.query;tagRevision++;menu.hidden=true;menu.classList.remove('tag-suggestions--animate');menu.replaceChildren();tagChoices=[];tagIndex=-1;tagRequest=null;editor?.setTagHint(null);$('#composeEditor').setAttribute('aria-expanded','false');}
  function renderTags(){
    menu.replaceChildren();
    if(!tagChoices.length){
      if(tagRequest?.kind!=='reference'){hideTagMenu();return;}
      const empty=document.createElement('div');empty.className='tag-empty';empty.setAttribute('role','status');empty.textContent=tagRequest.error?'笔记读取失败，请稍后重试':tagRequest.query.trim()?'没有找到相关笔记':'暂无可关联的笔记';menu.append(empty);menu.hidden=false;menu.setAttribute('aria-label','引用建议');hideSelection();positionTags();$('#composeEditor').setAttribute('aria-expanded','true');return;
    }
    const wasHidden=menu.hidden;menu.hidden=false;if(wasHidden&&tagRequest?.kind==='tag'){menu.classList.remove('tag-suggestions--animate');void menu.offsetWidth;menu.classList.add('tag-suggestions--animate');}hideSelection();
    for(const [index,choice]of tagChoices.entries()){
      const button=document.createElement('button');button.type='button';button.setAttribute('role','option');button.setAttribute('aria-selected',String(index===tagIndex));button.className=index===tagIndex?'selected':'';
      const label=document.createElement('span');if(choice.memo){label.textContent=window.MemoMarkup.referenceSnippet(choice.memo.content,tagRequest?.query)||'图片笔记';window.MemoMarkup.highlight(label,tagRequest?.query||'');}else label.innerHTML=window.MemoMarkup.tagLabel(choice.tag,tagRequest?.query);button.append(label);
      if(choice.memo){button.classList.add('reference-option');label.className='reference-label';const date=document.createElement('span');date.className='reference-date';date.textContent=new Date(choice.memo.created).toLocaleString('sv-SE').replace('T',' ');button.prepend(date);}
      if(choice.isNew){const badge=document.createElement('span');badge.className='tag-new';badge.textContent='新建';button.append(badge);}
      button.onmousedown=event=>event.preventDefault();
      button.onpointerdown=event=>{if(event.button!==0)return;event.preventDefault();chooseTag(index);};button.onclick=()=>chooseTag(index);
      menu.append(button);
    }
    menu.scrollTop=0;
  }
  function positionTags(){
    let left=18,top=60;
    try{if(tagRequest?.kind==='tag'){const rect=editor.positionRect(tagRequest.from),point=window.MemoMarkup.tagPopupPosition(rect,menu.offsetWidth,menu.offsetHeight,innerWidth,innerHeight,52);menu.style.left=point.left+'px';menu.style.top=point.top+'px';return;}const rect=editor?.caretRect?.();if(rect){left=rect.left;top=rect.bottom+6;}}catch{}
    menu.style.left=Math.max(8,Math.min(left,innerWidth-menu.offsetWidth-8))+'px';
    menu.style.top=Math.max(52,Math.min(top,innerHeight-menu.offsetHeight-8))+'px';
  }
  async function suggestTags(){
    const revision=++tagRevision;
    if(!editor||editor.isComposing?.()){hideTagMenu();return;}
    let request=null;try{request=editor.queryAtCursor?.();}catch{}
    if(!request){dismissedTag='';hideTagMenu();return;}
    if(!$('#composeEditor').contains(document.activeElement)){hideTagMenu();return;}
    if(dismissedTag===request.kind+':'+request.from+':'+request.query){hideTagMenu();return;}
    if(request.kind==='reference'){
      if(longWriting){hideTagMenu();return;}
      editor.setTagHint(request);
      try{const rows=await window.memoCompose.references(String(request.query||'').slice(0,200),savedBase?.id||submissionId);if(revision!==tagRevision||disposed)return;if(!$('#composeEditor').contains(document.activeElement)){hideTagMenu();return;}tagChoices=rows.map(memo=>({memo}));tagRequest=request;tagIndex=tagChoices.length?0:-1;menu.setAttribute('aria-label','引用建议');renderTags();if(!menu.hidden){positionTags();$('#composeEditor').setAttribute('aria-expanded','true');}}catch{if(revision===tagRevision&&!disposed){tagChoices=[];tagIndex=-1;tagRequest={...request,error:true};renderTags();}}return;
    }
    const query=String(request.query||'');
    const existing=query?window.MemoCore.matchTagSuggestions(tagsCache.map(item=>item.tag),query):tagsCache.filter(item=>item.recentIndex>=0).sort((a,b)=>a.recentIndex-b.recentIndex).map(item=>item.tag).slice(0,10);
    const proposed=window.MemoCore?.normalizeTag?.(query);
    const valid=proposed&&window.MemoCore?.validTag?.(proposed)&&!tagsCache.some(item=>item.tag.toLowerCase()===proposed.toLowerCase());
    tagChoices=existing.map(tag=>({tag,isNew:false}));
    if(valid)tagChoices.push({tag:proposed,isNew:true});
    tagRequest=request;tagIndex=tagChoices.length?0:-1;menu.setAttribute('aria-label','标签建议');
    renderTags();
    editor.setTagHint(request);
    if(menu.hidden)return;
    positionTags();
    $('#composeEditor').setAttribute('aria-expanded','true');
    if(revision!==tagRevision)hideTagMenu();
  }
  function chooseTag(index){
    const choice=tagChoices[index];if(!choice)return;
    try{if(choice.memo)editor.insertReference(choice.memo,tagRequest);else editor.insertText('#'+choice.tag+' ',tagRequest);}catch{}
    hideTagMenu();
    setTimeout(()=>{update();suggestTags();},0);
  }
  async function loadTags(){
    try{const value=await window.memoCompose.tags();if(Array.isArray(value))tagsCache=value.filter(item=>item&&typeof item.tag==='string');}catch{}
    suggestTags();
  }
  const expandTagMenu=()=>{editor.insertText('#');editor.focus();setTimeout(()=>{update();suggestTags();},0);};
  function renderImages(){const wrap=$('#composeImages');wrap.replaceChildren();wrap.hidden=true;}
  editor=window.MemoEditor.create($('#composeEditor'),{preserveTablesOnPaste:true,imageSource:index=>images[index]||'',imageCollection:()=>images,canPasteImages:()=>!busy&&!reading&&!disposed&&draftReady,onMessage:message=>{$('#status').textContent=message;},onFiles:files=>addImages(files),onChange:()=>{if(['草稿已保存','草稿已清空，可按 Ctrl+Z 恢复'].includes($('#status').textContent))$('#status').textContent='';dismissedTag='';suggestTags();update();draftRevision++;if(draftReady){autoDirty=true;}updateDraftTitle();if(!autoBlocked)setDraftStatus(longWriting?'unsaved':'saving');scheduleComposeDraft();},onSelection:()=>{suggestTags();update();scheduleComposeDraft();},onKeyDown:event=>{if(event.isComposing||event.keyCode===229||event.key!=='Enter')return false;if(event.ctrlKey||event.metaKey){event.preventDefault();save();return true;}if(event.shiftKey&&!event.altKey){event.preventDefault();editor.insertSoftBreak();return true;}return false;}});update();
  const detachedToken=new URLSearchParams(location.search).get('draft');
  if(detachedToken){busy=true;editor.setEditable(false);update();
    $('#status').textContent='正在接收草稿…';
    let receivingDetached=true;
    window.memoCompose.takeDraft(detachedToken).catch(error=>{if(!/草稿已失效/.test(error.message))throw error;receivingDetached=false;return window.memoCompose.readDraft();}).then(async draft=>{if(disposed)return false;submissionId=draft.submissionId;materialIds=[...(draft.materialIds||[])];images=Array.isArray(draft.images)?draft.images:[];editor.setHTML(MemoEditor.prepareImages(draft.html||MemoEditor.plainHTML(draft.content||''),images));renderImages();update();if(typeof editor.focusEnd==='function')editor.focusEnd();else editor.focusTextBlock(0,0);if(receivingDetached){const loaded=await window.memoCompose.draftLoaded(detachedToken);if(!loaded)throw Error('草稿接收确认失败');}history.replaceState(null,'',location.pathname);draftReady=true;busy=false;editor.setEditable(!readMode);update();editor.focusEnd();scheduleComposeDraft();$('#status').textContent='';return true;}).catch(error=>{if(disposed)return;busy=false;editor.setEditable(false);update();$('#composePlaceholder').textContent='草稿未能载入';$('#status').textContent='草稿接收失败，原草稿已保留。关闭窗口后可重试。';});
  }else{
    busy=true;editor.setEditable(false);update();
    const loadingStatus='正在恢复草稿…',loadingNotice=setTimeout(()=>{if(!disposed&&!draftReady&&busy)$('#status').textContent=loadingStatus;},150);
    window.memoCompose.readDraft().then(async draft=>{clearTimeout(loadingNotice);if(disposed)return;if($('#status').textContent===loadingStatus)$('#status').textContent='';if(draft){startLong=!!draft.startLong;extraReferences=draft.references||[];submissionId=draft.submissionId;savedBase=draft.base||null;materialIds=[...(draft.materialIds??savedBase?.materialIds??[])];autoDirty=savedBase?draft.content.trim()!==savedBase.content||draft.html!==savedBase.html||JSON.stringify(draft.images)!==JSON.stringify(savedBase.images)||!materialMatch():!!(draft.content.trim()||draft.images.length||materialIds.length);images=draft.images;editor.setHTML(MemoEditor.prepareImages(draft.html||MemoEditor.plainHTML(draft.content||''),images));if(!draft.content.trim())normalizeBlankShortHeading();renderImages();}draftReady=true;busy=false;editor.setEditable(!readMode);update();if(draft?.longMode&&(draft.content.trim()||draft.images.length||draft.startLong)){await changeWritingMode(true);if(disposed)return;if(materialIds.length&&!draft.content.trim()){document.querySelector('.writing-outline-toggle')?.click();document.querySelector('[data-tab=materials]')?.click();}}editor.restoreEdit(draft?.edit);if(!draft?.content&&!draft?.images?.length)editor.focusTextBlock(0,0);else if(draft?.selection){editor.restoreSelection(draft.selection);editor.focus();}else editor.focusEnd();updateDraftTitle();setDraftStatus(draft?.content?.trim()||draft?.images?.length?'saved':'');if(Number.isFinite(draft?.scrollTop)&&draft.scrollTop>=0)$('#composeEditor').writingViewport.restoreDraft(draft);}).catch(error=>{clearTimeout(loadingNotice);if(disposed)return;busy=false;draftError=error;editor.setEditable(false);update();$('#composePlaceholder').textContent='草稿未能载入';$('#status').textContent='草稿读取失败，原文件已保留。请关闭窗口后重试；若仍失败，请检查本地备份。';});
  }
  window.memoCompose.onFocusEditor?.(()=>{if(draftReady&&!busy&&!reading&&!disposed){if(!editor.getText().trim()&&!editor.getImageIndexes().length)editor.focusTextBlock(0,0);else editor.focus();}});
  loadTags();
  $('#composeEditor').setAttribute('role','textbox');$('#composeEditor').setAttribute('aria-multiline','true');$('#composeEditor').setAttribute('aria-label','记录想法');$('#composeEditor').setAttribute('aria-controls','tagMenu');$('#composeEditor').setAttribute('aria-autocomplete','list');
  let preferencesRevision=0;
  const fontZoom=MemoEditor.createFontZoom();
  const applyPreferences=async()=>{const revision=++preferencesRevision;try{const value=await window.memoCompose.preferences();if(revision!==preferencesRevision||disposed)return;const p=MemoCore.displayPreferences(value.display),local=p.font.startsWith('local:')?p.font.slice(6):'',fonts={default:'var(--fl-font-memo)',harmony:'"Fomo HarmonyOS Sans","HarmonyOS Sans SC","Microsoft YaHei",sans-serif','source-han':'"Fomo Source Han Sans","Source Han Sans CN","Noto Sans CJK SC","Microsoft YaHei",sans-serif',system:'-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif',serif:'"Songti SC","SimSun",serif'},dark=value.theme==='dark'||value.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches;const pingfang=/^PingFang SC (Thin|Ultralight|Light|Regular|Medium|Semibold)$/i.exec(local),weights={thin:200,ultralight:100,light:300,regular:400,medium:500,semibold:600};document.body.style.setProperty('--memo-font-weight',String(pingfang?weights[pingfang[1].toLowerCase()]:400));document.body.style.setProperty('--memo-font-family',pingfang?'\"PingFang SC\",\"Microsoft YaHei\",sans-serif':local?`"${local.replace(/["\\]/g,'\\$&')}","Microsoft YaHei",sans-serif`:(fonts[p.font]||fonts.default));document.body.style.setProperty('--memo-font-color',dark?p.fontColorDark:p.fontColorLight);document.body.style.setProperty('--writing-line-height',String(p.lineHeight));fontZoom.setBase(p.fontSize);document.body.style.setProperty('--memo-line-height',String(p.font==='default'&&p.lineHeight===1.8?(11/7):p.lineHeight));document.body.classList.toggle('dark',dark);window.MemoAccent?.apply(p.accentTheme);editor?.setSpellcheck?.(p.spellcheck);document.dispatchEvent(new Event('writing-preferences-applied'));}catch{}};
  applyPreferences();window.memoCompose.onPreferencesChanged(applyPreferences);window.addEventListener('focus',applyPreferences);matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyPreferences);
  $('#tagCompose').innerHTML=window.memoIcons.hash;$('#tagCompose').onclick=expandTagMenu;
  $('#imageCompose').onclick=()=>$('#composeImageInput').click();
  const readers=new Set();
  const stopReads=()=>{disposed=true;for(const reader of readers)reader.abort();readers.clear();};
  window.addEventListener('beforeunload',stopReads);
  function readImage(file,index,total){return new Promise((resolve,reject)=>{const reader=new FileReader();readers.add(reader);reader.onload=()=>{readers.delete(reader);resolve(reader.result);};reader.onerror=()=>{readers.delete(reader);reject(reader.error||Error('图片读取失败'));};reader.onabort=()=>{readers.delete(reader);reject(Error('读取已取消'));};reader.onprogress=e=>{if(!disposed&&e.lengthComputable)$('#status').textContent='图片 '+index+'/'+total+' · '+Math.round(e.loaded/e.total*100)+'%';};reader.readAsDataURL(file);});}
  async function addImages(files){
    if(busy||reading||disposed||!draftReady)return;
    const existingBytes=images.reduce((sum,src)=>{const data=src.slice(src.indexOf(',')+1);return sum+data.length*3/4-(data.endsWith('==')?2:data.endsWith('=')?1:0);},0);
    if(existingBytes+files.reduce((sum,file)=>sum+file.size,0)>32*1024*1024){$('#status').textContent='图片总大小请不超过 32 MB，已有草稿保留';return;}
    reading=true;update();let failed=0,added=0;
    try{for(const [index,file]of files.entries()){
      if(disposed)break;$('#status').textContent='图片 '+(index+1)+'/'+files.length+' 读取中…';
      if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>8*1024*1024){failed++;continue;}
      try{const src=await readImage(file,index+1,files.length);if(disposed)break;if(typeof src==='string'){const decoded=new Image();decoded.src=src;await decoded.decode();if(disposed)break;images.push(src);editor.insertImage(images.length-1);added++;renderImages();scheduleComposeDraft();}}catch{failed++;}
    }}finally{reading=false;if(!disposed){renderImages();update();$('#status').textContent=failed?'已添加 '+added+' 张，'+failed+' 张未添加；支持 PNG、JPEG、WebP、GIF，单张不超过 8 MB。已有草稿保留':'';}}
  }
  $('#composeEditor').addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files'))event.preventDefault();});
  $('#composeEditor').addEventListener('drop',event=>{if(event.dataTransfer?.files.length){event.preventDefault();addImages([...event.dataTransfer.files]);}});
  $('#composeImageInput').onchange=async event=>{const files=[...event.target.files];event.target.value='';await addImages(files);};
  const headerBar=document.querySelector('body.compose-window header'),footerBar=document.querySelector('#trayComposer footer'),sendWrap=document.querySelector('.send-wrap');
  let sendWrapHome=sendWrap.parentNode,sendWrapNext=sendWrap.nextSibling;
  const placeActionBar=long=>{
    if(long){const group=headerBar.querySelector(':scope > div');if(group&&sendWrap.parentNode!==group)group.insertBefore(sendWrap,group.querySelector('#writingMode'));}
    else if(sendWrap.parentNode!==footerBar){sendWrapHome.insertBefore(sendWrap,sendWrapNext);}
  };
  const formatPanel=$('#composeFormatPopover'),formatToggle=$('#boldCompose'),formatParent=formatPanel.parentNode,formatNext=formatPanel.nextSibling,modeButton=$('#writingMode');let longWriting=false;
  function syncFormatToggle(open){formatToggle.setAttribute('aria-expanded',String(open));const title=open?'收起文字格式':'展开文字格式';formatToggle.title=title;formatToggle.setAttribute('aria-label',title);}
  function hideFormats(){if(longWriting)return;formatPanel.hidden=true;syncFormatToggle(false);}
  formatToggle.onclick=()=>{if(busy)return;hideSelection();if(!formatPanel.hidden){hideFormats();return;}formatPanel.hidden=false;syncFormatToggle(true);const r=formatToggle.getBoundingClientRect(),bounds=$('#trayComposer').getBoundingClientRect(),min=Math.max(8,bounds.left+8),max=Math.max(min,Math.min(innerWidth-formatPanel.offsetWidth-8,bounds.right-formatPanel.offsetWidth-8));formatPanel.style.bottom='auto';formatPanel.style.left=Math.max(min,Math.min(max,r.left+(r.width-formatPanel.offsetWidth)/2))+'px';formatPanel.style.top=Math.max(8,r.top-formatPanel.offsetHeight-6)+'px';hideTagMenu();};
  const contextMenu=$('#composeContextMenu');
  const readEdit=document.createElement('button');
  readEdit.id='writingReadEdit';readEdit.type='button';$('#writingMode').before(readEdit);
  function syncReadEdit(){
    const button=document.querySelector('#writingReadEdit');if(!button)return;
    const send=$('#send');
    send.title=longWriting||startLong||savedBase?'保存文稿（Ctrl+S）':'保存短笔记（Ctrl+Enter）';
    send.setAttribute('aria-label',send.title);
    button.hidden=true;button.disabled=busy||reading||!draftReady;
    button.title=readMode?'编辑文稿':'完成编辑并阅读';button.setAttribute('aria-label',button.title);
    button.innerHTML=MemoEditor.writingHeaderIcon(readMode?'edit':'read');
    document.body.classList.toggle('writing-reading',readMode);
  }
  readEdit.onclick=async()=>{
    if(busy||reading||!draftReady)return;
    if(readMode){readMode=false;editor.setEditable(true);update();$('#composeEditor').dispatchEvent(new Event('writing-document-change'));editor.focus();return;}
    await save();
    const current=MemoEditor.imageDocument(editor,images);
    if(!savedBase||savedBase.content!==editor.getText().trim()||savedBase.html!==current.html||JSON.stringify(savedBase.images)!==JSON.stringify(current.images))return;
    readMode=true;editor.setEditable(false);hideSelection();update();
    $('#composeEditor').dispatchEvent(new Event('writing-document-change'));
  };
  const formatting=MemoEditor.createFormatMenu($('#composeEditor'),editor,{menu:contextMenu,getImages:()=>images,documentKey:()=>submissionId||null,getSourceDocumentId:()=>$('#composeEditor').writingFiles?.active?null:savedBase?.id,getMaterialIds:()=>materialIds,setMaterialIds:ids=>{if(busy||reading||!draftReady||$("#composeEditor").writingFiles?.active)return false;materialIds=MemoCore.materialIds(ids,submissionId);autoDirty=true;draftRevision++;setDraftStatus("unsaved");scheduleComposeDraft();return true;},getDocument:()=>MemoEditor.imageDocument(editor,images),onMarkdown:parsed=>{images=parsed.images;editor.insertHTML(parsed.html);renderImages();update();},enabled:()=>(!busy||autoSaving)&&(!readMode||$('#composeEditor').writingFiles?.active)&&longWriting,navigationEnabled:()=> (!busy||autoSaving)&&!reading&&draftReady&&longWriting,onRename:()=>{if(busy||reading)return null;readMode=false;editor.setEditable(true);update();return editor;},beforeOpenWriting:leaveWriting,onOpen:()=>{hideTagMenu();hideSelection(true);},onClipboard:action=>window.memoCompose.editClipboard(action),onFormat:()=>{if(!$('#composeEditor').writingFiles?.active)update();},onCopyAs:action=>window.memoCompose.writeClipboard(action),onReadClipboardText:()=>window.memoCompose.readClipboardText()});
  MemoEditor.installWritingWindowControls(window.memoCompose);MemoEditor.installReadingSettings(fontZoom);
  const hideContext=()=>formatting.hide();
  $('#composeEditor').addEventListener('writing-message',e=>{$('#status').textContent=e.detail;});
  $('#composeEditor').addEventListener('writing-insert-image',()=>$('#composeImageInput').click());
  $('#composeSelectionToolbar').onclick=event=>{const button=event.target.closest('[data-format]');if(button&&!busy){editor.command(button.dataset.format);update();return;}const act=event.target.closest('[data-action]');if(act&&!busy){if(act.dataset.action==='tag')$('#tagCompose').click();else if(act.dataset.action==='image')$('#imageCompose').click();}};
  function paintFormatPanel(){for(const button of formatPanel.querySelectorAll('[data-format]')){const name=button.dataset.format;button.innerHTML=!longWriting&&['bold','underline','highlight'].includes(name)?window.memoIcons[name]:MemoEditor.formatIcon(name);}}
  paintFormatPanel();
  for(const button of formatPanel.querySelectorAll('[data-format]'))button.onmousedown=event=>event.preventDefault();
  for(const button of document.querySelectorAll('#composeSelectionToolbar [data-format]')){const name=button.dataset.format;button.innerHTML=window.memoIcons[name==='number'?'ordered':name]||MemoEditor.formatIcon(name);button.onmousedown=event=>event.preventDefault();}
  for(const button of document.querySelectorAll('#composeSelectionToolbar [data-action]')){button.innerHTML=window.memoIcons[{tag:'hash',image:'image'}[button.dataset.action]]||'';button.onmousedown=event=>event.preventDefault();}
  formatPanel.onclick=event=>{const button=event.target.closest('[data-format]');if(button&&!busy){editor.command(button.dataset.format);update();}};
  modeButton.onmousedown=event=>event.preventDefault();
  async function changeWritingMode(target=!longWriting){if(autoPending)await autoPending;if(busy||changingMode||!draftReady)return;changingMode=true;modeButton.disabled=true;try{const active=await window.memoCompose.setWritingMode(target);longWriting=active;if(!active)normalizeBlankShortHeading();if(!active&&readMode){readMode=false;editor.setEditable(!readMode);}syncReadEdit();hideSelection();hideTagMenu();hideContext();document.body.classList.toggle('long-writing',active);paintFormatPanel();placeActionBar(active);modeButton.setAttribute('aria-pressed',String(active));modeButton.innerHTML=MemoEditor.writingHeaderIcon(active?'compactWriting':'expandWriting');updateDraftTitle();modeButton.title=active?'切换编辑布局为短笔记':'切换编辑布局为长文';modeButton.setAttribute('aria-label',modeButton.title);if(active){formatToggle.after(formatPanel);formatPanel.hidden=false;formatPanel.style.left='';formatPanel.style.top='';formatPanel.style.bottom='';syncFormatToggle(false);}else{formatParent.insertBefore(formatPanel,formatNext);formatPanel.hidden=true;syncFormatToggle(false);}editor.focus();scheduleComposeDraft();}catch(error){$('#status').textContent='切换模式失败：'+error.message;}finally{changingMode=false;update();if(longWriting){const d=MemoEditor.imageDocument(editor,images);autoDirty=autoDirty||(!savedBase?!!(editor.getText().trim()||d.images.length):savedBase.content!==editor.getText().trim()||savedBase.html!==d.html||JSON.stringify(savedBase.images)!==JSON.stringify(d.images));}}}
  modeButton.onclick=()=>changeWritingMode();
  $('#writingSaveStatus').onclick=()=>{if(draftError){setDraftStatus('saving');queueComposeDraft();}else{autoBlocked=false;void save();}};
  const recentMenu=$('#recentWritingMenu');
  $('#recentWriting').onclick=async()=>{if(!recentMenu.hidden){recentMenu.hidden=true;return;}recentMenu.replaceChildren();const pending=document.createElement('p');pending.textContent='正在读取…';recentMenu.append(pending);recentMenu.hidden=false;try{const rows=await window.memoCompose.recentWriting();if(recentMenu.hidden)return;recentMenu.replaceChildren();if(!rows.length){const empty=document.createElement('p');empty.textContent='暂无最近长文';recentMenu.append(empty);}for(const row of rows){const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');button.textContent=row.title;const stamp=document.createElement('small');stamp.textContent=row.updated?.slice(0,16).replace('T',' ')||'';button.append(stamp);button.onclick=async()=>{try{if(!await leaveWriting())return;await window.memoCompose.openRecent(row.id);recentMenu.hidden=true;}catch(error){$('#status').textContent='打开文稿失败：'+error.message;}};recentMenu.append(button);}}catch(error){pending.textContent='读取文稿失败：'+error.message;}};
  document.addEventListener('pointerdown',event=>{if(!recentMenu.hidden&&!recentMenu.contains(event.target)&&event.target!==$('#recentWriting'))recentMenu.hidden=true;});
  $('#linkCompose').onmousedown=event=>event.preventDefault();
  $('#linkCompose').onclick=()=>{if(!busy){editor.insertText('@');editor.focus();setTimeout(suggestTags,0);}};
  $('#cancelCompose').onclick=()=>{if(busy||reading)return;if(!editor.clearDocument())return;hideTagMenu();hideFormats();renderImages();update();scheduleComposeDraft();$('#status').textContent='草稿已清空，可按 Ctrl+Z 恢复';};
  $('#listCompose').onclick=()=>editor.command('list');
  $('#numberCompose').onclick=()=>editor.command('number');
  $('#quoteCompose').onclick=()=>editor.command('quote');
  
  const performClose=async()=>{if(document.activeElement?.matches('.writing-caption-input'))document.activeElement.blur();if(autoPending)await autoPending;if(saveInFlight)await saveInFlight;if(busy)return;if($('#composeEditor').writingFiles&&!await $('#composeEditor').writingFiles.leave())return;if(reading){$('#status').textContent='图片正在读取，请稍候';return;}try{if($('#composeEditor').flushWritingAIChat&&!await $('#composeEditor').flushWritingAIChat()){ $('#status').textContent='AI 对话尚未保存，请打开 AI 侧栏重试后关闭。';return;}if(!await leaveWriting()){$('#composeEditor').cancelWritingAIChatClose?.();return;}}catch(error){$('#composeEditor').cancelWritingAIChatClose?.();$('#status').textContent=error.message;return;}busy=true;editor.setEditable(false);update();try{if(draftReady&&!longWriting){clearTimeout(draftTimer);queueComposeDraft();await draftWrites;if(draftError)throw draftError;}await window.memoCompose.close();}catch(error){$('#status').textContent='关闭失败：'+error.message;}finally{$('#composeEditor').cancelWritingAIChatClose?.();if(!disposed){busy=false;editor.setEditable(draftReady);update();}}};
  const requestClose=()=>{if(closeInFlight)return closeInFlight;const task=performClose();closeInFlight=task;task.then(()=>{if(closeInFlight===task)closeInFlight=null;},()=>{if(closeInFlight===task)closeInFlight=null;});return task;};
  window.memoCompose.onRequestClose(requestClose);
  $('#closeCompose').onclick=requestClose;
  $('#newCompose').onclick=async()=>{if(busy||reading||!draftReady)return;const button=$('#newCompose');button.disabled=true;try{queueComposeDraft();await draftWrites;if(draftError)throw draftError;if(!await window.memoCompose.newWindow())throw Error('应用正在处理其他操作，请稍后重试');}catch(error){$('#status').textContent='新建窗口失败：'+error.message;}finally{button.disabled=false;}};
  $('#pinCompose').onclick=async()=>{try{pinned=await window.memoCompose.pin(!pinned);$('#pinCompose').setAttribute('aria-pressed',String(pinned));$('#pinCompose').title=pinned?'取消窗口置顶':'窗口置顶';$('#pinCompose').setAttribute('aria-label',$('#pinCompose').title);$('#status').textContent=pinned?'窗口已置顶':'已取消置顶';setTimeout(()=>{if($('#status').textContent===(pinned?'窗口已置顶':'已取消置顶'))$('#status').textContent='';},1600);}catch(error){$('#status').textContent=error.message;}};
  async function saveDraftNow(){
    if(busy||reading||disposed||!draftReady)return;busy=true;editor.setEditable(false);update();$('#status').textContent='正在保存草稿…';
    try{queueComposeDraft();await draftWrites;if(draftError)throw draftError;$('#status').textContent='草稿已保存';}catch(error){$('#status').textContent='草稿保存失败：'+error.message;}finally{busy=false;editor.setEditable(draftReady);update();editor.focus();}
  }
  const saveFailure=MemoEditor.createSaveFailure($('#status'),{
    retry:()=>save(),
    copy:async()=>{queueComposeDraft();await draftWrites;if(draftError)throw draftError;const doc=MemoEditor.imageDocument(editor,images);const result=await window.memoCompose.save({asCopy:true,content:editor.getText(),html:doc.html,images:doc.images,materialIds});saveFailure.hide();$('#status').textContent='已保留为新文稿';await window.memoCompose.openWriting('note',result.memo.id,true);},
    view:async()=>{if(!savedBase)throw Error('当前文稿尚未正式保存');queueComposeDraft();await draftWrites;if(draftError)throw draftError;await window.memoCompose.openWriting('note',savedBase.id,true);}
  });
  const performSave=async({auto=false}={})=>{if($('#composeEditor').writingFiles?.active)return;clearTimeout(autoTimer);if(!auto)autoBlocked=false;if(busy||reading||disposed||!draftReady)return;const version=draftRevision,content=editor.getText().trim(),doc=MemoEditor.imageDocument(editor,images);if(!content&&!editor.getImageIndexes().length){if(!auto)editor.focusTextBlock(0,0);return;}busy=true;autoSaving=auto;saveFailure.hide();if(!auto)editor.setEditable(false);update();clearTimeout(draftTimer);queueComposeDraft();await draftWrites;if(draftError){busy=false;autoSaving=false;autoBlocked=true;if(!auto)editor.setEditable(!readMode);update();$('#status').textContent='草稿备份失败，请重试';return;}if(auto&&version!==draftRevision){busy=false;autoSaving=false;update();scheduleComposeDraft();return;}if(!auto)hideTagMenu();try{const result=await window.memoCompose.save({content,html:doc.html,images:doc.images,submissionId,materialIds:[...materialIds],...(savedBase?{base:savedBase}:{})});if(result?.memo){savedBase=result.memo;autoDirty=version!==draftRevision;busy=false;autoSaving=false;if(!auto)editor.setEditable(!readMode);update();if(autoDirty||!result.draftUpdated)scheduleComposeDraft();$('#status').textContent=result.draftUpdated?(longWriting?'':'文稿已保存'):'文稿已保存，恢复草稿更新失败';setDraftStatus(autoDirty?'saving':'committed');if(!auto)editor.focus();return;}const bytes=crypto.getRandomValues(new Uint8Array(8));submissionId=new Date().toISOString().slice(0,19).replace(/[-:T]/g,'')+'-'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');busy=false;editor.setEditable(!readMode);editor.setText('');images=[];materialIds=[];renderImages();update();$('#status').textContent='已保存';}catch(error){busy=false;autoSaving=false;autoBlocked=true;if(!auto)editor.setEditable(!readMode);update();scheduleComposeDraft();$('#status').textContent='保存失败：'+error.message;setDraftStatus(/原笔记已在其他窗口修改/.test(error.message)?'conflict':'saveError');saveFailure.show(error);}};
  const save=options=>{if(saveInFlight)return saveInFlight;const task=performSave(options);saveInFlight=task;task.then(()=>{if(saveInFlight===task)saveInFlight=null;},()=>{if(saveInFlight===task)saveInFlight=null;});return task;};
  $('#send').onclick=()=>save();
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||document.querySelector('dialog[open]'))return;
    if(!editor.isComposing()&&fontZoom.handle(event))return;
    if(!event.isComposing&&event.keyCode!==229&&!editor.isComposing()&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();event.stopImmediatePropagation();(longWriting?save():startLong||savedBase?save():saveDraftNow());return;}
    if(event.isComposing||event.keyCode===229||editor.isComposing())return;
    if(event.key==='Escape'&&!longWriting&&!formatPanel.hidden){event.preventDefault();event.stopImmediatePropagation();hideFormats();formatToggle.focus();return;}
    if(event.key==='Escape'&&!$('#composeContextMenu').hidden){event.preventDefault();event.stopImmediatePropagation();hideContext();return;}
    if(event.key==='Escape'&&!$('#composeSelectionToolbar').hidden){event.preventDefault();event.stopImmediatePropagation();hideSelection(true);if($('#composeSelectionToolbar').contains(document.activeElement))editor.focus();return;}
    if(menu.hidden)return;
    if(!tagChoices.length){if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();hideTagMenu(true);}else if(event.key==='Enter'&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();event.stopImmediatePropagation();hideTagMenu();editor.insertText(' ');}return;}
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();event.stopImmediatePropagation();const step=event.key==='ArrowDown'?1:-1;tagIndex=tagIndex<0?(step>0?0:tagChoices.length-1):tagRequest?.kind==='tag'?Math.max(0,Math.min(tagChoices.length-1,tagIndex+step)):(tagIndex+step+tagChoices.length)%tagChoices.length;for(const [index,button] of [...menu.children].entries()){button.setAttribute('aria-selected',String(index===tagIndex));button.classList.toggle('selected',index===tagIndex);}menu.children[tagIndex]?.scrollIntoView({block:'nearest'});return;}
    if((event.key==='Enter'&&tagIndex>=0||event.key==='Tab')&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();event.stopImmediatePropagation();chooseTag(Math.max(0,tagIndex));return;}
    if(event.key==='Tab'&&event.shiftKey&&tagRequest?.kind==='tag'&&!event.ctrlKey&&!event.altKey&&!event.metaKey){hideTagMenu(true);return;}
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();hideTagMenu(true);}
  },true);
  $('#composeEditor').addEventListener('keydown',event=>{
    if(event.isComposing||event.keyCode===229||event.key!=='Enter'||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const request=editor?.queryAtCursor?.();if(longWriting&&request?.kind==='reference')return;if(!request?.query||!menu.hidden)return;
    if(dismissedTag===request.kind+':'+request.from+':'+request.query)return;
    event.preventDefault();event.stopImmediatePropagation();editor.insertText(' ');
  },true);
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('#composeEditor,#tagMenu,#tagCompose'))hideTagMenu();},true);
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('#composeContextMenu'))hideContext();if(!event.target.closest('#composeFormatPopover,#boldCompose'))hideFormats();if(!event.target.closest('#composeEditor,#composeSelectionToolbar'))hideSelection();},true);
  $('#composeEditor').addEventListener('scroll',()=>{hideSelection();if(!menu.hidden)positionTags();scheduleComposeDraft();});window.addEventListener('resize',()=>{hideSelection();if(!menu.hidden)positionTags();});document.addEventListener('focusin',()=>{if(!$('#composeEditor').contains(document.activeElement)&&!$('#composeSelectionToolbar').contains(document.activeElement))hideSelection();});
  $('#composeEditor').addEventListener('blur',()=>setTimeout(()=>{const active=document.activeElement;if(active===$('#composeEditor')||$('#composeEditor').contains(active)||menu.contains(active)||active?.closest?.('#tagMenu,#tagCompose'))return;hideTagMenu();},120));
  document.addEventListener('keydown',event=>{if(event.isComposing||event.keyCode===229||editor.isComposing()||event.defaultPrevented)return;if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();save();}if(event.key==='Escape'&&!busy){if(longWriting){hideContext();hideSelection();hideTagMenu();}else requestClose();}});
  let previewReloading=false;
  const reloadPreview=async()=>{
    if(previewReloading||disposed)return;
    if($('#composeEditor').writingFiles&&!await $('#composeEditor').writingFiles.leave())return;
    if(busy||reading||!draftReady||editor.isComposing()){setTimeout(reloadPreview,300);return;}
    previewReloading=true;busy=true;editor.setEditable(false);
    try{queueComposeDraft();await draftWrites;if(draftError)throw draftError;location.reload();}
    catch(error){previewReloading=false;busy=false;editor.setEditable(!readMode);$('#status').textContent='预览刷新前保存草稿失败：'+error.message;}
  };
  window.memoCompose.onPreviewReload?.(reloadPreview);
})();
