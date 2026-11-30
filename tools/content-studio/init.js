#!/usr/bin/env node
/* ============================================================
   init.js — تهيئة مساحة عمل الاستوديو من الحزم الحالية
   ينسخ سجلات المعرفة والمصادر والمفاهيم إلى مساحة العمل بلا تعديلها.
   التشغيل: node tools/content-studio/init.js [--force]
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { parseArgs, nowIso, die } = require('./lib/cli');
const studio = require('./lib/studio');
const { policy } = require('./lib/gates');

function conceptToRecord(concept, evidenceExists) {
  return {
    id: concept.id,
    recordType: 'concept',
    version: 1,
    language: 'ar',
    domain: concept.field || '',
    content: { text: concept.ar || concept.id, aliases: concept.en ? [concept.en] : [] },
    conceptIds: [concept.id],
    skillIds: concept.field ? ['skill-' + concept.field] : [],
    level: concept.level || 1,
    field: concept.field || '',
    sourceId: concept.sourceId || null,
    evidenceRefs: concept.sourceId && evidenceExists(concept.sourceId)
      ? [{ sourceId: concept.sourceId, locator: null, locatorKnown: false }]
      : [],
    contentStatus: 'demo-approved',
    rightsStatus: 'original',
    usagePolicy: 'public_runtime',
    review: { reviewer: null, reviewedAt: null, decisionNote: null },
    createdAt: null,
    updatedAt: null,
    _studio: { author: 'init', createdAt: nowIso(), importedFrom: 'data/concepts.json', sourceKind: 'concept-file' }
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const p = studio.paths();

  if (fs.existsSync(p.records) && !args.flags.force) {
    die('مساحة العمل موجودة: ' + p.records + '\nاستخدم --force لإعادة تهيئتها (سيُفقد ما فيها).');
  }

  const sources = studio.readSources();
  const sourceExists = id => !!sources[id];
  const concepts = studio.readConcepts();
  const knowledge = studio.knowledgeRecords();
  const config = studio.loadConfig();

  const ws = studio.emptyWorkspace();
  ws.sources = JSON.parse(JSON.stringify(sources));

  knowledge.forEach(record => {
    ws.records[record.id] = Object.assign({}, record, {
      _studio: Object.assign({
        author: 'init',
        createdAt: nowIso(),
        importedFrom: 'data/knowledge',
        sourceKind: 'runtime-package'
      }, record._studio || {})
    });
  });

  (concepts.concepts || []).forEach(concept => {
    if (ws.records[concept.id]) return;
    ws.records[concept.id] = conceptToRecord(concept, sourceExists);
  });

  studio.saveWorkspace(ws);
  studio.saveConfig(config);

  const counts = {};
  Object.keys(ws.records).forEach(id => {
    const t = ws.records[id].recordType;
    counts[t] = (counts[t] || 0) + 1;
  });

  const P = policy();
  const eligible = Object.keys(ws.records).filter(id => P.isPublicEligible(ws.records[id])).length;

  console.log('✓ مساحة العمل: ' + p.records);
  console.log('  السجلات: ' + Object.keys(ws.records).length + ' · مؤهلة للعب: ' + eligible);
  Object.keys(counts).sort().forEach(t => console.log('    ' + t + ': ' + counts[t]));
  console.log('  المصادر: ' + Object.keys(ws.sources).length);
  console.log('  السجل التدقيقي: ' + p.audit + (fs.existsSync(p.audit) ? '' : ' (سيُنشأ عند أول قرار)'));
  console.log('\nالخطوة التالية: node tools/content-studio/report.js');
}

main();
