/* ============================================================
   MaktabaPlay Worker — integration tests
   التشغيل: node worker/test/run.js
   يغطي أول دورة تشغيل كاملة: إعداد الإدارة → الدخول → المحتوى
   → النشر العام → الجلسات والمحاولات → التقييمات → لوحة الإدارة.
   ============================================================ */

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHarness } = require('./harness.cjs');

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    console.log('  ✓ ' + name);
  } catch (error) {
    results.push({ name, ok: false, error });
    console.log('  ✗ ' + name + ' — ' + error.message);
  }
}

async function main() {
  const h = await createHarness();
  const BOOT = h.env.ADMIN_BOOTSTRAP_TOKEN;
  const VISITOR = 'visitor_test_0001';
  const VISITOR_B = 'visitor_test_0002';
  const DELETE_TOKEN = 'delete-token-test-0000000000000001';
  const DELETE_TOKEN_B = 'delete-token-test-0000000000000002';

  console.log('\n1) صحة الخدمة والإعداد الأول');
  let r = await h.request('GET', '/api/health');
  check('health 200 وقاعدة فارغة بلا حساب إدارة', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.ok, true);
    assert.equal(r.data.adminConfigured, false);
  });

  r = await h.request('POST', '/api/admin/bootstrap', {
    email: 'owner@example.com', username: 'owner', password: 'StrongPass123'
  }, { 'x-bootstrap-token': 'wrong-token' });
  check('الإعداد يرفض رمزًا خاطئًا', () => assert.equal(r.status, 403));

  r = await h.request('GET', '/api/admin/overview');
  check('API الإدارة يرفض بلا جلسة', () => assert.equal(r.status, 401));

  h.cookie = '';
  r = await h.request('POST', '/api/admin/bootstrap', {
    email: 'owner@example.com', username: 'owner', password: 'StrongPass123'
  }, { 'x-bootstrap-token': BOOT });
  check('إنشاء أول حساب إدارة', () => {
    assert.equal(r.status, 201);
    assert.equal(r.data.account.username, 'owner');
    assert.match(r.setCookie || '', /mp_admin_session=/);
    assert.match(r.setCookie, /HttpOnly/);
    assert.match(r.setCookie, /Secure/);
    assert.match(r.setCookie, /SameSite=Strict/);
  });

  const adminCookie = h.cookie;

  r = await h.request('POST', '/api/admin/bootstrap', {
    email: 'second@example.com', username: 'second', password: 'StrongPass123'
  }, { 'x-bootstrap-token': BOOT });
  check('الإعداد يُغلق بعد وجود حساب', () => assert.equal(r.status, 409));

  console.log('\n2) الدخول والخروج');
  r = await h.request('GET', '/api/admin/me');
  check('الجلسة الحالية صالحة', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.account.username, 'owner');
  });

  r = await h.request('POST', '/api/admin/logout');
  check('تسجيل الخروج ينجح', () => assert.equal(r.status, 200));
  h.cookie = '';
  r = await h.request('GET', '/api/admin/me');
  check('بعد الخروج: 401', () => assert.equal(r.status, 401));

  r = await h.request('POST', '/api/admin/login', { identifier: 'owner', password: 'wrong-password' });
  check('كلمة مرور خاطئة تُرفض', () => assert.equal(r.status, 401));

  r = await h.request('POST', '/api/admin/login', { identifier: 'owner', password: 'StrongPass123' });
  check('الدخول الصحيح يصدر جلسة', () => {
    assert.equal(r.status, 200);
    assert.match(r.setCookie || '', /mp_admin_session=/);
  });
  h.cookie = adminCookie;
  r = await h.request('GET', '/api/admin/me');
  if (r.status !== 200) {
    r = await h.request('POST', '/api/admin/login', { identifier: 'owner', password: 'StrongPass123' });
  }

  console.log('\n3) استوديو المحتوى');
  r = await h.request('POST', '/api/admin/content', {
    recordType: 'term',
    language: 'ar',
    domain: 'indexing',
    content: { text: 'مصطلح تجريبي للاختبار' },
    rightsStatus: 'unknown',
    usagePolicy: 'private_review',
    contentStatus: 'draft'
  });
  const recordId = r.data && r.data.record && r.data.record.id;
  check('إنشاء سجل كمسودة', () => {
    assert.equal(r.status, 201);
    assert.ok(recordId);
    assert.equal(r.data.record.contentStatus, 'draft');
    assert.equal(r.data.record.eligible, false);
  });

  r = await h.request('POST', '/api/admin/content/' + recordId + '/review', { decision: 'approve' });
  check('رفض نشر سجل حقوقه غير محسومة', () => {
    assert.equal(r.status, 409);
    assert.equal(r.data.error, 'not_eligible');
  });

  r = await h.request('PUT', '/api/admin/content/' + recordId, {
    rightsStatus: 'original',
    usagePolicy: 'public_runtime',
    contentStatus: 'review'
  });
  check('تعديل الحقوق وسياسة الاستخدام', () => assert.equal(r.status, 200));

  r = await h.request('PUT', '/api/admin/content/' + recordId, { contentStatus: 'approved' });
  check('لا يمكن الاعتماد من مسار التعديل', () => {
    assert.equal(r.status, 409);
    assert.equal(r.data.error, 'use_review_endpoint');
  });

  r = await h.request('POST', '/api/admin/content/' + recordId + '/review', { decision: 'approve', note: 'مراجعة أولى' });
  check('اعتماد السجل المؤهل', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.record.contentStatus, 'approved');
    assert.equal(r.data.record.review.reviewer, 'owner');
    assert.ok(r.data.record.review.reviewedAt);
  });

  r = await h.request('GET', '/api/admin/content/' + recordId + '/revisions');
  check('سجل النسخ يحفظ التعديل والاعتماد', () => {
    assert.equal(r.status, 200);
    assert.ok(r.data.data.length >= 3);
  });

  /* شرط إضافي: الاعتماد وحده لا يكفي للمعلومات الخارجية بلا دليل */
  r = await h.request('POST', '/api/admin/content', {
    recordType: 'fact', language: 'ar', domain: 'indexing',
    content: { text: 'معلومة بلا مرجع' },
    rightsStatus: 'original', usagePolicy: 'public_runtime', contentStatus: 'review'
  });
  const factId = r.data && r.data.record && r.data.record.id;
  r = await h.request('POST', '/api/admin/content/' + factId + '/review', { decision: 'approve' });
  check('لا يُعتمد Fact بلا مرجع أو إعلان تأليف', () => {
    assert.equal(r.status, 409);
    assert.equal(r.data.message, 'معلومة بلا مرجع دليل أو إعلان تأليف');
  });
  r = await h.request('PUT', '/api/admin/content/' + factId, {
    evidenceRefs: [{ sourceId: 'src-ddc-23', locator: { page: 1 } }]
  });
  check('إضافة مرجع دليل تجعل السجل قابلًا للاعتماد', () => assert.equal(r.status, 200));
  r = await h.request('POST', '/api/admin/content/' + factId + '/review', { decision: 'approve' });
  check('Fact موثق يُعتمد', () => assert.equal(r.status, 200));

  const publicRes = await h.request('GET', '/api/content/public');
  check('Public API يعرض السجل المعتمد فقط', () => {
    assert.equal(publicRes.status, 200);
    const hit = publicRes.data.records.find(x => x.id === recordId);
    assert.ok(hit);
    assert.equal(hit.contentStatus, 'approved');
    assert.ok(publicRes.data.version);
  });

  console.log('\n4) الجلسات والمحاولات والموافقة');
  r = await h.request('POST', '/api/events/sessions', {
    visitorId: VISITOR,
    events: [{ id: 'sess_no_consent_1', gameId: 'ladder', score: 10, correct: 1, total: 2 }]
  });
  check('لا تُقبل أحداث من زائر بلا موافقة', () => assert.equal(r.status, 403));

  r = await h.request('POST', '/api/visitors', { visitorId: VISITOR, consent: true, deleteToken: DELETE_TOKEN });
  check('تسجيل زائر مجهول بموافقة', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.consent, true);
  });
  const storedToken = await h.db.prepare('SELECT delete_token_hash FROM visitors WHERE id = ?').bind(VISITOR).first();
  check('الخادم يحفظ بصمة سرّ الحذف لا السرّ نفسه', () => {
    assert.ok(storedToken && storedToken.delete_token_hash);
    assert.notEqual(storedToken.delete_token_hash, DELETE_TOKEN);
  });

  const sessionEvent = {
    id: 'sess_test_0001', gameId: 'ladder', score: 80, correct: 8, total: 10,
    wrong: 2, difficulty: 2, durationMs: 45000, resultType: 'accuracy', xp: 34
  };
  r = await h.request('POST', '/api/events/sessions', { visitorId: VISITOR, events: [sessionEvent] });
  check('تسجيل جلسة مكتملة', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.accepted, 1);
  });

  r = await h.request('POST', '/api/events/sessions', { visitorId: VISITOR, events: [sessionEvent] });
  check('منع تكرار نفس الجلسة', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.accepted, 0);
    assert.equal(r.data.duplicates, 1);
  });

  const attemptEvent = {
    id: 'att_test_0001', sessionId: 'sess_test_0001', gameId: 'ladder', challengeId: 'ch-1',
    conceptIds: ['ddc'], skillIds: ['skill-classification'], objectiveIds: ['obj-ddc-hierarchy'],
    result: 'correct', difficulty: 2, durationMs: 5200, at: new Date().toISOString(),
    misconception: 'نص حر يجب ألا يُخزَّن'
  };
  r = await h.request('POST', '/api/events/attempts', { visitorId: VISITOR, events: [attemptEvent] });
  check('تسجيل محاولة تعليمية', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.accepted, 1);
  });

  r = await h.request('POST', '/api/events/attempts', { visitorId: VISITOR, events: [attemptEvent] });
  check('منع تكرار نفس المحاولة', () => {
    assert.equal(r.data.accepted, 0);
    assert.equal(r.data.duplicates, 1);
  });

  const stored = await h.db.prepare('SELECT concept_ids, skill_ids, objective_ids FROM game_attempts WHERE id = ?')
    .bind('att_test_0001').first();
  check('المحاولة تحفظ المعرّفات فقط بلا نصوص حرة', () => {
    assert.deepEqual(JSON.parse(stored.concept_ids), ['ddc']);
    assert.deepEqual(JSON.parse(stored.skill_ids), ['skill-classification']);
    const raw = JSON.stringify(stored);
    assert.ok(raw.indexOf('misconception') === -1);
    assert.ok(raw.indexOf('نص حر') === -1);
  });

  console.log('\n5) لوحة الإدارة (بيانات حقيقية)');
  r = await h.request('GET', '/api/admin/overview?days=30');
  check('النظرة العامة تعرض الجلسات والمحاولات', () => {
    assert.equal(r.status, 200);
    assert.ok(r.data.data.sessions >= 1);
    assert.ok(r.data.data.attempts >= 1);
    assert.ok(r.data.data.visitors >= 1);
    assert.ok(r.data.data.topGames.some(g => g.gameId === 'ladder'));
  });

  r = await h.request('GET', '/api/admin/sessions?page=1&limit=10');
  const firstSessionId = r.data && r.data.data.sessions[0] && r.data.data.sessions[0].id;
  check('جدول الجلسات يعيد الجلسة المسجلة', () => {
    assert.equal(r.status, 200);
    assert.ok(r.data.data.total >= 1);
    assert.equal(r.data.data.sessions[0].visitorType, 'anonymous');
  });

  r = await h.request('GET', '/api/admin/sessions/' + firstSessionId);
  check('تفاصيل الجلسة تعرض المحاولات', () => {
    assert.equal(r.status, 200);
    assert.ok(r.data.data.attempts.length >= 1);
  });

  r = await h.request('GET', '/api/admin/games');
  check('الألعاب التسع تظهر جميعها', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.data.length, 9);
  });

  console.log('\n6) تقييمات المستخدمين');
  r = await h.request('POST', '/api/feedback', {
    visitorId: VISITOR, gameId: 'ladder', rating: 5, comment: 'تجربة واضحة', sessionId: 'sess_test_0001'
  });
  check('إرسال تقييم لعبة', () => assert.equal(r.status, 200));
  const feedbackId = r.data && r.data.id;

  r = await h.request('POST', '/api/feedback', {
    visitorId: VISITOR, gameId: 'ladder', rating: 4, sessionId: 'sess_test_0001'
  });
  check('منع تقييمين لنفس الجلسة', () => assert.equal(r.status, 409));

  r = await h.request('GET', '/api/admin/feedback?page=1');
  check('التقييم يظهر في لوحة الإدارة', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.data.total, 1);
    assert.equal(r.data.data.feedback[0].rating, 5);
  });

  r = await h.request('POST', '/api/admin/feedback/' + feedbackId, { status: 'archived' });
  check('أرشفة تقييم بلا حذف', () => {
    assert.equal(r.status, 200);
  });
  const archived = await h.db.prepare('SELECT review_status FROM feedback WHERE id = ?').bind(feedbackId).first();
  check('التقييم المؤرشف يبقى في القاعدة', () => assert.equal(archived.review_status, 'archived'));

  console.log('\n7) إعدادات الموقع');
  r = await h.request('PUT', '/api/admin/settings', { announcement_text: '<script>alert(1)</script>' });
  check('رفض HTML/JS في الإعدادات', () => assert.equal(r.status, 400));
  r = await h.request('PUT', '/api/admin/settings', { announcement_text: 'مرحبًا بكم', announcement_visible: true });
  check('حفظ إعداد نصي آمن', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.settings.announcement_text, 'مرحبًا بكم');
  });
  r = await h.request('GET', '/api/settings/public');
  check('الإعدادات العامة متاحة للقراءة', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.settings.announcement.visible, true);
  });

  console.log('\n8) طابور المزامنة في المتصفح مقابل الخادم');
  const stats = await runSyncQueueTest(h, VISITOR);
  check('فشل الشبكة يحفظ الحدث محليًا', () => assert.equal(stats.pendingAfterFailure, 1));
  check('الاستعادة ترسل الحدث بعد عودة الشبكة', () => {
    assert.equal(stats.pendingAfterFlush, 0);
    assert.equal(stats.sentOk, 1);
  });
  check('الحدث المستعاد محفوظ في D1', () => assert.ok(stats.savedInDb >= 1));
  check('بلا موافقة: لا يُرسل ولا يُوقَف اللعب', () => {
    assert.equal(stats.noConsentQueued, 0);
    assert.equal(stats.playReturned, true);
  });

  console.log('\n9) حذف بيانات الزائر');
  await h.request('POST', '/api/visitors', { visitorId: VISITOR_B, consent: true, deleteToken: DELETE_TOKEN_B });
  await h.request('POST', '/api/events/sessions', {
    visitorId: VISITOR_B,
    events: [{ id: 'sess_visitor_b_01', gameId: 'sorter', score: 50, correct: 5, total: 10 }]
  });

  r = await h.request('DELETE', '/api/visitors/' + VISITOR);
  check('الحذف بلا سرّ يُرفض', () => assert.equal(r.status, 403));
  r = await h.request('DELETE', '/api/visitors/' + VISITOR, undefined, { 'x-visitor-token': DELETE_TOKEN_B });
  check('الحذف بسرّ زائر آخر يُرفض', () => assert.equal(r.status, 403));
  const stillThere = await h.db.prepare('SELECT COUNT(*) AS n FROM game_attempts WHERE visitor_id = ?').bind(VISITOR).first();
  check('لا يُحذف شيء قبل التحقق من السرّ', () => assert.ok(Number(stillThere.n) > 0));

  r = await h.request('DELETE', '/api/visitors/' + VISITOR, undefined, { 'x-visitor-token': DELETE_TOKEN });
  check('حذف بيانات الزائر بالسرّ الصحيح', () => assert.equal(r.status, 200));
  const after = await h.db.prepare('SELECT COUNT(*) AS n FROM game_attempts WHERE visitor_id = ?').bind(VISITOR).first();
  check('لا محاولات متروكة بعد الحذف', () => assert.equal(Number(after.n), 0));
  const otherVisitor = await h.db.prepare('SELECT COUNT(*) AS n FROM game_sessions WHERE visitor_id = ?').bind(VISITOR_B).first();
  check('بيانات زائر آخر لم تُمَس', () => assert.equal(Number(otherVisitor.n), 1));
  const purgedFeedback = await h.db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE visitor_id = ?').bind(VISITOR).first();
  check('حذف بيانات الزائر يشمل تقييماته المرتبطة', () => assert.equal(Number(purgedFeedback.n), 0));

  console.log('\n10) سلامة ربط المحاولات بالجلسات');
  const VISITOR_C = 'visitor_test_0003';
  const DELETE_TOKEN_C = 'delete-token-test-0000000000000003';
  await h.request('POST', '/api/visitors', { visitorId: VISITOR_C, consent: true, deleteToken: DELETE_TOKEN_C });

  r = await h.request('POST', '/api/events/attempts', {
    visitorId: VISITOR_C,
    events: [{ id: 'att_orphan_0001', sessionId: 'sess_missing_0001', gameId: 'ladder', result: 'correct' }]
  });
  check('محاولة قبل جلستها تعود في retry ولا تُحفظ', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.accepted, 0);
    assert.deepEqual(r.data.retry, ['att_orphan_0001']);
    assert.equal(r.data.rejected.length, 0);
  });

  await h.request('POST', '/api/events/sessions', {
    visitorId: VISITOR_C,
    events: [{ id: 'sess_visitor_c_01', gameId: 'ladder', score: 10, correct: 1, total: 2 }]
  });
  r = await h.request('POST', '/api/events/attempts', {
    visitorId: VISITOR_B,
    events: [{ id: 'att_foreign_0001', sessionId: 'sess_visitor_c_01', gameId: 'ladder', result: 'correct' }]
  });
  check('لا يمكن ربط محاولة بجلسة زائر آخر', () => {
    assert.equal(r.status, 200);
    assert.equal(r.data.accepted, 0);
    assert.equal(r.data.rejected[0].reason, 'session_foreign');
  });
  r = await h.request('POST', '/api/events/attempts', {
    visitorId: VISITOR_C,
    events: [{ id: 'att_mismatch_0001', sessionId: 'sess_visitor_c_01', gameId: 'sorter', result: 'correct' }]
  });
  check('لعبة المحاولة يجب أن تطابق لعبة الجلسة', () => {
    assert.equal(r.data.accepted, 0);
    assert.equal(r.data.rejected[0].reason, 'session_game_mismatch');
  });
  r = await h.request('POST', '/api/consent', {
    visitorId: VISITOR_C, granted: false, deleteToken: DELETE_TOKEN_B
  });
  check('سحب الموافقة يرفض سرّ جهاز آخر', () => assert.equal(r.status, 403));

  console.log('\n11) نوع النتيجة: المحاكاة ليست معدّل إجابات');
  await h.request('POST', '/api/events/sessions', {
    visitorId: VISITOR_C,
    events: [{ id: 'sess_tycoon_0001', gameId: 'tycoon', score: 900, correct: 9, total: 10, resultType: 'accuracy' }]
  });
  const tycoonRow = await h.db.prepare('SELECT result_type FROM game_sessions WHERE id = ?').bind('sess_tycoon_0001').first();
  check('الخادم يفرض resultType=performance على Tycoon', () => assert.equal(tycoonRow.result_type, 'performance'));
  r = await h.request('GET', '/api/admin/games');
  const tycoon = r.data.data.find(g => g.gameId === 'tycoon');
  check('Tycoon لا يعرض accuracy في لوحة الإدارة', () => assert.equal(tycoon.accuracy, null));

  console.log('\n12) تقييم مستقل بلا موافقة + حذف بسرّ التقييم');
  r = await h.request('POST', '/api/feedback', {
    gameId: 'ladder', rating: 3, comment: 'ملاحظة بلا موافقة', page: '/ladder-classification.html'
  });
  const standaloneId = r.data && r.data.id;
  const standaloneToken = r.data && r.data.deleteToken;
  check('تقييم بلا معرّف زائر يُقبل ويعيد سرّ حذف', () => {
    assert.equal(r.status, 200);
    assert.ok(standaloneId);
    assert.match(String(standaloneToken || ''), /^[A-Za-z0-9_-]{32,128}$/);
  });
  const standaloneRow = await h.db.prepare('SELECT visitor_id, comment, delete_token_hash FROM feedback WHERE id = ?')
    .bind(standaloneId).first();
  check('التقييم المستقل يُحفظ بلا معرّف زائر وبصمة سرّ فقط', () => {
    assert.equal(standaloneRow.visitor_id, null);
    assert.equal(standaloneRow.comment, 'ملاحظة بلا موافقة');
    assert.ok(standaloneRow.delete_token_hash);
    assert.notEqual(standaloneRow.delete_token_hash, standaloneToken);
  });

  r = await h.request('DELETE', '/api/feedback/' + standaloneId);
  check('حذف التقييم بلا سرّ يُرفض', () => assert.equal(r.status, 403));
  r = await h.request('DELETE', '/api/feedback/' + standaloneId, undefined, { 'x-feedback-token': DELETE_TOKEN });
  check('حذف التقييم بسرّ زائر آخر يُرفض', () => assert.equal(r.status, 403));
  r = await h.request('DELETE', '/api/feedback/' + standaloneId, undefined, { 'x-feedback-token': String(standaloneToken).slice(0, -2) + 'xy' });
  check('حذف التقييم بسرّ معدَّل يُرفض', () => assert.equal(r.status, 403));
  const survived = await h.db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE id = ?').bind(standaloneId).first();
  check('لا يُحذف التقييم قبل التحقق من سرّه', () => assert.equal(Number(survived.n), 1));
  r = await h.request('DELETE', '/api/feedback/' + standaloneId, undefined, { 'x-feedback-token': standaloneToken });
  check('حذف التقييم بسرّه الصحيح ينجح', () => assert.equal(r.status, 200));
  const goneRow = await h.db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE id = ?').bind(standaloneId).first();
  check('التقييم المستقل اختفى من القاعدة', () => assert.equal(Number(goneRow.n), 0));
  r = await h.request('DELETE', '/api/feedback/' + standaloneId, undefined, { 'x-feedback-token': standaloneToken });
  check('إعادة الحذف نفسه تُرجع 404', () => assert.equal(r.status, 404));

  console.log('\n13) تنظيف صفوف حدود المعدل المنتهية (Cron)');
  const expiredAt = new Date(Date.now() - 3600 * 1000).toISOString();
  const liveAt = new Date(Date.now() + 3600 * 1000).toISOString();
  const seedBucket = h.db.prepare(
    'INSERT INTO rate_limits (bucket, scope, count, window_start, expires_at) VALUES (?, ?, ?, ?, ?)'
  );
  await seedBucket.bind('bucket-expired-low', 'visitors', 1, expiredAt, expiredAt).run();
  await seedBucket.bind('bucket-expired-two', 'login', 2, expiredAt, expiredAt).run();
  await seedBucket.bind('bucket-expired-zero', 'feedback', 0, expiredAt, expiredAt).run();
  await seedBucket.bind('bucket-live', 'login', 1, new Date().toISOString(), liveAt).run();
  await h.worker.scheduled({ cron: '23 * * * *', scheduledTime: Date.now() }, h.env, h.ctx);
  await h.drain();
  const leftovers = await h.db.prepare(
    "SELECT COUNT(*) AS n FROM rate_limits WHERE bucket IN ('bucket-expired-low','bucket-expired-two','bucket-expired-zero')"
  ).first();
  check('التنظيف المجدول يحذف المنتهي ولو كان طلبًا واحدًا', () => assert.equal(Number(leftovers.n), 0));
  const liveRow = await h.db.prepare("SELECT COUNT(*) AS n FROM rate_limits WHERE bucket = 'bucket-live'").first();
  check('التنظيف المجدول لا يمس الصفوف الحيّة', () => assert.equal(Number(liveRow.n), 1));

  h.close();

  console.log('\n14) Bootstrap متزامن + حدود المعدل');
  const concurrency = await testConcurrentBootstrap();
  check('طلبات Bootstrap المتزامنة تُنتج مالكًا واحدًا فقط', () => {
    assert.equal(concurrency.created, 1);
    assert.equal(concurrency.conflicts, concurrency.total - 1);
    assert.equal(concurrency.owners, 1);
  });
  const limits = await testRateLimit();
  check('تجاوز حد الدخول يُرَدّ بـ429 مع Retry-After', () => {
    assert.ok(limits.blocked >= 1);
    assert.ok(limits.retryAfter > 0);
  });
  check('تعود الخدمة طبيعية بعد انتهاء النافذة', () => assert.equal(limits.recovered, 401));

  console.log('\n15) تهيئة السرّ وهوية العميل في حدود المعدل');
  const config = await testRateLimitConfig();
  check('غياب RATE_LIMIT_SALT يرفض المسارات المحمية بـ503 (فشل مغلق)', () => {
    assert.equal(config.withoutSalt, 503);
    assert.equal(config.withoutSaltError, 'rate_limit_unconfigured');
  });
  check('/api/health يعلن أن حماية الطلبات غير مهيأة بلا كسر', () => assert.equal(config.healthConfigured, false));
  check('X-Forwarded-For لا تُوثق افتراضيًا (دلو مشترك واحد)', () => {
    assert.equal(config.xffFirstAllowed, true);
    assert.equal(config.xffSecondAllowed, false);
  });
  check('CF-Connecting-IP تُوثق فتعطي كل عنوان دلوه', () => {
    assert.equal(config.cfFirstAllowed, true);
    assert.equal(config.cfSecondAllowed, true);
  });
  check('X-Forwarded-For تُقرأ فقط عند التصريح بالوكيل الموثوق', () => {
    assert.equal(config.trustedFirstAllowed, true);
    assert.equal(config.trustedSecondAllowed, true);
  });
  check('ملح قصير جدًا يُرفض كخطأ تهيئة', () => assert.equal(config.shortSaltRejected, true));
  const loginLimits = await testLoginLimits();
  check('تغيير اسم المستخدم من عنوان واحد لا يتجاوز الحماية', () => assert.ok(loginLimits.blocked >= 1));
  check('عنوان آخر غير متأثر بحجب عنوان سابق', () => assert.equal(loginLimits.otherIp, 401));

  const failed = results.filter(x => !x.ok);
  console.log('\n────────────────────────────');
  console.log('النتيجة: ' + (results.length - failed.length) + '/' + results.length + ' ناجح · ' + failed.length + ' فاشل');
  if (failed.length) {
    failed.forEach(f => console.log('  فشل: ' + f.name + ' — ' + (f.error && f.error.message)));
    process.exitCode = 1;
  }
}

/* ── اختبار MPCloudSync في سياق متصفح مصغّر ── */
async function runSyncQueueTest(h, visitorId) {
  const code = fs.readFileSync(path.join(__dirname, '../../assets/js/mp-cloud-sync.js'), 'utf8');

  const store = new Map();
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  let networkUp = true;
  const sent = [];

  async function fakeFetch(url, options) {
    if (!networkUp) throw new Error('network down');
    const parsed = new URL(url);
    const res = await h.worker.fetch(new Request(parsed.origin + parsed.pathname, {
      method: (options && options.method) || 'GET',
      headers: (options && options.headers) || {},
      body: options && options.body
    }), h.env, {});
    if (res.ok) sent.push(parsed.pathname);
    return res;
  }

  const documentStub = {
    readyState: 'complete',
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement() { return { style: {}, appendChild() {}, addEventListener() {}, setAttribute() {}, classList: { toggle() {} } }; },
    getElementById() { return null; },
    head: { appendChild() {} },
    body: { appendChild() {}, classList: { contains() { return false; } } },
    currentScript: null
  };

  const context = {
    console,
    setTimeout,
    clearTimeout,
    URL,
    JSON,
    Math,
    Date,
    Promise,
    Array,
    Object,
    String,
    Number,
    Uint8Array,
    TextEncoder,
    crypto: globalThis.crypto,
    localStorage,
    fetch: fakeFetch,
    document: documentStub,
    location: { pathname: '/index.html' },
    MPBackendConfig: { apiUrl: 'https://api.test.local', enabled: true, consentRequired: true, syncBatchSize: 25, feedbackEnabled: true },
    MPProgress: {
      recordResult(info) {
        return { game: info.gameId, xp: 12, resultType: 'accuracy', level: { level: 1 } };
      }
    }
  };
  context.window = context;
  context.window.addEventListener = () => {};
  context.window.crypto = globalThis.crypto;

  vm.createContext(context);
  vm.runInContext(code, context, { filename: 'mp-cloud-sync.js' });
  const sync = context.MPCloudSync;

  await sync.setConsent(true);
  sync._queue.sessions.length = 0;
  sync._queue.attempts.length = 0;

  /* فشل الشبكة: الحدث يبقى في الطابور واللعبة تكمل */
  networkUp = false;
  context.MPProgress.recordResult({ gameId: 'ladder', sessionId: 'sess_queue_0001', score: 55, correct: 5, total: 8, durationSeconds: 30, resultType: 'accuracy' });
  const pendingAfterFailure = sync.status().pending;

  /* عودة الشبكة: flush يرسل ويعيد النتيجة */
  networkUp = true;
  await sync.flush();
  const pendingAfterFlush = sync.status().pending;

  const row = await h.db.prepare('SELECT COUNT(*) AS n FROM game_sessions WHERE id = ?').bind('sess_queue_0001').first();

  /* بلا موافقة: لا شيء يُرسل ولا يُرمى خطأ */
  await sync.setConsent(false);
  sync._queue.sessions.length = 0;
  const playReturned = !!context.MPProgress.recordResult({ gameId: 'ladder', sessionId: 'sess_queue_0002', score: 10, correct: 1, total: 2 });
  const noConsentQueued = sync.status().pending;

  return {
    pendingAfterFailure,
    pendingAfterFlush,
    sentOk: sent.filter(p => p === '/api/events/sessions').length,
    savedInDb: Number(row && row.n),
    noConsentQueued,
    playReturned
  };
}

/* ── Bootstrap متزامن على قاعدة فارغة ── */
async function testConcurrentBootstrap() {
  const h = await createHarness();
  const attempts = 4;
  const body = i => ({
    email: 'owner' + i + '@example.com',
    username: 'owner' + i,
    password: 'StrongPass123'
  });
  const responses = await Promise.all(Array.from({ length: attempts }, (_, i) => h.request(
    'POST', '/api/admin/bootstrap', body(i), { 'x-bootstrap-token': h.env.ADMIN_BOOTSTRAP_TOKEN }
  )));
  const created = responses.filter(x => x.status === 201).length;
  const conflicts = responses.filter(x => x.status === 409).length;
  const owners = await h.db.prepare("SELECT COUNT(*) AS n FROM admin_accounts WHERE role = 'owner'").first();
  h.close();
  return { created, conflicts, owners: Number(owners.n), total: attempts };
}

/* ── حد المعدل: D1، وعودة طبيعية بعد انتهاء النافذة ── */
async function testRateLimit() {
  const h = await createHarness();
  let blocked = 0;
  let retryAfter = 0;
  for (let i = 0; i < 14; i++) {
    const res = await h.request('POST', '/api/admin/login', { identifier: 'owner', password: 'wrong-password' });
    if (res.status === 429) {
      blocked += 1;
      retryAfter = Math.max(retryAfter, Number(res.headers.get('retry-after')) || 0);
    }
  }
  /* محاكاة انتهاء النافذة: حذف العدّادات المنتهية كما يفعل Worker */
  await h.db.prepare('DELETE FROM rate_limits').run();
  const after = await h.request('POST', '/api/admin/login', { identifier: 'owner', password: 'wrong-password' });
  h.close();
  return { blocked, retryAfter, recovered: after.status };
}

/* ── تهيئة سرّ حدود المعدل وهوية العميل ── */
async function testRateLimitConfig() {
  const bare = await createHarness({ noSalt: true });
  const refused = await bare.request('POST', '/api/feedback', { gameId: 'ladder', rating: 5 });
  const health = await bare.request('GET', '/api/health');
  bare.close();

  const h = await createHarness();
  const mod = await import('../src/ratelimit.js');
  const env = { DB: h.db, RATE_LIMIT_SALT: 'unit-test-only-salt-0123456789abcdefgh' };
  const trustedEnv = Object.assign({}, env, { RATE_LIMIT_TRUST_FORWARDED_FOR: '1' });
  const url = 'https://api.test.local/api/probe';
  const req = headers => new Request(url, { headers: headers || {} });
  let scopeCounter = 0;
  const scope = name => 'unit_' + name + '_' + Date.now() + '_' + (scopeCounter++);

  const xffScope = scope('xff');
  const xffA = await mod.hit(env, req({ 'x-forwarded-for': '198.51.100.1' }), xffScope, { limit: 1, windowSeconds: 60 });
  const xffB = await mod.hit(env, req({ 'x-forwarded-for': '198.51.100.2' }), xffScope, { limit: 1, windowSeconds: 60 });

  const cfScope = scope('cf');
  const cfA = await mod.hit(env, req({ 'cf-connecting-ip': '198.51.100.10' }), cfScope, { limit: 1, windowSeconds: 60 });
  const cfB = await mod.hit(env, req({ 'cf-connecting-ip': '198.51.100.11' }), cfScope, { limit: 1, windowSeconds: 60 });

  const trustScope = scope('trust');
  const tA = await mod.hit(trustedEnv, req({ 'x-forwarded-for': '198.51.100.20' }), trustScope, { limit: 1, windowSeconds: 60 });
  const tB = await mod.hit(trustedEnv, req({ 'x-forwarded-for': '198.51.100.21' }), trustScope, { limit: 1, windowSeconds: 60 });

  let shortSaltRejected = false;
  try {
    await mod.hit({ DB: h.db, RATE_LIMIT_SALT: 'too-short' }, req({}), scope('short'), { limit: 1, windowSeconds: 60 });
  } catch (error) {
    shortSaltRejected = error && error.name === 'RateLimitConfigError';
  }

  h.close();
  return {
    withoutSalt: refused.status,
    withoutSaltError: refused.data && refused.data.error,
    healthConfigured: health.data && health.data.rateLimitConfigured,
    xffFirstAllowed: xffA.allowed,
    xffSecondAllowed: xffB.allowed,
    cfFirstAllowed: cfA.allowed,
    cfSecondAllowed: cfB.allowed,
    trustedFirstAllowed: tA.allowed,
    trustedSecondAllowed: tB.allowed,
    shortSaltRejected
  };
}

/* ── حد الدخول: عنوان الشبكة + معرّف الحساب ── */
async function testLoginLimits() {
  const h = await createHarness();
  const ip = '203.0.113.5';
  let blocked = 0;
  /* أسماء مستخدمين مختلفة من نفس العنوان: حد الحساب لا يحمي هنا، فيجب أن يحمي حد العنوان */
  for (let i = 0; i < 16; i++) {
    const res = await h.request('POST', '/api/admin/login', {
      identifier: 'user' + i, password: 'wrong-password'
    }, { 'cf-connecting-ip': ip });
    if (res.status === 429) blocked += 1;
  }
  const otherIp = await h.request('POST', '/api/admin/login', {
    identifier: 'user' + 99, password: 'wrong-password'
  }, { 'cf-connecting-ip': '203.0.113.6' });
  h.close();
  return { blocked, otherIp: otherIp.status };
}

main().catch(err => {
  console.error('فشل غير متوقع:', err);
  process.exitCode = 1;
});
