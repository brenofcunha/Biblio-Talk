-- 1. Suporte aos 6 status em shelves e reading_sessions (adiciona paused e rereading)
DO $$
DECLARE
    con_name text;
BEGIN
    SELECT c.conname INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'shelves'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%';
    IF con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE shelves DROP CONSTRAINT %I', con_name);
    END IF;
END $$;

ALTER TABLE shelves
    ADD CONSTRAINT shelves_status_check
    CHECK (status IN ('tbr', 'reading', 'paused', 'read', 'abandoned', 'rereading'));

DO $$
DECLARE
    con_name text;
BEGIN
    SELECT c.conname INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'reading_sessions'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%';
    IF con_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE reading_sessions DROP CONSTRAINT %I', con_name);
    END IF;
END $$;

ALTER TABLE reading_sessions
    ADD CONSTRAINT reading_sessions_status_check
    CHECK (status IN ('want_to_read', 'reading', 'paused', 'read', 'abandoned', 'rereading'));

-- 2. Separar visibilidade de cada log/resenha da privacidade do perfil e criar voto vigente único por (user_id, book_id)
ALTER TABLE logs
    ADD COLUMN IF NOT EXISTS is_private boolean NOT NULL DEFAULT false;

UPDATE logs l
SET is_private = (COALESCE(u.privacy_settings->>'diary', 'private') <> 'public')
FROM users u
WHERE u.id = l.user_id;

CREATE TABLE IF NOT EXISTS book_ratings (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id       uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    rating        numeric(2,1) NOT NULL CHECK (rating >= 0.5 AND rating <= 5.0 AND (rating * 2) = trunc(rating * 2)),
    is_private    boolean NOT NULL DEFAULT false,
    source_log_id uuid REFERENCES logs(id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, book_id)
);

CREATE INDEX IF NOT EXISTS book_ratings_book_idx ON book_ratings (book_id);

INSERT INTO book_ratings (user_id, book_id, rating, is_private, source_log_id, created_at, updated_at)
SELECT DISTINCT ON (user_id, book_id)
    user_id, book_id, rating, is_private, id, created_at, created_at
FROM logs
ORDER BY user_id, book_id, COALESCE(read_date, created_at::date) DESC, created_at DESC
ON CONFLICT (user_id, book_id) DO NOTHING;

-- 3. Posição por capítulo e proteção de spoilers em sessões, progresso e anotações
ALTER TABLE reading_sessions
    ADD COLUMN IF NOT EXISTS current_chapter int CHECK (current_chapter IS NULL OR current_chapter >= 0),
    ADD COLUMN IF NOT EXISTS completed_chapter int CHECK (completed_chapter IS NULL OR completed_chapter >= 0);

ALTER TABLE reading_progress
    ADD COLUMN IF NOT EXISTS current_chapter int CHECK (current_chapter IS NULL OR current_chapter >= 0),
    ADD COLUMN IF NOT EXISTS completed_chapter int CHECK (completed_chapter IS NULL OR completed_chapter >= 0);

ALTER TABLE private_notes
    ADD COLUMN IF NOT EXISTS chapter int CHECK (chapter IS NULL OR chapter >= 0),
    ADD COLUMN IF NOT EXISTS progress_percent numeric(5,2) CHECK (progress_percent IS NULL OR (progress_percent >= 0 AND progress_percent <= 100)),
    ADD COLUMN IF NOT EXISTS contains_spoilers boolean NOT NULL DEFAULT false;
