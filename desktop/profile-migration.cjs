'use strict';
const fs = require('node:fs');
const path = require('node:path');

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

// A pre-existing library or configured directory is authoritative. It must not
// be merged with legacy content or replaced based on timestamps.
function present(file, io) {
  try { io.lstatSync(file); return true; }
  catch (error) { if(error.code==='ENOENT'||error.code==='ENOTDIR')return false;throw error; }
}
function hasLibrary(directory, io) {
  return present(path.join(directory, 'data', 'state.json'),io) || present(path.join(directory, 'storage-location.json'),io);
}

function fingerprint(file, io) {
  const hash = require('node:crypto').createHash('sha256'), chunk = Buffer.allocUnsafe(64 * 1024);
  const fd = io.openSync(file, 'r');
  try { let bytes; while ((bytes = io.readSync(fd, chunk, 0, chunk.length, null)) > 0) hash.update(chunk.subarray(0, bytes)); }
  finally { io.closeSync(fd); }
  return hash.digest('hex');
}

function copyVerified(source, destination, io, verified) {
  const stat = io.lstatSync(source);
  if (stat.isSymbolicLink()) throw Error('Unsupported linked migration entry');
  if (stat.isDirectory()) {
    io.mkdirSync(destination);
    const children=io.readdirSync(source).sort();
    for (const name of children) copyVerified(path.join(source,name),path.join(destination,name),io,verified);
    if (JSON.stringify(io.readdirSync(source).sort())!==JSON.stringify(children)) throw Error('Source directory changed during migration');
    verified.push({source,children});
  } else if (stat.isFile()) {
    const before=fingerprint(source,io);
    io.copyFileSync(source,destination,fs.constants.COPYFILE_EXCL);
    const copied=io.openSync(destination,'r+');
    try{io.fsyncSync(copied);}finally{io.closeSync(copied);}
    if (fingerprint(destination,io)!==before || fingerprint(source,io)!==before) throw Error('Source changed or copy verification failed');
    verified.push({source,hash:before});
  } else throw Error('Unsupported migration entry');
}

function migrateLegacyProfile({ appData, target, legacyName = 'Memo Flow', legacyNames = null, io = fs }) {
  target=path.resolve(target);
  const names=legacyNames || [legacyName], candidates=names.map(name=>path.resolve(appData,name)).filter(directory=>directory!==target);
  let legacy,staging;
  try {
    if (hasLibrary(target,io)) return {directory:target,migrated:false};
    legacy=candidates.find(directory=>hasLibrary(directory,io));
    if (!legacy) return {directory:target,migrated:false};
    // Never merge into a nonempty, incomplete destination from an older build.
    // Its contents remain available for explicit recovery, and the old library
    // remains in use. A truly empty directory can safely be removed at publish.
    if (present(target,io)) {
      const stat=io.lstatSync(target);
      if (!stat.isDirectory() || stat.isSymbolicLink() || io.readdirSync(target).length) throw Error('Existing destination requires recovery; original profile retained');
    }
    staging=io.mkdtempSync(path.join(path.dirname(target),'.fomo-profile-migration-'));
    const verified=[];
    const entries=['data','backups','Local Storage','Session Storage','storage-location.json','window.json','ai-settings.json','preferences.json','backup-history.json','compose-window.json','Local State'];
    const selected=entries.filter(name=>present(path.join(legacy,name),io));
    for (const name of selected) copyVerified(path.join(legacy,name),path.join(staging,name),io,verified);
    if (!hasLibrary(staging,io)) throw Error('Staged profile has no library');
    for (const item of verified) {
      if (item.children) { if(JSON.stringify(io.readdirSync(item.source).sort())!==JSON.stringify(item.children)) throw Error('Source directory changed before publish'); }
      else if (fingerprint(item.source,io)!==item.hash) throw Error('Source file changed before publish');
    }
    if (entries.filter(name=>present(path.join(legacy,name),io)).join('|')!==selected.join('|')) throw Error('Source profile changed before publish');
    if (hasLibrary(target,io)) return {directory:target,migrated:false};
    if (present(target,io)) io.rmdirSync(target); // only an empty directory; never remove a populated target
    // Same-parent directory rename publishes every verified entry at once. On a
    // competing startup the winner's complete target is used, never overwritten.
    io.renameSync(staging,target);staging=null;
    return {directory:target,migrated:true};
  } catch(error) {
    try{if (hasLibrary(target,io)) return {directory:target,migrated:false};}catch{}
    return {directory:legacy||target,migrated:false,error};
  } finally {
    if(staging)try{io.rmSync(staging,{recursive:true,force:true});}catch{} // only this call's unique staging directory
  }
}

// Chromium binds safeStorage ciphertext to the per-profile os_crypt key in
// Local State. Older Fomo builds copied ai-settings.json without this file, so
// an otherwise valid API Key became unreadable in the renamed profile. Adopt
// the legacy os_crypt section only when the saved ciphertext is demonstrably
// the same key that was copied from the legacy profile.
function adoptLegacyCryptKey({ appData, target, legacyName = 'Memo Flow', legacyNames = null }) {
  const names = legacyNames || [legacyName];
  const candidates = names.map(name => path.join(appData, name)).filter(directory => directory !== target);
  const targetSettings = readJson(path.join(target, 'ai-settings.json'));
  const targetState = readJson(path.join(target, 'Local State'));
  if (!targetSettings?.encryptedKey || !targetState?.os_crypt?.encrypted_key) return { migrated: false, reason: 'target-not-eligible' };
  for (const legacy of candidates) {
    const legacySettings = readJson(path.join(legacy, 'ai-settings.json'));
    const legacyState = readJson(path.join(legacy, 'Local State'));
    if (legacySettings?.encryptedKey !== targetSettings.encryptedKey || !legacyState?.os_crypt?.encrypted_key) continue;
    if (legacyState.os_crypt.encrypted_key === targetState.os_crypt.encrypted_key) return { migrated: false, reason: 'already-adopted' };
    try {
      const localStateFile = path.join(target, 'Local State');
      const backup = path.join(target, 'Local State.before-crypt-migration');
      if (!fs.existsSync(backup)) fs.copyFileSync(localStateFile, backup, fs.constants.COPYFILE_EXCL);
      const preserved=readJson(backup);
      if (preserved?.os_crypt?.encrypted_key!==targetState.os_crypt.encrypted_key) throw Error('Existing credential recovery backup does not match the current profile');
      const temp=localStateFile+'.migration-'+require('node:crypto').randomUUID();
      let fd;
      try {
        fd=fs.openSync(temp,'wx');
        fs.writeFileSync(fd,JSON.stringify({ ...targetState, os_crypt: legacyState.os_crypt }));
        fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
        fs.renameSync(temp,localStateFile);
      } finally {
        if(fd!==undefined)try{fs.closeSync(fd);}catch{}
        try{fs.unlinkSync(temp);}catch{}
      }
      return { migrated: true, backup };
    } catch (error) {
      return { migrated: false, reason: 'write-failed', error };
    }
  }
  return { migrated: false, reason: 'no-matching-legacy-key' };
}

module.exports = { migrateLegacyProfile, adoptLegacyCryptKey };
