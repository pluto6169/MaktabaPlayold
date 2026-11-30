#!/usr/bin/env node
/* ============================================================
   new.js — إنشاء سجل معرفي جديد (مسودة)
   التشغيل:
     node tools/content-studio/new.js --type fact --file rec.json \
       --actor "اسم" --role author
   المعرّف إلزامي وصريح: لا يُشتق من العنوان ولا من رقم تصنيف.
   ============================================================ */
'use strict';

const { parseArgs, readJson, actorFrom, die } = require('./lib/cli');
const studio = require('./lib/studio');
const records = require('./lib/records');
const { context, blockersFor } = require('./lib/gates');

function main() {
  const args = parseArgs(process.argv.slice(2));
  const type = String(args.flags.type || '').trim();
  if (!type) die('مطلوب --type <' + Object.keys(records.TYPE_SPEC).join('|') + '>');
  if (!records.TYPE_SPEC[type]) die('نوع غير مدعوم: ' + type);
  if (!args.flags.file) die('مطلوب --file <record.json>');
  if (type === 'source') die('المصادر تُدار عبر sources.js (سجل المصادر) لا كسجل معرفة');

  const { actor } = actorFrom(args.flags, 'author');
  const input = readJson(String(args.flags.file));
  const id = String(input.id || args.flags.id || '').trim();
  if (!id) die('المعرّف الثابت إلزامي: ضع "id" في الملف أو --id');

  const ws = studio.loadWorkspace();
  if (ws.records[id]) die('المعرّف مستخدم بالفعل: ' + id);

  const record = records.createRecord(type, Object.assign({}, input, { id }), actor);
  ws.records[id] = record;
  studio.saveWorkspace(ws);
  studio.audit({
    action: 'create',
    recordId: id,
    recordType: type,
    actor,
    role: 'author',
    recordVersion: record.version,
    recordHash: studio.recordHash(record),
    from: null,
    to: { contentStatus: record.contentStatus, rightsStatus: record.rightsStatus, usagePolicy: record.usagePolicy }
  });

  const missing = records.missingFields(record);
  if (missing.length) console.log('⚠ حقول إلزامية ناقصة: ' + missing.join(', '));

  const ctx = context(ws, studio.loadConfig(), {
    decisionsOf: studio.latestDecisions,
    hashOf: studio.recordHash
  });
  const blocked = blockersFor(record, ctx);
  console.log('✓ أُنشئ السجل ' + id + ' (v' + record.version + ')');
  if (blocked.length) {
    console.log('  غير مؤهل للنشر بعد:');
    blocked.forEach(b => console.log('    - ' + b.code + ': ' + b.message));
  }
}

main();
