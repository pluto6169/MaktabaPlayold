/* ============================================================
   MaktabaPlay — Dynamic Content Tests (Node, no dependencies)
   يشغّل المحرك على بيانات fixtures العامة عبر sandbox.
   التشغيل: node tools/test-dynamic-content.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
let failures = 0;
let checks = 0;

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

const sandbox = {
  console,
  performance: { now: () => Number(process.hrtime.bigint() / 1000000n) },
  setTimeout, clearTimeout,
  URL,
  Promise,
  location: { href: 'http://localhost/' },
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
  const clean = String(url).replace('http://localhost/', '');
  const file = path.join(root, decodeURIComponent(clean));
  return new Promise(resolve => {
    if (!fs.existsSync(file)) {
      resolve({ ok: false, status: 404, text: () => Promise.resolve('') });
      return;
    }
    resolve({ ok: true, status: 200, text: () => Promise.resolve(fs.readFileSync(file, 'utf8')) });
  });
};

vm.createContext(sandbox);
vm.runInContext('globalThis.window = globalThis;', sandbox);

[
  'assets/js/data/classification-index.js',
  'assets/js/data/data-loader.js',
  'assets/js/data/data-validator.js',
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
  'assets/js/learning/term-generator.js',
  'assets/js/learning/marc-generator.js',
  'assets/js/learning/patron-generator.js',
  'assets/js/game-adapters/classification-adapters.js',
  'data/library-terms.js'
].forEach(rel => {
  const code = fs.readFileSync(path.join(root, rel), 'utf8');
  try {
    vm.runInContext(code, sandbox, { filename: rel });
  } catch (e) {
    console.error('خطأ في تحميل ' + rel + ': ' + e.message);
    process.exitCode = 1;
  }
});

const W = sandbox;

async function main() {
  if (!W.MPData || !W.MPChallenge) {
    console.error('وحدات المحرك غير محمّلة');
    process.exit(1);
  }

  section('سلامة البيانات (fixtures)');
  const core = await W.MPData.load('core');
  ok(core.records.length === 69, 'عدد سجلات core = 69');
  const report = W.MPDataValidator.validateCore(core);
  ok(report.ok, 'لا أخطاء بنيوية: ' + report.errors.slice(0, 3).join(' | '));
  ok(report.stats.records === 69, 'كل السجلات محفوظة (69)');
  ok(report.stats.uniqueIds === 69, 'المعرّفات فريدة (69)');
  ok(report.stats.duplicateGroups === 2, 'مجموعتا تكرار محفوظتان كما هي: ' + report.stats.duplicateGroups);
  ok(W.MPData.getStatus().loads.length === 1, 'تحميل واحد فقط للحزمة (ذاكرة جلسة)');

  const again = await W.MPData.load('core');
  ok(again === core && W.MPData.getStatus().loads.length === 1, 'لا fetch متكرر لنفس الحزمة');

  const index = await W.MPData.ensureCore();
  ok(!!index.parentOf('025.4').code, 'الأب مثبت لـ025.4 (segment-removal)');
  ok(index.parentOf('020').code === null, '020 بلا أب مختلق → unresolved-parent');
  ok(index.childrenOf('025').length >= 2 && index.childrenOf('025').some(c => c.code === '025.4'), 'أبناء النطاق 025 مشتقة من البادئة فقط');
  ok(index.compareDdc('25', '100') < 0, 'مقارنة ديوي: 25 قبل 100');
  ok(index.compareDdc('025.4', '025') > 0, '025.4 بعد 025');
  ok(await W.MPData.getClassification('fx-020b').then(r => Array.isArray(r)), 'getClassification يعيد سجلات مكررة الرقم');

  section('توليد حتمي عبر 100 seed لكل لعبة');
  const games = ['ladder', 'race', 'minigames', 'sorter', 'tree'];
  const required = ['id', 'gameId', 'challengeType', 'difficulty', 'learningObjective', 'conceptIds', 'prompt', 'payload', 'answerKey', 'explanation', 'sourceRefs', 'contentStatus', 'rightsStatus', 'seed', 'generatorVersion'];
  let totalChallenges = 0;
  const typeSeen = new Set();

  for (const game of games) {
    let produced = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const batch = await W.MPChallenge.generate(game, { count: 6, difficulty: (seed % 5) + 1, seed: 's' + seed });
      ok(batch.length > 0, game + ' seed ' + seed + ' أنتج تحديات');
      const sigs = new Set();
      for (const ch of batch) {
        required.forEach(f => {
          if (ch[f] === undefined || ch[f] === null || ch[f] === '') ok(false, game + ' حقل ناقص ' + f);
        });
        ok(ch.generatorVersion === W.MPChallenge.version, 'إصدار المولّد مصدر');
        ok(ch.contentStatus !== 'candidate', 'لا محتوى مرشح في تحدي');
        ok(sigs.has(ch.signature) === false, game + ' تكرار دلالي داخل الدفعة');
        sigs.add(ch.signature);
        typeSeen.add(ch.challengeType);
        const tpl = W.MPChallenge._templates.get(ch.templateId);
        ok(!!tpl, 'قالب معروف: ' + ch.templateId);
        const good = W.MPChallenge.validate(game, ch, ch.answerKey);
        ok(good.correct === true, game + '/' + ch.templateId + ': الإجابة المرجعية تُقبل');
        const wrongAns = ch.challengeType === 'order'
          ? ch.answerKey.slice().reverse()
          : (ch.challengeType === 'match' ? {} : 'WRONG');
        if (ch.challengeType === 'select' && ch.payload.options && ch.payload.options.length > 1) {
          ok(W.MPChallenge.validate(game, ch, 'WRONG').correct === false, game + ': إجابة خاطئة تُرفض');
        } else if (ch.challengeType === 'order' || ch.challengeType === 'match') {
          ok(W.MPChallenge.validate(game, ch, wrongAns).correct === false, game + ': إجابة خاطئة تُرفض');
        }
        totalChallenges++;
        produced++;
      }
    }
    ok(produced >= 500, game + ' أنتج ' + produced + ' تحديًا عبر 100 seed');
  }
  ok(totalChallenges >= 2500, 'إجمالي التحديات المولدة ' + totalChallenges);
  ok(typeSeen.size >= 4, 'أنواع تفاعل متنوعة: ' + Array.from(typeSeen).join(', '));

  section('إعادة الإنتاج بالـseed نفسه');
  const a = await W.MPChallenge.generate('ladder', { count: 5, difficulty: 3, seed: 'repro' });
  const b = await W.MPChallenge.generate('ladder', { count: 5, difficulty: 3, seed: 'repro' });
  ok(a.length === b.length, 'عدد التحديات متساوٍ');
  ok(a.every((ch, i) => ch.id === b[i].id && JSON.stringify(ch.answerKey) === JSON.stringify(b[i].answerKey)
    && JSON.stringify(ch.payload) === JSON.stringify(b[i].payload)), 'نفس التحدي بالـseed نفسه');
  const c = await W.MPChallenge.generate('ladder', { count: 5, difficulty: 3, seed: 'other' });
  ok(a.some((ch, i) => ch.id !== c[i].id), 'seed مختلف يعطي تحديات مختلفة');

  section('منع التكرار بين الجولات');
  await W.MPAntiRepeat.clear('ladder');
  const first = await W.MPChallenge.generate('ladder', { count: 4, difficulty: 2, seed: 'rep1' });
  ok(first.every(c => W.MPAntiRepeat.wasSeen('ladder', c.signature)), 'البصمات تُسجل بعد التوليد');
  const repeatFiltered = await W.MPChallenge.generate('ladder', { count: 4, difficulty: 2, seed: 'rep1', excludeRecent: true });
  ok(repeatFiltered.length === 0, 'excludeRecent يستبعد كل ما شاهده اللاعب للتو');
  const freshSeed = await W.MPChallenge.generate('ladder', { count: 4, difficulty: 2, seed: 'rep3', excludeRecent: true });
  const overlap = first.filter(f => freshSeed.some(s => s.signature === f.signature)).length;
  ok(overlap === 0, 'المسار الإنتاجي (بذرة جديدة + excludeRecent) لا يعيد تحديًا سابقًا (' + overlap + ')');

  section('محوّلات الألعاب');
  const lad = await W.MPGameAdapters.ladder.build(24);
  const ladTotal = lad.easy.length + lad.medium.length + lad.hard.length;
  ok(ladTotal >= 18, 'محول السلم ينتج أسئلة كافية (' + ladTotal + ')');
  ok(lad.easy.length >= 6 && lad.medium.length >= 6 && lad.hard.length >= 6, 'كل صعوبة ممثلة في السلم');
  ok(['easy', 'medium', 'hard'].every(b => lad[b].every(q => q.o.indexOf(q.ans) > -1)), 'الإجابة الصحيحة ضمن خيارات كل سؤال');
  ok(['easy', 'medium', 'hard'].every(b => lad[b].every(q => new Set(q.o).size === q.o.length)), 'لا خيارات مكررة (بعد تداخل parentOf الرقمي)');
  ok(lad.easy.every(q => q.q && q.exp && q.src), 'لكل سؤال نص وتفسير ومرجع');
  const raceDeck = await W.MPGameAdapters.race.build(18);
  ok(raceDeck.length >= 10, 'محول السباق ينتج تحديات (' + raceDeck.length + ')');
  const DC_CODES = ['000', '100', '200', '300', '400', '500', '600', '700', '800', '900'];
  ok(raceDeck.every(b => DC_CODES.indexOf(b.cat) > -1), 'فئة كل تحدٍّ في السباق من الفئات العشر');
  ok(raceDeck.every(b => b.title && b.exp), 'تحديات السباق تحمل عنوانًا وتفسيرًا');

  const sorterSets = await W.MPGameAdapters.sorter.build(12);
  ok(sorterSets.length >= 6, 'محول الرف ينتج مجموعات ترتيب (' + sorterSets.length + ')');
  ok(sorterSets.every(s => s.calls.length >= 3 && s.title && s.exp), 'كل مجموعة رف مكتملة ومفسّرة');
  const idx0 = await W.MPData.ensureCore();
  ok(sorterSets.every(s => s.calls.every((c, i) => i === 0 || idx0.compareDdc(s.calls[i - 1], c) < 0)), 'أرقام الرف مرتبة ترتيبًا ديويًا صحيحًا');

  const memPairs = await W.MPGameAdapters.minigames.build(8);
  ok(memPairs.length >= 6, 'محول التدريب ينتج أزواجًا (' + memPairs.length + ')');
  ok(memPairs.every(p => p.id && p.term && p.def && p.termId), 'كل زوج مكتمل الحقول');
  ok(new Set(memPairs.map(p => p.id)).size === memPairs.length, 'معرّفات الأزواج فريدة');

  const treeChains = await W.MPGameAdapters.tree.build(8);
  ok(treeChains.length >= 4, 'محول الشجرة ينتج سلاسل (' + treeChains.length + ')');
  ok(treeChains.every(c => c.chain.length >= 2 && c.extra.length >= 2 && c.topic), 'سلاسل الشجرة تحمل سلسلة وبدائل');
  ok(treeChains.every(c => new Set(c.chain.concat(c.extra)).size === c.chain.length + c.extra.length), 'لا تكرار بين السلسلة والبدائل');
  ok(treeChains.every(c => c.chain.length === 2), 'العمق الافتراضي مستويان');
  ok(treeChains.every(c => c.chain.length <= 3), 'لا مستويات مختلقة خارج العلاقات المثبتة');
  const digits = W.MPClassIndex.digitsOf;
  ok(treeChains.every(c => c.codes.length === c.chain.length && c.codes.every((code, i) => i === 0 || (digits(code).length > digits(c.codes[i - 1]).length && digits(code).indexOf(digits(c.codes[i - 1])) === 0))), 'أكواد السلسلة متداخلة رقميًا فعلًا');
  const deepTree = await W.MPGameAdapters.tree.build(24, { depth: 3 });
  ok(deepTree.length > 0 && deepTree.every(c => c.chain.length === 3), 'مستوى متوسط/متقدم يعطي عمق 3 فقط (' + deepTree.length + ')');
  const shallowTree = await W.MPGameAdapters.tree.build(16, { depth: 2 });
  ok(shallowTree.length > 0 && shallowTree.every(c => c.chain.length === 2), 'مستوى مبتدئ يعطي عمق 2 فقط (' + shallowTree.length + ')');
  const treeAgain = await W.MPGameAdapters.tree.build(8);
  ok(treeAgain.some(c => treeChains.every(prev => prev.id !== c.id)), 'كل جولة تحصل على دفعة جديدة من التحديات');

  section('التغذية الراجعة والتقدم');
  const ch = first[0];
  ok(W.MPChallenge.validate('ladder', ch, ch.answerKey).correct === true, 'التحقق يعيد صحة الإجابة المرجعية');
  ok(!!W.MPChallenge.explain('ladder', ch, 'WRONG').explanation, 'الشرح يعيد تفسيرًا لمحاولة خاطئة');
  W.MPProgressEngine.recordAttempt({ gameId: 'ladder', challengeId: ch.id, templateId: ch.templateId, conceptIds: ch.conceptIds, correct: true, difficulty: 2 });
  W.MPProgressEngine.recordAttempt({ gameId: 'ladder', challengeId: ch.id + 'x', templateId: ch.templateId, conceptIds: ch.conceptIds, correct: false, difficulty: 2 });
  const summary = W.MPProgressEngine.getSummary('ladder');
  ok(summary.attempts === 2 && summary.correct === 1, 'سجل المحاولات موحّد');
  const mastery = W.MPProgressEngine.getMastery(ch.conceptIds[0]);
  ok(mastery.attempts === 2, 'إتقان المفهوم يُحدَّث');

  section('الحالات الحدّية');
  let err = null;
  try { await W.MPChallenge.generate('hangman', { count: 3, seed: 1 }); }
  catch (e) { err = e; }
  ok(!!err && err.code === 'NO_TEMPLATES', 'لا توليد صامت بلا قوالب: ' + (err && err.code));
  ok((await W.MPData.getClassification('999.999')).length === 0, 'رمز غير موجود يعيد مصفوفة فارغة');
  const badLoad = await W.MPData.load('nope').catch(e => e);
  ok(badLoad && badLoad.code === 'UNKNOWN_PACKAGE', 'حزمة غير معروفة ترفض بوضوح');
  W.localStorage.setItem('maktabaplay.mastery.v1', '{تالف');
  ok(W.MPProgressEngine.getSummary('ladder').attempts === 2, 'مفتاح قديم تالف لا يُسقط حالة التعلم الموحّدة');
  W.localStorage.setItem('maktabaplay.learner.v2', '{تالف');
  ok(W.MPLearner.getSummary('ladder').attempts === 2, 'مفتاح التعلم التالف لا يمحو الحالة المحمّلة في الذاكرة');
  ok(W.MPLearner.getDiagnostics().migration.ran === true, 'الترحيل من المخازن القديمة سُجّل');

  section('نظام الأيقونات (مصدر الرسم داخل sprite)');
  const sprite = fs.readFileSync(path.join(root, 'assets/icons/sprite.svg'), 'utf8');
  const symbolTags = sprite.match(/<symbol\b[^>]*>/g) || [];
  const symbolIds = (sprite.match(/<symbol\b[^>]*\bid="([^"]+)"/g) || [])
    .map(t => (t.match(/id="([^"]+)"/) || [])[1]);
  ok(symbolTags.length >= 70, 'عدد الرموز في sprite: ' + symbolTags.length);
  ok(new Set(symbolIds).size === symbolIds.length, 'معرّفات الرموز فريدة');
  ok(symbolTags.every(t => /viewBox="0 0 24 24"/.test(t)), 'كل رمز يحمل viewBox 0 0 24 24');
  /* الخصائص داخل الرمز نفسه: <use href> الخارجي لا يورّث CSS الواجهة */
  ok(symbolTags.every(t => /fill="(none|currentColor)"/.test(t) && /stroke="(none|currentColor)"/.test(t)),
    'كل رمز يعرّف fill وstroke داخل الرمز (لا أيقونة سوداء افتراضية)');
  const iconsJs = fs.readFileSync(path.join(root, 'assets/js/icons.js'), 'utf8');
  const declaredNames = (iconsJs.match(/'[a-z0-9-]+'/g) || []).map(s => s.replace(/'/g, ''));
  const missingInSprite = symbolIds.filter(id => !iconsJs.includes("'" + id + "'"));
  ok(missingInSprite.length === 0, 'كل رمز في sprite مذكور في MPIcons.names: ' + missingInSprite.join(', '));
  ok(/width="1em" height="1em" viewBox="0 0 24 24"/.test(iconsJs), 'SVG الناتج يحمل width/height/viewBox صراحة');
  ok(/setMode/.test(iconsJs) && /mode === 'emoji'/.test(iconsJs), 'وضع Emoji مركزي متاح عبر MPIcons.setMode');
  const tokensCss = fs.readFileSync(path.join(root, 'assets/css/brand-tokens.css'), 'utf8');
  ok(/\.mp-icon\s*\{[^}]*width:\s*1em/.test(tokensCss), '.mp-icon مقيّد بـ1em لا بحجم SVG الافتراضي');
  ok(/\.path-step\s+\.mp-icon\s*\{[^}]*width:\s*14px/.test(tokensCss), 'أيقونة رابط المسار 14px داخل سياق النص');
  ok(!/(^|\})\s*svg\s*\{[^}]*width:\s*100%/m.test(tokensCss), 'لا قاعدة عامة تجعل كل SVG بعرض 100%');
  const experienceCss = fs.readFileSync(path.join(root, 'assets/css/mp-experience.css'), 'utf8');
  ok(!/--mp-rose\s*:/.test(experienceCss), 'لا إعادة تعريف لتوكن --mp-rose خارج brand-tokens');
  ok(/--mp-burgundy\s*:/.test(tokensCss) && /--mp-rose\s*:/.test(tokensCss), 'Burgundy وRose توكنان منفصلان');
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  ok(/\.path-step\s*\{[^}]*display:\s*inline-flex/s.test(indexHtml), 'روابط المسارات inline-flex لا عناصر متمددة');
  ok(/\.path-step\s*\{[^}]*min-height:\s*32px/s.test(indexHtml), 'ارتفاع رابط المسار مقيّد (32px)');

  section('تسرّب السجلات غير المعتمدة والخرائط الملتبسة');
  const approvedRec = (id, code, topic, status) => ({
    id: id, classification: code, topic: topic, source_id: 'fixture-synthetic',
    review_status: status || 'approved', content_status: status || 'approved',
    classification_type: 'standard_decimal'
  });
  const leakRecords = [
    approvedRec('a-025', '025', 'عمليات المكتبات'),
    approvedRec('a-0254', '025.4', 'الفهرسة الموضوعية'),
    approvedRec('a-02543', '025.431', 'التكشيف الموضوعي'),
    approvedRec('c-02545', '025.45', 'سجل مرشح لا يجوز عرضه', 'candidate')
  ];
  const leakIndex = W.MPClassIndex.build(leakRecords.filter(r => r.review_status === 'approved'));
  ok(leakIndex.codes.indexOf('025.45') === -1, 'الفهرس المقيّد لا يحتوي كود السجل المرشح');
  ok(leakIndex.childrenOf('025.4').every(c => c.code !== '025.45'), 'أبناء 025.4 لا تشمل المرشح');
  const leakTpl = W.MPChallenge._templates.get('ddc-navigate-child');
  let leakHits = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const ctx = {
      gameId: 'tree', difficulty: 4, rng: W.MPChallenge.makeRng('leak' + seed),
      index: leakIndex, records: leakIndex.records,
      allowedStatuses: ['approved', 'demo-approved']
    };
    const built = leakTpl.build(ctx);
    if (!built) continue;
    const blob = JSON.stringify(built);
    if (blob.indexOf('025.45') > -1 || blob.indexOf('c-02545') > -1) leakHits++;
  }
  ok(leakHits === 0, 'سجل candidate لا يظهر في خيارات الشجرة ولا إجاباتها (' + leakHits + ')');

  const ambiguousIndex = W.MPClassIndex.build([
    approvedRec('amb-1', '510', 'الرياضيات'),
    approvedRec('amb-2', '510', 'الإحصاء'),
    approvedRec('ok-1', '020', 'علم المكتبات'),
    approvedRec('ok-2', '025', 'عمليات المكتبات'),
    approvedRec('ok-3', '070', 'الصحافة'),
    approvedRec('ok-4', '090', 'المخطوطات')
  ]);
  ok(ambiguousIndex.topicOf('510') === null, 'الكود ذو العنوانين المتباينين = ambiguous-mapping');
  ok(ambiguousIndex.isAmbiguous('510') === true && ambiguousIndex.isAmbiguous('020') === false, 'تمييز الكود الملتبس');
  const ambTpl = W.MPChallenge._templates.get('ddc-topic-code');
  let ambHits = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const built = ambTpl.build({ rng: W.MPChallenge.makeRng('amb' + seed), index: ambiguousIndex, records: ambiguousIndex.records });
    const blob = JSON.stringify(built);
    if (blob.indexOf('510') > -1) ambHits++;
  }
  ok(ambHits === 0, 'الكود الملتبس لا ينتج سؤال موضوع↔رقم (' + ambHits + ')');

  section('تمييز العلاقات المستنتجة من الموثّقة');
  const navCh = await W.MPChallenge.generate('tree', { count: 3, difficulty: 4, seed: 'rel' });
  const nav = navCh.filter(c => c.templateId === 'ddc-navigate-child');
  ok(nav.length > 0, 'توليد تحديات تنقل في الشجرة');
  ok(nav.every(c => Array.isArray(c.relations) && c.relations.length === 1), 'كل تحدٍّ تنقل يحمل وصف العلاقة');
  ok(nav.every(c => c.relations[0].documented === false && c.relations[0].inferenceMethod), 'العلاقة معلنة مستنتجة لا موثّقة');
  ok(nav.every(c => /مستنتج/.test(c.explanation)), 'التفسير يصرّح بأن النمط مستنتج من الأرقام');

  section('تفرد أسئلة السلم عبر الصعوبات');
  let ladderDup = 0;
  let ladderQ = 0;
  for (let round = 0; round < 12; round++) {
    const buckets = await W.MPGameAdapters.ladder.build(24);
    const all = buckets.easy.concat(buckets.medium, buckets.hard);
    const ids = all.map(q => q.id);
    ladderQ += ids.length;
    if (new Set(ids).size !== ids.length) ladderDup++;
  }
  ok(ladderDup === 0, 'لا سؤال مكرر بين easy/medium/hard داخل الجلسة (' + ladderQ + ' سؤالًا)');
  ok(ladderQ > 0, 'السلم ينتج أسئلة فعلية');

  section('الألعاب التسع — مولّدات وقت التشغيل');
  W.MPChallenge._templates.size >= 7 && ok(true, 'قوالب التصنيف: ' + W.MPChallenge._templates.size);
  const termStatus = await W.MPTerms.prepare();
  ok(termStatus.ready, 'حزمة المصطلحات المركزية محمّلة: ' + termStatus.error);
  ok(termStatus.terms >= 60, 'مصطلحات مؤهلة من السجل المركزي: ' + termStatus.terms);
  ok(termStatus.diagnostics.counts.terms.eligible === termStatus.terms, 'الأهلية محسوبة من السجل المركزي (terms)');
  ok(termStatus.diagnostics.counts.definitions.eligible === 0,
    'تعريفات السجل المركزي في review لا تدخل اللعب: ' + JSON.stringify(termStatus.diagnostics.counts.definitions));
  const hangmanRound = W.MPTerms.buildRound({ count: 24, seed: 20261129 });
  ok(hangmanRound.length >= 20, 'هانج مان يولّد مصطلحات من السجل المركزي: ' + hangmanRound.length);
  ok(hangmanRound.every(q => q.word && q.hint && q.hint.length > 10), 'كل كلمة لها تلميح من سجل مركزي مؤهل');
  ok(hangmanRound.every(q => q.contentStatus === 'demo-approved' && q.rightsStatus === 'original'),
    'كل كلمة تحمل حالة وحقوق سجلها المركزي');
  ok(hangmanRound.every(q => q.hint.indexOf('التعريف') !== 0), 'لا تعريف في review يُعرض كتعريف معتمد');
  ok(hangmanRound.every(q => q.conceptId && W.MPContent.getConceptSync(q.conceptId)),
    'كل كلمة مرتبطة بمفهوم موجود في السجل المركزي');
  ok(new Set(hangmanRound.map(q => q.conceptId)).size === hangmanRound.length, 'لا تكرار للمصطلح داخل الجولة');
  const hangmanAgain = W.MPTerms.buildRound({ count: 24, seed: 20261129 });
  ok(JSON.stringify(hangmanAgain.map(q => q.word)) === JSON.stringify(hangmanRound.map(q => q.word)), 'توليد هانج مان حتمي بالـseed');
  ok(W.MPTerms.sameWord('الفهرسة', 'الفهرسه') && W.MPTerms.sameWord('إعارة', 'اعارة'), 'تطبيع عربي للمقارنة');
  ok(W.MPTerms.normalize('الرقم  الدولى') === W.MPTerms.normalize('الرقم الدولي'), 'تطبيع المسافات والمصطلحات متعددة الكلمات');
  ok(W.MPTerms.isPlayable('الرقم الدولي') && !W.MPTerms.isPlayable('ISBN') && !W.MPTerms.isPlayable('اب'), 'استبعاد غير العربي والقصير جدًا');

  const marcCases = W.MPMarc.generateSet({ seed: 20261129 });
  ok(marcCases.length >= 6, 'محقق MARC يولّد حالات: ' + marcCases.length);
  ok(marcCases.every(c => W.MPMarc.validateCase(c).valid), 'كل حالة MARC يثبتها مدققها: ' + JSON.stringify(marcCases.map(c => W.MPMarc.validateCase(c).errors).filter(e => e.length)));
  ok(marcCases.every(c => c.record.filter(f => f.bad).length === 1 || c.id.indexOf('264-missing') > -1), 'خطأ واحد فقط لكل حالة');
  ok(marcCases.every(c => c.why && c.source && c.source.url && c.accept.length), 'لكل حالة تبرير ومصدر وإجابة مقبولة');
  ok(marcCases.every(c => c.synthetic === true), 'كل الحالات معلنة اصطناعية');
  ok(marcCases.every(c => W.MPMarc.checkAnswer(c, c.expected).correct), 'الإجابة المتوقعة تُقبل');
  ok(marcCases.every(c => W.MPMarc.checkAnswer(c, 'ZZZ').correct === false), 'الإجابة الخاطئة تُرفض');
  ok(new Set(marcCases.map(c => c.id)).size === marcCases.length, 'معرّفات الحالات فريدة');

  const patrons = W.MPPatrons.buildPool(14, { seed: 20261129 });
  ok(patrons.length === 14, 'موجّه المستفيدين يولّد سيناريوهات: ' + patrons.length);
  ok(patrons.every(p => p.zone && ['reading', 'reference', 'digital', 'lending'].indexOf(p.zone) > -1), 'كل سيناريو له قسم خدمة صحيح');
  ok(patrons.every(p => p.phrases.length === 3 && p.rubric && p.rubric.correctZone === p.zone), 'لكل سيناريو صياغات ومعيار توجيه');
  ok(patrons.every(p => p.synthetic === true), 'كل السيناريوهات تدريبية معلنة');
  ok(new Set(patrons.map(p => p.need + '|' + p.clarity + '|' + p.sourceType)).size > 4, 'تركيب الأبعاد ينتج تنويعًا حقيقيًا');
  const patronsSame = W.MPPatrons.buildPool(14, { seed: 20261129 });
  ok(JSON.stringify(patronsSame.map(p => p.label + p.phrases[0])) === JSON.stringify(patrons.map(p => p.label + p.phrases[0])), 'توليد المستفيدين حتمي بالـseed');

  const tycoonSrc = fs.readFileSync(path.join(root, 'games/library-tycoon/game.js'), 'utf8');
  ok(!/Math\.random/.test(tycoonSrc), 'محاكاة المهندس تستخدم مولّدًا حتميًا لا Math.random');
  ok(/window\.MPTycoon\s*=/.test(tycoonSrc) && /nextRandom/.test(tycoonSrc), 'المحاكاة تكشف الـseed ومولّدها للأحداث');
  ok(/budget/.test(tycoonSrc) && /crisis/i.test(tycoonSrc), 'المحاكاة تُدير ميزانية وأحداثًا لا أسئلة');

  section('لا بنوك جولات ثابتة وقت التشغيل');
  const hangmanSrc = fs.readFileSync(path.join(root, 'games/hangman/game.js'), 'utf8');
  ok(!/word:'الفهرسة'/.test(hangmanSrc), 'بنك كلمات هانج مان الثابت أُزيل');
  ok(/questions:\s*\[\]/.test(hangmanSrc) && /hydrateTerms\(\)/.test(hangmanSrc), 'هانج مان يملأ الجولات من المولّد عند التشغيل');
  const detectiveSrc = fs.readFileSync(path.join(root, 'book-detective.html'), 'utf8');
  ok(!/const CASES = \[/.test(detectiveSrc), 'قائمة CASES الثابتة أُزيلت');
  ok(/MPMarc\.generateSet/.test(detectiveSrc), 'المحقق يبني الحالات من المولّد');
  const trafficSrc = fs.readFileSync(path.join(root, 'traffic-controller.html'), 'utf8');
  ok(!/const PATRON_TYPES = \[/.test(trafficSrc), 'قائمة PATRON_TYPES الثابتة أُزيلت');
  ok(/MPPatrons\.buildPool/.test(trafficSrc), 'موجّه المستفيدين يبني الجولات من المولّد');

  section('البيانات الخاصة (إن وُجدت محليًا)');
  const privateCore = path.join(root, 'data/private-classification/01-core/classification-core.json');
  if (fs.existsSync(privateCore)) {
    const json = JSON.parse(fs.readFileSync(privateCore, 'utf8'));
    ok(json.records.length === json.metadata.record_count, 'عدد سجلات الأرشيف الفعلي = المعلن');
    ok(json.records.length === 28814, 'المجموع 28,814: ' + json.records.length);
    const ids = new Set(json.records.map(r => r.id));
    ok(ids.size === json.records.length, 'معرّفات الأرشيف فريدة: ' + ids.size);
    const codes = new Map();
    json.records.forEach(r => codes.set(r.classification, (codes.get(r.classification) || 0) + 1));
    const dup = Array.from(codes.values()).filter(n => n > 1).length;
    console.log('    (خاص) أكواد متكررة مجموعاتها: ' + dup + ' — محفوظة كما هي، لا تُنشر.');
    const eligible = json.records.filter(r => r.review_status === 'approved' || r.review_status === 'demo-approved').length;
    console.log('    (خاص) سجلات مؤهلة للتوليد حاليًا: ' + eligible + ' (المراجعة البشرية مطلوبة قبل التوليد)');
    ok(eligible === 0, 'الأرشيف الخاص لا يولّد تحديات قبل الاعتماد — مطابق للسياسة');
  } else {
    console.log('    الأرشيف الخاص غير موجود محليًا؛ اختباراته متخطّاة.');
  }

  console.log('\n' + (failures ? 'فشل ' + failures + ' من ' + checks : 'نجح كل الفحوص (' + checks + ')'));
  if (failures) process.exitCode = 1;
}

main().catch(e => {
  console.error('انهيار الاختبار: ' + (e && e.stack || e));
  process.exitCode = 1;
});
