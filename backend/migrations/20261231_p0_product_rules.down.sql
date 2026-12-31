ALTER TABLE private_notes
    DROP COLUMN IF EXISTS contains_spoilers,
    DROP COLUMN IF EXISTS progress_percent,
    DROP COLUMN IF EXISTS chapter;

ALTER TABLE reading_progress
    DROP COLUMN IF EXISTS completed_chapter,
    DROP COLUMN IF EXISTS current_chapter;

ALTER TABLE reading_sessions
    DROP COLUMN IF EXISTS completed_chapter,
    DROP COLUMN IF EXISTS current_chapter;

DROP TABLE IF EXISTS book_ratings;

ALTER TABLE logs
    DROP COLUMN IF EXISTS is_private;

ALTER TABLE reading_sessions
    DROP CONSTRAINT IF EXISTS reading_sessions_status_check;
UPDATE reading_sessions SET status = 'reading' WHERE status IN ('paused', 'rereading');
ALTER TABLE reading_sessions
    ADD CONSTRAINT reading_sessions_status_check
    CHECK (status IN ('want_to_read', 'reading', 'read', 'abandoned'));

ALTER TABLE shelves
    DROP CONSTRAINT IF EXISTS shelves_status_check;
UPDATE shelves SET status = 'reading' WHERE status IN ('paused', 'rereading');
ALTER TABLE shelves
    ADD CONSTRAINT shelves_status_check
    CHECK (status IN ('tbr', 'reading', 'read', 'abandoned'));
