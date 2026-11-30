#!/usr/bin/env node
/* ============================================================
   duplicates.js — كشف التكرار والتعارض (بلا دمج تلقائي)
   التشغيل: node tools/content-studio/duplicates.js [--json] [--strict]
   ============================================================ */
'use strict';

const { parseArgs, table } = require('./lib/cli');
const studio = require('./lib/studio');
const similarity = require('./lib/similarity');

function main() {
  const args = parseArgs(process.argv.slice(2));
  const ws = studio.loadWorkspace();
  const list = Object.keys(ws.records).map(id => ws.records[id]);
  if (!list.length) {
    console.error('مساحة العمل فارغة. شغّل init.js أولًا.');
    process.exitCode = 1;
    return;
  }

  const pairs = similarity.detect(list, ws.sources);

  if (args.flags.json) {
    console.log(JSON.stringify({ checked: list.length, threshold: similarity.NEAR_THRESHOLD, pairs }, null, 2));
  } else {
    console.log('Content Studio — كشف التكرار');
    console.log('  السجلات: ' + list.length + ' · الحالات: ' + pairs.length + ' · عتبة التشابه: ' + similarity.NEAR_THRESHOLD);
    if (!pairs.length) console.log('  لا تكرار/تعارض مكتشف.');
    table(pairs.slice(0, 40).map(p => [
      p.kind,
      p.a,
      p.b,
      p.similarity === undefined ? '' : p.similarity,
      String(p.reason || '')
    ]), ['النوع', 'أ', 'ب', 'تشابه', 'السبب']);
    if (pairs.length > 40) console.log('  ... و' + (pairs.length - 40) + ' حالة أخرى (استخدم --json)');
    console.log('\nلا يُدمج أي سجل تلقائيًا: القرار للمراجع البشري.');
  }

  if (args.flags.strict && pairs.length) process.exitCode = 2;
}

main();
