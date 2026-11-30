/* ============================================================
   MaktabaPlay — Knowledge Package Builder
   يبني حزم المعرفة المشتقة من بيانات موجودة أصلًا في المستودع.
   لا يُنشئ تعريفًا ولا علاقة ولا حقيقة من عند نفسه:
     terms.json        ← data/concepts.json  (المفاهيم المعرّفة سابقًا)
     definitions.json  ← data/library-terms.js (تعريفات مصاغة أصلًا)
     relations.json    ← data/fixtures/core.json (تداخل أرقام، معلن مستنتجًا)
   التشغيل: node tools/build-knowledge.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'data/knowledge');

/* src النصي في بنك المصطلحات ← معرّف مصدر في data/sources.json */
const SRC_TO_ID = {
  'ODLIS': 'odlis',
  'ODLIS — Online Dictionary for Library and Information Science': 'odlis',
  'MARC 21 Bibliographic': 'loc-marc-bib',
  'MARC 21 Bibliographic — Library of Congress': 'loc-marc-bib',
  'Library of Congress': 'loc-marc-bib',
  'MARC 21 Field 022 — Library of Congress': 'loc-marc-022',
  'MARC 21 Field 655 — Library of Congress': 'loc-marc-655',
  'RDA Toolkit': 'rda-toolkit',
  'DDC 23 — OCLC': 'oclc-ddc',
  'LCSH — Library of Congress': 'loc-lcsh',
  'ALA RUSA — Guidelines for Reference Services': 'ala-reference'
};

/* مهارات المعرفة معرّفاتها skill-<field>؛ ربطها بمهارات التقدم في data/knowledge/skills.json */
const FIELD_TO_SKILL = {
  cataloging: 'skill-cataloging',
  classification: 'skill-classification',
  indexing: 'skill-indexing',
  reference: 'skill-reference',
  management: 'skill-management',
  sources: 'skill-sources',
  preservation: 'skill-preservation'
};

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function writeJson(name, obj) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, name), JSON.stringify(obj, null, 2) + '\n', 'utf8');
  const count = (obj.records || []).length;
  console.log('  ' + name + ': ' + count + ' سجلًا');
}

function buildTerms(concepts, libraryTerms) {
  const byId = new Map();
  concepts.forEach(c => byId.set(c.id, { concept: c, term: null }));
  libraryTerms.forEach(t => {
    const row = byId.get(t.id) || { concept: null, term: null };
    row.term = t;
    byId.set(t.id, row);
  });

  const records = Array.from(byId.entries()).map(([id, row]) => {
    const c = row.concept || {};
    const t = row.term || {};
    const ar = c.ar || t.ar || id;
    const en = c.en || t.en || '';
    const field = c.field || t.field || '';
    return {
      id: 'term-' + id,
      recordType: 'term',
      version: 1,
      language: 'ar',
      domain: field || 'libraries',
      conceptIds: [id],
      skillIds: FIELD_TO_SKILL[field] ? [FIELD_TO_SKILL[field]] : [],
      content: {
        text: ar,
        aliases: en ? [en] : []
      },
      preferredLabel: { ar: ar, en: en },
      level: Number(c.level || t.level || 1),
      sourceId: c.sourceId || null,
      evidenceRefs: c.sourceId ? [{ sourceId: c.sourceId, locator: null, locatorKnown: false }] : [],
      contentStatus: 'demo-approved',
      rightsStatus: 'original',
      usagePolicy: 'public_runtime',
      review: { reviewer: null, reviewedAt: null, decisionNote: null },
      createdAt: null,
      updatedAt: null,
      derivation: 'data/concepts.json + data/library-terms.js'
    };
  });

  /* فهرس بحث للمفاهيم: conceptId → termId متاح للمستهلك */
  records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { records };
}

function buildDefinitions(libraryTerms, sources) {
  const records = [];
  libraryTerms.forEach(t => {
    if (!t.def) return;
    const sourceId = SRC_TO_ID[t.src] || null;
    records.push({
      id: 'def-' + t.id,
      recordType: 'definition',
      version: 1,
      language: 'ar',
      domain: t.field || 'libraries',
      conceptIds: [t.id],
      skillIds: FIELD_TO_SKILL[t.field] ? [FIELD_TO_SKILL[t.field]] : [],
      content: { text: String(t.def).trim(), aliases: [] },
      definitionType: 'paraphrase',
      /* الصياغة أصلية لهذا المشروع بالاستناد إلى المصدر؛ النص الأصلي لا يُنسخ */
      authorship: 'maktabaplay',
      attributionText: sourceId && sources[sourceId]
        ? 'صياغة تعليمية أصلية بالاستناد إلى: ' + sources[sourceId].title
        : 'صياغة تعليمية أصلية داخل MaktabaPlay',
      evidenceRefs: sourceId ? [{ sourceId: sourceId, locator: null, locatorKnown: false }] : [],
      exampleRefs: t.ex ? [{ type: 'inline_example', text: String(t.ex).trim() }] : [],
      /* لم تُراجع بشريًا بعد: تبقى في حالة review ولا تدخل تحديًا مُقيَّمًا */
      contentStatus: 'review',
      rightsStatus: 'original',
      usagePolicy: 'public_runtime',
      review: { reviewer: null, reviewedAt: null, decisionNote: null },
      createdAt: null,
      updatedAt: null,
      derivation: 'data/library-terms.js'
    });
  });
  records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { records };
}

/* تداخل أرقام التصنيف = نمط مستنتج فقط. لا يُعلن موثّقًا لغياب مصدر مصرّح به. */
function buildRelations(coreRecords) {
  const codes = Array.from(new Set(coreRecords.map(r => String(r.classification)).filter(Boolean)));
  const digits = code => {
    const lead = String(code).match(/^[\d.]+/);
    return lead ? lead[0].replace(/\./g, '') : '';
  };
  const byDigits = new Map();
  codes.forEach(code => {
    const d = digits(code);
    if (!d) return;
    if (!byDigits.has(d)) byDigits.set(d, []);
    byDigits.get(d).push(code);
  });

  const records = [];
  codes.slice().sort().forEach(child => {
    const d = digits(child);
    if (!d) return;
    for (let len = d.length - 1; len >= 1; len--) {
      const matches = (byDigits.get(d.slice(0, len)) || []).filter(c => c !== child);
      if (!matches.length) continue;
      const parent = matches.sort()[0];
      records.push({
        id: 'rel-ddc-' + parent.replace(/\./g, '_') + '-' + child.replace(/\./g, '_'),
        recordType: 'relation',
        version: 1,
        language: 'ar',
        domain: 'classification',
        fromId: 'ddc:' + parent,
        toId: 'ddc:' + child,
        fromCode: parent,
        toCode: child,
        relationType: 'narrower',
        relationStatus: 'inferred',
        inferenceMethod: 'digit-prefix',
        confidence: 0.75,
        evidenceRefs: [],
        note: 'علاقة نمط رقمي مستنتجة من بادئة الرقم، وليست علاقة ديوي موثّقة في مصدر معتمد.',
        contentStatus: 'demo-approved',
        rightsStatus: 'synthetic_public_domain',
        usagePolicy: 'public_runtime',
        review: { reviewer: null, reviewedAt: null, decisionNote: null },
        createdAt: null,
        updatedAt: null
      });
      break;
    }
  });
  records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { records };
}

function main() {
  global.window = {};
  require(path.join(root, 'data/library-terms.js'));
  const libraryTerms = global.window.LIBRARY_TERMS || [];
  const concepts = readJson('data/concepts.json').concepts || [];
  const sources = readJson('data/sources.json').sources || {};
  const core = readJson('data/fixtures/core.json').records || [];

  console.log('بناء حزم المعرفة:');
  writeJson('terms.json', buildTerms(concepts, libraryTerms));
  writeJson('definitions.json', buildDefinitions(libraryTerms, sources));
  writeJson('relations.json', buildRelations(core));

  const relationCounts = {};
  readJson('data/knowledge/relations.json').records.forEach(r => {
    relationCounts[r.relationStatus] = (relationCounts[r.relationStatus] || 0) + 1;
  });
  console.log('  حالات العلاقات: ' + JSON.stringify(relationCounts));
}

main();
