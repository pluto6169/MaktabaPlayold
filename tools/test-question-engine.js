/* ============================================================
   MaktabaPlay — فحص محرك الأسئلة المحلي
   التشغيل: node tools/test-question-engine.js

   يحمي عطلًا حقيقيًا: كان selectBatch يقبل حالة 'approved' وحدها،
   وكل قضايا محقق MARC21 تُولَّد بحالة 'demo-approved' (الحالة العلنية
   الثانية في content-policy.js)، فكانت تُستبعد كلها ويبدأ اللاعب
   جولة فارغة (0/0) تنتهي فورًا.
   ============================================================ */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'question-engine.js'), 'utf8');
const POLICY = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'content', 'content-policy.js'), 'utf8');

function createStorage() {
  const store = new Map();
  return {
    get length() { return store.size; },
    key(index) { return Array.from(store.keys())[index] || null; },
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(String(key), String(value)); },
    removeItem(key) { store.delete(key); }
  };
}

function load() {
  const sandbox = { localStorage: createStorage(), console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox);
  return sandbox.MPQuestions;
}

function cases() {
  return [
    { id: 'mx-1', level: 1, status: 'demo-approved', conceptId: 'c1', question: 'q1' },
    { id: 'mx-2', level: 1, status: 'demo-approved', conceptId: 'c2', question: 'q2' },
    { id: 'mx-3', level: 2, status: 'approved', conceptId: 'c3', question: 'q3' },
    { id: 'mx-4', level: 2, status: 'draft', conceptId: 'c4', question: 'q4' },
    { id: 'mx-5', level: 3, status: 'candidate', conceptId: 'c5', question: 'q5' }
  ];
}

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ ok: true });
    console.log('  ✓ ' + name);
  } catch (error) {
    results.push({ ok: false });
    console.log('  ✗ ' + name + ' — ' + error.message);
  }
}

console.log('\n1) الحالات العلنية');

check('سياسة المحتوى تعرّف demo-approved كحالة علنية', () => {
  assert.ok(/PUBLIC_STATUS\s*=\s*\[[^\]]*'approved'[^\]]*'demo-approved'/.test(POLICY),
    'قائمة PUBLIC_STATUS لم تعد تضم الحالتين — راجع العقد بين المحرك والسياسة');
});

check('قضايا demo-approved تصل إلى اللاعب', () => {
  const Q = load();
  const batch = Q.selectBatch(cases().filter(c => c.level === 1), { gameId: 'detective-l1', count: 9 });
  assert.equal(batch.length, 2, 'جولة فارغة: لم تُختر أي قضية');
  assert.ok(batch.every(c => c.status === 'demo-approved'));
});

check('المحتوى غير العلني يبقى مستبعدًا', () => {
  const Q = load();
  const batch = Q.selectBatch(cases(), { gameId: 'detective-l2', count: 9 });
  const ids = batch.map(c => c.id);
  assert.equal(ids.indexOf('mx-4'), -1, 'مسودة وصلت إلى اللاعب');
  assert.equal(ids.indexOf('mx-5'), -1, 'مرشّح غير معتمد وصل إلى اللاعب');
  assert.ok(ids.indexOf('mx-3') > -1, 'محتوى approved لم يصل إلى اللاعب');
});

check('طلب صريح لتجاهل الحالة ما زال يعمل', () => {
  const Q = load();
  const batch = Q.selectBatch(cases(), { gameId: 'studio', count: 9, approvedOnly: false });
  assert.equal(batch.length, 5);
});

console.log('\n2) السلوك التكيّفي');

check('العدد المطلوب لا يتجاوز المتاح', () => {
  const Q = load();
  const batch = Q.selectBatch(cases().filter(c => c.status === 'demo-approved'), { gameId: 'g', count: 5 });
  assert.equal(batch.length, 2);
});

check('التعرض المتكرر لا يُفرغ الجولة', () => {
  const Q = load();
  const pool = cases().filter(c => c.status === 'demo-approved');
  const first = Q.selectBatch(pool, { gameId: 'g2', count: 2 });
  Q.markExposed('g2', first.map(c => c.id));
  const second = Q.selectBatch(pool, { gameId: 'g2', count: 2 });
  assert.equal(second.length, 2, 'الجولة الثانية فارغة بعد استنفاد البنك');
});

const failed = results.filter(r => !r.ok).length;
console.log('\nالنتيجة: ' + (results.length - failed) + '/' + results.length + ' ناجح');
if (failed) {
  console.log('فشل ' + failed + ' فحصًا.');
  process.exit(1);
}
console.log('كل فحوص محرك الأسئلة نجحت.');
