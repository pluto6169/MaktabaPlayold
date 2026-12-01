/* ============================================================
   MaktabaPlay — Learning Analytics
   قراءة فقط من MPLearner (المصدر الموحّد للمحاولات) + MPProgress
   (XP/الشارات). لا مخزن ثانٍ، لا حساب إتقان من جولة واحدة، ولا
   ادّعاء إتقان بلا دليل.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '1.0.0';

  /* سياسة الدليل — صريحة وقابلة للاختبار */
  const POLICY = {
    minAttemptsForSignal: 3,     /* أقل من ذلك: بيانات غير كافية */
    masterAttempts: 4,           /* حد أدنى للمحاولات قبل «مُثبَت» */
    masterCorrect: 3,            /* حد أدنى للإجابات الصحيحة */
    masterMastery: 0.7,          /* عتبة الإتقان المحسوب */
    weakMastery: 0.6,
    weakAttempts: 2,
    trendDays: 14
  };

  const LABELS = {
    not_seen: 'لم يُجرَّب',
    insufficient_evidence: 'دليل غير كافٍ',
    in_progress: 'قيد التقدم',
    review_due: 'مراجعة مستحقة',
    demonstrated: 'مُثبَت بدليل'
  };

  const DAY = 86400000;

  function learner() {
    return typeof window !== 'undefined' ? window.MPLearner : null;
  }

  function progress() {
    return typeof window !== 'undefined' ? window.MPProgress : null;
  }

  function readState() {
    const L = learner();
    if (L && typeof L.snapshot === 'function') return L.snapshot();
    return { concepts: {}, skills: {}, games: {}, attempts: [], exposures: {} };
  }

  function nowOf(options) {
    const value = options && options.now;
    return Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : Date.now();
  }

  /* هل يتحقق شرط «مُثبَت بدليل»؟ */
  function isDemonstrated(row, now) {
    if (!row) return false;
    const attempts = Number(row.attempts) || 0;
    const correct = Number(row.correct) || 0;
    const mastery = Number(row.mastery) || 0;
    const accuracy = attempts ? correct / attempts : 0;
    if (attempts < POLICY.masterAttempts) return false;
    if (correct < POLICY.masterCorrect) return false;
    if (mastery < POLICY.masterMastery) return false;
    if (accuracy < POLICY.masterMastery) return false;
    return !(Number(row.dueAt) > 0 && Number(row.dueAt) <= now);
  }

  function evidence(conceptState, nowAt) {
    const now = nowAt || Date.now();
    const c = conceptState || {};
    const attempts = Number(c.attempts) || 0;
    const correct = Number(c.correct) || 0;
    const dueAt = Number(c.dueAt) || 0;
    const lastAt = Number(c.lastAt) || 0;
    let state;
    if (!attempts) state = 'not_seen';
    else if (attempts < POLICY.minAttemptsForSignal) state = 'insufficient_evidence';
    else if (dueAt > 0 && dueAt <= now) state = 'review_due';
    else if (isDemonstrated(c, now)) state = 'demonstrated';
    else state = 'in_progress';
    return {
      state,
      label: LABELS[state],
      attempts,
      correct,
      wrong: Number(c.wrong) || 0,
      timeouts: Number(c.timeouts) || 0,
      abandoned: Number(c.abandoned) || 0,
      mastery: Number(c.mastery) || 0,
      accuracy: attempts ? correct / attempts : null,
      lastAt,
      dueAt,
      daysSince: lastAt ? Math.floor((now - lastAt) / DAY) : null
    };
  }

  function skillEvidence(skillState, nowAt) {
    const now = nowAt || Date.now();
    const s = skillState || {};
    const attempts = Number(s.attempts) || 0;
    const correct = Number(s.correct) || 0;
    const mastery = Number(s.mastery) || 0;
    let state;
    if (!attempts) state = 'not_seen';
    else if (attempts < POLICY.minAttemptsForSignal) state = 'insufficient_evidence';
    else if (attempts >= POLICY.masterAttempts && correct >= POLICY.masterCorrect && mastery >= POLICY.masterMastery) state = 'demonstrated';
    else state = 'in_progress';
    return {
      state,
      label: LABELS[state],
      attempts,
      correct,
      mastery,
      accuracy: attempts ? correct / attempts : null,
      lastAt: Number(s.lastAt) || 0,
      daysSince: s.lastAt ? Math.floor((now - Number(s.lastAt)) / DAY) : null
    };
  }

  function conceptsWithEvidence(options) {
    const state = readState();
    const now = nowOf(options);
    return Object.keys(state.concepts || {}).map(id => Object.assign({ id }, evidence(state.concepts[id], now)));
  }

  function counts(options) {
    const rows = conceptsWithEvidence(options);
    const out = { not_seen: 0, insufficient_evidence: 0, in_progress: 0, review_due: 0, demonstrated: 0, total: rows.length };
    rows.forEach(row => { out[row.state] = (out[row.state] || 0) + 1; });
    return out;
  }

  function due(limit, options) {
    const L = learner();
    const now = nowOf(options);
    const list = L && typeof L.dueList === 'function' ? L.dueList(now) : [];
    const state = readState();
    return (list || []).slice(0, limit || 6).map(row => {
      const id = String(row.id || row.conceptId || '');
      const concept = (state.concepts || {})[id] || {};
      const info = evidence(Object.assign({}, concept, { dueAt: row.dueAt || concept.dueAt }), now);
      return Object.assign({}, row, { id }, info, {
        reason: info.daysSince === null ? 'لم تُراجع بعد' : 'لم تُراجع منذ ' + info.daysSince + ' يومًا'
      });
    });
  }

  function weak(limit, options) {
    const rows = conceptsWithEvidence(options)
      .filter(row => row.attempts >= POLICY.weakAttempts && row.mastery < POLICY.weakMastery && row.state !== 'review_due')
      .sort((a, b) => a.mastery - b.mastery || b.attempts - a.attempts);
    return rows.slice(0, limit || 6);
  }

  function activeDays() {
    const state = readState();
    const days = new Set();
    (state.attempts || []).forEach(row => {
      if (!row || !row.at) return;
      days.add(new Date(Number(row.at)).toISOString().slice(0, 10));
    });
    return days.size;
  }

  function trend(options) {
    const state = readState();
    const now = nowOf(options);
    const days = Number(options && options.days) || POLICY.trendDays;
    const buckets = [];
    for (let i = days - 1; i >= 0; i--) {
      const start = new Date(now - i * DAY);
      buckets.push({ day: start.toISOString().slice(0, 10), attempts: 0, correct: 0 });
    }
    const index = new Map(buckets.map(b => [b.day, b]));
    (state.attempts || []).forEach(row => {
      if (!row || !row.at) return;
      const key = new Date(Number(row.at)).toISOString().slice(0, 10);
      const bucket = index.get(key);
      if (!bucket) return;
      bucket.attempts += 1;
      if (row.correct) bucket.correct += 1;
    });
    return buckets;
  }

  /* تغطية المهارات/المجالات من الحالة نفسها؛ لا تُضخّم مجالًا لوفرة سجلاته */
  function coverage(skillsConfig, options) {
    const state = readState();
    const now = nowOf(options);
    const config = skillsConfig || (progress() && progress().SKILLS) || {};
    const total = Object.keys(state.skills || {}).reduce((sum, id) => sum + (Number(state.skills[id].attempts) || 0), 0);
    return Object.keys(config).map(id => {
      const key = 'skill-' + id;
      const info = skillEvidence(state.skills[key] || state.skills[id], now);
      return Object.assign({
        id,
        skillId: key,
        name: config[id].name,
        icon: config[id].icon,
        share: total ? info.attempts / total : 0
      }, info);
    }).sort((a, b) => b.attempts - a.attempts);
  }

  function gamesById() {
    const P = progress();
    return (P && P.GAMES) || {};
  }

  function gameUrlForSkill(skillId, games) {
    const map = games || gamesById();
    const id = String(skillId || '').replace(/^skill-/, '');
    const match = Object.keys(map).map(key => Object.assign({ id: key }, map[key]))
      .filter(game => game.skill === id)
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    return match ? { id: match.id, title: match.title, url: match.url, icon: match.icon } : null;
  }

  /* توصية واحدة قابلة للتفسير. الأولوية: مراجعة مستحقة ← ضعف ← متطلب
     موثّق ← خطوة مسار ← مهارة لم تُجرّب ← محايد. */
  function recommend(options) {
    const opts = options || {};
    const now = nowOf(opts);
    const withReason = (row) => row;

    const dueRows = due(1, { now });
    if (dueRows.length) {
      const row = dueRows[0];
      const game = gameUrlForSkill('skill-' + (opts.skillHint || ''), opts.games) || null;
      return withReason({
        type: 'due_review',
        title: 'راجع مفهومًا مستحقًا',
        conceptId: row.conceptId || row.id,
        reason: 'مراجعة مستحقة: ' + row.reason + '، ومحاولاتك ' + row.attempts + ' بدقة ' + Math.round((row.accuracy || 0) * 100) + '%.',
        desc: 'المراجعة أقرب إلى حالتك الحالية من فتح محتوى جديد.',
        url: (game && game.url) || (opts.fallbackUrl || 'minigames.html'),
        evidence: row
      });
    }

    const weakRows = weak(1, { now });
    if (weakRows.length) {
      const row = weakRows[0];
      return withReason({
        type: 'weak_concept',
        title: 'تدرّب على نقطة ضعف',
        conceptId: row.conceptId || row.id,
        reason: 'تدريب مقترح: ' + row.attempts + ' محاولات، إتقان ' + Math.round(row.mastery * 100) + '% (تحت ' + Math.round(POLICY.weakMastery * 100) + '%).',
        desc: 'إعادة المحاولة على المفهوم نفسه بمهمة مختلفة أفضل من تكرار الجولة نفسها.',
        url: opts.fallbackUrl || 'minigames.html',
        evidence: row
      });
    }

    /* متطلب موثّق فقط: لا استنتاج من بادئة أو علاقة inferred */
    const relations = Array.isArray(opts.relations) ? opts.relations : [];
    const documented = relations.filter(r => r && r.relationStatus === 'documented'
      && (r.relationType === 'prerequisite' || r.relationType === 'broader'));
    if (documented.length) {
      const row = documented[0];
      return withReason({
        type: 'prerequisite',
        title: 'ابدأ بالمتطلب الموثّق',
        conceptId: row.fromId || row.fromCode,
        reason: 'المتطلب موثّق في سجل العلاقات (' + (row.evidence || row.sourceId || 'دليل العلاقة') + ') ولا يُستنتج من رقم.',
        desc: 'إتقان المتطلب يسبق الانتقال إلى المفهوم الأخص.',
        url: opts.fallbackUrl || 'silsilat_alfahras_tree.html',
        evidence: row
      });
    }

    const paths = opts.paths || (progress() && progress().paths ? progress().paths() : []);
    const openPath = paths.filter(p => !p.complete && p.done > 0)[0] || paths.filter(p => !p.complete)[0];
    if (openPath && openPath.next) {
      return withReason({
        type: 'path_step',
        title: openPath.next.title,
        path: openPath.title,
        reason: 'خطوة تالية: ' + openPath.done + '/' + openPath.total + ' في «' + openPath.title + '». إتمام الخطوات لا يعني إتقانًا تلقائيًا.',
        desc: 'أكمل الخطوة ثم راجع دليل الإتقان في هذه الصفحة.',
        url: openPath.next.url,
        evidence: { done: openPath.done, total: openPath.total }
      });
    }

    const skills = coverage(opts.skillsConfig, { now });
    const fresh = skills.filter(s => s.attempts === 0)[0];
    if (fresh) {
      const game = gameUrlForSkill(fresh.skillId, opts.games);
      return withReason({
        type: 'new_skill',
        title: 'جرّب مجالًا لم تُجرّبه',
        skillId: fresh.skillId,
        reason: 'لم تُسجّل أي محاولة في «' + fresh.name + '» بعد.',
        desc: 'بداية قصيرة تعطيك بيانات كافية قبل أي حكم على الإتقان.',
        url: (game && game.url) || (opts.fallbackUrl || 'index.html'),
        evidence: fresh
      });
    }

    return withReason({
      type: 'neutral',
      title: 'جولة قصيرة',
      reason: 'لا توجد مراجعة مستحقة ولا بيانات كافية لتوصية مخصّصة بعد.',
      desc: 'العب جولة واحدة في أي لعبة لتتكوّن أول أدلة تعلم.',
      url: opts.fallbackUrl || 'index.html',
      evidence: null
    });
  }

  function pathsWithMastery(paths, skillsConfig, options) {
    const now = nowOf(options);
    /* options.games: خريطة الألعاب عند غياب MPProgress (اختبارات/أدوات) */
    const skills = coverage(skillsConfig, { now });
    const byId = new Map(skills.map(s => [s.id, s]));
    const games = (options && options.games) || gamesById();
    return (paths || []).map(path => {
      const skillsOfPath = [];
      (path.steps || []).forEach(step => {
        const game = games[step.id];
        if (!game || !game.skill) return;
        const info = byId.get(game.skill);
        if (info && skillsOfPath.indexOf(info) < 0) skillsOfPath.push(info);
      });
      const demonstrated = skillsOfPath.filter(s => s.state === 'demonstrated').length;
      return Object.assign({}, path, {
        completion: { done: path.done, total: path.total, pct: path.pct, complete: path.complete },
        mastery: {
          demonstrated,
          total: skillsOfPath.length,
          label: !skillsOfPath.length ? 'لا مهارات مرتبطة'
            : demonstrated === 0 ? 'دليل غير كافٍ'
              : 'مُثبَت في ' + demonstrated + ' من ' + skillsOfPath.length,
          skills: skillsOfPath.map(s => ({ id: s.id, name: s.name, state: s.state, label: s.label, attempts: s.attempts }))
        }
      });
    });
  }

  function summary(options) {
    const state = readState();
    const attempts = (state.attempts || []).length;
    const games = Object.keys(state.games || {});
    return {
      attempts,
      activeDays: activeDays(),
      conceptsPracticed: Object.keys(state.concepts || {}).length,
      skillsPracticed: Object.keys(state.skills || {}).length,
      gamesPracticed: games.length,
      evidence: counts(options),
      dueCount: due(1, options).length,
      policy: Object.assign({}, POLICY)
    };
  }

  /* ── تصدير/استيراد بيانات التعلم فقط ──
     التصدير لا يحمل أسماء ولا بريدًا ولا نصوص إجابات حرة: تُحذف
     `misconception` من المحاولات و`tags` من المفاهيم (نصوص يكتبها اللاعب
     أو اللعبة) ولا يوجد أي حقل هوية في الحالة أصلًا. */
  function sanitizeSnapshot(snapshot) {
    const src = snapshot || {};
    const concepts = {};
    Object.keys(src.concepts || {}).forEach(id => {
      const c = src.concepts[id] || {};
      concepts[id] = {
        attempts: Number(c.attempts) || 0,
        correct: Number(c.correct) || 0,
        wrong: Number(c.wrong) || 0,
        timeouts: Number(c.timeouts) || 0,
        abandoned: Number(c.abandoned) || 0,
        mastery: Number(c.mastery) || 0,
        firstAt: Number(c.firstAt) || 0,
        lastAt: Number(c.lastAt) || 0,
        dueAt: Number(c.dueAt) || 0,
        streak: Number(c.streak) || 0,
        lastDifficulty: Number(c.lastDifficulty) || 0
      };
    });
    const attempts = (src.attempts || []).map(row => ({
      id: String(row.id || ''),
      at: Number(row.at) || 0,
      sessionId: String(row.sessionId || ''),
      gameId: String(row.gameId || ''),
      challengeId: String(row.challengeId || ''),
      templateId: String(row.templateId || ''),
      conceptIds: (row.conceptIds || []).map(String),
      skillIds: (row.skillIds || []).map(String),
      objectiveIds: (row.objectiveIds || []).map(String),
      correct: !!row.correct,
      timeout: !!row.timeout,
      abandoned: !!row.abandoned,
      difficulty: Number(row.difficulty) || 1
    }));
    return {
      schemaVersion: src.schemaVersion,
      concepts,
      skills: src.skills || {},
      games: src.games || {},
      exposures: src.exposures || {},
      attempts,
      updatedAt: Number(src.updatedAt) || 0
    };
  }

  function exportLearning() {
    const L = learner();
    if (!L || typeof L.snapshot !== 'function') throw new Error('طبقة التعلم غير محمّلة');
    return {
      app: 'MaktabaPlay',
      kind: 'learning',
      version: VERSION,
      schemaVersion: L.SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      policy: Object.assign({}, POLICY),
      privacy: {
        freeTextRemoved: true,
        note: 'لا أسماء ولا بريد ولا نصوص إجابات حرة: تُحذف tags وmisconception عند التصدير.'
      },
      data: sanitizeSnapshot(L.snapshot())
    };
  }

  function importLearning(obj) {
    const L = learner();
    if (!L || typeof L.importState !== 'function') throw new Error('الاستيراد غير متاح: طبقة التعلم لا تدعم الاستعادة');
    if (!obj || obj.app !== 'MaktabaPlay' || obj.kind !== 'learning') {
      throw new Error('الملف ليس نسخة بيانات تعلم من MaktabaPlay.');
    }
    if (Number(obj.schemaVersion) > Number(L.SCHEMA_VERSION)) {
      throw new Error('إصدار بيانات التعلم أحدث من هذه النسخة (' + obj.schemaVersion + ').');
    }
    const data = obj.data;
    if (!data || typeof data !== 'object' || !data.concepts || !Array.isArray(data.attempts)) {
      throw new Error('بيانات التعلم غير مكتملة أو تالفة.');
    }
    return L.importState(data);
  }

  const api = {
    VERSION,
    POLICY,
    LABELS,
    evidence,
    skillEvidence,
    conceptsWithEvidence,
    counts,
    due,
    weak,
    activeDays,
    trend,
    coverage,
    gameUrlForSkill,
    recommend,
    pathsWithMastery,
    summary,
    exportLearning,
    importLearning,
    sanitizeSnapshot
  };

  if (typeof window !== 'undefined') window.MPAnalytics = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
