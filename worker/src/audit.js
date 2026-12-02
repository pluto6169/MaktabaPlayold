/* ============================================================
   MaktabaPlay Worker — Audit log helper
   تفاصيل آمنة ومحدودة فقط (بلا كلمات مرور أو رموز).
   ============================================================ */

import { nowIso } from './http.js';

export async function audit(env, actor, action, entityType, entityId, details) {
  const safe = {};
  const src = details && typeof details === 'object' ? details : {};
  Object.keys(src).slice(0, 20).forEach(key => {
    const value = src[key];
    if (value == null) return;
    if (typeof value === 'string') safe[key] = value.slice(0, 200);
    else if (typeof value === 'number' || typeof value === 'boolean') safe[key] = value;
    else if (Array.isArray(value)) safe[key] = value.slice(0, 20).map(v => String(v).slice(0, 80));
    else safe[key] = String(value).slice(0, 120);
  });
  try {
    await env.DB.prepare(
      `INSERT INTO audit_log (actor, action, entity_type, entity_id, created_at, details_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(
      String(actor || 'system').slice(0, 120), String(action).slice(0, 80),
      String(entityType || '').slice(0, 60), String(entityId || '').slice(0, 120),
      nowIso(), JSON.stringify(safe)
    ).run();
  } catch (e) {
    /* السجل لا يكسر العملية الأساسية */
  }
}
