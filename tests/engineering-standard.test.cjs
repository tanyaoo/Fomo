'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test'),root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),pkg=require('../package.json'),lock=require('../package-lock.json');
test('one engineering authority, version-locked build and native user installation invariants',()=>{
 const doc=read('docs/fomo-engineering-standard.md'),base=read('docs/fomo-engineering-baseline.md'),rules=read('AGENTS.md');
 assert.match(rules,/fomo-engineering-standard\.md/);assert.match(doc,/fomo-ui-standard\.md/);
 for(let i=1;i<=12;i++)assert.match(base,new RegExp('ENG'+String(i).padStart(2,'0')));
 assert.equal(pkg.version,lock.version);assert.equal(pkg.version,lock.packages[''].version);
 assert.deepEqual(pkg.devDependencies,lock.packages[''].devDependencies);
 for(const version of Object.values(pkg.devDependencies))assert.match(version,/^\d+\.\d+\.\d+$/);
 assert.match(read('.nvmrc').trim(),/^24\.\d+\.\d+$/);
 assert.equal(pkg.build.appId,'com.tanyaoo.fomo');assert.equal(pkg.build.asar,true);
 assert.deepEqual(pkg.build.win.target,['nsis','zip']);assert.equal(pkg.build.nsis.perMachine,false);assert.equal(pkg.build.nsis.deleteAppDataOnUninstall,false);
 assert.deepEqual(pkg.build.files,['desktop/**/*','dist/**/*','package.json','THIRD-PARTY-NOTICES.md']);
 assert.ok(fs.existsSync(path.join(root,'.editorconfig')));
});
test('local window constructors retain mandatory isolation settings; no known window may lose them',()=>{
 const files=fs.readdirSync(path.join(root,'desktop')).filter(x=>x.endsWith('.cjs'));const windows=[];
 for(const file of files){const source=read('desktop/'+file);for(const match of source.matchAll(/new BrowserWindow\s*\(/g)){const start=match.index,chunk=source.slice(start,start+1600);windows.push(file);for(const [flag,value] of Object.entries({contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}))assert.match(chunk,new RegExp(flag+'\\s*:\\s*'+value+'\\b'),file+' '+flag);}}
 for(const name of ['main.cjs','compose-window.cjs','note-windows.cjs','agent-window.cjs','float-tray.cjs'])assert.ok(windows.includes(name),name);
 for(const file of ['preload','compose-preload','note-preload','float-preload']){const s=read('desktop/'+file+'.cjs');assert.match(s,/contextBridge\.exposeInMainWorld/);assert.doesNotMatch(s,/exposeInMainWorld\([^,]+,\s*ipcRenderer\s*\)/);}
 assert.match(read('desktop/main.cjs'),/allowMultipleInstances\(app\.isPackaged\)\s*\?\s*true\s*:\s*app\.requestSingleInstanceLock/);
 assert.match(read('desktop/float-tray.cjs'),/trustedWindowFrame\(event,this\.window,this\.viewURL\)/);
 assert.match(read('desktop/compose-window.cjs'),/trustedWindowFrame\(event,item\.window,item\.viewURL/);
});
test('persisted user data and update policy retain fail-safe boundaries',()=>{
 const store=read('desktop/file-store.cjs'),location=read('desktop/storage-location.cjs'),updates=read('desktop/updates.cjs');
 assert.match(store,/io\.open\(temp,\s*'wx'\)/);assert.match(store,/handle\.sync\(\)/);assert.match(store,/io\.rename\(temp,file\)/);
 assert.match(store,/before-v4-/);assert.match(location,/COPYFILE_EXCL/);assert.match(location,/original\.equals\(copied\)/);
 for(const flag of ['autoInstallOnAppQuit','allowDowngrade','allowPrerelease'])assert.match(updates,new RegExp('updater\\.'+flag+'\\s*=\\s*false'));
 assert.match(read('scripts/windows-signing.cjs'),/MEMOFLOW_ALLOW_UNSIGNED_RELEASE/);
 assert.match(read('scripts/check-package.cjs'),/安装包与当前源码不同/);
});


test('shipped updater YAML parser matches the fixed runtime dependency',()=>{
 const version=pkg.overrides['electron-updater']['js-yaml'];
 assert.equal(version,'4.3.3');
 assert.equal(lock.packages['node_modules/electron-updater/node_modules/js-yaml'].version,version);
 assert.match(read('THIRD-PARTY-NOTICES.md'),/^## js-yaml 4\.3\.3$/m);
});

test('locked supply chain pins the narrowly patched runtime and build package versions',()=>{
 assert.equal(pkg.overrides['semver@^7.0.0'],'7.8.6');assert.equal(lock.packages['node_modules/semver'].version,'7.8.6');assert.match(read('THIRD-PARTY-NOTICES.md'),/^## semver 7\.8\.6$/m);
 for(const name of ['app-builder-lib','builder-util','dmg-builder','electron-updater'])assert.equal(lock.packages['node_modules/'+name+'/node_modules/js-yaml'].version,'4.3.3');
 assert.equal(lock.packages['node_modules/tar'].version,'8.2.3');assert.equal(lock.packages['node_modules/minimatch'].version,'11.0.31');assert.equal(lock.packages['node_modules/@isaacs/nonrecursive-glob-match'].version,'1.1.14');
 assert.equal(lock.packages['node_modules/app-builder-lib/node_modules/@electron/get/node_modules/semver'].version,'6.3.2');assert.equal(lock.packages['node_modules/tiny-async-pool/node_modules/semver'].version,'5.7.3');
});
