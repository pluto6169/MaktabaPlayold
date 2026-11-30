/* ============================================================
   Content Studio — Record types & authoring helpers
   مواصفات الحقول لكل نوع (للنماذج والفحص)، وإنشاء/تعديل النسخ.
   الشكل الأساسي هو شكل المرحلة 1 نفسه.
   ============================================================ */
'use strict';

const { nowIso } = require('./cli');

const TYPE_SPEC = {
  concept: {
    package: 'concepts',
    label: 'مفهوم',
    required: ['content.text'],
    fields: ['content.text', 'content.aliases', 'domain', 'level', 'sourceId']
  },
  term: {
    package: 'terms',
    label: 'مصطلح',
    required: ['content.text'],
    fields: ['content.text', 'content.aliases', 'preferredLabel.en', 'level', 'sourceId']
  },
  definition: {
    package: 'definitions',
    label: 'تعريف',
    required: ['content.text', 'definitionType'],
    fields: ['content.text', 'definitionType', 'attributionText', 'authorship']
  },
  fact: {
    package: 'facts',
    label: 'حقيقة',
    required: ['content.text'],
    fields: ['content.text']
  },
  rule: {
    package: 'rules',
    label: 'قاعدة',
    required: ['content.text', 'scope'],
    fields: ['content.text', 'scope', 'conditions', 'exceptions']
  },
  example: {
    package: 'examples',
    label: 'مثال',
    required: ['content.text', 'demonstrates.id', 'demonstrates.type'],
    fields: ['content.text', 'demonstrates.type', 'demonstrates.id']
  },
  relation: {
    package: 'relations',
    label: 'علاقة',
    required: ['fromId', 'toId', 'relationType', 'relationStatus'],
    fields: ['fromId', 'toId', 'relationType', 'relationStatus', 'inferenceMethod', 'confidence', 'note']
  },
  objective: {
    package: 'objectives',
    label: 'هدف تعلم',
    required: ['content.text', 'bloomLevel', 'assessment'],
    fields: ['content.text', 'bloomLevel', 'assessment', 'gameIds']
  },
  skill: {
    package: 'skills',
    label: 'مهارة',
    required: ['content.text'],
    fields: ['content.text', 'progressSkillId', 'gameIds']
  },
  scenario: {
    package: 'scenarios',
    label: 'سيناريو',
    required: ['content.text', 'rubric'],
    fields: ['content.text', 'rubric', 'steps', 'misconceptionTargets']
  },
  source: {
    package: 'sources',
    label: 'مصدر',
    required: ['title'],
    fields: ['title', 'author', 'publisher', 'edition', 'date', 'url', 'type', 'language', 'access', 'rights', 'citation', 'attributionText', 'reviewStatus']
  }
};

const SINGULAR_TO_FILE = {
  concept: 'concepts',
  term: 'terms',
  definition: 'definitions',
  fact: 'facts',
  rule: 'rules',
  example: 'examples',
  relation: 'relations',
  objective: 'objectives',
  skill: 'skills',
  scenario: 'scenarios',
  source: 'sources',
  classification: 'classification'
};

function getPath(object, dotted) {
  return String(dotted).split('.').reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), object);
}

function setPath(object, dotted, value) {
  const parts = String(dotted).split('.');
  let cursor = object;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cursor[parts[i]] || typeof cursor[parts[i]] !== 'object') cursor[parts[i]] = {};
    cursor = cursor[parts[i]];
  }
  cursor[parts[parts.length - 1]] = value;
  return object;
}

function missingFields(record) {
  const spec = TYPE_SPEC[record.recordType];
  if (!spec) return ['recordType'];
  return spec.required.filter(path => {
    const value = getPath(record, path);
    if (Array.isArray(value)) return value.length === 0;
    return value === undefined || value === null || String(value).trim() === '';
  });
}

function defaults(type) {
  const base = {
    id: '',
    recordType: type,
    version: 1,
    language: 'ar',
    domain: '',
    conceptIds: [],
    skillIds: [],
    content: { text: '', aliases: [] },
    evidenceRefs: [],
    contentStatus: 'draft',
    rightsStatus: 'unknown',
    usagePolicy: 'private_review',
    review: { reviewer: null, reviewedAt: null, decisionNote: null },
    createdAt: null,
    updatedAt: null
  };
  if (type === 'relation') {
    return Object.assign(base, {
      fromId: '',
      toId: '',
      relationType: 'related',
      relationStatus: 'unverified',
      inferenceMethod: null,
      confidence: null,
      note: ''
    });
  }
  if (type === 'definition') return Object.assign(base, { definitionType: 'paraphrase', attributionText: '' });
  if (type === 'rule') return Object.assign(base, { scope: '', conditions: [], exceptions: [] });
  if (type === 'example') return Object.assign(base, { demonstrates: { type: 'rule', id: '' } });
  if (type === 'objective') return Object.assign(base, { bloomLevel: 'understand', assessment: '', gameIds: [] });
  if (type === 'skill') return Object.assign(base, { progressSkillId: '', gameIds: [] });
  if (type === 'scenario') return Object.assign(base, { rubric: '', steps: [], misconceptionTargets: [] });
  if (type === 'concept') return Object.assign(base, { field: '', level: 1 });
  if (type === 'source') {
    return {
      title: '',
      author: '',
      publisher: '',
      edition: '',
      date: '',
      url: '',
      type: 'standard',
      language: 'ar',
      access: 'unknown',
      rights: 'unknown',
      citation: '',
      attributionText: '',
      reviewStatus: 'unreviewed',
      locations: [],
      accessedAt: null,
      createdAt: null,
      updatedAt: null
    };
  }
  return base;
}

function createRecord(type, input, actor) {
  const spec = TYPE_SPEC[type];
  if (!spec) throw new Error('نوع سجل غير مدعوم في الاستوديو: ' + type);
  const record = Object.assign(defaults(type), input || {});
  record.recordType = type;
  record.version = 1;
  record.createdAt = nowIso();
  record.updatedAt = record.createdAt;
  record.review = { reviewer: null, reviewedAt: null, decisionNote: null };
  record._studio = Object.assign({
    author: actor || 'unknown',
    createdAt: record.createdAt,
    importedFrom: null,
    ocr: false,
    ocrVerified: false,
    selfReview: false
  }, (input && input._studio) || {});
  return record;
}

/* تطبيق تعديل: مفاتيح مسطحة أو متداخلة، مع منع تغيير الهوية */
function applyPatch(record, patch, actor) {
  const next = JSON.parse(JSON.stringify(record));
  Object.keys(patch || {}).forEach(key => {
    if (key === 'id' || key === 'recordType' || key === 'version' || key === '_studio' || key === 'review') return;
    if (key.indexOf('.') > -1) setPath(next, key, patch[key]);
    else next[key] = patch[key];
  });
  next.updatedAt = nowIso();
  next._studio = Object.assign({}, record._studio || {}, { lastEditor: actor || 'unknown', lastEditedAt: next.updatedAt });
  return next;
}

/* تعديل سجل معتمد ⇒ إصدار مسودة جديد يُبطل الاعتمادين.
   demo-approved محتوى تدريبي غير مراجَع بشريًا، فلا يُعاد إلى draft،
   لكن النسخة تزيد ويُسجّل التعديل في السجل التدقيقي. */
function versionAfterEdit(record) {
  const next = JSON.parse(JSON.stringify(record));
  const wasApproved = record.contentStatus === 'approved';
  next.version = (Number(record.version) || 1) + 1;
  if (wasApproved) {
    next.contentStatus = 'draft';
    next.review = { reviewer: null, reviewedAt: null, decisionNote: null };
    next._studio = Object.assign({}, next._studio || {}, {
      selfReview: false,
      approvalInvalidatedAt: nowIso(),
      invalidatedVersion: next.version
    });
  }
  return next;
}

function matchesQuery(record, query) {
  if (!query) return true;
  const q = String(query).toLowerCase();
  const sources = (record.evidenceRefs || []).map(r => r.sourceId).join(' ');
  const blob = [
    record.id,
    record.recordType,
    record.domain,
    record.content && record.content.text,
    (record.content && record.content.aliases || []).join(' '),
    sources,
    record.contentStatus,
    record.rightsStatus,
    record.usagePolicy,
    record._studio && record._studio.author
  ].join(' ').toLowerCase();
  return blob.indexOf(q) > -1;
}

module.exports = {
  TYPE_SPEC,
  SINGULAR_TO_FILE,
  missingFields,
  defaults,
  createRecord,
  applyPatch,
  versionAfterEdit,
  matchesQuery,
  getPath,
  setPath
};
