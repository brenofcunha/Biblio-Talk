package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"lume_api/internal/utils"
)

func TestAuthOptionalAllowsAnonymousRequest(t *testing.T) {
	app := fiber.New()
	app.Get("/", AuthOptional("secret", func(context.Context, string) (bool, error) {
		t.Fatal("session validator called without credentials")
		return false, nil
	}), func(c *fiber.Ctx) error {
		return c.SendStatus(fiber.StatusNoContent)
	})

	response, err := app.Test(httptest.NewRequest(http.MethodGet, "/", nil))
	if err != nil {
		t.Fatalf("app.Test error = %v", err)
	}
	if response.StatusCode != http.StatusNoContent {
		t.Fatalf("status = %d, want %d", response.StatusCode, http.StatusNoContent)
	}
}

func TestAuthOptionalRejectsInvalidProvidedToken(t *testing.T) {
	app := fiber.New()
	app.Get("/", AuthOptional("secret", func(context.Context, string) (bool, error) {
		t.Fatal("session validator called with invalid token")
		return false, nil
	}), func(c *fiber.Ctx) error {
		return c.SendStatus(fiber.StatusNoContent)
	})

	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Header.Set("Authorization", "Bearer invalid")
	response, err := app.Test(request)
	if err != nil {
		t.Fatalf("app.Test error = %v", err)
	}
	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("status = %d, want %d", response.StatusCode, http.StatusUnauthorized)
	}
}

func TestRequireAdminAllowsAdminAndBlocksUser(t *testing.T) {
	const secret = "test-secret"
	validateSession := func(context.Context, string) (bool, error) { return true, nil }

	tests := []struct {
		name      string
		tokenRole string
		dbRole    string
		withAuth  bool
		wantCode  int
	}{
		{name: "unauthenticated returns 401", withAuth: false, wantCode: http.StatusUnauthorized},
		{name: "regular user returns 403", tokenRole: "user", dbRole: "user", withAuth: true, wantCode: http.StatusForbidden},
		{name: "admin returns 200", tokenRole: "admin", dbRole: "admin", withAuth: true, wantCode: http.StatusOK},
		{name: "manually promoted user returns 200 via live db role", tokenRole: "user", dbRole: "admin", withAuth: true, wantCode: http.StatusOK},
		{name: "demoted admin returns 403 via live db role", tokenRole: "admin", dbRole: "user", withAuth: true, wantCode: http.StatusForbidden},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			app := fiber.New()
			app.Get("/admin",
				AuthRequired(secret, validateSession),
				RequireAdmin(func(_ context.Context, _ string) (string, error) {
					return tc.dbRole, nil
				}),
				func(c *fiber.Ctx) error {
					return c.SendStatus(fiber.StatusOK)
				},
			)

			req := httptest.NewRequest(http.MethodGet, "/admin", nil)
			if tc.withAuth {
				token, err := utils.GenerateTokenWithRole(secret, "u-1", "alice", "sess-1", tc.tokenRole, time.Hour)
				if err != nil {
					t.Fatalf("GenerateTokenWithRole error = %v", err)
				}
				req.Header.Set("Authorization", "Bearer "+token)
			}

			resp, err := app.Test(req)
			if err != nil {
				t.Fatalf("app.Test error = %v", err)
			}
			defer resp.Body.Close()
			if resp.StatusCode != tc.wantCode {
				t.Fatalf("status = %d, want %d", resp.StatusCode, tc.wantCode)
			}
		})
	}
}
