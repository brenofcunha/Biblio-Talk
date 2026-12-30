ALTER TABLE books
    ADD COLUMN IF NOT EXISTS language text;

CREATE TABLE IF NOT EXISTS book_editions (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    book_id            uuid NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    external_api_id    text,
    title              text NOT NULL,
    author             text NOT NULL DEFAULT '',
    isbn               text,
    isbn_13            varchar(13),
    publisher          text,
    publish_year       int,
    page_count         int,
    language           text,
    cover_url          text,
    cover_storage_path text,
    source             text NOT NULL DEFAULT 'local' CHECK (source IN ('local', 'google_books', 'open_library')),
    is_default         boolean NOT NULL DEFAULT false,
    created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS book_editions_book_id_idx
    ON book_editions (book_id, is_default DESC, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS book_editions_one_default_per_book_idx
    ON book_editions (book_id) WHERE is_default = true;

CREATE UNIQUE INDEX IF NOT EXISTS book_editions_external_api_id_idx
    ON book_editions (external_api_id) WHERE external_api_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS book_editions_isbn_idx
    ON book_editions (isbn) WHERE isbn IS NOT NULL;

CREATE INDEX IF NOT EXISTS book_editions_isbn13_idx
    ON book_editions (isbn_13) WHERE isbn_13 IS NOT NULL;

ALTER TABLE shelves
    ADD COLUMN IF NOT EXISTS edition_id uuid REFERENCES book_editions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS shelves_edition_id_idx
    ON shelves (edition_id) WHERE edition_id IS NOT NULL;

-- Backfill inicial: garante 1 edição padrão para cada obra já cadastrada
INSERT INTO book_editions (
    book_id,
    external_api_id,
    title,
    author,
    isbn,
    isbn_13,
    publisher,
    publish_year,
    page_count,
    language,
    cover_url,
    cover_storage_path,
    source,
    is_default,
    created_at
)
SELECT
    b.id,
    b.external_api_id,
    b.title,
    COALESCE(array_to_string(b.authors, ', '), ''),
    b.isbn,
    b.isbn_13,
    b.publisher,
    b.publish_year,
    b.page_count,
    b.language,
    b.cover_url,
    b.cover_storage_path,
    CASE
        WHEN b.cover_source = 'google_books' THEN 'google_books'
        WHEN b.cover_source = 'openlibrary' THEN 'open_library'
        ELSE 'local'
    END,
    true,
    b.created_at
FROM books b
WHERE NOT EXISTS (
    SELECT 1 FROM book_editions be WHERE be.book_id = b.id
)
ON CONFLICT DO NOTHING;
