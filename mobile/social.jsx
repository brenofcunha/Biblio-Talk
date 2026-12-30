import React, { useState, useEffect } from "react";
import { request } from "./client";
const path = (name) => "/users/" + encodeURIComponent(name);
export function Follow({ name, user, known, onChange }) {
  const [value, set] = useState(known),
    [busy, B] = useState(false),
    [msg, M] = useState("");
  useEffect(() => {
    let alive = true;
    const sync = (e) => {
      if (e.detail.name === name) set(e.detail.value);
    };
    window.addEventListener("follow", sync);
    if (known == null && name && user && name !== user.username)
      profile(name)
        .then((p) => alive && set(p.isFollowing))
        .catch(() => {});
    return () => {
      alive = false;
      window.removeEventListener("follow", sync);
    };
  }, [name, user, known]);
  if (!user || !name || name === user.username || value == null) return null;
  return (
    <span>
      <button
        className="follow"
        disabled={busy}
        onClick={async () => {
          B(true);
          M("");
          try {
            const d = await request(path(name) + "/follow", {
              method: value ? "DELETE" : "POST",
            });
            cache.delete(name);
            window.dispatchEvent(
              new CustomEvent("follow", {
                detail: { name, value: d?.following ?? !value },
              }),
            );
            onChange?.();
          } catch (e) {
            M(e.message);
          } finally {
            B(false);
          }
        }}
      >
        {busy ? "…" : value ? "Deixar de seguir" : "Seguir"}
      </button>
      {msg}
    </span>
  );
}
const cache = new Map();
function profile(name) {
  if (!cache.has(name))
    cache.set(
      name,
      request(path(name)).catch((e) => {
        cache.delete(name);
        throw e;
      }),
    );
  return cache.get(name);
}
export function Network({ user, p, reload }) {
  const [kind, K] = useState(""),
    [list, L] = useState([]),
    [msg, M] = useState("");
  useEffect(() => {
    if (!kind) return;
    let active = true;
    L([]);
    M("Carregando…");
    request(path(user.id) + "/" + kind)
      .then((rows) => {
        if (active) {
          L(rows || []);
          M(rows?.length ? "" : "Nenhum leitor ainda.");
        }
      })
      .catch((e) => active && M(e.message));
    return () => {
      active = false;
    };
  }, [kind, user.id, p]);
  return (
    <>
      <div className="horizontal">
        {[
          ["followers", "Seguidores"],
          ["following", "Seguindo"],
        ].map(([k, v]) => (
          <button
            key={k}
            aria-pressed={kind === k}
            onClick={() => K(kind === k ? "" : k)}
          >
            {p?.[k + "Count"] ?? "—"} {v}
          </button>
        ))}
      </div>
      {kind && (
        <>
          {msg && <small>{msg}</small>}
          {list.map((x) => (
            <div className="ends" key={x.username}>
              @{x.username}
              <Follow name={x.username} user={user} onChange={reload} />
            </div>
          ))}
        </>
      )}
    </>
  );
}
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function Portrait({ data, name }) {
  const [bannerErr, setBannerErr] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);
  useEffect(() => {
    setBannerErr(false);
  }, [data.bannerUrl]);
  useEffect(() => {
    setAvatarErr(false);
  }, [data.avatarUrl]);
  return (
    <>
      <div className="banner">
        {data.bannerUrl && !bannerErr && (
          <img
            alt="Capa"
            src={data.bannerUrl}
            onError={() => setBannerErr(true)}
          />
        )}
      </div>
      <div className="initial">
        {data.avatarUrl && !avatarErr ? (
          <img
            alt="Foto de perfil"
            src={data.avatarUrl}
            onError={() => setAvatarErr(true)}
          />
        ) : (
          name?.[0]?.toUpperCase() || "L"
        )}
      </div>
    </>
  );
}
async function resize(file, banner) {
  const mimeType = String(file.type || "").toLowerCase();
  const fileName = String(file.name || "");
  const isSvg = mimeType === "image/svg+xml" || /\.svg$/i.test(fileName);
  const allowedByMime = ALLOWED_IMAGE_MIMES.has(mimeType);
  const allowedByExt = !mimeType && ALLOWED_IMAGE_EXT.test(fileName);
  if (isSvg || (!allowedByMime && !allowedByExt)) {
    throw Error("Formato não suportado. Envie uma imagem JPG, PNG ou WebP.");
  }
  if (file.size > 16000000) throw Error("Selecione uma foto de até 16 MB.");
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw Error(
        "Não foi possível abrir esta imagem. Envie um arquivo JPG, PNG ou WebP válido.",
      );
    }
    const maxW = banner ? 1280 : 512;
    const minW = banner ? 640 : 256;
    const w = Math.min(maxW, Math.max(minW, img.width || maxW));
    const h = banner ? Math.round(w / 3) : w;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ratio = Math.max(w / img.width, h / img.height);
    canvas
      .getContext("2d")
      .drawImage(
        img,
        (w - img.width * ratio) / 2,
        (h - img.height * ratio) / 2,
        img.width * ratio,
        img.height * ratio,
      );
    // Prefer WebP when supported by the browser canvas, falling back to JPEG
    let mime = "image/jpeg";
    try {
      const probe = canvas.toDataURL("image/webp", 0.8);
      if (probe.startsWith("data:image/webp")) mime = "image/webp";
    } catch {}
    const maxDataUrlChars = 1100000; // ~825 KB binary ceiling before upload
    let out = canvas.toDataURL(mime, 0.82);
    for (const q of [0.72, 0.6, 0.48]) {
      if (out.length <= maxDataUrlChars) break;
      out = canvas.toDataURL(mime, q);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
function parseDataUrl(dataUrl) {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl || "");
  if (!match) return { mime: "image/jpeg", base64: (dataUrl || "").split(",")[1] || "" };
  return { mime: match[1].toLowerCase(), base64: match[2] };
}
export function Editor({ form, change, user, commit }) {
  const [busy, B] = useState(false),
    [msg, M] = useState("");
  return (
    <>
      <section className="profile">
        <Portrait data={form} name={form.name} />
        {["avatar", "banner"].map((k) => (
          <label className="pick" key={k}>
            {k === "avatar" ? "Escolher foto de perfil" : "Escolher capa"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={async (e) => {
                const inputEl = e.target;
                const file = inputEl.files?.[0];
                if (!file) return;
                B(true);
                M("");
                try {
                  const url = await resize(file, k === "banner");
                  change((f) => ({ ...f, [k + "Url"]: url }));
                } catch (err) {
                  const raw = String(err?.message || "");
                  const friendly =
                    raw && !/decode|source image|failed to/i.test(raw)
                      ? raw
                      : "Não foi possível abrir a foto. Envie um arquivo JPG, PNG ou WebP de até 16 MB.";
                  M(friendly);
                } finally {
                  inputEl.value = "";
                  B(false);
                }
              }}
            />
          </label>
        ))}
      </section>
      {[
        ["name", "Nome de exibição", 80, false],
        ["place", "Localização", 120, false],
        ["description", "Biografia", 500, true],
      ].map(([k, label, max, multiline]) => {
        const val = form[k] || "";
        return (
          <label key={k}>
            <span className="ends">
              <span>{label}</span>
              <small>
                {val.length}/{max}
              </small>
            </span>
            {multiline ? (
              <textarea
                rows={4}
                maxLength={max}
                value={val}
                onChange={(e) => change({ ...form, [k]: e.target.value })}
              />
            ) : (
              <input
                maxLength={max}
                value={val}
                onChange={(e) => change({ ...form, [k]: e.target.value })}
              />
            )}
          </label>
        );
      })}
      <small>
        {user
          ? "Os dados de texto são salvos primeiro; foto e capa são enviadas de forma independente."
          : "Como visitante, as alterações ficam só aqui."}
      </small>
      {msg && <small role="alert">{msg}</small>}
      <button
        className="primary"
        disabled={busy || !form.name?.trim()}
        onClick={async () => {
          B(true);
          M("");
          try {
            if (!user) {
              commit({ ...form, name: form.name.trim() }, null, {
                navigateBack: true,
              });
              return;
            }

            // 1. Persistir primeiro os campos de texto (sem enviar data: URLs)
            const savedProfile = await request("/users/me/profile", {
              method: "PUT",
              body: JSON.stringify({
                displayName: form.name.trim(),
                location: form.place || "",
                bio: form.description || "",
              }),
            });

            const confirmedRemote = {
              ...(savedProfile || {}),
              displayName: savedProfile?.displayName || form.name.trim(),
              location: savedProfile?.location ?? (form.place || ""),
              bio: savedProfile?.bio ?? (form.description || ""),
            };
            const confirmedBio = {
              name: confirmedRemote.displayName,
              place: confirmedRemote.location || "",
              description: confirmedRemote.bio || "",
              avatarUrl: confirmedRemote.avatarUrl ?? (form.avatarUrl?.startsWith("data:") ? "" : form.avatarUrl || ""),
              bannerUrl: confirmedRemote.bannerUrl ?? (form.bannerUrl?.startsWith("data:") ? "" : form.bannerUrl || ""),
            };

            // 2. Upload independente de avatar e capa (falha de mídia não desfaz os textos)
            const mediaErrors = [];
            for (const [kind, label] of [
              ["avatar", "foto de perfil"],
              ["banner", "capa"],
            ]) {
              const field = kind + "Url";
              const pendingDataUrl = form[field];
              if (!pendingDataUrl?.startsWith("data:")) continue;
              try {
                const { mime, base64 } = parseDataUrl(pendingDataUrl);
                const uploaded = await request("/users/me/media", {
                  method: "POST",
                  body: JSON.stringify({ kind, image: base64, mime }),
                });
                if (uploaded?.url) {
                  confirmedBio[field] = uploaded.url;
                  confirmedRemote[field] = uploaded.url;
                  change((prevForm) => ({ ...prevForm, [field]: uploaded.url }));
                }
              } catch (mediaErr) {
                mediaErrors.push(
                  `${label}: ${mediaErr?.message || "erro desconhecido"}`,
                );
              }
            }

            if (mediaErrors.length > 0) {
              // Persiste no estado os dados de texto já confirmados pelo servidor e informa erro real da mídia
              commit(confirmedBio, confirmedRemote, { navigateBack: false });
              M(
                "Dados do perfil salvos, mas não foi possível enviar a mídia (" +
                  mediaErrors.join("; ") +
                  ").",
              );
              return;
            }

            commit(confirmedBio, confirmedRemote, { navigateBack: true });
          } catch (e) {
            M(e?.message || "Não foi possível salvar o perfil.");
          } finally {
            B(false);
          }
        }}
      >
        {busy ? "Salvando…" : "Salvar alterações"}
      </button>
    </>
  );
}
