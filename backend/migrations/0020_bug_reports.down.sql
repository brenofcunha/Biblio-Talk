-- Revert 0020_bug_reports changes cleanly without destroying existing bug_reports records
ALTER TABLE bug_reports DROP CONSTRAINT IF EXISTS bug_reports_description_check;
ALTER TABLE bug_reports DROP CONSTRAINT IF EXISTS bug_reports_status_check;
ALTER TABLE bug_reports DROP CONSTRAINT IF EXISTS bug_reports_category_check;

UPDATE bug_reports SET status = 'in_progress' WHERE status = 'triaged';
UPDATE bug_reports SET status = 'closed' WHERE status = 'ignored';
UPDATE bug_reports SET category = 'other' WHERE category = 'search';

ALTER TABLE bug_reports
    ADD CONSTRAINT bug_reports_category_check
    CHECK (category IN ('ui', 'auth', 'books', 'feed', 'notes', 'profile', 'performance', 'other'));

ALTER TABLE bug_reports
    ADD CONSTRAINT bug_reports_status_check
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed'));

ALTER TABLE bug_reports
    DROP COLUMN IF EXISTS app_version,
    DROP COLUMN IF EXISTS user_agent;
