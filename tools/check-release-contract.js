/* ============================================================
   MaktabaPlay — فحص عقد الإصدار (Release contract)
   يحرس التطابق بين كتالوج الألعاب وWorker، وسلامة الروابط،
   ووجود صفحات السياسات، وعدم وجود أسرار أو ملفات تشغيل محلية.

   التشغيل: node tools/check-release-contract.js
   ============================================================ */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
let checks = 0;
let failures = 0;

function ok(condition, label, detail) {
  checks += 1;
  if (condition) {
    console.log('  ✓ ' + label);
    return true;
  }
  failures += 1;
  console.error('  ✗ ' + label + (detail ? ' — ' + detail : ''));
  return false;
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

function fileExists(url) {
  if (fs.existsSync(path.join(ROOT, url))) {
    const stat = fs.statSync(path.join(ROOT, url));
    return stat.isFile();
  }
  return false;
}

function dirHasIndex(url) {
  return fs.existsSync(path.join(ROOT, url.replace(/\/$/, ''), 'index.html'));
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

async function main() {
  const catalog = require('../data/games.js');
  const events = await import(pathToFileURL(path.join(ROOT, 'worker/src/events.js')).href);

  console.log('\n1) كتالوج الألعاب × Worker');
  const ids = catalog.games.map(g => g.id);
  const unique = new Set(ids);
  ok(ids.length === 9, 'الكتالوج يعرّف تسع ألعاب أساسية', 'العدد: ' + ids.length);
  ok(unique.size === ids.length, 'لا معرّفات مكررة في الكتالوج');
  ok(
    ids.length === events.CANONICAL_GAMES.length && ids.every(id => events.CANONICAL_GAMES.includes(id)),
    'معرّفات الكتالوج مطابقة لقائمة Worker الأساسية',
    'الكتالوج: ' + ids.join(',')
  );
  ok(
    events.GAME_IDS.every(id => id === 'match' || ids.includes(id)),
    'Worker لا يقبل لعبة خارج الكتالوج (باستثناء match)',
    events.GAME_IDS.join(',')
  );

  console.log('\n2) الروابط والمجالات والمهارات');
  const badUrls = [];
  catalog.games.forEach(game => {
    const isDir = game.url.endsWith('/');
    if (isDir ? !dirHasIndex(game.url) : !fileExists(game.url)) badUrls.push(game.id + ' → ' + game.url);
  });
  ok(badUrls.length === 0, 'لكل لعبة صفحة موجودة فعلًا', badUrls.join(' | '));

  const dupUrls = catalog.games.map(g => g.url).filter((url, i, all) => all.indexOf(url) !== i);
  ok(dupUrls.length === 0, 'لا لعبتان تشتركان في الرابط نفسه', dupUrls.join(','));

  const badDomains = catalog.games.filter(g => !catalog.domains[g.domain]).map(g => g.id);
  ok(badDomains.length === 0, 'كل لعبة مرتبطة بمجال معرّف', badDomains.join(','));

  const badSkills = catalog.games.filter(g => !catalog.skills[g.skill]).map(g => g.id);
  ok(badSkills.length === 0, 'كل لعبة مرتبطة بمهارة معرّفة', badSkills.join(','));

  const mismatched = catalog.games.filter(g => catalog.skills[g.skill] && catalog.skills[g.skill].domain !== g.domain);
  ok(mismatched.length === 0, 'مجال اللعبة يطابق مجال مهارتها', mismatched.map(g => g.id).join(','));

  const tree = catalog.byId.tree;
  ok(!!tree, 'لعبة الشجرة موجودة في الكتالوج');
  ok(tree.domain === 'classification' && tree.skill === 'classification',
    'الشجرة تجربة تصنيف هرمي لا تكشيف', tree.domain + '/' + tree.skill);
  ok(tree.kind === 'hierarchy' && /شجر/.test(tree.title), 'عنوان الشجرة ونوعها هرميان', tree.title);

  console.log('\n3) نوع النتيجة');
  const typeMismatch = catalog.games.filter(g => (events.GAME_RESULT_TYPES[g.id] || 'accuracy') !== g.resultType);
  ok(typeMismatch.length === 0, 'نوع النتيجة موحّد بين الكتالوج والWorker', typeMismatch.map(g => g.id).join(','));
  ok(events.GAME_RESULT_TYPES.tycoon === 'performance', 'Tycoon محاكاة أداء لا معدّل إجابات');

  console.log('\n4) الصفحات والسياسات');
  ['privacy.html', 'terms.html', '404.html', 'robots.txt', 'sitemap.xml'].forEach(rel => {
    ok(exists(rel), 'ملف أساسي موجود: ' + rel);
  });

  console.log('\n5) أهداف التعلم لكل مجال');
  const objectives = readJson('data/knowledge/objectives.json').records;
  ['indexing', 'sources', 'preservation'].forEach(domain => {
    const list = objectives.filter(o => o.domain === domain);
    ok(list.length >= 3, 'أهداف كافية لمجال ' + domain, 'العدد: ' + list.length);
    ok(list.every(o => o.skillIds && o.skillIds.length && o.bloomLevel && o.assessment),
      'أهداف ' + domain + ' مرتبطة بمهارة ومستوى Bloom وتقييم');
  });

  console.log('\n6) خريطة الموقع');
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)).map(m => m[1]);
  const prefix = 'https://pluto6169.github.io/MaktabaPlayold/';
  ok(locs.length >= 10, 'خريطة الموقع تحتوي الصفحات العامة', 'العدد: ' + locs.length);
  const missing = locs.filter(url => {
    if (url.indexOf(prefix) !== 0) return true;
    const rel = url.slice(prefix.length);
    return rel.endsWith('/') ? !dirHasIndex(rel) : !fileExists(rel);
  });
  ok(missing.length === 0, 'كل رابط في خريطة الموقع موجود', missing.join(' | '));
  ok(!locs.some(url => /my-learning|profile/.test(url)), 'لا تُدرج الصفحات الشخصية في الخريطة');
  ok(/Sitemap:\s*https:\/\/pluto6169\.github\.io\/MaktabaPlayold\/sitemap\.xml/.test(
    fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8')), 'robots.txt يشير إلى خريطة موجودة');

  console.log('\n7) الأسرار وملفات التشغيل');
  const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  ok(/node_modules\//.test(gitignore), '.gitignore يستبعد node_modules');
  ok(/\.wrangler\//.test(gitignore), '.gitignore يستبعد .wrangler');
  ok(/\.dev\.vars/.test(gitignore), '.gitignore يستبعد .dev.vars');

  let tracked = [];
  try {
    tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch (e) {
    tracked = [];
  }
  const forbidden = tracked.filter(f => /(^|\/)(node_modules|\.wrangler)\/|\.dev\.vars$|\.(db|sqlite|sqlite3)$|(^|\/)\.env$/.test(f));
  ok(forbidden.length === 0, 'لا ملفات تشغيل أو قواعد محلية متعقَّبة', forbidden.slice(0, 5).join(','));

  const SCAN_DIRS = ['worker/src', 'worker/admin', 'worker/migrations', 'assets/js', 'data'];
  const SECRET = /(api[_-]?key|client[_-]?secret|password|access[_-]?token|bootstrap[_-]?token)\s*[:=]\s*['"][A-Za-z0-9_\-]{24,}['"]/i;
  const leaks = [];
  function walk(dir) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return;
    fs.readdirSync(abs, { withFileTypes: true }).forEach(entry => {
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (/node_modules|\.wrangler/.test(entry.name)) return;
        walk(rel);
      } else if (/\.(js|cjs|json|sql|md)$/.test(entry.name)) {
        const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        if (SECRET.test(text)) leaks.push(rel);
      }
    });
  }
  SCAN_DIRS.forEach(walk);
  ok(leaks.length === 0, 'لا أسرار طويلة مضمّنة في مصادر الواجهة أو Worker', leaks.join(','));

  console.log('\n' + (failures ? 'فشل ' + failures + ' من ' + checks : 'نجح كل الفحوص (' + checks + ')'));
  if (failures) process.exitCode = 1;
}

main().catch(error => {
  console.error('خطأ غير متوقع في فحص العقد:', error);
  process.exitCode = 1;
});
