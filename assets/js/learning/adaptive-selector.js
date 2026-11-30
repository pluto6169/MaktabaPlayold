/* ============================================================
   MaktabaPlay — Adaptive Selector
   ترتيب المرشّحين بدرجة قابلة للتفسير من حالة المتعلم:
     35% ضعف الإتقان · 25% استحقاق المراجعة · 15% الحداثة
     15% توازن تغطية الأهداف · 10% ملاءمة الصعوبة
   + مكافأة صغيرة للمفهوم الجديد كي لا يُحبس المتعلم في نقاط ضعفه.
   لا عشوائية: نفس الحالة + نفس البذرة ⇒ نفس الترتيب.
   ============================================================ */
(function () {
  'use strict';

  const WEIGHTS = {
    weakness: 0.35,
    dueReview: 0.25,
    recency: 0.15,
    coverage: 0.15,
    difficulty: 0.10
  };

  const CONFIG = {
    explorationBonus: 0.18,
    minAttemptsForMastery: 2,
    recentExposureWindowMs: 3 * 86400000,
    fallbackCoverage: 0.4,
    difficulty: {
      upAfterCorrectStreak: 3,
      upAfterSessions: 2,
      downAfterWrongStreak: 2,
      min: 1,
      max: 5
    }
  };

  let lastPlan = null;

  function clampDifficulty(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 2;
    return Math.max(CONFIG.difficulty.min, Math.min(CONFIG.difficulty.max, Math.round(n)));
  }

  function stateOf(opts) {
    if (opts && opts.state) return opts.state;
    if (window.MPLearner && typeof window.MPLearner.snapshot === 'function') return window.MPLearner.snapshot();
    return { concepts: {}, skills: {}, games: {}, exposures: {}, attempts: [] };
  }

  function urgencyOf(concept, nowAt) {
    if (window.MPReview && typeof window.MPReview.urgency === 'function') {
      return window.MPReview.urgency(concept, nowAt);
    }
    if (!concept || !concept.dueAt) return 1;
    return Number(concept.dueAt) <= nowAt ? 1 : 0;
  }

  /* سياسة الصعوبة: لا رفع بعد إجابة صحيحة واحدة، ولا هبوط بعد خطأ واحد */
  function targetDifficulty(gameId, opts) {
    const requested = clampDifficulty(opts && opts.difficulty);
    const state = stateOf(opts);
    const game = (state.games || {})[gameId];
    if (!game || !game.attempts) return requested;

    const current = clampDifficulty(game.lastDifficulty || requested);
    const sessions = Array.isArray(game.sessions) ? game.sessions.length : 0;
    const streak = Number(game.correctStreak) || 0;
    const wrongStreak = Number(game.wrongStreak) || 0;

    if (streak >= CONFIG.difficulty.upAfterCorrectStreak && sessions >= CONFIG.difficulty.upAfterSessions) {
      return clampDifficulty(current + 1);
    }
    if (wrongStreak >= CONFIG.difficulty.downAfterWrongStreak) {
      return clampDifficulty(current - 1);
    }
    return requested;
  }

  function contextFor(gameId, opts) {
    const state = stateOf(opts);
    const now = Number(opts && opts.now) || Date.now();
    const objectiveCounts = {};
    let objectiveTotal = 0;
    (state.attempts || []).forEach(attempt => {
      (attempt.objectiveIds || []).forEach(id => {
        objectiveCounts[id] = (objectiveCounts[id] || 0) + 1;
        objectiveTotal += 1;
      });
    });
    return {
      gameId,
      state,
      now,
      concepts: state.concepts || {},
      exposures: state.exposures || {},
      objectiveCounts,
      objectiveTotal,
      targetDifficulty: targetDifficulty(gameId, Object.assign({}, opts, { state }))
    };
  }

  function components(challenge, ctx) {
    const ids = (challenge && challenge.conceptIds) || [];
    const now = ctx.now;
    let weakness = 0.5;
    let dueReview = 0.5;
    let sawNewConcept = false;

    if (ids.length) {
      let sum = 0;
      let maxDue = 0;
      ids.forEach(id => {
        const c = ctx.concepts[String(id)];
        if (!c || !c.attempts) {
          sawNewConcept = true;
          sum += 0.5;
          return;
        }
        const confidence = Math.min(1, Number(c.attempts) / CONFIG.minAttemptsForMastery);
        sum += (1 - Number(c.mastery || 0)) * confidence + 0.5 * (1 - confidence);
        maxDue = Math.max(maxDue, urgencyOf(c, now));
      });
      weakness = sum / ids.length;
      dueReview = maxDue;
    }

    /* الحداثة: 1 = لم يُشاهد مؤخرًا، 0 = شوهد للتوّ */
    let recency = 1;
    ids.forEach(id => {
      const exposure = ctx.exposures[String(id)];
      if (!exposure) return;
      const age = now - Number(exposure.lastAt || 0);
      if (age >= 0 && age < CONFIG.recentExposureWindowMs) {
        recency = Math.min(recency, age / CONFIG.recentExposureWindowMs);
      }
    });

    /* تغطية الأهداف: هدف لم يُجرَّب يحصل على 1 */
    const objectiveIds = (challenge && challenge.learningObjectiveIds) || [];
    let coverage = CONFIG.fallbackCoverage;
    if (objectiveIds.length) {
      const counts = objectiveIds.map(id => Number(ctx.objectiveCounts[id] || 0));
      const max = Math.max.apply(null, counts);
      coverage = 1 / (1 + max);
    }

    const fit = 1 - Math.abs(Number(challenge.difficulty || 0) - ctx.targetDifficulty) / 4;

    return {
      weakness,
      dueReview,
      recency,
      coverage,
      difficulty: Math.max(0, fit),
      newConcept: sawNewConcept
    };
  }

  function score(challenge, ctx) {
    const c = components(challenge, ctx);
    const weighted = WEIGHTS.weakness * c.weakness
      + WEIGHTS.dueReview * c.dueReview
      + WEIGHTS.recency * c.recency
      + WEIGHTS.coverage * c.coverage
      + WEIGHTS.difficulty * c.difficulty;
    return Math.round((weighted + (c.newConcept ? CONFIG.explorationBonus : 0)) * 1000000) / 1000000;
  }

  /* ترتيب حتمي: الدرجة ثم البصمة/المعرّف كفاصل ثابت */
  function rankList(list, ctx) {
    return (list || []).map(ch => ({ ch, s: score(ch, ctx) }))
      .sort((a, b) => {
        if (b.s !== a.s) return b.s - a.s;
        const ka = String(a.ch.signature || a.ch.id);
        const kb = String(b.ch.signature || b.ch.id);
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      })
      .map(row => row.ch);
  }

  function isNewMaterial(challenge, ctx) {
    const ids = (challenge && challenge.conceptIds) || [];
    if (!ids.length) return false;
    return ids.every(id => {
      const c = ctx.concepts[String(id)];
      return !c || !c.attempts;
    });
  }

  /* اختيار نهائي: يحافظ على تنوع الصعوبة في المجموعة المرشحة، ويضمن حصة
     صغيرة لمفهوم جديد كي لا يُحبس المتعلم في نقاط ضعفه. */
  function select(list, count, ctx) {
    const ranked = rankList(list, ctx);
    if (ranked.length <= count) return ranked;

    const groups = {};
    ranked.forEach(ch => {
      const key = String(ch.difficulty);
      groups[key] = groups[key] || [];
      groups[key].push(ch);
    });
    const total = ranked.length;
    const picked = [];
    Object.keys(groups).sort((a, b) => Number(a) - Number(b)).forEach(key => {
      const group = groups[key];
      const share = Math.max(1, Math.min(group.length, Math.round(count * group.length / total)));
      picked.push.apply(picked, group.slice(0, share));
    });

    let result = picked.slice(0, count);
    if (count >= 3 && !result.some(ch => isNewMaterial(ch, ctx))) {
      const replacement = ranked.find(ch => isNewMaterial(ch, ctx) && picked.indexOf(ch) === -1);
      if (replacement) result[result.length - 1] = replacement;
    }
    if (result.length < count) {
      for (const ch of ranked) {
        if (result.length >= count) break;
        if (result.indexOf(ch) === -1) result.push(ch);
      }
    }
    return result.sort((a, b) => ranked.indexOf(a) - ranked.indexOf(b));
  }

  function generate(gameId, opts) {
    const C = window.MPChallenge;
    if (!C) return Promise.reject(new Error('محرك التحديات غير محمّل'));
    const o = opts || {};
    const ctx = contextFor(gameId, o);
    const plan = {
      gameId,
      seed: o.seed,
      difficulty: ctx.targetDifficulty,
      requestedDifficulty: clampDifficulty(o.difficulty),
      weights: Object.assign({}, WEIGHTS),
      targetDifficulty: ctx.targetDifficulty,
      hasLearnerEvidence: Object.keys(ctx.concepts).length > 0
    };
    const want = Math.max(1, Number(o.count) || 5);
    /* نطلب مرشحين أكثر من الحاجة كي يُطبَّق الاختيار بالحصة بلا استنفاد الدفعة */
    const poolCount = Math.min(60, want + Math.max(6, Math.ceil(want * 0.3)));
    const options = Object.assign({}, o, {
      count: poolCount,
      difficulty: ctx.targetDifficulty,
      rank: ch => score(ch, ctx)
    });
    return C.generate(gameId, options).then(list => {
      const chosen = select(list, Math.min(want, list.length), ctx);
      if (window.MPLearner && typeof window.MPLearner.noteExposure === 'function') {
        try { window.MPLearner.noteExposure(chosen); } catch (e) { /* لا نكسر التوليد */ }
      }
      plan.count = chosen.length;
      plan.poolCount = list.length;
      plan.top = chosen.slice(0, 5).map(ch => ({
        id: ch.id,
        templateId: ch.templateId,
        score: score(ch, ctx),
        components: components(ch, ctx)
      }));
      lastPlan = plan;
      return chosen;
    });
  }

  function explain(challenge, opts) {
    const ctx = contextFor((opts && opts.gameId) || (challenge && challenge.gameId), opts);
    return {
      score: score(challenge, ctx),
      components: components(challenge, ctx),
      weights: Object.assign({}, WEIGHTS),
      targetDifficulty: ctx.targetDifficulty
    };
  }

  const api = {
    WEIGHTS,
    CONFIG,
    targetDifficulty,
    contextFor,
    components,
    score,
    rankList,
    select,
    isNewMaterial,
    generate,
    explain,
    lastPlan: () => lastPlan
  };

  if (typeof window !== 'undefined') window.MPAdaptive = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
