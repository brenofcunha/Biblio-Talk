package repositories

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/models"
)

type ListRepository struct{ DB *pgxpool.Pool }

func NewListRepository(db *pgxpool.Pool) *ListRepository { return &ListRepository{DB: db} }

func (r *ListRepository) Create(ctx context.Context, userID, title string, description *string, isPrivate bool) (*models.List, error) {
	id := uuid.NewString()
	l := &models.List{}
	err := r.DB.QueryRow(ctx, `INSERT INTO lists (id,user_id,title,description,is_private) VALUES ($1,$2,$3,$4,$5)
	RETURNING id,user_id,title,description,is_private,created_at`, id, userID, title, description, isPrivate).
		Scan(&l.ID, &l.UserID, &l.Title, &l.Description, &l.IsPrivate, &l.CreatedAt)
	return l, err
}

func (r *ListRepository) ListMine(ctx context.Context, userID string) ([]models.List, error) {
	rows, err := r.DB.Query(ctx, `SELECT id,user_id,title,description,is_private,created_at FROM lists WHERE user_id=$1 ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []models.List{}
	for rows.Next() {
		var l models.List
		if err := rows.Scan(&l.ID, &l.UserID, &l.Title, &l.Description, &l.IsPrivate, &l.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

func (r *ListRepository) GetByID(ctx context.Context, id, viewerID string) (map[string]interface{}, error) {
	var l models.List
	var ownerUsername string
	err := r.DB.QueryRow(ctx, `
		SELECT l.id,l.user_id,l.title,l.description,l.is_private,l.created_at,u.username
		FROM lists l
		JOIN users u ON u.id=l.user_id
		WHERE l.id=$1 AND (
			l.user_id=NULLIF($2, '')::uuid
			OR l.is_private=false
		)
	`, id, viewerID).
		Scan(&l.ID, &l.UserID, &l.Title, &l.Description, &l.IsPrivate, &l.CreatedAt, &ownerUsername)
	if err != nil {
		return nil, err
	}
	var likesCount, savesCount int
	var likedByMe, savedByMe bool
	_ = r.DB.QueryRow(ctx, `
		SELECT
			(SELECT count(*)::int FROM list_likes WHERE list_id=$1),
			(SELECT count(*)::int FROM list_saves WHERE list_id=$1),
			CASE WHEN $2 <> '' THEN EXISTS(SELECT 1 FROM list_likes WHERE list_id=$1 AND user_id=$2::uuid) ELSE false END,
			CASE WHEN $2 <> '' THEN EXISTS(SELECT 1 FROM list_saves WHERE list_id=$1 AND user_id=$2::uuid) ELSE false END
	`, id, viewerID).Scan(&likesCount, &savesCount, &likedByMe, &savedByMe)

	rows, err := r.DB.Query(ctx, `SELECT li.list_id,li.book_id,li.position,li.notes,b.title,b.authors,b.cover_url,b.page_count FROM list_items li JOIN books b ON b.id=li.book_id WHERE li.list_id=$1 ORDER BY li.position ASC`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []map[string]interface{}{}
	for rows.Next() {
		var it models.ListItem
		var title string
		var authors []string
		var cover *string
		var pageCount *int
		if err := rows.Scan(&it.ListID, &it.BookID, &it.Position, &it.Notes, &title, &authors, &cover, &pageCount); err != nil {
			return nil, err
		}
		items = append(items, map[string]interface{}{
			"listItem": it,
			"book":     map[string]interface{}{"id": it.BookID, "title": title, "authors": authors, "coverUrl": cover, "pageCount": pageCount},
		})
	}
	return map[string]interface{}{
		"list":          l,
		"ownerUsername": ownerUsername,
		"likesCount":    likesCount,
		"savesCount":    savesCount,
		"likedByMe":     likedByMe,
		"savedByMe":     savedByMe,
		"items":         items,
	}, rows.Err()
}

func (r *ListRepository) Like(ctx context.Context, listID, userID string) (int, error) {
	var allowed bool
	if err := r.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM lists WHERE id=$1 AND (is_private=false OR user_id=$2))`, listID, userID).Scan(&allowed); err != nil {
		return 0, err
	}
	if !allowed {
		return 0, pgx.ErrNoRows
	}
	if _, err := r.DB.Exec(ctx, `INSERT INTO list_likes (list_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, listID, userID); err != nil {
		return 0, err
	}
	var count int
	err := r.DB.QueryRow(ctx, `SELECT count(*)::int FROM list_likes WHERE list_id=$1`, listID).Scan(&count)
	return count, err
}

func (r *ListRepository) Unlike(ctx context.Context, listID, userID string) (int, error) {
	if _, err := r.DB.Exec(ctx, `DELETE FROM list_likes WHERE list_id=$1 AND user_id=$2`, listID, userID); err != nil {
		return 0, err
	}
	var count int
	err := r.DB.QueryRow(ctx, `SELECT count(*)::int FROM list_likes WHERE list_id=$1`, listID).Scan(&count)
	return count, err
}

func (r *ListRepository) Save(ctx context.Context, listID, userID string) (int, error) {
	var allowed bool
	if err := r.DB.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM lists WHERE id=$1 AND is_private=false)`, listID).Scan(&allowed); err != nil {
		return 0, err
	}
	if !allowed {
		return 0, pgx.ErrNoRows
	}
	if _, err := r.DB.Exec(ctx, `INSERT INTO list_saves (list_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, listID, userID); err != nil {
		return 0, err
	}
	var count int
	err := r.DB.QueryRow(ctx, `SELECT count(*)::int FROM list_saves WHERE list_id=$1`, listID).Scan(&count)
	return count, err
}

func (r *ListRepository) Unsave(ctx context.Context, listID, userID string) (int, error) {
	if _, err := r.DB.Exec(ctx, `DELETE FROM list_saves WHERE list_id=$1 AND user_id=$2`, listID, userID); err != nil {
		return 0, err
	}
	var count int
	err := r.DB.QueryRow(ctx, `SELECT count(*)::int FROM list_saves WHERE list_id=$1`, listID).Scan(&count)
	return count, err
}

func (r *ListRepository) ListSaved(ctx context.Context, userID string) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT l.id, l.title, l.description, u.username,
		       (SELECT count(*)::int FROM list_items li WHERE li.list_id=l.id) AS books,
		       (SELECT count(*)::int FROM list_likes ll WHERE ll.list_id=l.id) AS likes,
		       (SELECT count(*)::int FROM list_saves ls2 WHERE ls2.list_id=l.id) AS saves
		FROM list_saves ls
		JOIN lists l ON l.id = ls.list_id
		JOIN users u ON u.id = l.user_id
		WHERE ls.user_id = $1 AND (l.is_private = false OR l.user_id = $1)
		ORDER BY ls.created_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, title, username string
		var desc *string
		var books, likes, saves int
		if err := rows.Scan(&id, &title, &desc, &username, &books, &likes, &saves); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "title": title, "description": desc, "ownerHandle": username,
			"booksCount": books, "likesCount": likes, "savesCount": saves,
		})
	}
	return out, rows.Err()
}

func (r *ListRepository) Update(ctx context.Context, id, userID, title string, description *string, isPrivate bool) error {
	tag, err := r.DB.Exec(ctx, `UPDATE lists SET title=$3,description=$4,is_private=$5 WHERE id=$1 AND user_id=$2`, id, userID, title, description, isPrivate)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *ListRepository) Delete(ctx context.Context, id, userID string) error {
	tag, err := r.DB.Exec(ctx, `DELETE FROM lists WHERE id=$1 AND user_id=$2`, id, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *ListRepository) UpsertItem(ctx context.Context, listID, userID, bookID string, position int, notes *string) error {
	tag, err := r.DB.Exec(ctx, `
		INSERT INTO list_items (list_id,book_id,position,notes)
		SELECT $1,$3,$4,$5 WHERE EXISTS (SELECT 1 FROM lists WHERE id=$1 AND user_id=$2)
		ON CONFLICT (list_id,book_id) DO UPDATE SET position=EXCLUDED.position, notes=EXCLUDED.notes
	`, listID, userID, bookID, position, notes)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *ListRepository) DeleteItem(ctx context.Context, listID, userID, bookID string) error {
	tag, err := r.DB.Exec(ctx, `
		DELETE FROM list_items li
		USING lists l
		WHERE li.list_id=l.id AND l.id=$1 AND l.user_id=$2 AND li.book_id=$3
	`, listID, userID, bookID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return pgx.ErrNoRows
	}
	return nil
}

func (r *ListRepository) Trending(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT l.id,l.title,l.description,u.username,
		       count(DISTINCT li.book_id)::int AS books,
		       (SELECT count(*)::int FROM list_likes ll WHERE ll.list_id=l.id) AS likes,
		       (SELECT count(*)::int FROM list_saves ls WHERE ls.list_id=l.id) AS saves
		FROM lists l
		JOIN users u ON u.id=l.user_id
		LEFT JOIN list_items li ON li.list_id=l.id
		WHERE l.is_private=false
		GROUP BY l.id,u.username
		ORDER BY likes DESC, saves DESC, books DESC, l.created_at DESC
		LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []map[string]interface{}{}
	for rows.Next() {
		var id, title, username string
		var desc *string
		var books, likes, saves int
		if err := rows.Scan(&id, &title, &desc, &username, &books, &likes, &saves); err != nil {
			return nil, err
		}
		out = append(out, map[string]interface{}{
			"id": id, "title": title, "description": desc, "ownerHandle": username,
			"booksCount": books, "likesCount": likes, "savesCount": saves,
		})
	}
	return out, rows.Err()
}
