-- Migration 0020: Align bug_reports schema for MVP bug reporting and admin triage
-- Idempotent against databases where 0018_bug_reports was already applied.

CREATE TABLE IF NOT EXISTS bug_reports (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    category    TEXT NOT NULL DEFAULT 'other',
    description TEXT NOT NULL,
    page_url    TEXT,
    app_version TEXT,
    user_agent  TEXT,
    status      TEXT NOT NULL DEFAULT 'open',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE bug_reports
    ADD COLUMN IF NOT EXISTS app_version TEXT,
    ADD COLUMN IF NOT EXISTS user_agent  TEXT,
    ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMPTZ NOT NULL DEFAULT now();

-- Allow anonymous bug reports and preserve reports when a user account is deleted
ALTER TABLE bug_reports ALTER COLUMN user_id DROP NOT NULL;

DO $$
DECLARE
    fk_name TEXT;
BEGIN
    SELECT tc.constraint_name INTO fk_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    WHERE tc.table_name = 'bug_reports'
      AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'user_id'
    LIMIT 1;

    IF fk_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE bug_reports DROP CONSTRAINT %I', fk_name);
    END IF;
END $$;

ALTER TABLE bug_reports
    ADD CONSTRAINT bug_reports_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;

-- Relax legacy title column from 0018 if present so title-less MVP reports succeed
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'bug_reports' AND column_name = 'title'
    ) THEN
        ALTER TABLE bug_reports ALTER COLUMN title DROP NOT NULL;
        ALTER TABLE bug_reports ALTER COLUMN title SET DEFAULT '';
        ALTER TABLE bug_reports DROP CONSTRAINT IF EXISTS bug_reports_title_check;
    END IF;
END $$;

-- Normalize any legacy values before applying strict MVP CHECK constraints
UPDATE bug_reports
SET category = 'other'
WHERE category NOT IN ('ui', 'search', 'books', 'profile', 'other');

UPDATE bug_reports
SET status = 'triaged'
WHERE status = 'in_progress';

UPDATE bug_reports
SET status = 'resolved'
WHERE status = 'closed';

UPDATE bug_reports
SET status = 'open'
WHERE status NOT IN ('open', 'triaged', 'resolved', 'ignored');

ALTER TABLE bug_reports DROP CONSTRAINT IF EXISTS bug_reports_category_check;
ALTER TABLE bug_reports
    ADD CONSTRAINT bug_reports_category_check
    CHECK (category IN ('ui', 'search', 'books', 'profile', 'other'));

ALTER TABLE bug_reports DROP CONSTRAINT IF EXISTS bug_reports_status_check;
ALTER TABLE bug_reports
    ADD CONSTRAINT bug_reports_status_check
    CHECK (status IN ('open', 'triaged', 'resolved', 'ignored'));

ALTER TABLE bug_reports DROP CONSTRAINT IF EXISTS bug_reports_description_check;
ALTER TABLE bug_reports
    ADD CONSTRAINT bug_reports_description_check
    CHECK (length(trim(description)) >= 5);

CREATE INDEX IF NOT EXISTS idx_bug_reports_status_created
    ON bug_reports (status, created_at DESC);
