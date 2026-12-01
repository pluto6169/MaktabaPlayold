/* ============================================================
   MaktabaPlay — Game Adapters (Classification)
   تحويل تحديات المحرك إلى شكل كل لعبة دون تغيير واجهتها.
   ============================================================ */
(function () {
  'use strict';

  function sessionSeed() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  /* المسار الواحد للتوليد: المُحدِّد التكيّفي إن وُجد، وإلا المحرك المباشر */
  function generateChallenges(gameId, options) {
    if (window.MPAdaptive && typeof window.MPAdaptive.generate === 'function') {
      return window.MPAdaptive.generate(gameId, options);
    }
    return window.MPChallenge.generate(gameId, options);
  }

  function sourceLabel(challenge) {
    const ref = (challenge.sourceRefs || [])[0];
    if (!ref) return 'بيانات التصنيف';
    if (ref.sourceId === 'fixture-synthetic') return 'بيانات اصطناعية للتدريب';
    return ref.sourceId;
  }

  /* demo-approved ليست مرادفًا لـapproved: الأولى محتوى تدريبي صالح للعب،
     والثانية سجل مرّ بمراجعة أكاديمية موثقة. التمييز يظهر في التغذية الراجعة. */
  const STATUS_NOTES = {
    'approved': ' (محتوى معتمد أكاديميًا)',
    'demo-approved': ' (محتوى تدريبي معتمد للعب — ليس مرجعًا علميًا معتمدًا)'
  };

  function contentStatusNote(challenge) {
    return STATUS_NOTES[(challenge && challenge.contentStatus) || ''] || '';
  }

  function demoNote(challenge) {
    return contentStatusNote(challenge);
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

  /* نطلب ما يكفي اللعبة: إن استنفد «غير المشاهد» نكمل بجولة أخرى بدل
     إرجاع دفعة ناقصة أو تكرار سؤال من درجة أخرى. */
  function generateFor(gameId, count, extra) {
    const base = Object.assign({ count: count, difficulty: 2 }, extra || {});
    const want = Math.max(1, Number(count) || 1);
    const out = [];
    const seen = new Set();

    function take(list) {
      (list || []).forEach(ch => {
        const key = ch.signature || ch.id;
        if (seen.has(key)) return;
        seen.add(key);
        out.push(ch);
      });
    }

    function round(excludeRecent) {
      return generateChallenges(gameId, Object.assign({}, base, {
        count: Math.max(want, 8),
        seed: sessionSeed(),
        excludeRecent: excludeRecent
      })).catch(err => {
        if (err && (err.code === 'NO_CANDIDATES' || err.code === 'NO_TEMPLATES')) return [];
        throw err;
      });
    }

    return round(true).then(list => {
      take(list);
      if (out.length >= want) return out.slice(0, want);
      /* دورة إضافية: التوليد حتمي داخل الجولة، والتفريد على البصمة لا المعرّف */
      if (window.MPAntiRepeat) window.MPAntiRepeat.clear(gameId);
      return round(false).then(more => {
        take(more);
        if (out.length >= want) return out.slice(0, want);
        return round(false).then(last => { take(last); return out.slice(0, want); });
      });
    });
  }

  window.MPGameAdapters = window.MPGameAdapters || {};
  window.MPGameAdapters.version = '1.3.0';
  window.MPGameAdapters.contentStatusNote = contentStatusNote;
  window.MPGameAdapters.STATUS_NOTES = STATUS_NOTES;

  window.MPGameAdapters.ladder = {
    build(count) {
      /* سقف مفيد لكل صعوبة؛ لا يُعاد استخدام سؤال من صعوبة أخرى لسدّ النقص */
      const perLevel = 6;
      return generateFor('ladder', Math.max(24, (count || 18) * 3)).then(list => {
        const buckets = { easy: [], medium: [], hard: [] };
        const seen = new Set();
        list.forEach(ch => {
          const q = asLadderQuestion(ch);
          if (!q) return;
          /* تفرد على مستوى الجلسة كلها، لا داخل الدرجة وحدها */
          const sig = String(ch.signature || ch.id);
          if (seen.has(sig) || seen.has(q.id)) return;
          seen.add(sig);
          seen.add(q.id);
          const bucket = ch.difficulty <= 2 ? 'easy' : ch.difficulty === 3 ? 'medium' : 'hard';
          if (buckets[bucket].length >= perLevel) return;
          buckets[bucket].push(q);
        });
        /* النقص يُترك مكشوفًا للواجهة (counts) بدل تزويره بالتكرار */
        buckets.counts = {
          easy: buckets.easy.length,
          medium: buckets.medium.length,
          hard: buckets.hard.length
        };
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
          conceptIds: ch.conceptIds || [],
          objectiveIds: ch.learningObjectiveIds || [],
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

  /* الشجرة: سلسلة الأعم ← الأخص من علاقة أب/ابن، مع تمييز العلاقة الموثّقة
     من المستنتجة عبر سجل المعرفة. العلاقات المستنتجة تُعلَّم provisional. */
  window.MPGameAdapters.tree = {
    build(count, options) {
      const depth = Math.max(2, Math.min(3, (options && options.depth) || 2));
      const want = Math.max(1, Number(count) || 8);
      /* الفهرس المقيد بالسجلات المؤهلة فقط: لا أبناء غير معتمدين في السلسلة أو البدائل */
      return Promise.all([generateFor('tree', count || 8), window.MPChallenge.eligibleIndex()]).then(([list, index]) => {
        const relationsReady = (window.MPContent && typeof window.MPContent.getRelations === 'function')
          ? Promise.all(list.map(ch => window.MPContent.getRelations('ddc:' + String(ch.answerKey || '')).catch(() => [])))
          : Promise.resolve(list.map(() => []));
        return relationsReady.then(relationsByItem => {
          const relationOf = (childCode) => {
            for (let i = 0; i < list.length; i++) {
              if (String(list[i].answerKey) !== String(childCode)) continue;
              const rows = relationsByItem[i] || [];
              const rel = rows.find(r => String(r.toCode) === String(childCode)) || rows[0];
              if (rel) return { status: rel.relationStatus, inferenceMethod: rel.inferenceMethod || null, documented: rel.relationStatus === 'documented' };
            }
            return { status: 'inferred', inferenceMethod: 'digit-prefix', documented: false };
          };
          const topicOf = code => {
            const rec = (index.byCode.get(String(code)) || [])[0];
            return rec ? String(rec.topic || '') : '';
          };
          const items = list.map(ch => {
            if (ch.challengeType !== 'navigate') return null;
            const parentCode = String(ch.payload.parent || '');
            const childCode = String(ch.answerKey || '');
            if (!topicOf(parentCode) || !topicOf(childCode)) return null;

            /* السلسلة تُبنى صعودًا فقط بعلاقات أب مثبتة (segment-removal)
               بعدد المستويات المطلوب (depth)، لا بحد أقصى ثابت. */
            const codes = [childCode];
            let cursor = childCode;
            while (codes.length < depth) {
              const parent = index.parentOf(cursor);
              if (!parent || !parent.code) break;
              codes.unshift(String(parent.code));
              cursor = String(parent.code);
            }
            /* سلسلة أقصر من العمق المطلوب ليست تحديًا صالحًا */
            if (codes.length !== depth) return null;

            const topics = codes.map(topicOf);
            if (topics.some(t => !t)) return null;
            if (new Set(topics).size !== topics.length) return null;
            const chain = topics;

            const extra = (ch.payload.options || [])
              .filter(code => String(code) !== childCode)
              .map(topicOf)
              .filter(t => t && chain.indexOf(t) < 0);
            if (extra.length < 2) return null;
            const relation = relationOf(childCode);
            return {
              id: ch.id,
              topic: topics[topics.length - 1],
              hint: 'الرقم ' + childCode + ' داخل ' + codes[codes.length - 2],
              chain: chain,
              codes: codes,
              extra: extra.slice(0, 2),
              exp: ch.explanation + demoNote(ch),
              conceptIds: ch.conceptIds,
              relationStatus: relation.status,
              inferenceMethod: relation.inferenceMethod,
              provisional: !relation.documented
            };
          }).filter(Boolean);

        /* العمق يتبع المستوى دون تلفيق. إن قلّت عناصر العمق المطلوب عن حدّ لعب
           معقول (4) نُكمل من بقية العمق المتاح، فلا تصبح الجولة ناقصة بلا سبب. */
        const exact = items.filter(item => item.chain.length === depth);
        const minimum = Math.min(4, items.length);
        if (exact.length >= minimum) return exact.slice(0, want);
        const seen = new Set(exact.map(item => item.id));
        return exact.concat(items.filter(item => !seen.has(item.id))).slice(0, Math.max(minimum, Math.min(want, items.length)));
        });
      });
    }
  };
})();
