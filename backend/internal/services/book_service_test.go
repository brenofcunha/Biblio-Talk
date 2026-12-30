package services

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"lume_api/internal/models"
)

func TestSearchExternalRankedPrioritizesPortugueseWithoutFallbackWhenStrong(t *testing.T) {
	var gbCalls atomic.Int32
	var olCalls atomic.Int32

	gbSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gbCalls.Add(1)
		if r.URL.Query().Get("langRestrict") != "pt" {
			t.Errorf("expected langRestrict=pt on first pass, got %q", r.URL.Query().Get("langRestrict"))
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"items": []map[string]any{
				{
					"id": "gb-pt-pp",
					"volumeInfo": map[string]any{
						"title":       "O Pequeno Príncipe",
						"authors":     []string{"Antoine de Saint-Exupéry"},
						"description": "Um clássico poético.",
						"publisher":   "HarperCollins",
						"language":    "pt-BR",
						"industryIdentifiers": []map[string]string{
							{"type": "ISBN_13", "identifier": "9788595081512"},
						},
						"imageLinks": map[string]string{
							"thumbnail": "http://books.googleusercontent.com/pt-cover.jpg&edge=curl",
						},
					},
				},
			},
		})
	}))
	defer gbSrv.Close()

	olSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		olCalls.Add(1)
		if !strings.Contains(r.URL.Query().Get("q"), "language:por") {
			t.Errorf("expected language:por in Open Library query, got %q", r.URL.Query().Get("q"))
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"docs": []any{}})
	}))
	defer olSrv.Close()

	svc := NewBookService(nil, olSrv.URL, gbSrv.URL, "")
	results, err := svc.searchExternalRanked(t.Context(), "Pequeno príncipe", 8)
	if err != nil {
		t.Fatalf("searchExternalRanked error = %v", err)
	}
	if len(results) != 1 {
		t.Fatalf("len(results) = %d, want 1", len(results))
	}
	if results[0].Language == nil || *results[0].Language != "pt-BR" {
		t.Fatalf("language = %v, want pt-BR", results[0].Language)
	}
	if results[0].CoverURL == nil || !strings.HasPrefix(*results[0].CoverURL, "https://") || strings.Contains(*results[0].CoverURL, "&edge=curl") {
		t.Fatalf("coverUrl not normalized: %v", results[0].CoverURL)
	}
	if gbCalls.Load() != 1 || olCalls.Load() != 1 {
		t.Fatalf("fallback should not fire when strong PT result exists: gbCalls=%d olCalls=%d", gbCalls.Load(), olCalls.Load())
	}
}

func TestSearchExternalRankedFallsBackControlledWhenPortugueseEmpty(t *testing.T) {
	var gbCalls atomic.Int32

	gbSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gbCalls.Add(1)
		if r.URL.Query().Get("langRestrict") == "pt" {
			_ = json.NewEncoder(w).Encode(map[string]any{"items": []any{}})
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"items": []map[string]any{
				{
					"id": "gb-en-rare",
					"volumeInfo": map[string]any{
						"title":    "Rare Technical Book",
						"authors":  []string{"Ada Lovelace"},
						"language": "en",
						"imageLinks": map[string]string{
							"thumbnail": "https://books.googleusercontent.com/rare-en.jpg",
						},
					},
				},
			},
		})
	}))
	defer gbSrv.Close()

	olSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"docs": []any{}})
	}))
	defer olSrv.Close()

	svc := NewBookService(nil, olSrv.URL, gbSrv.URL, "")
	results, err := svc.searchExternalRanked(t.Context(), "Rare Technical Book", 8)
	if err != nil {
		t.Fatalf("searchExternalRanked error = %v", err)
	}
	if gbCalls.Load() != 2 {
		t.Fatalf("gbCalls = %d, want 2 (PT pass + controlled fallback)", gbCalls.Load())
	}
	if len(results) != 1 || results[0].Language == nil || *results[0].Language != "en" {
		t.Fatalf("expected fallback result with preserved language 'en', got %+v", results)
	}
}

func TestPickBestMatchForBookMetadataFallback(t *testing.T) {
	incompleteLocal := models.Book{
		ID:      "local-1",
		Title:   "Pequeno príncipe",
		Authors: []string{"Autor não informado"},
	}
	candidates := []models.Book{
		{
			Title:    "Outro Livro Qualquer",
			Authors:  []string{"Alguém"},
			CoverURL: strPtr("https://example.com/other.jpg"),
			Language: strPtr("pt"),
		},
		{
			Title:    "El pequeño Príncipe",
			Authors:  []string{"Antoine de Saint-Exupéry"},
			CoverURL: strPtr("https://example.com/es.jpg"),
			Language: strPtr("es"),
		},
		{
			Title:    "O Pequeno Príncipe",
			Authors:  []string{"Antoine de Saint-Exupéry"},
			CoverURL: strPtr("https://example.com/pt.jpg"),
			Language: strPtr("pt-BR"),
			ISBN13:   strPtr("9788595081512"),
		},
	}

	best := pickBestMatchForBook(incompleteLocal, candidates)
	if best == nil {
		t.Fatal("expected a matching external edition, got nil")
	}
	if best.Title != "O Pequeno Príncipe" || best.Language == nil || *best.Language != "pt-BR" {
		t.Fatalf("unexpected fallback match: %+v", best)
	}
	if len(best.Authors) == 0 || best.Authors[0] != "Antoine de Saint-Exupéry" {
		t.Fatalf("expected healed author Antoine de Saint-Exupéry, got %v", best.Authors)
	}
}
