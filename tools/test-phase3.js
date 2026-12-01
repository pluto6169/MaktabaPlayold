#!/usr/bin/env node
/* ============================================================
   test-phase3.js — اختبارات توليد الألعاب (Phase 3)
   يشغّل 100 بذرة لكل مولّد حيث ينطبق، ويفحص الحتمية والحدود.
   التشغيل: node tools/test-phase3.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const results = [];
const queue = [];

function test(name, fn) {
  queue.push({ name, fn });
}

/* ── بيئة نافذة مصغّرة لمحمّلات المتصفح (مع fetch محلي للسجل المركزي) ── */
function makeWindow(files) {
  const sandbox = { console: { log() {}, warn() {}, error() {} }, Promise, URL };
  sandbox.window = sandbox;
  sandbox.location = { search: '', href: 'http://localhost/' };
  sandbox.setTimeout = () => 0;
  sandbox.clearTimeout = () => {};
  sandbox.document = { currentScript: null };
  sandbox.fetch = function (url) {
    const clean = String(url).replace('http://localhost/', '').split('?')[0];
    const file = path.join(ROOT, decodeURIComponent(clean));
    return Promise.resolve(fs.existsSync(file)
      ? { ok: true, status: 200, text: () => Promise.resolve(fs.readFileSync(file, 'utf8')) }
      : { ok: false, status: 404, text: () => Promise.resolve('') });
  };
  vm.createContext(sandbox);
  files.forEach(file => {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  });
  return sandbox;
}

const CONTENT_FILES = [
  'assets/js/content/content-policy.js',
  'assets/js/content/content-index.js',
  'assets/js/content/content-registry.js'
];

const W = makeWindow(CONTENT_FILES.concat([
  'data/library-terms.js',
  'assets/js/learning/matching-generator.js',
  'assets/js/learning/notation-order.js',
  'assets/js/learning/term-generator.js',
  'assets/js/learning/patron-generator.js',
  'assets/js/learning/marc-generator.js'
]));

const Tycoon = require('../assets/js/learning/tycoon-engine.js');
const Notation = require('../assets/js/learning/notation-order.js');

/* ═══ 1) ترتيب أرقام التصنيف كنصوص ═══ */
test('1. مقارن التصنيف: أصفار بادئة، كسور، لواحق، رفض الخلط', () => {
  const order = Notation.sort(['025.431', '26', '025.4', '025', '025.43']);
  assert.deepEqual(order, ['025', '025.4', '025.43', '025.431', '26']);

  assert.equal(Notation.compare('025', '25'), 0);
  assert.equal(Notation.compare('025.40', '025.4'), 0);
  assert.ok(Notation.compare('099', '100') < 0);
  assert.equal(Notation.mainClass('813.54 AB'), 813);
  assert.equal(Notation.mainClass('025.431'), 25);

  const parsed = Notation.parse('813.54 AB12');
  assert.equal(parsed.standard, false, 'اللاحقة المحلية يجب أن تُعلن غير قياسية');
  assert.equal(Notation.sameScheme(['813', '813.54']), true);
  assert.equal(Notation.sameScheme(['813', 'AB-12']), false);
});

/* ═══ 2) ألواح المطابقة: توليد فعلي لكل المستويات ═══ */
test('2. المطابقة: 180 لوحًا من السجل المركزي، بلا أزواج مكررة ولا محتوى غير مؤهل', async () => {
  await W.MPMatch.prepare();
  let boards = 0;
  const modesSeen = new Set();
  for (let level = 1; level <= 3; level++) {
    for (let seed = 1; seed <= 60; seed++) {
      W.MPMatch.resetSession('t' + level + '-' + seed);
      const board = W.MPMatch.buildBoard({ level, seed: 't' + level + '-' + seed });
      assert.equal(board.insufficient, false, 'لوح ناقص عند المستوى ' + level + ' بذرة ' + seed + ': ' + board.reason);
      boards++;
      modesSeen.add(board.mode);
      assert.equal(board.source, 'central', 'اللوح لم يُبنَ من السجل المركزي');
      assert.equal(board.mode, 'label', 'التعريفات والأمثلة غير مؤهلة: النمط المتاح هو label');
      if (board.requestedMode === 'label') {
        assert.equal(board.adjustedMode, false, 'النمط label متاح فلا داعي لتبديله');
      } else {
        assert.equal(board.adjustedMode, true, 'يجب إعلان تبديل النمط بدل تقديم تعريف غير معتمد');
        assert.ok(board.modeNote && board.modeNote.length > 10, 'لا يوجد تفسير لتبديل النمط');
      }
      assert.ok(board.pairs.length >= 3);
      const ids = board.pairs.map(p => p.id);
      assert.equal(new Set(ids).size, ids.length, 'معرّفات مكررة داخل اللوح');
      const leftTexts = board.left.map(x => x.text);
      const rightTexts = board.right.map(x => x.text);
      assert.equal(new Set(leftTexts).size, leftTexts.length, 'طرف أيسر مكرر');
      assert.equal(new Set(rightTexts).size, rightTexts.length, 'طرف أيمن مكرر');
      board.pairs.forEach(pair => {
        assert.ok(board.left.some(x => x.id === pair.id && x.text === pair.left));
        assert.ok(board.right.some(x => x.id === pair.id && x.text === pair.right));
        assert.ok(pair.left !== pair.right, 'طرفان متطابقان');
        assert.ok(pair.evidence && pair.evidence.label, 'لا مصدر للزوج ' + pair.id);
        assert.ok(['term-definition', 'term-example', 'term-label'].indexOf(pair.relation) > -1);
        assert.equal(pair.contentStatus, 'demo-approved', 'حالة السجل غير محفوظة في الزوج');
        assert.ok(['original', 'licensed', 'public_domain', 'synthetic_public_domain'].indexOf(pair.rightsStatus) > -1,
          'حقوق غير مؤهلة في الزوج: ' + pair.rightsStatus);
        assert.ok(pair.rightRecordId, 'لا معرّف سجل للطرف الأيمن');
      });
    }
  }
  assert.equal(boards, 180);
  assert.equal(modesSeen.size, 1, 'لا يوجد إلا نمط واحد مؤهل حاليًا (label)');
});

/* ═══ 3) الحتمية ومنع التكرار ═══ */
test('3. المطابقة: نفس البذرة تعيد اللوح، والجلسة لا تكرر الأزواج', async () => {
  await W.MPMatch.prepare();
  W.MPMatch.resetSession('det');
  const a = W.MPMatch.buildBoard({ level: 1, seed: 'det' });
  W.MPMatch.resetSession('det');
  const b = W.MPMatch.buildBoard({ level: 1, seed: 'det' });
  assert.deepEqual(a.pairs.map(p => p.id), b.pairs.map(p => p.id));
  assert.deepEqual(a.left.map(x => x.text), b.left.map(x => x.text));

  W.MPMatch.resetSession('anti');
  const seen = new Set();
  let repeats = 0;
  for (let i = 0; i < 3; i++) {
    const board = W.MPMatch.buildBoard({ level: 1, seed: 'anti' });
    if (board.insufficient) break;
    board.pairs.forEach(p => {
      if (seen.has(p.id)) repeats++;
      seen.add(p.id);
    });
  }
  assert.equal(repeats, 0, 'تكرار زوج داخل الجلسة');
});

/* ═══ 4) نقص المحتوى يُعلن ولا يعود لبنك ثابت ═══ */
test('4. المطابقة: نقص المحتوى يعيد حالة insufficient صريحة', async () => {
  const empty = makeWindow(['assets/js/learning/matching-generator.js']);
  const status = await empty.MPMatch.prepare({ bundle: { terms: [], byConcept: {}, diagnostics: null } });
  assert.equal(status.ready, true);
  const board = empty.MPMatch.buildBoard({ level: 1, seed: 1 });
  assert.equal(board.insufficient, true);
  assert.ok(board.reason && board.available === 0);
  assert.equal(board.source, 'central');
  const notReady = makeWindow(['assets/js/learning/matching-generator.js']);
  const board2 = notReady.MPMatch.buildBoard({ level: 1, seed: 1 });
  assert.equal(board2.insufficient, true, 'لا توليد قبل تحميل السجل المركزي');
});

/* ═══ 5) محرك Tycoon: حتمية وشروط وحالات مستحيلة ═══ */
function runSim(seed, months) {
  const session = Tycoon.createSession(seed);
  const state = {
    budget: 10000, quality: 40, satisfaction: 70, collections: 500, score: 0,
    mapCells: ['loan', 'reference', 'digital', 'manuscript'],
    staff: { cataloger: true, reference: true, archivist: true },
    database: 1
  };
  const events = [];
  for (let m = 0; m < months; m++) {
    const event = Tycoon.pick(session, state);
    if (!event) continue;
    events.push(event.id);
    const choice = event.choices[m % event.choices.length];
    const outcome = Tycoon.resolve(session, event, choice.id, state);
    assert.equal(outcome.ok, true);
    const fx = outcome.applied || {};
    state.budget = Math.max(0, state.budget + (fx.budget || 0));
    state.quality = Math.max(0, Math.min(100, state.quality + (fx.quality || 0)));
    state.satisfaction = Math.max(0, Math.min(100, state.satisfaction + (fx.satisfaction || 0)));
    state.collections = Math.max(0, state.collections + (fx.collections || 0));
    state.score = Math.max(0, state.score + (fx.score || 0));
    Tycoon.tick(session).forEach(p => {
      const d = p.effects || {};
      state.budget = Math.max(0, state.budget + (d.budget || 0));
      state.quality = Math.max(0, Math.min(100, state.quality + (d.quality || 0)));
      state.satisfaction = Math.max(0, Math.min(100, state.satisfaction + (d.satisfaction || 0)));
      state.collections = Math.max(0, state.collections + (d.collections || 0));
    });
    assert.deepEqual(Tycoon.invariants(state), [], 'حالة مستحيلة بعد الشهر ' + m + ' بذرة ' + seed);
  }
  return { session, state, events };
}

test('5. Tycoon: 100 بذرة × 24 شهرًا، بلا حالات مستحيلة وقرارات مؤجلة', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const run = runSim(seed, 24);
    assert.ok(run.events.length > 0, 'لا أحداث في بذرة ' + seed);
    assert.ok(run.session.history.length > 0);
  }
});

test('6. Tycoon: حتمية المحرك وشروط الأحداث', () => {
  const a = runSim(42, 18);
  const b = runSim(42, 18);
  assert.deepEqual(a.events, b.events, 'نفس البذرة يجب أن تعطي نفس تسلسل الأحداث');

  const noDigital = {
    budget: 10000, quality: 50, satisfaction: 60, collections: 300, score: 0,
    mapCells: ['loan'], staff: {}, database: 0
  };
  const pool = Tycoon.available(noDigital);
  assert.ok(pool.length > 0);
  assert.ok(!pool.some(e => e.id === 'electricity'), 'عطل رقمي بلا معمل رقمي');
  assert.ok(!pool.some(e => e.id === 'flood'), 'تسريب بلا مخزن/مخطوطات');

  const session = Tycoon.createSession('deb');
  const flood = Tycoon.EVENTS.filter(e => e.id === 'flood')[0];
  const outcome = Tycoon.resolve(session, flood, 'document-later', { budget: 5000, quality: 50, satisfaction: 60, collections: 400 });
  assert.equal(outcome.ok, true);
  assert.ok(session.pending.length === 1, 'لم يُسجّل الأثر المؤجل');
  const due = Tycoon.tick(session).concat(Tycoon.tick(session));
  assert.equal(due.length, 1, 'الأثر المؤجل لم يُطبَّق في موعده');
  assert.ok(outcome.competencyLabel && outcome.verdict);
  assert.ok(due[0].effects.quality < 0);
});

/* ═══ 7) MARC: قضايا مولّدة وصحيحة وقابلة للفحص ═══ */
test('7. MARC: 100 بذرة، كل قضية صالحة ومعلنة اصطناعية ومتنوعة', () => {
  const families = new Set();
  const titles = new Set();
  for (let seed = 1; seed <= 100; seed++) {
    const cases = W.MPMarc.generateSet({ seed });
    assert.ok(cases.length >= 6, 'قضايا قليلة في بذرة ' + seed);
    cases.forEach(c => {
      const check = W.MPMarc.validateCase(c);
      assert.equal(check.valid, true, 'قضية غير صالحة ' + c.id + ': ' + check.errors.join(' / '));
      assert.equal(c.synthetic, true);
      assert.ok(c.why && c.source && c.source.url, 'قضية بلا تبرير/مصدر');
      families.add(String(c.id).replace(/^mx-/, '').replace(/-\d+$/, ''));
      titles.add(JSON.stringify(c.record));
      const answered = W.MPMarc.checkAnswer(c, c.expected);
      assert.equal(answered.correct, true, 'الإجابة المتوقعة لا تُقبل: ' + c.id);
    });
  }
  assert.ok(families.size >= 5, 'عائلات قضايا غير متنوعة: ' + Array.from(families).join(','));
  assert.ok(titles.size > 20, 'التسجيلات الاصطناعية مكررة أكثر من اللازم');
});

test('8. MARC: الخطأ المقصود يُكتشف، والتسجيلة السليمة لا تُعلَّم خطأً', () => {
  const cases = W.MPMarc.generateSet({ seed: 7 });
  const sample = cases.find(c => c.fix && c.fix.tag);
  assert.ok(sample);
  const tampered = JSON.parse(JSON.stringify(sample));
  (tampered.record || []).forEach(f => { delete f.bad; });
  if (tampered.id.indexOf('264-missing') < 0) {
    assert.equal(W.MPMarc.validateCase(tampered).valid, false, 'تسجيلة سليمة بلا خطأ عُدّت صالحة');
  }
});

/* ═══ 9) المستفيدون: خرائط الأقسام والاستيضاح ═══ */
test('9. المستفيدون: 100 بذرة، القسم يطابق الحاجة والاستيضاح مُقيَّم', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const pool = W.MPPatrons.buildPool(10, { seed });
    assert.ok(pool.length >= 4);
    pool.forEach(patron => {
      assert.equal(patron.zone, W.MPPatrons.NEEDS[patron.need].zone, 'قسم خاطئ للحاجة ' + patron.need);
      assert.equal(patron.rubric.correctZone, patron.zone);
      assert.equal(patron.rubric.needsClarification, patron.clarity !== 'clear');
      assert.ok(patron.phrases.length === 3 && patron.synthetic === true);
      assert.ok(patron.conceptId, 'لا مفهوم مرتبط بطلب المستفيد');
    });
  }
  const a = W.MPPatrons.compose({ seed: 5, need: 'search', clarity: 'vague' });
  const b = W.MPPatrons.compose({ seed: 5, need: 'search', clarity: 'vague' });
  assert.deepEqual(a, b, 'التركيب غير حتمي');
  assert.equal(a.rubric.needsClarification, true);
});

/* ═══ 10) المصطلحات العربية ═══ */
test('10. المصطلحات: تطبيع عربي، مسافات، تكرار حروف، تلميحات من سجل مؤهل', async () => {
  await W.MPTerms.prepare();
  const n = W.MPTerms.normalize;
  assert.equal(n('أَلْفَاظ'), 'الفاظ');
  assert.equal(n('مكتبـــة'), 'مكتبه');
  assert.equal(n('مستشفى'), 'مستشفي');
  assert.equal(n('مُؤَسَّسَة'), 'موسسه'); /* ؤ→و و ة→ه */
  assert.equal(n('  علم   المعلومات  '), 'علم المعلومات');
  assert.equal(W.MPTerms.sameWord('الفهرسة', 'الفهرسه'), true);

  const round = W.MPTerms.buildRound({ count: 12, seed: 3 });
  assert.ok(round.length >= 4);
  assert.equal(round.source, 'central');
  const words = round.map(q => W.MPTerms.normalize(q.word));
  assert.equal(new Set(words).size, words.length, 'كلمات مكررة في جولة واحدة');
  round.forEach(q => {
    assert.ok(q.hint && q.hint.length > 10, 'لا تلميح من سجل مركزي مؤهل');
    assert.equal(q.hint.indexOf('التعريف المعتمد'), -1, 'تعريف غير معتمد ظهر كتلميح');
    assert.ok(q.conceptId, 'مصطلح بلا معرّف');
    assert.equal(q.contentStatus, 'demo-approved');
    assert.equal(q.usagePolicy, 'public_runtime');
    assert.ok(Array.isArray(q.evidenceRefs) && q.evidenceRefs.length, 'لا مرجع دليل على المصطلح');
  });

  const same = W.MPTerms.buildRound({ count: 12, seed: 3 }).map(q => q.conceptId);
  assert.deepEqual(round.map(q => q.conceptId), same, 'الجولة غير حتمية');

  const empty = makeWindow(['assets/js/learning/term-generator.js']);
  await empty.MPTerms.prepare({ bundle: { terms: [], byConcept: {}, diagnostics: null } });
  const emptyRound = empty.MPTerms.buildRound({ count: 10, seed: 1 });
  assert.equal(emptyRound.length, 0);
  assert.equal(emptyRound.insufficient, true, 'نقص المحتوى يجب أن يكون صريحًا');
  /* قبل التحميل: لا قراءة مباشرة للبنك القديم */
  const notReady = makeWindow(['assets/js/learning/term-generator.js']);
  notReady.LIBRARY_TERMS = [{ id: 'x', ar: 'الفهرسة', def: 'تعريف', level: 1, field: 'cataloging' }];
  const pending = notReady.MPTerms.buildRound({ count: 10, seed: 1 });
  assert.equal(pending.length, 0, 'البنك القديم وحده لا يجعل المصطلح مؤهلًا');
  assert.equal(pending.insufficient, true);
});

/* ═══ 11) لا محتوى محجوب في المولّدات الجديدة ═══ */
test('11. المولّدات الجديدة لا تُنتج محتوى خاصًا أو غير موثّق', async () => {
  await W.MPMatch.prepare();
  W.MPMatch.resetSession('rights');
  for (let level = 1; level <= 3; level++) {
    const board = W.MPMatch.buildBoard({ level, seed: 'rights' + level });
    board.pairs.forEach(p => {
      assert.equal(p.contentStatus, 'demo-approved');
      assert.equal(p.usagePolicy, 'public_runtime');
      assert.ok(['original', 'licensed', 'public_domain', 'synthetic_public_domain'].indexOf(p.rightsStatus) > -1);
      assert.ok(JSON.stringify(p).indexOf('private') < 0);
    });
  }
  const cases = W.MPMarc.generateSet({ seed: 11 });
  cases.forEach(c => assert.equal(JSON.stringify(c).indexOf('private-classification'), -1));
});

/* ── النتيجة ── */
(async () => {
  for (const item of queue) {
    try {
      await item.fn();
      results.push({ name: item.name, ok: true });
      console.log('✓ ' + item.name);
    } catch (err) {
      results.push({ name: item.name, ok: false, err });
      console.error('✗ ' + item.name + '\n    ' + String(err && err.message || err).split('\n').join('\n    '));
    }
  }
  const passed = results.filter(r => r.ok).length;
  const failed = results.length - passed;
  console.log('\nالنتيجة: ' + passed + '/' + results.length + ' ناجح · ' + failed + ' فاشل');
  if (failed) process.exitCode = 1;
})();
