import { samples, type Book } from "./model";
export const server = process.env.EXPO_PUBLIC_API_URL?.trim().replace(
  /\/+$/,
  "",
);
export async function search(q: string, signal: AbortSignal): Promise<Book[]> {
  if (!server)
    return samples.filter((b) =>
      b.title.toLowerCase().includes(q.toLowerCase()),
    );
  const r = await fetch(
    server + "/api/v1/books/search?q=" + encodeURIComponent(q),
    { signal, credentials: "omit" },
  );
  if (r.status === 401)
    throw Error("A API exige login. Use o catálogo de exemplo nesta versão.");
  const body = await r.json();
  if (!r.ok || !body.success || !Array.isArray(body.data))
    throw Error("Não foi possível consultar o catálogo.");
  return body.data;
}
