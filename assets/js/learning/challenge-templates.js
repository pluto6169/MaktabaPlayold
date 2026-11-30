/* ============================================================
   MaktabaPlay — Challenge Templates (Classification)
   قواعد تركيب، لا أسئلة جاهزة. كل قالب يبني من سجلات مفهرسة
   ويُرجع مفتاح إجابة ودالة تحقق صريحة.
   ============================================================ */
(function () {
  'use strict';

  const T = window.MPChallenge;
  if (!T) { console.warn('MPChallenge غير محمّل'); return; }

  function parse(code) {
    return window.MPClassIndex ? window.MPClassIndex.parseCode(code) : { standard: true };
  }

  function uniqBy(list, keyFn) {
    const seen = new Set();
    return list.filter(x => {
      const k = keyFn(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  function refsOf(record) {
    return record && record.source_id ? [{ sourceId: record.source_id, recordId: record.id }] : [];
  }

  /* كود ↔ موضوع: لا يُستخدم إلا إذا كان الكود يحمل موضوعًا واحدًا غير ملتبس */
  function topicOf(ctx, code) {
    return ctx.index && typeof ctx.index.topicOf === 'function' ? ctx.index.topicOf(code) : null;
  }

  function mainClassPool(ctx) {
    return uniqBy(ctx.records.filter(r => /^\d00$/.test(String(r.classification)) && topicOf(ctx, r.classification)),
      r => r.classification);
  }

  function codeTopicPool(ctx, re) {
    return uniqBy(ctx.records.filter(r => re.test(String(r.classification)) && topicOf(ctx, r.classification)),
      r => r.classification);
  }

  /* ── 1) الفئة الرئيسية لموضوع ── */
  T.register({
    id: 'ddc-main-class',
    type: 'classify',
    games: ['ladder', 'race', 'minigames'],
    difficulties: [1, 2],
    learningObjective: 'ربط موضوع بالفئة الرئيسية في تصنيف ديوي.',
    supports(ctx) { return mainClassPool(ctx).length >= 4; },
    build(ctx) {
      const pool = mainClassPool(ctx);
      const correct = ctx.rng.pick(pool);
      const others = ctx.rng.sample(pool.filter(r => r.id !== correct.id), 3);
      const options = ctx.rng.shuffle([correct].concat(others));
      return {
        prompt: 'أي فئة رئيسية في تصنيف ديوي يخصها هذا الموضوع؟',
        payload: {
          topic: topicOf(ctx, correct.classification),
          options: options.map(r => ({ id: r.id, label: r.classification + ' — ' + topicOf(ctx, r.classification) })),
          kind: 'select'
        },
        answerKey: correct.id,
        explanation: 'الفئة ' + correct.classification + ' هي «' + topicOf(ctx, correct.classification) + '» في تقسيم ديوي العشري.',
        conceptIds: [correct.id],
        sourceRefs: refsOf(correct),
        signature: ['main-class', correct.classification]
      };
    },
    check(challenge, answer) {
      return {
        correct: String(answer) === String(challenge.answerKey),
        expected: (challenge.payload.options.find(o => String(o.id) === String(challenge.answerKey)) || {}).label
      };
    }
  });

  /* ── 2) رقم التصنيف لموضوع ── */
  T.register({
    id: 'ddc-topic-code',
    type: 'classify',
    games: ['ladder', 'race', 'minigames'],
    difficulties: [1, 3],
    learningObjective: 'اختيار رقم التصنيف الموافق لموضوع معطى.',
    supports(ctx) {
      return codeTopicPool(ctx, /^\d{3}$/).length >= 4;
    },
    build(ctx) {
      const pool = codeTopicPool(ctx, /^\d{3}$/);
      const correct = ctx.rng.pick(pool);
      const others = ctx.rng.sample(pool.filter(r => r.classification !== correct.classification), 3);
      const codes = ctx.rng.shuffle([correct.classification].concat(others.map(r => r.classification)));
      return {
        prompt: 'أي رقم تصنيف يوافق هذا الموضوع؟',
        payload: { topic: topicOf(ctx, correct.classification), options: codes, kind: 'select' },
        answerKey: correct.classification,
        explanation: '«' + topicOf(ctx, correct.classification) + '» مرتبط بالرقم ' + correct.classification + ' في بيانات التصنيف المتاحة.',
        conceptIds: [correct.id],
        sourceRefs: refsOf(correct),
        signature: ['topic-code', correct.topic, correct.classification]
      };
    },
    check(challenge, answer) {
      return { correct: String(answer) === String(challenge.answerKey), expected: challenge.answerKey };
    }
  });

  /* ── 3) ترتيب أرقام الرف ── */
  T.register({
    id: 'ddc-order',
    type: 'order',
    games: ['sorter', 'ladder'],
    difficulties: [2, 4],
    learningObjective: 'ترتيب أرقام تصنيف ترتيبًا ديويًا صحيحًا.',
    supports(ctx) {
      return uniqBy(ctx.records.filter(r => parse(r.classification).standard), r => r.classification).length >= 4;
    },
    build(ctx) {
      const pool = uniqBy(ctx.records.filter(r => parse(r.classification).standard), r => r.classification);
      const picked = ctx.rng.sample(pool, 4);
      const sorted = picked.map(r => r.classification).sort(ctx.index.compareDdc);
      return {
        prompt: 'رتّب أرقام التصنيف من الأصغر إلى الأكبر كما تُرتَّب على الرف.',
        payload: {
          items: picked.map(r => ({ code: r.classification, topic: topicOf(ctx, r.classification) })),
          kind: 'order'
        },
        answerKey: sorted,
        explanation: 'ترتيب ديوي مقارنة عشرية: ' + sorted.join(' ← ') + '.',
        conceptIds: picked.map(r => r.id),
        sourceRefs: picked.flatMap ? picked.flatMap(refsOf) : [],
        signature: ['order', picked.map(r => r.classification).sort().join(',')]
      };
    },
    check(challenge, answer) {
      const expected = challenge.answerKey;
      const got = Array.isArray(answer) ? answer.map(String) : [];
      const ok = got.length === expected.length && got.every((v, i) => v === String(expected[i]));
      return { correct: ok, expected: expected.join(' ← ') };
    }
  });

  /* ── 4) مطابقة موضوع برقم ── */
  T.register({
    id: 'ddc-match',
    type: 'match',
    games: ['minigames', 'ladder'],
    difficulties: [2, 4],
    learningObjective: 'مطابقة موضوعات بأرقام تصنيفها.',
    supports(ctx) {
      return codeTopicPool(ctx, /^\d{3}$/).length >= 4;
    },
    build(ctx) {
      const pool = codeTopicPool(ctx, /^\d{3}$/);
      const picked = ctx.rng.sample(pool, 4);
      const answerKey = {};
      picked.forEach(r => { answerKey[r.id] = r.classification; });
      return {
        prompt: 'طابق كل موضوع برقم تصنيفه.',
        payload: {
          left: picked.map(r => ({ id: r.id, label: topicOf(ctx, r.classification) })),
          right: ctx.rng.shuffle(picked.map(r => r.classification)),
          kind: 'match'
        },
        answerKey: answerKey,
        explanation: 'المطابقة الصحيحة: ' + picked.map(r => topicOf(ctx, r.classification) + ' = ' + r.classification).join('، ') + '.',
        conceptIds: picked.map(r => r.id),
        sourceRefs: picked.flatMap ? picked.flatMap(refsOf) : [],
        signature: ['match', picked.map(r => r.id).sort().join(',')]
      };
    },
    check(challenge, answer) {
      const key = challenge.answerKey;
      const got = answer && typeof answer === 'object' ? answer : {};
      const ids = Object.keys(key);
      const ok = ids.every(id => String(got[id]) === String(key[id]));
      return { correct: ok, expected: key };
    }
  });

  /* ── 5) التنقل في الشجرة ── */
  T.register({
    id: 'ddc-navigate-child',
    type: 'navigate',
    games: ['tree', 'ladder'],
    difficulties: [3, 5],
    learningObjective: 'التمييز بين رقم أعم ورقم أضيق نطاقًا داخل الشجرة.',
    supports(ctx) {
      return ctx.index.codes.some(c => ctx.index.childrenOf(c).length);
    },
    build(ctx) {
      const parents = ctx.index.codes.filter(c => ctx.index.childrenOf(c).length);
      const parent = ctx.rng.pick(parents);
      let children = ctx.index.childrenOf(parent);
      /* الإجابة الممثلة لنطاق أضيق تُفضّل أن تكون صيغة قياسية لا لاحقة محلية */
      const standardChildren = children.filter(entry => ctx.index.parseCode(entry.code).standard);
      if (standardChildren.length) children = standardChildren;
      const child = ctx.rng.pick(children);
      const childCode = String(child.code);
      /* البدائل تُستبعد بالتداخل الرقمي لا بالنص: 020.31 ابن لـ020.3 */
      const digitsOf = ctx.index.digitsOf;
      const parentDigits = digitsOf(parent);
      const pool = ctx.records.filter(r => {
        const d = digitsOf(r.classification);
        if (!d) return false;
        if (d === parentDigits) return false;
        return !(d.length > parentDigits.length && d.indexOf(parentDigits) === 0);
      });
      const others = ctx.rng.sample(uniqBy(pool, r => r.classification).map(r => r.classification), 3);
      const options = Array.from(new Set([childCode].concat(others)));
      /* العلاقة هنا مستنتجة من تداخل الرقم لا موثقة في المصدر:
         يُصرّح بذلك في التفسير وفي relations كي لا تُعرض كحقيقة ديوي. */
      const relation = ctx.index.parentOf(childCode);
      return {
        prompt: 'أي رقم يمثل نطاقًا أضيق داخل ' + parent + '؟',
        payload: { parent, options, kind: 'select' },
        answerKey: childCode,
        explanation: 'الرقم ' + childCode + ' يبدأ بالرقم ' + parent + '، أي إنه أضيق نطاقًا منه '
          + '(نمط أرقام مستنتج — تدريب على بنية الرقم لا حكم على العلاقة العلمية).',
        relations: [{
          child: childCode,
          parent: parent,
          relationType: 'broader-term',
          inferenceMethod: relation && relation.inferenceMethod ? relation.inferenceMethod : 'digit-prefix',
          confidence: relation && relation.confidence !== undefined ? relation.confidence : 0.75,
          documented: false
        }],
        conceptIds: child.records.map(r => r.id),
        sourceRefs: child.records.length ? refsOf(child.records[0]) : [],
        signature: ['navigate', parent, childCode]
      };
    },
    check(challenge, answer) {
      return { correct: String(answer) === String(challenge.answerKey), expected: challenge.answerKey };
    }
  });

  /* ── 6) تمييز الصيغة غير القياسية ── */
  T.register({
    id: 'ddc-nonstandard',
    type: 'diagnose',
    games: ['ladder', 'race', 'sorter'],
    difficulties: [2, 5],
    learningObjective: 'تمييز أكواد التصنيف القياسية من الملاحق المحلية والصيغ غير القياسية.',
    supports(ctx) {
      return ctx.records.some(r => r.classification_type && r.classification_type !== 'standard_decimal')
        && uniqBy(ctx.records.filter(r => r.classification_type === 'standard_decimal'), r => r.classification).length >= 3;
    },
    build(ctx) {
      const odd = ctx.rng.pick(ctx.records.filter(r => r.classification_type && r.classification_type !== 'standard_decimal'));
      const standards = uniqBy(ctx.records.filter(r => r.classification_type === 'standard_decimal' && r.classification !== odd.classification), r => r.classification);
      const others = ctx.rng.sample(standards, 3).map(r => r.classification);
      const options = ctx.rng.shuffle([String(odd.classification)].concat(others));
      return {
        prompt: 'أي رقم من الأرقام التالية ليس رقمًا قياسيًا في تصنيف ديوي؟',
        payload: { options, kind: 'select' },
        answerKey: String(odd.classification),
        explanation: 'الرقم ' + odd.classification + ' نمطه «' + odd.classification_type + '» (ملحق محلي أو صيغة غير قياسية) ويُحفظ كما هو دون تعديل.',
        conceptIds: [odd.id],
        sourceRefs: refsOf(odd),
        signature: ['nonstandard', odd.classification]
      };
    },
    check(challenge, answer) {
      return { correct: String(answer) === String(challenge.answerKey), expected: challenge.answerKey };
    }
  });

  /* ── 7) الفئة الرئيسية لموضوع برقم أضيق ── */
  T.register({
    id: 'ddc-main-class-of-topic',
    type: 'classify',
    games: ['race', 'ladder'],
    difficulties: [1, 4],
    learningObjective: 'استنتاج الفئة الرئيسية من رقم تصنيف أدق.',
    supports(ctx) {
      return mainClassPool(ctx).length >= 4
        && ctx.records.some(r => /^\d{3}$/.test(String(r.classification)) && !/^\d00$/.test(String(r.classification)));
    },
    build(ctx) {
      const mains = mainClassPool(ctx);
      const candidates = codeTopicPool(ctx, /^\d{3}$/).filter(r => !/^\d00$/.test(String(r.classification)));
      const rec = ctx.rng.pick(candidates);
      const prefix = String(rec.classification).charAt(0) + '00';
      const main = mains.find(m => String(m.classification) === prefix);
      if (!main) return null;
      const others = ctx.rng.sample(mains.filter(m => String(m.classification) !== prefix), 3);
      const options = ctx.rng.shuffle([main].concat(others)).map(m => ({
        code: String(m.classification),
        label: String(m.classification) + ' — ' + topicOf(ctx, m.classification)
      }));
      return {
        prompt: 'إلى أي فئة رئيسية ينتمي هذا الموضوع؟',
        payload: { topic: topicOf(ctx, rec.classification), options, kind: 'select' },
        answerKey: prefix,
        explanation: 'الرقم ' + rec.classification + ' يقع داخل الفئة ' + prefix + ' (' + topicOf(ctx, main.classification) + ') لأن أول رقم منه يحدد الفئة الرئيسية.',
        conceptIds: [rec.id, main.id],
        sourceRefs: refsOf(rec),
        signature: ['main-class-of', rec.classification]
      };
    },
    check(challenge, answer) {
      const opt = challenge.payload.options.find(o => String(o.code) === String(challenge.answerKey));
      return { correct: String(answer) === String(challenge.answerKey), expected: opt ? opt.label : challenge.answerKey };
    }
  });

  window.MPTemplatesVersion = '1.2.0';
})();
