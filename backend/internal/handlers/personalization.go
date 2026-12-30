package handlers

import (
	"encoding/json"

	"github.com/gofiber/fiber/v2"
	"lume_api/internal/utils"
)

// Keep onboarding private and separate from the public profile.
type readerSetup struct {
	Profile string `json:"profile"`
	Theme string `json:"theme"`
	Pages int `json:"pages"`
	Year int `json:"year"`
	Done bool `json:"done"`
	Genres []string `json:"genres"`
	Read []json.RawMessage `json:"read"`
	Now json.RawMessage `json:"now"`
}

func validSetupBook(raw json.RawMessage) bool {
	var book struct {
		ID string `json:"id"`
		Title string `json:"title"`
		Authors []string `json:"authors"`
	}
	return json.Unmarshal(raw, &book) == nil && book.ID != "" && book.Title != "" && book.Authors != nil
}

func (s readerSetup) valid() bool {
	if !s.Done || (s.Profile != "Iniciante" && s.Profile != "Casual" && s.Profile != "Assíduo") ||
		(s.Theme != "auto" && s.Theme != "light" && s.Theme != "dark") ||
		s.Pages < 0 || s.Pages > 9999 || s.Year < 0 || s.Year > 9999 ||
		s.Read == nil || s.Genres == nil {
		return false
	}
	for _, b := range s.Read {
		if !validSetupBook(b) {
			return false
		}
	}
	return len(s.Now) == 0 || string(s.Now) == "null" || validSetupBook(s.Now)
}

func (h *Handler) GetPersonalization(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	var raw []byte
	err := h.DB.QueryRow(ctx, "SELECT COALESCE(lume_personalization, '{}'::jsonb) FROM users WHERE id=$1", c.Locals("userId").(string)).Scan(&raw)
	if err != nil {
		return utils.Fail(c, 503, "setupUnavailable", "Não foi possível carregar suas preferências.", "")
	}
	return utils.Success(c, 200, json.RawMessage(raw), "Preferências carregadas")
}

func (h *Handler) PutPersonalization(c *fiber.Ctx) error {
	var s readerSetup
	if len(c.Body()) > 1500000 || json.Unmarshal(c.Body(), &s) != nil || !s.valid() {
		return utils.Fail(c, 400, "invalidSetup", "Confira seu perfil, livros e metas.", "")
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()
	raw, err := json.Marshal(s)
	if err != nil {
		return utils.Fail(c, 400, "invalidSetup", "Preferências inválidas.", "")
	}
	result, err := h.DB.Exec(ctx, "UPDATE users SET lume_personalization=$2::jsonb WHERE id=$1", c.Locals("userId").(string), string(raw))
	if err != nil || result.RowsAffected() != 1 {
		return utils.Fail(c, 503, "setupUnavailable", "Não foi possível salvar suas preferências.", "")
	}
	return utils.Success(c, 200, true, "Preferências salvas")
}
