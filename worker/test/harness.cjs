/* ============================================================
   اختبار Worker محليًا بلا Wrangler:
   D1 عبر node:sqlite + استدعاء fetch handler مباشرة.
   هذا اختبار تكامل حقيقي لمسار الطلب/الاستعلام، وليس محاكاة وهمية.
   ============================================================ */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { D1Database } = require('./d1-sqlite.cjs');

const ROOT = path.join(__dirname, '..');
const BASE = 'https://api.test.local';

function applyMigrations(db) {
  const dir = path.join(ROOT, 'migrations');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
  }
  return files;
}

async function createHarness(options) {
  const opts = options || {};
  const db = new D1Database(opts.location || ':memory:');
  const migrations = applyMigrations(db);
  const worker = (await import('../src/index.js')).default;

  const env = {
    DB: db,
    ADMIN_BOOTSTRAP_TOKEN: opts.bootstrapToken || 'test-bootstrap-token-0123456789',
    PBKDF2_ITERATIONS: String(opts.iterations || 10000),
    ALLOWED_ORIGINS: 'http://localhost:8127,http://127.0.0.1:8127',
    ADMIN_ORIGIN: ''
  };

  let cookie = '';

  async function request(method, pathname, body, extraHeaders) {
    const headers = Object.assign({}, extraHeaders || {});
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (cookie) headers['cookie'] = cookie;
    const res = await worker.fetch(new Request(BASE + pathname, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    }), env, {});
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    let data = null;
    const text = await res.text();
    if (text) {
      try { data = JSON.parse(text); } catch (e) { data = text; }
    }
    return { status: res.status, data, headers: res.headers, setCookie };
  }

  return {
    env,
    db,
    migrations,
    worker,
    request,
    get cookie() { return cookie; },
    set cookie(value) { cookie = value || ''; },
    close() { db.close(); }
  };
}

module.exports = { createHarness };
