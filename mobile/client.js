import { dedupeBooksByWork } from "./model";

export const server = "/api/v1";
const SESSION_HINT_KEY = "lume.session.active";
let token = "";
let refreshInFlight = null;

function getHintStore() {
  if (typeof window === "undefined") return null;
  if (window.deviceStore) return window.deviceStore;
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

function hasSessionHint() {
  try {
    return getHintStore()?.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function setSessionHint(active) {
  try {
    const store = getHintStore();
    if (!store) return;
    if (active) store.setItem(SESSION_HINT_KEY, "1");
    else if (typeof store.removeItem === "function")
      store.removeItem(SESSION_HINT_KEY);
    else store.setItem(SESSION_HINT_KEY, "0");
  } catch {}
}

async function tryRefresh() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const r = await fetch(server + "/auth/refresh", {
        method: "POST",
        headers: { "X-Lume": "1", "Content-Type": "application/json" },
        credentials: "same-origin",
      });
      if (!r.ok) {
        setSessionHint(false);
        return null;
      }
      const j = await r.json();
      if (!j?.success || !j.data?.token || !j.data?.user?.id) {
        setSessionHint(false);
        return null;
      }
      token = j.data.token;
      setSessionHint(true);
      return j.data.user;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function restoreSession() {
  if (!hasSessionHint()) return null;
  return tryRefresh();
}

export async function request(path, opts = {}, retried = false) {
  const headers = {
    "X-Lume": "1",
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { "X-Lume-Session": "Bearer " + token } : {}),
  };
  const active = token;
  const r = await fetch(server + path, {
    ...opts,
    headers,
    credentials: "same-origin",
  }).catch(() => {
    throw Error("Sem conexão. Tente novamente.");
  });
  // The preview backend may predate the personalization migration.
  if (path === "/users/me/personalization" && r.status === 404) {
    if (opts.method === "PUT") return false;
    return {offlineSetup:true};
  }
  const isAuthPath =
    path === "/auth/login" ||
    path === "/auth/register" ||
    path === "/auth/refresh";
  if (path !== "/auth/password" && r.status === 401 && active && !isAuthPath && !retried) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return request(path, opts, true);
    }
  }
  let j = { success: r.status === 204 };
  if (r.status !== 204) {
    if (typeof r.text === "function") {
      const text = await r.text();
      if (text) {
        try {
          j = JSON.parse(text);
        } catch {
          j = { success: false, message: "Resposta inesperada do servidor." };
        }
      }
    } else if (typeof r.json === "function") {
      j = (await r.json()) || { success: false };
    }
  }
  if (path !== "/auth/password" && r.status === 401 && active && active === token && !isAuthPath) {
    token = "";
    setSessionHint(false);
    window.dispatchEvent(new Event("expired"));
    throw Error("Sessão expirada. Entre novamente.");
  }
  if (!r.ok || !j.success) {
    const detail = j?.error?.details?.trim();
    const base = j?.message?.trim();
    const message =
      r.status === 401
        ? path === "/auth/password" ? "Senha atual incorreta." : "E-mail ou senha incorretos."
        : detail && base && detail !== base
          ? `${base}: ${detail}`
          : detail || base || "Tente novamente.";
    throw Object.assign(Error(message),{status:r.status});
  }
  return j.data;
}

export async function login(email, password) {
  const d = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (!d?.token || !d.user?.id) throw Error("Resposta de login inválida.");
  token = d.token;
  setSessionHint(true);
  return d.user;
}

export async function logout() {
  const pending = request("/auth/logout", { method: "POST" });
  token = "";
  setSessionHint(false);
  try {
    await pending;
  } catch {}
}

export async function search(q, signal) {
  return (
    (await request(
      q ? "/books/search?q=" + encodeURIComponent(q) : "/books/popular?limit=8",
      { signal },
    )) || []
  );
}

export async function getBookEditions(bookId, signal) {
  if (!bookId || String(bookId).startsWith("demo-")) return [];
  return (
    (await request("/books/" + encodeURIComponent(bookId) + "/editions", {
      signal,
    })) || []
  );
}

export async function selectShelfEdition(bookId, editionId) {
  return request("/shelf/" + encodeURIComponent(bookId) + "/edition", {
    method: "PATCH",
    body: JSON.stringify({ editionId }),
  });
}

export async function discover(q, signal, partial) {
  let localRows = [];
  let localError = null;
  try {
    const rows = await search(q, signal);
    localRows = dedupeBooksByWork(rows || [], q);
    if (!signal.aborted && localRows.length) partial?.(localRows);
  } catch (e) {
    if (signal.aborted) throw e;
    localError = e;
  }
  // Backend /books/search already queries local DB + Google Books + Open Library.
  // Only fall back to client-side /catalog when backend fails or returns sparse results (< 3),
  // avoiding redundant browser requests and Google Books 429 rate-limit errors.
  if (q.length < 3 || (!localError && localRows.length >= 3)) {
    if (localError) throw localError;
    return localRows;
  }
  try {
    const extraRows =
      (await request("/catalog?q=" + encodeURIComponent(q), { signal })) || [];
    if (localError && !extraRows.length) throw localError;
    return dedupeBooksByWork([...localRows, ...extraRows], q);
  } catch (extraErr) {
    if (localRows.length) return localRows;
    throw localError || extraErr;
  }
}
