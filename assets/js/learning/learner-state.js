/* ============================================================
   MaktabaPlay — Learner State (المصدر الوحيد لحالة التعلم)
   إتقان المفاهيم والمهارات، المحاولات، جدولة المراجعة، والتعرض.
   يحفظ في maktabaplay.learner.v2 ويهاجر المخازن القديمة مرة واحدة:
     maktabaplay.mastery.v1   (إتقان المحرك السابق)
     maktabaplay.exposure.v1  (تعرض محرك الأسئلة القديم)
     maktabaplay.itemstats.v1 (إحصاء عناصر قديم)
     maktabaplay.progress.v2  (concepts فقط؛ XP والشارات تبقى في MPProgress)
   لا يُحذف مفتاح قديم قبل نجاح الترحيل، ولا تُحفظ حزم محتوى كاملة.
   ============================================================ */
(function () {
  'use strict';

  const KEY = 'maktabaplay.learner.v2';
  const MIGRATION_KEY = 'maktabaplay.learner.v2.migratedAt';
  const SCHEMA_VERSION = 2;
  const ATTEMPT_CAP = 200;
  const EXPOSURE_CAP = 300;
  const QUEUE_CAP = 200;
  const SESSION_CAP = 20;

  const LEGACY_KEYS = {
    mastery: 'maktabaplay.mastery.v1',
    exposure: 'maktabaplay.exposure.v1',
    itemStats: 'maktabaplay.itemstats.v1',
    progress: 'maktabaplay.progress.v2'
  };

  /* ربط اللعبة بالمهارة — من الكتالوج الوحيد data/games.js */
  const GAME_SKILL = (function () {
    const map = {};
    const catalog = (typeof window !== 'undefined' && window.MPGameCatalog) || null;
    if (catalog && catalog.games) {
      catalog.games.forEach(game => {
        const skill = catalog.skills[game.skill];
        if (skill) map[game.id] = skill.id;
      });
    } else if (typeof window !== 'undefined' && window.MPProgress && window.MPProgress.GAMES) {
      Object.keys(window.MPProgress.GAMES).forEach(id => {
        const g = window.MPProgress.GAMES[id];
        if (g && g.skillId) map[id] = g.skillId;
      });
    }
    /* صفحة مطابقة المفاهيم ليست إحدى الألعاب التسع: مهارات أساسية كالتدريب السريع */
    map.match = 'skill-foundations';
    return map;
  })();

  const diagnostics = { migration: null, storage: 'localStorage', lastError: null };

  let memory = null;

  function storage() {
    try {
      if (typeof localStorage === 'undefined') return null;
      localStorage.getItem(KEY);
      return localStorage;
    } catch (e) {
      diagnostics.storage = 'memory';
      diagnostics.lastError = String(e && e.message || e);
      return null;
    }
  }

  function emptyState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      concepts: {},
      skills: {},
      games: {},
      attempts: [],
      reviewQueue: [],
      exposures: {},
      updatedAt: 0
    };
  }

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function round(value) {
    return Math.round(Number(value) * 100) / 100;
  }

  function readJsonSafe(key) {
    const store = storage();
    try {
      const raw = store ? store.getItem(key) : null;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (e) {
      diagnostics.lastError = 'JSON تالف في ' + key;
      return null;
    }
  }

  function normalize(input) {
    const s = emptyState();
    if (!input || typeof input !== 'object') return s;
    const concepts = input.concepts || {};
    Object.keys(concepts).slice(0, 400).forEach(id => {
      const c = concepts[id] || {};
      s.concepts[id] = {
        attempts: num(c.attempts),
        correct: num(c.correct),
        wrong: num(c.wrong),
        timeouts: num(c.timeouts),
        abandoned: num(c.abandoned),
        mastery: Math.max(0, Math.min(1, Number(c.mastery) || 0)),
        lastAt: num(c.lastAt),
        firstAt: num(c.firstAt) || num(c.lastAt),
        dueAt: num(c.dueAt),
        streak: num(c.streak),
        lastDifficulty: num(c.lastDifficulty),
        tags: Array.isArray(c.tags) ? c.tags.slice(0, 5).map(String) : []
      };
    });
    const skills = input.skills || {};
    Object.keys(skills).slice(0, 40).forEach(id => {
      const sk = skills[id] || {};
      s.skills[id] = {
        attempts: num(sk.attempts),
        correct: num(sk.correct),
        wrong: num(sk.wrong),
        mastery: Math.max(0, Math.min(1, Number(sk.mastery) || 0)),
        lastAt: num(sk.lastAt)
      };
    });
    const games = input.games || {};
    Object.keys(games).slice(0, 40).forEach(id => {
      const g = games[id] || {};
      const byDifficulty = {};
      Object.keys(g.byDifficulty || {}).forEach(d => {
        byDifficulty[d] = { attempts: num(g.byDifficulty[d].attempts), correct: num(g.byDifficulty[d].correct) };
      });
      s.games[id] = {
        attempts: num(g.attempts),
        correct: num(g.correct),
        byDifficulty,
        lastAt: num(g.lastAt),
        lastDifficulty: num(g.lastDifficulty) || 2,
        correctStreak: num(g.correctStreak),
        wrongStreak: num(g.wrongStreak),
        sessions: Array.isArray(g.sessions) ? g.sessions.slice(-SESSION_CAP).map(String) : []
      };
    });
    if (Array.isArray(input.attempts)) s.attempts = input.attempts.slice(-ATTEMPT_CAP);
    if (Array.isArray(input.reviewQueue)) s.reviewQueue = input.reviewQueue.slice(0, QUEUE_CAP);
    const exposures = input.exposures || {};
    Object.keys(exposures).slice(0, EXPOSURE_CAP).forEach(id => {
      const e = exposures[id] || {};
      s.exposures[id] = { count: num(e.count), lastAt: num(e.lastAt) };
    });
    s.updatedAt = num(input.updatedAt);
    return s;
  }

  /* ── الترحيل (مرة واحدة، ومع إبقاء المفاتيح القديمة) ── */
  function migrate(state) {
    const store = storage();
    const reported = { ran: false, sources: [], concepts: 0, skills: 0, games: 0, attempts: 0, exposures: 0, errors: [] };
    if (store) {
      try {
        if (store.getItem(MIGRATION_KEY)) { diagnostics.migration = { ran: false, skipped: true, at: num(store.getItem(MIGRATION_KEY)) }; return state; }
      } catch (e) { /* لا مانع */ }
    }
    reported.ran = true;

    const legacyMastery = readJsonSafe(LEGACY_KEYS.mastery);
    if (legacyMastery) {
      reported.sources.push(LEGACY_KEYS.mastery);
      Object.keys(legacyMastery.concepts || {}).forEach(id => {
        const c = legacyMastery.concepts[id] || {};
        if (state.concepts[id]) return;
        const attempts = num(c.attempts);
        const correct = num(c.correct);
        state.concepts[id] = {
          attempts,
          correct,
          wrong: num(c.wrong),
          timeouts: 0,
          abandoned: 0,
          mastery: Math.max(0, Math.min(1, Number(c.mastery) || (attempts ? correct / attempts : 0))),
          lastAt: num(c.lastAt),
          firstAt: num(c.lastAt),
          dueAt: num(c.lastAt),
          streak: 0,
          lastDifficulty: num(c.lastDifficulty),
          tags: c.misconception ? [String(c.misconception)] : []
        };
        reported.concepts += 1;
      });
      Object.keys(legacyMastery.games || {}).forEach(id => {
        const g = legacyMastery.games[id] || {};
        if (!state.games[id]) {
          state.games[id] = {
            attempts: num(g.attempts),
            correct: num(g.correct),
            byDifficulty: g.byDifficulty || {},
            lastAt: num(g.lastAt),
            lastDifficulty: 2,
            correctStreak: 0,
            wrongStreak: 0,
            sessions: []
          };
          reported.games += 1;
        }
      });
      (legacyMastery.attempts || []).forEach(a => {
        if (!a || !a.at) return;
        reported.attempts += 1;
        state.attempts.push({
          id: 'legacy-mastery-' + reported.attempts + '-' + a.at,
          at: num(a.at),
          sessionId: '',
          gameId: String(a.gameId || ''),
          challengeId: String(a.challengeId || ''),
          templateId: String(a.templateId || ''),
          conceptIds: Array.isArray(a.conceptIds) ? a.conceptIds.map(String) : [],
          skillIds: [],
          objectiveIds: [],
          correct: !!a.correct,
          timeout: !!a.timeout,
          difficulty: num(a.difficulty) || 1,
          ms: num(a.ms),
          misconception: String(a.misconception || '')
        });
      });
    }

    const legacyExposure = readJsonSafe(LEGACY_KEYS.exposure);
    if (legacyExposure) {
      reported.sources.push(LEGACY_KEYS.exposure);
      Object.keys(legacyExposure).forEach(gameId => {
        (legacyExposure[gameId] || []).forEach(itemId => {
          const key = String(itemId);
          const row = state.exposures[key] || { count: 0, lastAt: 0 };
          row.count += 1;
          row.lastAt = row.lastAt || Date.now();
          state.exposures[key] = row;
          reported.exposures += 1;
        });
      });
    }

    const legacyStats = readJsonSafe(LEGACY_KEYS.itemStats);
    if (legacyStats) {
      reported.sources.push(LEGACY_KEYS.itemStats);
      Object.keys(legacyStats).forEach(key => {
        const row = legacyStats[key] || {};
        const cid = String(row.conceptId || '').trim();
        if (!cid) return;
        const target = state.exposures[cid] || { count: 0, lastAt: 0 };
        target.count += num(row.shown);
        target.lastAt = Math.max(target.lastAt, num(row.lastAt));
        state.exposures[cid] = target;
        if (!state.concepts[cid] && num(row.shown)) {
          state.concepts[cid] = {
            attempts: num(row.correct) + num(row.wrong) + num(row.timeout),
            correct: num(row.correct),
            wrong: num(row.wrong),
            timeouts: num(row.timeout),
            abandoned: 0,
            mastery: 0,
            lastAt: num(row.lastAt),
            firstAt: num(row.lastAt),
            dueAt: num(row.lastAt),
            streak: 0,
            lastDifficulty: 0,
            tags: []
          };
          reported.concepts += 1;
        }
      });
    }

    /* مفاهيم MPProgress: محاولات وصحيحة فقط، بلا مساس بـXP أو الشارات */
    const legacyProgress = readJsonSafe(LEGACY_KEYS.progress);
    if (legacyProgress && legacyProgress.concepts) {
      reported.sources.push(LEGACY_KEYS.progress);
      Object.keys(legacyProgress.concepts).forEach(id => {
        const p = legacyProgress.concepts[id] || {};
        if (state.concepts[id]) return;
        const attempts = num(p.attempts);
        if (!attempts) return;
        state.concepts[id] = {
          attempts,
          correct: num(p.correct),
          wrong: num(p.wrong),
          timeouts: 0,
          abandoned: 0,
          mastery: num(p.correct) / attempts,
          lastAt: num(p.lastAt),
          firstAt: num(p.lastAt),
          dueAt: num(p.lastAt),
          streak: 0,
          lastDifficulty: 0,
          tags: []
        };
        reported.concepts += 1;
      });
    }

    syncQueue(state);
    state.updatedAt = Date.now();
    const written = write(state);
    if (written && store) {
      try { store.setItem(MIGRATION_KEY, String(Date.now())); } catch (e) { reported.errors.push('تعذّر تثبيت علامة الترحيل'); }
    }
    diagnostics.migration = reported;
    return state;
  }

  function syncQueue(state) {
    const now = Date.now();
    const rows = Object.keys(state.concepts)
      .map(id => ({ conceptId: id, dueAt: state.concepts[id].dueAt || 0, mastery: state.concepts[id].mastery || 0 }))
      .filter(r => r.dueAt <= now)
      .sort((a, b) => (a.dueAt - b.dueAt) || String(a.conceptId).localeCompare(String(b.conceptId)))
      .slice(0, QUEUE_CAP);
    state.reviewQueue = rows;
    return rows;
  }

  function read() {
    const store = storage();
    let raw = null;
    try { raw = store ? store.getItem(KEY) : null; } catch (e) { raw = null; }
    let parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) { diagnostics.lastError = 'مفتاح التعلم تالف'; parsed = null; }
    }
    if (!parsed) {
      if (memory) return memory;
      const fresh = emptyState();
      return migrate(fresh);
    }
    const state = normalize(parsed);
    memory = state;
    if (!store) return state;
    let migrated = false;
    try { migrated = !!store.getItem(MIGRATION_KEY); } catch (e) { migrated = false; }
    return migrated ? state : migrate(state);
  }

  function write(state) {
    memory = state;
    const store = storage();
    if (!store) return false;
    try {
      store.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      diagnostics.storage = 'memory';
      diagnostics.lastError = 'تعذّر حفظ حالة التعلم: ' + String(e && e.name || e);
      return false;
    }
  }

  function skillIdsFor(event) {
    if (Array.isArray(event.skillIds) && event.skillIds.length) return event.skillIds.map(String);
    const g = event.gameId;
    if (window.MPProgress && window.MPProgress.GAMES && window.MPProgress.GAMES[g]) {
      return ['skill-' + window.MPProgress.GAMES[g].skill];
    }
    return GAME_SKILL[g] ? [GAME_SKILL[g]] : [];
  }

  function nextDue(conceptState, outcome, nowAt) {
    if (window.MPReview && typeof window.MPReview.nextDue === 'function') {
      return window.MPReview.nextDue(conceptState, outcome, nowAt);
    }
    const now = Number(nowAt) || Date.now();
    const days = outcome === 'correct' ? 1 : 0;
    return { dueAt: now + days * 86400000 + (outcome === 'correct' ? 0 : 600000), intervalDays: days, streak: outcome === 'correct' ? 1 : 0 };
  }

  function noteExposure(challenges) {
    const list = Array.isArray(challenges) ? challenges : [challenges];
    if (!list.length) return 0;
    const state = read();
    let touched = 0;
    list.forEach(ch => {
      if (!ch) return;
      (ch.conceptIds || []).forEach(cid => {
        const row = state.exposures[String(cid)] || { count: 0, lastAt: 0 };
        row.count += 1;
        row.lastAt = Date.now();
        state.exposures[String(cid)] = row;
        touched += 1;
      });
    });
    const keys = Object.keys(state.exposures);
    if (keys.length > EXPOSURE_CAP) {
      keys.sort((a, b) => (state.exposures[a].lastAt || 0) - (state.exposures[b].lastAt || 0))
        .slice(0, keys.length - EXPOSURE_CAP)
        .forEach(k => { delete state.exposures[k]; });
    }
    write(state);
    return touched;
  }

  function recordAttempt(event) {
    const e = event || {};
    if (!e.gameId) return null;
    const state = read();
    const at = num(e.at) || Date.now();
    const attemptId = String(e.attemptId
      || (e.sessionId && e.challengeId ? e.sessionId + '|' + e.challengeId : '')
      || (e.challengeId ? e.challengeId + '|' + at : ''));

    if (attemptId && state.attempts.some(a => String(a.id) === attemptId)) {
      return { duplicate: true, gameId: e.gameId, correct: !!e.correct };
    }

    /* ثلاث حالات مختلفة: لا إجابة (abandoned) ≠ انتهاء وقت (timeout) ≠ خطأ.
       abandoned ليست دليلًا على معرفة ولا على معرفة ناقصة: تُسجل كنشاط
       وتعرّض، ولا تدخل في مقام الإتقان. */
    const outcome = e.abandoned ? 'abandoned' : e.timeout ? 'timeout' : (e.correct ? 'correct' : 'wrong');
    const conceptIds = Array.isArray(e.conceptIds) ? e.conceptIds.map(String) : [];
    const skillIds = skillIdsFor(e);
    const difficulty = num(e.difficulty) || 1;

    conceptIds.forEach(cid => {
      const c = state.concepts[cid] || {
        attempts: 0, correct: 0, wrong: 0, timeouts: 0, abandoned: 0, mastery: 0,
        lastAt: 0, firstAt: at, dueAt: at, streak: 0, lastDifficulty: difficulty, tags: []
      };
      if (outcome === 'abandoned') {
        c.abandoned = (c.abandoned || 0) + 1;
      } else {
        c.attempts += 1;
        if (outcome === 'correct') c.correct += 1;
        else if (outcome === 'timeout') c.timeouts += 1;
        else c.wrong += 1;
        const ratio = c.attempts ? c.correct / c.attempts : 0;
        c.mastery = round((Number(c.mastery) || 0) * 0.6 + ratio * 0.4);
      }
      c.lastAt = at;
      c.firstAt = c.firstAt || at;
      c.lastDifficulty = difficulty;
      if (outcome === 'wrong' && e.misconception) {
        const tag = String(e.misconception);
        c.tags = c.tags.filter(t => t !== tag).concat([tag]).slice(-5);
      }
      const due = nextDue(c, outcome === 'abandoned' ? 'timeout' : outcome, at);
      c.dueAt = due.dueAt;
      c.streak = due.streak;
      state.concepts[cid] = c;

      const ex = state.exposures[cid] || { count: 0, lastAt: 0 };
      ex.count += 1;
      ex.lastAt = at;
      state.exposures[cid] = ex;
    });

    skillIds.forEach(sid => {
      if (outcome === 'abandoned') return;   /* لا دليل من محاولة لم تُجب */
      const sk = state.skills[sid] || { attempts: 0, correct: 0, wrong: 0, mastery: 0, lastAt: 0 };
      sk.attempts += 1;
      if (outcome === 'correct') sk.correct += 1;
      else sk.wrong += 1;
      sk.mastery = round(sk.attempts ? sk.correct / sk.attempts : 0);
      sk.lastAt = at;
      state.skills[sid] = sk;
    });

    const g = state.games[e.gameId] || {
      attempts: 0, correct: 0, byDifficulty: {}, lastAt: 0,
      lastDifficulty: difficulty, correctStreak: 0, wrongStreak: 0, sessions: []
    };
    g.attempts += 1;
    if (outcome === 'correct') {
      g.correct += 1;
      g.correctStreak += 1;
      g.wrongStreak = 0;
    } else if (outcome !== 'abandoned') {
      g.correctStreak = 0;
      g.wrongStreak += 1;
    }
    const key = String(difficulty);
    g.byDifficulty[key] = g.byDifficulty[key] || { attempts: 0, correct: 0 };
    g.byDifficulty[key].attempts += 1;
    if (outcome === 'correct') g.byDifficulty[key].correct += 1;
    g.lastAt = at;
    g.lastDifficulty = difficulty;
    if (e.sessionId && g.sessions.indexOf(String(e.sessionId)) < 0) {
      g.sessions = g.sessions.concat([String(e.sessionId)]).slice(-SESSION_CAP);
    }
    state.games[e.gameId] = g;

    state.attempts.push({
      id: attemptId,
      at,
      sessionId: String(e.sessionId || ''),
      gameId: String(e.gameId),
      challengeId: String(e.challengeId || ''),
      templateId: String(e.templateId || ''),
      conceptIds,
      skillIds,
      objectiveIds: Array.isArray(e.objectiveIds) ? e.objectiveIds.map(String) : [],
      correct: outcome === 'correct',
      timeout: outcome === 'timeout',
      abandoned: outcome === 'abandoned',
      difficulty,
      ms: num(e.timeMs),
      misconception: String(e.misconception || '')
    });
    state.attempts = state.attempts.slice(-ATTEMPT_CAP);
    syncQueue(state);
    state.updatedAt = Date.now();
    write(state);

    /* جسر التوافق: إحصاء عناصر المحرك القديم يبقى للتعرض فقط لا للإتقان */
    if (window.MPQuestions && e.challengeId) {
      try {
        window.MPQuestions.recordItemOutcome(e.gameId, e.challengeId, conceptIds[0], outcome);
      } catch (err) { /* لا نكسر الجولة */ }
    }

    return {
      gameId: e.gameId,
      correct: outcome === 'correct',
      timeout: outcome === 'timeout',
      abandoned: outcome === 'abandoned',
      duplicate: false,
      mastery: conceptIds.length ? state.concepts[conceptIds[0]].mastery : null,
      dueAt: conceptIds.length ? state.concepts[conceptIds[0]].dueAt : null
    };
  }

  function getMastery(conceptId) {
    const state = read();
    const c = state.concepts[String(conceptId)];
    return c ? Object.assign({}, c) : {
      attempts: 0, correct: 0, wrong: 0, timeouts: 0, abandoned: 0, mastery: 0,
      lastAt: 0, firstAt: 0, dueAt: 0, streak: 0, tags: []
    };
  }

  function getSkill(skillId) {
    const state = read();
    return state.skills[String(skillId)] || { attempts: 0, correct: 0, wrong: 0, mastery: 0, lastAt: 0 };
  }

  function getGame(gameId) {
    const state = read();
    return state.games[String(gameId)] || {
      attempts: 0, correct: 0, byDifficulty: {}, lastAt: 0,
      lastDifficulty: 2, correctStreak: 0, wrongStreak: 0, sessions: []
    };
  }

  function getSummary(gameId) {
    const state = read();
    if (gameId) {
      const g = state.games[gameId];
      if (!g) return { gameId, attempts: 0, correct: 0, accuracy: 0, byDifficulty: {} };
      return {
        gameId,
        attempts: g.attempts,
        correct: g.correct,
        accuracy: g.attempts ? g.correct / g.attempts : 0,
        byDifficulty: g.byDifficulty,
        correctStreak: g.correctStreak,
        lastDifficulty: g.lastDifficulty,
        lastAt: g.lastAt
      };
    }
    const ids = Object.keys(state.games);
    const attempts = ids.reduce((sum, id) => sum + num(state.games[id].attempts), 0);
    const correct = ids.reduce((sum, id) => sum + num(state.games[id].correct), 0);
    const weak = Object.keys(state.concepts)
      .map(id => Object.assign({ id }, state.concepts[id]))
      .filter(c => c.attempts >= 2 && c.mastery < 0.6)
      .sort((a, b) => a.mastery - b.mastery)
      .slice(0, 8);
    return {
      attempts,
      correct,
      accuracy: attempts ? correct / attempts : 0,
      games: ids.length,
      concepts: Object.keys(state.concepts).length,
      skills: Object.keys(state.skills).length,
      dueReviews: syncQueue(state).length,
      weakConcepts: weak,
      recentAttempts: state.attempts.slice(-10)
    };
  }

  function dueList(nowAt) {
    const state = read();
    if (window.MPReview && typeof window.MPReview.dueList === 'function') return window.MPReview.dueList(state, nowAt);
    return syncQueue(state).slice();
  }

  function snapshot() {
    const state = read();
    return {
      schemaVersion: state.schemaVersion,
      concepts: state.concepts,
      skills: state.skills,
      games: state.games,
      exposures: state.exposures,
      attempts: state.attempts,
      updatedAt: state.updatedAt
    };
  }

  function reset() {
    const store = storage();
    try {
      if (store) {
        store.removeItem(KEY);
        store.removeItem(MIGRATION_KEY);
      }
    } catch (e) { /* تجاهل */ }
    memory = emptyState();
    write(memory);
    return memory;
  }

  /* استعادة بيانات تعلم مُصدَّرة: تُطبَّع أولًا ثم تُكتب، بمخطط الحالة الحالي */
  function importState(input) {
    if (!input || typeof input !== 'object') throw new Error('بيانات التعلم غير صالحة');
    const version = Number(input.schemaVersion) || 0;
    if (version > SCHEMA_VERSION) throw new Error('إصدار بيانات التعلم أحدث من المدعوم');
    const state = normalize(input);
    state.schemaVersion = SCHEMA_VERSION;
    state.updatedAt = Date.now();
    write(state);
    return getSummary();
  }

  function getMigrationReport() {
    return diagnostics.migration ? JSON.parse(JSON.stringify(diagnostics.migration)) : { ran: false };
  }

  const api = {
    KEY,
    MIGRATION_KEY,
    SCHEMA_VERSION,
    LEGACY_KEYS,
    GAME_SKILL,
    recordAttempt,
    noteExposure,
    getMastery,
    getSkill,
    getGame,
    getSummary,
    dueList,
    snapshot,
    read,
    reset,
    importState,
    getMigrationReport,
    getDiagnostics: () => ({ storage: diagnostics.storage, lastError: diagnostics.lastError, migration: getMigrationReport() })
  };

  if (typeof window !== 'undefined') window.MPLearner = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
