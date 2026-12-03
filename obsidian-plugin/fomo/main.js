'use strict';
const {Plugin,ItemView,Notice,MarkdownRenderer,PluginSettingTab,Setting,TFile,TFolder,FuzzySuggestModal,Modal}=require('obsidian');
const path=require('node:path'),nodeCrypto=require('node:crypto'),{startBridge}=require('./sync-bridge.cjs');
const {parseDocument,writeDocument}=require('./frontmatter.cjs');
const {imageDescriptor,validateImageDescriptors,recoverImage}=require('./image-assets.cjs');
const VIEW='fomo-cards-view';
function newComposerIdentity(){const created=new Date().toISOString(),id=created.slice(0,19).replace(/[-:T]/g,'')+'-'+nodeCrypto.randomBytes(8).toString('hex');return {id,created};}
const validFolder=value=>typeof value==='string'&&value.length>0&&!/[\\:*?"<>|\u0000-\u001f\u007f]/.test(value)&&value.split('/').every(part=>part&&!part.startsWith('.')&&!/[ .]$/.test(part)&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9]|conin\$|conout\$)(?:\..*)?$/i.test(part));
function composerDraftKey(vault,folder){const base=typeof vault.adapter?.getBasePath==='function'?vault.adapter.getBasePath():null;if(typeof base!=='string'||!base||!validFolder(folder))return null;return 'fomo-cards-compose:'+nodeCrypto.createHash('sha256').update(JSON.stringify([base,folder])).digest('hex');}
function inlineDraftKey(vault,folder,id){const scope=composerDraftKey(vault,folder);return scope&&validId(id)?scope+':inline:'+id:null;}
function readInlineDraft(storage,key,note){if(!key)return null;try{const draft=JSON.parse(storage.getItem(key)||'null');return draft?.id===note.id&&draft.created===note.created&&typeof draft.content==='string'?draft.content:null;}catch{return null;}}
function clearInlineDraft(storage,key,note,expected,addedImages=[]){
 if(!key)return;
 try{
  const stored=JSON.parse(storage.getItem(key)||'null');
  if(readInlineDraft(storage,key,note)===expected&&JSON.stringify(stored?.addedImages??[])===JSON.stringify(addedImages))storage.removeItem(key);
 }catch{}
}
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(id);
const validRefs=(refs,id)=>Array.isArray(refs)&&refs.length<=200&&refs.every(ref=>validId(ref)&&ref!==id)&&new Set(refs).size===refs.length;
const calendarDay=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
function noteMetadata(n){const refs=n.references||[];if(!validId(n.id)||!validRefs(refs,n.id))throw Error('引用元数据无效');const result={references:refs,imageAssets:validateImageDescriptors(n.imageAssets||[])};if(n.starred!==undefined&&typeof n.starred!=='boolean')throw Error('收藏元数据无效');result.starred=!!n.starred;for(const key of ['relatedTo','annotationOf'])if(n[key]!==undefined){if(!validId(n[key])||n[key]===n.id)throw Error('关联元数据无效');result[key]=n[key];}if(n.source!==undefined){if(!['direct','annotation','reflection','import'].includes(n.source))throw Error('来源元数据无效');result.source=n.source;}if(n.sourceSlug!==undefined){if(typeof n.sourceSlug!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(n.sourceSlug))throw Error('来源笔记标识无效');result.sourceSlug=n.sourceSlug;}return result;}
const parse=text=>{try{const document=parseDocument(text),fields=document.fields;if(!document.hasFrontmatter||!validId(fields.fomo_id)||!Number.isFinite(Date.parse(fields.fomo_created)))return null;const note={id:fields.fomo_id,created:fields.fomo_created,content:document.body,references:fields.fomo_references===undefined?[]:fields.fomo_references,imageAssets:validateImageDescriptors(fields.fomo_images===undefined?[]:fields.fomo_images),document};for(const [name,key] of [['fomo_starred','starred'],['fomo_related_to','relatedTo'],['fomo_annotation_of','annotationOf'],['fomo_source','source'],['fomo_source_slug','sourceSlug']])if(fields[name]!==undefined)note[key]=fields[name];noteMetadata(note);return note;}catch{return null;}};
const encode=(n,document=n.document)=>{const meta=noteMetadata(n),fields={fomo_id:n.id,fomo_created:n.created,...(meta.starred?{fomo_starred:true}:{}),...(meta.imageAssets.length?{fomo_images:meta.imageAssets}:{}),...(meta.references.length?{fomo_references:meta.references}:{}),...(meta.relatedTo?{fomo_related_to:meta.relatedTo}:{}),...(meta.annotationOf?{fomo_annotation_of:meta.annotationOf}:{}),...(meta.source?{fomo_source:meta.source}:{}),...(meta.sourceSlug?{fomo_source_slug:meta.sourceSlug}:{})};return writeDocument(document||parseDocument(''),fields,n.content);};
function filterNotes(notes,query,starredOnly){const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);return notes.filter(note=>(!starredOnly||note.starred)&&terms.every(term=>note.content.toLocaleLowerCase().includes(term)));}
function extractTags(text){return [...new Set([...text.matchAll(/(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]+|https?:\/\/[^\s<>\uFFFC]+|(?<![\p{L}\p{N}_/#])#[\p{L}\p{N}\p{Extended_Pictographic}\p{Emoji_Component}\u200D\uFE0F_\-/]+/gu)].filter(m=>m[0][0]==='#').map(m=>m[0].slice(1).replace(/\/+$/g,'').replace(/\/{2,}/g,'/')).filter(tag=>/^[\p{L}\p{N}\p{Extended_Pictographic}\p{Emoji_Component}\u200D\uFE0F_\-/]+(?:\/[\p{L}\p{N}\p{Extended_Pictographic}\p{Emoji_Component}\u200D\uFE0F_\-/]+)*$/u.test(tag)))];}
function relationsForNotes(notes,resolveLink,getLinks){
 const byId=new Map(),byKey=new Map(),byPath=new Map(),out=new Map(),incoming=new Map();
 for(const note of notes){if(byId.has(note.id))byId.set(note.id,null);else byId.set(note.id,note);for(const key of new Set([note.id,note.sourceSlug].filter(Boolean))){if(byKey.has(key)&&byKey.get(key)!==note)byKey.set(key,null);else if(!byKey.has(key))byKey.set(key,note);}if(note.file?.path)byPath.set(note.file.path,note);}
 for(const note of notes){
  if(byId.get(note.id)!==note)continue;
  const ids=new Set([...(note.references||[]),note.relatedTo,note.annotationOf,...Array.from(note.content.matchAll(/(?:fomo|writeboom|memo-flow):\/\/note\/([a-zA-Z0-9-]{1,100})(?![a-zA-Z0-9-])/g),m=>m[1])].filter(Boolean));
  for(const token of note.content.match(/https?:\/\/[^\s<>]+/g)||[]){const clean=token.replace(/[.,!?;:，。！？；：)）\]】}]+$/,''),match=/^https?:\/\/[^/\s]+\/mine\/\?(?:[^\s#]*&)?memo_id=([a-zA-Z0-9_-]{1,100})/.exec(clean);if(match)ids.add(match[1]);}
  if(typeof resolveLink==='function'&&typeof getLinks==='function'&&note.file?.path)for(const link of getLinks(note.file)||[]){if(typeof link?.link!=='string')continue;const linkpath=link.link.split('#',1)[0];if(!linkpath)continue;const resolved=resolveLink(linkpath,note.file.path),target=resolved&&byPath.get(resolved.path);if(target&&byId.get(target.id)===target)ids.add(target.id);}
  const targets=new Set();for(const id of ids){const target=byKey.get(id);if(!target||byId.get(target.id)!==target||target.id===note.id||targets.has(target.id))continue;targets.add(target.id);if(!out.has(note.id))out.set(note.id,[]);out.get(note.id).push(target);if(!incoming.has(target.id))incoming.set(target.id,[]);incoming.get(target.id).push(note);}
 }
 return {out,incoming};
}
function renderRelations(card,note,relations,app){
 for(const [label,items] of [['引用',relations.out.get(note.id)||[]],['被引用',relations.incoming.get(note.id)||[]]]){
  if(!items.length)continue;const group=card.createDiv({cls:'fomo-relations'});group.createEl('span',{text:label+' · '+items.length,cls:'fomo-relations-label'});
  for(const item of items){const button=group.createEl('button',{cls:'fomo-relation',text:referenceLabel(item),attr:{'aria-label':'打开关联笔记 '+referenceLabel(item)}});button.onclick=()=>app.workspace.getLeaf(false).openFile(item.file);}
 }
}
function referenceLabel(note){
 const excerpt=note.content.replace(/(?:fomo|writeboom|memo-flow):\/\/note\/[a-zA-Z0-9-]+/g,'').replace(/(^|\s)#[^\s#]+/g,'$1').replace(/\s+/g,' ').trim();
 return '↗ '+new Date(note.created).toLocaleDateString('zh-CN')+' '+Array.from(excerpt).slice(0,20).join('');
}
function setupBodyFold(card,body,observers,expandedIds=new Set(),id=''){
 if(!body.classList)return;
 let expanded=expandedIds.has(id);const button=card.createEl('button',{cls:'fomo-expand',text:expanded?'收起':'展开',attr:{'aria-expanded':String(expanded)}});
 const update=()=>{const overflow=body.scrollHeight>161;button.hidden=!overflow;body.classList.toggle('fomo-body-collapsed',overflow&&!expanded);};
 button.onclick=()=>{expanded=!expanded;if(expanded)expandedIds.add(id);else expandedIds.delete(id);button.setText(expanded?'收起':'展开');button.setAttribute('aria-expanded',String(expanded));update();};
 update();if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(update);observer.observe(body);observers.push(observer);}
}
function renderInlineReferences(body,notes,app){
 const byId=new Map();for(const note of notes)byId.set(note.id,byId.has(note.id)?null:note);
 const doc=body.ownerDocument,pattern=/(?:fomo|writeboom|memo-flow):\/\/note\/([a-zA-Z0-9-]{1,100})(?![a-zA-Z0-9-])/g;
 const buttonFor=note=>{const button=doc.createElement('button');button.type='button';button.className='fomo-inline-reference';button.textContent=referenceLabel(note);button.setAttribute('aria-label','打开引用笔记 '+referenceLabel(note));button.onclick=()=>app.workspace.getLeaf(false).openFile(note.file);return button;};
 for(const anchor of body.querySelectorAll('a[href]')){const href=anchor.getAttribute('href'),match=/^(?:fomo|writeboom|memo-flow):\/\/note\/([a-zA-Z0-9-]{1,100})$/.exec(href),note=match&&byId.get(match[1]);if(note)anchor.replaceWith(buttonFor(note));}
 const walker=doc.createTreeWalker(body,4),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
 for(const node of nodes){if(node.parentElement?.closest('a,button,code,pre'))continue;const text=node.nodeValue;pattern.lastIndex=0;let match,last=0,fragment=null;while((match=pattern.exec(text))){const note=byId.get(match[1]);if(!note)continue;if(!fragment)fragment=doc.createDocumentFragment();fragment.append(doc.createTextNode(text.slice(last,match.index)),buttonFor(note));last=match.index+match[0].length;}if(fragment){fragment.append(doc.createTextNode(text.slice(last)));node.replaceWith(fragment);}}
}
function updateIfUnchanged(current,original,content,imageAssets){const latest=parse(current);if(!latest||latest.id!==original.id||latest.content!==original.content||latest.created!==original.created||JSON.stringify(noteMetadata(latest))!==JSON.stringify(noteMetadata(original)))throw Error('笔记已在其他位置修改，请复制草稿后重新打开');return encode({...latest,content,imageAssets:imageAssets??latest.imageAssets});}
async function replaceIfUnchanged(vault,file,expected,replacement,guard=()=>{}){
 const before=typeof expected==='string'&&parse(expected),after=typeof replacement==='string'&&parse(replacement);
 if(!before||!after||before.id!==after.id||before.created!==after.created)throw Error('同步内容无效');
 await vault.process(file,current=>{guard();if(current!==expected)throw Error('Obsidian 笔记已变化，请重新预览');return replacement;});
}
function scopedFile(vault,folder,relative){
 if(!validFolder(folder)||/[\\:]/.test(folder)||typeof relative!=='string'||!validFolder(relative)||/[\\:]/.test(relative)||!relative.toLowerCase().endsWith('.md'))throw Error('同步文件路径无效');
 const target=folder+'/'+relative,file=vault.getAbstractFileByPath(target);
 if(!(file instanceof TFile)||file.path!==target)throw Error('同步文件不存在或不在专用文件夹中');
 return file;
}
async function replaceWithinFolder(vault,folder,relative,expected,replacement,guard=()=>{}){
 const file=scopedFile(vault,folder,relative);
 await replaceIfUnchanged(vault,file,expected,replacement,()=>{guard();if(scopedFile(vault,folder,relative)!==file)throw Error('同步文件已移动，请重新检查');});
}
async function registerMarkdown(vault,folder,relative,expected,replacement,guard=()=>{}){
 const file=scopedFile(vault,folder,relative),note=typeof replacement==='string'&&parse(replacement);let document;try{document=parseDocument(expected);}catch{throw Error('普通笔记属性无效');}
 if(!note||Object.keys(document.fields).length||note.content!==document.body||note.references.length||note.imageAssets.length||note.starred||note.relatedTo||note.annotationOf||note.source||note.sourceSlug||encode(note,document)!==replacement)throw Error('普通笔记身份信息无效');
 for(const candidate of vault.getMarkdownFiles()){
  if(!candidate.path.startsWith(folder+'/')||candidate.path===file.path)continue;
  const other=parse(await vault.read(candidate));if(other?.id===note.id)throw Error('笔记 ID 已存在，请重新检查');
 }
 await vault.process(file,current=>{guard();if(scopedFile(vault,folder,relative)!==file)throw Error('同步文件已移动，请重新检查');if(current!==expected)throw Error('Obsidian 笔记已变化，请重新预览');return replacement;});
}
// Internal building block; not connected to sync until attachment transactions
// and recovery are available in both directions.
async function ensureImageAsset(vault,folder,data,guard=()=>{}){
 guard();
 if(!validFolder(folder)||!(vault.getAbstractFileByPath(folder) instanceof TFolder))throw Error('Fomo 专用文件夹无效');
 const descriptor=imageDescriptor(data),directory=folder+'/Fomo-assets',target=folder+'/'+descriptor.path;
 let parent=vault.getAbstractFileByPath(directory);if(!parent){try{await vault.createFolder(directory);}catch(error){parent=vault.getAbstractFileByPath(directory);if(!(parent instanceof TFolder))throw error;}parent=vault.getAbstractFileByPath(directory);}
 guard();if(!(parent instanceof TFolder)||parent.path!==directory||vault.getAbstractFileByPath(directory)!==parent)throw Error('附件目录不可用');
 let file=vault.getAbstractFileByPath(target),created=false;
 if(!file){const bytes=Buffer.from(data.slice(data.indexOf(',')+1),'base64'),array=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);try{file=await vault.createBinary(target,array);created=true;}catch(error){file=vault.getAbstractFileByPath(target);if(!file)throw error;}}
 guard();if(!(file instanceof TFile)||file.path!==target||vault.getAbstractFileByPath(target)!==file)throw Error('附件位置已被其他文件占用');
 if(Number.isFinite(file.stat?.size)&&file.stat.size!==descriptor.size)throw Error('附件大小已变化，未覆盖已有文件');
 const actual=Buffer.from(await vault.readBinary(file));guard();if(file.path!==target||vault.getAbstractFileByPath(target)!==file)throw Error('附件已移动，请重新检查');if(recoverImage(descriptor,actual)!==data)throw Error('附件内容不匹配，未覆盖已有文件');
 return {descriptor,created};
}
async function readImageAsset(vault,folder,descriptor,guard=()=>{}){
 guard();
 if(!validFolder(folder)||!(vault.getAbstractFileByPath(folder) instanceof TFolder))throw Error('Fomo 专用文件夹无效');
 const match=typeof descriptor?.path==='string'&&/^Fomo-assets\/([a-f0-9]{64})\.(png|jpg|gif|webp)$/.exec(descriptor.path),types={png:'image/png',jpg:'image/jpeg',gif:'image/gif',webp:'image/webp'};
 if(!match||descriptor.sha256!==match[1]||descriptor.mime!==types[match[2]]||!Number.isSafeInteger(descriptor.size)||descriptor.size<=0||descriptor.size>32*1024*1024)throw Error('图片记录无效');
 const target=folder+'/'+descriptor.path,file=vault.getAbstractFileByPath(target);if(!(file instanceof TFile)||file.path!==target)throw Error('附件不存在或不在专用文件夹中');
 if(Number.isFinite(file.stat?.size)&&file.stat.size!==descriptor.size)throw Error('图片内容或大小已变化');
 const raw=await vault.readBinary(file);guard();if(file.path!==target||vault.getAbstractFileByPath(target)!==file)throw Error('附件已移动，请重新检查');if(raw.byteLength!==descriptor.size)throw Error('图片内容或大小已变化');return recoverImage(descriptor,Buffer.from(raw));
}
class ImageViewer extends Modal{
 constructor(app,images,index){super(app);this.images=images;this.index=index;}
 onOpen(){this.contentEl.addClass('fomo-image-viewer');this.onViewerKey=event=>{if(this.images.length<2||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();this.move(event.key==='ArrowLeft'?-1:1);};this.modalEl.addEventListener('keydown',this.onViewerKey);this.draw();}
 move(step){this.index=(this.index+step+this.images.length)%this.images.length;this.draw();}
 draw(){this.contentEl.empty();const image=this.images[this.index];if(!image)return;this.contentEl.createEl('img',{attr:{src:image,alt:`笔记图片 ${this.index+1}`}});if(this.images.length>1){const controls=this.contentEl.createDiv({cls:'fomo-image-viewer-controls'});for(const [label,step] of [['上一张',-1],['下一张',1]]){const button=controls.createEl('button',{text:label});button.onclick=()=>this.move(step);}controls.createEl('span',{text:`${this.index+1} / ${this.images.length}`});}}
 onClose(){if(this.onViewerKey)this.modalEl.removeEventListener('keydown',this.onViewerKey);this.contentEl.empty();}
}
async function renderImageAssets(card,note,vault,folder,isCurrent=()=>true,app=null){
 if(!note.imageAssets?.length)return;const images=[];
 for(const descriptor of note.imageAssets){try{images.push(await readImageAsset(vault,folder,descriptor));}catch{images.push(null);}if(!isCurrent())return;}
 const group=card.createDiv({cls:'fomo-images'}),available=images.filter(Boolean);let index=0;for(const image of images){if(image){const imageIndex=index++;const element=group.createEl('img',{attr:{src:image,alt:'笔记图片',loading:'lazy'}});if(app&&element){element.tabIndex=0;element.setAttribute('role','button');element.setAttribute('aria-label','查看笔记图片');const open=()=>new ImageViewer(app,available,imageIndex).open();element.onclick=open;element.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}};}}else group.createDiv({cls:'fomo-image-unavailable',text:'图片不可用或内容已变化'});}
}
async function loadReferenceCandidates(vault,folder){
 if(!validFolder(folder)||/[\\:]/.test(folder))throw Error('请先设置有效的 Fomo 专用文件夹');
 const files=vault.getMarkdownFiles().filter(file=>file.path.startsWith(folder+'/')),notes=[];
 for(const file of files){const parsed=parse(await vault.cachedRead(file));if(parsed)notes.push({...parsed,file});}
 const counts=new Map();for(const note of notes)counts.set(note.id,(counts.get(note.id)||0)+1);
 return notes.filter(note=>counts.get(note.id)===1).sort((a,b)=>b.created.localeCompare(a.created));
}
function insertReference(editor,note,selection){
 if(!validId(note?.id)||editor.value!==selection.value)throw Error('草稿已变化，请重新选择引用');
 const token='fomo://note/'+note.id,from=selection.start,to=selection.end;
 editor.setRangeText(token,from,to,'end');editor.dispatchEvent(new Event('input',{bubbles:true}));editor.focus();
}
function addMarkdownTools(container, editor){
 const tools=container.createDiv({cls:'fomo-markdown-tools',attr:{role:'group','aria-label':'笔记格式'}});
 const options=[['加粗','B','**','**','fomo-tool-bold'],['无序列表','•','- ','','fomo-tool-list'],['有序列表','1.','1. ','','fomo-tool-ordered'],['引用段落','❝','> ','','fomo-tool-quote']];
 for(const [label,caption,prefix,suffix,cls] of options){
  const button=tools.createEl('button',{text:caption,cls,attr:{type:'button',title:label,'aria-label':label}});
  button.onmousedown=event=>event.preventDefault();
  button.onclick=()=>{
   if(editor.readOnly||editor.isConnected===false)return;
   const end=editor.selectionEnd;
   if(suffix){
    const start=editor.selectionStart;
    const selection=editor.value.slice(start,end);
    editor.setRangeText(prefix+selection+suffix,start,end,'end');
    if(!selection)editor.setSelectionRange(start+prefix.length,start+prefix.length);
   }else{
    const start=editor.value.slice(0,editor.selectionStart).lastIndexOf('\n')+1;
    const lines=editor.value.slice(start,end).split('\n');
    const replacement=lines.map((line,index)=>(prefix==='1. '?index+1+'. ':prefix)+line).join('\n');
    editor.setRangeText(replacement,start,end,'end');
   }
   editor.dispatchEvent(new Event('input',{bubbles:true}));
   editor.focus();
  };
 }
}
class ReferencePicker extends FuzzySuggestModal{
 constructor(app,notes,onSelect){super(app);this.notes=notes;this.onSelect=onSelect;this.setPlaceholder('搜索需要引用的笔记');}
 getItems(){return this.notes;}
 getItemText(note){return new Date(note.created).toLocaleDateString('zh-CN')+' '+note.content.replace(/\s+/g,' ').trim().slice(0,120);}
 onChooseItem(note){this.onSelect(note);}
}
const FOMO_BRAND_ASSET='<svg class="fomo-brand-mark" viewBox="0 0 1024 1024" aria-hidden="true"><defs><linearGradient id="fomo-brand-tile" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#18352E"/><stop offset=".55" stop-color="#0B1613"/><stop offset="1" stop-color="#080D0C"/></linearGradient><linearGradient id="fomo-brand-edge" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#789F95"/><stop offset=".45" stop-color="#205E4D"/><stop offset="1" stop-color="#182B26"/></linearGradient></defs><rect x="26" y="26" width="972" height="972" rx="224" fill="url(#fomo-brand-tile)" stroke="url(#fomo-brand-edge)" stroke-width="8"/><rect x="226" y="500" width="112" height="232" rx="56" fill="#B4D9DF"/><rect x="378" y="396" width="112" height="248" rx="56" fill="#BDEAE4"/><rect x="530" y="208" width="112" height="608" rx="56" fill="#00E6A7"/><rect x="682" y="500" width="112" height="232" rx="56" fill="#00E6A7"/></svg><svg class="fomo-brand-word" viewBox="64 56 808 208" role="img" aria-label="Fomo"><title>Fomo</title><g fill="currentColor"><path d="M64 264V95Q64 56 105 56H216V103H118V144H205V190H118V264Z"/><path fill-rule="evenodd" d="M231 185a79 79 0 1 0 158 0a79 79 0 1 0-158 0M270 185a40 40 0 1 0 80 0a40 40 0 1 0-80 0"/><path d="M407 264V112H455V132C469 110 484 106 505 106C532 106 551 118 562 138C580 115 600 106 624 106C670 106 696 138 696 184V264H646V188C646 163 634 151 614 151C593 151 580 166 580 190V264H530V188C530 163 518 151 499 151C478 151 457 166 457 190V264Z"/><path fill-rule="evenodd" d="M714 185a79 79 0 1 0 158 0a79 79 0 1 0-158 0M753 185a40 40 0 1 0 80 0a40 40 0 1 0-80 0"/></g><rect x="302" y="86" width="16" height="58" rx="8" fill="#00C992"/></svg>';
function collectTags(notes){const counts=new Map();for(const note of notes)for(const tag of extractTags(note.content))counts.set(tag,(counts.get(tag)||0)+1);return [...counts.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-CN')).map(([tag])=>tag);}
function noteMatchesTag(note,tag){return extractTags(note.content).some(item=>item===tag||item.startsWith(tag+'/'));}
function noteDayCount(notes){const times=notes.map(note=>Date.parse(note.created)).filter(Number.isFinite);if(!times.length)return 0;const first=new Date(Math.min(...times));const start=new Date(first.getFullYear(),first.getMonth(),first.getDate());return Math.max(0,Math.ceil((Date.now()-start.getTime())/86400000));}
class CardsView extends ItemView {
 constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.filter='';this.starredOnly=false;this.renderVersion=0;this.editing=false;this.creating=false;this.foldObservers=[];this.expandedNotes=new Set();}
 getViewType(){return VIEW;}getDisplayText(){return 'Fomo';}getIcon(){return 'notebook-pen';}
 async onOpen(){this.containerEl.addClass('fomo-obsidian-container');this.drawShell();await this.render();}
 async onClose(){this.renderVersion++;for(const observer of this.foldObservers)observer.disconnect();this.foldObservers=[];}
 loadComposerDraft(){this.composerFolder=this.plugin.folder();this.composerIdentity=newComposerIdentity();this.composerPending=null;this.composerKey=composerDraftKey(this.app.vault,this.composerFolder);if(!this.composerKey){new Notice('无法确认知识库位置，草稿不会自动保存');return;}try{const draft=JSON.parse(localStorage.getItem(this.composerKey)||'null');if(draft?.version===1&&typeof draft.content==='string'){this.editor.value=draft.content;this.composerImages=validateImageDescriptors(draft.imageAssets??[]);if(validId(draft.identity?.id)&&Number.isFinite(Date.parse(draft.identity.created)))this.composerIdentity=draft.identity;if(typeof draft.pending?.content==='string'&&(draft.pending.content.trim()||draft.pending.imageAssets?.length)&&validId(draft.pending.identity?.id)&&Number.isFinite(Date.parse(draft.pending.identity.created)))this.composerPending=draft.pending;}}catch{}}
 saveComposerDraft(){if(!this.composerKey)return;try{localStorage.setItem(this.composerKey,JSON.stringify({version:1,content:this.editor.value,identity:this.composerIdentity,imageAssets:this.composerImages??[],pending:this.composerPending||null}));}catch{new Notice('草稿暂时无法自动保存，请先复制内容');}}
 clearComposerDraft(submitted,identity){if(!this.composerKey)return;try{const draft=JSON.parse(localStorage.getItem(this.composerKey)||'null');if(draft?.version===1&&draft.content===submitted&&draft.identity?.id===identity.id)localStorage.removeItem(this.composerKey);}catch{}}
 async chooseReference(editor=this.editor,excludeId=''){
  if(editor===this.editor&&this.editing){new Notice('请先保存或取消当前编辑');return;}
  if(editor.readOnly||editor.isConnected===false){new Notice('编辑器不可用，请重新打开');return;}
  const selection={value:editor.value,start:editor.selectionStart,end:editor.selectionEnd};
  try{const folder=this.plugin.folder(),notes=(await loadReferenceCandidates(this.app.vault,folder)).filter(note=>note.id!==excludeId);if(!notes.length){new Notice('Fomo 专用文件夹中没有可引用的笔记');return;}new ReferencePicker(this.app,notes,async note=>{try{if(editor.readOnly||editor.isConnected===false)throw Error('编辑器已关闭，请重新打开');if(this.plugin.folder()!==folder)throw Error('专用文件夹已改变，请重新选择引用');const current=await loadReferenceCandidates(this.app.vault,folder);if(!current.some(item=>item.id===note.id&&item.file.path===note.file.path))throw Error('目标笔记已变化，请重新选择引用');if(editor.readOnly||editor.isConnected===false)throw Error('编辑器已关闭，请重新打开');insertReference(editor,note,selection);}catch(error){new Notice(error.message);}}).open();}catch(error){new Notice('无法读取引用笔记：'+error.message);}
 }
 drawShell(){
  const root=this.contentEl;root.empty();root.addClass('fomo-obsidian');
  const layout=root.createDiv({cls:'fomo-layout'});
  const side=layout.createDiv({cls:'fomo-sidebar'});
  const brand=side.createDiv({cls:'fomo-brand'});brand.innerHTML=FOMO_BRAND_ASSET;
  const numbers=side.createDiv({cls:'fomo-numbers'});
  const numberCell=label=>{const cell=numbers.createDiv({cls:'fomo-number'});const value=cell.createEl('strong',{text:'0'});cell.createEl('span',{text:label});return value;};
  this.noteStat=numberCell('笔记');this.tagStat=numberCell('标签');this.dayStat=numberCell('天');
  const heatWrap=side.createDiv({cls:'fomo-heat'});
  const heatHead=heatWrap.createDiv({cls:'fomo-heat-head'});heatHead.createEl('span',{text:'记录足迹'});heatHead.createEl('span',{text:'近 10 周',cls:'fomo-heat-range'});
  this.heatGrid=heatWrap.createDiv({cls:'fomo-heat-grid',attr:{'aria-label':'记录热力图','role':'group'}});
  this.heatMonths=heatWrap.createDiv({cls:'fomo-heat-months',attr:{'aria-hidden':'true'}});
  const heatFoot=heatWrap.createDiv({cls:'fomo-heat-foot'});
  heatFoot.createEl('span',{text:'少'});for(let level=1;level<=3;level++)heatFoot.createEl('i',{cls:'fomo-heat-sample fomo-heat-level'+level});heatFoot.createEl('span',{text:'多'});
  this.heatReset=heatFoot.createEl('button',{text:'全部',cls:'fomo-heat-reset',attr:{'aria-label':'清除日期筛选',title:'查看全部记录'}});
  this.heatReset.onclick=()=>{if(!this.dateFilter)return;this.dateFilter=null;this.render();};
  const nav=side.createEl('nav',{cls:'fomo-nav',attr:{'aria-label':'笔记导航'}});
  this.navAll=nav.createEl('button',{cls:'fomo-nav-item',text:'全部笔记',attr:{'aria-pressed':'true'}});this.navAll.onclick=()=>this.setScope('all');
  this.navStarred=nav.createEl('button',{cls:'fomo-nav-item',text:'只看收藏',attr:{'aria-pressed':'false'}});this.navStarred.onclick=()=>this.setScope('starred');
  const tagBox=side.createDiv({cls:'fomo-tag-box'});
  const tagHead=tagBox.createDiv({cls:'fomo-tag-head'});tagHead.createEl('span',{text:'全部标签'});
  this.tagList=tagBox.createDiv({cls:'fomo-tags',attr:{'aria-label':'标签列表'}});
  const main=layout.createDiv({cls:'fomo-main'});
  const head=main.createDiv({cls:'fomo-head'});this.title=head.createEl('strong',{text:'全部笔记',cls:'fomo-title'});
  const searchWrap=head.createDiv({cls:'fomo-search-wrap'});searchWrap.createEl('span',{cls:'fomo-search-icon',text:'⌕',attr:{'aria-hidden':'true'}});this.search=searchWrap.createEl('input',{cls:'fomo-search',attr:{placeholder:'搜索','aria-label':'搜索笔记'}});const shortcut=searchWrap.createEl('kbd',{text:'Ctrl K',attr:{'aria-hidden':'true'}});this.search.oninput=()=>{this.filter=this.search.value.trim().toLowerCase();searchWrap.classList.toggle('has-value',!!this.filter);this.render();};this.search.onfocus=()=>shortcut.hidden=true;this.search.onblur=()=>shortcut.hidden=!!this.search.value;
  const composer=main.createDiv({cls:'fomo-composer'});this.editor=composer.createEl('textarea',{cls:'fomo-editor',attr:{placeholder:'记录此刻的想法…','aria-label':'新建笔记'}});this.loadComposerDraft();
  const bar=composer.createDiv({cls:'fomo-bar'}),reference=bar.createEl('button',{text:'@',cls:'fomo-reference-button',attr:{'aria-label':'引用笔记',title:'引用笔记'}});reference.onmousedown=event=>event.preventDefault();reference.onclick=()=>this.chooseReference();
  const spacer=bar.createSpan({cls:'fomo-bar-spacer'});this.charCount=bar.createSpan({cls:'fomo-char-count'});const updateCount=()=>this.charCount.setText(Array.from(this.editor.value).length+' 字');this.editor.oninput=()=>{this.saveComposerDraft();updateCount();};updateCount();
  const save=bar.createEl('button',{text:'➤',cls:'fomo-save-button',attr:{'aria-label':'记录',title:'记录'}});save.onclick=()=>this.create();
  addMarkdownTools(bar,this.editor);
  this.addComposerImagePicker(bar);
  const controls=main.createDiv({cls:'fomo-controls'});this.count=controls.createSpan({cls:'fomo-count'});
  this.list=main.createDiv({cls:'fomo-list'});
 }
 addInlineImagePicker(container,editor,note,folder,draftKey){
  let additions=[];
  try{
   const draft=draftKey&&JSON.parse(localStorage.getItem(draftKey)||'null');
   if(draft?.id===note.id&&draft.created===note.created)additions=validateImageDescriptors(draft.addedImages??[]);
  }catch{}
  const state={items:[...(note.imageAssets??[]),...additions],additions,busy:false};
  const status=container.createEl('span',{cls:'fomo-attachment-status',attr:{role:'status'}});
  const updateStatus=()=>{status.textContent=additions.length?'待保存图片 '+additions.length+' 张':'';};
  updateStatus();
  const input=container.createEl('input',{attr:{type:'file',accept:'image/png,image/jpeg,image/gif,image/webp'}});
  input.hidden=true;
  const add=container.createEl('button',{text:'添加图片',attr:{type:'button'}});
  const guard=()=>{
   if(this.plugin.folder()!==folder||!editor.isConnected||editor.readOnly)throw Error('编辑区或专用文件夹已改变');
  };
  add.onclick=()=>{if(!editor.readOnly&&!state.busy)input.click();};
  input.onchange=async()=>{
   const file=input.files?.[0];input.value='';
   if(!file||state.busy)return;
   state.busy=true;add.disabled=true;
   try{
    guard();
    if(file.size>32*1024*1024)throw Error('图片超过 32 MB');
    const bytes=Buffer.from(await file.arrayBuffer());
    const {descriptor}=await ensureImageAsset(this.app.vault,folder,'data:'+file.type+';base64,'+bytes.toString('base64'),guard);
    guard();
    state.items.push(descriptor);additions.push(descriptor);updateStatus();editor.dispatchEvent(new Event('input',{bubbles:true}));
    new Notice('已添加图片，保存后显示');
   }catch(error){new Notice('未添加图片：'+error.message);}
   finally{state.busy=false;add.disabled=false;}
  };
  return state;
 }
 addComposerImagePicker(bar){
  const input=bar.createEl('input',{attr:{type:'file',accept:'image/png,image/jpeg,image/gif,image/webp'}});
  input.hidden=true;
  const button=bar.createEl('button',{text:'图片',cls:'fomo-image-button',attr:{type:'button','aria-label':'添加图片',title:'添加图片'}});
  const attachments=bar.createDiv({cls:'fomo-composer-images'});
  this.composerImages??=[];
  button.onclick=()=>{if(!this.creating&&!this.composerPending)input.click();};
  input.onchange=async()=>{
   const file=input.files?.[0];
   input.value='';
   if(!file||this.creating||this.composerPending||this.addingImage)return;
   const folder=this.composerFolder;
   const guard=()=>{
    if(this.plugin.folder()!==folder||!this.editor.isConnected)throw Error('编辑区或专用文件夹已改变');
   };
   this.addingImage=true;button.disabled=true;
   try{
    if(file.size>32*1024*1024)throw Error('图片超过 32 MB');
    const bytes=Buffer.from(await file.arrayBuffer());
    const {descriptor}=await ensureImageAsset(this.app.vault,folder,'data:'+file.type+';base64,'+bytes.toString('base64'),guard);
    guard();
    this.composerImages.push(descriptor);
    this.saveComposerDraft();
    showAttachment(descriptor,file.name);
   }catch(error){new Notice('未添加图片：'+error.message);}
   finally{this.addingImage=false;button.disabled=false;}
  };
  const showAttachment=(descriptor,name)=>{
   const remove=attachments.createEl('button',{text:'移除 '+name,attr:{type:'button'}});
   remove.onclick=()=>{
    if(this.creating||this.composerPending)return;
    this.composerImages=this.composerImages.filter(image=>image!==descriptor);
    this.saveComposerDraft();
    remove.remove();
   };
  };
  this.composerImages.forEach((descriptor,index)=>showAttachment(descriptor,'图片 '+(index+1)));
  this.composerAttachments=attachments;
 }
 async create(){
  if(this.creating||this.addingImage)return;if(this.editing){new Notice('请先保存或取消当前编辑');return;}
  const submitted=this.composerPending?.content??this.editor.value,content=submitted.trim();
  const imageAssets=this.composerPending?.imageAssets??this.composerImages??[];
  if(!content&&!imageAssets.length)return;
  const folder=this.plugin.folder();
  if(this.composerFolder!==undefined&&this.composerFolder!==folder){new Notice('专用文件夹已更改，请重新打开卡片流后再记录');return;}
  if(!validFolder(folder)||!this.app.vault.getAbstractFileByPath(folder)){new Notice('请先在设置中选择已存在的 Fomo 专用文件夹');return;}
  this.creating=true;try{
   const identity=this.composerPending?.identity||this.composerIdentity||(this.composerIdentity=newComposerIdentity()),{id,created}=identity,vault=this.app.vault,target=`${folder}/${id}.md`,expected=encode({id,created,content,imageAssets});this.composerPending={identity,content:submitted,imageAssets};this.saveComposerDraft();
   const existing=async()=>{const item=vault.getAbstractFileByPath(target);if(!item)return false;if(!(item instanceof TFile)||item.path!==target)throw Error('笔记文件位置已被占用，请保留草稿并检查');const actual=await vault.read(item);if(this.plugin.folder()!==folder||item.path!==target||vault.getAbstractFileByPath(target)!==item||actual!==expected)throw Error('同名笔记内容不一致，请保留草稿并检查');return true;};
   try{if(!await existing()){if(this.plugin.folder()!==folder||!vault.getAbstractFileByPath(folder))throw Error('专用文件夹已变化');try{await vault.create(target,expected);}catch(error){if(!await existing())throw error;}}}catch(error){new Notice('保存失败：'+error.message);return;}
   const changed=this.editor.value!==submitted;this.composerImages=[];this.composerAttachments?.empty();this.composerPending=null;this.composerIdentity=newComposerIdentity();if(!changed){this.editor.value='';this.charCount?.setText('0 字');this.clearComposerDraft(submitted,identity);}else{try{const draft=this.composerKey&&JSON.parse(localStorage.getItem(this.composerKey)||'null');if(draft?.pending?.identity?.id===identity.id&&draft.content===this.editor.value)this.saveComposerDraft();}catch{}}
   try{await this.render();}catch{new Notice('笔记已保存，列表刷新失败');return;}
   new Notice(changed?'已记录提交的内容，编辑框中的后续更改已保留':'已记录');
  }finally{this.creating=false;}
 }
 setScope(scope){
  if(this.editing){new Notice('请先保存或取消当前编辑');return;}
  if(scope==='all'){this.starredOnly=false;this.tagFilter=null;this.dateFilter=null;}
  else if(scope==='starred')this.starredOnly=!this.starredOnly;
  this.render();
 }
 scopeTitle(){
  if(this.tagFilter)return '#'+this.tagFilter;
  if(this.starredOnly)return '只看收藏';
  return '全部笔记';
 }
 renderSidebar(notes,tags){
  if(!this.noteStat||!this.heatGrid)return;
  this.noteStat.setText(String(notes.length));this.tagStat.setText(String(tags.length));this.dayStat.setText(String(noteDayCount(notes)));
  this.navAll.classList.toggle('is-active',!this.starredOnly&&!this.tagFilter&&!this.dateFilter);
  this.navAll.setAttribute('aria-pressed',String(!this.starredOnly&&!this.tagFilter&&!this.dateFilter));
  this.navStarred.classList.toggle('is-active',this.starredOnly);this.navStarred.setAttribute('aria-pressed',String(this.starredOnly));
  this.heatReset.hidden=!this.dateFilter;
  const counts=new Map();for(const note of notes){const key=calendarDay(new Date(note.created));counts.set(key,(counts.get(key)||0)+1);}
  const today=calendarDay(new Date()),end=new Date();end.setHours(0,0,0,0);end.setDate(end.getDate()+6-(end.getDay()+6)%7);
  const columns=10,days=columns*7,start=new Date(end);start.setDate(start.getDate()-(days-1));
  this.heatGrid.empty();this.heatMonths.empty();
  const months=[];
  for(let i=0;i<days;i++){
   const date=new Date(start);date.setDate(date.getDate()+i);
   const key=calendarDay(date),count=counts.get(key)||0,level=count?(count<5?1:count<10?2:3):0,future=key>today;
   if(i%7===6&&(!months.length||months.at(-1).month!==date.getMonth()))months.push({index:Math.floor(i/7),month:date.getMonth()});
   const cell=this.heatGrid.createEl('button',{cls:'fomo-heat-cell fomo-heat-level'+level+(key===today?' is-today':'')+(key===this.dateFilter?' is-selected':''),attr:{'aria-label':key+' '+count+' 条笔记',title:key+' · '+count+' 条笔记','aria-pressed':String(key===this.dateFilter),...(key===today?{'aria-current':'date'}:{})}});
   if(future||!count){cell.disabled=true;continue;}
   cell.onclick=()=>{if(this.editing){new Notice('请先保存或取消当前编辑');return;}this.dateFilter=this.dateFilter===key?null:key;this.render();};
  }
  const labels=[];for(let i=months.length-1;i>=0;i--)if(!labels.length||labels.at(-1).index-months[i].index>=2)labels.push(months[i]);labels.reverse();
  for(const month of labels){const label=this.heatMonths.createEl('span',{text:(month.month+1)+'月'});label.style.gridColumnStart=String(month.index+1);}
  this.tagList.empty();
  if(!tags.length)this.tagList.createDiv({cls:'fomo-tag-empty',text:'还没有标签'});
  for(const tag of tags){
   const item=this.tagList.createEl('button',{cls:'fomo-tag'+(this.tagFilter===tag?' is-active':''),attr:{'aria-pressed':String(this.tagFilter===tag),title:'#'+tag}});
   item.createEl('span',{cls:'fomo-tag-hash',text:'#'});item.createEl('span',{cls:'fomo-tag-name',text:tag});
   item.onclick=()=>{if(this.editing){new Notice('请先保存或取消当前编辑');return;}this.tagFilter=this.tagFilter===tag?null:tag;this.render();};
  }
 }
 async render(){
  if(this.editing)return;
  for(const observer of this.foldObservers)observer.disconnect();this.foldObservers=[];
  const version=++this.renderVersion,folder=this.plugin.folder();
  if(!validFolder(folder)){this.count.setText('');this.list.empty();this.list.createDiv({cls:'fomo-empty',text:'请在设置中填写有效的 Fomo 专用文件夹'});return;}
  const files=this.app.vault.getMarkdownFiles().filter(f=>f.path.startsWith(folder+'/')),notes=[];
  for(const file of files){const note=parse(await this.app.vault.cachedRead(file));if(note)notes.push({...note,file});}
  if(version!==this.renderVersion||this.editing||folder!==this.plugin.folder())return;
  const cache=this.app.metadataCache,relations=relationsForNotes(notes,cache?(link,source)=>cache.getFirstLinkpathDest(link,source):undefined,cache?file=>cache.getFileCache(file)?.links:undefined);
  const tags=collectTags(notes);
  this.renderSidebar(notes,tags);
  let scoped=notes;
  if(this.tagFilter)scoped=scoped.filter(note=>noteMatchesTag(note,this.tagFilter));
  if(this.dateFilter)scoped=scoped.filter(note=>calendarDay(new Date(note.created))===this.dateFilter);
  if(this.starredOnly)scoped=scoped.filter(note=>note.starred);
  const visible=filterNotes(scoped,this.filter,false);
  visible.sort((a,b)=>b.created.localeCompare(a.created));
  if(this.title)this.title.setText(this.scopeTitle());
  this.count.setText(visible.length+' 条');
  this.list.empty();
  if(!visible.length){this.list.createDiv({cls:'fomo-empty',text:this.tagFilter?'这个标签下还没有笔记':(this.dateFilter?'这一天没有笔记':'暂无匹配的笔记')});return;}
  for(const note of visible){
if(version!==this.renderVersion||this.editing||folder!==this.plugin.folder())return;const card=this.list.createDiv({cls:'fomo-card'}),top=card.createDiv({cls:'fomo-card-head'});top.createEl('time',{text:new Date(note.created).toLocaleString('zh-CN')});const star=top.createEl('button',{text:note.starred?'取消收藏':'收藏',attr:{'aria-pressed':String(!!note.starred)}});star.onclick=async()=>{if(this.editing){new Notice('请先保存或取消当前编辑');return;}star.disabled=true;const starPath=note.file.path;try{await this.app.vault.process(note.file,current=>{if(this.plugin.folder()!==folder||note.file.path!==starPath||this.app.vault.getAbstractFileByPath(starPath)!==note.file)throw Error('笔记或专用文件夹已变化');const checked=parse(updateIfUnchanged(current,note,note.content));return encode({...checked,starred:!checked.starred});});await this.render();}catch(error){new Notice('收藏操作失败：'+error.message);star.disabled=false;}};const open=top.createEl('button',{text:'打开'});open.onclick=()=>this.app.workspace.getLeaf(false).openFile(note.file);const copy=top.createEl('button',{text:'复制',attr:{'aria-label':'复制笔记正文'}});copy.onclick=async()=>{try{await navigator.clipboard.writeText(note.content);new Notice('已复制正文');}catch{new Notice('复制失败，请检查剪贴板权限');}};const edit=top.createEl('button',{text:'编辑'});edit.onclick=()=>{if(this.editing){new Notice('请先保存或取消当前编辑');return;}this.editing=true;const editPath=note.file.path,editDraftKey=inlineDraftKey(this.app.vault,folder,note.id),editor=card.createEl('textarea',{cls:'fomo-inline-editor',attr:{'aria-label':'编辑笔记'}});let saved=null,legacy=null;if(!editDraftKey)new Notice('无法确认知识库位置，草稿不会自动保存');try{saved=readInlineDraft(localStorage,editDraftKey,note);legacy=readInlineDraft(localStorage,'fomo-cards-draft:'+note.id,note);}catch{}editor.value=typeof saved==='string'?saved:note.content;const originalHeight=body.getBoundingClientRect?.().height||0;body.hidden=true;const expandControl=card.querySelector?.('.fomo-expand');if(expandControl)expandControl.hidden=true;body.before(editor);const resizeEditor=()=>{if(!editor.style)return;editor.style.height='auto';editor.style.height=Math.max(100,originalHeight,editor.scrollHeight||0)+'px';};resizeEditor();editor.oninput=()=>{resizeEditor();try{if(editDraftKey)localStorage.setItem(editDraftKey,JSON.stringify({id:note.id,created:note.created,content:editor.value,addedImages:images.additions}));}catch{new Notice('草稿暂时无法自动保存，请先复制内容');}};const controls=card.createDiv({cls:'fomo-inline-actions'});editor.after(controls);addMarkdownTools(controls,editor);const images=this.addInlineImagePicker(controls,editor,note,folder,editDraftKey);const reference=controls.createEl('button',{text:'@ 引用笔记'}),cancel=controls.createEl('button',{text:'取消'}),save=controls.createEl('button',{text:'保存',cls:'mod-cta'});let recover;if(legacy!==null){recover=controls.createEl('button',{text:'取回旧草稿'});recover.onclick=()=>{if(!window.confirm('旧草稿没有记录所属知识库，确认它属于当前笔记并替换编辑框内容？'))return;editor.value=legacy;editor.oninput();};}reference.onmousedown=event=>event.preventDefault();reference.onclick=()=>this.chooseReference(editor,note.id);cancel.onclick=()=>{if((editor.value!==note.content||images.items.length!==note.imageAssets.length)&&!window.confirm('放弃本条未保存的编辑？'))return;try{clearInlineDraft(localStorage,editDraftKey,note,editor.value,images.additions);}catch{}this.editing=false;body.hidden=false;editor.remove();controls.remove();this.render();};save.onclick=async()=>{if(images.busy)return;save.disabled=true;cancel.disabled=true;reference.disabled=true;if(recover)recover.disabled=true;editor.readOnly=true;const submitted=editor.value;try{await this.app.vault.process(note.file,current=>{if(this.plugin.folder()!==folder||note.file.path!==editPath||this.app.vault.getAbstractFileByPath(editPath)!==note.file)throw Error('笔记或专用文件夹已变化');return updateIfUnchanged(current,note,submitted,images.items);});}catch(error){new Notice('保存失败：'+error.message);save.disabled=false;cancel.disabled=false;reference.disabled=false;if(recover)recover.disabled=false;editor.readOnly=false;return;}try{clearInlineDraft(localStorage,editDraftKey,note,submitted,images.additions);}catch{}this.editing=false;try{await this.render();}catch{new Notice('笔记已保存，列表刷新失败');}};editor.onkeydown=event=>{if(event.isComposing||event.keyCode===229)return;if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();save.click();}else if(event.key==='Escape'){event.preventDefault();cancel.click();}};editor.focus();};const remove=top.createEl('button',{text:'删除'});remove.onclick=async()=>{if(this.editing){new Notice('请先保存或取消当前编辑');return;}if(!window.confirm('将这条笔记移入 Obsidian 回收站？'))return;remove.disabled=true;try{await this.plugin.trashWithJournal(note);await this.render();}catch(e){new Notice('删除未完成：'+e.message);remove.disabled=false;}};const body=card.createDiv({cls:'fomo-card-body'});body.ondblclick=event=>{if(this.editing||event.target.closest?.('a,button,input,textarea,select,[contenteditable]'))return;event.preventDefault();edit.onclick();};await MarkdownRenderer.render(this.app,note.content,body,note.file.path,this);if(version!==this.renderVersion||this.editing||folder!==this.plugin.folder())return;renderInlineReferences(body,notes,this.app);setupBodyFold(card,body,this.foldObservers,this.expandedNotes,note.id);await renderImageAssets(card,note,this.app.vault,folder,()=>version===this.renderVersion&&!this.editing&&folder===this.plugin.folder(),this.app);if(version!==this.renderVersion||this.editing||folder!==this.plugin.folder())return;renderRelations(card,note,relations,this.app);}}
}
function showPendingDeletions(container,plugin,refresh){
 const journal=plugin.settings.deletionJournal;if(!Array.isArray(journal))return;
 const pending=journal.filter(row=>row?.folder===plugin.folder()&&(row.status==='pending'||typeof row.concurrentText==='string'||Array.isArray(row.concurrentTexts)));if(!pending.length)return;
 const section=container.createDiv({cls:'fomo-pending-deletions'});section.createEl('h3',{text:'待确认的删除'});section.createEl('p',{text:'原位置仍有同一笔记时，可取消待确认状态；原始保护副本会保留。'});
 for(const record of pending.slice(0,50)){const row=section.createDiv({cls:'fomo-pending-row'});row.createEl('span',{text:typeof record.path==='string'?record.path:'路径无效'});const copies=Array.isArray(record.concurrentTexts)?record.concurrentTexts.filter(text=>typeof text==='string'):typeof record.concurrentText==='string'?[record.concurrentText]:[];if(copies.length){row.createEl('p',{text:'删除期间检测到编辑，以下是各编辑器的保护副本，请检查并复制需要的内容：'});for(const [index,text] of copies.entries()){const copy=row.createEl('textarea',{attr:{readonly:'readonly','aria-label':'删除期间编辑的保护副本 '+(index+1)}});copy.value=text;}}if(record.status==='pending'){const button=row.createEl('button',{text:'确认笔记仍在'});button.onclick=async()=>{if(!window.confirm('确认检查原位置，并取消这条待确认删除？不会删除文件，保护副本会保留。'))return;button.disabled=true;try{await plugin.cancelPendingDeletion(record.id);new Notice('待确认状态已取消，保护副本仍保留');refresh();}catch(error){new Notice('无法确认：'+error.message);button.disabled=false;}};}}
 if(pending.length>50)section.createEl('p',{text:'仅显示前 50 条，请处理后重新打开设置。'});
}
class Settings extends PluginSettingTab {constructor(app,plugin){super(app,plugin);this.plugin=plugin;}display(){this.containerEl.empty();this.containerEl.createEl('h2',{text:'Fomo Cards'});new Setting(this.containerEl).setName('Fomo 专用文件夹').setDesc('填写库中的相对文件夹路径；请使用已存在的专用文件夹。').addText(t=>t.setValue(this.plugin.settings.folder).onChange(async value=>{await this.plugin.updateSettings(settings=>{settings.folder=value.trim().replace(/^\/+|\/+$/g,'');});this.plugin.refreshViews();}));this.containerEl.createEl('p',{text:'提供卡片流、快速记录与引用关系。桌面端同步仍为实验性功能，部分格式和删除场景尚未完成。'});const bridgeRow=this.containerEl.createDiv({cls:'fomo-bridge'}),bridgeButton=bridgeRow.createEl('button',{text:this.plugin.bridge?'关闭同步连接':'开启同步连接'}),code=bridgeRow.createEl('input',{attr:{type:'text',readonly:'readonly','aria-label':'临时配对码',placeholder:'开启后生成临时配对码'}});if(this.plugin.bridge)code.value=this.plugin.bridge.port+':'+this.plugin.bridge.secret;bridgeButton.onclick=async()=>{bridgeButton.disabled=true;try{if(this.plugin.bridge){await this.plugin.stopSyncBridge();code.value='';bridgeButton.setText('开启同步连接');}else{code.value=await this.plugin.startSyncBridge();bridgeButton.setText('关闭同步连接');} }catch(error){new Notice('同步连接失败：'+error.message);}finally{bridgeButton.disabled=false;}};this.containerEl.createEl('p',{text:'开启后将临时配对码粘贴到 Fomo；关闭 Obsidian 后连接失效。请勿分享配对码。'});showPendingDeletions(this.containerEl,this.plugin,()=>this.display());this.containerEl.createEl('p',{text:'AI 直接使用 Obsidian 中已安装的 Claudian：可在 Claudian 中引用 Fomo 文件夹、单条笔记或当前笔记；Fomo Cards 不重复提供 AI 会话。'});}}
module.exports=class FomoPlugin extends Plugin {
 async onload(){this.unloaded=false;this.settings=Object.assign({folder:'Fomo'},await this.loadData());this.settingsWrites=Promise.resolve();this.registerView(VIEW,leaf=>new CardsView(leaf,this));this.addRibbonIcon('notebook-pen','打开 Fomo',()=>this.open());this.addCommand({id:'open-fomo',name:'打开 Fomo 卡片流',callback:()=>this.open()});this.addSettingTab(new Settings(this.app,this));const refresh=(file,oldPath)=>this.scheduleRefresh(file,oldPath);for(const event of ['create','modify','delete','rename'])this.registerEvent(this.app.vault.on(event,refresh));if(this.app.metadataCache)this.registerEvent(this.app.metadataCache.on('changed',file=>this.scheduleRefresh(file)));this.app.workspace.onLayoutReady?.(()=>{if(!this.unloaded)this.refreshViews();});}
 refreshViews(){for(const leaf of this.app.workspace?.getLeavesOfType?.(VIEW)||[])Promise.resolve().then(()=>leaf.view.render()).catch(()=>{});}
 scheduleRefresh(file,oldPath){const folder=this.folder();if(this.unloaded||this.app.workspace?.layoutReady===false||!validFolder(folder))return;const inside=value=>typeof value==='string'&&(value===folder||value.startsWith(folder+'/'));if(!inside(file?.path)&&!inside(oldPath))return;clearTimeout(this.refreshTimer);this.refreshTimer=setTimeout(()=>{this.refreshTimer=null;if(this.folder()===folder)this.refreshViews();},120);}
 updateSettings(change){const operation=this.settingsWrites.then(async()=>{const next=structuredClone(this.settings);change(next);await this.saveData(next);this.settings=next;});this.settingsWrites=operation.catch(()=>{});return operation;}

 async trashWithJournal(note,expectedText){
  const folder=this.folder(),file=note.file,originalPath=file?.path;
  if(!validFolder(folder)||/[\\:]/.test(folder)||!(file instanceof TFile)||!file.path.startsWith(folder+'/')||this.app.vault.getAbstractFileByPath(file.path)!==file)throw Error('笔记已移动或不在专用文件夹中');
  const text=await this.app.vault.read(file),parsed=parse(text);if(this.folder()!==folder||file.path!==originalPath||this.app.vault.getAbstractFileByPath(originalPath)!==file)throw Error('笔记已移动或不在专用文件夹中');if(expectedText!==undefined&&text!==expectedText)throw Error('笔记已变化，请重新预览');
  const checkEditors=()=>{for(const leaf of this.app.workspace?.getLeavesOfType?.('markdown')||[]){const view=leaf.view;if(view?.file===file&&view.editor&&view.editor.getValue()!==text)throw Error('笔记在 Obsidian 编辑器中有未保存的修改，请先保存');}};checkEditors();
  if(!parsed||parsed.id!==note.id||parsed.created!==note.created||parsed.content!==note.content||JSON.stringify(noteMetadata(parsed))!==JSON.stringify(noteMetadata(note)))throw Error('笔记已变化，请重新打开后再删除');
  if(Buffer.byteLength(text,'utf8')>2*1024*1024)throw Error('笔记过大，无法创建删除保护记录');
  const id=nodeCrypto.randomUUID(),event={id,noteId:note.id,folder,path:file.path,created:note.created,fileHash:nodeCrypto.createHash('sha256').update(JSON.stringify(text)).digest('hex'),text,status:'pending'};
  await this.updateSettings(settings=>{if(settings.deletionJournal!==undefined&&!Array.isArray(settings.deletionJournal))throw Error('删除记录无法读取，已停止删除');const journal=settings.deletionJournal||[];if(journal.length>=1000)throw Error('删除保护记录已满，已停止删除');if(journal.some(row=>row?.noteId===note.id&&row.status==='pending'))throw Error('此笔记有未完成的删除记录，请先检查');settings.deletionJournal=[...journal,event];});
  let changed=false,editorChanged=false,captureFailed=false;const editorCopies=new Map(),watchedPath=file.path,vault=this.app.vault,workspace=this.app.workspace,watch=typeof vault.on==='function'?vault.on('modify',item=>{if(item===file||item?.path===watchedPath)changed=true;}):null,editorWatch=typeof workspace?.on==='function'?workspace.on('editor-change',(editor,info)=>{if(info?.file===file||info?.file?.path===watchedPath){editorChanged=true;try{const text=editor.getValue();if(typeof text!=='string'||Buffer.byteLength(text,'utf8')>2*1024*1024||(!editorCopies.has(editor)&&editorCopies.size>=16)){captureFailed=true;return;}editorCopies.set(editor,text);}catch{captureFailed=true;}}}):null;let failure;
  try{
   const current=await vault.read(file);if(this.folder()!==folder||file.path!==watchedPath||vault.getAbstractFileByPath(watchedPath)!==file||current!==text||changed||editorChanged)throw Error('笔记已变化，未删除；保护记录已保留');checkEditors();
   // Use the vault-local trash explicitly: the user's general deletion setting
   // can be permanent deletion, which cannot satisfy the sync contract.
   try{await vault.trash(file,false);}catch(error){throw Error('回收站操作未确认，保护记录已保留：'+error.message);}
   if(changed||editorChanged)throw Error('回收站操作期间笔记发生修改，删除状态未确认；请检查回收站和保护记录');
  }catch(error){failure=error;}finally{if(watch&&typeof vault.offref==='function')vault.offref(watch);if(editorWatch&&typeof workspace.offref==='function')workspace.offref(editorWatch);}
  if(editorChanged){const copies=[...editorCopies.values()];if(copies.length)try{await this.updateSettings(settings=>{const saved=settings.deletionJournal?.find(row=>row.id===id);if(!saved||saved.status!=='pending')throw Error('删除保护记录无效');if(copies.length===1)saved.concurrentText=copies[0];else saved.concurrentTexts=copies;});}catch{captureFailed=true;}if(captureFailed||!copies.length)throw Error('删除期间部分编辑内容无法保存保护副本，请立即检查打开的编辑器和回收站');if(!failure)failure=Error('删除期间笔记发生修改，请检查回收站和保护记录');}
  if(failure)throw failure;
  try{await this.updateSettings(settings=>{const event=settings.deletionJournal?.find(row=>row.id===id);if(!event||event.status!=='pending')throw Error('删除保护记录无效');event.status='confirmed';});}catch(error){throw Error('笔记已移入回收站，但删除记录未确认：'+error.message);}
 }
 async cancelPendingDeletion(eventId){
  const journal=this.settings.deletionJournal;if(!Array.isArray(journal))throw Error('删除保护记录无法读取');
  const record=journal.find(row=>row?.id===eventId&&row.status==='pending');if(!record)throw Error('待确认记录不存在或已处理');
  const folder=this.folder();if(!validFolder(folder)||/[\\:]/.test(folder)||record.folder!==folder||typeof record.path!=='string'||!record.path.startsWith(folder+'/'))throw Error('记录不属于当前专用文件夹');
  const file=this.app.vault.getAbstractFileByPath(record.path);if(!(file instanceof TFile)||file.path!==record.path)throw Error('原位置没有找到笔记，请先检查 Obsidian 回收站');
  const current=parse(await this.app.vault.read(file));if(!current||current.id!==record.noteId||current.created!==record.created)throw Error('原位置的笔记身份不匹配，请先人工检查');
  const snapshot=JSON.stringify(record);await this.updateSettings(settings=>{const saved=settings.deletionJournal?.find(row=>row?.id===eventId);if(!saved||saved.status!=='pending'||JSON.stringify(saved)!==snapshot||settings.folder!==folder)throw Error('删除记录已变化，请重新检查');saved.status='cancelled';});
 }
 deletionReceipts(){
  const journal=this.settings.deletionJournal;if(journal===undefined)return [];if(!Array.isArray(journal))throw Error('删除保护记录无法读取');
  const folder=this.folder(),receipts=[];
  for(const record of journal){
   if(record?.status!=='confirmed'||record.folder!==folder)continue;
   const note=typeof record.text==='string'&&parse(record.text),hash=typeof record.text==='string'&&nodeCrypto.createHash('sha256').update(JSON.stringify(record.text)).digest('hex');
   if(!note||note.id!==record.noteId||note.created!==record.created||hash!==record.fileHash||typeof record.id!=='string'||!/^[0-9a-f-]{36}$/.test(record.id)||typeof record.path!=='string'||!record.path.startsWith(folder+'/'))throw Error('删除保护记录无效');
   receipts.push({eventId:record.id,id:note.id,fileHash:record.fileHash});
  }
  return receipts;
 }
 folder(){return this.settings.folder.replace(/^\/+|\/+$/g,'');}
 async startSyncBridge(){
  if(this.bridge||this.bridgeStarting)throw Error('同步连接已经开启');
  const bridgeFolder=this.folder();
  const getRoot=()=>{const folder=this.folder();if(!validFolder(folder)||/[\\:]/.test(folder)||typeof this.app.vault.adapter.getBasePath!=='function')throw Error('Fomo 专用文件夹无效');return path.join(this.app.vault.adapter.getBasePath(),...folder.split('/'));};
  const guard=()=>{if(this.folder()!==bridgeFolder)throw Error('同步文件夹已改变，请重新连接');};
  let queue=Promise.resolve(),queued=0;const schedule=operation=>{if(queued>=32)throw Error('同步请求过多，请稍后重试');queued++;const task=queue.then(()=>{guard();return operation();});queue=task.catch(()=>{});return task.finally(()=>{queued--;});};
  this.bridgeStarting=startBridge({getRoot,replaceFile:(relative,expected,replacement)=>schedule(()=>replaceWithinFolder(this.app.vault,bridgeFolder,relative,expected,replacement,guard)),registerFile:(relative,expected,replacement)=>schedule(()=>registerMarkdown(this.app.vault,bridgeFolder,relative,expected,replacement,guard)),trashFile:(relative,expected)=>schedule(()=>this.trashSyncedFile(relative,expected)),putAsset:data=>schedule(()=>ensureImageAsset(this.app.vault,bridgeFolder,data,guard)),getAsset:descriptor=>schedule(()=>readImageAsset(this.app.vault,bridgeFolder,descriptor,guard)),getDeletions:()=>schedule(()=>this.deletionReceipts())});
  try{this.bridge=await this.bridgeStarting;return this.bridge.port+':'+this.bridge.secret;}finally{this.bridgeStarting=null;}
 }
 async stopSyncBridge(){if(this.bridgeStarting)await this.bridgeStarting.catch(()=>{});const bridge=this.bridge;this.bridge=null;if(bridge)await bridge.close();}
 async onunload(){this.unloaded=true;clearTimeout(this.refreshTimer);this.refreshTimer=null;await this.stopSyncBridge();}
 async replaceSyncedFile(relative,expected,replacement){return replaceWithinFolder(this.app.vault,this.folder(),relative,expected,replacement);}
 async trashSyncedFile(relative,expected){
  const folder=this.folder(),file=scopedFile(this.app.vault,folder,relative);
  if(typeof expected!=='string'||await this.app.vault.read(file)!==expected)throw Error('Obsidian 笔记已变化，请重新预览');
  if(this.folder()!==folder||scopedFile(this.app.vault,folder,relative)!==file)throw Error('同步文件夹或笔记已改变，请重新连接');
  const note=parse(expected);if(!note)throw Error('同步笔记身份无效');
  await this.trashWithJournal({...note,file},expected);
 }
 async open(){
  if(this.opening)return this.opening;
  const opening=(async()=>{
   const workspace=this.app.workspace;
   const mainLeaf=workspace.getMostRecentLeaf?.()||workspace.activeLeaf;
   const mainRoot=mainLeaf?.getRoot?.();
   const fomoLeaves=workspace.getLeavesOfType(VIEW);
   let leaf=fomoLeaves.find(item=>mainRoot&&item.getRoot?.()===mainRoot);
   if(!leaf){
    const mainIsEmpty=mainLeaf?.view?.getViewType?.()==='empty';
    const emptyMain=workspace.getLeavesOfType?.('empty')?.find(item=>!mainRoot||item.getRoot?.()===mainRoot);
    leaf=(mainIsEmpty&&mainLeaf)||emptyMain||workspace.getLeaf('tab');
    if(!leaf)throw Error('无法打开 Fomo 视图');
    await leaf.setViewState({type:VIEW,active:true});
   }
   workspace.revealLeaf(leaf);
   for(const item of fomoLeaves)if(item!==leaf&&mainRoot&&item.getRoot?.()!==mainRoot)item.detach?.();
  })();
  this.opening=opening;
  try{return await opening;}finally{if(this.opening===opening)this.opening=null;}
 }
};

module.exports._test={setupBodyFold,parse,encode,updateIfUnchanged,validFolder,composerDraftKey,inlineDraftKey,readInlineDraft,clearInlineDraft,replaceIfUnchanged,replaceWithinFolder,registerMarkdown,ensureImageAsset,readImageAsset,renderImageAssets,relationsForNotes,renderRelations,referenceLabel,renderInlineReferences,filterNotes,extractTags,calendarDay,loadReferenceCandidates,insertReference,CardsView,collectTags,noteMatchesTag,noteDayCount};
