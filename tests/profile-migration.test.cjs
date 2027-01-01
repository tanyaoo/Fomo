'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {migrateLegacyProfile,adoptLegacyCryptKey}=require('../desktop/profile-migration.cjs');
const temporary=()=>fs.mkdtempSync(path.join(os.tmpdir(),'writeboom-migration-'));
const legacy=(root,name='Memo Flow')=>path.join(root,name);

test('migrates notes, window state, storage location and local preferences',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const old=legacy(root),target=path.join(root,'WriteBoom');
 fs.mkdirSync(path.join(old,'data'),{recursive:true});
 fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');
 fs.writeFileSync(path.join(old,'window.json'),'{"width":900}');
 fs.writeFileSync(path.join(old,'storage-location.json'),'{"directory":"D:/notes"}');
 fs.mkdirSync(path.join(old,'Local Storage','leveldb'),{recursive:true});
 fs.writeFileSync(path.join(old,'Local Storage','leveldb','CURRENT'),'CURRENT');
 const result=migrateLegacyProfile({appData:root,target});
 assert.equal(result.directory,target);assert.equal(result.migrated,true);
 assert.equal(fs.readFileSync(path.join(target,'data','state.json'),'utf8'),'{"memos":[]}');
 assert.equal(fs.readFileSync(path.join(target,'window.json'),'utf8'),'{"width":900}');
 assert.equal(fs.readFileSync(path.join(target,'storage-location.json'),'utf8'),'{"directory":"D:/notes"}');
 assert.equal(fs.readFileSync(path.join(target,'Local Storage','leveldb','CURRENT'),'utf8'),'CURRENT');
});

test('does not overwrite an existing WriteBoom library',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const old=legacy(root),target=path.join(root,'WriteBoom');
 fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'old');
 fs.mkdirSync(path.join(target,'data'),{recursive:true});fs.writeFileSync(path.join(target,'data','state.json'),'new');
 const result=migrateLegacyProfile({appData:root,target});
 assert.equal(result.migrated,false);assert.equal(fs.readFileSync(path.join(target,'data','state.json'),'utf8'),'new');
});

test('migrates a custom storage location even when the old default library is empty',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const old=legacy(root),target=path.join(root,'WriteBoom');
 fs.mkdirSync(old,{recursive:true});fs.writeFileSync(path.join(old,'storage-location.json'),'{"directory":"E:/custom"}');
 const result=migrateLegacyProfile({appData:root,target});
 assert.equal(result.migrated,true);assert.equal(fs.readFileSync(path.join(target,'storage-location.json'),'utf8'),'{"directory":"E:/custom"}');
});

test('adopts the matching legacy Chromium crypt key for an inherited API key',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const old=legacy(root,'WriteBoom'),target=path.join(root,'Fomo');
 fs.mkdirSync(old,{recursive:true});fs.mkdirSync(target,{recursive:true});
 fs.writeFileSync(path.join(old,'ai-settings.json'),JSON.stringify({encryptedKey:'same-ciphertext'}));
 fs.writeFileSync(path.join(target,'ai-settings.json'),JSON.stringify({encryptedKey:'same-ciphertext'}));
 fs.writeFileSync(path.join(old,'Local State'),JSON.stringify({profile:{legacy:true},os_crypt:{encrypted_key:'legacy-key',audit_enabled:true}}));
 fs.writeFileSync(path.join(target,'Local State'),JSON.stringify({profile:{current:true},os_crypt:{encrypted_key:'current-key',audit_enabled:false}}));
 const result=adoptLegacyCryptKey({appData:root,target,legacyNames:['WriteBoom']});
 assert.equal(result.migrated,true);
 const migrated=JSON.parse(fs.readFileSync(path.join(target,'Local State'),'utf8'));
 assert.deepEqual(migrated,{profile:{current:true},os_crypt:{encrypted_key:'legacy-key',audit_enabled:true}});
 assert.deepEqual(JSON.parse(fs.readFileSync(result.backup,'utf8')).os_crypt,{encrypted_key:'current-key',audit_enabled:false});
});

test('does not replace a current Chromium crypt key for an independently saved API key',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const old=legacy(root,'WriteBoom'),target=path.join(root,'Fomo');
 fs.mkdirSync(old,{recursive:true});fs.mkdirSync(target,{recursive:true});
 fs.writeFileSync(path.join(old,'ai-settings.json'),JSON.stringify({encryptedKey:'legacy-ciphertext'}));
 fs.writeFileSync(path.join(target,'ai-settings.json'),JSON.stringify({encryptedKey:'current-ciphertext'}));
 fs.writeFileSync(path.join(old,'Local State'),JSON.stringify({os_crypt:{encrypted_key:'legacy-key'}}));
 fs.writeFileSync(path.join(target,'Local State'),JSON.stringify({os_crypt:{encrypted_key:'current-key'}}));
 const result=adoptLegacyCryptKey({appData:root,target,legacyNames:['WriteBoom']});
 assert.equal(result.migrated,false);
 assert.equal(JSON.parse(fs.readFileSync(path.join(target,'Local State'),'utf8')).os_crypt.encrypted_key,'current-key');
});

test('failed copy never publishes a partial profile and retry preserves all files',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const old=legacy(root),target=path.join(root,'Fomo');fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');fs.writeFileSync(path.join(old,'data','attachment.bin'),Buffer.from([0,1,2,3]));fs.writeFileSync(path.join(old,'preferences.json'),'{"theme":"dark"}');
 const injected=Object.create(fs);injected.copyFileSync=(source,destination,flags)=>{if(path.basename(source)==='preferences.json')throw Error('synthetic disk full');return fs.copyFileSync(source,destination,flags);};
 const failed=migrateLegacyProfile({appData:root,target,io:injected});assert.ok(failed.error);assert.equal(failed.directory,old);assert.equal(fs.existsSync(target),false);assert.equal(fs.readFileSync(path.join(old,'preferences.json'),'utf8'),'{"theme":"dark"}');
 assert.equal(migrateLegacyProfile({appData:root,target}).migrated,true);assert.deepEqual(fs.readFileSync(path.join(target,'data','attachment.bin')),Buffer.from([0,1,2,3]));assert.equal(fs.readFileSync(path.join(target,'preferences.json'),'utf8'),'{"theme":"dark"}');
});

test('incomplete existing target is preserved without accepting it as the library',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=legacy(root),target=path.join(root,'Fomo');
 fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');fs.mkdirSync(path.join(target,'data'),{recursive:true});fs.writeFileSync(path.join(target,'data','partial.bin'),'partial');
 const result=migrateLegacyProfile({appData:root,target});assert.ok(result.error);assert.equal(result.directory,old);assert.equal(fs.readFileSync(path.join(target,'data','partial.bin'),'utf8'),'partial');assert.equal(fs.existsSync(path.join(target,'data','state.json')),false);
});

test('a competing publish uses the winning complete profile without replacing it',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=legacy(root),target=path.join(root,'Fomo');fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');
 const injected=Object.create(fs);injected.renameSync=(source,destination)=>{fs.mkdirSync(path.join(destination,'data'),{recursive:true});fs.writeFileSync(path.join(destination,'data','state.json'),'{"memos":["winner"]}');throw Object.assign(Error('competing publish'),{code:'EEXIST'});};
 const result=migrateLegacyProfile({appData:root,target,io:injected});assert.equal(result.directory,target);assert.equal(result.migrated,false);assert.equal(result.error,undefined);assert.equal(fs.readFileSync(path.join(target,'data','state.json'),'utf8'),'{"memos":["winner"]}');assert.equal(fs.readFileSync(path.join(old,'data','state.json'),'utf8'),'{"memos":[]}');
});

test('custom-location profile remains authoritative and is never copied again',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=legacy(root),target=path.join(root,'Fomo');fs.mkdirSync(old,{recursive:true});fs.mkdirSync(target,{recursive:true});fs.writeFileSync(path.join(old,'storage-location.json'),'{"version":1,"directory":"old"}');fs.writeFileSync(path.join(target,'storage-location.json'),'{"version":1,"directory":"new"}');
 const result=migrateLegacyProfile({appData:root,target});assert.equal(result.migrated,false);assert.equal(fs.readFileSync(path.join(target,'storage-location.json'),'utf8'),'{"version":1,"directory":"new"}');
});

test('fresh migration includes the legacy Chromium key without exposing its value',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=legacy(root),target=path.join(root,'Fomo');fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');fs.writeFileSync(path.join(old,'Local State'),'{"os_crypt":{"encrypted_key":"synthetic"}}');
 assert.equal(migrateLegacyProfile({appData:root,target}).migrated,true);assert.deepEqual(fs.readFileSync(path.join(target,'Local State')),fs.readFileSync(path.join(old,'Local State')));
});

test('parallel processes publish exactly one complete profile',async t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=legacy(root),target=path.join(root,'Fomo');fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');fs.writeFileSync(path.join(old,'data','attachment.bin'),Buffer.alloc(512*1024,42));
 const run=()=>new Promise((resolve,reject)=>{const child=require('node:child_process').spawn(process.execPath,['-e',`const m=require(process.argv[1]);console.log(JSON.stringify(m.migrateLegacyProfile({appData:process.argv[2],target:process.argv[3]})))`,require.resolve('../desktop/profile-migration.cjs'),root,target],{windowsHide:true});let out='',err='';child.stdout.on('data',c=>out+=c);child.stderr.on('data',c=>err+=c);child.on('error',reject);child.on('close',code=>{if(code!==0)reject(Error(err));else resolve(JSON.parse(out));});});
 const result=await Promise.all([run(),run()]);assert.equal(result.filter(r=>r.migrated).length,1);assert.ok(result.every(r=>r.directory===target&&!r.error));assert.deepEqual(fs.readFileSync(path.join(target,'data','attachment.bin')),fs.readFileSync(path.join(old,'data','attachment.bin')));
});

test('abrupt process exit before publication cannot create a usable partial target',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=legacy(root),target=path.join(root,'Fomo');fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');fs.writeFileSync(path.join(old,'preferences.json'),'{"theme":"light"}');
 const child=require('node:child_process').spawnSync(process.execPath,['-e',`const fs=require('fs'),io=Object.create(fs),m=require(process.argv[1]);io.copyFileSync=(a,b,f)=>{fs.copyFileSync(a,b,f);if(a.endsWith('state.json'))process.exit(19)};m.migrateLegacyProfile({appData:process.argv[2],target:process.argv[3],io})`,require.resolve('../desktop/profile-migration.cjs'),root,target],{windowsHide:true});assert.equal(child.status,19);assert.equal(fs.existsSync(target),false);assert.equal(fs.readFileSync(path.join(old,'preferences.json'),'utf8'),'{"theme":"light"}');assert.equal(migrateLegacyProfile({appData:root,target}).migrated,true);assert.equal(fs.readFileSync(path.join(target,'preferences.json'),'utf8'),'{"theme":"light"}');
});

test('denied legacy path is not treated as an empty new profile',t=>{
 const root=temporary();t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const old=legacy(root),target=path.join(root,'Fomo');fs.mkdirSync(path.join(old,'data'),{recursive:true});fs.writeFileSync(path.join(old,'data','state.json'),'{"memos":[]}');
 const io=Object.create(fs);io.lstatSync=file=>{if(file===path.join(old,'data','state.json'))throw Object.assign(Error('denied'),{code:'EACCES'});return fs.lstatSync(file);};
 const result=migrateLegacyProfile({appData:root,target,io});assert.equal(result.error.code,'EACCES');assert.equal(fs.existsSync(target),false);assert.equal(fs.readFileSync(path.join(old,'data','state.json'),'utf8'),'{"memos":[]}');
});
