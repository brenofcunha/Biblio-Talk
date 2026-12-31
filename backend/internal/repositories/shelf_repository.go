package repositories

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/models"
)

var ErrEditionBookMismatch = errors.New("edição não pertence a esta obra")

type ShelfRepository struct {
	DB *pgxpool.Pool
}

func NewShelfRepository(db *pgxpool.Pool) *ShelfRepository { return &ShelfRepository{DB: db} }

func (r *ShelfRepository) Upsert(ctx context.Context, userID, bookID, status string) error {
	return r.UpsertWithEdition(ctx, userID, bookID, status, nil)
}

func (r *ShelfRepository) UpsertWithEdition(ctx context.Context, userID, bookID, status string, editionID *string) error {
	var validEditionID *string
	if editionID != nil && strings.TrimSpace(*editionID) != "" {
		eid := strings.TrimSpace(*editionID)
		var edBookID string
		if err := r.DB.QueryRow(ctx, `SELECT book_id FROM book_editions WHERE id = $1`, eid).Scan(&edBookID); err != nil {
			return err
		}
		if edBookID != bookID {
			return ErrEditionBookMismatch
		}
		validEditionID = &eid
	}
	var prevStatus string
	_ = r.DB.QueryRow(ctx, `SELECT status FROM shelves WHERE user_id = $1 AND book_id = $2`, userID, bookID).Scan(&prevStatus)

	q := `
		INSERT INTO shelves (id, user_id, book_id, status, edition_id)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (user_id, book_id) DO UPDATE
		SET status = EXCLUDED.status,
		    edition_id = COALESCE(EXCLUDED.edition_id, shelves.edition_id),
		    updated_at = now()
	`
	if _, err := r.DB.Exec(ctx, q, uuid.NewString(), userID, bookID, status, validEditionID); err != nil {
		return err
	}

	if prevStatus != status {
		eventType := ""
		privacyKey := ""
		switch status {
		case "reading", "rereading":
			eventType = "started_book"
			privacyKey = "shareStartedBook"
		case "read":
			eventType = "finished_book"
			privacyKey = "shareFinishedBook"
		case "tbr":
			eventType = "want_to_read"
			privacyKey = "shareWantToRead"
		}
		if eventType != "" {
			var enabled bool
			_ = r.DB.QueryRow(ctx, `SELECT COALESCE((privacy_settings->>$2)::boolean, false) FROM users WHERE id = $1`, userID, privacyKey).Scan(&enabled)
			if enabled {
				_, _ = r.DB.Exec(ctx, `INSERT INTO friend_activities (user_id, book_id, event_type) VALUES ($1, $2, $3)`, userID, bookID, eventType)
			}
		}
	}
	return nil
}

func (r *ShelfRepository) UpdateEdition(ctx context.Context, userID, bookID, editionID string) (*models.BookEdition, error) {
	ed, err := scanEdition(r.DB.QueryRow(ctx, `SELECT `+bookEditionColumns+` FROM book_editions WHERE id = $1`, editionID))
	if err != nil {
		return nil, err
	}
	if ed.BookID != bookID {
		return nil, ErrEditionBookMismatch
	}
	tag, err := r.DB.Exec(ctx, `
		UPDATE shelves
		SET edition_id = $3, updated_at = now()
		WHERE user_id = $1 AND book_id = $2
	`, userID, bookID, editionID)
	if err != nil {
		return nil, err
	}
	if tag.RowsAffected() == 0 {
		return nil, pgx.ErrNoRows
	}
	return &ed, nil
}

func (r *ShelfRepository) UpdateEditionByEntryID(ctx context.Context, userID, entryID, editionID string) (*models.BookEdition, error) {
	var bookID string
	if err := r.DB.QueryRow(ctx, `SELECT book_id FROM shelves WHERE id = $1 AND user_id = $2`, entryID, userID).Scan(&bookID); err != nil {
		return nil, err
	}
	return r.UpdateEdition(ctx, userID, bookID, editionID)
}

func (r *ShelfRepository) Remove(ctx context.Context, userID, bookID string) error {
	_, err := r.DB.Exec(ctx, `DELETE FROM shelves WHERE user_id=$1 AND book_id=$2`, userID, bookID)
	return err
}

func (r *ShelfRepository) ListByUsernameStatus(ctx context.Context, username, status string) ([]models.Shelf, error) {
	q := `
		SELECT
			s.id, s.user_id, s.book_id, s.edition_id, s.status, s.updated_at,
			b.id, b.external_api_id, b.title, b.authors, b.description,
			b.isbn, b.isbn_13, b.publisher, b.publish_year, b.page_count,
			b.language, b.cover_url, b.cover_storage_path, b.cover_source,
			b.genres, b.created_at,
			be.id, be.book_id, be.external_api_id, be.title, be.author,
			be.isbn, be.isbn_13, be.publisher, be.publish_year, be.page_count,
			be.language, be.cover_url, be.cover_storage_path, be.source,
			be.is_default, be.created_at
		FROM shelves s
		JOIN users u ON u.id = s.user_id
		JOIN books b ON b.id = s.book_id
		LEFT JOIN book_editions be ON be.id = s.edition_id
		WHERE u.username = $1 AND s.status = $2
		ORDER BY s.updated_at DESC
	`
	rows, err := r.DB.Query(ctx, q, username, status)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.Shelf{}
	for rows.Next() {
		var s models.Shelf
		var b models.Book
		var (
			edID, edBookID, edTitle, edAuthor, edSource *string
			edExtID, edISBN, edISBN13, edPublisher      *string
			edLang, edCoverURL, edCoverPath             *string
			edYear, edPages                             *int
			edIsDefault                                 *bool
			edCreatedAt                                 *time.Time
		)
		if err := rows.Scan(
			&s.ID, &s.UserID, &s.BookID, &s.EditionID, &s.Status, &s.UpdatedAt,
			&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description,
			&b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount,
			&b.Language, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource,
			&b.Genres, &b.CreatedAt,
			&edID, &edBookID, &edExtID, &edTitle, &edAuthor,
			&edISBN, &edISBN13, &edPublisher, &edYear, &edPages,
			&edLang, &edCoverURL, &edCoverPath, &edSource,
			&edIsDefault, &edCreatedAt,
		); err != nil {
			return nil, err
		}
		if edID != nil {
			ed := models.BookEdition{
				ID:               *edID,
				BookID:           derefString(edBookID),
				ExternalAPIID:    edExtID,
				Title:            derefString(edTitle),
				Author:           derefString(edAuthor),
				ISBN:             edISBN,
				ISBN13:           edISBN13,
				Publisher:        edPublisher,
				PublishYear:      edYear,
				PageCount:        edPages,
				Language:         edLang,
				CoverURL:         edCoverURL,
				CoverStoragePath: edCoverPath,
				Source:           derefString(edSource),
				IsDefault:        edIsDefault != nil && *edIsDefault,
			}
			if edCreatedAt != nil {
				ed.CreatedAt = *edCreatedAt
			}
			s.Edition = &ed
			// Overlay selected edition fields onto the resolved book representation
			if strings.TrimSpace(ed.Title) != "" {
				b.Title = ed.Title
			}
			if ed.CoverURL != nil && strings.TrimSpace(*ed.CoverURL) != "" {
				b.CoverURL = ed.CoverURL
			}
			if ed.Publisher != nil && strings.TrimSpace(*ed.Publisher) != "" {
				b.Publisher = ed.Publisher
			}
			if ed.ISBN != nil && strings.TrimSpace(*ed.ISBN) != "" {
				b.ISBN = ed.ISBN
			}
			if ed.ISBN13 != nil && strings.TrimSpace(*ed.ISBN13) != "" {
				b.ISBN13 = ed.ISBN13
			}
			if ed.Language != nil && strings.TrimSpace(*ed.Language) != "" {
				b.Language = ed.Language
			}
			if ed.PageCount != nil && *ed.PageCount > 0 {
				b.PageCount = ed.PageCount
			}
			if ed.PublishYear != nil && *ed.PublishYear > 0 {
				b.PublishYear = ed.PublishYear
			}
		}
		s.Book = &b
		out = append(out, s)
	}
	return out, rows.Err()
}

func derefString(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
