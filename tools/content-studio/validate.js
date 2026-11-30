#!/usr/bin/env node
/* ============================================================
   validate.js — فحص بنية مساحة العمل + بوابات الأهلية
   التشغيل: node tools/content-studio/validate.js [--json]
   ============================================================ */
'use strict';

const { parseArgs } = require('./lib/cli');
const studio = require('./lib/studio');
const V = require('./lib/validate');

function main() {
  const args = parseArgs(process.argv.slice(2));
  const ws = studio.loadWorkspace();
  if (!Object.keys(ws.records).length) {
    console.error('✗ مساحة العمل فارغة. شغّل: node tools/content-studio/init.js');
    process.exitCode = 1;
    return;
  }

  const report = V.run(ws);
  const gates = V.gateReport(ws);
  const blocked = gates.rows.filter(row => row.blockers.length);

  if (args.flags.json) {
    console.log(JSON.stringify({
      ok: report.ok && blocked.length === 0,
      structural: { ok: report.ok, errors: report.errors, warnings: report.warnings, stats: report.stats },
      records: gates.rows.length,
      blocked: blocked.map(row => ({ id: row.id, blockers: row.blockers }))
    }, null, 2));
  } else {
    console.log('Content Studio — فحص');
    console.log('  السجلات: ' + gates.rows.length + ' · أخطاء بنيوية: ' + report.errors.length + ' · محجوبة: ' + blocked.length);
    if (report.errors.length) {
      console.log('\nأخطاء بنيوية:');
      report.errors.slice(0, 30).forEach(e => console.log('  ✗ ' + e));
    }
    const byCode = {};
    blocked.forEach(row => row.blockers.forEach(b => {
      byCode[b.code] = byCode[b.code] || { count: 0, sample: b.message };
      byCode[b.code].count++;
    }));
    if (Object.keys(byCode).length) {
      console.log('\nأسباب الحجب:');
      Object.keys(byCode).sort().forEach(code => {
        console.log('  - ' + code + ' ×' + byCode[code].count + ': ' + byCode[code].sample);
      });
    }
    if (report.warnings.length) {
      console.log('\nتحذيرات (' + report.warnings.length + '):');
      report.warnings.slice(0, 10).forEach(w => console.log('  ⚠ ' + w));
    }
  }

  if (!report.ok) process.exitCode = 1;
}

main();
