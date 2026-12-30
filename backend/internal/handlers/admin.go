package handlers

import (
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"lume_api/internal/models"
	"lume_api/internal/utils"
)

func parseAdminOffset(c *fiber.Ctx) int {
	if c.Query("offset") == "" {
		return 0
	}
	v, err := strconv.Atoi(c.Query("offset"))
	if err != nil || v < 0 {
		return 0
	}
	return v
}

func isValidAdminRole(role string) bool {
	return role == models.RoleUser || role == models.RoleAdmin
}

// AdminOverview returns platform-wide KPI counts for the /admin summary tab.
func (h *Handler) AdminOverview(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()

	var (
		totalUsers            int64
		verifiedUsers         int64
		adminUsers            int64
		totalBooks            int64
		totalEditions         int64
		totalLogs             int64
		totalNotes            int64
		totalLists            int64
		openBugReports        int64
		totalBugReports       int64
		pendingFollowRequests int64
	)

	err := h.DB.QueryRow(ctx, `
		SELECT
			(SELECT count(*) FROM users),
			(SELECT count(*) FROM users WHERE email_verified_at IS NOT NULL),
			(SELECT count(*) FROM users WHERE role = 'admin'),
			(SELECT count(*) FROM books),
			(SELECT count(*) FROM book_editions),
			(SELECT count(*) FROM logs),
			(SELECT count(*) FROM private_notes),
			(SELECT count(*) FROM lists),
			(SELECT count(*) FROM bug_reports WHERE status IN ('open', 'triaged')),
			(SELECT count(*) FROM bug_reports),
			(SELECT count(*) FROM lume_follow_requests)
	`).Scan(
		&totalUsers,
		&verifiedUsers,
		&adminUsers,
		&totalBooks,
		&totalEditions,
		&totalLogs,
		&totalNotes,
		&totalLists,
		&openBugReports,
		&totalBugReports,
		&pendingFollowRequests,
	)
	if err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "adminOverviewFailed", "Falha ao carregar métricas administrativas", "")
	}

	return utils.Success(c, fiber.StatusOK, map[string]int64{
		"totalUsers":            totalUsers,
		"verifiedUsers":         verifiedUsers,
		"adminUsers":            adminUsers,
		"totalBooks":            totalBooks,
		"totalEditions":         totalEditions,
		"totalLogs":             totalLogs,
		"totalNotes":            totalNotes,
		"totalLists":            totalLists,
		"openBugReports":        openBugReports,
		"totalBugReports":       totalBugReports,
		"pendingFollowRequests": pendingFollowRequests,
	}, "Resumo administrativo carregado")
}

// AdminListUsers searches and lists users with role, verification status, and activity counts.
func (h *Handler) AdminListUsers(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()

	q := strings.TrimSpace(c.Query("q"))
	roleFilter := strings.ToLower(strings.TrimSpace(c.Query("role")))
	if roleFilter != "" && !isValidAdminRole(roleFilter) {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidRole", "Filtro de perfil inválido (use user ou admin)", "")
	}
	limit := parseLimit(c, 30)
	if limit > 100 {
		limit = 100
	}
	offset := parseAdminOffset(c)
	pattern := "%" + q + "%"

	rows, err := h.DB.Query(ctx, `
		SELECT
			u.id::text,
			u.username,
			COALESCE(u.display_name, u.username),
			u.email,
			u.role,
			u.is_public,
			(u.email_verified_at IS NOT NULL) AS email_verified,
			u.created_at,
			(SELECT count(*) FROM logs l WHERE l.user_id = u.id),
			(SELECT count(*) FROM bug_reports b WHERE b.user_id = u.id)
		FROM users u
		WHERE ($1 = '' OR u.username ILIKE $2 OR COALESCE(u.display_name, '') ILIKE $2 OR u.email ILIKE $2)
		  AND ($3 = '' OR u.role = $3)
		ORDER BY (u.role = 'admin') DESC, u.created_at DESC
		LIMIT $4 OFFSET $5
	`, q, pattern, roleFilter, limit, offset)
	if err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "adminUsersFailed", "Falha ao listar usuários", "")
	}
	defer rows.Close()

	users := []map[string]interface{}{}
	for rows.Next() {
		var (
			id, username, displayName, email, role string
			isPublic, emailVerified                bool
			createdAt                              time.Time
			logsCount, bugReportsCount             int64
		)
		if err := rows.Scan(&id, &username, &displayName, &email, &role, &isPublic, &emailVerified, &createdAt, &logsCount, &bugReportsCount); err != nil {
			return utils.Fail(c, fiber.StatusInternalServerError, "adminUsersFailed", "Falha ao ler usuários", "")
		}
		if role != models.RoleAdmin {
			role = models.RoleUser
		}
		users = append(users, map[string]interface{}{
			"id":              id,
			"username":        username,
			"displayName":     displayName,
			"email":           email,
			"role":            role,
			"isPublic":        isPublic,
			"emailVerified":   emailVerified,
			"createdAt":       createdAt,
			"logsCount":       logsCount,
			"bugReportsCount": bugReportsCount,
		})
	}
	if err := rows.Err(); err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "adminUsersFailed", "Falha ao listar usuários", "")
	}

	return utils.Success(c, fiber.StatusOK, users, "Usuários carregados")
}

// AdminUpdateUserRole promotes or demotes a user while preventing self-demotion.
func (h *Handler) AdminUpdateUserRole(c *fiber.Ctx) error {
	targetID := strings.TrimSpace(c.Params("id"))
	if _, err := uuid.Parse(targetID); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidUserId", "ID de usuário inválido", "")
	}
	var req struct {
		Role string `json:"role"`
	}
	if err := c.BodyParser(&req); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBody", "JSON inválido", err.Error())
	}
	nextRole := strings.ToLower(strings.TrimSpace(req.Role))
	if !isValidAdminRole(nextRole) {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidRole", "Perfil inválido (use user ou admin)", "")
	}
	actorID, _ := c.Locals("userId").(string)
	if actorID == targetID && nextRole != models.RoleAdmin {
		return utils.Fail(c, fiber.StatusBadRequest, "selfDemotionBlocked", "Você não pode remover o próprio acesso administrativo", "")
	}

	ctx, cancel := h.withTimeout(c)
	defer cancel()

	var id, username, email, role string
	err := h.DB.QueryRow(ctx, `
		UPDATE users
		SET role = $2
		WHERE id = $1::uuid
		RETURNING id::text, username, email, role
	`, targetID, nextRole).Scan(&id, &username, &email, &role)
	if errors.Is(err, pgx.ErrNoRows) {
		return utils.Fail(c, fiber.StatusNotFound, "notFound", "Usuário não encontrado", "")
	}
	if err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "roleUpdateFailed", "Falha ao atualizar perfil do usuário", "")
	}

	return utils.Success(c, fiber.StatusOK, map[string]string{
		"id":       id,
		"username": username,
		"email":    email,
		"role":     role,
	}, "Perfil do usuário atualizado")
}

// AdminVerifyUserEmail marks a user's email address as verified.
func (h *Handler) AdminVerifyUserEmail(c *fiber.Ctx) error {
	targetID := strings.TrimSpace(c.Params("id"))
	if _, err := uuid.Parse(targetID); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidUserId", "ID de usuário inválido", "")
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()

	tag, err := h.DB.Exec(ctx, `
		UPDATE users
		SET email_verified_at = COALESCE(email_verified_at, now())
		WHERE id = $1::uuid
	`, targetID)
	if err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "verifyEmailFailed", "Falha ao verificar e-mail do usuário", "")
	}
	if tag.RowsAffected() == 0 {
		return utils.Fail(c, fiber.StatusNotFound, "notFound", "Usuário não encontrado", "")
	}

	return utils.Success(c, fiber.StatusOK, map[string]interface{}{
		"id":            targetID,
		"emailVerified": true,
	}, "E-mail verificado com sucesso")
}

// AdminListBooks searches and lists books in the catalog with edition/log counts.
func (h *Handler) AdminListBooks(c *fiber.Ctx) error {
	ctx, cancel := h.withTimeout(c)
	defer cancel()

	q := strings.TrimSpace(c.Query("q"))
	limit := parseLimit(c, 30)
	if limit > 100 {
		limit = 100
	}
	offset := parseAdminOffset(c)
	pattern := "%" + q + "%"

	rows, err := h.DB.Query(ctx, `
		SELECT
			b.id::text,
			b.title,
			b.authors,
			b.language,
			b.publisher,
			b.publish_year,
			b.isbn_13,
			b.cover_url,
			b.created_at,
			(SELECT count(*) FROM book_editions e WHERE e.book_id = b.id),
			(SELECT count(*) FROM logs l WHERE l.book_id = b.id)
		FROM books b
		WHERE ($1 = '' OR b.title ILIKE $2 OR array_to_string(b.authors, ' ') ILIKE $2 OR COALESCE(b.isbn_13, '') ILIKE $2)
		ORDER BY b.created_at DESC
		LIMIT $3 OFFSET $4
	`, q, pattern, limit, offset)
	if err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "adminBooksFailed", "Falha ao listar livros", "")
	}
	defer rows.Close()

	books := []map[string]interface{}{}
	for rows.Next() {
		var (
			id, title                             string
			authors                               []string
			language, publisher, isbn13, coverURL *string
			publishYear                           *int
			createdAt                             time.Time
			editionsCount, logsCount              int64
		)
		if err := rows.Scan(&id, &title, &authors, &language, &publisher, &publishYear, &isbn13, &coverURL, &createdAt, &editionsCount, &logsCount); err != nil {
			return utils.Fail(c, fiber.StatusInternalServerError, "adminBooksFailed", "Falha ao ler livros", "")
		}
		if authors == nil {
			authors = []string{}
		}
		books = append(books, map[string]interface{}{
			"id":            id,
			"title":         title,
			"authors":       authors,
			"language":      language,
			"publisher":     publisher,
			"publishYear":   publishYear,
			"isbn13":        isbn13,
			"coverUrl":      coverURL,
			"createdAt":     createdAt,
			"editionsCount": editionsCount,
			"logsCount":     logsCount,
		})
	}
	if err := rows.Err(); err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "adminBooksFailed", "Falha ao listar livros", "")
	}

	return utils.Success(c, fiber.StatusOK, books, "Livros carregados")
}

// AdminDeleteBook removes a book entry from the catalog (cascading editions/logs).
func (h *Handler) AdminDeleteBook(c *fiber.Ctx) error {
	bookID := strings.TrimSpace(c.Params("id"))
	if _, err := uuid.Parse(bookID); err != nil {
		return utils.Fail(c, fiber.StatusBadRequest, "invalidBookId", "ID de livro inválido", "")
	}
	ctx, cancel := h.withTimeout(c)
	defer cancel()

	tag, err := h.DB.Exec(ctx, `DELETE FROM books WHERE id = $1::uuid`, bookID)
	if err != nil {
		return utils.Fail(c, fiber.StatusInternalServerError, "adminBookDeleteFailed", "Falha ao remover livro", "")
	}
	if tag.RowsAffected() == 0 {
		return utils.Fail(c, fiber.StatusNotFound, "notFound", "Livro não encontrado", "")
	}

	return utils.Success(c, fiber.StatusOK, map[string]bool{"deleted": true}, "Livro removido")
}
