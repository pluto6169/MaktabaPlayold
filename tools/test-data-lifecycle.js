/* ============================================================
   MaktabaPlay — فحص دورة حياة البيانات المحلية
   التشغيل: node tools/test-data-lifecycle.js

   يثبت أن مسح التقدم يمسح بيانات التقدم وحدها، وأن أسرار حذف
   التقييمات وهوية الزائر والموافقة وطابور المزامنة تبقى سليمة.
   يشغّل assets/js/mp-local-data.js وassets/js/mp-feedback.js فعليًا
   في سياق VM مصغّر، بلا أي اعتماديات خارجية.
   ============================================================ */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const STORAGE_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'mp-local-data.js'), 'utf8');
const FEEDBACK_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'mp-feedback.js'), 'utf8');
const SHELL_SRC = fs.readFileSync(path.join(ROOT, 'assets', 'js', 'game-shell.js'), 'utf8');

function createStorage(initial) {
  const store = new Map(Object.entries(initial || {}));
  return {
    get length() { return store.size; },
    key(index) { return Array.from(store.keys())[index] || null; },
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(String(key), String(value)); },
    removeItem(key) { store.delete(key); }
  };
}

/* البذرة الكاملة: كل مجموعات البيانات في وقت واحد */
function seed() {
  return {
    'maktabaplay.progress.v2': '{"xp":120}',
    'maktabaplay.best.v1': '{"hangman":{"best":90}}',
    'maktabaplay.settings.v1': '{"sfx":true}',
    'maktabaplay.music.v1': '1',
    'maktabaplay.recent.v1': '["q1"]',
    'maktabaplay.streakMilestone.v1': '7',
    'maktabaplay.learner.v2': '{"attempts":[]}',
    'maktabaplay.learner.v2.migratedAt': '2026-12-01',
    'maktabaplay.learning.v1': '{}',
    'maktabaplay.mastery.v1': '{}',
    'maktabaplay.exposure.v1': '{}',
    'maktabaplay.itemstats.v1': '{}',
    'maktabaplay.consent.v1': 'denied',
    'maktabaplay.visitor.v1': 'visitor_abcdefgh1234',
    'maktabaplay.deleteToken.v1': 'deviceToken_00000000000000000001',
    'maktabaplay.sync.v1': '{"sessions":[{"id":"s1"}]}',
    'maktabaplay.feedback.token.hangman.fb_abc123': 'tok_hangman_00000000001',
    'maktabaplay.feedback.token.ladder.fb_def456': 'tok_ladder_00000000002',
    'maktabaplay.feedback.hangman.p1abc': '1',
    'maktaba:storage': '{"badges":[]}',
    'maktaba_save_v4': '{"day":3}',
    'ml_no_timer': '0',
    'ml_tut_hangman': '1',
    'ml_tut_ladder': '1',
    'maktaba:howto:hangman': '1'
  };
}

function loadStorageModule(storage) {
  const sandbox = { localStorage: storage, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(STORAGE_SRC, sandbox);
  return sandbox.MPLocalData;
}

function loadFeedbackModule(storage, calls, respond) {
  const element = () => ({
    appendChild() {}, setAttribute() {}, addEventListener() {}, style: {}, classList: { add() {}, remove() {} }
  });
  const document = {
    readyState: 'complete',
    currentScript: null,
    head: element(),
    body: element(),
    createElement: element,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const sandbox = {
    document,
    location: { pathname: '/my-learning.html' },
    localStorage: storage,
    console,
    setTimeout,
    URL,
    MPBackendConfig: { apiUrl: 'https://api.test/' },
    fetch(url, options) {
      calls.push({ url, options });
      return Promise.resolve(respond(url, options));
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(FEEDBACK_SRC, sandbox);
  return sandbox.MPFeedback;
}

function response(status) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve({}) };
}

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ ok: true });
    console.log('  ✓ ' + name);
  } catch (error) {
    results.push({ ok: false, error });
    console.log('  ✗ ' + name + ' — ' + error.message);
  }
}
function checkAsync(name, fn) {
  return fn().then(
    () => { results.push({ ok: true }); console.log('  ✓ ' + name); },
    error => { results.push({ ok: false, error }); console.log('  ✗ ' + name + ' — ' + error.message); }
  );
}

async function main() {
  console.log('\n1) تصنيف المفاتيح');

  let storage = createStorage(seed());
  let MPLocalData = loadStorageModule(storage);

  check('لا تتداخل أي قائمة مسح مع المفاتيح المحمية', () => {
    const report = MPLocalData.selfCheck();
    /* مقارنة نصية: مصفوفات سياق VM لا تشترك prototype مع مصفوفات هذا الملف */
    assert.equal(report.overlap.join(','), '');
    assert.equal(report.ok, true);
  });
  check('سرّ تقييم يُعدّ محميًا', () => {
    assert.equal(MPLocalData.isProtected('maktabaplay.feedback.token.hangman.fb_abc123'), true);
    assert.equal(MPLocalData.isProtected('maktabaplay.feedback.hangman.p1abc'), true);
    assert.equal(MPLocalData.isProtected('maktabaplay.consent.v1'), true);
    assert.equal(MPLocalData.isProtected('maktabaplay.progress.v2'), false);
    assert.equal(MPLocalData.isProtected('ml_tut_hangman'), false);
  });

  console.log('\n2) مسح التقدم المحلي');

  MPLocalData.clearProgress();

  check('بيانات التقدم حُذفت', () => {
    ['maktabaplay.progress.v2', 'maktabaplay.best.v1', 'maktabaplay.settings.v1',
      'maktabaplay.music.v1', 'maktabaplay.recent.v1', 'maktabaplay.streakMilestone.v1',
      'maktaba:storage', 'maktaba_save_v4', 'ml_no_timer']
      .forEach(key => assert.equal(storage.getItem(key), null, key + ' لم يُحذف'));
  });
  check('سرّ حذف الزائر بقي محفوظًا', () => {
    assert.equal(storage.getItem('maktabaplay.deleteToken.v1'), 'deviceToken_00000000000000000001');
  });
  check('أسرار حذف التقييمات بقيت محفوظة', () => {
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_abc123'), 'tok_hangman_00000000001');
    assert.equal(storage.getItem('maktabaplay.feedback.token.ladder.fb_def456'), 'tok_ladder_00000000002');
  });
  check('هوية الزائر والموافقة لم تتغيرا', () => {
    assert.equal(storage.getItem('maktabaplay.visitor.v1'), 'visitor_abcdefgh1234');
    assert.equal(storage.getItem('maktabaplay.consent.v1'), 'denied');
  });
  check('طابور المزامنة لم يُفقد', () => {
    assert.equal(storage.getItem('maktabaplay.sync.v1'), '{"sessions":[{"id":"s1"}]}');
  });
  check('بيانات التعلم المحلية بقيت (لها مسار مستقل)', () => {
    assert.equal(storage.getItem('maktabaplay.learner.v2'), '{"attempts":[]}');
  });
  check('شروح الألعاب بقيت (زرها مستقل)', () => {
    assert.equal(storage.getItem('ml_tut_hangman'), '1');
  });

  console.log('\n3) المسح المستقل لكل مجموعة');

  storage = createStorage(seed());
  MPLocalData = loadStorageModule(storage);
  MPLocalData.clearLearning();
  check('مسح التعلم يحذف بيانات التعلم فقط', () => {
    assert.equal(storage.getItem('maktabaplay.learner.v2'), null);
    assert.equal(storage.getItem('maktabaplay.mastery.v1'), null);
    assert.equal(storage.getItem('maktabaplay.progress.v2'), '{"xp":120}');
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_abc123'), 'tok_hangman_00000000001');
    assert.equal(storage.getItem('maktabaplay.consent.v1'), 'denied');
  });

  storage = createStorage(seed());
  MPLocalData = loadStorageModule(storage);
  MPLocalData.clearTutorials();
  check('مسح الشروح يحذف ml_tut_ فقط', () => {
    assert.equal(storage.getItem('ml_tut_hangman'), null);
    assert.equal(storage.getItem('ml_tut_ladder'), null);
    assert.equal(storage.getItem('maktaba:howto:hangman'), null);
    assert.equal(storage.getItem('maktabaplay.progress.v2'), '{"xp":120}');
  });

  storage = createStorage(seed());
  MPLocalData = loadStorageModule(storage);
  const audit = MPLocalData.audit();
  check('لقطة الجرد تصنّف المجموعات', () => {
    assert.equal(audit.progress.length, 9);
    assert.equal(audit.learning.length, 6);
    assert.equal(audit.protected.length, 4);
    assert.equal(audit.feedbackKeys, 3);
    assert.equal(audit.tutorialKeys, 3);
  });

  console.log('\n4) واجهة إدارة التقييمات (بلا كشف الأسرار)');

  let calls = [];
  storage = createStorage(seed());
  let feedback = loadFeedbackModule(storage, calls, () => response(200));
  const rows = feedback.stored();

  check('تُعرض تقييمات هذا المتصفح كلها', () => {
    assert.equal(rows.length, 2);
    assert.equal(rows.map(r => r.gameId + '/' + r.id).sort().join(','), 'hangman/fb_abc123,ladder/fb_def456');
  });
  check('الأسرار لا تظهر في القائمة المسلَّمة للواجهة', () => {
    const text = JSON.stringify(rows);
    assert.equal(text.indexOf('tok_hangman_00000000001'), -1);
    assert.equal(text.indexOf('tok_ladder_00000000002'), -1);
  });

  await checkAsync('حذف ناجح يمسح السرّ من الجهاز', async () => {
    const result = await feedback.remove('hangman', 'fb_abc123');
    assert.equal(result.ok, true);
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_abc123'), null);
    const call = calls.find(c => c.options && c.options.method === 'DELETE');
    assert.equal(call.options.headers['x-feedback-token'], 'tok_hangman_00000000001');
  });

  calls = [];
  storage = createStorage(seed());
  feedback = loadFeedbackModule(storage, calls, () => response(403));
  await checkAsync('403 يُبقي السرّ ويرجع فشلًا مفهومًا', async () => {
    const result = await feedback.remove('ladder', 'fb_def456');
    assert.equal(result.ok, false);
    assert.equal(storage.getItem('maktabaplay.feedback.token.ladder.fb_def456'), 'tok_ladder_00000000002');
  });

  calls = [];
  storage = createStorage(seed());
  feedback = loadFeedbackModule(storage, calls, () => response(500));
  await checkAsync('5xx يُبقي السرّ قابلًا للمحاولة', async () => {
    const result = await feedback.remove('hangman', 'fb_abc123');
    assert.equal(result.ok, false);
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_abc123'), 'tok_hangman_00000000001');
  });

  calls = [];
  storage = createStorage(seed());
  feedback = loadFeedbackModule(storage, calls, () => response(404));
  await checkAsync('404 يُعدّ حذفًا منتهيًا فيُمسح السرّ', async () => {
    const result = await feedback.remove('hangman', 'fb_abc123');
    assert.equal(result.ok, true);
    assert.equal(storage.getItem('maktabaplay.feedback.token.hangman.fb_abc123'), null);
  });

  calls = [];
  storage = createStorage({});
  feedback = loadFeedbackModule(storage, calls, () => response(200));
  await checkAsync('سجل بلا سرّ لا يُحذف ولا يُرسل طلبًا', async () => {
    const result = await feedback.remove('hangman', 'fb_missing');
    assert.equal(result.ok, false);
    assert.equal(calls.length, 0);
  });

  console.log('\n5) الربط الثابت في الصفحات');

  check('game-shell لم يعد يمسح بالبادئة العامة', () => {
    assert.equal(SHELL_SRC.indexOf("k.indexOf('maktabaplay.') === 0 || k.indexOf('ml_') === 0"), -1);
    assert.ok(SHELL_SRC.indexOf('MPLocalData.clearProgress()') > -1, 'game-shell لا يستدعي مسح التقدم الصريح');
  });
  check('كل صفحة تستخدم game-shell تحمّل mp-storage قبله', () => {
    const pages = fs.readdirSync(ROOT)
      .filter(f => f.endsWith('.html'))
      .concat(['games/hangman/index.html', 'games/classification-race/index.html', 'games/library-tycoon/index.html']);
    const users = pages.filter(p => fs.readFileSync(path.join(ROOT, p), 'utf8').indexOf('game-shell.js') > -1);
    assert.ok(users.length >= 9, 'عدد الصفحات التي تستخدم game-shell أقل من المتوقع: ' + users.length);
    users.forEach(page => {
      const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
      const shell = html.indexOf('game-shell.js');
      const storageTag = html.indexOf('mp-local-data.js');
      assert.ok(storageTag > -1, page + ' لا تحمّل mp-local-data.js');
      assert.ok(storageTag < shell, page + ' تحمّل mp-local-data.js بعد game-shell.js');
    });
  });
  check('صفحة «تعلّمي» تحوي مركز «إدارة بياناتي»', () => {
    const html = fs.readFileSync(path.join(ROOT, 'my-learning.html'), 'utf8');
    assert.ok(html.indexOf('data-mp-feedback-list') > -1, 'قائمة التقييمات مفقودة');
    assert.ok(html.indexOf('data-mp-consent') > -1, 'بطاقة الموافقة غير موصولة بالمركز');
    assert.ok(html.indexOf('mp-data-center.js') > -1, 'سكربت مركز البيانات غير محمّل');
    assert.ok(html.indexOf('إدارة بياناتي') > -1);
  });

  const failed = results.filter(r => !r.ok).length;
  console.log('\nالنتيجة: ' + (results.length - failed) + '/' + results.length + ' ناجح');
  if (failed) {
    console.log('\nفشل ' + failed + ' فحصًا.');
    process.exit(1);
  }
  console.log('كل فحوص دورة حياة البيانات نجحت.');
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
