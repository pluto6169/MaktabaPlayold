/* ============================================================
   MaktabaPlay — Progress / Mastery Engine (واجهة توافق)
   لم يبقَ هنا مخزن إتقان مستقل: المصدر الوحيد هو MPLearner
   (maktabaplay.learner.v2) الذي يهاجر المخازن القديمة مرة واحدة.
   هذه الواجهة تحفظ أسماء الدوال القديمة كي لا تتغير الألعاب.
   ============================================================ */
(function () {
  'use strict';

  function learner() {
    return typeof window !== 'undefined' ? window.MPLearner : null;
  }

  function zeroMastery() {
    return { attempts: 0, correct: 0, wrong: 0, timeouts: 0, mastery: 0, lastAt: 0, dueAt: 0, streak: 0, tags: [] };
  }

  function recordAttempt(event) {
    const L = learner();
    if (!L) {
      if (window.console) console.warn('MPProgressEngine: MPLearner غير محمّل — لم تُسجَّل المحاولة');
      return null;
    }
    return L.recordAttempt(event);
  }

  function getMastery(conceptId) {
    const L = learner();
    return L ? L.getMastery(conceptId) : zeroMastery();
  }

  function getSummary(gameId) {
    const L = learner();
    if (!L) {
      return gameId
        ? { gameId, attempts: 0, correct: 0, accuracy: 0, byDifficulty: {} }
        : { attempts: 0, correct: 0, accuracy: 0, games: 0, concepts: 0, weakConcepts: [], recentAttempts: [] };
    }
    return L.getSummary(gameId);
  }

  /* تصفير التعلم فقط: XP والشارات والمسارات تبقى في MPProgress */
  function reset() {
    const L = learner();
    if (!L) return;
    L.reset();
    try {
      Object.keys(L.LEGACY_KEYS).forEach(name => {
        if (name === 'progress') return; /* لا نمس XP/الشارات */
        localStorage.removeItem(L.LEGACY_KEYS[name]);
      });
    } catch (e) { /* تجاهل */ }
  }

  const api = {
    recordAttempt,
    getMastery,
    getSummary,
    reset,
    KEY: 'maktabaplay.mastery.v1',
    STATE_KEY: 'maktabaplay.learner.v2',
    authority: 'MPLearner'
  };

  if (typeof window !== 'undefined') window.MPProgressEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
