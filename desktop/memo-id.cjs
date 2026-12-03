'use strict';
const { randomBytes } = require('node:crypto');

// UTC keeps the same identifier on devices in different time zones.
function createMemoId(created = new Date(), bytes = randomBytes) {
  const date = new Date(created);
  if (!Number.isFinite(date.getTime())) throw Error('笔记创建时间无效');
  const timestamp = date.toISOString().slice(0, 19).replace(/[-:T]/g, '');
  return `${timestamp}-${bytes(8).toString('hex')}`;
}
function memoIdCreated(id) {
  const match=/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})-[a-f0-9]{16}$/.exec(String(id));
  if(!match)return null;
  const iso=`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}.000Z`,date=new Date(iso);
  return Number.isFinite(date.getTime())&&date.toISOString()===iso?iso:null;
}
module.exports = { createMemoId, memoIdCreated };
