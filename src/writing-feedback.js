export function chooseUnsavedAction(){
  if(document.querySelector('.writing-unsaved-confirm[open]'))return Promise.resolve('cancel');
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='writing-link-dialog writing-unsaved-confirm';
    dialog.setAttribute('aria-label','未保存的更改');
    dialog.innerHTML='<form method="dialog"><strong>是否保存更改？</strong><p>如果不保存，本次更改将丢失。</p><div><button value="save" class="primary">保存</button><button value="discard">放弃更改</button><button value="cancel" autofocus>取消</button></div></form>';
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    dialog.onclose=()=>{const action=dialog.returnValue||'cancel';dialog.remove();resolve(action);};
    document.body.append(dialog);dialog.showModal();
  });
}

export function confirmDiscard(){
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog');
    dialog.className='writing-link-dialog writing-discard-dialog';
    dialog.setAttribute('aria-label','放弃未提交修改');
    dialog.innerHTML='<form method="dialog"><strong>放弃这次修改？</strong><p>已保存的文稿会保留，本次未提交的文字和图片将被放弃。</p><div><button value="cancel" autofocus>继续编辑</button><button value="discard" data-confirm-discard>放弃修改</button></div></form>';
    dialog.addEventListener('keydown',event=>event.stopPropagation());
    dialog.onclose=()=>{const discarded=dialog.returnValue==='discard';dialog.remove();resolve(discarded);};
    document.body.append(dialog);dialog.showModal();
  });
}

export function createSaveFailure(host,{retry,copy,view}){
  const panel=document.createElement('section');panel.className='writing-save-failure';panel.hidden=true;panel.setAttribute('aria-label','处理保存失败');
  const message=document.createElement('p');message.setAttribute('role','alert');panel.append(message);
  const actions=document.createElement('div');panel.append(actions);host.after(panel);
  for(const [label,action] of [['重试保存',retry],['保留为新文稿',copy],['查看已保存版本',view],['返回继续编辑',()=>{panel.hidden=true;document.querySelector('#noteEditor,#composeEditor')?.memoEditor?.focus();}]]){
    if(!action)continue;
    const button=document.createElement('button');button.type='button';button.textContent=label;
    button.onclick=async()=>{const buttons=[...actions.querySelectorAll('button')];for(const item of buttons)item.disabled=true;try{await action();}catch(error){message.textContent=error.message;}finally{for(const item of buttons)item.disabled=false;}};
    actions.append(button);
  }
  return {show(error){message.textContent=error.message||String(error);panel.hidden=false;},hide(){panel.hidden=true;}};
}
