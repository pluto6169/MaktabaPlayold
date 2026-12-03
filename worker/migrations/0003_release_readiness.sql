-- ============================================================
-- MaktabaPlay — Release Candidate 1.0 hardening
-- 1) قيد قاعدة بيانات يمنع وجود أكثر من حساب مالك واحد.
-- 2) جدول حدود المعدل (Rate limits) الدائم بدل الذاكرة المحلية.
-- آمن لإعادة التشغيل: IF NOT EXISTS.
-- ============================================================

-- ── مالك واحد فقط: الفهرس الفريد يمنع أي إدراج ثانٍ حتى تحت التزامن ──
CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_single_owner
  ON admin_accounts(role) WHERE role = 'owner';

-- ── حدود المعدل: مفتاح مجزَّأ فقط (SHA-256)، بلا عناوين IP خام ──
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket       TEXT PRIMARY KEY,
  scope        TEXT NOT NULL,
  count        INTEGER NOT NULL DEFAULT 0,
  window_start TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rate_limits_expires ON rate_limits(expires_at);

-- ── فهارس مساندة لقراءات لوحة الإدارة ──
CREATE INDEX IF NOT EXISTS idx_feedback_visitor ON feedback(visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_result_type ON game_sessions(result_type, created_at DESC);
