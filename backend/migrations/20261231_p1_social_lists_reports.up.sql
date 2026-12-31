-- 1. Atividades exclusivas para amigos recíprocos (P1-03)
CREATE TABLE IF NOT EXISTS friend_activities (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id    uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    event_type text NOT NULL CHECK (event_type IN ('started_book', 'finished_book', 'want_to_read')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS friend_activities_user_created_idx
    ON friend_activities (user_id, created_at DESC);

-- 2. Curtidas e salvamentos de listas públicas (P1-01 / Seção 8)
CREATE TABLE IF NOT EXISTS list_likes (
    list_id    uuid NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (list_id, user_id)
);

CREATE TABLE IF NOT EXISTS list_saves (
    list_id    uuid NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (list_id, user_id)
);

CREATE INDEX IF NOT EXISTS list_saves_user_created_idx
    ON list_saves (user_id, created_at DESC);

-- 3. Denúncias de conteúdo e spoilers (NC-12 / Seção 7)
CREATE TABLE IF NOT EXISTS content_reports (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type text NOT NULL CHECK (target_type IN ('log', 'review', 'note', 'comment', 'note_comment', 'list')),
    target_id   uuid NOT NULL,
    reason      text NOT NULL CHECK (reason IN ('spoiler', 'abuse', 'spam', 'off_topic', 'other')),
    details     text,
    status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed', 'action_taken')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (reporter_id, target_type, target_id)
);

CREATE INDEX IF NOT EXISTS content_reports_status_created_idx
    ON content_reports (status, created_at DESC);
