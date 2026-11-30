/* ============================================================
   MaktabaPlay — اختبارات تحليلات التعلم (المرحلة 4)
   التشغيل: node tools/test-analytics.js
   تغطي: الأدلة والإتقان، التوصيات وأسبابها، فصل Tycoon، الخصوصية،
   التصدير/الاستيراد، حدود التخزين، وربط الألعاب بالمخطط الموحّد.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { createSandbox, makeStorage } = require('./lib/sandbox');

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

const NOW = 1790000000000;
const DAY = 86400000;
const GAMES = {
  ladder: { title: 'السلم', url: 'ladder-classification.html', skill: 'classification', icon: '🪜' },
  race: { title: 'السباق', url: 'games/classification-race/index.html', skill: 'classification', icon: '🏁' },
  sorter: { title: 'الرفوف', url: 'shelf-sorter.html', skill: 'classification', icon: '📚' },
  tree: { title: 'الشجرة', url: 'silsilat_alfahras_tree.html', skill: 'indexing', icon: '🌿' },
  detective: { title: 'المحقق', url: 'book-detective.html', skill: 'cataloging', icon: '🕵️' },
  traffic: { title: 'المستفيدون', url: 'traffic-controller.html', skill: 'reference', icon: '🧭' },
  hangman: { title: 'المشنقة', url: 'games/hangman/index.html', skill: 'manuscripts', icon: '📜' },
  minigames: { title: 'ألعاب صغيرة', url: 'minigames.html', skill: 'foundations', icon: '🧩' },
  match: { title: 'المطابقة', url: 'match-concepts.html', skill: 'cataloging', icon: '🔗' }
};
const SKILLS = {
  foundations: { name: 'أساسيات علم المكتبات', icon: '🧩' },
  cataloging: { name: 'الفهرسة الآلية', icon: '🗂️' },
  classification: { name: 'التصنيف وتنظيم المجموعات', icon: '📕' },
  indexing: { name: 'التكشيف والعلاقات الموضوعية', icon: '🌿' },
  reference: { name: 'خدمات المستفيدين والمرجع', icon: '🧭' },
  management: { name: 'إدارة المكتبات والتخطيط', icon: '🏛️' },
  manuscripts: { name: 'المخطوطات والحفظ', icon: '📜' }
};

function makeWorld() {
  const storage = makeStorage();
  const W = createSandbox([
    'assets/js/learning/review-scheduler.js',
    'assets/js/learning/learner-state.js',
    'assets/js/learning/analytics.js'
  ], { storage });
  W.MPProgress = { GAMES, SKILLS, paths: () => [] };
  return { W, storage };
}

function hit(W, conceptId, correct, at, gameId, extra) {
  return W.MPLearner.recordAttempt(Object.assign({
    attemptId: 'a|' + conceptId + '|' + at + '|' + Math.random().toString(36).slice(2, 8),
    gameId: gameId || 'ladder',
    challengeId: conceptId,
    conceptIds: [conceptId],
    correct: !!correct,
    at: at,
    difficulty: 2
  }, extra || {}));
}

function main() {
  const { W } = makeWorld();
  const A = W.MPAnalytics;
  const L = W.MPLearner;

  ok(!!A && !!L, 'تحليلات التعلم وحالة المتعلم محمّلتان');

  section('1) لا إتقان من محاولة واحدة، والفصل بين «لم يُجرَّب» و«دليل غير كافٍ»');
  hit(W, 'c1', true, NOW - DAY);
  let ev = A.evidence(L.getMastery('c1'), NOW);
  ok(ev.state === 'insufficient_evidence', 'محاولة صحيحة واحدة ⇒ دليل غير كافٍ (' + ev.state + ')');
  ok(ev.attempts === 1 && ev.accuracy === 1, 'عدد المحاولات والدقة يظهران مع الحكم');
  ok(A.evidence({}, NOW).state === 'not_seen', 'مفهوم بلا تعرض ليس ضعفًا بل «لم يُجرَّب»');

  hit(W, 'c1', true, NOW - DAY + 1000);
  ok(A.evidence(L.getMastery('c1'), NOW).state === 'insufficient_evidence', 'محاولتان صحيحتان لا تكفيان');
  hit(W, 'c1', true, NOW - DAY + 2000);
  hit(W, 'c1', true, NOW - DAY + 3000);
  ev = A.evidence(L.getMastery('c1'), NOW);
  ok(ev.state === 'demonstrated', '٤ محاولات صحيحة ⇒ مُثبَت بدليل (' + ev.state + ')');

  section('2) منع التكرار لا يضاعف الدليل');
  const before = L.getMastery('c1').attempts;
  L.recordAttempt({ attemptId: 'dup-1', gameId: 'ladder', challengeId: 'c1', conceptIds: ['c1'], correct: true });
  L.recordAttempt({ attemptId: 'dup-1', gameId: 'ladder', challengeId: 'c1', conceptIds: ['c1'], correct: true });
  ok(L.getMastery('c1').attempts === before + 1, 'نفس معرّف المحاولة يُحتسب مرة واحدة');

  section('3) المراجعة المستحقة أولًا وبسبب مطابق للحالة');
  /* حالة مستحقة فعلية: آخر مراجعة قبل يوم، مع دليل كافٍ */
  L.importState({
    schemaVersion: 2,
    concepts: { c1: { attempts: 4, correct: 3, wrong: 1, timeouts: 0, mastery: 0.8, lastAt: NOW - 5 * DAY, dueAt: NOW - DAY, streak: 1 } },
    skills: {}, games: {}, attempts: [], exposures: {}
  });
  const rec1 = A.recommend({ now: NOW, games: GAMES, skillsConfig: SKILLS, paths: [] });
  ok(rec1.type === 'due_review', 'التوصية الأولى مراجعة مستحقة (' + rec1.type + ')');
  ok(/مراجعة مستحقة/.test(rec1.reason), 'سبب التوصية يذكر المراجعة المستحقة');
  ok(rec1.reason.indexOf('4') > -1, 'السبب يذكر عدد المحاولات الفعلي');

  section('4) الضعف البديل والتوصية القابلة للتفسير');
  const { W: W2 } = makeWorld();
  const A2 = W2.MPAnalytics;
  hit(W2, 'weak-1', false, NOW - DAY, 'ladder');
  hit(W2, 'weak-1', false, NOW - DAY + 1, 'ladder');
  hit(W2, 'weak-1', true, NOW - DAY + 2, 'ladder');
  const rec2 = A2.recommend({ now: NOW, games: GAMES, skillsConfig: SKILLS, paths: [] });
  ok(rec2.type === 'weak_concept', 'الضعيف يُوصى به عند غياب الاستحقاق (' + rec2.type + ')');
  ok(/3 محاولات/.test(rec2.reason) && /إتقان/.test(rec2.reason), 'السبب يطابق المحاولات والإتقان');

  section('5) لا استنتاج متطلب غير موثّق');
  const inferred = [{ fromId: 'weak-1', toId: 'weak-1', relationType: 'prerequisite', relationStatus: 'inferred' }];
  const recInferred = A2.recommend({ now: NOW, games: GAMES, skillsConfig: SKILLS, paths: [], relations: inferred });
  ok(recInferred.type !== 'prerequisite', 'العلاقة inferred لا تُنتج توصية متطلب');
  const documented = [{ fromId: 'weak-1', toId: 'weak-1', relationType: 'prerequisite', relationStatus: 'documented', evidence: 'سجل العلاقات' }];
  /* الضعيف يسبق المتطلب في الأولوية، لذا نختبر السياسة عبر حالة بلا ضعف */
  const { W: W3 } = makeWorld();
  const recDoc = W3.MPAnalytics.recommend({ now: NOW, games: GAMES, skillsConfig: SKILLS, paths: [], relations: documented });
  ok(recDoc.type === 'prerequisite', 'العلاقة documented تُنتج توصية متطلب (' + recDoc.type + ')');

  section('6) المادة الجديدة تبقى ممثلة عند غياب الضعف والاستحقاق');
  const { W: W4 } = makeWorld();
  const recNew = W4.MPAnalytics.recommend({ now: NOW, games: GAMES, skillsConfig: SKILLS, paths: [] });
  ok(recNew.type === 'new_skill', 'مهارة لم تُجرّب ⇒ توصية تعلّم جديد (' + recNew.type + ')');
  ok(recNew.reason.indexOf('لم تُسجّل') > -1, 'السبب صريح: لا محاولات بعد');

  section('7) إتمام المسار ≠ إتقان');
  const paths = [{ id: 'p1', title: 'مسار', done: 2, total: 2, pct: 100, complete: true, next: null, steps: [{ id: 'ladder' }, { id: 'sorter' }] }];
  const withMastery = A2.pathsWithMastery(paths, SKILLS, { now: NOW, games: GAMES });
  ok(withMastery[0].completion.complete === true, 'المسار مكتمل إتمامًا');
  ok(withMastery[0].mastery.demonstrated === 0, 'لا مفاهيم مُثبَتة تلقائيًا بإتمام المسار');
  ok(/دليل غير كافٍ/.test(withMastery[0].mastery.label), 'تسمية الإتقان منفصلة عن الإتمام');

  section('8) دقة/إتقان منفصلان عن XP وTycoon');
  const state = W2.MPLearner.snapshot();
  ok(!('xp' in state) && !('badges' in state), 'حالة التعلم لا تحتوي XP أو الشارات');
  W2.MPLearner.recordAttempt({ attemptId: 'tycoon-1', gameId: 'tycoon', challengeId: 'sim', conceptIds: ['budget'], correct: true });
  ok(!/xp/i.test(JSON.stringify(W2.MPAnalytics.summary())), 'ملخص التحليلات لا يعرض XP');
  const tycoonEv = W2.MPAnalytics.evidence(W2.MPLearner.getMastery('budget'), NOW);
  ok(tycoonEv.state === 'insufficient_evidence', 'جولة Tycoon واحدة لا تُنتج إتقانًا');

  section('9) التصدير لا يحمل PII ولا محتوى خاصًا');
  const exported = A2.exportLearning();
  const text = JSON.stringify(exported);
  ok(exported.kind === 'learning' && exported.schemaVersion === 2, 'نسخة التعلم موسومة بإصدار المخطط');
  ok(!/@|email|phone|name|private|ddc-private/i.test(text), 'لا بريد/اسم/محتوى خاص في التصدير');
  ok(text.indexOf('weak-1') > -1, 'التصدير يحمل بيانات اللاعب الحالي فقط');

  section('10) الاستيراد يرفض الملفات التالفة ويستعيد الصالح');
  let rejected = false;
  try { A2.importLearning({ app: 'MaktabaPlay', kind: 'progress', data: {} }); } catch (e) { rejected = true; }
  ok(rejected, 'ملف بنوع خاطئ يُرفض');
  rejected = false;
  try { A2.importLearning({ app: 'MaktabaPlay', kind: 'learning', schemaVersion: 99, data: { concepts: {}, attempts: [] } }); } catch (e) { rejected = true; }
  ok(rejected, 'إصدار أحدث يُرفض');
  rejected = false;
  try { A2.importLearning({ app: 'MaktabaPlay', kind: 'learning', schemaVersion: 2, data: { concepts: {} } }); } catch (e) { rejected = true; }
  ok(rejected, 'بيانات ناقصة تُرفض');
  const restored = A2.importLearning(exported);
  ok(restored && restored.attempts >= 3, 'النسخة الصالحة تُستعاد (' + (restored && restored.attempts) + ')');

  section('11) حدود التخزين والاحتفاظ');
  const { W: W5 } = makeWorld();
  for (let i = 0; i < 240; i++) hit(W5, 'cap-' + (i % 5), i % 2 === 0, NOW - i * 1000, 'ladder');
  const snap = W5.MPLearner.snapshot();
  ok(snap.attempts.length <= 200, 'سجل المحاولات محدود بـ200 (' + snap.attempts.length + ')');

  section('12) تصفير التحليلات لا يمس XP');
  const storage = W5.localStorage;
  storage.setItem('maktabaplay.progress.v2', JSON.stringify({ xp: 321, games: {}, activity: [], badges: [] }));
  W5.MPLearner.reset();
  const progressRaw = storage.getItem('maktabaplay.progress.v2');
  ok(progressRaw && JSON.parse(progressRaw).xp === 321, 'XP محفوظ بعد تصفير سجل التعلم');
  ok(W5.MPLearner.snapshot().attempts.length === 0, 'سجل التعلم أُفرغ');

  section('13) كل لعبة تسجّل بالمخطط الموحّد');
  const files = {
    'ladder-classification.html': 'MPProgressEngine.recordAttempt',
    'shelf-sorter.html': 'MPProgressEngine.recordAttempt',
    'silsilat_alfahras_tree.html': 'MPProgressEngine.recordAttempt',
    'games/classification-race/game.js': 'MPProgressEngine.recordAttempt',
    'book-detective.html': 'MPProgressEngine.recordAttempt',
    'traffic-controller.html': 'MPProgressEngine.recordAttempt',
    'games/hangman/game.js': 'MPProgressEngine.recordAttempt',
    'minigames.html': 'MPProgressEngine.recordAttempt',
    'match-concepts.html': 'MPProgressEngine.recordAttempt'
  };
  Object.keys(files).forEach(file => {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    ok(source.indexOf(files[file]) > -1, file + ' يسجّل محاولة عبر الواجهة الموحّدة');
  });
  const tycoon = fs.readFileSync(path.join(__dirname, '../games/library-tycoon/game.js'), 'utf8');
  ok(/resultType:\s*'performance'/.test(tycoon), 'Tycoon يبقى مسار أداء محاكاة منفصلًا');
  const learningPage = fs.readFileSync(path.join(__dirname, '../my-learning.html'), 'utf8');
  ok(learningPage.indexOf('learning/analytics.js') > -1, 'لوحة التعلّم تحمّل طبقة التحليلات');

  console.log('\n' + (failures ? '✗ ' : '✓ ') + checks + ' فحصًا، ' + failures + ' فشلًا');
  process.exit(failures ? 1 : 0);
}

main();
