import {validReaction,reactionValues,openReactionPicker} from './writing-reactions.js';
import {createReviewRail} from './writing-review-rail.js';
import {installWritingMention} from './writing-mention.js';
import {openWritingAI} from './writing-ai.js';
const updateAiEntryVisibility=()=>{try{document.documentElement.classList.toggle('ai-entries-hidden',localStorage.getItem('fomo-ai-entries-v1')==='off');}catch{}};updateAiEntryVisibility();const visibilityBridge=window.memoNote||window.memoCompose||window.memoDesktop,acceptVisibility=value=>document.documentElement.classList.toggle('ai-entries-hidden',value===false);visibilityBridge?.getAIEntriesVisible?.().then(acceptVisibility).catch(()=>{});visibilityBridge?.onAIEntriesChanged?.(acceptVisibility);window.addEventListener('storage',event=>{if(event.key==='fomo-ai-entries-v1')updateAiEntryVisibility();});window.addEventListener('fomo-ai-visibility',updateAiEntryVisibility);
import {buildWritingMenu,installMenuNavigation} from './writing-context-menu.js';
import {installReadingSettings} from './writing-reading-settings.js';
import {confirmDiscard,chooseUnsavedAction,createSaveFailure} from './writing-feedback.js';
import {setWritingSaveStatus} from './writing-save-status.js';
import {installWritingWindowControls,writingHeaderIcon} from './writing-window-controls.js';
import {blockSpec,footnoteSpec,inlineMathSpec,paintInlineMath,paintBlock,structureDialog,renderReadingStructures,editWritingField,validateStructure} from './writing-structures.js';
import {createDocumentTools} from './writing-document-tools.js';
import {installFiles} from './writing-local.js';
import {createSearchBar,createOutline} from './writing-navigation.js';
import {createCodeTools} from './writing-code-tools.js';
import WritingMarkdown from './writing-markdown.cjs';
import {imageBytes,hasClipboardImages,prepareClipboardImages} from './writing-images.js';
import {imageWidth,isImageRow,createImageLayout} from './writing-image-layout.js';
import {Schema,Slice,Fragment,DOMParser as Parser,DOMSerializer} from 'prosemirror-model';
import {EditorState,Plugin,TextSelection,NodeSelection} from 'prosemirror-state';
import {EditorView,Decoration,DecorationSet} from 'prosemirror-view';
import {schema as basic} from 'prosemirror-schema-basic';
import {addListNodes,wrapInList,splitListItem,liftListItem,sinkListItem} from 'prosemirror-schema-list';
import {baseKeymap,toggleMark,chainCommands,setBlockType,wrapIn,lift} from 'prosemirror-commands';
import {history,undo,redo,undoDepth,redoDepth,closeHistory} from 'prosemirror-history';
import {keymap} from 'prosemirror-keymap';
import {InputRule,inputRules,wrappingInputRule,textblockTypeInputRule} from 'prosemirror-inputrules';
import {tableNodes,tableEditing,goToNextCell,addRowBefore,addRowAfter,deleteRow,addColumnBefore,addColumnAfter,deleteColumn,deleteTable,toggleHeaderRow} from 'prosemirror-tables';

const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(id);
const referenceURL=id=>'fomo://note/'+id;
const safeLink=value=>{if(typeof value!=='string'||/[\u0000-\u0020\u007f]/.test(value))return null;try{const url=new URL(value);return ['https:','http:','mailto:'].includes(url.protocol)?value:null;}catch{return null;}};
const reviewDate=value=>typeof value==='string'&&value.length<=30&&Number.isFinite(Date.parse(value))?value:null;
const writingColorPattern=/^(gray|brown|orange|yellow|green|blue|purple|pink|red)$/;
const marks=basic.spec.marks.update('link',{attrs:{href:{},title:{default:null},reference:{default:null}},inclusive:false,
  parseDOM:[{tag:'a[href]',getAttrs:dom=>!dom.hasAttribute('data-memo-id')&&safeLink(dom.getAttribute('href'))?{href:dom.getAttribute('href'),title:dom.getAttribute('title'),reference:dom.dataset.writingRef||null}:false}],
  toDOM:mark=>['a',{href:mark.attrs.href,...(mark.attrs.title?{title:mark.attrs.title}:{}),...(mark.attrs.reference?{'data-writing-ref':mark.attrs.reference}:{}),target:'_blank',rel:'noopener noreferrer'},0]})
  .addToEnd('underline',{parseDOM:[{tag:'u'},{style:'text-decoration=underline'}],toDOM:()=>['u',0]})
  .addToEnd('highlight',{attrs:{color:{default:null}},parseDOM:[{tag:'mark',getAttrs:dom=>({color:writingColorPattern.test(dom.dataset.writingHighlight||'')?dom.dataset.writingHighlight:null})}],toDOM:mark=>['mark',...(mark.attrs.color?[{'data-writing-highlight':mark.attrs.color}]:[]),0]})
  .addToEnd('writing_color',{attrs:{color:{}},parseDOM:[{tag:'span[data-writing-color]',getAttrs:dom=>writingColorPattern.test(dom.dataset.writingColor||'')?{color:dom.dataset.writingColor}:false}],toDOM:mark=>['span',{'data-writing-color':mark.attrs.color},0]})
  .addToEnd('writing_comment',{inclusive:false,attrs:{id:{},body:{},created:{default:null}},parseDOM:[{tag:'span[data-writing-comment]',getAttrs:dom=>validId(dom.dataset.writingComment)&&dom.dataset.writingCommentBody?.trim()&&dom.dataset.writingCommentBody.length<=1000?{id:dom.dataset.writingComment,body:dom.dataset.writingCommentBody,created:reviewDate(dom.dataset.writingCommentCreated)}:false}],toDOM:mark=>['span',{'data-writing-comment':mark.attrs.id,'data-writing-comment-body':mark.attrs.body,...(mark.attrs.created?{'data-writing-comment-created':mark.attrs.created}:{}),title:mark.attrs.body},0]})
  .addToEnd('writing_reaction',{inclusive:false,attrs:{value:{},id:{default:null},values:{default:null}},parseDOM:[{tag:'span[data-writing-reaction]',getAttrs:dom=>validReaction(dom.dataset.writingReaction)?{value:dom.dataset.writingReaction,id:validId(dom.dataset.writingReactionId)?dom.dataset.writingReactionId:null,values:reactionValues(dom.dataset.writingReaction,dom.dataset.writingReactionValues).join(',')}:false}],toDOM:mark=>['span',{'data-writing-reaction':mark.attrs.value,...(mark.attrs.id?{'data-writing-reaction-id':mark.attrs.id}:{}),...(reactionValues(mark.attrs.value,mark.attrs.values).length>1?{'data-writing-reaction-values':reactionValues(mark.attrs.value,mark.attrs.values).join(',')}:{})},0]})
  .addToEnd('writing_source',{inclusive:false,excludes:'',attrs:{id:{},updated:{default:null}},parseDOM:[{tag:'span[data-writing-source]',getAttrs:dom=>/^fomo:\/\/note\/[a-zA-Z0-9-]{1,100}$/.test(dom.dataset.writingSource||'')?{id:dom.dataset.writingSource.slice(12),updated:reviewDate(dom.dataset.writingSourceDate)}:false}],toDOM:mark=>['span',{'data-writing-source':referenceURL(mark.attrs.id),...(mark.attrs.updated?{'data-writing-source-date':mark.attrs.updated}:{})},0]})
  .addToEnd('strike',{parseDOM:[{tag:'s'},{tag:'del'},{style:'text-decoration=line-through'}],toDOM:()=>['s',0]})
  ;
const referenceNode={inline:true,group:'inline',atom:true,selectable:true,marks:'',attrs:{id:{},label:{default:''},updated:{default:null}},
  parseDOM:[{tag:'a[data-memo-id]',getAttrs:dom=>{const id=dom.getAttribute('data-memo-id'),text=dom.textContent||'';return validId(id)&&text.startsWith('↗ ')?{id,label:text.slice(2),updated:reviewDate(dom.dataset.writingSourceDate)}:false;}}],
  toDOM:node=>['a',{'data-memo-id':node.attrs.id,href:referenceURL(node.attrs.id),...(node.attrs.updated?{'data-writing-source-date':node.attrs.updated}:{})},'↗ '+node.attrs.label]};
const imageNode={inline:true,group:'inline',atom:true,selectable:true,draggable:true,attrs:{index:{},caption:{default:''},width:{default:null}},parseDOM:[{tag:'img[data-image-index]',getAttrs:dom=>{const value=dom.getAttribute('data-image-index');return /^\d{1,6}$/.test(value||'')?{index:Number(value),caption:dom.getAttribute('alt')||'',width:imageWidth(dom.getAttribute('data-image-width'))}:false;}}],toDOM:node=>['img',{'data-image-index':String(node.attrs.index),...(node.attrs.caption?{alt:node.attrs.caption}:{}),...(imageWidth(node.attrs.width)?{'data-image-width':String(node.attrs.width)}:{})}]};
const codeBlock={...basic.spec.nodes.get('code_block'),attrs:{language:{default:''}},parseDOM:[{tag:'pre',preserveWhitespace:'full',getAttrs:dom=>{const code=dom.querySelector('code'),language=code?.getAttribute('data-language')||dom.getAttribute('data-language')||(/^language-([a-zA-Z0-9_+-]{1,40})$/.exec(code?.className||'')||[])[1]||'';return {language:/^[a-zA-Z0-9_+-]{0,40}$/.test(language)?language:''};}}],toDOM:node=>['pre',...(node.attrs.language?[{'data-language':node.attrs.language}]:[]),['code',...(node.attrs.language?[{'data-language':node.attrs.language}]:[]),0]]};
const table=tableNodes({tableGroup:'block',cellContent:'paragraph block*',cellAttributes:{align:{default:'left',getFromDOM:dom=>dom.getAttribute('data-align')||dom.style.textAlign||'left',setDOMAttr:(value,attrs)=>{attrs['data-align']=value;if(value!=='left')attrs.style='text-align:'+value;}}}});
const tableNode={...table.table,parseDOM:[{tag:'table',getAttrs:dom=>dom.querySelector('table')?false:null}],toDOM:()=>['div',{class:'writing-table-scroll'},['table',['tbody',0]]]};
const taskList={content:'task_item+',group:'block',parseDOM:[{tag:'ul[data-task-list]'}],toDOM:()=>['ul',{'data-task-list':'true'},0]};
const taskItem={content:'paragraph block*',defining:true,attrs:{checked:{default:false}},parseDOM:[{tag:'li[data-task-item]',getAttrs:dom=>({checked:dom.getAttribute('data-checked')==='true'})}],toDOM:node=>['li',{'data-task-item':'true','data-checked':String(node.attrs.checked)},0]};
const nodes=addListNodes(basic.spec.nodes.remove('image').update('code_block',codeBlock).addBefore('text','memo_reference',referenceNode).addBefore('text','memo_image',imageNode).append(table).update('table',tableNode),'paragraph block*','block').addBefore('bullet_list','task_list',taskList).addBefore('list_item','task_item',taskItem);
function referenceLabel(memo){
 const date=new Date(memo.created),stamp=Number.isNaN(date.valueOf())?'日期未知':date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
 const content=String(memo.content||''),body=content.replace(/(^|\s)#[^\s#]+/g,' ').replace(/\s+/g,' ').trim();
 const chars=Array.from(body),preview=chars.slice(0,20).join('')+(chars.length>20?'…':'');
 return [stamp,preview||'图片笔记'].join(' ');
}
const schema=new Schema({nodes:nodes.addToEnd('writing_block',blockSpec).addToEnd('writing_footnote',footnoteSpec).addToEnd('writing_inline_math',inlineMathSpec),marks});
const safeRevisionMarks=new Set(['strong','em','underline','strike','highlight','writing_color']);
function uniformRevisionMarks(doc,from,to){if(!doc||!Number.isInteger(from)||!Number.isInteger(to)||from>=to||from<0||to>doc.content.size)return null;const start=doc.resolve(from),end=doc.resolve(to);if(!start.sameParent(end)||start.parent.type!==schema.nodes.paragraph)return null;let common=null,invalid=false;doc.nodesBetween(from,to,node=>{if(node.isText){if(node.marks.some(mark=>!safeRevisionMarks.has(mark.type.name))){invalid=true;return;}if(common===null)common=node.marks;else if(common.length!==node.marks.length||!common.every((mark,i)=>mark.eq(node.marks[i])))invalid=true;}else if(node.isInline)invalid=true;});return invalid||common===null?null:common;}

const highlightPattern=/==(?!\s+==)([^=]+)==(?!\s+==)$/;
const highlightInputRule=new InputRule(highlightPattern, (state,match,start,end)=>{
  const content=match[1];
  const tr=state.tr.replaceWith(start,end,state.schema.text(content,[schema.marks.highlight.create()]));
  return tr.setSelection(TextSelection.create(tr.doc,start+content.length));
});
// Turn the Markdown wrapper into a marked run of text. The typed characters
// may already be in the document (normal typing) or not yet (bulk insert), so
// both the replace and insert paths are needed.
const inlineMark=mark=>(state,match,start,end)=>{
  const content=match[1];
  if(!content)return null;
  const tr=state.tr;
  if(end>start)tr.replaceWith(start,end,schema.text(content,[schema.marks[mark].create()]));
  else tr.insert(start,schema.text(content,[schema.marks[mark].create()]));
  return tr.setSelection(TextSelection.create(tr.doc,start+content.length));
};
const escape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const memoTokenRE=/(?:https?:\/\/[^/\s]+\/mine\/\?(?:[^\s<>]*&)?memo_id=[a-zA-Z0-9_-]{1,100}|(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]{1,100})/g;
// The editor shows a memo reference as link text, not as a chip.
function inlineHTML(text,highlight=false){
  const source=String(text);let html='',cursor=0;
  for(const match of source.matchAll(memoTokenRE)){
    const id=window.MemoCore?.memoIdFromToken?.(match[0])||'';
    if(!validId(id))continue;
    html+=escape(source.slice(cursor,match.index));
    html+=escape(referenceURL(id));
    cursor=match.index+match[0].length;
  }
  html+=escape(source.slice(cursor));
  return highlight?html.replace(/==(?!\s+==)([^=]+)==(?!\s+==)/g,'<mark>$1</mark>'):html;
}
function plainHTML(text,{highlight=false}={}){
  const lines=text.replace(/\r\n?/g,'\n').split('\n');let html='',list='';
  for(const line of lines){
    const unordered=/^\s*[-*+]\s+(.+)$/.exec(line),ordered=/^\s*(\d+)[.)]\s+(.+)$/.exec(line),kind=unordered?'ul':ordered?'ol':'';
    if(kind){if(list!==kind){if(list)html+='</'+list+'>';html+=kind==='ol'?'<ol start="'+Number(ordered[1])+'">':'<ul>';list=kind;}html+='<li><p>'+inlineHTML(unordered?unordered[1]:ordered[2],highlight)+'</p></li>';}
    else{if(list){html+='</'+list+'>';list='';}html+=line.startsWith('> ')?'<blockquote><p>'+inlineHTML(line.slice(2),highlight)+'</p></blockquote>':'<p>'+inlineHTML(line,highlight)+'</p>';}
  }
  return html+(list?'</'+list+'>':'');
}
function textOf(doc,display=false){
  const block=(node,depth=0)=>{
    if(node.isText)return node.text;
    if(node.type.name==='memo_reference')return display?'↗ '+node.attrs.label:referenceURL(node.attrs.id);
    if(node.type.name==='memo_image')return '';
    if(node.type.name==='writing_inline_math')return node.attrs.body;
    if(node.type.name==='writing_footnote')return '['+node.attrs.label+'] '+node.attrs.body;
    if(node.type.name==='writing_block')return node.attrs.kind==='math'?node.attrs.body:'';
    if(node.type.name==='hard_break')return '\n';
    // Legacy contenteditable used <p><br></p> for a blank paragraph.
    // The block separator already accounts for that line; do not count it twice.
    if(node.isTextblock&&node.childCount===1&&node.firstChild.type.name==='hard_break')return '';
    if(node.type.name==='task_list'){
      const lines=[];node.forEach(child=>{const prefix=child.attrs.checked?'- [x] ':'- [ ] ';lines.push('  '.repeat(depth)+prefix+block(child,depth+1).trim());});return lines.join('\n');
    }
    if(node.type.name==='bullet_list'||node.type.name==='ordered_list'){
      const lines=[];node.forEach((child,offset,index)=>{const prefix=node.type.name==='bullet_list'?'- ':String((node.attrs.order||1)+index)+'. ';lines.push('  '.repeat(depth)+prefix+block(child,depth+1).trim());});return lines.join('\n');
    }
    const parts=[];node.forEach(child=>parts.push(block(child,depth)));
    return parts.join(node.isTextblock?'':'\n');
  };
  return block(doc);
}
// Keep copied rich text inert and portable. The editor removes paragraph wrappers
// inside list items before putting HTML on the clipboard.
function copyHTML(html){
  const holder=document.createElement('div');holder.innerHTML=html;
  holder.querySelectorAll('li').forEach(item=>{
    for(const child of [...item.children]){
      if(child.tagName!=='P')continue;
      while(child.firstChild)item.insertBefore(child.firstChild,child);
      child.remove();
    }
  });
  return holder.innerHTML;
}
function copyListText(list,depth=0){
  const ordered=list.tagName==='OL',lines=[],items=[...list.children].filter(child=>child.tagName==='LI');
  items.forEach((item,index)=>{
    const clone=item.cloneNode(true);clone.querySelectorAll('ul,ol').forEach(node=>node.remove());
    const text=clone.textContent.replace(/\s+/g,' ').trim(),indent='  '.repeat(depth),marker=ordered?String(index+1)+'.':'-';
    lines.push(text?indent+marker+' '+text:indent+marker);
    for(const child of [...item.children])if(child.tagName==='UL'||child.tagName==='OL')lines.push(...copyListText(child,depth+1));
  });
  return lines;
}
function copyInlineText(nodes){
  let text='';
  for(const node of nodes||[]){
    if(node.nodeType===Node.TEXT_NODE){text+=node.textContent;continue;}
    if(node.nodeType!==Node.ELEMENT_NODE)continue;
    const tag=node.tagName;
    if(tag==='BR'){text+='\n';continue;}
    if(tag==='UL'||tag==='OL'){
      const lines=copyListText(node);
      if(lines.length&&text&&!/\n$/.test(text))text+='\n';
      text+=lines.join('\n');
      if(!/\n$/.test(text))text+='\n';
      continue;
    }
    if(tag==='DIV'||tag==='P'||/^H[1-6]$/.test(tag)||tag==='BLOCKQUOTE'){
      const blocks=copyBlocks([node]);
      if(blocks&&text&&!/\n$/.test(text))text+='\n';
      text+=blocks;
      if(!/\n$/.test(text))text+='\n';
      continue;
    }
    text+=copyInlineText(node.childNodes);
  }
  return text;
}
function copyBlocks(nodes){
  const blocks=[],inline=[];
  const flush=()=>{
    if(!inline.length)return;
    const text=copyInlineText(inline);inline.length=0;
    if(text.trim())blocks.push(text.trim());
  };
  for(const node of nodes||[]){
    if(node.nodeType===Node.TEXT_NODE){inline.push(node);continue;}
    if(node.nodeType!==Node.ELEMENT_NODE)continue;
    const tag=node.tagName;
    if(tag==='UL'||tag==='OL'){
      flush();const lines=copyListText(node);if(lines.length)blocks.push(...lines);
    }else if(tag==='BR'){
      flush();
    }else if(tag==='P'||/^H[1-6]$/.test(tag)||tag==='BLOCKQUOTE'){
      flush();const text=copyInlineText(node.childNodes);if(text.trim())blocks.push(text.trim());
    }else if(tag==='DIV'){
      flush();const inner=copyBlocks(node.childNodes);if(inner)blocks.push(inner);
    }else inline.push(node);
  }
  flush();
  return blocks.join('\n');
}
function copyPlainText(html){
  const holder=document.createElement('div');holder.innerHTML=html;
  holder.querySelectorAll('a').forEach(link=>{
    if(!link.querySelector('svg')&&!link.hasAttribute('data-memo-id'))return;
    const href=link.getAttribute('href');if(href)link.replaceWith(document.createTextNode(href));
  });
  const normalized=copyBlocks(holder.childNodes).replace(/\n{2,}/g,'\n');
  return normalized.split('\n').map(line=>{
    const match=/^([\t ]*)([\s\S]*)$/.exec(line),indent=match?match[1]:'';
    const text=(match?match[2]:line).replace(/[ \t]+/g,' ').replace(/\s+$/g,'');
    return indent+text;
  }).join('\n').trim();
}
function inlineSnapshot(node,pos){
  let text='';const positions=[];
  node.forEach((child,offset)=>{if(!child.isText){text+='\ufffc';positions.push(pos+1+offset);return;}text+=child.text;for(let i=0;i<child.text.length;i++)positions.push(pos+1+offset+i);});
  return {text,positions};
}
function tagDecorations(doc){
  if(!doc.textContent.includes('#'))return DecorationSet.empty;
  const decorations=[];
  doc.descendants((node,pos)=>{if(!node.isTextblock)return;const {text,positions}=inlineSnapshot(node,pos);for(const token of window.MemoCore.tokens(text)){if(token[0][0]!=='#'||!window.MemoCore.validTag(window.MemoCore.normalizeTag(token[0].slice(1))))continue;decorations.push(Decoration.inline(positions[token.index],positions[token.index+token[0].length-1]+1,{class:'editor-tag'}));}});
  return DecorationSet.create(doc,decorations);
}
function parseDocument(html,resolveReference){
  const holder=document.createElement('div');
  holder.innerHTML=window.MemoMarkup.clean(html||'<p></p>',{images:true,tables:true});
  // The editor keeps memo URLs as ordinary text. Canonical legacy anchors
  // are flattened so cursor movement, selection and undo follow text rules.
  holder.querySelectorAll('a[href]').forEach(link=>{
    const id=link.getAttribute('data-memo-id');
    if(!validId(id)&&safeLink(link.getAttribute('href')))return;
    if(validId(id)&&(link.textContent||'').startsWith('↗ ')){link.textContent=link.textContent.replace(/^(↗ \S+) (?:#[^\s]+\s+)+/,'$1 ');return;}
    const memo=validId(id)&&resolveReference?.(id);if(memo){link.setAttribute('href',referenceURL(id));link.textContent='↗ '+referenceLabel(memo);return;}
    link.replaceWith(document.createTextNode(validId(id)?referenceURL(id):link.textContent||''));
  });
  if(resolveReference){
    const walker=document.createTreeWalker(holder,NodeFilter.SHOW_TEXT),texts=[];while(walker.nextNode())texts.push(walker.currentNode);
    for(const text of texts){if(text.parentElement?.closest('a,code,pre,[data-writing-block],[data-writing-footnote]'))continue;const value=text.nodeValue,pattern=/fomo:\/\/note\/([a-zA-Z0-9-]{1,100})/g;let match,last=0,fragment=null;while((match=pattern.exec(value))){const memo=resolveReference(match[1]);if(!memo)continue;if(!fragment)fragment=document.createDocumentFragment();fragment.append(document.createTextNode(value.slice(last,match.index)));const link=document.createElement('a');link.dataset.memoId=match[1];link.setAttribute('href',referenceURL(match[1]));link.textContent='↗ '+referenceLabel(memo);fragment.append(link);last=pattern.lastIndex;}if(fragment){fragment.append(document.createTextNode(value.slice(last)));text.replaceWith(fragment);}}
  }
  return Parser.fromSchema(schema).parse(holder,{preserveWhitespace:'full'});
}
function create(element,options={}){
  let local,view,editable=true,ready=false,plainPaste=false;
  const syncEmpty=()=>element.dataset.empty=String(view.state.doc.childCount===1&&view.state.doc.firstChild.type===schema.nodes.paragraph&&view.state.doc.firstChild.content.size===0);
  const parse=parseDocument;
  const insertHTMLTransaction=(html,atEnd=false,replaceRange=null)=>{
    const incoming=parse(html),tr=view.state.tr;if(replaceRange)tr.setSelection(TextSelection.create(tr.doc,replaceRange.from,replaceRange.to));else if(atEnd)tr.setSelection(TextSelection.near(tr.doc.resolve(tr.selection.to),-1));const selection=tr.selection,{$from,from,to}=selection;
    const yaml=incoming.firstChild?.attrs.kind==='yaml'?incoming.firstChild:null;
    const replaceAll=from===1&&to===tr.doc.content.size-1&&!selection.empty;
    if(yaml&&!replaceAll&&tr.doc.firstChild?.attrs.kind==='yaml')throw Error('当前文稿已有 YAML Front Matter，请先编辑或删除它');
    const content=yaml?incoming.content.cut(yaml.nodeSize):incoming.content;
    if(content.size){
      if($from.depth===1&&$from.parent.content.size===0||replaceAll){
        const start=selection.empty?$from.before():0,end=selection.empty?start+$from.parent.nodeSize:tr.doc.content.size;
        tr.replaceWith(start,end,content);
        tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(tr.doc.content.size-1,start+content.size-1))));
      }else tr.replaceSelection(new Slice(content,0,0));
    }
    if(yaml)tr.insert(0,yaml);
    return tr;
  };
  const decorations=new Plugin({state:{init:(_,state)=>tagDecorations(state.doc),apply:(tr,previous)=>tr.docChanged?tagDecorations(tr.doc):previous.map(tr.mapping,tr.doc)},props:{decorations:state=>decorations.getState(state)}});
  let imageDecorationDoc,imageDecorationSet;
  const imageParagraphs=new Plugin({props:{decorations:state=>{
    if(state.doc===imageDecorationDoc)return imageDecorationSet;
    const items=[];
    state.doc.descendants((node,pos)=>{
      if(isImageRow(node))items.push(Decoration.node(pos,pos+node.nodeSize,{class:'image-paragraph'+(node.childCount>1?' writing-image-row':'')}));
    });
    imageDecorationDoc=state.doc;
    return imageDecorationSet=DecorationSet.create(state.doc,items);
  }}});

  const hintPlugin=new Plugin({state:{init:()=>null,apply:(tr,previous)=>{const update=tr.getMeta(hintPlugin);if(update!==undefined)return update;if(previous===null)return null;const pos=tr.docChanged?tr.mapping.map(previous.pos,1):previous.pos;return pos<0||pos>tr.doc.content.size?null:{...previous,pos};}},props:{decorations:state=>{const hint=hintPlugin.getState(state);if(!hint||hint.pos>state.doc.content.size)return null;return DecorationSet.create(state.doc,[Decoration.widget(hint.pos,()=>{const span=document.createElement('span');span.className='tag-inline-hint';span.textContent=hint.text;span.contentEditable='false';span.setAttribute('aria-hidden','true');return span;},{side:1,key:'inline-hint-'+hint.text})]);}}});
  const searchPlugin=new Plugin({state:{init:()=>({query:'',caseSensitive:false,matches:[],active:-1,truncated:false}),apply:(tr,previous)=>{
    const update=tr.getMeta(searchPlugin);if(!update&&!tr.docChanged)return previous;
    const query=update?.query??previous.query,caseSensitive=update?.caseSensitive??previous.caseSensitive;let matches=previous.matches,truncated=previous.truncated;
    if(tr.docChanged||query!==previous.query||caseSensitive!==previous.caseSensitive){matches=[];truncated=false;if(query&&query.length<=2000&&!query.includes('\ufffc')){const pattern=new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),caseSensitive?'gu':'giu');tr.doc.descendants((node,pos)=>{if(!node.isTextblock||truncated)return;const snapshot=inlineSnapshot(node,pos);for(const match of snapshot.text.matchAll(pattern)){if(match[0].includes('\ufffc'))continue;if(matches.length===20000){truncated=true;break;}matches.push({from:snapshot.positions[match.index],to:snapshot.positions[match.index+match[0].length-1]+1});}});}}
    return {query,caseSensitive,matches,truncated,active:matches.length?Math.max(0,Math.min(update?.active??previous.active,matches.length-1)):-1};
  }},props:{decorations:state=>{const found=searchPlugin.getState(state),paint=found.matches.slice(0,500).map((match,i)=>Decoration.inline(match.from,match.to,{class:i===found.active?'writing-search-hit writing-search-current':'writing-search-hit'}));if(found.active>=500){const match=found.matches[found.active];paint.push(Decoration.inline(match.from,match.to,{class:'writing-search-hit writing-search-current'}));}return DecorationSet.create(state.doc,paint);}}});
  const run=command=>{if(!editable)return false;view.focus();return command(view.state,view.dispatch,view);};
  const listAncestor=()=>{const {$from}=view.state.selection;for(let depth=$from.depth;depth>0;depth--){const node=$from.node(depth);if(node.type===schema.nodes.bullet_list||node.type===schema.nodes.ordered_list)return {node,pos:$from.before(depth)};}return null;};
  const commitStructure=tr=>{
    if(!pasteFits(tr))return false;
    view.dispatch(closeHistory(tr).scrollIntoView());
    return true;
  };
  const uniqueLabel=(prefix,used)=>{
    let i=1;while(used.has(prefix+i))i++;
    return prefix+i;
  };
  const addWritingContinuation=(tr,block)=>{
    if(tr.doc.lastChild!==block)return;
    const end=tr.doc.content.size;
    tr.insert(end,schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc,end+1));
  };
  function editStructure(kind,pos,anchor){
    if(!editable)return false;
    const original=view.state.doc;
    const selection=view.state.selection;
    if(kind==='toc'){
      const block=schema.nodes.writing_block.create({kind});
      const tr=view.state.tr.replaceSelectionWith(block);
      addWritingContinuation(tr,block);
      const result=commitStructure(tr);view.focus();return result;
    }
    const incoming=pos===undefined?null:original.nodeAt(pos);
    if(kind==='inlineMath'&&!incoming){
      let incompatible=!selection.$from.sameParent(selection.$to)||!selection.$from.parent.inlineContent||selection.$from.parent.type===schema.nodes.code_block;
      original.nodesBetween(selection.from,selection.to,node=>{if(node.isAtom&&!node.isText)incompatible=true;});
      if(incompatible){options.onMessage?.('请在同一段文字中插入行内公式');return false;}
    }
    const existingLink=kind==='linkref'?api.getLink():null;
    let linkRange=null;
    if(existingLink?.reference){
      const {$from,from,to}=selection;
      let start=$from.start();
      $from.parent.forEach(node=>{
        const end=start+node.nodeSize;
        const link=schema.marks.link.isInSet(node.marks);
        if(link?.attrs.reference===existingLink.reference&&link.attrs.href===existingLink.href){
          if(linkRange&&start===linkRange.to)linkRange.to=end;
          else if(start<=to&&end>=from)linkRange={from:start,to:end};
        }
        start=end;
      });
    }
    const linkText=linkRange?original.textBetween(linkRange.from,linkRange.to):api.selectedText();
    const apply=(body,label)=>{
      if(!editable||view.state.doc!==original)return false;
      const tr=view.state.tr.setSelection(selection);
      if(incoming){
        const updates=[];
        if(kind==='footnote')original.descendants((node,at)=>{
          if(node.type===incoming.type&&node.attrs.label===incoming.attrs.label&&node.attrs.body===incoming.attrs.body)updates.push(at);
        });
        else updates.push(pos);
        for(const at of updates)tr.setNodeMarkup(at,undefined,{...incoming.attrs,body});
      }else if(kind==='inlineMath'){
        tr.replaceSelectionWith(schema.nodes.writing_inline_math.create({body}),false);
      }else if(kind==='footnote'){
        if(!selection.$from.parent.inlineContent||selection.$from.parent.type===schema.nodes.code_block)return false;
        const used=new Set();original.descendants(node=>{if(node.type===schema.nodes.writing_footnote)used.add(node.attrs.label);});
        tr.setSelection(TextSelection.create(original,selection.to));
        tr.replaceSelectionWith(schema.nodes.writing_footnote.create({label:uniqueLabel('',used),body}),false);
      }else if(kind==='linkref'){
        if(!safeLink(body))throw Error('请输入有效的 http、https 或 mailto 链接');
        const used=new Set(),related=[];
        original.descendants((node,at)=>{
          const link=schema.marks.link.isInSet(node.marks);
          if(!link?.attrs.reference)return;
          used.add(link.attrs.reference.toLowerCase());
          if(linkRange&&link.attrs.reference===existingLink.reference&&link.attrs.href===existingLink.href)related.push({node,at,link});
        });
        const reference=linkRange?existingLink.reference:uniqueLabel('ref-',used);
        const mark=schema.marks.link.create({href:body,reference,title:linkRange?existingLink.title:null});
        for(const {node,at,link} of related){tr.removeMark(at,at+node.nodeSize,link);tr.addMark(at,at+node.nodeSize,mark);}
        if(linkRange&&label===linkText)return commitStructure(tr);
        const range=linkRange||selection;
        if(!linkRange&&!selection.empty&&label===linkText){
          tr.removeMark(range.from,range.to,schema.marks.link);tr.addMark(range.from,range.to,mark);
        }else{
          tr.replaceWith(range.from,range.to,schema.text(label||body,[mark]));
          tr.setSelection(TextSelection.near(tr.doc.resolve(range.from+(label||body).length)));
        }
        tr.setStoredMarks([]);
      }else{
        const block=schema.nodes.writing_block.create({kind,body});
        if(kind==='yaml')tr.insert(0,block);else tr.replaceSelectionWith(block);
        addWritingContinuation(tr,block);
      }
      return commitStructure(tr);
    };
    if(kind==='inlineMath'&&document.body.classList.contains('long-writing')){
      const position=view.domAtPos(selection.from),fieldAnchor=anchor||(position.node.nodeType===1?position.node:position.node.parentElement);
      return editWritingField(fieldAnchor,{label:'行内公式',value:incoming?.attrs.body||linkText,multiline:false,maxLength:30000,anchorRect:incoming?undefined:()=>{const a=view.coordsAtPos(selection.from),b=view.coordsAtPos(selection.to);return {left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)};},
        preview:(root,value)=>{validateStructure('inlineMath',value);paintInlineMath(root,value);root.classList.add('writing-inline-preview');},
        apply:body=>{if(!body)throw Error('请输入公式');validateStructure('inlineMath',body);return apply(body);},onClose:()=>view.focus()});
    }
    if(anchor&&incoming&&['math','footnote'].includes(kind)&&document.body.classList.contains('long-writing')){
      return editWritingField(anchor,{label:kind==='inlineMath'?'编辑行内公式':kind==='math'?'编辑公式':'编辑脚注',value:incoming.attrs.body,
        preview:kind==='math'||kind==='inlineMath'?(root,value)=>{validateStructure(kind,value);if(kind==='inlineMath')paintInlineMath(root,value);else paintBlock(root,'math',value);root.classList.add('writing-inline-preview');}:undefined,
        apply:body=>{
        if(!body)throw Error('请输入内容');
        validateStructure(kind,body);
        return apply(body);
      },onClose:()=>view.focus()});
    }
    structureDialog(kind,{body:incoming?.attrs.body||existingLink?.href||(kind==='inlineMath'?linkText:''),text:linkText},apply,()=>view.focus());
    return true;
  }
  const structureViews={
    writing_block(node,_view,getPos){
      const dom=document.createElement('div');dom.contentEditable='false';dom.dataset.writingBlock=node.attrs.kind;
      let current=node;
      const paint=()=>{
        const {kind,body}=current.attrs;
        const headings=kind==='toc'&&ready?api.headings().map(h=>({...h,go:()=>api.goToHeading(h.pos)})):[];
        paintBlock(dom,kind,body,headings,kind!=='toc'&&editable?()=>editStructure(kind,getPos(),dom):null);
      };
      const refresh=()=>{if(current.attrs.kind==='toc')paint();};
      element.addEventListener('writing-document-change',refresh);paint();
      return {dom,update(next){if(next.type!==current.type||next.attrs.kind!==current.attrs.kind)return false;const changed=next.attrs.body!==current.attrs.body;current=next;if(changed)paint();return true;},
        stopEvent:event=>!!event.target.closest('button,summary,details'),ignoreMutation:()=>true,destroy:()=>element.removeEventListener('writing-document-change',refresh)};
    },
    writing_inline_math(node,_view,getPos){
      const dom=document.createElement('span');dom.contentEditable='false';dom.dataset.writingInlineMath='true';dom.tabIndex=0;dom.setAttribute('role','button');
      const update=next=>{if(next.type!==node.type)return false;paintInlineMath(dom,next.attrs.body);dom.setAttribute('aria-label','编辑行内公式 '+next.attrs.body);return true;};
      const open=()=>{if(editable)editStructure('inlineMath',getPos(),dom);};
      dom.onclick=open;dom.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}};
      update(node);return {dom,update,stopEvent:event=>event.type==='click'||event.type==='keydown'&&['Enter',' '].includes(event.key),ignoreMutation:()=>true};
    },
    writing_footnote(node,_view,getPos){
      const dom=document.createElement('button');dom.type='button';dom.contentEditable='false';dom.className='writing-footnote';
      dom.onclick=()=>{if(editable)editStructure('footnote',getPos(),dom);};
      const update=next=>{
        if(next.type!==node.type)return false;
        dom.dataset.writingFootnote=next.attrs.label;dom.textContent='['+next.attrs.label+']';
        dom.title=next.attrs.body;dom.setAttribute('aria-label','脚注 '+next.attrs.label+'：'+next.attrs.body);
        return true;
      };
      update(node);return {dom,update,stopEvent:event=>event.type==='click',ignoreMutation:()=>true};
    }
  };
  const enterCommand=chainCommands(splitListItem(schema.nodes.task_item,{checked:false}),splitListItem(schema.nodes.list_item),baseKeymap.Enter);
  const tableInput=new InputRule(/^\|(.+)\|\s$/,(state,match)=>{const cells=match[1].split('|').map(cell=>cell.trim());if(cells.length<2)return null;const {$from}=state.selection;if($from.depth!==1||$from.parent.type!==schema.nodes.paragraph)return null;const cellType=schema.nodes.table_cell,headerType=schema.nodes.table_header,rowType=schema.nodes.table_row;const paragraph=()=>schema.nodes.paragraph.create();const header=rowType.create(null,Array.from(cells,text=>headerType.create(null,paragraph().type.create(null,text?schema.text(text):null)))),row=rowType.create(null,Array.from(cells,()=>cellType.create(null,paragraph()))),pos=$from.before(),tr=state.tr.replaceWith(pos,$from.after(),schema.nodes.table.create(null,[header,row]));return tr.setSelection(TextSelection.near(tr.doc.resolve(pos+4)));});
  const ruleInput=new InputRule(/^(?:---|\*\*\*|___)\s$/,(state)=>{const {$from}=state.selection;if($from.depth!==1||$from.parent.type!==schema.nodes.paragraph)return null;const pos=$from.before(),tr=state.tr.replaceWith(pos,$from.after(),Fragment.fromArray([schema.nodes.horizontal_rule.create(),schema.nodes.paragraph.create()]));return tr.setSelection(TextSelection.near(tr.doc.resolve(pos+2)));});
  const indentCode=direction=>(state,dispatch)=>{const {$from,$to,empty}=state.selection;if($from.parent.type!==schema.nodes.code_block||!$from.sameParent($to))return false;const tr=state.tr,text=$from.parent.textContent,base=$from.start(),start=text.lastIndexOf('\n',Math.max(0,$from.parentOffset-1))+1;
    if(empty&&direction>0)tr.insertText('  ');else{const starts=[start];for(let pos=start;pos<$to.parentOffset;pos++)if(text[pos]==='\n'&&pos+1<$to.parentOffset)starts.push(pos+1);for(const pos of starts.reverse()){if(direction>0)tr.insertText('  ',base+pos);else{const match=/^(?: {1,2}|\t)/.exec(text.slice(pos));if(match)tr.delete(base+pos,base+pos+match[0].length);}}}if(dispatch)dispatch(tr);return true;
  };
  const clearBoldAndUnderlineOnEnter=(state,dispatch,view)=>enterCommand(state,transaction=>{
    if(!dispatch)return;
    const marks=(transaction.storedMarks||state.storedMarks||state.selection.$from.marks()).filter(mark=>mark.type!==schema.marks.strong&&mark.type!==schema.marks.underline);
    dispatch(transaction.setStoredMarks(marks));
  },view);
  // Remove text on one side of the caret while stepping over inline images.
  // Images are only removed when they are explicitly selected (NodeSelection).
  const deleteTextAroundImages=direction=>(state,dispatch)=>{
    const {selection}=state;if(!selection.empty||!(selection instanceof TextSelection))return false;
    const {$from}=selection,parent=$from.parent;if(!parent.isTextblock)return false;
    const adjacent=direction<0?$from.nodeBefore:$from.nodeAfter;
    if(adjacent?.type!==schema.nodes.memo_image)return false;
    const {tr}=state;
    const start=$from.start(),index=$from.index(),child=parent.child(index);
    let target=null;
    if(direction<0){
      for(let i=index-1;i>=0;i--){const node=parent.child(i);if(!node.isText||!node.text.length)continue;let offset=start;for(let j=0;j<i;j++)offset+=parent.child(j).nodeSize;target={from:offset+node.text.length-1,to:offset+node.text.length};break;}
    }else{
      for(let i=index;i<parent.childCount;i++){const node=parent.child(i);if(node.isText&&node.text.length){let offset=start;for(let j=0;j<i;j++)offset+=parent.child(j).nodeSize;target={from:offset,to:offset+1};break;}}
    }
    if(!target)return false;
    if(dispatch){tr.delete(target.from,target.to);tr.setSelection(TextSelection.create(tr.doc,target.from));dispatch(tr.scrollIntoView());}
    return true;
  };
  const deleteEmptyLineNearImage=direction=>(state,dispatch)=>{
    const {selection}=state;if(!selection.empty||!(selection instanceof TextSelection))return false;
    const {$from}=selection,parent=$from.parent;
    if(!parent.isTextblock||parent.content.size||$from.depth<1)return false;
    const container=$from.node(-1),index=$from.index(-1),neighborIndex=direction<0?index-1:index+1;
    if(neighborIndex<0||neighborIndex>=container.childCount)return false;
    const neighbor=container.child(neighborIndex);let hasImage=false;
    neighbor.descendants(node=>{if(node.type===schema.nodes.memo_image)hasImage=true;});
    if(!hasImage)return false;
    if(dispatch){const before=$from.before(),tr=state.tr.delete(before,$from.after());tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(before,tr.doc.content.size)),direction));dispatch(tr.scrollIntoView());}
    return true;
  };
  // With no deletable text beside an inline image, let the selection land on the
  // image first. The next press deletes it, so the image stays reachable.
  const selectImageWhenNothingDeletable=direction=>(state,dispatch)=>{
    const {selection}=state;if(!selection.empty||!(selection instanceof TextSelection))return false;
    const {$from}=selection,parent=$from.parent,adjacent=direction<0?$from.nodeBefore:$from.nodeAfter;
    if(adjacent?.type!==schema.nodes.memo_image)return false;
    if(dispatch)dispatch(state.tr.setSelection(NodeSelection.create(state.doc,parent.content.size?$from.pos:direction<0?$from.pos-adjacent.nodeSize:$from.pos)).scrollIntoView());
    return true;
  };
  const pasteFits=tr=>{
    const limits=window.MemoCore.NOTE_LIMITS;
    if(textOf(tr.doc).length>limits.text){options.onMessage?.('笔记文字请不超过 '+limits.text+' 字；本次粘贴未插入，原内容已保留');return false;}
    const holder=document.createElement('div');holder.append(DOMSerializer.fromSchema(schema).serializeFragment(tr.doc.content));
    if(holder.innerHTML.length>limits.html){options.onMessage?.('笔记格式内容过长；本次粘贴未插入，原内容已保留');return false;}
    return true;
  };
  const dispatchPaste=tr=>{if(pasteFits(tr))view.dispatch(tr.setMeta('paste',true).setMeta('uiEvent','paste'));};
  let mixedPastePending=false;
  async function pasteMixedImages(html,text,files){
    if(mixedPastePending){options.onMessage?.('正在读取上一次粘贴的图片，请稍候');return;}
    const owner=local||options,target=owner.imageCollection?.();
    if(!Array.isArray(target)||owner.canPasteImages?.()===false)return;
    const original=view.state,baseIndex=target.length;
    let used=0;const indexes=new Set();
    original.doc.descendants(node=>{if(node.type===schema.nodes.memo_image)indexes.add(node.attrs.index);});
    for(const index of indexes)used+=imageBytes(target[index]);
    mixedPastePending=true;
    try{
      options.onMessage?.('正在读取剪贴板图片…');
      const bridge=window.memoDesktop||window.memoCompose||window.memoNote;
      const result=await prepareClipboardImages({html,text,files,fetchImage:bridge?.fetchClipboardImage,baseIndex,available:32*1024*1024-used,perImage:local?5*1024*1024:8*1024*1024,tables:options.preserveTablesOnPaste===true});
      if(view.isDestroyed||!editable||(local||options)!==owner||owner.imageCollection?.()!==target||target.length!==baseIndex||view.state.doc!==original.doc||owner.canPasteImages?.()===false){options.onMessage?.('编辑内容已变化，本次图文粘贴未插入，请重新粘贴');return;}
      const isolateImages=node=>{
        if(isImageRow(node)&&node.childCount>1&&node.content.content.every(child=>imageWidth(child.attrs.width)))return [node];
        if(node.isTextblock&&node.content.content.some(child=>child.type===schema.nodes.memo_image)){
          const blocks=[],text=[];const flush=()=>{if(text.length)blocks.push(node.copy(Fragment.fromArray(text.splice(0))));};
          node.forEach(child=>{if(child.type===schema.nodes.memo_image){flush();blocks.push(schema.nodes.paragraph.create(null,child));}else text.push(child);});flush();return blocks;
        }
        if(!node.childCount)return [node];const children=[];node.forEach(child=>children.push(...isolateImages(child)));
        const content=Fragment.fromArray(children);return [node.type.validContent(content)?node.copy(content):node];
      };
      // External clipboard HTML is not Fomo's persisted HTML. Its indentation
      // and line separators are HTML formatting, not visible blank paragraphs.
      const holder=document.createElement('div');holder.innerHTML=result.html;
      const incoming=isolateImages(Parser.fromSchema(schema).parse(holder,{preserveWhitespace:!html,ruleFromNode:node=>{
        if(node.nodeName==='BR'&&!node.nextSibling&&node.parentNode&&!/^(A|B|EM|I|SPAN|STRONG|U|CODE|S|MARK)$/i.test(node.parentNode.nodeName))return {ignore:true};
        return null;
      }}))[0];
      if(!incoming.textContent&&!result.sources.length){options.onMessage?.('没有可导入的图片，请复制图片本身后重试');return;}
      const tr=view.state.tr.setSelection(original.selection).replaceSelection(new Slice(incoming.content,0,0));
      const last=tr.doc.lastChild;
      if(last?.type===schema.nodes.paragraph&&last.lastChild?.type===schema.nodes.memo_image&&tr.selection.to>=tr.doc.content.size-2){tr.insert(tr.doc.content.size,schema.nodes.paragraph.create());tr.setSelection(TextSelection.near(tr.doc.resolve(tr.doc.content.size-1),-1));}
      if(!pasteFits(tr))return;
      target.push(...result.sources);
      view.dispatch(closeHistory(tr).setMeta('paste',true).setMeta('uiEvent','paste').scrollIntoView());
      view.dispatch(closeHistory(view.state.tr).setMeta('addToHistory',false));
      options.onMessage?.(result.notionMissing?'Notion 未提供 '+result.notionMissing+' 张原图，已标记待补位置'+(result.failed>result.notionMissing?'；另有 '+(result.failed-result.notionMissing)+' 张图片无法读取':'')+'；请在 Notion 单独复制图片，或导出 Markdown 与附件':result.failed?'已粘贴文字及 '+result.sources.length+' 张图片，'+result.failed+' 张图片无法读取，请复制图片本身重试':'已粘贴 '+result.sources.length+' 张图片');
    }catch(error){options.onMessage?.('图文粘贴失败：'+error.message+'；原内容已保留');}
    finally{mixedPastePending=false;}
  }
  const bindings={
    'Mod-z':undo,'Mod-y':redo,'Mod-Shift-z':redo,
    'Mod-b':toggleMark(schema.marks.strong),'Mod-B':toggleMark(schema.marks.strong),'Mod-u':toggleMark(schema.marks.underline),'Mod-U':toggleMark(schema.marks.underline),'Mod-i':toggleMark(schema.marks.em),'Mod-Shift-h':toggleMark(schema.marks.highlight),
    'Mod-Shift-7':()=>api.command('number'),'Mod-Shift-8':()=>api.command('list'),
    Enter:chainCommands(clearBoldAndUnderlineOnEnter),Tab:chainCommands(goToNextCell(1),indentCode(1),sinkListItem(schema.nodes.task_item),sinkListItem(schema.nodes.list_item)),'Shift-Tab':chainCommands(goToNextCell(-1),indentCode(-1),liftListItem(schema.nodes.task_item),liftListItem(schema.nodes.list_item)),Backspace:chainCommands(deleteEmptyLineNearImage(-1),deleteTextAroundImages(-1),selectImageWhenNothingDeletable(-1)),Delete:chainCommands(deleteEmptyLineNearImage(1),deleteTextAroundImages(1),selectImageWhenNothingDeletable(1)),
  };
  const edits=new WeakMap();
  let linkPress=null;
  const imageLayout=createImageLayout(element,{editable:()=>editable,commit:commitStructure,source:(dom,index)=>{if(local)local.image(dom,index);else dom.src=options.imageSource?.(index)||'';}});
  view=new EditorView({mount:element},{
    state:EditorState.create({schema,plugins:[history(),keymap(bindings),inputRules({rules:[highlightInputRule,new InputRule(/\*\*([^*\s][^*]*)\*\*$/,inlineMark('strong')),new InputRule(/~~([^~]+)~~$/,inlineMark('strike')),new InputRule(/(?<!\*)\*([^*\s][^*\n]*)\*$/,inlineMark('em')),new InputRule(/`([^`\n]+)`$/,inlineMark('code')),ruleInput,textblockTypeInputRule(/^(#{1,6})\s$/,schema.nodes.heading,match=>({level:match[1].length})),wrappingInputRule(/^\s*([-+*])\s$/,schema.nodes.bullet_list),wrappingInputRule(/^(\d+)\.\s$/,schema.nodes.ordered_list,match=>({order:+match[1]})),wrappingInputRule(/^>\s$/,schema.nodes.blockquote),tableInput,textblockTypeInputRule(/^```([a-zA-Z0-9_+-]{0,40})\s$/,schema.nodes.code_block,match=>({language:match[1]}))]}),keymap(baseKeymap),decorations,imageParagraphs,hintPlugin,searchPlugin,tableEditing()]}),
    attributes:{role:'textbox','aria-label':'记录想法','aria-multiline':'true',spellcheck:'false'},
    nodeViews:{...structureViews,memo_image:imageLayout.nodeView,memo_reference:node=>{const dom=document.createElement('span');dom.className='editor-reference-preview';dom.contentEditable='false';dom.setAttribute('role','img');dom.title=node.attrs.label||node.attrs.id;dom.setAttribute('aria-label','引用笔记 '+dom.title);dom.dataset.memoId=node.attrs.id;dom.title+=' · Ctrl+单击预览素材';dom.dataset.excerpt=node.attrs.label.replace(/^\d{4}-\d\d-\d\d /,'');const arrow=document.createElement('span');arrow.className='editor-reference-arrow';arrow.innerHTML=window.memoIcons?.linkedMemo||'↖';const label=document.createElement('span');label.className='editor-reference-label';label.textContent=node.attrs.id;dom.append(arrow,label);return {dom};},task_item:(node,_view,getPos)=>{const dom=document.createElement('li'),button=document.createElement('button'),contentDOM=document.createElement('div');button.type='button';button.className='writing-task-check';button.contentEditable='false';button.setAttribute('aria-label','标记任务完成');button.addEventListener('mousedown',event=>event.preventDefault());button.addEventListener('click',()=>{if(!editable)return;const pos=getPos(),current=view.state.doc.nodeAt(pos);if(current?.type!==schema.nodes.task_item)return;view.dispatch(closeHistory(view.state.tr.setNodeMarkup(pos,undefined,{checked:!current.attrs.checked})));view.dispatch(closeHistory(view.state.tr));});dom.append(button,contentDOM);const update=next=>{if(next.type!==schema.nodes.task_item)return false;dom.dataset.taskItem='true';dom.dataset.checked=String(next.attrs.checked);button.setAttribute('aria-pressed',String(next.attrs.checked));button.setAttribute('aria-label',next.attrs.checked?'标记任务未完成':'标记任务完成');return true;};update(node);return {dom,contentDOM,update};}},
    editable:()=>editable,
    transformPastedHTML:html=>window.MemoMarkup.clean(html,{images:true,tables:options.preserveTablesOnPaste===true}),
    handlePaste:(_view,event,slice)=>{
      const data=event.clipboardData;if(!data)return false;
      const files=[...data.files],text=data.getData('text/plain'),html=data.getData('text/html'),isWord=/microsoft-com:office/i.test(html),asPlain=plainPaste;plainPaste=false;
      const availableImages=files.filter(file=>/^image\//i.test(file.type));
      if(!asPlain&&hasClipboardImages(html,availableImages,text)&&(local||options).imageCollection){void pasteMixedImages(html,text,availableImages);return true;}
      if(slice&&!pasteFits(_view.state.tr.replaceSelection(slice)))return true;
      const insertPlainText=text=>{const holder=document.createElement('div');text.replace(/\r\n?/g,'\n').split('\n').forEach(line=>{const p=document.createElement('p');p.textContent=line;holder.append(p);});dispatchPaste(view.state.tr.replaceSelection(new Slice(Parser.fromSchema(schema).parse(holder,{preserveWhitespace:'full'}).content,0,0)).scrollIntoView());};
      if(asPlain){insertPlainText(text);return true;}
      const reference=/^fomo:\/\/note\/([a-zA-Z0-9-]{1,100})$/.exec(text.trim());
      if(reference){
        const id=reference[1],memo=options.resolveReference?.(id),holder=document.createElement('div');holder.innerHTML=window.MemoMarkup.clean(html||'');
        const link=[...holder.querySelectorAll('a[data-memo-id]')].find(a=>a.dataset.memoId===id&&a.getAttribute('href')===referenceURL(id));
        const label=memo?referenceLabel(memo):link?.textContent?.startsWith('↗ ')?link.textContent.slice(2):'';
        if(label){dispatchPaste(view.state.tr.replaceSelectionWith(schema.nodes.memo_reference.create({id,label})).scrollIntoView());return true;}
        insertPlainText(referenceURL(id));return true;
      }
      if(!isWord&&/(https?:\/\/[^\s]+)/.test(text)&&!/^(?:https?:\/\/|mailto:)\S+$/i.test(text.trim()))return false;
      if(/^(?:https?:\/\/|mailto:)\S+$/i.test(text.trim())){
        dispatchPaste(view.state.tr.replaceSelectionWith(schema.text(text.trim()+' ')).scrollIntoView());return true;
      }
      const imageFiles=isWord?[]:files.filter(file=>/^image\//i.test(file.type));
      if(imageFiles.length){(local||options).onFiles?.(imageFiles);return true;}
      if(isWord&&text){const holder=document.createElement('div'),paragraph=document.createElement('p'),lines=text.replace(/\r\n/g,'\n').split('\n');lines.forEach((line,index)=>{if(index)paragraph.append(document.createElement('br'));paragraph.append(document.createTextNode(line));});holder.append(paragraph);dispatchPaste(view.state.tr.replaceSelection(new Slice(parse(holder.innerHTML).content,0,0)).scrollIntoView());return true;}
      let textLists=0,htmlLists=0;
      if(text)for(const line of text.split(/\r?\n/)){const value=line.trim();if(/^(\*|-|\+)\s+\S+/.test(value)||/^\d+\.\s+\S+/.test(value))textLists++;}
      if(html)htmlLists=(html.match(/<li\b/gi)||[]).length;
      if(textLists||htmlLists){
        if(textLists>htmlLists&&text){dispatchPaste(view.state.tr.replaceSelection(new Slice(parse(plainHTML(text,{highlight:true})).content,0,0)).scrollIntoView());return true;}
        if(htmlLists>textLists)return false;
      }
      if(/==(?!\s+==)[^=]+==(?!\s+==)/.test(text)){dispatchPaste(view.state.tr.replaceSelection(new Slice(parse(plainHTML(text,{highlight:true})).content,0,0)).scrollIntoView());return true;}
      if(text.includes('</p>')){dispatchPaste(view.state.tr.replaceSelection(new Slice(parse(text).content,0,0)).scrollIntoView());return true;}
      return false;
    },
    handleKeyDown:(_view,event)=>{if((event.ctrlKey||event.metaKey)&&event.shiftKey&&event.key.toLowerCase()==='v')plainPaste=true;else plainPaste=false;if(event.isComposing||event.keyCode===229||view.composing)return false;return options.onKeyDown?.(event)===true;},
    handleDOMEvents:{
      mousedown:(_view,event)=>{
        const anchor=event.target.closest?.('a[href]:not([data-memo-id])');
        linkPress=anchor&&event.button===0?{anchor,x:event.clientX,y:event.clientY,dragged:false}:null;
        return false;
      },
      mousemove:(_view,event)=>{
        if(linkPress&&Math.hypot(event.clientX-linkPress.x,event.clientY-linkPress.y)>4)linkPress.dragged=true;
        return false;
      },
      click:(_view,event)=>{
        // A simple click can select an entire link in contenteditable.
        // Detect a drag by movement, not the DOM selection's collapsed flag.
        const press=linkPress;linkPress=null;
        if(!document.body.classList.contains('long-writing')||event.button!==0)return false;
        const anchor=event.target.closest?.('a[href]:not([data-memo-id])');
        const href=anchor&&safeLink(anchor.getAttribute('href'));
        if(!href)return false;
        if(event.altKey||event.shiftKey||event.detail>1||press&&(press.anchor!==anchor||press.dragged||Math.hypot(event.clientX-press.x,event.clientY-press.y)>4))return false;
        event.preventDefault();
        window.open(href,'_blank','noopener,noreferrer');
        return true;
      },
      copy:(_view,event)=>{
        if(_view.state.selection.empty||!event.clipboardData)return false;
        const holder=document.createElement('div');
        holder.append(DOMSerializer.fromSchema(schema).serializeFragment(_view.state.selection.content().content));
        for(const image of holder.querySelectorAll('img[data-image-index]')){
          const index=Number(image.dataset.imageIndex),src=element.querySelector('img[data-image-index="'+index+'"]')?.getAttribute('src')||(local||options).imageCollection?.()?.[index];
          if(/^data:image\/(png|jpeg|webp|gif);base64,/i.test(src||'')){image.src=src;image.removeAttribute('data-image-index');}
          else image.remove();
        }
        const source=holder.innerHTML;
        if(!/<[^>]+>/.test(source)||!source.trim())return false;
        event.clipboardData.setData('text/html',copyHTML(source));
        event.clipboardData.setData('text/plain',copyPlainText(source));
        event.preventDefault();
        return true;
      },
      compositionend:()=>{setTimeout(()=>{if(!view.isDestroyed)options.onSelection?.();},0);return false;}
    },
    dispatchTransaction:transaction=>{const result=view.state.applyTransaction(transaction);view.updateState(result.state);
      if(result.transactions.some(tr=>tr.docChanged))edits.set(result.state.doc,{at:Date.now(),head:result.state.selection.head});
      if(transaction.selectionSet)element.dispatchEvent(new Event('writing-selection-change'));syncEmpty();if(result.transactions.some(tr=>tr.docChanged))element.dispatchEvent(new CustomEvent('writing-document-change'));if(result.transactions.some(tr=>tr.docChanged)||transaction.getMeta(searchPlugin)!==undefined)element.dispatchEvent(new CustomEvent('writing-search-change'));if(!ready||transaction.getMeta(hintPlugin)!==undefined||transaction.getMeta(searchPlugin)!==undefined&&!transaction.docChanged)return;if(result.transactions.some(tr=>tr.docChanged))(local||options).onChange?.();else (local||options).onSelection?.();}
  });
  ready=true;element.classList.add('structured-editor');element.setAttribute('data-structured-editor','true');syncEmpty();
  function runHeading(level){
    const {state}=view,selection=state.selection,blocks=[];
    if(selection.empty){const $pos=selection.$from;if($pos.parent.isTextblock)blocks.push({node:$pos.parent,pos:$pos.before()});}
    else state.doc.nodesBetween(selection.from,selection.to,(node,pos)=>{if(node.isTextblock){blocks.push({node,pos});return false;}});
    const mixed=blocks.filter(({node})=>{let image=false,other=false;node.forEach(child=>{if(child.type===schema.nodes.memo_image)image=true;else other=true;});return image&&other;});
    const tr=state.tr,splitPositions=[];
    for(const {node,pos} of mixed)node.forEach((child,offset)=>{if(child.type!==schema.nodes.memo_image)return;if(offset>0)splitPositions.push(pos+1+offset);if(offset+child.nodeSize<node.content.size)splitPositions.push(pos+1+offset+child.nodeSize);});
    for(const pos of [...new Set(splitPositions)].sort((a,b)=>b-a))tr.split(pos);
    for(const {node,pos} of mixed){const start=tr.mapping.map(pos,1),end=tr.mapping.map(pos+node.nodeSize,-1);tr.setBlockType(start,end,schema.nodes.paragraph);}
    const targets=[],current=tr.selection;
    if(current.empty){if(current.$from.parent.isTextblock)targets.push({node:current.$from.parent,pos:current.$from.before()});}
    else tr.doc.nodesBetween(current.from,current.to,(node,pos)=>{if(node.isTextblock){if(node.textContent.trim())targets.push({node,pos});return false;}});
    for(const {node,pos} of targets){if(node.childCount&&node.firstChild.type===schema.nodes.memo_image&&!node.textContent.trim())continue;tr.setBlockType(pos,pos+node.nodeSize,schema.nodes.heading,{level});}
    if(!tr.docChanged)return false;view.focus();view.dispatch(tr.scrollIntoView());return true;
  }
  let textDoc,plainText,displayText;
  function documentText(display=false){
    if(textDoc!==view.state.doc){textDoc=view.state.doc;plainText=undefined;displayText=undefined;}
    return display?(displayText??=textOf(textDoc,true)):(plainText??=textOf(textDoc));
  }
  const api={
    focusCodeBlock(dom){if(!view.dom.contains(dom)||dom.tagName!=='PRE')return false;const {$from}=view.state.selection;if($from.parent.type===schema.nodes.code_block&&view.nodeDOM($from.before())===dom){view.focus();return true;}const pos=view.posAtDOM(dom,0);view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));view.focus();return true;},
    codeBlock(){const node=view.state.selection.$from.parent;return node.type===schema.nodes.code_block?{text:node.textContent,language:node.attrs.language}:null;},
    setCodeLanguage(language){const {$from}=view.state.selection;if(!editable||$from.parent.type!==schema.nodes.code_block||typeof language!=='string'||!/^[a-zA-Z0-9_+-]{0,40}$/.test(language))return false;view.dispatch(view.state.tr.setNodeMarkup($from.before(),undefined,{language}));view.focus();return true;},
    supportsTables(){return true;},
    taskList(){
      if(!editable)return false;
      const {$from}=view.state.selection;
      for(let depth=$from.depth;depth>0;depth--){
        const current=$from.node(depth),pos=$from.before(depth);
        if(current.type===schema.nodes.task_list){
          const items=[];current.forEach(item=>items.push(schema.nodes.list_item.create(null,item.content)));
          view.dispatch(view.state.tr.replaceWith(pos,pos+current.nodeSize,schema.nodes.bullet_list.create(null,items)));
          view.focus();return true;
        }
        if(current.type===schema.nodes.bullet_list){
          const items=[];current.forEach(item=>items.push(schema.nodes.task_item.create({checked:false},item.content)));
          view.dispatch(view.state.tr.replaceWith(pos,pos+current.nodeSize,schema.nodes.task_list.create(null,items)));
          view.focus();return true;
        }
      }
      return run(wrapInList(schema.nodes.task_list));
    },
    inTable(){const {$from}=view.state.selection;for(let depth=$from.depth;depth>0;depth--)if($from.node(depth).type===schema.nodes.table)return true;return false;},
    insertTable(rows=3,columns=3){
      if(!editable||!Number.isInteger(rows)||!Number.isInteger(columns)||rows<1||rows>100||columns<1||columns>20)return false;
      if(this.inTable()){options.onMessage?.('请先移到表格外，再插入新表格');return false;}
      const header=schema.nodes.table_header,cell=schema.nodes.table_cell,row=schema.nodes.table_row;
      const content=Array.from({length:rows},(_,r)=>row.create(null,
        Array.from({length:columns},()=> (r?cell:header).create(null,schema.nodes.paragraph.create()))));
      const table=schema.nodes.table.create(null,content),at=view.state.selection.from;
      const tr=view.state.tr.replaceSelectionWith(table);
      let inserted=null;
      tr.doc.descendants((node,pos)=>{
        if(node===table)inserted=pos;
        return node!==table;
      });
      if(inserted===null)return false;
      const after=inserted+table.nodeSize;
      if(after===tr.doc.content.size)tr.insert(after,schema.nodes.paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc,inserted+4));
      if(!pasteFits(tr))return false;
      view.dispatch(closeHistory(tr).scrollIntoView());view.focus();return true;
    },
    tableCell(){
      const node=view.domAtPos(view.state.selection.head).node;
      return (node.nodeType===1?node:node.parentElement)?.closest("td,th");
    },
    tableCommand(name){const command={rowBefore:addRowBefore,rowAfter:addRowAfter,deleteRow,columnBefore:addColumnBefore,columnAfter:addColumnAfter,deleteColumn,deleteTable,headerRow:toggleHeaderRow}[name];if(!command)return false;return run(command);},
    headings(){const headings=[];view.state.doc.descendants((node,pos)=>{if(node.type===schema.nodes.heading)headings.push({level:node.attrs.level,text:node.textContent,pos});});return headings;},
    goToHeading(pos){
      if(!Number.isInteger(pos)||view.state.doc.nodeAt(pos)?.type!==schema.nodes.heading)return false;
      const scroll=element.closest('.note-window-content')||element;
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,pos+1)).setMeta('addToHistory',false));
      view.focus();
      const heading=view.nodeDOM(pos);
      if(heading)scroll.scrollTop+=heading.getBoundingClientRect().top-scroll.getBoundingClientRect().top-24;
      return true;
    },
    visibleHeading(headings){
      const scroll=element.closest('.note-window-content')||element;
      const bounds=scroll.getBoundingClientRect(),guide=bounds.top+28;
      let active=-1,left=0,right=headings.length-1;
      while(left<=right){
        const middle=(left+right)>>1,node=view.nodeDOM(headings[middle].pos);
        if(!node){right=middle-1;continue;}
        if(node.getBoundingClientRect().top<=guide){active=middle;left=middle+1;}else right=middle-1;
      }
      if(active<0&&headings.length&&view.nodeDOM(headings[0].pos)?.getBoundingClientRect().top<bounds.bottom)active=0;
      if(scroll.scrollTop>0&&scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<=2)return headings.length-1;
      return active;
    },
    applyWritingRevision(value,range,mode,sources=[]){
      if(!editable||typeof value!=='string'||!value.trim()||value.length>30000)return false;
      this.restoreSelection(range);
      const hasMarkdown=/(?:^|\n)\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s|~~~|```|\|.+\|)|\*\*[^*]+\*\*|`[^`]+`/.test(value);
      if(mode==='insert'&&!hasMarkdown)return this.pasteText(value,range);
      if(mode==='insert-rich'||mode==='replace-rich'||(mode==='replace'||mode==='insert')&&hasMarkdown){const holder=document.createElement('div');holder.innerHTML=WritingMarkdown.renderAI(value);if(sources.length){const walker=document.createTreeWalker(holder,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);for(const node of nodes){if(node.parentElement.closest('a,pre,code'))continue;const text=node.nodeValue,re=/\[(\d{1,2})\]/g,frag=document.createDocumentFragment();let match,last=0,found=false;while((match=re.exec(text))){const source=sources[Number(match[1])-1];if(!source||! /^[a-zA-Z0-9-]{1,100}$/.test(source.id))continue;found=true;frag.append(document.createTextNode(text.slice(last,match.index)));const link=document.createElement('a');link.href='fomo://note/'+source.id;link.dataset.memoId=source.id;link.textContent=match[0];frag.append(link);last=match.index+match[0].length;}if(found){frag.append(document.createTextNode(text.slice(last)));node.replaceWith(frag);}}}const tr=insertHTMLTransaction(holder.innerHTML);if(!pasteFits(tr))return false;view.dispatch(closeHistory(tr).scrollIntoView());view.focus();return true;}
      const {state}=view,selection=state.selection,tr=state.tr,revisionMarks=mode==='replace'?uniformRevisionMarks(state.doc,selection.from,selection.to):[];if(revisionMarks===null)return false;
      const lines=value.replace(/\r\n?/g,'\n').split('\n');
      if(lines.length===1){tr.replaceWith(selection.from,selection.to,schema.text(lines[0],revisionMarks));tr.setSelection(TextSelection.create(tr.doc,selection.from+lines[0].length));}
      else{
        const blocks=lines.map(line=>schema.nodes.paragraph.create(null,line?schema.text(line,revisionMarks):null));
        tr.replaceSelection(new Slice(Fragment.fromArray(blocks),1,1));
      }
      const ok=commitStructure(tr);if(ok)view.focus();return ok;
    },
    selectedHTML(){const holder=document.createElement('div');holder.append(DOMSerializer.fromSchema(schema).serializeFragment(view.state.selection.content().content));return holder.innerHTML;},
    pasteText(text,selection){if(!editable||typeof text!=='string')return false;if(selection)this.restoreSelection(selection);const holder=document.createElement('div');for(const line of text.replace(/\r\n?/g,'\n').split('\n')){const paragraph=document.createElement('p');paragraph.textContent=line;holder.append(paragraph);}const tr=view.state.tr.replaceSelection(new Slice(parse(holder.innerHTML).content,0,0));if(!pasteFits(tr))return false;view.dispatch(closeHistory(tr).scrollIntoView());view.focus();return true;},
    selectedText(){const {from,to}=view.state.selection;return view.state.doc.textBetween(from,to,'\n',node=>node.type.name==='writing_inline_math'?node.attrs.body:'\ufffc');},
    searchState(){const found=searchPlugin.getState(view.state);return {query:found.query,caseSensitive:found.caseSensitive,count:found.matches.length,active:found.active,truncated:found.truncated};},
    setSearch(query,caseSensitive=false){view.dispatch(view.state.tr.setMeta(searchPlugin,{query:String(query).slice(0,2000),caseSensitive,active:0}).setMeta('addToHistory',false));return this.searchState();},
    nextSearch(direction=1){const found=searchPlugin.getState(view.state);if(!found.matches.length)return false;const active=(found.active+direction+found.matches.length)%found.matches.length,match=found.matches[active];view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,match.from,match.to)).setMeta(searchPlugin,{active}).setMeta('addToHistory',false).scrollIntoView());return true;},
    replaceSearch(replacement,all=false){if(!editable||typeof replacement!=='string')return false;const found=searchPlugin.getState(view.state);if(!found.matches.length)return 0;if(all&&found.truncated){options.onMessage?.('匹配过多，请缩小查找范围后再全部替换');return false;}const matches=all?found.matches:[found.matches[found.active]],tr=view.state.tr;for(const match of [...matches].reverse())tr.insertText(replacement,match.from,match.to);if(!pasteFits(tr))return false;view.dispatch(closeHistory(tr).scrollIntoView());view.dispatch(closeHistory(view.state.tr).setMeta('addToHistory',false));return matches.length;},
    getLink(){const {from,to,$from,empty}=view.state.selection;let result=null;const mark=schema.marks.link.isInSet($from.marks())||schema.marks.link.isInSet($from.nodeAfter?.marks||[]);if(empty)return mark?.attrs||null;view.state.doc.nodesBetween(from,to,node=>{const found=schema.marks.link.isInSet(node.marks);if(found&&!result)result=found.attrs;});return result;},
    setLink(href){if(!editable||href!==''&&!safeLink(href))return false;const {selection}=view.state;let {from,to}=selection;const tr=view.state.tr;
      if(selection.empty){const $pos=selection.$from,mark=schema.marks.link.isInSet($pos.marks())||schema.marks.link.isInSet($pos.nodeAfter?.marks||[]);if(mark){let offset=$pos.start();$pos.parent.forEach(node=>{const end=offset+node.nodeSize;if(mark.isInSet(node.marks)&&offset<=to&&end>=from){from=Math.min(from,offset);to=Math.max(to,end);}offset=end;});}else if(href){tr.insertText(href,from);to=from+href.length;}}
      tr.removeMark(from,to,schema.marks.link);if(href)tr.addMark(from,to,schema.marks.link.create({href}));tr.setStoredMarks([]);view.dispatch(closeHistory(tr).scrollIntoView());view.focus();return true;
    },
    getTitle(){let title=null;view.state.doc.descendants(node=>{if(title===null&&node.type===schema.nodes.heading&&node.attrs.level===1)title=node.textContent;});return title||'';},
    renameTitle(value){
      if(!editable||!value.trim()||value.length>200)return false;
      let heading=null;view.state.doc.descendants((node,pos)=>{if(!heading&&node.type===schema.nodes.heading&&node.attrs.level===1)heading={node,pos};});
      const tr=view.state.tr;
      if(heading){
        let atomic=false;heading.node.descendants(node=>{if(node.isAtom&&!node.isText)atomic=true;});
        if(atomic)return false;
        tr.replaceWith(heading.pos+1,heading.pos+heading.node.nodeSize-1,schema.text(value.trim()));
      }else tr.insert(0,schema.nodes.heading.create({level:1},schema.text(value.trim())));
      return commitStructure(tr);
    },
    restoreEdit(edit){if(Number.isFinite(edit?.at))edits.set(view.state.doc,edit);},
    editContext(){
      const doc=view.state.doc,edit=edits.get(doc);
      if(!edit||edit.snippet!==undefined)return edit;
      const head=edit.head;
      if(!Number.isInteger(head)||head<0||head>doc.content.size)return;
      const pos=doc.resolve(head);
      let chapter='';
      for(let i=pos.index(0);i>=0;i--){
        const block=doc.maybeChild(i);
        if(block?.type===schema.nodes.heading){chapter=block.textContent.slice(0,56);break;}
      }
      const start=pos.parent.isTextblock?pos.start():0;
      const end=pos.parent.isTextblock?pos.end():doc.content.size;
      const snippet=doc.textBetween(Math.max(start,head-26),Math.min(end,head+42),' ').trim();
      const context={at:edit.at,chapter,snippet};
      edits.set(doc,context);return context;
    },
    getText:()=>documentText(),
    getDisplayText:()=>documentText(true),
    getHTML:()=>{const holder=document.createElement('div');holder.append(DOMSerializer.fromSchema(schema).serializeFragment(view.state.doc.content));return holder.innerHTML;},
    getImageIndexes(){const indexes=[];view.state.doc.descendants(node=>{if(node.type.name==='memo_image')indexes.push(node.attrs.index);});return indexes;},
    insertImage(index){if(!editable||!Number.isInteger(index)||index<0)return;view.focus();const node=schema.nodes.memo_image.create({index}),paragraph=schema.nodes.paragraph,tr=view.state.tr;const {$from}=tr.selection;if($from.parent.type===paragraph){const pos=$from.before(),block=paragraph.create(null,node);if($from.parent.content.size===0)tr.replaceWith(pos,pos+$from.parent.nodeSize,block);else{tr.replaceSelection(new Slice(Fragment.from(block),0,0));}}else tr.replaceSelectionWith(node);view.dispatch(tr.scrollIntoView());this.ensureCaretParagraph();},
    ensureCaretParagraph(){const doc=view.state.doc,last=doc.lastChild;if(!last||last.type!==schema.nodes.paragraph||last.content.size===0||last.lastChild?.type!==schema.nodes.memo_image)return;const tr=view.state.tr.insert(doc.content.size,schema.nodes.paragraph.create());tr.setSelection(TextSelection.near(tr.doc.resolve(tr.doc.content.size-1),-1));view.dispatch(tr.scrollIntoView());},
    insertSoftBreak(){if(!editable)return;view.focus();view.dispatch(view.state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());},
    insertParagraph(where='after'){if(!editable)return false;const paragraph=schema.nodes.paragraph;const pos=view.state.selection.from;const $pos=view.state.doc.resolve(pos);let at=null,tr=view.state.tr;for(let depth=$pos.depth;depth>0;depth--){const node=$pos.node(depth);if(node.inlineContent||node.type===schema.nodes.paragraph){at=where==='before'?$pos.before(depth):$pos.after(depth);break;}}if(at===null)at=where==='before'?0:view.state.doc.content.size;tr=tr.insert(at,paragraph.create());tr.setSelection(TextSelection.near(tr.doc.resolve(at+1)));view.dispatch(tr.scrollIntoView());view.focus();return true;},
    insertStructure(kind){
      let position;
      if(kind==='yaml')view.state.doc.descendants((node,pos)=>{
        if(position===undefined&&node.type===schema.nodes.writing_block&&node.attrs.kind==='yaml')position=pos;
      });
      return editStructure(kind,position);
    },
    setHTML(html,{history:record=false,resolveReferences=false}={}){const doc=resolveReferences?parseDocument(html||'<p></p>',options.resolveReference):parse(html||'<p></p>');if(doc.eq(view.state.doc))return;if(record)view.dispatch(view.state.tr.replaceWith(0,view.state.doc.content.size,doc.content).scrollIntoView());else{const next=EditorState.create({schema,doc,plugins:view.state.plugins});view.updateState(next);syncEmpty();element.dispatchEvent(new CustomEvent('writing-document-change'));(local||options).onChange?.();}},
    // Swap the whole state, including history and selection. Local edits must
    // never enter the draft or undo stack of the suspended Fomo document.
    captureFileState:()=>view.state,
    enterFile(html,callbacks,suspendedState){
      const state=suspendedState||EditorState.create({schema,doc:parse(html||'<p></p>'),plugins:view.state.plugins});
      const previous={state:view.state,editable};
      local=callbacks;
      // Image indexes are scoped to the file, so never reuse the previous node views.
      view.update({ ...view.props,state,nodeViews:{...view.props.nodeViews,memo_image:renderImage.bind(null)} });this.setEditable(true);syncEmpty();
      element.dispatchEvent(new Event('writing-document-change'));
      return previous;
    },
    leaveFile(previous){
      local=null;view.update({...view.props,state:previous.state,nodeViews:{...view.props.nodeViews,memo_image:renderImage}});this.setEditable(previous.editable);syncEmpty();
      element.dispatchEvent(new Event('writing-document-change'));
    },
    canUndo:()=>undoDepth(view.state)>0,
    canRedo:()=>redoDepth(view.state)>0,
    clearDocument(){
      if(!editable||!view.state.doc.content.size)return false;
      const tr=view.state.tr.replaceWith(0,view.state.doc.content.size,schema.nodes.paragraph.create());
      view.dispatch(closeHistory(tr));
      view.dispatch(closeHistory(view.state.tr).setMeta('addToHistory',false));
      view.focus();
      return true;
    },
    setText(text,settings){this.setHTML(plainHTML(text),settings);},
    canInsertHTML(html){return pasteFits(insertHTMLTransaction(html));},
    insertHTML(html){if(!editable)return false;view.dispatch(closeHistory(insertHTMLTransaction(html)).scrollIntoView());view.focus();return true;},
    insertText(text,range){if(!editable)return;view.focus();const tr=view.state.tr;if(range)tr.insertText(text,range.from,range.to);else tr.insertText(text);view.dispatch(tr.scrollIntoView());},
    selectReviewAnchor(dom){
      if(!editable||!dom||!view.dom.contains(dom))return false;
      try{
        let from=view.posAtDOM(dom,0),to=view.posAtDOM(dom,dom.childNodes.length);
        const comment=dom.dataset.writingComment,reaction=dom.dataset.writingReactionId;
        if(comment||reaction){
          const type=schema.marks[comment?'writing_comment':'writing_reaction'],id=comment||reaction;
          const ranges=[];
          view.state.doc.descendants((node,pos)=>{if(node.isText&&type.isInSet(node.marks)?.attrs.id===id&&(!reaction||reactionValues(type.isInSet(node.marks).attrs.value,type.isInSet(node.marks).attrs.values).join(',')===reactionValues(dom.dataset.writingReaction,dom.dataset.writingReactionValues).join(','))){const previous=ranges[ranges.length-1];if(previous&&previous.to===pos)previous.to=pos+node.nodeSize;else ranges.push({from:pos,to:pos+node.nodeSize});}});
          const current=ranges.find(range=>range.from<=from&&range.to>=to);if(current){from=current.from;to=current.to;}
        }
        if(to<=from)return false;this.restoreSelection({anchor:from,head:to});view.focus();return true;
      }catch{return false;}
    },
    blockKind(){
      const {$from}=view.state.selection;
      for(let depth=$from.depth;depth>0;depth--){
        const type=$from.node(depth).type;
        if(type===schema.nodes.task_list)return 'taskList';
        if(type===schema.nodes.bullet_list)return 'list';
        if(type===schema.nodes.ordered_list)return 'number';
        if(type===schema.nodes.blockquote)return 'quote';
      }
      const parent=$from.parent;
      return parent.type===schema.nodes.heading?'heading'+parent.attrs.level:parent.type===schema.nodes.code_block?'codeblock':'paragraph';
    },
    turnInto(name){
      const current=this.blockKind();if(current===name)return true;
      if(name==='paragraph'){
        if(current==='list'||current==='number')return run(liftListItem(schema.nodes.list_item));
        if(current==='taskList')return run(liftListItem(schema.nodes.task_item));
        if(current==='quote')return run(lift);
      }
      return this.command(name);
    },
    getWritingReactions(){
      const {state}=view,{from,to,empty,$from}=state.selection,type=schema.marks.writing_reaction;
      const values=mark=>mark?reactionValues(mark.attrs.value,mark.attrs.values):[];
      if(empty)return values(type.isInSet($from.marks())||type.isInSet($from.nodeAfter?.marks||[])||type.isInSet($from.nodeBefore?.marks||[]));
      let common=null;state.doc.nodesBetween(from,to,node=>{if(node.isText){const next=values(type.isInSet(node.marks));common=common===null?next:common.filter(value=>next.includes(value));}});return common||[];
    },
    getWritingReaction(){return this.getWritingReactions()[0]||null;},
    setWritingReaction(value,anchorDOM=null){
      if(!editable||value!=='none'&&!validReaction(value))return false;
      const {state}=view,type=schema.marks.writing_reaction,commentType=schema.marks.writing_comment,{selection}=state;
      const values=mark=>mark?reactionValues(mark.attrs.value,mark.attrs.values):[];
      const pieces=[];let from=selection.from,to=selection.to;
      const add=(node,pos,a,b)=>{if(node.isText&&a<b)pieces.push({from:a,to:b,mark:type.isInSet(node.marks)||null});};
      if(anchorDOM&&view.dom.contains(anchorDOM)){
        const reactionId=anchorDOM.dataset.writingReactionId,commentId=anchorDOM.dataset.writingComment;
        if(reactionId||commentId){
          state.doc.descendants((node,pos)=>{
            if(!node.isText)return;
            const mark=(reactionId?type:commentType).isInSet(node.marks);
            if(mark?.attrs.id===(reactionId||commentId)&&(!reactionId||values(mark).join(',')===reactionValues(anchorDOM.dataset.writingReaction,anchorDOM.dataset.writingReactionValues).join(',')))add(node,pos,pos,pos+node.nodeSize);
          });
        }else{
          from=view.posAtDOM(anchorDOM,0);to=view.posAtDOM(anchorDOM,anchorDOM.childNodes.length);
        }
      }else if(selection.empty){
        const old=type.isInSet(selection.$from.marks())||type.isInSet(selection.$from.nodeAfter?.marks||[])||type.isInSet(selection.$from.nodeBefore?.marks||[]);
        if(!old)return false;
        if(old.attrs.id)state.doc.descendants((node,pos)=>{if(node.isText&&type.isInSet(node.marks)?.eq(old))add(node,pos,pos,pos+node.nodeSize);});
        else{
          let offset=selection.$from.start(),run=null;
          selection.$from.parent.forEach(node=>{const end=offset+node.nodeSize,mark=type.isInSet(node.marks);
            if(node.isText&&mark?.eq(old)){if(run&&run.to===offset)run.to=end;else run={from:offset,to:end};if(run.from<=selection.from&&run.to>=selection.from){from=run.from;to=run.to;}}else run=null;offset=end;});
        }
      }
      if(!pieces.length&&from<to)state.doc.nodesBetween(from,to,(node,pos)=>add(node,pos,Math.max(from,pos),Math.min(to,pos+node.nodeSize)));
      if(!pieces.length)return false;
      const remove=value==='none'||pieces.every(part=>values(part.mark).includes(value)),tr=state.tr,groups=new Map(),covered=new Map(),total=new Map();
      for(const part of pieces)if(part.mark?.attrs.id)covered.set(part.mark.attrs.id,(covered.get(part.mark.attrs.id)||0)+part.to-part.from);
      state.doc.descendants(node=>{const id=node.isText&&type.isInSet(node.marks)?.attrs.id;if(id&&covered.has(id))total.set(id,(total.get(id)||0)+node.nodeSize);});
      for(const part of pieces){
        const current=values(part.mark),next=value==='none'?[]:remove?current.filter(item=>item!==value):current.includes(value)?current:[...current,value].slice(0,8);
        if(current.join(',')===next.join(','))continue;
        const id=part.mark?.attrs.id,key=JSON.stringify([id||null,current,next]);
        if(!groups.has(key))groups.set(key,id&&covered.get(id)===total.get(id)?id:crypto.randomUUID());
        tr.removeMark(part.from,part.to,type);
        if(next.length)tr.addMark(part.from,part.to,type.create({value:next[0],values:next.join(','),id:groups.get(key)}));
      }
      if(!tr.docChanged)return false;
      tr.setStoredMarks(null);const ok=commitStructure(tr);if(ok)view.focus();return ok;
    },
    getWritingComment(){
      const {state}=view,{from,to,empty,$from}=state.selection,type=schema.marks.writing_comment;
      if(empty)return (type.isInSet($from.marks())||type.isInSet($from.nodeAfter?.marks||[])||type.isInSet($from.nodeBefore?.marks||[]))?.attrs||null;
      let found=null,mixed=false;state.doc.nodesBetween(from,to,node=>{if(!node.isText)return;const mark=type.isInSet(node.marks);if(!mark){mixed=true;return;}if(found&&found.id!==mark.attrs.id)mixed=true;else if(!found)found=mark.attrs;});return mixed?null:found;
    },
    openWritingComment(){
      if(!editable)return false;
      const original=view.state.doc,selection=view.state.selection,type=schema.marks.writing_comment,old=this.getWritingComment(),ranges=[];
      if(!old&&selection.empty){options.onMessage?.('请先选中需要批注的文字');return false;}
      if(!old&&original.rangeHasMark(selection.from,selection.to,type)){options.onMessage?.('选区包含已有批注，请在右侧编辑原批注，或另选未批注文段');return false;}
      if(old)original.descendants((node,pos)=>{if(node.isText){const mark=type.isInSet(node.marks);if(mark?.attrs.id===old.id)ranges.push({from:pos,to:pos+node.nodeSize,mark});}});
      else original.nodesBetween(selection.from,selection.to,(node,pos)=>{if(node.isText)ranges.push({from:Math.max(selection.from,pos),to:Math.min(selection.to,pos+node.nodeSize)});});
      if(!ranges.length)return false;
      const commentId=old?.id||crypto.randomUUID(),created=old?.created||new Date().toISOString();
      const apply=body=>{
        if(!editable||view.state.doc!==original)return false;
        const tr=view.state.tr.setSelection(selection);
        for(const range of ranges){if(range.mark)tr.removeMark(range.from,range.to,range.mark);if(body)tr.addMark(range.from,range.to,type.create({id:commentId,body,created}));}
        tr.setStoredMarks(null);return commitStructure(tr);
      };
      const position=view.domAtPos(selection.from),anchor=position.node.nodeType===1?position.node:position.node.parentElement;
      const anchorRect=()=>{const a=view.coordsAtPos(selection.from),b=view.coordsAtPos(selection.to);return {left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)};};
      const detail={id:commentId,body:old?.body||'',created,existing:!!old,anchorRect,apply:body=>{if(!body)throw Error('请输入批注内容');return apply(body);},remove:old?()=>apply(''):undefined,onClose:()=>view.focus()};
      if(document.body.classList.contains('long-writing')&&!element.dispatchEvent(new CustomEvent('writing-review-compose',{bubbles:true,cancelable:true,detail})))return true;
      return editWritingField(anchor,{label:old?'编辑批注':'添加批注',value:detail.body,maxLength:1000,anchorRect,apply:detail.apply,remove:detail.remove,onClose:detail.onClose});
    },
    setWritingColor(kind,value){
      if(!editable||!['text','background'].includes(kind)||!(value==='none'||value==='default'&&kind==='background'||writingColorPattern.test(value)))return false;
      const type=schema.marks[kind==='text'?'writing_color':'highlight'],{state}=view,{from,to,empty}=state.selection,tr=state.tr;
      const mark=value==='none'?null:type.create({color:value==='default'?null:value});
      if(empty){tr.removeStoredMark(type);if(mark)tr.addStoredMark(mark);}
      else{tr.removeMark(from,to,type);if(mark)tr.addMark(from,to,mark);tr.setStoredMarks(null);}
      view.dispatch(closeHistory(tr).scrollIntoView());view.focus();return true;
    },
    getWritingColor(kind){
      const type=schema.marks[kind==='text'?'writing_color':'highlight'],{state}=view,{from,to,empty,$from}=state.selection;
      const color=mark=>mark?(mark.attrs.color||'default'):'none';
      if(empty)return color(type.isInSet(state.storedMarks||$from.marks()));
      const values=new Set();state.doc.nodesBetween(from,to,node=>{if(node.isText)values.add(color(type.isInSet(node.marks)));});
      return values.size===1?[...values][0]:null;
    },
    clearFormatting(){
      if(!editable)return false;
      const {state}=view,{from,to,empty}=state.selection,tr=state.tr;
      tr.setBlockType(from,to,schema.nodes.paragraph);
      if(!empty)for(const type of Object.values(schema.marks))if(type!==schema.marks.writing_comment&&type!==schema.marks.writing_reaction&&type!==schema.marks.writing_source)tr.removeMark(tr.mapping.map(from),tr.mapping.map(to),type);
      tr.setStoredMarks([]);
      view.dispatch(closeHistory(tr).scrollIntoView());view.focus();return true;
    },
    command(name){if(!editable)return false;const mark={bold:'strong',underline:'underline',highlight:'highlight',italic:'em',strike:'strike',inlineCode:'code'}[name];if(mark)return run(toggleMark(schema.marks[mark]));const heading=/^heading([1-6])$/.exec(name);if(heading)return runHeading(Number(heading[1]));if(name==='quote'){const quote=schema.nodes.blockquote;const {$from}=view.state.selection;let active=false;for(let depth=$from.depth;depth>0;depth--){if($from.node(depth).type===quote){active=true;break;}}return run(active?lift:wrapIn(quote));}if(name==='list'||name==='number'){view.focus();const type=schema.nodes[name==='list'?'bullet_list':'ordered_list'],active=listAncestor();if(active?.node.type===type)return run(liftListItem(schema.nodes.list_item));if(active){view.dispatch(view.state.tr.setNodeMarkup(active.pos,type).scrollIntoView());return true;}return run(wrapInList(type));}if(name==='table')return api.insertTable(3,3);if(name==='taskList')return api.taskList();if(name?.startsWith('table'))return api.tableCommand(name.slice(5));if(name==='codeblock'){const {$from,from,to}=view.state.selection;let atom=false;view.state.doc.nodesBetween(from,to,node=>{if(['memo_image','memo_reference'].includes(node.type.name))atom=true;});if(atom){options.onMessage?.('请选择不含图片或笔记引用的文字段落');return false;}return run(setBlockType($from.parent.type===schema.nodes.code_block?schema.nodes.paragraph:schema.nodes.code_block));}if(name==='rule')return api.insertHTML('<hr><p></p>');if(name==='undo')return run(undo);if(name==='redo')return run(redo);if(name==='paragraph')return run(setBlockType(schema.nodes.paragraph));return false;},
    isActive(name){const mark=schema.marks[{bold:'strong',underline:'underline',highlight:'highlight',italic:'em',strike:'strike',inlineCode:'code'}[name]];if(mark){const {empty,from,to,$from}=view.state.selection;return empty?!!mark.isInSet(view.state.storedMarks||$from.marks()):view.state.doc.rangeHasMark(from,to,mark);}const heading=/^heading([1-6])$/.exec(name);if(heading||name==='paragraph'){const parent=view.state.selection.$from.parent;return heading?parent.type===schema.nodes.heading&&parent.attrs.level===Number(heading[1]):parent.type===schema.nodes.paragraph;}if(name==='quote'){const {$from}=view.state.selection;for(let depth=$from.depth;depth>0;depth--){if($from.node(depth).type===schema.nodes.blockquote)return true;}return false;}if(name==='taskList'){const {$from}=view.state.selection;for(let depth=$from.depth;depth>0;depth--)if($from.node(depth).type===schema.nodes.task_list)return true;return false;}if(name==='codeblock')return view.state.selection.$from.parent.type===schema.nodes.code_block;if(name==='list'||name==='number')return listAncestor()?.node.type===schema.nodes[name==='list'?'bullet_list':'ordered_list'];return false;},
    isEditable:()=>editable,
    setEditable(value){editable=!!value;view.setProps({editable:()=>editable});},
    setSpellcheck(value){const enabled=String(!!value);view.dom.setAttribute('spellcheck',enabled);element.setAttribute('spellcheck',enabled);},
    focus:()=>view.focus(),
    focusTextBlock(index,offset){
      if(!Number.isInteger(index)||!Number.isInteger(offset)||index<0||offset<0)return false;
      let at=0,position=null;
      view.state.doc.descendants((node,pos)=>{if(!node.isTextblock)return;if(at++===index){let remaining=offset,relative=0;node.forEach(child=>{if(remaining<=0)return;const length=child.type.name==='memo_reference'?referenceURL(child.attrs.id).length:child.isText?child.text.length:child.nodeSize;if(remaining>=length){remaining-=length;relative+=child.nodeSize;}else{relative+=child.type.name==='memo_reference'?0:Math.min(remaining,child.nodeSize);remaining=0;}});position=pos+1+relative;}return false;});
      if(position===null)return false;
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,position)));
      view.focus();return true;
    },
    focusEnd(){view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(view.state.doc.content.size),-1)).scrollIntoView());view.focus();},
    getSelection:()=>({anchor:view.state.selection.anchor,head:view.state.selection.head}),
    caretRect(){const rect=view.coordsAtPos(view.state.selection.head);return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};},
    positionRect(position){const rect=view.coordsAtPos(position);return {left:rect.left,right:rect.right,top:rect.top,bottom:rect.bottom};},
    setTagHint(request){let hint=null;if((request?.kind==='tag'||request?.kind==='reference')&&!request.query){const next=view.state.doc.textBetween(request.to,Math.min(request.to+1,view.state.doc.content.size),'');if(!next||/\s/.test(next))hint={pos:request.to,text:request.kind==='tag'?'选择标签...':'搜索笔记...'};}const previous=hintPlugin.getState(view.state);if(previous?.pos!==hint?.pos||previous?.text!==hint?.text)view.dispatch(view.state.tr.setMeta(hintPlugin,hint));},
    selectionRect(){const selection=view.state.selection;if(selection.empty)return null;const start=view.coordsAtPos(selection.from),end=view.coordsAtPos(selection.to);if(!start||!end)return null;return {left:Math.min(start.left,end.left),right:Math.max(start.right,end.right),top:Math.min(start.top,end.top),bottom:Math.max(start.bottom,end.bottom)};},
    restoreSelection(value){if(!value||!Number.isInteger(value.anchor)||!Number.isInteger(value.head))return;const max=view.state.doc.content.size,anchor=Math.max(1,Math.min(max-1,value.anchor)),head=Math.max(1,Math.min(max-1,value.head));view.dispatch(view.state.tr.setSelection(TextSelection.between(view.state.doc.resolve(anchor),view.state.doc.resolve(head))));},
    selectAll(){const end=Math.max(1,view.state.doc.content.size-1);view.focus();view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,1,end)));},
    queryAtCursor(){const {empty,$from,from}=view.state.selection;if(!empty||!$from.parent.isTextblock)return null;const before=$from.parent.textBetween(0,$from.parentOffset,'','\ufffc');const ref=/(?:^|[\s\S])@([^\n@#]*)$/.exec(before);if(ref)return{kind:'reference',query:ref[1],from:from-ref[1].length-1,to:from};const tag=/(?:^|\s)#([^\s#@]*)$/.exec(before);return tag?{kind:'tag',query:tag[1],from:from-tag[1].length-1,to:from}:null;},
    insertReference(memo,range){if(!editable||!validId(memo.id))return false;view.focus();const from=range?.from??view.state.selection.from,to=range?.to??view.state.selection.to,node=schema.nodes.memo_reference.create({id:memo.id,label:referenceLabel(memo),updated:document.body.classList.contains('long-writing')?reviewDate(memo.updated):null});let tr=view.state.tr.replaceWith(from,to,node).insertText(' ',from+1);tr=tr.setSelection(TextSelection.create(tr.doc,from+2)).setStoredMarks([]);view.dispatch(tr.scrollIntoView());return true;},
    insertMaterial(memo){
      const {selection}=view.state;
      if(!editable||!validId(memo?.id)||!(selection instanceof TextSelection)||
        !selection.$to.parent.canReplaceWith(selection.$to.index(),selection.$to.index(),schema.nodes.memo_reference)||selection.$to.parent.type.spec.code)return false;
      // A sidebar action must never overwrite a selection in the document.
      const at=selection.to;
      view.dispatch(closeHistory(view.state.tr));
      api.insertReference(memo,{from:at,to:at});
      view.dispatch(closeHistory(view.state.tr));
      return true;
    },
    insertMaterialExcerpt(memo,rawHTML,replaceRange=null){
      if(!editable||!validId(memo?.id)||view.state.selection.$to.parent.type.spec.code||typeof rawHTML!=='string')return false;
      const owner=local||options,target=owner.imageCollection?.(),holder=document.createElement('div');
      holder.innerHTML=window.MemoMarkup.clean(rawHTML,{images:true,tables:true});const added=[],indexMap=new Map();
      for(const img of holder.querySelectorAll('img')){
        const i=Number(img.dataset.imageIndex),src=memo.images?.[i];
        if(!Array.isArray(target)||owner.canPasteImages?.()===false||!/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src||'')||imageBytes(src)>8*1024*1024)return false;
        if(!indexMap.has(i)){indexMap.set(i,target.length+added.length);added.push(src);}
        img.dataset.imageIndex=String(indexMap.get(i));img.removeAttribute('src');
      }
      if(!holder.textContent.trim()&&!added.length)return false;
      if(Array.isArray(target)){let bytes=added.reduce((sum,src)=>sum+imageBytes(src),0);for(const i of new Set(api.getImageIndexes()))bytes+=imageBytes(target[i]);if(bytes>32*1024*1024)return false;}
      // An excerpt is a snapshot. Its source link and copied text undo together.
      holder.querySelectorAll('[data-writing-comment],[data-writing-reaction],[data-writing-source]').forEach(node=>node.replaceWith(...node.childNodes));holder.querySelectorAll('a[data-memo-id]').forEach(link=>link.replaceWith(document.createTextNode(link.textContent||'')));
      const source=document.createElement('p'),link=document.createElement('a');link.dataset.memoId=memo.id;link.href=referenceURL(memo.id);link.textContent='↗ '+referenceLabel(memo);if(memo.updated)link.dataset.writingSourceDate=memo.updated;source.append(link);holder.append(source);
      try{const tr=insertHTMLTransaction(holder.innerHTML,true,replaceRange);if(!pasteFits(tr))return false;if(added.length)target.push(...added);try{return commitStructure(tr);}catch(e){if(added.length)target.splice(-added.length,added.length);throw e;}}catch(error){options.onMessage?.(error.message);return false;}
    },
    contextText(){const s=view.state.selection;return s.empty?s.$from.parent.textContent.slice(0,2000):view.state.doc.textBetween(s.from,s.to,' ').slice(0,2000);},
    associateMaterial(memo){
      const {state}=view,{from,to,empty}=state.selection,type=schema.marks.writing_source;if(!editable||!validId(memo?.id)||empty)return false;
      const tr=state.tr;state.doc.nodesBetween(from,to,(node,pos)=>{if(!node.isText)return;for(const mark of node.marks)if(mark.type===type&&mark.attrs.id===memo.id)tr.removeMark(Math.max(from,pos),Math.min(to,pos+node.nodeSize),mark);});
      tr.addMark(from,to,type.create({id:memo.id,updated:reviewDate(memo.updated)}));tr.setStoredMarks(null);return commitStructure(tr);
    },
    referenceLocations(id){const locations=[];view.state.doc.descendants((node,at)=>{const atom=node.type===schema.nodes.memo_reference&&node.attrs.id===id,marked=node.isText&&node.marks.some(mark=>mark.type===schema.marks.writing_source&&mark.attrs.id===id);if(!atom&&!marked)return;const previous=locations[locations.length-1];if(marked&&previous&&!previous.atom&&previous.pos+previous.length===at){previous.length+=node.nodeSize;return;}const parent=view.state.doc.resolve(at).parent;locations.push({pos:at,length:atom?node.nodeSize:node.nodeSize,atom,text:parent.textContent.trim().slice(0,60)||'引用素材'});});return locations;},
    focusReference(id,index=0){const item=api.referenceLocations(id)[index];if(!item)return false;const {pos,length,atom}=item;view.dispatch(view.state.tr.setSelection(atom?NodeSelection.create(view.state.doc,pos):TextSelection.create(view.state.doc,pos,pos+length)).scrollIntoView());view.focus();return true;},
    referenceVersions(id){const dates=new Set();view.state.doc.descendants(node=>{if(node.type===schema.nodes.memo_reference&&node.attrs.id===id&&node.attrs.updated)dates.add(node.attrs.updated);for(const mark of node.marks)if(mark.type===schema.marks.writing_source&&mark.attrs.id===id&&mark.attrs.updated)dates.add(mark.attrs.updated);});return [...dates];},
    getReferenceIds(){const ids=new Set(window.MemoCore.memoIds(textOf(view.state.doc)));view.state.doc.descendants(node=>{for(const mark of node.marks)if(mark.type===schema.marks.writing_source)ids.add(mark.attrs.id);});return [...ids];},
    removeReference(id){const relationship=view.state.tr;view.state.doc.descendants((node,pos)=>{if(node.isText)for(const mark of node.marks)if(mark.type===schema.marks.writing_source&&mark.attrs.id===id)relationship.removeMark(pos,pos+node.nodeSize,mark);});if(relationship.docChanged)view.dispatch(closeHistory(relationship));const ranges=[];view.state.doc.descendants((node,pos)=>{if(node.type.name==='memo_reference'){if(node.attrs.id===id)ranges.push([pos,pos+node.nodeSize]);return false;}if(!node.isTextblock)return;const {text,positions}=inlineSnapshot(node,pos);for(const match of text.matchAll(/https?:\/\/[^\s<>\ufffc]+|(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]+/g)){if(window.MemoCore.memoIdFromToken(match[0])===id)ranges.push([positions[match.index],positions[match.index+match[0].length-1]+1]);}});const merged=[];for(const [from,to]of ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){const last=merged.at(-1);if(last&&from<=last[1])last[1]=Math.max(last[1],to);else merged.push([from,to]);}let tr=view.state.tr;for(const [from,to]of merged.reverse())tr=tr.delete(from,to);if(tr.docChanged)view.dispatch(closeHistory(tr));},
    isComposing:()=>view.composing,
    destroy:()=>view.destroy()
  };
  const renderImage=view.props.nodeViews.memo_image;
  element.memoEditor=api;
  return api;
}
function prepareImages(html,images){const holder=document.createElement('div');holder.innerHTML=window.MemoMarkup.clean(html||'<p></p>',{images:true,tables:true});const used=new Set();holder.querySelectorAll('img[data-image-index]').forEach(image=>{const index=Number(image.dataset.imageIndex);if(index>=images.length||used.has(index)){image.remove();return;}used.add(index);});images.forEach((_,index)=>{if(used.has(index))return;const p=document.createElement('p'),image=document.createElement('img');image.dataset.imageIndex=String(index);p.append(image);holder.append(p);});return holder.innerHTML;}
function imageDocument(editor,images){const holder=document.createElement('div');holder.innerHTML=editor.getHTML();const result=[];holder.querySelectorAll('img[data-image-index]').forEach(image=>{const index=Number(image.dataset.imageIndex),src=images[index];if(!src){image.remove();return;}image.dataset.imageIndex=String(result.length);result.push(src);});return {html:holder.innerHTML,images:result};}
function formatIcon(name){
  const aliases={number:'ordered',quote:'blockQuote',bold:'formatBold',underline:'formatUnderline',highlight:'formatHighlight'};
  return window.memoIcons[aliases[name]||name]||'';
}
function createFormatMenu(element,editor,{menu,enabled=()=>true,onOpen=()=>{},onFormat=()=>{},onMarkdown,getDocument,getImages,onClipboard,onCopyAs,onReadClipboardText,navigationEnabled=enabled,outlineEditor=editor,searchEditor=editor,beforeOpenWriting=()=>Promise.resolve(),onRename=()=>editor,documentKey=()=>null,getMaterialIds=()=>[],setMaterialIds=()=>false,getSourceDocumentId=()=>null}={}){
  if(!menu){
    menu=document.createElement('div');menu.id='noteContextMenu';menu.hidden=true;document.body.append(menu);
  }
  const linkDialog=document.createElement('dialog');linkDialog.className='writing-link-dialog writing-link-popover';linkDialog.setAttribute('aria-label','编辑链接');linkDialog.innerHTML='<form><label>链接地址<input name=href type=url autocomplete=off placeholder="https://"></label><p role=status></p><div><button type=button data-open-link>打开链接</button><button type=button data-remove>移除链接</button><button type=button data-cancel>取消</button><button type=submit class=writing-link-primary>确定</button></div></form>';document.body.append(linkDialog);let linkSelection;
  const selectionLabel=document.createElement('p');selectionLabel.className='writing-link-selection';
  linkDialog.querySelector('label').before(selectionLabel);
  let linkAnchor,linkDocument,linkListening=false;
  const linkInput=linkDialog.querySelector('input'),linkStatus=linkDialog.querySelector('[role=status]');
  function placeLink(){
    if(!linkDialog.open||!document.body.classList.contains('long-writing'))return;
    const rect=editor.selectionRect()||linkAnchor||editor.caretRect(),box=linkDialog.getBoundingClientRect();
    if(!rect)return;const below=rect.bottom+6,above=rect.top-box.height-6;
    linkDialog.style.left=Math.max(8,Math.min(rect.left,innerWidth-box.width-8))+'px';
    linkDialog.style.top=Math.max(8,below+box.height<=innerHeight-8?below:above)+'px';
  }
  const outsideLink=event=>{if(linkDialog.open&&!linkDialog.contains(event.target))closeLink(false);};
  function detachLink(){if(linkListening){document.removeEventListener('pointerdown',outsideLink,true);window.removeEventListener('resize',placeLink);linkListening=false;}}
  function closeLink(restore=true){if(linkDialog.open)linkDialog.close();detachLink();if(restore&&linkDocument===editor.captureFileState().doc){editor.restoreSelection(linkSelection);editor.focus();}}
  const openLink=()=>{
    if(!enabled())return;hide();linkSelection=editor.getSelection();linkDocument=editor.captureFileState().doc;linkAnchor=editor.selectionRect()||editor.caretRect();
    selectionLabel.textContent=editor.selectedText()||'未选中文字，将插入链接';const existing=editor.getLink();
    linkDialog.querySelector('[data-remove]').hidden=!existing;linkDialog.querySelector('[data-open-link]').hidden=!existing;linkInput.value=existing?.href||'';linkStatus.textContent='';
    if(document.body.classList.contains('long-writing')){linkDialog.show();placeLink();document.addEventListener('pointerdown',outsideLink,true);window.addEventListener('resize',placeLink);linkListening=true;}
    else linkDialog.showModal();
    linkInput.focus({preventScroll:true});linkInput.select();
  };
  linkDialog.querySelector('[data-cancel]').onclick=()=>closeLink();
  linkDialog.querySelector('[data-open-link]').onclick=()=>{const href=editor.getLink()?.href;if(safeLink(href))window.open(href,'_blank','noopener,noreferrer');};
  linkDialog.addEventListener('cancel',e=>{e.preventDefault();closeLink();});linkDialog.addEventListener('close',()=>{if(!linkDialog.open)detachLink();});
  linkDialog.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopImmediatePropagation();closeLink();}});
  linkDialog.querySelector('form').onsubmit=e=>{e.preventDefault();const href=linkInput.value.trim();if(!enabled())return;if(linkDocument!==editor.captureFileState().doc){linkStatus.textContent='原文选区已变化，请重新选择';return;}if(!safeLink(href)){linkStatus.textContent='请输入有效的 http、https 或 mailto 链接';return;}editor.restoreSelection(linkSelection);editor.setLink(href);closeLink(false);onFormat();};
  linkDialog.querySelector('[data-remove]').onclick=()=>{if(linkDocument!==editor.captureFileState().doc){linkStatus.textContent='原文选区已变化，请重新选择';return;}editor.restoreSelection(linkSelection);editor.setLink('');closeLink(false);onFormat();};
  element.addEventListener('keydown',e=>{if(enabled()&&!e.isComposing&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'){e.preventDefault();openLink();}});
  const tablePicker=document.createElement('dialog');
  tablePicker.className='writing-link-dialog writing-table-picker';tablePicker.setAttribute('aria-label','插入表格');
  tablePicker.innerHTML='<form><strong>插入表格</strong><div class="writing-table-grid" role="group" aria-label="选择表格尺寸"></div><div class="writing-table-dimensions"><label>行数<input name="rows" type="number" min="1" max="100" value="3" required></label><label>列数<input name="columns" type="number" min="1" max="20" value="3" required></label></div><p role="status"></p><div><button type="button" data-cancel>取消</button><button type="submit" class="primary-button">插入</button></div></form>';
  document.body.append(tablePicker);
  let tableSelection,tableDocument;
  const rowsField=tablePicker.querySelector('[name=rows]'),columnsField=tablePicker.querySelector('[name=columns]');
  const insertTable=()=>{
    if(!enabled()||editor.getHTML()!==tableDocument){tablePicker.querySelector('[role=status]').textContent='文稿已变化，请取消后重新选择位置';return;}
    editor.restoreSelection(tableSelection);
    if(!editor.insertTable(Number(rowsField.value),Number(columnsField.value))){tablePicker.querySelector('[role=status]').textContent='无法插入表格，请调整尺寸或位置';return;}
    tablePicker.close();onFormat();editor.focus();
  };
  const updateGrid=()=>{
    for(const cell of tablePicker.querySelectorAll('.writing-table-grid button'))cell.dataset.selected=String(Number(cell.dataset.rows)<=Number(rowsField.value)&&Number(cell.dataset.columns)<=Number(columnsField.value));
  };
  rowsField.oninput=columnsField.oninput=updateGrid;
  for(let rows=1;rows<=6;rows++)for(let columns=1;columns<=6;columns++){
    const button=document.createElement('button');button.type='button';button.dataset.rows=rows;button.dataset.columns=columns;
    button.setAttribute('aria-label',rows+' 行 '+columns+' 列');
    const preview=()=>{
      rowsField.value=rows;columnsField.value=columns;
      for(const cell of tablePicker.querySelectorAll('.writing-table-grid button'))cell.dataset.selected=String(Number(cell.dataset.rows)<=rows&&Number(cell.dataset.columns)<=columns);
    };
    button.onpointerenter=preview;button.onfocus=preview;button.onclick=()=>{preview();insertTable();};
    tablePicker.querySelector('.writing-table-grid').append(button);
  }
  const closeTable=()=>{tablePicker.close();editor.restoreSelection(tableSelection);editor.focus();};
  tablePicker.querySelector('[data-cancel]').onclick=closeTable;
  tablePicker.oncancel=event=>{event.preventDefault();closeTable();};
  tablePicker.onkeydown=event=>event.stopPropagation();
  tablePicker.querySelector('form').onsubmit=event=>{event.preventDefault();insertTable();};
  const openTablePicker=()=>{
    if(!enabled())return;
    tableSelection=editor.getSelection();tableDocument=editor.getHTML();
    rowsField.value=3;columnsField.value=3;tablePicker.querySelector('[role=status]').textContent='';
    updateGrid();tablePicker.showModal();rowsField.focus();rowsField.select();
  };
  const mode=document.querySelector('#writingMode,#noteWritingMode');
  const tools=document.createElement('details');
  tools.className='writing-window-tools';
  tools.innerHTML='<summary aria-label="文稿工具" title="文稿工具">'+(window.memoIcons.document||window.memoIcons.window)+'</summary><div></div>';
  if(mode){
    mode.before(tools);
    const sync=()=>{tools.hidden=!document.body.classList.contains('long-writing');if(tools.hidden)tools.open=false;};
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});sync();
    document.addEventListener('pointerdown',event=>{if(!tools.contains(event.target))tools.open=false;});
    tools.addEventListener('keydown',event=>{if(event.key==='Escape'&&tools.open){event.stopPropagation();tools.open=false;tools.querySelector('summary').focus();}});
  }
  const toolPanel=tools.querySelector('div');
  const rename=document.createElement('button');rename.type='button';rename.textContent='重命名文稿';rename.dataset.writingAction='rename';
  rename.onclick=()=>{
    tools.open=false;const target=onRename();if(!target)return;
    const dialog=document.createElement('dialog');dialog.className='writing-link-dialog';dialog.setAttribute('aria-label','重命名文稿');
    dialog.innerHTML='<form><label>文首一级标题<input maxlength="200" required></label><p role="status">仅修改第一个一级标题；没有一级标题时会在文首添加。</p><div><button type="button">取消</button><button type="submit">应用</button></div></form>';
    dialog.querySelector('input').value=target.getTitle();dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=event=>{event.preventDefault();if(target.renameTitle(dialog.querySelector('input').value))dialog.close();else dialog.querySelector('[role=status]').textContent='标题无法修改，请检查标题是否含图片或引用，并在正文中编辑';};
    dialog.addEventListener('keydown',event=>event.stopPropagation());dialog.onclose=()=>{dialog.remove();target.focus();};
    document.body.append(dialog);dialog.showModal();dialog.querySelector('input').focus();dialog.querySelector('input').select();
  };toolPanel.append(rename);
  createSearchBar(element,searchEditor,{menu,enabled:navigationEnabled,canReplace:enabled,toolPanel});
  installWritingMention(element,editor,{enabled,documentKey});
  createOutline(element,outlineEditor,{enabled:navigationEnabled,beforeOpenWriting,canInsert:enabled,editorView:editor,installFiles,documentKey,getMaterialIds,setMaterialIds});
  element.addEventListener('click',event=>{if(!event.ctrlKey&&!event.metaKey)return;const chip=event.target.closest('.editor-reference-preview,[data-writing-source]');if(!chip)return;const id=chip.dataset.memoId||chip.dataset.writingSource?.slice(12);if(validId(id)){event.preventDefault();event.stopPropagation();element.dispatchEvent(new CustomEvent('writing-preview-material',{detail:id}));}},true);
  createReviewRail(element,editor,{onEdit:onRename,canEdit:enabled,documentKey});
  createCodeTools(element,editor,{menu,enabled});
  const tableTools=document.createElement('div');
  tableTools.className='writing-table-tools';tableTools.hidden=true;
  tableTools.setAttribute('role','toolbar');tableTools.setAttribute('aria-label','表格工具');
  const tableOptions=document.createElement('details'),tableTrigger=document.createElement('summary');
  tableTrigger.textContent='表格';tableTrigger.setAttribute('aria-label','当前单元格的表格操作');tableOptions.append(tableTrigger);tableTools.append(tableOptions);
  for(const [command,label] of [['rowAfter','下方添加行'],['rowBefore','上方添加行'],['columnAfter','右侧添加列'],['columnBefore','左侧添加列'],['headerRow','切换表头'],['deleteRow','删除当前行'],['deleteColumn','删除当前列'],['deleteTable','删除表格']]){
    const button=document.createElement('button');
    button.type='button';button.textContent=label;
    button.onmousedown=event=>event.preventDefault();
    button.onclick=()=>{tableOptions.open=false;if(enabled())editor.tableCommand(command);};
    tableOptions.append(button);
  }
  document.body.append(tableTools);
  const tableScroller=element.closest('.note-window-content')||element;
  let tableFrame;
  const positionTableTools=()=>{
    if(tableFrame)return;
    tableFrame=requestAnimationFrame(()=>{
      tableFrame=null;
      const cell=editor.tableCell();
      const bounds=tableScroller.getBoundingClientRect();
      const rect=cell?.getBoundingClientRect();
      const show=enabled()&&document.body.classList.contains('long-writing')&&
        (tableTools.contains(document.activeElement)||cell&&element.contains(cell)&&rect.bottom>bounds.top&&rect.top<bounds.bottom);
      tableTools.hidden=!show;
      if(!show){tableOptions.open=false;return;}
      if(!cell||!element.contains(cell)||tableOptions.open)return;
      tableTools.style.left=Math.max(8,Math.min(rect.right-tableTools.offsetWidth,innerWidth-tableTools.offsetWidth-8))+'px';
      tableTools.style.top=Math.max(bounds.top,rect.top-tableTools.offsetHeight-4)+'px';
    });
  };
  tableOptions.onkeydown=event=>{
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();tableOptions.open=false;editor.focus();}
  };
  for(const name of ['writing-selection-change','writing-document-change','focusin','pointerup'])element.addEventListener(name,positionTableTools);
  tableScroller.addEventListener('scroll',positionTableTools,{passive:true});
  window.addEventListener('resize',positionTableTools);
  document.addEventListener('pointerdown',event=>{if(!tableTools.contains(event.target)){tableOptions.open=false;positionTableTools();}});

  if(onMarkdown&&getDocument&&mode)createDocumentTools(element,editor,{toolPanel,enabled,navigationEnabled,onMarkdown,getDocument,getImages,getSourceDocumentId});
  const {codeActions,paragraphs,customSkills}=buildWritingMenu(menu,formatIcon);
  const navigation=installMenuNavigation(menu,editor),hide=navigation.hide;
  const aiBridge=window.memoNote||window.memoCompose;
  let customSkillCache=[],skillRefreshAt=0,skillRequest=null;
  function refreshCustomSkills(force=false){
    if(!aiBridge?.writingAIInfo)return;if(skillRequest){if(force)skillRequest.finally(()=>refreshCustomSkills(true));return;}if(!force&&Date.now()-skillRefreshAt<30000)return;
    skillRefreshAt=Date.now();skillRequest=aiBridge.writingAIInfo().then(state=>{customSkillCache=(state.skills||[]).filter(skill=>skill.custom);}).catch(()=>{}).finally(()=>skillRequest=null);
  }
  const writingAIEntry=document.createElement('button');writingAIEntry.type='button';writingAIEntry.id='writingAIDockToggle';writingAIEntry.className='writing-ai-dock-toggle';writingAIEntry.setAttribute('aria-label','打开 Fomo AI 侧栏');writingAIEntry.title='打开 Fomo AI 侧栏';writingAIEntry.innerHTML=window.memoIcons.sparkles;writingAIEntry.onpointerdown=e=>e.preventDefault();writingAIEntry.onclick=()=>{const existing=document.querySelector('.writing-ai-dock[open]');if(existing){existing.requestWritingAIClose?.();return;}launchAI('ask',false,false,true);};document.body.append(writingAIEntry);function syncWritingAIEntry(){const long=document.body.classList.contains('long-writing'),visible=!document.documentElement.classList.contains('ai-entries-hidden')&&!!aiBridge?.writingAIInfo;writingAIEntry.hidden=!long||!visible;writingAIEntry.disabled=!enabled();writingAIEntry.setAttribute('aria-expanded',String(!!document.querySelector('.writing-ai-dock[open]')));if(!long||!visible){const open=document.querySelector('.writing-ai-dock[open]');if(open)open.requestWritingAIClose?.();}}const writingAIEntryObserver=new MutationObserver(syncWritingAIEntry);writingAIEntryObserver.observe(document.body,{attributes:true,attributeFilter:['class']});writingAIEntryObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class']});writingAIEntryObserver.observe(element,{attributes:true,attributeFilter:['hidden','contenteditable']});syncWritingAIEntry();
  function renderCustomSkills(){
    customSkills.replaceChildren();
    for(const skill of customSkillCache){
      const button=document.createElement('button');button.type='button';button.dataset.aiSkill=skill.id;button.textContent=skill.name;button.title=skill.name;customSkills.append(button);
    }
  }
  let writingChatSession=null;const writingChatSessions=new Map();element.cancelWritingAIChatClose=()=>{for(const session of writingChatSessions.values())session.cancelArchiveClose?.();};element.flushWritingAIChat=async()=>{for(const session of writingChatSessions.values())if(session.flushArchive&&!await session.flushArchive()){element.cancelWritingAIChatClose();return false;}return true;};
  function launchAI(initialSkill,manage=false,insertion=false,dock=false){if(document.documentElement.classList.contains('ai-entries-hidden')||!enabled())return;const previous=document.querySelector('.writing-ai-dock[open]');if(previous){if(!previous.requestWritingAIClose?.(false,true))return;dock=true;}
    if(!aiBridge?.writingAIInfo)return;
    const original=editor.captureFileState().doc,initialSelection=editor.getSelection(),text=editor.selectedText(),from=Math.min(initialSelection.anchor,initialSelection.head),to=Math.max(initialSelection.anchor,initialSelection.head),key=documentKey();
    if(!manage&&!insertion&&!text.trim()&&!dock)return;const wholeDocument=dock&&!text.trim()&&!manage;if(wholeDocument)insertion=true;
    const originalHTML=wholeDocument?editor.getHTML():null,protectedFull=wholeDocument&&/<img\b|data-writing-(?:comment|reaction|block|footnote)|data-memo-id=|fomo:\/\/note\//i.test(originalHTML);
    const canReplace=wholeDocument?!protectedFull:!insertion&&uniformRevisionMarks(original,from,to)!==null;
    const context=wholeDocument?(canReplace?WritingMarkdown.toMarkdown(originalHTML,{content:original.textBetween(0,original.content.size,'\n','')}):original.textBetween(0,original.content.size,'\n','')).trim():insertion?original.textBetween(Math.max(0,from-1200),from,'\n','').trim():text;
    const chatKey=element.writingFiles?.active?null:key;if(dock&&(!chatKey||!writingChatSession||writingChatSession.key!==chatKey)){writingChatSession=(chatKey&&writingChatSessions.get(chatKey))||{key:chatKey,turns:[],draft:'',archives:[]};if(chatKey)writingChatSessions.set(chatKey,writingChatSession);}
    hide();
    openWritingAI({bridge:aiBridge,text:context,initialSkill,manage,canReplace,insertion,wholeDocument,dock,chatSession:dock?writingChatSession:null,documentCurrent:()=>documentKey()===key&&enabled()&&(!element.writingFiles?.active||editor.captureFileState().doc===original),contextCurrent:()=>editor.captureFileState().doc===original&&documentKey()===key&&enabled(),dockContext:wholeDocument?'当前文稿':insertion?'光标前文':'当前选区',onRefresh:()=>launchAI('ask',false,false,true),materialIds:element.writingFiles?.active?[]:getMaterialIds(),copy:value=>onCopyAs?.({text:value}),onClose:()=>{editor.focus();refreshCustomSkills(true);syncWritingAIEntry();},anchor:()=>editor.selectionRect()||editor.caretRect(),apply:(value,mode,sources)=>{
      if(!value.trim()||editor.captureFileState().doc!==original||documentKey()!==key||!enabled()||mode.startsWith('replace')&&!canReplace)return false;
      const replacingWhole=wholeDocument&&mode.startsWith('replace');if(replacingWhole){const before=window.MemoCore.tagsOf(original.textBetween(0,original.content.size,'\n','')),after=window.MemoCore.tagsOf(value);if(before.some(t=>!after.includes(t))||after.some(t=>!before.includes(t)))return false;}
      const selection=mode.startsWith('insert')?{anchor:to,head:to}:replacingWhole?{anchor:1,head:Math.max(1,original.content.size-1)}:{anchor:from,head:to};
      const ok=editor.applyWritingRevision(value,selection,replacingWhole?'replace-rich':mode,sources);if(ok)onFormat();return ok;
    }});
  }
  const menuScrollers=[element,element.closest('.note-window-content')].filter(Boolean);
  let menuScrollPosition=[],menuViewport=[];
  const show=(x,y,keyboard=false)=>{
    tools.open=false;
    if(!enabled())return;
    document.querySelectorAll('.selection-toolbar:not([hidden])').forEach(bar=>bar.hidden=true);
    onOpen();
    for(const button of menu.querySelectorAll('[data-format]:not([data-format=clear])')){
      const name=button.dataset.format;
      button.setAttribute('aria-pressed',String(name==='link'?!!editor.getLink():editor.isActive(name)));
    }
    for(const b of paragraphs.querySelectorAll('[data-format]'))b.setAttribute('aria-pressed',String(b.dataset.format===editor.blockKind()));
    const active=paragraphs.querySelector('[aria-pressed=true]');
    paragraphs.previousElementSibling.querySelector(".context-menu-label").textContent=active?active.dataset.caption:"普通文本";
    for(const b of menu.querySelectorAll('button[data-color-kind]'))b.setAttribute('aria-pressed',String(editor.getWritingColor(b.dataset.colorKind)===b.dataset.writingColor));
    const {anchor,head}=editor.getSelection(),selected=anchor!==head;
    menu.dataset.selection=selected?'true':'false';
    menu.querySelector('.context-utility-row').hidden=selected;
    menu.querySelector('.context-more-selected').hidden=!selected;
    menu.querySelector('.context-ai-group').hidden=!selected;
    renderCustomSkills();refreshCustomSkills();
    for(const b of menu.querySelectorAll('[data-ai-skill]'))b.disabled=!aiBridge?.writingAIInfo||!selected;
    for(const manage of menu.querySelectorAll('[data-writing-action=manageAiSkills],[data-writing-action=continueAi]'))manage.disabled=!aiBridge?.writingAIInfo;
    const reaction=menu.querySelector('[data-writing-action=reactionMenu]'),currentReactions=editor.getWritingReactions(),currentReaction=currentReactions[0];if(reaction)reaction.disabled=anchor===head&&!currentReaction;
    for(const b of menu.querySelectorAll('button[data-reaction]'))b.setAttribute('aria-pressed',String(currentReactions.includes(b.dataset.reaction)));
    const comment=menu.querySelector('[data-writing-action=comment]'),existingComment=editor.getWritingComment();if(comment){comment.disabled=anchor===head&&!existingComment;comment.querySelector('.context-menu-label').textContent=existingComment?'编辑批注':'批注';}menu.querySelector('.context-review-row').hidden=!selected&&!existingComment&&!currentReaction;
    for(const button of menu.querySelectorAll('[data-edit-action=cut],[data-edit-action=copy],[data-more-edit-action=cut],[data-more-edit-action=copy],[data-writing-action^=copyAs]:not(.context-submenu),[data-more-writing-action^=copyAs]'))button.disabled=anchor===head;
    for(const button of codeActions)button.hidden=!editor.codeBlock();
    for(const b of menu.querySelectorAll('[data-edit-action=undo],[data-more-edit-action=undo]'))b.disabled=!editor.canUndo();
    for(const b of menu.querySelectorAll('[data-edit-action=redo],[data-more-edit-action=redo]'))b.disabled=!editor.canRedo();
    navigation.show(x,y,keyboard);
    menuViewport=[innerWidth,innerHeight];
    menuScrollPosition=menuScrollers.map(scroller=>[scroller.scrollLeft,scroller.scrollTop]);
  };
  menu.addEventListener('contextmenu',e=>e.preventDefault());menu.addEventListener('pointerdown',e=>e.preventDefault());
  menu.onclick=e=>{const b=e.target.closest('[data-format]');if(!b||!enabled())return;const name=b.dataset.format;if(name==='link'){openLink();return;}if(name==='clear')editor.clearFormatting();else if(b.closest('#'+paragraphs.id))editor.turnInto(name);else editor.command(name);hide();onFormat();editor.focus();};
  async function clipboardAction(action){
    const selection=editor.getSelection();
    hide();
    try{
      if(action==='pastePlain'){
        const before=editor.getHTML();
        const text=await onReadClipboardText?.();
        if(enabled()&&editor.getHTML()===before&&text)editor.pasteText(text,selection);
        if(enabled())editor.focus();
        return;
      }
      if(selection.anchor===selection.head)return;
      if(action==='copyAsPlain'){
        await onCopyAs?.({text:editor.selectedText()});editor.focus();return;
      }
      const sources=element.writingFiles?.images||getImages?.()||getDocument?.().images||[];
      const holder=document.createElement('div');holder.innerHTML=editor.selectedHTML();
      const images=[];
      holder.querySelectorAll('img[data-image-index]').forEach(image=>{
        const source=sources[Number(image.dataset.imageIndex)];
        if(!source){image.remove();return;}
        image.dataset.imageIndex=String(images.length);images.push(source);
      });
      const html=holder.innerHTML;
      const text=action==='copyAsMarkdown'?window.MemoMarkdown.toMarkdown(html,{images}):html;
      await onCopyAs?.({text});editor.focus();
    }catch(error){element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'剪贴板操作失败：'+error.message}));}
  }
  function insertAction(action){
    hide();
    switch(action){
      case 'table':openTablePicker();return;
      case 'before':case 'after':editor.insertParagraph(action);break;
      case 'image':element.dispatchEvent(new CustomEvent('writing-insert-image',{bubbles:true}));return;
      case 'footnote':case 'linkref':case 'math':case 'inlineMath':case 'toc':editor.insertStructure(action);return;
      case 'frontmatter':editor.insertStructure('yaml');return;
      default:if(editor.command(action)===false)element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'当前光标位置无法插入该项'}));
    }
    onFormat();editor.focus();
  }
  menu.addEventListener('click',event=>{
    const item=event.target.closest('button');
    if(!item||!enabled())return;
    const {insertItem,writingAction,colorKind,writingColor,aiSkill,reaction}=item.dataset;
    if(reaction){editor.setWritingReaction(reaction);hide();onFormat();return;}
    if(writingAction==='moreReactions'){const original=editor.captureFileState().doc,selection=editor.getSelection(),anchor=editor.selectionRect()||editor.caretRect();hide();openReactionPicker({anchor,onPick:value=>{if(editor.captureFileState().doc!==original)return;editor.restoreSelection(selection);editor.setWritingReaction(value);onFormat();},onClose:()=>editor.focus()});return;}
    if(aiSkill){launchAI(aiSkill);return;}
    if(writingAction==='continueAi'){launchAI('continue',false,true);return;}
    if(writingAction==='manageAiSkills'){launchAI('ask',true);return;}
    if(writingAction==='comment'){hide();editor.openWritingComment();return;}
    if(colorKind){editor.setWritingColor(colorKind,writingColor);hide();onFormat();editor.focus();return;}
    if(insertItem||item.dataset.moreInsertItem)insertAction(insertItem||item.dataset.moreInsertItem);
    const clipboard=writingAction||item.dataset.moreWritingAction;if(['copyAsMarkdown','copyAsHTML','copyAsPlain','pastePlain'].includes(clipboard))clipboardAction(clipboard);
  });
  menu.addEventListener('click',e=>{const target=e.target.closest('[data-edit-action],[data-more-edit-action]'),action=target?.dataset.editAction||target?.dataset.moreEditAction;if(!action||!enabled())return;hide();editor.focus();if(action==='undo'||action==='redo'){editor.command(action);onFormat();return;}Promise.resolve(onClipboard(action)).catch(error=>element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:action+'失败：'+error.message})));});
  element.addEventListener('mousedown',e=>{if(e.button===2&&enabled()&&editor.selectionRect())e.preventDefault();},true);
  element.addEventListener('contextmenu',e=>{if(editor.isComposing()){e.preventDefault();return;}if(!enabled()){hide();return;}e.preventDefault();e.stopImmediatePropagation();show(e.clientX,e.clientY);},true);
  element.addEventListener('keydown',event=>{
    if(!enabled()||event.isComposing||event.keyCode===229||editor.isComposing()||event.defaultPrevented)return;
    if(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey){
      event.preventDefault();const rect=editor.caretRect();show(rect.left,rect.bottom,true);return;
    }
    if(!(event.ctrlKey||event.metaKey)||event.altKey||!document.body.classList.contains('long-writing'))return;
    const key=event.key.toLowerCase();
    if(event.shiftKey&&key==='c'){
      const {anchor,head}=editor.getSelection();if(anchor===head)return;
      event.preventDefault();
      clipboardAction('copyAsMarkdown');return;
    }
    if(event.shiftKey&&key==='m'){event.preventDefault();hide();editor.openWritingComment();return;}
    if(event.shiftKey&&key==='e'){event.preventDefault();hide();editor.insertStructure('inlineMath');return;}
    const name=event.shiftKey?(key==='i'?'image':key==='k'?'codeblock':null):key==='t'?'table':null;
    if(name){event.preventDefault();insertAction(name);}
  });
  for(const scroller of menuScrollers)scroller.addEventListener('scroll',()=>{
    // A scroll event scheduled before opening the menu can arrive on the next frame.
    if(!menu.hidden&&menuScrollers.some((target,index)=>target.scrollLeft!==menuScrollPosition[index]?.[0]||target.scrollTop!==menuScrollPosition[index]?.[1]))hide();
  },{passive:true});
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))hide();},true);
  window.addEventListener('resize',()=>{
    if(!menu.hidden&&(innerWidth!==menuViewport[0]||innerHeight!==menuViewport[1]))hide();
  });
  return {menu,show,hide};
}

function createFontZoom(){
  let base=14,shortOffset=0,preferred=null;
  const clamp=size=>Math.max(13,Math.min(32,size));
  const apply=()=>{
    const shortSize=clamp(base+shortOffset);
    document.body.style.setProperty('--memo-font-size',shortSize+'px');
    document.body.style.setProperty('--memo-tag-font-size',Math.max(11,shortSize-2)+'px');
    document.body.style.setProperty('--writing-font-size',(preferred??base)+'px');
    return document.body.classList.contains('long-writing')?(preferred??base):shortSize;
  };
  return {setSize(size){preferred=clamp(size);return apply();},resetWriting(){preferred=null;return apply();},reset(){preferred=null;shortOffset=0;return apply();},setBase(size){base=size;return apply();},handle(event){
    if(event.isComposing||event.keyCode===229||!(event.ctrlKey||event.metaKey)||event.altKey)return false;
    let step=null;if(['+','='].includes(event.key)||['Equal','NumpadAdd'].includes(event.code))step=1;if(['-','_'].includes(event.key)||['Minus','NumpadSubtract'].includes(event.code))step=-1;
    const reset=event.key==='0'||['Digit0','Numpad0'].includes(event.code);if(step===null&&!reset)return false;
    event.preventDefault();event.stopImmediatePropagation();
    const long=document.body.classList.contains('long-writing');
    if(long){preferred=reset?null:clamp((preferred??base)+step);const size=apply();document.dispatchEvent(new CustomEvent('writing-font-size-change',{detail:{size,reset}}));}
    else{shortOffset=reset?0:clamp(base+shortOffset+step)-base;apply();}
    return true;
  }};
}

window.MemoMarkdown=WritingMarkdown;
window.MemoEditor={documentText:html=>textOf(parseDocument(html)),installReadingSettings,confirmDiscard,chooseUnsavedAction,createSaveFailure,setWritingSaveStatus,installWritingWindowControls,writingHeaderIcon,renderReadingStructures,createFontZoom,formatIcon,createFormatMenu,create,plainHTML,copyHTML,copyPlainText,referenceLabel,prepareImages,imageDocument,displayText:(html,resolveReference)=>textOf(parseDocument(html,resolveReference),true)};
