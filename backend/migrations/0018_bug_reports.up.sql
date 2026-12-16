CREATE TABLE IF NOT EXISTS bug_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 160),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 10 AND 4000),
  category TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('ui', 'auth', 'books', 'feed', 'notes', 'profile', 'performance', 'other')),
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  page_url TEXT,
  screen_name TEXT,
  steps_to_reproduce TEXT,
  screenshot_url TEXT,
  screenshot_storage_path TEXT,
  client_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bug_reports_user_created ON bug_reports (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bug_reports_status_created ON bug_reports (status, created_at DESC);
