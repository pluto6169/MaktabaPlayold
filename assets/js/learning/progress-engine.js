/* ============================================================
   MaktabaPlay — Progress / Mastery Engine
   سجل محاولات موحّد لكل الألعاب + تقدير إتقان قابل للتفسير.
   لا يتضارب مع MPProgress: هذا للتفاصيل الدقيقة، وذاك للـXP والشارات.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'maktabaplay.mastery.v1';
  const CAP = 400;

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      const obj = raw ? JSON.parse(raw) : null;
      return obj && typeof obj === 'object' ? obj : { v: 1, concepts: {}, games: {}, attempts: [] };
    } catch (e) {
      return { v: 1, concepts: {}, games: {}, attempts: [] };
    }
  }

  function write(state) {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { }
    return state;
  }

  function num(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; }

  function recordAttempt(event) {
    const e = event || {};
    if (!e.gameId) return null;
    const state = read();
    state.concepts = state.concepts || {};
    state.games = state.games || {};

    const conceptIds = Array.isArray(e.conceptIds) ? e.conceptIds : [];
    conceptIds.forEach(cid => {
      const c = state.concepts[cid] || { attempts: 0, correct: 0, wrong: 0, mastery: 0 };
      c.attempts += 1;
      if (e.correct) c.correct += 1; else c.wrong += 1;
      /* إتقان بسيط: نسبة صحيحة مع وزن للحداثة (EMA) */
      const ratio = c.correct / c.attempts;
      c.mastery = Math.round(((c.mastery || 0) * 0.6 + ratio * 0.4) * 100) / 100;
      c.lastAt = Date.now();
      c.lastDifficulty = num(e.difficulty) || c.lastDifficulty || 1;
      if (!e.correct && e.misconception) c.misconception = String(e.misconception);
      state.concepts[cid] = c;
    });

    const g = state.games[e.gameId] || { attempts: 0, correct: 0, byDifficulty: {} };
    g.attempts += 1;
    if (e.correct) g.correct += 1;
    const d = String(num(e.difficulty) || 1);
    g.byDifficulty[d] = g.byDifficulty[d] || { attempts: 0, correct: 0 };
    g.byDifficulty[d].attempts += 1;
    if (e.correct) g.byDifficulty[d].correct += 1;
    g.lastAt = Date.now();
    state.games[e.gameId] = g;

    state.attempts.push({
      at: Date.now(),
      gameId: e.gameId,
      challengeId: e.challengeId || '',
      templateId: e.templateId || '',
      conceptIds: conceptIds,
      correct: !!e.correct,
      timeout: !!e.timeout,
      difficulty: num(e.difficulty) || 1,
      ms: num(e.timeMs) || 0,
      misconception: e.misconception || ''
    });
    state.attempts = state.attempts.slice(-CAP);
    write(state);

    if (window.MPQuestions && e.challengeId) {
      try { window.MPQuestions.recordItemOutcome(e.gameId, e.challengeId, conceptIds[0], e.correct ? 'correct' : (e.timeout ? 'timeout' : 'wrong')); } catch (err) { }
    }
    return { gameId: e.gameId, correct: !!e.correct };
  }

  function getMastery(conceptId) {
    const state = read();
    return (state.concepts || {})[conceptId] || { attempts: 0, correct: 0, wrong: 0, mastery: 0, lastAt: 0 };
  }

  function getSummary(gameId) {
    const state = read();
    if (gameId) {
      const g = (state.games || {})[gameId];
      if (!g) return { gameId, attempts: 0, correct: 0, accuracy: 0, byDifficulty: {} };
      return {
        gameId,
        attempts: g.attempts,
        correct: g.correct,
        accuracy: g.attempts ? g.correct / g.attempts : 0,
        byDifficulty: g.byDifficulty,
        lastAt: g.lastAt
      };
    }
    const ids = Object.keys(state.games || {});
    const attempts = ids.reduce((s, id) => s + num(state.games[id].attempts), 0);
    const correct = ids.reduce((s, id) => s + num(state.games[id].correct), 0);
    const weak = Object.keys(state.concepts || {})
      .map(id => Object.assign({ id }, state.concepts[id]))
      .filter(c => c.attempts >= 2 && c.mastery < 0.6)
      .sort((a, b) => a.mastery - b.mastery)
      .slice(0, 8);
    return {
      attempts, correct,
      accuracy: attempts ? correct / attempts : 0,
      games: ids.length,
      concepts: Object.keys(state.concepts || {}).length,
      weakConcepts: weak,
      recentAttempts: (state.attempts || []).slice(-10)
    };
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) { }
  }

  window.MPProgressEngine = { recordAttempt, getMastery, getSummary, reset, KEY };
})();
