import React, { useEffect, useState } from "react";
import { LockKeyhole, Search } from "lucide-react";
import { request } from "./client";
import { Follow, Portrait } from "./social";

export function ReaderSearch({ query, change, visit }) {
  const [rows, set] = useState([]),
    [msg, M] = useState("");
  useEffect(() => {
    const q = query.trim().replace(/^@/, "");
    set([]);
    M("");
    if (!q) return;
    const ac = new AbortController();
    M("Buscando leitores…");
    const timer = setTimeout(async () => {
      try {
        const list = await request("/users/search?q=" + encodeURIComponent(q), {
          signal: ac.signal,
        });
        if (ac.signal.aborted) return;
        set(list || []);
        M(list?.length ? "" : "Nenhum leitor encontrado.");
      } catch (e) {
        if (!ac.signal.aborted) M(e.message);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [query]);
  return (
    <>
      <label className="readerInput">
        <Search size={19} />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => change(e.target.value)}
          placeholder="Nome ou @usuário"
          aria-label="Buscar usuários"
        />
      </label>
      <small role="status">
        {msg ||
          (!query.trim() ? "Procure um amigo pelo nome ou pelo @usuário." : "")}
      </small>
      {rows.map((p) => (
        <button
          key={p.id}
          className="readerRow"
          onClick={() => visit(p.username)}
        >
          <span>
            {p.avatarUrl ? (
              <img src={p.avatarUrl} alt="" />
            ) : (
              p.username[0].toUpperCase()
            )}
          </span>
          <div>
            {p.displayName || p.username}
            <small>@{p.username}</small>
          </div>
          {!p.isPublic && <LockKeyhole size={16} aria-label="Perfil privado" />}
        </button>
      ))}
    </>
  );
}

export function ReaderPage({ name, user, go, open, cover }) {
  const [data, D] = useState(null),
    [revision, R] = useState(0),
    [msg, M] = useState("");
  const reload = () => R((n) => n + 1);
  useEffect(() => {
    let alive = true;
    M("");
    request("/users/" + encodeURIComponent(name))
      .then((p) => {
        if (alive) D(p);
      })
      .catch((e) => {
        if (alive) {
          D(null);
          M(e.message);
        }
      });
    return () => {
      alive = false;
    };
  }, [name, revision, user]);
  useEffect(() => {
    if (!data?.followRequested) return;
    const timer = setTimeout(reload, 15000);
    return () => clearTimeout(timer);
  }, [data]);
  if (!data)
    return (
      <>
        {msg || "Abrindo perfil…"}
        {msg && <button onClick={reload}>Tentar novamente</button>}
      </>
    );
  const allowed =
    data.canViewFull === true &&
    (data.isPublic || data.isFollowing || data.isOwner);
  const books = (label, list) =>
    !!list?.length && (
      <>
        <h3>{label}</h3>
        <div className="readerGrid">
          {list.map((b) => (
            <button className="plain" key={b.id} onClick={() => open(b)}>
              {cover(b)}
              <small>{b.title}</small>
            </button>
          ))}
        </div>
      </>
    );
  return (
    <>
      <section className="profile">
        <Portrait
          data={allowed ? data : { avatarUrl: data.avatarUrl }}
          name={name}
        />
        <h2>{data.displayName || name}</h2>
        <small>@{name}</small>
        <div>
          {data.followersCount} seguidores · {data.followingCount} seguindo
        </div>
        {allowed && data.bio && <div>{data.bio}</div>}
        {allowed && data.location && <small>{data.location}</small>}
        {user ? (
          <Follow
            key={revision}
            name={name}
            user={user}
            known={data.isFollowing}
            info={data}
            onChange={reload}
          />
        ) : (
          <button onClick={() => go("Acesso")}>Entrar para seguir</button>
        )}
      </section>
      {!allowed ? (
        <section>
          <LockKeyhole size={22} />
          <h3>Este perfil é privado</h3>
          <small>
            Quando @{name} aceitar sua solicitação, você poderá ver o perfil.
          </small>
          <button onClick={reload}>Atualizar perfil</button>
        </section>
      ) : (
        <>
          {books("Livros favoritos", data.pinnedBooks?.slice(0, 4))}
          {books("Lendo agora", data.currentlyReading)}
          {books("Estante", data.shelf)}
        </>
      )}
    </>
  );
}
export function Requests({ reload }) {
  const [list, L] = useState([]),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    let active = true;
    request("/users/me/follow-requests")
      .then((r) => active && L(r || []))
      .catch((e) => {
        if (active && e.status !== 404) M(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function decide(id, yes) {
    B(true);
    M("");
    try {
      await request("/users/me/follow-requests/" + id, {
        method: yes ? "POST" : "DELETE",
      });
      L((rows) => rows.filter((x) => x.id !== id));
      reload();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  if (!list.length && !msg) return null;
  return (
    <section>
      <h3>Solicitações para seguir</h3>
      {msg && <small>{msg}</small>}
      {list.map((x) => (
        <div key={x.id}>
          @{x.username}
          <div className="horizontal">
            <button
              className="primary"
              disabled={busy}
              onClick={() => decide(x.id, true)}
            >
              Aceitar
            </button>
            <button disabled={busy} onClick={() => decide(x.id, false)}>
              Recusar
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
