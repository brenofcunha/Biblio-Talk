# STATUS — Reporte de Bugs & Painel Admin (Lume / Biblio-Talk)

**Data:** 2026-12-30  
**Branch atual:** `develop`  
**Status geral:** Pronto para revisão e aprovação (sem `git push` para `main`, sem aplicação de migrations em produção e sem deploy na VPS).

---

## Resumo das Entregas

### Bloco 1 — Banco de Dados e Contratos
- **Migration `0020_bug_reports` (`up` / `down`):**
  - Alinha de forma idempotente a tabela `bug_reports` (compatível com bancos que já executaram `0018_bug_reports`).
  - Permite `user_id` nullable (`ON DELETE SET NULL`), adiciona `app_version` e `user_agent`, relaxa obrigatoriedade legada de `title`, aplica CHECK constraints para `category` (`ui`, `search`, `books`, `profile`, `other`) e `status` (`open`, `triaged`, `resolved`, `ignored`), além de manter o índice `(status, created_at DESC)`.
- **Migration `0021_admin_role_and_comment_moderation` (`up` / `down`):**
  - Adiciona coluna `role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'))` na tabela `users`.
  - Adiciona colunas de soft delete (`deleted_at`, `deleted_by`, `delete_reason`) em `comments` e `note_comments`, com índices parciais (`WHERE deleted_at IS NULL`).
  - **Segurança:** Nenhum endpoint HTTP permite alterar `role`. Todas as queries públicas e contagens de comentários (`LogRepository`, `DiaryRepository`, `FeedRepository`, `UserRepository`) passam a filtrar `deleted_at IS NULL`.

### Bloco 2 — Backend Go/Fiber
- **RBAC e Auth (`RequireAdmin`):**
  - `models.User`, `UserRepository`, `utils.Claims` e `AuthService` propagam `role` no JWT e em `/auth/me` / `/users/me` (sem expor em perfis públicos).
  - Middleware `middleware.RequireAdmin` consulta a `role` ao vivo no banco de dados (promoções/revogações manuais entram em vigor imediatamente) e retorna `403 Forbidden` para não-admins.
- **Reporte de Bugs (`POST /api/bugs` e `/api/v1/bugs`):**
  - Valida `category` (`ui`, `search`, `books`, `profile`, `other`) e `description` (5 a 1000 caracteres).
  - Sanitiza e trunca `page_url`, `app_version` e `user_agent`. Sem upload de anexos/screenshots neste MVP.
  - Rate limit dedicado (`middleware.BugReportRateLimiter`): máx. 5 requisições a cada 10 minutos por `user_id` (quando logado) ou IP, retornando `429 Too Many Requests`.
  - Retorna `201 Created` com `{ id, status: "open" }`.
- **Endpoints Admin (`/api/admin/*` e `/api/v1/admin/*`, protegidos por `AuthRequired` + `RequireAdmin`):**
  - `GET /api/admin/bugs?status=open`: lista reportes ordenados por `created_at DESC` com dados básicos do autor quando autenticado.
  - `PATCH /api/admin/bugs/:id`: atualiza `status` (`open`, `triaged`, `resolved`, `ignored`).
  - `DELETE /api/admin/comments/:id`: executa soft delete (`deleted_at`, `deleted_by`, `delete_reason` opcional) em `comments` (e fallback em `note_comments`).

### Bloco 3 — Frontend React / TypeScript
- **Modal "Reportar problema" (`mobile/bugReport.jsx`):**
  - Botão discreto no menu do Perfil e em Configurações, tema escuro minimalista de baixo brilho.
  - Select de categoria, textarea com contador `0/1000`, aviso de captura automática de tela/dispositivo e envio silencioso de `window.location.href`, `navigator.userAgent` e `app_version` para `POST /bugs`.
  - Feedback visual via toast (`ToastBanner`). Sem campo de upload/screenshot.
- **Moderação de comentários somente Admin (`mobile/connected.jsx`):**
  - Ícone discreto de lixeira exibido exclusivamente quando `user.role === 'admin'`.
  - Confirmação inline com campo opcional para motivo; chama `DELETE /admin/comments/:id` e remove o comentário da lista local imediatamente.
- **Painel `/admin` (`mobile/admin.jsx` + roteamento protegido em `mobile/browser.tsx`):**
  - Rota `/admin` protegida com redirecionamento automático para `/` caso o usuário não seja `admin`.
  - Link discreto para `"Painel Admin"` exibido apenas no Perfil e em Configurações quando `user.role === 'admin'`.
  - Filtros por status (`Todos`, `Abertos`, `Em triagem`, `Resolvidos`, `Ignorados`), progressive disclosure para detalhes técnicos e seletor rápido de status conectado a `PATCH /admin/bugs/:id`.

---

## Validações Executadas

- [x] `cd backend && go test -count=1 ./...` — **PASS** (inclui testes unitários e HTTP de `RequireAdmin`, validação/rate limit 429 de `POST /api/bugs`, RBAC 401/403/200 e moderação em `/api/admin/*`)
- [x] `cd backend && go build ./cmd/api ./cmd/migrate` — **PASS**
- [x] `cd frontend && npm run build` (`tsc --noEmit && vite build`) — **PASS**

---

## Promoção Manual de Admin (SQL)

Após aplicar as migrations `0020` e `0021` no banco, promova a conta administradora manualmente executando:

```sql
UPDATE users SET role = 'admin' WHERE email = 'SEU_EMAIL';
```

---

## Próximos Passos (Aguardando Confirmação)

- [ ] Aprovação para commit / merge / `git push` para `main`
- [ ] Aprovação para aplicar as migrations `0020` e `0021` em produção
- [ ] Aprovação para deploy do backend na VPS (`srv2231291`) e frontend na Vercel
