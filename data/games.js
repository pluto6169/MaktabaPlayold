/* ============================================================
   MaktabaPlay — كتالوج الألعاب (المصدر الوحيد)

   كل لعبة تُعرَّف هنا مرة واحدة فقط: العنوان، الأيقونة، الرابط،
   المجال (domain)، المهارة (skill/skillId)، ونوع النتيجة.
   تقرأ منه: game-progress.js (GAMES/SKILLS)، learner-state.js
   (ربط اللعبة بالمهارة)، واختبار tools/test-games.js.

   المجالات = مجالات data/concepts.json السبعة + «libraries» مجال
   عام لأساسيات علم المكتبات (مهارة skill-foundations في
   data/knowledge/skills.json)، وهو المجال الوحيد غير المدرَج في
   صفحة المجالات لأنها تعرض مجالاتLIS التطبيقية فقط.

   ترتيب التحميل: قبل assets/js/game-progress.js.
   ============================================================ */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.MPGameCatalog = api;
})(this, function () {
  'use strict';

  /* معرّفات المجالات وأسماؤها العربية — مطابقة لـ data/concepts.json */
  var domains = {
    cataloging: { ar: 'الفهرسة والوصف الببليوغرافي', general: false },
    classification: { ar: 'التصنيف وترتيب الرفوف', general: false },
    indexing: { ar: 'التكشيف والاستخلاص', general: false },
    reference: { ar: 'الخدمات المرجعية وخدمة المستفيدين', general: false },
    management: { ar: 'إدارة المكتبات', general: false },
    sources: { ar: 'مصادر المعلومات ومجموعاتها', general: false },
    preservation: { ar: 'الحفظ والصون والرقمنة', general: false },
    libraries: { ar: 'أساسيات علم المكتبات والمعلومات', general: true }
  };

  /* مفاتيح المهارات — المعرّف والنطاق من data/knowledge/skills.json */
  var skills = {
    foundations: { id: 'skill-foundations', domain: 'libraries', name: 'أساسيات علم المكتبات', icon: '🧩' },
    cataloging: { id: 'skill-cataloging', domain: 'cataloging', name: 'الفهرسة الآلية (MARC21/RDA)', icon: '🗂️' },
    classification: { id: 'skill-classification', domain: 'classification', name: 'التصنيف وتنظيم المجموعات (DDC)', icon: '📕' },
    indexing: { id: 'skill-indexing', domain: 'indexing', name: 'التكشيف والعلاقات الموضوعية', icon: '🌿' },
    reference: { id: 'skill-reference', domain: 'reference', name: 'خدمات المستفيدين والمرجع', icon: '🧭' },
    management: { id: 'skill-management', domain: 'management', name: 'إدارة المكتبات والتخطيط', icon: '🏛️' },
    manuscripts: { id: 'skill-manuscripts', domain: 'preservation', name: 'المخطوطات والحفظ', icon: '📜' }
  };

  var games = [
    {
      id: 'hangman', title: 'هانج مان المخطوط', icon: '📜',
      url: 'games/hangman/', domain: 'preservation', skill: 'manuscripts',
      resultType: 'accuracy', kind: 'vocabulary'
    },
    {
      id: 'ladder', title: 'السلم والتصنيف', icon: '🪜',
      url: 'ladder-classification.html', domain: 'classification', skill: 'classification',
      resultType: 'accuracy', kind: 'practice'
    },
    {
      id: 'race', title: 'سباق التصنيف', icon: '🏁',
      url: 'games/classification-race/', domain: 'classification', skill: 'classification',
      resultType: 'accuracy', kind: 'practice'
    },
    {
      id: 'sorter', title: 'رتّب الرف', icon: '📚',
      url: 'shelf-sorter.html', domain: 'classification', skill: 'classification',
      resultType: 'accuracy', kind: 'practice'
    },
    /* شجرة التصنيف الهرمية: تجربة تصنيف لا تكشيف */
    {
      id: 'tree', title: 'سلسلة الفهرس الشجري', icon: '🌳',
      url: 'silsilat_alfahras_tree.html', domain: 'classification', skill: 'classification',
      resultType: 'accuracy', kind: 'hierarchy'
    },
    {
      id: 'minigames', title: 'التدريب السريع', icon: '⚡',
      url: 'minigames.html', domain: 'libraries', skill: 'foundations',
      resultType: 'accuracy', kind: 'vocabulary'
    },
    {
      id: 'tycoon', title: 'مهندس المكتبة', icon: '🏛️',
      url: 'games/library-tycoon/', domain: 'management', skill: 'management',
      resultType: 'performance', kind: 'simulation'
    },
    {
      id: 'detective', title: 'محقق MARC21', icon: '🔍',
      url: 'book-detective.html', domain: 'cataloging', skill: 'cataloging',
      resultType: 'accuracy', kind: 'practice'
    },
    {
      id: 'traffic', title: 'موجّه المستفيدين', icon: '🧭',
      url: 'traffic-controller.html', domain: 'reference', skill: 'reference',
      resultType: 'accuracy', kind: 'practice'
    }
  ];

  var byId = {};
  games.forEach(function (game) { byId[game.id] = game; });

  return {
    version: 1,
    updatedAt: '2026-12-02',
    domains: domains,
    skills: skills,
    games: games,
    byId: byId,
    gameIds: games.map(function (g) { return g.id; }),
    /* المهارة المرتبطة بلعبة، أو null إن لم تكن معرّفة */
    skillFor: function (gameId) {
      var game = byId[String(gameId || '')];
      return game ? skills[game.skill] : null;
    },
    domainLabel: function (domainId) {
      var d = domains[String(domainId || '')];
      return d ? d.ar : '';
    }
  };
});
