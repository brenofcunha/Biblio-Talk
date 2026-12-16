package services

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"lume_api/internal/dto"
	"lume_api/internal/repositories"
)

var ErrInvalidRecommendation = errors.New("dados de indicação inválidos")

type RecommendationService struct {
	repo *repositories.RecommendationRepository
}

func NewRecommendationService(repo *repositories.RecommendationRepository) *RecommendationService {
	return &RecommendationService{repo: repo}
}

func (s *RecommendationService) Create(ctx context.Context, senderID string, req dto.CreateRecommendationRequest) ([]map[string]interface{}, error) {
	if _, err := uuid.Parse(req.BookID); err != nil {
		return nil, fmt.Errorf("%w: bookId inválido", ErrInvalidRecommendation)
	}
	if len(req.RecipientIDs) == 0 || len(req.RecipientIDs) > 20 {
		return nil, fmt.Errorf("%w: selecione entre 1 e 20 leitores", ErrInvalidRecommendation)
	}
	if req.Message != nil && len([]rune(strings.TrimSpace(*req.Message))) > 500 {
		return nil, fmt.Errorf("%w: mensagem deve ter no máximo 500 caracteres", ErrInvalidRecommendation)
	}
	unique := make([]string, 0, len(req.RecipientIDs))
	seen := make(map[string]struct{}, len(req.RecipientIDs))
	for _, raw := range req.RecipientIDs {
		parsed, err := uuid.Parse(strings.TrimSpace(raw))
		if err != nil {
			return nil, fmt.Errorf("%w: destinatário inválido", ErrInvalidRecommendation)
		}
		id := parsed.String()
		if id == senderID {
			return nil, fmt.Errorf("%w: não é possível indicar um livro para si mesmo", ErrInvalidRecommendation)
		}
		if _, ok := seen[id]; !ok {
			seen[id] = struct{}{}
			unique = append(unique, id)
		}
	}
	if len(unique) == 0 {
		return nil, fmt.Errorf("%w: selecione ao menos um destinatário", ErrInvalidRecommendation)
	}
	return s.repo.CreateBatch(ctx, senderID, req.BookID, unique, req.Message)
}

func (s *RecommendationService) ListReceived(ctx context.Context, recipientID, status string, limit int) ([]map[string]interface{}, error) {
	status = strings.TrimSpace(status)
	if status != "" && status != "pending" && status != "accepted" && status != "dismissed" {
		return nil, fmt.Errorf("%w: status inválido", ErrInvalidRecommendation)
	}
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	return s.repo.ListReceived(ctx, recipientID, status, limit)
}

func (s *RecommendationService) ListSent(ctx context.Context, senderID string, limit int) ([]map[string]interface{}, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	return s.repo.ListSent(ctx, senderID, limit)
}

func (s *RecommendationService) UpdateStatus(ctx context.Context, recipientID, recID string, req dto.UpdateRecommendationStatusRequest) (map[string]interface{}, error) {
	if req.Status != "accepted" && req.Status != "dismissed" {
		return nil, fmt.Errorf("%w: status deve ser accepted ou dismissed", ErrInvalidRecommendation)
	}
	addToShelf := true
	if req.AddToShelf != nil {
		addToShelf = *req.AddToShelf
	}
	return s.repo.UpdateStatus(ctx, recipientID, recID, req.Status, addToShelf)
}
