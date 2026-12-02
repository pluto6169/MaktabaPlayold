-- ============================================================
-- MaktabaPlay — D1 schema (Phase 1)
-- آمن لإعادة التشغيل: كل العبارات IF NOT EXISTS / INSERT OR IGNORE.
-- لا تُخزَّن كلمات مرور صريحة ولا رموز جلسات مكشوفة.
-- ============================================================

-- ── حسابات الإدارة ──
CREATE TABLE IF NOT EXISTS admin_accounts (
  id                  TEXT PRIMARY KEY,
  email               TEXT NOT NULL UNIQUE,
  username            TEXT NOT NULL UNIQUE,
  password_hash       TEXT NOT NULL,
  password_salt       TEXT NOT NULL,
  password_iterations INTEGER NOT NULL,
  role                TEXT NOT NULL DEFAULT 'owner',
  status              TEXT NOT NULL DEFAULT 'active',
  created_at          TEXT NOT NULL,
  last_login_at       TEXT
);

-- ── جلسات الإدارة (المعرّف = بصمة SHA-256 للرمز، لا الرمز نفسه) ──
CREATE TABLE IF NOT EXISTS admin_sessions (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  revoked_at  TEXT,
  user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_account ON admin_sessions(account_id, expires_at);

-- ── المتعلمون (حساب اختياري مستقبلي؛ لا يُفرض على اللاعب) ──
CREATE TABLE IF NOT EXISTS learners (
  id           TEXT PRIMARY KEY,
  email        TEXT UNIQUE,
  display_name TEXT,
  status       TEXT NOT NULL DEFAULT 'active',
  created_at   TEXT NOT NULL
);

-- ── الزوار المجهولون: معرّف عشوائي على الجهاز فقط، بلا هوية حقيقية ──
CREATE TABLE IF NOT EXISTS visitors (
  id            TEXT PRIMARY KEY,
  learner_id    TEXT REFERENCES learners(id) ON DELETE SET NULL,
  consent       INTEGER NOT NULL DEFAULT 0,
  consent_at    TEXT,
  created_at    TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL,
  /* بصمة سرّ حذف بيانات الزائر (SHA-256)؛ تُثبَّت عند الإنشاء ولا تُستبدل */
  delete_token_hash TEXT
);

-- ── جلسات الألعاب المنتهية ──
CREATE TABLE IF NOT EXISTS game_sessions (
  id           TEXT PRIMARY KEY,
  visitor_id   TEXT,
  learner_id   TEXT,
  game_id      TEXT NOT NULL,
  started_at   TEXT,
  ended_at     TEXT,
  score        INTEGER NOT NULL DEFAULT 0,
  correct      INTEGER NOT NULL DEFAULT 0,
  total        INTEGER NOT NULL DEFAULT 0,
  wrong        INTEGER NOT NULL DEFAULT 0,
  difficulty   INTEGER,
  duration_ms  INTEGER NOT NULL DEFAULT 0,
  result_type  TEXT NOT NULL DEFAULT 'accuracy',
  xp_reported  INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_created ON game_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_game ON game_sessions(game_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_visitor ON game_sessions(visitor_id, created_at DESC);

-- ── المحاولات التعليمية المسجلة (بلا نصوص حرة أو انطباعات خاطئة) ──
CREATE TABLE IF NOT EXISTS game_attempts (
  id            TEXT PRIMARY KEY,
  session_id    TEXT,
  visitor_id    TEXT,
  learner_id    TEXT,
  game_id       TEXT NOT NULL,
  challenge_id  TEXT,
  concept_ids   TEXT NOT NULL DEFAULT '[]',
  skill_ids     TEXT NOT NULL DEFAULT '[]',
  objective_ids TEXT NOT NULL DEFAULT '[]',
  result        TEXT NOT NULL,
  difficulty    INTEGER NOT NULL DEFAULT 1,
  duration_ms   INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_created ON game_attempts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_session ON game_attempts(session_id);
CREATE INDEX IF NOT EXISTS idx_attempts_game ON game_attempts(game_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_visitor ON game_attempts(visitor_id, created_at DESC);

-- ── تقييمات المستخدمين ──
CREATE TABLE IF NOT EXISTS feedback (
  id            TEXT PRIMARY KEY,
  visitor_id    TEXT,
  learner_id    TEXT,
  game_id       TEXT NOT NULL,
  page          TEXT,
  session_id    TEXT,
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment       TEXT,
  review_status TEXT NOT NULL DEFAULT 'visible',
  created_at    TEXT NOT NULL,
  moderated_by  TEXT,
  moderated_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_feedback_created ON feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_game ON feedback(game_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_feedback_session
  ON feedback(visitor_id, game_id, session_id) WHERE session_id IS NOT NULL;

-- ── سجلات المحتوى العلمي ──
CREATE TABLE IF NOT EXISTS content_records (
  id                 TEXT PRIMARY KEY,
  record_type        TEXT NOT NULL,
  language           TEXT NOT NULL DEFAULT 'ar',
  domain             TEXT,
  content_json       TEXT NOT NULL,
  sources_json       TEXT NOT NULL DEFAULT '[]',
  content_status     TEXT NOT NULL DEFAULT 'draft',
  rights_status      TEXT NOT NULL DEFAULT 'unknown',
  usage_policy       TEXT NOT NULL DEFAULT 'private_review',
  version            INTEGER NOT NULL DEFAULT 1,
  created_by         TEXT,
  updated_by         TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  published_at       TEXT,
  review_reviewer    TEXT,
  review_reviewed_at TEXT,
  review_note        TEXT
);
CREATE INDEX IF NOT EXISTS idx_content_type ON content_records(record_type, content_status);
CREATE INDEX IF NOT EXISTS idx_content_status ON content_records(content_status, updated_at DESC);

-- ── نسخ المحتوى ──
CREATE TABLE IF NOT EXISTS content_revisions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  record_id       TEXT NOT NULL REFERENCES content_records(id) ON DELETE CASCADE,
  version         INTEGER NOT NULL,
  snapshot_json   TEXT NOT NULL,
  action          TEXT NOT NULL,
  actor           TEXT,
  created_at      TEXT NOT NULL,
  review_decision TEXT,
  review_note     TEXT
);
CREATE INDEX IF NOT EXISTS idx_revisions_record ON content_revisions(record_id, version DESC);

-- ── سجل عمليات الإدارة ──
CREATE TABLE IF NOT EXISTS audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  actor       TEXT,
  action      TEXT NOT NULL,
  entity_type TEXT,
  entity_id   TEXT,
  created_at  TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);

-- ── إعدادات الموقع (مفاتيح مسموح بها فقط، قيم نصية غير منفذة) ──
CREATE TABLE IF NOT EXISTS site_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  updated_by TEXT
);
