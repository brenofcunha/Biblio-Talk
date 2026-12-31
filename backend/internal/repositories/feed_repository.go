package repositories

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"lume_api/internal/utils"
)

type FeedRepository struct{ DB *pgxpool.Pool }

func NewFeedRepository(db *pgxpool.Pool) *FeedRepository { return &FeedRepository{DB: db} }

func (r *FeedRepository) isNoteSpoilerBlocked(ctx context.Context, viewerID, authorID, bookID string, chapter, pageNumber *int, containsSpoilers bool) bool {
	if viewerID != "" && viewerID == authorID {
		return false
	}
	hasPosition := (chapter != nil && *chapter > 0) || (pageNumber != nil && *pageNumber > 0)
	if !hasPosition && !containsSpoilers {
		return false
	}
	if viewerID == "" || bookID == "" {
		return true
	}
	var hasFinished bool
	_ = r.DB.QueryRow(ctx, `
		SELECT EXISTS(SELECT 1 FROM shelves WHERE user_id=$1 AND book_id=$2 AND status IN ('read','rereading'))
		    OR EXISTS(SELECT 1 FROM reading_sessions WHERE user_id=$1 AND book_id=$2 AND status IN ('read','rereading'))
	`, viewerID, bookID).Scan(&hasFinished)
	if hasFinished {
		return false
	}
	var maxPage, maxCompletedChapter int
	_ = r.DB.QueryRow(ctx, `
		SELECT COALESCE(MAX(current_page), 0), COALESCE(MAX(completed_chapter), 0)
		FROM reading_sessions
		WHERE user_id=$1 AND book_id=$2
	`, viewerID, bookID).Scan(&maxPage, &maxCompletedChapter)
	if chapter != nil && *chapter > 0 {
		return maxCompletedChapter < *chapter
	}
	if pageNumber != nil && *pageNumber > 0 {
		return maxPage < *pageNumber
	}
	return containsSpoilers
}

func (r *FeedRepository) ListFollowingFeed(ctx context.Context, userID string, limit int, cursor string) ([]map[string]interface{}, string, error) {
	base := `
	SELECT id, author_id, created_at, username, avatar_url, accent_color, book_id, title, authors, cover_url, rating, review_text, contains_spoilers, likes_count, comments_count, source, note_type, page_number, chapter, image_url, share_slug
	FROM (
		SELECT
			l.id,
			l.user_id AS author_id,
			l.created_at,
			u.username,
			u.avatar_url,
			COALESCE(u.accent_color, '#163A28') AS accent_color,
			b.id AS book_id,
			b.title,
			b.authors,
			b.cover_url,
			l.rating::float8 AS rating,
			l.review_text,
			l.contains_spoilers,
			l.likes_count,
			(SELECT count(*)::int FROM comments c WHERE c.log_id=l.id AND c.deleted_at IS NULL) AS comments_count,
			'log'::text AS source,
			NULL::text AS note_type,
			NULL::int AS page_number,
			NULL::int AS chapter,
			NULL::text AS image_url,
			NULL::text AS share_slug
		FROM logs l
		JOIN users u ON u.id=l.user_id
		JOIN books b ON b.id=l.book_id
		JOIN social s ON s.following_id=l.user_id AND s.follower_id=$1
		WHERE l.is_private = false

		UNION ALL

		SELECT
			n.id,
			n.user_id AS author_id,
			COALESCE(n.published_at, n.created_at) AS created_at,
			u.username,
			u.avatar_url,
			COALESCE(u.accent_color, '#163A28') AS accent_color,
			b.id AS book_id,
			b.title,
			b.authors,
			b.cover_url,
			NULL::float8 AS rating,
			n.content AS review_text,
			n.contains_spoilers,
			(SELECT count(*)::int FROM note_likes nl WHERE nl.note_id=n.id) AS likes_count,
			(SELECT count(*)::int FROM note_comments nc WHERE nc.note_id=n.id AND nc.deleted_at IS NULL) AS comments_count,
			'note'::text AS source,
			n.note_type,
			n.page_number,
			n.chapter,
			n.image_url,
			n.share_slug
		FROM private_notes n
		JOIN users u ON u.id=n.user_id
		LEFT JOIN reading_sessions rs ON rs.id=n.reading_session_id
		JOIN books b ON b.id=COALESCE(n.book_id, rs.book_id)
		JOIN social s ON s.following_id=n.user_id AND s.follower_id=$1
		WHERE n.visibility IN ('followers', 'public')
	) feed_entries
	WHERE 1=1`

	args := []interface{}{userID}
	if cursor != "" {
		cur, err := utils.DecodeFeedCursor(cursor)
		if err != nil {
			return nil, "", err
		}
		base += ` AND (created_at, id) < ($2, $3)`
		args = append(args, cur.CreatedAt, cur.ID)
	}
	base += fmt.Sprintf(" ORDER BY created_at DESC, id DESC LIMIT %d", limit+1)
	rows, err := r.DB.Query(ctx, base, args...)
	if err != nil {
		return nil, "", err
	}
	defer rows.Close()

	items := []map[string]interface{}{}
	var next string
	for rows.Next() {
		var id, authorID, username, accentColor, bookID, title, source string
		var createdAt time.Time
		var authors []string
		var avatarURL, cover, review, noteType, imageURL, shareSlug *string
		var rating *float64
		var pageNumber, chapter *int
		var spoilers bool
		var likes, comments int
		if err := rows.Scan(&id, &authorID, &createdAt, &username, &avatarURL, &accentColor, &bookID, &title, &authors, &cover, &rating, &review, &spoilers, &likes, &comments, &source, &noteType, &pageNumber, &chapter, &imageURL, &shareSlug); err != nil {
			return nil, "", err
		}
		spoilerProtected := false
		spoilerWarning := ""
		if source == "note" && r.isNoteSpoilerBlocked(ctx, userID, authorID, bookID, chapter, pageNumber, spoilers) {
			spoilerProtected = true
			spoilerWarning = buildNoteSpoilerWarning(chapter, pageNumber)
			review = nil
			imageURL = nil
			spoilers = true
		}
		item := map[string]interface{}{
			"id":               id,
			"bookId":           bookID,
			"createdAt":        createdAt,
			"source":           source,
			"user":             map[string]interface{}{"username": username, "avatarUrl": avatarURL, "accentColor": accentColor},
			"book":             map[string]interface{}{"title": title, "authors": authors, "coverUrl": cover},
			"rating":           rating,
			"reviewText":       review,
			"containsSpoilers": spoilers,
			"likesCount":       likes,
			"commentsCount":    comments,
		}
		if spoilerProtected {
			item["spoilerProtected"] = true
			item["spoilerWarning"] = spoilerWarning
		}
		if noteType != nil {
			item["noteType"] = *noteType
		}
		if pageNumber != nil {
			item["pageNumber"] = *pageNumber
		}
		if chapter != nil {
			item["chapter"] = *chapter
		}
		if imageURL != nil {
			item["imageUrl"] = *imageURL
		}
		if shareSlug != nil {
			item["shareSlug"] = *shareSlug
		}
		items = append(items, item)
	}
	if len(items) > limit {
		last := items[limit-1]
		next = utils.EncodeFeedCursor(last["createdAt"].(time.Time), last["id"].(string))
		items = items[:limit]
	}
	return items, next, rows.Err()
}

func (r *FeedRepository) ListGlobalFeed(ctx context.Context, viewerID string, limit int) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT id, author_id, created_at, username, avatar_url, accent_color, book_id, title, authors, cover_url, rating, review_text, contains_spoilers, likes_count, comments_count, source, note_type, page_number, chapter, image_url, share_slug
		FROM (
			SELECT
				l.id,
				l.user_id AS author_id,
				l.created_at,
				u.username,
				u.avatar_url,
				COALESCE(u.accent_color, '#163A28') AS accent_color,
				b.id AS book_id,
				b.title,
				b.authors,
				b.cover_url,
				l.rating::float8 AS rating,
				l.review_text,
				l.contains_spoilers,
				l.likes_count,
				(SELECT count(*)::int FROM comments c WHERE c.log_id=l.id AND c.deleted_at IS NULL) AS comments_count,
				'log'::text AS source,
				NULL::text AS note_type,
				NULL::int AS page_number,
				NULL::int AS chapter,
				NULL::text AS image_url,
				NULL::text AS share_slug
			FROM logs l
			JOIN users u ON u.id=l.user_id
			JOIN books b ON b.id=l.book_id
			WHERE l.is_private = false

			UNION ALL

			SELECT
				n.id,
				n.user_id AS author_id,
				COALESCE(n.published_at, n.created_at) AS created_at,
				u.username,
				u.avatar_url,
				COALESCE(u.accent_color, '#163A28') AS accent_color,
				b.id AS book_id,
				b.title,
				b.authors,
				b.cover_url,
				NULL::float8 AS rating,
				n.content AS review_text,
				n.contains_spoilers,
				(SELECT count(*)::int FROM note_likes nl WHERE nl.note_id=n.id) AS likes_count,
				(SELECT count(*)::int FROM note_comments nc WHERE nc.note_id=n.id AND nc.deleted_at IS NULL) AS comments_count,
				'note'::text AS source,
				n.note_type,
				n.page_number,
				n.chapter,
				n.image_url,
				n.share_slug
			FROM private_notes n
			JOIN users u ON u.id=n.user_id
			LEFT JOIN reading_sessions rs ON rs.id=n.reading_session_id
			JOIN books b ON b.id=COALESCE(n.book_id, rs.book_id)
			WHERE n.visibility = 'public'
		) global_entries
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []map[string]interface{}{}
	for rows.Next() {
		var id, authorID, username, accentColor, bookID, title, source string
		var createdAt time.Time
		var authors []string
		var avatarURL, cover, review, noteType, imageURL, shareSlug *string
		var rating *float64
		var pageNumber, chapter *int
		var spoilers bool
		var likes, comments int
		if err := rows.Scan(&id, &authorID, &createdAt, &username, &avatarURL, &accentColor, &bookID, &title, &authors, &cover, &rating, &review, &spoilers, &likes, &comments, &source, &noteType, &pageNumber, &chapter, &imageURL, &shareSlug); err != nil {
			return nil, err
		}
		spoilerProtected := false
		spoilerWarning := ""
		if source == "note" && r.isNoteSpoilerBlocked(ctx, viewerID, authorID, bookID, chapter, pageNumber, spoilers) {
			spoilerProtected = true
			spoilerWarning = buildNoteSpoilerWarning(chapter, pageNumber)
			review = nil
			imageURL = nil
			spoilers = true
		}
		item := map[string]interface{}{
			"id":               id,
			"bookId":           bookID,
			"createdAt":        createdAt,
			"source":           source,
			"user":             map[string]interface{}{"username": username, "avatarUrl": avatarURL, "accentColor": accentColor},
			"book":             map[string]interface{}{"title": title, "authors": authors, "coverUrl": cover},
			"rating":           rating,
			"reviewText":       review,
			"containsSpoilers": spoilers,
			"likesCount":       likes,
			"commentsCount":    comments,
		}
		if spoilerProtected {
			item["spoilerProtected"] = true
			item["spoilerWarning"] = spoilerWarning
		}
		if noteType != nil {
			item["noteType"] = *noteType
		}
		if pageNumber != nil {
			item["pageNumber"] = *pageNumber
		}
		if chapter != nil {
			item["chapter"] = *chapter
		}
		if imageURL != nil {
			item["imageUrl"] = *imageURL
		}
		if shareSlug != nil {
			item["shareSlug"] = *shareSlug
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (r *FeedRepository) ListReviewOnly(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	rows, err := r.DB.Query(ctx, `
		SELECT id,book_id,created_at,username,title,authors,cover_url,rating,review_text,contains_spoilers,likes_count,source
		FROM (
			SELECT l.id,b.id AS book_id,l.created_at,u.username,b.title,b.authors,b.cover_url,l.rating,l.review_text,l.contains_spoilers,l.likes_count,'log'::text AS source
			FROM logs l
			JOIN users u ON u.id=l.user_id
			JOIN books b ON b.id=l.book_id
			WHERE l.is_private = false
			  AND l.review_text IS NOT NULL AND length(trim(l.review_text)) > 0
			UNION ALL
			SELECT r.id,b.id AS book_id,r.published_at,u.username,b.title,b.authors,b.cover_url,r.rating,r.review_text,r.contains_spoilers,0,'review'::text AS source
			FROM reviews r
			JOIN users u ON u.id=r.user_id
			JOIN books b ON b.id=r.book_id
			WHERE r.status='published'
		) published_reviews
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := []map[string]interface{}{}
	for rows.Next() {
		var id, bookID, username, title string
		var createdAt time.Time
		var authors []string
		var cover, review *string
		var rating *float64
		var spoilers bool
		var likes int
		var source string
		if err := rows.Scan(&id, &bookID, &createdAt, &username, &title, &authors, &cover, &rating, &review, &spoilers, &likes, &source); err != nil {
			return nil, err
		}
		items = append(items, map[string]interface{}{"id": id, "bookId": bookID, "createdAt": createdAt, "user": map[string]interface{}{"username": username}, "book": map[string]interface{}{"title": title, "authors": authors, "coverUrl": cover}, "rating": rating, "reviewText": review, "containsSpoilers": spoilers, "likesCount": likes, "source": source})
	}
	return items, rows.Err()
}
