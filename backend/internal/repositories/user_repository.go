package repositories

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/models"
)

type UserRepository struct {
	DB *pgxpool.Pool
}

func NewUserRepository(db *pgxpool.Pool) *UserRepository { return &UserRepository{DB: db} }

const userSelectColumns = `id,username,display_name,email,password_hash,bio,avatar_url,banner_url,accent_color,location,
	favorite_genres,ARRAY(SELECT unnest(pinned_book_ids)::text),ARRAY(SELECT unnest(top_4_book_ids)::text),
	is_public,show_activity,show_notes,show_annual_goal,COALESCE(role,'user'),created_at`

func scanUserRow(row pgx.Row) (*models.User, error) {
	u := &models.User{}
	err := row.Scan(
		&u.ID, &u.Username, &u.DisplayName, &u.Email, &u.PasswordHash,
		&u.Bio, &u.AvatarURL, &u.BannerURL, &u.AccentColor, &u.Location,
		&u.FavoriteGenres, &u.PinnedBookIDs, &u.Top4BookIDs,
		&u.IsPublic, &u.ShowActivity, &u.ShowNotes, &u.ShowAnnualGoal, &u.Role, &u.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	if u.FavoriteGenres == nil {
		u.FavoriteGenres = []string{}
	}
	if u.PinnedBookIDs == nil {
		u.PinnedBookIDs = []string{}
	}
	if u.Top4BookIDs == nil {
		u.Top4BookIDs = []string{}
	}
	if strings.TrimSpace(u.AccentColor) == "" {
		u.AccentColor = "#163A28"
	}
	if strings.TrimSpace(u.Role) == "" {
		u.Role = "user"
	}
	return u, nil
}

func (r *UserRepository) Create(ctx context.Context, username, email, passwordHash string) (*models.User, error) {
	id := uuid.NewString()
	q := `INSERT INTO users (id,username,email,password_hash) VALUES ($1,$2,$3,$4) RETURNING ` + userSelectColumns
	return scanUserRow(r.DB.QueryRow(ctx, q, id, username, email, passwordHash))
}

func (r *UserRepository) FindByEmail(ctx context.Context, email string) (*models.User, error) {
	q := `SELECT ` + userSelectColumns + ` FROM users WHERE lower(email)=lower($1)`
	return scanUserRow(r.DB.QueryRow(ctx, q, email))
}

func (r *UserRepository) FindByID(ctx context.Context, id string) (*models.User, error) {
	q := `SELECT ` + userSelectColumns + ` FROM users WHERE id=$1`
	return scanUserRow(r.DB.QueryRow(ctx, q, id))
}

func (r *UserRepository) GetRoleByID(ctx context.Context, id string) (string, error) {
	var role string
	err := r.DB.QueryRow(ctx, `SELECT COALESCE(role,'user') FROM users WHERE id=$1`, id).Scan(&role)
	if err != nil {
		return "", err
	}
	if strings.TrimSpace(role) == "" {
		return "user", nil
	}
	return role, nil
}

func (r *UserRepository) FindByUsername(ctx context.Context, username string) (*models.User, error) {
	q := `SELECT ` + userSelectColumns + ` FROM users WHERE lower(username)=lower($1)`
	return scanUserRow(r.DB.QueryRow(ctx, q, username))
}

func (r *UserRepository) UpdateMe(ctx context.Context, id string, bio, avatarURL *string, top4 []string) error {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var found int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM books WHERE id::text=ANY($1::text[])`, top4).Scan(&found); err != nil {
		return err
	}
	if found != len(top4) {
		return pgx.ErrNoRows
	}
	tag, err := tx.Exec(ctx, `
		UPDATE users
		SET bio=$2, avatar_url=$3,
			top_4_book_ids=ARRAY(SELECT unnest($4::text[])::uuid)
		WHERE id=$1
	`, id, bio, avatarURL, top4)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return tx.Commit(ctx)
}

func (r *UserRepository) UpdateProfileFull(ctx context.Context, userID string, u models.User) error {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	if len(u.PinnedBookIDs) > 0 {
		var found int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM books WHERE id::text=ANY($1::text[])`, u.PinnedBookIDs).Scan(&found); err != nil {
			return err
		}
		if found != len(u.PinnedBookIDs) {
			return pgx.ErrNoRows
		}
	}

	profileVis := "private"
	if u.IsPublic {
		profileVis = "public"
	}
	activityVis := "private"
	if u.ShowActivity {
		activityVis = "public"
	}
	notesVis := "private"
	if u.ShowNotes {
		notesVis = "public"
	}

	tag, err := tx.Exec(ctx, `
		UPDATE users
		SET display_name=$2,
			bio=$3,
			avatar_url=$4,
			banner_url=$5,
			accent_color=$6,
			location=$7,
			favorite_genres=$8::text[],
			pinned_book_ids=ARRAY(SELECT unnest($9::text[])::uuid),
			top_4_book_ids=ARRAY(SELECT unnest($9::text[])::uuid),
			is_public=$10,
			show_activity=$11,
			show_notes=$12,
			show_annual_goal=$13,
			privacy_settings=jsonb_set(
				jsonb_set(
					jsonb_set(
						jsonb_set(COALESCE(privacy_settings, '{}'::jsonb), '{profile}', to_jsonb($14::text)),
						'{diary}', to_jsonb($15::text)
					),
					'{progress}', to_jsonb($15::text)
				),
				'{notes}', to_jsonb($16::text)
			)
		WHERE id=$1
	`, userID, u.DisplayName, u.Bio, u.AvatarURL, u.BannerURL, u.AccentColor, u.Location,
		u.FavoriteGenres, u.PinnedBookIDs, u.IsPublic, u.ShowActivity, u.ShowNotes, u.ShowAnnualGoal,
		profileVis, activityVis, notesVis)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}

	// Keep current-year annual_challenges.is_public aligned when a row exists
	_, _ = tx.Exec(ctx, `UPDATE annual_challenges SET is_public=$2, updated_at=now() WHERE user_id=$1 AND year=$3`, userID, u.ShowAnnualGoal, time.Now().Year())

	return tx.Commit(ctx)
}

func (r *UserRepository) UpdateUserMediaURL(ctx context.Context, userID, kind, url string) error {
	var q string
	if kind == "banner" {
		q = `UPDATE users SET banner_url=$2 WHERE id=$1`
	} else {
		q = `UPDATE users SET avatar_url=$2 WHERE id=$1`
	}
	tag, err := r.DB.Exec(ctx, q, userID, url)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *UserRepository) UpdateProfile(ctx context.Context, userID, displayName string, bio, avatarURL, bannerURL, location *string) error {
	tag, err := r.DB.Exec(ctx, `
		UPDATE users
		SET display_name=$2, bio=$3, avatar_url=$4, banner_url=$5, location=$6
		WHERE id=$1
	`, userID, displayName, bio, avatarURL, bannerURL, location)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *UserRepository) GetPrivacy(ctx context.Context, userID string) (models.PrivacySettings, error) {
	var raw []byte
	err := r.DB.QueryRow(ctx, `SELECT privacy_settings FROM users WHERE id=$1`, userID).Scan(&raw)
	if err != nil {
		return models.PrivacySettings{}, err
	}
	settings := defaultPrivacySettings()
	if err := json.Unmarshal(raw, &settings); err != nil {
		return models.PrivacySettings{}, err
	}
	return settings, nil
}

func (r *UserRepository) UpdatePrivacy(ctx context.Context, userID string, settings models.PrivacySettings) error {
	raw, err := json.Marshal(settings)
	if err != nil {
		return err
	}
	tag, err := r.DB.Exec(ctx, `UPDATE users SET privacy_settings=$2, is_public=($2::jsonb->>'profile'='public') WHERE id=$1`, userID, raw)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *UserRepository) CanView(ctx context.Context, username, resource string) (bool, error) {
	return r.CanViewForViewer(ctx, "", username, resource)
}

func (r *UserRepository) CanViewForViewer(ctx context.Context, viewerID, username, resource string) (bool, error) {
	var targetID, visibility string
	var isPublic bool
	err := r.DB.QueryRow(ctx, `
		SELECT id, is_public, COALESCE(privacy_settings->>$2, 'private')
		FROM users WHERE lower(username)=lower($1)
	`, username, resource).Scan(&targetID, &isPublic, &visibility)
	if err != nil {
		return false, err
	}
	if viewerID != "" && viewerID == targetID {
		return true, nil
	}
	if visibility != "public" {
		return false, nil
	}
	if isPublic {
		return true, nil
	}
	if viewerID == "" {
		return false, nil
	}
	return r.IsFollowing(ctx, viewerID, targetID)
}

func (r *UserRepository) CanViewByID(ctx context.Context, userID, resource string) (bool, error) {
	var visibility string
	err := r.DB.QueryRow(ctx, `
		SELECT COALESCE(privacy_settings->>$2, 'private')
		FROM users WHERE id=$1
	`, userID, resource).Scan(&visibility)
	return visibility == "public", err
}

func (r *UserRepository) UpdateFavorites(ctx context.Context, userID string, bookIDs []string) error {
	tx, err := r.DB.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var found int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM books WHERE id::text=ANY($1::text[])`, bookIDs).Scan(&found); err != nil {
		return err
	}
	if found != len(bookIDs) {
		return pgx.ErrNoRows
	}
	tag, err := tx.Exec(ctx, `
		UPDATE users
		SET pinned_book_ids=ARRAY(SELECT unnest($2::text[])::uuid), top_4_book_ids=ARRAY(SELECT unnest($2::text[])::uuid)
		WHERE id=$1
	`, userID, bookIDs)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return tx.Commit(ctx)
}

func (r *UserRepository) ListPublicFavorites(ctx context.Context, username string) ([]models.Book, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT b.id,b.external_api_id,b.title,b.authors,b.description,b.isbn,b.publisher,
			b.publish_year,b.page_count,b.cover_url,b.genres,b.created_at
		FROM users u
		CROSS JOIN LATERAL unnest(u.top_4_book_ids) WITH ORDINALITY AS favorite(book_id, position)
		JOIN books b ON b.id=favorite.book_id
		WHERE lower(u.username)=lower($1)
		  AND u.is_public AND COALESCE(u.privacy_settings->>'favorites', 'private')='public'
		ORDER BY favorite.position
	`, username)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	books := make([]models.Book, 0, 4)
	for rows.Next() {
		var book models.Book
		if err := rows.Scan(&book.ID, &book.ExternalAPIID, &book.Title, &book.Authors, &book.Description, &book.ISBN, &book.Publisher, &book.PublishYear, &book.PageCount, &book.CoverURL, &book.Genres, &book.CreatedAt); err != nil {
			return nil, err
		}
		books = append(books, book)
	}
	return books, rows.Err()
}

func (r *UserRepository) ListPublicLists(ctx context.Context, username string) ([]models.List, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT l.id,l.user_id,l.title,l.description,l.is_private,l.created_at
		FROM lists l JOIN users u ON u.id=l.user_id
		WHERE lower(u.username)=lower($1) AND l.is_private=false
		  AND COALESCE(u.privacy_settings->>'lists', 'private')='public'
		ORDER BY l.created_at DESC
	`, username)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	lists := make([]models.List, 0)
	for rows.Next() {
		var list models.List
		if err := rows.Scan(&list.ID, &list.UserID, &list.Title, &list.Description, &list.IsPrivate, &list.CreatedAt); err != nil {
			return nil, err
		}
		lists = append(lists, list)
	}
	return lists, rows.Err()
}

func (r *UserRepository) UpsertAnnualChallenge(ctx context.Context, userID string, challenge models.AnnualChallenge) error {
	_, err := r.DB.Exec(ctx, `
		INSERT INTO annual_challenges (user_id,year,target_books,is_public)
		VALUES ($1,$2,$3,$4)
		ON CONFLICT (user_id,year) DO UPDATE
		SET target_books=EXCLUDED.target_books,is_public=EXCLUDED.is_public,updated_at=now()
	`, userID, challenge.Year, challenge.TargetBooks, challenge.IsPublic)
	return err
}

func (r *UserRepository) GetPublicAnnualChallenge(ctx context.Context, username string, year int) (models.AnnualChallenge, error) {
	var challenge models.AnnualChallenge
	err := r.DB.QueryRow(ctx, `
		SELECT ac.year,ac.target_books,ac.is_public,count(l.id)::int
		FROM annual_challenges ac
		JOIN users u ON u.id=ac.user_id
		LEFT JOIN logs l ON l.user_id=u.id
			AND COALESCE(l.read_date::date,l.created_at::date) >= make_date(ac.year,1,1)
			AND COALESCE(l.read_date::date,l.created_at::date) < make_date(ac.year+1,1,1)
		WHERE lower(u.username)=lower($1) AND ac.year=$2 AND ac.is_public=true
			AND COALESCE(u.privacy_settings->>'stats','private')='public'
		GROUP BY ac.year,ac.target_books,ac.is_public
	`, username, year).Scan(&challenge.Year, &challenge.TargetBooks, &challenge.IsPublic, &challenge.BooksRead)
	return challenge, err
}

func (r *UserRepository) RecordConsent(ctx context.Context, userID string, consent models.Consent) (*models.Consent, error) {
	err := r.DB.QueryRow(ctx, `
		INSERT INTO user_consents (user_id,consent_type,version,granted)
		VALUES ($1,$2,$3,$4)
		RETURNING id,recorded_at
	`, userID, consent.ConsentType, consent.Version, consent.Granted).Scan(&consent.ID, &consent.RecordedAt)
	if err != nil {
		return nil, err
	}
	return &consent, nil
}

func (r *UserRepository) ExportUserData(ctx context.Context, userID string) (map[string]json.RawMessage, error) {
	tx, err := r.DB.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	queries := map[string]string{
		"user":             `SELECT to_jsonb(u) - 'password_hash' FROM users u WHERE id=$1`,
		"logs":             `SELECT COALESCE(jsonb_agg(to_jsonb(l) ORDER BY l.created_at), '[]'::jsonb) FROM logs l WHERE l.user_id=$1`,
		"shelves":          `SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.updated_at), '[]'::jsonb) FROM shelves s WHERE s.user_id=$1`,
		"lists":            `SELECT COALESCE(jsonb_agg(jsonb_build_object('list',to_jsonb(l),'items',COALESCE((SELECT jsonb_agg(to_jsonb(li) ORDER BY li.position) FROM list_items li WHERE li.list_id=l.id),'[]'::jsonb)) ORDER BY l.created_at), '[]'::jsonb) FROM lists l WHERE l.user_id=$1`,
		"following":        `SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.created_at), '[]'::jsonb) FROM social s WHERE s.follower_id=$1`,
		"followers":        `SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.created_at), '[]'::jsonb) FROM social s WHERE s.following_id=$1`,
		"likes":            `SELECT COALESCE(jsonb_agg(to_jsonb(ll) ORDER BY ll.created_at), '[]'::jsonb) FROM log_likes ll WHERE ll.user_id=$1`,
		"comments":         `SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.created_at), '[]'::jsonb) FROM comments c WHERE c.user_id=$1 AND c.deleted_at IS NULL`,
		"yearStats":        `SELECT COALESCE(jsonb_agg(to_jsonb(s) ORDER BY s.year), '[]'::jsonb) FROM user_year_stats s WHERE s.user_id=$1`,
		"annualChallenges": `SELECT COALESCE(jsonb_agg(to_jsonb(ac) ORDER BY ac.year), '[]'::jsonb) FROM annual_challenges ac WHERE ac.user_id=$1`,
		"consents":         `SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.recorded_at), '[]'::jsonb) FROM user_consents c WHERE c.user_id=$1`,
		"readingSessions": `SELECT COALESCE(jsonb_agg(
			to_jsonb(rs) ||
			jsonb_build_object(
				'progress', COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.progress_date) FROM reading_progress p WHERE p.session_id=rs.id), '[]'::jsonb),
				'history', COALESCE((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at) FROM reading_session_history h WHERE h.session_id=rs.id), '[]'::jsonb)
			) ORDER BY rs.created_at
		), '[]'::jsonb) FROM reading_sessions rs WHERE rs.user_id=$1`,
		"notes": `SELECT COALESCE(jsonb_agg(
			to_jsonb(n) ||
			jsonb_build_object(
				'tags', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.tag) FROM private_note_tags t WHERE t.note_id=n.id), '[]'::jsonb),
				'quotes', COALESCE((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.created_at) FROM private_note_quotes q WHERE q.note_id=n.id), '[]'::jsonb)
			) ORDER BY n.created_at
		), '[]'::jsonb) FROM private_notes n WHERE n.user_id=$1`,
		"reviews": `SELECT COALESCE(jsonb_agg(
			to_jsonb(r) ||
			jsonb_build_object(
				'history', COALESCE((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at) FROM review_history h WHERE h.review_id=r.id), '[]'::jsonb)
			) ORDER BY r.created_at
		), '[]'::jsonb) FROM reviews r WHERE r.user_id=$1`,
		"readingGoals":          `SELECT COALESCE(jsonb_agg(to_jsonb(g) ORDER BY g.goal_year,g.goal_type,g.goal_month), '[]'::jsonb) FROM reading_goals g WHERE g.user_id=$1`,
		"readingHistoryImports": `SELECT COALESCE(jsonb_agg(to_jsonb(i) ORDER BY i.created_at), '[]'::jsonb) FROM reading_history_imports i WHERE i.user_id=$1`,
	}
	export := make(map[string]json.RawMessage, len(queries))
	for key, query := range queries {
		var raw []byte
		if err := tx.QueryRow(ctx, query, userID).Scan(&raw); err != nil {
			return nil, err
		}
		if key == "user" && string(raw) == "null" {
			return nil, pgx.ErrNoRows
		}
		export[key] = json.RawMessage(raw)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return export, nil
}

func (r *UserRepository) DeleteAccount(ctx context.Context, userID string) error {
	tag, err := r.DB.Exec(ctx, `DELETE FROM users WHERE id=$1`, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func defaultPrivacySettings() models.PrivacySettings {
	return models.PrivacySettings{
		Profile: "public", Diary: "public", Progress: "public", Shelf: "public",
		Notes: "private", Comments: "public", Lists: "public", Stats: "public", Favorites: "public",
	}
}

var ErrFollowPending = errors.New("solicitação pendente")

func (r *UserRepository) HasPending(ctx context.Context, viewer, target string) (bool,error) {
 var pending bool
 err:=r.DB.QueryRow(ctx,"SELECT EXISTS(SELECT 1 FROM lume_follow_requests WHERE requester_id=$1 AND recipient_id=$2)",viewer,target).Scan(&pending)
 return pending,err
}

func (r *UserRepository) Follow(ctx context.Context, followerID, followingID string) (bool,error) {
 tx,err:=r.DB.Begin(ctx)
 if err!=nil{return false,err}
 defer tx.Rollback(ctx)
 var public,existing bool
 err=tx.QueryRow(ctx,"SELECT is_public FROM users WHERE id=$1 FOR UPDATE",followingID).Scan(&public)
 if err!=nil{return false,err}
 err=tx.QueryRow(ctx,"SELECT EXISTS(SELECT 1 FROM social WHERE follower_id=$1 AND following_id=$2)",followerID,followingID).Scan(&existing)
 if err!=nil||existing{return false,err}
 if !public{
  _,err=tx.Exec(ctx,"INSERT INTO lume_follow_requests(requester_id,recipient_id) VALUES($1,$2) ON CONFLICT DO NOTHING",followerID,followingID)
  if err!=nil{return false,err}
  if err=tx.Commit(ctx);err!=nil{return false,err}
  return false,ErrFollowPending
 }
 _,err=tx.Exec(ctx,"DELETE FROM lume_follow_requests WHERE requester_id=$1 AND recipient_id=$2",followerID,followingID)
 if err!=nil{return false,err}
 tag,err:=tx.Exec(ctx,"INSERT INTO social(follower_id,following_id) VALUES($1,$2) ON CONFLICT DO NOTHING",followerID,followingID)
 if err!=nil{return false,err}
 return tag.RowsAffected()>0,tx.Commit(ctx)
}

func (r *UserRepository) Unfollow(ctx context.Context, followerID, followingID string) (bool, error) {
	var deleted bool
	err := r.DB.QueryRow(ctx, `
		DELETE FROM social WHERE follower_id=$1 AND following_id=$2
		RETURNING true
	`, followerID, followingID).Scan(&deleted)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	return deleted, err
}

func (r *UserRepository) ListFollowers(ctx context.Context, userID string) ([]map[string]interface{}, error) {
	q := `
		SELECT u.id, u.username, COALESCE(NULLIF(trim(u.display_name), ''), u.username), u.avatar_url, COALESCE(u.accent_color, '#163A28'), s.created_at
		FROM social s
		JOIN users u ON u.id=s.follower_id
		WHERE s.following_id=$1
		ORDER BY s.created_at DESC
	`
	rows, err := r.DB.Query(ctx, q, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, username, displayName, accentColor string
		var avatarURL *string
		var followedAt time.Time
		if err := rows.Scan(&id, &username, &displayName, &avatarURL, &accentColor, &followedAt); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "username": username, "displayName": displayName,
			"avatarUrl": avatarURL, "accentColor": accentColor, "followedAt": followedAt,
		})
	}
	return out, rows.Err()
}

func (r *UserRepository) ListFollowing(ctx context.Context, userID string) ([]map[string]interface{}, error) {
	q := `
		SELECT u.id, u.username, COALESCE(NULLIF(trim(u.display_name), ''), u.username), u.avatar_url, COALESCE(u.accent_color, '#163A28'), s.created_at
		FROM social s
		JOIN users u ON u.id=s.following_id
		WHERE s.follower_id=$1
		ORDER BY s.created_at DESC
	`
	rows, err := r.DB.Query(ctx, q, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, username, displayName, accentColor string
		var avatarURL *string
		var followedAt time.Time
		if err := rows.Scan(&id, &username, &displayName, &avatarURL, &accentColor, &followedAt); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "username": username, "displayName": displayName,
			"avatarUrl": avatarURL, "accentColor": accentColor, "followedAt": followedAt,
		})
	}
	return out, rows.Err()
}

func (r *UserRepository) IsFollowing(ctx context.Context, followerID, followingID string) (bool, error) {
	if followerID == "" || followingID == "" || followerID == followingID {
		return false, nil
	}
	var exists bool
	err := r.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM social WHERE follower_id=$1 AND following_id=$2)`, followerID, followingID).Scan(&exists)
	return exists, err
}

func (r *UserRepository) GetFollowCounts(ctx context.Context, userID string) (int, int, error) {
	var followers, following int
	err := r.DB.QueryRow(ctx, `
		SELECT
			(SELECT count(*)::int FROM social WHERE following_id=$1),
			(SELECT count(*)::int FROM social WHERE follower_id=$1)
	`, userID).Scan(&followers, &following)
	return followers, following, err
}

func (r *UserRepository) CountProfileMetrics(ctx context.Context, userID string) (int, int, error) {
	var booksRead, publicNotes int
	err := r.DB.QueryRow(ctx, `
		SELECT
			(SELECT count(*)::int FROM shelves WHERE user_id=$1 AND status='read'),
			(SELECT count(*)::int FROM private_notes WHERE user_id=$1 AND visibility IN ('public', 'followers'))
	`, userID).Scan(&booksRead, &publicNotes)
	return booksRead, publicNotes, err
}

func (r *UserRepository) ListBooksByIDsOrdered(ctx context.Context, bookIDs []string) ([]models.Book, error) {
	if len(bookIDs) == 0 {
		return []models.Book{}, nil
	}
	rows, err := r.DB.Query(ctx, `
		SELECT b.id,b.external_api_id,b.title,b.authors,b.description,b.isbn,b.isbn_13,b.publisher,
			b.publish_year,b.page_count,b.cover_url,b.cover_storage_path,b.cover_source,b.genres,b.created_at
		FROM unnest($1::text[]) WITH ORDINALITY AS ord(book_id, pos)
		JOIN books b ON b.id::text = ord.book_id
		ORDER BY ord.pos
	`, bookIDs)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]models.Book, 0, len(bookIDs))
	for rows.Next() {
		var b models.Book
		if err := rows.Scan(&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description, &b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource, &b.Genres, &b.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *UserRepository) ListUserShelfBooks(ctx context.Context, userID string, limit int) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT
			b.id, b.title, b.authors, b.cover_url, b.page_count, b.publish_year, b.genres,
			sh.status, sh.updated_at,
			COALESCE(rs.current_page, 0), COALESCE(rs.total_pages, b.page_count, 200)
		FROM shelves sh
		JOIN books b ON b.id = sh.book_id
		LEFT JOIN LATERAL (
			SELECT current_page, total_pages
			FROM reading_sessions
			WHERE user_id = sh.user_id AND book_id = sh.book_id
			ORDER BY updated_at DESC
			LIMIT 1
		) rs ON true
		WHERE sh.user_id = $1
		ORDER BY sh.updated_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, title, status string
		var authors, genres []string
		var coverURL *string
		var pageCount, publishYear *int
		var updatedAt time.Time
		var currentPage, totalPages int
		if err := rows.Scan(&id, &title, &authors, &coverURL, &pageCount, &publishYear, &genres, &status, &updatedAt, &currentPage, &totalPages); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "title": title, "authors": authors, "coverUrl": coverURL,
			"pageCount": pageCount, "publishYear": publishYear, "genres": genres,
			"status": status, "updatedAt": updatedAt,
			"currentPage": currentPage, "totalPages": totalPages,
		})
	}
	return out, rows.Err()
}

func (r *UserRepository) ListCommonShelfBooks(ctx context.Context, viewerID, targetUserID string, limit int) ([]models.Book, error) {
	if viewerID == "" || targetUserID == "" || viewerID == targetUserID {
		return []models.Book{}, nil
	}
	rows, err := r.DB.Query(ctx, `
		SELECT b.id,b.external_api_id,b.title,b.authors,b.description,b.isbn,b.isbn_13,b.publisher,
			b.publish_year,b.page_count,b.cover_url,b.cover_storage_path,b.cover_source,b.genres,b.created_at
		FROM shelves s1
		JOIN shelves s2 ON s2.book_id = s1.book_id AND s2.user_id = $2
		JOIN books b ON b.id = s1.book_id
		WHERE s1.user_id = $1
		ORDER BY s2.updated_at DESC
		LIMIT $3
	`, viewerID, targetUserID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.Book{}
	for rows.Next() {
		var b models.Book
		if err := rows.Scan(&b.ID, &b.ExternalAPIID, &b.Title, &b.Authors, &b.Description, &b.ISBN, &b.ISBN13, &b.Publisher, &b.PublishYear, &b.PageCount, &b.CoverURL, &b.CoverStoragePath, &b.CoverSource, &b.Genres, &b.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, rows.Err()
}

func (r *UserRepository) isProfileNoteSpoilerBlocked(ctx context.Context, viewerID, authorID string, bookID *string, chapter, pageNumber *int, containsSpoilers bool) bool {
	if viewerID != "" && viewerID == authorID {
		return false
	}
	hasPosition := (chapter != nil && *chapter > 0) || (pageNumber != nil && *pageNumber > 0)
	if !hasPosition && !containsSpoilers {
		return false
	}
	if viewerID == "" || bookID == nil || *bookID == "" {
		return true
	}
	var hasFinished bool
	_ = r.DB.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM shelves WHERE user_id=$1 AND book_id=$2 AND status IN ('read','rereading'))
		    OR EXISTS(SELECT 1 FROM reading_sessions WHERE user_id=$1 AND book_id=$2 AND status IN ('read','rereading'))
	`, viewerID, *bookID).Scan(&hasFinished)
	if hasFinished {
		return false
	}
	var maxPage, maxCompletedChapter int
	_ = r.DB.QueryRow(ctx, `
		SELECT COALESCE(MAX(current_page), 0), COALESCE(MAX(completed_chapter), 0)
		FROM reading_sessions
		WHERE user_id=$1 AND book_id=$2
	`, viewerID, *bookID).Scan(&maxPage, &maxCompletedChapter)
	if chapter != nil && *chapter > 0 {
		return maxCompletedChapter < *chapter
	}
	if pageNumber != nil && *pageNumber > 0 {
		return maxPage < *pageNumber
	}
	return containsSpoilers
}

func (r *UserRepository) ListVisibleUserNotes(ctx context.Context, viewerID, targetUserID string, includeFollowersOnly bool, limit int) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT
			n.id, COALESCE(n.book_id, rs.book_id) AS resolved_book_id, COALESCE(b.title, 'Nota avulsa'), COALESCE(b.authors, '{}'::text[]), b.cover_url,
			n.note_type, n.page_number, n.chapter, n.contains_spoilers, n.image_url, n.visibility, n.share_slug, n.content,
			COALESCE(n.published_at, n.created_at) AS created_at,
			(SELECT count(*)::int FROM note_likes nl WHERE nl.note_id = n.id) AS likes_count,
			(SELECT count(*)::int FROM note_comments nc WHERE nc.note_id = n.id AND nc.deleted_at IS NULL) AS comments_count
		FROM private_notes n
		LEFT JOIN reading_sessions rs ON rs.id = n.reading_session_id
		LEFT JOIN books b ON b.id = COALESCE(n.book_id, rs.book_id)
		WHERE n.user_id = $1
		  AND (n.visibility = 'public' OR ($2 = true AND n.visibility = 'followers'))
		ORDER BY COALESCE(n.published_at, n.created_at) DESC
		LIMIT $3
	`, targetUserID, includeFollowersOnly, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, bookTitle, noteType, visibility, content string
		var bookID, coverURL, imageURL, shareSlug *string
		var authors []string
		var pageNumber, chapter *int
		var containsSpoilers bool
		var createdAt time.Time
		var likesCount, commentsCount int
		if err := rows.Scan(&id, &bookID, &bookTitle, &authors, &coverURL, &noteType, &pageNumber, &chapter, &containsSpoilers, &imageURL, &visibility, &shareSlug, &content, &createdAt, &likesCount, &commentsCount); err != nil {
			return nil, err
		}
		item := map[string]interface{}{
			"id": id, "bookId": bookID, "bookTitle": bookTitle, "bookAuthors": authors, "bookCoverUrl": coverURL,
			"noteType": noteType, "pageNumber": pageNumber, "chapter": chapter, "containsSpoilers": containsSpoilers,
			"imageUrl": imageURL, "visibility": visibility, "shareSlug": shareSlug, "content": content,
			"createdAt": createdAt, "likesCount": likesCount, "commentsCount": commentsCount,
		}
		if r.isProfileNoteSpoilerBlocked(ctx, viewerID, targetUserID, bookID, chapter, pageNumber, containsSpoilers) {
			item["content"] = ""
			item["imageUrl"] = nil
			item["spoilerProtected"] = true
			item["spoilerWarning"] = buildNoteSpoilerWarning(chapter, pageNumber)
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *UserRepository) GetUserAnnualChallengeRaw(ctx context.Context, userID string, year int) (*models.AnnualChallenge, error) {
	var c models.AnnualChallenge
	err := r.DB.QueryRow(ctx, `
		SELECT ac.year, ac.target_books, ac.is_public, count(l.id)::int
		FROM annual_challenges ac
		LEFT JOIN logs l ON l.user_id = ac.user_id
			AND COALESCE(l.read_date::date, l.created_at::date) >= make_date(ac.year,1,1)
			AND COALESCE(l.read_date::date, l.created_at::date) < make_date(ac.year+1,1,1)
		WHERE ac.user_id = $1 AND ac.year = $2
		GROUP BY ac.year, ac.target_books, ac.is_public
	`, userID, year).Scan(&c.Year, &c.TargetBooks, &c.IsPublic, &c.BooksRead)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

func (r *UserRepository) SearchUsers(ctx context.Context, viewerID, query string, limit int) ([]map[string]interface{}, error) {
	clean := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(query), "@"))
	pattern := "%" + clean + "%"
	rows, err := r.DB.Query(ctx, `
		SELECT
			u.id,
			u.username,
			COALESCE(NULLIF(trim(u.display_name), ''), u.username) AS display_name,
			u.bio,
			u.avatar_url,
			COALESCE(u.accent_color, '#163A28') AS accent_color,
			u.location,
			u.is_public,
			(SELECT count(*)::int FROM shelves sh WHERE sh.user_id = u.id AND sh.status = 'read') AS books_read_count,
			(SELECT count(*)::int FROM social s WHERE s.following_id = u.id) AS followers_count,
			CASE
				WHEN $1 <> '' THEN EXISTS(SELECT 1 FROM social s WHERE s.follower_id = $1::uuid AND s.following_id = u.id)
				ELSE false
			END AS is_following
		FROM users u
		WHERE ($1 = '' OR u.id::text <> $1)
		  AND (
			$2 = ''
			OR u.username ILIKE $3
			OR COALESCE(u.display_name, '') ILIKE $3
			OR (u.is_public AND COALESCE(u.location, '') ILIKE $3)
		  )
		ORDER BY
			CASE WHEN $2 <> '' AND lower(u.username) = lower($2) THEN 0 ELSE 1 END,
			followers_count DESC,
			u.created_at DESC
		LIMIT $4
	`, viewerID, clean, pattern, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []map[string]interface{}{}
	for rows.Next() {
		var id, username, displayName, accentColor string
		var bio, avatarURL, location *string
		var isPublic bool
		var booksRead, followers int
		var isFollowing bool
		if err := rows.Scan(&id, &username, &displayName, &bio, &avatarURL, &accentColor, &location, &isPublic, &booksRead, &followers, &isFollowing); err != nil {
			return nil, err
		}
		if !isPublic && !isFollowing { bio=nil; location=nil; booksRead=0 }
		out = append(out, map[string]interface{}{
			"id":             id,
			"username":       username,
			"displayName":    displayName,
			"bio":            bio,
			"avatarUrl":      avatarURL,
			"accentColor":    accentColor,
			"location":       location,
			"isPublic":       isPublic,
			"booksReadCount": booksRead,
			"followersCount": followers,
			"isFollowing":    isFollowing,
		})
	}
	return out, rows.Err()
}

func IsNotFound(err error) bool { return err == pgx.ErrNoRows }
