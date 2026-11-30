/* ============================================================
   Content Studio — Duplicate & conflict detection
   يعيد استخدام أدوات التطبيع/التشابه الحالية. يكشف فقط،
   ولا يدمج ولا يحذف أي سجل تلقائيًا.
   ============================================================ */
'use strict';

const { normalizeArabic, textHash, charTrigrams, jaccard } = require('../../question-studio/duplicate-check/dedup');

const NEAR_THRESHOLD = Number(process.env.MP_STUDIO_NEAR_THRESHOLD || 0.78);

function textOf(record) {
  return String((record && record.content && record.content.text) || '');
}

function duplicateSources(sources) {
  const pairs = [];
  const list = Object.keys(sources || {}).map(id => Object.assign({ id }, sources[id]));
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const sameUrl = a.url && b.url && String(a.url).trim() === String(b.url).trim();
      const sameTitle = normalizeArabic(a.title) && normalizeArabic(a.title) === normalizeArabic(b.title);
      if (sameUrl || sameTitle) {
        pairs.push({
          kind: sameUrl ? 'source-same-url' : 'source-same-title',
          a: a.id,
          b: b.id,
          reason: sameUrl ? 'عنوان URL متطابق' : 'عنوان مصدر متطابق بعد التطبيع'
        });
      }
    }
  }
  return pairs;
}

function termAliasConflicts(records) {
  const issues = [];
  const terms = records.filter(r => r.recordType === 'term');
  const seenAlias = new Map();
  terms.forEach(term => {
    const aliases = (term.content && term.content.aliases) || [];
    [].concat(aliases).forEach(alias => {
      const key = normalizeArabic(alias);
      if (!key) return;
      if (!seenAlias.has(key)) { seenAlias.set(key, []); }
      seenAlias.get(key).push(term.id);
    });
  });
  seenAlias.forEach((ids, alias) => {
    const unique = Array.from(new Set(ids));
    if (unique.length > 1) {
      issues.push({ kind: 'term-alias-duplicate', a: unique[0], b: unique[1], reason: 'مرادف مكرر: ' + alias });
    }
  });
  terms.forEach(term => {
    const label = normalizeArabic(textOf(term));
    if (!label) return;
    terms.forEach(other => {
      if (other.id === term.id) return;
      const otherAliases = ((other.content && other.content.aliases) || []).map(normalizeArabic);
      if (otherAliases.indexOf(label) > -1) {
        issues.push({ kind: 'term-label-is-alias', a: term.id, b: other.id, reason: 'تسمية مصطلح تساوي مرادف مصطلح آخر' });
      }
    });
  });
  return issues;
}

function detect(records, sources) {
  const list = (records || []).filter(Boolean);
  const pairs = [];
  const seen = new Set();

  const entries = list.map(r => {
    const norm = normalizeArabic(textOf(r));
    return {
      id: String(r.id),
      type: r.recordType,
      text: textOf(r),
      norm,
      hash: norm ? textHash(norm) : '',
      grams: norm.length >= 3 ? charTrigrams(norm) : new Set()
    };
  });

  function add(pair) {
    const key = [pair.kind, pair.a, pair.b].sort().join('|');
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push(pair);
  }

  /* معرّفات متشابهة شكليًا (مسافات/حالة أحرف) — لا تُدمج */
  const byLooseId = new Map();
  list.forEach(r => {
    const key = String(r.id).trim().toLowerCase().replace(/\s+/g, '-');
    if (!byLooseId.has(key)) byLooseId.set(key, []);
    byLooseId.get(key).push(String(r.id));
  });
  byLooseId.forEach(ids => {
    if (new Set(ids).size > 1) add({ kind: 'id-collision', a: ids[0], b: ids[1], reason: 'معرّفات متقاربة بعد التطبيع' });
  });

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i], b = entries[j];
      if (a.id === b.id) continue;
      if (a.type !== b.type) continue;
      if (!a.norm || !b.norm) continue;

      if (a.hash === b.hash) {
        add({ kind: 'exact-text', a: a.id, b: b.id, reason: 'نص متطابق بعد التطبيع' });
        continue;
      }
      const sim = jaccard(a.grams, b.grams);
      if (sim >= NEAR_THRESHOLD) {
        add({ kind: 'near-text', a: a.id, b: b.id, similarity: Number(sim.toFixed(3)), reason: 'تشابه نصي قريب' });
        continue;
      }
      const ra = list.find(r => String(r.id) === a.id);
      const rb = list.find(r => String(r.id) === b.id);
      const sharedConcepts = (ra.conceptIds || []).filter(c => (rb.conceptIds || []).indexOf(c) > -1);
      if (sharedConcepts.length && (a.type === 'fact' || a.type === 'rule')) {
        add({
          kind: 'same-concept-different-wording',
          a: a.id,
          b: b.id,
          similarity: Number(sim.toFixed(3)),
          concepts: sharedConcepts,
          reason: 'نفس المفهوم بصياغتين مختلفتين — راجع التعارض/التكرار'
        });
      }
    }
  }

  termAliasConflicts(list).forEach(add);
  duplicateSources(sources).forEach(add);

  pairs.sort((x, y) => (x.kind + x.a + x.b).localeCompare(y.kind + y.a + y.b));
  return pairs;
}

module.exports = { detect, duplicateSources, termAliasConflicts, normalizeArabic, textHash, charTrigrams, jaccard, NEAR_THRESHOLD };
