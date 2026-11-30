/* ============================================================
   MaktabaPlay — Node test sandbox
   يشغّل وحدات المتصفح في vm مع localStorage وfetch محليين.
   أدوات الاختبار فقط؛ لا يُحمّل في الصفحات.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '../..');

function makeStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    clear: () => map.clear(),
    _map: map
  };
}

function createSandbox(scripts, options) {
  const opts = options || {};
  const sandbox = {
    console: opts.quiet ? { log() { }, warn() { }, error: console.error, info() { } } : console,
    performance: { now: () => Number(process.hrtime.bigint() / 1000000n) },
    setTimeout,
    clearTimeout,
    URL,
    Promise,
    location: { href: 'http://localhost/' },
    localStorage: opts.storage || makeStorage(),
    document: {
      currentScript: null,
      readyState: 'complete',
      addEventListener() { },
      createElement() { return { classList: { add() { }, remove() { } }, remove() { }, style: {} }; },
      body: { appendChild() { } }
    }
  };
  sandbox.window = sandbox;
  sandbox.fetch = function (url) {
    const clean = String(url).replace('http://localhost/', '').split('?')[0];
    const file = path.join(root, decodeURIComponent(clean));
    return new Promise(resolve => {
      if (!fs.existsSync(file)) {
        resolve({ ok: false, status: 404, text: () => Promise.resolve('') });
        return;
      }
      resolve({ ok: true, status: 200, text: () => Promise.resolve(fs.readFileSync(file, 'utf8')) });
    });
  };

  vm.createContext(sandbox);
  vm.runInContext('globalThis.window = globalThis;', sandbox);
  (scripts || []).forEach(rel => {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  });
  return sandbox;
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function records(rel) {
  const json = readJson(rel);
  return json.records || json.concepts || [];
}

module.exports = { root, createSandbox, makeStorage, readJson, records };
