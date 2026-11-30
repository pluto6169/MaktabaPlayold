/* ============================================================
   MaktabaPlay — Matching Board Generator (التدريب السريع)
   يبني ألواح مطابقة من بنك المصطلحات الموثّق (ODLIS / MARC 21 /
   RDA / DDC / LCSH) حسب العلاقة المعلنة، لا من قائمة أزواج ثابتة.
   العلاقات المدعومة:
     definition : مصطلح ↔ تعريفه الموثّق
     example    : مصطلح ↔ مثال تطبيقي موثّق
     label      : مصطلح عربي ↔ المصطلح الإنجليزي المقابل
   لا يُستخدم التعريف كأنه تسمية، ولا يُقدَّم مثال على أنه تعريف.
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '1.0.0';
  const MODES = {
    definition: { leftLabel: 'المصطلح', rightLabel: 'التعريف', relation: 'term-definition' },
    example: { leftLabel: 'المصطلح', rightLabel: 'مثال تطبيقي', relation: 'term-example' },
    label: { leftLabel: 'المصطلح العربي', rightLabel: 'المصطلح الإنجليزي', relation: 'term-label' }
  };

  const session = {
    seed: null,
    used: new Set(),
    boards: 0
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

  function terms() {
    return Array.isArray(window.LIBRARY_TERMS) ? window.LIBRARY_TERMS : [];
  }

  function sourceRef(term) {
    const bank = window.LIBRARY_SOURCES || {};
    const key = /MARC/i.test(String(term.src || '')) ? 'marc' : /RDA/i.test(String(term.src || '')) ? 'rda' : 'odlis';
    const source = bank[key];
    return {
      sourceId: key,
      label: (source && source.label) || term.src || '',
      url: (source && source.url) || '',
      termId: term.id
    };
  }

  /* الجانب الأيمن حسب العلاقة؛ يُرفض أي مصطلح لا يملك الحقل المطلوب */
  function rightText(term, mode) {
    if (mode === 'definition') return term.def;
    if (mode === 'example') return term.ex;
    if (mode === 'label') return term.en;
    return '';
  }

  function buildCandidates(mode, level) {
    const seenRight = new Set();
    const seenLeft = new Set();
    return terms().filter(term => {
      if (!term || !term.id || !term.ar) return false;
      const right = String(rightText(term, mode) || '').trim();
      if (right.length < 8) return false;
      const leftKey = normalize(term.ar);
      const rightKey = normalize(right);
      if (!leftKey || !rightKey || leftKey === rightKey) return false;
      /* لا طرفان متطابقان أو متكرران: يمنع مطابقة ملتبسة */
      if (seenRight.has(rightKey) || seenLeft.has(leftKey)) return false;
      seenRight.add(rightKey);
      seenLeft.add(leftKey);
      if (!term.level) return true;
      return Number(term.level) === level;
    }).map(term => ({
      id: term.id,
      left: term.ar,
      right: String(rightText(term, mode)).trim(),
      field: term.field || '',
      level: Number(term.level) || level,
      evidence: sourceRef(term),
      relation: MODES[mode].relation,
      synthetic: false,
      contentStatus: 'demo-approved',
      rightsStatus: 'original',
      usagePolicy: 'public_runtime'
    }));
  }

  function modeForLevel(level) {
    if (level >= 3) return 'label';
    if (level === 2) return 'example';
    return 'definition';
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

  /* لوح واحد: أزواج فريدة + خلط أعمدة مستقل (الموضع ليس هو التحدي) */
  function buildBoard(options) {
    const opts = options || {};
    const level = Math.max(1, Math.min(3, Number(opts.level) || 1));
    const mode = opts.mode && MODES[opts.mode] ? opts.mode : modeForLevel(level);
    const size = Math.max(3, Math.min(6, Number(opts.size) || (level === 1 ? 4 : level === 2 ? 5 : 6)));
    const seed = opts.seed == null ? (session.seed || 1) : opts.seed;
    if (session.seed !== String(seed)) resetSession(seed);
    const boardSeed = String(seed) + '|' + mode + '|' + level + '|' + session.boards;
    const rng = rngFor(boardSeed);

    let pool = buildCandidates(mode, level);
    let adjusted = false;
    if (pool.length < size) {
      /* لا نكرر عناصر ولا ننزل إلى بنك قديم: نوسّع المستوى أو نقلّل الحجم */
      pool = buildCandidates(mode, level).concat(
        level > 1 ? buildCandidates(mode, level - 1) : [],
        level < 3 ? buildCandidates(mode, level + 1) : []
      ).filter((item, index, arr) => arr.findIndex(x => x.id === item.id) === index);
      adjusted = true;
    }
    if (pool.length < 3) {
      return {
        insufficient: true,
        seed: boardSeed,
        mode,
        level,
        reason: 'لا توجد أزواج موثّقة كافية لهذا النمط من المطابقة.',
        available: pool.length,
        required: 3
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
      relation: MODES[mode].relation,
      relationLabel: MODES[mode].leftLabel + ' ↔ ' + MODES[mode].rightLabel,
      level,
      requestedSize: size,
      adjustedForSupply: adjusted,
      leftLabel: MODES[mode].leftLabel,
      rightLabel: MODES[mode].rightLabel,
      left,
      right,
      pairs: chosen,
      explanation: 'العلاقة المطلوبة في هذا اللوح: ' + (MODES[mode].relation === 'term-definition'
        ? 'مصطلح ← تعريفه الموثّق. الاسم وحده ليس تعريفًا، والتعريف الطويل ليس تسمية.'
        : MODES[mode].relation === 'term-example'
          ? 'مصطلح ← مثال تطبيقي موثّق، وليس تعريفًا معجميًا.'
          : 'مصطلح عربي ← مقابله الإنجليزي المعتمد في البنك الموثّق.'),
      sourceSummary: chosen.map(item => item.evidence.label).filter((v, i, a) => a.indexOf(v) === i)
    };
  }

  function available() {
    const out = {};
    Object.keys(MODES).forEach(mode => {
      out[mode] = terms().filter(t => String(rightText(t, mode) || '').trim().length >= 8).length;
    });
    return out;
  }

  window.MPMatch = {
    VERSION,
    MODES,
    buildBoard,
    available,
    resetSession,
    normalize,
    session: () => ({ seed: session.seed, boards: session.boards, used: session.used.size })
  };
})();
