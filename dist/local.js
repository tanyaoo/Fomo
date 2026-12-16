'use strict';
const $=s=>document.querySelector(s);
const source=$('#source'),preview=$('#preview'),pages=$('#pages'),side=$('#sidebar');
const compact=matchMedia('(max-width:820px)'),small=matchMedia('(max-width:680px)');
const icons={...window.memoIcons};
for(const [key,d] of Object.entries({
  sidebar:'M3 4h18v16H3z M9 4v16',
  file:'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h5',
  folder:'M3 5h7l2 3h9v12H3z',
  folderPlus:'M3 5h7l2 3h9v12H3z M9 14h6 M12 11v6'
}))icons[key]='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+d+'"/></svg>';
for(const el of document.querySelectorAll('[data-icon]')){
  el.innerHTML=icons[el.dataset.icon];
  if(el.title)el.setAttribute('aria-label',el.title);
}
let doc=null,mode='edit',dirty=false,warning=false,busy=false,quit=false,parent=null;
let library,revision=0,draftTimer,renderTimer,searchTimer,paint=0,seq=0;
const expanded=new Set();
async function api(op,data={}){
  const result=await window.localFiles.request(op,data);
  if(result.error)throw Error(result.error);
  return result.value;
}
function notice(msg=''){
  $('#notice').hidden=!msg;
  $('#notice span').textContent=msg;
}
$('#notice button').onclick=()=>notice();
function status(text){
  $('#status').textContent=text;
  $('#status').classList.toggle('dirty',warning||dirty);
  document.title=(dirty?'● ':'')+(doc?.name||'本地写作')+' · Fomo';
}
let requestedFile;
function takeRequest(){
  if(!requestedFile||busy||document.querySelector('dialog[open]'))return;
  const id=requestedFile;
  requestedFile=null;
  switchTo('open',{id});
}
window.localFiles.onResult(id=>{requestedFile=id;takeRequest();});
document.addEventListener('close',()=>queueMicrotask(takeRequest),true);
async function run(fn){
  if(busy)return;
  busy=true;source.readOnly=true;$('#more').open=false;notice();
  try{await fn();}
  catch(error){notice(error.message);if(quit){quit=false;await api('cancelQuit');}}
  finally{
    busy=false;source.readOnly=false;
    if(quit){quit=false;requestClose();}
    else takeRequest();
  }
}
function sidebar(open){
  side.hidden=!open;$('#toggle').setAttribute('aria-expanded',String(open));
}
$('#toggle').onclick=()=>sidebar(side.hidden);
compact.onchange=()=>sidebar(!compact.matches);
small.onchange=()=>{if(mode==='split'&&small.matches)setMode('edit');};
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#more'))$('#more').open=false;
  if(compact.matches&&e.target.closest('main'))sidebar(false);
});
function button(icon,title,action){
  const b=document.createElement('button');
  b.type='button';b.dataset.icon=icon;b.title=title;b.setAttribute('aria-label',title);
  b.innerHTML=icons[icon];b.onclick=action;return b;
}
function message(node,text){
  const row=document.createElement('div');row.className='muted';row.textContent=text;node.append(row);
}
function item(row,label=row.name){
  const b=button(row.dir?'folder':'file',row.path||label,()=>switchTo(row.id?'open':'new',{id:row.id}));
  b.className='item';b.removeAttribute('data-icon');b.dataset.path=row.path||'';
  const span=document.createElement('span');span.textContent=label;b.append(span);
  if(!row.dir&&doc&&doc.path===row.path)b.classList.add('current');
  if(row.draft){const badge=document.createElement('small');badge.textContent='草稿';b.append(badge);}
  return b;
}
function recent(){
  const root=$('#recent'),q=$('#search').value.trim().toLowerCase();
  root.replaceChildren();
  if(library.untitled&&!q)root.append(item({path:null,name:'未命名.md',draft:true}));
  const rows=library.recent.filter(r=>r.name.toLowerCase().includes(q));
  function more(start){
    for(const row of rows.slice(start,start+12))root.append(item(row));
    if(rows.length>start+12){
      const b=document.createElement('button');b.textContent='显示更多';
      b.onclick=()=>{b.remove();more(start+12);};root.append(b);
    }
  }
  more(0);
  if(!root.children.length)message(root,q?'无匹配文件':'还没有打开过文件');
}
function folder(node,row,root,query,token){
  const bar=document.createElement('div'),branch=document.createElement('div'),actions=document.createElement('div');
  bar.className='folder';branch.className='branch';actions.className='actions';
  const label=item({...row,dir:true});
  actions.append(button('plus','在此新建 Markdown',()=>switchTo('new',{create:true,parent:row.id},row.id)),
    button('folderPlus','新建子文件夹',()=>{
      $('#folderName').value='';$('#folderDialog').showModal();
      $('#folderDialog').onclose=()=>{
        if($('#folderDialog').returnValue==='ok')run(async()=>{
          await api('folder',{id:row.id,name:$('#folderName').value.trim()});
          expanded.add(row.id);tree();
        });
      };
    }));
  if(root)actions.append(button('close','从列表移除，保留磁盘文件',()=>run(async()=>{
    if(!confirm('从列表移除「'+row.name+'」及相关最近记录？磁盘文件和恢复草稿会保留。'))return;
    await api('remove',{id:row.id});await refresh();
  })));
  bar.append(label,actions);node.append(bar,branch);
  let generation=0;
  async function show(open){
    const n=++generation;
    branch.hidden=!open;branch.replaceChildren();label.setAttribute('aria-expanded',String(open));
    if(!open)return;
    message(branch,'读取中…');
    try{
      const result=await api('list',{id:row.id,query,seq:token});
      if(!result||n!==generation||token!==seq)return;
      branch.replaceChildren();
      if(result.limited)message(branch,'仅列出前 '+result.rows.length+' 项，请缩小搜索范围');
      if(result.skipped)message(branch,'已跳过 '+result.skipped+' 个不可读目录');
      if(!result.rows.length)message(branch,query?'无匹配文件':'暂无 Markdown 文件');
      function page(start){
        for(const child of result.rows.slice(start,start+100)){
          if(child.dir)folder(branch,child,false,'',token);
          else branch.append(item(child,query?child.relative:child.name));
        }
        if(result.rows.length>start+100){
          const b=document.createElement('button');b.textContent='显示更多';
          b.onclick=()=>{b.remove();page(start+100);};branch.append(b);
        }
      }
      page(0);
    }catch(e){if(n===generation){branch.replaceChildren();message(branch,e.message);}}
  }
  label.onclick=()=>{const open=branch.hidden;if(open)expanded.add(row.id);else expanded.delete(row.id);show(open);};
  show(!!query||expanded.has(row.id));
}
function tree(){
  const root=$('#tree'),q=$('#search').value.trim();
  root.replaceChildren();seq++;
  if(!library.roots.length)message(root,'添加文件夹以浏览 .md 文件');
  for(const row of library.roots)folder(root,row,true,q,seq);
}
async function refresh(){
  library=await api('library');recent();tree();
}
$('#search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{tree();recent();},180);};
function section(outline){
  $('#outline').hidden=!outline;$('#browser').hidden=outline;
  $('#outlineTab').setAttribute('aria-pressed',String(outline));
  $('#filesTab').setAttribute('aria-pressed',String(!outline));
  if(outline)render().catch(e=>notice(e.message));
}
$('#outlineTab').onclick=()=>section(true);
$('#filesTab').onclick=()=>section(false);
function headings(){
  const outline=$('#outline');outline.replaceChildren();
  const lines=source.value.split('\n'),offsets=[];
  let offset=0;
  for(const line of lines){offsets.push(offset);offset+=line.length+1;}
  for(const title of preview.querySelectorAll('[data-line]')){
    const b=document.createElement('button');
    b.className='item level'+title.tagName[1];
    b.title=b.textContent=title.textContent||'无标题';
    b.onclick=()=>{
      for(const other of outline.children)other.classList.toggle('current',other===b);
      if(compact.matches)sidebar(false);
      if(!preview.hidden)preview.scrollTop+=title.getBoundingClientRect().top-preview.getBoundingClientRect().top-24;
      if(!source.hidden){
        const start=offsets[Number(title.dataset.line)]||0;
        source.focus();source.setSelectionRange(start,start);
        // Measure a wrapped prefix at the editor's actual width.
        const mirror=source.cloneNode();mirror.removeAttribute('id');mirror.className='measure';
        mirror.value=source.value.slice(0,start)+'x';
        pages.append(mirror);
        source.scrollTop=Math.max(0,mirror.scrollHeight-parseFloat(getComputedStyle(mirror).lineHeight)-24);
        mirror.remove();
      }
    };
    outline.append(b);
  }
  if(!outline.children.length)message(outline,'还没有标题');
}
function count(){
  $('#count').textContent=source.value.length.toLocaleString()+' 字符';
}
function position(){
  return {start:source.selectionStart,end:source.selectionEnd,top:source.scrollTop,read:preview.scrollTop,mode};
}
async function checkpoint(leaving=false){
  clearTimeout(draftTimer);
  if(!doc)return;
  const rev=revision;
  await api('checkpoint',{text:source.value,position:position(),leaving});
  if(rev===revision&&dirty&&!warning)status('草稿已保留');
}
function onInput(){
  dirty=true;$('#move').disabled=true;revision++;status(warning?'原件有变化':'未保存');count();
  clearTimeout(draftTimer);clearTimeout(renderTimer);
  draftTimer=setTimeout(async()=>{
    try{await checkpoint();library=await api('library');recent();}
    catch(e){status('草稿失败');notice(e.message);}
  },450);
  if(mode==='split'||!$('#outline').hidden)renderTimer=setTimeout(()=>render().catch(e=>notice(e.message)),240);
}
source.oninput=onInput;
async function render(scroll=preview.scrollTop){
  const id=++paint,html=await api('preview',{text:source.value});
  if(id!==paint)return;
  preview.innerHTML=html;
  if(!$('#outline').hidden)headings();
  if(mode==='edit')return;
  for(const el of preview.querySelectorAll('a[data-local-href]')){
    el.setAttribute('role','link');el.tabIndex=0;el.title=el.dataset.localHref;
  }
  preview.scrollTop=scroll;
  for(const image of preview.querySelectorAll('img[data-local-src]')){
    if(id!==paint)return;
    try{image.src=await api('image',{url:image.dataset.localSrc});}
    catch{image.alt=image.alt||'图片未加载';image.title='仅支持文稿目录内的本地图片';}
  }
}
function setMode(value,pos){
  clearTimeout(renderTimer);paint++;
  const old=mode;
  const ratio=el=>el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight);
  const previous=ratio(old==='read'?preview:source);
  mode=value==='split'&&small.matches?'edit':value;
  pages.classList.toggle('split',mode==='split');
  source.hidden=mode==='read';preview.hidden=mode==='edit';
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  if(pos){
    source.setSelectionRange(pos.start||0,pos.end||0);source.scrollTop=pos.top||0;
  }else if(old==='read')source.scrollTop=previous*(source.scrollHeight-source.clientHeight);
  if(mode!=='edit'||!$('#outline').hidden)render(pos?.read||0).then(()=>{
    if(!pos&&mode!=='edit')preview.scrollTop=previous*(preview.scrollHeight-preview.clientHeight);
  }).catch(e=>notice(e.message));
  (source.hidden?preview:source).focus({preventScroll:true});
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>setMode(b.dataset.mode);
function update(){
  $('#name').textContent=doc?.name||'本地写作';$('#name').title=$('#path').textContent=doc?.path||'';
  $('#format').textContent=doc?doc.encoding+'  ·  '+doc.eol:'';
  $('#save').disabled=!doc;
  for(const b of document.querySelectorAll('[data-doc]'))b.disabled=!doc;
  $('#move').disabled=!doc?.path||dirty;
  $('#welcome').hidden=!!doc;$('#sections').hidden=!doc;
  if(!doc)section(false);
  pages.hidden=$('#modes').hidden=$('footer').hidden=!doc;
  count();status(!doc?'':warning?'原件有变化':dirty?'草稿已恢复':doc.path?'已保存':'');
}
function load(next,folderId=null){
  revision++;paint++;parent=folderId;
  dirty=!!next?.restored;warning=!!next?.conflict;
  $('#findbar').hidden=true;
  const text=next?.text||'';
  doc=next;source.value=text;preview.replaceChildren();
  update();
  if(next){
    if(compact.matches)sidebar(false);
    const pos=next.position||{};
    setMode(pos.mode||'edit',pos);
  }
}
async function compare(){
  if(!doc?.path)return;
  const diff=await api('compare');
  if(!diff.changed){if(warning){warning=false;update();}return;}
  warning=true;status('原件有变化');
  $('#reason').textContent=diff.missing?diff.message+'。可以重新定位内容相同的文件，或保存一份新文件。':'磁盘上的内容已更新。当前内容已保留，保存副本不会覆盖原文件。';
  $('#reconnect').hidden=!diff.missing;$('#disk').hidden=$('#versions').hidden=!!diff.missing;
  const [local,disk]=$('#versions').querySelectorAll('textarea');
  local.value=source.value;disk.value=diff.disk||'';
  $('#conflict').showModal();
}
function switchTo(op,data={},folderId=null){
  run(async()=>{
    await checkpoint(true);
    const result=await api(op,data);
    if(!result&&op!=='close')return;
    load(result,folderId);
    await refresh();
    if(warning)await compare();
  });
}
function save(as=false){
  if(!doc)return;
  run(async()=>{
    await checkpoint(true);
    const result=await api('save',{as,text:source.value,parent});
    if(!result)return;
    if(result.conflict){await compare();return;}
    parent=null;dirty=warning=false;revision++;
    Object.assign(doc,result);update();await refresh();
    if(mode!=='edit')await render();
  });
}
function requestClose(){
  if(busy){quit=true;return;}
  run(async()=>{
    try{await checkpoint(true);await api('quit');}
    catch(e){await api('cancelQuit');throw e;}
  });
}
window.localFiles.onClose(requestClose);
window.addEventListener('focus',()=>{
  if(!busy&&doc?.path&&!warning&&!$('dialog[open]')){
    const active=doc;
    api('compare').then(result=>{
      if(result.changed&&active===doc&&!busy&&!warning)run(async()=>{await checkpoint(true);await compare();});
    }).catch(e=>notice(e.message));
  }
});
$('#open').onclick=$('#quickOpen').onclick=$('#start').onclick=()=>switchTo('open');
$('#new').onclick=$('#create').onclick=$('#startNew').onclick=()=>switchTo('new',{create:true});
$('#close').onclick=()=>switchTo('close');
$('#reload').onclick=()=>switchTo('reload');
$('#save').onclick=()=>save();
$('#saveAs').onclick=()=>save(true);
$('#mount').onclick=$('#startFolder').onclick=$('#add').onclick=()=>run(async()=>{
  const root=await api('mount');
  if(root){expanded.add(root.id);sidebar(true);section(false);$('#search').value='';await refresh();}
});
$('#move').onclick=()=>run(async()=>{
  await checkpoint(true);
  const moved=await api('move');
  if(moved){Object.assign(doc,moved);update();await refresh();if(mode!=='edit')await render();}
});
$('#refresh').onclick=()=>run(refresh);
$('#main').onclick=()=>run(()=>api('main'));
$('#fullscreen').onclick=()=>run(()=>api('fullscreen'));
$('#later').onclick=()=>$('#conflict').close();
$('#disk').onclick=()=>{$('#conflict').close();switchTo('reload');};
$('#copy').onclick=()=>{$('#conflict').close();save(true);};
$('#reconnect').onclick=()=>{
  $('#conflict').close();
  run(async()=>{
    const linked=await api('reconnect');
    if(linked){Object.assign(doc,linked);warning=false;update();await refresh();if(mode!=='edit')await render();}
  });
};
preview.onclick=e=>{
  const link=e.target.closest('a');
  if(!link)return;
  e.preventDefault();
  const url=link.dataset.localHref;
  if(url.startsWith('#')){
    const slug=s=>s.trim().toLowerCase().replace(/\s+/g,'-');
    let key;
    try{key=slug(decodeURIComponent(url.slice(1)));}catch{return;}
    const heading=[...preview.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(h=>slug(h.textContent)===key);
    if(heading)heading.scrollIntoView();else notice('未找到对应标题');
  }else if(!/^[a-z]+:/i.test(url))switchTo('link',{url});
  else notice('为保护本地文件，预览仅打开同一目录内的相对链接。');
};
preview.onkeydown=e=>{if(e.key==='Enter'&&e.target.closest('a'))e.target.click();};
const field=$('#findbar input');
function find(step=0){
  const query=field.value,text=source.value;
  if(!query){$('#findbar small').textContent='';return;}
  if(mode==='read')setMode('edit');
  const matches=[];
  for(let i=text.indexOf(query);i!==-1;i=text.indexOf(query,i+query.length))matches.push(i);
  if(!matches.length){$('#findbar small').textContent='无结果';return;}
  let index=matches.findIndex(i=>i>=source.selectionStart);
  if(index===-1)index=step<0?matches.length-1:0;
  else if(step<0||step>0&&matches[index]===source.selectionStart)index=(index+step+matches.length)%matches.length;
  $('#findbar small').textContent=(index+1)+' / '+matches.length;
  source.focus();source.setSelectionRange(matches[index],matches[index]+query.length);
  if(step===0)field.focus();
}
$('#find').onclick=()=>{
  $('#more').open=false;$('#findbar').hidden=false;
  field.focus();field.select();
};
field.oninput=()=>find();
$('#prev').onclick=()=>find(-1);
$('#next').onclick=()=>find(1);
$('#endFind').onclick=()=>{$('#findbar').hidden=true;(source.hidden?preview:source).focus();};
window.addEventListener('keydown',e=>{
  if(e.isComposing||$('dialog[open]'))return;
  if(e.key==='Escape'){
    if($('#more').open)$('#more').open=false;
    else if(!$('#findbar').hidden)$('#endFind').click();
    else if(compact.matches)sidebar(false);
    return;
  }
  if(e.key==='Enter'&&!$('#findbar').hidden&&(e.target===field||e.target===source&&source.selectionStart!==source.selectionEnd)){
    e.preventDefault();find(e.shiftKey?-1:1);return;
  }
  const key=e.key.toLowerCase();
  const id=key==='f11'?'fullscreen':(e.ctrlKey||e.meta)&&!e.altKey&&({s:e.shiftKey?'saveAs':'save',w:'close',b:'toggle',o:'open',n:'new',f:'find',p:mode==='read'?'edit':'read'})[key];
  if(!id||(!doc&&(id==='read'||id==='edit')))return;
  e.preventDefault();
  if(!busy)($('#'+id)||document.querySelector('[data-mode="'+id+'"]'))?.click();
});
run(async()=>{
  const initial=await api('init');
  const system=matchMedia('(prefers-color-scheme: dark)');
  const apply=()=>document.body.classList.toggle('dark',initial.theme==='dark'||initial.theme==='system'&&system.matches);
  apply();system.onchange=apply;
  sidebar(!compact.matches);library=initial.library;
  if(library.roots.length)expanded.add(library.roots[0].id);
  update();tree();recent();
  if(library.untitled)load(await api('new'));
  else if(compact.matches&&(library.roots.length||library.recent.length))sidebar(true);
});
