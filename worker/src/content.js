/* ============================================================
   MaktabaPlay Worker — Scientific Content
   إنشاء/تعديل/مراجعة/اعتماد سجلات المعرفة، وسجل النسخ،
   وPublic Content API للسجلات المؤهلة فقط.
   الحالات والحقوق وسياسة الاستخدام تتبع worker/src/policy.js.
   ============================================================ */

import { nowIso, randomToken, safeText, clampInt } from './http.js';
import { audit } from './audit.js';
import {
  CONTENT_STATUS, RIGHTS_STATUS, USAGE_POLICY, RECORD_TYPE,
  PUBLIC_STATUS, isPublicEligible, reason
} from './policy.js';

const CREATABLE_STATUS = ['draft', 'candidate', 'review'];
const UPDATE_STATUS = ['draft', 'candidate', 'review', 'rejected', 'retired'];
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,119}$/;
const LANG_RE = /^[A-Za-z]{2}(-[A-Za-z]{2,8})?$/;

function parseJson(value, fallback) {
  try { return JSON.parse(value); } catch (e) { return fallback; }
}

export function rowToRecord(row) {
  const content = parseJson(row.content_json, {});
  const record = Object.assign({}, content, {
    id: row.id,
    recordType: row.record_type,
    language: row.language,
    domain: row.domain || null,
    contentStatus: row.content_status,
    rightsStatus: row.rights_status,
    usagePolicy: row.usage_policy,
    version: Number(row.version) || 1,
    evidenceRefs: parseJson(row.sources_json, []),
    review: {
      reviewer: row.review_reviewer || null,
      reviewedAt: row.review_reviewed_at || null,
      decisionNote: row.review_note || null
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at || null
  });
  if (!record.content || typeof record.content !== 'object') {
    record.content = { text: record.content || '' };
  }
  return record;
}

function withDiagnostics(record) {
  return Object.assign({}, record, {
    eligible: isPublicEligible(record),
    eligibilityReason: reason(record)
  });
}

function validateBase(input, { partial }) {
  const errors = [];
  const out = {};
  const has = key => Object.prototype.hasOwnProperty.call(input, key);

  if (!partial || has('recordType')) {
    const type = String(input.recordType || input.record_type || '').trim();
    if (RECORD_TYPE.indexOf(type) < 0) errors.push('record_type');
    out.recordType = type;
  }
  if (!partial || has('language')) {
    const lang = String(input.language || 'ar').trim();
    if (!LANG_RE.test(lang)) errors.push('language');
    out.language = lang;
  }
  if (!partial || has('domain')) {
    const domain = input.domain == null ? null : safeText(input.domain, 60) || null;
    out.domain = domain;
  }
  if (!partial || has('content')) {
    if (!input.content || typeof input.content !== 'object' || Array.isArray(input.content)) errors.push('content');
    else out.content = input.content;
  }
  if (has('evidenceRefs') || has('sources')) {
    const refs = input.evidenceRefs != null ? input.evidenceRefs : input.sources;
    if (!Array.isArray(refs)) errors.push('evidence_refs');
    else {
      out.evidenceRefs = refs.slice(0, 20).map(ref => {
        const r = ref && typeof ref === 'object' ? ref : {};
        return {
          sourceId: safeText(r.sourceId, 120),
          locator: r.locator && typeof r.locator === 'object' ? r.locator : null,
          locatorKnown: !!r.locatorKnown,
          title: r.title ? safeText(r.title, 300) : undefined,
          url: r.url ? safeText(r.url, 500) : undefined
        };
      });
    }
  }
  if (has('contentStatus') || has('status')) {
    const status = String(input.contentStatus || input.status || '').trim();
    if (CREATABLE_STATUS.indexOf(status) < 0 && UPDATE_STATUS.indexOf(status) < 0) errors.push('content_status');
    out.contentStatus = status;
  }
  if (has('rightsStatus') || has('rights')) {
    const rights = String(input.rightsStatus || input.rights || '').trim();
    if (RIGHTS_STATUS.indexOf(rights) < 0) errors.push('rights_status');
    out.rightsStatus = rights;
  }
  if (has('usagePolicy') || has('usage')) {
    const usage = String(input.usagePolicy || input.usage || '').trim();
    if (USAGE_POLICY.indexOf(usage) < 0) errors.push('usage_policy');
    out.usagePolicy = usage;
  }
  return { errors, value: out };
}

function buildRecord(row) {
  const record = rowToRecord(row);
  return withDiagnostics(record);
}

export async function listContent(env, params) {
  const page = clampInt(params.page, 1, 100000, 1);
  const limit = clampInt(params.limit, 1, 100, 25);
  const offset = (page - 1) * limit;
  const where = [];
  const args = [];

  if (params.type) { where.push('record_type = ?'); args.push(String(params.type)); }
  if (params.domain) { where.push('domain = ?'); args.push(String(params.domain)); }
  if (params.language) { where.push('language = ?'); args.push(String(params.language)); }
  if (params.status) { where.push('content_status = ?'); args.push(String(params.status)); }
  if (params.q) {
    where.push('(lower(id) LIKE ? OR lower(content_json) LIKE ?)');
    const q = '%' + String(params.q).toLowerCase().slice(0, 80) + '%';
    args.push(q, q);
  }
  const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';

  const totalRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM content_records' + clause)
    .bind(...args).first();
  const rows = await env.DB.prepare(
    'SELECT * FROM content_records' + clause + ' ORDER BY updated_at DESC LIMIT ? OFFSET ?'
  ).bind(...args, limit, offset).all();

  return {
    page, limit,
    total: totalRow ? Number(totalRow.n) : 0,
    records: (rows.results || []).map(buildRecord)
  };
}

export async function getContent(env, id) {
  const row = await env.DB.prepare('SELECT * FROM content_records WHERE id = ?').bind(String(id)).first();
  return row ? buildRecord(row) : null;
}

export async function createContent(env, admin, input) {
  const base = validateBase(input, { partial: false });
  if (base.errors.length) return { ok: false, status: 400, error: 'invalid_record', fields: base.errors };

  const rawId = input.id ? String(input.id).trim() : '';
  if (rawId && !ID_RE.test(rawId)) return { ok: false, status: 400, error: 'invalid_id' };
  const id = rawId || ('rec_' + base.value.recordType + '_' + randomToken(6));
  const existing = await env.DB.prepare('SELECT id FROM content_records WHERE id = ?').bind(id).first();
  if (existing) return { ok: false, status: 409, error: 'record_exists' };

  const now = nowIso();
  const status = base.value.contentStatus || 'draft';
  const rights = base.value.rightsStatus || 'unknown';
  const usage = base.value.usagePolicy || 'private_review';
  const record = Object.assign({
    id,
    version: 1,
    language: base.value.language,
    domain: base.value.domain,
    contentStatus: status,
    rightsStatus: rights,
    usagePolicy: usage,
    evidenceRefs: base.value.evidenceRefs || [],
    review: { reviewer: null, reviewedAt: null, decisionNote: null }
  }, { recordType: base.value.recordType, content: base.value.content });

  await env.DB.prepare(
    `INSERT INTO content_records
     (id, record_type, language, domain, content_json, sources_json, content_status,
      rights_status, usage_policy, version, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
  ).bind(
    id, record.recordType, record.language, record.domain,
    JSON.stringify(record), JSON.stringify(record.evidenceRefs),
    status, rights, usage, admin.username, admin.username, now, now
  ).run();

  await env.DB.prepare(
    `INSERT INTO content_revisions (record_id, version, snapshot_json, action, actor, created_at)
     VALUES (?, 1, ?, 'create', ?, ?)`
  ).bind(id, JSON.stringify(record), admin.username, now).run();

  await audit(env, admin.username, 'content.create', 'content_record', id, {
    recordType: record.recordType, status, rights
  });
  return { ok: true, record: await getContent(env, id) };
}

export async function updateContent(env, admin, id, input) {
  const row = await env.DB.prepare('SELECT * FROM content_records WHERE id = ?').bind(String(id)).first();
  if (!row) return { ok: false, status: 404, error: 'not_found' };
  const before = rowToRecord(row);

  /* الاعتماد قرار مراجعة مُسجَّل، لا حقلًا يُكتب من نموذج التعديل */
  if (String((input && (input.contentStatus || input.status)) || '') === 'approved') {
    return { ok: false, status: 409, error: 'use_review_endpoint' };
  }

  const base = validateBase(input, { partial: true });
  if (base.errors.length) return { ok: false, status: 400, error: 'invalid_record', fields: base.errors };
  if (base.value.contentStatus && base.value.contentStatus === 'approved') {
    return { ok: false, status: 409, error: 'use_review_endpoint' };
  }

  const merged = Object.assign({}, before, {
    language: base.value.language || before.language,
    domain: base.value.domain !== undefined ? base.value.domain : before.domain,
    content: base.value.content || before.content,
    evidenceRefs: base.value.evidenceRefs || before.evidenceRefs,
    rightsStatus: base.value.rightsStatus || before.rightsStatus,
    usagePolicy: base.value.usagePolicy || before.usagePolicy,
    contentStatus: base.value.contentStatus || before.contentStatus,
    version: Number(before.version) + 1,
    updatedAt: nowIso()
  });
  if (base.value.recordType) merged.recordType = base.value.recordType;

  await env.DB.prepare(
    `UPDATE content_records SET
       record_type = ?, language = ?, domain = ?, content_json = ?, sources_json = ?,
       content_status = ?, rights_status = ?, usage_policy = ?, version = ?,
       updated_by = ?, updated_at = ?
     WHERE id = ?`
  ).bind(
    merged.recordType, merged.language, merged.domain, JSON.stringify(merged),
    JSON.stringify(merged.evidenceRefs), merged.contentStatus, merged.rightsStatus,
    merged.usagePolicy, merged.version, admin.username, merged.updatedAt, String(id)
  ).run();

  await env.DB.prepare(
    `INSERT INTO content_revisions (record_id, version, snapshot_json, action, actor, created_at)
     VALUES (?, ?, ?, 'update', ?, ?)`
  ).bind(String(id), before.version, JSON.stringify(before), admin.username, nowIso()).run();

  await audit(env, admin.username, 'content.update', 'content_record', id, {
    version: merged.version, status: merged.contentStatus
  });
  return { ok: true, record: await getContent(env, id) };
}

export async function reviewContent(env, admin, id, decision, note) {
  const row = await env.DB.prepare('SELECT * FROM content_records WHERE id = ?').bind(String(id)).first();
  if (!row) return { ok: false, status: 404, error: 'not_found' };
  const before = rowToRecord(row);
  const decisionText = String(decision || '').trim();
  if (decisionText !== 'approve' && decisionText !== 'reject') {
    return { ok: false, status: 400, error: 'invalid_decision' };
  }
  const noteText = safeText(note, 500);
  const now = nowIso();

  if (decisionText === 'approve') {
    const candidate = Object.assign({}, before, {
      contentStatus: 'approved',
      review: { reviewer: admin.username, reviewedAt: now, decisionNote: noteText || null }
    });
    if (!isPublicEligible(candidate)) {
      return {
        ok: false, status: 409, error: 'not_eligible',
        message: reason(candidate), fields: {
          rightsStatus: candidate.rightsStatus,
          usagePolicy: candidate.usagePolicy
        }
      };
    }
    const version = Number(before.version) + 1;
    const merged = Object.assign({}, candidate, { version, updatedAt: now, publishedAt: now });
    await env.DB.prepare(
      `UPDATE content_records SET content_json = ?, content_status = 'approved',
         version = ?, updated_by = ?, updated_at = ?, published_at = ?,
         review_reviewer = ?, review_reviewed_at = ?, review_note = ?
       WHERE id = ?`
    ).bind(
      JSON.stringify(merged), version, admin.username, now, now,
      admin.username, now, noteText || null, String(id)
    ).run();
    await env.DB.prepare(
      `INSERT INTO content_revisions
       (record_id, version, snapshot_json, action, actor, created_at, review_decision, review_note)
       VALUES (?, ?, ?, 'approve', ?, ?, 'approved', ?)`
    ).bind(String(id), before.version, JSON.stringify(before), admin.username, now, noteText || null).run();
    await audit(env, admin.username, 'content.approve', 'content_record', id, { version });
    return { ok: true, record: await getContent(env, id) };
  }

  const version = Number(before.version) + 1;
  const merged = Object.assign({}, before, {
    contentStatus: 'rejected', version, updatedAt: now,
    review: { reviewer: admin.username, reviewedAt: now, decisionNote: noteText || null }
  });
  await env.DB.prepare(
    `UPDATE content_records SET content_json = ?, content_status = 'rejected', version = ?,
       updated_by = ?, updated_at = ?, review_reviewer = ?, review_reviewed_at = ?, review_note = ?
     WHERE id = ?`
  ).bind(JSON.stringify(merged), version, admin.username, now, admin.username, now, noteText || null, String(id)).run();
  await env.DB.prepare(
    `INSERT INTO content_revisions
     (record_id, version, snapshot_json, action, actor, created_at, review_decision, review_note)
     VALUES (?, ?, ?, 'reject', ?, ?, 'rejected', ?)`
  ).bind(String(id), before.version, JSON.stringify(before), admin.username, now, noteText || null).run();
  await audit(env, admin.username, 'content.reject', 'content_record', id, { version });
  return { ok: true, record: await getContent(env, id) };
}

export async function listRevisions(env, id) {
  const rows = await env.DB.prepare(
    `SELECT id, record_id, version, action, actor, created_at, review_decision, review_note
     FROM content_revisions WHERE record_id = ? ORDER BY id DESC LIMIT 50`
  ).bind(String(id)).all();
  return rows.results || [];
}

/* ── Public Content API: المؤهل فقط، والحالة وحدها لا تكفي ── */
export async function publicContent(env) {
  const rows = await env.DB.prepare(
    `SELECT * FROM content_records
     WHERE content_status IN ('approved', 'demo-approved')
       AND usage_policy = 'public_runtime'
       AND rights_status IN ('original', 'licensed', 'public_domain', 'synthetic_public_domain')
     ORDER BY record_type, id`
  ).all();
  const records = (rows.results || []).map(rowToRecord).filter(isPublicEligible);
  let version = '0';
  const maxRow = await env.DB.prepare('SELECT MAX(updated_at) AS v, COUNT(*) AS n FROM content_records').first();
  if (maxRow && maxRow.v) version = String(maxRow.v) + ':' + String(maxRow.n || 0);
  return { version, generatedAt: nowIso(), count: records.length, records };
}

export async function contentStats(env) {
  const rows = await env.DB.prepare(
    'SELECT content_status AS status, COUNT(*) AS n FROM content_records GROUP BY content_status'
  ).all();
  const byStatus = {};
  (rows.results || []).forEach(r => { byStatus[r.status] = Number(r.n) || 0; });
  const total = Object.keys(byStatus).reduce((sum, k) => sum + byStatus[k], 0);
  return { total, byStatus };
}

export { PUBLIC_STATUS, CONTENT_STATUS, RIGHTS_STATUS, USAGE_POLICY };
