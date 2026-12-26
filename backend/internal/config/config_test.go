package config

import "testing"

func TestNormalizeAllowedOrigins(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		want string
	}{
		{name: "single with trailing slash", raw: "https://biblio-talk.vercel.app/", want: "https://biblio-talk.vercel.app"},
		{name: "multiple with spaces and slashes", raw: " https://a.vercel.app/ , https://b.example.com// ", want: "https://a.vercel.app,https://b.example.com"},
		{name: "empty defaults to localhost", raw: "   ", want: "http://localhost:5173"},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := normalizeAllowedOrigins(tc.raw); got != tc.want {
				t.Fatalf("normalizeAllowedOrigins(%q) = %q, want %q", tc.raw, got, tc.want)
			}
		})
	}
}

func TestResolveRefreshCookieSameSite(t *testing.T) {
	tests := []struct {
		name          string
		explicit      string
		secure        bool
		allowedOrigin string
		frontendURL   string
		publicBaseURL string
		want          string
	}{
		{
			name:          "local insecure defaults to Lax",
			secure:        false,
			allowedOrigin: "http://localhost:5173",
			frontendURL:   "http://localhost:5173",
			publicBaseURL: "http://localhost:3000",
			want:          "Lax",
		},
		{
			name:          "cross-site HTTPS auto-selects None",
			secure:        true,
			allowedOrigin: "https://biblio-talk.vercel.app",
			frontendURL:   "https://biblio-talk.vercel.app",
			publicBaseURL: "https://biblio-talk-api.up.railway.app",
			want:          "None",
		},
		{
			name:          "same-site HTTPS auto-selects Lax",
			secure:        true,
			allowedOrigin: "https://bibliotalk.com.br",
			frontendURL:   "https://bibliotalk.com.br",
			publicBaseURL: "https://bibliotalk.com.br",
			want:          "Lax",
		},
		{
			name:          "explicit None without Secure falls back to Lax",
			explicit:      "None",
			secure:        false,
			allowedOrigin: "http://localhost:5173",
			frontendURL:   "http://localhost:5173",
			publicBaseURL: "http://localhost:3000",
			want:          "Lax",
		},
		{
			name:          "explicit None with Secure returns None",
			explicit:      "none",
			secure:        true,
			allowedOrigin: "https://bibliotalk.com.br",
			frontendURL:   "https://bibliotalk.com.br",
			publicBaseURL: "https://bibliotalk.com.br",
			want:          "None",
		},
		{
			name:          "explicit Strict returns Strict",
			explicit:      "strict",
			secure:        true,
			allowedOrigin: "https://biblio-talk.vercel.app",
			frontendURL:   "https://biblio-talk.vercel.app",
			publicBaseURL: "https://biblio-talk-api.up.railway.app",
			want:          "Strict",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := resolveRefreshCookieSameSite(tc.explicit, tc.secure, tc.allowedOrigin, tc.frontendURL, tc.publicBaseURL)
			if got != tc.want {
				t.Fatalf("resolveRefreshCookieSameSite() = %q, want %q", got, tc.want)
			}
		})
	}
}
