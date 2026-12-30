package services

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode"

	"github.com/google/uuid"
	"lume_api/internal/dto"
	"lume_api/internal/models"
)

var ErrInvalidBugReport = errors.New("dados do reporte de bug inválidos")

var validBugCategories = map[string]bool{
	"ui":      true,
	"search":  true,
	"books":   true,
	"profile": true,
	"other":   true,
}

var validBugStatuses = map[string]bool{
	"open":     true,
	"triaged":  true,
	"resolved": true,
	"ignored":  true,
}

var validBugSeverities = map[string]bool{
	"low":      true,
	"medium":   true,
	"high":     true,
	"critical": true,
}

type BugReportStore interface {
	Create(ctx context.Context, userID string, report models.BugReport) (*models.BugReport, error)
	CreateReport(ctx context.Context, userID *string, report models.BugReport) (*models.BugReport, error)
	ListByUser(ctx context.Context, userID string, limit int) ([]models.BugReport, error)
	ListAllForAdmin(ctx context.Context, status string, limit int) ([]models.BugReport, error)
	UpdateStatus(ctx context.Context, reportID, status string) (*models.BugReport, error)
	UpdateScreenshot(ctx context.Context, userID, reportID, url, storagePath string) (*models.BugReport, error)
	DeleteOwn(ctx context.Context, userID, reportID string) error
}

type BugReportService struct {
	repo    BugReportStore
	storage *SupabaseStorageService
}

func NewBugReportService(repo BugReportStore, storage *SupabaseStorageService) *BugReportService {
	return &BugReportService{repo: repo, storage: storage}
}

func sanitizeMetadataString(raw *string, maxRunes int) *string {
	if raw == nil {
		return nil
	}
	cleaned := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) && r != '\t' {
			return -1
		}
		return r
	}, *raw)
	cleaned = strings.TrimSpace(cleaned)
	if cleaned == "" {
		return nil
	}
	runes := []rune(cleaned)
	if len(runes) > maxRunes {
		cleaned = string(runes[:maxRunes])
	}
	return &cleaned
}

func pickOptionalString(primary, fallback *string) *string {
	if primary != nil && strings.TrimSpace(*primary) != "" {
		return primary
	}
	return fallback
}

// CreateSimple handles the MVP POST /api/bugs endpoint (text + automatic client metadata only).
func (s *BugReportService) CreateSimple(ctx context.Context, userID *string, req dto.CreateBugRequest, headerUserAgent string) (*models.BugReport, error) {
	category := strings.ToLower(strings.TrimSpace(req.Category))
	if !validBugCategories[category] {
		return nil, fmt.Errorf("%w: categoria inválida (use ui, search, books, profile ou other)", ErrInvalidBugReport)
	}
	desc := strings.TrimSpace(req.Description)
	descLen := len([]rune(desc))
	if descLen < 5 || descLen > 1000 {
		return nil, fmt.Errorf("%w: descrição deve ter entre 5 e 1000 caracteres", ErrInvalidBugReport)
	}

	pageURL := sanitizeMetadataString(pickOptionalString(req.PageURL, req.PageURLAlt), 500)
	appVersion := sanitizeMetadataString(pickOptionalString(req.AppVersion, req.AppVerAlt), 64)
	uaRaw := pickOptionalString(req.UserAgent, req.UserAgentAlt)
	if uaRaw == nil && strings.TrimSpace(headerUserAgent) != "" {
		ua := headerUserAgent
		uaRaw = &ua
	}
	userAgent := sanitizeMetadataString(uaRaw, 512)

	var cleanUserID *string
	if userID != nil && strings.TrimSpace(*userID) != "" {
		trimmed := strings.TrimSpace(*userID)
		cleanUserID = &trimmed
	}

	return s.repo.CreateReport(ctx, cleanUserID, models.BugReport{
		Category:    category,
		Description: desc,
		PageURL:     pageURL,
		AppVersion:  appVersion,
		UserAgent:   userAgent,
	})
}

func (s *BugReportService) ListForAdmin(ctx context.Context, status string, limit int) ([]models.BugReport, error) {
	cleanStatus := strings.ToLower(strings.TrimSpace(status))
	if cleanStatus == "all" {
		cleanStatus = ""
	}
	if cleanStatus != "" && !validBugStatuses[cleanStatus] {
		return nil, fmt.Errorf("%w: status inválido (use open, triaged, resolved ou ignored)", ErrInvalidBugReport)
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	return s.repo.ListAllForAdmin(ctx, cleanStatus, limit)
}

func (s *BugReportService) UpdateStatus(ctx context.Context, reportID, status string) (*models.BugReport, error) {
	if _, err := uuid.Parse(strings.TrimSpace(reportID)); err != nil {
		return nil, fmt.Errorf("%w: identificador de reporte inválido", ErrInvalidBugReport)
	}
	cleanStatus := strings.ToLower(strings.TrimSpace(status))
	if !validBugStatuses[cleanStatus] {
		return nil, fmt.Errorf("%w: status inválido (use open, triaged, resolved ou ignored)", ErrInvalidBugReport)
	}
	return s.repo.UpdateStatus(ctx, strings.TrimSpace(reportID), cleanStatus)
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
		PageURL:          sanitizeMetadataString(req.PageURL, 500),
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
