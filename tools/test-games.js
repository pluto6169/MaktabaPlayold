#!/usr/bin/env node
/* ============================================================
   اختبار كتالوج الألعاب الموحّد (data/games.js)
   يتحقق من: تعريف كل لعبة مرة واحدة، صلاحية المجال والمهارة،
   تطابق البيانات مع data/concepts.json وdata/knowledge/skills.json
   وdata/fields.js، وتوصيف «الفهرس الشجري» كتصنيف لا تكشيف.
   التشغيل: node tools/test-games.js
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const catalog = require(path.join(ROOT, 'data/games.js'));
const concepts = require(path.join(ROOT, 'data/concepts.json'));
const skillsJson = require(path.join(ROOT, 'data/knowledge/skills.json'));

let pass = 0;
const failures = [];

function check(name, condition, detail) {
  if (condition) { pass++; return; }
  failures.push(detail ? name + ' — ' + detail : name);
}

/* مجالات المشروع المعرّفة في data/concepts.json */
const conceptDomains = Object.keys(concepts.fields || {});
/* مهارات المشروع المعرّفة في skills.json مع مجالاتها */
const skillRecords = {};
(skillsJson.records || []).forEach(r => { skillRecords[r.id] = r; });

/* ── 1) تعريف واحد لكل لعبة ── */
const ids = catalog.games.map(g => g.id);
check('عدد الألعاب تسعة', ids.length === 9, 'وجد ' + ids.length);
check('لا معرّفات مكرّرة', new Set(ids).size === ids.length, ids.join(','));
check('لا عناوين أو روابط مكرّرة',
  new Set(catalog.games.map(g => g.title)).size === ids.length &&
  new Set(catalog.games.map(g => g.url)).size === ids.length);
check('كل لعبة لها عنوان وأيقونة ورابط',
  catalog.games.every(g => g.title && g.icon && g.url));
check('كل رابط لعبة موجود على القرص',
  catalog.games.every(g => fs.existsSync(path.join(ROOT, g.url))),
  catalog.games.filter(g => !fs.existsSync(path.join(ROOT, g.url))).map(g => g.url).join(','));

/* ── 2) صلاحية المجال ── */
check('كل لعبة لها مجال معرّف في الكتالوج',
  catalog.games.every(g => !!catalog.domains[g.domain]),
  catalog.games.filter(g => !catalog.domains[g.domain]).map(g => g.id).join(','));
check('كل مجال لعبة معرّف في data/concepts.json أو مجال عام موثّق',
  catalog.games.every(g => conceptDomains.indexOf(g.domain) > -1 || catalog.domains[g.domain].general === true),
  catalog.games.filter(g => conceptDomains.indexOf(g.domain) < 0 && !catalog.domains[g.domain].general).map(g => g.id).join(','));

/* ── 3) صلاحية المهارة وربطها بالمحتوى ── */
check('كل لعبة لها مهارة معرّفة في الكتالوج',
  catalog.games.every(g => !!catalog.skills[g.skill]));
check('كل مهارة لها معرّف موجود في skills.json',
  Object.keys(catalog.skills).every(k => !!skillRecords[catalog.skills[k].id]),
  Object.keys(catalog.skills).filter(k => !skillRecords[catalog.skills[k].id]).join(','));
check('مجال المهارة يطابق مجال اللعبة في skills.json',
  catalog.games.every(g => {
    const rec = skillRecords[catalog.skills[g.skill].id];
    return rec && rec.domain === g.domain;
  }),
  catalog.games.filter(g => {
    const rec = skillRecords[catalog.skills[g.skill].id];
    return !rec || rec.domain !== g.domain;
  }).map(g => g.id).join(','));

/* ── 4) أنواع النتائج ── */
check('نوع نتيجة كل لعبة صالح',
  catalog.games.every(g => ['accuracy', 'performance', 'completion'].indexOf(g.resultType) > -1));
check('مهندس المكتبة نتيجة أداء لا أسئلة',
  catalog.byId.tycoon && catalog.byId.tycoon.resultType === 'performance');

/* ── 5) الفهرس الشجري: تصنيف وليس تكشيفًا ── */
const tree = catalog.byId.tree;
check('الفهرس الشجري معرّف', !!tree);
check('الفهرس الشجري تحت مجال التصنيف',
  tree && tree.domain === 'classification', tree && tree.domain);
check('الفهرس الشجري مرتبط بمهارة التصنيف',
  tree && catalog.skills[tree.skill].id === 'skill-classification', tree && tree.skill);
check('لا لعبة مرتبطة بمهارة التكشيف بغير حقها',
  !(tree && (tree.domain === 'indexing' || tree.skill === 'indexing')));

/* ── 6) تطابق data/fields.js مع الكتالوج ── */
const fieldsSandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'data/fields.js'), 'utf8'), fieldsSandbox);
const fields = (fieldsSandbox.window.MP_LIS_FIELDS || {}).fields || [];
const fieldById = {};
fields.forEach(f => { fieldById[f.id] = f; });
const referenced = new Set();
fields.forEach(f => (f.games || []).forEach(g => referenced.add(g.id)));
check('كل لعبة مذكورة في fields.js معرّفة في الكتالوج',
  Array.from(referenced).every(id => !!catalog.byId[id]),
  Array.from(referenced).filter(id => !catalog.byId[id]).join(','));
check('كل الألعاب التسع مغطّاة في fields.js',
  ids.every(id => referenced.has(id)),
  ids.filter(id => !referenced.has(id)).join(','));
check('fields.js يضع الفهرس الشجري في التصنيف',
  !!(fieldById.classification && fieldById.classification.games.some(g => g.id === 'tree')));
check('fields.js لا يضع الفهرس الشجري في التكشيف',
  !(fieldById.indexing && fieldById.indexing.games.some(g => g.id === 'tree')));
check('مجال كل لعبة في fields.js يطابق الكتالوج (عدا التغطية المشتركة للمصطلحات)',
  fields.every(f => (f.games || []).every(g => {
    const game = catalog.byId[g.id];
    if (!game) return false;
    if (g.role === 'vocabulary') return true; /* مفردات مشتركة بين مجالات */
    return game.domain === f.id;
  })),
  fields.filter(f => (f.games || []).some(g => {
    const game = catalog.byId[g.id];
    return game && g.role !== 'vocabulary' && game.domain !== f.id;
  })).map(f => f.id).join(','));

/* ── 7) لا تعريف ثانٍ للعبة في الطبقات الأخرى ── */
const progressSrc = fs.readFileSync(path.join(ROOT, 'assets/js/game-progress.js'), 'utf8');
const learnerSrc = fs.readFileSync(path.join(ROOT, 'assets/js/learning/learner-state.js'), 'utf8');
check('game-progress يقرأ الكتالوج ولا يعرّف الألعاب يدويًا',
  progressSrc.includes('MPGameCatalog') &&
  !/hangman:\s*\{/.test(progressSrc) && !/tree:\s*\{/.test(progressSrc));
check('learner-state يربط المهارة من الكتالوج',
  learnerSrc.includes('MPGameCatalog') && !/tree:\s*'skill-/.test(learnerSrc));

/* ── 8) الصفحات تحمّل الكتالوج قبل game-progress ── */
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'))
  .concat(fs.readdirSync(path.join(ROOT, 'games')).map(d => 'games/' + d + '/index.html'))
  .filter(f => fs.existsSync(path.join(ROOT, f)));
const progressPages = pages.filter(f => /game-progress\.js/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
check('كل صفحة تستخدم game-progress تحمّل data/games.js قبله',
  progressPages.every(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const catAt = src.indexOf('data/games.js');
    const progressAt = src.indexOf('game-progress.js');
    return catAt > -1 && catAt < progressAt;
  }),
  progressPages.filter(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    return !(src.indexOf('data/games.js') > -1 && src.indexOf('data/games.js') < src.indexOf('game-progress.js'));
  }).join(','));

/* ── 9) تطابق قائمة الخادم مع الكتالوج ── */
(async () => {
  const events = await import(require('url').pathToFileURL(path.join(ROOT, 'worker/src/events.js')).href);
  const serverGames = events.CANONICAL_GAMES || [];
  check('قائمة الخادم تساوي الألعاب التسع في الكتالوج',
    serverGames.length === ids.length && serverGames.every(id => catalog.byId[id]),
    serverGames.join(','));
  check('كل لعبة في الكتالوج مقبولة في الخادم',
    ids.every(id => (events.GAME_IDS || []).indexOf(id) > -1),
    ids.filter(id => (events.GAME_IDS || []).indexOf(id) < 0).join(','));

  console.log('\nاختبار كتالوج الألعاب');
  if (failures.length) {
    failures.forEach(f => console.log('  ✗ ' + f));
    console.log('\nالنتيجة: ' + pass + ' ناجح · ' + failures.length + ' فاشل\n');
    process.exit(1);
  }
  console.log('  ✓ نجح كل الفحوص (' + pass + ')\n');
})();
