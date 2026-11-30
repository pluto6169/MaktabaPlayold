#!/usr/bin/env node
/* ============================================================
   sources.js — سجل المصادر (امتداد لـ data/sources.json نفسه)
   التشغيل:
     node tools/content-studio/sources.js --list
     node tools/content-studio/sources.js --show loc-marc-245
     node tools/content-studio/sources.js --file source.json --actor "اسم"
     node tools/content-studio/sources.js --validate
   لا يخترع حقولًا ببليوغرافية: القيم المجهولة تبقى فارغة أو "unknown".
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { parseArgs, readJson, actorFrom, die, writeJsonAtomic, nowIso, table } = require('./lib/cli');
const studio = require('./lib/studio');
const { ACCESS, RIGHTS, REVIEW, gaps } = require('./lib/sources-audit');

const TEMPLATE = {
  id: '',
  title: '',
  author: '',
  publisher: '',
  edition: '',
  date: '',
  url: '',
  type: 'standard',
  language: 'ar',
  access: 'unknown',
  rights: 'unknown',
  licenseRef: '',
  citation: '',
  attributionText: '',
  reviewStatus: 'unreviewed',
  locations: [],
  accessedAt: null,
  note: ''
};

function loadFile() {
  const file = studio.paths().sourcesFile;
  if (!fs.existsSync(file)) return { version: 1, updatedAt: null, sources: {} };
  const json = readJson(file);
  return { version: json.version || 1, updatedAt: json.updatedAt || null, sources: json.sources || {} };
}

function saveFile(doc) {
  doc.updatedAt = nowIso().slice(0, 10);
  writeJsonAtomic(studio.paths().sourcesFile, doc);
}

function normalize(input, existing) {
  const record = Object.assign({}, TEMPLATE, existing || {}, input || {});
  record.id = String(record.id || '').trim();
  if (!record.id) throw new Error('معرّف المصدر إلزامي');
  if (!String(record.title || '').trim()) throw new Error('العنوان إلزامي (لا تُختلق العناوين)');
  if (ACCESS.indexOf(record.access) < 0) throw new Error('access غير صالح: ' + record.access + ' (المسموح: ' + ACCESS.join('|') + ')');
  if (RIGHTS.indexOf(record.rights) < 0) throw new Error('rights غير صالح: ' + record.rights);
  if (REVIEW.indexOf(record.reviewStatus) < 0) throw new Error('reviewStatus غير صالح: ' + record.reviewStatus);
  if (!Array.isArray(record.locations)) record.locations = record.locations ? [record.locations] : [];
  record.updatedAt = nowIso();
  if (!record.createdAt) record.createdAt = record.updatedAt;
  return record;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const doc = loadFile();

  if (args.flags.list || (!args.flags.show && !args.flags.file && !args.flags.validate)) {
    const rows = Object.keys(doc.sources).sort().map(id => {
      const source = doc.sources[id];
      const rights = RIGHTS.indexOf(source.rights) > -1 ? source.rights : 'legacy';
      const review = REVIEW.indexOf(source.reviewStatus) > -1 ? source.reviewStatus : 'legacy';
      return [id, String(source.title || '').slice(0, 46), source.access || '?', rights, review, gaps(source).length];
    });
    console.log('سجل المصادر — ' + rows.length + ' مصدرًا');
    table(rows, ['id', 'العنوان', 'access', 'rights', 'review', 'فجوات']);
    console.log('\nلفحص الفجوات بالتفصيل: --validate');
    return;
  }

  if (args.flags.show) {
    const id = String(args.flags.show);
    const source = doc.sources[id];
    if (!source) die('مصدر غير موجود: ' + id);
    console.log(JSON.stringify(source, null, 2));
    const missing = gaps(source);
    if (missing.length) console.log('\nفجوات معلنة: ' + missing.join(', '));
    return;
  }

  if (args.flags.validate) {
    const incomplete = Object.keys(doc.sources).sort().map(id => ({ id, missing: gaps(doc.sources[id]) }))
      .filter(row => row.missing.length);
    console.log('فحص السجل: ' + Object.keys(doc.sources).length + ' مصدرًا · ناقص: ' + incomplete.length);
    incomplete.forEach(row => console.log('  ⚠ ' + row.id + ': ' + row.missing.join(', ')));
    if (!incomplete.length) console.log('  لا فجوات.');
    if (args.flags.strict && incomplete.length) process.exitCode = 1;
    return;
  }

  if (args.flags.file) {
    /* تحرير السجل عمل مؤلف؛ الدور الافتراضي author ويُسجَّل صريحًا */
    const { actor } = actorFrom(Object.assign({}, args.flags, { role: args.flags.role || 'author' }), 'author');
    const input = readJson(String(args.flags.file));
    const id = String(input.id || '').trim();
    if (!id) die('معرّف المصدر إلزامي داخل الملف');
    const existed = !!doc.sources[id];
    let record;
    try {
      record = normalize(Object.assign({}, input, { id }), doc.sources[id]);
    } catch (e) {
      die(String(e.message || e));
    }
    doc.sources[id] = record;
    saveFile(doc);
    studio.audit({
      action: existed ? 'source-update' : 'source-create',
      recordId: id,
      recordType: 'source',
      actor,
      role: 'author',
      note: (existed ? 'تحديث' : 'إنشاء') + ' سجل مصدر: ' + path.basename(String(args.flags.file)),
      from: existed ? { title: doc.sources[id].title } : null,
      to: { title: record.title, access: record.access, rights: record.rights, reviewStatus: record.reviewStatus }
    });
    const missing = gaps(record);
    console.log('✓ ' + (existed ? 'حُدّث' : 'أُضيف') + ' المصدر ' + id);
    if (missing.length) console.log('  فجوات معلنة (لم تُختلق قيم): ' + missing.join(', '));
    if (record.rights === 'unknown') console.log('  الحقوق unknown ⇒ أي سجل يستشهد بهذا المصدر يبقى محجوبًا عن النشر.');
    return;
  }
}

main();
