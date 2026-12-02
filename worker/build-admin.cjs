/* ============================================================
   يولّد worker/admin/client.generated.js من المصدر الحقيقي
   worker/admin/client.js، لأن Worker لا يستطيع قراءة الملفات وقت التشغيل.
   شغّله بعد أي تعديل على client.js:  node worker/build-admin.cjs
   ============================================================ */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, 'admin/client.js');
const out = path.join(__dirname, 'admin/client.generated.js');
const code = fs.readFileSync(src, 'utf8');

if (code.indexOf('</script') > -1) {
  console.error('client.js يحتوي </script — سيكسر التضمين.');
  process.exit(1);
}

const banner = '/* مولّد آليًا من admin/client.js — لا تعدّله مباشرة. */\n';
fs.writeFileSync(out, banner + 'export const ADMIN_JS = ' + JSON.stringify(code) + ';\n', 'utf8');
console.log('generated', path.relative(process.cwd(), out), '(' + code.length + ' bytes)');
