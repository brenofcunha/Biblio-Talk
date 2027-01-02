import React, { useEffect, useState } from "react";
import { X, Bug, CheckCircle2, AlertCircle } from "lucide-react";
import { request } from "./client";

export const BUG_CATEGORIES = [
  ["ui", "Interface / Visual"],
  ["search", "Busca"],
  ["books", "Livros / Catálogo"],
  ["profile", "Perfil"],
  ["other", "Outro"],
];

const APP_VERSION = "0.2.0";

export function BugReportModal({ open, onClose, onSuccess, c, screenName }) {
  const [category, setCategory] = useState("ui");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const trimmed = description.trim();
  const count = description.length;
  const canSubmit = !busy && trimmed.length >= 5 && count <= 1000;

  async function submit(e) {
    e.preventDefault();
    if (!canSubmit) {
      if (trimmed.length < 5) {
        setError("Descreva o problema com pelo menos 5 caracteres.");
      }
      return;
    }
    setBusy(true);
    setError("");
    try {
      const rawHref =
        typeof window !== "undefined" && window.location
          ? window.location.href
          : "";
      const pageUrl = /^https?:\/\//i.test(rawHref)
        ? rawHref
        : "app://lume/" + encodeURIComponent(screenName || "inicio");
      const appVersion =
        (typeof window !== "undefined" && window.lumeNative?.appVersion) ||
        APP_VERSION;
      const userAgent =
        typeof navigator !== "undefined" && navigator.userAgent
          ? navigator.userAgent
          : "";
      await request("/bugs", {
        method: "POST",
        body: JSON.stringify({
          category,
          description: trimmed,
          page_url: pageUrl,
          app_version: appVersion,
          user_agent: userAgent,
        }),
      });
      setDescription("");
      setCategory("ui");
      onSuccess?.("Problema reportado com sucesso. Obrigado!");
      onClose();
    } catch (err) {
      setError(err?.message || "Não foi possível enviar o reporte agora.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="lumeModalBackdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      style={{
        "--card": c.card,
        "--ink": c.texto,
        "--sub": c.suave,
        "--green": c.verde,
        "--line": c.linha,
        "--on": c.sobre,
        "--base": c.fundo,
      }}
    >
      <div
        className="lumeModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bug-report-title"
      >
        <div className="lumeModalHeader">
          <div className="lumeModalTitle">
            <Bug size={18} color={c.verde} />
            <h2 id="bug-report-title">Reportar problema</h2>
          </div>
          <button
            type="button"
            className="lumeIconBtn"
            aria-label="Fechar"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="lumeModalForm">
          <label className="lumeField">
            <span>Categoria</span>
            <select
              value={category}
              disabled={busy}
              onChange={(e) => setCategory(e.target.value)}
            >
              {BUG_CATEGORIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="lumeField">
            <div className="lumeFieldRow">
              <span>O que aconteceu?</span>
              <span className={"lumeCounter" + (count > 950 ? " warn" : "")}>
                {count}/1000
              </span>
            </div>
            <textarea
              rows={4}
              maxLength={1000}
              disabled={busy}
              placeholder="Conte brevemente o que não funcionou como esperado..."
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (error) setError("");
              }}
            />
          </label>

          <p className="lumeHint">
            A tela atual e informações básicas do dispositivo serão enviadas
            automaticamente para ajudar no diagnóstico.
          </p>

          {error && (
            <div className="lumeInlineError" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <div className="lumeModalActions">
            <button
              type="button"
              className="lumeBtnGhost"
              disabled={busy}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="lumeBtnPrimary"
              disabled={!canSubmit}
            >
              {busy ? "Enviando…" : "Enviar reporte"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ToastBanner({ toast, onDismiss, c }) {
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => onDismiss?.(), 4200);
    return () => clearTimeout(id);
  }, [toast, onDismiss]);

  if (!toast) return null;
  const isError = toast.kind === "error";
  return (
    <div
      className={"lumeToast" + (isError ? " isError" : "")}
      role={isError ? "alert" : "status"}
      style={{
        "--card": c.card,
        "--ink": c.texto,
        "--sub": c.suave,
        "--green": c.verde,
        "--line": c.linha,
        "--base": c.fundo,
      }}
    >
      {isError ? (
        <AlertCircle size={16} color="#e58c79" />
      ) : (
        <CheckCircle2 size={16} color={c.verde} />
      )}
      <span>{toast.text}</span>
    </div>
  );
}
