'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {LocalFiles,decode,encode}=require('../desktop/local-files.cjs');
const {fromMarkdown}=require('../desktop/writing-markdown.cjs');
async function fixture(t){
  const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'fomo-local-')));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const data=path.join(root,'data'),profile=path.join(root,'profile'),docs=path.join(root,'文件夹');
  await Promise.all([data,profile,docs].map(dir=>fs.mkdir(dir)));
  const restart=()=>new LocalFiles(profile,()=>data).init();
  return {root,docs,data,restart,files:await restart(),file:path.join(docs,'笔记.md')};
}
test('same names retain distinguishing parents and local drafts keep their edit time',async t=>{
  const {docs,files,restart}=await fixture(t);
  const paths=['山间','河边'].map(dir=>path.join(docs,dir,'日记','随笔.md'));
  const at=Date.parse('2026-12-01T08:00:00Z');
  for(const file of paths){
    await fs.mkdir(path.dirname(file),{recursive:true});
    await fs.writeFile(file,'原文');
    await files.open(file);
  }
  await files.checkpoint({text:'续写',position:{edit:{at,chapter:'第二节',snippet:'溪水'}}},true);
  await files.open(paths[0]);
  const next=await restart();
  assert.deepEqual((await next.library()).recent.map(row=>row.parent),['山间','河边'].map(dir=>path.join(dir,'日记')));
  const [draft]=await next.recovery();
  assert.equal(Date.parse(draft.updated),at);
  assert.match(draft.summary,/河边.*第二节.*溪水/);
  assert.equal(await next.read(next.lookup(draft.id)).then(doc=>doc.text),'原文');
});
test('discarding local recovery is version checked and never deletes an original Markdown file',async t=>{
  const {file,files}=await fixture(t);await fs.writeFile(file,'原文');
  await files.open(file);await files.checkpoint({text:'第一份草稿',position:{}});
  const [old]=await files.recovery();await files.checkpoint({text:'第二份草稿',position:{}});
  await assert.rejects(files.discardRecovery(old.id,old.discardToken),/草稿已变化/);
  const [current]=await files.recovery();
  await assert.rejects(files.discardRecovery(current.id,current.discardToken,{active:true}),/正在编辑/);
  assert.equal(await files.discardRecovery(current.id,current.discardToken),true);
  assert.equal(await fs.readFile(file,'utf8'),'原文');assert.equal((await files.recovery()).length,0);
  await files.open(null);await files.checkpoint({text:'未命名草稿',position:{}});
  const [unnamed]=await files.recovery();assert.equal(unnamed.id,'new');
  assert.equal(await files.discardRecovery(unnamed.id,unnamed.discardToken),true);assert.equal((await files.recovery()).length,0);
});
test('nested HTML and unsupported inline extensions require a protected save',()=>{
  for(const source of ['> 按下 <kbd>Ctrl</kbd>','- 按下 <kbd>Ctrl</kbd>','[[双链]]','值为 $x^2$','## 标题 {#anchor}']){
    const local={key:'test',links:new Map(),blocks:[]};
    fromMarkdown(source,{tables:true,local});
    assert.equal(local.raw,true,source);
  }
  const local={key:'test',links:new Map(),blocks:[]};
  fromMarkdown('`<kbd>Ctrl</kbd>`',{local});
  assert.equal(local.raw,undefined);
});
test('local source retains BOM, line endings and opaque syntax with a byte backup',async t=>{
  const {files,file}=await fixture(t);
  const md='\uFEFF---\r\ntitle: 例子\r\n---\r\n<!-- comment -->\r\n[[双链]] ![](a.jpg) 🐦\r\n';
  const original=Buffer.from(md);
  await fs.writeFile(file,original);
  const doc=await files.open(file);
  await files.save(doc.text);
  assert.deepEqual(await fs.readFile(file),original);
  await files.save(doc.text+'末行\n');
  assert.equal(await fs.readFile(file,'utf8'),md+'末行\r\n');
  const backups=path.join(files.dir,'backups',files.entry(file).id);
  assert.deepEqual(await fs.readFile(path.join(backups,doc.version+'.bak')),original);
  for(const bytes of [Buffer.from('A\r\nB\nC\rD'),Buffer.from(md,'utf16le'),Buffer.from(md,'utf16le').swap16()]){
    const source=decode(bytes);assert.deepEqual(encode(source,source.text),bytes);
  }
  assert.throws(()=>decode(Buffer.from([0xff,0x00])));
});
test('external edits survive save and restart, blocked targets keep the draft',async t=>{
  const {files,file,restart,docs}=await fixture(t);
  await fs.writeFile(file,'base');await files.open(file);
  await files.checkpoint({text:'mine',position:{start:2}},true);
  await fs.writeFile(file,'theirs');
  const again=await restart(),draft=await again.open(file);
  assert.equal(draft.text,'mine');assert.equal(draft.position.start,2);assert.ok(draft.conflict);
  assert.ok((await again.save('mine')).conflict);
  await assert.rejects(again.save('mine',file),/已有同名/);
  await assert.rejects(again.save('mine',path.join(docs,'x.txt')));
  assert.equal((await again.open(file)).text,'mine');
  const copy=path.join(docs,'另存.md');
  await again.save('mine',copy);
  assert.equal(await fs.readFile(copy,'utf8'),'mine');assert.equal(await fs.readFile(file,'utf8'),'theirs');
  assert.equal((await again.open(file)).restored,false);
});
test('folder access, search, protected locations and removal never import or delete files',async t=>{
  const {files,docs,data,file,root}=await fixture(t);
  const folder=await files.mount(docs);
  await assert.rejects(files.mount(data));await assert.rejects(files.mount(root));
  const sub=await files.folder(folder.id,'目录');
  await assert.rejects(files.folder(folder.id,'../越界'));
  await fs.writeFile(file,'base');await fs.writeFile(path.join(sub.path,'篇章.markdown'),'two');
  await fs.writeFile(path.join(docs,'1.txt'),'hidden');
  await fs.writeFile(path.join(docs,'.secret.md'),'hidden');
  assert.deepEqual((await files.list(folder.id)).rows.map(row=>row.name),['目录','笔记.md']);
  assert.equal((await files.list(folder.id,'篇')).rows[0].relative,path.join('目录','篇章.markdown'));
  await fs.writeFile(path.join(data,'a.md'),'do not touch');
  await assert.rejects(files.open(path.join(data,'a.md')));
  const sync=createHash('sha256').update(sub.path).digest('hex').slice(0,24);
  const oldSyncManifest=path.join(data,'obsidian-sync-'+sync+'.json');await fs.writeFile(oldSyncManifest,'{}');
  assert.equal((await files.open(path.join(sub.path,'篇章.markdown'))).text,'two');files.current=null;
  assert.equal(await fs.readFile(oldSyncManifest,'utf8'),'{}'); // Legacy metadata stays untouched; local writing is independent.
  await files.open(file);
  await assert.rejects(files.relative('../data/a.md',false));
  await assert.rejects(files.relative('https://example.com/p.png',true));
  await assert.rejects(files.remove(folder.id));
  await files.checkpoint({text:'private draft'},true);files.current=null;await files.remove(folder.id);
  assert.throws(()=>files.lookup(sub.id));assert.deepEqual((await files.library()).recent,[]);
  assert.equal(await fs.readFile(file,'utf8'),'base');
  assert.equal((await files.open(file)).text,'private draft');
});
test('external rename can only reconnect a matching file, preserving the cursor',async t=>{
  const {files,file,docs,restart}=await fixture(t);
  await fs.writeFile(file,'abc');await files.open(file);await files.checkpoint({text:'abc',position:{start:1}},true);
  const other=path.join(docs,'other.md'),moved=path.join(docs,'moved.md');
  await fs.writeFile(other,'xyz');await fs.rename(file,moved);
  const again=await restart(),row=(await again.library()).recent[0];
  assert.ok((await again.open(file)).missing);
  await assert.rejects(again.locate(row.id,other));
  const opened=await again.locate(row.id,moved);
  assert.equal(opened.position.start,1);assert.equal(opened.path,moved);
  await assert.rejects(again.relocate(other));
  assert.equal(await fs.readFile(other,'utf8'),'xyz');
});
test('scratch recovery, revoked links and unsafe previews',async t=>{
  const {files,file,restart,docs}=await fixture(t);
  await files.open(null);await files.checkpoint({text:'scratch'},true);
  const next=await restart();assert.equal((await next.open(null)).text,'scratch');
  await next.save('scratch',file);assert.equal((await next.library()).untitled,false);
  const link=path.join(docs,'link.md');await fs.link(file,link);
  await assert.rejects(next.save('change'),/硬链接/);assert.equal(await fs.readFile(link,'utf8'),'scratch');
  const local={key:'test',blocks:[],links:new Map()};
  const {html,images}=fromMarkdown('<script>alert(1)</script>\n\n![test](https://example.com/a.jpg) [local](abc.md)',{local});
  assert.doesNotMatch(html,/<script|\ssrc=|href="abc.md"/);
  assert.equal(local.raw,true);
  assert.equal(local.links.get('https://local.invalid/test/0/'),'abc.md');
  assert.deepEqual(images,['https://example.com/a.jpg']);
});
test('backup failure or a concurrent edit during save leaves original and draft intact',async t=>{
  const {files,file,docs,restart}=await fixture(t);
  await fs.writeFile(file,'first');await files.open(file);
  await files.checkpoint({text:'unsaved'});
  const blocked=path.join(files.dir,'backups');
  await fs.writeFile(blocked,'not a directory');
  await assert.rejects(files.save('unsaved'));
  assert.equal(await fs.readFile(file,'utf8'),'first');
  assert.deepEqual(await fs.readdir(docs),['笔记.md']);
  await fs.unlink(blocked);
  const compare=files.compare.bind(files);
  let checks=0;
  files.compare=async()=>{
    if(++checks===2)await fs.writeFile(file,'external');
    return compare();
  };
  assert.ok((await files.save('unsaved')).conflict);
  assert.equal(await fs.readFile(file,'utf8'),'external');
  assert.equal((await (await restart()).open(file)).text,'unsaved');
});
test('large folder search yields, limits matches, and can be cancelled',async t=>{
  const {files,docs}=await fixture(t);
  const root=await files.mount(docs);
  for(let i=0;i<12;i++)await Promise.all(Array.from({length:50},(_,j)=>fs.writeFile(path.join(docs,'日记'+(i*50+j)+'.md'),'')));
  const result=await files.list(root.id,'日记');
  assert.ok(result.limited);assert.equal(result.rows.length,300);
  let checks=0;assert.equal(await files.list(root.id,'',()=>++checks===2),null);
  const list=await files.list(root.id);
  assert.equal(list.rows.length,600);assert.equal(list.rows[12].name,'日记12.md');
});
