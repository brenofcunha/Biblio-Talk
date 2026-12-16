package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"lume_api/internal/models"
	"lume_api/internal/repositories"
)

var (
	ErrInvalidCoverImage = errors.New("arquivo de capa inválido: envie uma imagem PNG, JPEG ou WebP de até 2 MB")
	ErrStorageNotReady   = errors.New("serviço de armazenamento de imagens não configurado")
)

type BookService struct {
	books   *repositories.BookRepository
	storage *SupabaseStorageService
	http    *http.Client
	openURL string
	gbURL   string
	gbKey   string
}

func NewBookService(books *repositories.BookRepository, openURL, gbURL, gbKey string) *BookService {
	return &BookService{books: books, http: &http.Client{Timeout: 6 * time.Second}, openURL: openURL, gbURL: gbURL, gbKey: gbKey}
}

func (s *BookService) WithStorage(storage *SupabaseStorageService) *BookService {
	s.storage = storage
	return s
}

func (s *BookService) Search(ctx context.Context, query string, limit int) ([]models.Book, error) {
	local, err := s.books.SearchLocal(ctx, query, limit)
	if err != nil {
		return nil, err
	}
	if len(local) > 0 {
		healed := make([]models.Book, 0, len(local))
		for i := range local {
			b := local[i]
			if s.needsCoverHeal(&b) {
				b = *s.ensureReliableCover(ctx, &b)
			}
			healed = append(healed, b)
		}
		return healed, nil
	}
	external, err := s.searchOpenLibrary(ctx, query, limit)
	if err != nil || len(external) == 0 {
		gbExternal, gbErr := s.searchGoogleBooks(ctx, query, limit)
		if gbErr != nil {
			if err != nil {
				return nil, err
			}
			return []models.Book{}, nil
		}
		external = gbExternal
	}
	persisted := make([]models.Book, 0, len(external))
	for _, b := range external {
		s.enrichMissingCover(ctx, &b)
		saved, err := s.books.UpsertByExternalID(ctx, b)
		if err != nil {
			continue
		}
		saved = s.ensureReliableCover(ctx, saved)
		persisted = append(persisted, *saved)
	}
	return persisted, nil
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
	if b.CoverURL == nil || strings.TrimSpace(*b.CoverURL) == "" {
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
	} else if b.CoverStoragePath == nil || strings.TrimSpace(*b.CoverStoragePath) == "" {
		// Locally also mirror external covers so broken third-party hotlinks never happen
		return true
	}
	return false
}

// ensureReliableCover guarantees a valid, mirrored cover via cascade:
// existing URL -> Open Library ISBN -> Google Books (ISBN / title+author), persisted in Storage.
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
	if saved.CoverURL != nil && strings.TrimSpace(*saved.CoverURL) != "" {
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

	// Fallback: Google Books lookup by ISBN or Title+Author
	if gbCover := s.lookupGoogleBooksCover(ctx, saved); gbCover != "" {
		if updated := tryMirror(gbCover, "google_books"); updated != nil {
			return updated
		}
		// Even if mirroring fails transiently, save normalized HTTPS URL if book had no cover
		if saved.CoverURL == nil || strings.TrimSpace(*saved.CoverURL) == "" {
			if updated, err := s.books.UpdateCover(ctx, saved.ID, gbCover, nil, "google_books"); err == nil {
				return updated
			}
		}
	}

	return saved
}

// BackfillMissingCovers heals existing database books whose covers are missing or unmirrored.
func (s *BookService) BackfillMissingCovers(ctx context.Context, batchLimit int) int {
	if s.books == nil || s.storage == nil {
		return 0
	}
	if batchLimit <= 0 {
		batchLimit = 40
	}
	books, err := s.books.ListBooksNeedingCoverHeal(ctx, batchLimit)
	if err != nil {
		return 0
	}
	healed := 0
	for i := range books {
		if ctx.Err() != nil {
			break
		}
		b := books[i]
		beforeURL := ""
		if b.CoverURL != nil {
			beforeURL = *b.CoverURL
		}
		after := s.ensureReliableCover(ctx, &b)
		if after != nil && after.CoverStoragePath != nil && (*after.CoverURL != beforeURL || *after.CoverStoragePath != "") {
			healed++
		}
	}
	return healed
}

func (s *BookService) enrichMissingCover(ctx context.Context, b *models.Book) {
	if b.CoverURL != nil && strings.TrimSpace(*b.CoverURL) != "" {
		normalized := NormalizeCoverURL(*b.CoverURL)
		b.CoverURL = &normalized
		return
	}
	// Step 2: Fallback to Google Books API when Open Library has no cover
	gbCover := s.lookupGoogleBooksCover(ctx, b)
	if gbCover != "" {
		src := "google_books"
		b.CoverURL = &gbCover
		b.CoverSource = &src
	}
}

func (s *BookService) mirrorCoverIfNeeded(ctx context.Context, saved *models.Book) *models.Book {
	if saved == nil || s.storage == nil || !s.storage.IsConfigured() {
		return saved
	}
	if saved.CoverStoragePath != nil && strings.TrimSpace(*saved.CoverStoragePath) != "" {
		return saved
	}
	if saved.CoverURL == nil || strings.TrimSpace(*saved.CoverURL) == "" {
		return saved
	}
	publicURL, storagePath, err := s.storage.MirrorRemoteImage(ctx, s.storage.CoversBucket(), saved.ID, *saved.CoverURL)
	if err != nil {
		return saved
	}
	source := "openlibrary"
	if saved.CoverSource != nil && *saved.CoverSource != "" {
		source = *saved.CoverSource
	}
	updated, err := s.books.UpdateCover(ctx, saved.ID, publicURL, &storagePath, source)
	if err != nil {
		return saved
	}
	return updated
}

func (s *BookService) lookupGoogleBooksCover(ctx context.Context, b *models.Book) string {
	var q string
	if b.ISBN13 != nil && *b.ISBN13 != "" {
		q = "isbn:" + *b.ISBN13
	} else if b.ISBN != nil && *b.ISBN != "" {
		q = "isbn:" + *b.ISBN
	} else if strings.TrimSpace(b.Title) != "" {
		q = "intitle:" + strings.TrimSpace(b.Title)
		if len(b.Authors) > 0 && strings.TrimSpace(b.Authors[0]) != "" {
			q += "+inauthor:" + strings.TrimSpace(b.Authors[0])
		}
	} else {
		return ""
	}

	u := fmt.Sprintf("%s/volumes?q=%s&maxResults=1", strings.TrimRight(s.gbURL, "/"), url.QueryEscape(q))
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
	return NormalizeCoverURL(raw)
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

func (s *BookService) searchOpenLibrary(ctx context.Context, query string, limit int) ([]models.Book, error) {
	u := fmt.Sprintf("%s/search.json?q=%s&limit=%d", strings.TrimRight(s.openURL, "/"), url.QueryEscape(query), limit)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	resp, err := s.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("open library indisponível")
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
		} `json:"docs"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return nil, err
	}
	out := []models.Book{}
	for _, d := range payload.Docs {
		var description *string
		if len(d.FirstSentence) > 0 {
			description = &d.FirstSentence[0]
		}
		var isbn *string
		if len(d.ISBN) > 0 {
			isbn = &d.ISBN[0]
		}
		isbn13 := extractISBN13(d.ISBN)
		var publisher *string
		if len(d.Publisher) > 0 {
			publisher = &d.Publisher[0]
		}
		var year *int
		if d.FirstPublish > 0 {
			y := d.FirstPublish
			year = &y
		}
		var cover *string
		var coverSource *string
		if d.CoverID > 0 {
			cu := fmt.Sprintf("https://covers.openlibrary.org/b/id/%d-L.jpg", d.CoverID)
			src := "openlibrary"
			cover = &cu
			coverSource = &src
		} else if isbn13 != nil {
			cu := fmt.Sprintf("https://covers.openlibrary.org/b/isbn/%s-L.jpg?default=false", *isbn13)
			src := "openlibrary"
			cover = &cu
			coverSource = &src
		}
		ext := d.Key
		out = append(out, models.Book{
			ExternalAPIID: &ext,
			Title:         d.Title,
			Authors:       d.AuthorName,
			Description:   description,
			ISBN:          isbn,
			ISBN13:        isbn13,
			Publisher:     publisher,
			PublishYear:   year,
			CoverURL:      cover,
			CoverSource:   coverSource,
			Genres:        []string{},
		})
	}
	return out, nil
}

func (s *BookService) searchGoogleBooks(ctx context.Context, query string, limit int) ([]models.Book, error) {
	u := fmt.Sprintf("%s/volumes?q=%s&maxResults=%d", strings.TrimRight(s.gbURL, "/"), url.QueryEscape(query), limit)
	if s.gbKey != "" {
		u += "&key=" + url.QueryEscape(s.gbKey)
	}
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	resp, err := s.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return nil, fmt.Errorf("google books indisponível")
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
	out := []models.Book{}
	for _, item := range payload.Items {
		vi := item.VolumeInfo
		var description *string
		if strings.TrimSpace(vi.Description) != "" {
			description = &vi.Description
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
		if vi.Publisher != "" {
			publisher = &vi.Publisher
		}
		var cover *string
		var coverSource *string
		rawCover := vi.ImageLinks.Thumbnail
		if rawCover == "" {
			rawCover = vi.ImageLinks.SmallThumbnail
		}
		if normalized := NormalizeCoverURL(rawCover); normalized != "" {
			src := "google_books"
			cover = &normalized
			coverSource = &src
		}
		ext := item.ID
		out = append(out, models.Book{
			ExternalAPIID: &ext,
			Title:         vi.Title,
			Authors:       vi.Authors,
			Description:   description,
			ISBN:          isbn,
			ISBN13:        isbn13,
			Publisher:     publisher,
			PublishYear:   year,
			PageCount:     pageCount,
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
	if book, ok := detail["book"].(*models.Book); ok && s.needsCoverHeal(book) {
		detail["book"] = s.ensureReliableCover(ctx, book)
	}
	return detail, nil
}

func (s *BookService) Popular(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	return s.books.PopularWeek(ctx, limit)
}
