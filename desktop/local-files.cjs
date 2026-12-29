'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {atomicWrite}=require('./file-store.cjs');
const hash=data=>createHash('sha256').update(data).digest('hex');
const same=(a,b)=>path.relative(a,b)==='';
const inside=(root,file)=>{
  const rel=path.relative(root,file);
  return !path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep);
};
// Keep the shortest parent suffix that distinguishes each duplicate basename.
function distinguish(rows){
  const groups=new Map();
  for(const row of rows){
    const key=row.name.toLowerCase();
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  for(const group of groups.values()){
    if(group.length<2)continue;
    const dirs=group.map(row=>path.dirname(row.path).split(path.sep));
    for(const [i,parts] of dirs.entries()){
      for(let depth=1;depth<=parts.length;depth++){
        const label=parts.slice(-depth).join(path.sep);
        if(!dirs.some((other,j)=>j!==i&&other.slice(-depth).join(path.sep).toLowerCase()===label.toLowerCase())){
          group[i].parent=label;break;
        }
      }
      group[i].parent ||= path.dirname(group[i].path);
    }
  }
  return rows;
}
const markdown=name=>/\.(md|markdown)$/i.test(name);
const collator=new Intl.Collator('zh-CN',{numeric:true});
const limit=8*1024*1024;
const normalize=s=>s.replace(/\r\n?/g,'\n');
async function json(file,initial){
  try{return JSON.parse(await fs.readFile(file,'utf8'));}
  catch(e){if(e.code==='ENOENT')return initial;throw Error('本地写作记录无法读取，已保留原文件');}
}
function checkName(name){
  if(typeof name!=='string'||!name||name.startsWith('.')||/[\\/:*?"<>|\x00-\x1f]|[. ]$/.test(name)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))throw Error('请使用有效的文件或文件夹名称');
  return name;
}
function decode(bytes){
  const utf16=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'';
  const bom=utf16?2:bytes.subarray(0,3).equals(Buffer.from([239,187,191]))?3:0;
  let raw;
  try{raw=new TextDecoder(utf16||'utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(bom));}catch{}
  if(raw===undefined||raw.includes('\0'))throw Error('无法可靠解码。请用原编辑器另存为 UTF-8 后打开，文件未改动');
  const endings=raw.match(/\r\n?|\n/g)||[];
  return {raw,text:normalize(raw),encoding:utf16||'utf-8',bom,eol:endings[0]||'\n',mixed:new Set(endings).size>1};
}
function encode(source,text){
  if(typeof text!=='string'||text.length>limit||text.includes('\0')||!text.isWellFormed())throw Error('内容无效或超过 8 MB');
  let value=normalize(text);
  if(source.mixed){
    // Preserve the original terminators of unchanged lines, including a shifted suffix.
    const lines=value.split('\n'),old=source.text.split('\n'),ends=source.raw.match(/\r\n?|\n/g);
    let tail=0;
    while(tail<Math.min(old.length,lines.length)&&lines.at(-tail-1)===old.at(-tail-1))tail++;
    value=lines.map((line,i)=>line+(i===lines.length-1?'':ends[i>=lines.length-tail?old.length-lines.length+i:i]||source.eol)).join('');
  }else if(source.eol!=='\n')value=value.replace(/\n/g,source.eol);
  const out=Buffer.from((source.bom?'\uFEFF':'')+value,source.encoding==='utf-8'?'utf8':'utf16le');
  if(out.length>limit)throw Error('本地文稿暂支持 8 MB 以内的文件');
  return source.encoding==='utf-16be'?out.swap16():out;
}
async function readBounded(file,max=limit){
  const handle=await fs.open(file,'r');
  try{
    const stat=await handle.stat();
    if(!stat.isFile()||stat.size>max)throw Error('仅支持 8 MB 以内的普通文件');
    const bytes=Buffer.alloc(stat.size+1);
    let used=0;
    while(used<bytes.length){
      const {bytesRead}=await handle.read(bytes,used,bytes.length-used,used);
      if(!bytesRead)break;
      used+=bytesRead;
    }
    if(used!==stat.size)throw Error('文件正在变化，请稍后重试');
    return {bytes:bytes.subarray(0,used),stat};
  }finally{await handle.close();}
}
class LocalFiles {
  constructor(profile,dataDir,validateDocument){
    this.dir=path.join(profile,'local-writing');
    this.dataDir=dataDir;
    this.validateDocument=validateDocument;
    this.index=path.join(this.dir,'library.json');
    this.paths=new Map();
    this.current=null;
  }
  async init(){
    this.book=await json(this.index,{roots:[],recent:[]});
    if(![this.book.roots,this.book.recent].every(rows=>Array.isArray(rows)&&rows.every(p=>typeof p==='string'&&path.isAbsolute(p))))throw Error('本地目录记录损坏，已停止读取');
    return this;
  }
  async check(file,create=false){
    if(!path.isAbsolute(file)||/^[\\/]{2}/.test(file)||file.slice(path.parse(file).root.length).includes(':'))throw Error('请选择本地路径');
    const resolved=create?path.join(await fs.realpath(path.dirname(file)),path.basename(file)):await fs.realpath(file);
    if(!same(resolved,file))throw Error('无法访问已重定向的路径，请重新选择');
    const data=await fs.realpath(this.dataDir());
    if(inside(data,file)||inside(this.dir,file))throw Error('此位置由 Fomo 管理，请另选文件或目录');
    return resolved;
  }
  entry(file){
    const id=hash(file);
    this.paths.set(id,file);
    return {id,name:path.basename(file)||file,path:file};
  }
  isMounted(file){return this.book.roots.some(r=>inside(r,file));}
  lookup(id){
    const file=this.paths.get(id);
    if(!file||!(this.book.recent.includes(file)||this.isMounted(file)))throw Error('访问权限已变化，请重新选择');
    return file;
  }
  async update(next){
    await atomicWrite(this.index,JSON.stringify(next));
    this.book=next;
  }
  async recovery(){
    const {recent,untitled}=await this.library();
    const rows=[];
    if(untitled)recent.push({id:'new',path:null,name:'未命名.md',draft:true});
    for(const row of recent.filter(r=>r.draft)){
      try{
        const file=this.draftPath(row.path),draft=await json(file,null);
        if(!draft?.text?.trim())continue;
        const edit=draft.position?.edit;
        const at=Number.isFinite(edit?.at)?edit.at:(await fs.stat(file)).mtimeMs;
        const origin=row.parent||(row.path?path.basename(path.dirname(row.path)):'尚未选择保存位置');
        const summary=[origin,edit?.chapter,edit?.snippet].filter(s=>typeof s==='string'&&s).join(' · ').slice(0,170);
        rows.push({id:row.id,kind:'local',title:row.name,summary,updated:new Date(at).toISOString(),draft:true,discardToken:hash(JSON.stringify(draft))});
      }catch{ /* Keep unreadable drafts available for recovery in the file panel. */ }
    }
    return rows;
  }
  async discardRecovery(id,token,{active=false}={}){
    if(typeof id!=='string'||typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token))throw Error('草稿标识无效');
    const {recent,untitled}=await this.library();
    const row=id==='new'&&untitled?{path:null}:recent.find(r=>r.id===id&&r.draft);
    if(!row)throw Error('草稿已不存在，请刷新');
    if(active&&this.current&&(row.path===null?this.current.file===null:this.current.file&&same(this.current.file,row.path)))throw Error('草稿正在编辑，请先关闭编辑器');
    const file=this.draftPath(row.path),draft=await json(file,null);
    if(!draft||typeof draft.text!=='string'||typeof draft.base!=='string'||typeof draft.version!=='string'||hash(JSON.stringify(draft))!==token)throw Error('草稿已变化，请刷新后再试');
    await fs.unlink(file); // The original Markdown file is never touched.
    return true;
  }
  async library(){
    const files=await fs.readdir(path.join(this.dir,'drafts')).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
    const drafts=new Set(files.map(file=>file.replace(/\.json$/,'')));
    const row=p=>({...this.entry(p),draft:drafts.has(hash(p))});
    return {roots:this.book.roots.map(row),recent:distinguish(this.book.recent.map(row)),untitled:drafts.has('new')};
  }
  async mount(folder){
    await this.check(folder);
    if(!(await fs.stat(folder)).isDirectory()||same(folder,path.parse(folder).root)||inside(folder,this.dataDir())||inside(folder,this.dir))throw Error('请选择单独的写作文件夹');
    const rest=this.book.roots.filter(r=>!same(r,folder));
    await this.update({...this.book,roots:[folder,...rest]});
    return this.entry(folder);
  }
  async remove(id){
    const root=this.lookup(id);
    if(!this.book.roots.includes(root))throw Error('目录已移除');
    if(this.current?.file&&inside(root,this.current.file))throw Error('请先关闭该目录中的文稿');
    await this.update({...this.book,roots:this.book.roots.filter(p=>p!==root),recent:this.book.recent.filter(p=>!inside(root,p))});
  }
  async list(id,query='',cancelled=()=>false){
    const root=this.lookup(id),term=query.toLowerCase().trim(),result=[],queue=[root];
    if(!this.isMounted(root))throw Error('请先添加文件夹');
    let skipped=0,seen=0;
    for(const folder of queue){
      if(cancelled())return null;
      let rows;
      try{
        await this.check(folder);
        rows=await fs.readdir(folder,{withFileTypes:true});
      }catch(error){if(folder===root)throw error;skipped++;continue;}
      for(const item of rows){
        if(++seen%500===0){
          await new Promise(resolve=>setImmediate(resolve));
          if(cancelled())return null;
        }
        if(item.name.startsWith('.')||item.isSymbolicLink()||item.name==='node_modules')continue;
        const file=path.join(folder,item.name),dir=item.isDirectory();
        if(dir&&term){queue.push(file);continue;}
        if(!dir&&(!item.isFile()||!markdown(item.name)||!item.name.toLowerCase().includes(term)))continue;
        result.push({...this.entry(file),dir,relative:path.relative(root,file)});
        if(result.length>=(term?300:5000))return {rows:result,limited:true,skipped};
      }
    }
    result.sort((a,b)=>Number(b.dir)-Number(a.dir)||collator.compare(a.name,b.name));
    return {rows:result,skipped};
  }
  async folder(id,name){
    const parent=this.lookup(id);
    if(!this.isMounted(parent))throw Error('请先添加文件夹');
    const dest=path.join(parent,checkName(name));
    await this.check(dest,true);await fs.mkdir(dest);
    return this.entry(dest);
  }
  async read(file){
    if(!markdown(file))throw Error('请选择 .md 或 .markdown 文件');
    await this.check(file);
    const {bytes,stat}=await readBounded(file);
    return {...decode(bytes),file,bytes,mode:stat.mode,links:stat.nlink,version:hash(bytes)};
  }
  draftPath(file){return path.join(this.dir,'drafts',(file?hash(file):'new')+'.json');}
  async remember(file){
    if(!file)return;
    const recent=this.book.recent.filter(p=>!same(p,file));
    await this.update({...this.book,recent:[file,...recent]});
  }
  async open(file,{fresh=false}={}){
    const draft=await json(this.draftPath(file),null);
    const pos=await json(path.join(this.dir,'positions',(file?hash(file):'new')+'.json'),{});
    if(draft&&(typeof draft.text!=='string'||typeof draft.base!=='string'||typeof draft.version!=='string'))throw Error('草稿记录无效，原文件已保留');
    let doc;
    try{doc=file?await this.read(file):{...decode(Buffer.alloc(0)),file:null,version:''};}
    catch(error){
      if(!fresh&&!draft&&error.code==='ENOENT'&&pos.version)return {missing:true,name:path.basename(file)};
      if(!draft||fresh)throw error;
      doc={...decode(Buffer.from(draft.base)),file,version:draft.version,unavailable:true};
    }
    const restore=!fresh&&draft&&(draft.text!==doc.text||doc.unavailable);
    const text=restore?draft.text:doc.text;
    this.validateDocument?.(text);
    await this.remember(file);

    if(restore){doc.originalVersion=draft.version;doc.originalText=draft.base;}
    if(draft&&!restore)await fs.unlink(this.draftPath(file));
    this.current=doc;
    return {...this.describe(),text,restored:!!restore,requiresCopy:!!(restore&&draft.requiresCopy),conflict:!!(restore&&(draft.version!==doc.version||doc.unavailable)),position:restore?draft.position:pos};
  }
  describe(){
    const doc=this.current;
    return {name:doc.file?path.basename(doc.file):'未命名.md',path:doc.file,version:doc.version,
      encoding:doc.encoding.toUpperCase()+(doc.bom?' BOM':''),eol:doc.mixed?'混合换行':({'\n':'LF','\r':'CR','\r\n':'CRLF'})[doc.eol]};
  }
  async discardChanges(){
    const doc=this.current;
    if(!doc)throw Error('请先打开文稿');
    await fs.unlink(this.draftPath(doc.file)).catch(error=>{if(error.code!=='ENOENT')throw error;});
    delete doc.originalVersion;delete doc.originalText;delete doc.unavailable;
    return {...this.describe(),text:doc.text};
  }
  async checkpoint({text,position,requiresCopy=false},leaving=false){
    const doc=this.current;
    if(!doc||typeof text!=='string')throw Error('请先打开文稿');
    const target=this.draftPath(doc.file);
    const backedUp=text!==doc.text||doc.unavailable||(doc.originalVersion!==undefined&&doc.originalVersion!==doc.version);
    if(!backedUp)await fs.unlink(target).catch(e=>{if(e.code!=='ENOENT')throw e;});
    else await atomicWrite(target,JSON.stringify({base:doc.originalText??doc.text,text,version:doc.originalVersion??doc.version,position,requiresCopy}));
    if(leaving)await atomicWrite(path.join(this.dir,'positions',(doc.file?hash(doc.file):'new')+'.json'),JSON.stringify({...position,edit:undefined,version:doc.originalVersion??doc.version}));
    return !!backedUp;
  }
  async compare(){
    const doc=this.current;
    if(!doc?.file)return {changed:false};
    try{
      const disk=await this.read(doc.file);
      const changed=doc.unavailable||disk.version!==(doc.originalVersion??doc.version);
      return {changed,disk:changed?disk.text:undefined,protected:!(disk.mode&0o222)||disk.links!==1};
    }catch(error){return {changed:true,missing:true,message:error.code==='ENOENT'?'文件已移动或删除':'无法读取磁盘版本'};}
  }
  async target(file){
    checkName(path.basename(file));
    if(!markdown(file))throw Error('请使用 .md 或 .markdown 后缀');
    await this.check(file,true);
    try{await fs.lstat(file);throw Error('已有同名文件，请换一个名称');}catch(e){if(e.code!=='ENOENT')throw e;}
    if(await json(this.draftPath(file),null))throw Error('此位置尚有恢复草稿，请换一个名称');
  }
  async save(text,as=null){
    const doc=this.current,file=as||doc?.file;
    if(!doc||!file)throw Error('请选择保存位置');
    const create=!!as;
    if(create)await this.target(file);
    else{
      const status=await this.compare();
      if(status.changed)return {conflict:true};
      if(text===doc.text)return this.describe();
      if(status.protected)throw Error('文件只读或有多个硬链接，请另存副本');
    }
    const bytes=encode(doc,text);
    const tmp=path.join(path.dirname(file),'.fomo-'+randomUUID()+'.tmp');
    const handle=await fs.open(tmp,'wx',create?0o600:doc.mode&0o777);
    try{
      await handle.writeFile(bytes);await handle.sync();await handle.close();
      if(create){
        // An exclusive link cannot overwrite a newly appeared file.
        await this.target(file);await fs.link(tmp,file);
      }else{
        const backup=path.join(this.dir,'backups',hash(file),doc.version+'.bak');
        await atomicWrite(backup,doc.bytes);
        const latest=await this.compare();
        if(latest.changed)return {conflict:true};
        if(latest.protected)throw Error('原文件已变为只读或存在其他硬链接');
        await fs.rename(tmp,file);
      }
    }finally{await handle.close().catch(()=>{});await fs.unlink(tmp).catch(()=>{});}
    const committed=await this.read(file);
    if(!committed.bytes.equals(bytes))return {conflict:true};
    await this.remember(file);
    await fs.unlink(this.draftPath(doc.file)).catch(e=>{if(e.code!=='ENOENT')throw e;});
    this.current=committed;
    return this.describe();
  }
  async relocate(dest){
    const doc=this.current;
    if(!doc?.file||doc.unavailable||await json(this.draftPath(doc.file),null))throw Error('请先保存当前文稿');
    if((await this.compare()).changed)throw Error('原文件已变化，请先比较版本');
    await this.target(dest);
    // Never replace an existing destination. An interrupted operation may leave two names.
    await fs.link(doc.file,dest);
    const copy=await this.read(dest);
    if(copy.version!==doc.version||(await this.compare()).changed)throw Error('文件发生变化，已保留两个位置，请检查');
    await fs.unlink(doc.file);
    await this.update({...this.book,recent:[dest,...this.book.recent.filter(p=>!same(p,doc.file)&&!same(p,dest))]});
    this.current=await this.read(dest);
    return this.describe();
  }
  async locate(id,file){
    const old=this.lookup(id);
    const pos=await json(path.join(this.dir,'positions',hash(old)+'.json'),{});
    const linked=await this.read(file);
    if(!pos.version||linked.version!==pos.version)throw Error('内容与原文件不一致，未更改最近记录');
    const opened=await this.open(file);
    if(!opened.restored)opened.position=pos;
    await this.update({...this.book,recent:this.book.recent.filter(p=>!same(p,old)||same(p,file))});
    return opened;
  }
  async reconnect(file){
    const doc=this.current;
    if(!doc?.file||!(await this.compare()).missing)throw Error('原路径仍然可用');
    const linked=await this.read(file);
    if(linked.version!==(doc.originalVersion??doc.version))throw Error('文件内容不一致，请另存副本');
    if(await json(this.draftPath(file),null))throw Error('目标已有草稿，请单独打开');
    const old=this.draftPath(doc.file),draft=await json(old,null);
    if(draft)await atomicWrite(this.draftPath(file),JSON.stringify(draft));
    await this.update({...this.book,recent:[file,...this.book.recent.filter(p=>!same(p,doc.file)&&!same(p,file))]});
    this.current=linked;
    if(draft)await fs.unlink(old);
    return this.describe();
  }
  async relative(url,image){
    const file=this.current?.file;
    if(!file||typeof url!=='string')throw Error('请先保存文件');
    const name=decodeURIComponent(url.split(/[?#]/)[0]);
    if(!name||/^(?:[a-z]+:|[\\/])/i.test(name)||name.includes('\0'))throw Error('只支持本地相对路径');
    const target=path.resolve(path.dirname(file),name);
    const root=this.book.roots.find(r=>inside(r,file))||path.dirname(file);
    if(!inside(root,target))throw Error('链接超出当前文件夹，请直接打开文件');
    if(!image)return this.open(target);
    const ext=path.extname(target).slice(1).toLowerCase();
    if(!['png','jpeg','jpg','gif','webp'].includes(ext))throw Error('不支持此图片格式');
    await this.check(target);
    const {bytes}=await readBounded(target);
    return 'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+bytes.toString('base64');
  }
}
module.exports={LocalFiles,decode,encode,distinguish};
