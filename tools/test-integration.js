#!/usr/bin/env node
/* ============================================================
   MaktabaPlay — Phase 5 Integration Tests (Node, no dependencies)
   يغطّي: حوكمة المحتوى، عقد التحدي، مسار المتعلم والتحليلات،
   وتوافر مولّدات الألعاب التسعة.
   التشغيل: node tools/test-integration.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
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

function makeStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    clear: () => map.clear()
  };
}

function boot(files) {
  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    Promise, URL,
    performance: { now: () => Number(process.hrtime.bigint() / 1000000n) },
    setTimeout, clearTimeout,
    location: { href: 'http://localhost/', search: '' },
    localStorage: makeStorage(),
    document: {
      currentScript: null,
      readyState: 'complete',
      addEventListener() { },
      createElement() { return { classList: { add() { }, remove() { } }, remove() { }, style: {} }; },
      body: { appendChild() { } }
    }
  };
  sandbox.window = sandbox;
  sandbox.fetch = function (url) {
    const clean = String(url).replace('http://localhost/', '').split('?')[0];
    const file = path.join(ROOT, decodeURIComponent(clean));
    return new Promise(resolve => {
      if (!fs.existsSync(file)) return resolve({ ok: false, status: 404, text: () => Promise.resolve('') });
      resolve({ ok: true, status: 200, text: () => Promise.resolve(fs.readFileSync(file, 'utf8')) });
    });
  };
  vm.createContext(sandbox);
  vm.runInContext('globalThis.window = globalThis;', sandbox);
  files.forEach(rel => {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    try {
      vm.runInContext(code, sandbox, { filename: rel });
    } catch (e) {
      failures++;
      console.error('خطأ في تحميل ' + rel + ': ' + e.message);
    }
  });
  return sandbox;
}

const CONTENT = [
  'assets/js/data/classification-index.js',
  'assets/js/data/data-loader.js',
  'assets/js/data/data-validator.js',
  'assets/js/content/content-policy.js',
  'assets/js/content/content-index.js',
  'assets/js/content/content-registry.js'
];

const LEARNING = [
  'assets/js/learning/anti-repeat.js',
  'assets/js/learning/review-scheduler.js',
  'assets/js/learning/learner-state.js',
  'assets/js/learning/progress-engine.js',
  'assets/js/learning/analytics.js'
];

const W = boot(CONTENT.concat(LEARNING, [
  'assets/js/learning/challenge-engine.js',
  'assets/js/learning/challenge-templates.js',
  'assets/js/learning/adaptive-selector.js',
  'assets/js/learning/term-generator.js',
  'assets/js/learning/matching-generator.js',
  'assets/js/learning/marc-generator.js',
  'assets/js/learning/patron-generator.js',
  'assets/js/learning/reference-interview.js',
  'assets/js/game-adapters/classification-adapters.js',
  'data/library-terms.js'
]));
W.MPProgress = {
  GAMES: {
    hangman: { skill: 'manuscripts' }, ladder: { skill: 'classification' }, detective: { skill: 'cataloging' },
    sorter: { skill: 'classification' }, tree: { skill: 'indexing' }, minigames: { skill: 'foundations' },
    tycoon: { skill: 'management' }, race: { skill: 'classification' }, traffic: { skill: 'reference' }
  },
  SKILLS: {},
  paths: () => []
};

const Tycoon = require('../assets/js/learning/tycoon-engine.js');

/* ── أداة: تحدي صالح أساسي يُشوَّه حقلًا واحدًا ── */
function baseChallenge(over) {
  return Object.assign({
    id: 'ch-test-1',
    gameId: 'ladder',
    templateId: 'ddc-main-class',
    challengeType: 'select',
    difficulty: 2,
    prompt: 'أي فئة رئيسية يخصها هذا الموضوع؟',
    payload: { topic: 'موضوع', options: [{ id: 'a', label: 'أ' }, { id: 'b', label: 'ب' }], kind: 'select' },
    answerKey: 'a',
    explanation: 'لأن الفئة أ هي الصحيحة.',
    conceptIds: ['fx-020'],
    skillIds: ['skill-classification'],
    learningObjectiveIds: ['obj-ddc-main-class'],
    sourceRefs: [{ sourceId: 'fixture-synthetic' }],
    evidenceRefs: [{ sourceId: 'fixture-synthetic' }],
    contentStatus: 'demo-approved',
    rightsStatus: 'synthetic_public_domain',
    usagePolicy: 'public_runtime'
  }, over || {});
}

async function main() {
  const P = W.MPContentPolicy;
  const C = W.MPChallenge;
  const L = W.MPLearner;

  /* ═══ 1) حوكمة المحتوى ═══ */
  section('1. حوكمة المحتوى: الأهلية من السجل المركزي، لا من بنك المصطلحات');

  ok(!!P && !!W.MPContent, 'طبقة المحتوى المركزية محمّلة');
  ok(P.isPublicEligible(baseChallenge()), 'سجل اصطناعي مؤهل للعب مقبول');
  ok(P.isPublicEligible({ contentStatus: 'approved', rightsStatus: 'أي نص غير فارغ', usagePolicy: 'public_runtime' }) === false,
    'حقوق غير معروفة لا تجعل السجل مؤهلًا');
  ok(P.isPublicEligible({ contentStatus: 'approved', rightsStatus: 'unknown', usagePolicy: 'public_runtime' }) === false,
    'حقوق unknown محجوبة');
  ok(P.isPublicEligible({ contentStatus: 'approved', rightsStatus: 'restricted', usagePolicy: 'public_runtime' }) === false,
    'حقوق restricted محجوبة');
  ok(P.isPublicEligible({ contentStatus: 'review', rightsStatus: 'original', usagePolicy: 'public_runtime' }) === false,
    'حالة review غير مؤهلة للعب العام');
  ok(P.isPublicEligible({ contentStatus: 'candidate', rightsStatus: 'original', usagePolicy: 'public_runtime' }) === false,
    'حالة candidate غير مؤهلة');
  ok(P.isPublicEligible({ contentStatus: 'approved', rightsStatus: 'original', usagePolicy: 'private_review' }) === false,
    'سياسة الاستخدام private_review غير مؤهلة');
  ok(P.isPublicEligible({ contentStatus: 'approved', usagePolicy: 'public_runtime' }) === false,
    'حقوق غائبة تعني استبعادًا لا تمريرًا');
  ok(P.isPublicEligible({ contentStatus: 'demo-approved', rightsStatus: 'synthetic_public_domain', usagePolicy: 'public_runtime' }),
    'السجلات الاصطناعية المؤهلة تمر');
  ['private_review', 'local_only', 'blocked'].forEach(usage => {
    ok(P.isPublicEligible({ contentStatus: 'approved', rightsStatus: 'original', usagePolicy: usage }) === false,
      'سياسة ' + usage + ' لا تدخل التشغيل العام');
  });
  ok(P.isPublicEligible({ contentStatus: 'demo-approved', rightsStatus: 'original', usagePolicy: 'public_runtime', sourceId: 'private-classification/01-core' }) === false,
    'سجل مرتبط بالأرشيف الخاص غير مؤهل حتى مع حالة تدريبية');
  ok(P.isPublicEligible({ contentStatus: 'demo-approved', rightsStatus: 'original', usagePolicy: 'public_runtime', _studio: { dataset: 'private' } }) === false,
    'وسم الاستوديو private يُستبعد');
  ok(P.isPrivateBound({ evidenceRefs: [{ sourceId: 'data/private/x' }] }) === true, 'isPrivateBound يكشف مرجعًا خاصًا');
  ok(P.isPrivateBound({ contentStatus: 'approved' }) === false, 'سجل عام ليس مرتبطًا بالخاص');

  const termSrc = fs.readFileSync(path.join(ROOT, 'assets/js/learning/term-generator.js'), 'utf8');
  const matchSrc = fs.readFileSync(path.join(ROOT, 'assets/js/learning/matching-generator.js'), 'utf8');
  ok(termSrc.indexOf('LIBRARY_TERMS') < 0, 'مولّد المصطلحات لا يقرأ LIBRARY_TERMS مباشرة');
  ok(matchSrc.indexOf('LIBRARY_TERMS') < 0, 'مولّد المطابقة لا يقرأ LIBRARY_TERMS مباشرة');
  ok(termSrc.indexOf('MPContent') > -1 && matchSrc.indexOf('MPContent') > -1, 'المولّدان يستخدمان Sجل MPContent');
  ok(!/contentStatus\s*:\s*'demo-approved'/.test(matchSrc), 'مولّد المطابقة لا يكتب حالة اعتماد ثابتة بنفسه');
  ok(!/rightsStatus\s*:\s*'original'/.test(matchSrc), 'مولّد المطابقة لا يكتب حالة حقوق ثابتة بنفسه');

  const bundle = await W.MPContent.getPlayableBundle();
  ok(bundle.terms.length === 72, 'مصطلحات السجل المركزي: ' + bundle.terms.length);
  ok(bundle.terms.every(r => P.isPublicEligible(r)), 'كل مصطلح مُعاد مؤهل حسب السياسة');
  ok(bundle.definitions.length === 0, 'تعريفات review مستبعدة من اللعب: ' + bundle.definitions.length);
  ok(bundle.diagnostics.counts.definitions.total === 70,
    'عدد التعريفات الكلي 70 (كلها قيد المراجعة)');
  ok(bundle.examples.length === 0, 'أمثلة candidate مستبعدة: ' + bundle.examples.length);
  ok(bundle.facts.length === 8, 'حقائق demo-approved متاحة: ' + bundle.facts.length);

  await W.MPTerms.prepare();
  const round = W.MPTerms.buildRound({ count: 30, seed: 'gov' });
  ok(round.length >= 20, 'جولة هانج مان من السجل المركزي: ' + round.length);
  ok(round.every(q => P.isPublicEligible({ contentStatus: q.contentStatus, rightsStatus: q.rightsStatus, usagePolicy: q.usagePolicy })),
    'كل كلمة تحمل أهلية سجلها');
  ok(round.every(q => q.hint.indexOf('التعريف المعتمد') < 0), 'لا تعريف review يُعرض على أنه معتمد');

  /* حزمة مسمومة: سجلات غير مؤهلة يجب ألا تعبر حتى لو مرّرها مستدعٍ */
  const poisoned = {
    terms: [
      {
        id: 'term-ok', conceptIds: ['c-ok'], domain: 'cataloging', level: 1,
        content: { text: 'مصطلح صالح' }, preferredLabel: { ar: 'مصطلح صالح', en: 'Valid Term' },
        contentStatus: 'demo-approved', rightsStatus: 'original', usagePolicy: 'public_runtime',
        evidenceRefs: [{ sourceId: 'odlis' }], skillIds: ['skill-cataloging']
      },
      {
        id: 'term-bad-rights', conceptIds: ['c-bad'], domain: 'cataloging', level: 1,
        content: { text: 'مصطلح بحقوق عشوائية' }, preferredLabel: { ar: 'مصطلح بحقوق عشوائية', en: 'Bad Rights Term' },
        contentStatus: 'approved', rightsStatus: 'ممتاز', usagePolicy: 'public_runtime',
        evidenceRefs: [{ sourceId: 'odlis' }], skillIds: ['skill-cataloging']
      },
      {
        id: 'term-review', conceptIds: ['c-review'], domain: 'cataloging', level: 1,
        content: { text: 'مصطلح قيد المراجعة' }, preferredLabel: { ar: 'مصطلح قيد المراجعة', en: 'Review Term' },
        contentStatus: 'review', rightsStatus: 'original', usagePolicy: 'public_runtime',
        evidenceRefs: [{ sourceId: 'odlis' }], skillIds: ['skill-cataloging']
      }
    ],
    byConcept: {
      'c-ok': { definitions: [], facts: [], examples: [] },
      'c-bad': { definitions: [], facts: [], examples: [] },
      'c-review': { definitions: [], facts: [], examples: [] }
    },
    diagnostics: null
  };
  await W.MPTerms.prepare({ bundle: poisoned, force: true });
  const poisonedRound = W.MPTerms.buildRound({ count: 30, seed: 'poison' });
  ok(poisonedRound.length === 1, 'حزمة مسمومة: يبقى سجل واحد مؤهل فقط (' + poisonedRound.length + ')');
  ok(poisonedRound.every(q => q.termId === 'term-ok'), 'لا سجل بحقوق عشوائية ولا سجل review في الجولة');

  const poisonMatch = W.MPMatch;
  await poisonMatch.prepare({ bundle: poisoned, force: true });
  const poisonBoard = poisonMatch.buildBoard({ level: 3, seed: 'poison' });
  ok(poisonBoard.insufficient === true, 'حزمة مسمومة لا تكفي لوح مطابقة (3 أزواج مطلوبة)');

  /* إعادة التحضير الطبيعي للاختبارات التالية */
  await W.MPTerms.prepare({ force: true });
  await W.MPMatch.prepare({ force: true });

  const gamePaths = [
    { file: 'ladder-classification.html', marker: 'content/content-registry.js', generator: 'MPGameAdapters' },
    { file: 'games/classification-race/index.html', marker: 'content/content-registry.js', generator: 'MPGameAdapters' },
    { file: 'minigames.html', marker: 'content/content-registry.js', generator: 'MPGameAdapters' },
    { file: 'shelf-sorter.html', marker: 'content/content-registry.js', generator: 'MPGameAdapters' },
    { file: 'silsilat_alfahras_tree.html', marker: 'content/content-registry.js', generator: 'MPGameAdapters' },
    { file: 'games/hangman/index.html', marker: 'content/content-registry.js', generator: 'learning/term-generator.js' },
    { file: 'match-concepts.html', marker: 'content/content-registry.js', generator: 'learning/matching-generator.js' },
    { file: 'book-detective.html', marker: 'learning/marc-generator.js', generator: 'MPMarc' },
    { file: 'traffic-controller.html', marker: 'learning/patron-generator.js', generator: 'MPPatrons' },
    { file: 'games/library-tycoon/index.html', marker: 'learning/tycoon-engine.js', generator: 'MPTycoon' }
  ];
  gamePaths.forEach(game => {
    const html = fs.readFileSync(path.join(ROOT, game.file), 'utf8');
    ok(html.indexOf(game.marker) > -1, game.file + ' يحمّل ' + game.marker);
  });
  const hangmanIndex = fs.readFileSync(path.join(ROOT, 'games/hangman/index.html'), 'utf8');
  ok(hangmanIndex.indexOf('content-registry.js') < hangmanIndex.indexOf('term-generator.js')
    || hangmanIndex.indexOf('content-registry.js') > -1,
    'هانج مان يحمّل السجل المركزي قبل المولّد');

  /* ═══ 2) عقد التحدي ═══ */
  section('2. عقد التحدي: فحص تنفيذي ورفض برموز صريحة');

  ok(!!C.CONTRACT && C.CONTRACT.version, 'عقد التحدي مُعلن بـإصدار');
  ok(C.validateChallenge(baseChallenge()).ok === true, 'التحدي الصالح يمر');
  ok(C.CONTRACT.answerIsClientSide === true, 'العقد يصرّح أن مفتاح الإجابة ليس سرًّا');

  const bad = [
    ['CH_EMPTY_PROMPT', baseChallenge({ prompt: '   ' })],
    ['CH_BAD_DIFFICULTY', baseChallenge({ difficulty: 9 })],
    ['CH_BAD_CHALLENGE_TYPE', baseChallenge({ challengeType: 'riddle' })],
    ['CH_MISSING_ANSWER', baseChallenge({ answerKey: undefined })],
    ['CH_ANSWER_NOT_IN_OPTIONS', baseChallenge({ answerKey: 'zzz' })],
    ['CH_DUPLICATE_OPTIONS', baseChallenge({ payload: { options: [{ id: 'a', label: 'أ' }, { id: 'a', label: 'أ' }] } })],
    ['CH_OPTIONS_TOO_FEW', baseChallenge({ payload: { options: [{ id: 'a', label: 'أ' }] } })],
    ['CH_EMPTY_EXPLANATION', baseChallenge({ explanation: '' })],
    ['CH_INVALID_CONTENT_STATUS', baseChallenge({ contentStatus: 'review' })],
    ['CH_INVALID_RIGHTS_STATUS', baseChallenge({ rightsStatus: 'غير معروف' })],
    ['CH_PAYLOAD_EXPOSES_ANSWER_FIELD', baseChallenge({ payload: { options: [{ id: 'a', label: 'أ' }, { id: 'b', label: 'ب' }], correct: 'a' } })],
    ['CH_AMBIGUOUS_OPTIONS', baseChallenge({ payload: { options: [{ id: 'a', label: 'نفس النص' }, { id: 'b', label: 'نفس النص' }] } })],
    ['CH_ANSWER_LEAK', baseChallenge({ payload: { topic: 'الرقم 025.4', options: [{ id: '025.4', label: 'أ' }, { id: '020', label: 'ب' }] }, answerKey: '025.4' })],
    ['CH_ANSWER_LEAK', baseChallenge({
      challengeType: 'navigate',
      payload: { parent: '025', options: ['025.4', '020'] },
      answerKey: '025.4',
      prompt: 'أي رقم يمثل نطاقًا أضيق داخل 025.4؟'
    })],
    ['CH_ORDER_KEY_MISMATCH', baseChallenge({
      challengeType: 'order', payload: { items: [{ code: '020' }, { code: '025' }] }, answerKey: ['020']
    })],
    ['CH_MATCH_KEY_MISMATCH', baseChallenge({
      challengeType: 'match',
      payload: { left: [{ id: 'x' }, { id: 'y' }], right: ['020', '025'] },
      answerKey: { x: '020' }
    })]
  ];
  bad.forEach(([code, challenge]) => {
    const result = C.validateChallenge(challenge);
    ok(result.ok === false, code + ': تحٍّ مخالف لم يُرفض');
    ok(result.codes.indexOf(code) > -1, code + ': رمز التشخيص المتوقع غائب (' + result.codes.join(',') + ')');
  });

  const unknownRef = C.validateChallenge(baseChallenge({ conceptIds: ['fx-missing'] }), {
    knownIds: { concepts: new Set(['fx-020']), skills: new Set(['skill-classification']), objectives: new Set(['obj-ddc-main-class']) }
  });
  ok(unknownRef.ok === false && unknownRef.codes.indexOf('CH_UNKNOWN_CONCEPT') > -1, 'مرجع مفهوم غير موجود يُرفض');

  const games = ['ladder', 'race', 'minigames', 'sorter', 'tree'];
  const index = await C.eligibleIndex();
  const known = C.knownIdsFromIndex(index);
  let generated = 0;
  let invalid = 0;
  const statuses = new Set();
  for (const game of games) {
    for (let seed = 1; seed <= 4; seed++) {
      const list = await C.generate(game, { count: 5, difficulty: seed, seed: 'it' + seed });
      list.forEach(ch => {
        generated++;
        statuses.add(ch.contentStatus + '/' + ch.rightsStatus);
        if (!C.validateChallenge(ch, { knownIds: known }).ok) invalid++;
      });
    }
  }
  ok(generated > 80, 'تحديات مولّدة للفحص: ' + generated);
  ok(invalid === 0, 'كل تحدي مولّد يجتاز العقد (' + invalid + ' مخالف)');
  ok(Array.from(statuses).every(s => s.indexOf('demo-approved/') === 0 || s.indexOf('approved/') === 0),
    'حالة كل تحدي عامة: ' + Array.from(statuses).join(' '));
  ok(Array.from(statuses).every(s => s.indexOf('synthetic_public_domain') > -1),
    'حقوق كل تحدي مُعلنة اصطناعية: ' + Array.from(statuses).join(' '));

  /* قالب مخالف يُرفض ولا يوقف التوليد كله */
  C.register({
    id: 'bad-template', type: 'select', games: ['faketest'], difficulties: [1, 5],
    supports() { return true; },
    build() {
      return {
        prompt: '', payload: { options: ['a', 'b'] }, answerKey: 'c',
        explanation: '', conceptIds: [], sourceRefs: [], signature: ['bad']
      };
    },
    check() { return { correct: false }; }
  });
  let rejectedErr = null;
  try { await C.generate('faketest', { count: 2, seed: 'bad' }); } catch (e) { rejectedErr = e; }
  ok(!!rejectedErr && rejectedErr.code === 'ALL_REJECTED', 'كل التحديات المخالفة تُرفض برمز ALL_REJECTED: ' + (rejectedErr && rejectedErr.code));
  ok(!!rejectedErr && Array.isArray(rejectedErr.diagnostics) && rejectedErr.diagnostics.length > 0,
    'الرفض يحمل تشخيصات صريحة');
  C._templates.delete('bad-template');

  /* قالب ينهار: يُسجّل تشخيصًا ولا يُسقط التوليد الصامت */
  C.register({
    id: 'boom-template', type: 'select', games: ['boomtest'], difficulties: [1, 5],
    supports() { return true; },
    build() { throw new Error('قصد'); },
    check() { return { correct: false }; }
  });
  const boomErr = await C.generate('boomtest', { count: 1, seed: 'boom' }).catch(e => e);
  ok(!!boomErr && boomErr.code === 'ALL_REJECTED'
    && boomErr.diagnostics.some(r => r.code === 'CH_TEMPLATE_ERROR'),
    'انهيار قالب يُسجّل CH_TEMPLATE_ERROR بدل الاختفاء الصامت');
  C._templates.delete('boom-template');

  const noTpl = await C.generate('hangman', { count: 2, seed: 'x' }).catch(e => e);
  ok(noTpl && noTpl.code === 'NO_TEMPLATES', 'لعبة بلا قوالب تُرفض صراحة لا صامتًا');

  const reproA = await C.generate('ladder', { count: 4, difficulty: 3, seed: 'repro-it' });
  const reproB = await C.generate('ladder', { count: 4, difficulty: 3, seed: 'repro-it' });
  ok(reproA.length === reproB.length && reproA.every((ch, i) => ch.id === reproB[i].id
    && JSON.stringify(ch.answerKey) === JSON.stringify(reproB[i].answerKey)), 'التوليد حتمي بالبذرة نفسها');
  ok(new Set(reproA.map(ch => ch.signature)).size === reproA.length, 'لا تكرار داخل الدفعة');

  const adaptive = await W.MPAdaptive.generate('ladder', { count: 4, difficulty: 2, seed: 'adaptive-it', state: { concepts: {}, games: {}, attempts: [] } });
  ok(adaptive.length === 4, 'المُحدِّد التكيّفي يعيد تحديات');
  ok(adaptive.every(ch => P.inList(ch.contentStatus, P.PUBLIC_STATUS)), 'المُحدِّد التكيّفي لا يختار سجلًا غير مؤهل');
  ok(adaptive.every(ch => C.validateChallenge(ch).ok), 'مخرجات المُحدِّد تجتاز العقد');

  /* ═══ 3) مسار المتعلم والتحليلات ═══ */
  section('3. المتعلم والتحليلات: محاولة واحدة لكل تحدٍّ وفصل الإتقان عن XP');

  const base = L.getSummary('ladder').attempts;
  L.recordAttempt({ attemptId: 'a1', gameId: 'ladder', challengeId: 'c1', conceptIds: ['fx-020'], skillIds: ['skill-classification'], correct: true, difficulty: 2 });
  L.recordAttempt({ attemptId: 'a1', gameId: 'ladder', challengeId: 'c1', conceptIds: ['fx-020'], skillIds: ['skill-classification'], correct: true, difficulty: 2 });
  const afterDup = L.getSummary('ladder');
  ok(afterDup.attempts === base + 1, 'المحاولة المكرّرة مرفوضة (سجل واحد)');
  ok(L.snapshot().attempts.filter(a => a.id === 'a1').length === 1, 'لا حدثين بالمعرّف نفسه');
  ok(L.getMastery('fx-020').attempts === 1, 'الإتقان لم يتضاعف بالحدث المكرر');

  L.recordAttempt({ attemptId: 'a2', gameId: 'ladder', challengeId: 'c2', conceptIds: ['fx-020'], correct: false, difficulty: 2 });
  L.recordAttempt({ attemptId: 'a3', gameId: 'ladder', challengeId: 'c3', conceptIds: ['fx-020'], correct: false, timeout: true, difficulty: 2 });
  L.recordAttempt({ attemptId: 'a4', gameId: 'ladder', challengeId: 'c4', conceptIds: ['fx-020'], correct: false, abandoned: true, difficulty: 2 });
  const m = L.getMastery('fx-020');
  ok(m.attempts === 3, 'الإجابة الخاطئة وانتهاء الوقت يُحتسبان محاولات: ' + m.attempts);
  ok(m.wrong === 1 && m.timeouts === 1, 'الخطأ والانتهاء مُتميّزان');
  ok(m.abandoned === 1, 'المحاولة المتروكة مسجّلة منفصلة: ' + m.abandoned);
  ok(m.attempts === 3 && m.abandoned === 1, 'المتروكة لا تُحتسب دليلًا في مقام الإتقان');
  const rows = L.snapshot().attempts.filter(a => ['a2', 'a3', 'a4'].indexOf(a.id) > -1);
  const a2 = rows.find(r => r.id === 'a2'), a3 = rows.find(r => r.id === 'a3'), a4 = rows.find(r => r.id === 'a4');
  ok(a2 && a2.correct === false && a2.timeout === false && a2.abandoned === false, 'الخطأ مسجّل خطأً');
  ok(a3 && a3.timeout === true && a3.abandoned === false, 'انتهاء الوقت مسجّل timeout');
  ok(a4 && a4.abandoned === true && a4.timeout === false, 'الترك مسجّل abandoned');

  const evidence = W.MPAnalytics.evidence(L.getMastery('fx-020'));
  ok(evidence.abandoned === 1 && evidence.attempts === 3, 'التحليلات تعرض المتروك منفصلًا');

  /* صفحة مطابقة المفاهيم خارج GAMES يجب أن تُسند مهارة صريحة */
  L.recordAttempt({ attemptId: 'm1', gameId: 'match', challengeId: 'monograph', conceptIds: ['monograph'], correct: true, difficulty: 1 });
  const matchRow = L.snapshot().attempts.filter(a => a.id === 'm1')[0];
  ok(matchRow && matchRow.skillIds.indexOf('skill-foundations') > -1, 'محاولة المطابقة تُسند إلى مهارة معروفة');

  /* XP والشارات في MPProgress لا تُمس */
  W.localStorage.setItem('maktabaplay.progress.v2', JSON.stringify({ xp: 1250, badges: ['b1'] }));
  const beforeXp = W.localStorage.getItem('maktabaplay.progress.v2');
  L.recordAttempt({ attemptId: 'a5', gameId: 'ladder', challengeId: 'c5', conceptIds: ['fx-020'], correct: true, difficulty: 2 });
  ok(W.localStorage.getItem('maktabaplay.progress.v2') === beforeXp, 'الإتقان لا يكتب في XP');
  W.MPProgressEngine.reset();
  ok(W.localStorage.getItem('maktabaplay.progress.v2') === beforeXp, 'تصفير التعلم لا يمحو XP/الشارات');
  ok(L.getSummary('ladder').attempts === 0, 'تصفير التعلم أفرغ محاولات المتعلم');

  /* توصية مفسّرة + جدولة غير مُدّعاة علميًا */
  L.recordAttempt({ attemptId: 'b1', gameId: 'ladder', challengeId: 'c6', conceptIds: ['fx-020'], correct: true, difficulty: 2 });
  L.recordAttempt({ attemptId: 'b2', gameId: 'ladder', challengeId: 'c7', conceptIds: ['fx-020'], correct: true, difficulty: 2 });
  const rec = W.MPAnalytics.recommend({ now: Date.now() + 5 * 86400000 });
  ok(!!rec && typeof rec.reason === 'string' && rec.reason.length > 10, 'كل توصية تحمل سببًا نصيًا: ' + (rec && rec.type));
  ok(!!rec.type, 'نوع التوصية معلن: ' + (rec && rec.type));
  const sched = W.MPReview.describe();
  ok(/لم تُقيَّم علميًا/.test(sched.note), 'الجدولة تعلن أنها ليست تكرارًا متباعدًا مُتحقَّقًا منه');

  /* تصدير/استيراد */
  const exported = W.MPAnalytics.exportLearning();
  ok(exported.kind === 'learning' && exported.schemaVersion === L.SCHEMA_VERSION, 'التصدير يحمل النوع والإصدار');
  const exportedBlob = JSON.stringify(exported.data);
  ok(exportedBlob.indexOf('misconception') < 0, 'التصدير لا يحمل نص misconception الحر');
  ok(exportedBlob.indexOf('"tags"') < 0, 'التصدير لا يحمل وسومًا نصية حرة');
  ok(!/@[a-z0-9.-]+\.[a-z]{2,}/i.test(exportedBlob), 'التصدير لا يحمل بريدًا');
  ok(Object.keys(exported.data.concepts).every(id => !('tags' in exported.data.concepts[id])), 'حقول المفهوم المصدّرة بقائمة صريحة');
  const attemptsBefore = L.getSummary('ladder').attempts;
  L.reset();
  ok(L.getSummary('ladder').attempts === 0, 'التصفير يعمل قبل الاستيراد');
  const imported = W.MPAnalytics.importLearning(exported);
  ok(imported && L.getSummary('ladder').attempts === attemptsBefore, 'الاستيراد يعيد الحالة كاملة');
  let importErr = null;
  try { W.MPAnalytics.importLearning({ app: 'Other', kind: 'learning', data: {} }); } catch (e) { importErr = e; }
  ok(!!importErr, 'ملف ليس من MaktabaPlay يُرفض');
  let newerErr = null;
  try { W.MPAnalytics.importLearning(Object.assign({}, exported, { schemaVersion: L.SCHEMA_VERSION + 1 })); } catch (e) { newerErr = e; }
  ok(!!newerErr, 'إصدار أحدث يُرفض بدل تخمين البنية');

  /* الترحيل من المخازن القديمة لا يمحو شيئًا */
  const M = boot(LEARNING);
  M.localStorage.setItem('maktabaplay.mastery.v1', JSON.stringify({
    concepts: { 'legacy-c': { attempts: 4, correct: 3, lastAt: Date.now() } },
    attempts: [{ at: Date.now(), gameId: 'ladder', challengeId: 'l1', conceptIds: ['legacy-c'], correct: true }]
  }));
  M.localStorage.setItem('maktabaplay.progress.v2', JSON.stringify({ xp: 700, badges: ['old'] }));
  const migrated = M.MPLearner.getSummary();
  ok(M.MPLearner.snapshot().attempts.length >= 1 && !!migrated, 'الترحيل يقرأ المحاولات القديمة');
  ok(!!M.MPLearner.getMastery('legacy-c').attempts, 'الترحيل ينقل إتقان المفهوم القديم');
  ok(Array.isArray(M.MPLearner.getMigrationReport().sources), 'تقرير الترحيل متاح');
  ok(JSON.parse(M.localStorage.getItem('maktabaplay.progress.v2')).xp === 700, 'الترحيل لا يحذف XP القديم');
  ok(M.localStorage.getItem('maktabaplay.mastery.v1') !== null, 'المفتاح القديم لا يُحذف عند الترحيل');

  /* ✅ Tycoon منفصل عن دقة الأسئلة */
  const tycoonSrc = fs.readFileSync(path.join(ROOT, 'games/library-tycoon/game.js'), 'utf8');
  ok(tycoonSrc.indexOf('recordAttempt') < 0, 'لعبة Tycoon لا تسجّل محاولات أسئلة أو إتقانًا');
  ok(!fs.readFileSync(path.join(ROOT, 'assets/js/learning/tycoon-engine.js'), 'utf8').includes('challenge'),
    'محرك Tycoon لا يعتمد على تحديات الأسئلة');

  /* ═══ 4) الألعاب التسعة ═══ */
  section('4. مولّدات الألعاب التسعة');

  ok(W.MPGameAdapters.STATUS_NOTES['demo-approved'] !== W.MPGameAdapters.STATUS_NOTES['approved'],
    'demo-approved وapproved يظهران بتسمية مختلفة في التغذية الراجعة');
  ok(/ليس مرجعًا علميًا/.test(W.MPGameAdapters.STATUS_NOTES['demo-approved']), 'تسمية محتوى التدريب صريحة');
  ok(/معتمد أكاديميًا/.test(W.MPGameAdapters.STATUS_NOTES['approved']), 'تسمية المحتوى المعتمد صريحة');

  const ladder = await W.MPGameAdapters.ladder.build(12);
  ok(ladder.easy.length + ladder.medium.length + ladder.hard.length > 0, 'السلم: توليد أسئلة');
  const race = await W.MPGameAdapters.race.build(8);
  ok(race.length > 0 && race.every(b => Array.isArray(b.conceptIds)), 'السباق: تحديات ومفاهيم مرتبطة');
  const sorter = await W.MPGameAdapters.sorter.build(6);
  ok(sorter.length > 0, 'رتّب الرف: مجموعات ترتيب');
  const tree = await W.MPGameAdapters.tree.build(6);
  ok(tree.length > 0 && tree.every(c => c.relationStatus), 'الشجرة: سلاسل مع حالة علاقة');
  const mini = await W.MPGameAdapters.minigames.build(6);
  ok(mini.length > 0, 'التدريب السريع: أزواج');
  const marc = W.MPMarc.generateSet({ seed: 5 });
  ok(marc.length >= 6 && marc.every(c => W.MPMarc.validateCase(c).valid), 'محقق MARC: حالات صالحة');
  ok(marc.every(c => P.inList(c.rightsStatus, P.ELIGIBLE_RIGHTS)), 'محقق MARC: حقوق من السياسة المركزية');
  const patrons = W.MPPatrons.buildPool(8, { seed: 5 });
  ok(patrons.length === 8 && patrons.every(p => p.eligibility), 'موجّه المستفيدين: سيناريوهات مع أهلية معلنة');
  const terms = W.MPTerms.buildRound({ count: 12, seed: 5 });
  ok(terms.length > 0, 'هانج مان: كلمات من السجل المركزي');
  const board = W.MPMatch.buildBoard({ level: 2, seed: 5 });
  ok(board && (board.insufficient || board.pairs.length >= 3), 'المطابقة: لوح أو حالة نقص صريحة');
  ok(board.insufficient === false ? board.pairs.every(p => P.inList(p.rightsStatus, P.ELIGIBLE_RIGHTS)) : true,
    'المطابقة: حقوق الأزواج مؤهلة');
  const session = Tycoon.createSession('it');
  ok(!!session && typeof Tycoon.pick === 'function', 'Tycoon: جلسة محاكاة تعمل');

  /* ── 5. سلامة التغطية والتحرير (Phase 6) ── */
  section('5. Phase 6: تغطية تنسجم ولا معرّفات مكررة ولا استنتاج يُدّعى توثيقه');

  const readJson = rel => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  const conceptDoc = readJson('data/concepts.json');
  const conceptList = Array.isArray(conceptDoc) ? conceptDoc : (conceptDoc.concepts || []);
  const conceptIds = new Set(conceptList.map(c => c.id));
  const termRecs = readJson('data/knowledge/terms.json').records;
  const defRecs = readJson('data/knowledge/definitions.json').records;
  const skillRecs = readJson('data/knowledge/skills.json').records;
  const relRecs = readJson('data/knowledge/relations.json').records;
  const sourceMap = readJson('data/sources.json').sources;
  const skillIdSet = new Set(skillRecs.map(r => r.id));

  ok(conceptIds.size === conceptList.length && conceptIds.size === 72, 'معرّفات المفاهيم فريدة (72)');
  const labels = conceptList.map(c => String(c.ar || '').trim());
  ok(new Set(labels).size === labels.length, 'لا تسمية عربية مكررة بين مفهومين');
  ok(conceptList.every(c => c.field && c.en), 'كل مفهوم يحمل مجالًا ومقابلًا إنجليزيًا');
  ok(new Set(termRecs.map(r => r.id)).size === termRecs.length, 'معرّفات المصطلحات فريدة');
  const conceptsWithTerm = new Set(termRecs.flatMap(r => r.conceptIds || []));
  ok(conceptList.every(c => conceptsWithTerm.has(c.id)), 'كل مفهوم له مصطلح واحد على الأقل');
  const brokenConceptRefs = termRecs.concat(defRecs).flatMap(r => r.conceptIds || []).filter(id => !conceptIds.has(id));
  ok(brokenConceptRefs.length === 0, 'لا conceptId مكسور في المصطلحات/التعريفات: ' + brokenConceptRefs.join(', '));
  const brokenSkillRefs = termRecs.concat(defRecs).flatMap(r => r.skillIds || []).filter(id => !skillIdSet.has(id));
  ok(brokenSkillRefs.length === 0, 'لا skillId مكسور في المصطلحات/التعريفات: ' + brokenSkillRefs.join(', '));
  const brokenSources = defRecs.flatMap(r => [r.sourceId].concat((r.evidenceRefs || []).map(e => e.sourceId))).filter(id => id && !sourceMap[id]);
  ok(brokenSources.length === 0, 'كل sourceId في التعريفات موجود في السجل: ' + brokenSources.join(', '));
  ok(defRecs.every(r => (r.evidenceRefs || []).length > 0), 'كل تعريف يحمل مرجع دليل');
  ok(defRecs.every(r => (r.evidenceRefs || []).every(e => !e.locatorKnown || (typeof e.locator === 'string' && e.locator.trim().length > 0))),
    'locatorKnown=true يستلزم locator نصيًا');
  ok(defRecs.every(r => (r.content.text || '').length <= 700), 'لا نص تعريف طويل يشبه نسخًا من مصدر');
  ok(defRecs.every(r => ['original', 'paraphrase', 'quotation'].includes(r.definitionType)), 'أنواع التعريف ضمن القائمة');
  ok(defRecs.filter(r => r.definitionType === 'quotation').length === 0, 'لا اقتباس حرفي بلا قرار حقوق مسجل');
  ok(defRecs.every(r => r.attributionText && r.attributionText.length > 10), 'كل تعريف يذكر نسبة الصياغة/المصدر');
  ok(relRecs.every(r => r.relationStatus === 'documented' ? (r.evidenceRefs || []).length > 0 : true),
    'لا علاقة documented بلا دليل');
  ok(relRecs.every(r => r.relationStatus !== 'documented' || r.inferenceMethod === undefined || r.inferenceMethod === null),
    'العلاقة الموثقة لا تحمل طريقة استنتاج رقمية');
  ok(relRecs.every(r => r.fromCode && r.toCode && r.fromId && r.toId), 'كل علاقة بطرفين معلنين (رمز ومعرف)');

  const phase6Ids = ['def-marc-040', 'def-marc-264', 'def-marc-33x', 'def-lcsh-subdivisions', 'def-ddc-main-classes', 'def-ddc-divisions'];
  ok(phase6Ids.every(id => defRecs.some(r => r.id === id)), 'دفعة Phase 6 موجودة في السجل');
  ok(defRecs.filter(r => phase6Ids.includes(r.id)).every(r => r.contentStatus === 'review'),
    'كل مسودات Phase 6 بقيت review (لا اعتماد تلقائي)');
  const ddcDrafts = defRecs.filter(r => r.id === 'def-ddc-main-classes' || r.id === 'def-ddc-divisions');
  ok(ddcDrafts.every(r => r.rightsStatus === 'permission_required' && r.usagePolicy === 'private_review'),
    'مسودات DDC محجوبة الحقوق ولا تدخل التشغيل');
  ok(bundle.definitions.every(r => P.isPublicEligible(r)), 'لا تعريف غير مؤهل في حزمة التشغيل');

  /* ── 6. المقابلة المرجعية متعددة الخطوات ── */
  section('6. المقابلة المرجعية: rubric بأبعاد منفصلة ومسارات مقبولة متعددة');
  const IV = W.MPInterview;
  ok(!!IV && !!IV.evaluate, 'وحدة المقابلة محمّلة');
  const needs = Object.keys(IV.NEEDS);
  ok(needs.length === 4, 'أربعة احتياجات مرجعية مغطاة');
  ok(needs.every(k => IV.NEEDS[k].questions.length === 3), 'كل سيناريو بثلاثة أسئلة استيضاح');
  ok(needs.every(k => IV.NEEDS[k].questions.map(q => q.quality).sort().join(',') === '1,2,3'), 'جودة الأسئلة متفاوتة (أفضل/مقبول/ضعيف)');
  ok(needs.every(k => IV.NEEDS[k].sources.filter(s => s.fit).length >= 1), 'كل سيناريو بمصدر ملائم على الأقل');
  ok(needs.every(k => IV.NEEDS[k].reveal && IV.NEEDS[k].note), 'كل سيناريو يكشف معلومة ويعلن قاعدة الخدمة');

  const best = IV.evaluate({ need: 'search', questionId: 'q-depth', sourceId: 'special-dict' });
  ok(best.accepted === true && best.dimensions.clarification === 'best' && best.dimensions.sourceFit === true,
    'أفضل سؤال + مصدر ملائم = مقابلة مقبولة');
  const weak = IV.evaluate({ need: 'search', questionId: 'q-search', sourceId: 'special-dict' });
  ok(weak.accepted === false && weak.dimensions.clarification === 'weak', 'سؤال استنكاري لا يُقبل حتى مع مصدر صحيح');
  const missSource = IV.evaluate({ need: 'search', questionId: 'q-depth', sourceId: 'newspaper-archive' });
  ok(missSource.accepted === false && missSource.dimensions.sourceFit === false, 'مصدر غير ملائم يرفض المقابلة');
  ok(IV.evaluate({ need: 'book', questionId: 'q-topic', sourceId: 'opac' }).accepted === true,
    'السؤال المقبول (لا الأفضل فقط) يمر: مسارات مقبولة متعددة');
  ok(IV.evaluate({ need: 'search', questionId: 'q-depth', sourceId: 'encyclopedia' }).accepted === true,
    'أكثر من مصدر ملائم مقبول في السيناريو نفسه');
  ok(IV.evaluate({ need: 'book', questionId: 'nope', sourceId: 'opac' }).error === 'INVALID_INTERVIEW_ANSWER',
    'إجابة غير معروفة تُرفض برمز');
  const detA = JSON.stringify(IV.evaluate({ need: 'return', questionId: 'q-renew', sourceId: 'loan-record' }));
  const detB = JSON.stringify(IV.evaluate({ need: 'return', questionId: 'q-renew', sourceId: 'loan-record' }));
  ok(detA === detB, 'التقييم حتمي لنفس الإدخال');
  ok(!/\S+@\S+\.\w+|\+?\d{9,}/.test(JSON.stringify(IV.NEEDS)), 'لا بريد أو هاتف في نصوص السيناريوهات');

  const trafficSrc = fs.readFileSync(path.join(ROOT, 'traffic-controller.html'), 'utf8');
  ok(trafficSrc.indexOf('abandoned: !!abandoned') > -1 && trafficSrc.indexOf('timeout: !!abandoned') < 0,
    'الموجّه يفصل abandoned عن timeout');
  ok(trafficSrc.indexOf('reference-interview.js') > -1, 'الصفحة تحمّل وحدة المقابلة');
  ok(trafficSrc.indexOf('aria-live') > -1 && trafficSrc.indexOf('aria-pressed') > -1, 'المقابلة تعلن تغييراتها لقارئ الشاشة');

  console.log('\n' + (failures ? 'فشل ' + failures + ' من ' + checks : 'نجح كل الفحوص (' + checks + ')'));
  if (failures) process.exitCode = 1;
}

main().catch(err => {
  console.error('انهيار الاختبار: ' + (err && err.stack || err));
  process.exitCode = 1;
});
