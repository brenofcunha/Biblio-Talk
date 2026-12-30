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

func TestSanitizeDisplayTextAndInferWorkLanguage(t *testing.T) {
	dirty := "\u0098O \u009cHobbit ou ida e volta"
	if got := SanitizeDisplayText(dirty); got != "O Hobbit ou ida e volta" {
		t.Fatalf("SanitizeDisplayText(%q) = %q, want %q", dirty, got, "O Hobbit ou ida e volta")
	}
	if got := InferWorkLanguage("The Hobbit", []string{"eng", "por", "spa"}, true); got != "en" {
		t.Fatalf("InferWorkLanguage(The Hobbit) = %q, want en", got)
	}
	if got := InferWorkLanguage("Le petit prince", []string{"fre", "por"}, true); got != "fr" {
		t.Fatalf("InferWorkLanguage(Le petit prince) = %q, want fr", got)
	}
	if got := InferWorkLanguage("O Pequeno Príncipe", []string{"eng", "por"}, true); got != "pt" {
		t.Fatalf("InferWorkLanguage(O Pequeno Príncipe) = %q, want pt", got)
	}
	if !LooksEnglishProse("One evening just lately, as I was coming back from town to Engenho Novo on the Central line train, I met a young man from this neighborhood.") {
		t.Fatalf("expected English Penguin Classics prose to be detected")
	}
	if LooksEnglishProse("Uma noite destas, vindo da cidade para o Engenho Novo, encontrei no trem da Central um rapaz aqui do bairro.") {
		t.Fatalf("Portuguese prose falsely flagged as English")
	}
	if HasValidCoverURL(strPtr("http://localhost:3000/uploads/book-covers/abc.jpg")) {
		t.Fatalf("localhost cover URL should not be considered valid")
	}
}

func TestGroupByWorkRanksClassicAboveHomonymAndPrefersPTBlurb(t *testing.T) {
	homonym := models.Book{
		ExternalAPIID: strPtr("ol-valerie"),
		Title:         "Pequeno príncipe",
		Authors:       []string{"Valérie Latour-Burney"},
		Language:      strPtr("pt"),
		ISBN13:        strPtr("9780000000001"),
	}
	classic1 := models.Book{
		ExternalAPIID: strPtr("gb-saint-1"),
		Title:         "O Pequeno Príncipe",
		Authors:       []string{"Antoine de Saint-Exupéry"},
		CoverURL:      strPtr("https://books.googleusercontent.com/pp1.jpg"),
		Language:      strPtr("pt-BR"),
		ISBN13:        strPtr("9788595081512"),
		Description:   strPtr("Um piloto cai no deserto do Saara e conhece um pequeno príncipe."),
	}
	classic2 := models.Book{
		ExternalAPIID: strPtr("ol-saint-2"),
		Title:         "O Pequeno Príncipe",
		Authors:       []string{"Antoine de Saint-Exupéry"},
		CoverURL:      strPtr("https://covers.openlibrary.org/b/id/111-L.jpg"),
		Language:      strPtr("pt"),
		ISBN13:        strPtr("9788522031443"),
	}
	groups := GroupByWork([]models.Book{homonym, classic1, classic2}, "Pequeno príncipe")
	if len(groups) != 2 {
		t.Fatalf("len(groups) = %d, want 2", len(groups))
	}
	if groups[0].Canonical.Authors[0] != "Antoine de Saint-Exupéry" {
		t.Fatalf("expected Saint-Exupéry first, got %v", groups[0].Canonical.Authors)
	}
}

