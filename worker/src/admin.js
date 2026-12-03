/* ============================================================
   MaktabaPlay Worker — Admin read models
   بيانات حقيقية من D1 فقط. لا أرقام تجريبية ولا هوية لزائر مجهول.
   ============================================================ */

import { clampInt, nowIso, safeText } from './http.js';
import { audit } from './audit.js';
import { contentStats } from './content.js';
import { GAME_IDS, CANONICAL_GAMES, GAME_RESULT_TYPES, FEEDBACK_STATUS } from './events.js';

function daysAgoIso(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

export async function overview(env, params) {
  const days = clampInt(params.days, 1, 365, 30);
  const since = daysAgoIso(days);

  const visitors = await env.DB.prepare(
    'SELECT COUNT(DISTINCT visitor_id) AS n FROM game_sessions WHERE created_at >= ?'
  ).bind(since).first();
  const sessions = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM game_sessions WHERE created_at >= ?'
  ).bind(since).first();
  const attempts = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM game_attempts WHERE created_at >= ?'
  ).bind(since).first();
  const consenting = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM visitors WHERE consent = 1'
  ).first();

  /* المعدّل يُحسب من جلسات accuracy فقط؛ محاكاة الأداء (Tycoon) ليست إجابات صحيحة/خاطئة */
  const topGames = await env.DB.prepare(
    `SELECT game_id AS gameId, COUNT(*) AS sessions,
            SUM(CASE WHEN result_type = 'accuracy' THEN correct ELSE 0 END) AS correct,
            SUM(CASE WHEN result_type = 'accuracy' THEN total ELSE 0 END) AS total,
            ROUND(AVG(duration_ms)) AS avgDurationMs
     FROM game_sessions WHERE created_at >= ?
     GROUP BY game_id ORDER BY sessions DESC LIMIT 10`
  ).bind(since).all();

  const ratings = await env.DB.prepare(
    `SELECT game_id AS gameId, COUNT(*) AS count, ROUND(AVG(rating), 2) AS avgRating
     FROM feedback WHERE created_at >= ? AND review_status = 'visible'
     GROUP BY game_id ORDER BY count DESC`
  ).bind(since).all();
  const overallRating = await env.DB.prepare(
    `SELECT COUNT(*) AS count, ROUND(AVG(rating), 2) AS avgRating
     FROM feedback WHERE created_at >= ? AND review_status = 'visible'`
  ).bind(since).first();

  const latest = await env.DB.prepare(
    `SELECT id, game_id AS gameId, score, total, correct, result_type AS resultType,
            duration_ms AS durationMs, created_at AS createdAt
     FROM game_sessions ORDER BY created_at DESC LIMIT 8`
  ).all();

  const content = await contentStats(env);

  return {
    range: { days, since },
    /* معرّفات أجهزة/متصفحات وافقت على المشاركة: ليست أشخاصًا ولا أسماء */
    visitors: visitors ? Number(visitors.n) : 0,
    consentingVisitors: consenting ? Number(consenting.n) : 0,
    sessions: sessions ? Number(sessions.n) : 0,
    attempts: attempts ? Number(attempts.n) : 0,
    notes: {
      visitors: 'عدد معرّفات الأجهزة/المتصفحات التي وافقت على المشاركة، وليس عدد أشخاص.',
      accuracy: 'المعدّل من جلسات نوع accuracy فقط؛ جلسات المحاكاة لا تُحسب إجابات صحيحة أو خاطئة.'
    },
    topGames: (topGames.results || []).map(r => ({
      gameId: r.gameId,
      sessions: Number(r.sessions) || 0,
      resultType: GAME_RESULT_TYPES[r.gameId] || 'accuracy',
      accuracy: (GAME_RESULT_TYPES[r.gameId] || 'accuracy') === 'accuracy' && Number(r.total)
        ? Math.round((Number(r.correct) / Number(r.total)) * 100)
        : null,
      avgDurationMs: r.avgDurationMs == null ? null : Number(r.avgDurationMs)
    })),
    ratings: {
      count: overallRating ? Number(overallRating.count) || 0 : 0,
      average: overallRating && overallRating.avgRating != null ? Number(overallRating.avgRating) : null,
      byGame: (ratings.results || []).map(r => ({
        gameId: r.gameId, count: Number(r.count) || 0,
        average: r.avgRating == null ? null : Number(r.avgRating)
      }))
    },
    latest: latest.results || [],
    content,
    generatedAt: nowIso()
  };
}

export async function listSessions(env, params) {
  const page = clampInt(params.page, 1, 100000, 1);
  const limit = clampInt(params.limit, 1, 100, 25);
  const offset = (page - 1) * limit;
  const where = [];
  const args = [];

  if (params.game && GAME_IDS.indexOf(String(params.game)) > -1) {
    where.push('s.game_id = ?'); args.push(String(params.game));
  }
  if (params.from && Number.isFinite(Date.parse(params.from))) {
    where.push('s.created_at >= ?'); args.push(new Date(params.from).toISOString());
  }
  if (params.to && Number.isFinite(Date.parse(params.to))) {
    where.push('s.created_at <= ?'); args.push(new Date(params.to).toISOString());
  }
  const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';

  const totalRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM game_sessions s' + clause)
    .bind(...args).first();
  const rows = await env.DB.prepare(
    `SELECT s.id, s.game_id AS gameId, s.score, s.correct, s.total, s.wrong,
            s.difficulty, s.duration_ms AS durationMs, s.result_type AS resultType,
            s.created_at AS createdAt,
            (SELECT COUNT(*) FROM game_attempts a WHERE a.session_id = s.id) AS attemptCount,
            CASE WHEN s.learner_id IS NOT NULL THEN 'learner' ELSE 'anonymous' END AS visitorType
     FROM game_sessions s` + clause + ' ORDER BY s.created_at DESC LIMIT ? OFFSET ?'
  ).bind(...args, limit, offset).all();

  return { page, limit, total: totalRow ? Number(totalRow.n) : 0, sessions: rows.results || [] };
}

export async function sessionDetail(env, id) {
  const session = await env.DB.prepare(
    `SELECT id, game_id AS gameId, score, correct, total, wrong, difficulty,
            duration_ms AS durationMs, result_type AS resultType, created_at AS createdAt,
            started_at AS startedAt, ended_at AS endedAt
     FROM game_sessions WHERE id = ?`
  ).bind(String(id)).first();
  if (!session) return null;
  const attempts = await env.DB.prepare(
    `SELECT id, challenge_id AS challengeId, concept_ids AS conceptIds, skill_ids AS skillIds,
            objective_ids AS objectiveIds, result, difficulty, duration_ms AS durationMs,
            created_at AS createdAt
     FROM game_attempts WHERE session_id = ? ORDER BY created_at ASC LIMIT 100`
  ).bind(String(id)).all();
  return {
    session,
    attempts: (attempts.results || []).map(a => Object.assign({}, a, {
      conceptIds: JSON.parse(a.conceptIds || '[]'),
      skillIds: JSON.parse(a.skillIds || '[]'),
      objectiveIds: JSON.parse(a.objectiveIds || '[]')
    }))
  };
}

export async function gamesUsage(env, params) {
  const days = clampInt(params.days, 1, 365, 30);
  const since = daysAgoIso(days);
  const rows = await env.DB.prepare(
    `SELECT game_id AS gameId, COUNT(*) AS sessions,
            SUM(CASE WHEN result_type = 'accuracy' THEN total ELSE 0 END) AS total,
            SUM(CASE WHEN result_type = 'accuracy' THEN correct ELSE 0 END) AS correct,
            ROUND(AVG(duration_ms)) AS avgDurationMs, MAX(created_at) AS lastAt
     FROM game_sessions WHERE created_at >= ? GROUP BY game_id`
  ).bind(since).all();
  const byId = {};
  (rows.results || []).forEach(r => { byId[r.gameId] = r; });
  const settings = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'hidden_games'").first();
  let hidden = [];
  try { hidden = JSON.parse((settings && settings.value) || '[]'); } catch (e) { hidden = []; }

  return CANONICAL_GAMES.map(id => {
    const r = byId[id] || {};
    const resultType = GAME_RESULT_TYPES[id] || 'accuracy';
    return {
      gameId: id,
      sessions: Number(r.sessions) || 0,
      resultType,
      accuracy: resultType === 'accuracy' && Number(r.total)
        ? Math.round((Number(r.correct) / Number(r.total)) * 100)
        : null,
      avgDurationMs: r.avgDurationMs == null ? null : Number(r.avgDurationMs),
      lastAt: r.lastAt || null,
      hidden: hidden.indexOf(id) > -1
    };
  });
}

export async function listFeedback(env, params) {
  const page = clampInt(params.page, 1, 100000, 1);
  const limit = clampInt(params.limit, 1, 100, 25);
  const offset = (page - 1) * limit;
  const where = [];
  const args = [];
  if (params.game && GAME_IDS.indexOf(String(params.game)) > -1) {
    where.push('game_id = ?'); args.push(String(params.game));
  }
  if (params.status && FEEDBACK_STATUS.indexOf(String(params.status)) > -1) {
    where.push('review_status = ?'); args.push(String(params.status));
  }
  const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const totalRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback' + clause).bind(...args).first();
  const rows = await env.DB.prepare(
    `SELECT id, game_id AS gameId, rating, comment, review_status AS reviewStatus,
            created_at AS createdAt, moderated_at AS moderatedAt, visitor_id IS NOT NULL AS identified
     FROM feedback` + clause + ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
  ).bind(...args, limit, offset).all();
  return { page, limit, total: totalRow ? Number(totalRow.n) : 0, feedback: rows.results || [] };
}

export async function moderateFeedback(env, admin, id, status) {
  const value = String(status || '').trim();
  if (FEEDBACK_STATUS.indexOf(value) < 0) return { ok: false, status: 400, error: 'invalid_status' };
  const row = await env.DB.prepare('SELECT id FROM feedback WHERE id = ?').bind(String(id)).first();
  if (!row) return { ok: false, status: 404, error: 'not_found' };
  await env.DB.prepare('UPDATE feedback SET review_status = ?, moderated_by = ?, moderated_at = ? WHERE id = ?')
    .bind(value, admin.username, nowIso(), String(id)).run();
  await audit(env, admin.username, 'feedback.moderate', 'feedback', id, { status: value });
  return { ok: true };
}

const SETTING_KEYS = ['announcement_text', 'announcement_visible', 'announcement_tone', 'hidden_games', 'platform_name', 'feedback_enabled'];
const TONE = ['info', 'warn', 'success'];

export async function getSettings(env) {
  const rows = await env.DB.prepare('SELECT key, value, updated_at AS updatedAt FROM site_settings').all();
  const out = {};
  (rows.results || []).forEach(r => { out[r.key] = r.value; });
  return out;
}

function plainText(value, max) {
  const s = safeText(value, max);
  if (/[<>]/.test(s)) return null;
  return s;
}

export async function saveSettings(env, admin, input) {
  const updates = {};
  const errors = [];

  if (Object.prototype.hasOwnProperty.call(input, 'announcement_text')) {
    const v = plainText(input.announcement_text, 300);
    if (v === null) errors.push('announcement_text');
    else updates.announcement_text = v;
  }
  if (Object.prototype.hasOwnProperty.call(input, 'announcement_visible')) {
    updates.announcement_visible = input.announcement_visible ? '1' : '0';
  }
  if (Object.prototype.hasOwnProperty.call(input, 'announcement_tone')) {
    const v = String(input.announcement_tone || '');
    if (TONE.indexOf(v) < 0) errors.push('announcement_tone');
    else updates.announcement_tone = v;
  }
  if (Object.prototype.hasOwnProperty.call(input, 'hidden_games')) {
    if (!Array.isArray(input.hidden_games)) errors.push('hidden_games');
    else updates.hidden_games = JSON.stringify(input.hidden_games.filter(id => GAME_IDS.indexOf(id) > -1).slice(0, GAME_IDS.length));
  }
  if (Object.prototype.hasOwnProperty.call(input, 'platform_name')) {
    const v = plainText(input.platform_name, 80);
    if (!v) errors.push('platform_name');
    else updates.platform_name = v;
  }
  if (Object.prototype.hasOwnProperty.call(input, 'feedback_enabled')) {
    updates.feedback_enabled = input.feedback_enabled ? '1' : '0';
  }

  if (errors.length) return { ok: false, status: 400, error: 'invalid_settings', fields: errors };
  const keys = Object.keys(updates);
  if (!keys.length) return { ok: false, status: 400, error: 'no_changes' };

  const now = nowIso();
  for (const key of keys) {
    if (SETTING_KEYS.indexOf(key) < 0) continue;
    await env.DB.prepare(
      `INSERT INTO site_settings (key, value, updated_at, updated_by)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value,
         updated_at = excluded.updated_at, updated_by = excluded.updated_by`
    ).bind(key, updates[key], now, admin.username).run();
  }
  await audit(env, admin.username, 'settings.update', 'site_settings', null, { keys });
  return { ok: true, settings: await getSettings(env) };
}

export async function listAudit(env, params) {
  const limit = clampInt(params.limit, 1, 200, 50);
  const rows = await env.DB.prepare(
    'SELECT id, actor, action, entity_type AS entityType, entity_id AS entityId, created_at AS createdAt, details_json AS details FROM audit_log ORDER BY id DESC LIMIT ?'
  ).bind(limit).all();
  return (rows.results || []).map(r => {
    let details = {};
    try { details = JSON.parse(r.details || '{}'); } catch (e) { details = {}; }
    return Object.assign({}, r, { details });
  });
}

export async function publicSettings(env) {
  const all = await getSettings(env);
  let hidden = [];
  try { hidden = JSON.parse(all.hidden_games || '[]'); } catch (e) { hidden = []; }
  return {
    platformName: all.platform_name || 'MaktabaPlay',
    announcement: {
      text: all.announcement_text || '',
      visible: all.announcement_visible === '1',
      tone: all.announcement_tone || 'info'
    },
    hiddenGames: hidden,
    feedbackEnabled: all.feedback_enabled !== '0'
  };
}
