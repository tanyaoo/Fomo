'use strict';
const MarkdownIt=require('markdown-it'),{parseDocument}=require('htmlparser2');
const validImage=src=>typeof src==='string'&&src.length<=12000000&&/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(src);
const safeURL=href=>typeof href==='string'&&!/[\u0000-\u0020\u007f]/.test(href)&&/^(?:https?:\/\/|mailto:|fomo:\/\/note\/[a-zA-Z0-9-]{1,100}$)/i.test(href);
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const escapeText=value=>String(value).replace(/([\\`*_[\]<>~#$])/g,'\\$1');
const text=node=>node.type==='text'?node.data:(node.children||[]).map(text).join('');
const parser=new MarkdownIt({html:true,linkify:false,typographer:false,breaks:false});
parser.renderer.rules.softbreak=()=> ' ';
parser.validateLink=url=>safeURL(url)||validImage(url)||!/^\s*(?:javascript|vbscript|data|file):/i.test(url);

const labelPattern=/^[^\[\]\r\n]{1,120}$/;
const normalizeLabel=label=>label.trim().replace(/\s+/g,' ').toUpperCase();
const structureHTML=(kind,body='')=>'<div data-writing-block="'+kind+'">'+escapeHTML(body)+'</div>';
const inlineMathHTML=body=>'<span data-writing-inline-math="true">'+escapeHTML(body)+'</span>';
const footnoteHTML=(label,body)=>'<span data-writing-footnote="'+escapeHTML(label)+'" data-body="'+escapeHTML(body)+'">['+escapeHTML(label)+']</span>';
const sourceLine=(state,line)=>state.src.slice(state.bMarks[line]+state.tShift[line],state.eMarks[line]);
parser.block.ruler.before('fence','writing_blocks',(state,start,end,silent)=>{
 const line=sourceLine(state,start).trim();
 const kind=line==='$$'?'math':line.toUpperCase()==='[TOC]'?'toc':start===0&&state.parentType==='root'&&line==='---'?'yaml':'';
 if(!kind)return false;
 let next=start+1;
 if(kind!=='toc'){
  while(next<end&&sourceLine(state,next).trim()!==(kind==='yaml'?'---':'$$')&&!(kind==='yaml'&&sourceLine(state,next).trim()==='...'))next++;
  if(next===end)return false;
  if(kind==='yaml'){
   const yaml=state.getLines(start+1,next,0,false);
   if(!yaml.split('\n').every(line=>!line.trim()||line.trimStart().startsWith('#'))&&!/^[^\s:][^:\n]*:(?:\s|$)/m.test(yaml)&&!/^\s*\{/.test(yaml))return false;
  }
 }
 if(silent)return true;
 const token=state.push('writing_block','div',0);
 token.meta=kind;token.content=kind==='toc'?'':state.getLines(start+1,next,0,false);
 state.line=next+Number(kind!=='toc');token.map=[start,state.line];
 return true;
},{alt:['paragraph']});
parser.renderer.rules.writing_block=(tokens,i)=>structureHTML(tokens[i].meta,tokens[i].content)+'\n';
parser.block.ruler.before('reference','writing_footnote',(state,start,end,silent)=>{
 const m=/^\[\^([^\[\]\r\n]{1,120})\]:[ \t]*(.*)$/.exec(sourceLine(state,start));
 if(!m||state.sCount[start]-state.blkIndent>=4)return false;
 if(silent)return true;
 let next=start+1;
 const lines=[m[2]];
 while(next<end){
  const line=state.src.slice(state.bMarks[next],state.eMarks[next]);
  if(/^(?: {4}|\t)/.test(line)){lines.push(line.replace(/^(?: {4}|\t)/,''));next++;continue;}
  if(!line.trim()&&next+1<end&&state.sCount[next+1]>=4){lines.push('');next++;continue;}
  break;
 }
 const notes=state.env.writingFootnotes??=Object.create(null);
 notes[normalizeLabel(m[1])]??=lines.join('\n');
 state.line=next;
 return true;
});
parser.inline.ruler.before('link','writing_footnote',(state,silent)=>{
 if(state.linkLevel)return false;
 const match=/^\[\^([^\[\]\r\n]{1,120})\]/.exec(state.src.slice(state.pos,state.posMax));
 const body=match&&state.env.writingFootnotes?.[normalizeLabel(match[1])];
 if(typeof body!=='string')return false;
 if(!silent){const token=state.push('writing_footnote','span',0);token.meta=match[1];token.content=body;}
 state.pos+=match[0].length;
 return true;
});
parser.inline.ruler.before('emphasis','writing_inline_math',(state,silent)=>{
 const tail=state.src.slice(state.pos),match=/^\$(?![\s$])((?:\\.|[^$\n\\])+?)\$(?![\d$])/.exec(tail);
 if(!match||/\s$/.test(match[1])||match[1].length>30000)return false;
 if(!silent){const token=state.push('writing_inline_math','span',0);token.content=match[1];}
 state.pos+=match[0].length;return true;
});
parser.renderer.rules.writing_inline_math=(tokens,i)=>inlineMathHTML(tokens[i].content);
parser.renderer.rules.writing_footnote=(tokens,i)=>footnoteHTML(tokens[i].meta,tokens[i].content);
// Wrap Markdown It's link rule so relative source syntax survives its normal URL validation.
const linkRule=parser.inline.ruler.__rules__.find(rule=>rule.name==='link').fn;
parser.inline.ruler.at('link',(state,silent)=>{
 const start=state.pos,firstToken=state.tokens.length,inside=state.linkLevel;
 if(!linkRule(state,silent))return false;
 if(silent||inside)return true;
 const end=parser.helpers.parseLinkLabel(state,start,true),tail=state.src.slice(end+1,state.pos);
 if(tail.startsWith('('))return true;
 const label=(tail?tail.slice(1,-1):'')||state.src.slice(start+1,end);
 if(labelPattern.test(label))state.tokens.slice(firstToken).find(token=>token.type==='link_open')?.attrSet('data-writing-ref',label);
 return true;
});
const reviewDate=value=>typeof value==='string'&&value.length<=30&&Number.isFinite(Date.parse(value))?value:null;
const writingReactionPattern=/^(?:like|heart|idea|done|question|star|fire|note|emoji-[a-f0-9]{1,6}(?:-[a-f0-9]{1,6}){0,15})$/;
const safeReactions=attrs=>[...new Set([attrs['data-writing-reaction'],...String(attrs['data-writing-reaction-values']||'').split(',')].filter(key=>writingReactionPattern.test(key)))].slice(0,8);
const writingColorPattern=/^(gray|brown|orange|yellow|green|blue|purple|pink|red)$/;
const allowed=new Set('p h1 h2 h3 h4 h5 h6 strong b em i u mark s del blockquote ul ol li pre code hr br a img table thead tbody tr th td'.split(' '));
const forbidden=new Set('script style iframe object embed svg math template form input textarea select'.split(' '));
function fromMarkdown(source,{images=[],tables=false,local}={}){
 if(typeof source!=='string'||source.length>48000000)throw Error('Markdown 文件过大');
 const output=[...images],warnings=[];let hasTable=false;
 const sanitize=node=>{
  if(node.type==='text'){if(!node.data.trim()&&['root','ul','ol','li','blockquote','table','thead','tbody','tr'].includes(node.parent?.name||node.parent?.type))return '';return escapeHTML(node.data);}
  if(forbidden.has(node.name))return '';
  const children=(node.children||[]).map(sanitize).join(''),name=node.name,attrs=node.attribs||{};
  if(name==='div'&&['math','toc','yaml'].includes(attrs['data-writing-block']))return structureHTML(attrs['data-writing-block'],text(node));
  if(name==='span'&&attrs['data-writing-inline-math']==='true')return inlineMathHTML(text(node).slice(0,30000));
  if(name==='span'&&labelPattern.test(attrs['data-writing-footnote']||''))return footnoteHTML(attrs['data-writing-footnote'],attrs['data-body']||'');
  if(name==='span'&&/^fomo:\/\/note\/[a-zA-Z0-9-]{1,100}$/.test(attrs['data-writing-source']||''))return '<span data-writing-source="'+attrs['data-writing-source']+'"'+(reviewDate(attrs['data-writing-source-date'])?' data-writing-source-date="'+escapeHTML(attrs['data-writing-source-date'])+'"':'')+'>'+children+'</span>';
  if(name==='span'&&writingReactionPattern.test(attrs['data-writing-reaction']||''))return '<span data-writing-reaction="'+attrs['data-writing-reaction']+'"'+(/^[a-zA-Z0-9-]{1,100}$/.test(attrs['data-writing-reaction-id']||'')?' data-writing-reaction-id="'+attrs['data-writing-reaction-id']+'"':'')+(safeReactions(attrs).length>1?' data-writing-reaction-values="'+safeReactions(attrs).join(',')+'"':'')+'>'+children+'</span>';
  if(name==='span'&&/^[a-zA-Z0-9-]{1,100}$/.test(attrs['data-writing-comment']||'')&&attrs['data-writing-comment-body']?.trim()&&attrs['data-writing-comment-body'].length<=1000)return '<span data-writing-comment="'+attrs['data-writing-comment']+'" data-writing-comment-body="'+escapeHTML(attrs['data-writing-comment-body'])+'"'+(reviewDate(attrs['data-writing-comment-created'])?' data-writing-comment-created="'+escapeHTML(attrs['data-writing-comment-created'])+'"':'')+'>'+children+'</span>';
  if(name==='span'&&writingColorPattern.test(attrs['data-writing-color']||''))return '<span data-writing-color="'+attrs['data-writing-color']+'">'+children+'</span>';
  if(name==='mark'&&writingColorPattern.test(attrs['data-writing-highlight']||''))return '<mark data-writing-highlight="'+attrs['data-writing-highlight']+'">'+children+'</mark>';
  if(!allowed.has(name))return children;
  if(name==='ul'){
   const items=(node.children||[]).filter(child=>child.name==='li');
   const rendered=items.map(item=>{const body=(item.children||[]).map(sanitize).join('').trim(),marker=/^(<p>)?\[([ xX])\]\s*/.exec(body);return {body,marker,checked:item.attribs?.['data-checked']==='true'};});
   if(items.length&&rendered.every(item=>item.marker)||attrs['data-task-list']==='true'&&items.length){
    return '<ul data-task-list="true">'+rendered.map(item=>'<li data-task-item="true" data-checked="'+String(item.marker?item.marker[2].toLowerCase()==='x':item.checked)+'">'+(item.marker?item.body.replace(item.marker[0],item.marker[1]||''):item.body)+'</li>').join('')+'</ul>';
   }
  }
  if(name==='table')hasTable=true;
  if(name==='th'||name==='td'){const align=attrs.align||attrs['data-align']||'';const style=/text-align\s*:\s*(left|center|right)/i.exec(attrs.style||'');const value=['left','center','right'].includes(align)?align:(style?style[1].toLowerCase():'');const attributes=value&&value!=='left'?' data-align="'+value+'" style="text-align:'+value+'"':'';return '<'+name+attributes+'>'+children+'</'+name+'>';}
  if(name==='img'){
   const src=attrs.src||'';if(!validImage(src)&&!(local&&src)){warnings.push('图片未嵌入：'+(attrs.alt||src));return '<p>'+escapeHTML('图片：'+(attrs.alt||'')+' '+src)+'</p>';}
   const index=output.push(src)-1;const width=/^fomo-width:([1-9][0-9]|100)$/.exec(attrs.title||'')?.[1];return '<img data-image-index="'+index+'" alt="'+escapeHTML(attrs.alt||'')+'"'+(width?' data-image-width="'+width+'"':'')+'>';
  }
  if(name==='a'){
   let href=attrs.href||'';
   if(local&&href&&!safeURL(href)){
    const key='https://local.invalid/'+local.key+'/'+local.links.size+'/';
    local.links.set(key,href);href=key;
   }
   if(!safeURL(href))return children;
   const ref=/^fomo:\/\/note\/([a-zA-Z0-9-]{1,100})$/.exec(href);
   return '<a href="'+escapeHTML(href)+'"'+(ref?' data-memo-id="'+ref[1]+'"':'')+(labelPattern.test(attrs['data-writing-ref']||'')?' data-writing-ref="'+escapeHTML(attrs['data-writing-ref'])+'"':'')+(attrs.title?' title="'+escapeHTML(attrs.title)+'"':'')+'>'+children+'</a>';
  }
  const codeLanguage=attrs['data-language']||(/^language-([a-zA-Z0-9_+-]{1,40})$/.exec(attrs.class||'')||[])[1]||'';
  const attributes=name==='ol'&&/^\d+$/.test(attrs.start||'')?' start="'+attrs.start+'"':['pre','code'].includes(name)&&/^[a-zA-Z0-9_+-]{1,40}$/.test(codeLanguage)?' data-language="'+codeLanguage+'"':'';
  return '<'+name+attributes+'>'+children+(name==='br'||name==='hr'?'':'</'+name+'>');
 };
 let rendered;
 if(local){
  const env={},tokens=parser.parse(source,env),lines=source.split('\n');
  const usedNotes=new Set(),usedLinks=new Set();
  for(const token of tokens){
   if(token.type==='html_block')local.raw=true;
   // These extensions appear as literal text in the visual editor.
   if(token.type==='inline'&&(/\[\[[^\n]+?\]\]|(?:^|[^\w$])\$[^\n$]+\$|\{#[\w-]+\}\s*$/u.test(token.content)))local.raw=true;
   for(const child of token.children||[]){
    if(child.type==='html_inline')local.raw=true;
    if(child.type==='writing_footnote')usedNotes.add(normalizeLabel(child.meta));
    const ref=child.attrGet('data-writing-ref');
    if(ref)usedLinks.add(normalizeLabel(ref));
   }
  }
  // An unused definition has no node in the visual editor. Keep the original safe.
  if(Object.keys(env.writingFootnotes||{}).some(key=>!usedNotes.has(key))||
     Object.keys(env.references||{}).some(key=>!usedLinks.has(key)))local.raw=true;
  for(const token of tokens){
   if(token.level!==0||!token.map)continue;
   const [start,end]=token.map;
   local.blocks.push(lines.slice(start,end).join('\n').trimEnd());
  }
  rendered=parser.renderer.render(tokens,parser.options,env);
 }else rendered=parser.render(source);
 const html=parseDocument(rendered).children.map(sanitize).join('');
 if(hasTable&&!tables)throw Error('此文稿包含表格；当前阶段暂不插入，原 Markdown 已保留在输入框中');
 const bytes=src=>{const raw=src.slice(src.indexOf(',')+1);return raw.length*3/4-(raw.endsWith('==')?2:raw.endsWith('=')?1:0);};if(output.some(src=>bytes(src)>8*1024*1024)||output.reduce((sum,src)=>sum+bytes(src),0)>32*1024*1024)throw Error('单张图片不能超过 8 MB，图片总大小不能超过 32 MB');
 return {html,images:output,warnings};
}
function toMarkdown(html,{content='',images=[],imageURL=index=>images[index],reuse}={}){
 if(!html)return content+images.map((_,index)=>imageURL(index)?'\n\n![笔记图片]('+imageURL(index)+')':'').join('');
 const linkTitle=title=>title?' "'+title.replace(/["\\]/g,ch=>'\\'+ch)+'"':'';
 const notes=new Map(),references=new Map(),used=new Set(),destination=url=>/[()\s<>]/.test(url)?'<'+url.replace(/>/g,'%3E')+'>':url;
 const wrap=(value,marker)=>{const match=/^(\s*)([\s\S]*?)(\s*)$/.exec(value);return match[1]+(match[2]?marker+match[2]+marker:'')+match[3];};
 const inline=node=>{
  if(node.type==='text')return escapeText(node.data);
  if(forbidden.has(node.name))return '';
  const value=(node.children||[]).map(inline).join(''),name=node.name,attrs=node.attribs||{};
  if(name==='strong'||name==='b')return wrap(value,'**');
  if(name==='em'||name==='i')return wrap(value,'*');
  if(name==='s'||name==='del')return wrap(value,'~~');
  if(name==='span'&&/^fomo:\/\/note\/[a-zA-Z0-9-]{1,100}$/.test(attrs['data-writing-source']||''))return '<span data-writing-source="'+attrs['data-writing-source']+'"'+(reviewDate(attrs['data-writing-source-date'])?' data-writing-source-date="'+escapeHTML(attrs['data-writing-source-date'])+'"':'')+'>'+value+'</span>';
  if(name==='span'&&writingReactionPattern.test(attrs['data-writing-reaction']||''))return '<span data-writing-reaction="'+attrs['data-writing-reaction']+'"'+(/^[a-zA-Z0-9-]{1,100}$/.test(attrs['data-writing-reaction-id']||'')?' data-writing-reaction-id="'+attrs['data-writing-reaction-id']+'"':'')+(safeReactions(attrs).length>1?' data-writing-reaction-values="'+safeReactions(attrs).join(',')+'"':'')+'>'+value+'</span>';
  if(name==='span'&&/^[a-zA-Z0-9-]{1,100}$/.test(attrs['data-writing-comment']||'')&&attrs['data-writing-comment-body']?.trim()&&attrs['data-writing-comment-body'].length<=1000)return '<span data-writing-comment="'+attrs['data-writing-comment']+'" data-writing-comment-body="'+escapeHTML(attrs['data-writing-comment-body'])+'"'+(reviewDate(attrs['data-writing-comment-created'])?' data-writing-comment-created="'+escapeHTML(attrs['data-writing-comment-created'])+'"':'')+'>'+value+'</span>';
  if(name==='span'&&writingColorPattern.test(attrs['data-writing-color']||''))return '<span data-writing-color="'+attrs['data-writing-color']+'">'+value+'</span>';
  if(name==='mark'&&writingColorPattern.test(attrs['data-writing-highlight']||''))return '<mark data-writing-highlight="'+attrs['data-writing-highlight']+'">'+value+'</mark>';
  if(name==='u'||name==='mark')return '<'+name+'>'+value+'</'+name+'>';
  if(name==='code'){const raw=text(node),fence='`'.repeat(Math.max(1,...Array.from(raw.matchAll(/`+/g),m=>m[0].length+1)));return fence+' '+raw+' '+fence;}
  if(name==='br')return '\\'+'\n';

  if(name==='span'&&attrs['data-writing-inline-math']==='true'){const body=text(node);return body.includes(String.fromCharCode(10))?inlineMathHTML(body):'$'+body+'$';}
  const footnote=attrs['data-writing-footnote'],reference=attrs['data-writing-ref'];
  if(name==='span'&&labelPattern.test(footnote||'')){
   const body=attrs['data-body']||'';
   let label=footnote,key=normalizeLabel(label),suffix=2;
   while(notes.has(key)&&notes.get(key).body!==body){label=footnote.slice(0,110)+'-'+suffix++;key=normalizeLabel(label);}
   notes.set(key,{label,body});
   return '[^'+label+']';
  }
  if(name==='a'&&safeURL(attrs.href)&&labelPattern.test(reference||'')){
   let label=reference,key=normalizeLabel(label),suffix=2;
   const same=value=>value.href===attrs.href&&value.title===attrs.title;
   while(references.has(key)&&!same(references.get(key))){label=reference.slice(0,110)+'-'+suffix++;key=normalizeLabel(label);}
   references.set(key,{label,href:attrs.href,title:attrs.title});
   return '['+value+']['+label+']';
  }
  if(name==='a'&&safeURL(attrs.href))return '['+value+'](<'+attrs.href.replace(/>/g,'%3E')+'>'+linkTitle(attrs.title)+')';
  if(name==='img'){
   const index=Number(attrs['data-image-index']);if(!Number.isInteger(index)||index<0||!imageURL(index))return '';
   used.add(index);const width=/^(?:[1-9][0-9]|100)$/.test(attrs['data-image-width']||'')?attrs['data-image-width']:null;return '!['+escapeText(attrs.alt||'')+']('+destination(imageURL(index))+(width?' "fomo-width:'+width+'"':'')+')';
  }
  return value;
 };
 const block=node=>{
  const name=node.name,children=node.children||[];
  if(node.type==='text')return node.data.trim()?escapeText(node.data):'';
  if(forbidden.has(name))return '';
  if(/^h[1-6]$/.test(name))return '#'.repeat(Number(name[1]))+' '+children.map(inline).join('')+'\n\n';
  const kind=node.attribs?.['data-writing-block'];
  if(name==='div'&&kind==='toc')return '[TOC]\n\n';
  if(name==='div'&&kind==='math')return '$$\n'+text(node)+'\n$$\n\n';
  if(name==='div'&&kind==='yaml')return '';
  if(name==='p')return children.map(inline).join('')+'\n\n';
  if(name==='pre'){
   const code=children.find(child=>child.name==='code'),raw=text(code||node),fence='`'.repeat(Math.max(3,...Array.from(raw.matchAll(/`+/g),m=>m[0].length+1))),language=code?.attribs?.['data-language']||'';
   return fence+language+'\n'+raw.replace(/\n$/,'')+'\n'+fence+'\n\n';
  }
  if(name==='blockquote')return children.map(block).join('').trimEnd().split('\n').map(line=>'> '+line).join('\n')+'\n\n';
  if(name==='ul'||name==='ol'){
   const start=Number(node.attribs?.start)||1;
   return children.filter(child=>child.name==='li').map((child,index)=>{const prefix=name==='ol'?String(start+index)+'. ':node.attribs?.['data-task-list']==='true'?(child.attribs?.['data-checked']==='true'?'- [x] ':'- [ ] '):'- ',body=(child.children||[]).map(block).join('').trim();return body.split('\n').map((line,i)=>(i?' '.repeat(prefix.length):prefix)+line).join('\n');}).join('\n')+'\n\n';
  }
  if(name==='hr')return '---\n\n';
  if(name==='table'){
   const rows=[];let alignment=[];const collect=n=>{if(n.name==='tr'){const cells=(n.children||[]).filter(c=>['td','th'].includes(c.name));if(!rows.length)alignment=cells.map(c=>c.attribs?.['data-align']||/text-align:\s*(left|center|right)/.exec(c.attribs?.style||'')?.[1]||'left');rows.push(cells.map(c=>(c.children||[]).map(inline).join('').replace(/\|/g,'\\|').replace(/\n/g,' ')));}else for(const c of n.children||[])collect(c);};collect(node);
   if(!rows.length)return '';const width=Math.max(...rows.map(row=>row.length)),line=row=>'| '+Array.from({length:width},(_,i)=>row[i]||'').join(' | ')+' |';
   return [line(rows[0]),line(Array.from({length:width},(_,i)=>alignment[i]==='center'?':---:':alignment[i]==='right'?'---:':'---')),...rows.slice(1).map(line)].join('\n')+'\n\n';
  }
  if(['img','a','code','strong','em','u','mark','s','del','br'].includes(name))return inline(node);
  return children.map(block).join('');
 };
 const nodes=parseDocument(html).children;
 const yaml=nodes.find(node=>node.name==='div'&&node.attribs?.['data-writing-block']==='yaml');
 let result=nodes.map((node,i)=>{
  const value=block(node);
  return reuse?.(i,value)??value;
 }).join('').trim();
 if(yaml)result='---\n'+text(yaml)+'\n---\n\n'+result;
 images.forEach((_,index)=>{if(!used.has(index)&&imageURL(index))result+='\n\n![笔记图片]('+destination(imageURL(index))+')';});
 const definitions=[
  ...[...notes.values()].map(({label,body})=>'[^'+label+']: '+body.replace(/\n/g,'\n    ')),
  ...[...references.values()].map(({label,href,title})=>'['+label+']: '+destination(href)+linkTitle(title))
 ];
 return (result+(definitions.length?'\n\n'+definitions.join('\n\n'):'')).trim();
}

const aiParser=new MarkdownIt({html:false,linkify:false,typographer:false,breaks:true});
aiParser.validateLink=url=>typeof url==='string'&&/^https?:\/\//i.test(url)&&safeURL(url);
aiParser.renderer.rules.image=(tokens,i)=>'<span class="ai-image-placeholder">[图片：'+escapeHTML(tokens[i].content||'未附带原图')+']</span>';
function renderAI(source){return aiParser.render(String(source??'').slice(0,60000));}
// Match the editor's ordinary block text representation for local search and
// history. Keep headings as text, list markers and stable note-reference URLs.
function plainTextHTML(html){
 function block(n,depth=0){
  if(n.type==='text')return n.data||'';const tag=n.name||'',attrs=n.attribs||{},children=n.children||[];
  if(tag==='img')return '';if(tag==='br')return '\n';
  if(tag==='a'&&/^fomo:\/\/note\/[a-zA-Z0-9-]{1,100}$/.test(attrs.href||''))return attrs.href;
  if((tag==='p'||/^h[1-6]$/.test(tag))&&children.length===1&&children[0].name==='br')return '';
  if(tag==='ul'||tag==='ol')return children.filter(c=>c.name==='li').map((c,i)=>'  '.repeat(depth)+(tag==='ol'?String((Number(attrs.start)||1)+i)+'. ':c.attribs?.['data-checked']==='true'?'- [x] ':'- ')+block(c,depth+1).trim()).join('\n');
  const inline=['p','h1','h2','h3','h4','h5','h6','span','strong','em','b','i','s','del','code','a','u','mark','pre'].includes(tag);
  return children.map(c=>block(c,depth)).join(inline?'':'\n');
 }
 return block(parseDocument(String(html||''))).trim();
}
module.exports={fromMarkdown,toMarkdown,safeURL,renderAI,plainTextHTML};
