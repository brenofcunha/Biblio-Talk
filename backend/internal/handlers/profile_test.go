package handlers

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v2"
	"lume_api/internal/config"
	"lume_api/internal/dto"
	"lume_api/internal/models"
	"lume_api/internal/services"
)

func ptr(v string) *string { return &v }

func TestMergeProfileUpdatePreservesOmittedMediaAndFlags(t *testing.T) {
	existing := &models.User{
		ID:             "user-1",
		DisplayName:    "Antigo Nome",
		Bio:            ptr("Bio antiga"),
		Location:       ptr("RJ"),
		AvatarURL:      ptr("https://cdn.example.com/avatar.webp"),
		BannerURL:      ptr("https://cdn.example.com/banner.webp"),
		AccentColor:    "#163A28",
		FavoriteGenres: []string{"Ficção"},
		PinnedBookIDs:  []string{"book-1"},
		IsPublic:       true,
		ShowActivity:   true,
		ShowNotes:      false,
		ShowAnnualGoal: true,
	}

	// Text-only payload: AvatarURL and BannerURL omitted (nil)
	req := dto.UpdateProfileRequest{
		DisplayName: "Novo Nome",
		Location:    ptr("São Paulo"),
		Bio:         ptr("Nova biografia"),
	}

	merged := mergeProfileUpdate(existing, req)
	if merged.DisplayName != "Novo Nome" {
		t.Fatalf("DisplayName = %q, want Novo Nome", merged.DisplayName)
	}
	if merged.Location == nil || *merged.Location != "São Paulo" {
		t.Fatalf("Location = %v, want São Paulo", merged.Location)
	}
	if merged.Bio == nil || *merged.Bio != "Nova biografia" {
		t.Fatalf("Bio = %v, want Nova biografia", merged.Bio)
	}
	if merged.AvatarURL == nil || *merged.AvatarURL != "https://cdn.example.com/avatar.webp" {
		t.Fatalf("AvatarURL was lost on text-only update: got %v", merged.AvatarURL)
	}
	if merged.BannerURL == nil || *merged.BannerURL != "https://cdn.example.com/banner.webp" {
		t.Fatalf("BannerURL was lost on text-only update: got %v", merged.BannerURL)
	}
	if !merged.IsPublic || !merged.ShowActivity || merged.ShowNotes || !merged.ShowAnnualGoal {
		t.Fatalf("visibility flags were not preserved: %+v", merged)
	}
	if merged.AccentColor != "#163A28" || len(merged.FavoriteGenres) != 1 || len(merged.PinnedBookIDs) != 1 {
		t.Fatalf("preferences were not preserved: %+v", merged)
	}
}

func TestUserErrorSurfacesRealStorageFailureDetails(t *testing.T) {
	app := fiber.New()
	app.Get("/media-err", func(c *fiber.Ctx) error {
		err := fmt.Errorf("%w: bucket \"user-media\" indisponível (404)", services.ErrMediaStorageFailed)
		return userError(c, err, "Falha ao enviar mídia do perfil")
	})

	resp, err := app.Test(httptest.NewRequest(http.MethodGet, "/media-err", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusBadGateway {
		t.Fatalf("status = %d, want 502", resp.StatusCode)
	}
	var body struct {
		Success bool   `json:"success"`
		Message string `json:"message"`
		Error   struct {
			Code    string `json:"code"`
			Details string `json:"details"`
		} `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	if body.Error.Code != "mediaStorageError" {
		t.Fatalf("error.code = %q, want mediaStorageError", body.Error.Code)
	}
	if !strings.Contains(body.Error.Details, "user-media") {
		t.Fatalf("expected real storage cause in error.details, got %q", body.Error.Details)
	}
}

func TestUploadUserMediaRejectsInvalidKindAndOversizedFile(t *testing.T) {
	storage := services.NewSupabaseStorageService("https://invalid.local", "key", "book-covers", "note-attachments")
	h := &Handler{
		Cfg:   config.Config{RequestTimeoutSec: 5},
		Users: services.NewUserService(nil, nil).WithStorage(storage),
	}

	app := fiber.New(fiber.Config{BodyLimit: 10 * 1024 * 1024})
	app.Post("/users/me/media", func(c *fiber.Ctx) error {
		c.Locals("userId", "user-1")
		return h.UploadUserMedia(c)
	})

	// 1. Invalid kind -> 400
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	_ = mw.WriteField("kind", "invalid_kind")
	fw, _ := mw.CreateFormFile("file", "foto.jpg")
	_, _ = fw.Write(bytes.Repeat([]byte{0xFF, 0xD8, 0xFF, 0xE0}, 300))
	_ = mw.Close()

	req := httptest.NewRequest(http.MethodPost, "/users/me/media", &buf)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid kind status = %d, want 400", resp.StatusCode)
	}

	// 2. Oversized file (>5 MB) -> 413 Request Entity Too Large
	var bigBuf bytes.Buffer
	bigMW := multipart.NewWriter(&bigBuf)
	_ = bigMW.WriteField("kind", "avatar")
	bigFW, _ := bigMW.CreateFormFile("file", "huge.jpg")
	_, _ = bigFW.Write(make([]byte, 5*1024*1024+1024))
	_ = bigMW.Close()

	reqBig := httptest.NewRequest(http.MethodPost, "/users/me/media", &bigBuf)
	reqBig.Header.Set("Content-Type", bigMW.FormDataContentType())
	respBig, err := app.Test(reqBig, -1)
	if err != nil {
		t.Fatal(err)
	}
	defer respBig.Body.Close()
	if respBig.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized media status = %d, want 413", respBig.StatusCode)
	}

	// 3. ValidateMediaReference rejects data: URLs
	dataURL := "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
	if err := services.ValidateMediaReference(&dataURL); err == nil {
		t.Fatal("expected ValidateMediaReference to reject data: URLs")
	}

	// Keep slog quiet check
	_ = slog.New(slog.NewTextHandler(io.Discard, nil))
}
