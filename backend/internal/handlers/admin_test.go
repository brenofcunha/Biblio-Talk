package handlers

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v2"
)

func TestAdminExtendedValidationGuards(t *testing.T) {
	h := &Handler{}
	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("userId", "11111111-1111-1111-1111-111111111111")
		return c.Next()
	})
	app.Patch("/users/:id/role", h.AdminUpdateUserRole)
	app.Post("/users/:id/verify-email", h.AdminVerifyUserEmail)
	app.Delete("/books/:id", h.AdminDeleteBook)

	t.Run("rejects invalid role", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPatch, "/users/22222222-2222-2222-2222-222222222222/role", bytes.NewBufferString(`{"role":"owner"}`))
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("got %d, want 400", resp.StatusCode)
		}
	})

	t.Run("blocks self demotion", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPatch, "/users/11111111-1111-1111-1111-111111111111/role", bytes.NewBufferString(`{"role":"user"}`))
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("got %d, want 400", resp.StatusCode)
		}
	})

	t.Run("rejects malformed user id on verify email", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/users/not-a-uuid/verify-email", nil)
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("got %d, want 400", resp.StatusCode)
		}
	})

	t.Run("rejects malformed book id", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodDelete, "/books/not-a-uuid", nil)
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("got %d, want 400", resp.StatusCode)
		}
	})
}
