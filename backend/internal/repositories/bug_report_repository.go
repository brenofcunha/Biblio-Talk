package repositories

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/models"
)

type BugReportRepository struct {
	DB *pgxpool.Pool
}

func NewBugReportRepository(db *pgxpool.Pool) *BugReportRepository {
	return &BugReportRepository{DB: db}
}

const bugReportColumns = `id, user_id, COALESCE(title, ''), description, category, COALESCE(severity, 'medium'), status, page_url, app_version, user_agent, screen_name, steps_to_reproduce, screenshot_url, screenshot_storage_path, client_metadata, created_at, updated_at`

func scanBugReport(row pgx.Row) (*models.BugReport, error) {
	item := &models.BugReport{}
	var rawMeta []byte
	err := row.Scan(
		&item.ID, &item.UserID, &item.Title, &item.Description, &item.Category, &item.Severity, &item.Status,
		&item.PageURL, &item.AppVersion, &item.UserAgent, &item.ScreenName, &item.StepsToReproduce,
		&item.ScreenshotURL, &item.ScreenshotStoragePath,
		&rawMeta, &item.CreatedAt, &item.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	if len(rawMeta) > 0 {
		_ = json.Unmarshal(rawMeta, &item.ClientMetadata)
	}
	if item.ClientMetadata == nil {
		item.ClientMetadata = map[string]interface{}{}
	}
	return item, nil
}

func (r *BugReportRepository) Create(ctx context.Context, userID string, report models.BugReport) (*models.BugReport, error) {
	var uid *string
	if strings.TrimSpace(userID) != "" {
		u := strings.TrimSpace(userID)
		uid = &u
	}
	return r.CreateReport(ctx, uid, report)
}

func (r *BugReportRepository) CreateReport(ctx context.Context, userID *string, report models.BugReport) (*models.BugReport, error) {
	id := uuid.NewString()
	metaBytes := []byte("{}")
	if report.ClientMetadata != nil {
		if encoded, err := json.Marshal(report.ClientMetadata); err == nil {
			metaBytes = encoded
		}
	}
	severity := report.Severity
	if strings.TrimSpace(severity) == "" {
		severity = "medium"
	}
	return scanBugReport(r.DB.QueryRow(ctx, `
		INSERT INTO bug_reports (
			id, user_id, title, description, category, severity, status,
			page_url, app_version, user_agent, screen_name, steps_to_reproduce, client_metadata
		)
		VALUES ($1,$2,$3,$4,$5,$6,'open',$7,$8,$9,$10,$11,$12::jsonb)
		RETURNING `+bugReportColumns,
		id, userID, strings.TrimSpace(report.Title), strings.TrimSpace(report.Description),
		report.Category, severity, report.PageURL, report.AppVersion, report.UserAgent,
		report.ScreenName, report.StepsToReproduce, string(metaBytes),
	))
}

func (r *BugReportRepository) ListByUser(ctx context.Context, userID string, limit int) ([]models.BugReport, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT `+bugReportColumns+`
		FROM bug_reports
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.BugReport{}
	for rows.Next() {
		item, err := scanBugReport(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *item)
	}
	return out, rows.Err()
}

func (r *BugReportRepository) ListAllForAdmin(ctx context.Context, status string, limit int) ([]models.BugReport, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT
			br.id, br.user_id, COALESCE(br.title, ''), br.description, br.category,
			COALESCE(br.severity, 'medium'), br.status, br.page_url, br.app_version, br.user_agent,
			br.screen_name, br.steps_to_reproduce, br.screenshot_url, br.screenshot_storage_path,
			br.client_metadata, br.created_at, br.updated_at,
			u.username, u.display_name
		FROM bug_reports br
		LEFT JOIN users u ON u.id = br.user_id
		WHERE ($1 = '' OR br.status = $1)
		ORDER BY br.created_at DESC
		LIMIT $2
	`, status, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []models.BugReport{}
	for rows.Next() {
		item := models.BugReport{}
		var rawMeta []byte
		var username, displayName *string
		err := rows.Scan(
			&item.ID, &item.UserID, &item.Title, &item.Description, &item.Category,
			&item.Severity, &item.Status, &item.PageURL, &item.AppVersion, &item.UserAgent,
			&item.ScreenName, &item.StepsToReproduce, &item.ScreenshotURL, &item.ScreenshotStoragePath,
			&rawMeta, &item.CreatedAt, &item.UpdatedAt,
			&username, &displayName,
		)
		if err != nil {
			return nil, err
		}
		if len(rawMeta) > 0 {
			_ = json.Unmarshal(rawMeta, &item.ClientMetadata)
		}
		if item.UserID != nil && username != nil {
			author := &models.BugReportAuthor{
				ID:       *item.UserID,
				Username: *username,
			}
			if displayName != nil {
				author.DisplayName = *displayName
			}
			item.Author = author
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *BugReportRepository) UpdateStatus(ctx context.Context, reportID, status string) (*models.BugReport, error) {
	return scanBugReport(r.DB.QueryRow(ctx, `
		UPDATE bug_reports
		SET status = $2, updated_at = now()
		WHERE id = $1
		RETURNING `+bugReportColumns,
		reportID, status,
	))
}

func (r *BugReportRepository) UpdateScreenshot(ctx context.Context, userID, reportID, url, storagePath string) (*models.BugReport, error) {
	return scanBugReport(r.DB.QueryRow(ctx, `
		UPDATE bug_reports
		SET screenshot_url = $3, screenshot_storage_path = $4, updated_at = now()
		WHERE id = $1 AND user_id = $2
		RETURNING `+bugReportColumns,
		reportID, userID, url, storagePath,
	))
}

func (r *BugReportRepository) DeleteOwn(ctx context.Context, userID, reportID string) error {
	tag, err := r.DB.Exec(ctx, `DELETE FROM bug_reports WHERE id = $1 AND user_id = $2`, reportID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}
