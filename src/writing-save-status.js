const labels={
  saving:'正在备份草稿…',
  saved:'草稿已备份',
  committed:'已保存到笔记库',
  disk:'已保存到磁盘',
  savingDisk:'正在写入磁盘…',
  conflict:'保存冲突',
  error:'草稿备份失败',
  saveError:'保存失败',
  pending:'未保存',
  unsaved:'未保存',
};

export function setWritingSaveStatus(button,state,{visible=true,action=''}={}){
  const label=labels[state]||'';
  button.hidden=!visible||!label;
  button.dataset.state=state||'';
  if(button.textContent!==label)button.textContent=label;
  button.disabled=!action;
  button.title=action?label+'，'+action:label;
  button.setAttribute('aria-label',action?label+'，'+action:label);
  button.setAttribute('aria-live','polite');
}
