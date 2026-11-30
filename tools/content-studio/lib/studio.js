/* ============================================================
   Content Studio — Working store
   مساحة عمل مستقلة عن حزم التشغيل: نسخ العمل، السجل التدقيقي،
   الخام غير القابل للتعديل، وأرشيف الإصدارات.
   لا تنشئ مخططًا موازيًا: السجلات هي سجلات المعرفة نفسها.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ROOT, readJson, writeJsonAtomic, readJsonl, nowIso } = require('./cli');

const PACKAGE_FILES = ['skills', 'objectives', 'terms', 'definitions', 'facts', 'rules', 'examples', 'relations'];

function paths() {
  const studioDir = path.resolve(process.env.MP_STUDIO_DIR || path.join(ROOT, 'data/studio'));
  const knowledgeDir = path.resolve(process.env.MP_KNOWLEDGE_DIR || path.join(ROOT, 'data/knowledge'));
  return {
    studioDir,
    knowledgeDir,
    records: path.join(studioDir, 'records.json'),
    config: path.join(studioDir, 'config.json'),
    audit: path.join(studioDir, 'audit.jsonl'),
    intakeDir: path.join(studioDir, 'intake'),
    versionsDir: path.join(studioDir, 'versions'),
    reportsDir: path.join(studioDir, 'reports'),
    exportsDir: path.join(studioDir, 'exports'),
    sourcesFile: path.resolve(process.env.MP_SOURCES_FILE || path.join(ROOT, 'data/sources.json')),
    conceptsFile: path.resolve(process.env.MP_CONCEPTS_FILE || path.join(ROOT, 'data/concepts.json')),
    fixturesDir: path.resolve(process.env.MP_FIXTURES_DIR || path.join(ROOT, 'data/fixtures'))
  };
}

function defaultConfig() {
  return {
    schemaVersion: 1,
    createdAt: nowIso(),
    policy: {
      requireIndependentAcademicReview: true,
      requireIndependentRightsReview: true,
      allowSelfReview: false,
      note: 'الأدوار تصنيف سير عمل محلي بلا مصادقة حقيقية؛ لا تدّعِ متعدد المستخدمين الآمن.'
    },
    packages: {
      knowledge: {
        description: 'حزم المعرفة التشغيلية (بدون مفاهيم ومصادر منفصلة)',
        recordTypes: ['terms', 'definitions', 'facts', 'rules', 'examples', 'objectives', 'skills', 'relations']
      },
      classification: {
        description: 'حزم fixtures للتصنيف كما هي (بلا دمج للأكواد المكررة)',
        source: 'fixtures'
      },
      facts: {
        description: 'الحقائق والعلاقات والمصطلحات المرتبطة بها',
        recordTypes: ['facts', 'relations', 'terms']
      },
      concepts: {
        description: 'ملف المفاهيم (data/concepts.json)',
        source: 'concepts'
      }
    }
  };
}

function loadConfig() {
  const p = paths();
  if (!fs.existsSync(p.config)) return defaultConfig();
  try {
    return readJson(p.config);
  } catch (e) {
    return defaultConfig();
  }
}

function saveConfig(config) {
  writeJsonAtomic(paths().config, config);
  return config;
}

/* السجل الدلالي: يُستثنى منه ما هو تدقيقي/عرضي فقط */
const HASH_EXCLUDE = ['_studio', 'review', 'updatedAt'];

function canonical(record) {
  const clean = {};
  Object.keys(record || {}).sort().forEach(key => {
    if (HASH_EXCLUDE.indexOf(key) > -1) return;
    clean[key] = record[key];
  });
  return JSON.stringify(clean);
}

function recordHash(record) {
  return 'sha256:' + crypto.createHash('sha256').update(canonical(record), 'utf8').digest('hex').slice(0, 32);
}

function emptyWorkspace() {
  return {
    schemaVersion: 1,
    updatedAt: null,
    records: {},
    sources: {}
  };
}

function loadWorkspace() {
  const p = paths();
  if (!fs.existsSync(p.records)) return emptyWorkspace();
  const json = readJson(p.records);
  return {
    schemaVersion: json.schemaVersion || 1,
    updatedAt: json.updatedAt || null,
    records: json.records || {},
    sources: json.sources || {}
  };
}

function saveWorkspace(ws) {
  ws.updatedAt = nowIso();
  writeJsonAtomic(paths().records, ws);
  return ws;
}

function knowledgeRecords() {
  const dir = paths().knowledgeDir;
  const out = [];
  PACKAGE_FILES.forEach(name => {
    const file = path.join(dir, name + '.json');
    if (!fs.existsSync(file)) return;
    const json = readJson(file);
    (json.records || []).forEach(r => out.push(r));
  });
  return out;
}

function readSources() {
  const p = paths();
  if (!fs.existsSync(p.sourcesFile)) return {};
  const json = readJson(p.sourcesFile);
  return json.sources || {};
}

function readConcepts() {
  const p = paths();
  if (!fs.existsSync(p.conceptsFile)) return { fields: {}, concepts: [] };
  return readJson(p.conceptsFile);
}

function archiveVersion(record) {
  const p = paths();
  const dir = path.join(p.versionsDir, String(record.id).replace(/[^\w.-]+/g, '_'));
  fs.mkdirSync(dir, { recursive: true });
  const version = Number(record.version) || 1;
  const file = path.join(dir, 'v' + version + '.json');
  writeJsonAtomic(file, {
    archivedAt: nowIso(),
    version,
    hash: recordHash(record),
    record
  });
  return file;
}

function audit(entry) {
  const { appendJsonl } = require('./cli');
  const row = Object.assign({ at: nowIso(), id: 'aud-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) }, entry);
  appendJsonl(paths().audit, row);
  return row;
}

function readAudit() {
  return readJsonl(paths().audit);
}

function intakeFileName(label) {
  const stamp = nowIso().replace(/[:.]/g, '-');
  const slug = String(label || 'import').replace(/[^\w.-]+/g, '-').slice(0, 40) || 'import';
  return path.join(paths().intakeDir, stamp + '-' + slug + '.json');
}

function latestDecisions(recordId) {
  const history = readAudit().filter(row => row.recordId === recordId);
  const out = { academic: null, rights: null };
  history.forEach(row => {
    if (row.gate === 'academic' || row.gate === 'rights') out[row.gate] = row;
  });
  return { academic: out.academic, rights: out.rights, history };
}

module.exports = {
  PACKAGE_FILES,
  paths,
  defaultConfig,
  loadConfig,
  saveConfig,
  canonical,
  recordHash,
  loadWorkspace,
  saveWorkspace,
  emptyWorkspace,
  knowledgeRecords,
  readSources,
  readConcepts,
  archiveVersion,
  audit,
  readAudit,
  intakeFileName,
  latestDecisions
};
