import React, { useState, useEffect } from "react";
import { request } from "./client";
const path = (name) => "/users/" + encodeURIComponent(name);
export function Follow({ name, user, info, onChange }) {
  const [p, set] = useState(info),
    [busy, B] = useState(false),
    [msg, M] = useState("");
  useEffect(() => {
    if (!user || !name || user.username === name) return;
    let live = true;
    const sync = (e) => {
      if (e.detail.name === name) set(e.detail);
    };
    window.addEventListener("follow", sync);
    if (!info)
      request(path(name))
        .then((row) => live && set(row))
        .catch(() => {});
    else set(info);
    return () => {
      live = false;
      window.removeEventListener("follow", sync);
    };
  }, [name, user, info]);
  if (!p || !user || name === user.username || !name) return null;
  const pending = p.followRequested && !p.isFollowing,
    privateRequest = !p.isPublic && !p.isFollowing;
  async function act() {
    B(true);
    M("");
    try {
      const d = await request(
        path(p.id || name) + (privateRequest ? "/follow-request" : "/follow"),
        { method: p.isFollowing || pending ? "DELETE" : "POST" },
      );
      const next = {
        ...p,
        name,
        isFollowing: !!d.following,
        followRequested: !!d.pending,
      };
      set(next);
      window.dispatchEvent(new CustomEvent("follow", { detail: next }));
      onChange?.();
    } catch (e) {
      M(
        privateRequest && e.status === 404
          ? "Solicitações ainda indisponíveis neste servidor."
          : e.message,
      );
    } finally {
      B(false);
    }
  }
  return (
    <span>
      <button className="follow" disabled={busy} onClick={act}>
        {busy
          ? "Aguarde…"
          : p.isFollowing
            ? "Deixar de seguir"
            : pending
              ? "Solicitado · Cancelar"
              : privateRequest
                ? "Solicitar para seguir"
                : "Seguir"}
      </button>
      {msg && <small role="alert">{msg}</small>}
    </span>
  );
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
function encodeCrop(canvas) {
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
}
function parseDataUrl(dataUrl) {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl || "");
  if (!match)
    return { mime: "image/jpeg", base64: (dataUrl || "").split(",")[1] || "" };
  return { mime: match[1].toLowerCase(), base64: match[2] };
}
function Crop({ photo, cancel, apply }) {
  const { img, kind } = photo,
    banner = kind === "banner";
  const w = banner ? 1080 : 400,
    h = banner ? 360 : 400;
  const dialog = React.useRef(null),
    canvas = React.useRef(null),
    drag = React.useRef(null);
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const center = { x: 0, y: 0, z: 1 };
  const [view, setView] = useState(center);
  function fit(x, y, z) {
    const bound = (v, size, frame) => {
      const max = Math.max(0, (size * scale * z - frame) / 2);
      return Math.max(-max, Math.min(max, v));
    };
    return {
      x: bound(x, img.naturalWidth, w),
      y: bound(y, img.naturalHeight, h),
      z,
    };
  }
  function zoom(z) {
    setView((v) => fit((v.x * z) / v.z, (v.y * z) / v.z, z));
  }
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  React.useLayoutEffect(() => {
    const ctx = canvas.current.getContext("2d");
    const width = img.naturalWidth * scale * view.z,
      height = img.naturalHeight * scale * view.z;
    ctx.fillStyle = "#efede4";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      img,
      (w - width) / 2 + view.x,
      (h - height) / 2 + view.y,
      width,
      height,
    );
  }, [view, img]);
  return (
    <dialog
      ref={dialog}
      className="cropDialog"
      aria-labelledby="cropTitle"
      onCancel={cancel}
    >
      <h2 id="cropTitle">
        {banner ? "Ajustar capa" : "Ajustar foto de perfil"}
      </h2>
      <small>
        Arraste a foto para enquadrar. Use o controle abaixo para aproximar ou
        afastar.
      </small>
      <canvas
        ref={canvas}
        width={w}
        height={h}
        className={banner ? "wide" : "round"}
        tabIndex={0}
        aria-label="Enquadramento. Use as setas para mover a foto."
        onKeyDown={(e) => {
          const delta = {
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
          }[e.key];
          if (!delta) return;
          e.preventDefault();
          setView((v) =>
            fit(v.x + (delta[0] * w) / 80, v.y + (delta[1] * w) / 80, v.z),
          );
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            ratio: w / e.currentTarget.getBoundingClientRect().width,
            view,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          setView(
            fit(
              d.view.x + (e.clientX - d.x) * d.ratio,
              d.view.y + (e.clientY - d.y) * d.ratio,
              d.view.z,
            ),
          );
        }}
        onLostPointerCapture={() => (drag.current = null)}
      />
      <label>
        Zoom · {Math.round(view.z * 100)}%
        <input
          type="range"
          min="1"
          max="4"
          step="0.01"
          value={view.z}
          onChange={(e) => zoom(Number(e.target.value))}
        />
      </label>
      <button className="recenter" onClick={() => setView(center)}>
        Redefinir enquadramento
      </button>
      <div className="cropActions">
        <button onClick={cancel}>Cancelar</button>
        <button
          className="primary"
          onClick={() => apply(encodeCrop(canvas.current))}
        >
          Usar foto
        </button>
      </div>
    </dialog>
  );
}
export function Editor({ form, change, user, commit }) {
  const [photo, editPhoto] = useState(null);
  const originals = React.useRef({});
  const [busy, B] = useState(false),
    [msg, M] = useState("");
  return (
    <>
      {photo && (
        <Crop
          photo={photo}
          cancel={() => editPhoto(null)}
          apply={(url) => {
            originals.current[photo.kind] = photo;
            change((f) => ({ ...f, [photo.kind + "Url"]: url }));
            editPhoto(null);
          }}
        />
      )}
      <section className="profile">
        <Portrait data={form} name={form.name} />
        {["avatar", "banner"].map((k) => (
          <React.Fragment key={k}>
            <label className="pick">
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
                    e.target.value = "";
                    if (file.size > 16000000) throw Error();
                    const img = new Image(),
                      src = URL.createObjectURL(file);
                    try {
                      img.src = src;
                      await img.decode();
                      if (!img.naturalWidth || !img.naturalHeight)
                        throw Error();
                      editPhoto({ img, kind: k });
                    } finally {
                      URL.revokeObjectURL(src);
                    }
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
            {originals.current[k] && (
              <button onClick={() => editPhoto(originals.current[k])}>
                Reajustar {k === "avatar" ? "foto" : "capa"}
              </button>
            )}
          </React.Fragment>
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
              avatarUrl:
                confirmedRemote.avatarUrl ??
                (form.avatarUrl?.startsWith("data:")
                  ? ""
                  : form.avatarUrl || ""),
              bannerUrl:
                confirmedRemote.bannerUrl ??
                (form.bannerUrl?.startsWith("data:")
                  ? ""
                  : form.bannerUrl || ""),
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
                  change((prevForm) => ({
                    ...prevForm,
                    [field]: uploaded.url,
                  }));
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
