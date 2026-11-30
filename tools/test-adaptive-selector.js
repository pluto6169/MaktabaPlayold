/* ============================================================
   MaktabaPlay — test-adaptive-selector
   اختبارات حتمية للمُحدِّد التكيّفي وحالة المتعلم:
   الحتمية، أولوية الضعف المستحق، بقاء المادة الجديدة، منع التكرار،
   سياسة الصعوبة، وترحيل LocalStorage دون تكرار محاولات.
   التشغيل: node tools/test-adaptive-selector.js
   ============================================================ */
'use strict';

const { createSandbox, makeStorage, readJson } = require('./lib/sandbox');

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

const DAY = 86400000;
const NOW = 1790000000000;

function stateWith(concepts, extras) {
  return Object.assign({
    schemaVersion: 2,
    concepts: concepts || {},
    skills: {},
    games: {},
    attempts: [],
    exposures: {},
    reviewQueue: []
  }, extras || {});
}

function fakeChallenge(id, conceptIds, opts) {
  const o = opts || {};
  return {
    id,
    signature: id,
    conceptIds,
    difficulty: o.difficulty || 2,
    learningObjectiveIds: o.objectiveIds || ['obj-x'],
    templateId: 'ddc-main-class',
    payload: {},
    answerKey: 'a'
  };
}

async function main() {
  const storage = makeStorage();
  const W = createSandbox([
    'assets/js/data/classification-index.js',
    'assets/js/data/data-loader.js',
    'assets/js/content/content-policy.js',
    'assets/js/content/content-index.js',
    'assets/js/content/content-registry.js',
    'assets/js/learning/anti-repeat.js',
    'assets/js/learning/review-scheduler.js',
    'assets/js/learning/learner-state.js',
    'assets/js/learning/progress-engine.js',
    'assets/js/learning/challenge-engine.js',
    'assets/js/learning/challenge-templates.js',
    'assets/js/learning/adaptive-selector.js',
    'assets/js/game-adapters/classification-adapters.js'
  ], { storage });

  ok(!!W.MPAdaptive && !!W.MPLearner && !!W.MPReview, 'وحدات التعلم التكيّفي محمّلة');
  ok(W.MPAdaptive.WEIGHTS.weakness === 0.35 && W.MPAdaptive.WEIGHTS.dueReview === 0.25
    && W.MPAdaptive.WEIGHTS.recency === 0.15 && W.MPAdaptive.WEIGHTS.coverage === 0.15
    && W.MPAdaptive.WEIGHTS.difficulty === 0.10, 'الأوزان معلنة كقيم تسمية لا أرقام مدفونة');

  section('7) نفس الحالة + نفس البذرة ⇒ اختيار قابل لإعادة الإنتاج');
  const weakState = stateWith({
    'fx-020': { attempts: 4, correct: 1, wrong: 3, mastery: 0.25, lastAt: NOW - DAY, dueAt: NOW - DAY, streak: 0 },
    'fx-025': { attempts: 5, correct: 5, wrong: 0, mastery: 0.95, lastAt: NOW - DAY, dueAt: NOW + 10 * DAY, streak: 3 }
  }, {
    games: { ladder: { attempts: 6, correct: 3, byDifficulty: {}, lastAt: NOW, lastDifficulty: 2, correctStreak: 0, wrongStreak: 1, sessions: ['s1', 's2'] } },
    attempts: [{ id: 'a1', at: NOW, gameId: 'ladder', conceptIds: ['fx-020'], objectiveIds: ['obj-x'], correct: false, difficulty: 2 }]
  });

  const first = await W.MPAdaptive.generate('ladder', { count: 5, difficulty: 2, seed: 'repro', state: weakState });
  const second = await W.MPAdaptive.generate('ladder', { count: 5, difficulty: 2, seed: 'repro', state: weakState });
  ok(first.length === 5 && second.length === 5, 'التوليد التكيّفي يعيد العدد المطلوب (' + first.length + ')');
  ok(first.map(c => c.id).join('|') === second.map(c => c.id).join('|'), 'نفس المعرّفات بنفس الحالة والبذرة');
  ok(first.map(c => c.signature).join('|') === second.map(c => c.signature).join('|'), 'نفس الترتيب الدلالي');
  const otherSeed = await W.MPAdaptive.generate('ladder', { count: 5, difficulty: 2, seed: 'other', state: weakState });
  ok(otherSeed.map(c => c.id).join('|') !== first.map(c => c.id).join('|'), 'بذرة مختلفة تعطي اختيارًا مختلفًا');

  section('8) الضعيف المستحق يتقدم على المتقن غير المستحق');
  const ctx = W.MPAdaptive.contextFor('ladder', { state: weakState, now: NOW, difficulty: 2 });
  const weakCh = fakeChallenge('weak', ['fx-020']);
  const masteredCh = fakeChallenge('mastered', ['fx-025']);
  const weakScore = W.MPAdaptive.score(weakCh, ctx);
  const masteredScore = W.MPAdaptive.score(masteredCh, ctx);
  ok(weakScore > masteredScore, 'درجة الضعيف المستحق أعلى (' + weakScore + ' > ' + masteredScore + ')');
  const weakExplain = W.MPAdaptive.explain(weakCh, { state: weakState, gameId: 'ladder', now: NOW, difficulty: 2 });
  ok(weakExplain.components.weakness > 0.6 && weakExplain.components.dueReview > 0.9, 'التفسير يكشف سبب الأولوية (ضعف+استحقاق)');
  const ranked = W.MPAdaptive.rankList([masteredCh, weakCh], ctx);
  ok(ranked[0].id === 'weak', 'ترتيب القائمة يضع الضعيف أولًا');

  section('9) المادة الجديدة تبقى ممثلة ولا يُحبس المتعلم');
  const stuckState = stateWith({}, {
    attempts: []
  });
  for (let i = 1; i <= 12; i++) {
    stuckState.concepts['weak-' + i] = { attempts: 6, correct: 1, wrong: 5, mastery: 0.15, lastAt: NOW, dueAt: NOW - DAY, streak: 0 };
  }
  const stuckCtx = W.MPAdaptive.contextFor('ladder', { state: stuckState, now: NOW, difficulty: 2 });
  const pool = [];
  for (let i = 1; i <= 6; i++) pool.push(fakeChallenge('weak-q' + i, ['weak-' + i]));
  for (let i = 1; i <= 6; i++) pool.push(fakeChallenge('new-q' + i, ['new-' + i]));
  const chosen = W.MPAdaptive.select(pool, 6, stuckCtx);
  const newCount = chosen.filter(ch => W.MPAdaptive.isNewMaterial(ch, stuckCtx)).length;
  ok(chosen.length === 6, 'الاختيار يعيد 6 تحديات');
  ok(newCount >= 1, 'على الأقل مادة جديدة واحدة ضمن الاختيار (' + newCount + ')');
  ok(chosen.some(ch => ch.id.indexOf('weak-q') === 0), 'نقاط الضعف تبقى ممثلة');
  ok(chosen.every(ch => ch.id !== 'weak-q1' || W.MPAdaptive.score(ch, stuckCtx) >= 0), 'الدرجات محسوبة لكل مختار');

  section('10) لا تكرار دلالي داخل الجلسة والحداثة تُخفّض الأولوية');
  const dupBatch = await W.MPAdaptive.generate('ladder', { count: 6, difficulty: 2, seed: 'dup', state: weakState });
  const sigs = dupBatch.map(c => c.signature);
  ok(new Set(sigs).size === sigs.length, 'لا بصمة مكررة داخل دفعة تكيّفية');

  const seenState = stateWith({
    'fx-020': { attempts: 2, correct: 1, wrong: 1, mastery: 0.5, lastAt: NOW, dueAt: NOW + 2 * DAY, streak: 1 },
    'fx-025': { attempts: 2, correct: 1, wrong: 1, mastery: 0.5, lastAt: NOW, dueAt: NOW + 2 * DAY, streak: 1 }
  }, {
    exposures: { 'fx-020': { count: 5, lastAt: NOW }, 'fx-025': { count: 1, lastAt: NOW - 60 * DAY } }
  });
  const seenCtx = W.MPAdaptive.contextFor('ladder', { state: seenState, now: NOW, difficulty: 2 });
  const seenScore = W.MPAdaptive.score(fakeChallenge('seen', ['fx-020']), seenCtx);
  const staleScore = W.MPAdaptive.score(fakeChallenge('stale', ['fx-025']), seenCtx);
  ok(staleScore > seenScore, 'المفهوم الذي شوهد للتوّ أقل أولوية (' + seenScore + ' < ' + staleScore + ')');

  section('سياسة الصعوبة: لا رفع بعد نجاح واحد ولا هبوط بعد خطأ واحد');
  const oneCorrect = stateWith({}, {
    games: { ladder: { attempts: 4, correct: 2, byDifficulty: {}, lastAt: NOW, lastDifficulty: 3, correctStreak: 1, wrongStreak: 0, sessions: ['a', 'b'] } }
  });
  ok(W.MPAdaptive.targetDifficulty('ladder', { state: oneCorrect, difficulty: 3 }) === 3, 'نجاح واحد لا يرفع الصعوبة');
  const repeated = stateWith({}, {
    games: { ladder: { attempts: 8, correct: 6, byDifficulty: {}, lastAt: NOW, lastDifficulty: 3, correctStreak: 3, wrongStreak: 0, sessions: ['a', 'b'] } }
  });
  ok(W.MPAdaptive.targetDifficulty('ladder', { state: repeated, difficulty: 3 }) === 4, 'نجاح متكرر عبر جلستين يرفع الصعوبة');
  const oneWrong = stateWith({}, {
    games: { ladder: { attempts: 4, correct: 2, byDifficulty: {}, lastAt: NOW, lastDifficulty: 3, correctStreak: 0, wrongStreak: 1, sessions: ['a'] } }
  });
  ok(W.MPAdaptive.targetDifficulty('ladder', { state: oneWrong, difficulty: 3 }) === 3, 'خطأ واحد لا يخفض الصعوبة');
  const twoWrong = stateWith({}, {
    games: { ladder: { attempts: 4, correct: 1, byDifficulty: {}, lastAt: NOW, lastDifficulty: 3, correctStreak: 0, wrongStreak: 2, sessions: ['a'] } }
  });
  ok(W.MPAdaptive.targetDifficulty('ladder', { state: twoWrong, difficulty: 3 }) === 2, 'خطآن متتاليان يخفضان درجة واحدة');
  const noEvidence = stateWith({}, { games: {} });
  ok(W.MPAdaptive.targetDifficulty('ladder', { state: noEvidence, difficulty: 4 }) === 4, 'غياب الدليل = الصعوبة المطلوبة لا تخمين');

  section('جدولة المراجعة شفافة');
  const review = W.MPReview.describe();
  ok(review.intervalsDays.join(',') === '1,3,7,16,35', 'فترات المراجعة معلنة: ' + review.intervalsDays.join(','));
  ok(/لم تُقيَّم/.test(review.note), 'السياسة لا تدّعي تكرارًا متباعدًا مُتحقَّقًا');
  const due = W.MPReview.nextDue({ streak: 0 }, 'correct', NOW);
  ok(due.intervalDays === 1 && due.dueAt === NOW + DAY, 'أول نجاح يؤجل يومًا واحدًا');
  const wrongDue = W.MPReview.nextDue({ streak: 2 }, 'wrong', NOW);
  ok(wrongDue.intervalDays === 0 && wrongDue.dueAt - NOW === 10 * 60000, 'الخطأ يعيد المراجعة بعد 10 دقائق');
  const timeoutDue = W.MPReview.nextDue({ streak: 2 }, 'timeout', NOW);
  ok(timeoutDue.dueAt - NOW === 30 * 60000, 'الانتهاء بالوقت يعيد المراجعة بعد 30 دقيقة');
  const streak3 = W.MPReview.nextDue({ streak: 2 }, 'correct', NOW);
  ok(streak3.intervalDays === 7, 'الثالث على التوالي يمدد إلى 7 أيام');

  section('11) ترحيل LocalStorage يحفظ التقدم ولا يضاعف المحاولات');
  const migrateStorage = makeStorage();
  migrateStorage.setItem('maktabaplay.mastery.v1', JSON.stringify({
    v: 1,
    concepts: { 'fx-020': { attempts: 3, correct: 2, wrong: 1, mastery: 0.66, lastAt: NOW - DAY, lastDifficulty: 2 } },
    games: { ladder: { attempts: 3, correct: 2, byDifficulty: { '2': { attempts: 3, correct: 2 } }, lastAt: NOW - DAY } },
    attempts: [
      { at: NOW - 3000, gameId: 'ladder', challengeId: 'c1', conceptIds: ['fx-020'], correct: true, difficulty: 2 },
      { at: NOW - 2000, gameId: 'ladder', challengeId: 'c1', conceptIds: ['fx-020'], correct: true, difficulty: 2 },
      { at: NOW - 1000, gameId: 'ladder', challengeId: 'c2', conceptIds: ['fx-020'], correct: false, difficulty: 2 }
    ]
  }));
  migrateStorage.setItem('maktabaplay.exposure.v1', JSON.stringify({ ladder: ['fx-020', 'fx-025'] }));
  migrateStorage.setItem('maktabaplay.progress.v2', JSON.stringify({ v: 2, xp: 480, badges: ['first-round'], concepts: { 'fx-025': { attempts: 2, correct: 1, wrong: 1, lastAt: NOW - 5000 } } }));
  migrateStorage.setItem('maktabaplay.best.v1', JSON.stringify({ ladder: { plays: 4, best: 80 } }));

  const M = createSandbox([
    'assets/js/learning/review-scheduler.js',
    'assets/js/learning/learner-state.js'
  ], { storage: migrateStorage });

  const before = M.localStorage.getItem('maktabaplay.progress.v2');
  const summary = M.MPLearner.getSummary();
  ok(summary.concepts >= 2, 'المفاهيم المرحّلة: ' + summary.concepts);
  ok(summary.attempts === 3, 'المحاولات المرحّلة بلا تكرار: ' + summary.attempts);
  ok(M.MPLearner.getMastery('fx-020').attempts === 3 && M.MPLearner.getMastery('fx-020').correct === 2, 'إتقان المفهوم محفوظ بعد الترحيل');
  ok(M.localStorage.getItem('maktabaplay.progress.v2') === before, 'مفتاح التقدم (XP/الشارات) لم يُمسّ');
  ok(!!M.MPLearner.getMigrationReport().ran, 'الترحيل سُجّل مرة واحدة');
  const again = M.MPLearner.getSummary();
  ok(again.attempts === 3, 'إعادة القراءة لا تعيد الترحيل ولا تضاعف المحاولات');

  M.MPLearner.recordAttempt({ gameId: 'ladder', challengeId: 'c3', sessionId: 'sess-1', conceptIds: ['fx-020'], correct: true, difficulty: 2, at: NOW });
  const afterOne = M.MPLearner.getSummary();
  M.MPLearner.recordAttempt({ gameId: 'ladder', challengeId: 'c3', sessionId: 'sess-1', conceptIds: ['fx-020'], correct: true, difficulty: 2, at: NOW });
  const afterDup = M.MPLearner.getSummary();
  ok(afterOne.attempts === 4, 'المحاولة الجديدة تُسجَّل');
  ok(afterDup.attempts === 4, 'نفس attemptId لا يُسجَّل مرتين (' + afterDup.attempts + ')');

  const capped = M.MPLearner.read();
  ok(Array.isArray(capped.attempts) && capped.attempts.length <= 200, 'سجل المحاولات مُقيَّد (' + capped.attempts.length + ')');
  ok(Object.keys(capped.exposures).length <= 300, 'التعرض مُقيَّد (' + Object.keys(capped.exposures).length + ')');

  section('سقوف التخزين وحالات التخزين التالفة');
  const badStorage = makeStorage();
  badStorage.setItem('maktabaplay.learner.v2', '{تالف');
  const B = createSandbox(['assets/js/learning/review-scheduler.js', 'assets/js/learning/learner-state.js'], { storage: badStorage });
  ok(B.MPLearner.getSummary().attempts === 0, 'مفتاح تعلم تالف لا ينهار ويعيد حالة فارغة');
  const noStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { } };
  const N = createSandbox(['assets/js/learning/review-scheduler.js', 'assets/js/learning/learner-state.js'], { storage: noStorage });
  ok(N.MPLearner && N.MPLearner.getSummary().attempts === 0, 'تخزين محظور لا يكسر الوحدة');
  ok(N.MPLearner.recordAttempt({ gameId: 'ladder', challengeIds: [], challengeId: 'x', conceptIds: ['fx-020'], correct: true }) !== null, 'التسجيل يعمل في الذاكرة عند غياب التخزين');

  section('المحوّلات تمر عبر الطبقة الموحّدة');
  const ladderBuckets = await W.MPGameAdapters.ladder.build(24);
  const total = ladderBuckets.easy.length + ladderBuckets.medium.length + ladderBuckets.hard.length;
  ok(total >= 18, 'السلم ينتج أسئلة كافية بعد التكيّف (' + total + ')');
  ok(ladderBuckets.easy.length >= 6 && ladderBuckets.medium.length >= 6 && ladderBuckets.hard.length >= 6, 'الصعوبات الثلاث ممثلة بعد الاختيار التكيّفي');
  ok(['easy', 'medium', 'hard'].every(b => ladderBuckets[b].every(q => q.o.indexOf(q.ans) > -1)), 'الخيارات سليمة');
  const treeItems = await W.MPGameAdapters.tree.build(8);
  ok(treeItems.length >= 4 && treeItems.every(t => t.relationStatus && typeof t.provisional === 'boolean'), 'الشجرة تعلن حالة العلاقة (موثّقة/مستنتجة) لكل عنصر');
  ok(treeItems.every(t => t.provisional === true || t.relationStatus === 'documented'), 'العناصر غير الموثّقة لا تُعرض كموثّقة');

  section('عقد التحدي يحمل الهدف والدليل');
  const sample = first[0];
  ok(Array.isArray(sample.learningObjectiveIds) && sample.learningObjectiveIds.length === 1, 'معرّف هدف التعلم موجود: ' + sample.learningObjectiveIds);
  ok(!!sample.bloomLevel, 'مستوى بلوم موجود: ' + sample.bloomLevel);
  ok(Array.isArray(sample.skillIds) && sample.skillIds.length > 0, 'المهارة مرتبطة');
  ok(Array.isArray(sample.evidenceRefs) && sample.evidenceRefs.length > 0, 'مراجع الدليل محفوظة في التحدي');
  ok(sample.usagePolicy === 'public_runtime', 'سياسة الاستخدام في التحدي');
  ok(W.MPContent && (await W.MPContent.getEligibleRecords({ recordType: 'definitions' })).length === 0, 'التعريفات قيد المراجعة لا تدخل التشغيل');
  ok((await W.MPContent.getFacts({ eligibleOnly: true })).length > 0, 'الحقائق المؤهلة متاحة من السجل');
  ok((await W.MPContent.getRelations('ddc:020.1', { relationStatus: 'inferred' })).length > 0, 'العلاقات المستنتجة متاحة ومعلّمة');

  console.log('\n' + (failures ? 'فشل ' + failures + ' من ' + checks : 'نجح كل الفحوص (' + checks + ')'));
  if (failures) process.exitCode = 1;
}

main().catch(err => {
  console.error('انهيار الاختبار: ' + (err && err.stack || err));
  process.exitCode = 1;
});
