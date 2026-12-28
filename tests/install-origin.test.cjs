'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {installationOrigin}=require('../desktop/install-origin.cjs');
const Core=require('../dist/core.js');
const date=(y,m,d,h=12)=>new Date(y,m-1,d,h);
test('first installation date comes from installation/profile metadata, never imported memo dates, and survives upgrades',async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-install-origin-'));
 try{
  const exe=path.join(directory,'Fomo.exe');
  await fs.mkdir(path.join(directory,'data'));
  await fs.writeFile(path.join(directory,'data','state.json'),JSON.stringify({memos:[{created:'2019-01-01T12:00:00Z'}]}));
  const first=await installationOrigin({directory,executablePath:exe,now:date(2026,12,28),stat:async target=>({birthtimeMs:(target===exe?date(2026,11,10):date(2026,11,12)).getTime()})});
  assert.deepEqual(first,{date:'2026-11-10',source:'app-file-created'});
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(directory,'installation-origin.json'),'utf8')),first);
  const upgraded=await installationOrigin({directory,executablePath:exe,now:date(2026,12,28),stat:async()=>({birthtimeMs:date(2026,12,28).getTime()})});
  assert.deepEqual(upgraded,first);
  assert.equal(Core.installationDayCount(first.date,date(2026,12,28)),49);
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});
test('existing portable/dev profiles use first local profile date and fresh profiles begin on day one',async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'fomo-install-profile-'));
 try{
  const origin=await installationOrigin({directory,now:date(2026,12,28),stat:async()=>({birthtimeMs:date(2026,10,26).getTime()})});
  assert.deepEqual(origin,{date:'2026-10-26',source:'profile-created'});
  assert.equal(Core.installationDayCount(origin.date,date(2026,12,28)),64);
  assert.equal(Core.installationDayCount('2026-12-28',date(2026,12,28)),1);
  assert.equal(Core.installationDayCount('2026-12-29',date(2026,12,28)),0);
  assert.equal(Core.installationDayCount('2026-02-30',date(2026,12,28)),null);
  assert.equal(Core.installationDayCount('2028-02-28',date(2028,3,1)),3);
  assert.equal(Core.installationDayCount(null,date(2026,12,28)),null);
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});

