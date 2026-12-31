package services

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/async"
	"lume_api/internal/models"
	"lume_api/internal/repositories"
)

type LogService struct {
	db      *pgxpool.Pool
	logs    *repositories.LogRepository
	shelves *repositories.ShelfRepository
	users   *repositories.UserRepository
	worker  *async.StatsWorkerPool
}

func NewLogService(db *pgxpool.Pool, logs *repositories.LogRepository, shelves *repositories.ShelfRepository, users *repositories.UserRepository, worker *async.StatsWorkerPool) *LogService {
	return &LogService{db: db, logs: logs, shelves: shelves, users: users, worker: worker}
}

func validateRating(r float64) bool {
	if r < 0.5 || r > 5.0 {
		return false
	}
	v := r * 10
	return int(v)%5 == 0
}

func parseReadDate(readDate *string) (*time.Time, error) {
	if readDate == nil || *readDate == "" {
		return nil, nil
	}
	t, err := time.Parse("2006-01-02", *readDate)
	if err != nil {
		return nil, errors.New("readDate deve estar no formato YYYY-MM-DD")
	}
	return &t, nil
}

func (s *LogService) Create(ctx context.Context, userID, username string, req models.Log, readDate *string, isPrivateOpt *bool) (*models.Log, error) {
	if !validateRating(req.Rating) {
		return nil, errors.New("rating deve ser entre 0.5 e 5.0 com passos de 0.5")
	}
	rd, err := parseReadDate(readDate)
	if err != nil {
		return nil, err
	}

	// Regra P0-04: recusar voto para primeira leitura em Quero ler, Lendo ou Pausado.
	var currentShelfStatus string
	err = s.db.QueryRow(ctx, `SELECT status FROM shelves WHERE user_id = $1 AND book_id = $2`, userID, req.BookID).Scan(&currentShelfStatus)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	if err == nil && (currentShelfStatus == "tbr" || currentShelfStatus == "reading" || currentShelfStatus == "paused") {
		var hasPriorCompleted bool
		if qErr := s.db.QueryRow(ctx, `
			SELECT EXISTS(SELECT 1 FROM logs WHERE user_id = $1 AND book_id = $2)
			    OR EXISTS(SELECT 1 FROM reading_sessions WHERE user_id = $1 AND book_id = $2 AND status = 'read')
		`, userID, req.BookID).Scan(&hasPriorCompleted); qErr != nil {
			return nil, qErr
		}
		if !hasPriorCompleted {
			return nil, errors.New("só é possível avaliar uma obra com status Lido, Abandonado ou Relendo")
		}
	}

	if isPrivateOpt != nil {
		req.IsPrivate = *isPrivateOpt
	} else {
		diaryPublic, pErr := s.users.CanViewByID(ctx, userID, "diary")
		if pErr != nil {
			return nil, pErr
		}
		req.IsPrivate = !diaryPublic
	}

	req.UserID = userID
	req.ReadDate = rd
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	created, err := s.logs.Create(ctx, tx, req)
	if err != nil {
		return nil, err
	}
	// Regra P0-04: avaliar um livro Abandonado preserva o status 'abandoned' na estante.
	if _, err := tx.Exec(ctx, `
		INSERT INTO shelves (id, user_id, book_id, status)
		VALUES (gen_random_uuid(), $1, $2, 'read')
		ON CONFLICT (user_id, book_id) DO UPDATE
		SET status = CASE
		        WHEN shelves.status = 'abandoned' THEN 'abandoned'
		        WHEN shelves.status = 'rereading' AND NOT $3 THEN 'rereading'
		        ELSE 'read'
		    END,
		    updated_at = now()
	`, userID, req.BookID, req.IsReread); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	s.worker.Enqueue(async.StatsJob{UserID: userID, Username: username, Year: time.Now().Year()})
	return created, nil
}

func (s *LogService) Get(ctx context.Context, userID, id string) (*models.Log, error) {
	log, err := s.logs.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if log.UserID != userID {
		return nil, pgx.ErrNoRows
	}
	return log, nil
}

func (s *LogService) ensureDiaryPublic(ctx context.Context, logID string) error {
	log, err := s.logs.GetByID(ctx, logID)
	if err != nil {
		return err
	}
	if !log.IsPrivate {
		return nil
	}
	return pgx.ErrNoRows
}

func (s *LogService) Update(ctx context.Context, userID, username, logID string, req models.Log, readDate *string, isPrivateOpt *bool) error {
	current, err := s.logs.GetByID(ctx, logID)
	if err != nil {
		return err
	}
	if current.UserID != userID {
		return errors.New("você não pode editar este log")
	}
	if !validateRating(req.Rating) {
		return errors.New("rating deve ser entre 0.5 e 5.0 com passos de 0.5")
	}
	rd, err := parseReadDate(readDate)
	if err != nil {
		return err
	}
	if req.ReviewText != nil && len(*req.ReviewText) > 4000 {
		return errors.New("reviewText excede o limite de 4000 caracteres")
	}
	if err := s.logs.Update(ctx, logID, req.Rating, req.ReviewText, rd, req.IsReread, req.ContainsSpoilers, isPrivateOpt); err != nil {
		return err
	}
	s.worker.Enqueue(async.StatsJob{UserID: userID, Username: username, Year: time.Now().Year()})
	return nil
}

func (s *LogService) Delete(ctx context.Context, userID, username, logID string) error {
	current, err := s.logs.GetByID(ctx, logID)
	if err != nil {
		return err
	}
	if current.UserID != userID {
		return errors.New("você não pode excluir este log")
	}
	if err := s.logs.Delete(ctx, logID); err != nil {
		return err
	}
	s.worker.Enqueue(async.StatsJob{UserID: userID, Username: username, Year: time.Now().Year()})
	return nil
}

func (s *LogService) Like(ctx context.Context, userID, logID string) error {
	if err := s.ensureDiaryPublic(ctx, logID); err != nil {
		return err
	}
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := s.logs.Like(ctx, tx, userID, logID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *LogService) Unlike(ctx context.Context, userID, logID string) error {
	if err := s.ensureDiaryPublic(ctx, logID); err != nil {
		return err
	}
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err := s.logs.Unlike(ctx, tx, userID, logID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (s *LogService) AddComment(ctx context.Context, userID, logID, text string) (*models.Comment, error) {
	if len(text) == 0 {
		return nil, errors.New("commentText é obrigatório")
	}
	if err := s.ensureDiaryPublic(ctx, logID); err != nil {
		return nil, err
	}
	return s.logs.AddComment(ctx, userID, logID, text)
}

func (s *LogService) Comments(ctx context.Context, logID string) ([]models.Comment, error) {
	if err := s.ensureDiaryPublic(ctx, logID); err != nil {
		return nil, err
	}
	return s.logs.ListComments(ctx, logID)
}

func (s *LogService) ModerateDeleteComment(ctx context.Context, commentID, adminID string, reason *string) error {
	if _, err := uuid.Parse(strings.TrimSpace(commentID)); err != nil {
		return fmt.Errorf("%w: identificador de comentário inválido", ErrInvalidBugReport)
	}
	cleanReason := sanitizeMetadataString(reason, 500)
	return s.logs.SoftDeleteComment(ctx, strings.TrimSpace(commentID), adminID, cleanReason)
}

func (s *LogService) UserLogs(ctx context.Context, username string, limit int) ([]map[string]interface{}, error) {
	return s.logs.ListUserLogsByUsername(ctx, username, limit)
}
