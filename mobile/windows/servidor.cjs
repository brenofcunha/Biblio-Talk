const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const host = "127.0.0.1:18436",
  target = "https://api-bibliotalk.189.24.42.228.sslip.io";
const api = new Set([
  "books/search",
  "books/popular",
  "feed",
  "feed/global",
  "feed/reviews",
]);
const app = http.createServer(async (req, res) => {
  const fail = (status, message) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: false, message }));
  };
  try {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; img-src data: https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:",
    );
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return fail(403, "Origem inválida");
    if (req.url === "/" && req.method === "GET") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(fs.readFileSync(path.join(__dirname, "Lume.html")));
    }
    if (req.headers["x-lume"] !== "1" || !req.url.startsWith("/api/v1/"))
      return fail(404, "Rota inválida");
    const url = new URL(target + req.url),
      route = url.pathname.slice(8);
    const allowed =
      api.has(route) ||
      /^(books\/[\da-f-]+|users\/[\w.%-]+\/shelf)$/.test(route)
        ? ["GET"]
        : [
              "auth/login",
              "auth/logout",
              "auth/register",
              "auth/email/verify",
              "auth/email/verify-request",
            ].includes(route)
          ? ["POST"]
          : /^(notes|logs)\/[\da-f-]+\/comments$/.test(route)
            ? ["GET", "POST"]
            : /^(notes|logs)\/[\da-f-]+\/like$/.test(route)
              ? ["POST", "DELETE"]
              : route === "shelf/"
                ? ["PUT"]
                : /^shelf\/[\da-f-]+$/.test(route)
                  ? ["DELETE"]
                  : [];
    if (!allowed.includes(req.method)) return fail(404, "Rota inválida");
    const headers = { Accept: "application/json" };
    if (req.headers.authorization)
      headers.Authorization = req.headers.authorization;
    let body;
    if (["PUT", "POST"].includes(req.method)) {
      let size = 0,
        parts = [];
      for await (const part of req) {
        size += part.length;
        if (size > 8192) return fail(413, "Dados muito longos");
        parts.push(part);
      }
      if (size) {
        const payload = JSON.parse(Buffer.concat(parts).toString());
        body = JSON.stringify(payload);
        headers["Content-Type"] = "application/json";
      }
    }
    const response = await fetch(url, {
      method: req.method,
      body,
      headers,
      signal: AbortSignal.timeout(45000),
      redirect: "error",
    });
    const data = await response.text();
    if (data) JSON.parse(data);
    res.writeHead(response.status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(data);
  } catch {
    fail(
      502,
      "Não foi possível acessar a API do Lume. Verifique a conexão e tente novamente.",
    );
  }
});
app.on("error", () => {
  console.error("Feche a outra janela do Lume e tente novamente.");
  process.exitCode = 1;
});
app.listen(18436, "127.0.0.1", () => {
  console.log(
    "Lume aberto em http://" + host + "  |  Mantenha esta janela aberta.",
  );
  if (process.platform === "win32")
    require("child_process").spawn("explorer.exe", ["http://" + host + "/"]);
});
