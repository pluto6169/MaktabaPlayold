#!/usr/bin/env node
/* ============================================================
   server.js — خادم الاستوديو المحلي (127.0.0.1 فقط)
   التشغيل: node tools/content-studio/server.js [--port 8788]
   ملاحظة: لا مصادقة حقيقية. الأدوار تصنيف سير عمل محلي،
   والخادم يرفض الاستماع على غير loopback.
   ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { parseArgs, nowIso, table } = require('./lib/cli');
const studio = require('./lib/studio');
const recordsLib = require('./lib/records');
const reviewLib = require('./lib/apply-review');
const similarity = require('./lib/similarity');
const exporter = require('./lib/exporter');
const V = require('./lib/validate');
const { context, blockersFor } = require('./lib/gates');

const HOST = '127.0.0.1';
const UI_DIR = path.join(__dirname, 'ui');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8'
};
const MAX_BODY = 4 * 1024 * 1024;

function send(res, status, body, type) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('الطلب أكبر من الحد المسموح')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try { resolve(JSON.parse(text)); }
      catch (e) { reject(new Error('JSON غير صالح')); }
    });
    req.on('error', reject);
  });
}

function recordSummary(ws, ctx, record) {
  const blockers = blockersFor(record, ctx);
  return {
    id: record.id,
    recordType: record.recordType,
    contentStatus: record.contentStatus,
    rightsStatus: record.rightsStatus,
    usagePolicy: record.usagePolicy,
    domain: record.domain || '',
    version: record.version,
    text: (record.content && record.content.text) || (record.title || ''),
    author: (record._studio && record._studio.author) || '',
    missing: recordsLib.missingFields(record),
    blockers
  };
}

function statePayload() {
  const ws = studio.loadWorkspace();
  const config = studio.loadConfig();
  const ctx = context(ws, config, { decisionsOf: studio.latestDecisions, hashOf: studio.recordHash });
  const list = Object.keys(ws.records).map(id => recordSummary(ws, ctx, ws.records[id]))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return {
    now: nowIso(),
    config: { policy: config.policy, packages: Object.keys(config.packages || {}) },
    sources: Object.keys(ws.sources).length,
    records: list,
    audit: studio.readAudit().slice(-40),
    types: recordsLib.TYPE_SPEC,
    limits: { note: 'أداة محلية بلا مصادقة؛ الأدوار تصنيف سير عمل فقط.' }
  };
}

async function handleApi(req, res, pathname, query) {
  if (req.method === 'GET' && pathname === '/api/state') {
    return send(res, 200, statePayload());
  }
  if (req.method === 'GET' && pathname === '/api/audit') {
    const id = String(query.get('id') || '');
    const rows = studio.readAudit().filter(row => !id || row.recordId === id);
    return send(res, 200, { audit: rows });
  }
  if (req.method === 'GET' && pathname === '/api/record') {
    const ws = studio.loadWorkspace();
    const record = ws.records[String(query.get('id') || '')];
    if (!record) return send(res, 404, { error: 'سجل غير موجود' });
    const config = studio.loadConfig();
    const ctx = context(ws, config, { decisionsOf: studio.latestDecisions, hashOf: studio.recordHash });
    return send(res, 200, {
      record,
      blockers: blockersFor(record, ctx),
      missing: recordsLib.missingFields(record),
      audit: studio.readAudit().filter(row => row.recordId === record.id)
    });
  }
  if (req.method === 'GET' && pathname === '/api/duplicates') {
    const ws = studio.loadWorkspace();
    const pairs = similarity.detect(Object.keys(ws.records).map(id => ws.records[id]), ws.sources);
    return send(res, 200, { pairs, threshold: similarity.NEAR_THRESHOLD });
  }
  if (req.method === 'GET' && pathname === '/api/build') {
    const ws = studio.loadWorkspace();
    const plan = exporter.plan(ws, String(query.get('package') || 'knowledge'));
    return send(res, 200, {
      ok: plan.ok,
      package: plan.package,
      errors: plan.errors || [],
      included: plan.included.length,
      excluded: (plan.excluded || []).map(row => ({ id: row.id, reasons: row.reasons.map(b => b.code) })),
      files: plan.files || []
    });
  }

  if (req.method === 'POST' && pathname === '/api/record') {
    const body = await readBody(req);
    if (body.role !== 'author') return send(res, 403, { error: 'الإنشاء يتطلب دور author' });
    if (!body.actor) return send(res, 400, { error: 'مطلوب actor' });
    const ws = studio.loadWorkspace();
    const id = String((body.record && body.record.id) || '').trim();
    if (!id) return send(res, 400, { error: 'المعرّف الثابت إلزامي' });
    if (ws.records[id]) return send(res, 409, { error: 'المعرّف مستخدم بالفعل' });
    if (!recordsLib.TYPE_SPEC[body.type]) return send(res, 400, { error: 'نوع غير مدعوم' });
    let record;
    try { record = recordsLib.createRecord(body.type, Object.assign({}, body.record, { id }), body.actor); }
    catch (e) { return send(res, 400, { error: String(e.message || e) }); }
    ws.records[id] = record;
    studio.saveWorkspace(ws);
    studio.audit({
      action: 'create', recordId: id, recordType: body.type, actor: body.actor, role: 'author',
      recordVersion: record.version, recordHash: studio.recordHash(record), from: null,
      to: { contentStatus: record.contentStatus, rightsStatus: record.rightsStatus, usagePolicy: record.usagePolicy }
    });
    return send(res, 201, { record, missing: recordsLib.missingFields(record) });
  }

  if (req.method === 'PUT' && pathname === '/api/record') {
    const body = await readBody(req);
    if (body.role !== 'author') return send(res, 403, { error: 'التعديل يتطلب دور author' });
    if (!body.actor) return send(res, 400, { error: 'مطلوب actor' });
    const ws = studio.loadWorkspace();
    const current = ws.records[String(body.id || '')];
    if (!current) return send(res, 404, { error: 'سجل غير موجود' });
    studio.archiveVersion(current);
    const next = recordsLib.versionAfterEdit(recordsLib.applyPatch(current, body.patch || {}, body.actor));
    ws.records[String(body.id)] = next;
    studio.saveWorkspace(ws);
    studio.audit({
      action: 'edit', recordId: String(body.id), recordType: next.recordType, actor: body.actor, role: 'author',
      recordVersion: next.version, recordHash: studio.recordHash(next), previousHash: studio.recordHash(current),
      from: { contentStatus: current.contentStatus, rightsStatus: current.rightsStatus, usagePolicy: current.usagePolicy, version: current.version },
      to: { contentStatus: next.contentStatus, rightsStatus: next.rightsStatus, usagePolicy: next.usagePolicy, version: next.version },
      note: String(body.note || '')
    });
    return send(res, 200, { record: next, missing: recordsLib.missingFields(next) });
  }

  if (req.method === 'POST' && pathname === '/api/review') {
    const body = await readBody(req);
    const ws = studio.loadWorkspace();
    const result = reviewLib.apply(ws, body);
    return send(res, result.status || 200, result);
  }

  if (req.method === 'POST' && pathname === '/api/import/preview') {
    const body = await readBody(req);
    if (body.role !== 'author') return send(res, 403, { error: 'الاستيراد يتطلب دور author' });
    if (!recordsLib.TYPE_SPEC[body.type]) return send(res, 400, { error: 'نوع غير مدعوم' });
    let list;
    try {
      const json = typeof body.text === 'string' ? JSON.parse(body.text) : body.records;
      list = Array.isArray(json) ? json : (json && json.records) || [];
      if (!Array.isArray(list)) throw new Error('لا مصفوفة سجلات');
    } catch (e) {
      return send(res, 400, { error: 'تحليل فاشل: ' + String(e.message || e) });
    }
    const ws = studio.loadWorkspace();
    const accepted = [];
    const rejected = [];
    list.forEach((item, index) => {
      const id = String((item && item.id) || '').trim();
      if (!id) { rejected.push({ row: index + 1, reason: 'بلا معرّف' }); return; }
      if (ws.records[id]) { rejected.push({ row: index + 1, id, reason: 'معرّف موجود مسبقًا' }); return; }
      let record;
      try { record = recordsLib.createRecord(body.type, Object.assign({}, item, { id, contentStatus: 'review', rightsStatus: 'unknown', usagePolicy: 'private_review' }), body.actor); }
      catch (e) { rejected.push({ row: index + 1, id, reason: String(e.message || e) }); return; }
      const missing = recordsLib.missingFields(record);
      if (missing.length) { rejected.push({ row: index + 1, id, reason: 'ناقص: ' + missing.join(', ') }); return; }
      accepted.push(record);
    });
    return send(res, 200, { accepted, rejected, note: 'معاينة فقط — لا كتابة من الواجهة. استخدم import.js --commit.' });
  }

  return send(res, 404, { error: 'مسار API غير معروف' });
}

function serveStatic(res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(UI_DIR, rel);
  if (file.indexOf(UI_DIR + path.sep) !== 0 && file !== path.join(UI_DIR, 'index.html')) {
    return send(res, 403, 'ممنوع');
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'غير موجود');
  const type = MIME[path.extname(file)] || 'application/octet-stream';
  return send(res, 200, fs.readFileSync(file), type);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const port = Number(args.flags.port || process.env.MP_STUDIO_PORT || 8788);
  const ws = studio.loadWorkspace();
  if (!Object.keys(ws.records).length) {
    console.error('✗ مساحة العمل فارغة. شغّل: node tools/content-studio/init.js');
    process.exit(1);
  }

  const server = http.createServer((req, res) => {
    const parsed = new URL(req.url, 'http://' + HOST + ':' + port);
    const pathname = parsed.pathname;
    if (pathname.indexOf('/api/') === 0) {
      handleApi(req, res, pathname, parsed.searchParams).catch(err => {
        send(res, 400, { error: String(err && err.message || err) });
      });
      return;
    }
    serveStatic(res, pathname);
  });

  server.on('error', err => {
    console.error('✗ تعذّر تشغيل الخادم: ' + (err && err.message || err));
    process.exit(1);
  });

  server.listen(port, HOST, () => {
    console.log('Content Studio (محلي) → http://' + HOST + ':' + port);
    console.log('  السجلات: ' + Object.keys(ws.records).length + ' · المنافذ على loopback فقط');
    console.log('  أداة داخلية: لا تُنشر ولا تُربط من الموقع العام.');
  });
}

main();
