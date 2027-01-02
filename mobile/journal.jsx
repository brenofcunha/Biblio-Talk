import { Requests } from "./readers";
import { Portrait, Network, Editor } from "./social";
import React, { useState, useEffect } from "react";
import {
  Flame,
  Star,
  BookOpen,
  Heart,
  Plus,
  Check,
  Link2,
  Flag,
  Pencil,
  Lock,
  Globe,
  Bookmark,
} from "lucide-react";
import { request, getBookEditions, selectShelfEdition } from "./client";
const codes = {
  "Quero ler": "tbr",
  Lendo: "reading",
  Pausado: "paused",
  Lido: "read",
  Abandonado: "abandoned",
  Relendo: "rereading",
};
import {
  toggle,
  progress,
  applyEditionToBook,
  cleanAuthors,
  formatLanguageBadge,
  hasValidCoverUrl,
  isPortugueseLanguage,
  looksEnglishProse,
  normalizeLanguage,
  sanitizeDisplayText,
} from "./model";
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
  startReview,
  openList,
  notify,
}) {
  const [remote, setRemote] = useState(null),
    [rev, bump] = useState(0),
    [problem, report] = useState("");
  const [remoteLists, setRemoteLists] = useState([]),
    [savedLists, setSavedLists] = useState([]),
    [publicLists, setPublicLists] = useState([]),
    [listPublic, setListPublic] = useState(true),
    [listsBusy, setListsBusy] = useState(false),
    [listsErr, setListsErr] = useState(""),
    [listsRev, bumpLists] = useState(0);
  useEffect(() => {
    setRemote(null);
    report("");
    if (page === "Editar perfil" && !user)
      change({ ...s.bio, name: s.bio?.name || "" });
    if (!user || !["Perfil", "Editar perfil"].includes(page)) return;
    let live = true;
    request("/users/" + encodeURIComponent(user.username))
      .then((p) => {
        if (!live) return;
        setRemote(p);
        if (page === "Editar perfil")
          change({
            name: p.displayName || p.username,
            description: p.bio || "",
            place: p.location || "",
            avatarUrl: p.avatarUrl,
            bannerUrl: p.bannerUrl,
          });
      })
      .catch((e) => live && report(e.message));
    return () => {
      live = false;
    };
  }, [user, page, rev]);
  const [selected, pick] = useState(null),
    [data, setData] = useState(null),
    [editions, setEditions] = useState([]),
    [editionsLoading, setEditionsLoading] = useState(false),
    [editionSaving, setEditionSaving] = useState(false),
    [editionNotice, setEditionNotice] = useState(""),
    [error, err] = useState(""),
    [section, tab] = useState("Estante"),
    [filter, F] = useState("Quero ler"),
    [name, N] = useState(""),
    [note, write] = useState(""),
    [noteChapter, setNoteChapter] = useState(""),
    [notePublic, setNotePublic] = useState(false),
    [noteBusy, setNoteBusy] = useState(false),
    [noteErr, setNoteErr] = useState(""),
    [num, number] = useState(""),
    [sessionDate, setSessionDate] = useState(() => day(Date.now())),
    [form, change] = useState({}),
    [start, startAt] = useState(0),
    [elapsed, time] = useState(0),
    [now, clock] = useState(Date.now());
  useEffect(() => {
    if (page !== "Biblioteca" && page !== "Livro") return;
    if (page === "Biblioteca" && section !== "Listas") return;
    let live = true;
    setListsErr("");
    if (page === "Biblioteca" && section === "Listas") {
      request("/lists/trending?limit=12")
        .then((rows) => {
          if (live && Array.isArray(rows)) setPublicLists(rows);
        })
        .catch(() => {});
    }
    if (!user) {
      setRemoteLists([]);
      setSavedLists([]);
      return;
    }
    setListsBusy(true);
    Promise.allSettled([
      request("/lists/"),
      page === "Biblioteca" && section === "Listas"
        ? request("/lists/saved")
        : Promise.resolve(null),
    ])
      .then(async ([mineRes, savedRes]) => {
        if (!live) return;
        if (savedRes.status === "fulfilled" && Array.isArray(savedRes.value)) {
          setSavedLists(savedRes.value);
        }
        if (mineRes.status === "fulfilled" && Array.isArray(mineRes.value)) {
          const base = mineRes.value;
          const detailed = await Promise.all(
            base.slice(0, 20).map(async (l) => {
              try {
                const detail = await request(
                  "/lists/" + encodeURIComponent(l.id),
                );
                return {
                  ...l,
                  items: (detail?.items || [])
                    .map((it) => it.book)
                    .filter(Boolean),
                  likesCount: detail?.likesCount || 0,
                  savesCount: detail?.savesCount || 0,
                };
              } catch {
                return { ...l, items: [] };
              }
            }),
          );
          if (live) setRemoteLists(detailed);
        } else if (mineRes.status === "rejected") {
          setListsErr(
            mineRes.reason?.message || "Não foi possível carregar suas listas.",
          );
        }
      })
      .finally(() => {
        if (live) setListsBusy(false);
      });
    return () => {
      live = false;
    };
  }, [user, page, section, listsRev]);
  const {
    events = [],
    notes = [],
    lists = [],
    favorite: localFavorites = [],
    bio: localBio = {},
    shelf = {},
    pos = {},
  } = s;
  const [synced, Synced] = useState(null),
    [favBusy, FavBusy] = useState(false),
    [favError, FavError] = useState("");
  const favorite = user
    ? synced?.uid === user.id
      ? synced.books
      : []
    : localFavorites;
  useEffect(() => {
    FavError("");
    if (!user) {
      Synced(null);
      return;
    }
    if (page !== "Livro" && page !== "Perfil") return;
    let live = true;
    Synced(null);
    request("/auth/me")
      .then(async (me) => {
        const ids = me.top4BookIds ?? me.pinnedBookIds ?? [];
        const books = await Promise.all(
          ids.slice(0, 4).map(async (id) => {
            const b = await request("/books/" + id);
            return b.book || b;
          }),
        );
        if (live) Synced({ uid: user.id, books });
      })
      .catch(() => live && FavError("Não foi possível carregar os favoritos."));
    return () => {
      live = false;
    };
  }, [user, page]);
  async function favoriteBook(book) {
    const adding = !favorite.some((x) => x.id === book.id);
    if (adding && favorite.length >= 4)
      return FavError(
        "Você já escolheu quatro. Remova um favorito para incluir outro.",
      );
    const books = toggle(favorite, book);
    if (!user) return go("Acesso");
    if (adding && book.id.startsWith("demo-"))
      return FavError(
        "Escolha uma edição do catálogo do Lume para salvar na conta.",
      );
    FavBusy(true);
    FavError("");
    try {
      await request("/users/me/favorites", {
        method: "PUT",
        body: JSON.stringify({ bookIds: books.map((x) => x.id) }),
      });
      Synced({ uid: user.id, books });
    } catch (e) {
      FavError(e.message);
    } finally {
      FavBusy(false);
    }
  }
  const favButton = (b, fav) => (
    <button
      className="favAction"
      aria-pressed={fav}
      disabled={favBusy || (!!user && synced?.uid !== user.id)}
      onClick={() => favoriteBook(b)}
    >
      {fav ? "★ Remover dos favoritos" : "☆ Adicionar aos favoritos"}
    </button>
  );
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
    setEditions([]);
    setEditionNotice("");
    tab("Estante");
    F("Quero ler");
    write("");
    setNoteChapter("");
    setNotePublic(false);
    setNoteErr("");
    N("");
    change({});
    number("");
    setSessionDate(day(Date.now()));
  }, [user]);
  useEffect(() => {
    if (page !== "Sessão de leitura") {
      startAt(0);
      time(0);
      number("");
      setSessionDate(day(Date.now()));
    }
  }, [page]);
  useEffect(() => {
    if (!start) return;
    let t = setInterval(() => clock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [start]);
  const [openRev, bumpOpen] = useState(0);
  const selectedId = selected?.id;
  useEffect(() => {
    if (!selectedId) return;
    if (selectedId.startsWith("demo-")) {
      setEditions(selected?.editions || []);
      setEditionsLoading(false);
      return;
    }
    const ac = new AbortController();
    setEditionsLoading(true);
    request("/books/" + encodeURIComponent(selectedId), { signal: ac.signal })
      .then((d) => {
        if (!ac.signal.aborted) {
          setData(d);
          if (Array.isArray(d?.editions) && d.editions.length) {
            setEditions(d.editions);
          }
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) err(e.message);
      });
    getBookEditions(selectedId, ac.signal)
      .then((list) => {
        if (!ac.signal.aborted && Array.isArray(list)) {
          setEditions(list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!ac.signal.aborted) setEditionsLoading(false);
      });
    return () => ac.abort();
  }, [selectedId, openRev, user]);
  function open(b) {
    if (!b?.id) return;
    pick(b);
    setData(null);
    setEditions(Array.isArray(b.editions) ? b.editions : []);
    setEditionNotice("");
    err("");
    write("");
    N("");
    bumpOpen((v) => v + 1);
    go("Livro");
  }
  const [account, cache] = useState({}),
    [loading, load] = useState(false),
    [warning, warn] = useState(""),
    [pending, wait] = useState(false);
  const owner = React.useRef(user);
  const latest = React.useRef(null);
  latest.current = { shelf, save };
  useEffect(() => {
    owner.current = user;
    cache({});
    warn("");
    load(false);
    wait(false);
    if (!user) return;
    const ac = new AbortController(),
      opts = { signal: ac.signal };
    load(true);
    const rows = Object.entries(codes).map(async ([label, code]) => {
      const entries = await request(
        "/users/" + encodeURIComponent(user.username) + "/shelf?status=" + code,
        opts,
      );
      return (entries || []).map((e) => ({
        status: label,
        editionId: e.editionId || e.edition?.id || null,
        edition: e.edition || null,
        book: e.book?.title
          ? {
              ...e.book,
              id: e.bookId || e.book.id,
              selectedEditionId: e.editionId || e.edition?.id || null,
            }
          : { id: e.bookId, title: "Carregando…", authors: [] },
      }));
    });
    Promise.allSettled(rows).then(async (groups) => {
      if (ac.signal.aborted) return;
      if (groups.some((g) => g.status === "rejected"))
        warn("Não foi possível atualizar toda a estante da conta.");
      const entries = groups
        .flatMap((g) => g.value || [])
        .filter((e) => e.book.id);
      cache(Object.fromEntries(entries.map((e) => [e.book.id, e])));
      load(false);
      const missing = entries.filter((e) => e.book.title === "Carregando…");
      for (let i = 0; i < missing.length && !ac.signal.aborted; i += 4)
        await Promise.all(
          missing.slice(i, i + 4).map(async (e) => {
            const id = e.book.id;
            let book;
            try {
              const d = await request("/books/" + encodeURIComponent(id), opts);
              book = applyEditionToBook({ ...(d.book || d), id }, e.edition);
            } catch {
              book = { ...e.book, title: "Livro indisponível" };
            }
            if (!ac.signal.aborted)
              cache((old) =>
                old[id] ? { ...old, [id]: { ...old[id], book } } : old,
              );
          }),
        );
    });
    return () => ac.abort();
  }, [user]);
  async function update(b, v) {
    if (!user) return go("Acesso");
    if (pending || loading || status(b) === v) return;
    warn("");
    if (user && codes[v] && !b.id.startsWith("demo-")) {
      wait(true);
      try {
        await request("/shelf/", {
          method: "PUT",
          body: JSON.stringify({
            bookId: b.id,
            status: codes[v],
            ...(b.selectedEditionId ? { editionId: b.selectedEditionId } : {}),
          }),
        });
      } catch (e) {
        if (owner.current === user) warn(e.message);
        return;
      } finally {
        if (owner.current === user) wait(false);
      }
      if (owner.current !== user) return;
      cache((old) => ({
        ...old,
        [b.id]: {
          ...old[b.id],
          book: b,
          status: v,
          editionId: b.selectedEditionId || old[b.id]?.editionId || null,
        },
      }));
    }
    move(b, v);
  }
  async function chooseEdition(b, ed) {
    if (!b?.id || !ed?.id || editionSaving) return;
    setEditionNotice("");
    const updatedBook = applyEditionToBook(b, ed);
    if (user && !b.id.startsWith("demo-") && account[b.id]) {
      setEditionSaving(true);
      try {
        await selectShelfEdition(b.id, ed.id);
      } catch (e) {
        if (owner.current === user) {
          setEditionNotice(e.message || "Não foi possível trocar a edição.");
        }
        return;
      } finally {
        if (owner.current === user) setEditionSaving(false);
      }
      if (owner.current !== user) return;
      cache((old) =>
        old[b.id]
          ? {
              ...old,
              [b.id]: {
                ...old[b.id],
                editionId: ed.id,
                edition: ed,
                book: updatedBook,
              },
            }
          : old,
      );
    }
    pick(updatedBook);
    const patch = {};
    if (shelf[b.id]) {
      patch.shelf = {
        ...shelf,
        [b.id]: { ...shelf[b.id], book: updatedBook },
      };
    }
    if (s.now?.id === b.id) patch.now = updatedBook;
    if (s.read.some((x) => x.id === b.id)) {
      patch.read = s.read.map((x) => (x.id === b.id ? updatedBook : x));
    }
    if (favorite.some((x) => x.id === b.id)) {
      patch.favorite = favorite.map((x) => (x.id === b.id ? updatedBook : x));
    }
    if (Object.keys(patch).length > 0) save(patch);
    setEditionNotice("Edição selecionada.");
  }
  async function removeWanted(b) {
    if (pending || loading || status(b) !== "Quero ler") return;
    warn("");
    if (user && !b.id.startsWith("demo-")) {
      if (account[b.id] && account[b.id].status !== "Quero ler") {
        warn("O status da conta mudou. Confira a estante antes de remover.");
        return;
      }
      wait(true);
      try {
        if (!account[b.id]) {
          const items = await request(
            "/users/" + encodeURIComponent(user.username) + "/shelf?status=tbr",
          );
          if (owner.current !== user) return;
          if ((items || []).some((x) => (x.bookId || x.book?.id) === b.id))
            await request("/shelf/" + encodeURIComponent(b.id), {
              method: "DELETE",
            });
        } else
          await request("/shelf/" + encodeURIComponent(b.id), {
            method: "DELETE",
          });
      } catch (e) {
        if (owner.current === user)
          warn("Não foi possível remover o livro. " + e.message);
        return;
      } finally {
        if (owner.current === user) wait(false);
      }
      if (owner.current !== user) return;
      cache((old) => withoutBook(old, b.id));
    }
    const current = latest.current;
    if (current.shelf[b.id]?.status === "Quero ler")
      current.save({ shelf: withoutBook(current.shelf, b.id) });
  }
  function resetShelf() {
    tab("Estante");
    F("Quero ler");
  }
  const all = [
    ...new Map(
      [
        ...Object.values(account).map((v) => v.book),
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
        (s.read.some((v) => v.id === b.id)
          ? "Lido"
          : account[b.id]?.status || "");
  const eligible = all.filter((b) =>
    ["Lido", "Relendo", "Abandonado"].includes(status(b)),
  );
  const log = (book, what, extra = {}) => [
    { book, what, time: Date.now(), ...extra },
    ...events,
  ];
  function move(b, v) {
    if (v === status(b)) return;
    if (filter !== "Todos") F(v);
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
  function finish(n, targetDate = day(Date.now())) {
    if (!user) return go("Acesso");
    const b = s.now;
    const todayIso = day(Date.now());
    const dateKey = targetDate && targetDate <= todayIso ? targetDate : todayIso;
    const isRetro = dateKey < todayIso;
    if (isRetro) {
      if (!Number.isFinite(n) || n <= 0 || (b.pageCount && n > b.pageCount)) {
        alert("Informe uma página válida dentro do total do livro.");
        return;
      }
      const retroTime = new Date(dateKey + "T12:00:00").getTime();
      const withoutSameDay = events.filter(
        (e) => !(e.book?.id === b.id && e.delta && day(e.time) === dateKey),
      );
      const nextPos = Math.max(s.position, n);
      if (
        save({
          position: nextPos,
          pos: { ...pos, [b.id]: nextPos },
          events: [
            {
              book: b,
              what: "Registro retroativo · Página " + n,
              time: retroTime,
              delta: n,
              retroactive: true,
              seconds,
            },
            ...withoutSameDay,
          ].sort((a, bItem) => bItem.time - a.time),
        })
      )
        stackSet(["Início"]);
      return;
    }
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
  let grace48h = false;
  if (!days.has(day(d))) {
    d.setDate(d.getDate() - 1);
    if (!days.has(day(d))) {
      d.setDate(d.getDate() - 1);
      if (days.has(day(d))) grace48h = true;
    }
  }
  while (days.has(day(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  const wrap = (children) => (
    <div
      className={page === "Livro" ? "journal detail" : "journal"}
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
        <Flame size={32} color="#C99212" fill="#F6BF36" />
        <div className="grow">
          <h3>
            {streak
              ? streak + (streak === 1 ? " dia de leitura" : " dias seguidos")
              : "Seu ritmo de leitura"}
          </h3>
          <small>
            {today}
            {s.pages ? " de " + s.pages : ""} páginas hoje
            {grace48h
              ? " · Tolerância de 48h ativa (registre hoje ou ontem)"
              : ""}
          </small>
          {meter(today, s.pages)}
        </div>
      </section>
    );
  const event = (e, i) => (
    <button className="item" key={i} onClick={() => open(e.book)}>
      <small>
        {new Date(e.time).toLocaleDateString(s.locale || "pt-BR")} · {e.what}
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
          {new Date(n.time).toLocaleDateString(s.locale || "pt-BR")}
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
  const noteBox = (b) => {
    const canShareNote = !!user && !b.id.startsWith("demo-");
    const saveNote = async () => {
      if (!note.trim() || noteBusy) return;
      const pageNum = s.now?.id === b.id ? s.position : pos[b.id];
      const chapNum = noteChapter.trim() ? Number(noteChapter.trim()) : null;
      const isPub = canShareNote && notePublic;
      setNoteErr("");
      if (canShareNote) {
        setNoteBusy(true);
        try {
          await request("/notes/", {
            method: "POST",
            body: JSON.stringify({
              bookId: b.id,
              content: note.trim(),
              pageNumber: pageNum > 0 ? pageNum : null,
              chapter: chapNum && chapNum > 0 ? chapNum : null,
              visibility: isPub ? "public" : "private",
              containsSpoilers: isPub && (Boolean(chapNum) || Boolean(pageNum)),
            }),
          });
        } catch (e) {
          setNoteErr(e.message || "Não foi possível salvar a anotação.");
          setNoteBusy(false);
          return;
        } finally {
          setNoteBusy(false);
        }
      }
      save({
        notes: [
          {
            book: b,
            time: Date.now(),
            page: pageNum,
            chapter: chapNum || undefined,
            visibility: isPub ? "public" : "private",
            body: note.trim(),
          },
          ...notes,
        ],
        events: log(
          b,
          (isPub ? "Anotação pública" : "Anotação privada") +
            (chapNum ? " · Cap. " + chapNum : ""),
        ),
      });
      write("");
      setNoteChapter("");
      setNotePublic(false);
    };
    return (
      <>
        <h3>Anotações</h3>
        <textarea
          value={note}
          onChange={(e) => write(e.target.value)}
          placeholder="Escreva uma nota"
        />
        <input
          inputMode="numeric"
          aria-label="Capítulo (opcional)"
          value={noteChapter}
          onChange={(e) => setNoteChapter(e.target.value.replace(/[^0-9]/g, ""))}
          placeholder="Capítulo (opcional)"
        />
        {canShareNote && (
          <label className="horizontal" style={{ gap: 8 }}>
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={notePublic}
              onChange={(e) => setNotePublic(e.target.checked)}
            />
            <small>
              Compartilhar publicamente (protegida contra spoilers pelo progresso)
            </small>
          </label>
        )}
        {noteErr && <small role="alert">{noteErr}</small>}
        <button
          className="primary"
          disabled={!note.trim() || noteBusy}
          onClick={saveNote}
        >
          {noteBusy ? "Salvando…" : "Salvar anotação"}
        </button>
        {notes.filter((n) => n.book.id === b.id).map(card)}
      </>
    );
  };
  async function copyListLink(listId) {
    const rawOrigin =
      typeof window !== "undefined" ? window.location?.origin || "" : "";
    const origin = /^https?:\/\//i.test(rawOrigin)
      ? rawOrigin
      : (typeof window !== "undefined" && window.lumeNative?.webOrigin) ||
        "https://biblio-talk.vercel.app";
    const url = origin + "/lists/" + encodeURIComponent(listId);
    if (typeof window !== "undefined" && window.lumeNative?.share) {
      window.lumeNative.share({ title: "Lista no Lume", message: url, url });
      if (notify) notify("Compartilhando link da lista…");
      return;
    }
    try {
      await navigator?.clipboard?.writeText(url);
      if (notify) notify("Link da lista copiado!");
    } catch {
      if (notify) notify("Link da lista: " + url);
    }
  }
  async function toggleRemoteListItem(list, b) {
    if (!user || !list?.id || !b?.id || b.id.startsWith("demo-") || listsBusy)
      return;
    const has = (list.items || []).some((i) => i.id === b.id);
    setListsBusy(true);
    setListsErr("");
    try {
      await request("/lists/" + encodeURIComponent(list.id) + "/items", {
        method: has ? "DELETE" : "POST",
        body: JSON.stringify(
          has
            ? { bookId: b.id }
            : { bookId: b.id, position: (list.items || []).length },
        ),
      });
      bumpLists((v) => v + 1);
      if (notify)
        notify(
          has
            ? "Livro removido de " + list.title
            : "Livro adicionado a " + list.title,
        );
    } catch (e) {
      setListsErr(e.message || "Não foi possível atualizar a lista.");
    } finally {
      setListsBusy(false);
    }
  }
  async function toggleRemoteListPrivacy(list) {
    if (!user || !list?.id || listsBusy) return;
    setListsBusy(true);
    setListsErr("");
    try {
      await request("/lists/" + encodeURIComponent(list.id), {
        method: "PUT",
        body: JSON.stringify({
          title: list.title,
          description: list.description || null,
          isPrivate: !list.isPrivate,
        }),
      });
      bumpLists((v) => v + 1);
      if (notify)
        notify(
          list.isPrivate
            ? "Lista agora é pública e pode ser compartilhada."
            : "Lista agora é privada.",
        );
    } catch (e) {
      setListsErr(e.message || "Não foi possível alterar a privacidade.");
    } finally {
      setListsBusy(false);
    }
  }
  const create = (b) => (
    <>
      <input
        value={name}
        placeholder="Nome da nova lista"
        onChange={(e) => N(e.target.value)}
      />
      {user && (
        <label className="horizontal" style={{ gap: 8 }}>
          <input
            type="checkbox"
            style={{ width: "auto" }}
            checked={listPublic}
            onChange={(e) => setListPublic(e.target.checked)}
          />
          <small>Lista pública (compartilhável por link)</small>
        </label>
      )}
      {listsErr && <small role="alert">{listsErr}</small>}
      <button
        disabled={!name.trim() || listsBusy}
        onClick={async () => {
          if (!user) return go("Acesso");
          const clean = name.trim();
          if (!clean) return;
          if (user) {
            if (
              clean === "Quero ler" ||
              remoteLists.some(
                (l) => l.title?.toLowerCase() === clean.toLowerCase(),
              )
            )
              return alert("Já existe uma lista com esse nome.");
            setListsBusy(true);
            setListsErr("");
            try {
              const created = await request("/lists/", {
                method: "POST",
                body: JSON.stringify({
                  title: clean,
                  isPrivate: !listPublic,
                }),
              });
              if (created?.id && b && !b.id.startsWith("demo-")) {
                await request(
                  "/lists/" + encodeURIComponent(created.id) + "/items",
                  {
                    method: "POST",
                    body: JSON.stringify({ bookId: b.id, position: 0 }),
                  },
                );
              }
              N("");
              bumpLists((v) => v + 1);
              if (notify) notify("Lista criada!");
            } catch (e) {
              setListsErr(e.message || "Não foi possível criar a lista.");
            } finally {
              setListsBusy(false);
            }
            return;
          }
          if (
            clean === "Quero ler" ||
            lists.some((l) => l.name === clean)
          )
            return alert("Já existe uma lista com esse nome.");
          save({
            lists: [{ name: clean, items: b ? [b] : [] }, ...lists],
          });
          N("");
        }}
      >
        {listsBusy
          ? "Salvando…"
          : b
            ? "Criar lista com este livro"
            : "Criar lista"}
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
            <label style={{ display: "grid", gap: 6, textAlign: "left" }}>
              <small>Data da leitura</small>
              <input
                type="date"
                aria-label="Data da leitura"
                max={day(Date.now())}
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value || day(Date.now()))}
              />
            </label>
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
                          sessionDate < day(Date.now()) ? 1 : s.position,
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
          <button
            className="primary"
            onClick={() => finish(Number(num), sessionDate)}
          >
            Salvar sessão
          </button>
          {noteBox(s.now)}
        </>,
      );
    if (page === "Livro" && selected) {
      const mergedBase = { ...data?.book, ...selected };
      const availableEditions = editions.length
        ? editions
        : Array.isArray(data?.editions) && data.editions.length
          ? data.editions
          : Array.isArray(selected.editions)
            ? selected.editions
            : [];
      const activeEditionId =
        selected.selectedEditionId ||
        account[selected.id]?.editionId ||
        shelf[selected.id]?.book?.selectedEditionId ||
        availableEditions.find((e) => e.isDefault)?.id ||
        null;
      const activeEdition =
        availableEditions.find((e) => e.id === activeEditionId) ||
        account[selected.id]?.edition ||
        null;
      const b = applyEditionToBook(
        { ...data?.book, ...mergedBase, id: selected.id },
        activeEdition,
      );
      const heroAuthors =
        cleanAuthors(b.authors).join(", ") || "Autor não informado";
      const heroLangBadge = formatLanguageBadge(b.language);
      const heroMeta = [
        b.publisher,
        b.publishYear ? String(b.publishYear) : "",
        b.isbn13 || b.isbn ? "ISBN " + (b.isbn13 || b.isbn) : "",
      ].filter(Boolean);
      const stats = data?.summary || data || b,
        average = Number(stats.averageRating) || 0,
        bins = Array.from(
          { length: 10 },
          (_, i) =>
            Number(
              stats.histogram?.[(i + 1) / 2] ??
                stats.histogram?.[((i + 1) / 2).toFixed(1)],
            ) || 0,
        ),
        count = Number(stats.ratingsCount) || bins.reduce((a, n) => a + n, 0),
        high = Math.max(1, ...bins),
        fav = favorite.some((x) => x.id === b.id),
        reviews = (data?.reviews || [])
          .map((r) =>
            r?.log ? { ...r.log, username: r.username || r.log.username } : r,
          )
          .filter((r) => r?.reviewText)
          .sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
      return wrap(
        <>
          <div className="hero">
            {cover(b, true)}
            <h2>{sanitizeDisplayText(b.title)}</h2>
            <small>{heroAuthors}</small>
            {(heroMeta.length > 0 || heroLangBadge) && (
              <div className="heroMeta">
                {heroMeta.length > 0 && <span>{heroMeta.join(" · ")}</span>}
                {heroLangBadge && (
                  <span
                    className="langBadge"
                    title={"Edição exibida em " + heroLangBadge}
                  >
                    {heroLangBadge}
                  </span>
                )}
              </div>
            )}
          </div>
          {favButton(b, fav)}
          {favError && <small role="alert">{favError}</small>}
          <section className="ratingPanel">
            <div className="scoreRow">
              <div
                className="distribution"
                role="img"
                aria-label="Distribuição das avaliações em dez faixas de meia a cinco estrelas"
              >
                {bins.map((n, i) => {
                  const val = (i + 1) / 2;
                  return (
                    <div key={i}>
                      <i
                        style={{
                          height: n ? Math.max(3, (68 * n) / high) : 3,
                          background: n ? c.verde : c.linha,
                        }}
                      />
                      <b>{Number.isInteger(val) ? val : ""}</b>
                    </div>
                  );
                })}
              </div>
              <div className="mean">
                <h2>{average ? average.toFixed(1).replace(".", ",") : "—"}</h2>
                <div aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      size={14}
                      color={c.verde}
                      fill={n <= Math.round(average) ? c.verde : "none"}
                      strokeWidth={1.6}
                    />
                  ))}
                </div>
              </div>
            </div>
            <small>
              {count.toLocaleString(s.locale || "pt-BR")}{" "}
              {count === 1 ? "avaliação" : "avaliações"}
            </small>
            {error && <small>{error}</small>}
            {!data && !error && !b.id.startsWith("demo-") && (
              <small>Carregando detalhes…</small>
            )}
          </section>
          {b.description &&
            !(isPortugueseLanguage(b.language) && looksEnglishProse(b.description)) && (
              <Synopsis key={b.id} value={sanitizeDisplayText(b.description)} />
            )}
          <button
            className="primary"
            disabled={pending || loading}
            onClick={() => {
              if (status(b)) {
                tab("Estante");
                F(status(b));
                stackSet((a) =>
                  a[a.length - 2] === "Biblioteca"
                    ? a.slice(0, -1)
                    : [...a, "Biblioteca"],
                );
              } else update(b, "Quero ler");
            }}
          >
            {pending || loading
              ? "Aguarde…"
              : status(b)
                ? "✓ " + status(b) + " · Ver na estante"
                : "+ Adicionar a Quero ler"}
          </button>
          {warning && <small role="alert">{warning}</small>}
          <button onClick={() => startReview(b)}>Escrever resenha</button>
          {(availableEditions.length > 1 || editionsLoading) && (
            <details className="editionsSection">
              <summary>
                <span>
                  Outras edições
                  {availableEditions.length > 1
                    ? " (" + availableEditions.length + ")"
                    : ""}
                </span>
              </summary>
              {editionsLoading && !availableEditions.length && (
                <small>Buscando edições…</small>
              )}
              {editionNotice && <small>{editionNotice}</small>}
              <div className="editionsList">
                {availableEditions.map((ed) => {
                  const isCurrent =
                    activeEditionId === ed.id ||
                    (!activeEditionId && ed.isDefault);
                  const normLang = normalizeLanguage(ed.language);
                  const langLabel = normLang ? normLang.toUpperCase() : "";
                  const foreignBadge = formatLanguageBadge(ed.language);
                  const isbnText = ed.isbn13 || ed.isbn || "";
                  const details = [
                    ed.publisher || "Editora não informada",
                    ed.publishYear ? String(ed.publishYear) : "",
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      className="editionCard"
                      aria-pressed={isCurrent}
                      disabled={editionSaving}
                      onClick={() => chooseEdition(b, ed)}
                    >
                      {hasValidCoverUrl(ed.coverUrl) ? (
                        <img
                          className="editionThumb"
                          src={ed.coverUrl}
                          alt=""
                          loading="lazy"
                        />
                      ) : (
                        <div className="editionThumbFallback">
                          {(ed.title || b.title).slice(0, 18)}
                        </div>
                      )}
                      <div className="editionMeta">
                        <strong>{ed.title || b.title}</strong>
                        <small>{details}</small>
                        <div className="editionBadges">
                          {foreignBadge ? (
                            <span className="langBadge">{foreignBadge}</span>
                          ) : (
                            langLabel && (
                              <span className="editionPill">{langLabel}</span>
                            )
                          )}
                          {isbnText && (
                            <span className="editionPill">ISBN {isbnText}</span>
                          )}
                          {isCurrent && (
                            <span className="editionPill active">
                              Selecionada
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </details>
          )}
          {!!reviews.length && <h3>Resenhas mais curtidas</h3>}
          {reviews.map((r, i) => {
            const isOwn =
              !!user &&
              (r.userId === user.id ||
                r.username === user.username ||
                r.user?.username === user.username);
            return (
              <section key={r.id || i} className="review">
                <div className="byline">
                  <strong>{r.user?.username || r.username || "Leitor"}</strong>
                  {r.rating > 0 && (
                    <strong>{String(r.rating).replace(".", ",")} ★</strong>
                  )}
                </div>
                {r.containsSpoilers && !s.revealSpoilers ? (
                  <details>
                    <summary>Revelar spoiler</summary>
                    {r.reviewText}
                  </details>
                ) : (
                  <div>{r.reviewText}</div>
                )}
                <div
                  className="horizontal"
                  style={{ flexWrap: "wrap", justifyContent: "space-between" }}
                >
                  <ReviewLike
                    key={r.id || i}
                    review={r}
                    user={user}
                    enter={() => go("Acesso")}
                  />
                  <div className="horizontal" style={{ gap: 8 }}>
                    {isOwn && (
                      <button
                        className="plain"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          fontSize: 13,
                          color: "var(--green)",
                          minHeight: 36,
                        }}
                        onClick={() => startReview(b, r)}
                      >
                        <Pencil size={14} /> Editar
                      </button>
                    )}
                    {r.id && (
                      <ReviewReport
                        targetType="log"
                        targetId={r.id}
                        user={user}
                        enter={() => go("Acesso")}
                      />
                    )}
                  </div>
                </div>
              </section>
            );
          })}
          <details>
            <summary>Listas e anotações</summary>
            <div className="grow">
              <details>
                <summary>Adicionar a uma lista</summary>
                <section>
                  {user
                    ? remoteLists.map((l) => (
                        <button
                          key={l.id}
                          disabled={listsBusy}
                          onClick={() => toggleRemoteListItem(l, b)}
                        >
                          {(l.items || []).some((i) => i.id === b.id)
                            ? "✓ "
                            : "＋ "}
                          {l.title} {l.isPrivate ? "(Privada)" : "(Pública)"}
                        </button>
                      ))
                    : lists.map((l) => (
                        <button
                          key={l.name}
                          onClick={() =>
                            save({
                              lists: lists.map((x) =>
                                x === l
                                  ? { ...x, items: toggle(x.items, b) }
                                  : x,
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
            </div>
          </details>
        </>,
      );
    }
    if (page === "Biblioteca") {
      const filtered = all.filter(
        (b) => filter === "Todos" || status(b) === filter,
      );
      return wrap(
        <>
          <nav className="shelfTabs" aria-label="Biblioteca">
            {["Estante", "Listas", "Anotações", "Diário"].map((v) => (
              <button
                key={v}
                aria-pressed={section === v}
                onClick={() => (v === "Estante" ? resetShelf() : tab(v))}
              >
                {v}
              </button>
            ))}
          </nav>
          {section === "Estante" && (
            <>
              <label className="filter">
                Estante
                <select
                  aria-label="Filtrar a estante"
                  value={filter}
                  onChange={(e) => F(e.target.value)}
                >
                  {[...labels, "Todos"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {warning && <small role="alert">{warning}</small>}
              {loading && <small>Atualizando estante…</small>}
              <div className="booksGrid">
                {filtered.map((b) => (
                  <article key={b.id}>
                    <button className="plain tile" onClick={() => open(b)}>
                      <span>{cover(b, true)}</span>
                      <strong>{b.title}</strong>
                    </button>
                    <select
                      aria-label={"Status de " + b.title}
                      value={status(b)}
                      disabled={pending || loading}
                      onChange={(e) => update(b, e.target.value)}
                    >
                      {labels.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                    {status(b) === "Quero ler" && (
                      <RemoveBook
                        book={b}
                        name="Quero ler"
                        disabled={pending || loading}
                        remove={() => removeWanted(b)}
                      />
                    )}
                    {s.now?.id === b.id && (
                      <button
                        className="plain session"
                        onClick={() => go("Sessão de leitura")}
                      >
                        Registrar leitura
                      </button>
                    )}
                  </article>
                ))}
              </div>
              {!loading && !filtered.length && (
                <small>
                  {filter === "Quero ler"
                    ? "Adicione livros à sua lista pela busca."
                    : "Nenhum livro com esse status."}
                </small>
              )}
              <button onClick={() => go("Busca")}>Buscar livros</button>
            </>
          )}
          {section === "Listas" && (
            <>
              {user ? (
                <>
                  <h3>Minhas listas</h3>
                  {listsBusy && !remoteLists.length && (
                    <small>Carregando listas…</small>
                  )}
                  {remoteLists.map((l) => (
                    <section key={l.id}>
                      <div className="ends">
                        <h3>
                          {l.title} · {(l.items || []).length}
                        </h3>
                        <small
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          {l.isPrivate ? (
                            <>
                              <Lock size={13} /> Privada
                            </>
                          ) : (
                            <>
                              <Globe size={13} /> Pública
                            </>
                          )}
                        </small>
                      </div>
                      <div className="chips">
                        {openList && (
                          <button onClick={() => openList(l.id)}>
                            Abrir lista
                          </button>
                        )}
                        {!l.isPrivate && (
                          <button
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                            onClick={() => copyListLink(l.id)}
                          >
                            <Link2 size={14} /> Copiar link
                          </button>
                        )}
                        <button
                          disabled={listsBusy}
                          onClick={() => toggleRemoteListPrivacy(l)}
                        >
                          {l.isPrivate ? "Tornar pública" : "Tornar privada"}
                        </button>
                      </div>
                      {(l.items || []).map((b) => (
                        <div key={b.id} style={{ display: "grid", gap: 3 }}>
                          {book(b)}
                          <RemoveBook
                            book={b}
                            name={l.title}
                            disabled={listsBusy}
                            remove={() => toggleRemoteListItem(l, b)}
                          />
                        </div>
                      ))}
                      {!(l.items || []).length && (
                        <small>Adicione livros pela página da obra.</small>
                      )}
                    </section>
                  ))}
                  {!listsBusy && !remoteLists.length && (
                    <small>Você ainda não criou listas personalizadas.</small>
                  )}
                  {create(null)}
                  <h3>Listas salvas</h3>
                  {savedLists.length ? (
                    savedLists.map((sl) => (
                      <section key={sl.id}>
                        <div className="ends">
                          <h3>{sl.title}</h3>
                          <small>@{sl.ownerHandle}</small>
                        </div>
                        <small>
                          {sl.booksCount || 0} livros · {sl.likesCount || 0}{" "}
                          curtidas · {sl.savesCount || 0} salvamentos
                        </small>
                        {openList && (
                          <button onClick={() => openList(sl.id)}>
                            Abrir lista
                          </button>
                        )}
                      </section>
                    ))
                  ) : (
                    <small>
                      Salve listas públicas de outros leitores para acessá-las
                      aqui.
                    </small>
                  )}
                </>
              ) : (
                <>
                  {lists.map((l) => (
                    <section key={l.name}>
                      <h3>
                        {l.name} · {l.items.length}
                      </h3>
                      {l.items.map((b) => (
                        <div key={b.id} style={{ display: "grid", gap: 3 }}>
                          {book(b)}
                          <RemoveBook
                            book={b}
                            name={l.name}
                            remove={() =>
                              save({ lists: removeFromList(lists, l, b.id) })
                            }
                          />
                        </div>
                      ))}
                      {!l.items.length && (
                        <small>Adicione livros pela página da obra.</small>
                      )}
                    </section>
                  ))}
                  {create(null)}
                  <small>
                    Entre na sua conta para sincronizar e compartilhar suas
                    listas por link.
                  </small>
                </>
              )}
              {!!publicLists.length && (
                <>
                  <h3>Explorar listas públicas</h3>
                  {publicLists.map((pl) => (
                    <section key={pl.id}>
                      <div className="ends">
                        <h3>{pl.title}</h3>
                        <small>@{pl.ownerHandle}</small>
                      </div>
                      <small>
                        {pl.booksCount || 0} livros · {pl.likesCount || 0}{" "}
                        curtidas · {pl.savesCount || 0} salvamentos
                      </small>
                      {openList && (
                        <button onClick={() => openList(pl.id)}>
                          Abrir lista
                        </button>
                      )}
                    </section>
                  ))}
                </>
              )}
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
          {user && (
            <small>
              Conta @{user.username} · O nome de exibição pode ser alterado
              abaixo.
            </small>
          )}
          {user && !remote ? (
            problem ? (
              <button onClick={() => bump((x) => x + 1)}>
                Recarregar perfil
              </button>
            ) : (
              <small>Carregando perfil…</small>
            )
          ) : (
            <Editor
              {...{ form, change, user }}
              commit={(next, savedRemote, opts) => {
                if (savedRemote) {
                  setRemote((old) => ({ ...(old || {}), ...savedRemote }));
                  bump((x) => x + 1);
                }
                const ok = save({ bio: next });
                if (ok && opts?.navigateBack !== false) {
                  stackSet((v) => v.slice(0, -1));
                }
              }}
            />
          )}
        </>,
      );
    if (page === "Perfil") {
      const display =
        bio.name || user?.displayName || user?.username || "Visitante";
      return wrap(
        <>
          <section
            className={"profile reader " + (bio.bannerUrl ? "" : "compact")}
          >
            <Portrait data={bio} name={display} />
            <div className="identity">
              <h2>{display}</h2>
              {user && <small>@{user.username}</small>}
              <small>
                {[s.profile, bio.place].filter(Boolean).join(" · ") ||
                  "Meu diário de leitura"}
              </small>
              {bio.description}
            </div>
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
          {user && <Requests reload={() => bump((x) => x + 1)} />}
          <h3>Livros favoritos · {favorite.length}/4</h3>
          {favError && <small role="alert">{favError}</small>}
          {favorite.length ? (
            <div className="readerGrid">
              {favorite.map((b) => (
                <button
                  className="plain"
                  key={b.id}
                  aria-label={b.title}
                  onClick={() => open(b)}
                >
                  {cover(b)}
                  <small>{b.title}</small>
                </button>
              ))}
            </div>
          ) : (
            <small>
              Na página de um livro, toque em ☆ Adicionar aos favoritos.
            </small>
          )}
          <section>
            <h3>Metas de leitura</h3>
            <div className="ends">
              <small>Meta anual de livros</small>
              <strong>{s.year || "—"}</strong>
            </div>
            <div className="ends">
              <small>Páginas por dia</small>
              <strong>{s.pages || "—"}</strong>
            </div>
            <div className="ends">
              <small>Concluídos neste ano</small>
              <strong>
                {
                  events.filter(
                    (e) =>
                      (e.done || e.what === "Lido") &&
                      new Date(e.time).getFullYear() ===
                        new Date().getFullYear(),
                  ).length
                }
              </strong>
            </div>
          </section>
          <section className="ends metrics">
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
          <h3>Atividade recente</h3>
          {events.length ? (
            events.slice(0, 3).map(event)
          ) : (
            <small>Registre uma leitura para começar.</small>
          )}
        </>,
      );
    }
  }
  return {
    open,
    screens,
    eligible,
    log,
    resetShelf,
    status,
    loading,
    pending,
    warning,
    markRead: (b) => update(b, "Lido"),
    showShelf: () => {
      tab("Estante");
      F("Todos");
    },
  };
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
          <Star style={{ maxWidth: "100%" }} size={44} color="#978968" />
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
            <Star
              style={{ maxWidth: "100%" }}
              size={44}
              fill="#F6BF36"
              color="#F6BF36"
            />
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

function Synopsis({ value }) {
  const [expanded, set] = useState(false);
  const long = value.length > 150;
  return (
    <section className="bookBlurb">
      {long && !expanded ? value.slice(0, 150).trimEnd() + "…" : value}
      {long && (
        <button
          className="plain"
          aria-expanded={expanded}
          onClick={() => set(!expanded)}
        >
          {expanded ? "Mostrar menos" : "Ler mais"}
        </button>
      )}
    </section>
  );
}
function ReviewLike({ review, user, enter }) {
  const store =
    typeof window !== "undefined" &&
    (window.deviceStore || window.localStorage);
  const key = "lume.like." + user?.id + "/logs/" + review.id;
  const [liked, L] = useState(
    () =>
      review.isLiked ??
      review.likedByMe ??
      (store && store.getItem(key) === "1"),
  );
  const [count, C] = useState(Number(review.likesCount) || 0),
    [busy, B] = useState(false),
    [err, E] = useState("");
  async function toggleLike() {
    if (!user) return enter();
    if (!review.id || busy) return;
    B(true);
    E("");
    try {
      await request("/logs/" + encodeURIComponent(review.id) + "/like", {
        method: liked ? "DELETE" : "POST",
      });
      C((n) => Math.max(0, n + (liked ? -1 : 1)));
      L(!liked);
      try {
        store.setItem(key, liked ? "0" : "1");
      } catch {}
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <>
      <button
        className="plain likes"
        aria-label={liked ? "Descurtir resenha" : "Curtir resenha"}
        aria-pressed={!!liked}
        disabled={!review.id || busy}
        onClick={toggleLike}
      >
        <Heart size={22} fill={liked ? "currentColor" : "none"} />
        {count}
      </button>
      {err && <small role="alert">{err}</small>}
    </>
  );
}

function withoutBook(entries, id) {
  const next = { ...entries };
  delete next[id];
  return next;
}
function removeFromList(lists, target, id) {
  return lists.map((l) =>
    l === target ? { ...l, items: l.items.filter((b) => b.id !== id) } : l,
  );
}
function RemoveBook({ book, name, disabled = false, remove }) {
  const [confirming, ask] = useState(false);
  const style = {
    fontSize: 13,
    minHeight: 36,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    color: "var(--sub)",
  };
  return confirming ? (
    <div
      role="group"
      aria-label={"Remover " + book.title + " de " + name + "?"}
      style={{
        display: "grid",
        gap: 4,
        textAlign: "center",
        justifyItems: "center",
      }}
    >
      <small>Remover da lista?</small>
      <button
        disabled={disabled}
        style={{ padding: "7px 8px", fontSize: 13 }}
        onClick={() => {
          ask(false);
          remove();
        }}
      >
        Remover
      </button>
      <button className="plain" style={style} onClick={() => ask(false)}>
        Cancelar
      </button>
    </div>
  ) : (
    <button
      className="plain"
      style={style}
      disabled={disabled}
      aria-label={"Remover " + book.title + " de " + name}
      onClick={() => ask(true)}
    >
      Remover
    </button>
  );
}
function ReviewReport({ targetType, targetId, user, enter }) {
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState("spoiler"),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState("");
  async function submit() {
    if (!user) return enter();
    if (busy) return;
    setBusy(true);
    try {
      await request("/reports", {
        method: "POST",
        body: JSON.stringify({ targetType, targetId, reason }),
      });
      setDone("Denúncia enviada.");
      setOpen(false);
    } catch (e) {
      setDone(e.message || "Falha ao denunciar.");
    } finally {
      setBusy(false);
    }
  }
  if (done) return <small role="status">{done}</small>;
  if (!open)
    return (
      <button
        className="plain"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          fontSize: 13,
          color: "var(--sub)",
          minHeight: 36,
        }}
        onClick={() => (!user ? enter() : setOpen(true))}
      >
        <Flag size={14} /> Denunciar
      </button>
    );
  return (
    <div style={{ width: "100%", display: "grid", gap: 8, marginTop: 6 }}>
      <small>Motivo da denúncia:</small>
      <div className="chips">
        {[
          ["spoiler", "Spoiler sem aviso"],
          ["abuse", "Abuso"],
          ["spam", "Spam"],
          ["other", "Outro"],
        ].map(([k, label]) => (
          <button
            key={k}
            aria-pressed={reason === k}
            onClick={() => setReason(k)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="chips">
        <button className="primary" disabled={busy} onClick={submit}>
          {busy ? "Enviando…" : "Enviar denúncia"}
        </button>
        <button disabled={busy} onClick={() => setOpen(false)}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
