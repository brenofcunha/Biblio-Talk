package handlers

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v2"
	"lume_api/internal/config"
	"lume_api/internal/services"
)

func TestUpdateShelfEditionValidation(t *testing.T) {
	h := &Handler{
		Cfg:     config.Config{RequestTimeoutSec: 5},
		Shelves: services.NewShelfService(nil),
	}
	app := fiber.New()
	app.Patch("/shelf/:bookId/edition", func(c *fiber.Ctx) error {
		c.Locals("userId", "user-1")
		return h.UpdateShelfEdition(c)
	})
	app.Patch("/library/:entryId/edition", func(c *fiber.Ctx) error {
		c.Locals("userId", "user-1")
		return h.UpdateLibraryEntryEdition(c)
	})

	req := httptest.NewRequest(http.MethodPatch, "/shelf/book-1/edition", bytes.NewBufferString("{invalid"))
	req.Header.Set("Content-Type", "application/json")
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("invalid json status = %d, want 400", resp.StatusCode)
	}

	reqEmpty := httptest.NewRequest(http.MethodPatch, "/library/entry-1/edition", bytes.NewBufferString(`{"editionId":""}`))
	reqEmpty.Header.Set("Content-Type", "application/json")
	respEmpty, err := app.Test(reqEmpty)
	if err != nil {
		t.Fatal(err)
	}
	if respEmpty.StatusCode != http.StatusBadRequest {
		t.Fatalf("empty editionId status = %d, want 400", respEmpty.StatusCode)
	}
}
