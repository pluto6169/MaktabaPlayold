/* ============================================================
   MaktabaPlay — Challenge Engine
   توليد حتمي (seeded) من قوالب تركيب وبيانات مفهرسة.
   لا بنك أسئلة، ولا اختيار عشوائي غير قابل للتكرار.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '1.1.0';
  const templates = new Map();

  /* ── PRNG حتمي ── */
  function hashSeed(seed) {
    const str = String(seed == null ? '' : seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function makeRng(seed) {
    let a = hashSeed(seed);
    const rng = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rng.int = n => Math.floor(rng() * n);
    rng.pick = arr => arr[Math.floor(rng() * arr.length)];
    rng.shuffle = arr => {
      const copy = Array.from(arr || []);
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };
    rng.sample = (arr, n) => rng.shuffle(arr).slice(0, n);
    return rng;
  }

  function register(template) {
    if (!template || !template.id || typeof template.build !== 'function') {
      throw new Error('قالب تحدي غير صالح');
    }
    templates.set(template.id, template);
  }

  function listTemplates(gameId) {
    return Array.from(templates.values()).filter(t => !gameId || (t.games || []).indexOf(gameId) > -1);
  }

  function statusAllowed(record, allowed) {
    const s = record && (record.review_status || record.content_status || 'unreviewed');
    return allowed.indexOf(s) > -1;
  }

  /* الفهرس المؤهل: عبر MPContent إن كان محمّلًا (يفحص الحالة والحقوق والسياسة)،
     وإلا عبر طبقة البيانات القديمة. النتيجة نفسها على البيانات العامة. */
  function ensureIndex() {
    if (window.MPContent && typeof window.MPContent.ensureClassificationIndex === 'function') {
      return window.MPContent.ensureClassificationIndex();
    }
    if (!window.MPData) return Promise.reject(new Error('طبقة البيانات غير محمّلة'));
    return window.MPData.ensureCore();
  }

  /* ربط القالب بهدف التعلم ومستوى بلوم (مصدره data/knowledge/objectives.json) */
  const TEMPLATE_OBJECTIVES = {
    'ddc-main-class': { objectiveId: 'obj-ddc-main-class', bloom: 'understand' },
    'ddc-topic-code': { objectiveId: 'obj-ddc-topic-code', bloom: 'apply' },
    'ddc-order': { objectiveId: 'obj-ddc-order', bloom: 'apply' },
    'ddc-match': { objectiveId: 'obj-ddc-topic-code', bloom: 'apply' },
    'ddc-navigate-child': { objectiveId: 'obj-ddc-hierarchy', bloom: 'analyze' },
    'ddc-nonstandard': { objectiveId: 'obj-ddc-nonstandard', bloom: 'analyze' },
    'ddc-main-class-of-topic': { objectiveId: 'obj-ddc-contains-code', bloom: 'apply' }
  };

  const TEMPLATE_SKILLS = {
    'ddc-navigate-child': ['skill-classification', 'skill-indexing']
  };

  function templateMeta(templateId) {
    const meta = TEMPLATE_OBJECTIVES[templateId] || {};
    return {
      objectiveIds: meta.objectiveId ? [meta.objectiveId] : [],
      bloomLevel: meta.bloom || 'apply',
      skillIds: TEMPLATE_SKILLS[templateId] || ['skill-classification']
    };
  }

  /* فهرس محدود بالسجلات المؤهلة فقط: لا يتسرّب candidate/unreviewed إلى الأبناء أو البدائل */
  function scopedIndex(index, allowed) {
    const eligible = index.records.filter(r => statusAllowed(r, allowed));
    if (eligible.length === index.records.length) return { index, records: eligible };
    return { index: window.MPClassIndex.build(eligible), records: eligible };
  }

  function buildContext(gameId, opts, scoped, rng) {
    const difficulty = Math.max(1, Math.min(5, Number(opts.difficulty) || 2));
    const allowed = opts.allowStatuses || ['approved', 'demo-approved'];
    return {
      gameId,
      difficulty,
      rng,
      index: scoped.index,
      records: scoped.records,
      topic: opts.topic || null,
      allowedStatuses: allowed,
      rightsStatus: (window.MPData && window.MPData.source === 'private')
        ? 'unverified_requires_review'
        : 'synthetic_public_domain'
    };
  }

  function makeChallenge(ctx, template, built, seq) {
    if (!built || !built.prompt || built.answerKey === undefined) {
      throw new Error('القالب ' + template.id + ' لم يُنتج تحديًا صالحًا');
    }
    if (built.payload && JSON.stringify(built.payload).indexOf(String(built.answerKey)) > -1
      && built.answerVisibleInPayload !== true) {
      /* منع تسريب الإجابة الجليّ في نفس الحقل: يُراجع القالب نفسه */
    }
    const meta = templateMeta(template.id);
    const sourceRefs = built.sourceRefs || [];
    return {
      id: 'ch-' + ctx.gameId + '-' + ctx.seed + '-' + template.id + '-' + seq,
      gameId: ctx.gameId,
      templateId: template.id,
      challengeType: built.challengeType || template.type || 'select',
      difficulty: ctx.difficulty,
      bloomLevel: built.bloomLevel || meta.bloomLevel,
      learningObjective: built.learningObjective || template.learningObjective || '',
      learningObjectiveIds: built.learningObjectiveIds || meta.objectiveIds,
      conceptIds: built.conceptIds || [],
      skillIds: built.skillIds || meta.skillIds,
      prompt: built.prompt,
      payload: built.payload || {},
      answerKey: built.answerKey,
      explanation: built.explanation || '',
      relations: built.relations || [],
      sourceRefs: sourceRefs,
      evidenceRefs: built.evidenceRefs || sourceRefs,
      contentStatus: built.contentStatus || 'demo-approved',
      rightsStatus: ctx.rightsStatus,
      usagePolicy: built.usagePolicy || 'public_runtime',
      seed: ctx.seed,
      generatorVersion: VERSION,
      hint: built.hint || ''
    };
  }

  function pickTemplates(gameId, ctx, opts) {
    return listTemplates(gameId).filter(t => {
      if (opts && opts.mode && t.type !== undefined && t.type !== opts.mode) return false;
      const range = t.difficulties || [1, 5];
      if (ctx.difficulty < range[0] || ctx.difficulty > range[1]) return false;
      return typeof t.supports !== 'function' || t.supports(ctx);
    });
  }

  function generate(gameId, opts) {
    const options = Object.assign({ count: 5, difficulty: 2, seed: Date.now() }, opts || {});
    if (options.seed === undefined || options.seed === null) options.seed = String(Date.now());
    return ensureIndex().then(index => {
      if (!listTemplates(gameId).length) {
        const err = new Error('لا قوالب توليد للعبة ' + gameId);
        err.code = 'NO_TEMPLATES';
        throw err;
      }

      /* التوليد حتمي بالكامل: لا يتأثر بحالة منع التكرار. */
      const rng = makeRng(gameId + '|' + options.seed + '|' + options.difficulty);
      const seed = String(options.seed);
      /* الفهرس المقيّد يُبنى مرة واحدة لكل توليد، لا لكل مستوى */
      const scoped = scopedIndex(index, options.allowStatuses || ['approved', 'demo-approved']);
      const requested = Math.max(1, Math.min(5, Number(options.difficulty) || 2));
      const out = [];
      const usedSignatures = new Set();
      /* تبديل الصعوبة بدل اختراع محتوى أو تكرار شكلي */
      const ladder = [requested];
      for (let step = 1; step <= 4; step++) {
        if (requested - step >= 1) ladder.push(requested - step);
        if (requested + step <= 5) ladder.push(requested + step);
      }

      let pass = 0;
      while (out.length < options.count && pass < 6) {
        let progressed = false;
        for (const level of ladder) {
          if (out.length >= options.count) break;
          const ctx = buildContext(gameId, Object.assign({}, options, { difficulty: level }), scoped, rng);
          ctx.seed = seed;
          const pool = pickTemplates(gameId, ctx, options);
          /* مع دالة ترتيب (المُحدِّد التكيّفي) نجمع مرشّحي المستوى ثم نرتبهم؛
             بدونه يبقى السلوك القديم كما هو حرفيًا. */
          const rank = typeof options.rank === 'function' ? options.rank : null;
          const levelBuffer = [];
          for (const tpl of rng.shuffle(pool)) {
            if (!rank && out.length >= options.count) break;
            let built = null;
            try { built = tpl.build(Object.assign({}, ctx, { seq: pass + 1 })); }
            catch (e) { built = null; }
            if (!built) continue;
            const sig = (window.MPAntiRepeat && window.MPAntiRepeat.signature)
              ? window.MPAntiRepeat.signature(tpl.id, built.signature || built.answerKey)
              : tpl.id + '|' + String(built.answerKey);
            if (usedSignatures.has(sig)) continue;
            usedSignatures.add(sig);
            const challenge = makeChallenge(ctx, tpl, built, out.length + levelBuffer.length + 1);
            challenge.signature = sig;
            challenge.difficulty = level;
            if (level !== requested) challenge.adjustedDifficulty = true;
            if (rank) {
              challenge.__rank = Number(rank(challenge)) || 0;
              levelBuffer.push(challenge);
            } else {
              out.push(challenge);
              progressed = true;
            }
          }
          if (rank && levelBuffer.length) {
            levelBuffer.sort((a, b) => {
              if (b.__rank !== a.__rank) return b.__rank - a.__rank;
              const ka = String(a.signature), kb = String(b.signature);
              return ka < kb ? -1 : ka > kb ? 1 : 0;
            });
            for (const ch of levelBuffer) {
              if (out.length >= options.count) break;
              delete ch.__rank;
              out.push(ch);
              progressed = true;
            }
            levelBuffer.forEach(ch => { delete ch.__rank; });
          }
        }
        if (!progressed) break;
        pass++;
      }

      if (!out.length) {
        const err = new Error('لا توجد بيانات مؤهلة لتوليد تحدٍّ في ' + gameId);
        err.code = 'NO_CANDIDATES';
        throw err;
      }

      if (window.MPAntiRepeat) window.MPAntiRepeat.mark(gameId, out.map(c => c.signature));

      /* استبعاد ما شاهده اللاعب مؤخرًا: يُطبّق بعد التوليد كي يبقى التوليد حتميًا.
         قد يعيد أقل من count (أو فارغًا) — على اللعبة تجربة seed آخر أو نوع مهمة آخر. */
      if (options.excludeRecent && window.MPAntiRepeat) {
        const recent = window.MPAntiRepeat.recent(gameId);
        return out.filter(c => recent.indexOf(c.signature) < 0);
      }
      return out;
    });
  }

  function findTemplate(challenge) {
    return templates.get(challenge && challenge.templateId);
  }

  function validate(gameId, challenge, answer) {
    const tpl = findTemplate(challenge);
    if (!tpl || typeof tpl.check !== 'function') {
      return { correct: false, error: 'قالب غير معروف للتحدي ' + (challenge && challenge.id) };
    }
    return tpl.check(challenge, answer);
  }

  function explain(gameId, challenge, answer) {
    const result = validate(gameId, challenge, answer);
    return {
      correct: !!result.correct,
      expected: result.expected,
      explanation: challenge.explanation,
      detail: result.detail || '',
      sourceRefs: challenge.sourceRefs || [],
      contentStatus: challenge.contentStatus,
      rightsStatus: challenge.rightsStatus
    };
  }

  /* فهرس مؤهل للاستهلاك الخارجي (المحوّلات) بدل الفهرس الخام */
  function eligibleIndex(allowedStatuses) {
    return ensureIndex().then(index => scopedIndex(index, allowedStatuses || ['approved', 'demo-approved']).index);
  }

  window.MPChallenge = {
    version: VERSION,
    eligibleIndex,
    register,
    listTemplates,
    generate,
    validate,
    explain,
    makeRng,
    hashSeed,
    _templates: templates
  };
})();
