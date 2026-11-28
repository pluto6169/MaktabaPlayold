'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const BANK_DIR = path.join(ROOT, 'data', 'question-bank');

/* تطبيع نصي مخصص للمقارنة فقط — يحفظ النص الأصلي المنشور دون تعديل */
function normalizeArabic(text) {
  return String(text || '')
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function textHash(normalized) {
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 16);
}

function charTrigrams(text) {
  const clean = text.replace(/\s+/g, ' ');
  const grams = new Set();
  if (clean.length < 3) { grams.add(clean); return grams; }
  for (let i = 0; i <= clean.length - 3; i++) {
    grams.add(clean.slice(i, i + 3));
  }
  return grams;
}

function jaccard(setA, setB) {
  if (!setA.size && !setB.size) return 1;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  const union = setA.size + setB.size - inter;
  return union ? inter / union : 0;
}

function checkDuplicates() {
  const files = fs.readdirSync(BANK_DIR).filter(f => f.endsWith('.json')).sort();
  const entries = [];
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(path.join(BANK_DIR, file), 'utf8'));
    const items = Array.isArray(data.items) ? data.items : [];
    items.forEach(item => {
      if (item.status === 'retired') return;
      const norm = normalizeArabic(item.stem || '');
      entries.push({
        file,
        id: item.id,
        game: item.game,
        stem: item.stem,
        norm,
        hash: textHash(norm),
        grams: charTrigrams(norm)
      });
    });
  }

  const exactDupes = [];
  const nearDupes = [];
  const byHash = new Map();

  for (const entry of entries) {
    const key = entry.game + '|' + entry.hash;
    if (byHash.has(key)) {
      exactDupes.push({ a: byHash.get(key), b: entry });
    } else {
      byHash.set(key, entry);
    }
  }

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (entries[i].game !== entries[j].game) continue;
      if (entries[i].hash === entries[j].hash) continue;
      const sim = jaccard(entries[i].grams, entries[j].grams);
      if (sim >= 0.78) {
        nearDupes.push({ a: entries[i], b: entries[j], similarity: Number(sim.toFixed(2)) });
      }
    }
  }

  console.log(`Checked ${entries.length} active question(s): ${exactDupes.length} exact duplicate(s), ${nearDupes.length} near-duplicate pair(s >= 0.78).`);
  exactDupes.forEach(d => console.error(`EXACT DUPLICATE: [${d.a.id}] & [${d.b.id}] in ${d.a.file}`));
  nearDupes.forEach(d => console.warn(`NEAR (${d.similarity}): [${d.a.id}] "${d.a.stem}" <-> [${d.b.id}] "${d.b.stem}"`));

  if (exactDupes.length) process.exitCode = 1;
}

if (require.main === module) {
  checkDuplicates();
}

module.exports = { normalizeArabic, textHash, charTrigrams, jaccard };
