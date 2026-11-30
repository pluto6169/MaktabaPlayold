#!/usr/bin/env node
/* ============================================================
   review.js — قرار مراجعة أكاديمية أو حقوقية (بوابتان مستقلتان)
   التشغيل:
     node tools/content-studio/review.js <id> --gate academic \
       --decision approve --note "..." --actor "اسم" --role academic
     node tools/content-studio/review.js <id> --gate rights \
       --decision approve --rights licensed --note "..." \
       --actor "اسم" --role rights
     node tools/content-studio/review.js <id> --decision retire \
       --note "..." --actor "اسم" --role publisher
   المنطق المشترك في lib/apply-review.js (يستخدمه CLI والواجهة).
   ============================================================ */
'use strict';

const { parseArgs, actorFrom, die } = require('./lib/cli');
const studio = require('./lib/studio');
const reviewLib = require('./lib/apply-review');

function main() {
  const args = parseArgs(process.argv.slice(2));
  const id = String(args._[0] || args.flags.id || '').trim();
  if (!id) die('مطلوب معرّف السجل');

  const decision = String(args.flags.decision || '').trim();
  if (!decision) die('مطلوب --decision');

  const retired = decision === 'retire';
  const gate = String(args.flags.gate || (retired ? '' : '')).trim();
  if (!retired && gate !== 'academic' && gate !== 'rights') die('مطلوب --gate academic|rights');

  const requiredRole = retired ? 'publisher' : (gate === 'academic' ? 'academic' : 'rights');
  const { actor, role } = actorFrom(args.flags, requiredRole);

  const ws = studio.loadWorkspace();
  const result = reviewLib.apply(ws, {
    id,
    gate,
    decision,
    note: String(args.flags.note || ''),
    actor,
    role,
    rights: args.flags.rights,
    allowSelfReview: !!args.flags['allow-self-review']
  });

  if (!result.ok) {
    console.error('✗ ' + result.message);
    (result.blockers || []).forEach(b => console.error('   - ' + b.code + ': ' + b.message));
    process.exitCode = 1;
    return;
  }

  if (result.deferred) {
    console.log('⚠ ' + result.message);
    console.log('  السياسة تتطلب مراجعًا مستقلًا (config.policy.requireIndependentAcademicReview).');
  } else {
    console.log('✓ ' + result.message + ': ' + result.audit.gate + '/' + result.audit.decision + ' على ' + id);
  }
  const record = result.record;
  console.log('  الحالة: ' + record.contentStatus + ' · الحقوق: ' + record.rightsStatus + ' · الاستخدام: ' + record.usagePolicy);
  if (result.exportable) console.log('  مؤهل للنشر العام الآن.');
  else if (result.remaining && result.remaining.length) {
    console.log('  لم يصبح مؤهلًا للنشر بعد: ' + result.remaining.join(', '));
  }
}

main();
