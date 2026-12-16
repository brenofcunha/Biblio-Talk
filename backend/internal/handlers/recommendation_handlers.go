package handlers

import (
	"github.com/gofiber/fiber/v2"
	"lume_api/internal/dto"
	"lume_api/internal/utils"
)

func (h *Handler) CreateRecommendations(c *fiber.Ctx) error {
	if h.Recommendations == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "recommendationsUnavailable", "Serviço de indicações indisponível", "")
	}
	var req dto.CreateRecommendationRequest
	if err := c.BodyParser(&req); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	created, err := h.Recommendations.Create(ctx, c.Locals("userId").(string), req)
	if err != nil {
		return mapError(c, err, "Falha ao enviar indicações")
	}
	return utils.Success(c, fiber.StatusCreated, created, "Indicação enviada com sucesso")
}

func (h *Handler) ListReceivedRecommendations(c *fiber.Ctx) error {
	if h.Recommendations == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "recommendationsUnavailable", "Serviço de indicações indisponível", "")
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	items, err := h.Recommendations.ListReceived(ctx, c.Locals("userId").(string), c.Query("status"), parseLimit(c, 20))
	if err != nil {
		return mapError(c, err, "Falha ao listar indicações recebidas")
	}
	return utils.Success(c, fiber.StatusOK, items, "Indicações recebidas carregadas")
}

func (h *Handler) ListSentRecommendations(c *fiber.Ctx) error {
	if h.Recommendations == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "recommendationsUnavailable", "Serviço de indicações indisponível", "")
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	items, err := h.Recommendations.ListSent(ctx, c.Locals("userId").(string), parseLimit(c, 20))
	if err != nil {
		return mapError(c, err, "Falha ao listar indicações enviadas")
	}
	return utils.Success(c, fiber.StatusOK, items, "Indicações enviadas carregadas")
}

func (h *Handler) UpdateRecommendationStatus(c *fiber.Ctx) error {
	if h.Recommendations == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "recommendationsUnavailable", "Serviço de indicações indisponível", "")
	}
	var req dto.UpdateRecommendationStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	updated, err := h.Recommendations.UpdateStatus(ctx, c.Locals("userId").(string), c.Params("id"), req)
	if err != nil {
		return mapError(c, err, "Falha ao atualizar indicação")
	}
	return utils.Success(c, fiber.StatusOK, updated, "Indicação atualizada")
}
