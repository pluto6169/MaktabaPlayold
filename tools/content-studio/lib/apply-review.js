/* ============================================================
   Content Studio — Review decisions (shared by CLI and UI)
   بوابة أكاديمية وبوابة حقوق منفصلتان، مع سجل تدقيقي واحد.
   ============================================================ */
'use strict';

const { nowIso } = require('./cli');
const studio = require('./studio');
const { context, blockersFor, policy } = require('./gates');

const ACADEMIC_DECISIONS = ['approve', 'reject', 'request_changes'];
const RIGHTS_DECISIONS = ['approve', 'approve_private', 'deny', 'need_info'];
const PUBLIC_RIGHTS = ['original', 'licensed', 'public_domain', 'synthetic_public_domain'];
const RESOLVED_BY_GATE = [
  'NOT_ACADEMICALLY_APPROVED', 'RIGHTS_BLOCKED', 'USAGE_NOT_PUBLIC',
  'APPROVAL_UNAUDITED', 'APPROVAL_STALE', 'APPROVAL_DENIED', 'RIGHTS_UNAUDITED'
];

function evidenceList(record) {
  return (record.evidenceRefs || []).map(ref => {
    const loc = ref.locator || {};
    const where = [loc.section, loc.field, loc.chapter, loc.page].filter(Boolean).join(' / ');
    return ref.sourceId + (where ? '#' + where : '');
  });
}

function prerequisites(record, ctx) {
  return blockersFor(record, ctx).filter(b => RESOLVED_BY_GATE.indexOf(b.code) < 0 && b.code !== 'SELF_REVIEW');
}

function apply(ws, params) {
  const p = params || {};
  const id = String(p.id || '').trim();
  const record = ws.records[id];
  if (!record) return { ok: false, status: 404, message: 'سجل غير موجود: ' + id };
  if (!p.actor) return { ok: false, status: 400, message: 'مطلوب actor' };
  if (!p.note || !String(p.note).trim()) return { ok: false, status: 400, message: 'القرار يحتاج تبريرًا (note)' };

  const config = studio.loadConfig();
  const P = policy();
  const ctx = context(ws, config, { decisionsOf: studio.latestDecisions, hashOf: studio.recordHash });
  const decision = String(p.decision || '');
  const note = String(p.note).trim();

  const before = {
    contentStatus: record.contentStatus,
    rightsStatus: record.rightsStatus,
    usagePolicy: record.usagePolicy,
    version: record.version,
    hash: studio.recordHash(record)
  };

  if (decision === 'retire') {
    if (p.role !== 'publisher') return { ok: false, status: 403, message: 'الإحالة للتقاعد تتطلب دور publisher' };
    record.contentStatus = 'retired';
    const entry = studio.audit({
      action: 'retire', gate: 'lifecycle', decision: 'retire', note,
      recordId: id, recordType: record.recordType, actor: p.actor, role: 'publisher',
      recordVersion: record.version, recordHash: studio.recordHash(record), previousHash: before.hash,
      from: before, to: { contentStatus: 'retired', rightsStatus: record.rightsStatus, usagePolicy: record.usagePolicy },
      evidenceReviewed: evidenceList(record)
    });
    ws.records[id] = record;
    studio.saveWorkspace(ws);
    return { ok: true, status: 200, message: 'أُحيل السجل إلى retired', audit: entry, record };
  }

  const gate = String(p.gate || '');
  if (gate !== 'academic' && gate !== 'rights') return { ok: false, status: 400, message: 'gate يجب أن يكون academic أو rights' };
  if (p.role !== (gate === 'academic' ? 'academic' : 'rights')) {
    return { ok: false, status: 403, message: 'البوابة ' + gate + ' تتطلب دور ' + (gate === 'academic' ? 'academic' : 'rights') };
  }
  const allowed = gate === 'academic' ? ACADEMIC_DECISIONS : RIGHTS_DECISIONS;
  if (allowed.indexOf(decision) < 0) {
    return { ok: false, status: 400, message: 'قرار غير صالح: ' + decision + ' (المسموح: ' + allowed.join('|') + ')' };
  }

  if (decision === 'approve') {
    const prereq = prerequisites(record, ctx);
    if (prereq.length) {
      return { ok: false, status: 409, message: 'متطلبات غير مكتملة', blockers: prereq };
    }
  }

  if (gate === 'rights' && decision === 'approve' && PUBLIC_RIGHTS.indexOf(String(p.rights || '')) < 0) {
    return { ok: false, status: 400, message: 'يلزم --rights من: ' + PUBLIC_RIGHTS.join('|') };
  }

  const author = (record._studio && record._studio.author) || '';
  const selfReview = !!author && author === p.actor && gate === 'academic';
  const allowSelf = !!p.allowSelfReview || !!(config.policy && config.policy.allowSelfReview);
  const independentRequired = !!(config.policy && config.policy.requireIndependentAcademicReview);

  const next = JSON.parse(JSON.stringify(record));

  if (selfReview && independentRequired && !allowSelf) {
    next._studio = Object.assign({}, next._studio || {}, { selfReview: true });
    if (next.contentStatus === 'approved') next.contentStatus = 'draft';
    else if (next.contentStatus !== 'rejected') next.contentStatus = 'review';
    const entry = studio.audit({
      action: 'review', gate, decision: 'self_review_blocked', note,
      recordId: id, recordType: record.recordType, actor: p.actor, role: p.role,
      recordVersion: record.version, recordHash: before.hash,
      from: before, to: { contentStatus: next.contentStatus, rightsStatus: next.rightsStatus, usagePolicy: next.usagePolicy },
      evidenceReviewed: evidenceList(record), selfReview: true, deferred: true
    });
    ws.records[id] = next;
    studio.saveWorkspace(ws);
    return {
      ok: true, status: 200, deferred: true, selfReview: true,
      message: 'مراجعة ذاتية: سُجّل القرار وبقي السجل غير مؤهل للنشر',
      audit: entry, record: next
    };
  }

  if (gate === 'academic') {
    if (decision === 'approve') {
      next.contentStatus = 'approved';
      next.review = { reviewer: p.actor, reviewedAt: nowIso(), decisionNote: note };
      next._studio = Object.assign({}, next._studio || {}, { academicReviewer: p.actor });
      if (selfReview) next._studio.selfReview = true;
      else delete next._studio.selfReview;
    } else if (decision === 'reject') {
      next.contentStatus = 'rejected';
      next.review = { reviewer: p.actor, reviewedAt: nowIso(), decisionNote: note };
    } else {
      next.contentStatus = 'draft';
      next.review = { reviewer: p.actor, reviewedAt: nowIso(), decisionNote: note };
    }
  } else if (decision === 'approve') {
    next.rightsStatus = String(p.rights);
    next.usagePolicy = 'public_runtime';
    next._studio = Object.assign({}, next._studio || {}, { rightsReviewer: p.actor });
  } else if (decision === 'approve_private') {
    const rights = String(p.rights || next.rightsStatus || '');
    if (P.inList(rights, P.RIGHTS_STATUS)) next.rightsStatus = rights;
    next.usagePolicy = 'private_review';
  } else if (decision === 'deny') {
    next.usagePolicy = 'blocked';
  }

  const entry = studio.audit({
    action: 'review', gate, decision, note,
    recordId: id, recordType: record.recordType, actor: p.actor, role: p.role,
    recordVersion: next.version, recordHash: studio.recordHash(next), previousHash: before.hash,
    from: before, to: { contentStatus: next.contentStatus, rightsStatus: next.rightsStatus, usagePolicy: next.usagePolicy },
    evidenceReviewed: evidenceList(record), selfReview
  });

  ws.records[id] = next;
  studio.saveWorkspace(ws);

  const after = blockersFor(next, context(ws, config, { decisionsOf: studio.latestDecisions, hashOf: studio.recordHash }));
  return {
    ok: true, status: 200, message: 'سُجّل القرار', audit: entry, record: next,
    remaining: after.map(b => b.code), exportable: after.length === 0
  };
}

module.exports = { apply, prerequisites, evidenceList, ACADEMIC_DECISIONS, RIGHTS_DECISIONS, PUBLIC_RIGHTS };
