'use strict';
const fs = require('node:fs');
const path = require('node:path');

const installedProfiles = ['Fomo', 'WriteBoom', 'Memo Flow'];

function canonicalPath(directory) {
  const absolute = path.resolve(directory);
  try {
    return fs.realpathSync.native(absolute);
  } catch (error) {
    const parent = path.dirname(absolute);
    if (error.code !== 'ENOENT' || parent === absolute) throw error;
    return path.join(canonicalPath(parent), path.basename(absolute));
  }
}

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return !relative || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}

function validateDevelopmentDirectory(appData, directory) {
  const target = canonicalPath(directory);
  function rejectOverlap(protectedDirectory) {
    const protectedPath = canonicalPath(protectedDirectory);
    if (contains(protectedPath, target) || contains(target, protectedPath)) {
      throw Error('开发版和测试不能使用正式版的资料目录。请选择独立的测试目录。');
    }
  }
  for (const name of installedProfiles) {
    const profile = path.join(appData, name);
    rejectOverlap(profile);
    let config;
    try {
      config = JSON.parse(fs.readFileSync(path.join(profile, 'storage-location.json'), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw Error('无法核对正式版存储位置。请检查 ' + name + ' 的存储配置。', { cause: error });
    }
    if (config?.version !== 1 || typeof config.directory !== 'string' || !path.isAbsolute(config.directory)) {
      throw Error('正式版存储位置配置无效，无法确认开发目录已隔离。');
    }
    rejectOverlap(config.directory);
  }
}

function developmentProfile({ appData, project, configuredDirectory }) {
  const directory = configuredDirectory || path.join(project, 'work', 'dev-preview-profile');
  validateDevelopmentDirectory(appData, directory);
  return path.resolve(directory);
}

// Packaged applications never accept a test-only multi-instance override.
function allowMultipleInstances(isPackaged, env=process.env){return isPackaged===false&&env.MEMOFLOW_ALLOW_MULTI_INSTANCE==='1';}
module.exports = { developmentProfile, validateDevelopmentDirectory, allowMultipleInstances };
