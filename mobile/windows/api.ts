export const server = "/api/v1";
let token = "";
export async function request(path, opts = {}) {
  const headers = {
    "X-Lume": "1",
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: "Bearer " + token } : {}),
  };
  const active = token;
  const r = await fetch(server + path, {
    ...opts,
    headers,
    credentials: "omit",
  }).catch(() => {
    throw Error("Abra o Lume pelo iniciador e mantenha a janela aberta.");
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
