#!/usr/bin/env node
/* ============================================================
   import.js — استيراد مضبوط من JSON/CSV
   التشغيل:
     node tools/content-studio/import.js --file rows.csv --type term \
       --map map.json --source odlis --actor "اسم" --role author [--commit] [--ocr]
   الافتراضي معاينة فقط. لا اعتماد تلقائي، ولا كتابة عند فشل التحليل.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parseArgs, readJson, actorFrom, die, nowIso, table } = require('./lib/cli');
const studio = require('./lib/studio');
const records = require('./lib/records');

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/* CSV بسيط يدعم الاقتباسات والأسطر داخل الحقول */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === ',') { row.push(field); field = ''; continue; }
    if (ch === '\r') continue;
    if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return { headers: [], rows: [] };
  const headers = rows[0].map(h => String(h).trim());
  return {
    headers,
    rows: rows.slice(1).filter(r => r.some(c => String(c).trim() !== ''))
  };
}

const AUTO_MAP = {
  id: 'id',
  type: 'recordType',
  'content.text': 'text',
  text: 'content.text',
  ar: 'content.text',
  term: 'content.text',
  aliases: 'content.aliases',
  domain: 'domain',
  level: 'level',
  source_id: 'sourceId',
  sourceId: 'sourceId',
  content_status: 'contentStatus',
  rights_status: 'rightsStatus'
};

function mapRow(row, headers, mapping) {
  const out = {};
  Object.keys(mapping).forEach(target => {
    const column = mapping[target];
    const index = headers.indexOf(column);
    if (index < 0) return;
    const value = row[index];
    if (target === 'content.aliases') {
      out[target] = String(value || '').split(/[;|]/).map(s => s.trim()).filter(Boolean);
    } else if (target === 'level') {
      out[target] = Number(value) || 1;
    } else {
      out[target] = String(value === undefined ? '' : value).trim();
    }
  });
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const file = String(args.flags.file || '');
  const type = String(args.flags.type || '').trim();
  if (!file) die('مطلوب --file <json|csv>');
  if (!type || !records.TYPE_SPEC[type]) die('مطلوب --type <' + Object.keys(records.TYPE_SPEC).join('|') + '>');
  const { actor } = actorFrom(args.flags, 'author');
  const commit = !!args.flags.commit;
  const ocr = !!args.flags.ocr;
  const sourceId = String(args.flags.source || '').trim();

  if (!fs.existsSync(file)) die('ملف غير موجود: ' + file);
  const rawText = fs.readFileSync(file, 'utf8');
  if (!rawText.trim()) die('ملف فارغ: ' + file);

  let parsedRows = [];
  let format = 'json';
  const mapping = args.flags.map ? readJson(String(args.flags.map)) : null;

  try {
    if (/\.csv$/i.test(file)) {
      format = 'csv';
      const csv = parseCsv(rawText);
      if (!mapping) die('استيراد CSV يتطلب --map map.json (لن نخمّن الربط)');
      parsedRows = csv.rows.map(row => ({ raw: row, mapped: mapRow(row, csv.headers, mapping) }));
      if (mapping && Object.keys(mapping).some(k => csv.headers.indexOf(mapping[k]) < 0)) {
        const missing = Object.keys(mapping).filter(k => csv.headers.indexOf(mapping[k]) < 0);
        console.error('⚠ أعمدة مفقودة في الملف: ' + missing.map(k => mapping[k]).join(', '));
      }
    } else {
      const json = JSON.parse(rawText);
      const list = Array.isArray(json) ? json : (json.records || json.items || []);
      if (!Array.isArray(list)) die('JSON لا يحتوي مصفوفة سجلات');
      parsedRows = list.map(item => ({ raw: item, mapped: mapping ? Object.assign({}, item) : Object.assign({}, item) }));
    }
  } catch (e) {
    die('فشل التحليل (لم تُكتب أي بيانات): ' + (e && e.message || e));
  }

  const ws = studio.loadWorkspace();
  if (!Object.keys(ws.records).length) die('مساحة العمل فارغة — شغّل init.js أولًا');

  const accepted = [];
  const rejected = [];
  const skipped = [];

  parsedRows.forEach((row, index) => {
    const mapped = row.mapped || {};
    const id = String(mapped.id || '').trim();
    if (!id) { rejected.push({ row: index + 1, reason: 'بلا معرّف ثابت' }); return; }
    if (ws.records[id] || accepted.some(a => a.id === id)) {
      skipped.push({ row: index + 1, id, reason: 'معرّف موجود بالفعل — لم يُستبدل' });
      return;
    }
    if (mapped.contentStatus && mapped.contentStatus !== 'draft' && mapped.contentStatus !== 'review') {
      rejected.push({ row: index + 1, id, reason: 'الاستيراد لا يقبل حالة ' + mapped.contentStatus });
      return;
    }

    const payload = {};
    Object.keys(mapped).forEach(key => {
      if (key === 'contentStatus' || key === 'rightsStatus' || key === 'sourceId') return;
      if (key.indexOf('.') > -1) records.setPath(payload, key, mapped[key]);
      else payload[key] = mapped[key];
    });
    payload.id = id;
    payload.contentStatus = 'review';
    payload.rightsStatus = 'unknown';
    payload.usagePolicy = 'private_review';
    const sourceForRow = String(mapped.sourceId || sourceId || '').trim();
    payload.evidenceRefs = sourceForRow ? [{ sourceId: sourceForRow, locator: null, locatorKnown: false }] : [];
    payload._studio = { importedFrom: path.basename(file), importRow: index + 1, ocr, ocrVerified: false };

    let record;
    try {
      record = records.createRecord(type, payload, actor);
    } catch (e) {
      rejected.push({ row: index + 1, id, reason: String(e && e.message || e) });
      return;
    }
    const missing = records.missingFields(record);
    if (missing.length) {
      rejected.push({ row: index + 1, id, reason: 'حقول ناقصة: ' + missing.join(', ') });
      return;
    }
    accepted.push(record);
  });

  console.log('استيراد ' + path.basename(file) + ' (' + format + ') — نوع: ' + type);
  console.log('  الصفوف: ' + parsedRows.length + ' · مقبول: ' + accepted.length + ' · مرفوض: ' + rejected.length + ' · متخطّى: ' + skipped.length);
  if (ocr) console.log('  ⚠ مصدر OCR: كل السجلات المستوردة تحتاج تصحيحًا بشريًا قبل الاعتماد.');
  if (accepted.length) {
    table(accepted.slice(0, 5).map(r => [r.id, r.recordType, String(r.content.text || '').slice(0, 50), r.contentStatus]), ['id', 'النوع', 'النص', 'الحالة']);
  }
  rejected.forEach(r => console.log('  ✗ صف ' + r.row + ': ' + r.reason));
  skipped.forEach(r => console.log('  ↷ صف ' + r.row + ' (' + r.id + '): ' + r.reason));

  if (!commit) {
    console.log('\nمعاينة فقط. أعد التشغيل مع --commit للكتابة.');
    return;
  }
  if (!accepted.length) die('لا سجلات مقبولة — لم تُكتب أي بيانات');

  const intakeFile = studio.intakeFileName(type);
  const snapshot = {
    importedAt: nowIso(),
    importer: actor,
    file: path.basename(file),
    sha256: sha256(rawText),
    format,
    recordType: type,
    mapping: mapping || null,
    ocr,
    rowCount: parsedRows.length,
    transformations: ['contentStatus→review', 'rightsStatus→unknown', 'usagePolicy→private_review', 'evidenceRefs من --source'],
    raw: parsedRows.map(r => r.raw)
  };
  fs.mkdirSync(path.dirname(intakeFile), { recursive: true });
  fs.writeFileSync(intakeFile, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');

  accepted.forEach(record => {
    record._studio.intakeFile = path.basename(intakeFile);
    record._studio.intakeSha256 = snapshot.sha256;
    ws.records[record.id] = record;
  });
  studio.saveWorkspace(ws);
  studio.audit({
    action: 'import', recordId: '*', actor, role: 'author',
    intakeFile: path.basename(intakeFile), recordType: type,
    accepted: accepted.map(r => r.id), rejected, skipped,
    note: 'استيراد ' + parsedRows.length + ' صفًا (' + accepted.length + ' مقبول)'
  });

  console.log('\n✓ كُتب ' + accepted.length + ' سجلًا بحالة review (لا اعتماد تلقائي).');
  console.log('  اللقطة الخام: data/studio/intake/' + path.basename(intakeFile));
  console.log('  راجع: node tools/content-studio/report.js');
}

main();
