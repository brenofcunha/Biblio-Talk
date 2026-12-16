package services

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"lume_api/internal/dto"
)

func TestNormalizeCoverURL(t *testing.T) {
	got := NormalizeCoverURL("http://books.google.com/books/content?id=123&edge=curl&zoom=1")
	want := "https://books.google.com/books/content?id=123&zoom=1"
	if got != want {
		t.Fatalf("NormalizeCoverURL() = %q, want %q", got, want)
	}
	if NormalizeCoverURL("   ") != "" {
		t.Fatalf("expected empty string for whitespace URL")
	}
}

func TestExtractISBN13(t *testing.T) {
	got := extractISBN13([]string{"0140449132", "978-0-14-044913-6"})
	if got == nil || *got != "9780140449136" {
		t.Fatalf("extractISBN13() = %v, want 9780140449136", got)
	}
	if extractISBN13([]string{"0140449132", "not-an-isbn"}) != nil {
		t.Fatalf("expected nil when no valid ISBN-13 is present")
	}
}

func TestNoteValidators(t *testing.T) {
	for _, valid := range []string{"quote", "reflection", "vocabulary"} {
		if !validNoteType(valid) {
			t.Fatalf("expected %q to be a valid note type", valid)
		}
	}
	if validNoteType("other") {
		t.Fatalf("expected invalid note type to fail")
	}
	for _, valid := range []string{"private", "followers", "public"} {
		if !validNoteVisibility(valid) {
			t.Fatalf("expected %q to be a valid visibility", valid)
		}
	}
	if validNoteVisibility("friends") {
		t.Fatalf("expected invalid visibility to fail")
	}
}

func TestRecommendationServiceValidation(t *testing.T) {
	svc := NewRecommendationService(nil)
	senderID := uuid.NewString()
	bookID := uuid.NewString()

	if _, err := svc.Create(context.Background(), senderID, dto.CreateRecommendationRequest{
		BookID:       bookID,
		RecipientIDs: []string{senderID},
	}); !errors.Is(err, ErrInvalidRecommendation) {
		t.Fatalf("expected ErrInvalidRecommendation for self-recommendation, got %v", err)
	}

	if _, err := svc.Create(context.Background(), senderID, dto.CreateRecommendationRequest{
		BookID:       "not-a-uuid",
		RecipientIDs: []string{uuid.NewString()},
	}); !errors.Is(err, ErrInvalidRecommendation) {
		t.Fatalf("expected ErrInvalidRecommendation for invalid bookId, got %v", err)
	}

	if _, err := svc.UpdateStatus(context.Background(), senderID, uuid.NewString(), dto.UpdateRecommendationStatusRequest{
		Status: "invalid",
	}); !errors.Is(err, ErrInvalidRecommendation) {
		t.Fatalf("expected ErrInvalidRecommendation for invalid status, got %v", err)
	}
}

func TestProfileMediaAndGenresValidation(t *testing.T) {
	validPreset := "preset:stack-books"
	if err := ValidateMediaReference(&validPreset); err != nil {
		t.Fatalf("expected valid preset, got %v", err)
	}
	validURL := "https://example.supabase.co/storage/v1/object/public/user-media/u1/avatar.webp?t=123"
	if err := ValidateMediaReference(&validURL); err != nil {
		t.Fatalf("expected valid https URL, got %v", err)
	}
	badPreset := "preset:../etc/passwd"
	if err := ValidateMediaReference(&badPreset); err == nil {
		t.Fatalf("expected invalid preset to fail")
	}
	badScheme := "javascript:alert(1)"
	if err := ValidateMediaReference(&badScheme); err == nil {
		t.Fatalf("expected javascript: URL to fail")
	}

	if _, err := validateFavoriteGenres([]string{"A", "B", "C", "D", "E", "F"}); !errors.Is(err, ErrInvalidProfile) {
		t.Fatalf("expected error when more than 5 genres")
	}
	genres, err := validateFavoriteGenres([]string{" Filosofia ", "filosofia", "Clássicos"})
	if err != nil || len(genres) != 2 {
		t.Fatalf("expected 2 deduplicated genres, got %v (err=%v)", genres, err)
	}
}

func TestBugReportValidation(t *testing.T) {
	svc := NewBugReportService(nil, nil)
	userID := uuid.NewString()

	if _, err := svc.Create(context.Background(), userID, dto.CreateBugReportRequest{
		Title:       "Oi",
		Description: "Descrição com mais de dez caracteres.",
	}); !errors.Is(err, ErrInvalidBugReport) {
		t.Fatalf("expected ErrInvalidBugReport for short title, got %v", err)
	}

	if _, err := svc.Create(context.Background(), userID, dto.CreateBugReportRequest{
		Title:       "Botão travado",
		Description: "Curta",
	}); !errors.Is(err, ErrInvalidBugReport) {
		t.Fatalf("expected ErrInvalidBugReport for short description, got %v", err)
	}

	if _, err := svc.Create(context.Background(), userID, dto.CreateBugReportRequest{
		Title:       "Botão travado",
		Description: "Ao clicar em salvar o botão não responde.",
		Category:    "invalida",
	}); !errors.Is(err, ErrInvalidBugReport) {
		t.Fatalf("expected ErrInvalidBugReport for invalid category, got %v", err)
	}

	if _, err := svc.Create(context.Background(), userID, dto.CreateBugReportRequest{
		Title:       "Botão travado",
		Description: "Ao clicar em salvar o botão não responde.",
		Category:    "ui",
		Severity:    "urgente",
	}); !errors.Is(err, ErrInvalidBugReport) {
		t.Fatalf("expected ErrInvalidBugReport for invalid severity, got %v", err)
	}
}
