'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { createMemoId } = require('./memo-id.cjs');
const Core = require('../dist/core.js');
const WritingMarkdown=require('./writing-markdown.cjs');
function validComposeDraft(item) {
  let materialsValid=false;try{materialsValid=!!item&&Array.isArray(Core.materialIds(item.materialIds,item.submissionId));}catch{}
  return materialsValid && (item.submissionId===undefined || typeof item.submissionId==='string' && /^(?:[a-f0-9-]{36}|\d{14}-[a-f0-9]{16})$/.test(item.submissionId)) && typeof item.content === 'string' && item.content.length <= Core.NOTE_LIMITS.text && typeof item.html === 'string' && item.html.length <= Core.NOTE_LIMITS.html && Array.isArray(item.images) && item.images.every(src => typeof src === 'string' && src.length <= 12000000 && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)) && item.images.reduce((sum,src)=>sum+src.length,0) <= 45000000;
}
function validateMigratedDraft(draft) {
  const valid=value=>value&&typeof value.content==='string'&&Array.isArray(value.images)&&value.images.every(src=>typeof src==='string'&&/^data:image\/(jpeg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(src));
  if(!valid(draft.current)||(draft.newDraft!==undefined&&!valid(draft.newDraft))||(draft.editing&&(typeof draft.editing!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(draft.editing))))throw Error('草稿结构无效，无法安全迁移');
  if(draft.current.audio!==undefined&&draft.current.audio!==''&&(typeof draft.current.audio!=='string'||!/^data:audio\/(?:webm|ogg|mp4|mpeg|wav);base64,[a-zA-Z0-9+/=]+$/.test(draft.current.audio)))throw Error('草稿音频格式无效，无法安全迁移');
  if(draft.editingBase)Core.validate({memos:[draft.editingBase]});
  if(draft.inlineDrafts!==undefined){if(!draft.inlineDrafts||typeof draft.inlineDrafts!=='object'||Array.isArray(draft.inlineDrafts))throw Error('原位编辑草稿结构无效');for(const [id,entry] of Object.entries(draft.inlineDrafts)){if(!/^[a-zA-Z0-9-]{1,100}$/.test(id)||id===draft.editing||!entry||!valid(entry.draft)||!entry.base||entry.base.id!==id)throw Error('原位编辑草稿结构无效');Core.validate({memos:[entry.base]});}}
  if(draft.annotationDrafts&&(typeof draft.annotationDrafts!=='object'||Array.isArray(draft.annotationDrafts)||Object.entries(draft.annotationDrafts).some(([id,value])=>!Core.annotationDraft(id,value))))throw Error('批注草稿结构无效');
}

let storageDiagnostics=null;
function setStorageDiagnostics(observer){storageDiagnostics=typeof observer==='function'?observer:null;}
async function atomicWrite(file, value, io = fs) {
  const temp = file + '.' + randomUUID() + '.tmp';
  let handle;
  try {
    await io.mkdir(path.dirname(file), { recursive: true });
    handle = await io.open(temp, 'wx');
    await handle.writeFile(value);
    await handle.sync();
    await handle.close(); handle = null;
    // Windows may briefly deny an atomic replacement while another reader or
    // antivirus holds the destination. Keep the old file intact and retry only
    // the rename, never remove the destination or overwrite a changed file.
    const identity=async()=>{try{const stat=await io.stat(file,{bigint:true});return [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');}catch(error){return error.code==='ENOENT'?null:undefined;}};
    const before=await identity(),delays=[25,50,100,200,400];
    for(let attempt=0;;attempt++){
      try{await io.rename(temp,file);break;}
      catch(error){
        if(attempt>=delays.length||before===undefined||!['EPERM','EBUSY','EACCES'].includes(error.code))throw error;
        await new Promise(resolve=>setTimeout(resolve,delays[attempt]));
        if(await identity()!==before)throw error;
      }
    }
  } catch (error) {
    await handle?.close().catch(() => {});
    await io.unlink(temp).catch(() => {});
    try{storageDiagnostics?.(error);}catch{}
    throw error;
  }
}

function markdown(memo) {
  const tags = Core.tagsOf(memo.content);
  return ['---', 'id: ' + JSON.stringify(memo.id), 'created: ' + JSON.stringify(memo.created),
    'updated: ' + JSON.stringify(memo.updated), 'tags: ' + JSON.stringify(tags),
    'starred: ' + memo.starred, 'deleted: ' + memo.deleted, ...(memo.pinned ? ['pinned: true'] : []), ...(memo.relatedTo ? ['related_to: ' + JSON.stringify(memo.relatedTo)] : []),...(Core.refsOf(memo).length?['references: '+JSON.stringify(Core.refsOf(memo))]:[]),...(memo.materialIds?.length?['material_ids: '+JSON.stringify(memo.materialIds)]:[]),...(memo.annotationOf?['annotation_of: '+JSON.stringify(memo.annotationOf)]:[]), '---', '', WritingMarkdown.toMarkdown(memo.html,{content:memo.content,images:memo.images||[],imageURL:index=>'../attachments/'+memo.id+'-'+index+'.'+(/^data:image\/jpeg/.test(memo.images[index])?'jpg':(/^data:image\/(png|webp|gif)/.exec(memo.images[index])||[])[1]||'png')}), '',...Core.refsOf(memo).map(id=>'引用：[['+id+']]'),...((memo.annotations||[]).length&&!memo.annotationsMigrated?['## 批注','',...memo.annotations.flatMap(a=>['### '+a.created+' · '+a.id,'',a.content,''])]:[])].join('\n');
}

class FileStore {
  constructor(directory, options = {}) {
    this.directory = directory;
    this.file = path.join(directory, 'state.json');
    this.io = options.io || fs;
    this.now = options.now || Date.now;
    this.tail = Promise.resolve();
    this.warning = '';
    this.backups = new (require('./backups.cjs').Backups)(this, atomicWrite);
  }
  serialize(operation) {
    const result = this.tail.then(operation);
    this.tail = result.catch(() => {});
    return result;
  }
  async readJSON(file) {
    try { return JSON.parse(await this.io.readFile(file, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
  }
  init(options = {}) {
    return this.serialize(async () => {
      const stored = await this.readJSON(this.file);
      let value = Core.upgrade(stored === undefined ? Core.blank() : stored);
      const migrating=stored!==undefined&&(stored.version!==value.version||stored.memos.some(m=>m.annotations?.length&&!m.annotationsMigrated));
      // Commit a complete pre-migration copy before touching the authoritative file.
      if(migrating)await atomicWrite(path.join(this.directory,'backups','before-v4-'+randomUUID()+'.json'),JSON.stringify(stored,null,2),this.io);
      if (stored === undefined || migrating) await atomicWrite(this.file, JSON.stringify(value, null, 2), this.io);
      let migrationWarning = '';
      if (options.migrateMemoIds && stored !== undefined) {
        try {
          const fingerprint=createHash('sha256').update(JSON.stringify(value)).digest('hex');
          value=(await this.commitMemoIdMigrationLocked(fingerprint)).state;
        } catch (error) { migrationWarning='笔记 ID 尚未迁移：'+error.message; }
      }
      await this.refreshMarkdown(value);
      if(migrationWarning)this.warning=[this.warning,migrationWarning].filter(Boolean).join('；');
      await this.backups.automatic();
      return value;
    });
  }
  readState() {
    return this.serialize(async () => Core.validate(await this.readJSON(this.file)));
  }
  previewMemoIdMigration() {
    return this.serialize(async () => {
      const current = Core.validate(await this.readJSON(this.file));
      const {planMemoIdMigration} = require('./memo-id-migration.cjs');
      const plan = planMemoIdMigration(current);
      return {count:Object.keys(plan.mapping).length, total:current.memos.length,
        fingerprint:createHash('sha256').update(JSON.stringify(current)).digest('hex')};
    });
  }
  commitMemoIdMigration(expectedFingerprint) {
    return this.serialize(() => this.commitMemoIdMigrationLocked(expectedFingerprint));
  }
  async commitMemoIdMigrationLocked(expectedFingerprint) {
      const current=Core.validate(await this.readJSON(this.file));
      const fingerprint=createHash('sha256').update(JSON.stringify(current)).digest('hex');
      if(typeof expectedFingerprint!=='string'||fingerprint!==expectedFingerprint)throw Error('笔记已变化，请重新预检');
      const {planMemoIdMigration}=require('./memo-id-migration.cjs'),plan=planMemoIdMigration(current);
      if(!Object.keys(plan.mapping).length)return {count:0,state:current};
      // Do not migrate while independent drafts may contain unmapped IDs.
      const draft=await this.readJSON(path.join(this.directory,'draft.json'));
      const composer=await this.readJSON(path.join(this.directory,'compose-draft.json'));
      if(draft!==undefined && (!draft || typeof draft.current?.content!=='string'))throw Error('草稿格式无效，原文件仍然保留');
      if(composer!==undefined && !validComposeDraft(composer))throw Error('新建窗口草稿格式无效，原文件仍然保留');
      // Keep the original drafts untouched on disk. Check their identity
      // conversion before committing; recovery converts them when loaded.
      if(draft!==undefined)validateMigratedDraft(Core.migrateDraftIds(draft,plan.state.memos));
      // Preserve the exact original file too: validation intentionally ignores
      // unknown fields, so a normalized snapshot alone is not byte-for-byte recovery.
      const original=await this.io.readFile(this.file);
      const rawBackup=path.join(this.directory,'backups','before-memo-id-'+randomUUID()+'.json');
      await atomicWrite(rawBackup,original,this.io);
      if(!(await this.io.readFile(rawBackup)).equals(original))throw Error('迁移前原始文件备份校验失败，原数据未修改');
      const snapshot=await this.backups.create('before-restore');
      const verified=await this.backups.read(snapshot.id);
      if(JSON.stringify(verified.state)!==JSON.stringify(current))throw Error('迁移前备份与当前笔记不一致，原数据未修改');
      await atomicWrite(this.file,JSON.stringify(plan.state,null,2),this.io);
      return {count:Object.keys(plan.mapping).length,state:plan.state};
  }
  // UI-only changes still share the state transaction lock, but must not rebuild Markdown.
  setTheme(theme) {
    if (!['light','dark','system'].includes(theme)) return Promise.reject(Error('无效外观'));
    return this.serialize(async () => {
      const latest=Core.validate(await this.readJSON(this.file));
      if(latest.theme===theme)return theme;
      const next={...latest,theme};
      await atomicWrite(path.join(this.directory,'backups','previous-state.json'),JSON.stringify(latest,null,2),this.io);
      await atomicWrite(this.file,JSON.stringify(next,null,2),this.io);
      return theme;
    });
  }
  setAccentTheme(theme) {
    if (!Core.ACCENT_THEMES.some(value=>value.id===theme)) return Promise.reject(Error('无效颜色主题'));
    return this.serialize(async () => {
      const latest=Core.validate(await this.readJSON(this.file));
      if(latest.display.accentTheme===theme)return theme;
      const next={...latest,display:Core.displayPreferences({...latest.display,accentTheme:theme})};
      await atomicWrite(path.join(this.directory,'backups','previous-state.json'),JSON.stringify(latest,null,2),this.io);
      await atomicWrite(this.file,JSON.stringify(next,null,2),this.io);
      return theme;
    });
  }
  save(base, desired, {checkLatest} = {}) {
    return this.serialize(async () => {
      const latest = Core.validate(await this.readJSON(this.file));
      checkLatest?.(latest);
      const next = Core.merge(Core.validate(base), Core.validate(desired), latest);
      // Preserve a valid previous state before committing. Never overwrite corrupt input.
      await atomicWrite(path.join(this.directory, 'backups', 'previous-state.json'), JSON.stringify(latest, null, 2), this.io);
      await atomicWrite(this.file, JSON.stringify(next, null, 2), this.io);
      // Markdown is a derived view. Failure here must not report the committed memo as unsaved.
      await this.refreshMarkdown(next, latest.memos.map(m=>m.id));
      await this.backups.automatic();
      return next;
    });
  }
  // Synchronization must not merge an operation into a state that changed
  // after its preview, especially when that operation moves notes to trash.
  saveIfUnchanged(base, desired) {
    return this.serialize(async () => {
      const expected = Core.validate(base), latest = Core.validate(await this.readJSON(this.file));
      if (JSON.stringify(latest) !== JSON.stringify(expected)) throw Error('Fomo 笔记已变化，请重新预览');
      const next = Core.merge(expected, Core.validate(desired), latest);
      await atomicWrite(path.join(this.directory, 'backups', 'previous-state.json'), JSON.stringify(latest, null, 2), this.io);
      await atomicWrite(this.file, JSON.stringify(next, null, 2), this.io);
      await this.refreshMarkdown(next, latest.memos.map(m=>m.id));
      await this.backups.automatic();
      return next;
    });
  }
  draft(value) {
    return this.serialize(async () => {
      if (!value || typeof value.current?.content !== 'string') throw Error('草稿格式无效');
      const existing=await this.readJSON(path.join(this.directory,'draft.json'));
      if(existing!==undefined&&(!existing||typeof existing.current?.content!=='string'))throw Error('已有草稿无法读取，原文件未覆盖');
      return atomicWrite(path.join(this.directory, 'draft.json'), JSON.stringify(value), this.io);
    });
  }
  readDraft() { return this.serialize(async () => {const value=await this.readJSON(path.join(this.directory,'draft.json'));if(value!==undefined&&(!value||typeof value.current?.content!=='string'))throw Error('草稿格式无效，原文件仍然保留');return value;}); }
  noteDraftFile(id) {
    if(typeof id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(id))throw Error('恢复草稿标识无效');
    return path.join(this.directory,'note-drafts',id+'.json');
  }
  validateNoteDraft(id,value) {
    if(!validComposeDraft(value)||!value.base||value.base.id!==id)throw Error('笔记恢复草稿无效，原文件已保留');
    Core.validate({memos:[value.base]});
    if(value.selection&&(!Number.isInteger(value.selection.anchor)||!Number.isInteger(value.selection.head)))throw Error('恢复草稿选区无效');
    if(value.scrollTop!==undefined&&(!Number.isFinite(value.scrollTop)||value.scrollTop<0))throw Error('恢复草稿位置无效');
    return value;
  }
  readNoteDraft(id) {
    return this.serialize(async()=>{const value=await this.readJSON(this.noteDraftFile(id));return value===undefined?null:this.validateNoteDraft(id,value);});
  }
  writeNoteDraft(id,value,{createOnly=false}={}) {
    return this.serialize(async()=>{const file=this.noteDraftFile(id);this.validateNoteDraft(id,value);const existing=await this.readJSON(file);if(createOnly&&existing!==undefined)throw Error('已有独立窗口草稿，请先打开处理，当前编辑已保留');if(existing!==undefined)this.validateNoteDraft(id,existing);await atomicWrite(file,JSON.stringify(value),this.io);return value;});
  }
  clearNoteDraftIfMatches(id,expected) {
    return this.serialize(async()=>{const file=this.noteDraftFile(id),current=await this.readJSON(file);if(current===undefined)return true;this.validateNoteDraft(id,current);if(JSON.stringify(current)!==JSON.stringify(expected))return false;await this.io.unlink(file);return true;});
  }
  composeDraft(value) {
    return this.serialize(async () => {
      if (!validComposeDraft(value)) throw Error('新建窗口草稿格式无效');
      const file = path.join(this.directory, 'compose-draft.json');
      const existing = await this.readJSON(file);
      if (existing !== undefined && !validComposeDraft(existing)) throw Error('已有新建窗口草稿无法读取，原文件未覆盖');
      return atomicWrite(file, JSON.stringify(value), this.io);
    });
  }
  readComposeDraft() {
    return this.serialize(async () => {
      const value = await this.readJSON(path.join(this.directory, 'compose-draft.json'));
      if (value !== undefined && !validComposeDraft(value)) throw Error('新建窗口草稿格式无效，原文件仍然保留');
      return value;
    });
  }
  discardComposeDraftIfMatches(expected) {
    return this.serialize(async()=>{
      const file=path.join(this.directory,'compose-draft.json'),current=await this.readJSON(file);
      if(current===undefined)return false;
      if(!validComposeDraft(current)||JSON.stringify(current)!==JSON.stringify(expected))return false;
      await this.io.unlink(file);
      return true;
    });
  }
  clearComposeDraftIfMatches(expected) {
    return this.replaceComposeDraftIfMatches(expected,{content:'',html:'',images:[]});
  }
  removeBlankSessionDraft(submissionId) {
    return this.serialize(async () => {
      // A local file can borrow a new long-writing window without ever using its Fomo draft.
      if (!submissionId || path.basename(path.dirname(this.directory)) !== 'compose-drafts') return;
      const file = path.join(this.directory, 'compose-draft.json');
      const draft = await this.readJSON(file);
      if (!validComposeDraft(draft) || draft.submissionId !== submissionId ||
          draft.content !== '' || !['', '<p></p>'].includes(draft.html) || draft.images.length ||
          (draft.references !== undefined && (!Array.isArray(draft.references) || draft.references.length))||draft.materialIds?.length) return;
      const fields = ['submissionId','content','html','images','references','materialIds','selection','scrollTop','longMode','startLong'];
      if (Object.keys(draft).some(key => !fields.includes(key))) return;
      await this.io.unlink(file);
      await this.io.rmdir(this.directory).catch(error => {
        if (!['ENOENT','ENOTEMPTY'].includes(error.code)) throw error;
      });
    });
  }
  replaceComposeDraftIfMatches(expected,replacement) {
    return this.serialize(async () => {
      if (!validComposeDraft(expected) || !expected.submissionId || !validComposeDraft(replacement)) throw Error('草稿标识无效');
      const file=path.join(this.directory,'compose-draft.json'),current=await this.readJSON(file);
      if(current!==undefined&&!validComposeDraft(current))throw Error('新建窗口草稿格式无效，原文件仍然保留');
      if(!current||current.submissionId!==expected.submissionId||current.content.trim()!==expected.content.trim()||current.html!==expected.html||JSON.stringify(current.images)!==JSON.stringify(expected.images)||JSON.stringify(current.materialIds||[])!==JSON.stringify(expected.materialIds||[]))return false;
      await atomicWrite(file,JSON.stringify(replacement),this.io);
      return true;
    });
  }
  ensureComposeDraftId() {
    return this.serialize(async () => {
      const file=path.join(this.directory,'compose-draft.json');
      const existing=await this.readJSON(file);
      if(existing!==undefined&&!validComposeDraft(existing))throw Error('新建窗口草稿格式无效，原文件仍然保留');
      if(existing?.submissionId)return existing;
      const draft={...(existing||{content:'',html:'',images:[]}),submissionId:createMemoId()};
      await atomicWrite(file,JSON.stringify(draft),this.io);
      return draft;
    });
  }
  backupInfo() { return this.serialize(() => this.backups.info()); }
  configureBackups(value) { return this.serialize(() => this.backups.configure(value)); }
  backupNow() { return this.serialize(async () => { await this.backups.create(); return this.backups.info(); }); }
  autoBackup() { return this.serialize(() => this.backups.automatic()); }
  previewBackup(id) { return this.serialize(() => this.backups.preview(id)); }
  previewComposeDraftBackup(id) { return this.serialize(() => this.backups.previewComposeDraft(id)); }
  restoreComposeDraftBackup(request) { return this.serialize(() => this.backups.restoreComposeDraft(request)); }
  deleteBackup(id) { return this.serialize(() => this.backups.remove(id)); }
  restoreBackup(request) { return this.serialize(() => this.backups.restore(request)); }
  restoreAiMemoryBackup(request) { return this.serialize(()=>this.backups.restoreMemoryProfile(request)); }
  restoreAiTaskBackup(request) { return this.serialize(()=>this.backups.restoreTaskArchive(request)); }
  restoreAiConversationBackup(request) { return this.serialize(() => this.backups.restoreConversations(request)); }
  purge(ids) {
    return this.serialize(async () => {
      const latest = Core.validate(await this.readJSON(this.file));
      const next = Core.purge(latest, ids);
      if (next.memos.length === latest.memos.length) return next;
      // Destructive deletion always leaves a protected whole-library copy first.
      await this.backups.create('before-restore');
      await atomicWrite(this.file, JSON.stringify(next, null, 2), this.io);
      await this.refreshMarkdown(next, latest.memos.map(m => m.id));
      await this.backups.automatic();
      return next;
    });
  }
  storageInfo() {
    return this.serialize(async () => {
      const measure = async folder => {
        const rows = await this.io.readdir(folder, { withFileTypes: true, recursive: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
        let bytes = 0, files = 0;
        for (const row of rows) {
          if (!row.isFile()) continue;
          const stat = await this.io.stat(path.join(row.parentPath || row.path, row.name)).catch(() => null);
          if (stat) { bytes += stat.size; files += 1; }
        }
        return { bytes, files };
      };
      const state = await this.io.stat(this.file).catch(() => null);
      const attachments = await measure(path.join(this.directory, 'attachments'));
      const attachmentRows = await this.io.readdir(path.join(this.directory, 'attachments'), { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
      const stateValue = Core.validate(await this.readJSON(this.file));
      const referenced = new Set();
      for (const memo of stateValue.memos) for (let index = 0; index < memo.images.length; index++) {
        const match = /^data:image\/(jpeg|png|webp|gif);base64,/.exec(memo.images[index]);
        if (match) referenced.add(memo.id + '-' + index + '.' + (match[1] === 'jpeg' ? 'jpg' : match[1]));
      }
      const attachmentPattern = /^[a-zA-Z0-9-]{1,100}-\d+\.(?:jpg|png|webp|gif)$/;
      let referencedFiles = 0, referencedBytes = 0, orphanedFiles = 0, orphanedBytes = 0;
      for (const row of attachmentRows) {
        if (!row.isFile() || !attachmentPattern.test(row.name)) continue;
        const stat = await this.io.stat(path.join(this.directory, 'attachments', row.name)).catch(() => null);
        if (!stat) continue;
        if (referenced.has(row.name)) { referencedFiles += 1; referencedBytes += stat.size; }
        else { orphanedFiles += 1; orphanedBytes += stat.size; }
      }
      const backups = await measure(path.join(this.directory, 'backups'));
      const memos = await measure(path.join(this.directory, 'Memos'));
      const trash = await measure(path.join(this.directory, 'Trash'));
      const rootRows = await this.io.readdir(this.directory, { withFileTypes: true }).catch(() => []);
      let miscBytes = 0, miscFiles = 0;
      for (const row of rootRows) {
        if (!row.isFile() || row.name === 'state.json') continue;
        const stat = await this.io.stat(path.join(this.directory, row.name)).catch(() => null);
        if (stat) { miscBytes += stat.size; miscFiles += 1; }
      }
      attachments.referencedFiles = referencedFiles;
      attachments.referencedBytes = referencedBytes;
      attachments.orphanedFiles = orphanedFiles;
      attachments.orphanedBytes = orphanedBytes;
      const stateBytes = state?.size || 0;
      const misc = { bytes: miscBytes, files: miscFiles };
      return { state: { bytes: stateBytes, files: state ? 1 : 0 }, attachments, backups, memos, trash, misc, total: stateBytes + attachments.bytes + backups.bytes + memos.bytes + trash.bytes + misc.bytes };
    });
  }
  cleanupAttachments(names) {
    const pattern = /^[a-zA-Z0-9-]{1,100}-\d+\.(?:jpg|png|webp|gif)$/;
    if (!Array.isArray(names) || names.length > 10000 || names.some(name => typeof name !== 'string' || !pattern.test(name))) throw Error('附件清理清单无效');
    const requested = new Set(names);
    return this.serialize(async () => {
      const state = Core.validate(await this.readJSON(this.file));
      const referenced = new Set();
      for (const memo of state.memos) for (let index = 0; index < memo.images.length; index++) {
        const match = /^data:image\/(jpeg|png|webp|gif);base64,/.exec(memo.images[index]);
        if (match) referenced.add(memo.id + '-' + index + '.' + (match[1] === 'jpeg' ? 'jpg' : match[1]));
      }
      const folder = path.join(this.directory, 'attachments');
      const rows = await this.io.readdir(folder, { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
      let removed = 0, bytes = 0, skipped = 0;
      for (const row of rows) {
        if (!row.isFile() || !pattern.test(row.name) || !requested.has(row.name)) continue;
        if (referenced.has(row.name)) { skipped += 1; continue; }
        const file = path.join(folder, row.name), stat = await this.io.stat(file).catch(() => null);
        await this.io.unlink(file);
        removed += 1; bytes += stat?.size || 0;
      }
      return { removed, bytes, skipped };
    });
  }
  attachmentInfo() {
    return this.serialize(async () => {
      const state = Core.validate(await this.readJSON(this.file));
      const references = new Map();
      for (const memo of state.memos) for (let index = 0; index < memo.images.length; index++) {
        const match = /^data:image\/(jpeg|png|webp|gif);base64,/.exec(memo.images[index]);
        if (!match) continue;
        const name = memo.id + '-' + index + '.' + (match[1] === 'jpeg' ? 'jpg' : match[1]);
        references.set(name, { memoId: memo.id, memoPreview: String(memo.content || '').replace(/\s+/g, ' ').trim().slice(0, 80), deleted: !!memo.deleted });
      }
      const folder = path.join(this.directory, 'attachments');
      const rows = await this.io.readdir(folder, { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
      const pattern = /^[a-zA-Z0-9-]{1,100}-\d+\.(?:jpg|png|webp|gif)$/;
      const result = [];
      for (const row of rows) {
        if (!row.isFile() || !pattern.test(row.name)) continue;
        const stat = await this.io.stat(path.join(folder, row.name)).catch(() => null);
        if (!stat) continue;
        const reference = references.get(row.name);
        result.push({ name: row.name, bytes: stat.size, referenced: !!reference, memoId: reference?.memoId || '', memoPreview: reference?.memoPreview || '', deleted: !!reference?.deleted });
      }
      return result.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
    });
  }
  async refreshMarkdown(state, previousIds = []) {
    try {
      await this.io.mkdir(path.join(this.directory, 'Memos'), { recursive: true });
      await this.io.mkdir(path.join(this.directory, 'Trash'), { recursive: true });
      await this.io.mkdir(path.join(this.directory, 'attachments'), { recursive: true });
      const manifest = await this.readJSON(path.join(this.directory, 'markdown-manifest.json'));
      const prior = manifest === undefined ? [] : manifest;
      if (!Array.isArray(prior) || prior.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(id))) throw Error('Markdown 清单无效，原文件保留');
      const active = new Set(state.memos.filter(m => !m.deleted).map(m => m.id));
      const present = new Set(state.memos.map(m => m.id));
      const allManifest = await this.readJSON(path.join(this.directory,'markdown-all-manifest.json'));
      const allPrior = allManifest === undefined ? [] : allManifest;
      if (!Array.isArray(allPrior) || allPrior.some(id=>typeof id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(id))) throw Error('Markdown 全量清单无效，原文件保留');
      // Reuse unchanged projections: only notes whose Markdown or image signature changed are rewritten.
      const cacheFile = path.join(this.directory, 'markdown-cache.json');
      const storedCache = await this.readJSON(cacheFile);
      const cache = storedCache && storedCache.version === 1 && storedCache.memos && typeof storedCache.memos === 'object' && !Array.isArray(storedCache.memos) ? storedCache : { version: 1, memos: {} };
      const listing = async folder => new Set(await this.io.readdir(path.join(this.directory, folder)).catch(error => { if (error.code === 'ENOENT') return []; throw error; }));
      const memoFiles = await listing('Memos'), trashFiles = await listing('Trash'), attachments = await listing('attachments');
      const attachmentPattern = /^[a-zA-Z0-9-]{1,100}-\d+\.(?:jpg|png|webp|gif)$/;
      const removeAttachment = async name => { if (!attachmentPattern.test(name)) return; await this.io.unlink(path.join(this.directory, 'attachments', name)).catch(error => { if (error.code !== 'ENOENT') throw error; }); attachments.delete(name); };
      let changed = storedCache === undefined;
      for (const memo of state.memos) {
        const text = markdown(memo);
        const imageSignature = memo.images.map(src => src.length + ':' + src.slice(0, 32) + src.slice(-32)).join('|');
        const digest = createHash('sha256').update(text).update('\0').update(imageSignature).digest('hex');
        const known = cache.memos[memo.id];
        const names = memo.images.map((src, index) => { const match = /^data:image\/(jpeg|png|webp|gif);base64,(.+)$/.exec(src); return memo.id + '-' + index + '.' + (match[1] === 'jpeg' ? 'jpg' : match[1]); });
        const fileList = memo.deleted ? trashFiles : memoFiles;
        const otherList = memo.deleted ? memoFiles : trashFiles;
        const ready = known && known.hash === digest && fileList.has(memo.id + '.md') && !otherList.has(memo.id + '.md') && names.every(name => attachments.has(name));
        if (ready) continue;
        let output = text;
        for (let index = 0; index < memo.images.length; index++) {
          const match = /^data:image\/(jpeg|png|webp|gif);base64,(.+)$/.exec(memo.images[index]);
          const name = names[index];
          await atomicWrite(path.join(this.directory, 'attachments', name), Buffer.from(match[2], 'base64'), this.io);
          attachments.add(name);
          // Image references are already serialized in their original positions.
        }
        await atomicWrite(path.join(this.directory, memo.deleted ? 'Trash' : 'Memos', memo.id + '.md'), output, this.io);
        fileList.add(memo.id + '.md');
        // Both locations belong to the app; remove only the old projection of this exact record.
        await this.io.unlink(path.join(this.directory, memo.deleted ? 'Memos' : 'Trash', memo.id + '.md')).catch(e => { if (e.code !== 'ENOENT') throw e; });
        otherList.delete(memo.id + '.md');
        if (known) for (const name of known.images || []) if (!names.includes(name)) await removeAttachment(name);
        cache.memos[memo.id] = { hash: digest, images: names };
        changed = true;
      }
      for (const [id, entry] of Object.entries(cache.memos)) {
        if (present.has(id)) continue;
        for (const name of entry.images || []) await removeAttachment(name);
        delete cache.memos[id];
        changed = true;
      }
      for (const id of prior) {
        if (!active.has(id)) await this.io.unlink(path.join(this.directory, 'Memos', id + '.md')).catch(e => { if (e.code !== 'ENOENT') throw e; });
      }
      for(const id of new Set([...allPrior,...previousIds]))if(!present.has(id))for(const folder of ['Memos','Trash'])await this.io.unlink(path.join(this.directory,folder,id+'.md')).catch(error=>{if(error.code!=='ENOENT')throw error;});
      await atomicWrite(path.join(this.directory, 'markdown-manifest.json'), JSON.stringify([...active]), this.io);
      await atomicWrite(path.join(this.directory, 'markdown-all-manifest.json'), JSON.stringify([...present]), this.io);
      if (changed) await atomicWrite(cacheFile, JSON.stringify(cache), this.io);
      this.warning = '';
    } catch (error) { this.warning = '笔记已保存，Markdown 副本生成失败：' + error.message; }
  }
}
module.exports = { FileStore, atomicWrite, markdown, validComposeDraft, setStorageDiagnostics };
