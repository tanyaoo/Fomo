'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMemoId, memoIdCreated } = require('../desktop/memo-id.cjs');
const { parseNoteLink } = require('../desktop/protocol-links.cjs');
const Core = require('../dist/core.js');

test('memo IDs contain UTC creation time and random bytes', () => {
  assert.equal(createMemoId('2026-12-02T06:30:52Z', () => Buffer.alloc(8, 0xab)), '20261202063052-abababababababab');
  assert.throws(() => createMemoId('invalid'), /创建时间无效/);
  assert.notEqual(createMemoId('2026-12-02T06:30:52Z'), createMemoId('2026-12-02T06:30:52Z'));
});

test('new IDs work in all supported native note link schemes', () => {
  const id='20261202063052-abababababababab';
  for(const scheme of ['fomo','writeboom','memo-flow']) {
    const link=`${scheme}://note/${id}`;
    assert.equal(parseNoteLink(link).id,id);
    assert.equal(Core.memoIdFromToken(link),id);
  }
});

test('equivalent creation times generate the same timestamp component', () => {
  const fixed=()=>Buffer.alloc(8,1);
  assert.equal(createMemoId('2026-12-02T14:30:52+08:00',fixed),createMemoId('2026-12-02T06:30:52Z',fixed));
});
test('extracting creation time rejects invalid dates and legacy IDs', () => {
  assert.equal(memoIdCreated('20261202063052-abababababababab'),'2026-12-02T06:30:52.000Z');
  assert.equal(memoIdCreated('20261302063052-abababababababab'),null);
  assert.equal(memoIdCreated('12345678-1234-1234-1234-123456789abc'),null);
});

test('new IDs pass normal note and reference validation', () => {
  const created='2026-12-02T06:30:52.000Z',a=createMemoId(created),b=createMemoId(created);
  const state=Core.validate({memos:[{id:a,created,content:'a'},{id:b,created,content:'b',references:[a]}]});
  assert.equal(state.memos[0].id,a);assert.deepEqual(state.memos[1].references,[a]);
});

test('historical imported creation time remains visible in the identifier', () => {
  const created='2020-01-02T03:04:05.000Z';
  assert.match(createMemoId(created),/^20200102030405-[a-f0-9]{16}$/);
});
