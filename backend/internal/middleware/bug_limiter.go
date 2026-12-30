package middleware

import (
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"lume_api/internal/utils"
)

// BugReportRateLimiter enforces at most 5 bug report submissions per 10 minutes
// keyed by authenticated user ID when present, or client IP otherwise.
func BugReportRateLimiter() fiber.Handler {
	return limiter.New(limiter.Config{
		Max:        5,
		Expiration: 10 * time.Minute,
		KeyGenerator: func(c *fiber.Ctx) string {
			if uid, ok := c.Locals("userId").(string); ok && strings.TrimSpace(uid) != "" {
				return "bug:user:" + strings.TrimSpace(uid)
			}
			return "bug:ip:" + c.IP()
		},
		LimitReached: func(c *fiber.Ctx) error {
			return utils.Fail(
				c,
				fiber.StatusTooManyRequests,
				"rateLimitExceeded",
				"Você atingiu o limite de reportes. Tente novamente em alguns minutos.",
				"",
			)
		},
	})
}
