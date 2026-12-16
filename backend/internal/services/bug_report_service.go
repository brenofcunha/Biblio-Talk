package services

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"lume_api/internal/dto"
	"lume_api/internal/models"
	"lume_api/internal/repositories"
)

var ErrInvalidBugReport = errors.New("dados do reporte de bug inválidos")

var validBugCategories = map[string]bool{
	"ui":          true,
	"auth":        true,
	"books":       true,
	"feed":        true,
	"notes":       true,
	"profile":     true,
	"performance": true,
	"other":       true,
}

var validBugSeverities = map[string]bool{
	"low":      true,
	"medium":   true,
	"high":     true,
	"critical": true,
}

type BugReportService struct {
	repo    *repositories.BugReportRepository
	storage *SupabaseStorageService
}

func NewBugReportService(repo *repositories.BugReportRepository, storage *SupabaseStorageService) *BugReportService {
	return &BugReportService{repo: repo, storage: storage}
}

func (s *BugReportService) Create(ctx context.Context, userID string, req dto.CreateBugReportRequest) (*models.BugReport, error) {
	title := strings.TrimSpace(req.Title)
	if len([]rune(title)) < 3 || len([]rune(title)) > 160 {
		return nil, fmt.Errorf("%w: título deve ter entre 3 e 160 caracteres", ErrInvalidBugReport)
	}
	desc := strings.TrimSpace(req.Description)
	if len([]rune(desc)) < 10 || len([]rune(desc)) > 4000 {
		return nil, fmt.Errorf("%w: descrição deve ter entre 10 e 4000 caracteres", ErrInvalidBugReport)
	}
	category := strings.ToLower(strings.TrimSpace(req.Category))
	if category == "" {
		category = "other"
	}
	if !validBugCategories[category] {
		return nil, fmt.Errorf("%w: categoria inválida", ErrInvalidBugReport)
	}
	severity := strings.ToLower(strings.TrimSpace(req.Severity))
	if severity == "" {
		severity = "medium"
	}
	if !validBugSeverities[severity] {
		return nil, fmt.Errorf("%w: severidade inválida", ErrInvalidBugReport)
	}
	if req.StepsToReproduce != nil && len([]rune(strings.TrimSpace(*req.StepsToReproduce))) > 3000 {
		return nil, fmt.Errorf("%w: passos para reproduzir excedem 3000 caracteres", ErrInvalidBugReport)
	}
	if req.PageURL != nil && len(*req.PageURL) > 1024 {
		return nil, fmt.Errorf("%w: URL excede o limite permitido", ErrInvalidBugReport)
	}
	if req.ScreenName != nil && len([]rune(*req.ScreenName)) > 120 {
		return nil, fmt.Errorf("%w: nome da tela excede o limite permitido", ErrInvalidBugReport)
	}

	return s.repo.Create(ctx, userID, models.BugReport{
		Title:            title,
		Description:      desc,
		Category:         category,
		Severity:         severity,
		PageURL:          normalizeOptionalString(req.PageURL),
		ScreenName:       normalizeOptionalString(req.ScreenName),
		StepsToReproduce: normalizeOptionalString(req.StepsToReproduce),
		ClientMetadata:   req.ClientMetadata,
	})
}

func (s *BugReportService) ListMine(ctx context.Context, userID string, limit int) ([]models.BugReport, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	return s.repo.ListByUser(ctx, userID, limit)
}

func (s *BugReportService) UploadScreenshot(ctx context.Context, userID, reportID, contentType string, data []byte) (*models.BugReport, error) {
	if len(data) < minValidImageBytes || len(data) > maxNoteImageBytes {
		return nil, fmt.Errorf("%w: envie um print PNG, JPEG ou WebP de até 5 MB", ErrInvalidBugReport)
	}
	ct := strings.TrimSpace(contentType)
	if idx := strings.Index(ct, ";"); idx > 0 {
		ct = strings.TrimSpace(ct[:idx])
	}
	if !strings.HasPrefix(ct, "image/") {
		ct = http.DetectContentType(data)
	}
	if _, ok := extensionForImageContentType(ct); !ok {
		return nil, fmt.Errorf("%w: formato de imagem não suportado (use PNG, JPEG ou WebP)", ErrInvalidBugReport)
	}
	storage := s.storage
	if storage == nil {
		storage = NewSupabaseStorageService("", "", "", "")
	}
	publicURL, objectPath, err := storage.UploadBugScreenshot(ctx, userID, reportID, ct, data)
	if err != nil {
		return nil, err
	}
	return s.repo.UpdateScreenshot(ctx, userID, reportID, publicURL, objectPath)
}

func (s *BugReportService) DeleteMine(ctx context.Context, userID, reportID string) error {
	return s.repo.DeleteOwn(ctx, userID, reportID)
}
