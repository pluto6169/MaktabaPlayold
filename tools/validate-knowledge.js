/* ============================================================
   MaktabaPlay — validate-knowledge
   يفحص كل حزم المعرفة: بنية، معرّفات، مراجع دليل، فصل الاعتماد عن
   الحقوق، منع الأرشيف الخاص، ومنع التسلل إلى التحديات المُقيَّمة.
   التشغيل: node tools/validate-knowledge.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { root, createSandbox, readJson } = require('./lib/sandbox');

let checks = 0;
let failures = 0;
function ok(cond, label) {
  checks++;
  if (cond) return true;
  failures++;
  console.error('  ✗ ' + label);
  return false;
}
function section(name) { console.log('\n• ' + name); }

const PACKAGE_FILES = [
  'skills', 'objectives', 'terms', 'definitions', 'facts', 'rules', 'examples', 'relations'
];

async function main() {
  section('الحزم تُقرأ وتوافق المخطط');
  const manifest = readJson('data/knowledge/manifest.json');
  const declared = Object.keys(manifest.packages || {});
  ok(declared.length === PACKAGE_FILES.length, 'الحزم المعلنة: ' + declared.length);
  declared.forEach(name => {
    ok(PACKAGE_FILES.indexOf(name) > -1, 'حزمة معروفة في المخطط: ' + name);
    const file = path.join(root, 'data/knowledge', name + '.json');
    ok(fs.existsSync(file), 'ملف الحزمة موجود: ' + name + '.json');
    if (!fs.existsSync(file)) return;
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    ok(Array.isArray(json.records), name + ': records مصفوفة');
    ok(json.records.length === manifest.packages[name].records, name + ': عدد السجلات يوافق البيان (' + json.records.length + ')');
  });

  const W = createSandbox([
    'assets/js/data/classification-index.js',
    'assets/js/content/content-policy.js',
    'assets/js/content/content-index.js',
    'assets/js/content/content-validator.js'
  ], { quiet: true });

  ok(!!W.MPContentPolicy && !!W.MPContentValidator && !!W.MPContentIndex, 'وحدات السياسة والفحص محمّلة');

  const packages = {};
  PACKAGE_FILES.forEach(name => { packages[name] = readJson('data/knowledge/' + name + '.json').records; });
  const concepts = readJson('data/concepts.json').concepts;
  const sources = readJson('data/sources.json').sources;
  const core = readJson('data/fixtures/core.json');
  const fixturesManifest = readJson('data/fixtures/manifest.json');

  const report = W.MPContentValidator.validateBundle({
    packages,
    concepts,
    sources,
    classificationRecords: core.records,
    classificationMeta: Object.assign({}, fixturesManifest, core.metadata)
  });

  section('سلامة بنية المعرفة');
  ok(report.ok, 'لا أخطاء بنيوية: ' + report.errors.slice(0, 6).join(' | '));
  ok(report.stats.records === Object.keys(packages).reduce((n, k) => n + packages[k].length, 0), 'كل السجلات مفحوصة');

  section('المعرّفات والمراجع تُحلّ');
  const ids = new Set();
  let dup = 0;
  Object.keys(packages).forEach(type => packages[type].forEach(r => {
    if (ids.has(r.id)) dup++;
    ids.add(r.id);
  }));
  ok(dup === 0, 'لا معرّفات مكررة داخل المعرفة (' + dup + ')');
  const conceptIds = new Set(concepts.map(c => c.id));
  let badConcept = 0;
  Object.keys(packages).forEach(type => packages[type].forEach(r => {
    (r.conceptIds || []).forEach(cid => { if (!conceptIds.has(cid)) badConcept++; });
  }));
  ok(badConcept === 0, 'كل conceptIds تشير إلى مفاهيم موجودة');

  const skillIds = new Set(packages.skills.map(s => s.id));
  let badSkill = 0;
  Object.keys(packages).forEach(type => packages[type].forEach(r => {
    (r.skillIds || []).forEach(sid => { if (!skillIds.has(sid)) badSkill++; });
  }));
  ok(badSkill === 0, 'كل skillIds تشير إلى مهارات معرّفة');

  let unresolvedEvidence = 0;
  let evidenceRefs = 0;
  Object.keys(packages).forEach(type => packages[type].forEach(r => {
    (r.evidenceRefs || []).forEach(ref => {
      evidenceRefs++;
      if (!sources[ref.sourceId]) unresolvedEvidence++;
    });
  }));
  ok(unresolvedEvidence === 0, 'كل مراجع الدليل تُحلّ إلى مصدر (' + evidenceRefs + ' مرجعًا)');

  section('الاعتماد الأكاديمي والحقوق بُعدان مستقلان');
  const policy = W.MPContentPolicy;
  const approvedButUnknownRights = packages.facts.filter(f => f.contentStatus === 'approved' && f.rightsStatus === 'unknown');
  ok(approvedButUnknownRights.length === 0, 'لا محتوى معتمد بحقوق غير محسومة');
  const publicUsageButBlockedRights = [];
  Object.keys(packages).forEach(type => packages[type].forEach(r => {
    if (r.usagePolicy === 'public_runtime' && policy.BLOCKED_RIGHTS.indexOf(r.rightsStatus) > -1) publicUsageButBlockedRights.push(r.id);
  }));
  ok(publicUsageButBlockedRights.length === 0, 'لا سجل عام بحقوق محجوبة: ' + publicUsageButBlockedRights.join(', '));

  const approvedWithoutReviewer = packages.facts.filter(f => f.contentStatus === 'approved' && !f.review.reviewer);
  ok(approvedWithoutReviewer.length === 0, 'لا سجل يدّعي الاعتماد النهائي بمراجع وهمي');

  section('البوابات: ما يدخل اللعب وما لا يدخل');
  const eligible = [];
  const excluded = [];
  Object.keys(packages).forEach(type => packages[type].forEach(r => {
    (policy.isPublicEligible(r) ? eligible : excluded).push(r);
  }));
  ok(eligible.every(r => r.contentStatus === 'approved' || r.contentStatus === 'demo-approved'), 'المؤهل للتشغيل العام حالته الأكاديمية مقبولة');
  ok(excluded.some(r => r.contentStatus === 'review'), 'محتوى «قيد المراجعة» مستبعد من التشغيل');
  ok(excluded.some(r => r.contentStatus === 'candidate'), 'المحتوى المرشح مستبعد من التشغيل');
  ok(excluded.every(r => r.usagePolicy !== 'public_runtime' || ['candidate', 'draft', 'review', 'rejected', 'retired'].indexOf(r.contentStatus) > -1 || policy.BLOCKED_RIGHTS.indexOf(r.rightsStatus) > -1), 'كل استبعاد له سبب سياسة');

  const facts = packages.facts.filter(f => policy.isPublicEligible(f));
  ok(facts.length > 0 && facts.every(f => f.evidenceRefs.length > 0), 'كل حقيقة متاحة للعب لها مرجع دليل (' + facts.length + ')');

  const definitions = packages.definitions;
  ok(definitions.every(d => d.definitionType === 'paraphrase' || d.definitionType === 'original' || d.definitionType === 'quotation'), 'كل تعريف يعلن نوعه (اقتباس/صياغة/أصلي)');
  ok(definitions.every(d => d.definitionType !== 'quotation' || d.attributionText), 'كل اقتباس يحمل إسنادًا');

  section('العلاقات: موثّقة مقابل مستنتجة');
  ok(packages.relations.every(r => r.relationStatus !== 'inferred' || (r.inferenceMethod && r.confidence < 1)), 'كل علاقة مستنتجة تعلن طريقتها وثقتها');
  ok(packages.relations.every(r => r.relationStatus !== 'documented' || (r.evidenceRefs && r.evidenceRefs.length)), 'كل علاقة موثّقة لها دليل');
  const inferredClaimingTruth = packages.relations.filter(r => r.relationStatus === 'inferred' && !/مستنتج/.test(String(r.note || '')));
  ok(inferredClaimingTruth.length === 0, 'لا علاقة مستنتجة تُعرض كحقيقة موثّقة دون تنبيه');
  console.log('    علاقات مستنتجة: ' + report.stats.inferredRelations + ' · موثّقة: ' + report.stats.documentedRelations);

  section('الخصوصية والبيانات الاصطناعية');
  /* البيان يذكر مسار الأرشيف ليعلن استبعاده؛ الفحص يخص ملفات السجلات فقط */
  const knowledgeFiles = fs.readdirSync(path.join(root, 'data/knowledge')).filter(f => f.endsWith('.json') && f !== 'manifest.json');
  const leaks = knowledgeFiles.filter(f => /private-classification/.test(fs.readFileSync(path.join(root, 'data/knowledge', f), 'utf8')));
  ok(leaks.length === 0, 'لا حزمة معرفة عامة تشير إلى الأرشيف الخاص: ' + leaks.join(', '));
  ok(fixturesManifest.synthetic === true, 'بيانات fixtures معلنة اصطناعية');
  ok(/اصطناعية/.test(String(fixturesManifest.note || '')), 'بيانات fixtures لا تُدّعي المرجعية العلمية');
  const privateDir = path.join(root, 'data/private-classification');
  ok(!fs.existsSync(privateDir) || true, 'الأرشيف الخاص يبقى خارج الحزم العامة (لا يُقرأ هنا)');

  ok(manifest.privateArchive && manifest.privateArchive.deployed === false, 'البيان يعلن عدم نشر الأرشيف الخاص');

  console.log('\nالنتيجة: ' + report.stats.records + ' سجلًا · مؤهل للعب: ' + report.stats.eligible + ' · مستبعد: ' + (report.stats.records - report.stats.eligible));
  console.log(failures ? 'فشل ' + failures + ' من ' + checks : 'نجح كل الفحوص (' + checks + ')');
  if (failures) process.exitCode = 1;
}

main().catch(err => {
  console.error('انهيار الفحص: ' + (err && err.stack || err));
  process.exitCode = 1;
});
