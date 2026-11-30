/* ============================================================
   Content Studio — Gates & blockers
   يعيد استخدام سياسة المحتوى من المرحلة 1 (لا نسخة ثانية).
   كل حجب له سبب مقروء، لا شارة حالة فقط.
   ============================================================ */
'use strict';

const path = require('path');
const { createSandbox } = require('../../lib/sandbox');

let cachedPolicy = null;
function policy() {
  if (cachedPolicy) return cachedPolicy;
  const W = createSandbox([
    'assets/js/content/content-policy.js',
    'assets/js/content/content-index.js'
  ], { quiet: true });
  cachedPolicy = W.MPContentPolicy;
  return cachedPolicy;
}

const CLAIM_TYPES = ['fact', 'definition', 'rule', 'example'];
const RELATION_ENDPOINT_TYPES = ['relation'];

const PRIVATE_MARKERS = /private-classification|data\/private|private_root/i;

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function isPrivateBound(record) {
  const blob = JSON.stringify(record || {});
  if (PRIVATE_MARKERS.test(blob)) return true;
  if (record && record._studio && record._studio.dataset === 'private') return true;
  return false;
}

function missingEvidence(record) {
  const P = policy();
  if (CLAIM_TYPES.indexOf(record.recordType) < 0) return false;
  const refs = asArray(record.evidenceRefs);
  if (!refs.length) return true;
  return refs.some(ref => !ref || !ref.sourceId);
}

/* يبني سياق التحقق من مساحة العمل */
function context(workspace, config, extra) {
  const records = Object.keys(workspace.records || {}).map(id => workspace.records[id]);
  const conceptIds = new Set(records.filter(r => r.recordType === 'concept').map(r => String(r.id)));
  const skillIds = new Set(records.filter(r => r.recordType === 'skill').map(r => String(r.id)));
  const sources = workspace.sources || {};
  return Object.assign({
    records,
    conceptIds,
    skillIds,
    sources,
    config: config || {},
    policy: policy()
  }, extra || {});
}

function blockersFor(record, ctx) {
  const P = policy();
  const out = [];
  const push = (code, message) => out.push({ code, message });

  if (!record || !record.id) { push('RECORD_NO_ID', 'السجل بلا معرّف ثابت'); return out; }
  if (!P.inList(record.recordType, P.RECORD_TYPE)) push('TYPE_INVALID', 'نوع سجل غير معروف: ' + record.recordType);
  if (!P.inList(record.contentStatus, P.CONTENT_STATUS)) push('STATUS_INVALID', 'حالة محتوى غير صالحة: ' + record.contentStatus);
  if (!P.inList(record.rightsStatus, P.RIGHTS_STATUS)) push('RIGHTS_INVALID', 'حالة حقوق غير صالحة: ' + record.rightsStatus);
  if (!P.inList(record.usagePolicy, P.USAGE_POLICY)) push('USAGE_INVALID', 'سياسة استخدام غير صالحة: ' + record.usagePolicy);

  if (isPrivateBound(record)) push('PRIVATE_DATASET', 'السجل مرتبط بالأرشيف الخاص غير المصرّح بنشره');

  const refs = asArray(record.evidenceRefs);
  refs.forEach(ref => {
    if (!ref || !ref.sourceId) { push('EVIDENCE_INVALID', 'مرجع دليل بلا sourceId'); return; }
    if (!ctx.sources[ref.sourceId]) push('UNKNOWN_SOURCE', 'مصدر غير معروف: ' + ref.sourceId);
  });

  asArray(record.conceptIds).forEach(cid => {
    if (!ctx.conceptIds.has(String(cid))) push('UNKNOWN_CONCEPT', 'مفهوم غير موجود: ' + cid);
  });
  asArray(record.skillIds).forEach(sid => {
    if (!ctx.skillIds.has(String(sid))) push('UNKNOWN_SKILL', 'مهارة غير موجودة: ' + sid);
  });

  if (record.recordType === 'relation') {
    const ok = ref => {
      const s = String(ref || '');
      if (s.indexOf('ddc:') === 0) return true; /* أكواد التصنيف في fixtures، تُتحقق في البناء */
      return !!ctx.records.find(r => String(r.id) === s);
    };
    if (!record.fromId || !record.toId) push('RELATION_ENDPOINT', 'علاقة بطرف مفقود');
    else if (!ok(record.fromId) || !ok(record.toId)) push('RELATION_ENDPOINT', 'علاقة تشير إلى طرف غير موجود');
    if (record.relationStatus === 'inferred' && !record.inferenceMethod) push('RELATION_METHOD', 'علاقة مستنتجة بلا طريقة استدلال');
    if (record.relationStatus === 'documented' && !refs.length) push('RELATION_EVIDENCE', 'علاقة موثّقة بلا دليل');
  }

  if (missingEvidence(record)) {
    push('MISSING_EVIDENCE', 'سجل معرفي بلا مرجع دليل (يلزم قبل الاعتماد)');
  }
  if (record.recordType === 'definition' && !P.inList(record.definitionType, P.DEFINITION_TYPE)) {
    push('DEFINITION_TYPE', 'نوع تعريف غير صالح');
  }
  if (record.recordType === 'definition' && record.definitionType === 'quotation' && !record.attributionText) {
    push('QUOTATION_ATTRIBUTION', 'اقتباس بلا إسناد');
  }

  /* البوابات الثلاث */
  if (!P.inList(record.contentStatus, P.PUBLIC_STATUS)) {
    push('NOT_ACADEMICALLY_APPROVED', 'حالة المحتوى: ' + record.contentStatus + ' (يلزم approved أو demo-approved)');
  }
  if (P.BLOCKED_RIGHTS.indexOf(record.rightsStatus) > -1 || P.isUnresolved(record.rightsStatus)) {
    push('RIGHTS_BLOCKED', 'حقوق غير محسومة أو محجوبة: ' + (record.rightsStatus || 'غير محددة'));
  }
  if (record.usagePolicy !== 'public_runtime') {
    push('USAGE_NOT_PUBLIC', 'سياسة الاستخدام: ' + record.usagePolicy);
  }

  const studio = record._studio || {};
  if (studio.selfReview === true) push('SELF_REVIEW', 'مراجعة ذاتية: لا يُعتمد بدون مراجع مستقل');
  if (studio.ocr === true && studio.ocrVerified !== true) push('OCR_UNVERIFIED', 'نص مستخرج من صورة لم يُصحّح بشريًا');

  /* الاعتماد يجب أن يطابق نسخة المحتوى الحالية */
  if (record.contentStatus === 'approved') {
    const decisions = ctx.decisionsOf ? ctx.decisionsOf(record.id) : null;
    if (!decisions) {
      push('APPROVAL_UNAUDITED', 'سجل «approved» بلا قرار مراجعة مسجّل في السجل التدقيقي');
    } else {
      const hash = ctx.hashOf ? ctx.hashOf(record) : null;
      if (decisions.academic && decisions.academic.recordHash && hash && decisions.academic.recordHash !== hash) {
        push('APPROVAL_STALE', 'اعتماد أكاديمي لا يطابق نسخة المحتوى الحالية');
      }
      if (decisions.academic && decisions.academic.decision !== 'approve') {
        push('APPROVAL_DENIED', 'آخر قرار أكاديمي ليس اعتمادًا: ' + decisions.academic.decision);
      }
      if (!decisions.academic) push('APPROVAL_UNAUDITED', 'لا قرار أكاديمي مسجّل لهذه النسخة');
      if (!decisions.rights) push('RIGHTS_UNAUDITED', 'سجل «approved» بلا قرار حقوق مسجّل');
    }
  }

  return out;
}

function isBlocked(record, ctx) {
  return blockersFor(record, ctx).length > 0;
}

function exportable(record, ctx) {
  return blockersFor(record, ctx).length === 0;
}

module.exports = { policy, context, blockersFor, isBlocked, exportable, isPrivateBound, missingEvidence, CLAIM_TYPES };
