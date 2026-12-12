export function createDocumentTools(element,editor,{toolPanel,enabled,onMarkdown,getDocument}){
 const dialog=document.createElement('dialog');dialog.className='writing-link-dialog writing-markdown-dialog';dialog.setAttribute('aria-label','导入 Markdown');
 dialog.innerHTML='<form><label>导入 Markdown<input type="file" accept=".md,.markdown,text/markdown,text/plain"><textarea aria-label="Markdown 内容" placeholder="选择 Markdown 文件，或在这里粘贴内容"></textarea></label><p role="status"></p><div><button type="button" data-cancel>取消</button><button type="submit" class="primary-button">插入到光标位置</button></div></form>';
 document.body.append(dialog);let selection;
 const open=()=>{if(!enabled())return;selection=editor.getSelection();dialog.querySelector('textarea').value='';dialog.querySelector('[role=status]').textContent='';dialog.showModal();dialog.querySelector('textarea').focus();};
  dialog.addEventListener('keydown',event=>event.stopPropagation());
 const cancel=()=>{dialog.close();editor.restoreSelection(selection);editor.focus();};
 dialog.querySelector('[data-cancel]').onclick=cancel;dialog.oncancel=e=>{e.preventDefault();cancel();};
 dialog.querySelector('input').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>48000000)throw Error('Markdown 文件过大');dialog.querySelector('textarea').value=await file.text();}catch(error){dialog.querySelector('[role=status]').textContent=error.message;}finally{e.target.value='';}};
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();if(!enabled())return;try{const source=dialog.querySelector('textarea').value;if(!source.trim())throw Error('请先选择文件或粘贴内容');const doc=getDocument(),parsed=window.MemoMarkdown.fromMarkdown(source,{images:doc.images,tables:editor.supportsTables?.()===true});editor.restoreSelection(selection);if(!editor.canInsertHTML(parsed.html))throw Error('插入后超出笔记内容限制，原文已保留');onMarkdown(parsed);dialog.close();if(parsed.warnings.length)element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:parsed.warnings.join('；')}));}catch(error){dialog.querySelector('[role=status]').textContent=error.message;}};
 const actions=[['importMarkdown','导入 Markdown','upload',open],['exportMarkdown','导出当前文稿','download',async()=>{try{const doc=getDocument(),content=window.MemoMarkdown.toMarkdown(doc.html,{images:doc.images}),name=editor.getDisplayText().trim().split('\n')[0]||'文稿',bridge=window.memoCompose||window.memoNote;if(await bridge.exportMarkdown({content,name}))element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'Markdown 已导出'}));}catch(error){element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'导出失败：'+error.message}));}}]];
 for(const [action,label,,run]of actions){
  const button=document.createElement('button');button.type='button';button.dataset.writingAction=action;button.textContent=label;
  button.onclick=()=>{toolPanel.parentElement.open=false;if(enabled())run();};
  toolPanel.append(button);
 }
 element.addEventListener('keydown',e=>{if(enabled()&&!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.altKey&&e.key.toLowerCase()==='m'){e.preventDefault();open();}});
 return {open};
}
