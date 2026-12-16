ALTER TABLE private_notes
  ADD COLUMN IF NOT EXISTS note_type TEXT NOT NULL DEFAULT 'reflection' CHECK (note_type IN ('quote', 'reflection', 'vocabulary')),
  ADD COLUMN IF NOT EXISTS page_number INTEGER CHECK (page_number IS NULL OR page_number >= 0),
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS image_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'followers', 'public')),
  ADD COLUMN IF NOT EXISTS share_slug TEXT UNIQUE;

UPDATE private_notes
SET visibility = 'public'
WHERE is_published = true AND visibility = 'private';

CREATE TABLE IF NOT EXISTS note_likes (
  note_id UUID NOT NULL REFERENCES private_notes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (note_id, user_id)
);

CREATE TABLE IF NOT EXISTS note_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id UUID NOT NULL REFERENCES private_notes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (length(trim(content)) > 0),
  has_spoiler BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS note_comments_note_created_idx ON note_comments (note_id, created_at ASC);
CREATE INDEX IF NOT EXISTS private_notes_visibility_updated_idx ON private_notes (visibility, updated_at DESC);
