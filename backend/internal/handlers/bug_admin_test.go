package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"lume_api/internal/config"
	"lume_api/internal/middleware"
	"lume_api/internal/models"
	"lume_api/internal/services"
	"lume_api/internal/utils"
)

type memoryBugStore struct {
	reports map[string]*models.BugReport
}

func newMemoryBugStore() *memoryBugStore {
	return &memoryBugStore{reports: map[string]*models.BugReport{}}
}

func (m *memoryBugStore) Create(_ context.Context, userID string, report models.BugReport) (*models.BugReport, error) {
	var uid *string
	if userID != "" {
		uid = &userID
	}
	return m.CreateReport(context.Background(), uid, report)
}

func (m *memoryBugStore) CreateReport(_ context.Context, userID *string, report models.BugReport) (*models.BugReport, error) {
	id := uuid.NewString()
	now := time.Now()
	saved := &models.BugReport{
		ID:          id,
		UserID:      userID,
		Category:    report.Category,
		Description: report.Description,
		PageURL:     report.PageURL,
		AppVersion:  report.AppVersion,
		UserAgent:   report.UserAgent,
		Status:      "open",
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if userID != nil {
		saved.Author = &models.BugReportAuthor{ID: *userID, Username: "reader1"}
	}
	m.reports[id] = saved
	return saved, nil
}

func (m *memoryBugStore) ListByUser(_ context.Context, userID string, _ int) ([]models.BugReport, error) {
	out := []models.BugReport{}
	for _, r := range m.reports {
		if r.UserID != nil && *r.UserID == userID {
			out = append(out, *r)
		}
	}
	return out, nil
}

func (m *memoryBugStore) ListAllForAdmin(_ context.Context, status string, _ int) ([]models.BugReport, error) {
	out := []models.BugReport{}
	for _, r := range m.reports {
		if status == "" || r.Status == status {
			out = append(out, *r)
		}
	}
	return out, nil
}

func (m *memoryBugStore) UpdateStatus(_ context.Context, reportID, status string) (*models.BugReport, error) {
	r, ok := m.reports[reportID]
	if !ok {
		return nil, pgx.ErrNoRows
	}
	r.Status = status
	r.UpdatedAt = time.Now()
	return r, nil
}

func (m *memoryBugStore) UpdateScreenshot(_ context.Context, _, _, _, _ string) (*models.BugReport, error) {
	return nil, pgx.ErrNoRows
}

func (m *memoryBugStore) DeleteOwn(_ context.Context, _, _ string) error {
	return pgx.ErrNoRows
}

type fakeCommentModerator struct {
	comments map[string]bool
	lastID   string
	lastBy   string
	lastWhy  *string
}

func (f *fakeCommentModerator) ModerateDeleteComment(_ context.Context, commentID, adminID string, reason *string) error {
	if _, err := uuid.Parse(commentID); err != nil {
		return services.ErrInvalidBugReport
	}
	if !f.comments[commentID] {
		return pgx.ErrNoRows
	}
	delete(f.comments, commentID)
	f.lastID = commentID
	f.lastBy = adminID
	f.lastWhy = reason
	return nil
}

func TestCreateBugValidationAndRateLimit(t *testing.T) {
	store := newMemoryBugStore()
	h := &Handler{
		Cfg:        config.Config{RequestTimeoutSec: 5},
		BugReports: services.NewBugReportService(store, nil),
	}

	app := fiber.New()
	app.Post("/api/bugs", middleware.BugReportRateLimiter(), h.CreateBug)

	// Invalid category -> 400
	badCat := httptest.NewRequest(http.MethodPost, "/api/bugs", strings.NewReader(`{"category":"invalid","description":"Texto valido aqui"}`))
	badCat.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(badCat)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid category status = %d, want 400", resp.StatusCode)
	}

	// Description too short (< 5) -> 400
	shortDesc := httptest.NewRequest(http.MethodPost, "/api/bugs", strings.NewReader(`{"category":"ui","description":"abc"}`))
	shortDesc.Header.Set("Content-Type", "application/json")
	resp, err = app.Test(shortDesc)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("short description status = %d, want 400", resp.StatusCode)
	}

	// Description > 1000 chars -> 400
	longPayload, _ := json.Marshal(map[string]string{
		"category":    "search",
		"description": strings.Repeat("a", 1001),
	})
	longReq := httptest.NewRequest(http.MethodPost, "/api/bugs", bytes.NewReader(longPayload))
	longReq.Header.Set("Content-Type", "application/json")
	resp, err = app.Test(longReq)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("long description status = %d, want 400", resp.StatusCode)
	}

	// Fresh app for rate limit check: 5 valid requests succeed with 201, 6th gets 429
	rateApp := fiber.New()
	rateApp.Post("/api/bugs", middleware.BugReportRateLimiter(), h.CreateBug)
	for i := 1; i <= 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/api/bugs", strings.NewReader(`{"category":"books","description":"Capa não carrega na busca","page_url":"https://lume.app/busca","app_version":"0.2.0","user_agent":"Mozilla/5.0"}`))
		req.Header.Set("Content-Type", "application/json")
		r, err := rateApp.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		var body struct {
			Success bool              `json:"success"`
			Data    map[string]string `json:"data"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		r.Body.Close()
		if i <= 5 {
			if r.StatusCode != http.StatusCreated {
				t.Fatalf("request %d status = %d, want 201", i, r.StatusCode)
			}
			if body.Data["id"] == "" || body.Data["status"] != "open" {
				t.Fatalf("request %d data = %+v, want id and status=open", i, body.Data)
			}
		} else {
			if r.StatusCode != http.StatusTooManyRequests {
				t.Fatalf("request %d status = %d, want 429", i, r.StatusCode)
			}
		}
	}
}

func TestAdminEndpointsRBACAndModeration(t *testing.T) {
	const secret = "test-secret"
	store := newMemoryBugStore()
	commentID := uuid.NewString()
	moderator := &fakeCommentModerator{comments: map[string]bool{commentID: true}}

	h := &Handler{
		Cfg:              config.Config{RequestTimeoutSec: 5},
		BugReports:       services.NewBugReportService(store, nil),
		CommentModerator: moderator,
	}

	// Seed one bug report
	seed, err := store.CreateReport(context.Background(), nil, models.BugReport{
		Category:    "ui",
		Description: "Botão desalinhado no tema escuro",
	})
	if err != nil {
		t.Fatal(err)
	}

	roles := map[string]string{
		"regular-user": "user",
		"admin-user":   "admin",
	}
	validateSession := func(context.Context, string) (bool, error) { return true, nil }
	resolveRole := func(_ context.Context, userID string) (string, error) { return roles[userID], nil }

	app := fiber.New()
	admin := app.Group("/api/admin",
		middleware.AuthRequired(secret, validateSession),
		middleware.RequireAdmin(resolveRole),
	)
	admin.Get("/bugs", h.AdminListBugs)
	admin.Patch("/bugs/:id", h.AdminUpdateBugStatus)
	admin.Delete("/comments/:id", h.AdminDeleteComment)

	userTok, _ := utils.GenerateTokenWithRole(secret, "regular-user", "alice", "s1", "user", time.Hour)
	adminTok, _ := utils.GenerateTokenWithRole(secret, "admin-user", "root", "s2", "admin", time.Hour)

	// Unauthenticated -> 401
	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, "/api/admin/bugs"},
		{http.MethodPatch, "/api/admin/bugs/" + seed.ID},
		{http.MethodDelete, "/api/admin/comments/" + commentID},
	} {
		req := httptest.NewRequest(tc.method, tc.path, nil)
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusUnauthorized {
			t.Fatalf("%s %s unauth status = %d, want 401", tc.method, tc.path, resp.StatusCode)
		}
	}

	// Regular user -> 403
	for _, tc := range []struct{ method, path string }{
		{http.MethodGet, "/api/admin/bugs"},
		{http.MethodPatch, "/api/admin/bugs/" + seed.ID},
		{http.MethodDelete, "/api/admin/comments/" + commentID},
	} {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(`{"status":"triaged"}`))
		req.Header.Set("Authorization", "Bearer "+userTok)
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s %s regular user status = %d, want 403", tc.method, tc.path, resp.StatusCode)
		}
	}

	// Admin GET /api/admin/bugs?status=open -> 200
	listReq := httptest.NewRequest(http.MethodGet, "/api/admin/bugs?status=open", nil)
	listReq.Header.Set("Authorization", "Bearer "+adminTok)
	listResp, err := app.Test(listReq)
	if err != nil {
		t.Fatal(err)
	}
	listResp.Body.Close()
	if listResp.StatusCode != http.StatusOK {
		t.Fatalf("admin list status = %d, want 200", listResp.StatusCode)
	}

	// Admin PATCH /api/admin/bugs/:id -> 200
	patchReq := httptest.NewRequest(http.MethodPatch, "/api/admin/bugs/"+seed.ID, strings.NewReader(`{"status":"resolved"}`))
	patchReq.Header.Set("Authorization", "Bearer "+adminTok)
	patchReq.Header.Set("Content-Type", "application/json")
	patchResp, err := app.Test(patchReq)
	if err != nil {
		t.Fatal(err)
	}
	patchResp.Body.Close()
	if patchResp.StatusCode != http.StatusOK {
		t.Fatalf("admin patch status = %d, want 200", patchResp.StatusCode)
	}
	if store.reports[seed.ID].Status != "resolved" {
		t.Fatalf("stored status = %q, want resolved", store.reports[seed.ID].Status)
	}

	// Admin DELETE /api/admin/comments/:id -> 200 and soft-deletes comment
	delReq := httptest.NewRequest(http.MethodDelete, "/api/admin/comments/"+commentID, strings.NewReader(`{"reason":"spam"}`))
	delReq.Header.Set("Authorization", "Bearer "+adminTok)
	delReq.Header.Set("Content-Type", "application/json")
	delResp, err := app.Test(delReq)
	if err != nil {
		t.Fatal(err)
	}
	delResp.Body.Close()
	if delResp.StatusCode != http.StatusOK {
		t.Fatalf("admin delete comment status = %d, want 200", delResp.StatusCode)
	}
	if moderator.lastID != commentID || moderator.lastBy != "admin-user" || moderator.lastWhy == nil || *moderator.lastWhy != "spam" {
		t.Fatalf("unexpected moderation record: id=%q by=%q why=%v", moderator.lastID, moderator.lastBy, moderator.lastWhy)
	}
}
