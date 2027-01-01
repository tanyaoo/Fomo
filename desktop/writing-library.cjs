'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const draftToken=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const {FileStore}=require('./file-store.cjs');
const SESSION=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
async function entries(directory){
  try{return await fs.readdir(directory,{withFileTypes:true});}
  catch(error){if(error.code==='ENOENT')return [];throw error;}
}
const Core=require('../dist/core.js'),{isDocument,documentTitle}=Core;

async function listWriting(store,filter,query,limit=60,state=undefined){
  state??=await store.readState();
  const notes=state.memos.filter(m=>!m.deleted);
  const term=String(query||'').slice(0,200).trim().toLocaleLowerCase();
  let rows=[];
  let failed=0;
  if(filter==='material-preview'){
    const note=notes.find(m=>m.id===query);if(!note)throw Error('原笔记暂不可用（可能已删除）');
    return {source:{id:note.id,created:note.created,updated:note.updated,kind:isDocument(note)?'document':'note',title:documentTitle(note),content:note.content,html:note.html,images:note.images||[]}};
  }
  if(filter==='related-materials'||filter==='context-materials'){
    const candidates=notes.filter(m=>!isDocument(m));
    const source=filter==='related-materials'?notes.find(m=>m.id===query):{id:'context-source',content:String(query||'').slice(0,2000),html:'',created:new Date().toISOString()};
    if(!source||!source.content.trim())return {rows:[],total:0};
    const pool=[source,...candidates.filter(m=>m.id!==source.id)];
    const rows=Core.recommendMemos(pool,source.id,{limit:8,minimum:.12}).map(({memo,similarity,reasons})=>({id:memo.id,kind:'note',title:documentTitle(memo),summary:memo.content.replace(documentTitle(memo),'').trim().slice(0,100),updated:memo.updated,reason:reasons.map(r=>r==='语义相近'?'文字相似':r).join(' · '),similarity}));
    return {rows,total:rows.length};
  }
  if(filter==='material-rows'){
    const ids=Core.materialIds(Array.isArray(query)?query:[],null);
    return {rows:ids.map(id=>{const memo=notes.find(m=>m.id===id);return memo?{id,kind:'note',title:documentTitle(memo),summary:memo.content.replace(documentTitle(memo),'').trim().slice(0,90),updated:memo.updated}:{id,kind:'note',title:'原笔记暂不可用',missing:true};})};
  }
  if(filter==='material'){
    const note=notes.find(m=>m.id===query&&!isDocument(m));
    if(!note)throw Error('素材已删除或归入文稿，请刷新后重试');
    return {source:{id:note.id,created:note.created,updated:note.updated,content:note.content.slice(0,1024)}};
  }
  if(filter==='materials'||filter==='agent-materials'){
    rows=notes.filter(m=>filter==='agent-materials'?String(m.content||'').trim():!isDocument(m)).sort((a,b)=>Date.parse(b.updated||b.created)-Date.parse(a.updated||a.created))
      .map(m=>{
        const title=documentTitle(m),offset=term?m.content.toLocaleLowerCase().indexOf(term):-1;
        const summary=offset>=title.length?m.content.slice(Math.max(0,offset-12),offset+60):m.content.replace(title,'').trim().slice(0,72);
        return {id:m.id,kind:isDocument(m)?'document':'note',title,summary,content:m.content,updated:m.updated||m.created};
      });
  }else if(filter==='drafts'){
    const addDraft=async(read,kind,id,file)=>{
      try{
        const draft=await read();
        if(!draft||(!draft.content.trim()&&!draft.images.length&&!draft.materialIds?.length))return;
        if(!draft.promote&&!draft.references?.length&&draft.base&&JSON.stringify(draft.materialIds||[])===JSON.stringify(draft.base.materialIds||[])&&draft.content.trim()===draft.base.content.trim()&&draft.html===(draft.base.html||'')&&JSON.stringify(draft.images)===JSON.stringify(draft.base.images))return;
        const title=documentTitle(draft),edit=draft.edit;
        const at=Number.isFinite(edit?.at)?edit.at:(await fs.stat(file)).mtimeMs;
        const chapter=typeof edit?.chapter==='string'&&edit.chapter!==title?edit.chapter.slice(0,56):'';
        const near=typeof edit?.snippet==='string'?edit.snippet.slice(0,100):'';
        const summary=[chapter,near.replace(chapter,'').replace(title,'').trim()||draft.content.replace(title,'').trim().slice(-80)].filter(Boolean).join(' · ');
        rows.push({id,kind,baseId:draft.base?.id||'',title,summary,content:draft.content,updated:new Date(at).toISOString(),draft:true,discardToken:draftToken(draft),longMode:!!(draft.longMode||draft.startLong||draft.promote||draft.base&&isDocument(draft.base))});
      }catch{failed++;}
    };
    await addDraft(()=>store.readComposeDraft(),'compose','',path.join(store.directory,'compose-draft.json'));
    for(const entry of await entries(path.join(store.directory,'compose-drafts'))){
      if(!entry.isDirectory()||!SESSION.test(entry.name))continue;
      const draftStore=new FileStore(path.join(store.directory,'compose-drafts',entry.name));
      await addDraft(()=>draftStore.readComposeDraft(),'compose',entry.name,path.join(draftStore.directory,'compose-draft.json'));
    }
    const draftFiles=new Set((await entries(path.join(store.directory,'note-drafts'))).filter(entry=>entry.isFile()).map(entry=>entry.name));
    for(const note of notes.filter(note=>draftFiles.has(note.id+'.json'))){
      await addDraft(()=>store.readNoteDraft(note.id),'note',note.id,store.noteDraftFile(note.id));
    }
  }else{
    rows=notes.filter(isDocument).filter(note=>filter!=='favorites'||note.starred)
      .sort((a,b)=>Date.parse(b.updated||b.created)-Date.parse(a.updated||a.created))
      .map(note=>({id:note.id,kind:'note',title:documentTitle(note),summary:note.content.replace(documentTitle(note),'').trim().slice(0,80),content:note.content,updated:note.updated||note.created,starred:!!note.starred}));
  }
  if(filter==='recent'||filter==='drafts')rows.sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated));
  let matches=rows.filter(row=>!term||row.content===undefined||row.content.toLocaleLowerCase().includes(term));
  if(filter==='materials'&&term){
    const terms=[...new Set(term.split(/\s+/).filter(Boolean))];
    const score=row=>{const body=row.content.toLocaleLowerCase(),title=row.title.toLocaleLowerCase();return terms.reduce((n,t)=>n+(title.includes(t)?8:0)+(body.includes(t)?3:0),0);};
    matches=rows.filter(row=>score(row)>0).sort((a,b)=>score(b)-score(a)||Date.parse(b.updated)-Date.parse(a.updated));
  }
  const requested=Number.isInteger(limit)?Math.max(60,limit):60;
  const count=filter==='drafts'?requested:Math.min(600,requested);
  if(filter==='drafts'&&limit===0)return {draftIds:rows.map(d=>d.baseId||d.id).filter(Boolean),rows:matches.map(({content,...row})=>row),failed};
  return {failed,total:matches.length,rows:matches.slice(0,count).map(({content,...row})=>{
    if(term&&typeof content==='string'&&!row.title.toLocaleLowerCase().includes(term)&&!String(row.summary||'').toLocaleLowerCase().includes(term)){
      const words=term.split(/\s+/).filter(Boolean).sort((a,b)=>b.length-a.length),lower=content.toLocaleLowerCase(),match=words.find(word=>lower.includes(word))||term,at=lower.indexOf(match);
      if(at>=0){const start=Math.max(0,at-18),end=Math.min(content.length,at+match.length+55);row.summary=(start?'…':'')+content.slice(start,end)+(end<content.length?'…':'');}
    }
    return row;
  })};

}
async function discardWritingDraft(store,kind,id,token){
  if(typeof id!=='string'||typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token))throw Error('草稿标识无效');
  if(kind==='note'){
    const current=await store.readNoteDraft(id);
    if(!current||draftToken(current)!==token||!await store.clearNoteDraftIfMatches(id,current))throw Error('草稿已变化，请刷新后再试');
    return true;
  }
  if(kind==='compose'&&(id===''||SESSION.test(id))){
    const target=id?new FileStore(path.join(store.directory,'compose-drafts',id)):store;
    const current=await target.readComposeDraft();
    if(!current||draftToken(current)!==token||!await target.discardComposeDraftIfMatches(current))throw Error('草稿已变化，请刷新后再试');
    return true;
  }
  throw Error('草稿类型无效');
}
module.exports={listWriting,SESSION,discardWritingDraft};
