/* ============================================================
   MaktabaPlay Worker — حدود المعدل الدائمة (D1)

   - تعمل عبر كل نسخ Worker لأن العدّاد في D1 لا في ذاكرة العزل.
   - لا يُخزَّن عنوان IP خام ولا معرّف زائر خام: المفتاح بصمة
     SHA-256 مملّحة (RATE_LIMIT_SALT) + نافذة زمنية ثابتة.
   - كل نافذة مفتاح جديد، لذا لا حاجة لتصفير يدوي؛ ونحذف المنتهي.
   - متوافقة مع خطة Cloudflare المجانية: استعلام واحد مجمّع (batch).
   ============================================================ */

import { nowIso, sha256Hex } from './http.js';

const DEFAULT_SALT = 'maktabaplay-rate-limit-v1';

function salt(env) {
  return String((env && env.RATE_LIMIT_SALT) || '') || DEFAULT_SALT;
}

/* هوية الحماية: IP من Cloudflare إن وُجد، وإلا معرّف الزائر، وإلا ثابت. */
function clientIdentity(request, explicit) {
  if (explicit) return 'id:' + String(explicit);
  const headers = request && request.headers;
  const forwarded = headers && (headers.get('cf-connecting-ip') || headers.get('x-forwarded-for') || '');
  if (forwarded) return 'ip:' + String(forwarded).split(',')[0].trim();
  return 'shared';
}

/* العامة: تسجيل محاولة ثم إرجاع القرار. */
export async function hit(env, request, scope, options) {
  const cfg = options || {};
  const limit = Math.max(1, Number(cfg.limit) || 30);
  const windowSeconds = Math.max(1, Number(cfg.windowSeconds) || 60);
  const windowMs = windowSeconds * 1000;
  const slot = Math.floor(Date.now() / windowMs);
  const identity = clientIdentity(request, cfg.identity);
  const bucket = await sha256Hex(salt(env) + '|' + scope + '|' + identity + '|' + slot);
  const now = nowIso();
  const expiresAt = new Date((slot + 1) * windowMs).toISOString();

  const upsert = env.DB.prepare(
    `INSERT INTO rate_limits (bucket, scope, count, window_start, expires_at)
     VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(bucket) DO UPDATE SET count = count + 1`
  ).bind(bucket, scope, now, expiresAt);
  const read = env.DB.prepare('SELECT count FROM rate_limits WHERE bucket = ?').bind(bucket);
  const prune = env.DB.prepare('DELETE FROM rate_limits WHERE expires_at < ?').bind(now);

  /* الزيادة ذرّية في SQL؛ ثم نقرأ العدّاد. لا نعتمد على شكل نتائج batch
     لأن D1 يعيد صفوف SELECT داخل results بينما بعض المحاكيات لا تفعل. */
  await upsert.run();
  const row = await read.first();
  const count = row && row.count != null ? Number(row.count) || 1 : 1;
  /* تنظيف دوري بخفة: كل 50 طلبًا فقط */
  if (count % 50 === 0) {
    try { await prune.run(); } catch (e) { /* التنظيف لا يكسر الطلب */ }
  }

  const allowed = count <= limit;
  const retryAfter = Math.max(1, Math.ceil(((slot + 1) * windowMs - Date.now()) / 1000));
  return {
    allowed,
    count,
    limit,
    remaining: Math.max(0, limit - count),
    retryAfter: allowed ? 0 : retryAfter,
    windowSeconds
  };
}

/* استجابة 429 موحّدة تحمل Retry-After */
export function limited(responseHeaders) {
  return Object.assign({
    'retry-after': String((responseHeaders && responseHeaders.retryAfter) || 60),
    'cache-control': 'no-store'
  });
}

/* سياسات الحدود المستخدمة في الموقع (مركزية وقابلة للمراجعة) */
export const LIMITS = {
  bootstrap: { limit: 5, windowSeconds: 15 * 60 },
  login: { limit: 10, windowSeconds: 15 * 60 },
  visitor: { limit: 30, windowSeconds: 60 },
  sessions: { limit: 40, windowSeconds: 60 },
  attempts: { limit: 60, windowSeconds: 60 },
  feedback: { limit: 10, windowSeconds: 10 * 60 }
};
