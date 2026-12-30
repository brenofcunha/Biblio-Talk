import React, { useEffect, useState } from "react";
import { RefreshCw, Shield, ExternalLink } from "lucide-react";
import { request } from "./client";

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
  const [filter, setFilter] = useState("open");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [rev, setRev] = useState(0);

  useEffect(() => {
    if (user?.role !== "admin") return;
    const ac = new AbortController();
    setLoading(true);
    setError("");
    const query =
      filter && filter !== "all" ? "?status=" + encodeURIComponent(filter) : "";
    request("/admin/bugs" + query, { signal: ac.signal })
      .then((data) => {
        if (ac.signal.aborted) return;
        setItems(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!ac.signal.aborted) {
          setError(err?.message || "Falha ao carregar os reportes.");
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [filter, rev, user?.role]);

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

  return (
    <div className="adminPanel">
      <div className="adminTop">
        <div className="adminHeading">
          <Shield size={18} color="#8FC7A9" />
          <div>
            <h2>Triagem de Bugs</h2>
            <small>
              {loading
                ? "Atualizando lista…"
                : `${items.length} ${items.length === 1 ? "reporte" : "reportes"}`}
            </small>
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

      <div className="adminFilters" role="tablist" aria-label="Filtrar por status">
        {STATUS_FILTERS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={"adminFilterPill" + (filter === key ? " active" : "")}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="adminAlert" role="alert">
          {error}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="adminEmpty">
          Nenhum reporte encontrado neste filtro.
        </div>
      )}

      {items.length > 0 && (
        <div className="adminList" role="region" aria-label="Lista de reportes">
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
                    onChange={(e) => handleStatusChange(item, e.target.value)}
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
    </div>
  );
}
