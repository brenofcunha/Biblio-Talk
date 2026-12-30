package services

import (
	"testing"

	"lume_api/internal/models"
)

func strPtr(v string) *string { return &v }

func TestScoreBookCandidateRubric(t *testing.T) {
	fullPT := models.Book{
		Title:       "O Pequeno Príncipe",
		Authors:     []string{"Antoine de Saint-Exupéry"},
		CoverURL:    strPtr("https://books.googleusercontent.com/cover.jpg"),
		Language:    strPtr("pt-BR"),
		ISBN13:      strPtr("9788522031443"),
		Description: strPtr("Um piloto cai no deserto do Saara."),
	}
	if got := ScoreBookCandidate(fullPT); got != 9 {
		t.Fatalf("fullPT score = %d, want 9", got)
	}

	foreignNoMeta := models.Book{
		Title:    "El pequeño Príncipe",
		Authors:  []string{"Antoine de Saint-Exupéry"},
		CoverURL: strPtr("https://covers.openlibrary.org/b/id/123-L.jpg"),
		Language: strPtr("es"),
	}
	if got := ScoreBookCandidate(foreignNoMeta); got != 6 {
		t.Fatalf("foreignNoMeta score = %d, want 6", got)
	}

	brokenLocal := models.Book{
		Title:    "Pequeno príncipe",
		Authors:  []string{"Autor não informado"},
		CoverURL: strPtr("https://example.com/placeholder-cover.png"),
	}
	if got := ScoreBookCandidate(brokenLocal); got != 0 {
		t.Fatalf("brokenLocal score = %d, want 0", got)
	}

	onlyAuthorNotIdentified := models.Book{
		Title:       "O Pequeno Príncipe",
		Authors:     []string{"[author not identified]"},
		Description: strPtr("Sinopse válida"),
	}
	if got := ScoreBookCandidate(onlyAuthorNotIdentified); got != 1 {
		t.Fatalf("onlyAuthorNotIdentified score = %d, want 1", got)
	}
}

func TestNormalizeTextAndWorkTitle(t *testing.T) {
	cases := []struct {
		in   string
		want string
	}{
		{"O Pequeno Príncipe", "pequeno principe"},
		{"El pequeño Príncipe", "pequeno principe"},
		{"Pequeno principe", "pequeno principe"},
		{"O Pequeno Príncipe: Edição de Luxo", "pequeno principe"},
		{"O Pequeno Príncipe - Capa Dura", "pequeno principe"},
	}
	for _, tc := range cases {
		if got := NormalizeTitleForWork(tc.in); got != tc.want {
			t.Errorf("NormalizeTitleForWork(%q) = %q, want %q", tc.in, got, tc.want)
		}
	}
}

func TestGroupByWorkDeduplicatesAndElectsBestPT(t *testing.T) {
	localBroken := models.Book{
		ID:       "local-uuid-1",
		Title:    "Pequeno príncipe",
		Authors:  []string{"Autor não informado"},
		CoverURL: nil,
	}
	externalES := models.Book{
		ExternalAPIID: strPtr("/works/OL1W"),
		Title:         "El pequeño Príncipe",
		Authors:       []string{"Antoine de Saint-Exupéry"},
		CoverURL:      strPtr("https://covers.openlibrary.org/b/id/999-L.jpg"),
		Language:      strPtr("es"),
		Publisher:     strPtr("Salamandra"),
		ISBN:          strPtr("8478887199"),
	}
	externalPT := models.Book{
		ExternalAPIID: strPtr("gb-pt-1"),
		Title:         "O Pequeno Príncipe",
		Authors:       []string{"Antoine de Saint-Exupéry"},
		CoverURL:      strPtr("https://books.googleusercontent.com/pequeno-principe-pt.jpg"),
		Language:      strPtr("pt-BR"),
		Publisher:     strPtr("HarperCollins Brasil"),
		ISBN13:        strPtr("9788595081512"),
		Description:   strPtr("Clássico da literatura mundial."),
	}

	groups := GroupByWork([]models.Book{localBroken, externalES, externalPT}, "Pequeno príncipe")
	if len(groups) != 1 {
		t.Fatalf("len(groups) = %d, want 1 consolidated work", len(groups))
	}

	g := groups[0]
	if g.ExistingLocalID != "local-uuid-1" {
		t.Fatalf("ExistingLocalID = %q, want local-uuid-1 (preserve existing work ID)", g.ExistingLocalID)
	}
	if g.Canonical.ID != "local-uuid-1" {
		t.Fatalf("Canonical.ID = %q, want local-uuid-1", g.Canonical.ID)
	}
	if g.Canonical.Title != "O Pequeno Príncipe" {
		t.Fatalf("Canonical.Title = %q, want O Pequeno Príncipe", g.Canonical.Title)
	}
	if len(g.Canonical.Authors) == 0 || g.Canonical.Authors[0] != "Antoine de Saint-Exupéry" {
		t.Fatalf("Canonical.Authors = %v, want Antoine de Saint-Exupéry", g.Canonical.Authors)
	}
	if g.Canonical.Language == nil || *g.Canonical.Language != "pt-BR" {
		t.Fatalf("Canonical.Language = %v, want pt-BR", g.Canonical.Language)
	}
	if g.BestScore != 9 {
		t.Fatalf("BestScore = %d, want 9", g.BestScore)
	}
	if len(g.Candidates) < 2 {
		t.Fatalf("expected alternate editions preserved, got %d", len(g.Candidates))
	}
}

func TestGroupByWorkPreservesUploadedCover(t *testing.T) {
	uploadSrc := "upload"
	localUploaded := models.Book{
		ID:          "local-upload-1",
		Title:       "O Pequeno Príncipe",
		Authors:     []string{"Antoine de Saint-Exupéry"},
		CoverURL:    strPtr("https://storage.supabase.co/book-covers/custom.jpg"),
		CoverSource: &uploadSrc,
	}
	externalPT := models.Book{
		ExternalAPIID: strPtr("gb-pt-2"),
		Title:         "O Pequeno Príncipe",
		Authors:       []string{"Antoine de Saint-Exupéry"},
		CoverURL:      strPtr("https://books.googleusercontent.com/other.jpg"),
		Language:      strPtr("pt"),
		ISBN13:        strPtr("9788595081512"),
	}

	groups := GroupByWork([]models.Book{localUploaded, externalPT}, "Pequeno príncipe")
	if len(groups) != 1 {
		t.Fatalf("len(groups) = %d, want 1", len(groups))
	}
	if groups[0].Canonical.CoverURL == nil || *groups[0].Canonical.CoverURL != "https://storage.supabase.co/book-covers/custom.jpg" {
		t.Fatalf("uploaded cover was overwritten: got %v", groups[0].Canonical.CoverURL)
	}
}
