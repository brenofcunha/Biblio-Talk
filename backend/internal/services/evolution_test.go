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
