package handlers

import (
	"errors"
	"io"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
	"lume_api/internal/dto"
	"lume_api/internal/services"
	"lume_api/internal/utils"
)

// CreateBug handles POST /api/bugs and POST /api/v1/bugs.
// Supports both authenticated and anonymous bug reports without attachments.
func (h *Handler) CreateBug(c *fiber.Ctx) error {
	if h.BugReports == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "bugReportsUnavailable", "Serviço de reporte de bugs indisponível", "")
	}
	var req dto.CreateBugRequest
	if err := c.BodyParser(&req); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
	}
	var userID *string
	if uid, ok := c.Locals("userId").(string); ok && strings.TrimSpace(uid) != "" {
		trimmed := strings.TrimSpace(uid)
		userID = &trimmed
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()

	created, err := h.BugReports.CreateSimple(ctx, userID, req, c.Get("User-Agent"))
	if err != nil {
		if errors.Is(err, services.ErrInvalidBugReport) {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidBugReport", err.Error(), "")
		}
		return mapError(c, err, "Falha ao registrar reporte de bug")
	}
	return utils.Success(c, fiber.StatusCreated, map[string]string{
		"id":     created.ID,
		"status": created.Status,
	}, "Reporte de bug registrado com sucesso")
}

// AdminListBugs handles GET /api/admin/bugs and GET /api/v1/admin/bugs.
func (h *Handler) AdminListBugs(c *fiber.Ctx) error {
	if h.BugReports == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "bugReportsUnavailable", "Serviço de reporte de bugs indisponível", "")
	}
	limit := 50
	if raw := strings.TrimSpace(c.Query("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 && parsed <= 200 {
			limit = parsed
		}
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	items, err := h.BugReports.ListForAdmin(ctx, c.Query("status"), limit)
	if err != nil {
		if errors.Is(err, services.ErrInvalidBugReport) {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidStatus", err.Error(), "")
		}
		return mapError(c, err, "Falha ao listar reportes de bug")
	}
	return utils.Success(c, fiber.StatusOK, items, "Reportes de bug carregados")
}

// AdminUpdateBugStatus handles PATCH /api/admin/bugs/:id and PATCH /api/v1/admin/bugs/:id.
func (h *Handler) AdminUpdateBugStatus(c *fiber.Ctx) error {
	if h.BugReports == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "bugReportsUnavailable", "Serviço de reporte de bugs indisponível", "")
	}
	var req dto.UpdateBugStatusRequest
	if err := c.BodyParser(&req); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	updated, err := h.BugReports.UpdateStatus(ctx, c.Params("id"), req.Status)
	if err != nil {
		if errors.Is(err, services.ErrInvalidBugReport) {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidBugStatus", err.Error(), "")
		}
		return mapError(c, err, "Reporte de bug não encontrado")
	}
	return utils.Success(c, fiber.StatusOK, updated, "Status do reporte atualizado")
}

// AdminDeleteComment handles DELETE /api/admin/comments/:id and DELETE /api/v1/admin/comments/:id.
func (h *Handler) AdminDeleteComment(c *fiber.Ctx) error {
	moderator := h.CommentModerator
	if moderator == nil && h.Logs != nil {
		moderator = h.Logs
	}
	if moderator == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "moderationUnavailable", "Serviço de moderação indisponível", "")
	}
	var req dto.ModerateCommentRequest
	if len(c.Body()) > 0 {
		if err := c.BodyParser(&req); err != nil {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
		}
	}
	reason := req.Reason
	if reason == nil || strings.TrimSpace(*reason) == "" {
		reason = req.DeleteReason
	}
	if reason == nil || strings.TrimSpace(*reason) == "" {
		reason = req.ReasonAlt
	}

	adminID, _ := c.Locals("userId").(string)
	commentID := c.Params("id")
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	if err := moderator.ModerateDeleteComment(ctx, commentID, adminID, reason); err != nil {
		if errors.Is(err, services.ErrInvalidBugReport) {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidCommentId", err.Error(), "")
		}
		return mapError(c, err, "Comentário não encontrado")
	}
	return utils.Success(c, fiber.StatusOK, map[string]interface{}{
		"id":      commentID,
		"deleted": true,
	}, "Comentário removido pela moderação")
}

func (h *Handler) CreateBugReport(c *fiber.Ctx) error {
	if h.BugReports == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "bugReportsUnavailable", "Serviço de reporte de bugs indisponível", "")
	}
	var req dto.CreateBugReportRequest
	if err := c.BodyParser(&req); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	created, err := h.BugReports.Create(ctx, c.Locals("userId").(string), req)
	if err != nil {
		if errors.Is(err, services.ErrInvalidBugReport) {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidBugReport", err.Error(), "")
		}
		return mapError(c, err, "Falha ao registrar reporte de bug")
	}
	return utils.Success(c, fiber.StatusCreated, created, "Reporte de bug registrado com sucesso")
}

func (h *Handler) ListMyBugReports(c *fiber.Ctx) error {
	if h.BugReports == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "bugReportsUnavailable", "Serviço de reporte de bugs indisponível", "")
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	items, err := h.BugReports.ListMine(ctx, c.Locals("userId").(string), parseLimit(c, 20))
	if err != nil {
		return mapError(c, err, "Falha ao carregar seus reportes de bug")
	}
	return utils.Success(c, fiber.StatusOK, items, "Reportes de bug carregados")
}

func (h *Handler) UploadBugReportScreenshot(c *fiber.Ctx) error {
	if h.BugReports == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "bugReportsUnavailable", "Serviço de reporte de bugs indisponível", "")
	}
	fileHeader, err := c.FormFile("screenshot")
	if err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "missingFile", "Envie uma imagem no campo screenshot", err.Error())
	}
	if fileHeader.Size > 5*1024*1024 {
		return utils.Fail(c, fiber.StatusBadRequest, "fileTooLarge", "O print deve ter no máximo 5 MB", "")
	}
	f, err := fileHeader.Open()
	if err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidFile", "Não foi possível abrir o arquivo enviado", err.Error())
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, 5*1024*1024+1))
	if err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidFile", "Falha ao ler imagem", err.Error())
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	updated, err := h.BugReports.UploadScreenshot(ctx, c.Locals("userId").(string), c.Params("id"), fileHeader.Header.Get("Content-Type"), data)
	if err != nil {
		if errors.Is(err, services.ErrInvalidBugReport) {
			return utils.Fail(c, fiber.StatusBadRequest, "invalidBugReport", err.Error(), "")
		}
		return mapError(c, err, "Falha ao anexar captura de tela")
	}
	return utils.Success(c, fiber.StatusOK, updated, "Captura de tela anexada")
}

func (h *Handler) DeleteMyBugReport(c *fiber.Ctx) error {
	if h.BugReports == nil {
		return utils.Fail(c, fiber.StatusServiceUnavailable, "bugReportsUnavailable", "Serviço de reporte de bugs indisponível", "")
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	if err := h.BugReports.DeleteMine(ctx, c.Locals("userId").(string), c.Params("id")); err != nil {
		return mapError(c, err, "Reporte de bug não encontrado")
	}
	return utils.Success(c, fiber.StatusOK, nil, "Reporte de bug removido")
}
