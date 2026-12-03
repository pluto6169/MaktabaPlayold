/* ============================================================
   MaktabaPlay Worker — HTTP helpers
   JSON، CORS، كوكيز، رموز عشوائية، مقارنة ثابتة الزمن، أوقات ISO.
   لا يعتمد على أي مكتبة خارجية (متوافق مع Cloudflare Workers).
   ============================================================ */

const JSON_CT = 'application/json; charset=utf-8';

export function nowIso(date) {
  return (date instanceof Date ? date : new Date()).toISOString();
}

export function addSeconds(seconds, from) {
  const base = from ? new Date(from).getTime() : Date.now();
  return new Date(base + seconds * 1000).toISOString();
}

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: Object.assign({
      'content-type': JSON_CT,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    }, extraHeaders)
  });
}

export function fail(status, error, message, extraHeaders = {}) {
  return json({ ok: false, error, message: message || error }, status, extraHeaders);
}

export function text(body, status = 200, contentType = 'text/plain; charset=utf-8', extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: Object.assign({ 'content-type': contentType, 'x-content-type-options': 'nosniff' }, extraHeaders)
  });
}

export async function readJson(request, limit = 64 * 1024) {
  const raw = await request.text();
  if (!raw) return { ok: false, status: 400, error: 'empty_body' };
  if (raw.length > limit) return { ok: false, status: 413, error: 'payload_too_large' };
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, status: 400, error: 'invalid_json' };
    }
    return { ok: true, value };
  } catch (e) {
    return { ok: false, status: 400, error: 'invalid_json' };
  }
}

/* ── CORS: نقاط القراءة العامة فقط؛ مسارات الإدارة لا تُصدر CORS ── */
export function allowedOrigins(env) {
  return String((env && env.ALLOWED_ORIGINS) || '')
    .split(',').map(s => s.trim()).filter(Boolean);
}

export function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const list = allowedOrigins(env);
  const headers = {
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type, x-visitor-token, x-feedback-token',
    'access-control-max-age': '86400',
    vary: 'Origin'
  };
  if (!origin) return headers;
  if (list.indexOf(origin) > -1) headers['access-control-allow-origin'] = origin;
  return headers;
}

export function withCors(response, request, env) {
  const headers = new Headers(response.headers);
  const extra = corsHeaders(request, env);
  Object.keys(extra).forEach(k => headers.set(k, extra[k]));
  return new Response(response.body, { status: response.status, headers });
}

/* ── حماية CSRF: الطلبات المتغيّرة من متصفح يجب أن تكون من نفس الأصل ──
   لا نعتمد على الكوكي وحدها (SameSite=Strict طبقة إضافية لا بديل). */
export function isSameOriginRequest(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch (e) {
    return false;
  }
}

/* ── كوكيز ── */
export function getCookie(request, name) {
  const raw = request.headers.get('cookie') || '';
  const parts = raw.split(';');
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    if (item.indexOf(name + '=') === 0) return decodeURIComponent(item.slice(name.length + 1));
  }
  return '';
}

export function serializeCookie(name, value, opts = {}) {
  const parts = [name + '=' + encodeURIComponent(value), 'Path=' + (opts.path || '/'), 'HttpOnly', 'SameSite=' + (opts.sameSite || 'Strict')];
  if (opts.secure !== false) parts.push('Secure');
  if (opts.maxAge != null) parts.push('Max-Age=' + Math.max(0, Math.floor(opts.maxAge)));
  if (opts.expires) parts.push('Expires=' + new Date(opts.expires).toUTCString());
  return parts.join('; ');
}

/* ── تشفير وبصمات ── */
export function toBase64Url(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(value) {
  const s = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = s + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomToken(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return toBase64Url(arr);
}

export async function sha256Hex(value) {
  const data = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', data);
  const arr = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
  return out;
}

/* مقارنة ثابتة الزمن على مستوى البايت (لا تكشف طول البادئة الصحيحة) */
export function constantTimeEqual(a, b) {
  const x = new TextEncoder().encode(String(a == null ? '' : a));
  const y = new TextEncoder().encode(String(b == null ? '' : b));
  let diff = x.length ^ y.length;
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) {
    diff |= (x[i] || 0) ^ (y[i] || 0);
  }
  return diff === 0;
}

export function isIsoDate(value) {
  if (!value) return false;
  const t = Date.parse(String(value));
  return Number.isFinite(t);
}

export function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

export function safeText(value, maxLength) {
  if (value == null) return '';
  return String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLength);
}
