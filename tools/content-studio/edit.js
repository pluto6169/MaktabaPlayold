#!/usr/bin/env node
/* ============================================================
   edit.js — تعديل سجل (ينشئ نسخة جديدة)
   التشغيل:
     node tools/content-studio/edit.js <id> --file patch.json \
       --actor "اسم" --role author
   تعديل سجل معتمد يجعله مسودة جديدة ويُبطل الاعتماد السابق.
   ============================================================ */
'use strict';

const { parseArgs, readJson, actorFrom, die } = require('./lib/cli');
const studio = require('./lib/studio');
const records = require('./lib/records');

function main() {
  const args = parseArgs(process.argv.slice(2));
  const id = String(args._[0] || args.flags.id || '').trim();
  if (!id) die('مطلوب معرّف السجل');
  if (!args.flags.file) die('مطلوب --file <patch.json>');
  const { actor } = actorFrom(args.flags, 'author');

  const ws = studio.loadWorkspace();
  const current = ws.records[id];
  if (!current) die('سجل غير موجود: ' + id);

  const patch = readJson(String(args.flags.file));
  const before = {
    contentStatus: current.contentStatus,
    rightsStatus: current.rightsStatus,
    usagePolicy: current.usagePolicy,
    version: current.version,
    hash: studio.recordHash(current)
  };

  studio.archiveVersion(current);
  const next = records.versionAfterEdit(records.applyPatch(current, patch, actor));
  ws.records[id] = next;
  studio.saveWorkspace(ws);

  studio.audit({
    action: 'edit',
    recordId: id,
    recordType: next.recordType,
    actor,
    role: 'author',
    recordVersion: next.version,
    recordHash: studio.recordHash(next),
    previousHash: before.hash,
    from: before,
    to: {
      contentStatus: next.contentStatus,
      rightsStatus: next.rightsStatus,
      usagePolicy: next.usagePolicy,
      version: next.version
    },
    note: String(args.flags.note || '')
  });

  console.log('✓ حُدّث ' + id + ' إلى v' + next.version + ' (السجل السابق محفوظ في data/studio/versions)');
  if (before.contentStatus === 'approved') {
    console.log('  ⚠ كان معتمدًا: أصبح الآن «' + next.contentStatus + '» ويلزم اعتماد جديد قبل النشر.');
  }
  const missing = records.missingFields(next);
  if (missing.length) console.log('  ⚠ حقول إلزامية ناقصة: ' + missing.join(', '));
}

main();
