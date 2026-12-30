import { Portrait, Network, Editor } from "./social";
import React, { useState, useEffect } from "react";
import { Flame, Star, BookOpen, Heart, Plus, Check } from "lucide-react";
import { request } from "./client";
import { Library, Save } from "./connected";
import { toggle, progress } from "./model";
const labels = [
  "Quero ler",
  "Lendo",
  "Pausado",
  "Lido",
  "Abandonado",
  "Relendo",
];
const day = (t) => new Date(t).toLocaleDateString("sv-SE");
export function useJournal({
  s,
  save,
  c,
  go,
  user,
  page,
  stackSet,
  selectReview,
  edit,
}) {
  const [remote, setRemote] = useState(null),
    [rev, bump] = useState(0),
    [problem, report] = useState("");
  useEffect(() => {
    setRemote(null);
    report("");
    if (!user || page !== "Perfil") return;
    let live = true;
    request("/users/" + encodeURIComponent(user.username))
      .then((p) => live && setRemote(p))
      .catch((e) => live && report(e.message));
    return () => {
      live = false;
    };
  }, [user, page, rev]);
  const [selected, pick] = useState(null),
    [data, setData] = useState(null),
    [error, err] = useState(""),
    [section, tab] = useState("Estante"),
    [filter, F] = useState("Todos"),
    [name, N] = useState(""),
    [note, write] = useState(""),
    [num, number] = useState(""),
    [form, change] = useState({}),
    [start, startAt] = useState(0),
    [elapsed, time] = useState(0),
    [now, clock] = useState(Date.now());
  const {
    events = [],
    notes = [],
    lists = [],
    favorite = [],
    bio: localBio = {},
    shelf = {},
    pos = {},
  } = s;
  const bio = remote
    ? {
        name: remote.displayName,
        place: remote.location,
        description: remote.bio,
        avatarUrl: remote.avatarUrl,
        bannerUrl: remote.bannerUrl,
      }
    : localBio;
  useEffect(() => {
    pick(null);
    setData(null);
    tab("Estante");
    F("Todos");
    write("");
    N("");
    change({});
    number("");
  }, [user]);
  useEffect(() => {
    if (page !== "Sessão de leitura") {
      startAt(0);
      time(0);
      number("");
    }
  }, [page]);
  useEffect(() => {
    if (!start) return;
    let t = setInterval(() => clock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [start]);
  useEffect(() => {
    if (!selected || selected.id.startsWith("demo-")) return;
    const ac = new AbortController();
    request("/books/" + encodeURIComponent(selected.id), { signal: ac.signal })
      .then((d) => {
        if (!ac.signal.aborted) setData(d);
      })
      .catch((e) => {
        if (!ac.signal.aborted) err(e.message);
      });
    return () => ac.abort();
  }, [selected]);
  function open(b) {
    if (!b?.id) return;
    pick(b);
    setData(null);
    err("");
    write("");
    N("");
    go("Livro");
  }
  const all = [
    ...new Map(
      [
        ...Object.values(shelf).map((v) => v.book),
        ...s.read,
        ...(s.now ? [s.now] : []),
      ].map((b) => [b.id, b]),
    ).values(),
  ];
  const status = (b) =>
    s.now?.id === b.id
      ? s.read.some((v) => v.id === b.id)
        ? "Relendo"
        : "Lendo"
      : shelf[b.id]?.status ||
        (s.read.some((v) => v.id === b.id) ? "Lido" : "");
  const eligible = all.filter((b) =>
    ["Lido", "Relendo", "Abandonado"].includes(status(b)),
  );
  const log = (book, what, extra = {}) => [
    { book, what, time: Date.now(), ...extra },
    ...events,
  ];
  function move(b, v) {
    if (v === status(b)) return;
    const active = v === "Lendo" || v === "Relendo",
      same = b.id === s.now?.id;
    const sh = { ...shelf, [b.id]: { book: b, status: v } },
      positions = { ...pos };
    if (s.now && active && !same) {
      sh[s.now.id] = { book: s.now, status: "Pausado" };
      positions[s.now.id] = s.position;
    }
    if (same) positions[b.id] = s.position;
    if (v === "Lido" || v === "Relendo") positions[b.id] = 0;
    const read = s.read.filter((x) => x.id !== b.id);
    if (v === "Lido" || v === "Relendo") read.unshift(b);
    save({
      shelf: sh,
      pos: positions,
      read,
      events: log(b, v),
      ...(active
        ? { now: b, position: positions[b.id] || 0 }
        : same
          ? { now: null, position: 0 }
          : {}),
    });
  }
  const seconds = Math.floor(
    (elapsed + (start ? Math.max(0, now - start) : 0)) / 1000,
  );
  function finish(n) {
    const b = s.now;
    try {
      const update = progress(s, n),
        delta = n - s.position,
        done = !update.now && n === b.pageCount;
      if (
        save({
          ...update,
          events: log(
            b,
            (done ? "Concluído · " : "") +
              "Página " +
              n +
              " · +" +
              delta +
              " pág.",
            { delta, done, seconds },
          ),
          pos: { ...pos, [b.id]: done ? 0 : n },
          shelf: {
            ...shelf,
            [b.id]: { book: b, status: done ? "Lido" : status(b) },
          },
        })
      )
        stackSet(["Início"]);
    } catch {
      alert("Informe uma página depois da atual e dentro do total do livro.");
    }
  }
  const days = new Set(events.filter((e) => e.delta).map((e) => day(e.time)));
  const today = events
    .filter((e) => day(e.time) === day(Date.now()))
    .reduce((n, e) => n + (e.delta || 0), 0);
  const d = new Date();
  let streak = 0;
  if (!days.has(day(d))) d.setDate(d.getDate() - 1);
  while (days.has(day(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  const wrap = (children) => (
    <div
      className="journal"
      style={{
        "--ink": c.texto,
        "--sub": c.suave,
        "--card": c.card,
        "--line": c.linha,
        "--green": c.verde,
        "--on": c.sobre,
      }}
    >
      {children}
    </div>
  );
  const meter = (n, max) =>
    max > 0 ? (
      <div className="meter">
        <div style={{ width: Math.min(100, (n / max) * 100) + "%" }} />
      </div>
    ) : null;
  const chips = (values, current, act) => (
    <div className="chips">
      {values.map((v) => (
        <button key={v} aria-pressed={v === current} onClick={() => act(v)}>
          {v}
        </button>
      ))}
    </div>
  );
  const habit = () =>
    !s.hideHabit && (
      <section className="horizontal">
        <Flame size={32} color="#d79e36" fill="#E8C36A" />
        <div className="grow">
          <h3>
            {streak
              ? streak + (streak === 1 ? " dia de leitura" : " dias seguidos")
              : "Seu ritmo de leitura"}
          </h3>
          <small>
            {today}
            {s.pages ? " de " + s.pages : ""} páginas hoje
          </small>
          {meter(today, s.pages)}
        </div>
      </section>
    );
  const event = (e, i) => (
    <button className="item" key={i} onClick={() => open(e.book)}>
      <small>
        {new Date(e.time).toLocaleDateString("pt-BR")} · {e.what}
      </small>
      <h3>{e.book.title}</h3>
      {e.seconds > 0 && <small>{e.seconds} s de leitura</small>}
      {e.body}
    </button>
  );
  function card(n) {
    return (
      <section key={n.time}>
        <h3>{n.book.title}</h3>
        <small>
          {new Date(n.time).toLocaleDateString("pt-BR")}
          {n.page ? " · Página " + n.page : ""}
        </small>
        {n.body}
        <button
          onClick={() =>
            confirm("Excluir esta nota?") &&
            save({ notes: notes.filter((x) => x.time !== n.time) })
          }
        >
          Excluir nota
        </button>
      </section>
    );
  }
  const noteBox = (b) => (
    <>
      <h3>Anotações privadas</h3>
      <textarea
        value={note}
        onChange={(e) => write(e.target.value)}
        placeholder="Escreva uma nota"
      />
      <button
        className="primary"
        disabled={!note.trim()}
        onClick={() => {
          save({
            notes: [
              {
                book: b,
                time: Date.now(),
                page: s.now?.id === b.id ? s.position : pos[b.id],
                body: note.trim(),
              },
              ...notes,
            ],
            events: log(b, "Anotação privada"),
          });
          write("");
        }}
      >
        Salvar anotação
      </button>
      {notes.filter((n) => n.book.id === b.id).map(card)}
    </>
  );
  const create = (b) => (
    <>
      <input
        value={name}
        placeholder="Nome da nova lista"
        onChange={(e) => N(e.target.value)}
      />
      <button
        disabled={!name.trim()}
        onClick={() => {
          if (
            name.trim() === "Quero ler" ||
            lists.some((l) => l.name === name.trim())
          )
            return alert("Já existe uma lista com esse nome.");
          save({
            lists: [{ name: name.trim(), items: b ? [b] : [] }, ...lists],
          });
          N("");
        }}
      >
        {b ? "Criar lista com este livro" : "Criar lista"}
      </button>
    </>
  );
  function screens({ book, cover, text, title, btn }) {
    if (page === "Início")
      return wrap(
        <>
          {habit()}
          {s.now ? (
            <section>
              <button className="horizontal plain" onClick={() => open(s.now)}>
                {cover(s.now, true)}
                <div className="grow">
                  <small>Lendo agora</small>
                  <h3>{s.now.title}</h3>
                  {meter(s.position, s.now.pageCount)}
                  <small>
                    Página {s.position}
                    {s.now.pageCount
                      ? " de " +
                        s.now.pageCount +
                        " · " +
                        Math.floor((100 * s.position) / s.now.pageCount) +
                        "%"
                      : ""}
                  </small>
                </div>
              </button>
              <button
                className="primary"
                onClick={() =>
                  finish(Math.min(s.position + 10, s.now.pageCount || Infinity))
                }
              >
                Li mais{" "}
                {Math.min(
                  10,
                  s.now.pageCount ? s.now.pageCount - s.position : 10,
                )}{" "}
                páginas
              </button>
              <button onClick={() => go("Sessão de leitura")}>
                Registrar leitura
              </button>
            </section>
          ) : (
            <section>
              <h3>O que você está lendo?</h3>
              <small>
                Escolha um livro e marque “Lendo” para acompanhar seu progresso.
              </small>
              <button className="primary" onClick={() => go("Busca")}>
                Buscar livros
              </button>
            </section>
          )}
        </>,
      );
    if (page === "Sessão de leitura" && s.now)
      return wrap(
        <>
          {book(s.now)}
          <section style={{ textAlign: "center" }}>
            <small>Página atual · {s.position}</small>
            <input
              inputMode="numeric"
              aria-label="Página alcançada"
              className="number"
              value={num}
              placeholder={String(s.position)}
              onChange={(e) => number(e.target.value.replace(/[^0-9]/g, ""))}
            />
            <div className="chips centered">
              {[-1, 1, 10].map((n) => (
                <button
                  key={n}
                  onClick={() =>
                    number(
                      String(
                        Math.max(
                          s.position,
                          Math.min(
                            s.now.pageCount || Infinity,
                            Number(num || s.position) + n,
                          ),
                        ),
                      ),
                    )
                  }
                >
                  {n > 0 ? "+" + n : "−1"}
                </button>
              ))}
            </div>
            <h3>
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </h3>
            <button
              onClick={() => {
                if (start) {
                  time(elapsed + Date.now() - start);
                  startAt(0);
                } else {
                  clock(Date.now());
                  startAt(Date.now());
                }
              }}
            >
              {start ? "Pausar" : "Iniciar"} cronômetro
            </button>
          </section>
          <button className="primary" onClick={() => finish(Number(num))}>
            Salvar sessão
          </button>
          {noteBox(s.now)}
        </>,
      );
    if (page === "Livro" && selected) {
      const b = { ...selected, ...data?.book },
        stats = data?.summary || data || {},
        bars = Array.from({ length: 10 }, (_, i) =>
          Number(
            stats.histogram?.[(i + 1) / 2] ||
              stats.histogram?.[((i + 1) / 2).toFixed(1)] ||
              0,
          ),
        ),
        high = Math.max(1, ...bars),
        fav = favorite.some((x) => x.id === b.id),
        reviews = (data?.reviews || [])
          .filter((r) => r.reviewText)
          .sort((a, b) => b.likesCount - a.likesCount);
      return wrap(
        <>
          <div className="hero">
            {cover(b, true)}
            <h2>{b.title}</h2>
            <small>{(b.authors || []).join(", ")}</small>
            <small>
              {[
                b.publishYear,
                b.pageCount ? b.pageCount + " páginas" : "",
                b.publisher,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
          <section>
            <div className="horizontal">
              <div className="grow">
                <div className="bars">
                  {bars.map((n, i) => (
                    <i
                      key={i}
                      style={{
                        height: Math.max(3, (58 * n) / high),
                        background: n ? c.verde : c.linha,
                      }}
                    />
                  ))}
                </div>
                <div className="ends">
                  <small>½</small>
                  <span style={{ color: "#c59130" }}>★★★★★</span>
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <h2>
                  {stats.ratingsCount
                    ? Number(stats.averageRating).toFixed(1).replace(".", ",")
                    : "—"}
                </h2>
                <small>{stats.ratingsCount || 0} avaliações</small>
              </div>
            </div>
            {error && <small>{error}</small>}
            {!data && !error && !b.id.startsWith("demo-") && (
              <small>Carregando detalhes…</small>
            )}
          </section>
          {b.description && (
            <details>
              <summary>Sinopse</summary>
              {b.description}
            </details>
          )}
          <h3>Minha leitura</h3>
          <small>Status no diário</small>
          {chips(labels, status(b), (v) => move(b, v))}
          {s.now?.id === b.id && (
            <button className="primary" onClick={() => go("Sessão de leitura")}>
              Registrar leitura
            </button>
          )}
          {user && !b.id.startsWith("demo-") && <Save {...{ b, c, text }} />}
          {eligible.some((x) => x.id === b.id) && (
            <button
              className="primary"
              onClick={() => {
                selectReview(b.id);
                edit(s.reviews[b.id] || { rating: 0, body: "" });
                go("Resenha");
              }}
            >
              Escrever resenha
            </button>
          )}
          <button
            onClick={() => {
              if (!fav && favorite.length >= 4)
                return alert("Escolha até quatro favoritos.");
              save({ favorite: toggle(favorite, b) });
            }}
          >
            {fav ? "★ Remover dos favoritos" : "☆ Adicionar aos favoritos"}
          </button>
          <details>
            <summary>Adicionar a uma lista</summary>
            <section>
              {lists.map((l) => (
                <button
                  key={l.name}
                  onClick={() =>
                    save({
                      lists: lists.map((x) =>
                        x === l ? { ...x, items: toggle(x.items, b) } : x,
                      ),
                    })
                  }
                >
                  {l.items.some((i) => i.id === b.id) ? "✓ " : "＋ "}
                  {l.name}
                </button>
              ))}
              {create(b)}
            </section>
          </details>
          {noteBox(b)}
          <h3>Resenhas mais curtidas</h3>
          {!reviews.length && <small>Nenhuma resenha disponível.</small>}
          {reviews.map((r, i) => (
            <section key={i}>
              <strong>{r.user?.username || r.username || "Leitor"}</strong>
              {r.containsSpoilers ? (
                <details>
                  <summary>Revelar spoiler</summary>
                  {r.reviewText}
                </details>
              ) : (
                r.reviewText
              )}
              <small>{r.likesCount || 0} curtidas</small>
            </section>
          ))}
        </>,
      );
    }
    if (page === "Biblioteca") {
      const filtered = all.filter(
        (b) => filter === "Todos" || status(b) === filter,
      );
      return wrap(
        <>
          <div className="ends tabs">
            {["Estante", "Listas", "Diário", "Anotações"].map((v) => (
              <button
                key={v}
                aria-pressed={section === v}
                onClick={() => tab(v)}
              >
                {v}
              </button>
            ))}
          </div>
          {section === "Estante" && (
            <>
              <label className="filter">
                Status de leitura
                <select value={filter} onChange={(e) => F(e.target.value)}>
                  {["Todos", ...labels].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {user && !["Pausado", "Relendo"].includes(filter) && (
                <Library
                  {...{ user, book, text, title, c, btn, filter }}
                  exclude={all.map((b) => b.id)}
                />
              )}
              {filtered.map((b) => (
                <div key={b.id}>
                  <small>{status(b)}</small>
                  {book(b)}
                </div>
              ))}
              {!filtered.length &&
                (!user || ["Pausado", "Relendo"].includes(filter)) && (
                  <small>Nenhum livro aqui ainda.</small>
                )}
              <button className="primary" onClick={() => go("Busca")}>
                Buscar livros
              </button>
            </>
          )}
          {section === "Listas" && (
            <>
              {[
                {
                  name: "Quero ler",
                  items: all.filter((b) => status(b) === "Quero ler"),
                },
                ...lists,
              ].map((l) => (
                <section key={l.name}>
                  <h3>
                    {l.name} · {l.items.length}
                  </h3>
                  {l.items.map((b) => book(b))}
                  {!l.items.length && (
                    <small>Adicione livros pela página da obra.</small>
                  )}
                </section>
              ))}
              {create(null)}
            </>
          )}
          {section === "Diário" &&
            (events.length ? (
              events.map(event)
            ) : (
              <small>Suas sessões e resenhas aparecerão aqui.</small>
            ))}
          {section === "Anotações" && (
            <>
              <small>
                Notas privadas no diário. Abra um livro para escrever.
              </small>
              {notes.map(card)}
              <button onClick={() => go("Busca")}>Escolher livro</button>
            </>
          )}
        </>,
      );
    }
    if (page === "Editar perfil")
      return wrap(
        <>
          <Editor
            {...{ form, change, user }}
            commit={(next) => {
              if (save({ bio: next })) stackSet((v) => v.slice(0, -1));
            }}
          />
        </>,
      );
    if (page === "Perfil") {
      const display =
        bio.name || user?.displayName || user?.username || "Visitante";
      return wrap(
        <>
          <section className="profile">
            <Portrait data={bio} name={display} />
            <h2>{display}</h2>
            {user && <small>@{user.username}</small>}
            <small>
              {[s.profile, bio.place].filter(Boolean).join(" · ") ||
                "Meu diário de leitura"}
            </small>
            {bio.description}
            {user && (
              <Network
                p={remote}
                user={user}
                reload={() => bump((x) => x + 1)}
              />
            )}
            {problem && (
              <button onClick={() => bump((x) => x + 1)}>
                Tentar carregar perfil novamente
              </button>
            )}
            <button
              disabled={!!user && !remote}
              onClick={() => {
                change({ ...bio, name: display });
                go("Editar perfil");
              }}
            >
              Editar perfil
            </button>
          </section>
          <section className="ends">
            {[
              [all.length, "Livros"],
              [events.reduce((n, e) => n + (e.delta || 0), 0), "Páginas"],
              [notes.length, "Notas"],
            ].map(([n, label]) => (
              <div key={label} style={{ textAlign: "center" }}>
                <h2>{n}</h2>
                <small>{label}</small>
              </div>
            ))}
          </section>
          <h3>Estante em destaque</h3>
          {favorite.length ? (
            <div className="chips">
              {favorite.map((b) => (
                <button
                  className="plain"
                  key={b.id}
                  aria-label={b.title}
                  onClick={() => open(b)}
                >
                  {cover(b)}
                </button>
              ))}
            </div>
          ) : (
            <small>
              Adicione até quatro favoritos na página de cada livro.
            </small>
          )}
          <h3>Metas de leitura</h3>
          {habit()}
          <small>
            {
              events.filter(
                (e) =>
                  (e.done || e.what === "Lido") &&
                  new Date(e.time).getFullYear() === new Date().getFullYear(),
              ).length
            }{" "}
            livros concluídos neste ano{s.year ? " · Meta de " + s.year : ""}
          </small>
          <button onClick={() => go("Configurações")}>Configurações</button>
          <h3>Atividade recente</h3>
          {events.length ? (
            events.slice(0, 3).map(event)
          ) : (
            <small>Registre uma leitura para começar.</small>
          )}
          <small>Perfil, diário e metas locais.</small>
        </>,
      );
    }
  }
  return { open, screens, eligible, log };
}
export function Rating({ rating, onChange }) {
  return (
    <div style={{ display: "flex" }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <div
          key={n}
          style={{
            flex: 1,
            textAlign: "center",
            position: "relative",
            height: 48,
          }}
        >
          <Star size={44} color="#978968" />
          <div
            style={{
              position: "absolute",
              inset: 0,
              clipPath:
                "inset(0 " +
                (rating >= n ? 0 : rating === n - 0.5 ? 50 : 100) +
                "% 0 0)",
            }}
          >
            <Star size={44} fill="#E8C36A" color="#E8C36A" />
          </div>
          {[n - 0.5, n].map((v, i) => (
            <button
              key={v}
              aria-label={v + " estrelas"}
              onClick={() => onChange(v)}
              style={{
                position: "absolute",
                inset: 0,
                left: i ? "50%" : 0,
                width: "50%",
                border: 0,
                background: "transparent",
                cursor: "pointer",
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
