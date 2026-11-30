/* ============================================================
   MaktabaPlay — check-provenance
   كل سجل متاح للعب يجب أن يحمل: مصدرًا معروفًا، وقرار حقوق صريحًا،
   وموضعًا (أو إعلانًا صريحًا بأن الموضع غير محدد).
   التشغيل: node tools/check-provenance.js
   ============================================================ */
'use strict';

const { createSandbox, readJson } = require('./lib/sandbox');

const PACKAGE_FILES = ['skills', 'objectives', 'terms', 'definitions', 'facts', 'rules', 'examples', 'relations'];

let checks = 0;
let failures = 0;
function ok(cond, label) {
  checks++;
  if (cond) return true;
  failures++;
  console.error('  ✗ ' + label);
  return false;
}

function main() {
  const W = createSandbox(['assets/js/content/content-policy.js'], { quiet: true });
  const policy = W.MPContentPolicy;
  const sources = readJson('data/sources.json').sources;

  const all = PACKAGE_FILES.reduce((acc, name) => acc.concat(readJson('data/knowledge/' + name + '.json').records), []);

  const missingSource = [];
  const unknownSource = [];
  const missingLocator = [];
  const unknownRights = [];

  all.forEach(record => {
    const refs = record.evidenceRefs || [];
    if (!refs.length) missingSource.push(record);
    refs.forEach(ref => {
      if (!ref.sourceId) unknownSource.push(record);
      else if (!sources[ref.sourceId]) unknownSource.push(record);
      if (policy.isPublicEligible(record) && !ref.locator && ref.locatorKnown !== false) missingLocator.push(record);
    });
    if (policy.isUnresolved(record.rightsStatus) || record.rightsStatus === 'unknown') unknownRights.push(record);
  });

  console.log('MaktabaPlay — فحص الإسناد والحقوق');
  console.log('السجلات: ' + all.length);
  console.log('  بلا مرجع دليل: ' + missingSource.length + ' (منها ' + missingSource.filter(r => policy.isPublicEligible(r)).length + ' مؤهل للعب)');
  console.log('  مرجع مصدر غير معروف: ' + unknownSource.length);
  console.log('  موضع الدليل معلن غير محدد (locatorKnown=false): ' + all.filter(r => (r.evidenceRefs || []).some(ref => ref.locatorKnown === false)).length);
  console.log('  حقوق غير محسومة: ' + unknownRights.length);

  /* السجلات التي تُقرّر معلومة خارجية تحتاج دليلًا؛ أما بيانات المنهج الأصلية
     (المهارات، الأهداف، التسميات) فتُعلن تأليفها ولا يُختلق لها مصدر خارجي.
     والعلاقة المستنتجة لا دليل لها بطبيعتها؛ الموثّقة وحدها تلزمها الأدلة. */
  const CLAIM_TYPES = ['fact', 'definition', 'rule', 'example'];
  const eligible = all.filter(r => policy.isPublicEligible(r) && CLAIM_TYPES.indexOf(r.recordType) > -1);
  ok(eligible.every(r => (r.evidenceRefs || []).length > 0), 'كل سجل معرفي متاح للعب له مرجع دليل (' + eligible.length + ')');
  ok(all.filter(r => r.recordType === 'skill' || r.recordType === 'objective').every(r => r.rightsStatus === 'original'), 'بيانات المنهج الأصلية معلنة أصلية لا منسوبة لمصدر لم يُراجع');
  ok(eligible.every(r => (r.evidenceRefs || []).every(ref => sources[ref.sourceId])), 'كل مرجع في سجل متاح للعب يُحلّ إلى مصدر');
  ok(eligible.every(r => !policy.isUnresolved(r.rightsStatus) && r.rightsStatus !== 'unknown'), 'كل سجل متاح للعب له قرار حقوق صريح');
  ok(unknownSource.length === 0, 'لا مرجع مصدر مفقود في أي حزمة');
  const relations = all.filter(r => r.recordType === 'relation');
  ok(relations.every(r => r.relationStatus !== 'documented' || (r.evidenceRefs || []).length > 0), 'كل علاقة موثّقة لها دليل');
  ok(relations.every(r => r.relationStatus !== 'inferred' || r.inferenceMethod), 'كل علاقة مستنتجة تعلن طريقة الاستدلال لا دليلًا مزعومًا');

  const noLocator = all.filter(r => (r.evidenceRefs || []).length && r.evidenceRefs.every(ref => !ref.locator && ref.locatorKnown !== false));
  ok(noLocator.length === 0, 'كل مرجع يحدد موضعًا أو يعلن صراحةً أنه غير محدد (' + noLocator.length + ' مخالف)');

  console.log('\n' + (failures ? 'فشل ' + failures + ' من ' + checks : 'نجح كل الفحوص (' + checks + ')'));
  if (failures) process.exitCode = 1;
}

main();
