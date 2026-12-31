package repositories

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/models"
)

type DiaryRepository struct {
	DB *pgxpool.Pool
}

func NewDiaryRepository(db *pgxpool.Pool) *DiaryRepository {
	return &DiaryRepository{DB: db}
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanReadingSession(row rowScanner) (*models.ReadingSession, error) {
	session := &models.ReadingSession{}
	err := row.Scan(
		&session.ID, &session.UserID, &session.BookID, &session.Status,
		&session.CurrentPage, &session.TotalPages, &session.CurrentChapter, &session.CompletedChapter,
		&session.StartedAt, &session.FinishedAt, &session.IsReread, &session.CreatedAt, &session.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	if session.TotalPages != nil && *session.TotalPages > 0 {
		progressPercent := float64(session.CurrentPage) * 100 / float64(*session.TotalPages)
		session.ProgressPercent = &progressPercent
	}
	return session, nil
}

const readingSessionColumns = `id,user_id,book_id,status,current_page,total_pages,current_chapter,completed_chapter,started_at,finished_at,is_reread,created_at,updated_at`

func appendSessionHistory(ctx context.Context, tx pgx.Tx, userID, sessionID, event string, from, to *string, details map[string]interface{}) error {
	if details == nil {
		details = map[string]interface{}{}
	}
	raw, err := json.Marshal(details)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO reading_session_history (user_id,session_id,event_type,from_status,to_status,details)
		VALUES ($1,$2,$3,$4,$5,$6::jsonb)
	`, userID, sessionID, event, from, to, raw)
	return err
}

func upsertShelfTx(ctx context.Context, tx pgx.Tx, userID, bookID, status string) error {
	if status == "want_to_read" {
		status = "tbr"
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO shelves (id,user_id,book_id,status)
		VALUES ($1,$2,$3,$4)
		ON CONFLICT (user_id,book_id) DO UPDATE SET status=EXCLUDED.status,updated_at=now()
	`, uuid.NewString(), userID, bookID, status)
	return err
}

func (r *DiaryRepository) CreateReadingSession(ctx context.Context, userID string, session models.ReadingSession) (*models.ReadingSession, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	created, err := scanReadingSession(tx.QueryRow(ctx, `
		INSERT INTO reading_sessions (user_id,book_id,status,current_page,total_pages,current_chapter,completed_chapter,started_at,finished_at,is_reread)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
		RETURNING `+readingSessionColumns,
		userID, session.BookID, session.Status, session.CurrentPage, session.TotalPages,
		session.CurrentChapter, session.CompletedChapter,
		session.StartedAt, session.FinishedAt, session.IsReread,
	))
	if err != nil {
		return nil, err
	}
	if err := upsertShelfTx(ctx, tx, userID, session.BookID, session.Status); err != nil {
		return nil, err
	}
	if err := appendSessionHistory(ctx, tx, userID, created.ID, "created", nil, &created.Status, map[string]interface{}{
		"currentPage": created.CurrentPage,
		"totalPages":  created.TotalPages,
	}); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return created, nil
}

func (r *DiaryRepository) GetReadingSession(ctx context.Context, userID, id string) (*models.ReadingSession, error) {
	return scanReadingSession(r.DB.QueryRow(ctx, `
		SELECT `+readingSessionColumns+`
		FROM reading_sessions WHERE id=$1 AND user_id=$2
	`, id, userID))
}

func (r *DiaryRepository) ListReadingSessions(ctx context.Context, userID string, limit int) ([]models.ReadingSession, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT `+readingSessionColumns+`
		FROM reading_sessions WHERE user_id=$1
		ORDER BY updated_at DESC,id DESC LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	sessions := []models.ReadingSession{}
	for rows.Next() {
		session, err := scanReadingSession(rows)
		if err != nil {
			return nil, err
		}
		sessions = append(sessions, *session)
	}
	return sessions, rows.Err()
}

func (r *DiaryRepository) UpdateReadingSession(ctx context.Context, userID, id string, updated models.ReadingSession) (*models.ReadingSession, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	current, err := scanReadingSession(tx.QueryRow(ctx, `
		SELECT `+readingSessionColumns+` FROM reading_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE
	`, id, userID))
	if err != nil {
		return nil, err
	}
	result, err := scanReadingSession(tx.QueryRow(ctx, `
		UPDATE reading_sessions
		SET status=$3,current_page=$4,total_pages=$5,current_chapter=$6,completed_chapter=$7,started_at=$8,finished_at=$9,is_reread=$10,updated_at=now()
		WHERE id=$1 AND user_id=$2
		RETURNING `+readingSessionColumns,
		id, userID, updated.Status, updated.CurrentPage, updated.TotalPages,
		updated.CurrentChapter, updated.CompletedChapter,
		updated.StartedAt, updated.FinishedAt, updated.IsReread,
	))
	if err != nil {
		return nil, err
	}
	if err := upsertShelfTx(ctx, tx, userID, current.BookID, updated.Status); err != nil {
		return nil, err
	}
	var from *string
	if current.Status != updated.Status {
		from = &current.Status
	}
	if err := appendSessionHistory(ctx, tx, userID, id, "updated", from, &updated.Status, map[string]interface{}{
		"currentPage": updated.CurrentPage,
		"totalPages":  updated.TotalPages,
		"startedAt":   updated.StartedAt,
		"finishedAt":  updated.FinishedAt,
		"isReread":    updated.IsReread,
	}); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return result, nil
}

func (r *DiaryRepository) UpdateReadingStatus(ctx context.Context, userID, id, status string) (*models.ReadingSession, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	current, err := scanReadingSession(tx.QueryRow(ctx, `
		SELECT `+readingSessionColumns+` FROM reading_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE
	`, id, userID))
	if err != nil {
		return nil, err
	}
	from := current.Status
	if (status == "reading" || status == "rereading") && current.StartedAt == nil {
		now := time.Now().UTC()
		current.StartedAt = &now
	}
	if status == "read" {
		now := time.Now().UTC()
		current.FinishedAt = &now
		if current.TotalPages != nil {
			current.CurrentPage = *current.TotalPages
		}
	}
	current.Status = status
	updated, err := scanReadingSession(tx.QueryRow(ctx, `
		UPDATE reading_sessions
		SET status=$3,current_page=$4,started_at=$5,finished_at=$6,updated_at=now()
		WHERE id=$1 AND user_id=$2
		RETURNING `+readingSessionColumns,
		id, userID, current.Status, current.CurrentPage, current.StartedAt, current.FinishedAt,
	))
	if err != nil {
		return nil, err
	}
	if err := upsertShelfTx(ctx, tx, userID, current.BookID, status); err != nil {
		return nil, err
	}
	if err := appendSessionHistory(ctx, tx, userID, id, "status_changed", &from, &status, nil); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return updated, nil
}

func (r *DiaryRepository) DeleteReadingSession(ctx context.Context, userID, id string) error {
	tag, err := r.DB.Exec(ctx, `DELETE FROM reading_sessions WHERE id=$1 AND user_id=$2`, id, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *DiaryRepository) AddReadingProgress(ctx context.Context, userID, sessionID string, progress models.ReadingProgress) (*models.ReadingProgress, error) {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	session, err := scanReadingSession(tx.QueryRow(ctx, `
		SELECT `+readingSessionColumns+` FROM reading_sessions WHERE id=$1 AND user_id=$2 FOR UPDATE
	`, sessionID, userID))
	if err != nil {
		return nil, err
	}
	if session.TotalPages != nil && progress.CurrentPage > *session.TotalPages {
		return nil, errors.New("currentPage não pode exceder totalPages")
	}
	if session.TotalPages != nil && progress.PagesRead > *session.TotalPages {
		return nil, errors.New("pagesRead não pode exceder totalPages")
	}
	created := &models.ReadingProgress{}
	err = tx.QueryRow(ctx, `
		INSERT INTO reading_progress (session_id,user_id,progress_date,current_page,pages_read,current_chapter,completed_chapter,note)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
		ON CONFLICT (session_id,progress_date) DO UPDATE
		SET current_page=EXCLUDED.current_page,
		    pages_read=EXCLUDED.pages_read,
		    current_chapter=COALESCE(EXCLUDED.current_chapter, reading_progress.current_chapter),
		    completed_chapter=COALESCE(EXCLUDED.completed_chapter, reading_progress.completed_chapter),
		    note=EXCLUDED.note
		RETURNING id,session_id,user_id,progress_date,current_page,pages_read,current_chapter,completed_chapter,note,created_at
	`, sessionID, userID, progress.ProgressDate, progress.CurrentPage, progress.PagesRead, progress.CurrentChapter, progress.CompletedChapter, progress.Note).Scan(
		&created.ID, &created.SessionID, &created.UserID, &created.ProgressDate,
		&created.CurrentPage, &created.PagesRead, &created.CurrentChapter, &created.CompletedChapter,
		&created.Note, &created.CreatedAt,
	)
	if err != nil {
		return nil, err
	}

	// Regra P0-05: a posição atual da sessão segue o registro mais recente por data,
	// nunca regredindo ao lançar um dia retroativo e nunca reabrindo uma leitura encerrada.
	var latestDate time.Time
	var latestPage int
	var latestCurrentChapter, latestCompletedChapter *int
	if err := tx.QueryRow(ctx, `
		SELECT progress_date, current_page, current_chapter, completed_chapter
		FROM reading_progress
		WHERE session_id = $1
		ORDER BY progress_date DESC
		LIMIT 1
	`, sessionID).Scan(&latestDate, &latestPage, &latestCurrentChapter, &latestCompletedChapter); err != nil {
		return nil, err
	}

	nextPage := latestPage
	todayUTC := time.Now().UTC().Truncate(24 * time.Hour)
	if latestDate.Before(todayUTC) && session.CurrentPage > nextPage {
		nextPage = session.CurrentPage
	}
	// Para leituras encerradas ('read' ou 'abandoned'), preservar status, finished_at e posição atual se maior.
	isClosed := session.Status == "read" || session.Status == "abandoned"
	if isClosed && session.CurrentPage > nextPage {
		nextPage = session.CurrentPage
	}
	nextStatus := session.Status
	if nextStatus == "want_to_read" {
		nextStatus = "reading"
	}

	nextCurrentChapter := session.CurrentChapter
	if latestCurrentChapter != nil && (nextCurrentChapter == nil || *latestCurrentChapter > *nextCurrentChapter || !progress.ProgressDate.Before(latestDate)) {
		nextCurrentChapter = latestCurrentChapter
	}
	nextCompletedChapter := session.CompletedChapter
	if latestCompletedChapter != nil && (nextCompletedChapter == nil || *latestCompletedChapter > *nextCompletedChapter || !progress.ProgressDate.Before(latestDate)) {
		nextCompletedChapter = latestCompletedChapter
	}

	if _, err := tx.Exec(ctx, `
		UPDATE reading_sessions
		SET current_page=$3,
		    status=$4,
		    current_chapter=$5,
		    completed_chapter=$6,
		    started_at=CASE
		        WHEN started_at IS NULL THEN $7
		        WHEN $7 < started_at THEN $7
		        ELSE started_at
		    END,
		    updated_at=now()
		WHERE id=$1 AND user_id=$2
	`, sessionID, userID, nextPage, nextStatus, nextCurrentChapter, nextCompletedChapter, progress.ProgressDate); err != nil {
		return nil, err
	}
	if err := appendSessionHistory(ctx, tx, userID, sessionID, "progress_recorded", nil, nil, map[string]interface{}{
		"date":        progress.ProgressDate.Format("2006-01-02"),
		"currentPage": progress.CurrentPage,
		"pagesRead":   progress.PagesRead,
	}); err != nil {
		return nil, err
	}
	if nextStatus != session.Status {
		if err := upsertShelfTx(ctx, tx, userID, session.BookID, nextStatus); err != nil {
			return nil, err
		}
		if err := appendSessionHistory(ctx, tx, userID, sessionID, "status_changed", &session.Status, &nextStatus, nil); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return created, nil
}

func strPtr(value string) *string { return &value }

func (r *DiaryRepository) ListReadingProgress(ctx context.Context, userID, sessionID string) ([]models.ReadingProgress, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT id,session_id,user_id,progress_date,current_page,pages_read,current_chapter,completed_chapter,note,created_at
		FROM reading_progress
		WHERE session_id=$1 AND user_id=$2
		ORDER BY progress_date DESC
	`, sessionID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	progress := []models.ReadingProgress{}
	for rows.Next() {
		var item models.ReadingProgress
		if err := rows.Scan(&item.ID, &item.SessionID, &item.UserID, &item.ProgressDate, &item.CurrentPage, &item.PagesRead, &item.CurrentChapter, &item.CompletedChapter, &item.Note, &item.CreatedAt); err != nil {
			return nil, err
		}
		progress = append(progress, item)
	}
	return progress, rows.Err()
}

func (r *DiaryRepository) ListReadingHistory(ctx context.Context, userID, sessionID string) ([]models.ReadingSessionHistory, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT id,session_id,event_type,from_status,to_status,details,created_at
		FROM reading_session_history
		WHERE session_id=$1 AND user_id=$2
		ORDER BY created_at DESC
	`, sessionID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	history := []models.ReadingSessionHistory{}
	for rows.Next() {
		var item models.ReadingSessionHistory
		if err := rows.Scan(&item.ID, &item.SessionID, &item.EventType, &item.FromStatus, &item.ToStatus, &item.Details, &item.CreatedAt); err != nil {
			return nil, err
		}
		history = append(history, item)
	}
	return history, rows.Err()
}
