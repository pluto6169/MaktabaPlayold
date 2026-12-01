/* ============================================================
   MaktabaPlay — Term Generator (هانج مان المخطوط)
   يبني كلمات الجولة من السجل المركزي للمعرفة (MPContent) لا من
   data/library-terms.js مباشرة. الأهلية تُقرأ من السجل نفسه:
   contentStatus / rightsStatus / usagePolicy / evidenceRefs / conceptIds.
   التلميحات لا تُختلق: تعريف أو حقيقة أو مثال أو مقابل إنجليزي،
   وكلها سجلات مركزية مؤهلة. إن غاب كل ذلك يُستبعد المصطلح، وإن
   غاب المؤهل كله تُعاد حالة نقص محتوى صريحة.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '2.0.0';

  /* أسماء الحقول للعرض فقط. المصدر الأدق: skills.content.text من السجل المركزي. */
  const DOMAIN_LABELS = {
    cataloging: 'الفهرسة والوصف الببليوغرافي',
    classification: 'التصنيف وترتيب الرفوف',
    indexing: 'التكشيف والاستخلاص',
    reference: 'الخدمات المرجعية وخدمة المستفيدين',
    management: 'إدارة المكتبات',
    sources: 'مصادر المعلومات ومجموعاتها',
    preservation: 'الحفظ والصون والرقمنة'
  };

  const snapshot = {
    ready: false,
    terms: [],
    byConcept: {},
    skills: {},
    diagnostics: null,
    error: null
  };

  function normalize(value) {
    return String(value == null ? '' : value)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')   /* تشكيل وتطويل */
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\u0621-\u064A\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* مقارنة عربية مطبَّعة (لا تغيّر النص المعروض) */
  function sameWord(a, b) {
    return normalize(a) === normalize(b);
  }

  function fields() {
    return window.LIBRARY_FIELDS || {};
  }

  /* الكلمة المعروضة: بلا أقواس توضيحية، وبطول يقبل اللعب */
  function playableWord(term) {
    return String(term == null ? '' : term)
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[\/\\|،,؛;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isPlayable(word) {
    if (!word) return false;
    if (word.length < 4 || word.length > 22) return false;
    const letters = normalize(word).replace(/\s/g, '');
    return /^[\u0621-\u064A]+$/.test(letters);
  }

  function levelToDifficulty(level) {
    return Number(level) >= 3 ? 'hard' : Number(level) === 2 ? 'medium' : 'easy';
  }

  function firstSentence(text) {
    const clean = String(text == null ? '' : text).trim();
    const cut = clean.split(/(?<=[.؟])\s/)[0];
    return cut.length > 150 ? cut.slice(0, 147) + '…' : cut;
  }

  function fieldLabel(domain) {
    if (fields()[domain]) return fields()[domain];
    const skill = snapshot.skills['skill-' + domain];
    if (skill && skill.content && skill.content.text) return String(skill.content.text).split('(')[0].trim();
    return DOMAIN_LABELS[domain] || 'علم المكتبات والمعلومات';
  }

  function sourceLabel(term) {
    const ref = (term.evidenceRefs || [])[0];
    if (ref && ref.sourceId) return String(ref.sourceId);
    return term.sourceId ? String(term.sourceId) : '';
  }

  function recordText(record) {
    return record && record.content ? String(record.content.text || '') : '';
  }

  /* تلميحات من سجلات مركزية مؤهلة فقط. التعريف في review لا يُعرض. */
  function hintsFor(term) {
    const conceptId = String((term.conceptIds || [])[0] || term.id);
    const related = snapshot.byConcept[conceptId] || { definitions: [], facts: [], examples: [] };
    const out = [];
    if (related.definitions.length) out.push('التعريف المعتمد: ' + firstSentence(recordText(related.definitions[0])));
    if (related.facts.length) out.push('معلومة معتمدة: ' + firstSentence(recordText(related.facts[0])));
    if (related.examples.length) out.push('مثال معتمد: ' + firstSentence(recordText(related.examples[0])));
    const en = term.preferredLabel && term.preferredLabel.en;
    if (en) out.push('المقابل الإنجليزي: ' + en);
    const src = sourceLabel(term);
    out.push('المجال: ' + fieldLabel(term.domain) + (src ? ' · المصدر: ' + src : ''));
    return out;
  }

  function makeRng(seed) {
    let a = (Number(seed) || 1) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function emptyRound(reason, available) {
    const list = [];
    list.insufficient = true;
    list.reason = reason;
    list.available = Number(available) || 0;
    list.source = 'central';
    return list;
  }

  /* تحميل الحزمة المركزية مرة واحدة. الخيارات تقبل حزمة مُهيّأة للاختبارات
     والأدوات، لكنها بنفس شكل MPContent.getPlayableBundle(). */
  function prepare(options) {
    const opts = options || {};
    if (snapshot.ready && !opts.force && !opts.bundle) return Promise.resolve(status());
    const load = opts.bundle
      ? Promise.resolve(opts.bundle)
      : (window.MPContent && typeof window.MPContent.getPlayableBundle === 'function'
        ? window.MPContent.getPlayableBundle()
        : Promise.reject(new Error('MPContent غير محمّل: لا يمكن قراءة السجل المركزي')));

    return load.then(bundle => {
      /* دفاع مزدوج: حتى لو مرّرت طبقة أعلى سجلًا غير مؤهل، لا يدخل اللعب */
      const P = window.MPContentPolicy;
      const eligible = (list) => (P ? list.filter(rec => P.isPublicEligible(rec)) : list);
      snapshot.terms = eligible(Array.isArray(bundle.terms) ? bundle.terms : []);
      snapshot.byConcept = {};
      Object.keys(bundle.byConcept || {}).forEach(cid => {
        const row = bundle.byConcept[cid] || {};
        snapshot.byConcept[cid] = {
          definitions: eligible(row.definitions || []),
          facts: eligible(row.facts || []),
          examples: eligible(row.examples || [])
        };
      });
      snapshot.skills = {};
      snapshot.diagnostics = bundle.diagnostics || null;
      snapshot.ready = true;
      snapshot.error = null;
      /* أسماء المهارات للعرض فقط */
      const C = window.MPContent;
      if (!opts.bundle && C && typeof C.getSkills === 'function') {
        return C.getSkills({ eligibleOnly: false }).then(skills => {
          (skills || []).forEach(s => { snapshot.skills[String(s.id)] = s; });
          return status();
        }).catch(() => status());
      }
      return status();
    }).catch(err => {
      snapshot.ready = false;
      snapshot.terms = [];
      snapshot.byConcept = {};
      snapshot.error = err && err.message ? err.message : String(err);
      return status();
    });
  }

  function status() {
    return {
      ready: snapshot.ready,
      terms: snapshot.terms.length,
      definitions: countRelated('definitions'),
      facts: countRelated('facts'),
      examples: countRelated('examples'),
      error: snapshot.error,
      diagnostics: snapshot.diagnostics
    };
  }

  function countRelated(key) {
    const seen = new Set();
    Object.keys(snapshot.byConcept).forEach(cid => {
      (snapshot.byConcept[cid][key] || []).forEach(rec => seen.add(rec.id));
    });
    return seen.size;
  }

  function conceptIdOf(term) {
    return String((term.conceptIds || [])[0] || term.id);
  }

  function wordOf(term) {
    if (term.preferredLabel && term.preferredLabel.ar) return term.preferredLabel.ar;
    return recordText(term);
  }

  /* count مصطلحاً موزّعاً على المستويات، بلا تكرار */
  function buildRound(opts) {
    const options = opts || {};
    if (!snapshot.ready) {
      return emptyRound(snapshot.error
        ? 'تعذّر تحميل السجل المركزي للمصطلحات: ' + snapshot.error
        : 'لم تُحمَّل سجلات المصطلحات المعتمدة بعد', 0);
    }
    const count = Math.max(4, Math.min(80, Number(options.count) || 24));
    const rng = makeRng(options.seed || 1);
    const pool = [];
    const seen = new Set();
    snapshot.terms.forEach(term => {
      if (!term || !term.id) return;
      const word = playableWord(wordOf(term));
      if (!isPlayable(word)) return;
      const key = normalize(word);
      if (seen.has(key)) return;
      const hints = hintsFor(term);
      if (!hints.length) return;          /* لا تلميح مؤهل ⇒ لا جولة */
      seen.add(key);
      if (options.difficulty) {
        const want = options.difficulty === 3 ? 'hard' : options.difficulty === 1 ? 'easy' : 'medium';
        if (levelToDifficulty(term.level) !== want) {
          if (pool.filter(q => q.difficulty === want).length >= 4) return;
        }
      }
      pool.push({
        word: word,
        category: fieldLabel(term.domain),
        difficulty: levelToDifficulty(term.level),
        hint: hints[0],
        hint2: hints[1] || '',
        hint3: hints[2] || '',
        conceptId: conceptIdOf(term),
        termId: term.id,
        sourceId: sourceLabel(term),
        level: Number(term.level) || 1,
        /* بيانات المصدر الحقيقي كما وردت في السجل المركزي */
        contentStatus: term.contentStatus,
        rightsStatus: term.rightsStatus,
        usagePolicy: term.usagePolicy,
        evidenceRefs: (term.evidenceRefs || []).slice(),
        conceptIds: (term.conceptIds || []).slice(),
        skillIds: (term.skillIds || []).slice()
      });
    });

    if (!pool.length) {
      return emptyRound('لا يوجد مصطلح مركزي مؤهل للعب (حالة أو حقوق أو تلميح غير متاح).', 0);
    }

    /* ترتيب حتمي ثم خلط بالـseed — النتيجة قابلة لإعادة الإنتاج */
    pool.sort((a, b) => (a.termId < b.termId ? -1 : a.termId > b.termId ? 1 : 0));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }

    let out = pool;
    if (options.difficulty) {
      const want = options.difficulty === 3 ? 'hard' : options.difficulty === 1 ? 'easy' : 'medium';
      const filtered = pool.filter(q => q.difficulty === want);
      if (filtered.length >= 4) out = filtered;
    }
    const round = out.slice(0, count);
    round.source = 'central';
    round.insufficient = false;
    round.available = pool.length;
    return round;
  }

  window.MPTerms = {
    VERSION,
    prepare,
    status,
    buildRound,
    normalize,
    sameWord,
    playableWord,
    isPlayable,
    hintsFor,
    available: () => snapshot.terms.length
  };
})();
