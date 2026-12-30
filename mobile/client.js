export const server = "/api/v1";
let token = "";
export async function request(path, opts = {}) {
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
  const j = r.status === 204 ? { success: true } : await r.json();
  if (r.status === 401 && active && active === token) {
    token = "";
    window.dispatchEvent(new Event("expired"));
    throw Error("Sessão expirada. Entre novamente.");
  }
  if (!r.ok || !j.success)
    throw Error(
      r.status === 401
        ? "E-mail ou senha incorretos."
        : j.message || "Tente novamente.",
    );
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

export async function discover(q, signal, partial) {
  const base = search(q, signal).then((rows) => {
    if (!signal.aborted && rows.length) partial?.(rows);
    return rows;
  });
  if (q.length < 3) return base;
  const [local, extra] = await Promise.allSettled([
    base,
    request("/catalog?q=" + encodeURIComponent(q), { signal }),
  ]);
  if (local.status === "rejected" && !extra.value?.length) throw local.reason;
  const norm = (s) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  const books = new Map();
  for (const b of [...(local.value || []), ...(extra.value || [])]) {
    const key = norm(b.title) + "|" + norm(b.authors?.[0] || "");
    if (!books.has(key)) books.set(key, b);
  }
  const rank = (b) => {
    const t = norm(b.title),
      v = norm(q);
    return t === v ? 0 : t.startsWith(v) ? 1 : t.includes(v) ? 2 : 3;
  };
  return [...books.values()].sort((a, b) => rank(a) - rank(b));
}
