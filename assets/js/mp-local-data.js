/* ============================================================
   MaktabaPlay — تصنيف مفاتيح التخزين المحلي (MPLocalData)

   سبب وجوده: كان مسح «التقدم المحلي» يحذف كل مفتاح يبدأ بـ
   maktabaplay. أو ml_، فيمسح معه سرّ حذف التقييمات وهوية الزائر
   والموافقة وطابور المزامنة. القائمة الصريحة هنا هي المرجع الوحيد
   لما يمكن مسحه، وما يجب حمايته.

   الاسم MPLocalData (لا MPStorage) لأن shared/js/storage.js يملك
   الاسم العالمي MPStorage لحفظ نتائج هانج مان القديم.

   التحميل: قبل assets/js/game-shell.js (الفحص الدائم يتحقق من ذلك).
   ============================================================ */
(function () {
  'use strict';

  /* A. التقدم والعرض — يمسحه زر «مسح التقدم المحلي» */
  var PROGRESS = [
    'maktabaplay.progress.v2',        // XP والشارات والجولات والأخطاء والمهام
    'maktabaplay.best.v1',            // أفضل نتيجة لكل لعبة
    'maktabaplay.settings.v1',        // إعدادات الصوت والحركة
    'maktabaplay.music.v1',           // موافقة تشغيل الموسيقى
    'maktabaplay.recent.v1',          // منع تكرار الأسئلة
    'maktabaplay.streakMilestone.v1', // آخر محطة سلسلة أُعلنت
    'maktaba:storage',                // حفظ نتائج هانج مان القديم (shared/js/storage.js)
    'maktaba_save_v4',                // حفظ جولة مهندس المكتبة
    'ml_no_timer'                     // تفضيل إيقاف المؤقّت في التدريب السريع
  ];

  /* B. بيانات التعلم المحلية — لها زر مستقل في صفحة «تعلّمي» */
  var LEARNING = [
    'maktabaplay.learner.v2',
    'maktabaplay.learner.v2.migratedAt',
    'maktabaplay.learning.v1',
    'maktabaplay.mastery.v1',
    'maktabaplay.exposure.v1',
    'maktabaplay.itemstats.v1'
  ];

  /* C. محمية دائمًا: هوية الزائر والموافقة وأسرار الحذف وطابور المزامنة */
  var PROTECTED = [
    'maktabaplay.consent.v1',
    'maktabaplay.visitor.v1',
    'maktabaplay.deleteToken.v1',
    'maktabaplay.sync.v1'
  ];
  /* كل أسرار حذف التقييمات وعلامات «أُرسل تقييم هذه الجلسة» */
  var PROTECTED_PREFIXES = ['maktabaplay.feedback.'];

  /* شروح الألعاب: زر مستقل، فلا تمسحها عملية مسح التقدم */
  var TUTORIAL_PREFIXES = ['ml_tut_', 'maktaba:howto:'];

  function isProtected(key) {
    var k = String(key == null ? '' : key);
    if (!k) return false;
    if (PROTECTED.indexOf(k) > -1) return true;
    for (var i = 0; i < PROTECTED_PREFIXES.length; i += 1) {
      if (k.indexOf(PROTECTED_PREFIXES[i]) === 0) return true;
    }
    return false;
  }

  function isTutorial(key) {
    var k = String(key == null ? '' : key);
    for (var i = 0; i < TUTORIAL_PREFIXES.length; i += 1) {
      if (k.indexOf(TUTORIAL_PREFIXES[i]) === 0) return true;
    }
    return false;
  }

  function storage() {
    try { return typeof localStorage === 'undefined' ? null : localStorage; } catch (e) { return null; }
  }

  /* يحذف المفاتيح المذكورة فقط، ويتجاهل أي مفتاح محمي ولو أُضيف بالخطأ */
  function removeKeys(keys) {
    var store = storage();
    var removed = [];
    if (!store) return removed;
    for (var i = 0; i < keys.length; i += 1) {
      var key = keys[i];
      if (isProtected(key)) continue;
      try {
        if (store.getItem(key) === null) continue;
        store.removeItem(key);
        removed.push(key);
      } catch (e) { /* وضع خاص أو تخزين ممتلئ */ }
    }
    return removed;
  }

  function clearProgress() { return removeKeys(PROGRESS); }
  function clearLearning() { return removeKeys(LEARNING); }

  function clearTutorials() {
    var store = storage();
    var removed = [];
    if (!store) return removed;
    var keys = [];
    try {
      for (var i = 0; i < store.length; i += 1) {
        var key = store.key(i);
        if (key && isTutorial(key)) keys.push(key);
      }
      keys.forEach(function (key) { store.removeItem(key); removed.push(key); });
    } catch (e) { /* وضع خاص */ }
    return removed;
  }

  /* لقطة للفحص والتوثيق: ما هو موجود الآن من كل مجموعة */
  function audit() {
    var store = storage();
    function present(keys) {
      return keys.map(function (key) {
        var has = false;
        try { has = !!store && store.getItem(key) !== null; } catch (e) { has = false; }
        return { key: key, present: has };
      });
    }
    var tutorials = 0;
    var tokens = 0;
    try {
      for (var i = 0; store && i < store.length; i += 1) {
        var key = store.key(i);
        if (!key) continue;
        if (isTutorial(key)) tutorials += 1;
        if (key.indexOf(PROTECTED_PREFIXES[0]) === 0) tokens += 1;
      }
    } catch (e) { /* وضع خاص */ }
    return {
      progress: present(PROGRESS),
      learning: present(LEARNING),
      protected: present(PROTECTED),
      feedbackKeys: tokens,
      tutorialKeys: tutorials
    };
  }

  /* تُستخدم في الفحص الدائم: لا يجوز أن تتداخل أي مجموعة مع المحمي */
  function selfCheck() {
    var overlap = PROGRESS.concat(LEARNING).filter(isProtected);
    return { ok: overlap.length === 0, overlap: overlap };
  }

  window.MPLocalData = {
    PROGRESS_KEYS: PROGRESS.slice(),
    LEARNING_KEYS: LEARNING.slice(),
    PROTECTED_KEYS: PROTECTED.slice(),
    protectedPrefixes: PROTECTED_PREFIXES.slice(),
    tutorialPrefixes: TUTORIAL_PREFIXES.slice(),
    isProtected: isProtected,
    isTutorial: isTutorial,
    clearProgress: clearProgress,
    clearLearning: clearLearning,
    clearTutorials: clearTutorials,
    audit: audit,
    selfCheck: selfCheck
  };
})();
