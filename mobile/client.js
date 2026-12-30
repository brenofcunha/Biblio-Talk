import { dedupeBooksByWork } from "./model";

export const server = "/api/v1";
let token = "";
let refreshInFlight = null;

async function tryRefresh() {
  if (typeof window !== "undefined" && "ReactNativeWebView" in window)
    return null;
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const r = await fetch(server + "/auth/refresh", {
        method: "POST",
        headers: { "X-Lume": "1", "Content-Type": "application/json" },
        credentials: "same-origin",
      });
      if (!r.ok) return null;
      const j = await r.json();
      if (!j?.success || !j.data?.token || !j.data?.user?.id) return null;
      token = j.data.token;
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
  return d.user;
}

export async function logout() {
  const pending = request("/auth/logout", { method: "POST" });
  token = "";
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
  const base = search(q, signal).then((rows) => {
    const cleaned = dedupeBooksByWork(rows || [], q);
    if (!signal.aborted && cleaned.length) partial?.(cleaned);
    return cleaned;
  });
  if (q.length < 3) return base;
  const [local, extra] = await Promise.allSettled([
    base,
    request("/catalog?q=" + encodeURIComponent(q), { signal }),
  ]);
  if (local.status === "rejected" && !extra.value?.length) throw local.reason;
  const localRows = local.status === "fulfilled" ? local.value || [] : [];
  const extraRows = extra.status === "fulfilled" ? extra.value || [] : [];
  return dedupeBooksByWork([...localRows, ...extraRows], q);
}
