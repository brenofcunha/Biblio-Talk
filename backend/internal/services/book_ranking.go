package services

import (
	"sort"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
	"lume_api/internal/models"
)

var invalidAuthorTokens = map[string]bool{
	"":                      true,
	"autor nao informado":   true,
	"author not identified": true,
	"unknown":               true,
	"unknown author":        true,
	"desconhecido":          true,
	"autor desconhecido":    true,
	"anonimo":               true,
	"anonymous":             true,
	"sem autor":             true,
	"na":                    true,
	"n a":                   true,
}

var placeholderCoverPatterns = []string{
	"placeholder",
	"no_cover",
	"nocover",
	"no-cover",
	"nophoto",
	"no_photo",
	"no-photo",
	"no_image",
	"no-image",
	"default-cover",
	"default_cover",
	"blank.gif",
	"missing_cover",
	"image_not_available",
	"avatar-default",
}

var leadingWorkArticles = map[string]bool{
	"o": true, "a": true, "os": true, "as": true,
	"um": true, "uma": true, "uns": true, "umas": true,
	"el": true, "la": true, "los": true, "las": true,
	"le": true, "les": true, "the": true,
}

// WorkGroup represents a single canonical work and all of its deduplicated editions.
type WorkGroup struct {
	Signature       string
	NormTitle       string
	NormAuthor      string
	ExistingLocalID string
	Canonical       models.Book
	BestScore       int
	Candidates      []models.Book
}

// SanitizeDisplayText removes C0/C1 control characters (such as MARC-8 \u0098 SOS / \u009c ST),
// replacement characters, and collapses redundant whitespace for clean UI rendering.
func SanitizeDisplayText(s string) string {
	if s == "" {
		return ""
	}
	var b strings.Builder
	b.Grow(len(s))
	lastSpace := true
	for _, r := range s {
		if r == '\uFFFD' || unicode.IsControl(r) {
			if (r == '\n' || r == '\r' || r == '\t') && !lastSpace {
				b.WriteByte(' ')
				lastSpace = true
			}
			continue
		}
		if unicode.IsSpace(r) {
			if !lastSpace {
				b.WriteByte(' ')
				lastSpace = true
			}
			continue
		}
		b.WriteRune(r)
		lastSpace = false
	}
	return strings.TrimSpace(b.String())
}

// LooksEnglishProse heuristically detects English prose snippets (such as Open Library
// Penguin Classics first_sentence entries) so they don't overwrite or pollute PT-BR books.
func LooksEnglishProse(s string) bool {
	norm := " " + NormalizeText(s) + " "
	if len(norm) < 20 {
		return false
	}
	enHits := 0
	for _, tok := range []string{" the ", " and ", " was ", " were ", " with ", " from ", " that ", " this ", " which ", " into ", " evening ", " morning ", " young ", " neighborhood ", " coming ", " whom ", " about ", " their ", " there "} {
		if strings.Contains(norm, tok) {
			enHits++
		}
	}
	ptHits := 0
	for _, tok := range []string{" que ", " uma ", " para ", " com ", " por ", " nao ", " dos ", " das ", " pelo ", " pela ", " sobre ", " historia ", " livro ", " vida ", " mundo "} {
		if strings.Contains(norm, tok) {
			ptHits++
		}
	}
	return enHits >= 2 && enHits > ptHits
}

// InferWorkLanguage prevents multi-language Open Library work documents (whose language
// list includes every translation, e.g. ["eng", "por", "fre"]) from tagging clearly
// English/French/Spanish titles like "The Hobbit" or "Le petit prince" as Portuguese.
func InferWorkLanguage(title string, rawLangs []string, preferPT bool) string {
	cleanTitle := SanitizeDisplayText(title)
	lowerTitle := strings.ToLower(cleanTitle)

	if strings.HasPrefix(lowerTitle, "the ") {
		return "en"
	}
	if strings.HasPrefix(lowerTitle, "le ") || strings.HasPrefix(lowerTitle, "les ") {
		return "fr"
	}
	if strings.HasPrefix(lowerTitle, "el ") || strings.HasPrefix(lowerTitle, "los ") || strings.HasPrefix(lowerTitle, "las ") {
		return "es"
	}
	if strings.HasPrefix(lowerTitle, "der ") || strings.HasPrefix(lowerTitle, "die ") || strings.HasPrefix(lowerTitle, "das ") {
		return "de"
	}

	var first string
	for _, rl := range rawLangs {
		nl := NormalizeLanguage(rl)
		if nl == "pt" || nl == "pt-BR" {
			return nl
		}
		if first == "" && nl != "" {
			first = nl
		}
	}
	if first != "" {
		return first
	}
	if preferPT {
		return "pt"
	}
	return ""
}

// NormalizeText removes accents/diacritics, punctuation, lowercases, and collapses whitespace.
func NormalizeText(s string) string {
	decomposed := norm.NFD.String(SanitizeDisplayText(s))
	var b strings.Builder
	b.Grow(len(decomposed))
	lastSpace := true
	for _, r := range decomposed {
		if unicode.Is(unicode.Mn, r) {
			continue
		}
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(unicode.ToLower(r))
			lastSpace = false
		} else if !lastSpace {
			b.WriteByte(' ')
			lastSpace = true
		}
	}
	return strings.TrimSpace(b.String())
}

// NormalizeTitleForWork normalizes a book title for work-level grouping, stripping subtitles
// (after ':', ' - ', or '(' when base title is substantial) and leading articles.
func NormalizeTitleForWork(title string) string {
	base := SanitizeDisplayText(title)
	for _, sep := range []string{":", " - ", " – ", " — ", " ("} {
		if idx := strings.Index(base, sep); idx >= 4 {
			candidate := strings.TrimSpace(base[:idx])
			if len([]rune(candidate)) >= 4 {
				base = candidate
				break
			}
		}
	}
	normalized := NormalizeText(base)
	parts := strings.Fields(normalized)
	if len(parts) >= 2 && leadingWorkArticles[parts[0]] {
		parts = parts[1:]
	}
	return strings.Join(parts, " ")
}

// NormalizeLanguage converts language tags from external APIs into canonical short codes.
func NormalizeLanguage(raw string) string {
	cleaned := strings.ToLower(strings.TrimSpace(raw))
	cleaned = strings.ReplaceAll(cleaned, "_", "-")
	switch cleaned {
	case "":
		return ""
	case "pt-br":
		return "pt-BR"
	case "pt", "por", "pt-pt", "portuguese", "portugues":
		return "pt"
	case "es", "spa", "es-es", "es-419", "es-mx", "es-ar", "spanish", "espanol":
		return "es"
	case "en", "eng", "en-us", "en-gb", "english":
		return "en"
	case "fr", "fra", "fre", "fr-fr", "french":
		return "fr"
	case "de", "deu", "ger", "german":
		return "de"
	case "it", "ita", "italian":
		return "it"
	default:
		if len(cleaned) >= 2 && len(cleaned) <= 5 {
			if idx := strings.IndexByte(cleaned, '-'); idx == 2 {
				prefix := cleaned[:2]
				if prefix == "pt" {
					if strings.EqualFold(cleaned[3:], "br") {
						return "pt-BR"
					}
					return "pt"
				}
				return prefix
			}
			if len(cleaned) == 2 {
				return cleaned
			}
		}
		return cleaned
	}
}

func IsPortuguese(lang *string) bool {
	if lang == nil {
		return false
	}
	normLang := NormalizeLanguage(*lang)
	return normLang == "pt" || normLang == "pt-BR"
}

func CleanAuthors(authors []string) []string {
	out := make([]string, 0, len(authors))
	seen := map[string]bool{}
	for _, raw := range authors {
		trimmed := SanitizeDisplayText(raw)
		normAuthor := NormalizeText(trimmed)
		if invalidAuthorTokens[normAuthor] || seen[normAuthor] {
			continue
		}
		seen[normAuthor] = true
		out = append(out, trimmed)
	}
	return out
}

func HasValidAuthor(authors []string) bool {
	return len(CleanAuthors(authors)) > 0
}

func HasValidCoverURL(raw *string) bool {
	if raw == nil {
		return false
	}
	trimmed := strings.TrimSpace(*raw)
	if trimmed == "" {
		return false
	}
	lower := strings.ToLower(trimmed)
	if !strings.HasPrefix(lower, "https://") && !strings.HasPrefix(lower, "http://") && !strings.HasPrefix(lower, "/uploads/") {
		return false
	}
	if strings.HasPrefix(lower, "http://localhost") || strings.HasPrefix(lower, "http://127.0.0.1") {
		return false
	}
	for _, pattern := range placeholderCoverPatterns {
		if strings.Contains(lower, pattern) {
			return false
		}
	}
	return true
}

// ScoreBookCandidate scores a book candidate according to the Lume ranking rubric:
// +3 valid author, +3 valid cover_url, +2 pt/pt-BR language, +1 isbn or description.
func ScoreBookCandidate(b models.Book) int {
	score := 0
	if HasValidAuthor(b.Authors) {
		score += 3
	}
	if HasValidCoverURL(b.CoverURL) {
		score += 3
	}
	if IsPortuguese(b.Language) {
		score += 2
	}
	hasISBN := (b.ISBN != nil && strings.TrimSpace(*b.ISBN) != "") ||
		(b.ISBN13 != nil && strings.TrimSpace(*b.ISBN13) != "")
	hasDescription := b.Description != nil && strings.TrimSpace(*b.Description) != ""
	if hasISBN || hasDescription {
		score += 1
	}
	return score
}

// ScoreEdition scores an individual book edition using the same metadata quality rubric.
func ScoreEdition(e models.BookEdition) int {
	score := 0
	if HasValidAuthor([]string{e.Author}) {
		score += 3
	}
	if HasValidCoverURL(e.CoverURL) {
		score += 3
	}
	if IsPortuguese(e.Language) {
		score += 2
	}
	hasISBN := (e.ISBN != nil && strings.TrimSpace(*e.ISBN) != "") ||
		(e.ISBN13 != nil && strings.TrimSpace(*e.ISBN13) != "")
	if hasISBN {
		score += 1
	}
	return score
}

func primaryNormalizedAuthor(authors []string) string {
	clean := CleanAuthors(authors)
	if len(clean) == 0 {
		return ""
	}
	return NormalizeText(clean[0])
}

func authorsMatchForWork(a, b string) bool {
	if a == "" || b == "" {
		return false
	}
	if a == b || strings.Contains(a, b) || strings.Contains(b, a) {
		return true
	}
	pa := strings.Fields(a)
	pb := strings.Fields(b)
	if len(pa) == 0 || len(pb) == 0 {
		return false
	}
	lastA := pa[len(pa)-1]
	lastB := pb[len(pb)-1]
	return len(lastA) >= 4 && lastA == lastB
}

// WorkSignature builds a canonical normalized key for work-level deduplication.
func WorkSignature(title string, authors []string) string {
	return NormalizeTitleForWork(title) + "|" + primaryNormalizedAuthor(authors)
}

func isBetterCandidate(a, b models.Book) bool {
	sa := ScoreBookCandidate(a)
	sb := ScoreBookCandidate(b)
	if sa != sb {
		return sa > sb
	}
	pta := IsPortuguese(a.Language)
	ptb := IsPortuguese(b.Language)
	if pta != ptb {
		return pta
	}
	ca := HasValidCoverURL(a.CoverURL)
	cb := HasValidCoverURL(b.CoverURL)
	if ca != cb {
		return ca
	}
	aa := HasValidAuthor(a.Authors)
	ab := HasValidAuthor(b.Authors)
	if aa != ab {
		return aa
	}
	da := 0
	if a.Description != nil {
		da = len(strings.TrimSpace(*a.Description))
	}
	db := 0
	if b.Description != nil {
		db = len(strings.TrimSpace(*b.Description))
	}
	if da != db {
		return da > db
	}
	return len(a.Title) < len(b.Title)
}

func editionDedupKey(b models.Book) string {
	if b.ExternalAPIID != nil && strings.TrimSpace(*b.ExternalAPIID) != "" {
		return "ext:" + strings.TrimSpace(*b.ExternalAPIID)
	}
	if b.ISBN13 != nil && strings.TrimSpace(*b.ISBN13) != "" {
		return "isbn13:" + strings.TrimSpace(*b.ISBN13)
	}
	if b.ISBN != nil && strings.TrimSpace(*b.ISBN) != "" {
		return "isbn:" + strings.TrimSpace(*b.ISBN)
	}
	pub := ""
	if b.Publisher != nil {
		pub = NormalizeText(*b.Publisher)
	}
	lang := ""
	if b.Language != nil {
		lang = NormalizeLanguage(*b.Language)
	}
	return "meta:" + NormalizeText(b.Title) + "|" + pub + "|" + lang
}

// GroupByWork deduplicates book candidates into consolidated works, electing the
// highest-scoring edition as canonical and attaching alternate editions to the group.
func GroupByWork(candidates []models.Book, query string) []WorkGroup {
	groups := make([]*WorkGroup, 0, len(candidates))
	authorless := make([]models.Book, 0)

	addToGroup := func(g *WorkGroup, b models.Book) {
		g.Candidates = append(g.Candidates, b)
		score := ScoreBookCandidate(b)
		if b.ID != "" && g.ExistingLocalID == "" {
			g.ExistingLocalID = b.ID
		} else if b.ID != "" && g.ExistingLocalID != "" {
			// Prefer local record that already has uploaded cover or higher score
			for _, prev := range g.Candidates {
				if prev.ID == g.ExistingLocalID {
					prevUploaded := prev.CoverSource != nil && *prev.CoverSource == "upload"
					curUploaded := b.CoverSource != nil && *b.CoverSource == "upload"
					if curUploaded && !prevUploaded {
						g.ExistingLocalID = b.ID
					} else if !prevUploaded && score > ScoreBookCandidate(prev) {
						g.ExistingLocalID = b.ID
					}
					break
				}
			}
		}
		if len(g.Candidates) == 1 || isBetterCandidate(b, g.Canonical) {
			g.Canonical = b
			g.BestScore = score
		}
	}

	for _, raw := range candidates {
		cleanTitle := SanitizeDisplayText(raw.Title)
		if cleanTitle == "" {
			continue
		}
		b := raw
		b.Title = cleanTitle
		b.Authors = CleanAuthors(b.Authors)
		if b.Publisher != nil {
			pub := SanitizeDisplayText(*b.Publisher)
			if pub != "" {
				b.Publisher = &pub
			} else {
				b.Publisher = nil
			}
		}
		if b.Description != nil {
			desc := SanitizeDisplayText(*b.Description)
			if desc != "" {
				b.Description = &desc
			} else {
				b.Description = nil
			}
		}
		if b.Language != nil {
			nl := InferWorkLanguage(b.Title, []string{*b.Language}, false)
			if nl != "" {
				b.Language = &nl
			} else {
				b.Language = nil
			}
		}
		normTitle := NormalizeTitleForWork(b.Title)
		if normTitle == "" {
			normTitle = NormalizeText(b.Title)
		}
		normAuthor := primaryNormalizedAuthor(b.Authors)
		if normAuthor == "" {
			authorless = append(authorless, b)
			continue
		}

		var matched *WorkGroup
		for _, g := range groups {
			if g.NormTitle == normTitle && authorsMatchForWork(g.NormAuthor, normAuthor) {
				matched = g
				break
			}
		}
		if matched == nil {
			g := &WorkGroup{
				Signature:  normTitle + "|" + normAuthor,
				NormTitle:  normTitle,
				NormAuthor: normAuthor,
			}
			groups = append(groups, g)
			matched = g
		}
		addToGroup(matched, b)
	}

	// Merge authorless candidates (e.g., incomplete local records) into matching work by title
	for _, b := range authorless {
		normTitle := NormalizeTitleForWork(b.Title)
		if normTitle == "" {
			normTitle = NormalizeText(b.Title)
		}
		var bestMatch *WorkGroup
		for _, g := range groups {
			if g.NormTitle == normTitle {
				if bestMatch == nil || g.BestScore > bestMatch.BestScore {
					bestMatch = g
				}
			}
		}
		if bestMatch != nil {
			addToGroup(bestMatch, b)
			continue
		}
		g := &WorkGroup{
			Signature: normTitle + "|",
			NormTitle: normTitle,
		}
		addToGroup(g, b)
		groups = append(groups, g)
	}

	// Finalize each group: sort candidates by quality, deduplicate editions, and fill missing metadata
	out := make([]WorkGroup, 0, len(groups))
	for _, g := range groups {
		sort.SliceStable(g.Candidates, func(i, j int) bool {
			return isBetterCandidate(g.Candidates[i], g.Candidates[j])
		})
		deduped := make([]models.Book, 0, len(g.Candidates))
		seen := map[string]bool{}
		for _, cand := range g.Candidates {
			k := editionDedupKey(cand)
			if seen[k] {
				continue
			}
			seen[k] = true
			deduped = append(deduped, cand)
		}
		g.Candidates = deduped
		canonical := g.Candidates[0]

		// Preserve user-uploaded cover and enrich missing non-breaking fields from siblings.
		// Prefer Portuguese descriptions over English prose (e.g., avoid Penguin Classics EN blurb on PT-BR classics).
		canonicalDescIsEN := canonical.Description != nil && LooksEnglishProse(*canonical.Description)
		for _, cand := range g.Candidates {
			if cand.CoverSource != nil && *cand.CoverSource == "upload" && HasValidCoverURL(cand.CoverURL) {
				canonical.CoverURL = cand.CoverURL
				canonical.CoverStoragePath = cand.CoverStoragePath
				canonical.CoverSource = cand.CoverSource
			}
			if cand.Description != nil && strings.TrimSpace(*cand.Description) != "" {
				candIsEN := LooksEnglishProse(*cand.Description)
				if canonical.Description == nil || strings.TrimSpace(*canonical.Description) == "" {
					if !IsPortuguese(canonical.Language) || !candIsEN {
						canonical.Description = cand.Description
						canonicalDescIsEN = candIsEN
					}
				} else if canonicalDescIsEN && !candIsEN {
					canonical.Description = cand.Description
					canonicalDescIsEN = false
				}
			}
			if canonical.PageCount == nil && cand.PageCount != nil && *cand.PageCount > 0 {
				canonical.PageCount = cand.PageCount
			}
			if len(canonical.Genres) == 0 && len(cand.Genres) > 0 {
				canonical.Genres = cand.Genres
			}
		}
		if g.ExistingLocalID != "" {
			canonical.ID = g.ExistingLocalID
		}
		canonical.EditionsCount = len(g.Candidates)
		g.Canonical = canonical
		g.BestScore = ScoreBookCandidate(canonical)
		out = append(out, *g)
	}

	normQuery := NormalizeTitleForWork(query)
	if normQuery == "" {
		normQuery = NormalizeText(query)
	}
	relevance := func(g WorkGroup) int {
		if normQuery == "" {
			return 0
		}
		t := g.NormTitle
		if t == normQuery {
			return 0
		}
		if strings.HasPrefix(t, normQuery) {
			return 1
		}
		if strings.Contains(t, normQuery) {
			return 2
		}
		if strings.Contains(g.NormAuthor, normQuery) {
			return 3
		}
		return 4
	}
	effectiveRank := func(g WorkGroup) int {
		edBoost := g.Canonical.EditionsCount - 1
		if edBoost < 0 {
			edBoost = 0
		}
		if edBoost > 3 {
			edBoost = 3
		}
		return g.BestScore + edBoost
	}

	sort.SliceStable(out, func(i, j int) bool {
		ri := relevance(out[i])
		rj := relevance(out[j])
		if ri != rj {
			return ri < rj
		}
		ei := effectiveRank(out[i])
		ej := effectiveRank(out[j])
		if ei != ej {
			return ei > ej
		}
		if out[i].BestScore != out[j].BestScore {
			return out[i].BestScore > out[j].BestScore
		}
		return isBetterCandidate(out[i].Canonical, out[j].Canonical)
	})
	return out
}

func sourceForBook(b models.Book) string {
	if b.CoverSource != nil {
		switch *b.CoverSource {
		case "google_books":
			return "google_books"
		case "openlibrary", "open_library":
			return "open_library"
		}
	}
	if b.ExternalAPIID != nil {
		ext := strings.TrimSpace(*b.ExternalAPIID)
		if strings.HasPrefix(ext, "/works/") || strings.HasPrefix(ext, "ol:") {
			return "open_library"
		}
		if ext != "" {
			return "google_books"
		}
	}
	return "local"
}

func bookToEdition(bookID string, b models.Book, isDefault bool) models.BookEdition {
	cleanAuthors := CleanAuthors(b.Authors)
	author := strings.Join(cleanAuthors, ", ")
	var lang *string
	if b.Language != nil {
		nl := InferWorkLanguage(b.Title, []string{*b.Language}, false)
		if nl != "" {
			lang = &nl
		}
	}
	return models.BookEdition{
		BookID:           bookID,
		ExternalAPIID:    b.ExternalAPIID,
		Title:            SanitizeDisplayText(b.Title),
		Author:           author,
		ISBN:             b.ISBN,
		ISBN13:           b.ISBN13,
		Publisher:        b.Publisher,
		PublishYear:      b.PublishYear,
		PageCount:        b.PageCount,
		Language:         lang,
		CoverURL:         b.CoverURL,
		CoverStoragePath: b.CoverStoragePath,
		Source:           sourceForBook(b),
		IsDefault:        isDefault,
	}
}
