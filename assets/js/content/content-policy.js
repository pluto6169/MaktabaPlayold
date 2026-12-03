/* ============================================================
   MaktabaPlay — Content Policy
   الحالات المسموحة وقواعد الأهلية للنشر والتشغيل.
   الاعتماد الأكاديمي (contentStatus) والحقوق (rightsStatus) بُعدان
   مستقلان، وسياسة الاستخدام (usagePolicy) بُعد ثالث.
   ============================================================ */
(function () {
  'use strict';

  const CONTENT_STATUS = ['candidate', 'draft', 'review', 'approved', 'rejected', 'retired', 'demo-approved'];
  const RIGHTS_STATUS = ['unknown', 'original', 'licensed', 'public_domain', 'restricted', 'permission_required', 'synthetic_public_domain'];
  const USAGE_POLICY = ['public_runtime', 'private_review', 'local_only', 'blocked'];
  const RELATION_STATUS = ['documented', 'inferred', 'unverified'];
  const RECORD_TYPE = ['concept', 'term', 'definition', 'fact', 'rule', 'example', 'scenario', 'relation', 'objective', 'skill', 'classification'];
  const DEFINITION_TYPE = ['original', 'paraphrase', 'quotation'];
  const BLOOM = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];
  const RELATION_TYPE = ['broader', 'narrower', 'related', 'see_also', 'add_instruction'];

  /* الحالات الأكاديمية التي يجوز أن تظهر في لعبة عامة */
  const PUBLIC_STATUS = ['approved', 'demo-approved'];
  /* الحقوق التي تُحجب عن التشغيل العام */
  const BLOCKED_RIGHTS = ['unknown', 'restricted', 'permission_required'];
  /* الحقوق المسموح بها للتشغيل العام: قائمة سماح صريحة، لا «كل ما ليس محجوبًا».
     قيمة حقوق عشوائية غير معروفة لا تجعل سجلًا مؤهلًا. */
  const ELIGIBLE_RIGHTS = ['original', 'licensed', 'public_domain', 'synthetic_public_domain'];

  function inList(value, list) {
    if (value === null || value === undefined) return false;
    return list.indexOf(String(value).trim()) > -1;
  }

  function isKnownRights(value) {
    return inList(value, RIGHTS_STATUS);
  }

  function isKnownStatus(value) {
    return inList(value, CONTENT_STATUS);
  }

  function isKnownUsage(value) {
    return inList(value, USAGE_POLICY);
  }

  /* حالة السجلات الاصطناعية (تمارين مولّدة): تُعلن هنا مرة واحدة
     بدل كتابة «demo-approved» مبعثرة داخل المولّدات. */
  function syntheticEligibility() {
    return {
      contentStatus: 'demo-approved',
      rightsStatus: 'synthetic_public_domain',
      usagePolicy: 'public_runtime'
    };
  }

  /* أثر الأرشيف الخاص: أي سجل مرتبط به غير مؤهل للنشر العام،
     حتى لو حمل demo-approved وpublic_runtime. */
  const PRIVATE_MARKERS = /private-classification|data\/private|private_root/i;

  function isPrivateBound(record) {
    if (!record) return false;
    try {
      if (PRIVATE_MARKERS.test(JSON.stringify(record))) return true;
    } catch (e) { return true; }
    if (record._studio && record._studio.dataset === 'private') return true;
    if (record.private === true) return true;
    return false;
  }

  /* سجلات تُقرّر معلومة خارجية: لا تُنشر بمجرد status=approved،
     بل يلزم دليل مرجعي أو إعلان تأليف أصلي صريح. */
  const CLAIM_TYPES = ['fact', 'definition', 'rule', 'example', 'scenario'];

  function hasAttribution(record) {
    return !!(record && (record.attribution || (record.content && record.content.author)));
  }

  function hasEvidence(record) {
    const refs = record && record.evidenceRefs;
    return Array.isArray(refs) && refs.some(ref => ref && ref.sourceId);
  }

  /* قيمة غائبة أو نصية «غير محسومة» */
  function isUnresolved(value) {
    if (value === null || value === undefined) return true;
    const s = String(value).trim();
    return s === '' || s === 'TBD' || s === 'TODO' || s === 'unknown' || s === 'N/A' || s === '؟';
  }

  /* أهلية التشغيل العام: الاعتماد والحقوق والسياسة معًا.
     شروط صريحة: الحالة داخل PUBLIC_STATUS، الحقوق داخل ELIGIBLE_RIGHTS،
     وسياسة الاستخدام public_runtime. الحقوق الغائبة أو غير المعروفة تُستبعد. */
  function isPublicEligible(record) {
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

  /* سجل «معتمد» بلا مراجع أو بمراجع وهمية غير مقبول */
  function hasFinalApprovalPlaceholder(record) {
    if (!record || record.contentStatus !== 'approved') return false;
    const review = record.review || {};
    return isUnresolved(review.reviewer) || isUnresolved(review.reviewedAt);
  }

  function reason(record) {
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

  const policy = {
    CONTENT_STATUS,
    RIGHTS_STATUS,
    USAGE_POLICY,
    RELATION_STATUS,
    RELATION_TYPE,
    RECORD_TYPE,
    DEFINITION_TYPE,
    BLOOM,
    PUBLIC_STATUS,
    BLOCKED_RIGHTS,
    ELIGIBLE_RIGHTS,
    inList,
    isUnresolved,
    isKnownRights,
    isKnownStatus,
    isKnownUsage,
    isPrivateBound,
    CLAIM_TYPES,
    hasEvidence,
    hasAttribution,
    PRIVATE_MARKERS,
    syntheticEligibility,
    isPublicEligible,
    hasFinalApprovalPlaceholder,
    reason
  };

  if (typeof window !== 'undefined') window.MPContentPolicy = policy;
  if (typeof module !== 'undefined' && module.exports) module.exports = policy;
})();
