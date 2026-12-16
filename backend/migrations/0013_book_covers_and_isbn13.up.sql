ALTER TABLE books
  ADD COLUMN IF NOT EXISTS cover_storage_path TEXT,
  ADD COLUMN IF NOT EXISTS cover_source TEXT CHECK (cover_source IN ('openlibrary', 'google_books', 'upload', 'generated')),
  ADD COLUMN IF NOT EXISTS isbn_13 VARCHAR(13);

CREATE INDEX IF NOT EXISTS books_isbn13_idx ON books (isbn_13) WHERE isbn_13 IS NOT NULL;
