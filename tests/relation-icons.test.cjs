'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('outgoing and incoming memo references use opposite arrow directions', () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../dist/icons.js'), 'utf8'), context);
  assert.match(context.window.memoIcons.linkedMemo, /data-ui-icon="linkedMemo".*d="m11\.5 11\.5-5-5/);
  assert.match(context.window.memoIcons.backlinkedMemo, /data-ui-icon="backlinkedMemo".*d="m6\.5 6\.5 5 5/);
});
