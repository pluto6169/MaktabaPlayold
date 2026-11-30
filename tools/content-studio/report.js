#!/usr/bin/env node
/* ============================================================
   report.js — تقرير المحتوى وطوابير المراجعة
   التشغيل: node tools/content-studio/report.js [--json]
   ============================================================ */
'use strict';

const { parseArgs, table } = require('./lib/cli');
const studio = require('./lib/studio');
const recordsLib = require('./lib/records');
const V = require('./lib/validate');
const sourcesAudit = require('./lib/sources-audit');

const PUBLIC_STATUS = ['approved', 'demo-approved'];

function sourceProblems(sources) {
  return Object.keys(sources || {}).map(id => ({ id, missing: sourcesAudit.gaps(sources[id]) }))
    .filter(row => row.missing.length);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const ws = studio.loadWorkspace();
  if (!Object.keys(ws.records).length) {
    console.error('مساحة العمل فارغة. شغّل init.js أولًا.');
    process.exitCode = 1;
    return;
  }
  const gates = V.gateReport(ws);
  const all = gates.rows.map(row => Object.assign({ record: ws.records[row.id] }, row));

  const byType = {};
  const byStatus = {};
  const byRights = {};
  const byDomain = {};
  all.forEach(row => {
    const r = row.record;
    byType[r.recordType] = (byType[r.recordType] || 0) + 1;
    byStatus[r.contentStatus] = (byStatus[r.contentStatus] || 0) + 1;
    byRights[r.rightsStatus] = (byRights[r.rightsStatus] || 0) + 1;
    byDomain[r.domain || 'غير محدد'] = (byDomain[r.domain || 'غير محدد'] || 0) + 1;
  });

  const queues = {
    incomplete: all.filter(row => recordsLib.missingFields(row.record).length),
    structural: all.filter(row => row.blockers.some(b => ['RELATION_ENDPOINT', 'EVIDENCE_INVALID', 'TYPE_INVALID', 'STATUS_INVALID', 'RIGHTS_INVALID', 'USAGE_INVALID', 'DEFINITION_TYPE', 'UNKNOWN_SOURCE', 'UNKNOWN_CONCEPT', 'UNKNOWN_SKILL', 'APPROVAL_UNAUDITED'].indexOf(b.code) > -1)),
    academicPending: all.filter(row => PUBLIC_STATUS.indexOf(row.record.contentStatus) < 0 && row.record.contentStatus !== 'rejected' && row.record.contentStatus !== 'retired'),
    rightsPending: all.filter(row => ['unknown', 'restricted', 'permission_required'].indexOf(row.record.rightsStatus) > -1 || row.record.usagePolicy !== 'public_runtime'),
    approvedNotEligible: all.filter(row => row.record.contentStatus === 'approved' && row.blockers.length),
    ready: all.filter(row => row.blockers.length === 0),
    rejected: all.filter(row => row.record.contentStatus === 'rejected' || row.record.contentStatus === 'retired')
  };

  if (args.flags.json) {
    console.log(JSON.stringify({
      counts: { byType, byStatus, byRights, byDomain },
      queues: Object.keys(queues).reduce((acc, key) => {
        acc[key] = queues[key].map(row => ({ id: row.id, reasons: row.blockers.map(b => b.code) }));
        return acc;
      }, {}),
      sourceProblems: sourceProblems(ws.sources)
    }, null, 2));
    return;
  }

  console.log('MaktabaPlay — Content Studio Report');
  console.log('  السجلات: ' + all.length + ' · مؤهلة للتصدير: ' + queues.ready.length);
  console.log('\n1) حسب النوع');
  table(Object.keys(byType).sort().map(t => [t, byType[t]]), ['النوع', 'العدد']);
  console.log('\n2) حسب الحالة الأكاديمية');
  table(Object.keys(byStatus).sort().map(t => [t, byStatus[t]]), ['الحالة', 'العدد']);
  console.log('\n3) حسب حالة الحقوق');
  table(Object.keys(byRights).sort().map(t => [t, byRights[t]]), ['الحقوق', 'العدد']);
  console.log('\n4) حسب المجال');
  table(Object.keys(byDomain).sort((a, b) => byDomain[b] - byDomain[a]).map(t => [t, byDomain[t]]), ['المجال', 'العدد']);

  console.log('\n5) طوابير العمل');
  table([
    ['ناقصة الحقول', queues.incomplete.length],
    ['فشل بنيوي', queues.structural.length],
    ['بانتظار المراجعة الأكاديمية', queues.academicPending.length],
    ['بانتظار مراجعة الحقوق', queues.rightsPending.length],
    ['معتمدة لكن غير مؤهلة', queues.approvedNotEligible.length],
    ['جاهزة للتصدير', queues.ready.length],
    ['مرفوضة/متقاعدة', queues.rejected.length]
  ], ['الطابور', 'العدد']);

  console.log('\n6) لماذا هي محجوبة؟ (أمثلة)');
  queues.academicPending.concat(queues.approvedNotEligible).slice(0, 8).forEach(row => {
    console.log('  • ' + row.id + ' [' + row.record.contentStatus + '/' + row.record.rightsStatus + ']');
    row.blockers.slice(0, 4).forEach(b => console.log('      - ' + b.code + ': ' + b.message));
  });

  const sp = sourceProblems(ws.sources);
  console.log('\n7) سجل المصادر: ' + Object.keys(ws.sources).length + ' مصدرًا · ناقص: ' + sp.length);
  sp.slice(0, 10).forEach(row => console.log('  ⚠ ' + row.id + ': ' + row.missing.join(', ')));
}

main();
