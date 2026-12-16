ALTER TABLE users
  ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT '#163A28',
  ADD COLUMN IF NOT EXISTS favorite_genres TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pinned_book_ids UUID[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_activity BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_notes BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_annual_goal BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE users
SET
  pinned_book_ids = CASE
    WHEN array_length(pinned_book_ids, 1) IS NULL AND array_length(top_4_book_ids, 1) IS NOT NULL
      THEN top_4_book_ids
    ELSE pinned_book_ids
  END,
  is_public = COALESCE(privacy_settings->>'profile', 'public') = 'public',
  show_activity = COALESCE(privacy_settings->>'diary', 'public') = 'public';
