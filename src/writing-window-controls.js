// Common vector source; native chrome retains its smaller visual size and hit targets.
export function writingHeaderIcon(name){
 const glyph=window.memoIcons[name]||'';
 return glyph.replace('class="fomo-ui-icon"', 'class="fomo-ui-icon writing-chrome-icon" data-chrome-icon="'+name+'"');
}
export const writingSaveIcon=writingHeaderIcon('save');

export function installWritingWindowControls(bridge,expansion){
  if(!bridge?.windowAction)return;
  const close=document.querySelector('#closeCompose,#closeNote');
  if(!close)return;
  close.parentElement.classList.add('writing-header-actions');
  document.querySelector('.send-wrap,#noteSaveActions')?.classList.add('writing-save-actions');
  document.querySelector('#send,#saveNote')?.classList.add('writing-save-button');
  document.querySelector('#writingMode,#noteWritingMode')?.classList.add('writing-mode-button');
  document.querySelector('#writingSaveStatus,#noteSaveStatus')?.classList.add('writing-save-status');
  close.classList.add('writing-close-button');
  const saveButton=document.querySelector('#send,#saveNote'),originalSaveIcon=saveButton.innerHTML;

  const minimize=document.createElement('button'),maximize=document.createElement('button');
  const full=document.createElement('button'),compactMinimize=document.createElement('button'),compactMaximize=document.createElement('button');
  full.dataset.writingAction='fullscreen';
  for(const button of [compactMinimize,compactMaximize]){button.type='button';button.className='writing-compact-window-action';}
  compactMinimize.textContent='最小化窗口';compactMinimize.onclick=()=>{document.querySelector('.writing-window-tools').open=false;run('minimize');};
  compactMaximize.onclick=()=>{document.querySelector('.writing-window-tools').open=false;run('maximize');};
  let state={};
  function label(button,title,icon){
    button.type='button';button.title=title;button.setAttribute('aria-label',title);
    const glyph=writingHeaderIcon(icon);if(button.innerHTML!==glyph)button.innerHTML=glyph;
  }
  function update(next){
    state=next;document.body.classList.toggle('writing-fullscreen',!!state.fullscreen);
    const restore=state.maximized||state.fullscreen;
    label(maximize,restore?'还原窗口':'最大化窗口',restore?'restoreWindow':'maximize');compactMaximize.textContent=restore?'还原窗口':'最大化窗口';
    full.textContent=state.fullscreen?'退出全屏':'全屏';
    const key=document.createElement('kbd');key.textContent='F11';full.append(key);
  }
  async function run(action){
    try{const next=await bridge.windowAction(action);if(next)update(next);}
    catch(error){
      const status=document.querySelector('#noteWindowStatus,#status');
      if(status)status.textContent=/No handler registered/.test(error.message)?'开发版后台尚未更新，请关闭新建窗口并退出 Fomo，再重新打开开发版。':error.message;
    }
  }
  label(minimize,'最小化窗口','minimize');
  minimize.className=maximize.className='writing-window-control';
  close.before(minimize,maximize);
  const tools=document.querySelector('.writing-window-tools'),panel=tools?.querySelector(':scope > div');
  panel?.append(full);
  function positionMenu(menu){
    if(!menu.open)return;
    const rect=menu.querySelector('summary').getBoundingClientRect();
    const popup=menu.querySelector('div');
    popup.style.right=Math.round(Math.max(8,Math.min(innerWidth-rect.right,innerWidth-popup.offsetWidth-8)))+'px';
    popup.style.top=Math.round(rect.bottom+5)+'px';
  }
  if(tools&&panel){
    tools.addEventListener('toggle',()=>positionMenu(tools));
    window.addEventListener('resize',()=>positionMenu(tools));
    const summary=tools.querySelector('summary');
    summary.innerHTML=document.body.classList.contains('long-writing')?writingHeaderIcon('more'):window.memoIcons.more;summary.title='更多文稿操作';summary.setAttribute('aria-label','更多文稿操作');summary.onclick=event=>{event.preventDefault();tools.open=!tools.open;};
    const secondary=document.createElement('div');secondary.className='writing-secondary-actions';
    const sources=[['editNote','在应用内打开'],['pinCompose','窗口置顶'],['floatNote','窗口置顶'],['cancelCompose','清空草稿'],['cancelNote','放弃修改']];
    const pairs=[];
    for(const [id,title]of sources){
      const source=document.getElementById(id);if(!source)continue;
      const button=document.createElement('button');button.type='button';button.dataset.headerAction=id;button.textContent=title;
      button.onclick=()=>{tools.open=false;source.click();};secondary.append(button);pairs.push({source,button,title,id});
    }
    const documentGroup=document.createElement('div'),windowGroup=document.createElement('div'),discardGroup=document.createElement('div');
    for(const group of [documentGroup,windowGroup,discardGroup])group.className='writing-menu-group';
    for(const button of [...panel.children])if(button.tagName==='BUTTON'&&button!==full)documentGroup.append(button);
    for(const {button,id} of pairs){
      if(['cancelCompose','cancelNote'].includes(id))discardGroup.append(button);
      else if(['pinCompose','floatNote'].includes(id))windowGroup.append(button);
      else documentGroup.append(button);
    }
    const expand=document.createElement('button');
    if(expansion){
      expand.type='button';expand.textContent='展开写作';expand.dataset.headerAction='expandWriting';
      expand.onclick=()=>{tools.open=false;expansion.run();};
      documentGroup.append(expand);
    }
    const files=document.createElement('div');files.className='writing-menu-group';
    for(const button of documentGroup.querySelectorAll('[data-writing-action]')){
      if(['newDocument','importMarkdown','viewMarkdown','exportMarkdown','exportCleanMarkdown'].includes(button.dataset.writingAction))files.append(button);
    }
    files.classList.add('fomo-document-actions');
    documentGroup.classList.add('fomo-document-actions');
    discardGroup.classList.add('fomo-document-actions');
    windowGroup.append(compactMinimize,compactMaximize,full);secondary.append(files,documentGroup,windowGroup,discardGroup);panel.prepend(secondary);
    const fileMenu=tools.querySelector('.file-actions');
    if(fileMenu){secondary.prepend(fileMenu);secondary.append(tools.querySelector('.file-stats'));}
    const stats=document.createElement('span');stats.className='writing-menu-stat';panel.append(stats);
    function syncMenu(){
      if(expansion)expand.hidden=!expansion.available();
      for(const {source,button,title,id}of pairs){
        button.disabled=source.disabled;button.hidden=['cancelNote','cancelCompose'].includes(id)&&document.body.classList.contains('long-writing')?true:id==='cancelNote'?!document.body.classList.contains('note-editing'):source.hidden;
        const toggle=id==='pinCompose'||id==='floatNote';
        button.textContent=toggle?(source.getAttribute('aria-pressed')==='true'?'取消窗口置顶':'窗口置顶'):title;
        if(toggle)button.setAttribute('aria-pressed',source.getAttribute('aria-pressed')||'false');
      }
      const reading=document.body.classList.contains('note-window')&&!document.body.classList.contains('note-editing');
      const count=reading?null:document.querySelector('#charCount,#noteCharCount');
      stats.textContent=count?.textContent?.trim()?`字数：${count.textContent.trim()}`:'';
      stats.hidden=!stats.textContent;
    }
    tools.addEventListener('toggle',()=>{if(tools.open)syncMenu();});
    const menuObserver=new MutationObserver(()=>{if(tools.open)syncMenu();});
    for(const {source}of pairs)menuObserver.observe(source,{attributes:true,attributeFilter:['disabled','hidden','aria-pressed']});
    tools.addEventListener('keydown',event=>{
      const buttons=[...panel.querySelectorAll('button')].filter(b=>!b.disabled&&!b.hidden&&b.getClientRects().length);
      if(!tools.open||!buttons.length||!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
      event.preventDefault();const index=buttons.indexOf(document.activeElement);
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:event.key==='ArrowDown'?(index+1)%buttons.length:(index<=0?buttons.length:index)-1;
      buttons[next].focus();
    });
  }
  function syncChrome(){
    const long=document.body.classList.contains('long-writing'),summary=tools?.querySelector('summary');
    const icon=long?writingSaveIcon:originalSaveIcon,closing=writingHeaderIcon('close');
    if(saveButton.innerHTML!==icon)saveButton.innerHTML=icon;
    if(close.innerHTML!==closing)close.innerHTML=closing;
    if(summary){const more=writingHeaderIcon('more');if(summary.innerHTML!==more)summary.innerHTML=more;}
    const mode=document.querySelector('#writingMode,#noteWritingMode');if(mode){const glyph=writingHeaderIcon(long?'compactWriting':'expandWriting');if(mode.innerHTML!==glyph)mode.innerHTML=glyph;}
    for(const [selector,glyph] of [['#newCompose,#composeNote','plus'],['#pinCompose,#floatNote','pin'],['#editNote','window']]){
      const button=document.querySelector(selector);if(button){const markup=writingHeaderIcon(glyph);if(button.innerHTML!==markup)button.innerHTML=markup;}
    }
    label(minimize,'最小化窗口','minimize');
    const restore=state.maximized||state.fullscreen;
    label(maximize,restore?'还原窗口':'最大化窗口',restore?'restoreWindow':'maximize');
  }
  update(state);syncChrome();void run('state');
  new MutationObserver(syncChrome).observe(document.body,{attributes:true,attributeFilter:['class']});
  minimize.onclick=()=>run('minimize');
  maximize.onclick=()=>run('maximize');
  full.onclick=()=>{full.closest('details').open=false;run('fullscreen');};
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.isComposing||document.querySelector('dialog[open]'))return;
    if(event.key==='Escape'&&document.querySelector('.writing-inline-field,.writing-search-bar:not([hidden]),.writing-window-tools[open],.writing-context-menu:not([hidden])'))return;
    if(event.key==='F11'||event.key==='Escape'&&state.fullscreen){
      event.preventDefault();event.stopImmediatePropagation();
      run(event.key==='F11'?'fullscreen':'exit-fullscreen');
    }
  },true);
  bridge.onWindowState?.(update);
  run('state');
}
