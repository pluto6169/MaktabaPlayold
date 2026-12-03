/* ============================================================
   MaktabaPlay Worker — Learning events & feedback
   - زائر مجهول بمعرّف عشوائي على جهازه (لا هوية حقيقية، لا IP).
   - لا تُقبل أي أحداث بلا موافقة صريحة على مشاركة بيانات التعلم.
   - منع التكرار بمعرّف فريد لكل جلسة/محاولة (INSERT OR IGNORE).
   - لا نصوص حرة ولا انطباعات خاطئة ولا XP موثوق من المتصفح.
   ============================================================ */

import { clampInt, nowIso, randomToken, safeText, constantTimeEqual } from './http.js';

/* الألعاب التسع المعتمدة في واجهة المنصة، إضافة إلى صفحة مطابقة المفاهيم
   التي تُسجّل محاولاتها فعلاً فتُقبل بياناتها ولا تُفقد. */
export const CANONICAL_GAMES = ['hangman', 'ladder', 'race', 'sorter', 'tree', 'minigames', 'tycoon', 'detective', 'traffic'];
export const GAME_IDS = CANONICAL_GAMES.concat(['match']);
export const RESULT_TYPES = ['accuracy', 'performance', 'completion'];
/* نوع النتيجة المتوقّع لكل لعبة: Tycoon محاكاة أداء لا معدّل إجابات */
export const GAME_RESULT_TYPES = {
  hangman: 'accuracy', ladder: 'accuracy', race: 'accuracy', sorter: 'accuracy',
  tree: 'accuracy', minigames: 'accuracy', detective: 'accuracy', traffic: 'accuracy',
  tycoon: 'performance', match: 'accuracy'
};
export const ATTEMPT_RESULTS = ['correct', 'wrong', 'timeout', 'abandoned'];
export const FEEDBACK_STATUS = ['visible', 'hidden', 'archived'];

const VISITOR_RE = /^[A-Za-z0-9_-]{8,64}$/;
const DELETE_TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/;

/* بصمة سرّ الحذف: الخادم لا يحتفظ بالسرّ نفسه */
async function hashDeleteToken(token) {
  const bytes = new TextEncoder().encode(String(token));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function deleteTokenHash(token) {
  const value = String(token || '');
  return DELETE_TOKEN_RE.test(value) ? hashDeleteToken(value) : Promise.resolve(null);
}
const ID_RE = /^[A-Za-z0-9._:|_-]{6,160}$/;

export function validVisitorId(value) {
  return VISITOR_RE.test(String(value || ''));
}

function validGameId(value) {
  return GAME_IDS.indexOf(String(value || '')) > -1;
}

function idList(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).map(v => safeText(v, 120)).filter(Boolean);
}

export async function ensureVisitor(env, visitorId, consent, deleteToken) {
  const id = String(visitorId || '').trim();
  if (!validVisitorId(id)) return null;
  const now = nowIso();
  const tokenHash = await deleteTokenHash(deleteToken);
  /* البصمة تُكتب عند الإنشاء فقط، فلا يستطيع من يعرف المعرّف وحده انتزاع الحذف */
  await env.DB.prepare(
    `INSERT INTO visitors (id, consent, consent_at, created_at, last_seen_at, delete_token_hash)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET last_seen_at = excluded.last_seen_at`
  ).bind(id, consent ? 1 : 0, consent ? now : null, now, now, tokenHash).run();
  return env.DB.prepare('SELECT * FROM visitors WHERE id = ?').bind(id).first();
}

export async function setConsent(env, visitorId, granted, deleteToken) {
  const id = String(visitorId || '').trim();
  if (!validVisitorId(id)) return { ok: false, status: 400, error: 'invalid_visitor' };
  const existing = await env.DB.prepare('SELECT id, delete_token_hash FROM visitors WHERE id = ?').bind(id).first();
  /* من يعرف المعرّف وحده لا يغيّر موافقة جهاز غيره ولا يمسح بياناته */
  if (existing) {
    const stored = String(existing.delete_token_hash || '');
    const provided = await deleteTokenHash(deleteToken);
    if (!stored) return { ok: false, status: 403, error: 'delete_token_missing' };
    if (!provided || provided !== stored) return { ok: false, status: 403, error: 'invalid_delete_token' };
  }
  const now = nowIso();
  const tokenHash = await deleteTokenHash(deleteToken);
  await env.DB.prepare(
    `INSERT INTO visitors (id, consent, consent_at, created_at, last_seen_at, delete_token_hash)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET consent = excluded.consent,
       consent_at = excluded.consent_at, last_seen_at = excluded.last_seen_at`
  ).bind(id, granted ? 1 : 0, granted ? now : null, now, now, tokenHash).run();
  if (!granted) {
    /* عند سحب الموافقة: لا نُبقي أحداثًا تعليمية معلّقة على الخادم */
    await env.DB.prepare('DELETE FROM game_attempts WHERE visitor_id = ?').bind(id).run();
    await env.DB.prepare('DELETE FROM game_sessions WHERE visitor_id = ?').bind(id).run();
  }
  return { ok: true, consent: !!granted };
}

export async function purgeVisitor(env, visitorId, deleteToken) {
  const id = String(visitorId || '').trim();
  if (!validVisitorId(id)) return { ok: false, status: 400, error: 'invalid_visitor' };
  const row = await env.DB.prepare('SELECT id, delete_token_hash FROM visitors WHERE id = ?').bind(id).first();
  /* معرّف الزائر وحده لا يكفي: لا بد من سرّ الحذف الذي وُلّد على جهازه */
  if (row) {
    const stored = String(row.delete_token_hash || '');
    const provided = await deleteTokenHash(deleteToken);
    if (!stored) return { ok: false, status: 403, error: 'delete_token_missing' };
    if (!provided || provided !== stored) return { ok: false, status: 403, error: 'invalid_delete_token' };
  }
  await env.DB.prepare('DELETE FROM game_attempts WHERE visitor_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM game_sessions WHERE visitor_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM feedback WHERE visitor_id = ?').bind(id).run();
  await env.DB.prepare('DELETE FROM visitors WHERE id = ?').bind(id).run();
  return { ok: true, deleted: true };
}

async function consentingVisitor(env, visitorId) {
  if (!validVisitorId(visitorId)) return null;
  const row = await env.DB.prepare('SELECT * FROM visitors WHERE id = ?').bind(String(visitorId)).first();
  if (!row) return null;
  if (Number(row.consent) !== 1) return null;
  return row;
}

export async function ingestSessions(env, body) {
  const visitor = await consentingVisitor(env, body.visitorId);
  if (!visitor) return { ok: false, status: 403, error: 'consent_required' };
  const events = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
  if (!events.length) return { ok: false, status: 400, error: 'no_events' };

  let accepted = 0;
  let duplicates = 0;
  const rejected = [];
  const now = nowIso();

  for (const item of events) {
    const e = item && typeof item === 'object' ? item : {};
    const id = String(e.id || '').trim();
    if (!ID_RE.test(id) || !validGameId(e.gameId)) { rejected.push({ id: id || null, reason: 'invalid_event' }); continue; }
    /* الخادم يفرض نوع النتيجة المتوقّع للعبة، ولا يثق بما يرسله المتصفح */
    const declared = RESULT_TYPES.indexOf(String(e.resultType)) > -1 ? String(e.resultType) : 'accuracy';
    const resultType = GAME_RESULT_TYPES[String(e.gameId)] || declared;
    const total = clampInt(e.total, 0, 10000, 0);
    const correct = clampInt(e.correct, 0, total || 10000, 0);
    const score = clampInt(e.score, 0, 1000000, 0);
    const res = await env.DB.prepare(
      `INSERT OR IGNORE INTO game_sessions
       (id, visitor_id, learner_id, game_id, started_at, ended_at, score, correct, total, wrong,
        difficulty, duration_ms, result_type, xp_reported, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, visitor.id, null, String(e.gameId),
      e.startedAt && Number.isFinite(Date.parse(e.startedAt)) ? new Date(e.startedAt).toISOString() : null,
      e.endedAt && Number.isFinite(Date.parse(e.endedAt)) ? new Date(e.endedAt).toISOString() : now,
      score, correct, total, clampInt(e.wrong, 0, 10000, 0),
      e.difficulty == null ? null : clampInt(e.difficulty, 1, 10, 1),
      clampInt(e.durationMs, 0, 6 * 60 * 60 * 1000, 0),
      resultType, clampInt(e.xp, 0, 10000, 0), now
    ).run();
    if (res && res.meta && Number(res.meta.changes) > 0) accepted += 1;
    else duplicates += 1;
  }

  await env.DB.prepare('UPDATE visitors SET last_seen_at = ? WHERE id = ?').bind(now, visitor.id).run();
  return { ok: true, accepted, duplicates, rejected };
}

/* جلسات موجودة مسبقًا: للتحقق من ملكية الزائر وتطابق اللعبة قبل ربط أي محاولة */
async function sessionsFor(env, ids) {
  if (!ids.length) return new Map();
  const placeholders = ids.map(() => '?').join(',');
  const rows = await env.DB.prepare(
    `SELECT id, visitor_id AS visitorId, game_id AS gameId
     FROM game_sessions WHERE id IN (${placeholders})`
  ).bind(...ids).all();
  const map = new Map();
  (rows.results || []).forEach(r => map.set(String(r.id), r));
  return map;
}

export async function ingestAttempts(env, body) {
  const visitor = await consentingVisitor(env, body.visitorId);
  if (!visitor) return { ok: false, status: 403, error: 'consent_required' };
  const events = Array.isArray(body.events) ? body.events.slice(0, 100) : [];
  if (!events.length) return { ok: false, status: 400, error: 'no_events' };

  /* الطلبات المؤهلة شكلًا فقط؛ نحتاج معرّفات الجلسات للتحقق المجمّع */
  const candidates = [];
  const rejected = [];
  for (const item of events) {
    const e = item && typeof item === 'object' ? item : {};
    const id = String(e.id || '').trim();
    if (!ID_RE.test(id) || !validGameId(e.gameId)) { rejected.push({ id: id || null, reason: 'invalid_event' }); continue; }
    if (ATTEMPT_RESULTS.indexOf(String(e.result)) < 0) { rejected.push({ id, reason: 'invalid_result' }); continue; }
    candidates.push({
      raw: e,
      id,
      gameId: String(e.gameId),
      sessionId: e.sessionId && ID_RE.test(String(e.sessionId)) ? String(e.sessionId) : null
    });
  }

  const sessionIds = Array.from(new Set(candidates.map(c => c.sessionId).filter(Boolean)));
  const sessions = await sessionsFor(env, sessionIds);

  /* محاولة تنتظر جلستها: تُعاد للعميل لتبقى في الطابور بدل أن تُفقد */
  const retry = [];
  let accepted = 0;
  let duplicates = 0;
  const now = nowIso();

  for (const c of candidates) {
    if (c.sessionId) {
      const session = sessions.get(c.sessionId);
      if (!session) { retry.push(c.id); continue; }
      if (String(session.visitorId || '') !== String(visitor.id)) {
        rejected.push({ id: c.id, reason: 'session_foreign' });
        continue;
      }
      if (String(session.gameId) !== c.gameId) {
        rejected.push({ id: c.id, reason: 'session_game_mismatch' });
        continue;
      }
    }
    const e = c.raw;
    const id = c.id;
    const sessionId = c.sessionId;
    /* لا تُخزَّن النصوص الحرة: concept/skill/objective identifiers فقط */
    const res = await env.DB.prepare(
      `INSERT OR IGNORE INTO game_attempts
       (id, session_id, visitor_id, learner_id, game_id, challenge_id, concept_ids,
        skill_ids, objective_ids, result, difficulty, duration_ms, created_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id, sessionId, visitor.id, String(e.gameId),
      e.challengeId ? safeText(e.challengeId, 120) : null,
      JSON.stringify(idList(e.conceptIds)),
      JSON.stringify(idList(e.skillIds)),
      JSON.stringify(idList(e.objectiveIds)),
      String(e.result),
      clampInt(e.difficulty, 1, 10, 1),
      clampInt(e.durationMs, 0, 60 * 60 * 1000, 0),
      e.at && Number.isFinite(Date.parse(e.at)) ? new Date(e.at).toISOString() : now
    ).run();
    if (res && res.meta && Number(res.meta.changes) > 0) accepted += 1;
    else duplicates += 1;
  }

  await env.DB.prepare('UPDATE visitors SET last_seen_at = ? WHERE id = ?').bind(now, visitor.id).run();
  return { ok: true, accepted, duplicates, rejected, retry };
}

export async function submitFeedback(env, body) {
  const visitorId = body.visitorId && validVisitorId(body.visitorId) ? String(body.visitorId) : null;
  const gameId = String(body.gameId || body.page || 'site');
  if (gameId !== 'site' && !validGameId(gameId)) return { ok: false, status: 400, error: 'invalid_game' };
  const rating = clampInt(body.rating, 1, 5, 0);
  if (!rating) return { ok: false, status: 400, error: 'invalid_rating' };
  const comment = safeText(body.comment, 500);
  const page = body.page ? safeText(body.page, 120) : null;
  const sessionId = body.sessionId && ID_RE.test(String(body.sessionId)) ? String(body.sessionId) : null;

  if (visitorId) {
    const recent = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM feedback WHERE visitor_id = ? AND created_at >= ?'
    ).bind(visitorId, new Date(Date.now() - 3600 * 1000).toISOString()).first();
    if (recent && Number(recent.n) >= 20) return { ok: false, status: 429, error: 'too_many_feedback' };
  }

  const id = 'fb_' + randomToken(9);
  /* سرّ حذف خاص بهذا التقييم: يُعاد للعميل مرة واحدة، ويُحفظ على الخادم بصمته فقط.
     يتيح حذف تقييم مستقل (بلا معرّف زائر) بلا الاعتماد على بيانات التعلم. */
  const deleteToken = randomToken(24);
  const deleteTokenHashValue = await hashDeleteToken(deleteToken);
  try {
    await env.DB.prepare(
      `INSERT INTO feedback (id, visitor_id, learner_id, game_id, page, session_id, rating, comment, review_status, created_at, delete_token_hash)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'visible', ?, ?)`
    ).bind(id, visitorId, gameId, page, sessionId, rating, comment || null, nowIso(), deleteTokenHashValue).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e && e.message || e))) {
      return { ok: false, status: 409, error: 'duplicate_feedback' };
    }
    throw e;
  }
  return { ok: true, id, rating, deleteToken };
}

/* حذف تقييم بسرّه الخاص: معرّف التقييم وحده لا يكفي، ولا سرّ جهاز آخر */
export async function deleteFeedback(env, feedbackId, token) {
  const id = String(feedbackId || '').trim();
  if (!ID_RE.test(id)) return { ok: false, status: 400, error: 'invalid_feedback' };
  const row = await env.DB.prepare('SELECT id, delete_token_hash FROM feedback WHERE id = ?').bind(id).first();
  if (!row) return { ok: false, status: 404, error: 'not_found' };
  const stored = String(row.delete_token_hash || '');
  const provided = await deleteTokenHash(token);
  if (!stored) return { ok: false, status: 403, error: 'delete_token_missing' };
  if (!provided || !constantTimeEqual(provided, stored)) {
    return { ok: false, status: 403, error: 'invalid_delete_token' };
  }
  await env.DB.prepare('DELETE FROM feedback WHERE id = ?').bind(id).run();
  return { ok: true, deleted: true };
}
