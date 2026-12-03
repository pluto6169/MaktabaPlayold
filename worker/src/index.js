/* ============================================================
   MaktabaPlay Worker — API entry point
   Cloudflare Workers + D1. لا Express ولا sqlite3 ولا bcrypt.
   الواجهة الإدارية تُقدَّم من نفس الأصل على /admin/.
   ============================================================ */

import {
  fail, json, readJson, text, withCors, nowIso, constantTimeEqual, getCookie, isSameOriginRequest
} from './http.js';
import * as limit from './ratelimit.js';
import * as auth from './auth.js';
import * as content from './content.js';
import * as events from './events.js';
import * as admin from './admin.js';
import { audit } from './audit.js';
import { ADMIN_HTML } from '../admin/page.js';
import { ADMIN_CSS } from '../admin/styles.js';
import { ADMIN_JS } from '../admin/client.generated.js';

const ADMIN_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'"
].join('; ');

/* حدود المعدل في D1 (لا ذاكرة عزل، ولا IP خام) */
function loginKey(identifier) {
  return String(identifier || '').toLowerCase().slice(0, 120);
}

async function rateLimit(env, request, scope, cfg, identity, ctx) {
  let res;
  try {
    res = await limit.hit(env, request, scope, Object.assign({}, cfg, identity ? { identity } : {}));
  } catch (error) {
    /* فشل مغلق: لا ملح افتراضي معلن. نرفض بوضوح بدل حماية وهمية. */
    if (error && error.name === 'RateLimitConfigError') {
      console.error('rate limit misconfigured:', error.message);
      return fail(503, 'rate_limit_unconfigured',
        'حماية الطلبات غير مهيّأة على الخادم: يلزم ضبط RATE_LIMIT_SALT كسرّ.');
    }
    throw error;
  }
  limit.scheduleCleanup(env, ctx);
  if (res.allowed) return null;
  return fail(429, 'rate_limited', 'طلبات كثيرة؛ حاول بعد قليل', {
    'retry-after': String(res.retryAfter),
    'cache-control': 'no-store'
  });
}

/* كل تعديل إداري من متصفح يجب أن يكون من نفس الأصل */
function crossOriginBlocked(request, method) {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return null;
  return isSameOriginRequest(request) ? null : fail(403, 'cross_origin_forbidden', 'طلب من أصل مختلف مرفوض');
}

function adminHtml() {
  return new Response(ADMIN_HTML, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': ADMIN_CSP,
      'x-frame-options': 'DENY',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer'
    }
  });
}

async function adminGuard(env, request) {
  const account = await auth.requireAdmin(env, request);
  if (!account) return { account: null, response: fail(401, 'unauthorized', 'جلسة إدارة غير صالحة') };
  return { account, response: null };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();
    const isPublicPath = path.indexOf('/api/admin') !== 0 && path.indexOf('/admin') !== 0;

    try {
      if (method === 'OPTIONS' && path.indexOf('/api/') === 0) {
        return withCors(new Response(null, { status: 204 }), request, env);
      }

      /* ── واجهة الإدارة (نفس الأصل) ── */
      if (path === '/admin' || path === '/admin/index.html') return adminHtml();
      if (path === '/admin/styles.css') {
        return new Response(ADMIN_CSS, {
          headers: { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-cache' }
        });
      }
      if (path === '/admin/client.js') {
        return new Response(ADMIN_JS, {
          headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }
        });
      }

      /* ── فحص الصحة ── */
      if (path === '/api/health') {
        const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_accounts').first();
        const salt = limit.saltStatus(env);
        return withCors(json({
          ok: true,
          service: 'maktabaplay-api',
          adminConfigured: !!(row && Number(row.n) > 0),
          /* لا تُكشف قيمة الملح، فقط هل التهيئة مكتملة */
          rateLimitConfigured: salt.configured,
          time: nowIso()
        }), request, env);
      }

      /* ── إعداد أول حساب إدارة (محمي بسر، ويُعطَّل بعد أول نجاح) ── */
      if (path === '/api/admin/bootstrap' && method === 'POST') {
        const crossed = crossOriginBlocked(request, method);
        if (crossed) return crossed;
        const token = env.ADMIN_BOOTSTRAP_TOKEN;
        if (!token) return fail(503, 'bootstrap_disabled', 'لم يُضبط ADMIN_BOOTSTRAP_TOKEN على الخادم');
        const limited = await rateLimit(env, request, 'bootstrap', limit.LIMITS.bootstrap, null, ctx);
        if (limited) return limited;
        const body = await readJson(request);
        if (!body.ok) return fail(body.status, body.error);
        const supplied = request.headers.get('x-bootstrap-token') || body.value.token || '';
        if (!constantTimeEqual(supplied, token)) {
          return fail(403, 'invalid_bootstrap_token', 'رمز الإعداد غير صحيح');
        }
        /* ذرّية: لا فحص-ثم-إدراج. الفهرس الفريد + INSERT..SELECT يمنعان المالك الثاني
           حتى مع طلبين متزامنين، ولا يتركان حالة تهيئة معلّقة عند الفشل. */
        const created = await auth.createFirstOwner(env, {
          email: body.value.email,
          username: body.value.username,
          password: body.value.password
        });
        if (!created.ok) return fail(created.status, created.error);
        const session = await auth.createSession(env, created.account.id, request.headers.get('user-agent'));
        await auth.markBootstrapUsed(env, created.account.id);
        await audit(env, created.account.username, 'admin.bootstrap', 'admin_account', created.account.id, {});
        return json(
          { ok: true, account: created.account, expiresAt: session.expiresAt },
          201,
          { 'set-cookie': auth.sessionCookie(session.token) }
        );
      }

      /* ── دخول/خروج ── */
      if (path === '/api/admin/login' && method === 'POST') {
        const crossedLogin = crossOriginBlocked(request, method);
        if (crossedLogin) return crossedLogin;
        const body = await readJson(request);
        if (!body.ok) return fail(body.status, body.error);
        const identifier = body.value.identifier || body.value.email || body.value.username;
        const key = loginKey(identifier);
        /* حدّان مستقلان: لكل عنوان شبكة (يمنع تجاوز الحساب بتغيير الاسم)
           ولكل معرّف حساب (يمنع تخمين كلمة مرور حساب واحد).
           كلاهما بصمة مملّحة في D1، بلا IP خام ولا اسم مستخدم خام. */
        const limitedIp = await rateLimit(env, request, 'login_ip', limit.LIMITS.loginIp, null, ctx);
        if (limitedIp) return limitedIp;
        const limitedLogin = await rateLimit(env, request, 'login', limit.LIMITS.login, key || 'anonymous', ctx);
        if (limitedLogin) return limitedLogin;
        const account = await auth.verifyLogin(env, identifier, body.value.password);
        if (!account) {
          await audit(env, key || 'unknown', 'admin.login_failed', 'admin_account', null, {});
          return fail(401, 'invalid_credentials', 'بيانات الدخول غير صحيحة');
        }
        const session = await auth.createSession(env, account.id, request.headers.get('user-agent'));
        await audit(env, account.username, 'admin.login', 'admin_account', account.id, {});
        return json({
          ok: true,
          account: { id: account.id, email: account.email, username: account.username, role: account.role },
          expiresAt: session.expiresAt
        }, 200, { 'set-cookie': auth.sessionCookie(session.token) });
      }

      if (path === '/api/admin/logout' && method === 'POST') {
        const current = await auth.currentAdmin(env, request);
        await auth.revokeCurrentSession(env, request);
        if (current) await audit(env, current.username, 'admin.logout', 'admin_account', current.id, {});
        return json({ ok: true }, 200, { 'set-cookie': auth.clearSessionCookie() });
      }

      /* ── من هنا: كل مسارات الإدارة تحتاج جلسة صالحة ── */
      if (path.indexOf('/api/admin/') === 0) {
        const crossed = crossOriginBlocked(request, method);
        if (crossed) return crossed;
        const guard = await adminGuard(env, request);
        if (!guard.account) return guard.response;
        const me = guard.account;

        if (path === '/api/admin/me' && method === 'GET') {
          return json({ ok: true, account: me });
        }

        if (path === '/api/admin/overview' && method === 'GET') {
          return json({ ok: true, data: await admin.overview(env, Object.fromEntries(url.searchParams)) });
        }

        if (path === '/api/admin/sessions' && method === 'GET') {
          return json({ ok: true, data: await admin.listSessions(env, Object.fromEntries(url.searchParams)) });
        }

        const sessionMatch = path.match(/^\/api\/admin\/sessions\/([^/]+)$/);
        if (sessionMatch && method === 'GET') {
          const detail = await admin.sessionDetail(env, decodeURIComponent(sessionMatch[1]));
          if (!detail) return fail(404, 'not_found');
          return json({ ok: true, data: detail });
        }

        if (path === '/api/admin/attempts' && method === 'GET') {
          const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 25));
          const rows = await env.DB.prepare(
            `SELECT id, game_id AS gameId, result, difficulty, duration_ms AS durationMs, created_at AS createdAt
             FROM game_attempts ORDER BY created_at DESC LIMIT ?`
          ).bind(limit).all();
          return json({ ok: true, data: rows.results || [] });
        }

        if (path === '/api/admin/games' && method === 'GET') {
          return json({ ok: true, data: await admin.gamesUsage(env, Object.fromEntries(url.searchParams)) });
        }

        if (path === '/api/admin/feedback' && method === 'GET') {
          return json({ ok: true, data: await admin.listFeedback(env, Object.fromEntries(url.searchParams)) });
        }

        const feedbackMatch = path.match(/^\/api\/admin\/feedback\/([^/]+)$/);
        if (feedbackMatch && method === 'POST') {
          const body = await readJson(request);
          if (!body.ok) return fail(body.status, body.error);
          const res = await admin.moderateFeedback(env, me, decodeURIComponent(feedbackMatch[1]), body.value.status);
          if (!res.ok) return fail(res.status, res.error);
          return json({ ok: true });
        }

        if (path === '/api/admin/content' && method === 'GET') {
          return json({ ok: true, data: await content.listContent(env, Object.fromEntries(url.searchParams)) });
        }

        if (path === '/api/admin/content' && method === 'POST') {
          const body = await readJson(request);
          if (!body.ok) return fail(body.status, body.error);
          const res = await content.createContent(env, me, body.value);
          if (!res.ok) return fail(res.status, res.error, res.message, res.fields ? { 'x-error-fields': res.fields.join(',') } : {});
          return json({ ok: true, record: res.record }, 201);
        }

        const contentMatch = path.match(/^\/api\/admin\/content\/([^/]+)$/);
        if (contentMatch) {
          const id = decodeURIComponent(contentMatch[1]);
          if (method === 'GET') {
            const record = await content.getContent(env, id);
            if (!record) return fail(404, 'not_found');
            return json({ ok: true, record });
          }
          if (method === 'PUT' || method === 'PATCH') {
            const body = await readJson(request);
            if (!body.ok) return fail(body.status, body.error);
            const res = await content.updateContent(env, me, id, body.value);
            if (!res.ok) return fail(res.status, res.error, res.message);
            return json({ ok: true, record: res.record });
          }
        }

        const reviewMatch = path.match(/^\/api\/admin\/content\/([^/]+)\/review$/);
        if (reviewMatch && method === 'POST') {
          const body = await readJson(request);
          if (!body.ok) return fail(body.status, body.error);
          const res = await content.reviewContent(
            env, me, decodeURIComponent(reviewMatch[1]), body.value.decision, body.value.note
          );
          if (!res.ok) {
            return json({ ok: false, error: res.error, message: res.message || res.error, fields: res.fields || null }, res.status);
          }
          return json({ ok: true, record: res.record });
        }

        const revisionsMatch = path.match(/^\/api\/admin\/content\/([^/]+)\/revisions$/);
        if (revisionsMatch && method === 'GET') {
          return json({ ok: true, data: await content.listRevisions(env, decodeURIComponent(revisionsMatch[1])) });
        }

        if (path === '/api/admin/settings' && method === 'GET') {
          return json({ ok: true, settings: await admin.getSettings(env) });
        }
        if (path === '/api/admin/settings' && method === 'PUT') {
          const body = await readJson(request);
          if (!body.ok) return fail(body.status, body.error);
          const res = await admin.saveSettings(env, me, body.value);
          if (!res.ok) return fail(res.status, res.error, res.message);
          return json({ ok: true, settings: res.settings });
        }

        if (path === '/api/admin/audit' && method === 'GET') {
          return json({ ok: true, data: await admin.listAudit(env, Object.fromEntries(url.searchParams)) });
        }

        return fail(404, 'not_found');
      }

      /* ── Public Content API ── */
      if (path === '/api/content/public' && method === 'GET') {
        return withCors(json(await content.publicContent(env)), request, env);
      }
      if (path === '/api/settings/public' && method === 'GET') {
        return withCors(json({ ok: true, settings: await admin.publicSettings(env) }), request, env);
      }

      /* ── الزوار والموافقة ── */
      if (path === '/api/visitors' && method === 'POST') {
        const limitedVisitor = await rateLimit(env, request, 'visitors', limit.LIMITS.visitor, null, ctx);
        if (limitedVisitor) return limitedVisitor;
        const body = await readJson(request);
        if (!body.ok) return fail(body.status, body.error);
        const visitor = await events.ensureVisitor(env, body.value.visitorId, !!body.value.consent, body.value.deleteToken);
        if (!visitor) return fail(400, 'invalid_visitor');
        return withCors(json({ ok: true, visitorId: visitor.id, consent: Number(visitor.consent) === 1 }), request, env);
      }
      if (path === '/api/consent' && method === 'POST') {
        const limitedConsent = await rateLimit(env, request, 'visitors', limit.LIMITS.visitor, null, ctx);
        if (limitedConsent) return limitedConsent;
        const body = await readJson(request);
        if (!body.ok) return fail(body.status, body.error);
        const res = await events.setConsent(env, body.value.visitorId, !!body.value.granted, body.value.deleteToken);
        if (!res.ok) return fail(res.status, res.error);
        return withCors(json({ ok: true, consent: res.consent }), request, env);
      }
      const visitorDelete = path.match(/^\/api\/visitors\/([^/]+)$/);
      if (visitorDelete && method === 'DELETE') {
        const deleteToken = request.headers.get('x-visitor-token') || '';
        const res = await events.purgeVisitor(env, decodeURIComponent(visitorDelete[1]), deleteToken);
        if (!res.ok) return fail(res.status, res.error);
        return withCors(json({ ok: true, deleted: true }), request, env);
      }

      /* ── مزامنة أحداث التعلم ── */
      if (path === '/api/events/sessions' && method === 'POST') {
        const limitedSessions = await rateLimit(env, request, 'sessions', limit.LIMITS.sessions, null, ctx);
        if (limitedSessions) return limitedSessions;
        const body = await readJson(request, 128 * 1024);
        if (!body.ok) return fail(body.status, body.error);
        const res = await events.ingestSessions(env, body.value);
        if (!res.ok) return fail(res.status, res.error);
        return withCors(json(res), request, env);
      }
      if (path === '/api/events/attempts' && method === 'POST') {
        const limitedAttempts = await rateLimit(env, request, 'attempts', limit.LIMITS.attempts, null, ctx);
        if (limitedAttempts) return limitedAttempts;
        const body = await readJson(request, 256 * 1024);
        if (!body.ok) return fail(body.status, body.error);
        const res = await events.ingestAttempts(env, body.value);
        if (!res.ok) return fail(res.status, res.error);
        return withCors(json(res), request, env);
      }

      /* ── تقييم المستخدم ── */
      if (path === '/api/feedback' && method === 'POST') {
        const limitedFeedback = await rateLimit(env, request, 'feedback', limit.LIMITS.feedback, null, ctx);
        if (limitedFeedback) return limitedFeedback;
        const body = await readJson(request, 16 * 1024);
        if (!body.ok) return fail(body.status, body.error);
        const res = await events.submitFeedback(env, body.value);
        if (!res.ok) return fail(res.status, res.error);
        return withCors(json(res), request, env);
      }

      /* حذف تقييم مستقل (بلا معرّف زائر) بسرّ الحذف الخاص به فقط */
      const feedbackDelete = path.match(/^\/api\/feedback\/([^/]+)$/);
      if (feedbackDelete && method === 'DELETE') {
        const limitedFeedbackDelete = await rateLimit(env, request, 'feedback_delete', limit.LIMITS.feedbackDelete, null, ctx);
        if (limitedFeedbackDelete) return limitedFeedbackDelete;
        const token = request.headers.get('x-feedback-token') || '';
        const res = await events.deleteFeedback(env, decodeURIComponent(feedbackDelete[1]), token);
        if (!res.ok) return fail(res.status, res.error);
        return withCors(json({ ok: true, deleted: true }), request, env);
      }

      if (path.indexOf('/api/') === 0) return fail(404, 'not_found');
      return withCors(fail(404, 'not_found', 'مسار غير معروف'), request, env);
    } catch (error) {
      const message = String(error && error.message || error);
      const missingTable = /no such table/i.test(message);
      console.error('worker error', message);
      return withCors(json({
        ok: false,
        error: missingTable ? 'database_not_initialized' : 'internal_error',
        message: missingTable ? 'طبّق migrations على قاعدة D1 أولًا' : 'خطأ داخلي في الخادم'
      }, 500), request, env);
    }
  },

  /* ── جدولة التنظيف (Cron Trigger): حذف صفوف حدود المعدل المنتهية ──
     مستقلة عن أي هوية أو عدّاد طلبات، ومحدودة الصفوف لكل تشغيل. */
  async scheduled(event, env, ctx) {
    const task = limit.pruneExpired(env, { maxRows: 500, rounds: 4 })
      .then(result => {
        if (result && result.removed) console.log('rate_limits pruned:', result.removed);
        return result;
      })
      .catch(error => {
        console.error('rate limit cleanup failed', String(error && error.message || error));
        return null;
      });
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(task);
    return task;
  }
};
