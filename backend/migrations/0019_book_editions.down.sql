DROP INDEX IF EXISTS shelves_edition_id_idx;
ALTER TABLE shelves DROP COLUMN IF EXISTS edition_id;

DROP TABLE IF EXISTS book_editions;

ALTER TABLE books DROP COLUMN IF EXISTS language;
