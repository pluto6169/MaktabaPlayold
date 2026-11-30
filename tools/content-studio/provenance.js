#!/usr/bin/env node
/* ============================================================
   provenance.js — تقرير الإسناد والحقوق قبل التصدير
   التشغيل:
     node tools/content-studio/provenance.js [--json]
     node tools/content-studio/provenance.js --package knowledge
   ============================================================ */
'use strict';

const { parseArgs, table } = require('./lib/cli');
const studio = require('./lib/studio');
const recordsLib = require('./lib/records');
const exporter = require('./lib/exporter');

const CLAIM_TYPES = ['fact', 'definition', 'rule', 'example'];

function main() {
  const args = parseArgs(process.argv.slice(2));
  const ws = studio.loadWorkspace();
  const list = Object.keys(ws.records || {}).map(id => ws.records[id]);
  if (!list.length) {
    console.error('مساحة العمل فارغة. شغّل init.js أولًا.');
    process.exitCode = 1;
    return;
  }

  const missingEvidence = [];
  const unknownSource = [];
  const noLocator = [];
  const unknownRights = [];

  list.forEach(record => {
    const refs = record.evidenceRefs || [];
    if (CLAIM_TYPES.indexOf(record.recordType) > -1 && !refs.length) missingEvidence.push(record.id);
    refs.forEach(ref => {
      if (!ref || !ws.sources[ref.sourceId]) unknownSource.push(record.id);
      if (ref && !ref.locator && ref.locatorKnown !== false) noLocator.push(record.id + ' → ' + ref.sourceId);
    });
    if (['unknown', 'restricted', 'permission_required'].indexOf(record.rightsStatus) > -1) unknownRights.push(record.id);
  });

  const result = {
    records: list.length,
    missingEvidence,
    unknownSource: Array.from(new Set(unknownSource)),
    locatorNotDeclared: Array.from(new Set(noLocator)),
    unresolvedRights: unknownRights
  };

  if (args.flags.package) {
    const plan = exporter.plan(ws, String(args.flags.package));
    result.export = {
      package: plan.package,
      ok: plan.ok,
      included: plan.included.map(r => r.id),
      excluded: plan.excluded.map(row => ({
        id: row.id,
        reasons: row.reasons.map(b => b.code + ': ' + b.message)
      })),
      errors: plan.errors,
      sources: Object.keys(plan.sources || {})
    };
  }

  if (args.flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('Content Studio — الإسناد والحقوق');
    console.log('  السجلات: ' + list.length);
    console.log('  بلا مرجع دليل (حقيقة/تعريف/قاعدة/مثال): ' + missingEvidence.length);
    console.log('  مراجع مصدر غير معروفة: ' + result.unknownSource.length);
    console.log('  موضع دليل غير معلن: ' + result.locatorNotDeclared.length);
    console.log('  حقوق غير محسومة: ' + unknownRights.length);
    if (result.locatorNotDeclared.length) {
      console.log('\nأمثلة موضع غير معلن (يلزم locator أو locatorKnown:false صراحةً):');
      result.locatorNotDeclared.slice(0, 8).forEach(row => console.log('  - ' + row));
    }
    if (result.export) {
      console.log('\nتقرير ما قبل التصدير — حزمة ' + result.export.package + (result.export.ok ? ' (جاهزة)' : ' (فيها أخطاء)'));
      console.log('  مشمول: ' + result.export.included.length + ' · مستبعد: ' + result.export.excluded.length);
      const byReason = {};
      result.export.excluded.forEach(row => {
        const key = row.reasons[0] ? row.reasons[0].split(':')[0] : 'UNKNOWN';
        byReason[key] = (byReason[key] || 0) + 1;
      });
      table(Object.keys(byReason).sort().map(k => [k, byReason[k]]), ['سبب الاستبعاد', 'العدد']);
      result.export.excluded.slice(0, 10).forEach(row => {
        console.log('  ✗ ' + row.id + ': ' + row.reasons[0]);
      });
      if (result.export.errors.length) result.export.errors.forEach(e => console.log('  ! ' + e));
    }
  }

  if (args.flags.package && !result.export.ok) process.exitCode = 1;
}

main();
