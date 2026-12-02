-- ============================================================
-- MaktabaPlay — بيانات إعداد أولية آمنة (تُعاد بأمان)
-- لا تحتوي أي حساب أو سر. الإعدادات النصية فقط.
-- ============================================================

INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES
  ('announcement_text', '', '1970-01-01T00:00:00.000Z'),
  ('announcement_visible', '0', '1970-01-01T00:00:00.000Z'),
  ('announcement_tone', 'info', '1970-01-01T00:00:00.000Z'),
  ('hidden_games', '[]', '1970-01-01T00:00:00.000Z'),
  ('platform_name', 'MaktabaPlay', '1970-01-01T00:00:00.000Z'),
  ('feedback_enabled', '1', '1970-01-01T00:00:00.000Z');
