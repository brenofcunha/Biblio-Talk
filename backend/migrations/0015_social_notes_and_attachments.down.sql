DROP INDEX IF EXISTS private_notes_visibility_updated_idx;
DROP INDEX IF EXISTS note_comments_note_created_idx;
DROP TABLE IF EXISTS note_comments;
DROP TABLE IF EXISTS note_likes;

ALTER TABLE private_notes
  DROP COLUMN IF EXISTS share_slug,
  DROP COLUMN IF EXISTS visibility,
  DROP COLUMN IF EXISTS image_storage_path,
  DROP COLUMN IF EXISTS image_url,
  DROP COLUMN IF EXISTS page_number,
  DROP COLUMN IF EXISTS note_type;
