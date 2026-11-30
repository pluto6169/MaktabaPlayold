/* ============================================================
   MaktabaPlay — Review Scheduler
   سياسة فاصلة زمنية بسيطة وشفافة للمراجعة. ليست خوارزمية
   تكرار متباعد مُتحقَّق منها علميًا، ولا تُوصف كذلك.
   ============================================================ */
(function () {
  'use strict';

  const MIN = 60 * 1000;
  const DAY = 24 * 60 * MIN;

  /* فترات متزايدة بعد نجاحات متتالية: يوم، 3، 7، 16، 35 */
  const INTERVALS_DAYS = [1, 3, 7, 16, 35];
  const AFTER_WRONG_MS = 10 * MIN;
  const AFTER_TIMEOUT_MS = 30 * MIN;

  function nextDue(conceptState, outcome, nowAt) {
    const now = Number(nowAt) || Date.now();
    const prev = conceptState || {};
    const streak = Number(prev.streak) || 0;

    if (outcome === 'correct') {
      const nextStreak = streak + 1;
      const index = Math.min(nextStreak, INTERVALS_DAYS.length) - 1;
      const days = INTERVALS_DAYS[index];
      return {
        dueAt: now + days * DAY,
        intervalDays: days,
        streak: nextStreak,
        policy: 'correct+interval'
      };
    }
    if (outcome === 'wrong') {
      return { dueAt: now + AFTER_WRONG_MS, intervalDays: 0, streak: 0, policy: 'wrong+short' };
    }
    if (outcome === 'timeout') {
      return { dueAt: now + AFTER_TIMEOUT_MS, intervalDays: 0, streak: 0, policy: 'timeout+short' };
    }
    /* تعرّض جديد بلا نتيجة: مستحق الآن */
    return { dueAt: now, intervalDays: 0, streak: streak, policy: 'unseen' };
  }

  function isDue(conceptState, nowAt) {
    const now = Number(nowAt) || Date.now();
    if (!conceptState) return true;
    if (!conceptState.dueAt) return true;
    return Number(conceptState.dueAt) <= now;
  }

  /* 1 = مستحق الآن أو متأخر، 0 = غير مستحق قريبًا */
  function urgency(conceptState, nowAt, horizonDays) {
    const now = Number(nowAt) || Date.now();
    const horizon = (Number(horizonDays) || 7) * DAY;
    if (!conceptState || !conceptState.dueAt) return 1;
    const distance = Number(conceptState.dueAt) - now;
    if (distance <= 0) return 1;
    if (distance >= horizon) return 0;
    return Math.round((1 - distance / horizon) * 100) / 100;
  }

  function dueList(state, nowAt) {
    const now = Number(nowAt) || Date.now();
    const concepts = (state && state.concepts) || {};
    return Object.keys(concepts)
      .map(id => ({ conceptId: id, dueAt: concepts[id].dueAt || 0, mastery: concepts[id].mastery || 0 }))
      .filter(row => row.dueAt <= now)
      .sort((a, b) => (a.dueAt - b.dueAt) || String(a.conceptId).localeCompare(String(b.conceptId)));
  }

  function describe() {
    return {
      intervalsDays: INTERVALS_DAYS.slice(),
      afterWrongMinutes: AFTER_WRONG_MS / MIN,
      afterTimeoutMinutes: AFTER_TIMEOUT_MS / MIN,
      note: 'فترات ثابتة قابلة للتفسير؛ لم تُقيَّم علميًا كخوارزمية تكرار متباعد.'
    };
  }

  const api = { nextDue, isDue, urgency, dueList, describe, INTERVALS_DAYS, DAY };
  if (typeof window !== 'undefined') window.MPReview = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
