/* ============================================================
   Content Studio — Bundle validation
   يشغّل مدقق المرحلة 1 نفسه على مساحة العمل (لا مدقق ثانٍ).
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { createSandbox } = require('../../lib/sandbox');
const studio = require('./studio');
const { context, blockersFor } = require('./gates');

let cached = null;
function validatorSandbox() {
  if (cached) return cached;
  cached = createSandbox([
    'assets/js/data/classification-index.js',
    'assets/js/content/content-policy.js',
    'assets/js/content/content-index.js',
    'assets/js/content/content-validator.js'
  ], { quiet: true });
  return cached;
}

function fixturesCore() {
  const file = path.join(studio.paths().fixturesDir, 'core.json');
  if (!fs.existsSync(file)) return { records: [], metadata: {} };
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { records: json.records || [], metadata: json.metadata || {} };
}

function groupRecords(ws) {
  const packages = {};
  Object.keys(ws.records || {}).forEach(id => {
    const record = ws.records[id];
    const type = record.recordType;
    if (type === 'concept') return;
    const pkg = (require('./records').TYPE_SPEC[type] || {}).package;
    if (!pkg || pkg === 'sources' || pkg === 'concepts') return;
    packages[pkg] = packages[pkg] || [];
    packages[pkg].push(record);
  });
  Object.keys(packages).forEach(key => packages[key].sort((a, b) => String(a.id).localeCompare(String(b.id))));
  return packages;
}

function buildBundle(ws) {
  const core = fixturesCore();
  return {
    packages: groupRecords(ws),
    concepts: Object.keys(ws.records || {})
      .map(id => ws.records[id])
      .filter(r => r.recordType === 'concept')
      .map(r => ({ id: r.id, ar: r.content && r.content.text, en: (r.content && r.content.aliases || [])[0] || '', field: r.field, level: r.level, sourceId: r.sourceId })),
    sources: ws.sources || {},
    classificationRecords: core.records,
    classificationMeta: core.metadata
  };
}

function run(ws) {
  const bundle = buildBundle(ws);
  const report = validatorSandbox().MPContentValidator.validateBundle(bundle);
  return Object.assign(report, { bundle });
}

function gateReport(ws) {
  const config = studio.loadConfig();
  const ctx = context(ws, config, {
    decisionsOf: studio.latestDecisions,
    hashOf: studio.recordHash
  });
  const rows = Object.keys(ws.records || {}).map(id => {
    const record = ws.records[id];
    return { id, recordType: record.recordType, contentStatus: record.contentStatus, blockers: blockersFor(record, ctx) };
  });
  return { ctx, rows };
}

module.exports = { validatorSandbox, fixturesCore, groupRecords, buildBundle, run, gateReport };
