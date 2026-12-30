// Shared long-writing @ mention: a user-initiated local lookup, never a mutating recommendation.
export function installWritingMention(element,editor,{enabled=()=>true,documentKey=()=>null}={}){
 const bridge=window.memoNote||window.memoCompose;if(!bridge?.writingLibrary)return;
 const menu=document.createElement('div');menu.className='writing-mention-list';menu.setAttribute('role','listbox');menu.setAttribute('aria-label','引用笔记');menu.hidden=true;document.body.append(menu);
 let revision=0,timer,items=[],index=0,request=null,dismissed='',composing=false;
 const key=()=>JSON.stringify([documentKey(),element.writingFiles?.active?element.writingFiles.outlineKey:null]);
 const query=()=>{if(!enabled()||!document.body.classList.contains('long-writing')||composing||editor.isComposing()||!element.contains(document.activeElement))return null;const q=editor.queryAtCursor();return q?.kind==='reference'&&q.query.length<=100?q:null;};
 const signature=q=>q?key()+'|'+q.from+'|'+q.to+'|'+q.query:'';
 function hide(dismiss=false){if(dismiss)dismissed=signature(query());revision++;clearTimeout(timer);menu.hidden=true;items=[];request=null;element.removeAttribute('aria-activedescendant');}
 function place(){if(menu.hidden)return;let rect;try{rect=editor.caretRect();}catch{hide();return;}const box=menu.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-box.width-8))+'px';menu.style.top=Math.max(8,Math.min(rect.bottom+6+box.height<=innerHeight-8?rect.bottom+6:rect.top-box.height-6,innerHeight-box.height-8))+'px';}
 function select(n){index=(n+items.length)%items.length;[...menu.querySelectorAll('button')].forEach((b,i)=>b.setAttribute('aria-selected',String(i===index)));const current=menu.querySelectorAll('button')[index];if(current){element.setAttribute('aria-activedescendant',current.id);current.scrollIntoView({block:'nearest'});}}
 async function choose(preview=false){if(!request||!items[index])return;const before=editor.captureFileState().doc,position=signature(request.q),row=items[index],id=request.id;
  try{const {source}=await bridge.writingLibrary('material',row.id);if(revision!==id||editor.captureFileState().doc!==before||signature(query())!==position)return;
   const q=request.q;hide();if(preview){dismissed=position;element.dispatchEvent(new CustomEvent('writing-preview-material',{detail:{id:row.id,mention:{doc:before,from:q.from,to:q.to}}}));return;}
   editor.insertReference(source,{from:q.from,to:q.to});editor.focus();
  }catch{hide();element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'原笔记暂不可用，请重新搜索'}));}
 }
 function render(result,q,id){items=result.rows.filter(row=>row.id!==documentKey()&&!row.missing).slice(0,8);index=0;menu.replaceChildren();request={q,id};if(!items.length){const p=document.createElement('small');p.textContent='没有匹配的笔记';menu.append(p);}else{
  for(const [i,row] of items.entries()){
   const b=document.createElement('button');b.type='button';b.id='writing-mention-'+id+'-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected',String(i===0));
   const title=document.createElement('strong'),sub=document.createElement('small');for(const [node,value]of [[title,row.title],[sub,row.summary||'']]){const text=String(value||''),term=q.query.trim(),at=term?text.toLocaleLowerCase().indexOf(term.toLocaleLowerCase()):-1;if(at<0)node.textContent=text;else{node.append(document.createTextNode(text.slice(0,at)));const mark=document.createElement('mark');mark.textContent=text.slice(at,at+term.length);node.append(mark,document.createTextNode(text.slice(at+term.length)));}}b.append(title,sub);b.onclick=()=>{index=i;void choose();};menu.append(b);
  }
  const hint=document.createElement('small');hint.className='writing-mention-hint';hint.textContent='Enter 引用 · Shift+Enter 预览';menu.append(hint);
 }
 menu.hidden=false;place();if(items.length)select(0);}
 function refresh(){const q=query();if(!q){dismissed='';hide();return;}const sig=signature(q);if(sig===dismissed)return;clearTimeout(timer);const id=++revision;timer=setTimeout(async()=>{try{const result=await bridge.writingLibrary('materials',q.query,60);if(id===revision&&signature(query())===sig)render(result,q,id);}catch{if(id===revision)hide();}},85);}
 menu.addEventListener('pointerdown',e=>e.preventDefault());
 document.addEventListener('keydown',e=>{if(menu.hidden||composing||e.isComposing||e.keyCode===229||!element.contains(e.target))return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();hide(true);return;}if(!items.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopImmediatePropagation();select(index+(e.key==='ArrowDown'?1:-1));}else if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();e.stopImmediatePropagation();void choose(e.shiftKey);}},true);
 element.addEventListener('writing-document-change',refresh);element.addEventListener('writing-selection-change',refresh);element.addEventListener('input',refresh);element.addEventListener('compositionstart',()=>{composing=true;hide();});element.addEventListener('compositionend',()=>{composing=false;refresh();});element.addEventListener('focusout',()=>queueMicrotask(()=>{if(!element.contains(document.activeElement))hide();}));window.addEventListener('resize',()=>{if(!menu.hidden)place();});
}