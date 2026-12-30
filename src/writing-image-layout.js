import {NodeSelection} from 'prosemirror-state';
import {previewWritingImage} from './writing-images.js';

export const imageWidth=value=>/^(?:[1-9][0-9]|100)$/.test(String(value??''))?Number(value):null;
export function isImageRow(node){return node?.type.name==='paragraph'&&node.childCount>0&&node.content.content.every(child=>child.type.name==='memo_image');}
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const long=()=>document.body.classList.contains('long-writing');
const MAX_ROW=6;

// Percentages are stored in the image node. Bytes and captions remain unchanged.
function fitRow(tr,rowPos,preferredPos=null,preferredWidth=null){
 const row=tr.doc.nodeAt(rowPos);if(!isImageRow(row)||row.childCount<2)return tr;
 const entries=[];row.forEach((node,offset)=>entries.push({node,pos:rowPos+1+offset,width:imageWidth(node.attrs.width)||100}));
 const target=entries.find(entry=>entry.pos===preferredPos);
 if(target&&preferredWidth!==null)target.width=clamp(preferredWidth,10,100-10*(entries.length-1));
 const others=entries.filter(entry=>entry!==target);
 const remaining=100-(target?.width||0),sum=others.reduce((n,entry)=>n+entry.width,0);
 if(sum>remaining){
  const extra=Math.max(0,remaining-10*others.length);
  let used=0;
  for(let i=0;i<others.length;i++){
   const entry=others[i];entry.width=i===others.length-1?remaining-used:10+Math.floor(extra*entry.width/sum);used+=entry.width;
  }
 }
 for(const entry of entries)if(entry.node.attrs.width!==entry.width)tr.setNodeMarkup(entry.pos,undefined,{...entry.node.attrs,width:entry.width});
 return tr;
}

export function createImageLayout(element,{editable,commit,source}){
 const frames=new WeakMap();
 let gesture=null,indicator=null;
 const canEdit=()=>editable()&&long();
 function clearIndicator(){indicator?.remove();indicator=null;}
 function showIndicator(target){
  if(!indicator){indicator=document.createElement('div');indicator.className='writing-image-drop-indicator';indicator.setAttribute('aria-hidden','true');document.body.append(indicator);}
  indicator.dataset.direction=target.kind==='side'?'vertical':'horizontal';
  const r=target.line;Object.assign(indicator.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
 }
 function rowTarget(view,x,y,sourcePos){
  const editorRect=element.getBoundingClientRect();
  if(x<editorRect.left-10||x>editorRect.right+10||y<Math.max(0,editorRect.top)-8||y>Math.min(innerHeight,editorRect.bottom)+8)return null;
  const blocks=[];
  view.state.doc.forEach((node,pos)=>{const dom=view.nodeDOM(pos);if(dom?.nodeType===1){const rect=dom.getBoundingClientRect();if(rect.height>0)blocks.push({node,pos,dom,rect,dist:y<rect.top?rect.top-y:y>rect.bottom?y-rect.bottom:0});}});
  const block=blocks.sort((a,b)=>a.dist-b.dist)[0];if(!block)return null;
  const {node,pos,dom,rect}=block;
  if(isImageRow(node)&&y>=rect.top+Math.min(22,rect.height*.16)&&y<=rect.bottom-Math.min(24,rect.height*.16)){
   const slots=[...dom.querySelectorAll(':scope > .writing-image-frame')].map(frame=>({frame,rect:frame.querySelector('img')?.getBoundingClientRect(),pos:frames.get(frame)?.()})).filter(item=>item.rect&&Number.isInteger(item.pos));
   if(slots.length&&(node.childCount<MAX_ROW||slots.some(item=>item.pos===sourcePos))){
    const near=slots.map(item=>({...item,dist:x<item.rect.left?item.rect.left-x:x>item.rect.right?x-item.rect.right:0})).sort((a,b)=>a.dist-b.dist)[0];
    const r=near.rect,side=x<(r.left+r.right)/2?-1:1;
    if(y>=r.top-8&&y<=r.bottom+8&&(node.childCount>1||x<=r.left+r.width*.34||x>=r.right-r.width*.34)){
     if(near.pos!==sourcePos)return {kind:'side',row:pos,at:near.pos+(side===1?1:0),line:{left:(side<0?r.left:r.right)-2,top:r.top,width:3,height:Math.max(20,r.height)}};
     return null;
    }
   }
  }
  const after=y>rect.top+rect.height/2;
  return {kind:'block',row:pos,at:after?pos+node.nodeSize:pos,line:{left:editorRect.left+3,top:(after?rect.bottom:rect.top)-1,width:Math.max(20,editorRect.width-6),height:3}};
 }
 function moveImage(g){
  if(!g.target||!canEdit()||g.view.state.doc!==g.doc)return;
  const {view,position,target}=g,state=view.state,sourceNode=state.doc.nodeAt(position);if(sourceNode?.type.name!=='memo_image')return;
  const $source=state.doc.resolve(position),sourceRow=$source.parent,sourceRowPos=$source.depth?$source.before():null;
  const whole=$source.depth===1&&isImageRow(sourceRow)&&sourceRow.childCount===1;
  if(target.kind==='block'&&whole&&target.row===sourceRowPos)return;
  const tr=state.tr;
  if(whole)tr.delete(sourceRowPos,sourceRowPos+sourceRow.nodeSize);else tr.delete(position,position+sourceNode.nodeSize);
  let inserted;
  if(target.kind==='side'){
   const at=tr.mapping.map(target.at,1),row=tr.mapping.map(target.row,-1);
   const targetRow=tr.doc.nodeAt(row);
   if(!isImageRow(targetRow)||targetRow.childCount>=MAX_ROW||at<=row||at>=row+targetRow.nodeSize)return;
   tr.insert(at,sourceNode);inserted=at;fitRow(tr,row);
  }else{
   const at=tr.mapping.map(target.at,1);
   tr.insert(at,state.schema.nodes.paragraph.create(null,sourceNode));inserted=at+1;
  }
  if(tr.doc.eq(state.doc))return;
  if(tr.doc.nodeAt(inserted)?.type.name==='memo_image')tr.setSelection(NodeSelection.create(tr.doc,inserted));
  if(commit(tr))view.focus();
 }
 function stop(g,save){
  if(gesture!==g)return;
  gesture=null;clearIndicator();g.frame.classList.remove('writing-image-gesture');
  document.removeEventListener('keydown',g.escape,true);
  try{if(g.control.hasPointerCapture(g.id))g.control.releasePointerCapture(g.id);}catch{}
  if(g.kind==='resize'){
   g.frame.style.setProperty('--writing-image-width',g.oldWidth||'auto');g.frame.dataset.resized=String(!!g.oldWidth);
   if(save&&g.moved&&canEdit()&&g.view.state.doc===g.doc){
    const current=g.view.state.doc.nodeAt(g.position);
    if(current?.type.name==='memo_image'&&current.attrs.width!==g.width){
     const tr=g.view.state.tr.setNodeMarkup(g.position,undefined,{...current.attrs,width:g.width}),resolved=tr.doc.resolve(g.position);
     if(resolved.depth&&isImageRow(resolved.parent))fitRow(tr,resolved.before(),g.position,g.width);
     commit(tr);
    }
   }
  }else if(save&&g.moved)moveImage(g);
  else if(save&&canEdit()&&g.view.state.doc===g.doc){
   const node=g.view.state.doc.nodeAt(g.position);
   if(node?.type.name==='memo_image'){g.view.dispatch(g.view.state.tr.setSelection(NodeSelection.create(g.view.state.doc,g.position)));g.view.focus();}
  }
 }
 function begin(event,kind,frame,img,view,getPos){
  if(!canEdit()||event.button!==0||gesture)return;
  const position=getPos();if(!Number.isInteger(position))return;
  const node=view.state.doc.nodeAt(position);if(node?.type.name!=='memo_image')return;
  const $pos=view.state.doc.resolve(position),rowDom=$pos.depth?view.nodeDOM($pos.before()):null;
  if(!rowDom||!isImageRow($pos.parent))return;
  event.preventDefault();event.stopPropagation();
  const control=event.currentTarget,rect=img.getBoundingClientRect(),rowWidth=Math.max(1,rowDom.getBoundingClientRect().width);
  const g={kind,frame,img,view,position,doc:view.state.doc,id:event.pointerId,x:event.clientX,y:event.clientY,control,rowWidth,rect,moved:false,target:null,oldWidth:imageWidth(node.attrs.width)?node.attrs.width+'%':''};
  g.escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop(g,false);}};
  gesture=g;document.addEventListener('keydown',g.escape,true);
  try{control.setPointerCapture(event.pointerId);}catch{}
 }
 function motion(event){
  const g=gesture;if(!g||g.id!==event.pointerId||g.control!==event.currentTarget)return;
  if(!canEdit()||g.view.state.doc!==g.doc)return stop(g,false);
  const dx=event.clientX-g.x,dy=event.clientY-g.y;
  if(!g.moved&&Math.hypot(dx,dy)<5)return;
  event.preventDefault();g.moved=true;g.frame.classList.add('writing-image-gesture');
  if(g.kind==='resize'){
   // The corner can be dragged on either axis while always preserving aspect ratio.
   const delta=Math.abs(dx)>=Math.abs(dy*g.rect.width/Math.max(1,g.rect.height))?dx:dy*g.rect.width/Math.max(1,g.rect.height);
   const row=g.doc.resolve(g.position).parent,max=100-10*Math.max(0,row.childCount-1);
   g.width=clamp(Math.round((g.rect.width+delta)*100/g.rowWidth),10,max);g.frame.dataset.resized='true';g.frame.style.setProperty('--writing-image-width',g.width+'%');
  }else{
   const scroller=element.closest('.note-window-content')||element;const r=scroller.getBoundingClientRect();
   if(event.clientY<Math.max(0,r.top)+30)scroller.scrollTop-=12;
   else if(event.clientY>Math.min(innerHeight,r.bottom)-30)scroller.scrollTop+=12;
   g.target=rowTarget(g.view,event.clientX,event.clientY,g.position);
   if(g.target)showIndicator(g.target);else clearIndicator();
  }
 }
 function finish(event,save){const g=gesture;if(g&&g.id===event.pointerId&&g.control===event.currentTarget)stop(g,save);}
 function nodeView(initial,view,getPos){
  let node=initial,field=null;
  const frame=document.createElement('span'),media=document.createElement('span'),img=document.createElement('img'),slot=document.createElement('span'),button=document.createElement('button'),handle=document.createElement('button');
  frame.className='writing-image-frame';frame.contentEditable='false';frame.draggable=true;frames.set(frame,getPos);
  media.className='writing-image-media';img.className='editor-inline-image';img.draggable=true;
  slot.className='writing-caption-slot';button.type='button';button.className='writing-image-caption writing-caption-edit';
  handle.type='button';handle.className='writing-image-resize';handle.setAttribute('aria-label','拖动调整图片大小');handle.title='拖动调整图片大小';
  media.append(img,handle);slot.append(button);frame.append(media,slot);
  function render(){
   img.dataset.imageIndex=String(node.attrs.index);img.alt=node.attrs.caption||'笔记图片';
   const width=imageWidth(node.attrs.width);frame.dataset.resized=String(!!width);
   frame.style.setProperty('--writing-image-width',width?width+'%':'auto');
   button.textContent=node.attrs.caption||'添加图片说明';button.dataset.empty=String(!node.attrs.caption);button.setAttribute('aria-label',node.attrs.caption?'编辑图片说明':'添加图片说明');
  }
  source(img,node.attrs.index);render();
  button.onclick=()=>{
   if(!canEdit()||field)return;
   const original=node,textarea=document.createElement('textarea');field=textarea;
   textarea.className='writing-image-caption writing-caption-input';textarea.rows=1;textarea.maxLength=2000;textarea.placeholder='添加图片说明';textarea.value=node.attrs.caption;textarea.setAttribute('aria-label','图片说明');
   let done=false;
   const resize=()=>{textarea.style.height='auto';textarea.style.height=Math.min(120,Math.max(22,textarea.scrollHeight))+'px';};
   const finish=(save,focus=false)=>{
    if(done)return;done=true;const value=textarea.value.trim(),position=getPos(),current=Number.isInteger(position)?view.state.doc.nodeAt(position):null;
    field=null;textarea.remove();button.hidden=false;
    if(save&&editable()&&current?.type.name==='memo_image'&&current.attrs.index===original.attrs.index&&current.attrs.caption===original.attrs.caption&&value!==original.attrs.caption)commit(view.state.tr.setNodeMarkup(position,undefined,{...current.attrs,caption:value}));
    if(focus)view.focus();
   };
   textarea.addEventListener('input',resize);textarea.addEventListener('blur',()=>finish(true));
   textarea.addEventListener('keydown',event=>{if(event.isComposing||event.keyCode===229)return;if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish(false,true);}else if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();event.stopPropagation();finish(true,true);}else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s')finish(true,true);});
   button.hidden=true;slot.append(textarea);resize();textarea.focus({preventScroll:true});
  };
  img.addEventListener('dblclick',event=>{if(!img.getAttribute('src'))return;event.preventDefault();event.stopPropagation();previewWritingImage(img.src,element,img);});
  img.addEventListener('pointerdown',event=>begin(event,'move',frame,img,view,getPos));
  handle.addEventListener('pointerdown',event=>begin(event,'resize',frame,img,view,getPos));
  for(const control of [img,handle]){
   control.addEventListener('pointermove',motion);control.addEventListener('pointerup',event=>finish(event,true));control.addEventListener('pointercancel',event=>finish(event,false));control.addEventListener('lostpointercapture',event=>finish(event,false));
  }
  frame.addEventListener('dragstart',event=>{if(long())event.preventDefault();});
  return {dom:frame,selectNode(){frame.classList.add('ProseMirror-selectednode');img.classList.add('ProseMirror-selectednode');},deselectNode(){frame.classList.remove('ProseMirror-selectednode');img.classList.remove('ProseMirror-selectednode');},
   update(next){if(next.type!==node.type||next.attrs.index!==node.attrs.index)return false;node=next;render();return true;},
   stopEvent:event=>!!event.target.closest?.('.writing-caption-slot,.writing-image-resize')||(long()&&(event.type==='dragstart'||event.type==='pointerdown')),
   ignoreMutation:()=>true,destroy(){if(gesture?.frame===frame)stop(gesture,false);}
  };
 }
 return {nodeView};
}
