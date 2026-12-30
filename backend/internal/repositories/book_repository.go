package repositories

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/models"
)

type BookRepository struct {
	DB *pgxpool.Pool
}

func NewBookRepository(db *pgxpool.Pool) *BookRepository { return &BookRepository{DB: db} }

const bookSelectColumns = `id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,language,cover_url,cover_storage_path,cover_source,genres,created_at`

const bookEditionColumns = `id,book_id,external_api_id,title,author,isbn,isbn_13,publisher,publish_year,page_count,language,cover_url,cover_storage_path,source,is_default,created_at`

func scanBook(row rowScanner) (models.Book, error) {
	var b models.Book
	err := row.Scan(
		&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description,
		&b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount,
		&b.Language, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource,
		&b.Genres, &b.CreatedAt,
	)
	return b, err
}

func scanEdition(row rowScanner) (models.BookEdition, error) {
	var e models.BookEdition
	err := row.Scan(
		&e.ID, &e.BookID, &e.ExternalAPIID, &e.Title, &e.Author,
		&e.ISBN, &e.ISBN13, &e.Publisher, &e.PublishYear, &e.PageCount,
		&e.Language, &e.CoverURL, &e.CoverStoragePath, &e.Source,
		&e.IsDefault, &e.CreatedAt,
	)
	return e, err
}

func (r *BookRepository) SearchLocal(ctx context.Context, q string, limit int) ([]models.Book, error) {
	trimmed := strings.TrimSpace(q)
	query := `
		SELECT b.id,b.external_api_id,b.title,b.authors,b.description,b.isbn,b.isbn_13,b.publisher,b.publish_year,b.page_count,b.language,b.cover_url,b.cover_storage_path,b.cover_source,b.genres,b.created_at,
		       (SELECT count(*)::int FROM book_editions be WHERE be.book_id = b.id) AS editions_count
		FROM books b
		WHERE b.title ILIKE $1
		   OR b.isbn = $2
		   OR b.isbn_13 = $2
		   OR EXISTS (SELECT 1 FROM unnest(b.authors) a WHERE a ILIKE $1)
		   OR EXISTS (
		       SELECT 1 FROM book_editions be
		       WHERE be.book_id = b.id
		         AND (be.title ILIKE $1 OR be.author ILIKE $1 OR be.isbn = $2 OR be.isbn_13 = $2)
		   )
		ORDER BY b.created_at DESC
		LIMIT $3`
	rows, err := r.DB.Query(ctx, query, "%"+trimmed+"%", trimmed, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []models.Book
	for rows.Next() {
		var b models.Book
		if err := rows.Scan(
			&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description,
			&b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount,
			&b.Language, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource,
			&b.Genres, &b.CreatedAt, &b.EditionsCount,
		); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *BookRepository) UpsertByExternalID(ctx context.Context, b models.Book) (*models.Book, error) {
	if b.ID == "" {
		b.ID = uuid.NewString()
	}
	if b.Authors == nil {
		b.Authors = []string{}
	}
	if b.Genres == nil {
		b.Genres = []string{}
	}
	q := `INSERT INTO books (id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,language,cover_url,cover_storage_path,cover_source,genres)
	VALUES ($1,$2,$3,$4::text[],$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::text[])
	ON CONFLICT (external_api_id) DO UPDATE
	SET title=EXCLUDED.title,
		authors=CASE WHEN array_length(EXCLUDED.authors, 1) > 0 THEN EXCLUDED.authors ELSE books.authors END,
		description=COALESCE(EXCLUDED.description, books.description),
		isbn=COALESCE(EXCLUDED.isbn, books.isbn),
		isbn_13=COALESCE(EXCLUDED.isbn_13, books.isbn_13),
		publisher=COALESCE(EXCLUDED.publisher, books.publisher),
		publish_year=COALESCE(EXCLUDED.publish_year, books.publish_year),
		page_count=COALESCE(EXCLUDED.page_count, books.page_count),
		language=COALESCE(EXCLUDED.language, books.language),
		cover_url=CASE WHEN books.cover_source = 'upload' THEN books.cover_url ELSE COALESCE(EXCLUDED.cover_url, books.cover_url) END,
		cover_storage_path=CASE WHEN books.cover_source = 'upload' THEN books.cover_storage_path ELSE COALESCE(EXCLUDED.cover_storage_path, books.cover_storage_path) END,
		cover_source=CASE WHEN books.cover_source = 'upload' THEN books.cover_source ELSE COALESCE(EXCLUDED.cover_source, books.cover_source) END,
		genres=CASE WHEN array_length(EXCLUDED.genres, 1) > 0 THEN EXCLUDED.genres ELSE books.genres END
	RETURNING ` + bookSelectColumns
	saved, err := scanBook(r.DB.QueryRow(ctx, q,
		b.ID, b.ExternalAPIID, strings.TrimSpace(b.Title), b.Authors, b.Description,
		b.ISBN, b.ISBN13, b.Publisher, b.PublishYear, b.PageCount,
		b.Language, b.CoverURL, b.CoverStoragePath, b.CoverSource, b.Genres,
	))
	if err != nil {
		return nil, err
	}
	return &saved, nil
}

func (r *BookRepository) UpdateBookMetadata(ctx context.Context, id string, b models.Book) (*models.Book, error) {
	if b.Authors == nil {
		b.Authors = []string{}
	}
	if b.Genres == nil {
		b.Genres = []string{}
	}
	q := `
		UPDATE books
		SET title = CASE WHEN trim($2) <> '' THEN trim($2) ELSE title END,
		    authors = CASE WHEN array_length($3::text[], 1) > 0 THEN $3::text[] ELSE authors END,
		    description = COALESCE($4, description),
		    isbn = COALESCE($5, isbn),
		    isbn_13 = COALESCE($6, isbn_13),
		    publisher = COALESCE($7, publisher),
		    publish_year = COALESCE($8, publish_year),
		    page_count = COALESCE($9, page_count),
		    language = COALESCE($10, language),
		    cover_url = CASE WHEN cover_source = 'upload' THEN cover_url ELSE COALESCE($11, cover_url) END,
		    cover_storage_path = CASE WHEN cover_source = 'upload' THEN cover_storage_path ELSE COALESCE($12, cover_storage_path) END,
		    cover_source = CASE WHEN cover_source = 'upload' THEN cover_source ELSE COALESCE($13, cover_source) END,
		    genres = CASE WHEN array_length($14::text[], 1) > 0 THEN $14::text[] ELSE genres END
		WHERE id = $1
		RETURNING ` + bookSelectColumns
	saved, err := scanBook(r.DB.QueryRow(ctx, q,
		id, b.Title, b.Authors, b.Description, b.ISBN, b.ISBN13,
		b.Publisher, b.PublishYear, b.PageCount, b.Language,
		b.CoverURL, b.CoverStoragePath, b.CoverSource, b.Genres,
	))
	if err != nil {
		return nil, err
	}
	return &saved, nil
}

func (r *BookRepository) UpdateCover(ctx context.Context, id, coverURL string, storagePath *string, source string) (*models.Book, error) {
	saved, err := scanBook(r.DB.QueryRow(ctx, `
		UPDATE books
		SET cover_url=$2, cover_storage_path=$3, cover_source=$4
		WHERE id=$1
		RETURNING `+bookSelectColumns,
		id, coverURL, storagePath, source,
	))
	if err != nil {
		return nil, err
	}
	_, _ = r.DB.Exec(ctx, `
		UPDATE book_editions
		SET cover_url=$2, cover_storage_path=$3
		WHERE book_id=$1 AND is_default=true
	`, id, coverURL, storagePath)
	return &saved, nil
}

func (r *BookRepository) GetByID(ctx context.Context, id string) (*models.Book, error) {
	saved, err := scanBook(r.DB.QueryRow(ctx, `SELECT `+bookSelectColumns+` FROM books WHERE id=$1`, id))
	if err != nil {
		return nil, err
	}
	_ = r.DB.QueryRow(ctx, `SELECT count(*)::int FROM book_editions WHERE book_id=$1`, id).Scan(&saved.EditionsCount)
	return &saved, nil
}

func (r *BookRepository) ListBooksNeedingCoverHeal(ctx context.Context, limit int) ([]models.Book, error) {
	return r.ListBooksNeedingMetadataHeal(ctx, limit)
}

func (r *BookRepository) ListBooksNeedingMetadataHeal(ctx context.Context, limit int) ([]models.Book, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT `+bookSelectColumns+`
		FROM books b
		WHERE b.cover_url IS NULL
		   OR trim(b.cover_url) = ''
		   OR b.cover_storage_path IS NULL
		   OR COALESCE(array_length(b.authors, 1), 0) = 0
		   OR lower(trim(b.authors[1])) IN ('', 'autor não informado', 'autor nao informado', '[author not identified]', 'unknown', 'desconhecido')
		   OR NOT EXISTS (SELECT 1 FROM book_editions be WHERE be.book_id = b.id)
		ORDER BY b.created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.Book{}
	for rows.Next() {
		b, err := scanBook(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *BookRepository) ListEditionsByBookID(ctx context.Context, bookID string) ([]models.BookEdition, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT `+bookEditionColumns+`
		FROM book_editions
		WHERE book_id = $1
		ORDER BY is_default DESC, created_at ASC
	`, bookID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.BookEdition{}
	for rows.Next() {
		ed, err := scanEdition(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, ed)
	}
	return out, rows.Err()
}

func (r *BookRepository) GetEditionByID(ctx context.Context, editionID string) (*models.BookEdition, error) {
	ed, err := scanEdition(r.DB.QueryRow(ctx, `
		SELECT `+bookEditionColumns+`
		FROM book_editions
		WHERE id = $1
	`, editionID))
	if err != nil {
		return nil, err
	}
	return &ed, nil
}

func (r *BookRepository) UpsertEdition(ctx context.Context, ed models.BookEdition) (*models.BookEdition, error) {
	if ed.ID == "" {
		ed.ID = uuid.NewString()
	}
	if ed.Source == "" {
		ed.Source = "local"
	}
	ed.Title = strings.TrimSpace(ed.Title)
	ed.Author = strings.TrimSpace(ed.Author)

	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var existingID string
	if ed.ExternalAPIID != nil && strings.TrimSpace(*ed.ExternalAPIID) != "" {
		_ = tx.QueryRow(ctx, `SELECT id FROM book_editions WHERE external_api_id = $1`, strings.TrimSpace(*ed.ExternalAPIID)).Scan(&existingID)
	}
	if existingID == "" && ed.ISBN13 != nil && strings.TrimSpace(*ed.ISBN13) != "" {
		_ = tx.QueryRow(ctx, `SELECT id FROM book_editions WHERE book_id = $1 AND isbn_13 = $2 LIMIT 1`, ed.BookID, strings.TrimSpace(*ed.ISBN13)).Scan(&existingID)
	}
	if existingID == "" && ed.ISBN != nil && strings.TrimSpace(*ed.ISBN) != "" {
		_ = tx.QueryRow(ctx, `SELECT id FROM book_editions WHERE book_id = $1 AND isbn = $2 LIMIT 1`, ed.BookID, strings.TrimSpace(*ed.ISBN)).Scan(&existingID)
	}
	if existingID == "" {
		pub := ""
		if ed.Publisher != nil {
			pub = strings.TrimSpace(*ed.Publisher)
		}
		lang := ""
		if ed.Language != nil {
			lang = strings.TrimSpace(*ed.Language)
		}
		_ = tx.QueryRow(ctx, `
			SELECT id FROM book_editions
			WHERE book_id = $1
			  AND lower(trim(title)) = lower(trim($2))
			  AND lower(COALESCE(trim(publisher), '')) = lower($3)
			  AND lower(COALESCE(trim(language), '')) = lower($4)
			LIMIT 1
		`, ed.BookID, ed.Title, pub, lang).Scan(&existingID)
	}

	if ed.IsDefault {
		if _, err := tx.Exec(ctx, `UPDATE book_editions SET is_default = false WHERE book_id = $1 AND is_default = true AND id::text <> $2`, ed.BookID, existingID); err != nil {
			return nil, err
		}
	}

	var saved models.BookEdition
	if existingID != "" {
		saved, err = scanEdition(tx.QueryRow(ctx, `
			UPDATE book_editions
			SET title = CASE WHEN trim($2) <> '' THEN trim($2) ELSE title END,
			    author = CASE WHEN trim($3) <> '' THEN trim($3) ELSE author END,
			    isbn = COALESCE($4, isbn),
			    isbn_13 = COALESCE($5, isbn_13),
			    publisher = COALESCE($6, publisher),
			    publish_year = COALESCE($7, publish_year),
			    page_count = COALESCE($8, page_count),
			    language = COALESCE($9, language),
			    cover_url = COALESCE($10, cover_url),
			    cover_storage_path = COALESCE($11, cover_storage_path),
			    source = CASE WHEN source = 'local' AND $12 <> 'local' THEN $12 ELSE source END,
			    is_default = CASE WHEN $13 THEN true ELSE is_default END
			WHERE id = $1
			RETURNING `+bookEditionColumns,
			existingID, ed.Title, ed.Author, ed.ISBN, ed.ISBN13,
			ed.Publisher, ed.PublishYear, ed.PageCount, ed.Language,
			ed.CoverURL, ed.CoverStoragePath, ed.Source, ed.IsDefault,
		))
	} else {
		var hasDefault bool
		_ = tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM book_editions WHERE book_id = $1 AND is_default = true)`, ed.BookID).Scan(&hasDefault)
		if !hasDefault {
			ed.IsDefault = true
		}
		saved, err = scanEdition(tx.QueryRow(ctx, `
			INSERT INTO book_editions (
				id, book_id, external_api_id, title, author, isbn, isbn_13,
				publisher, publish_year, page_count, language,
				cover_url, cover_storage_path, source, is_default
			)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
			RETURNING `+bookEditionColumns,
			ed.ID, ed.BookID, ed.ExternalAPIID, ed.Title, ed.Author,
			ed.ISBN, ed.ISBN13, ed.Publisher, ed.PublishYear, ed.PageCount,
			ed.Language, ed.CoverURL, ed.CoverStoragePath, ed.Source, ed.IsDefault,
		))
	}
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &saved, nil
}

func (r *BookRepository) SetDefaultEdition(ctx context.Context, bookID, editionID string) (*models.BookEdition, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	ed, err := scanEdition(tx.QueryRow(ctx, `
		SELECT `+bookEditionColumns+` FROM book_editions WHERE id = $1 AND book_id = $2
	`, editionID, bookID))
	if err != nil {
		return nil, err
	}
	if _, err := tx.Exec(ctx, `UPDATE book_editions SET is_default = false WHERE book_id = $1 AND is_default = true`, bookID); err != nil {
		return nil, err
	}
	updated, err := scanEdition(tx.QueryRow(ctx, `
		UPDATE book_editions SET is_default = true WHERE id = $1 RETURNING `+bookEditionColumns,
		editionID,
	))
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	_ = ed
	return &updated, nil
}

func (r *BookRepository) UpdateEditionCover(ctx context.Context, editionID, coverURL string, storagePath *string) (*models.BookEdition, error) {
	ed, err := scanEdition(r.DB.QueryRow(ctx, `
		UPDATE book_editions
		SET cover_url = $2, cover_storage_path = $3
		WHERE id = $1
		RETURNING `+bookEditionColumns,
		editionID, coverURL, storagePath,
	))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, pgx.ErrNoRows
		}
		return nil, err
	}
	return &ed, nil
}

func (r *BookRepository) GetBookDetail(ctx context.Context, id string) (map[string]interface{}, error) {
	book, err := r.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	editions, err := r.ListEditionsByBookID(ctx, id)
	if err != nil {
		editions = []models.BookEdition{}
	}
	book.EditionsCount = len(editions)

	q := `
		SELECT COALESCE(avg(l.rating),0), count(*)
		FROM logs l
		JOIN users u ON u.id=l.user_id
		WHERE l.book_id=$1
		  AND COALESCE(u.privacy_settings->>'diary', 'private')='public'
	`
	var avg float64
	var count int
	if err := r.DB.QueryRow(ctx, q, id).Scan(&avg, &count); err != nil {
		return nil, err
	}
	hist := map[string]int{"1": 0, "2": 0, "3": 0, "4": 0, "5": 0}
	rows, err := r.DB.Query(ctx, `
		SELECT ceil(l.rating)::int as star, count(*)
		FROM logs l
		JOIN users u ON u.id=l.user_id
		WHERE l.book_id=$1
		  AND COALESCE(u.privacy_settings->>'diary', 'private')='public'
		GROUP BY ceil(l.rating)
	`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var star, c int
		if err := rows.Scan(&star, &c); err != nil {
			return nil, err
		}
		hist[strconv.Itoa(star)] = c
	}

	reviewRows, err := r.DB.Query(ctx, `
		SELECT l.id,l.user_id,l.book_id,l.rating,l.review_text,l.read_date,l.is_reread,l.contains_spoilers,l.likes_count,l.created_at,u.username
		FROM logs l JOIN users u ON u.id=l.user_id
		WHERE l.book_id=$1
		  AND COALESCE(u.privacy_settings->>'diary', 'private')='public'
		ORDER BY l.created_at DESC LIMIT 10
	`, id)
	if err != nil {
		return nil, err
	}
	defer reviewRows.Close()
	reviews := []map[string]interface{}{}
	for reviewRows.Next() {
		var l models.Log
		var username string
		if err := reviewRows.Scan(&l.ID, &l.UserID, &l.BookID, &l.Rating, &l.ReviewText, &l.ReadDate, &l.IsReread, &l.ContainsSpoilers, &l.LikesCount, &l.CreatedAt, &username); err != nil {
			return nil, err
		}
		reviews = append(reviews, map[string]interface{}{"log": l, "username": username})
	}

	return map[string]interface{}{
		"book":      book,
		"editions":  editions,
		"summary":   map[string]interface{}{"averageRating": avg, "ratingsCount": count, "histogram": hist},
		"reviews":   reviews,
		"fetchedAt": time.Now(),
	}, nil
}

func (r *BookRepository) PopularWeek(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT b.id,b.title,b.authors,b.cover_url,b.language,COALESCE(avg(l.rating),0) as avg_rating,count(l.id) as reads
		FROM books b
		JOIN logs l ON l.book_id=b.id
		JOIN users u ON u.id=l.user_id
		WHERE l.created_at >= now() - interval '7 days'
		  AND COALESCE(u.privacy_settings->>'diary','private')='public'
		GROUP BY b.id,b.title,b.authors,b.cover_url,b.language
		ORDER BY reads DESC, avg_rating DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, title string
		var authors []string
		var cover, lang *string
		var avg float64
		var reads int
		if err := rows.Scan(&id, &title, &authors, &cover, &lang, &avg, &reads); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id":            id,
			"title":         title,
			"authors":       authors,
			"coverUrl":      cover,
			"language":      lang,
			"averageRating": avg,
			"reads":         reads,
		})
	}
	return out, rows.Err()
}
