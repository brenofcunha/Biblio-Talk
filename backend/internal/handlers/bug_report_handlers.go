package handlers

import (
	"errors"
	"io"

	"github.com/gofiber/fiber/v2"
	"lume_api/internal/dto"
	"lume_api/internal/services"
	"lume_api/internal/utils"
)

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
