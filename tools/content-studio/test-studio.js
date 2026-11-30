#!/usr/bin/env node
/* ============================================================
   test-studio.js — اختبارات قبول المرحلة 2 (1–15)
   التشغيل: node tools/content-studio/test-studio.js
   يستخدم مساحة عمل مؤقتة، ولا يلمس data/knowledge أو data/studio الحقيقية.
   ============================================================ */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');

/* ── مساحة عمل مؤقتة ── */
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-studio-test-'));
const DIRS = {
  workspace: TMP,
  knowledge: path.join(TMP, 'knowledge'),
  fixtures: path.join(TMP, 'fixtures'),
  studio: path.join(TMP, 'studio'),
  sources: path.join(TMP, 'sources.json'),
  concepts: path.join(TMP, 'concepts.json'),
  out1: path.join(TMP, 'out-a'),
  out2: path.join(TMP, 'out-b')
};

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  fs.readdirSync(from).forEach(name => {
    const src = path.join(from, name);
    const dst = path.join(to, name);
    if (fs.statSync(src).isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  });
}

copyDir(path.join(ROOT, 'data/knowledge'), DIRS.knowledge);
copyDir(path.join(ROOT, 'data/fixtures'), DIRS.fixtures);
fs.copyFileSync(path.join(ROOT, 'data/sources.json'), DIRS.sources);
fs.copyFileSync(path.join(ROOT, 'data/concepts.json'), DIRS.concepts);

process.env.MP_STUDIO_DIR = DIRS.studio;
process.env.MP_KNOWLEDGE_DIR = DIRS.knowledge;
process.env.MP_FIXTURES_DIR = DIRS.fixtures;
process.env.MP_SOURCES_FILE = DIRS.sources;
process.env.MP_CONCEPTS_FILE = DIRS.concepts;
process.env.MP_STUDIO_NOW = '2026-11-30T09:00:00.000Z';

const studio = require('./lib/studio');
const recordsLib = require('./lib/records');
const reviewLib = require('./lib/apply-review');
const similarity = require('./lib/similarity');
const exporter = require('./lib/exporter');
const { context, blockersFor } = require('./lib/gates');

function run(script, args) {
  return execFileSync(process.execPath, [path.join(ROOT, 'tools/content-studio', script)].concat(args), {
    cwd: ROOT,
    encoding: 'utf8',
    env: Object.assign({}, process.env),
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log('✓ ' + name);
  } catch (err) {
    results.push({ name, ok: false, error: err });
    console.error('✗ ' + name + '\n    ' + String(err && err.message || err).split('\n').join('\n    '));
  }
}

/* ── تهيئة مساحة العمل من بيانات المرحلة 1 ── */
run('init.js', []);
const ws0 = studio.loadWorkspace();
if (!Object.keys(ws0.records).length) throw new Error('فشل init.js على المساحة المؤقتة');
const SOURCE_ID = Object.keys(ws0.sources)[0];

function evidence() {
  return [{ sourceId: SOURCE_ID, locator: { section: 'قسم اختباري 1.1' }, locatorKnown: true }];
}

function addRecord(type, id, input) {
  const ws = studio.loadWorkspace();
  const record = recordsLib.createRecord(type, Object.assign({ id }, input), 'author-test');
  ws.records[id] = record;
  studio.saveWorkspace(ws);
  return record;
}

function blockersOf(id) {
  const ws = studio.loadWorkspace();
  const ctx = context(ws, studio.loadConfig(), { decisionsOf: studio.latestDecisions, hashOf: studio.recordHash });
  return blockersFor(ws.records[id], ctx);
}

function codesOf(id) { return blockersOf(id).map(b => b.code); }

/* ═══ 1) كل نوع: إنشاء، تعديل، حفظ، إعادة تحميل ═══ */
test('1. كل نوع سجل يُنشأ ويُحفظ ويُعاد تحميله دون فقدان حقول', () => {
  const samples = {
    concept: { content: { text: 'مفهوم اختباري', aliases: ['test concept'] }, field: 'اختبار', level: 2 },
    term: { content: { text: 'مصطلح اختباري', aliases: ['alias-test'] }, level: 1 },
    definition: { content: { text: 'تعريف اختباري' }, definitionType: 'paraphrase', attributionText: '' },
    fact: { content: { text: 'حقيقة اختبارية' }, evidenceRefs: evidence() },
    rule: { content: { text: 'قاعدة اختبارية' }, scope: 'اختبار', conditions: ['شرط'], exceptions: [] },
    example: { content: { text: 'مثال اختباري' }, demonstrates: { type: 'rule', id: 'rule-t1' } },
    relation: { fromId: 'fact-t1', toId: 'fact-t2', relationType: 'related', relationStatus: 'unverified' },
    objective: { content: { text: 'هدف اختباري' }, bloomLevel: 'understand', assessment: 'اختبار قصير', gameIds: [] },
    skill: { content: { text: 'مهارة اختبارية' }, progressSkillId: '', gameIds: [] },
    scenario: { content: { text: 'سيناريو اختباري' }, rubric: 'معيار تقييم اختباري', steps: [], misconceptionTargets: [] }
  };
  const ids = [];
  Object.keys(samples).forEach(type => {
    assert.ok(recordsLib.TYPE_SPEC[type], 'نوع غير معروف: ' + type);
    const id = 't1-' + type;
    addRecord(type, id, samples[type]);
    ids.push(id);
  });

  /* نوع المصدر (يُحفظ في سجل المصادر لا في حزم المعرفة) */
  const sourceRecord = recordsLib.createRecord('source', {
    id: 't1-source',
    title: 'مصدر اختباري اصطناعي',
    author: 'مؤلف اختباري',
    type: 'manual',
    language: 'ar',
    access: 'open',
    rights: 'synthetic_public_domain',
    reviewStatus: 'unreviewed'
  }, 'author-test');
  const file = readJson(DIRS.sources);
  file.sources['t1-source'] = sourceRecord;
  fs.writeFileSync(DIRS.sources, JSON.stringify(file, null, 2) + '\n');
  assert.equal(studio.readSources()['t1-source'].title, 'مصدر اختباري اصطناعي');

  const reloaded = studio.loadWorkspace();
  ids.forEach(id => {
    assert.ok(reloaded.records[id], 'سجل مفقود بعد إعادة التحميل: ' + id);
    assert.equal(studio.canonical(reloaded.records[id]), studio.canonical(studio.loadWorkspace().records[id]));
    assert.equal(reloaded.records[id].version, 1);
    assert.equal(reloaded.records[id].recordType, id.replace('t1-', ''));
  });
  assert.equal(reloaded.records['t1-relation'].fromId, 'fact-t1');
  assert.deepEqual(reloaded.records['t1-term'].content.aliases, ['alias-test']);
});

/* ═══ 2) ثبات المعرّف ═══ */
test('2. المعرّف يبقى ثابتًا عبر التعديلات غير الهُوياتية', () => {
  const ws = studio.loadWorkspace();
  const before = ws.records['t1-fact'];
  const edited = recordsLib.versionAfterEdit(recordsLib.applyPatch(before, {
    content: { text: 'نص معدَّل', aliases: [] },
    id: 'hacked-id',
    recordType: 'term'
  }, 'author-test'));
  assert.equal(edited.id, 't1-fact');
  assert.equal(edited.recordType, 'fact');
  assert.equal(edited.version, 2);
  assert.equal(edited.content.text, 'نص معدَّل');
});

/* ═══ 3) أكواد DDC المكررة محفوظة ═══ */
test('3. أكواد التصنيف المكررة تُحفظ كسجلات منفصلة عند التصدير', () => {
  const core = readJson(path.join(DIRS.fixtures, 'core.json'));
  const codes = core.records.map(r => String(r.classification));
  const duplicates = codes.filter((code, index) => codes.indexOf(code) !== index);
  assert.ok(duplicates.length >= 1, 'لا تكرار في fixtures الاختبارية — لا يمكن إثبات الحفظ');

  run('build.js', ['--package', 'classification', '--output', DIRS.out1 + '-ddc', '--timestamp', '2026-01-01T00:00:00Z']);
  const outCore = readJson(path.join(DIRS.out1 + '-ddc', 'core.json'));
  const outCodes = outCore.records.map(r => String(r.classification));
  assert.deepEqual(outCodes.sort(), codes.slice().sort(), 'تغيّرت أكواد التصنيف عند النسخ');
  duplicates.forEach(code => {
    assert.equal(outCodes.filter(c => c === code).length, codes.filter(c => c === code).length);
  });
});

/* ═══ 4) كشف التكرار بلا دمج ═══ */
test('4. التشابه القريب يُكتشف ولا يُدمج تلقائيًا', () => {
  addRecord('fact', 't4-fact-a', { content: { text: 'التصنيف العشري Dewey يقسم المعرفة إلى عشرة أصناف رئيسية' }, evidenceRefs: evidence() });
  addRecord('fact', 't4-fact-b', { content: { text: 'التصنيف العشري Dewey يقسم المعرفة إلى عشرة أصناف رئيسيّة' }, evidenceRefs: evidence() });
  const ws = studio.loadWorkspace();
  const beforeCount = Object.keys(ws.records).length;
  const pairs = similarity.detect(Object.keys(ws.records).map(id => ws.records[id]), ws.sources);
  const hit = pairs.find(p => (p.a === 't4-fact-a' && p.b === 't4-fact-b') || (p.a === 't4-fact-b' && p.b === 't4-fact-a'));
  assert.ok(hit, 'لم يُكتشف الزوج شبه المكرر');
  assert.ok(['exact-text', 'near-text'].indexOf(hit.kind) > -1, 'نوع كشف غير متوقع: ' + hit.kind);
  assert.equal(Object.keys(studio.loadWorkspace().records).length, beforeCount, 'تغيّر عدد السجلات — دمج تلقائي؟');
});

/* ═══ 5) الدليل ضروري للاعتماد الأكاديمي ═══ */
test('5. غياب الدليل يمنع الاعتماد الأكاديمي', () => {
  addRecord('fact', 't5-fact', { content: { text: 'حقيقة بلا دليل' } });
  const ws = studio.loadWorkspace();
  const result = reviewLib.apply(ws, {
    id: 't5-fact', gate: 'academic', decision: 'approve',
    note: 'محاولة اعتماد بلا دليل', actor: 'academic-test', role: 'academic'
  });
  assert.equal(result.ok, false);
  assert.ok((result.blockers || []).some(b => b.code === 'MISSING_EVIDENCE'), 'لم يُحجب بسبب MISSING_EVIDENCE');
  const after = studio.loadWorkspace().records['t5-fact'];
  assert.equal(after.contentStatus, 'draft');
});

/* ═══ 6) الاعتماد الأكاديمي وحده لا يحل الحقوق ═══ */
test('6. الاعتماد الأكاديمي وحده لا يجعل السجل مؤهلًا للنشر', () => {
  addRecord('fact', 't6-fact', { content: { text: 'حقيقة معتمدة أكاديميًا بحقوق مجهولة' }, evidenceRefs: evidence() });
  const ws = studio.loadWorkspace();
  const result = reviewLib.apply(ws, {
    id: 't6-fact', gate: 'academic', decision: 'approve',
    note: 'الدليل مطابق للنص', actor: 'academic-test', role: 'academic'
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(studio.loadWorkspace().records['t6-fact'].contentStatus, 'approved');
  const codes = codesOf('t6-fact');
  assert.ok(codes.indexOf('NOT_ACADEMICALLY_APPROVED') < 0, 'الاعتماد لم يُسجّل');
  assert.ok(codes.indexOf('RIGHTS_BLOCKED') > -1 || codes.indexOf('USAGE_NOT_PUBLIC') > -1, 'الحقوق لم تُحجب: ' + codes);
  assert.equal(result.exportable, false);
});

/* ═══ 7) تصريح الحقوق وحده لا يعتمد أكاديميًا ═══ */
test('7. تصريح الحقوق وحده لا يعتمد المحتوى أكاديميًا', () => {
  addRecord('fact', 't7-fact', { content: { text: 'حقيقة بحقوق مصرّحة لكنها غير مراجعة أكاديميًا' }, evidenceRefs: evidence() });
  const ws = studio.loadWorkspace();
  const result = reviewLib.apply(ws, {
    id: 't7-fact', gate: 'rights', decision: 'approve', rights: 'licensed',
    note: 'ترخيص موثّق للنشر العام', actor: 'rights-test', role: 'rights'
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  const record = studio.loadWorkspace().records['t7-fact'];
  assert.equal(record.rightsStatus, 'licensed');
  assert.equal(record.usagePolicy, 'public_runtime');
  assert.equal(record.contentStatus, 'draft');
  assert.ok(codesOf('t7-fact').indexOf('NOT_ACADEMICALLY_APPROVED') > -1);
  assert.equal(result.exportable, false);
});

/* ═══ 8) تعديل المعتمد ⇒ نسخة جديدة غير معتمدة ═══ */
test('8. تعديل سجل معتمد ينتج نسخة مسودة ويُبطل الاعتماد', () => {
  const ws = studio.loadWorkspace();
  const current = ws.records['t6-fact'];
  assert.equal(current.contentStatus, 'approved');
  const archived = studio.archiveVersion(current);
  assert.ok(fs.existsSync(archived));
  const next = recordsLib.versionAfterEdit(recordsLib.applyPatch(current, {
    content: { text: 'نص معدَّل بعد الاعتماد', aliases: [] }
  }, 'author-test'));
  ws.records['t6-fact'] = next;
  studio.saveWorkspace(ws);

  assert.equal(next.version, 2);
  assert.equal(next.contentStatus, 'draft');
  assert.equal(next.review.reviewer, null);
  assert.ok(next._studio.approvalInvalidatedAt);
  assert.equal(readJson(archived).record.content.text, 'حقيقة معتمدة أكاديميًا بحقوق مجهولة');
  assert.ok(codesOf('t6-fact').indexOf('NOT_ACADEMICALLY_APPROVED') > -1);
});

/* ═══ 9) المراجعة الذاتية ═══ */
test('9. المراجعة الذاتية تُسجَّل مؤجّلة وتبقى غير مؤهلة', () => {
  const ws = studio.loadWorkspace();
  const record = recordsLib.createRecord('fact', {
    id: 't9-fact', content: { text: 'حقيقة يراجعها مؤلفها' }, evidenceRefs: evidence()
  }, 'self-author');
  ws.records['t9-fact'] = record;
  studio.saveWorkspace(ws);

  const result = reviewLib.apply(studio.loadWorkspace(), {
    id: 't9-fact', gate: 'academic', decision: 'approve',
    note: 'راجعتها بنفسي', actor: 'self-author', role: 'academic'
  });
  assert.equal(result.ok, true);
  assert.equal(result.deferred, true);
  const after = studio.loadWorkspace().records['t9-fact'];
  assert.notEqual(after.contentStatus, 'approved');
  const audit = studio.readAudit().filter(row => row.recordId === 't9-fact').pop();
  assert.equal(audit.decision, 'self_review_blocked');
  assert.equal(audit.selfReview, true);
  assert.ok(codesOf('t9-fact').indexOf('SELF_REVIEW') > -1);
});

/* ═══ 10) المحتوى الخاص مستبعد من التصدير العام ═══ */
test('10. محتوى الأرشيف الخاص لا يدخل التصدير العام', () => {
  const ws = studio.loadWorkspace();
  const record = recordsLib.createRecord('fact', {
    id: 't10-private-fact',
    content: { text: 'مشتق من جدول تصنيف خاص غير مصرّح بنشره' },
    evidenceRefs: evidence(),
    contentStatus: 'demo-approved',
    rightsStatus: 'synthetic_public_domain',
    usagePolicy: 'public_runtime',
    _studio: { dataset: 'private', author: 'author-test' }
  }, 'author-test');
  ws.records['t10-private-fact'] = record;
  studio.saveWorkspace(ws);

  assert.ok(codesOf('t10-private-fact').indexOf('PRIVATE_DATASET') > -1, 'لم يُحجب السجل الخاص');

  run('build.js', ['--package', 'knowledge', '--output', DIRS.out1, '--timestamp', '2026-01-01T00:00:00Z']);
  const facts = readJson(path.join(DIRS.out1, 'facts.json'));
  assert.ok(!facts.records.some(r => r.id === 't10-private-fact'), 'السجل الخاص ظهر في الحزمة العامة');
  const all = fs.readdirSync(DIRS.out1).filter(f => f.endsWith('.json'));
  all.forEach(file => {
    const text = fs.readFileSync(path.join(DIRS.out1, file), 'utf8');
    assert.ok(text.indexOf('t10-private-fact') < 0, 'معرّف خاص تسرّب في ' + file);
    /* بيان سياسة الأرشيف الخاص في manifest.json ليس محتوى، لكن لا مسار خاص في الحزم */
    if (file !== 'manifest.json') {
      assert.ok(text.indexOf('private-classification') < 0, 'مسار خاص تسرّب في ' + file);
    }
  });
});

/* ═══ 11) التصدير العام: مؤهل فقط ومراجع صحيحة ═══ */
test('11. التصدير يحتوي المؤهل فقط مع مراجع سليمة وبلا ملاحظات داخلية', () => {
  const out = DIRS.out1;
  const sources = readJson(path.join(out, 'sources.json')).sources;
  const concepts = readJson(DIRS.concepts).concepts.map(c => c.id);
  const core = readJson(path.join(DIRS.fixtures, 'core.json')).records;
  const files = fs.readdirSync(out).filter(f => /^(facts|terms|rules|examples|objectives|skills|relations)\.json$/.test(f));
  assert.ok(files.length > 0, 'لا حزم في المخرجات');

  let total = 0;
  const ids = new Set();
  files.forEach(file => {
    readJson(path.join(out, file)).records.forEach(record => {
      total++;
      ids.add(record.id);
      assert.ok(['approved', 'demo-approved'].indexOf(record.contentStatus) > -1, 'سجل غير معتمد في ' + file + ': ' + record.id);
      assert.ok(['unknown', 'restricted', 'permission_required'].indexOf(record.rightsStatus) < 0, 'حقوق غير محسومة: ' + record.id);
      assert.equal(record.usagePolicy, 'public_runtime', 'سياسة استخدام غير عامة: ' + record.id);
      assert.equal(record._studio, undefined, 'ملاحظات داخلية في ' + record.id);
      (record.evidenceRefs || []).forEach(ref => assert.ok(sources[ref.sourceId], 'دليل يشير إلى مصدر غير مُصدَّر: ' + ref.sourceId));
    });
  });

  readJson(path.join(out, 'relations.json')).records.forEach(relation => {
    ['fromId', 'toId'].forEach(key => {
      const target = String(relation[key]);
      const ok = ids.has(target) || concepts.indexOf(target) > -1
        || (target.indexOf('ddc:') === 0 && core.some(r => String(r.classification) === target.slice(4)));
      assert.ok(ok, 'علاقة تشير إلى طرف غير موجود: ' + target);
    });
  });

  const manifest = readJson(path.join(out, 'manifest.json'));
  assert.equal(manifest.build.counts.included, total);
  assert.ok(manifest.build.builtAt && manifest.packages && Object.keys(manifest.packages).length > 0);
  assert.equal(manifest.privateArchive.deployed, false);
});

/* ═══ 12) الحتمية ═══ */
test('12. البناء حتمي لنفس المدخلات والبصمة الزمنية', () => {
  run('build.js', ['--package', 'knowledge', '--output', DIRS.out2, '--timestamp', '2026-01-01T00:00:00Z']);
  const filesA = fs.readdirSync(DIRS.out1).sort();
  const filesB = fs.readdirSync(DIRS.out2).sort();
  assert.deepEqual(filesB, filesA);
  filesA.forEach(file => {
    assert.equal(hashFile(path.join(DIRS.out2, file)), hashFile(path.join(DIRS.out1, file)), 'اختلاف في ' + file);
  });
});

/* ═══ 13) الاستيراد الفاسد لا يفسد البيانات ═══ */
test('13. الاستيراد الفاسد لا يغيّر مساحة العمل', () => {
  const recordsFile = studio.paths().records;
  const before = hashFile(recordsFile);
  const badJson = path.join(TMP, 'bad.json');
  fs.writeFileSync(badJson, '{ "records": [ { "id": ');
  const badCsv = path.join(TMP, 'bad.csv');
  fs.writeFileSync(badCsv, 'id,text\n1,"غير مغلق\n');

  let failed = 0;
  try { run('import.js', ['--file', badJson, '--type', 'fact', '--actor', 'tester', '--role', 'author', '--commit']); }
  catch (e) { failed++; }
  try { run('import.js', ['--file', badCsv, '--type', 'fact', '--actor', 'tester', '--role', 'author', '--commit']); }
  catch (e) { failed++; }

  assert.equal(failed, 2, 'استيراد فاسد لم يفشل كما يجب');
  assert.equal(hashFile(recordsFile), before, 'تغيّر records.json بعد استيراد فاسد');
  const intake = studio.paths().intakeDir;
  const count = fs.existsSync(intake) ? fs.readdirSync(intake).length : 0;
  assert.equal(count, 0, 'أُنشئت لقطة intake من استيراد فاشل');

  /* استيراد صحيح لا يعتمد تلقائيًا */
  const good = path.join(TMP, 'good.json');
  fs.writeFileSync(good, JSON.stringify([{ id: 't13-fact', content: { text: 'حقيقة مستوردة' }, evidenceRefs: [] }]));
  run('import.js', ['--file', good, '--type', 'fact', '--source', SOURCE_ID, '--actor', 'tester', '--role', 'author', '--commit']);
  const imported = studio.loadWorkspace().records['t13-fact'];
  assert.equal(imported.contentStatus, 'review');
  assert.equal(imported.rightsStatus, 'unknown');
  assert.equal(imported.usagePolicy, 'private_review');
  assert.ok(codesOf('t13-fact').indexOf('NOT_ACADEMICALLY_APPROVED') > -1);
  assert.ok(fs.readdirSync(intake).length > 0, 'لم تُحفظ لقطة intake');
});

/* ═══ 14) السجل التدقيقي ═══ */
test('14. السجل التدقيقي يحفظ القرارات والنسخ والبصمات', () => {
  const audit = studio.readAudit();
  assert.ok(audit.length >= 4, 'سجل تدقيقي قصير بشكل غير متوقع');
  audit.forEach(row => {
    assert.ok(row.at && row.action && row.actor, 'سطر تدقيقي ناقص البيانات');
  });
  const approve = audit.find(row => row.recordId === 't6-fact' && row.gate === 'academic' && row.decision === 'approve');
  assert.ok(approve, 'قرار الاعتماد غير مسجّل');
  assert.equal(approve.role, 'academic');
  assert.ok(approve.note && approve.recordVersion >= 1 && approve.recordHash);
  assert.ok(approve.hash === undefined || approve.hash);
  const decisions = studio.latestDecisions('t6-fact');
  assert.equal(decisions.academic.decision, 'approve');
  assert.equal(decisions.rights, null);
  assert.equal(studio.latestDecisions('t10-private-fact').academic, null);
});

/* ═══ 15) لا تسرّب للواجهة العامة ═══ */
test('15. الاستوديو محلي ولا يدخل التنقّل أو بناء Pages', () => {
  const pages = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f)).map(f => path.join(ROOT, f))
    .concat(fs.readdirSync(path.join(ROOT, 'games')).filter(f => /\.html$/.test(f)).map(f => path.join(ROOT, 'games', f)));
  pages.forEach(file => {
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(text.indexOf('content-studio') < 0, 'رابط للاستوديو في ' + path.basename(file));
    assert.ok(text.indexOf('/ui/app.js') < 0, 'سكربت الاستوديو في ' + path.basename(file));
    assert.ok(!/\.\/data\/studio/.test(text), 'مسار studio في ' + path.basename(file));
  });

  const config = path.join(ROOT, '_config.yml');
  assert.ok(fs.existsSync(config), 'لا يوجد _config.yml لاستبعاد الاستوديو من Pages');
  const yml = fs.readFileSync(config, 'utf8');
  assert.ok(/tools(\/|\/content-studio)/.test(yml), '_config.yml لا يستبعد أدوات الاستوديو');
  ['data/studio', 'data/private-classification'].forEach(entry => {
    assert.ok(yml.indexOf(entry) > -1, '_config.yml لا يستبعد ' + entry);
  });

  const server = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8');
  assert.ok(server.indexOf("'127.0.0.1'") > -1, 'الخادم لا يقيّد نفسه على loopback');
  assert.ok(server.indexOf('0.0.0.0') < 0, 'الخادم يستمع على كل الواجهات');

  const uiDir = path.join(__dirname, 'ui');
  fs.readdirSync(uiDir).forEach(file => {
    const text = fs.readFileSync(path.join(uiDir, file), 'utf8');
    assert.ok(!/https?:\/\/(?!127\.0\.0\.1|localhost)/.test(text.replace(/https:\/\/github\.com\/[^\s"']*/g, '')), 'مورد خارجي في ' + file);
  });

  const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.ok(ignore.indexOf('data/private-classification') > -1, '.gitignore لا يستبعد الأرشيف الخاص');
});

/* ── النتيجة ── */
const passed = results.filter(r => r.ok).length;
const failed = results.length - passed;
console.log('\nالنتيجة: ' + passed + '/' + results.length + ' ناجح · ' + failed + ' فاشل');
if (!process.env.MP_STUDIO_KEEP) {
  fs.rmSync(TMP, { recursive: true, force: true });
} else {
  console.log('بقيت المساحة المؤقتة: ' + TMP);
}
if (failed) process.exitCode = 1;
