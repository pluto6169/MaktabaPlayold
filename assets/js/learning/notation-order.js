/* ============================================================
   MaktabaPlay — Notation Ordering
   مقارنة أرقام التصنيف كنصوص بلا parseFloat:
   تحافظ على الأصفار البادئة، والأجزاء العشرية، واللواحق المحلية.
   لا تخلط مخططات مختلفة في ترتيب واحد.
   ============================================================ */
(function () {
  'use strict';

  function clean(code) {
    return String(code == null ? '' : code).trim();
  }

  function digits(code) {
    return clean(code).replace(/[^0-9.]/g, '');
  }

  /* {integer, fraction, suffix, standard} — standard: رقمي عشري فقط */
  function parse(code) {
    const raw = clean(code);
    const match = raw.match(/^(\d+)(?:\.(\d+))?\s*([A-Za-z\u0600-\u06FF].*)?$/);
    if (!match) {
      return { integer: '', fraction: '', suffix: raw, standard: false, raw };
    }
    return {
      integer: match[1],
      fraction: match[2] || '',
      suffix: (match[3] || '').trim(),
      standard: !match[3],
      raw
    };
  }

  /* قيمة عشرية للعرض/التصنيف العام فقط — ليست أداة الترتيب الوحيدة */
  function value(code) {
    const d = digits(code);
    if (!d) return Number.NaN;
    const n = parseFloat(d);
    return Number.isFinite(n) ? n : Number.NaN;
  }

  /* الفئة الرئيسية (000، 100، …) من أول ثلاثة أرقام */
  function mainClass(code) {
    const parsed = parse(code);
    if (!parsed.integer) return null;
    return Number(parsed.integer.slice(0, 3).padEnd(3, '0').slice(0, 3)) === 0
      ? 0
      : Number(parsed.integer.slice(0, 3));
  }

  /* ترتيب ديوي: العدد الصحيح رقميًا، ثم الكسر مقارنة عشرية (بلا parseFloat)، ثم اللاحقة */
  function compare(a, b) {
    const pa = parse(a);
    const pb = parse(b);
    if (!pa.standard || !pb.standard) {
      return pa.raw.localeCompare(pb.raw, 'ar');
    }
    const ia = Number(pa.integer);
    const ib = Number(pb.integer);
    if (ia !== ib) return ia - ib;
    /* كسر بأطوال مختلفة: 4 = 40 = 400، والمقارنة نصية بعد المحاذاة */
    const len = Math.max(pa.fraction.length, pb.fraction.length);
    const fa = pa.fraction.padEnd(len, '0');
    const fb = pb.fraction.padEnd(len, '0');
    if (fa !== fb) return fa < fb ? -1 : 1;
    return pa.suffix.localeCompare(pb.suffix, 'ar');
  }

  function sort(list) {
    return (list || []).slice().sort(compare);
  }

  /* هل يمكن خلط هذه الأرقام في ترتيب واحد؟ */
  function sameScheme(list) {
    const kinds = new Set((list || []).map(code => (parse(code).standard ? 'standard' : 'local')));
    return kinds.size <= 1;
  }

  const api = { parse, value, mainClass, compare, sort, sameScheme, clean };
  if (typeof window !== 'undefined') window.MPNotation = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
