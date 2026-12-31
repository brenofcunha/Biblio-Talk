package services

import (
	"context"
	"errors"

	"lume_api/internal/models"
	"lume_api/internal/repositories"
)

type ShelfService struct {
	repo  *repositories.ShelfRepository
	books *BookService
}

func NewShelfService(repo *repositories.ShelfRepository) *ShelfService {
	return &ShelfService{repo: repo}
}

func (s *ShelfService) WithBooks(books *BookService) *ShelfService {
	s.books = books
	return s
}

func (s *ShelfService) Upsert(ctx context.Context, userID, bookID, status string) error {
	return s.UpsertWithEdition(ctx, userID, bookID, status, nil)
}

func (s *ShelfService) UpsertWithEdition(ctx context.Context, userID, bookID, status string, editionID *string) error {
	switch status {
	case "tbr", "reading", "paused", "read", "abandoned", "rereading":
	default:
		return errors.New("status deve ser tbr, reading, paused, read, abandoned ou rereading")
	}
	if s.books != nil {
		// Best-effort enrichment so books added to shelf never stay without valid author/cover
		_, _ = s.books.EnsureBookEnriched(ctx, bookID)
	}
	return s.repo.UpsertWithEdition(ctx, userID, bookID, status, editionID)
}

func (s *ShelfService) SelectEdition(ctx context.Context, userID, bookID, editionID string) (*models.BookEdition, error) {
	if editionID == "" {
		return nil, errors.New("editionId é obrigatório")
	}
	return s.repo.UpdateEdition(ctx, userID, bookID, editionID)
}

func (s *ShelfService) SelectEditionByEntryID(ctx context.Context, userID, entryID, editionID string) (*models.BookEdition, error) {
	if editionID == "" {
		return nil, errors.New("editionId é obrigatório")
	}
	return s.repo.UpdateEditionByEntryID(ctx, userID, entryID, editionID)
}

func (s *ShelfService) Remove(ctx context.Context, userID, bookID string) error {
	return s.repo.Remove(ctx, userID, bookID)
}

func (s *ShelfService) ByStatus(ctx context.Context, username, status string) ([]models.Shelf, error) {
	return s.repo.ListByUsernameStatus(ctx, username, status)
}

type ListService struct{ repo *repositories.ListRepository }

func NewListService(repo *repositories.ListRepository) *ListService { return &ListService{repo: repo} }
func (s *ListService) Create(ctx context.Context, userID, title string, description *string, isPrivate bool) (*models.List, error) {
	return s.repo.Create(ctx, userID, title, description, isPrivate)
}
func (s *ListService) Mine(ctx context.Context, userID string) ([]models.List, error) {
	return s.repo.ListMine(ctx, userID)
}
func (s *ListService) Detail(ctx context.Context, id, viewerID string) (map[string]interface{}, error) {
	return s.repo.GetByID(ctx, id, viewerID)
}
func (s *ListService) Update(ctx context.Context, id, userID, title string, description *string, isPrivate bool) error {
	return s.repo.Update(ctx, id, userID, title, description, isPrivate)
}
func (s *ListService) Delete(ctx context.Context, id, userID string) error {
	return s.repo.Delete(ctx, id, userID)
}
func (s *ListService) UpsertItem(ctx context.Context, listID, userID, bookID string, position int, notes *string) error {
	return s.repo.UpsertItem(ctx, listID, userID, bookID, position, notes)
}
func (s *ListService) DeleteItem(ctx context.Context, listID, userID, bookID string) error {
	return s.repo.DeleteItem(ctx, listID, userID, bookID)
}
func (s *ListService) Trending(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	return s.repo.Trending(ctx, limit)
}
func (s *ListService) Like(ctx context.Context, listID, userID string) (int, error) {
	return s.repo.Like(ctx, listID, userID)
}
func (s *ListService) Unlike(ctx context.Context, listID, userID string) (int, error) {
	return s.repo.Unlike(ctx, listID, userID)
}
func (s *ListService) Save(ctx context.Context, listID, userID string) (int, error) {
	return s.repo.Save(ctx, listID, userID)
}
func (s *ListService) Unsave(ctx context.Context, listID, userID string) (int, error) {
	return s.repo.Unsave(ctx, listID, userID)
}
func (s *ListService) Saved(ctx context.Context, userID string) ([]map[string]interface{}, error) {
	return s.repo.ListSaved(ctx, userID)
}

type FeedService struct{ repo *repositories.FeedRepository }

func NewFeedService(repo *repositories.FeedRepository) *FeedService { return &FeedService{repo: repo} }

func (s *FeedService) Following(ctx context.Context, userID string, limit int, cursor string) ([]map[string]interface{}, string, error) {
	return s.repo.ListFollowingFeed(ctx, userID, limit, cursor)
}
func (s *FeedService) Global(ctx context.Context, viewerID string, limit int) ([]map[string]interface{}, error) {
	return s.repo.ListGlobalFeed(ctx, viewerID, limit)
}
func (s *FeedService) Reviews(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	return s.repo.ListReviewOnly(ctx, limit)
}

type StatsService struct{ repo *repositories.StatsRepository }

func NewStatsService(repo *repositories.StatsRepository) *StatsService {
	return &StatsService{repo: repo}
}

func (s *StatsService) Year(ctx context.Context, username string, year int) (models.YearStats, error) {
	return s.repo.GetYearStats(ctx, username, year)
}
