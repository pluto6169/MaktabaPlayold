/* ============================================================
   MaktabaPlay — Content Validator
   فحص بنيوي وأكاديمي وحقوقي لحزم المعرفة. لا يعتمد شيئًا ولا يعدّل.
   يعمل في المتصفح وفي Node (tools/validate-knowledge.js).
   ============================================================ */
(function () {
  'use strict';

  const P = window.MPContentPolicy;
  const IDX = window.MPContentIndex;

  function validateBundle(bundle) {
    const b = bundle || {};
    const packages = b.packages || {};
    const concepts = b.concepts || [];
    const sources = b.sources || {};
    const classification = b.classificationRecords || [];
    const errors = [];
    const warnings = [];
    const seen = new Map();
    const conceptIds = new Set(concepts.map(c => String(c.id)));
    const skillIds = new Set((packages.skills || []).map(s => String(s.id)));
    const objectiveIds = new Set((packages.objectives || []).map(o => String(o.id)));
    const recordIds = new Set();

    const addError = (msg) => errors.push(msg);
    const addWarning = (msg) => warnings.push(msg);

    Object.keys(packages).forEach(type => {
      (packages[type] || []).forEach((record, i) => {
        const label = type + '[' + i + ']';
        if (!record || typeof record !== 'object') { addError(label + ': سجل غير صالح'); return; }
        if (!record.id) { addError(label + ': بلا معرّف'); return; }

        if (seen.has(record.id)) addError('معرّف مكرر: ' + record.id + ' (' + seen.get(record.id) + ' و' + type + ')');
        else seen.set(record.id, type);
        recordIds.add(String(record.id));

        if (record.recordType !== type.replace(/s$/, '')) {
          /* أسماء الحزم جمع، وأنواع السجلات مفردة */
          const singular = { definitions: 'definition', relations: 'relation', skills: 'skill', objectives: 'objective' }[type] || type;
          if (record.recordType !== singular) {
            addError(record.id + ': recordType «' + record.recordType + '» لا يوافق حزمة ' + type);
          }
        }
        if (!P.inList(record.recordType, P.RECORD_TYPE)) addError(record.id + ': نوع سجل غير معروف ' + record.recordType);
        if (!P.inList(record.contentStatus, P.CONTENT_STATUS)) addError(record.id + ': حالة محتوى غير صالحة ' + record.contentStatus);
        if (!P.inList(record.rightsStatus, P.RIGHTS_STATUS)) addError(record.id + ': حالة حقوق غير صالحة ' + record.rightsStatus);
        if (!P.inList(record.usagePolicy, P.USAGE_POLICY)) addError(record.id + ': سياسة استخدام غير صالحة ' + record.usagePolicy);
        if (P.hasFinalApprovalPlaceholder(record)) {
          addError(record.id + ': سجل «approved» بلا مراجع/تاريخ مراجعة حقيقي');
        }
        if (!record.language) addWarning(record.id + ': بلا لغة');
        if (!record.domain) addWarning(record.id + ': بلا مجال');

        (record.conceptIds || []).forEach(cid => {
          if (!conceptIds.has(String(cid))) addError(record.id + ': مفهوم غير معروف ' + cid);
        });
        (record.skillIds || []).forEach(sid => {
          if (!skillIds.has(String(sid))) addError(record.id + ': مهارة غير معروفة ' + sid);
        });

        (record.evidenceRefs || []).forEach(ref => {
          if (!ref || !ref.sourceId) { addError(record.id + ': مرجع دليل بلا sourceId'); return; }
          if (!sources[ref.sourceId]) addError(record.id + ': مصدر غير معروف ' + ref.sourceId);
          if (P.inList(record.contentStatus, ['approved']) && !ref.locator) {
            addWarning(record.id + ': سجل معتمد بمرجع بلا موضع محدد');
          }
        });

        /* كل نوع له شروطه */
        if (record.recordType === 'fact' && P.inList(record.contentStatus, ['approved', 'demo-approved'])
          && (!Array.isArray(record.evidenceRefs) || !record.evidenceRefs.length)) {
          addError(record.id + ': حقيقة متاحة للعب بلا مرجع دليل');
        }
        if (record.recordType === 'definition') {
          if (!P.inList(record.definitionType, P.DEFINITION_TYPE)) addError(record.id + ': نوع تعريف غير صالح');
          if (record.definitionType === 'quotation') {
            if (!record.attributionText) addError(record.id + ': اقتباس بلا نص إسناد');
            if (record.rightsStatus !== 'licensed' && record.rightsStatus !== 'public_domain') {
              addError(record.id + ': اقتباس بحقوق لا تسمح به (' + record.rightsStatus + ')');
            }
          }
        }
        if (record.recordType === 'rule') {
          if (P.inList(record.contentStatus, ['approved']) && P.isUnresolved(record.scope)) {
            addError(record.id + ': قاعدة معتمدة بلا نطاق محدد');
          }
          if (record.exceptions !== undefined && !Array.isArray(record.exceptions)) {
            addError(record.id + ': استثناءات القاعدة يجب أن تكون مصفوفة');
          }
        }
        if (record.recordType === 'example') {
          const d = record.demonstrates || {};
          if (!d.type || !d.id) addError(record.id + ': مثال لا يحدد ما يمثّله');
          else if (d.type === 'rule' && !recordIds.has(String(d.id)) && !seen.has(String(d.id))) {
            /* قد يأتي المثال قبل القاعدة في ترتيب التحميل؛ يُفحص بعد المرور */
            record.__demonstratesPending = String(d.id);
          }
        }
        if (record.recordType === 'objective') {
          if (!P.inList(record.bloomLevel, P.BLOOM)) addError(record.id + ': مستوى بلوم غير معروف ' + record.bloomLevel);
          if (P.isUnresolved(record.assessment)) addWarning(record.id + ': هدف بلا أداة قياس');
        }
        if (record.recordType === 'relation') {
          if (!P.inList(record.relationType, P.RELATION_TYPE)) addError(record.id + ': نوع علاقة غير معروف ' + record.relationType);
          if (!P.inList(record.relationStatus, P.RELATION_STATUS)) addError(record.id + ': حالة علاقة غير صالحة ' + record.relationStatus);
          if (record.relationStatus === 'inferred' && !record.inferenceMethod) {
            addError(record.id + ': علاقة مستنتجة بلا طريقة استدلال');
          }
          if (record.relationStatus === 'documented' && (!record.evidenceRefs || !record.evidenceRefs.length)) {
            addError(record.id + ': علاقة موثّقة بلا دليل');
          }
          if (record.relationStatus !== 'documented' && record.confidence === 1) {
            addWarning(record.id + ': ثقة 1.0 على علاقة غير موثّقة');
          }
        }
        if (record.usagePolicy === 'public_runtime') {
          const blob = JSON.stringify(record);
          if (/private-classification|private_root|private\/01-core/i.test(blob)) {
            addError(record.id + ': سجل عام يشير إلى الأرشيف الخاص');
          }
        }
      });
    });

    const knownCodes = Array.from(new Set(classification.map(r => String(r.classification)).filter(Boolean)));
    const broken = IDX ? IDX.relationEndpoints(packages.relations || [], Array.from(recordIds), knownCodes) : [];
    broken.forEach(row => addError('علاقة بطرف غير موجود: ' + row.id + ' (' + row.fromId + ' → ' + row.toId + ')'));

    /* أمثلة تشير إلى قواعد/مفاهيم غير موجودة */
    (packages.examples || []).forEach(record => {
      const d = record.demonstrates || {};
      if (!d.id) return;
      if (d.type === 'rule' && !recordIds.has(String(d.id))) addError(record.id + ': يشير إلى قاعدة غير موجودة ' + d.id);
      if (d.type === 'concept' && !conceptIds.has(String(d.id))) addError(record.id + ': يشير إلى مفهوم غير موجود ' + d.id);
      if (d.type === 'fact' && !recordIds.has(String(d.id))) addError(record.id + ': يشير إلى حقيقة غير موجودة ' + d.id);
    });

    /* الخصوصية والاصطناعية */
    if (b.classificationMeta) {
      if (b.classificationMeta.synthetic !== true) {
        addWarning('حزمة التصنيف العامة لم تُعلن اصطناعية — راجع الحقوق');
      }
      classification.forEach(r => {
        if (r.source_id === 'fixture-synthetic' && r.rightsStatus && r.rightsStatus !== 'synthetic_public_domain') {
          addWarning(r.id + ': بيانات اصطناعية بحقوق معلنة ' + r.rightsStatus);
        }
      });
    }

    const all = Object.keys(packages).reduce((acc, k) => acc.concat(packages[k]), []);
    const stats = {
      records: all.length,
      byType: {},
      byStatus: {},
      byRights: {},
      byDomain: {},
      missingEvidence: 0,
      inferredRelations: 0,
      documentedRelations: 0,
      unverifiedRelations: 0,
      eligible: 0
    };
    all.forEach(r => {
      stats.byType[r.recordType] = (stats.byType[r.recordType] || 0) + 1;
      stats.byStatus[r.contentStatus] = (stats.byStatus[r.contentStatus] || 0) + 1;
      stats.byRights[r.rightsStatus] = (stats.byRights[r.rightsStatus] || 0) + 1;
      stats.byDomain[r.domain || 'unknown'] = (stats.byDomain[r.domain || 'unknown'] || 0) + 1;
      if (!r.evidenceRefs || !r.evidenceRefs.length) stats.missingEvidence += 1;
      if (r.relationStatus === 'inferred') stats.inferredRelations += 1;
      if (r.relationStatus === 'documented') stats.documentedRelations += 1;
      if (r.relationStatus === 'unverified') stats.unverifiedRelations += 1;
      if (P.isPublicEligible(r)) stats.eligible += 1;
    });
    delete stats.byType.undefined;

    return {
      ok: errors.length === 0,
      errors,
      warnings: warnings.slice(0, 80),
      stats,
      objectiveIds: Array.from(objectiveIds)
    };
  }

  const api = { validateBundle };
  if (typeof window !== 'undefined') window.MPContentValidator = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
