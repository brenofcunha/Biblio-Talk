package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"lume_api/internal/config"
	"lume_api/internal/services"
)

func TestAuthErrorHTTPStatuses(t *testing.T) {
	tests := []struct {
		name string
		err  error
		want int
	}{
		{name: "invalid credentials", err: services.ErrInvalidCredentials, want: http.StatusUnauthorized},
		{name: "invalid input", err: services.ErrValidation, want: http.StatusBadRequest},
		{name: "duplicate account", err: services.ErrConflict, want: http.StatusConflict},
		{name: "invalid action token", err: services.ErrInvalidToken, want: http.StatusBadRequest},
		{name: "invalid refresh session", err: services.ErrInvalidSession, want: http.StatusUnauthorized},
		{name: "mail unavailable", err: services.ErrEmailUnavailable, want: http.StatusServiceUnavailable},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			app := fiber.New()
			app.Get("/", func(c *fiber.Ctx) error {
				return authError(c, test.err, "authentication failed")
			})
			response, err := app.Test(httptest.NewRequest(http.MethodGet, "/", nil))
			if err != nil {
				t.Fatal(err)
			}
			defer response.Body.Close()
			if response.StatusCode != test.want {
				t.Fatalf("status = %d, want %d", response.StatusCode, test.want)
			}
		})
	}
}

func TestRefreshCookieSameSiteAndSecure(t *testing.T) {
	tests := []struct {
		name     string
		cfg      config.Config
		wantPart string
		wantSec  bool
	}{
		{
			name: "cross-site HTTPS uses SameSite=None and Secure",
			cfg: config.Config{
				RefreshTokenExpiration: time.Hour,
				RefreshCookieSecure:    true,
				RefreshCookieSameSite:  "None",
			},
			wantPart: "SameSite=None",
			wantSec:  true,
		},
		{
			name: "insecure None falls back to Lax",
			cfg: config.Config{
				RefreshTokenExpiration: time.Hour,
				RefreshCookieSecure:    false,
				RefreshCookieSameSite:  "None",
			},
			wantPart: "SameSite=Lax",
			wantSec:  false,
		},
		{
			name: "default empty uses Lax",
			cfg: config.Config{
				RefreshTokenExpiration: time.Hour,
				RefreshCookieSecure:    false,
			},
			wantPart: "SameSite=Lax",
			wantSec:  false,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			h := &Handler{Cfg: tc.cfg}
			app := fiber.New()
			app.Get("/set", func(c *fiber.Ctx) error {
				h.setRefreshCookie(c, "tok123")
				return c.SendStatus(fiber.StatusNoContent)
			})
			app.Get("/clear", func(c *fiber.Ctx) error {
				h.clearRefreshCookie(c)
				return c.SendStatus(fiber.StatusNoContent)
			})

			for _, path := range []string{"/set", "/clear"} {
				resp, err := app.Test(httptest.NewRequest(http.MethodGet, path, nil))
				if err != nil {
					t.Fatal(err)
				}
				cookieHeader := resp.Header.Get("Set-Cookie")
				resp.Body.Close()
				if !strings.Contains(cookieHeader, tc.wantPart) {
					t.Fatalf("%s Set-Cookie = %q, want substring %q", path, cookieHeader, tc.wantPart)
				}
				hasSecure := strings.Contains(strings.ToLower(cookieHeader), "; secure")
				if hasSecure != tc.wantSec {
					t.Fatalf("%s Set-Cookie = %q, Secure=%v want %v", path, cookieHeader, hasSecure, tc.wantSec)
				}
			}
		})
	}
}
