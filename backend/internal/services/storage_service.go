package services

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const (
	maxCoverUploadBytes = 2 * 1024 * 1024 // 2 MB
	maxNoteImageBytes   = 5 * 1024 * 1024 // 5 MB
	minValidImageBytes  = 512
)

// SupabaseStorageService manages object uploads to Supabase Storage buckets via REST API.
type SupabaseStorageService struct {
	baseURL        string
	serviceRoleKey string
	coversBucket   string
	notesBucket    string
	http           *http.Client
}

func NewSupabaseStorageService(baseURL, serviceRoleKey, coversBucket, notesBucket string) *SupabaseStorageService {
	if strings.TrimSpace(coversBucket) == "" {
		coversBucket = "book-covers"
	}
	if strings.TrimSpace(notesBucket) == "" {
		notesBucket = "note-attachments"
	}
	return &SupabaseStorageService{
		baseURL:        strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		serviceRoleKey: strings.TrimSpace(serviceRoleKey),
		coversBucket:   strings.TrimSpace(coversBucket),
		notesBucket:    strings.TrimSpace(notesBucket),
		http:           &http.Client{Timeout: 10 * time.Second},
	}
}

func (s *SupabaseStorageService) IsConfigured() bool {
	return s != nil && s.baseURL != "" && s.serviceRoleKey != ""
}

func (s *SupabaseStorageService) CoversBucket() string {
	if s == nil || s.coversBucket == "" {
		return "book-covers"
	}
	return s.coversBucket
}

func (s *SupabaseStorageService) NotesBucket() string {
	if s == nil || s.notesBucket == "" {
		return "note-attachments"
	}
	return s.notesBucket
}

func (s *SupabaseStorageService) PublicURL(bucket, objectPath string) string {
	cleanPath := strings.TrimLeft(objectPath, "/")
	return fmt.Sprintf("%s/storage/v1/object/public/%s/%s", s.baseURL, bucket, cleanPath)
}

func (s *SupabaseStorageService) UploadObject(ctx context.Context, bucket, objectPath, contentType string, data []byte) (string, error) {
	if !s.IsConfigured() {
		return "", fmt.Errorf("supabase storage não configurado")
	}
	cleanPath := strings.TrimLeft(objectPath, "/")
	endpoint := fmt.Sprintf("%s/storage/v1/object/%s/%s", s.baseURL, bucket, cleanPath)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Bearer "+s.serviceRoleKey)
	req.Header.Set("apikey", s.serviceRoleKey)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("x-upsert", "true")

	resp, err := s.http.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return "", fmt.Errorf("falha ao enviar imagem ao storage (%d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}
	return s.PublicURL(bucket, cleanPath), nil
}

func (s *SupabaseStorageService) DeleteObject(ctx context.Context, bucket, objectPath string) error {
	if !s.IsConfigured() || strings.TrimSpace(objectPath) == "" {
		return nil
	}
	cleanPath := strings.TrimLeft(objectPath, "/")
	endpoint := fmt.Sprintf("%s/storage/v1/object/%s/%s", s.baseURL, bucket, cleanPath)
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, endpoint, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+s.serviceRoleKey)
	req.Header.Set("apikey", s.serviceRoleKey)

	resp, err := s.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 && resp.StatusCode != http.StatusNotFound {
		return fmt.Errorf("falha ao remover imagem do storage (%d)", resp.StatusCode)
	}
	return nil
}

// MirrorRemoteImage downloads a remote image, validates it, and stores it in the configured Supabase bucket.
func (s *SupabaseStorageService) MirrorRemoteImage(ctx context.Context, bucket, basePathWithoutExt, remoteURL string) (string, string, error) {
	if !s.IsConfigured() {
		return "", "", fmt.Errorf("supabase storage não configurado")
	}
	normalized := NormalizeCoverURL(remoteURL)
	if normalized == "" {
		return "", "", fmt.Errorf("url de imagem vazia")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, normalized, nil)
	if err != nil {
		return "", "", err
	}
	resp, err := s.http.Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", "", fmt.Errorf("imagem remota retornou status %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxCoverUploadBytes+1))
	if err != nil {
		return "", "", err
	}
	if len(data) < minValidImageBytes || len(data) > maxCoverUploadBytes {
		return "", "", fmt.Errorf("tamanho de imagem inválido (%d bytes)", len(data))
	}
	ct := resp.Header.Get("Content-Type")
	if idx := strings.Index(ct, ";"); idx > 0 {
		ct = strings.TrimSpace(ct[:idx])
	}
	if !strings.HasPrefix(ct, "image/") {
		ct = http.DetectContentType(data)
	}
	ext, ok := extensionForImageContentType(ct)
	if !ok {
		return "", "", fmt.Errorf("tipo de imagem não suportado: %s", ct)
	}
	objectPath := strings.TrimLeft(basePathWithoutExt, "/") + ext
	publicURL, err := s.UploadObject(ctx, bucket, objectPath, ct, data)
	if err != nil {
		return "", "", err
	}
	return publicURL, objectPath, nil
}

func NormalizeCoverURL(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if strings.HasPrefix(trimmed, "http://") {
		trimmed = "https://" + strings.TrimPrefix(trimmed, "http://")
	}
	trimmed = strings.ReplaceAll(trimmed, "&edge=curl", "")
	return trimmed
}

func extensionForImageContentType(contentType string) (string, bool) {
	switch strings.ToLower(strings.TrimSpace(contentType)) {
	case "image/webp":
		return ".webp", true
	case "image/jpeg", "image/jpg":
		return ".jpg", true
	case "image/png":
		return ".png", true
	default:
		return "", false
	}
}
