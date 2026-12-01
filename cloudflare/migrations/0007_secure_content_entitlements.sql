-- Secure content entitlements for encrypted Q-bank and PYQ delivery.
-- Apply after schema.sql and the existing identity migrations.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS content_subscriptions (
  subscription_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL, -- supports CBSE grades and competitive-exam cohorts (e.g. CLAT)
  subject_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked','expired')),
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_content_subscriptions_user_scope ON content_subscriptions(user_id,class_id,subject_id,status,starts_at,ends_at);
CREATE INDEX IF NOT EXISTS idx_content_subscriptions_class_status ON content_subscriptions(class_id,status,created_at DESC);
