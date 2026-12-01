/* ============================================================
   MaktabaPlay — Matching Board Generator (التدريب السريع)
   يبني ألواح المطابقة من السجل المركزي للمعرفة (MPContent) لا من
   data/library-terms.js مباشرة. العلاقات المدعومة:
     definition : مصطلح ↔ تعريف معتمد في السجل المركزي
     example    : مصطلح ↔ مثال معتمد
     label      : مصطلح عربي ↔ المصطلح الإنجليزي في سجل المصطلح
   تعريف في review أو مثال في candidate لا يدخل اللوح. إن غاب نمط
   كامل يُنتقل إلى نمط متاح مع إعلان ذلك (adjustedMode)، وإن غاب
   كل شيء تُعاد حالة insufficient صريحة.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '2.0.0';
  const MODES = {
    definition: { leftLabel: 'المصطلح', rightLabel: 'التعريف المعتمد', relation: 'term-definition' },
    example: { leftLabel: 'المصطلح', rightLabel: 'مثال معتمد', relation: 'term-example' },
    label: { leftLabel: 'المصطلح العربي', rightLabel: 'المصطلح الإنجليزي', relation: 'term-label' }
  };
  const MODE_ORDER = ['definition', 'example', 'label'];

  const session = {
    seed: null,
    used: new Set(),
    boards: 0
  };

  const snapshot = {
    ready: false,
    terms: [],
    byConcept: {},
    diagnostics: null,
    error: null
  };

  function normalize(value) {
    return String(value == null ? '' : value)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function hashSeed(seed) {
    const str = String(seed == null ? '' : seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function rngFor(seed) {
    let a = hashSeed(seed);
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function prepare(options) {
    const opts = options || {};
    if (snapshot.ready && !opts.force && !opts.bundle) return Promise.resolve(status());
    const load = opts.bundle
      ? Promise.resolve(opts.bundle)
      : (window.MPContent && typeof window.MPContent.getPlayableBundle === 'function'
        ? window.MPContent.getPlayableBundle()
        : Promise.reject(new Error('MPContent غير محمّل: لا يمكن قراءة السجل المركزي')));

    return load.then(bundle => {
      /* دفاع مزدوج: الأهلية تُفحص هنا أيضًا لا في طبقة التحميل وحدها */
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
      snapshot.diagnostics = bundle.diagnostics || null;
      snapshot.ready = true;
      snapshot.error = null;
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
      available: available(),
      error: snapshot.error,
      diagnostics: snapshot.diagnostics
    };
  }

  function conceptIdOf(term) {
    return String((term.conceptIds || [])[0] || term.id);
  }

  function arabicLabel(term) {
    if (term.preferredLabel && term.preferredLabel.ar) return term.preferredLabel.ar;
    return term.content ? String(term.content.text || '') : '';
  }

  function englishLabel(term) {
    return term.preferredLabel && term.preferredLabel.en ? String(term.preferredLabel.en) : '';
  }

  /* الجانب الأيمن وسجل المصدر الذي أنتجه؛ يُرفض أي مصطلح لا يملك السجل المطلوب */
  function rightOf(term, mode) {
    const cid = conceptIdOf(term);
    const related = snapshot.byConcept[cid] || {};
    if (mode === 'definition') {
      const rec = (related.definitions || [])[0];
      return rec ? { text: String(rec.content && rec.content.text || ''), record: rec } : null;
    }
    if (mode === 'example') {
      const rec = (related.examples || [])[0];
      return rec ? { text: String(rec.content && rec.content.text || ''), record: rec } : null;
    }
    if (mode === 'label') {
      const en = englishLabel(term);
      return en ? { text: en, record: term } : null;
    }
    return null;
  }

  function sourceRef(record, termId) {
    const ref = (record.evidenceRefs || [])[0] || {};
    const bank = window.LIBRARY_SOURCES || {};
    const sourceId = ref.sourceId || record.sourceId || '';
    const source = bank[sourceId] || {};
    return {
      sourceId: sourceId,
      label: source.label || sourceId || 'سجل مركزي',
      url: source.url || '',
      termId: termId,
      locator: ref.locator || null
    };
  }

  function buildCandidates(mode, level) {
    const seenRight = new Set();
    const seenLeft = new Set();
    const out = [];
    snapshot.terms.forEach(term => {
      if (!term || !term.id) return;
      const left = arabicLabel(term);
      if (!left) return;
      const right = rightOf(term, mode);
      if (!right) return;
      const rightText = String(right.text || '').trim();
      if (rightText.length < 8) return;
      const leftKey = normalize(left);
      const rightKey = normalize(rightText);
      if (!leftKey || !rightKey || leftKey === rightKey) return;
      if (seenRight.has(rightKey) || seenLeft.has(leftKey)) return;
      const termLevel = Number(term.level) || level;
      if (term.level && termLevel !== level) return;
      seenRight.add(rightKey);
      seenLeft.add(leftKey);
      const source = sourceRef(right.record, term.id);
      out.push({
        id: conceptIdOf(term),
        termId: term.id,
        left: left,
        right: rightText,
        field: term.domain || '',
        level: termLevel,
        evidence: source,
        relation: MODES[mode].relation,
        /* بيانات المصدر الحقيقي: سجل الطرف الأيمن (تعريف/مثال) أو سجل المصطلح */
        contentStatus: right.record.contentStatus,
        rightsStatus: right.record.rightsStatus,
        usagePolicy: right.record.usagePolicy,
        evidenceRefs: (right.record.evidenceRefs || []).slice(),
        conceptIds: (right.record.conceptIds || []).slice(),
        skillIds: (right.record.skillIds || []).slice(),
        rightRecordId: right.record.id
      });
    });
    return out;
  }

  function modeForLevel(level) {
    if (level >= 3) return 'label';
    if (level === 2) return 'example';
    return 'definition';
  }

  function poolFor(mode, level) {
    let pool = buildCandidates(mode, level);
    if (pool.length >= 3) return { pool: pool, adjustedForSupply: false };
    const widened = buildCandidates(mode, level).concat(
      level > 1 ? buildCandidates(mode, level - 1) : [],
      level < 3 ? buildCandidates(mode, level + 1) : []
    ).filter((item, index, arr) => arr.findIndex(x => x.id === item.id) === index);
    return { pool: widened, adjustedForSupply: true };
  }

  /* اختيار النمط: المطلوب أولًا، ثم الأنماط الأخرى المتاحة (بإعلان صريح) */
  function resolveMode(mode, level) {
    const requested = poolFor(mode, level);
    if (requested.pool.length >= 3) return { mode: mode, adjustedMode: false, pool: requested.pool, adjustedForSupply: requested.adjustedForSupply };
    for (const candidate of MODE_ORDER) {
      if (candidate === mode) continue;
      const alt = poolFor(candidate, level);
      if (alt.pool.length >= 3) {
        return { mode: candidate, adjustedMode: true, pool: alt.pool, adjustedForSupply: alt.adjustedForSupply };
      }
    }
    return { mode: mode, adjustedMode: false, pool: [], adjustedForSupply: false };
  }

  function shuffle(list, rng) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy;
  }

  function resetSession(seed) {
    session.seed = seed == null ? null : String(seed);
    session.used = new Set();
    session.boards = 0;
  }

  function modeNote(adjustedMode, requestedMode, mode) {
    if (!adjustedMode) return '';
    return 'النمط المطلوب (' + MODES[requestedMode].relation + ') لا يملك محتوى مركزيًا مؤهلًا بعد؛ '
      + 'استُخدم النمط المتاح: ' + MODES[mode].relation + '.';
  }

  /* لوح واحد: أزواج فريدة + خلط أعمدة مستقل (الموضع ليس هو التحدي) */
  function buildBoard(options) {
    const opts = options || {};
    if (!snapshot.ready) {
      return {
        insufficient: true,
        reason: snapshot.error
          ? 'تعذّر تحميل السجل المركزي للمصطلحات: ' + snapshot.error
          : 'لم تُحمَّل سجلات المصطلحات المعتمدة بعد.',
        available: 0,
        source: 'central'
      };
    }
    const level = Math.max(1, Math.min(3, Number(opts.level) || 1));
    const requestedMode = opts.mode && MODES[opts.mode] ? opts.mode : modeForLevel(level);
    const size = Math.max(3, Math.min(6, Number(opts.size) || (level === 1 ? 4 : level === 2 ? 5 : 6)));
    const seed = opts.seed == null ? (session.seed || 1) : opts.seed;
    if (session.seed !== String(seed)) resetSession(seed);
    const boardSeed = String(seed) + '|' + requestedMode + '|' + level + '|' + session.boards;
    const rng = rngFor(boardSeed);

    const resolvedMode = resolveMode(requestedMode, level);
    const mode = resolvedMode.mode;
    const pool = resolvedMode.pool;

    if (pool.length < 3) {
      return {
        insufficient: true,
        seed: boardSeed,
        mode: requestedMode,
        level,
        reason: 'لا توجد أزواج مركزية مؤهلة لهذا النمط من المطابقة.',
        available: pool.length,
        required: 3,
        source: 'central'
      };
    }

    const unused = pool.filter(item => !session.used.has(mode + ':' + item.id));
    const ordered = shuffle(unused.length >= size ? unused : pool, rng);
    const chosen = ordered.slice(0, Math.min(size, ordered.length));
    chosen.forEach(item => session.used.add(mode + ':' + item.id));
    session.boards++;

    const left = chosen.map(item => ({ id: item.id, text: item.left }));
    const right = shuffle(chosen.map(item => ({ id: item.id, text: item.right })), rng);

    return {
      insufficient: false,
      id: 'mb-' + boardSeed.replace(/[^a-zA-Z0-9|:-]/g, ''),
      seed: boardSeed,
      generatorVersion: VERSION,
      mode,
      requestedMode,
      adjustedMode: resolvedMode.adjustedMode,
      modeNote: modeNote(resolvedMode.adjustedMode, requestedMode, mode),
      relation: MODES[mode].relation,
      relationLabel: MODES[mode].leftLabel + ' ↔ ' + MODES[mode].rightLabel,
      level,
      requestedSize: size,
      adjustedForSupply: resolvedMode.adjustedForSupply,
      leftLabel: MODES[mode].leftLabel,
      rightLabel: MODES[mode].rightLabel,
      left,
      right,
      pairs: chosen,
      explanation: 'العلاقة المطلوبة في هذا اللوح: ' + (MODES[mode].relation === 'term-definition'
        ? 'مصطلح ← تعريفه المعتمد في السجل المركزي (التعريف الطويل ليس تسمية).'
        : MODES[mode].relation === 'term-example'
          ? 'مصطلح ← مثال تطبيقي معتمد في السجل المركزي، وليس تعريفًا معجميًا.'
          : 'مصطلح عربي ← مقابله الإنجليزي المسجّل في سجل المصطلح.'),
      sourceSummary: chosen.map(item => item.evidence.label).filter((v, i, a) => a.indexOf(v) === i),
      contentStatuses: chosen.map(item => item.contentStatus).filter((v, i, a) => a.indexOf(v) === i),
      source: 'central'
    };
  }

  function available() {
    const out = {};
    MODE_ORDER.forEach(mode => {
      let count = 0;
      [1, 2, 3].forEach(level => { count += buildCandidates(mode, level).length; });
      out[mode] = count;
    });
    return out;
  }

  window.MPMatch = {
    VERSION,
    MODES,
    prepare,
    status,
    buildBoard,
    available,
    resetSession,
    normalize,
    session: () => ({ seed: session.seed, boards: session.boards, used: session.used.size })
  };
})();
