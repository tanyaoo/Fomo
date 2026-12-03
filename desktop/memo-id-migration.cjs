'use strict';
const Core = require('../dist/core.js');
const { createMemoId } = require('./memo-id.cjs');

// Pure planning: callers must back up and coordinate external replicas before writing.
function planMemoIdMigration(input, createId = created => createMemoId(created)) {
  const original = Core.validate(input);
  // Reserve every existing alias too: a newly generated ID must never steal an
  // old link or an imported source identifier from a different record.
  const used = new Set(original.memos.flatMap(memo => [memo.id, memo.sourceSlug, ...(memo.legacyIds || [])]).filter(Boolean));
  const owners = new Map();
  for (const memo of original.memos) for (const key of new Set([memo.id, memo.sourceSlug, ...(memo.legacyIds || [])].filter(Boolean))) {
    if (owners.has(key) && owners.get(key) !== memo.id) throw Error('旧笔记标识存在冲突，迁移已停止：' + key);
    owners.set(key, memo.id);
  }
  // Legacy source annotations are migrated by Core.upgrade; refuse to plan
  // against an older intermediate shape where child identities do not yet exist.
  if (original.memos.some(memo => memo.annotations?.length && !memo.annotationsMigrated)) {
    throw Error('旧批注尚未升级，请先完成数据升级后再迁移 ID');
  }
  const mapping = Object.create(null);
  for (const memo of original.memos) {
    if (/^\d{14}-[a-f0-9]{16}$/.test(memo.id)) continue;
    let next;
    for (let attempt = 0; attempt < 100; attempt++) {
      next = createId(memo.created,memo,attempt);
      if (/^\d{14}-[a-f0-9]{16}$/.test(next) && !used.has(next)) break;
      next = null;
    }
    if (!next) throw Error('无法生成唯一笔记 ID');
    used.add(next); mapping[memo.id] = next;
  }
  // Existing aliases may also occur in references. Resolve them to the final
  // ID, but never reinterpret external source slugs as local identities.
  const aliases = Object.create(null);
  for (const memo of original.memos) for (const oldId of memo.legacyIds || []) aliases[oldId] = mapping[memo.id] || memo.id;
  const id = value => mapping[value] || aliases[value] || value;
  const links = text => String(text).replace(/https?:\/\/[^\s<>"']+|((?:fomo|writeboom|memo-flow):\/\/note\/)([a-zA-Z0-9-]+)/g, (match, prefix, old) => prefix ? prefix + id(old) : match);
  const htmlLinks = text => links(text).replace(/(<a\b[^>]*\bdata-memo-id\s*=\s*["'])([a-zA-Z0-9-]+)(["'])/gi, (match, prefix, old, suffix) => prefix + id(old) + suffix);
  const rewrite = row => {
    const next = { ...row, content: links(row.content), html: htmlLinks(row.html) };
    if (row.references) next.references = row.references.map(id);
    for (const key of ['relatedTo', 'annotationOf']) if (row[key]) next[key] = id(row[key]);
    return next;
  };
  const state = { ...original, memos: original.memos.map(memo => {
    const next = rewrite(memo); next.id = id(memo.id);
    if (next.id !== memo.id) next.legacyIds = [...new Set([...(memo.legacyIds || []), memo.id])];
    if (memo.history) next.history = memo.history.map(rewrite);
    if (memo.annotations) next.annotations = memo.annotations.map(annotation => ({ ...annotation, content: links(annotation.content) }));
    return next;
  }), reviewed: Object.fromEntries(Object.entries(original.reviewed).map(([day, ids]) => [day, ids.map(id)])) };
  return { state: Core.validate(state), mapping };
}
module.exports = { planMemoIdMigration };
