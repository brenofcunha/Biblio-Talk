import React, { useState, useEffect } from "react";
import { View, TextInput, Pressable } from "react-native-web";
import { Heart, MessageCircle } from "lucide-react";
import { request } from "./client";
const send = (path, data, method = "POST") =>
  request(path, { method, body: data ? JSON.stringify(data) : undefined });
const statuses = {
  tbr: "Quero ler",
  reading: "Lendo",
  read: "Lido",
  abandoned: "Abandonado",
};
const row = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  flexWrap: "wrap",
};
export function Signup({
  mode,
  Mode,
  email,
  E,
  title,
  text,
  btn,
  input,
  Err,
  c,
}) {
  const [name, N] = useState(""),
    [pass, P] = useState(""),
    [code, C] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  const signup = mode === "signup";
  async function act(kind) {
    if (busy) return;
    B(true);
    M("");
    try {
      if (kind === "verify") {
        let token = code.trim();
        if (token.includes("://"))
          token = new URL(token).searchParams.get("verifyToken");
        if (!token)
          throw Error("Cole o link de confirmação recebido por e-mail.");
        await send("/auth/email/verify", { token });
        Err("E-mail confirmado. Entre com sua senha.");
        Mode("login");
        return;
      }
      if (!email.trim()) throw Error("Informe o e-mail.");
      if (kind === "resend") {
        await send("/auth/email/verify-request", { email: email.trim() });
        M("Confira sua caixa de entrada e o spam.");
        return;
      }
      if (!name.trim() || !pass) throw Error("Preencha usuário e senha.");
      const r = await send("/auth/register", {
        username: name.trim(),
        email: email.trim(),
        password: pass,
      });
      P("");
      Mode("verify");
      M(
        r?.emailSent === false
          ? "Conta criada, mas o envio falhou. Tente reenviar."
          : "Conta criada. Confira seu e-mail para ativar o acesso.",
      );
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <View style={{ gap: 16 }}>
      {title(signup ? "Crie sua conta" : "Confirme seu e-mail", 28)}
      {text(
        signup
          ? "A conta será criada no servidor do Biblio-Talk."
          : "Abra o link do e-mail. Se ele não abrir, cole o link completo abaixo.",
      )}
      {signup && (
        <TextInput
          style={input}
          placeholder="Nome de usuário"
          autoCapitalize="none"
          value={name}
          onChangeText={N}
        />
      )}
      <TextInput
        style={input}
        placeholder="E-mail"
        keyboardType="email-address"
        value={email}
        onChangeText={E}
      />
      {signup ? (
        <TextInput
          style={input}
          placeholder="Senha"
          secureTextEntry
          autoComplete="new-password"
          value={pass}
          onChangeText={P}
        />
      ) : (
        <TextInput
          style={input}
          placeholder="Link de confirmação"
          value={code}
          onChangeText={C}
        />
      )}
      {!!msg && text(msg, 15, c.texto)}
      {busy ? (
        text("Aguarde…")
      ) : (
        <>
          {btn(signup ? "Cadastrar" : "Confirmar e-mail", () => act(mode))}
          {!signup && btn("Reenviar link", () => act("resend"), true)}
          {btn("Voltar ao login", () => Mode("login"), true)}
        </>
      )}
    </View>
  );
}
export function Actions({ user, post, c, text, btn, input, enter }) {
  const note = post.source === "note",
    path = "/" + (note ? "notes" : "logs") + "/" + post.id;
  const key = "lume.like." + user?.id + path;
  const [liked, L] = useState(() => {
    try {
      return localStorage.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  const [count, K] = useState(post.likesCount || 0),
    [open, O] = useState(false),
    [comments, A] = useState(null),
    [draft, D] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [spoiler, S] = useState(false);
  if (post.source === "review") return text("Resenha publicada", 13);
  async function run(kind) {
    if (!user) return enter();
    if (busy) return;
    B(true);
    M("");
    try {
      if (kind === "like") {
        await send(path + "/like", null, liked ? "DELETE" : "POST");
        L(!liked);
        K(Math.max(0, count + (liked ? -1 : 1)));
        try {
          localStorage.setItem(key, liked ? "0" : "1");
        } catch {}
        return;
      }
      if (kind === "send") {
        if (!draft.trim()) throw Error("Escreva seu comentário.");
        const result = await send(
          path + "/comments",
          note
            ? { content: draft.trim(), hasSpoiler: spoiler }
            : { commentText: draft.trim() },
        );
        A((old) => [
          ...(old || []),
          {
            ...result,
            username: user.username,
            content: draft.trim(),
            hasSpoiler: spoiler,
          },
        ]);
        D("");
        S(false);
        return;
      }
      if (open) {
        O(false);
        return;
      }
      const list = await request(path + "/comments");
      A(list || []);
      O(true);
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={row}>
        <Pressable
          accessibilityRole="button"
          onPress={() => run("like")}
          style={[row, { minHeight: 42 }]}
        >
          <Heart
            size={20}
            color={liked ? "#CA614B" : c.verde}
            fill={liked ? "#CA614B" : "none"}
          />
          {text((liked ? "Descurtir" : "Curtir") + " · " + count, 14, c.verde)}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={[row, { minHeight: 42 }]}
          onPress={() => run("open")}
        >
          <MessageCircle size={20} color={c.verde} />
          {text(
            (open ? "Fechar" : "Comentários") +
              " · " +
              (comments?.length ?? post.commentsCount ?? 0),
            14,
            c.verde,
          )}
        </Pressable>
      </View>
      {open && (
        <>
          {!comments?.length && text("Seja o primeiro a comentar.")}
          {comments?.map((v, i) => (
            <View key={v.id || i} style={{ gap: 4 }}>
              {text(
                v.username
                  ? "@" + v.username
                  : v.userId === user.id
                    ? "Você"
                    : "Leitor",
                13,
                c.verde,
              )}
              {v.hasSpoiler ? (
                <Pressable
                  onPress={() =>
                    A(
                      comments.map((x) =>
                        x === v ? { ...x, hasSpoiler: false } : x,
                      ),
                    )
                  }
                >
                  {text("Revelar spoiler")}
                </Pressable>
              ) : (
                text(v.content || v.commentText, 15, c.texto)
              )}
            </View>
          ))}
          <TextInput
            style={input}
            multiline
            placeholder="Escreva um comentário"
            value={draft}
            onChangeText={D}
          />
          {note ? (
            <Pressable onPress={() => S(!spoiler)}>
              {text(spoiler ? "✓ Contém spoiler" : "Marcar spoiler")}
            </Pressable>
          ) : (
            text("Evite spoilers. O comentário será público.", 13)
          )}
          {btn("Enviar comentário", () => run("send"))}
        </>
      )}
      {(busy || msg) && text(busy ? "Aguarde…" : msg)}
    </View>
  );
}
function Pills({ c, text, current, select }) {
  return (
    <View style={row}>
      {Object.entries(statuses).map(([id, label]) => (
        <Pressable
          key={id}
          onPress={() => select(id)}
          style={{
            backgroundColor: current === id ? c.verde : c.card,
            borderWidth: 1,
            borderColor: c.linha,
            borderRadius: 24,
            padding: 10,
          }}
        >
          {text(label, 14, current === id ? c.sobre : c.verde)}
        </Pressable>
      ))}
    </View>
  );
}
export function Save({ b, c, text, current, refresh }) {
  const [open, O] = useState(false),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  async function select(status) {
    if (
      busy ||
      (!status && !confirm("Remover este livro da estante da conta?"))
    )
      return;
    B(true);
    try {
      if (status) await send("/shelf/", { bookId: b.id, status }, "PUT");
      else await send("/shelf/" + b.id, null, "DELETE");
      M(status ? "Salvo em " + statuses[status] : "Removido");
      O(false);
      refresh?.();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <View style={{ gap: 8 }}>
      <Pressable style={{ padding: 8 }} onPress={() => O(!open)}>
        {text(
          open
            ? "Cancelar"
            : current
              ? "Alterar status"
              : "＋ Salvar na estante",
          15,
          c.verde,
        )}
      </Pressable>
      {open && (
        <>
          <Pills {...{ c, text, current, select }} />
          {current && (
            <Pressable onPress={() => select(null)}>
              {text("Remover da estante")}
            </Pressable>
          )}
        </>
      )}
      {(busy || msg) && text(busy ? "Salvando…" : msg)}
    </View>
  );
}
export function Library({
  user,
  book,
  text,
  title,
  c,
  btn,
  filter,
  exclude = [],
}) {
  const status =
      Object.keys(statuses).find((k) => statuses[k] === filter) || "",
    [items, I] = useState([]),
    [msg, M] = useState(""),
    [rev, R] = useState(0),
    [limit, L] = useState(8);
  useEffect(() => {
    const ac = new AbortController(),
      opts = { signal: ac.signal };
    I([]);
    M("Buscando sua estante…");
    async function load() {
      const list =
        (await request(
          "/users/" +
            encodeURIComponent(user.username) +
            "/shelf" +
            (status ? "?status=" + status : ""),
          opts,
        )) || [];
      if (ac.signal.aborted) return;
      const rows = await Promise.all(
        list.slice(0, limit).map(async (v) => {
          if (v.book?.title) return v.book;
          try {
            const d = await request(
              "/books/" + encodeURIComponent(v.bookId),
              opts,
            );
            return d.book || d;
          } catch {
            return { id: v.bookId, title: "Dados indisponíveis", authors: [] };
          }
        }),
      );
      if (!ac.signal.aborted) {
        I(rows);
        M(
          !list.length
            ? "Nenhum livro nesta estante."
            : list.length > limit
              ? "more"
              : "",
        );
      }
    }
    load().catch((e) => {
      if (!ac.signal.aborted) M(e.message);
    });
    return () => ac.abort();
  }, [status, rev, limit, user.id]);
  return (
    <>
      {items
        .filter((b) => !exclude.includes(b.id))
        .map((b) => (
          <View key={b.id}>
            {book(b)}
            <Save
              b={b}
              c={c}
              text={text}
              current={status}
              refresh={() => R((x) => x + 1)}
            />
          </View>
        ))}
      {msg === "more"
        ? btn("Ver mais", () => L(limit + 8), true)
        : !!msg && !(exclude.length && msg.startsWith("Nenhum")) && text(msg)}
      <Pressable onPress={() => R((x) => x + 1)}>
        {text("Atualizar estante", 14, c.verde)}
      </Pressable>
    </>
  );
}
