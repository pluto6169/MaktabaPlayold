/* ============================================================
   Content Studio — Export planner
   يختار السجلات بالمعايير، يطبّق البوابتين، يتحقق من الاعتماديات،
   وينتج خطة حتمية قابلة للكتابة أو للمعاينة (dry-run).
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const studio = require('./studio');
const recordsLib = require('./records');
const V = require('./validate');
const { context, blockersFor, policy } = require('./gates');

function selectionFor(name, ws, config) {
  const pkg = (config.packages || {})[name];
  if (!pkg) return null;
  if (pkg.source === 'fixtures' || pkg.source === 'concepts') return { kind: pkg.source, package: pkg };
  const wanted = pkg.recordTypes || [];
  const list = Object.keys(ws.records)
    .map(id => ws.records[id])
    .filter(record => {
      const spec = recordsLib.TYPE_SPEC[record.recordType];
      if (!spec) return false;
      return wanted.indexOf(spec.package) > -1;
    });
  return { kind: 'records', package: pkg, wanted, records: list };
}

function fixtureFileNames() {
  return ['core.json', 'rules.json', 'examples.json', 'learning.json', 'question-bank.json'];
}

function plan(ws, name) {
  const config = studio.loadConfig();
  const selection = selectionFor(name, ws, config);
  if (!selection) {
    return { ok: false, package: name, errors: ['حزمة غير معروفة: ' + name], included: [], excluded: [], files: [] };
  }

  const errors = [];
  const included = [];
  const excluded = [];
  const P = policy();
  const ctx = context(ws, config, { decisionsOf: studio.latestDecisions, hashOf: studio.recordHash });

  if (selection.kind === 'fixtures') {
    const dir = studio.paths().fixturesDir;
    const files = fixtureFileNames();
    const coreFile = path.join(dir, 'core.json');
    if (!fs.existsSync(coreFile)) errors.push('حزمة fixtures غير موجودة: ' + coreFile);
    else {
      const core = JSON.parse(fs.readFileSync(coreFile, 'utf8'));
      const records = core.records || [];
      /* تُنسخ كما هي: لا دمج للأكواد المكررة ولا إعادة ترتيب */
      included.push({ kind: 'fixtures', files: files.filter(f => fs.existsSync(path.join(dir, f))), records: records.length });
    }
    return { ok: errors.length === 0, package: name, selection, included, excluded, errors, files: (included[0] || {}).files || [] };
  }

  if (selection.kind === 'concepts') {
    const concepts = Object.keys(ws.records).map(id => ws.records[id]).filter(r => r.recordType === 'concept');
    concepts.forEach(record => {
      const blocked = blockersFor(record, ctx);
      if (blocked.length) excluded.push({ id: record.id, reasons: blocked });
      else included.push(record);
    });
    return { ok: errors.length === 0, package: name, selection, included, excluded, errors, files: ['concepts.json'] };
  }

  const selected = selection.records.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)));
  selected.forEach(record => {
    const blocked = blockersFor(record, ctx);
    if (blocked.length) excluded.push({ id: record.id, reasons: blocked });
    else included.push(record);
  });

  /* الاعتماديات: مفاهيم ومهارات وعلاقات وأدلة */
  const includedIds = new Set(included.map(r => r.id));
  const allConceptIds = new Set(Object.keys(ws.records).map(id => ws.records[id]).filter(r => r.recordType === 'concept').map(r => r.id));
  const allSkillIds = new Set(Object.keys(ws.records).map(id => ws.records[id]).filter(r => r.recordType === 'skill').map(r => r.id));

  const brokenDeps = [];
  included.forEach(record => {
    (record.conceptIds || []).forEach(cid => {
      if (!allConceptIds.has(cid)) brokenDeps.push({ id: record.id, dep: 'concept:' + cid });
    });
    (record.skillIds || []).forEach(sid => {
      if (!allSkillIds.has(sid)) brokenDeps.push({ id: record.id, dep: 'skill:' + sid });
    });
    (record.evidenceRefs || []).forEach(ref => {
      if (!ref || !ws.sources[ref.sourceId]) brokenDeps.push({ id: record.id, dep: 'source:' + (ref && ref.sourceId) });
    });
    if (record.recordType === 'relation') {
      const endpointOk = ref => {
        const s = String(ref || '');
        if (s.indexOf('ddc:') === 0) return V.fixturesCore().records.some(r => String(r.classification) === s.slice(4));
        return includedIds.has(s) || allConceptIds.has(s);
      };
      if (!endpointOk(record.fromId)) brokenDeps.push({ id: record.id, dep: 'relation.from:' + record.fromId });
      if (!endpointOk(record.toId)) brokenDeps.push({ id: record.id, dep: 'relation.to:' + record.toId });
    }
    const spec = recordsLib.TYPE_SPEC[record.recordType];
    if (spec) {
      const missing = recordsLib.missingFields(record);
      missing.forEach(field => brokenDeps.push({ id: record.id, dep: 'field:' + field }));
    }
  });

  if (brokenDeps.length) {
    errors.push('اعتماديات مفقودة: ' + brokenDeps.length);
    brokenDeps.forEach(dep => errors.push('  ' + dep.id + ' → ' + dep.dep));
  }

  const packages = {};
  included.forEach(record => {
    const pkg = (recordsLib.TYPE_SPEC[record.recordType] || {}).package;
    if (!pkg) return;
    packages[pkg] = packages[pkg] || [];
    packages[pkg].push(record);
  });
  Object.keys(packages).forEach(key => packages[key].sort((a, b) => String(a.id).localeCompare(String(b.id))));

  const usedSources = {};
  included.forEach(record => (record.evidenceRefs || []).forEach(ref => {
    if (ref && ref.sourceId && ws.sources[ref.sourceId]) usedSources[ref.sourceId] = ws.sources[ref.sourceId];
  }));

  return {
    ok: errors.length === 0,
    package: name,
    selection,
    included,
    excluded,
    errors,
    brokenDeps,
    packages,
    sources: usedSources,
    files: Object.keys(packages).map(key => key + '.json').concat(['manifest.json', 'sources.json'])
  };
}

/* إزالة الملاحظات الداخلية من مخرجات التشغيل */
function runtimeRecord(record) {
  const clean = JSON.parse(JSON.stringify(record));
  delete clean._studio;
  return clean;
}

module.exports = { plan, selectionFor, runtimeRecord, fixtureFileNames };
