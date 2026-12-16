DROP INDEX IF EXISTS books_isbn13_idx;

ALTER TABLE books
  DROP COLUMN IF EXISTS isbn_13,
  DROP COLUMN IF EXISTS cover_source,
  DROP COLUMN IF EXISTS cover_storage_path;
