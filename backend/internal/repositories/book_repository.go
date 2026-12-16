package repositories

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/models"
)

type BookRepository struct {
	DB *pgxpool.Pool
}

func NewBookRepository(db *pgxpool.Pool) *BookRepository { return &BookRepository{DB: db} }

func (r *BookRepository) SearchLocal(ctx context.Context, q string, limit int) ([]models.Book, error) {
	query := `SELECT id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,cover_url,cover_storage_path,cover_source,genres,created_at
	FROM books WHERE title ILIKE $1 OR isbn = $2 OR isbn_13 = $2 OR EXISTS (SELECT 1 FROM unnest(authors) a WHERE a ILIKE $1)
	ORDER BY created_at DESC LIMIT $3`
	rows, err := r.DB.Query(ctx, query, "%"+q+"%", strings.TrimSpace(q), limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []models.Book
	for rows.Next() {
		var b models.Book
		if err := rows.Scan(&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description, &b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource, &b.Genres, &b.CreatedAt); err != nil {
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
	q := `INSERT INTO books (id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,cover_url,cover_storage_path,cover_source,genres)
	VALUES ($1,$2,$3,$4::text[],$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::text[])
	ON CONFLICT (external_api_id) DO UPDATE
	SET title=EXCLUDED.title,
		authors=CASE WHEN array_length(EXCLUDED.authors, 1) > 0 THEN EXCLUDED.authors ELSE books.authors END,
		description=COALESCE(EXCLUDED.description, books.description),
		isbn=COALESCE(EXCLUDED.isbn, books.isbn),
		isbn_13=COALESCE(EXCLUDED.isbn_13, books.isbn_13),
		publisher=COALESCE(EXCLUDED.publisher, books.publisher),
		publish_year=COALESCE(EXCLUDED.publish_year, books.publish_year),
		page_count=COALESCE(EXCLUDED.page_count, books.page_count),
		cover_url=CASE WHEN books.cover_source = 'upload' THEN books.cover_url ELSE COALESCE(EXCLUDED.cover_url, books.cover_url) END,
		cover_storage_path=CASE WHEN books.cover_source = 'upload' THEN books.cover_storage_path ELSE COALESCE(EXCLUDED.cover_storage_path, books.cover_storage_path) END,
		cover_source=CASE WHEN books.cover_source = 'upload' THEN books.cover_source ELSE COALESCE(EXCLUDED.cover_source, books.cover_source) END,
		genres=CASE WHEN array_length(EXCLUDED.genres, 1) > 0 THEN EXCLUDED.genres ELSE books.genres END
	RETURNING id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,cover_url,cover_storage_path,cover_source,genres,created_at`
	book := &models.Book{}
	err := r.DB.QueryRow(ctx, q, b.ID, b.ExternalAPIID, strings.TrimSpace(b.Title), b.Authors, b.Description, b.ISBN, b.ISBN13, b.Publisher, b.PublishYear, b.PageCount, b.CoverURL, b.CoverStoragePath, b.CoverSource, b.Genres).
		Scan(&book.ID, &book.ExternalAPIID, &book.Title, &book.Authors, &book.Description, &book.ISBN, &book.ISBN13, &book.Publisher, &book.PublishYear, &book.PageCount, &book.CoverURL, &book.CoverStoragePath, &book.CoverSource, &book.Genres, &book.CreatedAt)
	return book, err
}

func (r *BookRepository) UpdateCover(ctx context.Context, id, coverURL string, storagePath *string, source string) (*models.Book, error) {
	b := &models.Book{}
	err := r.DB.QueryRow(ctx, `
		UPDATE books
		SET cover_url=$2, cover_storage_path=$3, cover_source=$4
		WHERE id=$1
		RETURNING id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,cover_url,cover_storage_path,cover_source,genres,created_at
	`, id, coverURL, storagePath, source).
		Scan(&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description, &b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource, &b.Genres, &b.CreatedAt)
	if err != nil {
		return nil, err
	}
	return b, nil
}

func (r *BookRepository) GetByID(ctx context.Context, id string) (*models.Book, error) {
	b := &models.Book{}
	err := r.DB.QueryRow(ctx, `SELECT id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,cover_url,cover_storage_path,cover_source,genres,created_at FROM books WHERE id=$1`, id).
		Scan(&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description, &b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource, &b.Genres, &b.CreatedAt)
	if err != nil {
		return nil, err
	}
	return b, nil
}

func (r *BookRepository) ListBooksNeedingCoverHeal(ctx context.Context, limit int) ([]models.Book, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT id,external_api_id,title,authors,description,isbn,isbn_13,publisher,publish_year,page_count,cover_url,cover_storage_path,cover_source,genres,created_at
		FROM books
		WHERE cover_url IS NULL
		   OR trim(cover_url) = ''
		   OR cover_storage_path IS NULL
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.Book{}
	for rows.Next() {
		var b models.Book
		if err := rows.Scan(&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description, &b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource, &b.Genres, &b.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *BookRepository) GetBookDetail(ctx context.Context, id string) (map[string]interface{}, error) {
	book, err := r.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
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
		"summary":   map[string]interface{}{"averageRating": avg, "ratingsCount": count, "histogram": hist},
		"reviews":   reviews,
		"fetchedAt": time.Now(),
	}, nil
}

func (r *BookRepository) PopularWeek(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT b.id,b.title,b.authors,b.cover_url,COALESCE(avg(l.rating),0) as avg_rating,count(l.id) as reads
		FROM books b
		JOIN logs l ON l.book_id=b.id
		JOIN users u ON u.id=l.user_id
		WHERE l.created_at >= now() - interval '7 days'
		  AND COALESCE(u.privacy_settings->>'diary','private')='public'
		GROUP BY b.id,b.title,b.authors,b.cover_url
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
		var cover *string
		var avg float64
		var reads int
		if err := rows.Scan(&id, &title, &authors, &cover, &avg, &reads); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{"id": id, "title": title, "authors": authors, "coverUrl": cover, "averageRating": avg, "reads": reads})
	}
	return out, rows.Err()
}
