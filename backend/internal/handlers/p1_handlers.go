package handlers

import (
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"lume_api/internal/dto"
	"lume_api/internal/utils"
)

func (h *Handler) LikeList(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	count, err := h.Lists.Like(ctx, c.Params("id"), c.Locals("userId").(string))
	if err != nil {
		return mapError(c, err, "Lista não encontrada")
	}
	return utils.Success(c, fiber.StatusOK, map[string]interface{}{"liked": true, "likesCount": count}, "Lista curtida")
}

func (h *Handler) UnlikeList(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	count, err := h.Lists.Unlike(ctx, c.Params("id"), c.Locals("userId").(string))
	if err != nil {
		return mapError(c, err, "Falha ao remover curtida")
	}
	return utils.Success(c, fiber.StatusOK, map[string]interface{}{"liked": false, "likesCount": count}, "Curtida removida")
}

func (h *Handler) SaveList(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	count, err := h.Lists.Save(ctx, c.Params("id"), c.Locals("userId").(string))
	if err != nil {
		return mapError(c, err, "Lista pública não encontrada")
	}
	return utils.Success(c, fiber.StatusOK, map[string]interface{}{"saved": true, "savesCount": count}, "Lista salva")
}

func (h *Handler) UnsaveList(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	count, err := h.Lists.Unsave(ctx, c.Params("id"), c.Locals("userId").(string))
	if err != nil {
		return mapError(c, err, "Falha ao remover lista salva")
	}
	return utils.Success(c, fiber.StatusOK, map[string]interface{}{"saved": false, "savesCount": count}, "Lista removida dos salvos")
}

func (h *Handler) SavedLists(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	data, err := h.Lists.Saved(ctx, c.Locals("userId").(string))
	if err != nil {
		return mapError(c, err, "Falha ao carregar listas salvas")
	}
	return utils.Success(c, fiber.StatusOK, data, "Listas salvas carregadas")
}

var allowedReportTargetTypes = map[string]bool{
	"log": true, "review": true, "note": true, "comment": true, "note_comment": true, "list": true,
}

var allowedReportReasons = map[string]bool{
	"spoiler": true, "abuse": true, "spam": true, "off_topic": true, "other": true,
}

// CreateContentReport registra uma denúncia de conteúdo/spoiler sem excluir automaticamente
// a publicação para todos a partir de uma denúncia isolada (Seção 7).
func (h *Handler) CreateContentReport(c *fiber.Ctx) error {
	var req dto.CreateContentReportRequest
	if err := c.BodyParser(&req); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
	}
	targetType := strings.ToLower(strings.TrimSpace(req.TargetType))
	reason := strings.ToLower(strings.TrimSpace(req.Reason))
	targetID := strings.TrimSpace(req.TargetID)
	if !allowedReportTargetTypes[targetType] {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidReport", "Tipo de conteúdo inválido", "use log, review, note, comment, note_comment ou list")
	}
	if !allowedReportReasons[reason] {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidReport", "Motivo inválido", "use spoiler, abuse, spam, off_topic ou other")
	}
	if _, err := uuid.Parse(targetID); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidReport", "Identificador do conteúdo inválido", err.Error())
	}
	var details *string
	if req.Details != nil {
		trimmed := strings.TrimSpace(*req.Details)
		if len(trimmed) > 1000 {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidReport", "Detalhes excedem 1000 caracteres", "")
		}
		if trimmed != "" {
			details = &trimmed
		}
	}

	ctx, cancel := h.withTimeout(c)
	defer cancel()
	reporterID := c.Locals("userId").(string)
	var id, status string
	var createdAt time.Time
	err := h.DB.QueryRow(ctx, `
		INSERT INTO content_reports (reporter_id, target_type, target_id, reason, details)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (reporter_id, target_type, target_id) DO UPDATE
		SET reason = EXCLUDED.reason,
		    details = EXCLUDED.details
		RETURNING id, status, created_at
	`, reporterID, targetType, targetID, reason, details).Scan(&id, &status, &createdAt)
	if err != nil {
		return mapError(c, err, "Não foi possível registrar a denúncia")
	}
	return utils.Success(c, fiber.StatusCreated, map[string]interface{}{
		"id":         id,
		"targetType": targetType,
		"targetId":   targetID,
		"reason":     reason,
		"status":     status,
		"createdAt":  createdAt,
	}, "Denúncia registrada para revisão")
}

func (h *Handler) AdminListContentReports(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	rows, err := h.DB.Query(ctx, `
		SELECT cr.id, cr.reporter_id, u.username, cr.target_type, cr.target_id, cr.reason, cr.details, cr.status, cr.created_at
		FROM content_reports cr
		JOIN users u ON u.id = cr.reporter_id
		ORDER BY cr.created_at DESC
		LIMIT $1
	`, parseLimit(c, 50))
	if err != nil {
		return mapError(c, err, "Falha ao listar denúncias")
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, reporterID, reporterUsername, targetType, targetID, reason, status string
		var details *string
		var createdAt time.Time
		if err := rows.Scan(&id, &reporterID, &reporterUsername, &targetType, &targetID, &reason, &details, &status, &createdAt); err != nil {
			return mapError(c, err, "Falha ao ler denúncias")
		}
		out = append(out, map[string]interface{}{
			"id": id, "reporterId": reporterID, "reporterUsername": reporterUsername,
			"targetType": targetType, "targetId": targetID, "reason": reason,
			"details": details, "status": status, "createdAt": createdAt,
		})
	}
	return utils.Success(c, fiber.StatusOK, out, "Denúncias carregadas")
}

// ListMyReviewDrafts retorna os rascunhos privados do usuário autenticado (opcionalmente filtrados por bookId).
func (h *Handler) ListMyReviewDrafts(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	userID := c.Locals("userId").(string)
	bookID := strings.TrimSpace(c.Query("bookId"))
	rows, err := h.DB.Query(ctx, `
		SELECT id, book_id, rating, review_text, contains_spoilers, status, created_at, updated_at
		FROM reviews
		WHERE user_id = $1 AND status = 'draft'
		  AND ($2 = '' OR book_id::text = $2)
		ORDER BY updated_at DESC
		LIMIT 50
	`, userID, bookID)
	if err != nil {
		return mapError(c, err, "Falha ao listar rascunhos")
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, bID, reviewText, status string
		var rating *float64
		var containsSpoilers bool
		var createdAt, updatedAt time.Time
		if err := rows.Scan(&id, &bID, &rating, &reviewText, &containsSpoilers, &status, &createdAt, &updatedAt); err != nil {
			return mapError(c, err, "Falha ao ler rascunhos")
		}
		out = append(out, map[string]interface{}{
			"id": id, "bookId": bID, "rating": rating, "reviewText": reviewText,
			"containsSpoilers": containsSpoilers, "status": status,
			"createdAt": createdAt, "updatedAt": updatedAt,
		})
	}
	return utils.Success(c, fiber.StatusOK, out, "Rascunhos carregados")
}
