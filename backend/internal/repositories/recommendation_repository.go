package repositories

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type RecommendationRepository struct {
	DB *pgxpool.Pool
}

func NewRecommendationRepository(db *pgxpool.Pool) *RecommendationRepository {
	return &RecommendationRepository{DB: db}
}

func (r *RecommendationRepository) CreateBatch(ctx context.Context, senderID, bookID string, recipientIDs []string, message *string) ([]map[string]interface{}, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var bookExists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM books WHERE id=$1)`, bookID).Scan(&bookExists); err != nil {
		return nil, err
	}
	if !bookExists {
		return nil, pgx.ErrNoRows
	}

	var cleanMsg *string
	if message != nil && strings.TrimSpace(*message) != "" {
		m := strings.TrimSpace(*message)
		cleanMsg = &m
	}

	created := make([]map[string]interface{}, 0, len(recipientIDs))
	for _, recipientID := range recipientIDs {
		id := uuid.NewString()
		var createdAt time.Time
		err := tx.QueryRow(ctx, `
			INSERT INTO book_recommendations (id, sender_id, recipient_id, book_id, message, status)
			VALUES ($1, $2, $3, $4, $5, 'pending')
			RETURNING created_at
		`, id, senderID, recipientID, bookID, cleanMsg).Scan(&createdAt)
		if err != nil {
			return nil, err
		}
		created = append(created, map[string]interface{}{
			"id":          id,
			"senderId":    senderID,
			"recipientId": recipientID,
			"bookId":      bookID,
			"message":     cleanMsg,
			"status":      "pending",
			"createdAt":   createdAt,
		})
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return created, nil
}

func (r *RecommendationRepository) ListReceived(ctx context.Context, recipientID, status string, limit int) ([]map[string]interface{}, error) {
	q := `
		SELECT
			r.id, r.sender_id, u.username, COALESCE(NULLIF(trim(u.display_name), ''), u.username), u.avatar_url,
			r.book_id, b.title, b.authors, b.cover_url,
			r.message, r.status, r.created_at
		FROM book_recommendations r
		JOIN users u ON u.id = r.sender_id
		JOIN books b ON b.id = r.book_id
		WHERE r.recipient_id = $1
		  AND ($2 = '' OR r.status = $2)
		ORDER BY r.created_at DESC
		LIMIT $3
	`
	rows, err := r.DB.Query(ctx, q, recipientID, status, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []map[string]interface{}{}
	for rows.Next() {
		var id, senderID, senderUsername, senderDisplayName, bookID, bookTitle, recStatus string
		var senderAvatar, bookCover, msg *string
		var authors []string
		var createdAt time.Time
		if err := rows.Scan(&id, &senderID, &senderUsername, &senderDisplayName, &senderAvatar, &bookID, &bookTitle, &authors, &bookCover, &msg, &recStatus, &createdAt); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id":        id,
			"status":    recStatus,
			"message":   msg,
			"createdAt": createdAt,
			"sender": map[string]interface{}{
				"id":          senderID,
				"username":    senderUsername,
				"displayName": senderDisplayName,
				"avatarUrl":   senderAvatar,
			},
			"book": map[string]interface{}{
				"id":       bookID,
				"title":    bookTitle,
				"authors":  authors,
				"coverUrl": bookCover,
			},
		})
	}
	return out, rows.Err()
}

func (r *RecommendationRepository) ListSent(ctx context.Context, senderID string, limit int) ([]map[string]interface{}, error) {
	q := `
		SELECT
			r.id, r.recipient_id, u.username, COALESCE(NULLIF(trim(u.display_name), ''), u.username), u.avatar_url,
			r.book_id, b.title, b.authors, b.cover_url,
			r.message, r.status, r.created_at
		FROM book_recommendations r
		JOIN users u ON u.id = r.recipient_id
		JOIN books b ON b.id = r.book_id
		WHERE r.sender_id = $1
		ORDER BY r.created_at DESC
		LIMIT $2
	`
	rows, err := r.DB.Query(ctx, q, senderID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []map[string]interface{}{}
	for rows.Next() {
		var id, recipientID, recipientUsername, recipientDisplayName, bookID, bookTitle, recStatus string
		var recipientAvatar, bookCover, msg *string
		var authors []string
		var createdAt time.Time
		if err := rows.Scan(&id, &recipientID, &recipientUsername, &recipientDisplayName, &recipientAvatar, &bookID, &bookTitle, &authors, &bookCover, &msg, &recStatus, &createdAt); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id":        id,
			"status":    recStatus,
			"message":   msg,
			"createdAt": createdAt,
			"recipient": map[string]interface{}{
				"id":          recipientID,
				"username":    recipientUsername,
				"displayName": recipientDisplayName,
				"avatarUrl":   recipientAvatar,
			},
			"book": map[string]interface{}{
				"id":       bookID,
				"title":    bookTitle,
				"authors":  authors,
				"coverUrl": bookCover,
			},
		})
	}
	return out, rows.Err()
}

func (r *RecommendationRepository) UpdateStatus(ctx context.Context, recipientID, recID, status string, addToShelf bool) (map[string]interface{}, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var bookID string
	var updatedStatus string
	err = tx.QueryRow(ctx, `
		UPDATE book_recommendations
		SET status = $3
		WHERE id = $1 AND recipient_id = $2
		RETURNING book_id, status
	`, recID, recipientID, status).Scan(&bookID, &updatedStatus)
	if err != nil {
		return nil, err
	}

	if updatedStatus == "accepted" && addToShelf {
		_, err = tx.Exec(ctx, `
			INSERT INTO shelves (user_id, book_id, status, updated_at)
			VALUES ($1, $2, 'tbr', now())
			ON CONFLICT (user_id, book_id) DO NOTHING
		`, recipientID, bookID)
		if err != nil {
			return nil, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return map[string]interface{}{
		"id":         recID,
		"bookId":     bookID,
		"status":     updatedStatus,
		"addedToTbr": updatedStatus == "accepted" && addToShelf,
	}, nil
}
