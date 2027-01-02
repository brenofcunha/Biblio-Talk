import React, { useState, useEffect } from "react";
import { Sun, Moon, Contrast, ChevronRight, Check } from "lucide-react";
import { request } from "./client";
const groups = [
  ["Conta", "Editar perfil", "Sessões e segurança", "Dados e encerramento"],
  ["Personalização", "Preferências de leitura", "Tema", "Idioma e região"],
  ["Privacidade", "Visibilidade do conteúdo", "Spoilers e conteúdo"],
  [
    "Geral",
    "Notificações",
    "Importar histórico",
    "Ajuda e suporte",
    "Sair da conta",
  ],
];
const themes = [
  ["auto", "Automático", Contrast],
  ["light", "Claro", Sun],
  ["dark", "Escuro", Moon],
];
const fields = {
  profile: "Perfil",
  diary: "Diário",
  progress: "Progresso",
  shelf: "Estante",
  notes: "Anotações",
  comments: "Comentários",
  lists: "Listas",
  stats: "Estatísticas",
  favorites: "Favoritos",
};
const fmt = (d, s) =>
  new Date(d).toLocaleString(s.locale || "pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
function Switch({ label, value, change }) {
  return (
    <button
      type="button"
      className="prefRow"
      role="switch"
      aria-checked={!!value}
      onClick={() => change(!value)}
    >
      {label}
      <i />
    </button>
  );
}
function download(data) {
  const filename = "Lume-" + new Date().toISOString().slice(0, 10) + ".json";
  const content = JSON.stringify(data, null, 2);
  if (typeof window !== "undefined" && window.lumeNative?.share) {
    window.lumeNative.share({ title: filename, message: content });
    return;
  }
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function SettingsPage({
  page,
  c,
  s,
  user,
  go,
  save,
  exit,
  profiles,
  goals,
  onReportBug,
}) {
  const [busy, B] = useState(false),
    [msg, M] = useState(""),
    [data, D] = useState(null),
    [version, V] = useState(0),
    [check, C] = useState(""),
    [details, A] = useState(""),
    [preview, P] = useState(null);
  const security = page === "Sessões e segurança",
    privacy = page === "Visibilidade do conteúdo";
  useEffect(() => {
    if (!user || !(security || privacy)) return;
    const ac = new AbortController();
    M("");
    D(null);
    request(security ? "/auth/sessions" : "/auth/me", { signal: ac.signal })
      .then((r) => {
        if (ac.signal.aborted) return;
        if (
          privacy &&
          !Object.keys(fields).every((k) =>
            ["private", "public"].includes(r?.privacy?.[k]),
          )
        )
          throw Error("Não foi possível consultar a privacidade.");
        D(
          privacy
            ? {
                ...r.privacy,
                profile: r.isPublic ? "public" : "private",
                shareStartedBook: !!r.privacy?.shareStartedBook,
                shareFinishedBook: !!r.privacy?.shareFinishedBook,
                shareWantToRead: !!r.privacy?.shareWantToRead,
                showActivity: r.showActivity,
                showNotes: r.showNotes,
                showAnnualGoal: r.showAnnualGoal,
              }
            : r || [],
        );
      })
      .catch((e) => {
        if (!ac.signal.aborted) M(e.message);
      });
    return () => ac.abort();
  }, [user, page, version]);
  async function run(fn) {
    if (busy) return;
    B(true);
    M("");
    try {
      M((await fn()) || "");
    } catch (e) {
      M(e.message || "Tente novamente.");
    } finally {
      B(false);
    }
  }
  function revoke(id) {
    if (
      !confirm(
        id ? "Encerrar esta sessão?" : "Encerrar todas as outras sessões?",
      )
    )
      return;
    run(async () => {
      await request(
        "/auth/sessions" + (id ? "/" + encodeURIComponent(id) : ""),
        { method: "DELETE" },
      );
      V((x) => x + 1);
    });
  }
  function menu() {
    const isAdmin = user?.role === "admin";
    return (
      <>
        {groups.map(([heading, ...items]) => (
          <div key={heading}>
            <h3>{heading}</h3>
            <section>
              {items.map((v) => {
                if (v === "Tema")
                  return (
                    <div className="themePicker" key={v}>
                      <div>Aparência</div>
                      <div role="group" aria-label="Tema">
                        {themes.map(([k, t, Icon]) => (
                          <button
                            key={k}
                            aria-pressed={s.theme === k}
                            onClick={() => save({ theme: k })}
                          >
                            <Icon size={15} />
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                const out = v === "Sair da conta";
                return (
                  <button
                    key={v}
                    className={"prefRow" + (out ? " leave" : "")}
                    onClick={() => (out ? (user ? exit() : go("Acesso")) : go(v))}
                  >
                    {out && !user ? "Entrar na conta" : v}
                    <ChevronRight size={16} />
                  </button>
                );
              })}
              {heading === "Geral" && onReportBug && (
                <button className="prefRow" onClick={onReportBug}>
                  Reportar problema
                  <ChevronRight size={16} />
                </button>
              )}
              {heading === "Geral" && isAdmin && (
                <button className="prefRow" onClick={() => go("Painel Admin")}>
                  Painel Admin
                  <ChevronRight size={16} />
                </button>
              )}
            </section>
          </div>
        ))}
      </>
    );
  }
  function render() {
    if (page === "Configurações") return menu();
    if (!user && (security || privacy))
      return (
        <>
          <small>Entre na sua conta para acessar estas opções.</small>
          <button onClick={() => go("Acesso")}>Entrar</button>
        </>
      );
    if (privacy)
      return (
        <>
          <small>
            Escolha quais partes do seu perfil ficam públicas. Resenhas
            publicadas continuam visíveis no livro e no feed. As anotações
            locais permanecem privadas.
          </small>
          {data ? (
            <>
              <section>
                {Object.entries(fields).map(([k, label]) => (
                  <Switch
                    key={k}
                    label={label + (k === "profile" ? " público" : "")}
                    value={data[k] === "public"}
                    change={(on) => {
                      M("");
                      D({ ...data, [k]: on ? "public" : "private" });
                    }}
                  />
                ))}
              </section>
              <small>
                Ativado significa público. Desativado significa privado.
              </small>
              <h3>Exibir no perfil</h3>
              <section>
                {Object.entries({
                  showActivity: "Atividade de leitura",
                  showNotes: "Anotações públicas",
                  showAnnualGoal: "Meta anual",
                }).map(([k, label]) => (
                  <Switch
                    key={k}
                    label={label}
                    value={data[k]}
                    change={(v) => {
                      M("");
                      D({ ...data, [k]: v });
                    }}
                  />
                ))}
              </section>
              <h3>Compartilhar com amigos</h3>
              <section>
                {Object.entries({
                  shareStartedBook: "Quando começar um livro",
                  shareFinishedBook: "Quando terminar um livro",
                  shareWantToRead: "Quando adicionar a Quero ler",
                }).map(([k, label]) => (
                  <Switch
                    key={k}
                    label={label}
                    value={!!data[k]}
                    change={(v) => {
                      M("");
                      D({ ...data, [k]: v });
                    }}
                  />
                ))}
              </section>
              <small>
                Desativado por padrão. Quando ativado, compartilha apenas com
                amigos (seguidores mútuos) e nunca aparece no feed global.
              </small>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const {
                      showActivity,
                      showNotes,
                      showAnnualGoal,
                      ...visibility
                    } = data;
                    const prev = await request("/auth/me");
                    const patch = {
                      isPublic: visibility.profile === "public",
                      showActivity,
                      showNotes,
                      showAnnualGoal,
                    };
                    if (Object.keys(patch).some((k) => prev[k] !== patch[k]))
                      await updateProfile(prev, patch);
                    try {
                      await request("/users/me/privacy", {
                        method: "PUT",
                        body: JSON.stringify(visibility),
                      });
                    } catch {
                      throw Error(
                        "A visibilidade não foi salva por completo. Confira as opções antes de tentar novamente.",
                      );
                    }
                    return "Privacidade salva.";
                  })
                }
              >
                Salvar privacidade
              </button>
            </>
          ) : msg ? (
            <button onClick={() => V((v) => v + 1)}>Tentar novamente</button>
          ) : (
            <small>Consultando a conta…</small>
          )}
        </>
      );
    if (security)
      return (
        <>
          <h3>Sessões ativas</h3>
          {data ? (
            <section>
              {data.map((v) => (
                <div className="prefBlock" key={v.id}>
                  <strong>
                    {v.isCurrent ? "Esta sessão" : "Outra sessão"}
                  </strong>
                  <small>
                    Início em {fmt(v.createdAt, s)} · Expira em{" "}
                    {fmt(v.expiresAt, s)}
                  </small>
                  {!v.isCurrent && (
                    <button disabled={busy} onClick={() => revoke(v.id)}>
                      Encerrar sessão
                    </button>
                  )}
                </div>
              ))}
              {data.some((v) => !v.isCurrent) && (
                <button
                  className="prefRow leave"
                  disabled={busy}
                  onClick={() => revoke()}
                >
                  Encerrar outras sessões
                </button>
              )}
            </section>
          ) : msg ? (
            <button onClick={() => V((v) => v + 1)}>Recarregar sessões</button>
          ) : (
            <small>Consultando sessões…</small>
          )}
          <h3>Alterar senha</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const { currentPassword, newPassword, repeat } =
                Object.fromEntries(new FormData(f));
              if (newPassword !== repeat)
                return M("As novas senhas precisam ser iguais.");
              run(async () => {
                await request("/auth/password", {
                  method: "PUT",
                  body: JSON.stringify({ currentPassword, newPassword }),
                });
                f.reset();
                return "Senha alterada.";
              });
            }}
          >
            {["Senha atual", "Nova senha", "Repita a nova senha"].map(
              (label, i) => (
                <label key={label}>
                  {label}
                  <input
                    type="password"
                    required
                    autoComplete={i ? "new-password" : "current-password"}
                    name={["currentPassword", "newPassword", "repeat"][i]}
                  />
                </label>
              ),
            )}
            <button disabled={busy} className="primary">
              Alterar senha
            </button>
          </form>
          <button onClick={exit}>Sair desta sessão</button>
        </>
      );
    if (page === "Dados e encerramento")
      return (
        <>
          <h3>Seus dados</h3>
          <small>
            O arquivo inclui seu diário local e pode conter anotações privadas.
            Guarde-o em um lugar seguro.
          </small>
          <button onClick={() => download({ format: "lume-v1", local: s })}>
            Baixar dados locais
          </button>
          {user ? (
            <>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const account = await request("/users/me/data-export");
                    download({ format: "lume-v1", account, local: s });
                    return "Exportação preparada.";
                  })
                }
              >
                Exportar conta e diário
              </button>
              <h3>Encerrar conta</h3>
              <small>
                A exclusão é permanente. A conta, os dados associados e o diário
                desta conta neste navegador serão apagados. Para apenas
                desconectar, use Sair da conta.
              </small>
              <label>
                Digite EXCLUIR para continuar
                <input
                  autoComplete="off"
                  value={check}
                  onChange={(e) => C(e.target.value)}
                />
              </label>
              <button
                className="leave"
                disabled={busy || check !== "EXCLUIR"}
                onClick={() => {
                  if (
                    confirm(
                      "Excluir definitivamente a conta @" +
                        user.username +
                        " e os dados associados?",
                    )
                  )
                    run(async () => {
                      await request("/users/me", { method: "DELETE" });
                      exit(true);
                    });
                }}
              >
                Excluir minha conta
              </button>
            </>
          ) : (
            <button onClick={() => go("Acesso")}>
              Entrar para gerenciar a conta
            </button>
          )}
        </>
      );
    if (page === "Preferências de leitura")
      return (
        <>
          {user && (
            <button onClick={() => go("Aparência")}>
              Refazer personalização
            </button>
          )}
          <h3>Perfil de leitor</h3>
          <section>
            {profiles.map((v) => (
              <button
                className="prefRow"
                key={v}
                aria-pressed={s.profile === v}
                onClick={() => save({ profile: v })}
              >
                {v}
                {s.profile === v && <Check size={17} />}
              </button>
            ))}
          </section>
          <Genres {...{ user, s, save }} />
          <h3>Hábito de leitura</h3>
          <section>
            <Switch
              label="Mostrar sequência e progresso diário"
              value={!s.hideHabit}
              change={(v) => save({ hideHabit: !v })}
            />
          </section>
          <small>
            Suas metas são opcionais. Deixe o campo vazio para ficar sem meta.
          </small>
          {goals}
        </>
      );
    if (page === "Idioma e região")
      return (
        <>
          <h3>Idioma do app</h3>
          <small>Português do Brasil</small>
          <h3>Formato de datas e números</h3>
          <section>
            {[
              ["pt-BR", "Brasil"],
              ["pt-PT", "Portugal"],
            ].map(([k, v]) => (
              <button
                key={k}
                className="prefRow"
                onClick={() => save({ locale: k })}
              >
                {v} · {new Date().toLocaleDateString(k)}
                {(s.locale || "pt-BR") === k && <Check size={16} />}
              </button>
            ))}
          </section>
        </>
      );
    if (page === "Spoilers e conteúdo")
      return (
        <>
          <section>
            <Switch
              label="Ocultar spoilers"
              value={!s.revealSpoilers}
              change={(v) => save({ revealSpoilers: !v })}
            />
            <Switch
              label="Ocultar anotações no feed"
              value={!s.revealNotes}
              change={(v) => save({ revealNotes: !v })}
            />
          </section>
          <small>
            O Lume oculta textos marcados como spoiler no feed, nas resenhas e
            nos comentários. Conteúdos sem marcação ainda podem revelar a
            história.
          </small>
        </>
      );
    if (page === "Notificações")
      return (
        <>
          <section>
            <Switch
              label="Lembrete diário no app"
              value={s.remind}
              change={(v) => save({ remind: v })}
            />
          </section>
          {s.remind && (
            <label>
              Horário do lembrete
              <input
                type="time"
                value={s.remindAt || "20:00"}
                onChange={(e) => save({ remindAt: e.target.value })}
              />
            </label>
          )}
          <small>
            Um lembrete no Início depois do horário escolhido, se ainda não
            registrou uma leitura. Funciona com o Lume aberto, sem notificações
            externas.
          </small>
        </>
      );
    if (page === "Importar histórico")
      return (
        <>
          <small>
            Selecione um arquivo JSON salvo em Dados e encerramento. Só os
            registros do diário serão adicionados a este navegador. Seus livros
            e preferências atuais serão mantidos.
          </small>
          <input
            aria-label="Arquivo do Lume"
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              P(null);
              M("");
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                if (file.size > 12000000) throw Error();
                const f = JSON.parse(await file.text());
                if (f.format !== "lume-v1") throw Error();
                P(importEvents(s.events || [], f.local.events || []));
              } catch {
                M("Arquivo inválido. Use um backup JSON do Lume de até 12 MB.");
              }
            }}
          />
          {preview && (
            <>
              <small>{preview.length} novos registros encontrados.</small>
              <button
                disabled={!preview.length}
                className="primary"
                onClick={() => {
                  if (
                    save({
                      events: [...preview, ...(s.events || [])].sort(
                        (a, b) => b.time - a.time,
                      ),
                    })
                  ) {
                    M("Histórico importado.");
                    P(null);
                  }
                }}
              >
                Importar para o diário
              </button>
            </>
          )}
        </>
      );
    if (page === "Ajuda e suporte")
      return (
        <>
          <details>
            <summary>Como mudar o status de um livro?</summary>Abra Biblioteca,
            escolha o filtro Todos e toque no status abaixo da capa.
          </details>
          <details>
            <summary>Como escrever uma resenha?</summary>Toque em +, procure o
            livro e escolha a capa. Para publicar, entre na conta e confirme a
            leitura.
          </details>
          <details>
            <summary>Como recuperar a senha?</summary>Se você sabe a senha
            atual, altere em Sessões e segurança. Para receber o link de
            redefinição, informe seu e-mail abaixo.
          </details>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await request("/auth/password/reset-request", {
                  method: "POST",
                  body: JSON.stringify({ email: check.trim() }),
                });
                return "Se o endereço estiver cadastrado, confira seu e-mail.";
              });
            }}
          >
            <input
              type="email"
              aria-label="E-mail de recuperação"
              required
              placeholder="Seu e-mail"
              value={check}
              onChange={(e) => C(e.target.value)}
            />
            <button disabled={busy}>Solicitar redefinição</button>
          </form>
          <h3>Relatar um problema</h3>
          <textarea
            maxLength={1000}
            aria-label="Descrição do problema"
            placeholder="O que aconteceu? Não inclua senhas ou dados pessoais."
            value={details}
            onChange={(e) => A(e.target.value)}
          />
          <small>
            {details.length}/1000 · A tela atual e o dispositivo serão enviados
            automaticamente.
          </small>
          <button
            disabled={busy || details.trim().length < 5}
            onClick={() =>
              run(async () => {
                const rawHref =
                  typeof window !== "undefined" ? window.location?.href || "" : "";
                const pageUrl = /^https?:\/\//i.test(rawHref)
                  ? rawHref
                  : "app://lume/" + encodeURIComponent(page || "ajuda");
                await request("/bugs", {
                  method: "POST",
                  body: JSON.stringify({
                    category: "other",
                    description: details.trim(),
                    page_url: pageUrl,
                    app_version:
                      (typeof window !== "undefined" &&
                        window.lumeNative?.appVersion) ||
                      "0.2.0",
                    user_agent:
                      typeof navigator !== "undefined"
                        ? navigator.userAgent
                        : "",
                  }),
                });
                A("");
                return "Relato enviado. Obrigado!";
              })
            }
          >
            Enviar reporte
          </button>
        </>
      );
  }
  return (
    <div
      className="journal prefs"
      style={{
        "--card": c.card,
        "--ink": c.texto,
        "--sub": c.suave,
        "--green": c.verde,
        "--line": c.linha,
        "--on": c.sobre,
        "--base": c.fundo,
      }}
    >
      {render()}
      {busy && <small>Processando…</small>}
      {msg && <div role="status">{msg}</div>}
    </div>
  );
}
export function importEvents(old, rows) {
  const ids = new Set(old.map((e) => [e.time, e.book.id, e.what].join("|")));
  if (!Array.isArray(rows)) throw Error();
  return rows
    .map((e) => {
      if (
        !Number.isSafeInteger(e.time) ||
        e.time < 0 ||
        e.time > 8640000000000000 ||
        typeof e.what !== "string" ||
        typeof e.book?.title !== "string" ||
        !/^[-\w]+$/.test(e.book.id) ||
        typeof e.book.id !== "string"
      )
        throw Error();
      const b = e.book;
      return {
        time: e.time,
        what: e.what,
        book: {
          id: b.id,
          title: b.title,
          authors: Array.isArray(b.authors)
            ? b.authors.filter((x) => typeof x === "string")
            : [],
          coverUrl: typeof b.coverUrl === "string" ? b.coverUrl : undefined,
          pageCount: Number.isSafeInteger(b.pageCount)
            ? b.pageCount
            : undefined,
        },
        body: typeof e.body === "string" ? e.body : "",
        delta: Number.isSafeInteger(e.delta) && e.delta > 0 ? e.delta : 0,
        done: !!e.done,
        seconds:
          Number.isSafeInteger(e.seconds) && e.seconds > 0 ? e.seconds : 0,
        containsSpoilers: !!e.containsSpoilers,
      };
    })
    .filter((e) => {
      const k = [e.time, e.book.id, e.what].join("|");
      if (ids.has(k)) return false;
      ids.add(k);
      return true;
    });
}
export function Reminder({ s, save }) {
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    if (!s.remind) return;
    const id = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(id);
  }, [s.remind]);
  const day = now.toDateString();
  if (
    !s.remind ||
    s.dismissed === day ||
    now.toTimeString().slice(0, 5) < (s.remindAt || "20:00") ||
    s.events?.some(
      (e) => e.delta > 0 && new Date(e.time).toDateString() === day,
    )
  )
    return null;
  return (
    <div className="lumeReminder" role="status">
      <span>Leu hoje? Quando quiser, registre sua leitura.</span>
      <button onClick={() => save({ dismissed: day })}>Dispensar</button>
    </div>
  );
}

async function updateProfile(prev, patch) {
  const {
    displayName,
    bio,
    avatarUrl,
    bannerUrl,
    location,
    favoriteGenres,
    isPublic,
    showActivity,
    showNotes,
    showAnnualGoal,
  } = prev;
  if (!displayName || typeof isPublic !== "boolean")
    throw Error("Recarregue o perfil antes de salvar.");
  await request("/users/me/profile", {
    method: "PUT",
    body: JSON.stringify({
      displayName,
      bio,
      avatarUrl,
      bannerUrl,
      location,
      favoriteGenres,
      isPublic,
      showActivity,
      showNotes,
      showAnnualGoal,
      ...patch,
    }),
  });
}
function Genres({ user, s, save }) {
  const [list, L] = useState(user ? null : s.genres || []),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    if (!user) return;
    let live = true;
    request("/auth/me")
      .then((r) => live && L(s.genres ?? r.favoriteGenres ?? []))
      .catch((e) => live && M(e.message));
    return () => {
      live = false;
    };
  }, [user]);
  return (
    <>
      <h3>Gêneros favoritos</h3>
      <small>
        Escolha até cinco.{user ? " Os gêneros podem aparecer no perfil." : ""}
      </small>
      {list && (
        <>
          <div className="chips">
            {[
              ...new Set([
                ...list,
                "Romance",
                "Terror",
                "Fantasia",
                "Ficção científica",
                "Suspense",
                "Biografia",
                "História",
                "Poesia",
                "Não ficção",
                "Quadrinhos",
              ]),
            ].map((g) => (
              <button
                key={g}
                aria-pressed={list.includes(g)}
                disabled={busy || (!list.includes(g) && list.length >= 5)}
                onClick={() => {
                  M("");
                  L(
                    list.includes(g)
                      ? list.filter((x) => x !== g)
                      : [...list, g],
                  );
                }}
              >
                {g}
              </button>
            ))}
          </div>
          <button
            disabled={busy}
            onClick={async () => {
              B(true);
              try {
                if (user)
                  await updateProfile(await request("/auth/me"), {
                    favoriteGenres: list,
                  });
                if (!save({ genres: list })) return;
                M("Gêneros salvos.");
              } catch (e) {
                M(e.message);
              } finally {
                B(false);
              }
            }}
          >
            Salvar gêneros
          </button>
        </>
      )}
      {msg && <small role="status">{msg}</small>}
    </>
  );
}
