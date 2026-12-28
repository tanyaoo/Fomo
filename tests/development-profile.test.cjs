'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { developmentProfile, validateDevelopmentDirectory } = require('../desktop/development-profile.cjs');
const { StorageLocation } = require('../desktop/storage-location.cjs');

test('development defaults to its worktree and rejects installed storage, aliases and redirects', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fomo-profile-test-'));
  const appData = path.join(root, 'app-data');
  const project = path.join(root, 'project');
  const installed = path.join(appData, 'Fomo');
  const library = path.join(root, 'installed-library');
  const isolated = path.join(root, 'fixture');
  try {
    for (const directory of [installed, library, isolated]) fs.mkdirSync(directory, { recursive: true });
    const config = directory => JSON.stringify({ version: 1, directory });
    fs.writeFileSync(path.join(installed, 'storage-location.json'), config(library));
    const productionState = path.join(library, 'state.json');
    fs.writeFileSync(productionState, 'installed fixture');
    const alias = path.join(root, 'alias');
    fs.symlinkSync(library, alias, 'junction');

    assert.equal(developmentProfile({ appData, project }), path.join(project, 'work', 'dev-preview-profile'));
    assert.equal(developmentProfile({ appData, project, configuredDirectory: isolated }), isolated);
    for (const configuredDirectory of [installed, library, alias, path.join(alias, 'nested'), path.join(appData, 'Memo Flow')]) {
      assert.throws(() => developmentProfile({ appData, project, configuredDirectory }), /正式版的资料目录/);
    }

    const location = new StorageLocation(isolated, {
      validateDirectory: directory => validateDevelopmentDirectory(appData, directory)
    });
    assert.equal((await location.open()).directory, path.join(isolated, 'data'));
    await location.store.init();
    await assert.rejects(location.moveTo(alias), /正式版的资料目录/);
    fs.writeFileSync(location.config, config(alias));
    await assert.rejects(location.open(), /正式版的资料目录/);
    assert.equal(fs.readFileSync(productionState, 'utf8'), 'installed fixture');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
