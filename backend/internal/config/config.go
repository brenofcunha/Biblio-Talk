package config

import (
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	Port                    string
	DatabaseURL             string
	JWTSecret               string
	JWTExpiration           time.Duration
	RefreshTokenExpiration  time.Duration
	OpenLibraryURL          string
	GoogleBooksURL          string
	GoogleBooksAPIKey       string
	AllowedOrigin           string
	RequestTimeoutSec       int
	FrontendURL             string
	SMTPHost                string
	SMTPPort                string
	SMTPUsername            string
	SMTPPassword            string
	SMTPFrom                string
	RefreshCookieSecure     bool
	RefreshCookieSameSite   string
	SupabaseURL             string
	SupabaseServiceRoleKey  string
	SupabaseCoversBucket    string
	SupabaseNotesBucket     string
	SupabaseUserMediaBucket string
	PublicBaseURL           string
}

func Load() Config {
	_ = godotenv.Load()
	exp := getOrDefault("JWT_EXPIRATION", "15m")
	duration, err := time.ParseDuration(exp)
	if err != nil || duration <= 0 {
		duration = 15 * time.Minute
	}
	refreshExp := getOrDefault("REFRESH_TOKEN_EXPIRATION", "720h")
	refreshDuration, err := time.ParseDuration(refreshExp)
	if err != nil || refreshDuration <= 0 {
		refreshDuration = 30 * 24 * time.Hour
	}

	timeoutStr := getOrDefault("REQUEST_TIMEOUT_SECONDS", "8")
	timeoutSec, err := strconv.Atoi(timeoutStr)
	if err != nil {
		timeoutSec = 8
	}

	port := getOrDefault("PORT", "3000")
	allowedOrigin := normalizeAllowedOrigins(getOrDefault("CORS_ALLOWED_ORIGIN", "http://localhost:5173"))
	frontendURL := strings.TrimRight(strings.TrimSpace(getOrDefault("FRONTEND_URL", "http://localhost:5173")), "/")
	publicBaseURL := strings.TrimRight(strings.TrimSpace(getOrDefault("PUBLIC_API_URL", "http://localhost:"+port)), "/")
	refreshCookieSecure := strings.EqualFold(strings.TrimSpace(getOrDefault("REFRESH_COOKIE_SECURE", "false")), "true")
	refreshCookieSameSite := resolveRefreshCookieSameSite(
		os.Getenv("REFRESH_COOKIE_SAMESITE"),
		refreshCookieSecure,
		allowedOrigin,
		frontendURL,
		publicBaseURL,
	)

	return Config{
		Port:                    port,
		DatabaseURL:             os.Getenv("DATABASE_URL"),
		JWTSecret:               getOrDefault("JWT_SECRET", "segredo-dev-mude-isso"),
		JWTExpiration:           duration,
		RefreshTokenExpiration:  refreshDuration,
		OpenLibraryURL:          getOrDefault("OPEN_LIBRARY_BASE_URL", "https://openlibrary.org"),
		GoogleBooksURL:          getOrDefault("GOOGLE_BOOKS_BASE_URL", "https://www.googleapis.com/books/v1"),
		GoogleBooksAPIKey:       os.Getenv("GOOGLE_BOOKS_API_KEY"),
		AllowedOrigin:           allowedOrigin,
		RequestTimeoutSec:       timeoutSec,
		FrontendURL:             frontendURL,
		SMTPHost:                os.Getenv("SMTP_HOST"),
		SMTPPort:                getOrDefault("SMTP_PORT", "587"),
		SMTPUsername:            os.Getenv("SMTP_USERNAME"),
		SMTPPassword:            os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:                os.Getenv("SMTP_FROM"),
		RefreshCookieSecure:     refreshCookieSecure,
		RefreshCookieSameSite:   refreshCookieSameSite,
		SupabaseURL:             os.Getenv("SUPABASE_URL"),
		SupabaseServiceRoleKey:  os.Getenv("SUPABASE_SERVICE_ROLE_KEY"),
		SupabaseCoversBucket:    getOrDefault("SUPABASE_STORAGE_COVERS_BUCKET", "book-covers"),
		SupabaseNotesBucket:     getOrDefault("SUPABASE_STORAGE_NOTES_BUCKET", "note-attachments"),
		SupabaseUserMediaBucket: getOrDefault("SUPABASE_STORAGE_USER_MEDIA_BUCKET", "user-media"),
		PublicBaseURL:           publicBaseURL,
	}
}

func normalizeAllowedOrigins(raw string) string {
	parts := strings.Split(raw, ",")
	cleaned := make([]string, 0, len(parts))
	for _, part := range parts {
		origin := strings.TrimRight(strings.TrimSpace(part), "/")
		if origin != "" {
			cleaned = append(cleaned, origin)
		}
	}
	if len(cleaned) == 0 {
		return "http://localhost:5173"
	}
	return strings.Join(cleaned, ",")
}

func resolveRefreshCookieSameSite(explicit string, secure bool, allowedOrigin, frontendURL, publicBaseURL string) string {
	switch strings.ToLower(strings.TrimSpace(explicit)) {
	case "none":
		if secure {
			return "None"
		}
		return "Lax"
	case "strict":
		return "Strict"
	case "lax":
		return "Lax"
	}

	if !secure {
		return "Lax"
	}

	apiHost := extractHost(publicBaseURL)
	candidates := append(strings.Split(allowedOrigin, ","), frontendURL)
	for _, raw := range candidates {
		host := extractHost(raw)
		if host != "" && host != apiHost {
			return "None"
		}
	}
	return "Lax"
}

func extractHost(rawURL string) string {
	trimmed := strings.TrimSpace(rawURL)
	if trimmed == "" || trimmed == "*" {
		return ""
	}
	parsed, err := url.Parse(trimmed)
	if err != nil {
		return ""
	}
	return strings.ToLower(parsed.Hostname())
}

func getOrDefault(key, fallback string) string {
	v := os.Getenv(key)
	if v == "" {
		return fallback
	}
	return v
}
