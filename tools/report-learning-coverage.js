#!/usr/bin/env node
/* ============================================================
   MaktabaPlay — تقرير تغطية المحتوى والتعلّم (تطويري)
   يقرأ سجلات knowledge العامة ويلخّص: الأنواع، المجالات، حالات
   المراجعة/الحقوق، الفجوات (تعريف/وقائع/أمثلة/أهداف)، المهارات
   غير المستهدفة، والألعاب بلا أهداف. لا يطبع نصوص المصادر الخاصة
   ولا يقرأ محتوى data/private-classification — عدد ملفات فقط.
   التشغيل: node tools/report-learning-coverage.js [--json]
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const jsonMode = process.argv.indexOf('--json') > -1;
const DOMAINS = ['cataloging', 'classification', 'indexing', 'reference', 'management', 'sources', 'preservation'];
const GAMES = {
  hangman: 'manuscripts', ladder: 'classification', detective: 'cataloging',
  sorter: 'classification', tree: 'indexing', minigames: 'foundations',
  tycoon: 'management', race: 'classification', traffic: 'reference'
};
const ELIGIBLE_STATUS = ['approved', 'demo-approved'];

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function records(name) {
  const file = path.join(root, 'data/knowledge', name + '.json');
  if (!fs.existsSync(file)) return [];
  return readJson('data/knowledge/' + name + '.json').records || [];
}

function bump(map, key) {
  map[key] = (map[key] || 0) + 1;
}

function main() {
  const definitions = records('definitions');
  const facts = records('facts');
  const examples = records('examples');
  const objectives = records('objectives');
  const skills = records('skills');
  const all = [].concat(definitions, facts, examples, objectives, skills);
  const conceptsFile = readJson('data/concepts.json');
  const concepts = conceptsFile.concepts || [];

  const byType = {};
  const byDomain = {};
  const byStatus = {};
  const byRights = {};
  const eligibleByType = {};
  all.forEach(rec => {
    bump(byType, rec.recordType || 'unknown');
    bump(byDomain, rec.domain || 'unassigned');
    bump(byStatus, rec.contentStatus || 'unknown');
    bump(byRights, rec.rightsStatus || 'unknown');
    if (ELIGIBLE_STATUS.indexOf(rec.contentStatus) > -1) bump(eligibleByType, rec.recordType || 'unknown');
  });

  const recordConceptIds = new Set();
  all.forEach(rec => (rec.conceptIds || []).forEach(id => recordConceptIds.add(String(id))));
  const conceptsMissing = {
    anyRecord: concepts.filter(c => !recordConceptIds.has(String(c.id))).map(c => c.id),
    definition: concepts.filter(c => !definitions.some(d => (d.conceptIds || []).map(String).indexOf(String(c.id)) > -1)).map(c => c.id),
    facts: concepts.filter(c => !facts.some(d => (d.conceptIds || []).map(String).indexOf(String(c.id)) > -1)).map(c => c.id),
    examples: concepts.filter(c => !examples.some(d => (d.conceptIds || []).map(String).indexOf(String(c.id)) > -1)).map(c => c.id)
  };

  const skillIds = new Set(skills.map(s => s.progressSkillId || String(s.id).replace(/^skill-/, '')));
  const targeted = {};
  all.forEach(rec => (rec.skillIds || []).forEach(id => { targeted[id] = true; }));
  const skillsWithoutRecords = Array.from(skillIds).filter(id => !targeted['skill-' + id] && !targeted[id]);
  const skillsWithoutGame = Array.from(skillIds).filter(id => Object.keys(GAMES).every(game => GAMES[game] !== id));

  const gameObjectives = {};
  Object.keys(GAMES).forEach(id => { gameObjectives[id] = 0; });
  objectives.forEach(obj => (obj.gameIds || []).forEach(id => { if (gameObjectives[id] != null) gameObjectives[id] += 1; }));
  const gamesWithoutObjectives = Object.keys(gameObjectives).filter(id => gameObjectives[id] === 0);
  const gamesByDomain = {};
  Object.keys(GAMES).forEach(id => {
    const d = GAMES[id];
    gamesByDomain[d] = (gamesByDomain[d] || []).concat([id]);
  });

  const reviewQueue = all.filter(rec => ELIGIBLE_STATUS.indexOf(rec.contentStatus) < 0).length;
  const privateDir = path.join(root, 'data/private-classification');
  const privateFiles = fs.existsSync(privateDir) ? fs.readdirSync(privateDir).length : 0;

  const report = {
    generatedAt: new Date().toISOString(),
    scope: 'public fixtures only; private classification counted by file, never read',
    totals: { concepts: concepts.length, records: all.length, byType, eligibleByType, byDomain, byStatus, byRights },
    domains: DOMAINS.map(domain => ({
      domain,
      concepts: concepts.filter(c => c.field === domain).length,
      records: all.filter(rec => rec.domain === domain).length,
      skills: Array.from(skillIds).filter(id => id === domain).length,
      games: gamesByDomain[domain] || []
    })),
    gaps: {
      conceptsMissingAnyRecord: conceptsMissing.anyRecord,
      conceptsMissingDefinition: conceptsMissing.definition,
      conceptsMissingFacts: conceptsMissing.facts,
      conceptsMissingExamples: conceptsMissing.examples,
      skillsWithoutRecords,
      skillsWithoutGame,
      gamesWithoutObjectives,
      recordsNeedingReview: reviewQueue
    },
    games: Object.keys(GAMES).map(id => ({
      game: id,
      domain: GAMES[id],
      objectives: gameObjectives[id]
    })),
    private: { present: privateFiles > 0, files: privateFiles }
  };

  if (jsonMode) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return;
  }

  console.log('MaktabaPlay — تقرير تغطية المحتوى والتعلّم (تطويري)\n');
  console.log('النطاق: fixtures عامة فقط؛ الخاصة تُعدّ ولا تُقرأ.\n');
  console.log('المفاهيم: ' + report.totals.concepts + ' · السجلات: ' + report.totals.records);
  console.log('الأنواع: ' + JSON.stringify(byType));
  console.log('المؤهلة: ' + JSON.stringify(eligibleByType));
  console.log('حالات المراجعة: ' + JSON.stringify(byStatus));
  console.log('\nالمجالات:');
  report.domains.forEach(d => console.log('  ' + d.domain + ': ' + d.concepts + ' مفهومًا، ' + d.records + ' سجلًا، ألعاب: ' + (d.games.join('، ') || '—')));
  console.log('\nالفجوات:');
  console.log('  بلا أي سجل: ' + report.gaps.conceptsMissingAnyRecord.length + ' — ' + report.gaps.conceptsMissingAnyRecord.slice(0, 12).join('، '));
  console.log('  بلا تعريف: ' + report.gaps.conceptsMissingDefinition.length + ' — ' + report.gaps.conceptsMissingDefinition.slice(0, 12).join('، '));
  console.log('  مهارات بلا سجلات: ' + (report.gaps.skillsWithoutRecords.join('، ') || 'لا شيء'));
  console.log('  مهارات بلا لعبة: ' + (report.gaps.skillsWithoutGame.join('، ') || 'لا شيء'));
  console.log('  ألعاب بلا أهداف: ' + (report.gaps.gamesWithoutObjectives.join('، ') || 'لا شيء'));
  console.log('  سجلات تحتاج مراجعة: ' + report.gaps.recordsNeedingReview);
  console.log('\nالخصوصية: fixtures خاصة موجودة=' + report.private.present + ' (ملفات: ' + report.private.files + ')');
  console.log('\nملاحظة: لا تتوفر هنا معدلات فشل المولّد وقت التشغيل؛ تُقاس من سجلات المولّد ولا تُختلق.');
  console.log('استخدم --json للإخراج المنظّم.');
}

main();
