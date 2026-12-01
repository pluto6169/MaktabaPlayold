/* ============================================================
   MaktabaPlay — Challenge Engine
   توليد حتمي (seeded) من قوالب تركيب وبيانات مفهرسة.
   لا بنك أسئلة، ولا اختيار عشوائي غير قابل للتكرار.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '1.2.0';
  const templates = new Map();

  /* ── عقد التحدي القابل للتنفيذ ──
     كل تحدي يُنتج إلى الواجهة يمر هنا. العقد ليس توثيقًا فقط:
     الحقول والمفتاح والخيارات والمراجع تُفحص، والمخالفة تُرفض برمز صريح.
     ملاحظة أمنية: answerKey يصل المتصفح، فهو ليس سرًّا ولا مضادًّا للغش. */
  const CONTRACT = {
    version: '1.0.0',
    challengeTypes: ['select', 'order', 'match', 'classify', 'navigate', 'diagnose'],
    requiredFields: ['id', 'gameId', 'templateId', 'challengeType', 'difficulty', 'prompt', 'payload',
      'explanation', 'conceptIds', 'skillIds', 'learningObjectiveIds', 'sourceRefs', 'contentStatus', 'rightsStatus'],
    answerIsClientSide: true
  };

  const CODES = {
    MISSING_FIELD: 'CH_MISSING_FIELD',
    BAD_DIFFICULTY: 'CH_BAD_DIFFICULTY',
    BAD_TYPE: 'CH_BAD_CHALLENGE_TYPE',
    EMPTY_PROMPT: 'CH_EMPTY_PROMPT',
    EMPTY_EXPLANATION: 'CH_EMPTY_EXPLANATION',
    MISSING_ANSWER: 'CH_MISSING_ANSWER',
    ANSWER_NOT_IN_OPTIONS: 'CH_ANSWER_NOT_IN_OPTIONS',
    OPTIONS_TOO_FEW: 'CH_OPTIONS_TOO_FEW',
    DUPLICATE_OPTIONS: 'CH_DUPLICATE_OPTIONS',
    AMBIGUOUS_OPTIONS: 'CH_AMBIGUOUS_OPTIONS',
    ANSWER_LEAK: 'CH_ANSWER_LEAK',
    TEMPLATE_ERROR: 'CH_TEMPLATE_ERROR',
    UNKNOWN_CONCEPT: 'CH_UNKNOWN_CONCEPT',
    UNKNOWN_SKILL: 'CH_UNKNOWN_SKILL',
    UNKNOWN_OBJECTIVE: 'CH_UNKNOWN_OBJECTIVE',
    MISSING_SOURCE: 'CH_MISSING_SOURCE',
    INVALID_STATUS: 'CH_INVALID_CONTENT_STATUS',
    INVALID_RIGHTS: 'CH_INVALID_RIGHTS_STATUS',
    INVALID_USAGE: 'CH_INVALID_USAGE_POLICY',
    PAYLOAD_ANSWER_FIELD: 'CH_PAYLOAD_EXPOSES_ANSWER_FIELD',
    MATCH_MISMATCH: 'CH_MATCH_KEY_MISMATCH',
    ORDER_MISMATCH: 'CH_ORDER_KEY_MISMATCH'
  };

  /* معرّفات المراجع المتاحة للفحص. conceptIds في تحديات التصنيف تحمل
     معرّفات سجلات التصنيف (fx-…) لأنها وحدات الإتقان الفعلية، فتُفحص
     ضد فهرس السجلات كله لا ضد حزمة concepts وحدها. */
  function knownIdsFromIndex(index) {
    const ids = { concepts: new Set(), skills: new Set(), objectives: new Set() };
    const contentIndex = (typeof window !== 'undefined' && window.MPContent
      && window.MPContent._state && window.MPContent._state.index) || null;
    const sources = [contentIndex, index].filter(Boolean);
    if (!sources.length) return ids;
    sources.forEach(src => {
      (src.records || []).forEach(r => ids.concepts.add(String(r.id)));
      ['concepts', 'skills', 'objectives'].forEach(type => {
        const list = (src.packages && src.packages[type] && src.packages[type].records) || [];
        list.forEach(r => ids[type].add(String(r.id)));
      });
    });
    return ids;
  }

  function optionKey(option) {
    if (typeof option === 'string' || typeof option === 'number') return String(option);
    if (!option || typeof option !== 'object') return '';
    if (option.id !== undefined) return String(option.id);
    if (option.code !== undefined) return String(option.code);
    if (option.label !== undefined) return String(option.label);
    return '';
  }

  /* فحص العقد. options.knownIds اختياري لفحص وجود المراجع في الفهرس المؤهل. */
  function validateChallenge(challenge, options) {
    const errors = [];
    const push = (code, field, message) => errors.push({ code, field, message });
    const ch = challenge || {};
    const opts = options || {};

    CONTRACT.requiredFields.forEach(field => {
      if (ch[field] === undefined || ch[field] === null) push(CODES.MISSING_FIELD, field, 'حقل مطلوب غائب: ' + field);
    });

    if (typeof ch.prompt !== 'string' || !ch.prompt.trim()) push(CODES.EMPTY_PROMPT, 'prompt', 'نص التحدي فارغ');
    if (typeof ch.explanation !== 'string' || !ch.explanation.trim()) push(CODES.EMPTY_EXPLANATION, 'explanation', 'لا يوجد تفسير للتحدي');
    if (CONTRACT.challengeTypes.indexOf(String(ch.challengeType)) < 0) {
      push(CODES.BAD_TYPE, 'challengeType', 'نوع تحدي غير معروف: ' + ch.challengeType);
    }
    const difficulty = Number(ch.difficulty);
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) {
      push(CODES.BAD_DIFFICULTY, 'difficulty', 'صعوبة غير صالحة: ' + ch.difficulty);
    }
    if (ch.answerKey === undefined || ch.answerKey === null || ch.answerKey === '') {
      push(CODES.MISSING_ANSWER, 'answerKey', 'لا يوجد مفتاح إجابة');
    }
    ['conceptIds', 'skillIds', 'learningObjectiveIds', 'sourceRefs'].forEach(field => {
      if (!Array.isArray(ch[field])) push(CODES.MISSING_FIELD, field, 'يجب أن يكون مصفوفة: ' + field);
    });

    const P = (typeof window !== 'undefined' && window.MPContentPolicy) || null;
    if (P) {
      if (!P.inList(ch.contentStatus, P.PUBLIC_STATUS)) {
        push(CODES.INVALID_STATUS, 'contentStatus', 'حالة محتوى غير عامة: ' + ch.contentStatus);
      }
      if (!P.inList(ch.rightsStatus, P.ELIGIBLE_RIGHTS)) {
        push(CODES.INVALID_RIGHTS, 'rightsStatus', 'حقوق غير مؤهلة للتشغيل: ' + ch.rightsStatus);
      }
      if (ch.usagePolicy && ch.usagePolicy !== 'public_runtime') {
        push(CODES.INVALID_USAGE, 'usagePolicy', 'سياسة استخدام غير عامة: ' + ch.usagePolicy);
      }
    }

    const known = opts.knownIds;
    if (known) {
      (ch.conceptIds || []).forEach(id => {
        if (!known.concepts.has(String(id))) push(CODES.UNKNOWN_CONCEPT, 'conceptIds', 'مفهوم غير معروف: ' + id);
      });
      (ch.skillIds || []).forEach(id => {
        if (!known.skills.has(String(id))) push(CODES.UNKNOWN_SKILL, 'skillIds', 'مهارة غير معروفة: ' + id);
      });
      (ch.learningObjectiveIds || []).forEach(id => {
        if (!known.objectives.has(String(id))) push(CODES.UNKNOWN_OBJECTIVE, 'learningObjectiveIds', 'هدف غير معروف: ' + id);
      });
    }

    if (opts.requireSource !== false && Array.isArray(ch.sourceRefs)) {
      ch.sourceRefs.forEach(ref => {
        if (!ref || !ref.sourceId) push(CODES.MISSING_SOURCE, 'sourceRefs', 'مرجع مصدر بلا sourceId');
      });
    }

    const payload = ch.payload && typeof ch.payload === 'object' ? ch.payload : {};
    ['answer', 'answerKey', 'correct', 'solution'].forEach(key => {
      if (payload[key] !== undefined && key !== 'answerKey') {
        push(CODES.PAYLOAD_ANSWER_FIELD, 'payload.' + key, 'الحِمل يحمل حقل إجابة صريحًا: ' + key);
      }
    });

    /* تسريب الإجابة: تُستبعد حقول الاختيارات لأن الإجابة فيها أصلًا،
       ويُفحص باقي الحِمل ونص السؤال والتلميح. */
    const answerTokens = [];
    if (typeof ch.answerKey === 'string' || typeof ch.answerKey === 'number') answerTokens.push(String(ch.answerKey));
    else if (Array.isArray(ch.answerKey)) ch.answerKey.forEach(v => answerTokens.push(String(v)));
    else if (ch.answerKey && typeof ch.answerKey === 'object') Object.keys(ch.answerKey).forEach(k => answerTokens.push(String(ch.answerKey[k])));
    const choiceFields = ['options', 'items', 'left', 'right'];
    const exposed = (text) => answerTokens.some(token => token.length >= 2 && String(text).indexOf(token) > -1);
    Object.keys(payload).forEach(key => {
      if (choiceFields.indexOf(key) > -1) return;
      const value = payload[key];
      if (value === null || value === undefined) return;
      if (exposed(typeof value === 'object' ? JSON.stringify(value) : value)) {
        push(CODES.ANSWER_LEAK, 'payload.' + key, 'الحِمل يكشف مفتاح الإجابة خارج حقول الاختيار: ' + key);
      }
    });
    if (typeof ch.hint === 'string' && exposed(ch.hint)) {
      push(CODES.ANSWER_LEAK, 'hint', 'التلميح يحتوي مفتاح الإجابة صريحًا');
    }

    const type = String(ch.challengeType);
    if (type === 'select' || type === 'classify' || type === 'diagnose' || type === 'navigate') {
      const optionsList = Array.isArray(payload.options) ? payload.options : [];
      if (optionsList.length < 2) push(CODES.OPTIONS_TOO_FEW, 'payload.options', 'أقل من خيارين للاختيار');
      const keys = optionsList.map(optionKey);
      if (new Set(keys).size !== keys.length) push(CODES.DUPLICATE_OPTIONS, 'payload.options', 'خيارات مكررة');
      /* إجابة واحدة غير ملتبسة: لا خياران يحملان النص نفسه */
      const labels = optionsList.map(o => (typeof o === 'string' ? o : String(o && o.label !== undefined ? o.label : optionKey(o))))
        .map(t => String(t).replace(/\s+/g, ' ').trim());
      const distinct = new Set(labels);
      if (distinct.size !== labels.length) push(CODES.AMBIGUOUS_OPTIONS, 'payload.options', 'خياران بنص واحد: قد تكون هناك إجابتان صحيحتان');
      if (ch.answerKey !== undefined && keys.indexOf(String(ch.answerKey)) < 0) {
        push(CODES.ANSWER_NOT_IN_OPTIONS, 'answerKey', 'مفتاح الإجابة ليس ضمن الخيارات: ' + ch.answerKey);
      }
      if (payload.parent !== undefined && String(ch.answerKey) === String(payload.parent)) {
        push(CODES.ANSWER_LEAK, 'answerKey', 'الإجابة تساوي الطرف المعطى في السؤال');
      }
      if (typeof ch.prompt === 'string' && payload.parent !== undefined
        && ch.prompt.indexOf(String(ch.answerKey)) > -1) {
        push(CODES.ANSWER_LEAK, 'prompt', 'نص السؤال يحتوي مفتاح الإجابة صريحًا');
      }
    }

    if (type === 'order') {
      const items = Array.isArray(payload.items) ? payload.items : [];
      const codes = items.map(item => String(item && item.code !== undefined ? item.code : item));
      const key = Array.isArray(ch.answerKey) ? ch.answerKey.map(String) : null;
      if (!key) push(CODES.ORDER_MISMATCH, 'answerKey', 'مفتاح الترتيب يجب أن يكون مصفوفة');
      else if (key.length !== codes.length || key.some(code => codes.indexOf(code) < 0)) {
        push(CODES.ORDER_MISMATCH, 'answerKey', 'مفتاح الترتيب لا يطابق عناصر السؤال');
      }
      if (typeof ch.prompt === 'string' && Array.isArray(key)
        && ch.prompt.indexOf(key.join(' ← ')) > -1) {
        push(CODES.ANSWER_LEAK, 'prompt', 'نص السؤال يعرض الترتيب الصحيح');
      }
    }

    if (type === 'match') {
      const left = Array.isArray(payload.left) ? payload.left : [];
      const right = Array.isArray(payload.right) ? payload.right : [];
      const key = ch.answerKey && typeof ch.answerKey === 'object' ? ch.answerKey : null;
      if (!key) push(CODES.MATCH_MISMATCH, 'answerKey', 'مفتاح المطابقة يجب أن يكون كائنًا');
      else {
        const leftIds = left.map(item => String(item && item.id));
        const rightKeys = right.map(item => typeof item === 'string' ? item
          : String(item && (item.code !== undefined ? item.code : item.id !== undefined ? item.id : item.label)));
        Object.keys(key).forEach(id => {
          if (leftIds.indexOf(String(id)) < 0) push(CODES.MATCH_MISMATCH, 'answerKey', 'مفتاح المطابقة لطرف غير موجود: ' + id);
          if (rightKeys.indexOf(String(key[id])) < 0) push(CODES.MATCH_MISMATCH, 'answerKey', 'قيمة مطابقة غير موجودة في الأطراف: ' + key[id]);
        });
        if (Object.keys(key).length !== leftIds.length) {
          push(CODES.MATCH_MISMATCH, 'answerKey', 'عدد مفاتيح المطابقة لا يساوي الأطراف اليسرى');
        }
      }
    }

    return { ok: errors.length === 0, errors: errors, codes: errors.map(e => e.code) };
  }

  function invalidChallengeError(templateId, diagnostics) {
    const err = new Error('تحدٍّ مخالف لعقد التحدي من القالب ' + templateId + ': '
      + diagnostics.map(d => d.code + ' (' + d.field + ')').join(', '));
    err.code = 'CHALLENGE_INVALID';
    err.diagnostics = diagnostics;
    return err;
  }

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
    /* الحالة تُشتق من السجلات المؤهلة نفسها؛ عند اختلاطها نأخذ الأضعف */
    const statuses = Array.from(new Set(scoped.records.map(r => String(r.review_status || r.content_status || 'demo-approved'))));
    const contentStatus = statuses.length === 1 && statuses[0] !== 'demo-approved' ? statuses[0] : 'demo-approved';
    return {
      gameId,
      difficulty,
      rng,
      index: scoped.index,
      records: scoped.records,
      topic: opts.topic || null,
      allowedStatuses: allowed,
      knownIds: opts.knownIds || null,
      contentStatus: contentStatus,
      rightsStatus: (window.MPData && window.MPData.source === 'private')
        ? 'unverified_requires_review'
        : 'synthetic_public_domain'
    };
  }

  function makeChallenge(ctx, template, built, seq) {
    if (!built || !built.prompt || built.answerKey === undefined) {
      throw new Error('القالب ' + template.id + ' لم يُنتج تحديًا صالحًا');
    }
    /* لا فحص تسريب هنا: التحقق من التسريب يتم في validateChallenge
       على حقول محددة (prompt/hint/حقول الحِمل غير الخيارات). */
    const meta = templateMeta(template.id);
    const sourceRefs = built.sourceRefs || [];
    const challenge = {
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
      contentStatus: built.contentStatus || ctx.contentStatus,
      rightsStatus: ctx.rightsStatus,
      usagePolicy: built.usagePolicy || 'public_runtime',
      seed: ctx.seed,
      generatorVersion: VERSION,
      hint: built.hint || ''
    };
    const check = validateChallenge(challenge, { knownIds: ctx.knownIds, requireSource: false });
    if (!check.ok) throw invalidChallengeError(template.id, check.errors);
    return challenge;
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
      const knownIds = knownIdsFromIndex(index);
      const rejected = [];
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
            try {
              built = tpl.build(Object.assign({}, ctx, { seq: pass + 1 }));
            } catch (e) {
              /* لا إخفاء صامت: كل انهيار قالب يُسجّل برمز يمكن فحصه */
              if (rejected.length < 50) {
                rejected.push({ templateId: tpl.id, code: CODES.TEMPLATE_ERROR, diagnostics: [{ code: CODES.TEMPLATE_ERROR, message: String(e && e.message || e) }] });
              }
              built = null;
            }
            if (!built) continue;
            const sig = (window.MPAntiRepeat && window.MPAntiRepeat.signature)
              ? window.MPAntiRepeat.signature(tpl.id, built.signature || built.answerKey)
              : tpl.id + '|' + String(built.answerKey);
            if (usedSignatures.has(sig)) continue;
            usedSignatures.add(sig);
            let challenge = null;
            try {
              challenge = makeChallenge(ctx, tpl, built, out.length + levelBuffer.length + 1);
            } catch (e) {
              /* تحٍّ مخالف للعقد: يُرفض ويُسجل برمز صريح، ولا يُعرض للاعب */
              rejected.push({ templateId: tpl.id, code: e.code || 'UNKNOWN', diagnostics: e.diagnostics || [] });
              continue;
            }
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
        const err = new Error(rejected.length
          ? 'كل التحديات المولّدة في ' + gameId + ' خالفت عقد التحدي'
          : 'لا توجد بيانات مؤهلة لتوليد تحدٍّ في ' + gameId);
        err.code = rejected.length ? 'ALL_REJECTED' : 'NO_CANDIDATES';
        err.diagnostics = rejected;
        throw err;
      }
      out.rejected = rejected;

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
    CONTRACT,
    CODES,
    validateChallenge,
    knownIdsFromIndex,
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
