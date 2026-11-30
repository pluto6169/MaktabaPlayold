/* ============================================================
   Content Studio — CLI helpers
   تحليل وسائط بسيط، قراءة/كتابة ذرّية، وقواعد الأدوار المحلية.
   الدور هنا تصنيف سير عمل محلي لا هوية آمنة (انظر الوثائق).
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');

const ROLES = ['author', 'academic', 'rights', 'publisher'];

function parseArgs(argv) {
  const args = { _: [], flags: {} };
  const list = argv || [];
  for (let i = 0; i < list.length; i++) {
    const token = list[i];
    if (token === '--') { args._ = args._.concat(list.slice(i + 1)); break; }
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = list[i + 1];
      if (next === undefined || next.startsWith('--')) {
        args.flags[key] = true;
      } else {
        args.flags[key] = next;
        i++;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function nowIso() {
  return process.env.MP_STUDIO_NOW || new Date().toISOString();
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

function writeTextAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function appendJsonl(file, row) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(row) + '\n', 'utf8');
}

function readJsonl(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      try { return JSON.parse(line); } catch (e) { return null; }
    })
    .filter(Boolean);
}

function die(message, code) {
  console.error('✗ ' + message);
  process.exit(code || 1);
}

/* الدور والمستخدم: تصنيف سير عمل محلي، لا مصادقة */
function actorFrom(flags, requiredRole) {
  const actor = String(flags.actor || '').trim();
  const role = String(flags.role || '').trim();
  if (!actor) die('مطلوب --actor <اسم أو معرّف محلي> لتسجيل القرار');
  if (!role) die('مطلوب --role <' + ROLES.join('|') + '>');
  if (ROLES.indexOf(role) < 0) die('دور غير معروف: ' + role);
  if (requiredRole && role !== requiredRole) die('هذه العملية تتطلب دور ' + requiredRole + ' (المُعطى: ' + role + ')');
  return { actor, role };
}

function table(rows, headers) {
  if (!rows.length) return;
  const widths = headers.map((h, i) => Math.max(String(h).length, ...rows.map(r => String(r[i] === undefined ? '' : r[i]).length)));
  const line = arr => '  ' + arr.map((v, i) => String(v === undefined ? '' : v).padEnd(widths[i])).join('  ');
  console.log(line(headers));
  console.log('  ' + widths.map(w => '-'.repeat(w)).join('  '));
  rows.forEach(r => console.log(line(r)));
}

module.exports = {
  ROOT,
  ROLES,
  parseArgs,
  nowIso,
  readJson,
  writeJsonAtomic,
  writeTextAtomic,
  appendJsonl,
  readJsonl,
  actorFrom,
  die,
  table
};
