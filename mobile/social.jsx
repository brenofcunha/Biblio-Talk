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
export function Portrait({ data, name }) {
  return (
    <>
      <div className="banner">
        {data.bannerUrl && <img alt="Capa" src={data.bannerUrl} />}
      </div>
      <div className="initial">
        {data.avatarUrl ? (
          <img alt="Foto de perfil" src={data.avatarUrl} />
        ) : (
          name?.[0]?.toUpperCase() || "L"
        )}
      </div>
    </>
  );
}
async function resize(file, banner) {
  if (file.size > 16000000) throw Error("Selecione uma foto de até 16 MB.");
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas"),
      w = (canvas.width = banner ? 1080 : 400),
      h = (canvas.height = banner ? 360 : 400);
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
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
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
              accept="image/*"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                B(true);
                M("");
                try {
                  const url = await resize(file, k === "banner");
                  change((f) => ({ ...f, [k + "Url"]: url }));
                } catch (e) {
                  M(
                    "Não foi possível abrir a foto. Tente um JPG ou PNG de até 16 MB.",
                  );
                } finally {
                  B(false);
                }
              }}
            />
          </label>
        ))}
      </section>
      {["name", "place", "description"].map((k, i) => (
        <label key={k}>
          {["Nome de exibição", "Localização", "Biografia"][i]}
          <input
            maxLength={[80, 120, 500][i]}
            value={form[k] || ""}
            onChange={(e) => change({ ...form, [k]: e.target.value })}
          />
        </label>
      ))}
      <small>
        {user
          ? "Ao salvar, as fotos e os dados serão enviados ao seu perfil."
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
            const next = { ...form };
            if (user) {
              const prev = await request(path(user.username));
              if (!prev.isOwner)
                throw Error("Entre novamente para editar o perfil.");
              for (const kind of ["avatar", "banner"]) {
                const k = kind + "Url";
                if (next[k]?.startsWith("data:"))
                  next[k] = (
                    await request("/users/me/media", {
                      method: "POST",
                      body: JSON.stringify({
                        kind,
                        image: next[k].split(",")[1],
                      }),
                    })
                  ).url;
              }
              const {
                favoriteGenres,
                isPublic,
                showActivity,
                showNotes,
                showAnnualGoal,
              } = prev;
              await request("/users/me/profile", {
                method: "PUT",
                body: JSON.stringify({
                  favoriteGenres,
                  isPublic,
                  showActivity,
                  showNotes,
                  showAnnualGoal,
                  displayName: next.name.trim(),
                  location: next.place || "",
                  bio: next.description || "",
                  avatarUrl: next.avatarUrl || null,
                  bannerUrl: next.bannerUrl || null,
                }),
              });
            }
            commit(next);
          } catch (e) {
            M(e.message);
          } finally {
            B(false);
          }
        }}
      >
        {busy ? "Aguarde…" : "Salvar alterações"}
      </button>
    </>
  );
}
