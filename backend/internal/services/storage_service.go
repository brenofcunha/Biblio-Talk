package services

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var ErrMediaStorageFailed = errors.New("falha no serviço de armazenamento de mídia")

const (
	maxCoverUploadBytes = 2 * 1024 * 1024 // 2 MB
	maxNoteImageBytes   = 5 * 1024 * 1024 // 5 MB
	minValidImageBytes  = 512
)

// SupabaseStorageService manages object uploads to Supabase Storage buckets via REST API.
type SupabaseStorageService struct {
	baseURL         string
	serviceRoleKey  string
	coversBucket    string
	notesBucket     string
	userMediaBucket string
	localPublicBase string
	http            *http.Client
}

func NewSupabaseStorageService(baseURL, serviceRoleKey, coversBucket, notesBucket string) *SupabaseStorageService {
	if strings.TrimSpace(coversBucket) == "" {
		coversBucket = "book-covers"
	}
	if strings.TrimSpace(notesBucket) == "" {
		notesBucket = "note-attachments"
	}
	return &SupabaseStorageService{
		baseURL:         strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		serviceRoleKey:  strings.TrimSpace(serviceRoleKey),
		coversBucket:    strings.TrimSpace(coversBucket),
		notesBucket:     strings.TrimSpace(notesBucket),
		userMediaBucket: "user-media",
		localPublicBase: "http://localhost:3000",
		http:            &http.Client{Timeout: 10 * time.Second},
	}
}

func (s *SupabaseStorageService) WithUserMedia(bucket, localPublicBase string) *SupabaseStorageService {
	if strings.TrimSpace(bucket) != "" {
		s.userMediaBucket = strings.TrimSpace(bucket)
	}
	if strings.TrimSpace(localPublicBase) != "" {
		s.localPublicBase = strings.TrimRight(strings.TrimSpace(localPublicBase), "/")
	}
	return s
}

func (s *SupabaseStorageService) UserMediaBucket() string {
	if s == nil || s.userMediaBucket == "" {
		return "user-media"
	}
	return s.userMediaBucket
}

func (s *SupabaseStorageService) StorageMode() string {
	if s.IsConfigured() {
		return "supabase"
	}
	return "local"
}

// UploadUserMedia stores avatar/banner WebP/PNG/JPEG in Supabase Storage (user-media bucket)
// or falls back to local disk under ./uploads/user-media when Supabase Storage is not configured.
func (s *SupabaseStorageService) UploadUserMedia(ctx context.Context, userID, kind, contentType string, data []byte) (string, error) {
	if kind != "avatar" && kind != "banner" {
		return "", fmt.Errorf("tipo de mídia inválido")
	}
	ext, ok := extensionForImageContentType(contentType)
	if !ok {
		return "", fmt.Errorf("formato de imagem não suportado")
	}
	objectPath := fmt.Sprintf("%s/%s%s", userID, kind, ext)
	cacheBust := fmt.Sprintf("?t=%d", time.Now().UnixMilli())

	if s.IsConfigured() {
		publicURL, err := s.UploadObject(ctx, s.UserMediaBucket(), objectPath, contentType, data)
		if err != nil {
			if strings.Contains(strings.ToLower(err.Error()), "bucket") || strings.Contains(err.Error(), "(404)") {
				return "", fmt.Errorf("%w: bucket %q indisponível no Supabase Storage (execute supabase_storage_setup.sql): %v", ErrMediaStorageFailed, s.UserMediaBucket(), err)
			}
			return "", fmt.Errorf("%w: %v", ErrMediaStorageFailed, err)
		}
		return publicURL + cacheBust, nil
	}

	// Local fallback for development without Supabase Storage
	localDir := filepath.Join("uploads", s.UserMediaBucket(), userID)
	if err := os.MkdirAll(localDir, 0o755); err != nil {
		return "", fmt.Errorf("%w: falha ao criar diretório local de mídia: %v", ErrMediaStorageFailed, err)
	}
	localFile := filepath.Join(localDir, kind+ext)
	if err := os.WriteFile(localFile, data, 0o644); err != nil {
		return "", fmt.Errorf("%w: falha ao salvar imagem localmente: %v", ErrMediaStorageFailed, err)
	}
	return fmt.Sprintf("%s/uploads/%s/%s%s", s.localPublicBase, s.UserMediaBucket(), objectPath, cacheBust), nil
}

// UploadBugScreenshot stores a bug screenshot in Supabase Storage (or local ./uploads/bug-reports in dev).
func (s *SupabaseStorageService) UploadBugScreenshot(ctx context.Context, userID, reportID, contentType string, data []byte) (string, string, error) {
	ext, ok := extensionForImageContentType(contentType)
	if !ok {
		return "", "", fmt.Errorf("formato de imagem não suportado")
	}
	objectPath := fmt.Sprintf("bug-reports/%s/%s%s", userID, reportID, ext)
	if s.IsConfigured() {
		publicURL, err := s.UploadObject(ctx, s.UserMediaBucket(), objectPath, contentType, data)
		if err != nil {
			return "", "", err
		}
		return publicURL, objectPath, nil
	}
	localDir := filepath.Join("uploads", "bug-reports", userID)
	if err := os.MkdirAll(localDir, 0o755); err != nil {
		return "", "", fmt.Errorf("falha ao criar diretório local de capturas: %w", err)
	}
	localFile := filepath.Join(localDir, reportID+ext)
	if err := os.WriteFile(localFile, data, 0o644); err != nil {
		return "", "", fmt.Errorf("falha ao salvar captura localmente: %w", err)
	}
	return fmt.Sprintf("%s/uploads/%s", s.localPublicBase, objectPath), objectPath, nil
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

// MirrorRemoteImage downloads a remote image, validates it (rejecting 1x1 placeholders),
// and stores it in Supabase Storage (or local ./uploads/{bucket} when Supabase Storage is not configured).
func (s *SupabaseStorageService) MirrorRemoteImage(ctx context.Context, bucket, basePathWithoutExt, remoteURL string) (string, string, error) {
	normalized := NormalizeCoverURL(remoteURL)
	if normalized == "" {
		return "", "", fmt.Errorf("url de imagem vazia")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, normalized, nil)
	if err != nil {
		return "", "", err
	}
	req.Header.Set("User-Agent", "Biblio-Talk/1.0 (+https://biblio-talk.vercel.app)")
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
	// Reject tiny 1x1 transparent GIFs / error placeholders (< 1 KB)
	if len(data) < 1024 || len(data) > maxCoverUploadBytes {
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
	if s.IsConfigured() {
		publicURL, err := s.UploadObject(ctx, bucket, objectPath, ct, data)
		if err != nil {
			return "", "", err
		}
		return publicURL, objectPath, nil
	}

	// Local fallback for development without Supabase Storage
	localDir := filepath.Join("uploads", bucket)
	if err := os.MkdirAll(localDir, 0o755); err != nil {
		return "", "", fmt.Errorf("falha ao criar diretório local de capas: %w", err)
	}
	localFile := filepath.Join(localDir, filepath.Base(objectPath))
	if err := os.WriteFile(localFile, data, 0o644); err != nil {
		return "", "", fmt.Errorf("falha ao salvar capa localmente: %w", err)
	}
	return fmt.Sprintf("%s/uploads/%s/%s", s.localPublicBase, bucket, objectPath), objectPath, nil
}

// UploadBookCover stores a manually uploaded book cover in Supabase Storage (or local ./uploads/book-covers in dev).
func (s *SupabaseStorageService) UploadBookCover(ctx context.Context, bookID, contentType string, data []byte) (string, string, error) {
	ext, ok := extensionForImageContentType(contentType)
	if !ok {
		return "", "", fmt.Errorf("formato de imagem não suportado")
	}
	objectPath := bookID + ext
	cacheBust := fmt.Sprintf("?t=%d", time.Now().UnixMilli())
	bucket := s.CoversBucket()

	if s.IsConfigured() {
		publicURL, err := s.UploadObject(ctx, bucket, objectPath, contentType, data)
		if err != nil {
			return "", "", err
		}
		return publicURL + cacheBust, objectPath, nil
	}

	localDir := filepath.Join("uploads", bucket)
	if err := os.MkdirAll(localDir, 0o755); err != nil {
		return "", "", fmt.Errorf("falha ao criar diretório local de capas: %w", err)
	}
	localFile := filepath.Join(localDir, objectPath)
	if err := os.WriteFile(localFile, data, 0o644); err != nil {
		return "", "", fmt.Errorf("falha ao salvar capa localmente: %w", err)
	}
	return fmt.Sprintf("%s/uploads/%s/%s%s", s.localPublicBase, bucket, objectPath, cacheBust), objectPath, nil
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
