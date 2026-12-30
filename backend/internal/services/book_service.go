package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"lume_api/internal/models"
	"lume_api/internal/repositories"
)

var (
	ErrInvalidCoverImage = errors.New("arquivo de capa inválido: envie uma imagem PNG, JPEG ou WebP de até 2 MB")
	ErrStorageNotReady   = errors.New("serviço de armazenamento de imagens não configurado")
)

type BackfillReport struct {
	Scanned         int
	HealedAuthors   int
	HealedCovers    int
	EditionsCreated int
}

type cachedExternalSearch struct {
	books     []models.Book
	expiresAt time.Time
}

type BookService struct {
	books              *repositories.BookRepository
	storage            *SupabaseStorageService
	http               *http.Client
	openURL            string
	gbURL              string
	gbKey              string
	cacheMu            sync.RWMutex
	extCache           map[string]cachedExternalSearch
	gbRateLimitedUntil time.Time
	healSem            chan struct{}
}

func NewBookService(books *repositories.BookRepository, openURL, gbURL, gbKey string) *BookService {
	return &BookService{
		books:    books,
		http:     &http.Client{Timeout: 3500 * time.Millisecond},
		openURL:  openURL,
		gbURL:    gbURL,
		gbKey:    gbKey,
		extCache: make(map[string]cachedExternalSearch),
		healSem:  make(chan struct{}, 2),
	}
}

func (s *BookService) WithStorage(storage *SupabaseStorageService) *BookService {
	s.storage = storage
	return s
}

func (s *BookService) isGoogleBooksRateLimited() bool {
	s.cacheMu.RLock()
	until := s.gbRateLimitedUntil
	s.cacheMu.RUnlock()
	return !until.IsZero() && time.Now().Before(until)
}

func (s *BookService) markGoogleBooksRateLimited(d time.Duration) {
	s.cacheMu.Lock()
	s.gbRateLimitedUntil = time.Now().Add(d)
	s.cacheMu.Unlock()
}

func (s *BookService) getCachedExternal(key string) ([]models.Book, bool) {
	s.cacheMu.RLock()
	entry, ok := s.extCache[key]
	s.cacheMu.RUnlock()
	if !ok || time.Now().After(entry.expiresAt) {
		return nil, false
	}
	cp := make([]models.Book, len(entry.books))
	copy(cp, entry.books)
	return cp, true
}

func (s *BookService) setCachedExternal(key string, books []models.Book) {
	cp := make([]models.Book, len(books))
	copy(cp, books)
	s.cacheMu.Lock()
	if s.extCache == nil {
		s.extCache = make(map[string]cachedExternalSearch)
	}
	if len(s.extCache) >= 256 {
		now := time.Now()
		for k, v := range s.extCache {
			if now.After(v.expiresAt) {
				delete(s.extCache, k)
			}
		}
		if len(s.extCache) >= 256 {
			s.extCache = make(map[string]cachedExternalSearch)
		}
	}
	s.extCache[key] = cachedExternalSearch{books: cp, expiresAt: time.Now().Add(5 * time.Minute)}
	s.cacheMu.Unlock()
}

func (s *BookService) healBookCoverAsync(book *models.Book) {
	if book == nil || s.storage == nil || !s.needsCoverHeal(book) {
		return
	}
	if s.healSem == nil {
		return
	}
	select {
	case s.healSem <- struct{}{}:
		cp := *book
		go func() {
			defer func() { <-s.healSem }()
			bgCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
			defer cancel()
			_ = s.ensureReliableCover(bgCtx, &cp)
		}()
	default:
		// Background cover mirroring saturated; skip without blocking search response
	}
}

// Search implements the Work -> Editions model: combines local and PT-prioritized external results,
// ranks by metadata quality, deduplicates into 1 card per work, heals missing author/cover, and
// stores alternate editions in book_editions.
func (s *BookService) Search(ctx context.Context, query string, limit int) ([]models.Book, error) {
	if limit <= 0 {
		limit = 10
	}
	local, err := s.books.SearchLocal(ctx, query, limit*3)
	if err != nil {
		return nil, err
	}

	localGroups := GroupByWork(local, query)
	needExternal := len(localGroups) < limit
	if !needExternal && len(localGroups) > 0 {
		// Even when local matches exist, consult external APIs if top local work is incomplete
		// (missing valid author, valid cover, or Portuguese metadata).
		if localGroups[0].BestScore < 8 {
			needExternal = true
		}
	}

	combined := make([]models.Book, 0, len(local)+limit*2)
	combined = append(combined, local...)

	if needExternal {
		extCtx, cancel := context.WithTimeout(ctx, 2500*time.Millisecond)
		external, extErr := s.searchExternalRanked(extCtx, query, limit)
		cancel()
		if extErr == nil {
			combined = append(combined, external...)
		} else if len(local) == 0 {
			return nil, extErr
		}
	}

	groups := GroupByWork(combined, query)
	if len(groups) > limit {
		groups = groups[:limit]
	}

	persisted := make([]models.Book, 0, len(groups))
	for _, g := range groups {
		saved, err := s.persistWorkGroup(ctx, g)
		if err != nil {
			continue
		}
		persisted = append(persisted, *saved)
	}
	return persisted, nil
}

func (s *BookService) persistWorkGroup(ctx context.Context, g WorkGroup) (*models.Book, error) {
	canonical := g.Canonical
	canonical.Title = SanitizeDisplayText(canonical.Title)
	canonical.Authors = CleanAuthors(canonical.Authors)
	if !HasValidCoverURL(canonical.CoverURL) {
		canonical.CoverURL = nil
		canonical.CoverStoragePath = nil
	} else {
		normURL := NormalizeCoverURL(*canonical.CoverURL)
		canonical.CoverURL = &normURL
	}

	var saved *models.Book
	var err error
	if g.ExistingLocalID != "" {
		saved, err = s.books.UpdateBookMetadata(ctx, g.ExistingLocalID, canonical)
	} else {
		saved, err = s.books.UpsertByExternalID(ctx, canonical)
	}
	if err != nil {
		return nil, err
	}

	// Mirror covers asynchronously so Search() stays fast (< 1.5s) instead of blocking on Storage uploads.
	if s.needsCoverHeal(saved) {
		s.healBookCoverAsync(saved)
	}

	// Persist canonical edition as default and up to 7 alternate editions for "Outras edições"
	maxEditions := 8
	editionsStored := 0
	defaultEd := bookToEdition(saved.ID, *saved, true)
	if _, err := s.books.UpsertEdition(ctx, defaultEd); err == nil {
		editionsStored++
	}
	for _, cand := range g.Candidates {
		if editionsStored >= maxEditions {
			break
		}
		if cand.ID != "" && cand.ID == saved.ID && cand.ExternalAPIID == saved.ExternalAPIID {
			continue
		}
		ed := bookToEdition(saved.ID, cand, false)
		if ed.CoverURL != nil && HasValidCoverURL(ed.CoverURL) {
			normURL := NormalizeCoverURL(*ed.CoverURL)
			ed.CoverURL = &normURL
		} else {
			ed.CoverURL = nil
		}
		if _, err := s.books.UpsertEdition(ctx, ed); err == nil {
			editionsStored++
		}
	}

	if editions, err := s.books.ListEditionsByBookID(ctx, saved.ID); err == nil {
		saved.EditionsCount = len(editions)
	} else if editionsStored > 0 {
		saved.EditionsCount = editionsStored
	}
	return saved, nil
}

// EnsureBookEnriched heals missing author or missing/unmirrored cover for a persisted book
// using the best external PT-prioritized edition, without overwriting user-uploaded covers.
func (s *BookService) EnsureBookEnriched(ctx context.Context, bookID string) (*models.Book, error) {
	if s.books == nil {
		return nil, nil
	}
	book, err := s.books.GetByID(ctx, bookID)
	if err != nil {
		return nil, err
	}
	return s.enrichPersistedBook(ctx, book, false)
}

func (s *BookService) enrichPersistedBook(ctx context.Context, book *models.Book, dryRun bool) (*models.Book, error) {
	if book == nil {
		return nil, nil
	}
	missingAuthor := !HasValidAuthor(book.Authors)
	missingCover := !HasValidCoverURL(book.CoverURL)
	needsMirror := s.needsCoverHeal(book)

	if dryRun {
		return book, nil
	}

	if missingAuthor || missingCover {
		query := strings.TrimSpace(book.Title)
		cleanAuthors := CleanAuthors(book.Authors)
		if len(cleanAuthors) > 0 {
			query = query + " " + cleanAuthors[0]
		}
		if query != "" {
			external, extErr := s.searchExternalRanked(ctx, query, 6)
			if extErr == nil && len(external) > 0 {
				if best := pickBestMatchForBook(*book, external); best != nil {
					merged := *book
					if missingAuthor && HasValidAuthor(best.Authors) {
						merged.Authors = CleanAuthors(best.Authors)
					}
					if missingCover && HasValidCoverURL(best.CoverURL) && (book.CoverSource == nil || *book.CoverSource != "upload") {
						normURL := NormalizeCoverURL(*best.CoverURL)
						merged.CoverURL = &normURL
						merged.CoverSource = best.CoverSource
						merged.CoverStoragePath = nil
					}
					if merged.Language == nil && best.Language != nil {
						merged.Language = best.Language
					}
					if (merged.Description == nil || strings.TrimSpace(*merged.Description) == "") && best.Description != nil {
						merged.Description = best.Description
					}
					if merged.ISBN == nil && best.ISBN != nil {
						merged.ISBN = best.ISBN
					}
					if merged.ISBN13 == nil && best.ISBN13 != nil {
						merged.ISBN13 = best.ISBN13
					}
					if merged.Publisher == nil && best.Publisher != nil {
						merged.Publisher = best.Publisher
					}
					if merged.PublishYear == nil && best.PublishYear != nil {
						merged.PublishYear = best.PublishYear
					}
					if merged.PageCount == nil && best.PageCount != nil {
						merged.PageCount = best.PageCount
					}
					if updated, err := s.books.UpdateBookMetadata(ctx, book.ID, merged); err == nil {
						book = updated
					}
					_, _ = s.books.UpsertEdition(ctx, bookToEdition(book.ID, *best, true))
				}
			}
		}
	}

	if needsMirror || s.needsCoverHeal(book) {
		book = s.ensureReliableCover(ctx, book)
	}

	// Ensure at least one default edition row exists
	if editions, err := s.books.ListEditionsByBookID(ctx, book.ID); err == nil {
		if len(editions) == 0 {
			_, _ = s.books.UpsertEdition(ctx, bookToEdition(book.ID, *book, true))
			book.EditionsCount = 1
		} else {
			book.EditionsCount = len(editions)
		}
	}
	return book, nil
}

func pickBestMatchForBook(target models.Book, candidates []models.Book) *models.Book {
	targetTitle := NormalizeTitleForWork(target.Title)
	targetAuthor := primaryNormalizedAuthor(target.Authors)
	targetScore := ScoreBookCandidate(target)

	var best *models.Book
	for i := range candidates {
		c := candidates[i]
		if NormalizeTitleForWork(c.Title) != targetTitle {
			continue
		}
		if targetAuthor != "" {
			candAuthor := primaryNormalizedAuthor(c.Authors)
			if candAuthor != "" && !authorsMatchForWork(targetAuthor, candAuthor) {
				continue
			}
		}
		if ScoreBookCandidate(c) <= targetScore && HasValidAuthor(target.Authors) && HasValidCoverURL(target.CoverURL) {
			continue
		}
		if best == nil || isBetterCandidate(c, *best) {
			cp := c
			best = &cp
		}
	}
	return best
}

// ListEditions returns all editions for a work, lazily fetching and caching external editions
// when the work currently has 1 or fewer stored editions.
func (s *BookService) ListEditions(ctx context.Context, bookID string) ([]models.BookEdition, error) {
	book, err := s.books.GetByID(ctx, bookID)
	if err != nil {
		return nil, err
	}
	editions, err := s.books.ListEditionsByBookID(ctx, bookID)
	if err != nil {
		return nil, err
	}
	if len(editions) == 0 {
		if ed, err := s.books.UpsertEdition(ctx, bookToEdition(book.ID, *book, true)); err == nil {
			editions = append(editions, *ed)
		}
	}
	if len(editions) <= 1 && strings.TrimSpace(book.Title) != "" {
		query := strings.TrimSpace(book.Title)
		if clean := CleanAuthors(book.Authors); len(clean) > 0 {
			query += " " + clean[0]
		}
		fetchCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
		defer cancel()
		external, extErr := s.searchExternalRanked(fetchCtx, query, 8)
		if extErr == nil && len(external) > 0 {
			targetTitle := NormalizeTitleForWork(book.Title)
			targetAuthor := primaryNormalizedAuthor(book.Authors)
			for _, cand := range external {
				if NormalizeTitleForWork(cand.Title) != targetTitle {
					continue
				}
				if targetAuthor != "" {
					candAuthor := primaryNormalizedAuthor(cand.Authors)
					if candAuthor != "" && !authorsMatchForWork(targetAuthor, candAuthor) {
						continue
					}
				}
				ed := bookToEdition(book.ID, cand, false)
				if ed.CoverURL != nil && HasValidCoverURL(ed.CoverURL) {
					normURL := NormalizeCoverURL(*ed.CoverURL)
					ed.CoverURL = &normURL
				} else {
					ed.CoverURL = nil
				}
				_, _ = s.books.UpsertEdition(ctx, ed)
			}
			if refreshed, err := s.books.ListEditionsByBookID(ctx, bookID); err == nil {
				editions = refreshed
			}
		}
	}

	sort.SliceStable(editions, func(i, j int) bool {
		if editions[i].IsDefault != editions[j].IsDefault {
			return editions[i].IsDefault
		}
		si := ScoreEdition(editions[i])
		sj := ScoreEdition(editions[j])
		if si != sj {
			return si > sj
		}
		return IsPortuguese(editions[i].Language) && !IsPortuguese(editions[j].Language)
	})
	return editions, nil
}

func (s *BookService) UploadCover(ctx context.Context, bookID, contentType string, data []byte) (*models.Book, error) {
	if len(data) < minValidImageBytes || len(data) > maxCoverUploadBytes {
		return nil, ErrInvalidCoverImage
	}
	ct := strings.TrimSpace(contentType)
	if idx := strings.Index(ct, ";"); idx > 0 {
		ct = strings.TrimSpace(ct[:idx])
	}
	if !strings.HasPrefix(ct, "image/") {
		ct = http.DetectContentType(data)
	}
	if _, ok := extensionForImageContentType(ct); !ok {
		return nil, ErrInvalidCoverImage
	}
	if _, err := s.books.GetByID(ctx, bookID); err != nil {
		return nil, err
	}
	storage := s.storage
	if storage == nil {
		storage = NewSupabaseStorageService("", "", "", "")
	}
	publicURL, objectPath, err := storage.UploadBookCover(ctx, bookID, ct, data)
	if err != nil {
		return nil, err
	}
	return s.books.UpdateCover(ctx, bookID, publicURL, &objectPath, "upload")
}

func (s *BookService) needsCoverHeal(b *models.Book) bool {
	if b == nil {
		return false
	}
	if b.CoverSource != nil && *b.CoverSource == "upload" {
		return false
	}
	if !HasValidCoverURL(b.CoverURL) {
		return true
	}
	// If Supabase Storage is configured in production, ensure every cover is mirrored into Supabase Storage
	if s.storage != nil && s.storage.IsConfigured() {
		if b.CoverStoragePath == nil || strings.TrimSpace(*b.CoverStoragePath) == "" {
			return true
		}
		if !strings.Contains(*b.CoverURL, "/storage/v1/object/public/") {
			return true
		}
	} else if s.storage != nil && (b.CoverStoragePath == nil || strings.TrimSpace(*b.CoverStoragePath) == "") {
		// Locally also mirror external covers so broken third-party hotlinks never happen
		return true
	}
	return false
}

// ensureReliableCover guarantees a valid, mirrored cover via cascade:
// existing URL -> Open Library ISBN -> Google Books (ISBN / title+author, PT-first), persisted in Storage.
func (s *BookService) ensureReliableCover(ctx context.Context, saved *models.Book) *models.Book {
	if saved == nil || !s.needsCoverHeal(saved) {
		return saved
	}
	storage := s.storage
	if storage == nil {
		return saved
	}

	type candidate struct {
		url    string
		source string
	}
	candidates := []candidate{}
	if HasValidCoverURL(saved.CoverURL) {
		src := "openlibrary"
		if saved.CoverSource != nil && *saved.CoverSource != "" {
			src = *saved.CoverSource
		}
		candidates = append(candidates, candidate{url: *saved.CoverURL, source: src})
	}
	if saved.ISBN13 != nil && strings.TrimSpace(*saved.ISBN13) != "" {
		candidates = append(candidates, candidate{
			url:    fmt.Sprintf("https://covers.openlibrary.org/b/isbn/%s-L.jpg?default=false", *saved.ISBN13),
			source: "openlibrary",
		})
	} else if saved.ISBN != nil && strings.TrimSpace(*saved.ISBN) != "" {
		candidates = append(candidates, candidate{
			url:    fmt.Sprintf("https://covers.openlibrary.org/b/isbn/%s-L.jpg?default=false", strings.TrimSpace(*saved.ISBN)),
			source: "openlibrary",
		})
	}

	seen := map[string]bool{}
	tryMirror := func(rawURL, source string) *models.Book {
		norm := NormalizeCoverURL(rawURL)
		if norm == "" || seen[norm] {
			return nil
		}
		seen[norm] = true
		publicURL, storagePath, err := storage.MirrorRemoteImage(ctx, storage.CoversBucket(), saved.ID, norm)
		if err != nil {
			return nil
		}
		updated, err := s.books.UpdateCover(ctx, saved.ID, publicURL, &storagePath, source)
		if err != nil {
			return nil
		}
		return updated
	}

	for _, c := range candidates {
		if updated := tryMirror(c.url, c.source); updated != nil {
			return updated
		}
	}

	// Fallback: Google Books lookup by ISBN or Title+Author (PT-first)
	if gbCover := s.lookupGoogleBooksCover(ctx, saved); gbCover != "" {
		if updated := tryMirror(gbCover, "google_books"); updated != nil {
			return updated
		}
		if !HasValidCoverURL(saved.CoverURL) {
			if updated, err := s.books.UpdateCover(ctx, saved.ID, gbCover, nil, "google_books"); err == nil {
				return updated
			}
		}
	}

	return saved
}

// BackfillMissingCovers heals existing database books whose covers/authors/editions are missing or unmirrored.
func (s *BookService) BackfillMissingCovers(ctx context.Context, batchLimit int) int {
	report := s.BackfillBooksMetadata(ctx, batchLimit, false)
	return report.HealedCovers + report.HealedAuthors
}

// BackfillBooksMetadata safely backfills missing authors, covers, and default editions for existing books.
func (s *BookService) BackfillBooksMetadata(ctx context.Context, batchLimit int, dryRun bool) BackfillReport {
	var report BackfillReport
	if s.books == nil {
		return report
	}
	if batchLimit <= 0 {
		batchLimit = 40
	}
	books, err := s.books.ListBooksNeedingMetadataHeal(ctx, batchLimit)
	if err != nil {
		return report
	}
	report.Scanned = len(books)
	if dryRun {
		return report
	}
	for i := range books {
		if ctx.Err() != nil {
			break
		}
		before := books[i]
		hadAuthor := HasValidAuthor(before.Authors)
		beforeCover := ""
		if before.CoverURL != nil {
			beforeCover = *before.CoverURL
		}
		beforeStorage := ""
		if before.CoverStoragePath != nil {
			beforeStorage = *before.CoverStoragePath
		}
		beforeEditions, _ := s.books.ListEditionsByBookID(ctx, before.ID)

		after, err := s.enrichPersistedBook(ctx, &before, false)
		if err != nil || after == nil {
			continue
		}
		if !hadAuthor && HasValidAuthor(after.Authors) {
			report.HealedAuthors++
		}
		afterCover := ""
		if after.CoverURL != nil {
			afterCover = *after.CoverURL
		}
		afterStorage := ""
		if after.CoverStoragePath != nil {
			afterStorage = *after.CoverStoragePath
		}
		if (afterCover != "" && afterCover != beforeCover) || (afterStorage != "" && afterStorage != beforeStorage) {
			report.HealedCovers++
		}
		if len(beforeEditions) == 0 && after.EditionsCount > 0 {
			report.EditionsCreated += after.EditionsCount
		}
	}
	return report
}

func (s *BookService) enrichMissingCover(ctx context.Context, b *models.Book) {
	if HasValidCoverURL(b.CoverURL) {
		normalized := NormalizeCoverURL(*b.CoverURL)
		b.CoverURL = &normalized
		return
	}
	gbCover := s.lookupGoogleBooksCover(ctx, b)
	if gbCover != "" {
		src := "google_books"
		b.CoverURL = &gbCover
		b.CoverSource = &src
	}
}

func (s *BookService) lookupGoogleBooksCover(ctx context.Context, b *models.Book) string {
	var q string
	if b.ISBN13 != nil && *b.ISBN13 != "" {
		q = "isbn:" + *b.ISBN13
	} else if b.ISBN != nil && *b.ISBN != "" {
		q = "isbn:" + *b.ISBN
	} else if strings.TrimSpace(b.Title) != "" {
		q = "intitle:" + strings.TrimSpace(b.Title)
		if clean := CleanAuthors(b.Authors); len(clean) > 0 {
			q += "+inauthor:" + clean[0]
		}
	} else {
		return ""
	}

	if cover := s.queryGoogleBooksSingleCover(ctx, q, "pt"); cover != "" {
		return cover
	}
	return s.queryGoogleBooksSingleCover(ctx, q, "")
}

func (s *BookService) queryGoogleBooksSingleCover(ctx context.Context, q, langRestrict string) string {
	u := fmt.Sprintf("%s/volumes?q=%s&maxResults=1", strings.TrimRight(s.gbURL, "/"), url.QueryEscape(q))
	if langRestrict != "" {
		u += "&langRestrict=" + url.QueryEscape(langRestrict)
	}
	if s.gbKey != "" {
		u += "&key=" + url.QueryEscape(s.gbKey)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return ""
	}
	resp, err := s.http.Do(req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return ""
	}
	var payload struct {
		Items []struct {
			VolumeInfo struct {
				ImageLinks struct {
					Thumbnail      string `json:"thumbnail"`
					SmallThumbnail string `json:"smallThumbnail"`
				} `json:"imageLinks"`
			} `json:"volumeInfo"`
		} `json:"items"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil || len(payload.Items) == 0 {
		return ""
	}
	raw := payload.Items[0].VolumeInfo.ImageLinks.Thumbnail
	if raw == "" {
		raw = payload.Items[0].VolumeInfo.ImageLinks.SmallThumbnail
	}
	norm := NormalizeCoverURL(raw)
	if !HasValidCoverURL(&norm) {
		return ""
	}
	return norm
}

func extractISBN13(candidates []string) *string {
	for _, raw := range candidates {
		cleaned := strings.NewReplacer("-", "", " ", "").Replace(strings.TrimSpace(raw))
		if len(cleaned) == 13 {
			allDigits := true
			for _, r := range cleaned {
				if r < '0' || r > '9' {
					allDigits = false
					break
				}
			}
			if allDigits {
				return &cleaned
			}
		}
	}
	return nil
}

// searchExternalRanked queries Google Books (langRestrict=pt) and Open Library (language:por)
// in parallel, falling back to an unrestricted search only when no strong PT result is found.
func (s *BookService) searchExternalRanked(ctx context.Context, query string, limit int) ([]models.Book, error) {
	fetchLimit := limit
	if fetchLimit < 8 {
		fetchLimit = 8
	}
	if fetchLimit > 20 {
		fetchLimit = 20
	}

	cacheKey := NormalizeText(query) + "|" + strconv.Itoa(fetchLimit)
	if cached, ok := s.getCachedExternal(cacheKey); ok {
		return cached, nil
	}

	var (
		gbPT, olPT       []models.Book
		gbPTErr, olPTErr error
		wg               sync.WaitGroup
	)
	wg.Add(2)
	go func() {
		defer wg.Done()
		gbPT, gbPTErr = s.searchGoogleBooks(ctx, query, fetchLimit, "pt")
	}()
	go func() {
		defer wg.Done()
		olPT, olPTErr = s.searchOpenLibrary(ctx, query, fetchLimit, true)
	}()
	wg.Wait()

	out := make([]models.Book, 0, len(gbPT)+len(olPT))
	out = append(out, gbPT...)
	out = append(out, olPT...)

	hasStrongPT := false
	for _, b := range out {
		if IsPortuguese(b.Language) && ScoreBookCandidate(b) >= 8 {
			hasStrongPT = true
			break
		}
	}

	// Controlled fallback: if Portuguese-restricted search yielded no strong match, query unrestricted.
	if !hasStrongPT && ctx.Err() == nil {
		fallbackLimit := limit
		if fallbackLimit < 6 {
			fallbackLimit = 6
		}
		if fallbackLimit > 12 {
			fallbackLimit = 12
		}
		var (
			gbAny, olAny       []models.Book
			gbAnyErr, olAnyErr error
		)
		wg.Add(2)
		go func() {
			defer wg.Done()
			gbAny, gbAnyErr = s.searchGoogleBooks(ctx, query, fallbackLimit, "")
		}()
		go func() {
			defer wg.Done()
			olAny, olAnyErr = s.searchOpenLibrary(ctx, query, fallbackLimit, false)
		}()
		wg.Wait()
		out = append(out, gbAny...)
		out = append(out, olAny...)

		if len(out) == 0 {
			if gbPTErr != nil && olPTErr != nil && gbAnyErr != nil && olAnyErr != nil {
				return nil, gbAnyErr
			}
		}
	}

	if len(out) > 0 {
		s.setCachedExternal(cacheKey, out)
	}
	return out, nil
}

func (s *BookService) searchOpenLibrary(ctx context.Context, query string, limit int, preferPT bool) ([]models.Book, error) {
	if strings.TrimSpace(s.openURL) == "" {
		return nil, nil
	}
	qParam := strings.TrimSpace(query)
	if preferPT {
		qParam = qParam + " language:por"
	}
	u := fmt.Sprintf(
		"%s/search.json?q=%s&limit=%d&fields=key,title,author_name,first_sentence,isbn,publisher,first_publish_year,cover_i,language,number_of_pages_median",
		strings.TrimRight(s.openURL, "/"),
		url.QueryEscape(qParam),
		limit,
	)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, err
	}
	resp, err := s.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("open library indisponível (%d)", resp.StatusCode)
	}
	var payload struct {
		Docs []struct {
			Key           string   `json:"key"`
			Title         string   `json:"title"`
			AuthorName    []string `json:"author_name"`
			FirstSentence []string `json:"first_sentence"`
			ISBN          []string `json:"isbn"`
			Publisher     []string `json:"publisher"`
			FirstPublish  int      `json:"first_publish_year"`
			CoverID       int      `json:"cover_i"`
			Language      []string `json:"language"`
			PageMedian    int      `json:"number_of_pages_median"`
		} `json:"docs"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}
	out := make([]models.Book, 0, len(payload.Docs))
	for _, d := range payload.Docs {
		cleanTitle := SanitizeDisplayText(d.Title)
		if cleanTitle == "" {
			continue
		}
		var lang *string
		if inferred := InferWorkLanguage(cleanTitle, d.Language, preferPT); inferred != "" {
			v := inferred
			lang = &v
		}
		var description *string
		if len(d.FirstSentence) > 0 {
			desc := SanitizeDisplayText(d.FirstSentence[0])
			// Avoid attaching English Penguin Classics first_sentence snippets to Portuguese works
			if desc != "" && (!IsPortuguese(lang) || !LooksEnglishProse(desc)) {
				description = &desc
			}
		}
		var isbn *string
		if len(d.ISBN) > 0 && strings.TrimSpace(d.ISBN[0]) != "" {
			v := strings.TrimSpace(d.ISBN[0])
			isbn = &v
		}
		isbn13 := extractISBN13(d.ISBN)
		var publisher *string
		if len(d.Publisher) > 0 {
			v := SanitizeDisplayText(d.Publisher[0])
			if v != "" {
				publisher = &v
			}
		}
		var year *int
		if d.FirstPublish > 0 {
			y := d.FirstPublish
			year = &y
		}
		var pageCount *int
		if d.PageMedian > 0 {
			p := d.PageMedian
			pageCount = &p
		}
		var cover *string
		var coverSource *string
		// Only attach Open Library cover when cover_i is present; speculative /b/isbn/ URLs frequently 404.
		if d.CoverID > 0 {
			cu := fmt.Sprintf("https://covers.openlibrary.org/b/id/%d-L.jpg", d.CoverID)
			src := "openlibrary"
			cover = &cu
			coverSource = &src
		}
		ext := d.Key
		out = append(out, models.Book{
			ExternalAPIID: &ext,
			Title:         cleanTitle,
			Authors:       CleanAuthors(d.AuthorName),
			Description:   description,
			ISBN:          isbn,
			ISBN13:        isbn13,
			Publisher:     publisher,
			PublishYear:   year,
			PageCount:     pageCount,
			Language:      lang,
			CoverURL:      cover,
			CoverSource:   coverSource,
			Genres:        []string{},
		})
	}
	return out, nil
}

func (s *BookService) searchGoogleBooks(ctx context.Context, query string, limit int, langRestrict string) ([]models.Book, error) {
	if strings.TrimSpace(s.gbURL) == "" || s.isGoogleBooksRateLimited() {
		return nil, nil
	}
	u := fmt.Sprintf("%s/volumes?q=%s&maxResults=%d", strings.TrimRight(s.gbURL, "/"), url.QueryEscape(strings.TrimSpace(query)), limit)
	if langRestrict != "" {
		u += "&langRestrict=" + url.QueryEscape(langRestrict)
	}
	if s.gbKey != "" {
		u += "&key=" + url.QueryEscape(s.gbKey)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, err
	}
	resp, err := s.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusTooManyRequests {
		s.markGoogleBooksRateLimited(2 * time.Minute)
		return nil, fmt.Errorf("google books rate-limited (429)")
	}
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("google books indisponível (%d)", resp.StatusCode)
	}
	var payload struct {
		Items []struct {
			ID         string `json:"id"`
			VolumeInfo struct {
				Title               string   `json:"title"`
				Authors             []string `json:"authors"`
				Description         string   `json:"description"`
				Publisher           string   `json:"publisher"`
				PublishedDate       string   `json:"publishedDate"`
				PageCount           int      `json:"pageCount"`
				Language            string   `json:"language"`
				Categories          []string `json:"categories"`
				IndustryIdentifiers []struct {
					Type       string `json:"type"`
					Identifier string `json:"identifier"`
				} `json:"industryIdentifiers"`
				ImageLinks struct {
					Thumbnail      string `json:"thumbnail"`
					SmallThumbnail string `json:"smallThumbnail"`
				} `json:"imageLinks"`
			} `json:"volumeInfo"`
		} `json:"items"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}
	out := make([]models.Book, 0, len(payload.Items))
	for _, item := range payload.Items {
		vi := item.VolumeInfo
		cleanTitle := SanitizeDisplayText(vi.Title)
		if cleanTitle == "" {
			continue
		}
		var description *string
		if desc := SanitizeDisplayText(vi.Description); desc != "" {
			description = &desc
		}
		var year *int
		if len(vi.PublishedDate) >= 4 {
			y, _ := strconv.Atoi(vi.PublishedDate[:4])
			if y > 0 {
				year = &y
			}
		}
		var pageCount *int
		if vi.PageCount > 0 {
			p := vi.PageCount
			pageCount = &p
		}
		var isbn *string
		isbnCandidates := make([]string, 0, len(vi.IndustryIdentifiers))
		for _, ident := range vi.IndustryIdentifiers {
			isbnCandidates = append(isbnCandidates, ident.Identifier)
		}
		if len(isbnCandidates) > 0 {
			isbn = &isbnCandidates[0]
		}
		isbn13 := extractISBN13(isbnCandidates)
		var publisher *string
		if pub := SanitizeDisplayText(vi.Publisher); pub != "" {
			publisher = &pub
		}
		var lang *string
		if nl := NormalizeLanguage(vi.Language); nl != "" {
			lang = &nl
		} else if langRestrict != "" {
			nl := NormalizeLanguage(langRestrict)
			lang = &nl
		}
		var cover *string
		var coverSource *string
		rawCover := vi.ImageLinks.Thumbnail
		if rawCover == "" {
			rawCover = vi.ImageLinks.SmallThumbnail
		}
		if normalized := NormalizeCoverURL(rawCover); HasValidCoverURL(&normalized) {
			src := "google_books"
			cover = &normalized
			coverSource = &src
		}
		ext := item.ID
		out = append(out, models.Book{
			ExternalAPIID: &ext,
			Title:         cleanTitle,
			Authors:       CleanAuthors(vi.Authors),
			Description:   description,
			ISBN:          isbn,
			ISBN13:        isbn13,
			Publisher:     publisher,
			PublishYear:   year,
			PageCount:     pageCount,
			Language:      lang,
			CoverURL:      cover,
			CoverSource:   coverSource,
			Genres:        vi.Categories,
		})
	}
	return out, nil
}

func (s *BookService) GetDetail(ctx context.Context, id string) (map[string]interface{}, error) {
	detail, err := s.books.GetBookDetail(ctx, id)
	if err != nil {
		return nil, err
	}
	if book, ok := detail["book"].(*models.Book); ok {
		if !HasValidAuthor(book.Authors) || s.needsCoverHeal(book) {
			if enriched, err := s.enrichPersistedBook(ctx, book, false); err == nil && enriched != nil {
				detail["book"] = enriched
			}
		}
	}
	return detail, nil
}

func (s *BookService) Popular(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	return s.books.PopularWeek(ctx, limit)
}
