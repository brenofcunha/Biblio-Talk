ALTER TABLE users
  DROP COLUMN IF EXISTS show_annual_goal,
  DROP COLUMN IF EXISTS show_notes,
  DROP COLUMN IF EXISTS show_activity,
  DROP COLUMN IF EXISTS is_public,
  DROP COLUMN IF EXISTS pinned_book_ids,
  DROP COLUMN IF EXISTS favorite_genres,
  DROP COLUMN IF EXISTS accent_color;
