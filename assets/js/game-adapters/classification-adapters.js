/* ============================================================
   MaktabaPlay — Game Adapters (Classification)
   تحويل تحديات المحرك إلى شكل كل لعبة دون تغيير واجهتها.
   ============================================================ */
(function () {
  'use strict';

  function sessionSeed() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function sourceLabel(challenge) {
    const ref = (challenge.sourceRefs || [])[0];
    if (!ref) return 'بيانات التصنيف';
    if (ref.sourceId === 'fixture-synthetic') return 'بيانات اصطناعية للتدريب';
    return ref.sourceId;
  }

  function demoNote(challenge) {
    return challenge.contentStatus === 'demo-approved' ? ' (محتوى تجريبي)' : '';
  }

  function optionLabels(challenge) {
    const opts = (challenge.payload && challenge.payload.options) || [];
    return opts.map(o => {
      if (typeof o === 'string') return { key: o, label: o };
      if (o.id !== undefined) return { key: o.id, label: o.label };
      if (o.code !== undefined) return { key: o.code, label: o.label || o.code };
      return { key: o.label, label: o.label };
    });
  }

  /* قيد: واجهة السلم تعرض اختيارات نصية فقط */
  function asLadderQuestion(challenge) {
    const options = optionLabels(challenge);
    const correct = options.find(o => String(o.key) === String(challenge.answerKey));
    if (!options.length || !correct) return null;
    const topic = challenge.payload && challenge.payload.topic;
    const prefix = topic ? '«' + topic + '» — ' : '';
    return {
      id: challenge.id,
      conceptIds: challenge.conceptIds,
      q: prefix + challenge.prompt,
      o: options.map(o => o.label),
      ans: correct.label,
      cat: 'ddc',
      exp: challenge.explanation + demoNote(challenge),
      src: sourceLabel(challenge)
    };
  }

  /* عند استنفاد غير المشاهد نعيد دورة محسوبة بدل التوقف أو الابتكار */
  function generateFor(gameId, count, extra) {
    const base = Object.assign({ count: count, difficulty: 2 }, extra || {});
    return window.MPChallenge.generate(gameId, Object.assign({}, base, {
      seed: sessionSeed(),
      excludeRecent: true
    })).then(list => {
      if (list.length) return list;
      if (window.MPAntiRepeat) window.MPAntiRepeat.clear(gameId);
      return window.MPChallenge.generate(gameId, Object.assign({}, base, { seed: sessionSeed() }));
    });
  }

  window.MPGameAdapters = window.MPGameAdapters || {};

  window.MPGameAdapters.ladder = {
    build(count) {
      return generateFor('ladder', count || 24).then(list => {
        const buckets = { easy: [], medium: [], hard: [] };
        list.forEach(ch => {
          const q = asLadderQuestion(ch);
          if (!q) return;
          const bucket = ch.difficulty <= 2 ? 'easy' : ch.difficulty === 3 ? 'medium' : 'hard';
          buckets[bucket].push(q);
        });
        /* كل صعوبة تحتاج أسئلة كافية؛ نوزّع الفائض بدل تركها فارغة */
        const all = buckets.easy.concat(buckets.medium, buckets.hard);
        ['easy', 'medium', 'hard'].forEach(b => {
          if (buckets[b].length >= 6) return;
          all.forEach(q => {
            if (buckets[b].length >= 6) return;
            if (buckets[b].indexOf(q) < 0) buckets[b].push(q);
          });
        });
        return buckets;
      });
    }
  };

  window.MPGameAdapters.race = {
    build(count) {
      /* نطلب أكثر من اللازم لأن التحديات غير المنتهية بفئة رئيسية تُستبعد */
      return generateFor('race', Math.max(30, (count || 18) * 2)).then(list => list.map(ch => {
        const opt = optionLabels(ch).find(o => String(o.key) === String(ch.answerKey));
        /* السباق يعرض الفئات العشر فقط: أي تحدي لا ينتهي إلى فئة رئيسية يُستبعد */
        let cat = String(ch.answerKey);
        if (!/^\d00$/.test(cat)) {
          const match = opt && String(opt.label).match(/^(\d00)\b/);
          cat = match ? match[1] : '';
        }
        if (!/^\d00$/.test(cat)) return null;
        const topic = (ch.payload && ch.payload.topic) || '';
        return {
          id: ch.id,
          title: topic || ch.prompt,
          hint: 'موضوع من بيانات التصنيف',
          cat: cat,
          exp: ch.explanation + demoNote(ch),
          src: sourceLabel(ch)
        };
      }).filter(Boolean));
    }
  };

  /* رفوف: ترتيب أرقام تصنيف من بيانات ديوي (لا رموز مؤلف مُختلقة) */
  window.MPGameAdapters.sorter = {
    build(count) {
      return generateFor('sorter', count || 16).then(list => list.filter(ch => ch.challengeType === 'order').map(ch => ({
        id: ch.id,
        calls: ch.answerKey.map(String),
        title: 'ترتيب أرقام تصنيف (' + ch.answerKey.length + ')',
        exp: ch.explanation + demoNote(ch),
        conceptIds: ch.conceptIds,
        difficulty: ch.difficulty
      })));
    }
  };

  /* تدريب سريع: أزواج موضوع ↔ رقم تصنيف */
  window.MPGameAdapters.minigames = {
    build(pairCount) {
      return generateFor('minigames', 3, { mode: 'match' }).then(list => {
        const pairs = new Map();
        list.filter(ch => ch.challengeType === 'match' && ch.answerKey).forEach(ch => {
          (ch.payload.left || []).forEach(left => {
            const code = ch.answerKey[left.id];
            if (!code || pairs.has(left.id)) return;
            pairs.set(left.id, { id: left.id, term: left.label, def: String(code), termId: left.id });
          });
        });
        return Array.from(pairs.values()).slice(0, pairCount || 8);
      });
    }
  };

  /* الشجرة: سلسلة الأعم ← الأخص من علاقة أب/ابن المثبتة فقط */
  window.MPGameAdapters.tree = {
    build(count, options) {
      const depth = Math.max(2, Math.min(3, (options && options.depth) || 2));
      return Promise.all([generateFor('tree', count || 8), window.MPData.ensureCore()]).then(([list, index]) => {
        const topicOf = code => {
          const rec = (index.byCode.get(String(code)) || [])[0];
          return rec ? String(rec.topic || '') : '';
        };
        const items = list.map(ch => {
          if (ch.challengeType !== 'navigate') return null;
          const parentCode = String(ch.payload.parent || '');
          const childCode = String(ch.answerKey || '');
          if (!topicOf(parentCode) || !topicOf(childCode)) return null;

          /* السلسلة تُبنى صعودًا فقط بعلاقات أب مثبتة (segment-removal)، بحد أقصى 3 مستويات */
          const codes = [childCode];
          let cursor = childCode;
          while (codes.length < 3) {
            const parent = index.parentOf(cursor);
            if (!parent || !parent.code) break;
            codes.unshift(String(parent.code));
            cursor = String(parent.code);
          }

          const topics = codes.map(topicOf);
          if (topics.some(t => !t)) return null;
          if (new Set(topics).size !== topics.length) return null;
          const chain = topics;

          const extra = (ch.payload.options || [])
            .filter(code => String(code) !== childCode)
            .map(topicOf)
            .filter(t => t && chain.indexOf(t) < 0);
          if (extra.length < 2) return null;
          return {
            id: ch.id,
            topic: topics[topics.length - 1],
            hint: 'الرقم ' + childCode + ' داخل ' + codes[codes.length - 2],
            chain: chain,
            codes: codes,
            extra: extra.slice(0, 2),
            exp: ch.explanation + demoNote(ch),
            conceptIds: ch.conceptIds
          };
        }).filter(Boolean);

        /* العمق يتبع المستوى: مستوى 2 أو 3 دون تلفيق؛ والرجوع للعمق المتاح فقط عند غياب المطلوب */
        const exact = items.filter(item => item.chain.length === depth);
        return exact.length ? exact : items;
      });
    }
  };
})();
