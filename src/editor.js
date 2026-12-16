import {installReadingSettings} from './writing-reading-settings.js';
import {confirmDiscard,createSaveFailure} from './writing-feedback.js';
import {installWritingWindowControls} from './writing-window-controls.js';
import {blockSpec,footnoteSpec,paintBlock,structureDialog,renderReadingStructures,editWritingField,validateStructure} from './writing-structures.js';
import {createDocumentTools} from './writing-document-tools.js';
import {createSearchBar,createOutline} from './writing-navigation.js';
import {createCodeTools} from './writing-code-tools.js';
import WritingMarkdown from './writing-markdown.cjs';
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
const marks=basic.spec.marks.update('link',{attrs:{href:{},title:{default:null},reference:{default:null}},inclusive:false,
  parseDOM:[{tag:'a[href]',getAttrs:dom=>!dom.hasAttribute('data-memo-id')&&safeLink(dom.getAttribute('href'))?{href:dom.getAttribute('href'),title:dom.getAttribute('title'),reference:dom.dataset.writingRef||null}:false}],
  toDOM:mark=>['a',{href:mark.attrs.href,...(mark.attrs.title?{title:mark.attrs.title}:{}),...(mark.attrs.reference?{'data-writing-ref':mark.attrs.reference}:{}),target:'_blank',rel:'noopener noreferrer'},0]})
  .addToEnd('underline',{parseDOM:[{tag:'u'},{style:'text-decoration=underline'}],toDOM:()=>['u',0]})
  .addToEnd('highlight',{parseDOM:[{tag:'mark'}],toDOM:()=>['mark',0]})
  .addToEnd('strike',{parseDOM:[{tag:'s'},{tag:'del'},{style:'text-decoration=line-through'}],toDOM:()=>['s',0]})
  ;
const referenceNode={inline:true,group:'inline',atom:true,selectable:true,marks:'',attrs:{id:{},label:{default:''}},
  parseDOM:[{tag:'a[data-memo-id]',getAttrs:dom=>{const id=dom.getAttribute('data-memo-id'),text=dom.textContent||'';return validId(id)&&text.startsWith('↗ ')?{id,label:text.slice(2)}:false;}}],
  toDOM:node=>['a',{'data-memo-id':node.attrs.id,href:referenceURL(node.attrs.id)},'↗ '+node.attrs.label]};
const imageNode={inline:true,group:'inline',atom:true,selectable:true,draggable:true,attrs:{index:{},caption:{default:''}},parseDOM:[{tag:'img[data-image-index]',getAttrs:dom=>{const value=dom.getAttribute('data-image-index');return /^\d{1,6}$/.test(value||'')?{index:Number(value),caption:dom.getAttribute('alt')||''}:false;}}],toDOM:node=>['img',{'data-image-index':String(node.attrs.index),...(node.attrs.caption?{alt:node.attrs.caption}:{})}]};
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
const schema=new Schema({nodes:nodes.addToEnd('writing_block',blockSpec).addToEnd('writing_footnote',footnoteSpec),marks});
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
  let view,editable=true,ready=false,plainPaste=false;
  const syncEmpty=()=>element.dataset.empty=String(view.state.doc.childCount===1&&view.state.doc.firstChild.type===schema.nodes.paragraph&&view.state.doc.firstChild.content.size===0);
  const parse=parseDocument;
  const insertHTMLTransaction=html=>{
    const incoming=parse(html),tr=view.state.tr,selection=tr.selection,{$from,from,to}=selection;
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
      if(node.type!==schema.nodes.paragraph||node.childCount!==1||node.firstChild.type!==schema.nodes.memo_image)return;
      items.push(Decoration.node(pos,pos+node.nodeSize,{class:'image-paragraph'}));
      const caption=node.firstChild.attrs.caption;
      items.push(Decoration.widget(pos+node.nodeSize,(view,getPosition)=>{
        const button=document.createElement('button');
        button.type='button';button.className='writing-image-caption writing-caption-edit';
        button.textContent=caption||'添加图片说明';button.dataset.empty=String(!caption);
        button.setAttribute('aria-label',caption?'编辑图片说明':'添加图片说明');
        button.onclick=()=>view.nodeDOM(getPosition()-2)?.dispatchEvent(new Event('writing-edit-caption'));
        return button;
      },{side:-1,key:'caption-'+caption,stopEvent:()=>true}));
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
    if(anchor&&incoming&&['math','footnote'].includes(kind)&&document.body.classList.contains('long-writing')){
      return editWritingField(anchor,{label:kind==='math'?'编辑公式':'编辑脚注',value:incoming.attrs.body,
        preview:kind==='math'?(root,value)=>{validateStructure('math',value);paintBlock(root,'math',value);root.classList.add('writing-inline-preview');}:undefined,
        apply:body=>{
        if(!body)throw Error('请输入内容');
        validateStructure(kind,body);
        return apply(body);
      },onClose:()=>view.focus()});
    }
    structureDialog(kind,{body:incoming?.attrs.body||existingLink?.href,text:linkText},apply,()=>view.focus());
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
  const bindings={
    'Mod-z':undo,'Mod-y':redo,'Mod-Shift-z':redo,
    'Mod-b':toggleMark(schema.marks.strong),'Mod-B':toggleMark(schema.marks.strong),'Mod-u':toggleMark(schema.marks.underline),'Mod-U':toggleMark(schema.marks.underline),'Mod-i':toggleMark(schema.marks.em),'Mod-Shift-h':toggleMark(schema.marks.highlight),
    'Mod-Shift-7':()=>api.command('number'),'Mod-Shift-8':()=>api.command('list'),
    Enter:chainCommands(clearBoldAndUnderlineOnEnter),Tab:chainCommands(goToNextCell(1),indentCode(1),sinkListItem(schema.nodes.task_item),sinkListItem(schema.nodes.list_item)),'Shift-Tab':chainCommands(goToNextCell(-1),indentCode(-1),liftListItem(schema.nodes.task_item),liftListItem(schema.nodes.list_item)),Backspace:chainCommands(deleteEmptyLineNearImage(-1),deleteTextAroundImages(-1),selectImageWhenNothingDeletable(-1)),Delete:chainCommands(deleteEmptyLineNearImage(1),deleteTextAroundImages(1),selectImageWhenNothingDeletable(1)),
  };
  view=new EditorView({mount:element},{
    state:EditorState.create({schema,plugins:[history(),keymap(bindings),inputRules({rules:[highlightInputRule,new InputRule(/\*\*([^*\s][^*]*)\*\*$/,inlineMark('strong')),new InputRule(/~~([^~]+)~~$/,inlineMark('strike')),new InputRule(/(?<!\*)\*([^*\s][^*\n]*)\*$/,inlineMark('em')),new InputRule(/`([^`\n]+)`$/,inlineMark('code')),ruleInput,textblockTypeInputRule(/^(#{1,6})\s$/,schema.nodes.heading,match=>({level:match[1].length})),wrappingInputRule(/^\s*([-+*])\s$/,schema.nodes.bullet_list),wrappingInputRule(/^(\d+)\.\s$/,schema.nodes.ordered_list,match=>({order:+match[1]})),wrappingInputRule(/^>\s$/,schema.nodes.blockquote),tableInput,textblockTypeInputRule(/^```([a-zA-Z0-9_+-]{0,40})\s$/,schema.nodes.code_block,match=>({language:match[1]}))]}),keymap(baseKeymap),decorations,imageParagraphs,hintPlugin,searchPlugin,tableEditing()]}),
    attributes:{role:'textbox','aria-label':'记录想法','aria-multiline':'true',spellcheck:'false'},
    nodeViews:{...structureViews,memo_image:(node,_view,getPos)=>{const dom=document.createElement('img');dom.className='editor-inline-image';dom.src=options.imageSource?.(node.attrs.index)||'';dom.alt=node.attrs.caption||'笔记图片';dom.draggable=true;
const editCaption=()=>{
 if(!editable||!document.body.classList.contains('long-writing'))return;
 const pos=getPos(),original=view.state.doc;
 editWritingField(dom,{label:'图片说明',value:node.attrs.caption,apply:caption=>{
  if(!editable||view.state.doc!==original)return false;
  return commitStructure(view.state.tr.setNodeMarkup(pos,undefined,{...node.attrs,caption}));
 },onClose:()=>view.focus()});
};
dom.addEventListener('dblclick',event=>{if(editable&&document.body.classList.contains('long-writing')){event.preventDefault();event.stopPropagation();editCaption();}});
dom.addEventListener('writing-edit-caption',editCaption);
return {dom};},memo_reference:node=>{const dom=document.createElement('span');dom.className='editor-reference-preview';dom.contentEditable='false';dom.setAttribute('role','img');dom.setAttribute('aria-label','引用笔记 '+node.attrs.id);const arrow=document.createElement('span');arrow.className='editor-reference-arrow';arrow.innerHTML=window.memoIcons?.linkedMemo||'↖';const label=document.createElement('span');label.className='editor-reference-label';label.textContent=node.attrs.id;dom.append(arrow,label);return {dom};},task_item:(node,_view,getPos)=>{const dom=document.createElement('li'),button=document.createElement('button'),contentDOM=document.createElement('div');button.type='button';button.className='writing-task-check';button.contentEditable='false';button.setAttribute('aria-label','标记任务完成');button.addEventListener('mousedown',event=>event.preventDefault());button.addEventListener('click',()=>{if(!editable)return;const pos=getPos(),current=view.state.doc.nodeAt(pos);if(current?.type!==schema.nodes.task_item)return;view.dispatch(closeHistory(view.state.tr.setNodeMarkup(pos,undefined,{checked:!current.attrs.checked})));view.dispatch(closeHistory(view.state.tr));});dom.append(button,contentDOM);const update=next=>{if(next.type!==schema.nodes.task_item)return false;dom.dataset.taskItem='true';dom.dataset.checked=String(next.attrs.checked);button.setAttribute('aria-pressed',String(next.attrs.checked));button.setAttribute('aria-label',next.attrs.checked?'标记任务未完成':'标记任务完成');return true;};update(node);return {dom,contentDOM,update};}},
    editable:()=>editable,
    transformPastedHTML:html=>window.MemoMarkup.clean(html,{images:true,tables:options.preserveTablesOnPaste===true}),
    handlePaste:(_view,event,slice)=>{
      const data=event.clipboardData;if(!data)return false;
      if(slice&&!pasteFits(_view.state.tr.replaceSelection(slice)))return true;
      const files=[...data.files],text=data.getData('text/plain'),html=data.getData('text/html'),isWord=/microsoft-com:office/i.test(html),asPlain=plainPaste;plainPaste=false;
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
      if(imageFiles.length){options.onFiles?.(imageFiles);return true;}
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
      copy:(_view,event)=>{
        if(_view.state.selection.empty||!event.clipboardData)return false;
        const holder=document.createElement('div');
        holder.append(DOMSerializer.fromSchema(schema).serializeFragment(_view.state.selection.content().content));
        const source=holder.innerHTML;
        if(!/<[^>]+>/.test(source)||!source.trim())return false;
        event.clipboardData.setData('text/html',copyHTML(source));
        event.clipboardData.setData('text/plain',copyPlainText(source));
        event.preventDefault();
        return true;
      },
      compositionend:()=>{setTimeout(()=>{if(!view.isDestroyed)options.onSelection?.();},0);return false;}
    },
    dispatchTransaction:transaction=>{const result=view.state.applyTransaction(transaction);view.updateState(result.state);if(transaction.selectionSet)element.dispatchEvent(new Event('writing-selection-change'));syncEmpty();if(result.transactions.some(tr=>tr.docChanged))element.dispatchEvent(new CustomEvent('writing-document-change'));if(result.transactions.some(tr=>tr.docChanged)||transaction.getMeta(searchPlugin)!==undefined)element.dispatchEvent(new CustomEvent('writing-search-change'));if(!ready||transaction.getMeta(hintPlugin)!==undefined||transaction.getMeta(searchPlugin)!==undefined&&!transaction.docChanged)return;if(result.transactions.some(tr=>tr.docChanged))options.onChange?.();else options.onSelection?.();}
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
    selectedHTML(){const holder=document.createElement('div');holder.append(DOMSerializer.fromSchema(schema).serializeFragment(view.state.selection.content().content));return holder.innerHTML;},
    pasteText(text,selection){if(!editable||typeof text!=='string')return false;if(selection)this.restoreSelection(selection);const holder=document.createElement('div');for(const line of text.replace(/\r\n?/g,'\n').split('\n')){const paragraph=document.createElement('p');paragraph.textContent=line;holder.append(paragraph);}const tr=view.state.tr.replaceSelection(new Slice(parse(holder.innerHTML).content,0,0));if(!pasteFits(tr))return false;view.dispatch(closeHistory(tr).scrollIntoView());view.focus();return true;},
    selectedText(){const {from,to}=view.state.selection;return view.state.doc.textBetween(from,to,'\n','\ufffc');},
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
    setHTML(html,{history:record=false,resolveReferences=false}={}){const doc=resolveReferences?parseDocument(html||'<p></p>',options.resolveReference):parse(html||'<p></p>');if(doc.eq(view.state.doc))return;if(record)view.dispatch(view.state.tr.replaceWith(0,view.state.doc.content.size,doc.content).scrollIntoView());else{const next=EditorState.create({schema,doc,plugins:view.state.plugins});view.updateState(next);syncEmpty();element.dispatchEvent(new CustomEvent('writing-document-change'));options.onChange?.();}},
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
    command(name){if(!editable)return false;const mark={bold:'strong',underline:'underline',highlight:'highlight',italic:'em',strike:'strike',inlineCode:'code'}[name];if(mark)return run(toggleMark(schema.marks[mark]));const heading=/^heading([1-6])$/.exec(name);if(heading)return runHeading(Number(heading[1]));if(name==='quote'){const quote=schema.nodes.blockquote;const {$from}=view.state.selection;let active=false;for(let depth=$from.depth;depth>0;depth--){if($from.node(depth).type===quote){active=true;break;}}return run(active?lift:wrapIn(quote));}if(name==='list'||name==='number'){view.focus();const type=schema.nodes[name==='list'?'bullet_list':'ordered_list'],active=listAncestor();if(active?.node.type===type)return run(liftListItem(schema.nodes.list_item));if(active){view.dispatch(view.state.tr.setNodeMarkup(active.pos,type).scrollIntoView());return true;}return run(wrapInList(type));}if(name==='table')return api.insertTable(3,3);if(name==='taskList')return api.taskList();if(name?.startsWith('table'))return api.tableCommand(name.slice(5));if(name==='codeblock'){const {$from,from,to}=view.state.selection;let atom=false;view.state.doc.nodesBetween(from,to,node=>{if(['memo_image','memo_reference'].includes(node.type.name))atom=true;});if(atom){options.onMessage?.('请选择不含图片或笔记引用的文字段落');return false;}return run(setBlockType($from.parent.type===schema.nodes.code_block?schema.nodes.paragraph:schema.nodes.code_block));}if(name==='rule')return api.insertHTML('<hr><p></p>');if(name==='undo')return run(undo);if(name==='redo')return run(redo);if(name==='paragraph')return run(setBlockType(schema.nodes.paragraph));return false;},
    isActive(name){const mark=schema.marks[{bold:'strong',underline:'underline',highlight:'highlight',italic:'em',strike:'strike',inlineCode:'code'}[name]];if(mark){const {empty,from,to,$from}=view.state.selection;return empty?!!mark.isInSet(view.state.storedMarks||$from.marks()):view.state.doc.rangeHasMark(from,to,mark);}const heading=/^heading([1-6])$/.exec(name);if(heading||name==='paragraph'){const parent=view.state.selection.$from.parent;return heading?parent.type===schema.nodes.heading&&parent.attrs.level===Number(heading[1]):parent.type===schema.nodes.paragraph;}if(name==='quote'){const {$from}=view.state.selection;for(let depth=$from.depth;depth>0;depth--){if($from.node(depth).type===schema.nodes.blockquote)return true;}return false;}if(name==='taskList'){const {$from}=view.state.selection;for(let depth=$from.depth;depth>0;depth--)if($from.node(depth).type===schema.nodes.task_list)return true;return false;}if(name==='codeblock')return view.state.selection.$from.parent.type===schema.nodes.code_block;if(name==='list'||name==='number')return listAncestor()?.node.type===schema.nodes[name==='list'?'bullet_list':'ordered_list'];return false;},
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
    insertReference(memo,range){if(!editable||!validId(memo.id))return;view.focus();const from=range?.from??view.state.selection.from,to=range?.to??view.state.selection.to,node=schema.nodes.memo_reference.create({id:memo.id,label:referenceLabel(memo)});let tr=view.state.tr.replaceWith(from,to,node).insertText(' ',from+1);tr=tr.setSelection(TextSelection.create(tr.doc,from+2)).setStoredMarks([]);view.dispatch(tr.scrollIntoView());},
    getReferenceIds(){return window.MemoCore.memoIds(textOf(view.state.doc));},
    removeReference(id){const ranges=[];view.state.doc.descendants((node,pos)=>{if(node.type.name==='memo_reference'){if(node.attrs.id===id)ranges.push([pos,pos+node.nodeSize]);return false;}if(!node.isTextblock)return;const {text,positions}=inlineSnapshot(node,pos);for(const match of text.matchAll(/https?:\/\/[^\s<>\ufffc]+|(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]+/g)){if(window.MemoCore.memoIdFromToken(match[0])===id)ranges.push([positions[match.index],positions[match.index+match[0].length-1]+1]);}});const merged=[];for(const [from,to]of ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){const last=merged.at(-1);if(last&&from<=last[1])last[1]=Math.max(last[1],to);else merged.push([from,to]);}let tr=view.state.tr;for(const [from,to]of merged.reverse())tr=tr.delete(from,to);if(tr.docChanged)view.dispatch(closeHistory(tr));},
    isComposing:()=>view.composing,
    destroy:()=>view.destroy()
  };
  element.memoEditor=api;
  return api;
}
function prepareImages(html,images){const holder=document.createElement('div');holder.innerHTML=window.MemoMarkup.clean(html||'<p></p>',{images:true,tables:true});const used=new Set();holder.querySelectorAll('img[data-image-index]').forEach(image=>{const index=Number(image.dataset.imageIndex);if(index>=images.length||used.has(index)){image.remove();return;}used.add(index);});images.forEach((_,index)=>{if(used.has(index))return;const p=document.createElement('p'),image=document.createElement('img');image.dataset.imageIndex=String(index);p.append(image);holder.append(p);});return holder.innerHTML;}
function imageDocument(editor,images){const holder=document.createElement('div');holder.innerHTML=editor.getHTML();const result=[];holder.querySelectorAll('img[data-image-index]').forEach(image=>{const index=Number(image.dataset.imageIndex),src=images[index];if(!src){image.remove();return;}image.dataset.imageIndex=String(result.length);result.push(src);});return {html:holder.innerHTML,images:result};}
function formatIcon(name){
  const formatPaths={
    paragraph:'M3 4.5h12M3 7.5h12M3 10.5h12M3 13.5h8',
    heading1:'M3 4v10M9 4v10M3 9h6M12 7l2-1.5V14M12.5 14h3',
    heading2:'M3 4v10M9 4v10M3 9h6M11.5 8a2 2 0 1 1 3.7 1L11.5 14h4',
    heading3:'M3 4v10M9 4v10M3 9h6M11.5 6h4l-2.2 3.5h.4a2.25 2.25 0 0 1 0 4.5h-2.2',
    bold:'M5 3.5v11h4.5a2.8 2.8 0 0 0 0-5.6H5m0-5.4h4a2.7 2.7 0 0 1 0 5.4H5',
    italic:'M8 4h6M4 14h6M11.5 4l-5 10',
    underline:'M4.5 3.5v5a4.5 4.5 0 0 0 9 0v-5M3.5 15h11',
    strike:'M12.5 5.5c-.6-1.5-2-2.2-3.8-2.2-2 0-3.5 1-3.5 2.7 0 1.2.9 1.9 2.3 2.3M4.5 12.5c.8 1.5 2.3 2.2 4.2 2.2 2.2 0 3.7-1.1 3.7-2.8 0-1-.7-1.8-2-2.2M2.5 9h13',
    highlight:'M5 3.5v4l2 3.5h4l2-3.5v-4M6 6.5h6M7 11v3.5l4-1.5V11'
  };
  Object.assign(formatPaths,{table:'M2.5 3.5h13v11h-13zM2.5 7h13M2.5 11h13M6.5 3.5v11M11 3.5v11'});
  Object.assign(formatPaths,{heading4:'M3 4v10M9 4v10M3 9h6M14 6l-3 5h5M14.5 6v8',heading5:'M3 4v10M9 4v10M3 9h6M15.5 6h-4v4h2a2 2 0 0 1 0 4h-2',heading6:'M3 4v10M9 4v10M3 9h6M15 6c-4 0-4 8-1 8a2 2 0 1 0-2-2',inlineCode:'M6 5 2 9l4 4M12 5l4 4-4 4M10 3 8 15',codeblock:'M2.5 3.5h13v11h-13zM7 7l-2 2 2 2M11 7l2 2-2 2',rule:'M3 9h12'});
  const contextPaths={list:'M6.5 5h9M6.5 9h9M6.5 13h9M3 5h.01M3 9h.01M3 13h.01',number:'M3 5h1.2v6M2.6 11h2.4M6.5 5h9M6.5 9h9M6.5 13h9',taskList:'M2.5 3.5h4v4h-4zM3.5 5.5l1 1 2-2M9 5.5h6M2.5 10.5h4v4h-4zM9 12.5h6',quote:'M4 4.5h4.5c-1.5 1-2 2.3-2 3.8M4 10.7h4.5c-1.5 1-2 2.3-2 3.8M10.5 4.5H15M10.5 10.7H15',clear:'M4.5 4.5l9 9M13.5 4.5l-9 9'};
  Object.assign(contextPaths,{cut:'M3 4l12 10M15 4L3 14M4 15a1 1 0 1 0 0 .01M14 15a1 1 0 1 0 0 .01',copy:'M6 4h8v10H6zM4 6H3v10h9v-1',paste:'M6 4H4v11h10V4h-2M6 3h6v3H6zM7 9h4M7 12h4',undo:'M7 5L3 9l4 4M3 9h7a4 4 0 0 1 4 4',redo:'M11 5l4 4-4 4M15 9H8a4 4 0 0 0-4 4'});
  const path=contextPaths[name]||formatPaths[name];
  return path?'<svg aria-hidden="true" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>':window.memoIcons[name==='number'?'ordered':name]||'';
}
function createFormatMenu(element,editor,{menu,enabled=()=>true,onOpen=()=>{},onFormat=()=>{},onMarkdown,getDocument,getImages,onClipboard,onCopyAs,onReadClipboardText,navigationEnabled=enabled,outlineEditor=editor,searchEditor=editor,beforeOpenWriting=()=>Promise.resolve(),onRename=()=>editor}={}){
  if(!menu){menu=document.createElement('div');menu.id='noteContextMenu';menu.hidden=true;for(const [name,label]of [['paragraph','正文'],['heading1','一级标题'],['heading2','二级标题'],['heading3','三级标题'],['bold','加粗'],['italic','斜体'],['underline','下划线'],['strike','删除线'],['highlight','高亮'],['list','无序列表'],['number','有序列表'],['quote','引用'],['clear','清除格式']]){const button=document.createElement('button');button.type='button';button.dataset.format=name;button.title=label;button.setAttribute('aria-label',label);menu.append(button);}document.body.append(menu);}
  for(const [name,label]of [['heading4','四级标题'],['heading5','五级标题'],['heading6','六级标题'],['inlineCode','行内代码'],['codeblock','代码块'],['rule','分隔线'],['table','插入表格']])if(!menu.querySelector('[data-format='+name+']')){const b=document.createElement('button');b.type='button';b.dataset.format=name;b.title=label;b.setAttribute('aria-label',label);menu.insertBefore(b,menu.querySelector('[data-format=clear]'));}
  if(!menu.querySelector('[data-format=taskList]')){const b=document.createElement('button');b.type='button';b.dataset.format='taskList';b.title='任务列表';b.setAttribute('aria-label','任务列表');menu.insertBefore(b,menu.querySelector('[data-format=clear]'));}
  if(!menu.querySelector('[data-format=link]')){const b=document.createElement('button');b.type='button';b.dataset.format='link';b.title='链接（Ctrl+K）';b.setAttribute('aria-label','链接');b.innerHTML=window.memoIcons.link||window.memoIcons.linkedMemo||'链接';menu.insertBefore(b,menu.querySelector('[data-format=clear]'));}
  const linkDialog=document.createElement('dialog');linkDialog.className='writing-link-dialog';linkDialog.setAttribute('aria-label','编辑链接');linkDialog.innerHTML='<form><label>链接地址<input name=href type=url autocomplete=off placeholder="https://"></label><p role=status></p><div><button type=button data-remove>移除链接</button><button type=button data-cancel>取消</button><button type=submit class=primary-button>确定</button></div></form>';document.body.append(linkDialog);let linkSelection;
  const selectionLabel=document.createElement('p');selectionLabel.className='writing-link-selection';
  linkDialog.querySelector('label').before(selectionLabel);
  const openLink=()=>{if(!enabled())return;hide();linkSelection=editor.getSelection();selectionLabel.textContent=editor.selectedText()?'所选文字：'+editor.selectedText():'未选中文字，将插入链接地址';linkDialog.querySelector('[data-remove]').hidden=!editor.getLink();linkDialog.querySelector('input').value=editor.getLink()?.href||'';linkDialog.querySelector('[role=status]').textContent='';linkDialog.showModal();linkDialog.querySelector('input').focus();};
  const closeLink=()=>{linkDialog.close();editor.restoreSelection(linkSelection);editor.focus();};
  linkDialog.querySelector('[data-cancel]').onclick=closeLink;linkDialog.addEventListener('cancel',e=>{e.preventDefault();closeLink();});
  linkDialog.querySelector('form').onsubmit=e=>{e.preventDefault();const href=linkDialog.querySelector('input').value.trim();if(!enabled())return;if(!safeLink(href)){linkDialog.querySelector('[role=status]').textContent='请输入有效的 http、https 或 mailto 链接';return;}editor.restoreSelection(linkSelection);editor.setLink(href);linkDialog.close();onFormat();};
  linkDialog.querySelector('[data-remove]').onclick=()=>{editor.restoreSelection(linkSelection);editor.setLink('');linkDialog.close();onFormat();};
  element.addEventListener('keydown',e=>{if(enabled()&&!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openLink();}});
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
  if(mode){
    const format=document.createElement('details');
    format.className='writing-quick-format';
    const trigger=document.createElement('summary');
    trigger.innerHTML='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M2 5V3h10v2M7 3v14M4 17h6M12 10V8h6v2M15 8v9"/></svg>';trigger.title='段落与插入';trigger.setAttribute('aria-label','段落与插入');
    const actions=document.createElement('div');
    format.append(trigger,actions);
    const groups=[
      [['paragraph','正文'],...Array.from({length:6},(_,i)=>['heading'+(i+1),'标题 '+(i+1)])],
      [['bold','加粗'],['italic','斜体'],['underline','下划线'],['strike','删除线'],['highlight','高亮'],['inlineCode','行内代码']],
      [['list','项目列表'],['number','编号列表'],['taskList','待办列表'],['quote','引用']],
      [['link','链接'],['image','图片'],['table','表格'],['codeblock','代码块'],['math','公式'],['footnote','脚注'],['rule','分隔线'],['linkref','链接引用'],['toc','内容目录'],['yaml','文稿元数据']]
    ];
    for(const commands of groups){
      const group=document.createElement('div');
      for(const [command,label] of commands){
        const button=document.createElement('button');
        button.type='button';button.textContent=label;button.dataset.quickFormat=command;
        button.onclick=()=>{
          if(!enabled())return;
          format.open=false;
          if(command==='link')openLink();
          else if(command==='image')element.dispatchEvent(new CustomEvent('writing-insert-image',{bubbles:true}));
          else if(command==='table')openTablePicker();
          else if(['math','footnote','linkref','toc','yaml'].includes(command))editor.insertStructure(command);
          else{editor.command(command);onFormat();editor.focus();}
        };
        group.append(button);
      }
      actions.append(group);
    }
    mode.before(format);
    const sync=()=>{
      for(const button of actions.querySelectorAll('[data-quick-format]')){
        const command=button.dataset.quickFormat;
        if(!['image','table','math','footnote','rule','linkref','toc','yaml'].includes(command))button.setAttribute('aria-pressed',String(editor.isActive(command)));
      }
      format.hidden=!document.body.classList.contains('long-writing')||!enabled();if(format.hidden)format.open=false;};
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
    element.addEventListener('writing-document-change',sync);
    element.addEventListener('writing-selection-change',sync);
    document.addEventListener('pointerdown',event=>{if(!format.contains(event.target))format.open=false;});
    format.addEventListener('keydown',event=>{
      if(event.isComposing||event.keyCode===229)return;
      if(['ArrowLeft','ArrowRight'].includes(event.key)&&format.open){
        const button=document.activeElement;
        if(button.matches('[data-quick-format]')){
          event.preventDefault();
          (event.key==='ArrowLeft'?button.previousElementSibling:button.nextElementSibling)?.focus();
        }
        return;
      }
      if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
        const buttons=[...actions.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
        event.preventDefault();format.open=true;
        const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:event.key==='ArrowDown'?(index+1)%buttons.length:(index<=0?buttons.length:index)-1;
        buttons[next]?.focus();
      }
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();format.open=false;trigger.focus();}});
    sync();
  }
  createOutline(element,outlineEditor,{enabled:navigationEnabled,beforeOpenWriting});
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

  if(onMarkdown&&getDocument&&mode)createDocumentTools(element,editor,{toolPanel,enabled,navigationEnabled,onMarkdown,getDocument,getImages});
  menu.classList.add('writing-context-menu');menu.setAttribute('role','toolbar');menu.setAttribute('aria-label','文字格式');
  const copyPasteRow=document.createElement('div');copyPasteRow.className='context-copy-row';copyPasteRow.setAttribute('role','group');copyPasteRow.setAttribute('aria-label','复制与粘贴为');
  const copyPasteButton=document.createElement('button');copyPasteButton.type='button';copyPasteButton.className='context-submenu';copyPasteButton.dataset.writingAction='copyAs';copyPasteButton.setAttribute('aria-haspopup','true');copyPasteButton.setAttribute('aria-expanded','false');copyPasteButton.innerHTML='<span class="context-copy-label">复制／粘贴为…</span><span class="context-arrow" aria-hidden="true">▸</span>';
  const copyAs=document.createElement('button');copyAs.type='button';copyAs.dataset.writingAction='copyAsMarkdown';copyAs.innerHTML='复制为 Markdown <span class=hint>Ctrl+Shift+C</span>';
  const copyAsHTML=document.createElement('button');copyAsHTML.type='button';copyAsHTML.dataset.writingAction='copyAsHTML';copyAsHTML.innerHTML='复制为 HTML 代码';
  const copyAsPlain=document.createElement('button');copyAsPlain.type='button';copyAsPlain.dataset.writingAction='copyAsPlain';copyAsPlain.innerHTML='复制内容并简化格式';
  const pastePlain=document.createElement('button');pastePlain.type='button';pastePlain.dataset.writingAction='pastePlain';pastePlain.innerHTML='粘贴为纯文本 <span class=hint>Ctrl+Shift+V</span>';
  copyPasteRow.append(copyAs,copyAsHTML,copyAsPlain,pastePlain);
  const copyAsWrap=document.createElement('div');copyAsWrap.className='context-submenu-group';copyAsWrap.append(copyPasteButton,copyPasteRow);menu.append(copyAsWrap);
  const insertWrap=document.createElement('div');insertWrap.className='context-submenu-group';
  const insertButton=document.createElement('button');insertButton.type='button';insertButton.className='context-submenu';insertButton.dataset.writingAction='insertMenu';insertButton.setAttribute('aria-haspopup','true');insertButton.setAttribute('aria-expanded','false');insertButton.innerHTML='<span class="context-copy-label">插入</span><span class="context-arrow" aria-hidden="true">▸</span>';
  const insertRow=document.createElement('div');insertRow.className='context-copy-row';insertRow.setAttribute('role','group');insertRow.setAttribute('aria-label','插入');
  const insertItems=[['image','图像','Ctrl+Shift+I'],['footnote','脚注',''],['linkref','链接引用',''],['rule','水平分割线',''],['table','表格','Ctrl+T'],['codeblock','代码块','Ctrl+Shift+K'],['math','公式块',''],['toc','内容目录',''],['frontmatter','YAML Front Matter','']];
  for(const [action,label,hint]of insertItems){const b=document.createElement('button');b.type='button';b.dataset.insertItem=action;b.innerHTML=label+(hint?' <span class=hint>'+hint+'</span>':'');insertRow.append(b);}
  insertRow.append(document.createComment(''));
  insertWrap.append(insertButton,insertRow);
  const paragraphWrap=document.createElement('div');paragraphWrap.className='context-submenu-group';
  const paragraphButton=document.createElement('button');paragraphButton.type='button';paragraphButton.className='context-submenu';paragraphButton.dataset.writingAction='paragraphMenu';paragraphButton.setAttribute('aria-haspopup','true');paragraphButton.setAttribute('aria-expanded','false');paragraphButton.innerHTML='<span class="context-copy-label">段落</span><span class="context-arrow" aria-hidden="true">▸</span>';
  const paragraphRow=document.createElement('div');paragraphRow.className='context-copy-row';paragraphRow.setAttribute('role','group');paragraphRow.setAttribute('aria-label','段落');
  for(const level of [1,2,3,4,5,6]){const b=document.createElement('button');b.type='button';b.dataset.format='heading'+level;b.textContent=level+' 级标题';paragraphRow.append(b);}
  const paragraphItem=document.createElement('button');paragraphItem.type='button';paragraphItem.dataset.format='paragraph';paragraphItem.textContent='段落';paragraphRow.append(paragraphItem);
  paragraphWrap.append(paragraphButton,paragraphRow);
  const above=document.createElement('button');above.type='button';above.innerHTML='<span class="context-copy-label">段落（上方）</span>';above.title='在上方插入空段落';above.onclick=e=>{e.stopPropagation();editor.insertParagraph?.('before');hide();};
  const below=document.createElement('button');below.type='button';below.innerHTML='<span class="context-copy-label">段落（下方）</span>';below.title='在下方插入空段落';below.onclick=e=>{e.stopPropagation();editor.insertParagraph?.('after');hide();};
  const insertExtra=document.createElement('div');insertExtra.className='context-copy-separator';insertExtra.append(above,below);
  insertRow.append(insertExtra);
  if(onClipboard&&!menu.querySelector('[data-edit-action]')){const row=document.createElement('div');row.className='context-edit-row';for(const [name,label]of [['cut','剪切'],['copy','复制'],['paste','粘贴'],['undo','撤销'],['redo','重做']]){const button=document.createElement('button');button.type='button';button.dataset.editAction=name;button.title=label;button.setAttribute('aria-label',label);button.innerHTML=formatIcon(name);row.append(button);}menu.prepend(row);const separator=document.createElement('span');separator.className='context-separator';separator.setAttribute('aria-hidden','true');row.after(separator);}
  const formatRow=document.createElement('div');formatRow.className='context-format-row';formatRow.setAttribute('role','group');formatRow.setAttribute('aria-label','格式');
  for(const name of ['bold','italic','inlineCode','link','quote','list','number','taskList']){const source=menu.querySelector('[data-format='+name+']');if(source)formatRow.append(source);}
  for(const name of ['heading1','heading2','heading3','heading4','heading5','heading6','codeblock','rule','table']){const source=menu.querySelector('[data-format='+name+']');if(source)source.remove();}
  menu.prepend(formatRow);
  const extrasRow=document.createElement('div');extrasRow.className='context-more-row';
  for(const selector of ['[data-writing-action=codeLanguage]','[data-writing-action=copyCode]']){const button=menu.querySelector(selector);if(button)extrasRow.append(button);}
  for(const name of ['underline','strike','highlight']){const source=menu.querySelector('[data-format='+name+']');if(source){source.dataset.moreFormat='true';extrasRow.append(source);}}
  const clearSource=menu.querySelector('[data-format=clear]');if(clearSource){clearSource.dataset.moreFormat='true';extrasRow.append(clearSource);}
  let moreWrap=null;
  if(extrasRow.children.length){moreWrap=document.createElement('div');moreWrap.className='context-submenu-group';const moreButton=document.createElement('button');moreButton.type='button';moreButton.className='context-submenu';moreButton.dataset.writingAction='moreMenu';moreButton.setAttribute('aria-haspopup','true');moreButton.setAttribute('aria-expanded','false');moreButton.innerHTML='<span class="context-copy-label">更多</span><span class="context-arrow" aria-hidden="true">▸</span>';const moreRow=document.createElement('div');moreRow.className='context-copy-row';moreRow.append(...[...extrasRow.children].map(b=>{const label=document.createElement('span');label.className='more-label';label.textContent=b.getAttribute('aria-label')||b.title||'';b.replaceChildren(label);return b;}));moreWrap.append(moreButton,moreRow);}
  for(const b of menu.querySelectorAll('[data-format]'))b.title=b.getAttribute('aria-label')||b.title;
  for(const b of formatRow.querySelectorAll('[data-format]'))b.innerHTML=formatIcon(b.dataset.format);
  {
    menu.replaceChildren();
    const editRow=document.createElement('div');editRow.className='context-edit-row';editRow.setAttribute('role','group');editRow.setAttribute('aria-label','编辑');
    for(const [name,label]of [['cut','剪切'],['copy','复制'],['paste','粘贴'],['undo','撤销'],['redo','重做']]){const button=document.createElement('button');button.type='button';button.dataset.editAction=name;button.title=label;button.setAttribute('aria-label',label);button.innerHTML=formatIcon(name);editRow.append(button);}
    const separator=()=>{const node=document.createElement('span');node.className='context-separator';node.setAttribute('aria-hidden','true');return node;};
    menu.append(editRow,separator(),copyAsWrap,separator(),formatRow,separator(),paragraphWrap,insertWrap);
    if(moreWrap)menu.append(moreWrap);
  }
  const groups=[...menu.querySelectorAll('.context-submenu-group')];
  const openGroup=group=>{
    for(const other of groups){
      other.dataset.open=String(other===group);
      other.querySelector('.context-submenu').setAttribute('aria-expanded',other.dataset.open);
    }
    if(!group)return;
    const row=group.querySelector('.context-copy-row');
    row.style.left='100%';row.style.right='auto';row.style.top='0';
    const rect=row.getBoundingClientRect(),parent=group.getBoundingClientRect();
    if(rect.right>innerWidth-8&&parent.left>=rect.width+8){row.style.left='auto';row.style.right='100%';}
    else if(rect.right>innerWidth-8)row.style.left=Math.max(8-parent.left,innerWidth-8-rect.width-parent.left)+'px';
    row.style.top=Math.max(8-parent.top,Math.min(0,innerHeight-8-rect.height-parent.top))+'px';
  };
  for(const group of groups){
    const trigger=group.querySelector('.context-submenu');
    trigger.addEventListener('pointerenter',()=>openGroup(group));
    trigger.addEventListener('click',event=>{event.stopPropagation();openGroup(group);});
  }
  const hide=()=>{menu.hidden=true;openGroup(null);};
  const show=(x,y,keyboard=false)=>{if(!enabled())return;onOpen();menu.hidden=false;for(const b of menu.querySelectorAll('[data-format]'))b.setAttribute('aria-pressed',String(editor.isActive(b.dataset.format)));const {anchor,head}=editor.getSelection();
  for(const button of menu.querySelectorAll('[data-edit-action=cut],[data-edit-action=copy],[data-writing-action=copyAsMarkdown],[data-writing-action=copyAsHTML],[data-writing-action=copyAsPlain]'))button.disabled=anchor===head;
  menu.querySelector('[data-edit-action=undo]').disabled=!editor.canUndo();
  menu.querySelector('[data-edit-action=redo]').disabled=!editor.canRedo();const r=menu.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x))+'px';menu.style.top=Math.max(8,Math.min(innerHeight-r.height-8,y))+'px';if(keyboard)menu.querySelector('button:not(:disabled)')?.focus();};
  menu.addEventListener('contextmenu',e=>e.preventDefault());menu.addEventListener('pointerdown',e=>e.preventDefault());
  menu.onclick=e=>{const b=e.target.closest('[data-format]');if(!b||!enabled())return;const name=b.dataset.format;if(name==='link'){openLink();return;}if(name==='clear'){editor.command('paragraph');for(const key of ['bold','italic','underline','strike','highlight','inlineCode'])if(editor.isActive(key))editor.command(key);}else editor.command(name);hide();onFormat();editor.focus();};
  menu.addEventListener('click',async e=>{
    const button=e.target.closest('[data-writing-action=copyAsMarkdown],[data-writing-action=copyAsHTML],[data-writing-action=copyAsPlain],[data-writing-action=pastePlain]');
    if(!button||!enabled())return;
    const action=button.dataset.writingAction,selection=editor.getSelection(),before=editor.getHTML();
    hide();
    try{
      if(action==='pastePlain'){
        const text=await onReadClipboardText?.();
        if(enabled()&&editor.getHTML()===before&&text)editor.pasteText(text,selection);
        return;
      }
      if(selection.anchor===selection.head)return;
      const doc=getDocument?.();
      const holder=document.createElement('div');holder.innerHTML=editor.selectedHTML();
      const all=document.createElement('div');all.innerHTML=doc.html;
      const mapping=new Map();[...all.querySelectorAll('img')].forEach((image,i)=>mapping.set(editor.getImageIndexes()[i],doc.images[Number(image.dataset.imageIndex)]));
      const images=[];
      holder.querySelectorAll('img[data-image-index]').forEach(image=>{
        const source=mapping.get(Number(image.dataset.imageIndex));
        if(!source){image.remove();return;}
        image.dataset.imageIndex=String(images.length);images.push(source);
      });
      const html=holder.innerHTML;
      const text=action==='copyAsMarkdown'?window.MemoMarkdown.toMarkdown(html,{images}):action==='copyAsHTML'?html:editor.selectedText();
      await onCopyAs?.({text});editor.focus();
    }catch(error){element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'剪贴板操作失败：'+error.message}));}
  });
  menu.addEventListener('click',e=>{const item=e.target.closest('[data-insert-item]');if(!item||!enabled())return;const action=item.dataset.insertItem;hide();let done=true;switch(action){
    case 'image':element.dispatchEvent(new CustomEvent('writing-insert-image',{bubbles:true}));return;
    case 'footnote':case 'linkref':case 'math':case 'toc':editor.insertStructure(action);return;
    case 'frontmatter':editor.insertStructure('yaml');return;
    default:done=editor.command(action);
  }if(done===false){element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:'当前光标位置无法插入该项'}));}onFormat();editor.focus();});
  menu.addEventListener('click',e=>{const action=e.target.closest('[data-edit-action]')?.dataset.editAction;if(!action||!enabled())return;hide();editor.focus();if(action==='undo'||action==='redo'){editor.command(action);onFormat();return;}Promise.resolve(onClipboard(action)).catch(error=>element.dispatchEvent(new CustomEvent('writing-message',{bubbles:true,detail:action+'失败：'+error.message})));});
  element.addEventListener('mousedown',e=>{if(e.button===2&&enabled()&&editor.selectionRect())e.preventDefault();},true);
  element.addEventListener('contextmenu',e=>{if(!enabled()){hide();return;}e.preventDefault();e.stopImmediatePropagation();show(e.clientX,e.clientY);},true);
  element.addEventListener('keydown',e=>{if(enabled()&&(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey)){e.preventDefault();const r=editor.caretRect();show(r.left,r.bottom,true);}});
  menu.addEventListener('keydown',e=>{
    const active=document.activeElement,row=active.closest('.context-copy-row'),group=active.closest('.context-submenu-group');
    if(e.key==='ArrowRight'&&active.matches('.context-submenu')){
      e.preventDefault();openGroup(group);group.querySelector('.context-copy-row button:not(:disabled)')?.focus();return;
    }
    if(e.key==='ArrowLeft'&&row){
      e.preventDefault();openGroup(null);group.querySelector('.context-submenu').focus();return;
    }
    const buttons=[...(row||menu).querySelectorAll('button:not(:disabled)')].filter(button=>button.getClientRects().length&&(!button.closest('.context-copy-row')||row));
    if(!buttons.length)return;
    const index=buttons.indexOf(active);
    let next;
    if(e.key==='ArrowDown'||e.key==='ArrowRight')next=(index+1)%buttons.length;
    if(e.key==='ArrowUp'||e.key==='ArrowLeft')next=(index+buttons.length-1)%buttons.length;
    if(e.key==='Home')next=0;
    if(e.key==='End')next=buttons.length-1;
    if(next!==undefined){e.preventDefault();buttons[next].focus();}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();e.stopImmediatePropagation();hide();editor.focus();}},true);
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))hide();},true);element.addEventListener('scroll',hide);window.addEventListener('resize',hide);
  return {menu,show,hide};
}

function createFontZoom(){
  let base=14,offset=0,preferred=null;
  const apply=()=>{const size=preferred??Math.max(13,Math.min(32,base+offset));document.body.style.setProperty('--memo-font-size',size+'px');document.body.style.setProperty('--memo-tag-font-size',Math.max(11,size-2)+'px');return size;};
  return {setSize(size){preferred=Math.max(13,Math.min(32,size));return apply();},reset(){preferred=null;offset=0;return apply();},setBase(size){base=size;return apply();},handle(event){if(event.isComposing||event.keyCode===229||!(event.ctrlKey||event.metaKey)||event.altKey)return false;let step=null;if(['+','='].includes(event.key)||['Equal','NumpadAdd'].includes(event.code))step=1;if(['-','_'].includes(event.key)||['Minus','NumpadSubtract'].includes(event.code))step=-1;const reset=event.key==='0'||['Digit0','Numpad0'].includes(event.code);if(step===null&&!reset)return false;event.preventDefault();event.stopImmediatePropagation();const current=preferred??base+offset;preferred=null;offset=reset?0:Math.max(13,Math.min(32,current+step))-base;const size=apply();document.dispatchEvent(new CustomEvent('writing-font-size-change',{detail:{size,reset}}));return true;}};
}

window.MemoMarkdown=WritingMarkdown;
window.MemoEditor={documentText:html=>textOf(parseDocument(html)),installReadingSettings,confirmDiscard,createSaveFailure,installWritingWindowControls,renderReadingStructures,createFontZoom,formatIcon,createFormatMenu,create,plainHTML,copyHTML,copyPlainText,referenceLabel,prepareImages,imageDocument,displayText:(html,resolveReference)=>textOf(parseDocument(html,resolveReference),true)};
