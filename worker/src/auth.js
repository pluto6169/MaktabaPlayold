/* ============================================================
   MaktabaPlay Worker — Admin auth
   PBKDF2-SHA256 + salt عشوائي، جلسات عشوائية تُخزَّن بصمتها فقط،
   كوكي HttpOnly/Secure/SameSite=Strict، وإبطال صريح.
   لا كلمات مرور ولا رموز جلسات في localStorage.
   ============================================================ */

import {
  addSeconds, clampInt, constantTimeEqual, getCookie, nowIso,
  randomToken, serializeCookie, sha256Hex, toBase64Url, fromBase64Url
} from './http.js';

export const SESSION_COOKIE = 'mp_admin_session';
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
const DEFAULT_ITERATIONS = 210000;
const MIN_ITERATIONS = 10000;
const PASSWORD_MIN = 10;

export function iterationCount(env) {
  const raw = env && env.PBKDF2_ITERATIONS;
  if (!raw) return DEFAULT_ITERATIONS;
  return clampInt(raw, MIN_ITERATIONS, 1000000, DEFAULT_ITERATIONS);
}

function validEmail(value) {
  const s = String(value || '').trim().toLowerCase();
  if (s.length < 5 || s.length > 200) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return '';
  return s;
}

function validUsername(value) {
  const s = String(value || '').trim();
  if (!/^[A-Za-z0-9_.-]{3,40}$/.test(s)) return '';
  return s;
}

export async function hashPassword(password, saltB64, iterations) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromBase64Url(saltB64), iterations, hash: 'SHA-256' },
    key, 256
  );
  return toBase64Url(new Uint8Array(bits));
}

export async function countAdmins(env) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_accounts').first();
  return row ? Number(row.n) || 0 : 0;
}

/* إنشاء المالك الأول بعملية ذرّية واحدة:
   INSERT ... SELECT ... WHERE NOT EXISTS + فهرس فريد على role='owner'.
   لا نفحص العدد أولًا ثم نُدرج (كان يسمح بطلبين متزامنين ناجحين). */
export async function createFirstOwner(env, input) {
  const email = validEmail(input && input.email);
  const username = validUsername(input && input.username);
  const password = String((input && input.password) || '');
  if (!email) return { ok: false, status: 400, error: 'invalid_email' };
  if (!username) return { ok: false, status: 400, error: 'invalid_username' };
  if (password.length < PASSWORD_MIN || password.length > 200) {
    return { ok: false, status: 400, error: 'weak_password' };
  }
  const iterations = iterationCount(env);
  const salt = randomToken(16);
  const hash = await hashPassword(password, salt, iterations);
  const id = 'adm_' + randomToken(9);
  const now = nowIso();
  let res;
  try {
    res = await env.DB.prepare(
      `INSERT INTO admin_accounts
       (id, email, username, password_hash, password_salt, password_iterations, role, status, created_at)
       SELECT ?, ?, ?, ?, ?, ?, 'owner', 'active', ?
       WHERE NOT EXISTS (SELECT 1 FROM admin_accounts)`
    ).bind(id, email, username, hash, salt, iterations, now).run();
  } catch (e) {
    const msg = String(e && e.message || e);
    if (/UNIQUE|constraint/i.test(msg)) return { ok: false, status: 409, error: 'already_initialized' };
    throw e;
  }
  if (!res || !res.meta || Number(res.meta.changes) < 1) {
    return { ok: false, status: 409, error: 'already_initialized' };
  }
  return { ok: true, account: { id, email, username, role: 'owner' } };
}

export async function createAdmin(env, input) {
  const email = validEmail(input && input.email);
  const username = validUsername(input && input.username);
  const password = String((input && input.password) || '');
  if (!email) return { ok: false, status: 400, error: 'invalid_email' };
  if (!username) return { ok: false, status: 400, error: 'invalid_username' };
  if (password.length < PASSWORD_MIN || password.length > 200) {
    return { ok: false, status: 400, error: 'weak_password' };
  }
  const iterations = iterationCount(env);
  const salt = randomToken(16);
  const hash = await hashPassword(password, salt, iterations);
  const id = 'adm_' + randomToken(9);
  const now = nowIso();
  try {
    await env.DB.prepare(
      `INSERT INTO admin_accounts
       (id, email, username, password_hash, password_salt, password_iterations, role, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'owner', 'active', ?)`
    ).bind(id, email, username, hash, salt, iterations, now).run();
  } catch (e) {
    const msg = String(e && e.message || e);
    if (/UNIQUE/i.test(msg)) return { ok: false, status: 409, error: 'admin_exists' };
    throw e;
  }
  return { ok: true, account: { id, email, username, role: 'owner' } };
}

export async function verifyLogin(env, emailOrUsername, password) {
  const key = String(emailOrUsername || '').trim().toLowerCase();
  if (!key || !password) return null;
  const account = await env.DB.prepare(
    `SELECT * FROM admin_accounts
     WHERE lower(email) = ? OR lower(username) = ? LIMIT 1`
  ).bind(key, key).first();
  if (!account || account.status !== 'active') return null;
  const computed = await hashPassword(password, account.password_salt, Number(account.password_iterations));
  if (!constantTimeEqual(computed, account.password_hash)) return null;
  await env.DB.prepare('UPDATE admin_accounts SET last_login_at = ? WHERE id = ?')
    .bind(nowIso(), account.id).run();
  return account;
}

export async function createSession(env, accountId, userAgent) {
  const token = randomToken(32);
  const id = await sha256Hex(token);
  const now = nowIso();
  const expires = addSeconds(SESSION_TTL_SECONDS);
  await env.DB.prepare(
    `INSERT INTO admin_sessions (id, account_id, created_at, expires_at, user_agent)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(id, accountId, now, expires, String(userAgent || '').slice(0, 200)).run();
  return { token, expiresAt: expires };
}

export async function currentAdmin(env, request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const id = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT a.id, a.email, a.username, a.role, a.status, s.expires_at, s.revoked_at
     FROM admin_sessions s JOIN admin_accounts a ON a.id = s.account_id
     WHERE s.id = ? LIMIT 1`
  ).bind(id).first();
  if (!row) return null;
  if (row.revoked_at) return null;
  if (row.status !== 'active') return null;
  if (Date.parse(row.expires_at) <= Date.now()) return null;
  return { id: row.id, email: row.email, username: row.username, role: row.role, expiresAt: row.expires_at };
}

export async function requireAdmin(env, request) {
  const admin = await currentAdmin(env, request);
  if (!admin) return null;
  return admin;
}

export async function revokeCurrentSession(env, request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return false;
  const id = await sha256Hex(token);
  await env.DB.prepare('UPDATE admin_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
    .bind(nowIso(), id).run();
  return true;
}

export function sessionCookie(token, maxAgeSeconds = SESSION_TTL_SECONDS) {
  return serializeCookie(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    maxAge: maxAgeSeconds
  });
}

export function clearSessionCookie() {
  return serializeCookie(SESSION_COOKIE, '', {
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
    maxAge: 0
  });
}

/* تنظيف الجلسات المنتهية (يُستدعى أحيانًا، لا في كل طلب) */
export async function pruneSessions(env) {
  await env.DB.prepare(
    'DELETE FROM admin_sessions WHERE expires_at <= ? OR revoked_at IS NOT NULL'
  ).bind(nowIso()).run();
}

/* علامة تشغيلية فقط (سجل)، وليست بوابة تمنع الإعداد الصحيح بعد خطأ. */
export async function bootstrapAlreadyUsed(env) {
  const row = await env.DB.prepare("SELECT value FROM site_settings WHERE key = 'bootstrap_used_at'").first();
  return !!(row && row.value);
}

export async function markBootstrapUsed(env, accountId) {
  await env.DB.prepare(
    `INSERT INTO site_settings (key, value, updated_at, updated_by)
     VALUES ('bootstrap_used_at', ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).bind(nowIso(), nowIso(), accountId).run();
}

export { validEmail, validUsername };
