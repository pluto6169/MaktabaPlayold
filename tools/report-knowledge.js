/* ============================================================
   MaktabaPlay — report-knowledge
   تقرير أعداد المعرفة حسب النوع والمجال والحالة والحقوق، مع
   نقص الأدلة والعلاقات غير المحلولة وأهلية التشغيل العام.
   التشغيل: node tools/report-knowledge.js
   ============================================================ */
'use strict';

const { createSandbox, readJson } = require('./lib/sandbox');

const PACKAGE_FILES = ['skills', 'objectives', 'terms', 'definitions', 'facts', 'rules', 'examples', 'relations'];

function table(rows, headers) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
  const line = arr => '  ' + arr.map((v, i) => String(v).padEnd(widths[i])).join('  ');
  console.log(line(headers));
  console.log('  ' + widths.map(w => '-'.repeat(w)).join('  '));
  rows.forEach(r => console.log(line(r)));
}

function group(list, keyFn) {
  const out = {};
  list.forEach(item => {
    const key = keyFn(item) || 'unknown';
    out[key] = (out[key] || 0) + 1;
  });
  return out;
}

async function main() {
  const W = createSandbox([
    'assets/js/data/classification-index.js',
    'assets/js/content/content-policy.js',
    'assets/js/content/content-index.js',
    'assets/js/content/content-validator.js'
  ], { quiet: true });

  const packages = {};
  PACKAGE_FILES.forEach(name => { packages[name] = readJson('data/knowledge/' + name + '.json').records; });
  const manifest = readJson('data/knowledge/manifest.json');
  const concepts = readJson('data/concepts.json').concepts;
  const sources = readJson('data/sources.json').sources;
  const core = readJson('data/fixtures/core.json');

  const report = W.MPContentValidator.validateBundle({
    packages, concepts, sources,
    classificationRecords: core.records,
    classificationMeta: Object.assign({}, readJson('data/fixtures/manifest.json'), core.metadata)
  });

  const all = PACKAGE_FILES.reduce((acc, k) => acc.concat(packages[k]), []);
  const policy = W.MPContentPolicy;
  const eligible = all.filter(r => policy.isPublicEligible(r));
  const blocked = all.length - eligible.length;

  console.log('MaktabaPlay — تقرير المعرفة');
  console.log('البيان: مخطط ' + manifest.schemaVersion + ' · محدّث ' + manifest.updatedAt);
  console.log('المصادر: ' + Object.keys(sources).length + ' مصدرًا · المفاهيم: ' + concepts.length);
  console.log('سجلات المعرفة: ' + all.length + ' · مؤهل للعب: ' + eligible.length + ' · محجوب: ' + blocked);

  console.log('\n1) حسب النوع');
  table(Object.entries(group(all, r => r.recordType)).sort(), ['النوع', 'العدد']);

  console.log('\n2) حسب الحالة الأكاديمية');
  table(Object.entries(group(all, r => r.contentStatus)).sort(), ['الحالة', 'العدد']);

  console.log('\n3) حسب حالة الحقوق');
  table(Object.entries(group(all, r => r.rightsStatus)).sort(), ['الحقوق', 'العدد']);

  console.log('\n4) حسب المجال');
  table(Object.entries(group(all, r => r.domain)).sort((a, b) => b[1] - a[1]), ['المجال', 'العدد']);

  console.log('\n5) الأدلة والعلاقات');
  console.log('  بلا مرجع دليل: ' + report.stats.missingEvidence + ' من ' + all.length);
  console.log('  علاقات مستنتجة: ' + report.stats.inferredRelations + ' · موثّقة: ' + report.stats.documentedRelations + ' · غير متحققة: ' + report.stats.unverifiedRelations);
  console.log('  علاقات بطرف مفقود: ' + report.errors.filter(e => /طرف غير موجود/.test(e)).length);

  console.log('\n6) أسباب الحجب (أول 10)');
  const reasons = group(all.filter(r => !policy.isPublicEligible(r)), r => policy.reason(r));
  table(Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 10), ['السبب', 'العدد']);

  console.log('\n7) التغطية حسب اللعبة (أهداف معرفة)');
  const byGame = {};
  packages.objectives.forEach(o => (o.gameIds || [o.domain]).forEach(g => {
    byGame[g] = byGame[g] || { objectives: 0, facts: 0 };
    byGame[g].objectives += 1;
  }));
  packages.facts.forEach(f => (f.skillIds || []).forEach(sid => {
    const domain = sid.replace('skill-', '');
    if (byGame[domain]) byGame[domain].facts += 1;
  }));
  table(Object.keys(byGame).sort().map(game => [game, byGame[game].objectives, byGame[game].facts]), ['اللعبة/المجال', 'أهداف', 'حقائق مرتبطة']);

  console.log('\n8) الفجوات المعلنة');
  console.log('  • لا سجل بحالة approved: لا مراجع بشري مسجّل بعد، كل المحتوى المتاح demo-approved أو review.');
  console.log('  • لا سيناريو (scenario) بعد: الموجّه والمهندس يبنيان وقت التشغيل بلا عقد سيناريو معرفي.');
  console.log('  • لا علاقة ديوي موثّقة في البيانات العامة: الأرشيف المصدر غير مصرّح بنشره.');
  console.log('  • definitions في حالة review لذلك لا تدخل تحديًا مُقيَّمًا حتى المراجعة.');

  if (report.errors.length) {
    console.log('\nأخطاء بنيوية (' + report.errors.length + '):');
    report.errors.slice(0, 10).forEach(e => console.log('  ! ' + e));
    process.exitCode = 1;
  }
}

main().catch(err => {
  console.error('انهيار التقرير: ' + (err && err.stack || err));
  process.exitCode = 1;
});
