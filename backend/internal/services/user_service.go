package services

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"lume_api/internal/models"
	"lume_api/internal/repositories"
)

var (
	ErrInvalidProfile     = errors.New("dados de perfil inválidos")
	ErrInvalidPrivacy     = errors.New("configuração de privacidade inválida")
	ErrInvalidConsent     = errors.New("consentimento inválido")
	ErrInvalidChallenge   = errors.New("desafio anual inválido")
	ErrSelfFollow         = errors.New("não é possível seguir a própria conta")
	ErrSocialUserNotFound = errors.New("usuário não encontrado")
)

var allowedAccentColors = map[string]bool{
	"#163A28": true,
	"#9C4A33": true,
	"#1E3A5F": true,
	"#8C6D2E": true,
	"#5B2C4A": true,
}

type UserService struct {
	users   *repositories.UserRepository
	stats   *repositories.StatsRepository
	storage *SupabaseStorageService
}

func NewUserService(users *repositories.UserRepository, stats *repositories.StatsRepository) *UserService {
	return &UserService{users: users, stats: stats}
}

func (s *UserService) WithStorage(storage *SupabaseStorageService) *UserService {
	s.storage = storage
	return s
}

func (s *UserService) GetPublicProfile(ctx context.Context, username string, year int) (map[string]interface{}, error) {
	return s.GetPublicProfileForViewer(ctx, "", username, year)
}

func (s *UserService) GetPublicProfileForViewer(ctx context.Context, viewerID, username string, year int) (map[string]interface{}, error) {
	user, err := s.users.FindByUsername(ctx, strings.TrimPrefix(strings.TrimSpace(username), "@"))
	if err != nil {
		return nil, err
	}
	isOwner := viewerID != "" && viewerID == user.ID
	isFollowing := false
	if !isOwner && viewerID != "" {
		isFollowing, _ = s.users.IsFollowing(ctx, viewerID, user.ID)
	}
	canViewFull := isOwner || user.IsPublic || isFollowing

	followers, following, _ := s.users.GetFollowCounts(ctx, user.ID)
	booksRead, publicNotesCount, _ := s.users.CountProfileMetrics(ctx, user.ID)

	profile := map[string]interface{}{
		"id":               user.ID,
		"username":         user.Username,
		"displayName":      effectiveDisplayName(user),
		"bio":              user.Bio,
		"avatarUrl":        user.AvatarURL,
		"bannerUrl":        user.BannerURL,
		"accentColor":      user.AccentColor,
		"location":         user.Location,
		"favoriteGenres":   user.FavoriteGenres,
		"isPublic":         user.IsPublic,
		"showActivity":     user.ShowActivity,
		"showNotes":        user.ShowNotes,
		"showAnnualGoal":   user.ShowAnnualGoal,
		"isOwner":          isOwner,
		"isFollowing":      isFollowing,
		"canViewFull":      canViewFull,
		"followersCount":   followers,
		"followingCount":   following,
		"booksReadCount":   booksRead,
		"publicNotesCount": publicNotesCount,
		"createdAt":        user.CreatedAt,
	}

	if !canViewFull {
        if viewerID!=""{
            pending,err:=s.users.HasPending(ctx,viewerID,user.ID)
            if err!=nil{return nil,err}
            profile["followRequested"]=pending
        }
        for _,k:=range []string{"bio","location","favoriteGenres","bannerUrl","booksReadCount","publicNotesCount","showActivity","showNotes","showAnnualGoal","createdAt"}{delete(profile,k)}
		return profile, nil
	}

	privacy,privacyErr:=s.users.GetPrivacy(ctx,user.ID)
    // Pinned showcase books
	pinnedIDs := user.PinnedBookIDs
	if len(pinnedIDs) == 0 && len(user.Top4BookIDs) > 0 {
		pinnedIDs = user.Top4BookIDs
	}
	if !isOwner && (privacyErr!=nil || privacy.Favorites!="public"){pinnedIDs=nil}
    pinnedBooks, err := s.users.ListBooksByIDsOrdered(ctx, pinnedIDs)
	if err == nil {
		profile["pinnedBooks"] = pinnedBooks
	} else {
		profile["pinnedBooks"] = []models.Book{}
	}

	// Full shelf (and currently reading derived from shelf)
	shelfBooks, err := s.users.ListUserShelfBooks(ctx, user.ID, 100)
	if err != nil {
		shelfBooks = []map[string]interface{}{}
	}
	if !isOwner && (privacyErr!=nil || privacy.Shelf!="public"){shelfBooks=nil}
    profile["shelf"] = shelfBooks

	if user.ShowActivity || isOwner {
		currentlyReading := []map[string]interface{}{}
		for _, sb := range shelfBooks {
			if sb["status"] == "reading" {
				currentlyReading = append(currentlyReading, sb)
			}
		}
		profile["currentlyReading"] = currentlyReading
		if s.stats != nil {
			if stats, err := s.stats.GetYearStats(ctx, user.Username, year); err == nil {
				profile["stats"] = stats
			}
		}
	}

	if user.ShowAnnualGoal || isOwner {
		if ch, err := s.users.GetUserAnnualChallengeRaw(ctx, user.ID, year); err == nil && ch != nil {
			profile["annualChallenge"] = ch
		}
	}

	if !isOwner && viewerID != "" && privacyErr==nil && privacy.Shelf=="public" {
		if common, err := s.users.ListCommonShelfBooks(ctx, viewerID, user.ID, 12); err == nil {
			profile["commonBooks"] = common
		} else {
			profile["commonBooks"] = []models.Book{}
		}
	} else {
		profile["commonBooks"] = []models.Book{}
	}

	if user.ShowNotes || isOwner {
		if notes, err := s.users.ListVisibleUserNotes(ctx, viewerID, user.ID, isFollowing || isOwner, 50); err == nil {
			profile["publicNotes"] = notes
		} else {
			profile["publicNotes"] = []map[string]interface{}{}
		}
	} else {
		profile["publicNotes"] = []map[string]interface{}{}
	}

	return profile, nil
}

func (s *UserService) GetMyProfile(ctx context.Context, userID string, year int) (map[string]interface{}, error) {
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	stats, err := s.stats.GetYearStats(ctx, user.Username, year)
	if err != nil {
		return nil, err
	}
	profile := userProfileData(user, true)
	if followers, following, err := s.users.GetFollowCounts(ctx, user.ID); err == nil {
		profile["followersCount"] = followers
		profile["followingCount"] = following
	}
	profile["stats"] = stats
	privacy, err := s.users.GetPrivacy(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	profile["privacy"] = privacy
	return profile, nil
}

func (s *UserService) GetBasicProfile(ctx context.Context, userID string) (map[string]interface{}, error) {
	user, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	return userProfileData(user, true), nil
}

func (s *UserService) UpdateMe(ctx context.Context, userID string, bio, avatarURL *string, top4 []string) error {
	if err := validateFavorites(top4); err != nil {
		return err
	}
	return s.users.UpdateMe(ctx, userID, bio, avatarURL, top4)
}

func (s *UserService) UpdateProfile(ctx context.Context, userID string, profile models.User) error {
	if len([]rune(profile.DisplayName)) > 80 || stringLength(profile.Bio) > 500 ||
		stringLength(profile.AvatarURL) > 2048 || stringLength(profile.BannerURL) > 2048 ||
		stringLength(profile.Location) > 120 {
		return fmt.Errorf("%w: displayName até 80, bio até 500, URL até 2048 e location até 120 caracteres", ErrInvalidProfile)
	}
	if err := ValidateMediaReference(profile.AvatarURL); err != nil {
		return fmt.Errorf("%w: avatarUrl inválido (%v)", ErrInvalidProfile, err)
	}
	if err := ValidateMediaReference(profile.BannerURL); err != nil {
		return fmt.Errorf("%w: bannerUrl inválido (%v)", ErrInvalidProfile, err)
	}

	current, err := s.users.FindByID(ctx, userID)
	if err != nil {
		return err
	}

	accent := strings.ToUpper(strings.TrimSpace(profile.AccentColor))
	if accent == "" {
		accent = current.AccentColor
	}
	if !allowedAccentColors[accent] {
		return fmt.Errorf("%w: accentColor não permitido", ErrInvalidProfile)
	}

	genres, err := validateFavoriteGenres(profile.FavoriteGenres)
	if err != nil {
		return err
	}

	pinnedIDs := profile.PinnedBookIDs
	if pinnedIDs == nil {
		pinnedIDs = current.PinnedBookIDs
	}
	if err := validateFavorites(pinnedIDs); err != nil {
		return err
	}

	if profile.Bio != nil {
		value := strings.TrimSpace(*profile.Bio)
		profile.Bio = &value
	}
	if profile.Location != nil {
		value := strings.TrimSpace(*profile.Location)
		profile.Location = &value
	}

	updated := models.User{
		DisplayName:    strings.TrimSpace(profile.DisplayName),
		Bio:            profile.Bio,
		AvatarURL:      normalizeOptionalString(profile.AvatarURL),
		BannerURL:      normalizeOptionalString(profile.BannerURL),
		AccentColor:    accent,
		Location:       profile.Location,
		FavoriteGenres: genres,
		PinnedBookIDs:  pinnedIDs,
		IsPublic:       profile.IsPublic,
		ShowActivity:   profile.ShowActivity,
		ShowNotes:      profile.ShowNotes,
		ShowAnnualGoal: profile.ShowAnnualGoal,
	}

	return s.users.UpdateProfileFull(ctx, userID, updated)
}

func (s *UserService) UploadUserMedia(ctx context.Context, userID, kind, contentType string, data []byte) (string, error) {
	if kind != "avatar" && kind != "banner" {
		return "", fmt.Errorf("%w: kind deve ser avatar ou banner", ErrInvalidProfile)
	}
	if len(data) < minValidImageBytes || len(data) > maxNoteImageBytes {
		return "", fmt.Errorf("%w: envie uma imagem PNG, JPEG ou WebP de até 5 MB", ErrInvalidProfile)
	}
	ct := strings.TrimSpace(contentType)
	if idx := strings.Index(ct, ";"); idx > 0 {
		ct = strings.TrimSpace(ct[:idx])
	}
	if !strings.HasPrefix(ct, "image/") {
		ct = http.DetectContentType(data)
	}
	if _, ok := extensionForImageContentType(ct); !ok {
		return "", fmt.Errorf("%w: formato de imagem não suportado", ErrInvalidProfile)
	}
	storage := s.storage
	if storage == nil {
		storage = NewSupabaseStorageService("", "", "", "")
	}
	publicURL, err := storage.UploadUserMedia(ctx, userID, kind, ct, data)
	if err != nil {
		return "", err
	}
	if err := s.users.UpdateUserMediaURL(ctx, userID, kind, publicURL); err != nil {
		return "", err
	}
	return publicURL, nil
}

func (s *UserService) UpdatePrivacy(ctx context.Context, userID string, settings models.PrivacySettings) error {
	for _, value := range []string{
		settings.Profile, settings.Diary, settings.Progress, settings.Shelf,
		settings.Notes, settings.Comments, settings.Lists, settings.Stats, settings.Favorites,
	} {
		if value != "public" && value != "private" {
			return ErrInvalidPrivacy
		}
	}
	return s.users.UpdatePrivacy(ctx, userID, settings)
}

func (s *UserService) CanView(ctx context.Context, username, resource string) (bool, error) {
	return s.CanViewForViewer(ctx, "", username, resource)
}

func (s *UserService) CanViewForViewer(ctx context.Context, viewerID, username, resource string) (bool, error) {
	return s.users.CanViewForViewer(ctx, viewerID, username, resource)
}

func (s *UserService) CanViewByID(ctx context.Context, userID, resource string) (bool, error) {
	profileVisible, err := s.users.CanViewByID(ctx, userID, "profile")
	if err != nil || !profileVisible {
		return profileVisible, err
	}
	return s.users.CanViewByID(ctx, userID, resource)
}

func (s *UserService) CanViewerSeeSocialList(ctx context.Context, viewerID, targetIDOrUsername string) (string, bool, error) {
	target, err := s.resolveUserByIDOrUsername(ctx, targetIDOrUsername)
	if err != nil {
		return "", false, err
	}
	if viewerID != "" && viewerID == target.ID {
		return target.ID, true, nil
	}
	if target.IsPublic {
		return target.ID, true, nil
	}
	if viewerID != "" {
		following, err := s.users.IsFollowing(ctx, viewerID, target.ID)
		if err != nil {
			return target.ID, false, err
		}
		return target.ID, following, nil
	}
	return target.ID, false, nil
}

func (s *UserService) resolveUserByIDOrUsername(ctx context.Context, idOrUsername string) (*models.User, error) {
	if s.users == nil {
		return nil, ErrSocialUserNotFound
	}
	trimmed := strings.TrimPrefix(strings.TrimSpace(idOrUsername), "@")
	if trimmed == "" {
		return nil, ErrSocialUserNotFound
	}
	if parsed, err := uuid.Parse(trimmed); err == nil {
		user, err := s.users.FindByID(ctx, parsed.String())
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrSocialUserNotFound
		}
		return user, err
	}
	user, err := s.users.FindByUsername(ctx, trimmed)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrSocialUserNotFound
	}
	return user, err
}

func (s *UserService) Follow(ctx context.Context, followerID, followingIDOrUsername string) (bool, error) {
	follower, err := uuid.Parse(followerID)
	if err != nil {
		return false, ErrSocialUserNotFound
	}
	if parsedTarget, err := uuid.Parse(followingIDOrUsername); err == nil && follower == parsedTarget {
		return false, ErrSelfFollow
	}
	user, err := s.resolveUserByIDOrUsername(ctx, followingIDOrUsername)
	if err != nil {
		return false, err
	}
	if follower.String() == user.ID {
		return false, ErrSelfFollow
	}
	return s.users.Follow(ctx, follower.String(), user.ID)
}

func (s *UserService) FollowWithCounts(ctx context.Context, followerID, followingIDOrUsername string) (bool, int, int, error) {
	follower, err := uuid.Parse(followerID)
	if err != nil {
		return false, 0, 0, ErrSocialUserNotFound
	}
	if parsedTarget, err := uuid.Parse(followingIDOrUsername); err == nil && follower == parsedTarget {
		return false, 0, 0, ErrSelfFollow
	}
	user, err := s.resolveUserByIDOrUsername(ctx, followingIDOrUsername)
	if err != nil {
		return false, 0, 0, err
	}
	if follower.String() == user.ID {
		return false, 0, 0, ErrSelfFollow
	}
	created, err := s.users.Follow(ctx, follower.String(), user.ID)
	if err != nil {
		return false, 0, 0, err
	}
	followers, following, _ := s.users.GetFollowCounts(ctx, user.ID)
	return created, followers, following, nil
}

func (s *UserService) Unfollow(ctx context.Context, followerID, followingIDOrUsername string) (bool, error) {
	follower, err := uuid.Parse(followerID)
	if err != nil {
		return false, ErrSocialUserNotFound
	}
	if parsedTarget, err := uuid.Parse(followingIDOrUsername); err == nil && follower == parsedTarget {
		return false, ErrSelfFollow
	}
	user, err := s.resolveUserByIDOrUsername(ctx, followingIDOrUsername)
	if err != nil {
		return false, err
	}
	if follower.String() == user.ID {
		return false, ErrSelfFollow
	}
	return s.users.Unfollow(ctx, follower.String(), user.ID)
}

func (s *UserService) UnfollowWithCounts(ctx context.Context, followerID, followingIDOrUsername string) (bool, int, int, error) {
	follower, err := uuid.Parse(followerID)
	if err != nil {
		return false, 0, 0, ErrSocialUserNotFound
	}
	if parsedTarget, err := uuid.Parse(followingIDOrUsername); err == nil && follower == parsedTarget {
		return false, 0, 0, ErrSelfFollow
	}
	user, err := s.resolveUserByIDOrUsername(ctx, followingIDOrUsername)
	if err != nil {
		return false, 0, 0, err
	}
	if follower.String() == user.ID {
		return false, 0, 0, ErrSelfFollow
	}
	removed, err := s.users.Unfollow(ctx, follower.String(), user.ID)
	if err != nil {
		return false, 0, 0, err
	}
	followers, following, _ := s.users.GetFollowCounts(ctx, user.ID)
	return removed, followers, following, nil
}

func (s *UserService) UpdateFavorites(ctx context.Context, userID string, bookIDs []string) error {
	if err := validateFavorites(bookIDs); err != nil {
		return err
	}
	return s.users.UpdateFavorites(ctx, userID, bookIDs)
}

func (s *UserService) PublicFavorites(ctx context.Context, username string) ([]models.Book, error) {
	canView, err := s.users.CanView(ctx, username, "profile")
	if err != nil {
		return nil, err
	}
	if !canView {
		return nil, pgx.ErrNoRows
	}
	canView, err = s.users.CanView(ctx, username, "favorites")
	if err != nil {
		return nil, err
	}
	if !canView {
		return nil, pgx.ErrNoRows
	}
	return s.users.ListPublicFavorites(ctx, username)
}

func (s *UserService) PublicLists(ctx context.Context, username string) ([]models.List, error) {
	canView, err := s.users.CanView(ctx, username, "profile")
	if err != nil {
		return nil, err
	}
	if !canView {
		return nil, pgx.ErrNoRows
	}
	canView, err = s.users.CanView(ctx, username, "lists")
	if err != nil {
		return nil, err
	}
	if !canView {
		return nil, pgx.ErrNoRows
	}
	return s.users.ListPublicLists(ctx, username)
}

func (s *UserService) SaveAnnualChallenge(ctx context.Context, userID string, challenge models.AnnualChallenge) error {
	currentYear := time.Now().Year()
	if challenge.Year < 2000 || challenge.Year > currentYear+1 || challenge.TargetBooks < 1 || challenge.TargetBooks > 1000 {
		return ErrInvalidChallenge
	}
	return s.users.UpsertAnnualChallenge(ctx, userID, challenge)
}

func (s *UserService) PublicAnnualChallenge(ctx context.Context, username string, year int) (models.AnnualChallenge, error) {
	if year < 2000 || year > 2100 {
		return models.AnnualChallenge{}, ErrInvalidChallenge
	}
	canView, err := s.users.CanView(ctx, username, "profile")
	if err != nil {
		return models.AnnualChallenge{}, err
	}
	if !canView {
		return models.AnnualChallenge{}, pgx.ErrNoRows
	}
	return s.users.GetPublicAnnualChallenge(ctx, username, year)
}

func (s *UserService) RecordConsent(ctx context.Context, userID string, consent models.Consent) (*models.Consent, error) {
	if consent.ConsentType != "terms_of_service" && consent.ConsentType != "privacy_policy" && consent.ConsentType != "marketing" {
		return nil, ErrInvalidConsent
	}
	if strings.TrimSpace(consent.Version) == "" || len(consent.Version) > 64 {
		return nil, ErrInvalidConsent
	}
	return s.users.RecordConsent(ctx, userID, consent)
}

func (s *UserService) Export(ctx context.Context, userID string) (map[string]interface{}, error) {
	data, err := s.users.ExportUserData(ctx, userID)
	if err != nil {
		return nil, err
	}
	return map[string]interface{}{
		"exportedAt": time.Now().UTC(),
		"data":       data,
	}, nil
}

func (s *UserService) DeleteAccount(ctx context.Context, userID string) error {
	return s.users.DeleteAccount(ctx, userID)
}

func (s *UserService) SearchUsers(ctx context.Context, viewerID, query string, limit int) ([]map[string]interface{}, error) {
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	return s.users.SearchUsers(ctx, viewerID, query, limit)
}

func effectiveDisplayName(user *models.User) string {
	if strings.TrimSpace(user.DisplayName) != "" {
		return user.DisplayName
	}
	return user.Username
}

func userProfileData(user *models.User, includeEmail bool) map[string]interface{} {
	pinned := user.PinnedBookIDs
	if len(pinned) == 0 && len(user.Top4BookIDs) > 0 {
		pinned = user.Top4BookIDs
	}
	data := map[string]interface{}{
		"id":             user.ID,
		"username":       user.Username,
		"displayName":    effectiveDisplayName(user),
		"bio":            user.Bio,
		"avatarUrl":      user.AvatarURL,
		"bannerUrl":      user.BannerURL,
		"accentColor":    user.AccentColor,
		"location":       user.Location,
		"favoriteGenres": user.FavoriteGenres,
		"pinnedBookIds":  pinned,
		"top4BookIds":    user.Top4BookIDs,
		"isPublic":       user.IsPublic,
		"showActivity":   user.ShowActivity,
		"showNotes":      user.ShowNotes,
		"showAnnualGoal": user.ShowAnnualGoal,
		"createdAt":      user.CreatedAt,
	}
	if includeEmail {
		data["email"] = user.Email
		role := user.Role
		if strings.TrimSpace(role) == "" {
			role = "user"
		}
		data["role"] = role
	}
	return data
}

func ValidateMediaReference(value *string) error {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	if strings.HasPrefix(trimmed, "preset:") {
		slug := strings.TrimPrefix(trimmed, "preset:")
		if len(slug) < 2 || len(slug) > 64 {
			return errors.New("identificador de preset inválido")
		}
		for _, r := range slug {
			if !((r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' || r == '_') {
				return errors.New("caractere inválido no preset")
			}
		}
		return nil
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return errors.New("use uma URL http(s) válida ou um preset:")
	}
	return nil
}

func validateFavoriteGenres(genres []string) ([]string, error) {
	if len(genres) > 5 {
		return nil, fmt.Errorf("%w: selecione no máximo 5 gêneros favoritos", ErrInvalidProfile)
	}
	out := make([]string, 0, len(genres))
	seen := make(map[string]struct{}, len(genres))
	for _, raw := range genres {
		trimmed := strings.TrimSpace(raw)
		if trimmed == "" {
			continue
		}
		if len([]rune(trimmed)) > 40 {
			return nil, fmt.Errorf("%w: nome de gênero muito longo", ErrInvalidProfile)
		}
		key := strings.ToLower(trimmed)
		if _, ok := seen[key]; !ok {
			seen[key] = struct{}{}
			out = append(out, trimmed)
		}
	}
	return out, nil
}

func normalizeOptionalString(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func stringLength(value *string) int {
	if value == nil {
		return 0
	}
	return len([]rune(*value))
}

func validateFavorites(bookIDs []string) error {
	if len(bookIDs) > 4 {
		return fmt.Errorf("%w: selecione no máximo quatro livros", ErrInvalidProfile)
	}
	seen := make(map[string]struct{}, len(bookIDs))
	for _, bookID := range bookIDs {
		id, err := uuid.Parse(bookID)
		if err != nil {
			return fmt.Errorf("%w: identificador de livro inválido", ErrInvalidProfile)
		}
		normalized := id.String()
		if _, exists := seen[normalized]; exists {
			return fmt.Errorf("%w: não repita livros favoritos", ErrInvalidProfile)
		}
		seen[normalized] = struct{}{}
	}
	return nil
}
