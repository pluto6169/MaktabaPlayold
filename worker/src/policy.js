/* ============================================================
   MaktabaPlay Worker — Content Policy (نسخة الخادم)
   مرآة صريحة لـ assets/js/content/content-policy.js.
   أي تغيير في السياسة يجب أن يحدث في الملفين معًا، والاختبارات
   tools/test-integration.js تتحقق من تطابق القوائم.
   ============================================================ */

export const CONTENT_STATUS = ['candidate', 'draft', 'review', 'approved', 'rejected', 'retired', 'demo-approved'];
export const RIGHTS_STATUS = ['unknown', 'original', 'licensed', 'public_domain', 'restricted', 'permission_required', 'synthetic_public_domain'];
export const USAGE_POLICY = ['public_runtime', 'private_review', 'local_only', 'blocked'];
export const RELATION_STATUS = ['documented', 'inferred', 'unverified'];
export const RELATION_TYPE = ['broader', 'narrower', 'related', 'see_also', 'add_instruction'];
export const RECORD_TYPE = ['concept', 'term', 'definition', 'fact', 'rule', 'example', 'scenario', 'relation', 'objective', 'skill', 'classification'];
export const DEFINITION_TYPE = ['original', 'paraphrase', 'quotation'];
export const BLOOM = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];

export const PUBLIC_STATUS = ['approved', 'demo-approved'];
export const BLOCKED_RIGHTS = ['unknown', 'restricted', 'permission_required'];
export const ELIGIBLE_RIGHTS = ['original', 'licensed', 'public_domain', 'synthetic_public_domain'];

const PRIVATE_MARKERS = /private-classification|data\/private|private_root/i;

/* سجلات تُقرّر معلومة خارجية: لا تُنشر بمجرد status=approved،
   بل يلزم دليل مرجعي أو إعلان تأليف أصلي صريح. */
export const CLAIM_TYPES = ['fact', 'definition', 'rule', 'example', 'scenario'];

function hasAttribution(record) {
  return !!(record && (record.attribution || (record.content && record.content.author)));
}

export function hasEvidence(record) {
  const refs = record && record.evidenceRefs;
  return Array.isArray(refs) && refs.some(ref => ref && ref.sourceId);
}

export function inList(value, list) {
  if (value === null || value === undefined) return false;
  return list.indexOf(String(value).trim()) > -1;
}

export function isUnresolved(value) {
  if (value === null || value === undefined) return true;
  const s = String(value).trim();
  return s === '' || s === 'TBD' || s === 'TODO' || s === 'unknown' || s === 'N/A' || s === '؟';
}

export function isPrivateBound(record) {
  if (!record) return false;
  try {
    if (PRIVATE_MARKERS.test(JSON.stringify(record))) return true;
  } catch (e) { return true; }
  if (record._studio && record._studio.dataset === 'private') return true;
  if (record.private === true) return true;
  return false;
}

export function isPublicEligible(record) {
  if (!record) return false;
  const status = record.contentStatus || record.content_status || record.review_status;
  const rights = record.rightsStatus || record.rights_status;
  const usage = record.usagePolicy || record.usage_policy || 'public_runtime';
  if (!inList(status, PUBLIC_STATUS)) return false;
  if (!inList(usage, ['public_runtime'])) return false;
  if (!inList(rights, ELIGIBLE_RIGHTS)) return false;
  if (inList(rights, BLOCKED_RIGHTS) || isUnresolved(rights)) return false;
  if (isPrivateBound(record)) return false;
  /* رواية علمية بلا دليل ولا إعلان تأليف: غير قابلة للنشر */
  if (inList(record.recordType || record.record_type, CLAIM_TYPES)
      && !hasEvidence(record) && !hasAttribution(record)) return false;
  return true;
}

export function reason(record) {
  if (!record) return 'سجل غير موجود';
  const status = record.contentStatus || record.content_status || record.review_status;
  const rights = record.rightsStatus || record.rights_status;
  const usage = record.usagePolicy || record.usage_policy || 'public_runtime';
  if (isPrivateBound(record)) return 'مرتبط بالأرشيف الخاص';
  if (usage !== 'public_runtime') return 'سياسة الاستخدام: ' + usage;
  if (!inList(status, PUBLIC_STATUS)) return 'حالة المحتوى: ' + (status || 'غير محددة');
  if (isUnresolved(rights)) return 'حقوق غير محسومة';
  if (inList(rights, BLOCKED_RIGHTS)) return 'حقوق محجوبة: ' + rights;
  if (!inList(rights, ELIGIBLE_RIGHTS)) return 'حقوق غير معتمدة للتشغيل: ' + rights;
  if (inList(record.recordType || record.record_type, CLAIM_TYPES)
      && !hasEvidence(record) && !hasAttribution(record)) return 'معلومة بلا مرجع دليل أو إعلان تأليف';
  return 'مؤهل';
}
