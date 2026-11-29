/* ============================================================
   MaktabaPlay — Data Validator
   فحص بنية الحزم وسلامتها. لا يعتمد شيئًا ولا يعدّل بيانات.
   ============================================================ */
(function () {
  'use strict';

  const ALLOWED_TYPES = [
    'standard_decimal',
    'auxiliary_or_table_fragment',
    'extended_numeric',
    'nonstandard_unclassified',
    'arabic_suffix_or_local_notation'
  ];

  function validateCore(pkg) {
    const errors = [];
    const warnings = [];
    const records = (pkg && pkg.records) || [];
    const seen = new Set();

    records.forEach((r, i) => {
      if (!r || typeof r !== 'object') { errors.push('سجل غير صالح في الموضع ' + i); return; }
      if (!r.id) errors.push('سجل بلا id في الموضع ' + i);
      else if (seen.has(r.id)) errors.push('id مكرر: ' + r.id);
      else seen.add(r.id);
      if (!r.topic) warnings.push('سجل بلا عنوان: ' + (r.id || i));
      if (!r.classification) errors.push('سجل بلا تصنيف: ' + (r.id || i));
      if (r.classification_type && ALLOWED_TYPES.indexOf(r.classification_type) < 0) {
        warnings.push('نوع تصنيف غير معروف: ' + r.classification_type + ' في ' + r.id);
      }
      if (r.review_status && r.review_status !== 'approved' && r.review_status !== 'demo-approved') {
        warnings.push('سجل غير معتمد (لن يُستخدم في التوليد): ' + r.id);
      }
    });

    const declared = pkg && pkg.metadata && pkg.metadata.record_count;
    if (typeof declared === 'number' && declared !== records.length) {
      errors.push('عدد السجلات المعلن ' + declared + ' لا يساوي الفعلي ' + records.length);
    }

    /* التكرار في الأكواد مسموح ومقصود: نتحقق فقط أن كل رمز له >=1 وكل سجله محفوظ */
    const byCode = new Map();
    records.forEach(r => {
      if (!r.classification) return;
      if (!byCode.has(r.classification)) byCode.set(r.classification, []);
      byCode.get(r.classification).push(r.id);
    });
    const duplicateGroups = Array.from(byCode.entries()).filter(([, ids]) => ids.length > 1);

    return {
      ok: errors.length === 0,
      errors,
      warnings: warnings.slice(0, 50),
      stats: { records: records.length, uniqueIds: seen.size, codes: byCode.size, duplicateGroups: duplicateGroups.length }
    };
  }

  function validateCandidates(pkg, label) {
    const errors = [];
    const records = (pkg && pkg.records) || [];
    records.forEach((r, i) => {
      if (!r.id) errors.push((label || 'record') + ' بلا id في الموضع ' + i);
      if (r.content_status && r.content_status !== 'candidate') {
        errors.push('عنصر مرشح بحالة غير متوقعة: ' + r.id);
      }
    });
    return { ok: errors.length === 0, errors, count: records.length };
  }

  function validateQuestionBank(pkg) {
    const questions = (pkg && pkg.questions) || [];
    const approved = questions.filter(q => q.status === 'approved');
    return {
      ok: approved.length === questions.length,
      count: questions.length,
      approved: approved.length,
      note: 'بنك الأسئلة ليس مصدر اللعب؛ التوليد من القوالب.'
    };
  }

  window.MPDataValidator = { validateCore, validateCandidates, validateQuestionBank, ALLOWED_TYPES };
})();
