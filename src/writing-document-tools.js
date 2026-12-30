export function createDocumentTools(element,editor,{toolPanel,enabled,navigationEnabled,onMarkdown,getDocument,getImages,getSourceDocumentId=()=>null}){
 const bridge=window.memoCompose||window.memoNote;
 const tools=toolPanel.parentElement;
 const notify=detail=>element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail}));
 const dialog=document.createElement('dialog');
 dialog.className='writing-link-dialog writing-markdown-dialog';
 dialog.setAttribute('aria-label','打开 Markdown');
 dialog.innerHTML='<form><label>打开 Markdown<input aria-label="选择 Markdown 文件" type="file" accept=".md,.markdown,text/markdown,text/plain"></label><small>新文稿作为独立草稿打开，原文件保持不变。</small><textarea aria-label="Markdown 内容" placeholder="选择文件或粘贴 Markdown 文本"></textarea><p role="status"></p><div><button type="button" data-cancel>取消</button><button type="submit">插入到光标位置</button><button type="button" data-new class="primary-button">作为新文稿打开</button></div></form>';
 document.body.append(dialog);
 const field=dialog.querySelector('textarea'),status=dialog.querySelector('[role=status]'),fileInput=dialog.querySelector('input');
 const insert=dialog.querySelector('[type=submit]'),create=dialog.querySelector('[data-new]');
 let selection,revision=0,busy=false;
 function setBusy(value){
  busy=value;
  field.readOnly=value;
  insert.disabled=create.disabled=fileInput.disabled=value;
 }
 function open(){
  selection=enabled()?editor.getSelection():null;
  insert.hidden=!selection;
  field.value=status.textContent='';
  setBusy(false);
  dialog.showModal();
  field.focus();
 }
 function cancel(){
  revision++;
  dialog.close();
  if(selection&&enabled()){editor.restoreSelection(selection);editor.focus();}
 }
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 dialog.querySelector('[data-cancel]').onclick=cancel;
 dialog.oncancel=e=>{e.preventDefault();cancel();};
 fileInput.onchange=async()=>{
  const file=fileInput.files[0];if(!file)return;
  const current=++revision;
  fileInput.value=field.value=status.textContent='';
  setBusy(true);
  try{
   if(file.size>48000000)throw Error('Markdown 文件过大');
   const text=await file.text();
   if(current===revision)field.value=text;
  }catch(error){if(current===revision)status.textContent=error.message;}
  finally{if(current===revision)setBusy(false);}
 };
 async function newDocument(payload={}){
  if(!await bridge.newDocument(payload))throw Error('暂时无法打开新文稿，请稍后重试');
 }
 async function importDocument(separate){
  if(busy||!navigationEnabled()||(!separate&&(!selection||!enabled())))return;
  const current=++revision;
  try{
   if(!field.value.trim())throw Error('请先选择文件或粘贴内容');
   const parsed=window.MemoMarkdown.fromMarkdown(field.value,{images:separate?[]:getImages(),tables:separate||editor.supportsTables?.()===true});
   if(separate){
    setBusy(true);
    const content=window.MemoEditor.documentText(parsed.html);
    if(!content.trim()&&!parsed.images.length)throw Error('没有可打开的正文，请检查 Markdown 内容');
    await newDocument({content,html:parsed.html,images:parsed.images});
    if(current!==revision)return;
   }else{
    editor.restoreSelection(selection);
    if(!editor.canInsertHTML(parsed.html))throw Error('插入后超出笔记内容限制，原文已保留');
    onMarkdown(parsed);
   }
   dialog.close();
   if(parsed.warnings.length)notify(parsed.warnings.join('；'));
  }catch(error){if(current===revision)status.textContent=error.message;}
  finally{if(current===revision)setBusy(false);}
 }
 create.onclick=()=>importDocument(true);
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();importDocument(!selection);};

 function markdown(publishing=false){
  const doc=getDocument();let html=doc.html;
  if(publishing){const holder=document.createElement('div');holder.innerHTML=html;holder.querySelectorAll('a[data-memo-id],a[href^="fomo://note/"]').forEach(link=>{const parent=link.parentElement;link.remove();if(parent?.matches('p')&&!parent.textContent.trim()&&!parent.querySelector('img,br'))parent.remove();});holder.querySelectorAll('[data-writing-source],[data-writing-comment],[data-writing-reaction]').forEach(mark=>mark.replaceWith(...mark.childNodes));html=holder.innerHTML;}
  return {content:window.MemoMarkdown.toMarkdown(html,{images:doc.images}),name:doc.title||editor.getTitle()||editor.getDisplayText().trim().split('\n')[0]||'文稿'};
 }
 function viewSource(){
  const source=document.createElement('dialog');
  source.className='writing-link-dialog writing-source-dialog';
  source.setAttribute('aria-label','Markdown 源码');
  source.innerHTML='<form method="dialog"><label>Markdown 源码 · 只读<textarea readonly spellcheck="false"></textarea></label><p role="status"></p><div><button>关闭</button><button type="button" class="primary-button">复制源码</button></div></form>';
  const text=source.querySelector('textarea'),copy=source.querySelector('[type=button]');
  text.value=markdown().content;
  copy.onclick=async()=>{
   try{await bridge.copyText(text.value);copy.textContent='已复制';}
   catch(error){source.querySelector('[role=status]').textContent=error.message;}
  };
  source.addEventListener('keydown',event=>event.stopPropagation());
  source.onclose=()=>source.remove();
  document.body.append(source);source.showModal();text.focus();text.setSelectionRange(0,0);
  requestAnimationFrame(()=>{text.scrollTop=0;});
 }
 const actions=[
  ['newDocument','新建长文','N',()=>newDocument()],
  ['importMarkdown','导入 Markdown…','Alt+M',open],
  ['viewMarkdown','查看 Markdown 源码','',viewSource],
  ['exportMarkdown','导出当前文稿…','Shift+S',async()=>{if(await bridge.exportMarkdown(markdown()))notify('Markdown 已导出');}],
  ['exportCleanMarkdown','导出发布稿…','',async()=>{const output=markdown(true);output.name+='-发布稿';if(await bridge.exportMarkdown(output))notify('发布稿已导出，不包含内部笔记链接或批注');}],
  ['extractNote','将选中文字存为笔记','',async()=>{const id=getSourceDocumentId();if(!id)throw Error('请先保存文稿，再将新的想法存为笔记');const text=editor.selectedText().trim();if(!text)throw Error('请先选中需要记录的新想法');const holder=document.createElement('p');holder.textContent=text;await newDocument({startLong:false,content:text,html:holder.outerHTML,references:[id]});}]
 ];
 const shortcuts=new Map();
 for(const [action,label,key,run]of actions){
  const button=document.createElement('button');button.type='button';button.dataset.writingAction=action;button.textContent=label;
  if(key){
   const hint=document.createElement('kbd');hint.textContent='Ctrl+'+key;button.append(hint);
   shortcuts.set(key.toLowerCase(),button);
  }
  button.onclick=async()=>{
   tools.open=false;
   if(!navigationEnabled())return;
   try{await run();}catch(error){notify(error.message);}
  };
  toolPanel.append(button);
 }
 document.addEventListener('keydown',e=>{
  if(element.writingFiles?.active||e.defaultPrevented||e.isComposing||!(e.ctrlKey||e.metaKey)||document.querySelector('dialog[open]')||!navigationEnabled())return;
  const key=e.key.toLowerCase();
  const button=e.altKey?(key==='m'&&!e.shiftKey?shortcuts.get('alt+m'):null):shortcuts.get((e.shiftKey?'shift+':'')+key);
  if(button){e.preventDefault();e.stopImmediatePropagation();button.click();}
 },true);
 return {open};
}
