import {readPreference,updatePreference} from './writing-preferences.js';
import {fromMarkdown,toMarkdown} from './writing-markdown.cjs';
import {setWritingSaveStatus} from './writing-save-status.js';
import {writingSaveIcon} from './writing-window-controls.js';

export function installFiles(element,editor,{panel,show,close,beforeOpenWriting,enabled}){
  const $=selector=>document.querySelector(selector);
  const scroller=element.closest('.note-window-content')||element;
  const side=document.createElement('section');
  side.className='writing-files';side.hidden=true;
  side.innerHTML='<div class="file-controls"><button id="quickOpen">打开文件</button><button id="add" title="添加文件夹" data-icon="folderPlus"></button><button id="create" title="新建 Markdown 文件" data-icon="plus"></button></div>'+
    '<input id="fileQuery" type="search" placeholder="搜索文件名" aria-label="搜索文件名">'+
    '<div class="file-list"><div class="file-controls">文件夹<button id="refreshFiles" title="刷新文件夹" data-icon="refresh"></button></div><div id="tree"></div><div class="file-controls">最近打开</div><div id="recentFiles"></div></div>';
  panel.append(side);
  const title=$('#composeTitle,#noteWindowTitle');
  const back=document.createElement('button');
  back.id='returnToWriting';back.textContent='← 返回文稿';
  back.onclick=()=>switchTo('close');
  side.append(back);
  const name=document.createElement('strong');name.id='fileTitle';title.after(name);
  const switcher=document.createElement('button');
  switcher.type='button';switcher.id='switchFile';name.append(switcher);
  const query=$('#fileQuery');
  const problem=document.createElement('div');
  problem.setAttribute('role','alert');problem.className='file-problem';
  query.after(problem);
  matchMedia('(max-width:759px)').addEventListener('change',event=>{
    if(event.matches&&doc&&!panel.hidden&&!side.hidden&&element.contains(document.activeElement))close();
  });
  function pickRecent(){
    if(busy||editor.isComposing())return;
    problem.textContent='';query.value='';show();recent();query.focus();query.select();
    side.querySelector('.file-list').scrollTop=0;
  }
  switcher.onclick=pickRecent;
  const saveButton=document.createElement('button');
  saveButton.id='saveFile';saveButton.className='writing-save-button';saveButton.title='保存到磁盘（Ctrl+S）';saveButton.setAttribute('aria-label','保存到磁盘');
  saveButton.innerHTML=writingSaveIcon;
  const tools=$('.writing-window-tools');
  tools.after(saveButton);
  const fileStatus=document.createElement('button');
  fileStatus.id='fileSaveStatus';fileStatus.type='button';fileStatus.className='writing-save-status';fileStatus.hidden=true;
  tools.before(fileStatus);
  const menu=document.createElement('div');menu.className='writing-menu-group file-actions';
  menu.innerHTML='<button id="saveAsFile">另存为…<kbd>Ctrl+Shift+S</kbd></button><button id="moveFile">重命名或移动…</button><button id="reloadFile">重新读取</button>';
  const stats=document.createElement('span');stats.className='writing-menu-stat file-stats';
  tools.append(menu,stats);
  const dialogs=document.createElement('div');
  dialogs.className='file-dialogs';
  dialogs.innerHTML="<dialog id=\"folderDialog\"><form method=\"dialog\"><strong>新建文件夹</strong><input id=\"folderName\" required placeholder=\"文件夹名称\" aria-label=\"文件夹名称\"><div class=\"row\"><button formnovalidate value=\"cancel\">取消</button><button value=\"ok\" class=\"primary\">创建</button></div></form></dialog>\n<dialog id=\"conflict\">\n  <h3>原文件已变化</h3><p id=\"reason\"></p>\n  <div id=\"versions\"><label>当前内容<textarea readonly></textarea></label><label>磁盘内容<textarea readonly></textarea></label></div>\n  <div class=\"row\"><button id=\"later\">继续编辑</button><button id=\"disk\">重新读取</button><button id=\"reconnect\">重新定位…</button><button id=\"copy\" class=\"primary\">另存为…</button></div>\n</dialog>";
  document.body.append(dialogs);
  const icons={...window.memoIcons};
  for(const [key,d] of Object.entries({
    refresh:'M20 10a8 8 0 1 0 0 5 M20 4v6h-6',
    file:'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h5',
    folder:'M3 5h7l2 3h9v12H3z',
    folderPlus:'M3 5h7l2 3h9v12H3z M9 14h6 M12 11v6'
  }))icons[key]='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+d+'"/></svg>';
  for(const el of side.querySelectorAll('[data-icon]')){
    el.innerHTML=icons[el.dataset.icon];el.setAttribute('aria-label',el.title);
  }
  let doc=null,parent=null,library,searchTimer,seq=0,dirty=false,warning=false;
  let previous,model,busy=false,timer,revision=0,requested;
  let retrySaveAs=false,autoTimer,autoPending=null,autoBlocked=false;
  function scheduleAutosave(){
    clearTimeout(autoTimer);
    if(!doc?.path||!dirty||warning||model?.raw||doc.requiresCopy||autoBlocked)return;
    autoTimer=setTimeout(()=>{
      if(busy||editor.isComposing()){scheduleAutosave();return;}
      autoPending=save(false,true).finally(()=>{autoPending=null;if(dirty&&!autoBlocked)scheduleAutosave();});
    },1200);
  }
  const fileSessions=new Map();
  const folderPreference='fomo-writing-expanded-folders';
  const folderSet=keys=>new Set(Array.isArray(keys)?keys.slice(-128).filter(id=>typeof id==='string'):[]);
  let expanded=folderSet(readPreference(folderPreference));
  window.addEventListener('storage',event=>{
    if(event.key===folderPreference)expanded=folderSet(readPreference(folderPreference));
  });
  function rememberFolder(id,open=true){
    if(open)expanded.add(id);else expanded.delete(id);
    updatePreference(folderPreference,stored=>{
      const ids=folderSet(stored);
      if(open)ids.add(id);else ids.delete(id);
      return [...ids].slice(-128);
    });
  }
  const messageHost=$('#status,#noteWindowStatus');
  let lastNotice='';
  async function api(op,data={}){
    const result=await window.localFiles.request(op,data);
    if(result.error)throw Error(result.error);
    return result.value;
  }
  function notice(message){
    lastNotice=message;
    element.dispatchEvent(new CustomEvent('writing-message',{detail:message,bubbles:true}));
  }
  async function run(fn,{quiet=false}={}){
    if(busy||editor.isComposing()||!enabled())return;
    problem.textContent='';
    busy=true;side.setAttribute('aria-busy','true');if(!quiet)tools.open=false;
    if(lastNotice&&messageHost?.textContent===lastNotice)messageHost.textContent='';
    lastNotice='';
    try{await fn();return true;}
    catch(error){
      if(!panel.hidden&&!side.hidden&&side.contains(document.activeElement))problem.textContent=error.message;
      else notice(error.message);
      return false;
    }
    finally{busy=false;side.removeAttribute('aria-busy');takeRequest();}
  }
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
    if(row.parent){
      const origin=document.createElement('span');
      origin.className='file-origin';origin.textContent=row.parent;span.append(origin);
    }
    if(!row.dir&&doc&&doc.path===row.path){b.classList.add('current');b.setAttribute('aria-current','page');}
    if(row.draft)b.setAttribute('aria-label',b.title+'，草稿');
    if(row.draft){const badge=document.createElement('small');badge.textContent='草稿';b.append(badge);}
    return b;
  }
  function recent(){
    if(!library)return;
    const root=$('#recentFiles'),q=$('#fileQuery').value.trim().toLowerCase();
    root.hidden=false;root.previousElementSibling.hidden=false;root.replaceChildren();
    if(library.untitled&&!q)root.append(item({path:null,name:'未命名.md',draft:true}));
    const rows=library.recent.filter(r=>r.name.toLowerCase().includes(q)||(r.parent||'').toLowerCase().includes(q));
    function more(start){
      for(const row of rows.slice(start,start+12))root.append(item(row));
      if(rows.length>start+12){
        const b=document.createElement('button');b.textContent='显示更多';
        b.onclick=()=>{b.remove();more(start+12);if(q)dedupeSearchRecent();};root.append(b);
      }
    }
    more(0);
    if(!root.children.length)message(root,q?'无匹配文件':'还没有打开过文件');
  }
  function dedupeSearchRecent(){
    if(!query.value.trim())return;
    const recent=$('#recentFiles'),key=p=>String(p||'').replaceAll('\\','/').toLocaleLowerCase();
    const visible=new Map([...$('#tree').querySelectorAll('.item[data-path]:not([aria-expanded])')].filter(b=>b.getClientRects().length).map(b=>[key(b.dataset.path),b]));
    let duplicates=0;
    for(const b of recent.querySelectorAll('.item[data-path]')){
      const target=visible.get(key(b.dataset.path)),focused=b===document.activeElement;b.hidden=!!target;
      if(target){duplicates++;if(focused)target.focus({preventScroll:true});}
    }
    const hide=duplicates>0&&!recent.querySelector('button:not([hidden])');
    recent.hidden=hide;recent.previousElementSibling.hidden=hide;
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
            rememberFolder(row.id);tree();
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
      if(!open){if(query)dedupeSearchRecent();return;}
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
          if(query)dedupeSearchRecent();
          if(result.rows.length>start+100){
            const b=document.createElement('button');b.textContent='显示更多';
            b.onclick=()=>{b.remove();page(start+100);};branch.append(b);
          }
        }
        page(0);
      }catch(e){if(n===generation){branch.replaceChildren();message(branch,e.message);}}
    }
    label.onclick=()=>{const open=branch.hidden;if(!query)rememberFolder(row.id,open);show(open);};
    show(!!query||expanded.has(row.id));
  }
  function tree(){
    if(!library)return;
    const root=$('#tree'),q=$('#fileQuery').value.trim();
    root.replaceChildren();seq++;if(q)dedupeSearchRecent();
    if(!library.roots.length)message(root,'添加文件夹以浏览 .md 文件');
    for(const row of library.roots)folder(root,row,true,q,seq);
  }
  async function refresh(){
    library=await api('library');updateTitle();
    if(!side.hidden){recent();tree();}
  }
  query.oninput=()=>{problem.textContent='';clearTimeout(searchTimer);recent();$('#tree').replaceChildren();seq++;searchTimer=setTimeout(tree,150);};
  side.addEventListener('keydown',event=>{
    if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='Escape'&&event.target===query&&query.value){
      event.preventDefault();event.stopPropagation();query.value='';query.oninput();return;
    }
    if(event.target.matches('.folder>.item')&&['ArrowLeft','ArrowRight'].includes(event.key)){
      event.preventDefault();
      if((event.key==='ArrowRight')!==(event.target.getAttribute('aria-expanded')==='true'))event.target.click();
      return;
    }
    if(!['ArrowDown','ArrowUp','Enter'].includes(event.key))return;
    const items=[...side.querySelectorAll('#recentFiles .item'),...side.querySelectorAll('#tree .branch .item')].filter(b=>b.offsetWidth&&!b.hasAttribute('aria-expanded'));
    if(event.target!==query&&!items.includes(event.target))return;
    event.preventDefault();
    if(event.key==='Enter'){
      (event.target===query?items[0]:event.target)?.click();
      return;
    }
    const index=items.indexOf(event.target);
    if(event.key==='ArrowUp'&&index===0)query.focus();
    else items[index===-1?(event.key==='ArrowDown'?0:items.length-1):index+(event.key==='ArrowDown'?1:-1)]?.focus();
  });
  function updateTitle(){
    if(!doc)return;
    const parent=library?.recent.find(r=>r.path===doc.path)?.parent;
    const label=doc.name+(parent?' · '+parent:'');
    document.title=label+' · Fomo';
    switcher.textContent=label;
    switcher.setAttribute('aria-label',label+'，切换文件');
    switcher.title=[doc.path,doc.encoding,doc.eol,'切换文件（Ctrl+P）'].filter(Boolean).join(' · ');
    name.title=switcher.title;
  }
  function status(state){
    const current=warning&&!['error','saveError','savingDisk'].includes(state)?'conflict':state||(dirty?'pending':doc?.path?'disk':'');
    const copyNeeded=dirty&&(!doc?.path||model?.raw||doc?.requiresCopy);
    const action=current==='conflict'?'查看冲突':['error','saveError'].includes(current)?'点击重试':copyNeeded?'点击另存为':'';
    setWritingSaveStatus(fileStatus,current,{action});
  }
  function update(state){
    if(!doc)return;
    updateTitle();
    status(state);
    $('#moveFile').disabled=!doc.path||dirty;
    $('#reloadFile').disabled=!doc.path;
    stats.textContent=editor.getDisplayText().length+' 字 · '+doc.encoding+' · '+doc.eol;
  }
  // Use original Markdown for untouched blocks. Opening or navigating alone
  // must never normalize whitespace, link destinations or unsupported markup.
  function serialize(){
    const html=editor.getHTML();
    if(html===model.initial)return model.source;
    const holder=document.createElement('div');holder.innerHTML=html;
    const nodes=[...holder.children];
    const offsets=new Map();
    let result=toMarkdown(html,{
      imageURL:i=>model.images[i],
      reuse(i){
        const node=nodes[i];
        if(!node||node.dataset.writingBlock==='yaml')return;
        const key=node.outerHTML,offset=offsets.get(key)||0;
        const index=model.original.get(key)?.[offset];
        if(index===undefined)return;
        offsets.set(key,offset+1);
        return model.blocks[index]+'\n\n';
      }
    });
    result=result.replace(/https:\/\/local\.invalid\/[a-f0-9-]+\/\d+\//g,key=>model.links.get(key)??key);
    return result+(result&&model.source.endsWith('\n')?'\n':'');
  }
  async function checkpoint(leaving=false){
    clearTimeout(timer);
    if(!doc)return;
    const version=revision;
    const text=serialize();
    try{
      const backedUp=await api('checkpoint',{text,requiresCopy:!!model.raw,position:{selection:editor.getSelection(),top:scroller.scrollTop,viewport:element.writingViewport.capture(),edit:editor.editContext()},leaving});
      if(version===revision){dirty=backedUp;$('#moveFile').disabled=!doc.path||dirty;status(dirty?'saved':'');}
    }catch(error){
      if(version===revision)status('error');
      throw error;
    }
    return text;
  }
  function changed(){
    dirty=true;revision++;
    status('pending');
    $('#moveFile').disabled=true;
    clearTimeout(timer);timer=setTimeout(()=>checkpoint().catch(e=>notice(e.message)),350);scheduleAutosave();
  }
  const input=document.createElement('input');
  input.type='file';input.multiple=true;input.accept='image/png,image/jpeg,image/webp,image/gif';
  input.onchange=()=>{onFiles([...input.files]);input.value='';};
  element.addEventListener('writing-insert-image',e=>{
    if(doc){e.stopImmediatePropagation();input.click();}
  },true);
  async function onFiles(files){
    const current=model;
    for(const file of files){
      if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)||file.size>5*1024*1024){notice('请选择 5 MB 以内的 PNG、JPEG、GIF 或 WebP 图片');continue;}
      try{
        const data=await new Promise((resolve,reject)=>{
          const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);
        });
        if(model!==current||busy)return;
        editor.insertImage(model.images.push(data)-1);
      }catch{notice('无法读取图片');}
    }
  }
  function image(dom,index){
    const url=model.images[index];
    if(/^data:image\/(jpeg|png|webp|gif);base64,/i.test(url)){dom.src=url;return;}
    dom.title=url||'';
    if(!url||/^[a-z]+:|^[/\\]/i.test(url))return;
    api('image',{url}).then(src=>{dom.src=src;}).catch(e=>{dom.title=e.message;});
  }
  function rememberFile(text){
    const key=doc.path;
    fileSessions.delete(key);
    fileSessions.set(key,{version:doc.version,text,model,state:editor.captureFileState(),top:scroller.scrollTop,viewport:element.writingViewport.capture(),parent});
    if(fileSessions.size>8)fileSessions.delete(fileSessions.keys().next().value);
  }
  function load(next,folderId,editable,{reload}){
    const key=next.path;
    const cached=fileSessions.get(key);
    fileSessions.delete(key);
    // Disk changes and deliberate reloads must never revive stale undo history.
    const resumed=!reload&&!next.conflict&&cached?.version===next.version&&cached.text===next.text?cached:null;
    const data=resumed?.model||{source:next.text,raw:next.requiresCopy,key:crypto.randomUUID(),links:new Map(),blocks:[],original:new Map()};
    const parsed=resumed?null:fromMarkdown(next.text,{tables:true,local:data});
    if(parsed)data.images=parsed.images;
    const top=scroller.scrollTop;
    model=data;
    const state=editor.enterFile(parsed?.html,{onChange:changed,onFiles,image},resumed?.state);
    if(!previous)previous={state:{...state,editable},top,title:document.title,hidden:element.hidden,contentHidden:$('#noteContent')?.hidden};
    back.title='关闭本地文件，返回'+(title.textContent||'文稿');
    doc=next;parent=folderId??resumed?.parent??null;revision++;
    clearTimeout(autoTimer);autoBlocked=false;dirty=!!doc.restored;warning=!!doc.conflict;
    document.body.classList.add('local-active');
    element.hidden=false;
    if($('#noteContent'))$('#noteContent').hidden=true;
    if(!resumed){
      data.initial=editor.getHTML();
      const holder=document.createElement('div');holder.innerHTML=data.initial;
      if(holder.children.length===data.blocks.length){
        [...holder.children].forEach((node,index)=>{
          const key=node.outerHTML;
          if(!data.original.has(key))data.original.set(key,[]);
          data.original.get(key).push(index);
        });
      }else if(next.text.trim())data.raw=true;
    }
    if(!resumed&&next.restored)editor.restoreEdit(next.position?.edit);
    update(dirty?'saved':'');
    if(innerWidth<760&&!panel.hidden)close();
    if(resumed)editor.setSearch('');
    else if(next.position?.selection)editor.restoreSelection(next.position.selection);
    editor.focus();
    element.writingViewport.restoreDraft({scrollTop:resumed?.top??next.position?.top??0,viewport:resumed?.viewport??next.position?.viewport});
  }
  function restore(){
    if(!doc)return;
    doc=model=null;revision++;
    document.body.classList.remove('local-active');
    document.title=previous.title;
    element.hidden=previous.hidden;
    if($('#noteContent'))$('#noteContent').hidden=previous.contentHidden;
    editor.leaveFile(previous.state);
    scroller.scrollTop=previous.top;
    previous=null;
    if(!element.hidden)editor.focus();
    switcher.textContent='';name.title='';stats.textContent='';setWritingSaveStatus(fileStatus,'');
  }
  async function compare(){
    if(!doc?.path)return;
    const diff=await api('compare');
    if(!diff.changed){if(warning){warning=false;update();}return;}
    warning=true;update();
    $('#reason').textContent=diff.missing?diff.message+'。可以重新定位内容相同的文件，或保存一份新文件。':'磁盘上的内容已更新。当前内容已保留，保存副本不会覆盖原文件。';
    $('#reconnect').hidden=!diff.missing;$('#disk').hidden=$('#versions').hidden=!!diff.missing;
    const [local,disk]=$('#versions').querySelectorAll('textarea');
    local.value=serialize();disk.value=diff.disk||'';
    $('#conflict').showModal();
  }
  async function transition(op,data={},folderId=null){
    const wasLocal=!!doc,editable=editor.isEditable();
    editor.setEditable(false);
    try{
      if(doc)rememberFile(await checkpoint(true));
      else await beforeOpenWriting();
      let result;
      if(op==='drop'){
        const opened=await window.localFiles.openDropped(data.file);
        if(opened.error)throw Error(opened.error);
        result=opened.value;
      }else result=await api(op,data);
      if(op==='close'||result)$('.writing-search-bar:not([hidden]) [data-close]')?.click();
      if(op==='close'){
        if(innerWidth<760&&!panel.hidden)close();
        restore();
      }
      else if(result){
        try{load(result,folderId,editable,{reload:op==='reload'});}
        catch(error){await api('close');restore();throw error;}
        if(warning)await compare();
      }
      if(!side.hidden||doc)await refresh();
    }finally{if(doc)editor.setEditable(true);else if(!wasLocal)editor.setEditable(editable);}
  }
  async function switchTo(op,data,folderId){
    if(autoPending)await autoPending;
    if(op!=='reload'&&doc?.path&&dirty&&!warning&&!model?.raw&&!doc.requiresCopy&&!autoBlocked)await save(false,true);
    return run(()=>transition(op,data,folderId));
  }
  function save(as=false,auto=false){
    clearTimeout(autoTimer);if(!doc)return Promise.resolve();if(!auto)autoBlocked=false;
    return run(async()=>{
      const version=revision,text=await checkpoint(true);if(auto&&(version!==revision||!dirty||warning||model.raw||doc.requiresCopy||!doc.path))return;
      if(!as&&doc.path&&model.raw&&(doc.requiresCopy||text!==model.source)){
        if(!confirm('包含可能无法完整转换的 HTML 或特殊结构。为保护原件，是否另存为新文件？'))return;
        as=true;
      }
      status('savingDisk');
      let result;
      try{result=await api('save',{as,text,parent});}
      catch(error){autoBlocked=true;retrySaveAs=as||!doc.path;status('saveError');throw error;}
      if(!result){status(dirty?'saved':'');return;}
      if(result.conflict){autoBlocked=true;await compare();return;}
      Object.assign(doc,result);parent=null;warning=false;
      if(as){doc.requiresCopy=false;model.raw=false;}
      dirty=revision!==version;
      if(dirty)await checkpoint();
      update(dirty?'saved':'');await refresh();
    },{quiet:auto});
  }
  $('#quickOpen').onclick=()=>switchTo('open');
  function clearDrop(){side.classList.remove('is-file-drop');}
  side.addEventListener('dragover',event=>{
    if(!enabled()||busy||!event.dataTransfer?.types.includes('Files'))return;
    event.preventDefault();event.dataTransfer.dropEffect='copy';side.classList.add('is-file-drop');
  });
  side.addEventListener('dragleave',event=>{if(!side.contains(event.relatedTarget))clearDrop();});
  document.addEventListener('dragend',clearDrop,true);
  document.addEventListener('drop',event=>{
    clearDrop();
    if(!enabled()||!event.dataTransfer?.files.length)return;
    const all=[...event.dataTransfer.files],files=all.filter(file=>/\.(?:md|markdown)$/i.test(file.name));
    if(!files.length){if(side.contains(event.target)){event.preventDefault();notice('请拖入 Markdown 文件');}return;}
    event.preventDefault();event.stopImmediatePropagation();
    if(files.length!==1||all.length!==1){notice('一次可以打开一个 Markdown 文件');return;}
    if(busy||editor.isComposing()){notice('请等待当前编辑操作完成后再打开文件');return;}
    if(!window.localFiles.openDropped){notice('开发版后台需要重新启动以打开拖入文件');return;}
    void switchTo('drop',{file:files[0]});
  },true);
  document.addEventListener('dragover',event=>{
    if(enabled()&&event.dataTransfer?.types.includes('Files'))event.preventDefault();
  },true);
  $('#create').onclick=()=>switchTo('new',{create:true});
  fileStatus.onclick=()=>{
    if(fileStatus.dataset.state==='saveError')save(retrySaveAs);
    else if(fileStatus.dataset.state==='error')run(()=>checkpoint());
    else if(warning)run(compare);else if(dirty&&(!doc?.path||model?.raw||doc?.requiresCopy))save(true);
  };
  $('#reloadFile').onclick=()=>switchTo('reload');
  saveButton.onclick=()=>save();
  $('#saveAsFile').onclick=()=>save(true);
  $('#add').onclick=()=>run(async()=>{
    const root=await api('mount');
    if(root){rememberFolder(root.id);$('#fileQuery').value='';await refresh();}
  });
  $('#moveFile').onclick=()=>run(async()=>{
    await checkpoint(true);
    const moved=await api('move');
    if(moved){Object.assign(doc,moved);update();await refresh();}
  });
  $('#refreshFiles').onclick=()=>run(refresh);
  $('#later').onclick=()=>$('#conflict').close();
  $('#disk').onclick=()=>{$('#conflict').close();switchTo('reload');};
  $('#copy').onclick=()=>{$('#conflict').close();save(true);};
  $('#reconnect').onclick=()=>{
    $('#conflict').close();
    run(async()=>{
      const linked=await api('reconnect');
      if(linked){Object.assign(doc,linked);warning=false;update();await refresh();}
    });
  };
  window.addEventListener('focus',()=>{
    if(!busy&&doc?.path&&!warning&&!$('dialog[open]')){
      const active=doc;
      api('compare').then(result=>{
        if(result.changed&&active===doc&&!busy&&!warning)run(async()=>{await checkpoint(true);await compare();});
      }).catch(e=>notice(e.message));
    }
  });
  element.addEventListener('click',event=>{
    const link=event.target.closest('a');
    const url=model?.links.get(link?.getAttribute('href'));
    if(!url)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.ctrlKey||event.metaKey)switchTo('link',{url});
  },true);
  window.addEventListener('keydown',event=>{
    if(!enabled()||event.isComposing||event.altKey||!(event.ctrlKey||event.metaKey)||$('dialog[open]'))return;
    const key=event.key.toLowerCase();
    if(key==='p'&&doc&&!event.shiftKey){event.preventDefault();event.stopImmediatePropagation();pickRecent();return;}
    if(key==='o'&&event.shiftKey||!doc&&key!=='o')return;
    if(!['s','o','n','enter','w'].includes(key))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(key==='o')switchTo('open');
    else if(key==='n')switchTo('new',{create:true});
    else if(key==='w')switchTo('close');
    else save(event.shiftKey);
  },true);
  function takeRequest(){
    if(requested===undefined||busy||$('dialog[open]'))return;
    if(!enabled()){setTimeout(takeRequest,100);return;}
    const id=requested;requested=undefined;
    show();
    if(id==='new')switchTo('new');
    else if(id)switchTo('open',{id});
  }
  document.addEventListener('close',()=>queueMicrotask(takeRequest),true);
  window.localFiles.onResult(id=>{requested=id;takeRequest();});
  const controller={
    get images(){return model?.images;},
    side,refresh:()=>refresh().catch(e=>notice(e.message)),
    get active(){return !!doc;},
    get outlineKey(){return doc?doc.path||'untitled':null;},
    async leave(){
      if(autoPending)await autoPending;if(busy){notice('正在处理文件，请稍后再试');return false;}
      if(!doc)return true;
      return switchTo('close');
    }
  };
  element.writingFiles=controller;
  return controller;
}
