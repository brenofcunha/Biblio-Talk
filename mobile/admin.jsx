import React, { useEffect, useState, useCallback } from "react";
import {
  RefreshCw,
  Shield,
  ExternalLink,
  Bug,
  BarChart3,
  Users,
  BookOpen,
  Search,
  Check,
  Trash2,
} from "lucide-react";
import { request } from "./client";

const SECTION_TABS = [
  ["bugs", "Bugs", Bug],
  ["overview", "Resumo", BarChart3],
  ["users", "Usuários", Users],
  ["books", "Catálogo", BookOpen],
];

const STATUS_FILTERS = [
  ["all", "Todos"],
  ["open", "Abertos"],
  ["triaged", "Em triagem"],
  ["resolved", "Resolvidos"],
  ["ignored", "Ignorados"],
];

const STATUS_OPTIONS = [
  ["open", "Aberto"],
  ["triaged", "Em triagem"],
  ["resolved", "Resolvido"],
  ["ignored", "Ignorado"],
];

const CATEGORY_LABELS = {
  ui: "Interface",
  search: "Busca",
  books: "Livros",
  profile: "Perfil",
  other: "Outro",
};

const ROLE_FILTERS = [
  ["", "Todos"],
  ["admin", "Admins"],
  ["user", "Comuns"],
];

function formatDate(raw, locale) {
  if (!raw) return "—";
  try {
    return new Date(raw).toLocaleString(locale || "pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return String(raw);
  }
}

function shortUrl(raw) {
  if (!raw) return "—";
  try {
    const u = new URL(raw);
    return u.pathname + u.search + u.hash || "/";
  } catch {
    return raw.length > 48 ? raw.slice(0, 48) + "…" : raw;
  }
}

export function AdminPanel({ user, locale, onNotify }) {
  const [section, setSection] = useState("bugs");
  const [filter, setFilter] = useState("open");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [rev, setRev] = useState(0);

  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userQuery, setUserQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [books, setBooks] = useState([]);
  const [bookQuery, setBookQuery] = useState("");

  const isAdmin = user?.role === "admin";

  const loadBugs = useCallback(async (signal, statusFilter) => {
    setLoading(true);
    setError("");
    const query =
      statusFilter && statusFilter !== "all"
        ? "?status=" + encodeURIComponent(statusFilter)
        : "";
    try {
      const data = await request("/admin/bugs" + query, { signal });
      if (!signal?.aborted) setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!signal?.aborted)
        setError(err?.message || "Falha ao carregar os reportes.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  const loadOverview = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const data = await request("/admin/overview", { signal });
      if (!signal?.aborted) setOverview(data || null);
    } catch (err) {
      if (!signal?.aborted)
        setError(err?.message || "Falha ao carregar as métricas.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async (signal, q, role) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ limit: "50" });
    if (q.trim()) params.set("q", q.trim());
    if (role) params.set("role", role);
    try {
      const data = await request("/admin/users?" + params.toString(), {
        signal,
      });
      if (!signal?.aborted) setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!signal?.aborted)
        setError(err?.message || "Falha ao listar usuários.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  const loadBooks = useCallback(async (signal, q) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ limit: "50" });
    if (q.trim()) params.set("q", q.trim());
    try {
      const data = await request("/admin/books?" + params.toString(), {
        signal,
      });
      if (!signal?.aborted) setBooks(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!signal?.aborted)
        setError(err?.message || "Falha ao listar livros.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    const ac = new AbortController();
    if (section === "bugs") loadBugs(ac.signal, filter);
    else if (section === "overview") loadOverview(ac.signal);
    else if (section === "users") loadUsers(ac.signal, userQuery, roleFilter);
    else if (section === "books") loadBooks(ac.signal, bookQuery);
    return () => ac.abort();
  }, [
    isAdmin,
    section,
    filter,
    roleFilter,
    rev,
    loadBugs,
    loadOverview,
    loadUsers,
    loadBooks,
  ]);

  async function handleStatusChange(report, nextStatus) {
    if (!report?.id || nextStatus === report.status || updatingId) return;
    const prevItems = items;
    setUpdatingId(report.id);
    setItems((curr) => {
      const updated = curr.map((item) =>
        item.id === report.id ? { ...item, status: nextStatus } : item,
      );
      if (filter !== "all" && nextStatus !== filter) {
        return updated.filter((item) => item.id !== report.id);
      }
      return updated;
    });
    try {
      await request("/admin/bugs/" + encodeURIComponent(report.id), {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      onNotify?.("Status atualizado.", "success");
    } catch (err) {
      setItems(prevItems);
      onNotify?.(
        err?.message || "Não foi possível atualizar o status.",
        "error",
      );
    } finally {
      setUpdatingId("");
    }
  }

  async function handleToggleRole(target) {
    const nextRole = target.role === "admin" ? "user" : "admin";
    const prompt =
      nextRole === "admin"
        ? `Promover @${target.username} para administrador?`
        : `Remover acesso administrativo de @${target.username}?`;
    if (!confirm(prompt)) return;
    setUpdatingId("role:" + target.id);
    try {
      await request("/admin/users/" + encodeURIComponent(target.id) + "/role", {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((curr) =>
        curr.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u)),
      );
      onNotify?.(
        nextRole === "admin"
          ? `@${target.username} agora é administrador.`
          : `@${target.username} voltou para perfil comum.`,
        "success",
      );
    } catch (err) {
      onNotify?.(err?.message || "Não foi possível atualizar o perfil.", "error");
    } finally {
      setUpdatingId("");
    }
  }

  async function handleVerifyEmail(target) {
    setUpdatingId("verify:" + target.id);
    try {
      await request(
        "/admin/users/" + encodeURIComponent(target.id) + "/verify-email",
        { method: "POST" },
      );
      setUsers((curr) =>
        curr.map((u) =>
          u.id === target.id ? { ...u, emailVerified: true } : u,
        ),
      );
      onNotify?.(`E-mail de @${target.username} verificado.`, "success");
    } catch (err) {
      onNotify?.(
        err?.message || "Não foi possível verificar o e-mail.",
        "error",
      );
    } finally {
      setUpdatingId("");
    }
  }

  async function handleDeleteBook(book) {
    if (
      !confirm(
        `Remover "${book.title}" do catálogo? Edições e registros vinculados também serão removidos.`,
      )
    )
      return;
    setUpdatingId("book:" + book.id);
    try {
      await request("/admin/books/" + encodeURIComponent(book.id), {
        method: "DELETE",
      });
      setBooks((curr) => curr.filter((b) => b.id !== book.id));
      onNotify?.(`"${book.title}" removido do catálogo.`, "success");
    } catch (err) {
      onNotify?.(err?.message || "Não foi possível remover o livro.", "error");
    } finally {
      setUpdatingId("");
    }
  }

  const heading =
    section === "bugs"
      ? ["Triagem de Bugs", `${items.length} ${items.length === 1 ? "reporte" : "reportes"}`]
      : section === "overview"
        ? ["Resumo da Plataforma", "Indicadores em tempo real"]
        : section === "users"
          ? ["Gestão de Usuários", `${users.length} ${users.length === 1 ? "usuário" : "usuários"}`]
          : ["Catálogo de Livros", `${books.length} ${books.length === 1 ? "livro" : "livros"}`];

  return (
    <div className="adminPanel">
      <div className="adminTop">
        <div className="adminHeading">
          <Shield size={18} color="#8FC7A9" />
          <div>
            <h2>{heading[0]}</h2>
            <small>{loading ? "Atualizando…" : heading[1]}</small>
          </div>
        </div>
        <button
          type="button"
          className="adminRefreshBtn"
          disabled={loading}
          onClick={() => setRev((n) => n + 1)}
        >
          <RefreshCw size={14} />
          <span>Atualizar</span>
        </button>
      </div>

      <div
        className="adminSectionTabs"
        role="tablist"
        aria-label="Seções administrativas"
      >
        {SECTION_TABS.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={section === key}
            className={"adminFilterPill" + (section === key ? " active" : "")}
            onClick={() => setSection(key)}
          >
            <Icon size={14} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="adminAlert" role="alert">
          {error}
        </div>
      )}

      {section === "bugs" && (
        <>
          <div
            className="adminFilters"
            role="tablist"
            aria-label="Filtrar por status"
          >
            {STATUS_FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={
                  "adminFilterPill" + (filter === key ? " active" : "")
                }
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {!loading && !error && items.length === 0 && (
            <div className="adminEmpty">
              Nenhum reporte encontrado neste filtro.
            </div>
          )}

          {items.length > 0 && (
            <div
              className="adminList"
              role="region"
              aria-label="Lista de reportes"
            >
              {items.map((item) => {
                const authorLabel = item.user?.username
                  ? "@" + item.user.username
                  : "Anônimo";
                const categoryLabel =
                  CATEGORY_LABELS[item.category] || item.category || "Outro";
                const isSaving = updatingId === item.id;
                return (
                  <article key={item.id} className="adminCard">
                    <div className="adminCardHead">
                      <div className="adminCardMeta">
                        <span className="adminBadge">{categoryLabel}</span>
                        <span className="adminAuthor">{authorLabel}</span>
                        <span className="adminDate">
                          {formatDate(item.createdAt, locale)}
                        </span>
                      </div>
                      <select
                        aria-label="Status do reporte"
                        className={"adminStatusSelect status-" + item.status}
                        value={item.status}
                        disabled={isSaving}
                        onChange={(e) =>
                          handleStatusChange(item, e.target.value)
                        }
                      >
                        {STATUS_OPTIONS.map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <p className="adminDesc">{item.description}</p>

                    <div className="adminCardFoot">
                      <span className="adminUrl" title={item.pageUrl || ""}>
                        <ExternalLink size={12} />
                        <span>{shortUrl(item.pageUrl)}</span>
                      </span>
                      {(item.userAgent || item.appVersion || item.pageUrl) && (
                        <details className="adminDetails">
                          <summary>Detalhes técnicos</summary>
                          <div className="adminTechGrid">
                            {item.pageUrl && (
                              <div>
                                <strong>URL:</strong> {item.pageUrl}
                              </div>
                            )}
                            {item.appVersion && (
                              <div>
                                <strong>Versão:</strong> {item.appVersion}
                              </div>
                            )}
                            {item.userAgent && (
                              <div>
                                <strong>Dispositivo:</strong> {item.userAgent}
                              </div>
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {section === "overview" && overview && (
        <div className="adminMetricsGrid">
          {[
            ["Usuários", overview.totalUsers],
            ["Verificados", overview.verifiedUsers],
            ["Admins", overview.adminUsers],
            ["Livros", overview.totalBooks],
            ["Edições", overview.totalEditions],
            ["Resenhas / Logs", overview.totalLogs],
            ["Anotações", overview.totalNotes],
            ["Listas", overview.totalLists],
            ["Bugs ativos", overview.openBugReports],
            ["Total bugs", overview.totalBugReports],
            ["Pedidos seguir", overview.pendingFollowRequests],
          ].map(([label, val]) => (
            <div key={label} className="adminMetricCard">
              <strong>{val ?? 0}</strong>
              <small>{label}</small>
            </div>
          ))}
        </div>
      )}

      {section === "users" && (
        <>
          <form
            className="adminSearchForm"
            onSubmit={(e) => {
              e.preventDefault();
              setRev((n) => n + 1);
            }}
          >
            <input
              aria-label="Buscar usuário"
              placeholder="Buscar por @, nome ou e-mail"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
            />
            <button
              type="submit"
              className="adminRefreshBtn"
              disabled={loading}
              aria-label="Pesquisar usuários"
            >
              <Search size={14} />
            </button>
          </form>

          <div
            className="adminFilters"
            role="tablist"
            aria-label="Filtrar por perfil"
          >
            {ROLE_FILTERS.map(([val, label]) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={roleFilter === val}
                className={
                  "adminFilterPill" + (roleFilter === val ? " active" : "")
                }
                onClick={() => setRoleFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>

          {!loading && !error && users.length === 0 && (
            <div className="adminEmpty">Nenhum usuário encontrado.</div>
          )}

          {users.length > 0 && (
            <div className="adminList">
              {users.map((u) => {
                const isSelf = u.id === user?.id;
                const roleBusy = updatingId === "role:" + u.id;
                const verifyBusy = updatingId === "verify:" + u.id;
                return (
                  <article key={u.id} className="adminCard">
                    <div className="adminCardHead">
                      <div className="adminCardMeta">
                        <span
                          className={
                            "adminBadge" +
                            (u.role === "admin" ? " is-admin" : "")
                          }
                        >
                          {u.role === "admin" ? "Admin" : "Usuário"}
                        </span>
                        <span
                          className={
                            "adminBadge" +
                            (u.emailVerified ? " is-ok" : " is-warn")
                          }
                        >
                          {u.emailVerified ? "Verificado" : "Pendente"}
                        </span>
                        <span className="adminAuthor">
                          {u.displayName || u.username} (@{u.username})
                        </span>
                      </div>
                      <span className="adminDate">
                        {formatDate(u.createdAt, locale)}
                      </span>
                    </div>
                    <div className="adminDate">
                      {u.email} · {u.logsCount} logs · {u.bugReportsCount}{" "}
                      reportes
                    </div>
                    <div className="adminActionRow">
                      {!u.emailVerified && (
                        <button
                          type="button"
                          className="adminRefreshBtn"
                          disabled={verifyBusy}
                          onClick={() => handleVerifyEmail(u)}
                        >
                          <Check size={14} />
                          <span>
                            {verifyBusy ? "Verificando…" : "Verificar e-mail"}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="adminRefreshBtn"
                        disabled={roleBusy || isSelf}
                        onClick={() => handleToggleRole(u)}
                      >
                        <Shield size={14} />
                        <span>
                          {isSelf
                            ? "Sua conta"
                            : u.role === "admin"
                              ? "Remover admin"
                              : "Tornar admin"}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {section === "books" && (
        <>
          <form
            className="adminSearchForm"
            onSubmit={(e) => {
              e.preventDefault();
              setRev((n) => n + 1);
            }}
          >
            <input
              aria-label="Buscar livro"
              placeholder="Buscar por título, autor ou ISBN-13"
              value={bookQuery}
              onChange={(e) => setBookQuery(e.target.value)}
            />
            <button
              type="submit"
              className="adminRefreshBtn"
              disabled={loading}
              aria-label="Pesquisar livros"
            >
              <Search size={14} />
            </button>
          </form>

          {!loading && !error && books.length === 0 && (
            <div className="adminEmpty">Nenhum livro encontrado.</div>
          )}

          {books.length > 0 && (
            <div className="adminList">
              {books.map((b) => {
                const isDeleting = updatingId === "book:" + b.id;
                return (
                  <article key={b.id} className="adminCard">
                    <div className="adminCardHead">
                      <div className="adminCardMeta">
                        {b.language && (
                          <span className="adminBadge">
                            {b.language.toUpperCase()}
                          </span>
                        )}
                        <span className="adminAuthor">{b.title}</span>
                      </div>
                      <button
                        type="button"
                        className="adminRefreshBtn adminDangerBtn"
                        disabled={isDeleting}
                        onClick={() => handleDeleteBook(b)}
                      >
                        <Trash2 size={14} />
                        <span>{isDeleting ? "Removendo…" : "Remover"}</span>
                      </button>
                    </div>
                    <div className="adminDate">
                      {(b.authors || []).join(", ") || "Autor desconhecido"}
                      {b.publisher ? ` · ${b.publisher}` : ""}
                      {b.publishYear ? ` · ${b.publishYear}` : ""} ·{" "}
                      {b.editionsCount} edições · {b.logsCount} logs
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
