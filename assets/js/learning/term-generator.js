/* ============================================================
   MaktabaPlay — Term Generator (هانج مان المخطوط)
   يبني كلمات الجولة من بنك المصطلحات الموثّق (data/library-terms.js:
   ODLIS / MARC 21 / RDA / DDC / LCSH) وقت التشغيل.
   لا قائمة كلمات ثابتة، ولا تلميح مُختلق: التلميحات تأتي من
   التعريف والمثال والمصدر المسجّل للمصطلح، ومن لا تعريف له يُستبعد.
   ============================================================ */
(function () {
  'use strict';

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

  function sourceTerms() {
    return Array.isArray(window.LIBRARY_TERMS) ? window.LIBRARY_TERMS : [];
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

  /* تلميحات من تعريف ومثال ومصدر موثّقين فقط */
  function hintsFor(term) {
    const fieldLabel = fields()[term.field] || term.field || 'علم المكتبات والمعلومات';
    const out = [];
    if (term.def) out.push('التعريف: ' + firstSentence(term.def));
    if (term.ex) out.push('مثال تطبيقي: ' + firstSentence(term.ex));
    out.push('المجال: ' + fieldLabel + (term.src ? ' · المصدر: ' + term.src : ''));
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

  /* count مصطلحاً موزّعاً على المستويات، بلا تكرار */
  function buildRound(opts) {
    const options = opts || {};
    const count = Math.max(4, Math.min(80, Number(options.count) || 24));
    const rng = makeRng(options.seed || 1);
    const terms = sourceTerms();
    const pool = [];
    const seen = new Set();
    terms.forEach(term => {
      if (!term || !term.id || !term.def) return;   /* لا تعريف موثّق ⇒ لا جولة */
      const word = playableWord(term.ar);
      if (!isPlayable(word)) return;
      const key = normalize(word);
      if (seen.has(key)) return;
      seen.add(key);
      const hints = hintsFor(term);
      pool.push({
        word: word,
        category: fields()[term.field] || 'مصطلحات',
        difficulty: levelToDifficulty(term.level),
        hint: hints[0],
        hint2: hints[1] || '',
        hint3: hints[2] || '',
        conceptId: term.id,
        sourceId: term.src || '',
        level: Number(term.level) || 1
      });
    });

    /* ترتيب حتمي ثم خلط بالـseed — النتيجة قابلة لإعادة الإنتاج */
    pool.sort((a, b) => (a.conceptId < b.conceptId ? -1 : a.conceptId > b.conceptId ? 1 : 0));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }

    if (options.difficulty) {
      const want = options.difficulty === 3 ? 'hard' : options.difficulty === 1 ? 'easy' : 'medium';
      const filtered = pool.filter(q => q.difficulty === want);
      if (filtered.length >= 4) return filtered.slice(0, count);
    }
    return pool.slice(0, count);
  }

  window.MPTerms = {
    buildRound,
    normalize,
    sameWord,
    playableWord,
    isPlayable,
    hintsFor,
    available: () => sourceTerms().length
  };
})();
