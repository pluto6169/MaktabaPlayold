'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { normalizeArabic, textHash, charTrigrams, jaccard } = require('./duplicate-check/dedup');

const ROOT = path.resolve(__dirname, '..', '..');
const TEMPLATE_FILE = path.join(__dirname, 'templates', 'question-templates.json');
const BANK_DIR = path.join(ROOT, 'data', 'question-bank');
const SOURCES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sources.json'), 'utf8')).sources;

function collectExisting() {
  if (!fs.existsSync(BANK_DIR)) return { hashes: new Set(), gramsList: [] };
  const files = fs.readdirSync(BANK_DIR).filter(f => f.endsWith('.json'));
  const hashes = new Set();
  const gramsList = [];
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(BANK_DIR, f), 'utf8'));
    (data.items || []).forEach(it => {
      const n = normalizeArabic(it.stem || '');
      hashes.add(textHash(n));
      gramsList.push({ id: it.id, grams: charTrigrams(n) });
    });
  }
  return { hashes, gramsList };
}

function generateDrafts() {
  const tpl = JSON.parse(fs.readFileSync(TEMPLATE_FILE, 'utf8'));
  const existing = collectExisting();
  const drafts = [];

  for (const fact of (tpl.facts || [])) {
    const norm = normalizeArabic(fact.promptStem);
    const h = textHash(norm);
    const grams = charTrigrams(norm);
    const dup = existing.hashes.has(h) || existing.gramsList.some(e => jaccard(e.grams, grams) >= 0.8);
    if (dup) continue;

    const src = SOURCES[fact.sourceId] || {};
    const options = [fact.correctAnswer].concat((fact.misconceptions || []).map(m => m.option));
    const rationale = {};
    (fact.misconceptions || []).forEach(m => { rationale[m.option] = m.rationale; });

    drafts.push({
      id: `draft-${fact.factId}`,
      version: 1,
      status: 'draft',
      language: 'ar',
      game: fact.game,
      domain: fact.domain,
      conceptId: fact.conceptId,
      learningObjective: `تطبيق القاعدة المرتبطة بالمفهوم ${fact.conceptId}`,
      bloomLevel: fact.bloomLevel,
      difficulty: fact.difficulty,
      type: 'mcq',
      stem: fact.promptStem,
      options,
      correctAnswer: fact.correctAnswer,
      distractorRationale: rationale,
      explanation: fact.statement,
      source: {
        sourceId: fact.sourceId,
        title: src.title || fact.sourceId,
        url: src.url || '',
        section: 'Generated template fact',
        accessedAt: '2026-11-28'
      },
      rights: 'Paraphrased educational item; human editorial review required before approval',
      reviewer: 'PENDING_HUMAN_REVIEW',
      reviewedAt: 'PENDING',
      duplicateKey: fact.factId,
      relatedItems: [fact.conceptId]
    });
  }

  console.log(`Generated ${drafts.length} draft candidate(s) (never auto-published; status="draft").`);
  if (!process.argv.includes('--dry-run') && drafts.length) {
    const outPath = path.join(__dirname, 'drafts.output.json');
    fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), items: drafts }, null, 2), 'utf8');
    console.log('Wrote drafts to:', path.relative(ROOT, outPath));
  }
}

generateDrafts();
