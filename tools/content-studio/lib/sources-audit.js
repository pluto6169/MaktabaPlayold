/* ============================================================
   Content Studio — فحص اكتمال سجل المصادر
   تعريف واحد للفجوات يشترك فيه sources.js وreport.js.
   لا يخترع قيمًا: يعلن الناقص فقط.
   ============================================================ */
'use strict';

const ACCESS = ['open', 'subscription', 'print_only', 'local_copy', 'unknown'];
const RIGHTS = ['unknown', 'original', 'licensed', 'public_domain', 'restricted', 'permission_required', 'synthetic_public_domain'];
const REVIEW = ['unreviewed', 'pending', 'cleared', 'denied', 'needs_permission'];
const BIBLIO_FIELDS = ['title', 'author', 'publisher', 'edition', 'date', 'type', 'language', 'access', 'rights', 'citation'];

function gaps(record) {
  const source = record || {};
  const out = [];
  BIBLIO_FIELDS.forEach(field => {
    const value = source[field];
    if (value === undefined || value === null || String(value).trim() === '' || String(value) === 'unknown') out.push(field);
  });
  /* سجلات المرحلة 1 سبقت تعداد الحقوق: تُعلن كفجوة صيغة ولا تُعاد كتابتها */
  if (RIGHTS.indexOf(source.rights) < 0) out.push('rights(enum)');
  if (REVIEW.indexOf(source.reviewStatus) < 0) out.push('reviewStatus');
  if (source.access === 'open' && !source.url) out.push('url');
  if (source.access === 'open' && !source.accessedAt) out.push('accessedAt');
  if (RIGHTS.indexOf(source.rights) > -1 && source.rights !== 'unknown' && source.rights !== 'original' && !source.licenseRef) out.push('licenseRef');
  if (!Array.isArray(source.locations) || !source.locations.length) out.push('locations');
  return out;
}

module.exports = { ACCESS, RIGHTS, REVIEW, BIBLIO_FIELDS, gaps };
