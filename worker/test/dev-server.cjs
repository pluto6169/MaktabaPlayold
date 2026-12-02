/* ============================================================
   جسر تطوير محلي فقط (بديل مؤقت عند تعذّر Wrangler):
   يشغّل Worker.fetch على node:http مع D1 عبر node:sqlite.
   ليس Backend إنتاجيًا ولا يُنشر — الإنتاج يستخدم wrangler dev/deploy.
   التشغيل: node worker/test/dev-server.cjs [port]
   ============================================================ */

'use strict';

const http = require('node:http');
const { createHarness } = require('./harness.cjs');

const PORT = Number(process.argv[2]) || 8788;
const HOST = '127.0.0.1';

async function main() {
  const h = await createHarness({ iterations: 10000 });

  const server = http.createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = Object.assign({}, req.headers);
      delete headers.host;
      delete headers['content-length'];

      const request = new Request('http://' + HOST + ':' + PORT + req.url, {
        method: req.method,
        headers,
        body: ['GET', 'HEAD'].indexOf(req.method) > -1 ? undefined : body
      });

      const response = await h.worker.fetch(request, h.env, {});
      const out = Buffer.from(await response.arrayBuffer());
      const resHeaders = {};
      response.headers.forEach((value, key) => { resHeaders[key] = value; });
      res.writeHead(response.status, resHeaders);
      res.end(out);
    } catch (error) {
      console.error('dev-server error:', error);
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'dev_server_error', message: String(error && error.message || error) }));
    }
  });

  server.listen(PORT, HOST, () => {
    console.log('MaktabaPlay dev bridge: http://' + HOST + ':' + PORT + '/admin/');
    console.log('ADMIN_BOOTSTRAP_TOKEN = ' + h.env.ADMIN_BOOTSTRAP_TOKEN);
    console.log('DB: in-memory (node:sqlite) · migrations applied: ' + h.migrations.join(', '));
  });

  process.on('SIGINT', () => { server.close(); h.close(); process.exit(0); });
}

main().catch(error => { console.error(error); process.exit(1); });
