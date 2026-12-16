'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {FileStore}=require('./file-store.cjs');
const SESSION=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
async function entries(directory){
  try{return await fs.readdir(directory,{withFileTypes:true});}
  catch(error){if(error.code==='ENOENT')return [];throw error;}
}
const {isDocument,documentTitle}=require('../dist/core.js');

async function listWriting(store,filter,query,limit=60){
  const state=await store.readState();
  const notes=state.memos.filter(m=>!m.deleted);
  const term=String(query||'').slice(0,200).trim().toLocaleLowerCase();
  let rows=[];
  let failed=0;
  if(filter==='material'){
    const note=notes.find(m=>m.id===query&&!isDocument(m));
    if(!note)throw Error('素材已删除或归入文稿，请刷新后重试');
    return {source:{id:note.id,created:note.created,content:note.content.slice(0,1024)}};
  }
  if(filter==='materials'){
    rows=notes.filter(m=>!isDocument(m)).sort((a,b)=>Date.parse(b.updated||b.created)-Date.parse(a.updated||a.created))
      .map(m=>{
        const title=documentTitle(m),offset=term?m.content.toLocaleLowerCase().indexOf(term):-1;
        const summary=offset>=title.length?m.content.slice(Math.max(0,offset-12),offset+60):m.content.replace(title,'').trim().slice(0,72);
        return {id:m.id,kind:'note',title,summary,content:m.content,updated:m.updated||m.created};
      });
  }else if(filter==='drafts'){
    const addDraft=async(read,kind,id)=>{
      try{
        const draft=await read();
        if(!draft||(!draft.content.trim()&&!draft.images.length))return;
        if(!draft.promote&&!draft.references?.length&&draft.base&&draft.content.trim()===draft.base.content.trim()&&draft.html===(draft.base.html||'')&&JSON.stringify(draft.images)===JSON.stringify(draft.base.images))return;
        rows.push({id,kind,baseId:draft.base?.id||'',title:documentTitle(draft),summary:draft.content.slice(0,80),content:draft.content});
      }catch{failed++;}
    };
    await addDraft(()=>store.readComposeDraft(),'compose','');
    for(const entry of await entries(path.join(store.directory,'compose-drafts'))){
      if(!entry.isDirectory()||!SESSION.test(entry.name))continue;
      const draftStore=new FileStore(path.join(store.directory,'compose-drafts',entry.name));
      await addDraft(()=>draftStore.readComposeDraft(),'compose',entry.name);
    }
    const draftFiles=new Set((await entries(path.join(store.directory,'note-drafts'))).filter(entry=>entry.isFile()).map(entry=>entry.name));
    for(const note of notes.filter(note=>draftFiles.has(note.id+'.json'))){
      await addDraft(()=>store.readNoteDraft(note.id),'note',note.id);
    }
  }else{
    rows=notes.filter(isDocument).filter(note=>filter!=='favorites'||note.starred)
      .sort((a,b)=>Date.parse(b.updated||b.created)-Date.parse(a.updated||a.created))
      .map(note=>({id:note.id,kind:'note',title:documentTitle(note),summary:note.content.replace(documentTitle(note),'').trim().slice(0,80),content:note.content,updated:note.updated||note.created}));
  }
  const matches=rows.filter(row=>!term||row.content.toLocaleLowerCase().includes(term));
  const requested=Number.isInteger(limit)?Math.max(60,limit):60;
  const count=filter==='drafts'?requested:Math.min(600,requested);
  if(filter==='drafts'&&limit===0)return {draftIds:rows.map(d=>d.baseId||d.id).filter(Boolean)};
  return {failed,total:matches.length,rows:matches.slice(0,count).map(({content,...row})=>row)};

}
module.exports={listWriting,SESSION};
