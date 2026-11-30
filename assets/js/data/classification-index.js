/* ============================================================
   MaktabaPlay — Classification Index
   فهرسة في الذاكرة + مقارنة أرقام ديوي + علاقات أب/ابن
   لا تُستنتج علاقة بلا دليل: كل علاقة تحمل طريقة وثقة.
   ============================================================ */
(function () {
  'use strict';

  const cache = new WeakMap();

  function parseCode(code) {
    const raw = String(code == null ? '' : code).trim();
    const m = raw.match(/^(\d+)(?:\.(\d+))?([A-Za-z\u0600-\u06FF].*)?$/);
    if (!m) return { raw, standard: false, main: null, dec: '', suffix: raw };
    return {
      raw,
      standard: !m[3],
      main: Number(m[1]),
      dec: m[2] || '',
      suffix: m[3] || ''
    };
  }

  /* أرقام الكود وحدها (بدون نقاط أو لواحق) لمقارنة التداخل */
  function digitsOf(code) {
    const lead = String(code == null ? '' : code).match(/^[\d.]+/);
    return lead ? lead[0].replace(/\./g, '') : '';
  }

  /* ترتيب ديوي كنص: المقارنة عددية للجزء الرئيسي ثم عشرية للأجزاء */
  function compareDdc(a, b) {
    const x = parseCode(a), y = parseCode(b);
    if (x.main !== y.main) {
      if (x.main === null) return 1;
      if (y.main === null) return -1;
      return x.main - y.main;
    }
    const len = Math.max(x.dec.length, y.dec.length);
    const dx = x.dec.padEnd(len, '0');
    const dy = y.dec.padEnd(len, '0');
    if (dx !== dy) return dx < dy ? -1 : 1;
    if (x.suffix !== y.suffix) return x.suffix < y.suffix ? -1 : 1;
    return 0;
  }

  function build(records) {
    if (cache.has(records)) return cache.get(records);

    const byCode = new Map();
    const byId = new Map();
    records.forEach(r => {
      if (r && r.id) byId.set(String(r.id), r);
      if (r && r.classification) {
        const key = String(r.classification);
        if (!byCode.has(key)) byCode.set(key, []);
        byCode.get(key).push(r);
      }
    });

    const codes = Array.from(byCode.keys()).sort(compareDdc);

    const byDigits = new Map();
    codes.forEach(code => {
      const digits = digitsOf(code);
      if (!digits) return;
      if (!byDigits.has(digits)) byDigits.set(digits, []);
      byDigits.get(digits).push(code);
    });

    /* الأب = أطول كود موجود يتداخل مع أرقام هذا الكود. لا اجتزاء اعتباطي. */
    function parentOf(code) {
      const raw = String(code);
      const digits = digitsOf(raw);
      for (let len = digits.length - 1; len >= 1; len--) {
        const matches = (byDigits.get(digits.slice(0, len)) || []).filter(c => c !== raw);
        if (matches.length) {
          const pick = matches.find(c => parseCode(c).standard) || matches[0];
          return { code: pick, relationType: 'broader-term', inferenceMethod: 'digit-prefix', confidence: 0.75 };
        }
      }
      return { code: null, relationType: 'broader-term', inferenceMethod: 'none', confidence: 0, status: 'unresolved-parent' };
    }

    /* الموضوع المرتبط بكود: يُعاد فقط إن كانت كل سجلات الكود تتفق على موضوع واحد.
       الكود الذي يحمل عناوين متباينة = ambiguous-mapping ولا يصلح لسؤال بجواب واحد. */
    function topicOf(code) {
      const recs = byCode.get(String(code)) || [];
      const topics = Array.from(new Set(recs.map(r => String(r.topic == null ? '' : r.topic).trim()).filter(Boolean)));
      return topics.length === 1 ? topics[0] : null;
    }

    const ambiguousCodes = codes.filter(c => {
      const recs = byCode.get(c) || [];
      const topics = new Set(recs.map(r => String(r.topic == null ? '' : r.topic).trim()).filter(Boolean));
      return topics.size > 1;
    });

    function childrenOf(code) {
      const base = digitsOf(code);
      if (!base) return [];
      return codes.filter(c => {
        if (c === String(code)) return false;
        const digits = digitsOf(c);
        return digits.length > base.length && digits.indexOf(base) === 0;
      }).map(c => ({ code: c, records: byCode.get(c) }));
    }

    const index = {
      records,
      byId,
      byCode,
      codes,
      compareDdc,
      parseCode,
      digitsOf,
      parentOf,
      childrenOf,
      topicOf,
      isAmbiguous: code => ambiguousCodes.indexOf(String(code)) > -1,
      ambiguousCodes,
      stats: {
        records: records.length,
        codes: codes.length,
        ambiguousMappings: ambiguousCodes.length,
        unresolvedParents: codes.filter(c => !parentOf(c).code).length
      }
    };
    cache.set(records, index);
    return index;
  }

  window.MPClassIndex = { build, compareDdc, parseCode, digitsOf };
})();
