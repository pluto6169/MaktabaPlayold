#!/usr/bin/env node
/* ============================================================
   MaktabaPlay — تقرير المراجعة التحريرية (Phase 5)
   يقرأ حزم المعرفة العامة ويُخرج سبعة أقسام مراجعة + قائمة أولويات
   قابلة للتنفيذ في Content Studio. لا يعتمد شيئًا ولا يغيّر حالة،
   ولا يقرأ محتوى الأرشيف الخاص (يعدّ المجلد فقط).
   التشغيل: node tools/report-editorial-audit.js [--json]
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const jsonMode = process.argv.indexOf('--json') > -1;

const PUBLIC_STATUS = ['approved', 'demo-approved'];
const ELIGIBLE_RIGHTS = ['original', 'licensed', 'public_domain', 'synthetic_public_domain'];
const KNOWN_RIGHTS = ['unknown', 'original', 'licensed', 'public_domain', 'restricted', 'permission_required', 'synthetic_public_domain'];

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function records(name) {
  const file = path.join(root, 'data/knowledge', name + '.json');
  if (!fs.existsSync(file)) return [];
  return readJson('data/knowledge/' + name + '.json').records || [];
}

function conceptIdsOf(rec) {
  return (rec.conceptIds || []).map(String);
}

function hasLocator(rec) {
  return (rec.evidenceRefs || []).some(ref => ref && ref.locator
    && Object.keys(ref.locator).some(key => ref.locator[key] !== null && ref.locator[key] !== undefined));
}

function main() {
  const concepts = (readJson('data/concepts.json').concepts || []);
  const sources = readJson('data/sources.json').sources || {};
  const definitions = records('definitions');
  const terms = records('terms');
  const facts = records('facts');
  const examples = records('examples');
  const rules = records('rules');
  const relations = records('relations');
  const objectives = records('objectives');
  const skills = records('skills');

  const knowledge = [].concat(terms, definitions, facts, examples, rules, relations, objectives, skills);
  const conceptIdSet = new Set(concepts.map(c => String(c.id)));
  const gameIdsOfSkill = {};
  skills.forEach(skill => { gameIdsOfSkill[String(skill.id).replace(/^skill-/, '')] = skill.gameIds || []; });

  /* 1) مفاهيم بلا سجل معرفي */
  const referenced = new Set();
  knowledge.forEach(rec => conceptIdsOf(rec).forEach(id => referenced.add(id)));
  const orphanConcepts = concepts.filter(c => !referenced.has(String(c.id)));

  /* 2) تعريفات بلا موضع مصدر دقيق */
  const definitionsWithoutLocator = definitions.filter(rec => !hasLocator(rec));

  /* 3) ادعاءات بلا دليل كافٍ */
  const claimsWithoutEvidence = knowledge.filter(rec =>
    ['fact', 'rule', 'example', 'definition'].indexOf(rec.recordType) > -1
    && (!Array.isArray(rec.evidenceRefs) || rec.evidenceRefs.length === 0));
  const claimsWithoutLocator = knowledge.filter(rec =>
    ['fact', 'rule'].indexOf(rec.recordType) > -1
    && Array.isArray(rec.evidenceRefs) && rec.evidenceRefs.length > 0 && !hasLocator(rec));

  /* 4) أمثلة وقواعد تحتاج مراجعة أكاديمية */
  const candidateItems = examples.concat(rules).filter(rec => PUBLIC_STATUS.indexOf(rec.contentStatus) < 0);

  /* 5) حقوق تحتاج توضيحًا */
  const rightsUnclear = knowledge.filter(rec => ELIGIBLE_RIGHTS.indexOf(rec.rightsStatus) < 0
    || KNOWN_RIGHTS.indexOf(rec.rightsStatus) < 0);

  /* 6) علاقات مستنتجة لا موثقة */
  const inferredRelations = relations.filter(rec => rec.relationStatus !== 'documented');
  const documentedRelations = relations.filter(rec => rec.relationStatus === 'documented');
  const relationsWithoutInference = inferredRelations.filter(rec => !rec.inferenceMethod);

  /* 7) مفاهيم بلا تغطية لعب ذات معنى */
  const eligibleKnowledge = knowledge.filter(rec => PUBLIC_STATUS.indexOf(rec.contentStatus) > -1
    && ELIGIBLE_RIGHTS.indexOf(rec.rightsStatus) > -1);
  const gamesByConcept = {};
  eligibleKnowledge.forEach(rec => {
    conceptIdsOf(rec).forEach(cid => {
      const list = gamesByConcept[cid] || [];
      (rec.skillIds || []).forEach(sid => {
        const id = String(sid).replace(/^skill-/, '');
        (gameIdsOfSkill[id] || []).forEach(game => { if (list.indexOf(game) < 0) list.push(game); });
      });
      gamesByConcept[cid] = list;
    });
  });
  const conceptsWithoutGame = concepts.filter(c => !(gamesByConcept[String(c.id)] || []).length);

  /* قائمة الأولويات: أسباب مفردة لكل سجل مع مستوى */
  const queue = [];
  function push(level, record, reason, action) {
    queue.push({
      priority: level,
      id: record.id || record,
      type: record.recordType || 'concept',
      reason: reason,
      action: action
    });
  }
  rightsUnclear.forEach(rec => push('P0', rec, 'حقوق غير معتمدة للتشغيل: ' + (rec.rightsStatus || 'غائبة'), 'تحقق من الحقوق في الاستوديو قبل أي عرض عام'));
  claimsWithoutEvidence.forEach(rec => push('P0', rec, 'ادعاء بلا مرجع دليل', 'أضف مرجعًا موثقًا أو أبقِ السجل غير مؤهل'));
  definitions.forEach(rec => {
    const reasons = [];
    if (PUBLIC_STATUS.indexOf(rec.contentStatus) < 0) reasons.push('حالة ' + rec.contentStatus + ' تستبعده من اللعب');
    if (!hasLocator(rec)) reasons.push('بلا موضع مصدر دقيق');
    if (reasons.length) {
      push('P1', rec, 'تعريف: ' + reasons.join(' + '), 'مراجعة أكاديمية ثم اعتماد أو تعديل');
    }
  });
  candidateItems.forEach(rec => push('P2', rec, 'سجل ' + rec.contentStatus + ' يحتاج مراجعة أكاديمية', 'راجع النص والنطاق ثم اعتمده أو استبعده'));
  inferredRelations.forEach(rec => push('P3', rec, 'علاقة ' + (rec.relationStatus || 'inferred') + ' غير موثّقة', 'وثّق العلاقة بدليل أو أبقها موسومة كاستنتاج'));
  relationsWithoutInference.forEach(rec => push('P3', rec, 'علاقة مستنتجة بلا طريقة استدلال معلنة', 'أضف inferenceMethod'));
  orphanConcepts.forEach(concept => push('P3', concept, 'مفهوم بلا أي سجل معرفي', 'أنشئ مصطلحًا/تعريفًا أو أرشفة المفهوم'));
  conceptsWithoutGame.forEach(concept => push('P3', concept, 'مفهوم بلا تغطية لعب مؤهلة', 'اربطه بمهارة ذات لعبة أو أضف مهمة تدريبية'));

  const order = { P0: 0, P1: 1, P2: 2, P3: 3 };
  queue.sort((a, b) => order[a.priority] - order[b.priority] || String(a.id).localeCompare(String(b.id)));

  const privateDir = path.join(root, 'data/private-classification');
  const privateFiles = fs.existsSync(privateDir) ? fs.readdirSync(privateDir).length : 0;

  const report = {
    generatedAt: new Date().toISOString(),
    scope: 'public knowledge only; private archive counted by directory entry, never read',
    totals: {
      concepts: concepts.length,
      terms: terms.length,
      definitions: definitions.length,
      facts: facts.length,
      rules: rules.length,
      examples: examples.length,
      relations: relations.length,
      objectives: objectives.length,
      skills: skills.length,
      sources: Object.keys(sources).length,
      records: knowledge.length
    },
    sections: {
      conceptsWithoutRecord: orphanConcepts.map(c => c.id),
      definitionsWithoutLocator: definitionsWithoutLocator.map(r => r.id),
      claimsWithoutEvidence: claimsWithoutEvidence.map(r => r.id),
      claimsWithoutPreciseLocator: claimsWithoutLocator.map(r => r.id),
      itemsNeedingAcademicReview: candidateItems.map(r => ({ id: r.id, type: r.recordType, status: r.contentStatus })),
      rightsNeedingClarification: rightsUnclear.map(r => ({ id: r.id, rightsStatus: r.rightsStatus })),
      inferredRelations: inferredRelations.map(r => ({ id: r.id, status: r.relationStatus, method: r.inferenceMethod || null })),
      documentedRelations: documentedRelations.length,
      conceptsWithoutGameCoverage: conceptsWithoutGame.map(c => c.id)
    },
    eligibility: {
      note: 'الأهلية العامة = الحالة في approved/demo-approved + الحقوق في القائمة المسموحة + usagePolicy=public_runtime.',
      eligibleKnowledgeRecords: eligibleKnowledge.length,
      definitionsEligible: definitions.filter(r => PUBLIC_STATUS.indexOf(r.contentStatus) > -1).length,
      examplesEligible: examples.filter(r => PUBLIC_STATUS.indexOf(r.contentStatus) > -1).length
    },
    queue: queue,
    private: { present: privateFiles > 0, files: privateFiles }
  };

  if (jsonMode) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return;
  }

  const s = report.sections;
  const t = report.totals;
  console.log('MaktabaPlay — تقرير المراجعة التحريرية (Phase 5)\n');
  console.log('النطاق: سجلات المعرفة العامة فقط. الأرشيف الخاص: ' + (report.private.present ? 'موجود' : 'غير موجود') + ' (ملفات: ' + report.private.files + '، لا تُقرأ).\n');
  console.log('المجاميع: مفاهيم ' + t.concepts + ' · مصطلحات ' + t.terms + ' · تعريفات ' + t.definitions
    + ' · وقائع ' + t.facts + ' · قواعد ' + t.rules + ' · أمثلة ' + t.examples
    + ' · علاقات ' + t.relations + ' · أهداف ' + t.objectives + ' · مهارات ' + t.skills + ' · مصادر ' + t.sources);
  console.log('');
  console.log('1) مفاهيم بلا أي سجل معرفي: ' + s.conceptsWithoutRecord.length);
  console.log('   ' + (s.conceptsWithoutRecord.join('، ') || 'لا شيء'));
  console.log('2) تعريفات بلا موضع مصدر دقيق: ' + s.definitionsWithoutLocator.length + ' من ' + t.definitions);
  console.log('3) ادعاءات بلا دليل: ' + s.claimsWithoutEvidence.length
    + ' · وبلا موضع دقيق: ' + s.claimsWithoutPreciseLocator.length);
  console.log('4) أمثلة/قواعد تحتاج مراجعة أكاديمية: ' + s.itemsNeedingAcademicReview.length
    + ' — ' + s.itemsNeedingAcademicReview.map(r => r.id + '(' + r.status + ')').join('، '));
  console.log('5) حقوق تحتاج توضيحًا: ' + s.rightsNeedingClarification.length);
  console.log('6) علاقات مستنتجة: ' + s.inferredRelations.length + ' · موثّقة: ' + s.documentedRelations);
  console.log('7) مفاهيم بلا تغطية لعب مؤهلة: ' + s.conceptsWithoutGameCoverage.length);
  console.log('   ' + (s.conceptsWithoutGameCoverage.join('، ') || 'لا شيء'));
  console.log('');
  console.log('الأهلية: تعريفات مؤهلة للعب ' + report.eligibility.definitionsEligible
    + ' · أمثلة مؤهلة ' + report.eligibility.examplesEligible);
  console.log('');
  console.log('قائمة المراجعة (أول 25 من ' + queue.length + '):');
  queue.slice(0, 25).forEach(row => {
    console.log('  [' + row.priority + '] ' + row.id + ' — ' + row.reason + ' ⇒ ' + row.action);
  });
  console.log('\nاستخدم --json للإخراج المنظّم. لا يغيّر هذا التقرير أي حالة محتوى.');
}

main();
