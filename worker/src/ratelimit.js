/* ============================================================
   MaktabaPlay Worker — حدود المعدل الدائمة (D1)

   - تعمل عبر كل نسخ Worker لأن العدّاد في D1 لا في ذاكرة العزل.
   - لا يُخزَّن عنوان IP خام ولا معرّف زائر خام: المفتاح بصمة
     SHA-256 مملّحة (RATE_LIMIT_SALT) + نافذة زمنية ثابتة.
   - كل نافذة مفتاح جديد، لذا لا حاجة لتصفير يدوي؛ ويُحذف المنتهي
     بجدولة Worker (`scheduled`) مع تنظيف فرصة محدود في مسار الطلب.
   - RATE_LIMIT_SALT سرّ إلزامي: لا قيمة افتراضية معلنة إطلاقًا.
     إن غاب في الإنتاج تُرفض المسارات المحمية بـ503 صريح (فشل مغلق).
   ============================================================ */

import { nowIso, sha256Hex } from './http.js';

/* أقل طول مقبول للملح (32 حرفًا = 192 بت على الأقل من base64url) */
export const MIN_SALT_LENGTH = 32;

/* التنظيف الفرصي: مرة كل 10 دقائق لكل عزل، بحد صفوف صغير */
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const CLEANUP_MAX_ROWS = 200;
let nextCleanupAt = 0;

/* خطأ تهيئة صريح: يُترجم إلى 503 مفهوم بدل استخدام ملح عام */
export class RateLimitConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RateLimitConfigError';
  }
}

/* حالة الملح — تُعرض في /api/health ولا تكشف القيمة نفسها */
export function saltStatus(env) {
  const value = String((env && env.RATE_LIMIT_SALT) || '');
  return { configured: value.length >= MIN_SALT_LENGTH, length: value.length };
}

function requireSalt(env) {
  const value = String((env && env.RATE_LIMIT_SALT) || '');
  if (value.length < MIN_SALT_LENGTH) {
    throw new RateLimitConfigError(
      'RATE_LIMIT_SALT غير مضبوط أو أقصر من ' + MIN_SALT_LENGTH +
      ' حرفًا؛ اضبطه بـ `wrangler secret put RATE_LIMIT_SALT`'
    );
  }
  return value;
}

/* هوية الحماية:
   - CF-Connecting-IP تُوثق لأن Cloudflare تكتبها وتستبدل أي قيمة قادمة من العميل.
   - X-Forwarded-For لا تُوثق افتراضيًا (يمكن لأي عميل تزويرها)؛ لا تُقرأ إلا إذا
     صُرّح بذلك صراحةً عبر RATE_LIMIT_TRUST_FORWARDED_FOR=1 خلف وكيل موثوق.
   - بلا أي منهما: دلو مشترك واحد (أكثر تحفظًا، لا يفتح تجاوزًا). */
export function clientIdentity(request, env, explicit) {
  if (explicit != null && explicit !== '') return 'id:' + String(explicit);
  const headers = request && request.headers;
  if (!headers) return 'shared';
  const direct = String(headers.get('cf-connecting-ip') || '').trim();
  if (direct) return 'ip:' + direct;
  const trustForwarded = String((env && env.RATE_LIMIT_TRUST_FORWARDED_FOR) || '') === '1';
  if (trustForwarded) {
    const forwarded = String(headers.get('x-forwarded-for') || '').split(',')[0].trim();
    if (forwarded) return 'ip:' + forwarded;
  }
  return 'shared';
}

/* حذف الصفوف المنتهية على دفعات محدودة (لا يعتمد على أي هوية بعينها) */
export async function pruneExpired(env, options) {
  const cfg = options || {};
  const maxRows = Math.max(1, Math.min(1000, Number(cfg.maxRows) || 500));
  const maxRounds = Math.max(1, Math.min(20, Number(cfg.rounds) || 1));
  const cutoff = cfg.now || nowIso();
  let scanned = 0;
  let removed = 0;

  for (let round = 0; round < maxRounds; round++) {
    const rows = await env.DB.prepare(
      'SELECT bucket FROM rate_limits WHERE expires_at < ? ORDER BY expires_at ASC LIMIT ?'
    ).bind(cutoff, maxRows).all();
    const buckets = (rows && rows.results ? rows.results : []).map(r => String(r.bucket)).filter(Boolean);
    if (!buckets.length) break;
    scanned += buckets.length;
    for (let i = 0; i < buckets.length; i += 50) {
      const chunk = buckets.slice(i, i + 50);
      const res = await env.DB.prepare(
        'DELETE FROM rate_limits WHERE bucket IN (' + chunk.map(() => '?').join(',') + ')'
      ).bind(...chunk).run();
      removed += res && res.meta && res.meta.changes != null ? Number(res.meta.changes) : chunk.length;
    }
    if (buckets.length < maxRows) break;
  }

  return { scanned, removed };
}

/* تنظيف فرصي مقيّد بالعزل والوقت، لا يُعطّل الطلب ولا يعتمد على عدّاد هوية */
export function scheduleCleanup(env, ctx) {
  const now = Date.now();
  if (now < nextCleanupAt) return null;
  nextCleanupAt = now + CLEANUP_INTERVAL_MS;
  const task = pruneExpired(env, { maxRows: CLEANUP_MAX_ROWS }).catch(() => null);
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
  return task;
}

/* العامة: تسجيل محاولة ثم إرجاع القرار. */
export async function hit(env, request, scope, options) {
  const cfg = options || {};
  const secret = requireSalt(env);
  const limit = Math.max(1, Number(cfg.limit) || 30);
  const windowSeconds = Math.max(1, Number(cfg.windowSeconds) || 60);
  const windowMs = windowSeconds * 1000;
  const slot = Math.floor(Date.now() / windowMs);
  const identity = clientIdentity(request, env, cfg.identity);
  const bucket = await sha256Hex(secret + '|' + scope + '|' + identity + '|' + slot);
  const now = nowIso();
  const expiresAt = new Date((slot + 1) * windowMs).toISOString();

  const upsert = env.DB.prepare(
    `INSERT INTO rate_limits (bucket, scope, count, window_start, expires_at)
     VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(bucket) DO UPDATE SET count = count + 1`
  ).bind(bucket, scope, now, expiresAt);
  const read = env.DB.prepare('SELECT count FROM rate_limits WHERE bucket = ?').bind(bucket);

  /* الزيادة ذرّية في SQL؛ ثم نقرأ العدّاد. لا نعتمد على شكل نتائج batch
     لأن D1 يعيد صفوف SELECT داخل results بينما بعض المحاكيات لا تفعل. */
  await upsert.run();
  const row = await read.first();
  const count = row && row.count != null ? Number(row.count) || 1 : 1;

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

/* سياسات الحدود المستخدمة في الموقع (مركزية وقابلة للمراجعة)
   login     : حد لكل معرّف حساب (يمنع تخمين كلمة مرور حساب واحد)
   loginIp   : حد لكل عنوان شبكة (يمنع تجاوز الحد السابق بتغيير اسم المستخدم) */
export const LIMITS = {
  bootstrap: { limit: 5, windowSeconds: 15 * 60 },
  login: { limit: 10, windowSeconds: 15 * 60 },
  loginIp: { limit: 12, windowSeconds: 15 * 60 },
  visitor: { limit: 30, windowSeconds: 60 },
  sessions: { limit: 40, windowSeconds: 60 },
  attempts: { limit: 60, windowSeconds: 60 },
  feedback: { limit: 10, windowSeconds: 10 * 60 },
  feedbackDelete: { limit: 10, windowSeconds: 10 * 60 }
};
