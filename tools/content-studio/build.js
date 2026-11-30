#!/usr/bin/env node
/* ============================================================
   build.js — بناء حزم تشغيل مُصدَّرة من المحتوى المؤهل فقط
   التشغيل:
     node tools/content-studio/build.js --dry-run
     node tools/content-studio/build.js --package knowledge --output data/studio/exports/knowledge
     node tools/content-studio/build.js --package knowledge --output data/knowledge --publish
   لا يصدّر قاعدة الاستوديو نفسها، ولا محتوى private_review/local_only/blocked،
   ولا سجلًا فاشلًا في أي من البوابتين.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { parseArgs, nowIso, writeJsonAtomic, writeTextAtomic, die, table } = require('./lib/cli');
const studio = require('./lib/studio');
const recordsLib = require('./lib/records');
const exporter = require('./lib/exporter');
const { policy } = require('./lib/gates');

function buildTimestamp(ws, plan, flags) {
  if (flags.timestamp) {
    const value = String(flags.timestamp);
    const iso = /^\d+$/.test(value) ? new Date(Number(value) * 1000).toISOString() : value;
    if (isNaN(Date.parse(iso))) die('--timestamp غير صالح: ' + value);
    return new Date(iso).toISOString();
  }
  if (process.env.SOURCE_DATE_EPOCH) {
    return new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString();
  }
  const stamps = [ws.updatedAt]
    .concat(plan.included.map(r => r.updatedAt || r.createdAt))
    .filter(Boolean)
    .map(s => Date.parse(s))
    .filter(n => !isNaN(n));
  return new Date(stamps.length ? Math.max.apply(null, stamps) : Date.UTC(2026, 0, 1)).toISOString();
}

function loadExistingManifest() {
  const file = path.join(studio.paths().knowledgeDir, 'manifest.json');
  if (!fs.existsSync(file)) {
    return {
      schemaVersion: 1,
      policies: {
        contentStatus: policy().CONTENT_STATUS,
        rightsStatus: policy().RIGHTS_STATUS,
        usagePolicy: policy().USAGE_POLICY,
        relationStatus: policy().RELATION_STATUS
      },
      eligibility: {
        publicRuntime: {
          contentStatusAnyOf: policy().PUBLIC_STATUS,
          usagePolicy: 'public_runtime',
          rightsStatusNoneOf: policy().BLOCKED_RIGHTS
        }
      },
      privateArchive: { path: 'data/private-classification/', deployed: false }
    };
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function countBy(list, keyFn) {
  const out = {};
  list.forEach(item => {
    const key = keyFn(item) || 'unknown';
    out[key] = (out[key] || 0) + 1;
  });
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const name = String(args.flags.package || 'knowledge');
  const dryRun = !!args.flags['dry-run'];
  const ws = studio.loadWorkspace();
  if (!Object.keys(ws.records).length) die('مساحة العمل فارغة. شغّل: node tools/content-studio/init.js');

  const plan = exporter.plan(ws, name);
  if (!plan.ok) {
    console.error('✗ لا يمكن البناء: أخطاء في الخطة');
    plan.errors.forEach(e => console.error('  - ' + e));
    process.exitCode = 1;
    return;
  }

  const builtAt = buildTimestamp(ws, plan, args.flags);
  const existingManifest = loadExistingManifest();
  const files = [];
  const payloads = new Map();

  if (plan.selection.kind === 'fixtures') {
    const dir = studio.paths().fixturesDir;
    (plan.files || []).forEach(file => {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      payloads.set(file, text);
      files.push({ name: file, bytes: Buffer.byteLength(text), kind: 'fixtures-copy' });
    });
  } else if (plan.selection.kind === 'concepts') {
    const existing = studio.readConcepts();
    const concepts = plan.included
      .slice()
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .map(record => ({
        id: record.id,
        ar: (record.content && record.content.text) || record.id,
        en: ((record.content && record.content.aliases) || [])[0] || '',
        field: record.field || record.domain || '',
        level: Number(record.level) || 1,
        ...(record.sourceId ? { sourceId: record.sourceId } : {})
      }));
    const doc = {
      version: 1,
      updatedAt: builtAt.slice(0, 10),
      fields: existing.fields || {},
      concepts
    };
    payloads.set('concepts.json', JSON.stringify(doc, null, 2) + '\n');
    files.push({ name: 'concepts.json', bytes: Buffer.byteLength(payloads.get('concepts.json')), records: concepts.length });
  } else {
    Object.keys(plan.packages).sort().forEach(pkg => {
      const records = plan.packages[pkg].map(exporter.runtimeRecord);
      const doc = { records };
      const text = JSON.stringify(doc, null, 2) + '\n';
      payloads.set(pkg + '.json', text);
      files.push({ name: pkg + '.json', bytes: Buffer.byteLength(text), records: records.length });
    });

    const sourcesDoc = {
      version: 1,
      updatedAt: builtAt.slice(0, 10),
      sources: plan.sources
    };
    const sourcesText = JSON.stringify(sourcesDoc, null, 2) + '\n';
    payloads.set('sources.json', sourcesText);
    files.push({ name: 'sources.json', bytes: Buffer.byteLength(sourcesText), records: Object.keys(plan.sources).length });

    const packages = {};
    Object.keys(plan.packages).sort().forEach(pkg => {
      packages[pkg] = { file: pkg + '.json', records: plan.packages[pkg].length };
    });

    const manifest = Object.assign({}, existingManifest, {
      schemaVersion: existingManifest.schemaVersion || 1,
      updatedAt: builtAt.slice(0, 10),
      packages,
      build: {
        version: '2.0.0',
        package: name,
        builtAt,
        generatedBy: 'tools/content-studio/build.js',
        source: 'data/studio/records.json (working store)',
        counts: {
          selected: plan.included.length + plan.excluded.length,
          included: plan.included.length,
          excluded: plan.excluded.length,
          byType: countBy(plan.included, r => recordsLib.TYPE_SPEC[r.recordType] ? recordsLib.TYPE_SPEC[r.recordType].package : r.recordType)
        },
        rights: countBy(plan.included, r => r.rightsStatus),
        statuses: countBy(plan.included, r => r.contentStatus),
        sources: Object.keys(plan.sources).length
      }
    });
    const manifestText = JSON.stringify(manifest, null, 2) + '\n';
    payloads.set('manifest.json', manifestText);
    files.push({ name: 'manifest.json', bytes: Buffer.byteLength(manifestText) });
  }

  const report = {
    ok: true,
    package: name,
    kind: plan.selection.kind,
    builtAt,
    dryRun,
    counts: {
      selected: plan.included.length + plan.excluded.length,
      included: plan.included.length,
      excluded: plan.excluded.length
    },
    included: plan.included.map(r => r.id || r.kind),
    excluded: plan.excluded.map(row => ({
      id: row.id,
      reasons: (row.reasons || []).map(b => b.code + ': ' + b.message)
    })),
    files: files.map(f => ({ name: f.name, bytes: f.bytes, records: f.records === undefined ? null : f.records })),
    checks: {
      evidenceResolved: true,
      relationsResolved: true,
      noPrivateContent: true,
      gatesApplied: ['contentStatus', 'rightsStatus', 'usagePolicy']
    },
    errors: []
  };

  console.log('Content Studio — بناء حزمة «' + name + '»' + (dryRun ? ' (معاينة)' : ''));
  console.log('  المحدَّد: ' + report.counts.selected + ' · مشمول: ' + report.counts.included + ' · مستبعد: ' + report.counts.excluded);
  table(files.map(f => [f.name, f.bytes, f.records === undefined ? '' : f.records]), ['الملف', 'بايت', 'سجلات']);
  if (plan.excluded.length) {
    console.log('\nمستبعد:');
    plan.excluded.slice(0, 10).forEach(row => {
      const reason = (row.reasons[0] || {}).code || 'UNKNOWN';
      console.log('  ✗ ' + row.id + ' — ' + reason + ': ' + ((row.reasons[0] || {}).message || ''));
    });
    if (plan.excluded.length > 10) console.log('  ... و' + (plan.excluded.length - 10) + ' سجلًا آخر');
  }

  if (dryRun) {
    console.log('\nمعاينة فقط: لم تُكتب أي ملفات. أزل --dry-run للكتابة.');
    if (args.flags.json) console.log(JSON.stringify(report, null, 2));
    return;
  }

  if (!args.flags.output) die('مطلوب --output <dir> (أو استخدم --dry-run للمعاينة)');
  const output = path.resolve(String(args.flags.output));
  const liveKnowledge = studio.paths().knowledgeDir;
  if (output === liveKnowledge && !args.flags.publish) {
    die('الوجهة هي حزم التشغيل الحية. أضف --publish لتأكيد النشر المحلي.');
  }
  if (output === studio.paths().studioDir || output.indexOf(studio.paths().studioDir + path.sep) === 0
    && output.indexOf(path.join(studio.paths().studioDir, 'exports')) !== 0) {
    die('لا يُسمح بالكتابة فوق قاعدة الاستوديو. اختر مجلد تصدير مستقلًا.');
  }

  fs.mkdirSync(output, { recursive: true });
  payloads.forEach((text, file) => {
    const target = path.join(output, file);
    if (/\.json$/.test(file)) writeTextAtomic(target, text);
    else writeJsonAtomic(target, JSON.parse(text));
  });

  const reportsDir = studio.paths().reportsDir;
  fs.mkdirSync(reportsDir, { recursive: true });
  const reportFile = path.join(reportsDir, 'build-' + name + '-' + builtAt.replace(/[:.]/g, '-') + '.json');
  writeJsonAtomic(reportFile, report);

  console.log('\n✓ كُتبت الملفات في: ' + output);
  console.log('  تقرير البناء: ' + path.relative(process.cwd(), reportFile));
  if (output === liveKnowledge) {
    console.log('  ⚠ نُشرت إلى حزم التشغيل الحية (data/knowledge) — راجع diff قبل أي commit.');
  }
  if (args.flags.json) console.log(JSON.stringify(report, null, 2));
}

main();
