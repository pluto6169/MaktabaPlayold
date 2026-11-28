'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const BANK_DIR = path.join(ROOT, 'data', 'question-bank');
const CONCEPTS_PATH = path.join(ROOT, 'data', 'concepts.json');
const SOURCES_PATH = path.join(ROOT, 'data', 'sources.json');

const REQUIRED_FIELDS = [
  'id', 'version', 'status', 'language', 'game', 'domain',
  'conceptId', 'learningObjective', 'bloomLevel', 'difficulty',
  'type', 'stem', 'correctAnswer', 'explanation', 'source',
  'rights', 'reviewer', 'reviewedAt', 'duplicateKey'
];

const VALID_STATUS = new Set(['draft', 'review', 'approved', 'retired']);
const VALID_BLOOM = new Set(['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create']);
const VALID_DOMAINS = new Set(['cataloging', 'classification', 'indexing', 'reference', 'management', 'sources', 'preservation']);

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function validate() {
  const conceptsData = loadJson(CONCEPTS_PATH);
  const sourcesData = loadJson(SOURCES_PATH);
  const conceptIds = new Set((conceptsData.concepts || []).map(c => c.id));
  const sourceIds = new Set(Object.keys(sourcesData.sources || {}));

  if (!fs.existsSync(BANK_DIR)) {
    console.log('لا يوجد مجلد data/question-bank بعد — بنوك الأسئلة الحالية مضمّنة داخل صفحات الألعاب. لا أخطاء للتحقق منها.');
    return;
  }
  const files = fs.readdirSync(BANK_DIR).filter(f => f.endsWith('.json')).sort();
  const seenIds = new Set();
  const errors = [];
  let totalItems = 0;
  let approvedItems = 0;

  for (const file of files) {
    const full = path.join(BANK_DIR, file);
    let data;
    try {
      data = loadJson(full);
    } catch (e) {
      errors.push(`${file}: JSON غير صالح (${e.message})`);
      continue;
    }

    const items = Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : []);
    items.forEach((item, idx) => {
      totalItems++;
      const tag = `${file}[${idx}](${item && item.id ? item.id : 'no-id'})`;

      for (const field of REQUIRED_FIELDS) {
        if (item[field] === undefined || item[field] === null || item[field] === '') {
          errors.push(`${tag}: الحقل الإلزامي "${field}" مفقود أو فارغ`);
        }
      }

      if (item.id) {
        if (seenIds.has(item.id)) errors.push(`${tag}: معرّف مكرر "${item.id}"`);
        seenIds.add(item.id);
      }
      if (item.status && !VALID_STATUS.has(item.status)) {
        errors.push(`${tag}: status غير صالح "${item.status}"`);
      }
      if (item.status === 'approved') approvedItems++;
      if (item.bloomLevel && !VALID_BLOOM.has(item.bloomLevel)) {
        errors.push(`${tag}: bloomLevel غير صالح "${item.bloomLevel}"`);
      }
      if (item.domain && !VALID_DOMAINS.has(item.domain)) {
        errors.push(`${tag}: domain غير صالح "${item.domain}"`);
      }
      if (item.difficulty !== undefined && (Number(item.difficulty) < 1 || Number(item.difficulty) > 5)) {
        errors.push(`${tag}: difficulty يجب أن يكون بين 1 و5`);
      }
      if (item.conceptId && !conceptIds.has(item.conceptId)) {
        errors.push(`${tag}: conceptId غير موجود في data/concepts.json ("${item.conceptId}")`);
      }
      if (item.source) {
        if (!item.source.title || !item.source.url || !item.source.section || !item.source.accessedAt) {
          errors.push(`${tag}: بيانات المصدر غير مكتملة (title/url/section/accessedAt)`);
        }
        if (item.source.sourceId && !sourceIds.has(item.source.sourceId)) {
          errors.push(`${tag}: sourceId غير مسجل في data/sources.json ("${item.source.sourceId}")`);
        }
        if (/YYYY-MM-DD|REVIEWER_ID/i.test(JSON.stringify(item))) {
          errors.push(`${tag}: يحتوي على قيمة placeholder لم تُستبدل`);
        }
      }
      if (item.type === 'mcq') {
        if (!Array.isArray(item.options) || item.options.length < 3) {
          errors.push(`${tag}: سؤال MCQ يجب أن يحتوي 3 خيارات على الأقل`);
        }
        if (!item.distractorRationale || typeof item.distractorRationale !== 'object') {
          errors.push(`${tag}: سؤال MCQ يجب أن يوضح distractorRationale للمشتتات`);
        }
      }
    });
  }

  console.log(`Validated ${files.length} bank file(s), ${totalItems} item(s) (${approvedItems} approved): ${errors.length} error(s).`);
  if (errors.length) {
    errors.forEach(e => console.error('ERROR:', e));
    process.exitCode = 1;
  }
}

validate();
