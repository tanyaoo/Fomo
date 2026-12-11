'use strict';
const MarkdownIt=require('markdown-it'),{parseDocument}=require('htmlparser2');
const validImage=src=>typeof src==='string'&&src.length<=12000000&&/^data:image\/(png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(src);
const safeURL=href=>typeof href==='string'&&!/[\u0000-\u0020\u007f]/.test(href)&&/^(?:https?:\/\/|mailto:|fomo:\/\/note\/[a-zA-Z0-9-]{1,100}$)/i.test(href);
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const escapeText=value=>String(value).replace(/([\\`*_[\]<>~#])/g,'\\$1');
const text=node=>node.type==='text'?node.data:(node.children||[]).map(text).join('');
const parser=new MarkdownIt({html:true,linkify:false,typographer:false,breaks:false});
parser.renderer.rules.softbreak=()=> ' ';
parser.validateLink=url=>safeURL(url)||validImage(url)||!/^\s*(?:javascript|vbscript|data|file):/i.test(url);
const allowed=new Set('p h1 h2 h3 h4 h5 h6 strong b em i u mark s del blockquote ul ol li pre code hr br a img table thead tbody tr th td'.split(' '));
const forbidden=new Set('script style iframe object embed svg math template form input textarea select'.split(' '));
function fromMarkdown(source,{images=[],tables=false}={}){
 if(typeof source!=='string'||source.length>48000000)throw Error('Markdown 文件过大');
 const output=[...images],warnings=[];let hasTable=false;
 const sanitize=node=>{
  if(node.type==='text'){if(!node.data.trim()&&['root','ul','ol','li','blockquote','table','thead','tbody','tr'].includes(node.parent?.name||node.parent?.type))return '';return escapeHTML(node.data);}
  if(forbidden.has(node.name))return '';
  const children=(node.children||[]).map(sanitize).join(''),name=node.name,attrs=node.attribs||{};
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
   const src=attrs.src||'';if(!validImage(src)){warnings.push('图片未嵌入：'+(attrs.alt||src));return '<p>'+escapeHTML('图片：'+(attrs.alt||'')+' '+src)+'</p>';}
   let index=output.indexOf(src);if(index<0){index=output.length;output.push(src);}return '<img data-image-index="'+index+'" alt="'+escapeHTML(attrs.alt||'')+'">';
  }
  if(name==='a'){
   const href=attrs.href||'';if(!safeURL(href))return children;
   const ref=/^fomo:\/\/note\/([a-zA-Z0-9-]{1,100})$/.exec(href);
   return '<a href="'+escapeHTML(href)+'"'+(ref?' data-memo-id="'+ref[1]+'"':'')+'>'+children+'</a>';
  }
  const codeLanguage=attrs['data-language']||(/^language-([a-zA-Z0-9_+-]{1,40})$/.exec(attrs.class||'')||[])[1]||'';
  const attributes=name==='ol'&&/^\d+$/.test(attrs.start||'')?' start="'+attrs.start+'"':['pre','code'].includes(name)&&/^[a-zA-Z0-9_+-]{1,40}$/.test(codeLanguage)?' data-language="'+codeLanguage+'"':'';
  return '<'+name+attributes+'>'+children+(name==='br'||name==='hr'?'':'</'+name+'>');
 };
 const html=parseDocument(parser.render(source)).children.map(sanitize).join('');
 if(hasTable&&!tables)throw Error('此文稿包含表格；当前阶段暂不插入，原 Markdown 已保留在输入框中');
 const bytes=src=>{const raw=src.slice(src.indexOf(',')+1);return raw.length*3/4-(raw.endsWith('==')?2:raw.endsWith('=')?1:0);};if(output.some(src=>bytes(src)>8*1024*1024)||output.reduce((sum,src)=>sum+bytes(src),0)>32*1024*1024)throw Error('单张图片不能超过 8 MB，图片总大小不能超过 32 MB');
 return {html,images:output,warnings};
}
function toMarkdown(html,{content='',images=[],imageURL=index=>images[index]}={}){
 if(!html)return content+images.map((_,index)=>imageURL(index)?'\n\n![笔记图片]('+imageURL(index)+')':'').join('');
 const used=new Set(),destination=url=>/[()\s<>]/.test(url)?'<'+url.replace(/>/g,'%3E')+'>':url;
 const wrap=(value,marker)=>{const match=/^(\s*)([\s\S]*?)(\s*)$/.exec(value);return match[1]+(match[2]?marker+match[2]+marker:'')+match[3];};
 const inline=node=>{
  if(node.type==='text')return escapeText(node.data);
  if(forbidden.has(node.name))return '';
  const value=(node.children||[]).map(inline).join(''),name=node.name,attrs=node.attribs||{};
  if(name==='strong'||name==='b')return wrap(value,'**');
  if(name==='em'||name==='i')return wrap(value,'*');
  if(name==='s'||name==='del')return wrap(value,'~~');
  if(name==='u'||name==='mark')return '<'+name+'>'+value+'</'+name+'>';
  if(name==='code'){const raw=text(node),fence='`'.repeat(Math.max(1,...Array.from(raw.matchAll(/`+/g),m=>m[0].length+1)));return fence+' '+raw+' '+fence;}
  if(name==='br')return '\\'+'\n';
  if(name==='a'&&safeURL(attrs.href))return '['+value+'](<'+attrs.href.replace(/>/g,'%3E')+'>)';
  if(name==='img'){
   const index=Number(attrs['data-image-index']);if(!Number.isInteger(index)||index<0||!imageURL(index))return '';
   used.add(index);return '!['+escapeText(attrs.alt||'笔记图片')+']('+destination(imageURL(index))+')';
  }
  return value;
 };
 const block=node=>{
  const name=node.name,children=node.children||[];
  if(node.type==='text')return node.data.trim()?escapeText(node.data):'';
  if(forbidden.has(name))return '';
  if(/^h[1-6]$/.test(name))return '#'.repeat(Number(name[1]))+' '+children.map(inline).join('')+'\n\n';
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
 let result=parseDocument(html).children.map(block).join('').trim();
 images.forEach((_,index)=>{if(!used.has(index)&&imageURL(index))result+='\n\n![笔记图片]('+destination(imageURL(index))+')';});
 return result;
}
module.exports={fromMarkdown,toMarkdown,safeURL};
