import { Actions, Library as AccountLibrary, Save, Signup } from "./connected";
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  useColorScheme,
  KeyboardAvoidingView,
  Platform,
} from "react-native-web";

import { createRoot } from "react-dom/client";
const SafeAreaProvider = React.Fragment,
  SafeAreaView = View,
  StatusBar = () => null;
const useFonts = () => [true],
  Fraunces_600SemiBold = true;
const BackHandler = { addEventListener: () => ({ remove() {} }) };
const Storage = {
  getItemSync: (k) => localStorage.getItem(k),
  setItemSync: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      document.getElementById("warn").hidden = false;
    }
  },
};
const Alert = {
  alert: (title, body, actions) => {
    if (!actions) window.alert(title);
    else if (confirm(title + " " + body)) actions.at(-1).onPress();
  },
};
import {
  ArrowLeft,
  Settings,
  Sun,
  Moon,
  Contrast,
  BookOpen,
  Sprout,
  Library,
  ChevronRight,
  Check,
  Home,
  Search,
  User,
  Minus,
  Plus,
  BookMarked,
  type LucideIcon,
} from "lucide-react";
import {
  initial,
  samples,
  toggle,
  next,
  profiles,
  progress,
  type State,
  type Screen,
  type Book,
} from "./model";
import { search, server, request, login, logout } from "./api";
import colors from "./tokens.json";

let key = "lume.guest.v1";
function restore(): State {
  try {
    return JSON.parse(Storage.getItemSync(key) || "null") ?? initial;
  } catch {
    return initial;
  }
}
const nav: [Screen, LucideIcon][] = [
  ["Início", Home],
  ["Busca", Search],
  ["Resenha", BookMarked],
  ["Biblioteca", Library],
  ["Perfil", User],
];
const flow: Screen[] = [
  "Aparência",
  "Perfil de leitor",
  "Já lidos",
  "Leitura atual",
  "Metas",
];
const themes = ["auto", "light", "dark"] as const;
const titles: Partial<Record<Screen, string>> = {
  Aparência: "Qual tema você\nprefere usar?",
  "Perfil de leitor": "Que tipo de leitor\nvocê é hoje?",
  "Já lidos": "Quais livros você\njá leu?",
  "Leitura atual": "O que você está\nlendo agora?",
  Metas: "Quais são suas\nmetas de leitura?",
};
const row = { flexDirection: "row", alignItems: "center", gap: 12 } as const;
export default function App() {
  return (
    <SafeAreaProvider>
      <Lume />
    </SafeAreaProvider>
  );
}
function Lume() {
  const [failed, Failed] = useState({});
  const [user, U] = useState(null),
    [email, E] = useState(""),
    [pass, P] = useState(""),
    [error, Err] = useState(""),
    [busy, B] = useState(false);
  const [filter, F] = useState("Global"),
    [posts, Posts] = useState([]),
    [status, Status] = useState(""),
    [cursor, C] = useState(""),
    [shown, Show] = useState([]),
    [tick, T] = useState(0);
  function session(u) {
    Mode("login");
    key = "lume.web.v1." + (u?.id || "guest");
    U(u);
    set(restore());
    P("");
    E("");
    Err("");
    Q("");
    R([]);
    M("");
    N("");
    selectReview("");
    edit({ rating: 0, body: "" });
    Posts([]);
    F("Global");
    Show([]);
    C("");
    controller.current?.abort();
  }
  async function enter() {
    if (busy) return;
    if (!email.trim() || !pass) return Err("Preencha e-mail e senha.");
    B(true);
    Err("");
    try {
      const u = await login(email.trim(), pass);
      session(u);
      stackSet(["Início"]);
    } catch (e) {
      Err(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    function expired() {
      session(null);
      stackSet(["Acesso"]);
      Err("Sua sessão expirou. Entre novamente.");
    }
    window.addEventListener("expired", expired);
    return () => window.removeEventListener("expired", expired);
  }, []);
  const [mode, Mode] = useState("login");
  const [font] = useFonts({ Fraunces_600SemiBold });
  const [s, set] = useState(restore);
  const [reviewId, selectReview] = useState("");
  const [draft, edit] = useState({ rating: 0, body: "" });
  const [stack, stackSet] = useState<Screen[]>(["Acesso"]);
  const page = stack[stack.length - 1];
  const [query, Q] = useState(""),
    [num, N] = useState(""),
    [results, R] = useState<Book[]>([]),
    [msg, M] = useState("");
  const more = useRef("");
  useEffect(() => {
    if (page !== "Início") return;
    const ac = new AbortController(),
      after = more.current;
    more.current = "";
    if (!after) {
      Posts([]);
      Show([]);
    }
    C("");
    Status("Carregando publicações…");
    const url =
      filter === "Seguindo"
        ? "/feed?limit=20" +
          (after ? "&cursor=" + encodeURIComponent(after) : "")
        : filter === "Resenhas"
          ? "/feed/reviews?limit=20"
          : "/feed/global?limit=20";
    request(url, { signal: ac.signal })
      .then((d) => {
        if (ac.signal.aborted) return;
        const items = Array.isArray(d) ? d : d?.items || [];
        Posts((old) => (after ? [...old, ...items] : items));
        C(d?.nextCursor || "");
        Status(
          items.length || after
            ? ""
            : filter === "Seguindo"
              ? "Ainda não há publicações de quem você segue. Veja o feed global."
              : "Nenhuma publicação disponível.",
        );
      })
      .catch((e) => {
        if (!ac.signal.aborted) Status(e.message);
      });
    return () => ac.abort();
  }, [page, filter, tick, user]);
  const controller = useRef<AbortController | null>(null);
  const scheme = useColorScheme();
  const dark = s.theme === "auto" ? scheme === "dark" : s.theme === "dark";
  const c = dark ? colors.escuro : colors.claro;
  const serif = font ? "Fraunces_600SemiBold" : undefined;
  const step = flow.indexOf(page);
  const tab = nav.some(([p]) => page === p);
  const go = (p: Screen) => {
    N("");
    stackSet((a) => [...a, p]);
  };
  const back = () => stackSet((a) => (a.length > 1 ? a.slice(0, -1) : a));
  function save(p: Partial<State>) {
    const updated = { ...s, ...p };
    try {
      Storage.setItemSync(key, JSON.stringify(updated));
      set(updated);
      return true;
    } catch {
      Alert.alert("Não foi possível salvar no aparelho.");
      return false;
    }
  }
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length > 1) {
        back();
        return true;
      }
      return false;
    });
    return () => h.remove();
  }, [stack]);
  useEffect(() => () => controller.current?.abort(), []);
  async function find() {
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    M("Buscando…");
    R([]);
    try {
      const list = await search(query.trim(), ac.signal);
      if (!ac.signal.aborted) {
        R(list);
        M(list.length ? "" : "Nenhum livro encontrado.");
      }
    } catch (e) {
      if (!ac.signal.aborted)
        M(e instanceof Error ? e.message : "Tente novamente.");
    }
  }
  const text = (v: string, size = 15, color = c.suave) => (
    <Text style={{ fontSize: size, lineHeight: size * 1.4, color }}>{v}</Text>
  );
  const title = (v: string, size = 20) => (
    <Text
      style={{
        fontFamily: serif,
        fontSize: size,
        lineHeight: size * 1.16,
        color: c.texto,
      }}
    >
      {v}
    </Text>
  );
  const panel = {
    borderRadius: 20,
    padding: 16,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.linha,
    gap: 10,
  };
  const input = { ...panel, color: c.texto, fontSize: 16 };
  const btn = (v: string, onPress: () => void, outline = false) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        borderRadius: 30,
        borderWidth: 1,
        borderColor: c.verde,
        backgroundColor: outline ? "transparent" : c.verde,
        padding: 15,
        alignItems: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={{
          color: outline ? c.verde : c.sobre,
          fontSize: 16,
          fontWeight: "600",
        }}
      >
        {v}
      </Text>
    </Pressable>
  );
  const icon = (I: LucideIcon, label: string, press: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={press}
      style={{
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <I color={c.verde} size={23} />
    </Pressable>
  );
  function choice(
    I: LucideIcon,
    name: string,
    desc: string,
    press: () => void,
    active = false,
  ) {
    return (
      <Pressable
        key={name}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={press}
        style={[
          panel,
          row,
          {
            minHeight: 102,
            borderColor: active ? c.verde : c.linha,
            backgroundColor: active ? c.verde + "18" : c.card,
          },
        ]}
      >
        <View
          style={{
            backgroundColor: c.verde + "17",
            borderRadius: 28,
            padding: 10,
          }}
        >
          <I color={c.verde} />
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          {title(name, 19)}
          {text(desc, 14)}
        </View>
        {active ? <Check color={c.verde} /> : <ChevronRight color={c.verde} />}
      </Pressable>
    );
  }
  const appearance = themes.map((mode, i) =>
    choice(
      [Contrast, Sun, Moon][i],
      ["Automático", "Claro", "Escuro"][i],
      [
        "Padrão · Segue o aparelho.",
        "Mantém o fundo claro.",
        "Mantém o fundo escuro.",
      ][i],
      () => save({ theme: mode }),
      s.theme === mode,
    ),
  );
  function cover(b: Book, big = false) {
    if (b.coverUrl?.startsWith("https://") && !failed[b.coverUrl])
      return (
        <img
          onError={() => Failed((old) => ({ ...old, [b.coverUrl]: true }))}
          src={b.coverUrl}
          alt=""
          loading="lazy"
          style={{
            width: 52,
            height: 76,
            borderRadius: 5,
            objectFit: "cover",
            background: c.linha,
          }}
        />
      );
    const i = samples.findIndex((x) => x.id === b.id);
    return (
      <View
        style={{
          width: big ? 92 : 48,
          aspectRatio: 0.7,
          backgroundColor:
            ["#2D5A4C", "#27323A", "#3F5E4A", "#3D5A73"][i] || "#395760",
          overflow: "hidden",
          borderRadius: 5,
          padding: 5,
        }}
      >
        <Text
          numberOfLines={2}
          style={{
            color: "#fff",
            fontFamily: serif,
            textAlign: "center",
            fontSize: big ? 13 : 9,
          }}
        >
          {(b.title || "Livro").replace("O Caminho do ", "")}
        </Text>
        <View
          style={{
            position: "absolute",
            bottom: "-25%",
            width: "110%",
            height: "80%",
            backgroundColor:
              [colors.destaque, "#5B7C99", "#D9E3C8", "#C9DCE8"][i] ||
              "#91b2a6",
            transform: [{ rotate: "38deg" }],
          }}
        />
      </View>
    );
  }
  function choose(b: Book) {
    if (s.now?.id === b.id) return;
    const apply = () => {
      if (save({ now: b, position: 0 }) && page === "Busca")
        stackSet(["Início"]);
    };
    if (s.position > 0)
      Alert.alert("Trocar de leitura?", "A posição atual será substituída.", [
        { text: "Cancelar" },
        { text: "Trocar", onPress: apply },
      ]);
    else apply();
  }
  function book(b: Book, select = false) {
    const active = s.now?.id === b.id;
    return (
      <Pressable
        key={b.id}
        disabled={!select}
        onPress={() => choose(b)}
        style={[panel, row, { borderColor: active ? c.verde : c.linha }]}
      >
        {cover(b)}
        <View style={{ flex: 1 }}>
          {title(b.title, 18)}
          {text(
            active
              ? "Em leitura"
              : b.authors
                  ?.filter((a) => a !== "[author not identified]")
                  .join(", ") || "Autor não informado",
            13,
          )}
        </View>
        {active ? (
          <Check color={c.verde} />
        ) : select ? (
          <Plus color={c.verde} />
        ) : null}
      </Pressable>
    );
  }
  function goal(k: "pages" | "year", label: string) {
    const n = s[k];
    return (
      <View style={panel}>
        {title(label, 18)}
        <View style={[row, { justifyContent: "space-between" }]}>
          {icon(Minus, "Diminuir " + label, () =>
            save({ [k]: Math.max(0, n - 1) }),
          )}
          <TextInput
            style={{
              color: c.verde,
              fontSize: 18,
              minWidth: 100,
              textAlign: "center",
            }}
            accessibilityLabel={label}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="Sem meta"
            placeholderTextColor={c.suave}
            value={n ? String(n) : ""}
            onChangeText={(v) => save({ [k]: Number(v.replace(/\D/g, "")) })}
          />
          {icon(Plus, "Aumentar " + label, () =>
            save({ [k]: Math.min(9999, n + 1) }),
          )}
        </View>
      </View>
    );
  }
  const goals = (
    <>
      {goal("pages", "Páginas por dia")}
      {goal("year", "Livros por ano")}
    </>
  );
  function advance(skip = false) {
    if (page === "Aparência") go("Perfil de leitor");
    if (page === "Já lidos") {
      if (skip) save({ read: [] });
      go("Leitura atual");
    }
    if (page === "Leitura atual") {
      if (skip) save({ now: null });
      go("Metas");
    }
    if (
      page === "Metas" &&
      save({ done: true, ...(skip ? { pages: 0, year: 0 } : {}) })
    )
      stackSet(["Início"]);
  }
  function feed() {
    return (
      <>
        <View style={[row, { justifyContent: "space-between" }]}>
          {title("Comunidade", 24)}
          <Pressable onPress={() => T((v) => v + 1)}>
            {text("Atualizar", 14, c.verde)}
          </Pressable>
        </View>
        <View style={[row, { gap: 6 }]}>
          {["Global", "Resenhas", "Seguindo"].map((v) => (
            <Pressable
              key={v}
              style={{
                flex: 1,
                alignItems: "center",
                paddingVertical: 12,
                borderRadius: 20,
                backgroundColor: v === filter ? c.verde : c.card,
              }}
              onPress={() => {
                if (v === "Seguindo" && !user) {
                  stackSet(["Acesso"]);
                  Err("Entre para ver quem você segue.");
                  return;
                }
                if (filter !== v) {
                  Posts([]);
                  C("");
                  F(v);
                }
              }}
            >
              {text(v, 14, v === filter ? c.sobre : c.verde)}
            </Pressable>
          ))}
        </View>
        {!!status && text(status)}
        {posts.map((post, i) => {
          const b = post.book || {},
            hidden =
              (post.containsSpoilers || post.source === "note") &&
              !shown.includes(post.id);
          return (
            <View key={post.id + i} style={panel}>
              <View
                style={[
                  row,
                  { justifyContent: "space-between", flexWrap: "wrap" },
                ]}
              >
                {text("@" + post.user?.username, 15, c.verde)}
                {text(new Date(post.createdAt).toLocaleDateString("pt-BR"), 12)}
              </View>
              <View style={row}>
                {cover(b)}
                <View style={{ flex: 1 }}>
                  {title(b.title || "Livro", 19)}
                  {text(
                    b.authors
                      ?.filter((a) => a !== "[author not identified]")
                      .join(", ") || "",
                    13,
                  )}
                  {!hidden &&
                    !!post.rating &&
                    text(
                      "★ " + String(post.rating).replace(".", ",") + " / 5",
                      15,
                      c.verde,
                    )}
                </View>
              </View>
              {hidden
                ? btn(
                    "Revelar possível spoiler",
                    () => Show((old) => [...old, post.id]),
                    true,
                  )
                : !!post.reviewText && text(post.reviewText, 16, c.texto)}
              {!hidden && (
                <Actions
                  {...{ user, post, c, text, btn, input }}
                  enter={() => stackSet(["Acesso"])}
                />
              )}
            </View>
          );
        })}
        {!!cursor &&
          btn(
            "Carregar mais",
            () => {
              more.current = cursor;
              T((v) => v + 1);
            },
            true,
          )}
      </>
    );
  }
  function content() {
    switch (page) {
      case "Acesso":
        if (mode !== "login")
          return (
            <Signup
              {...{ c, mode, Mode, email, E, title, text, btn, input, Err }}
            />
          );
        return (
          <View style={{ flex: 1, justifyContent: "center", gap: 22 }}>
            {title("Entre para continuar lendo", 28)}
            {text(
              "Use sua conta do Biblio-Talk ou explore o catálogo como visitante.",
            )}
            <TextInput
              style={input}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              value={email}
              onChangeText={E}
              placeholder="E-mail"
              placeholderTextColor={c.suave}
            />
            <TextInput
              style={input}
              secureTextEntry
              autoComplete="current-password"
              value={pass}
              onChangeText={P}
              onSubmitEditing={enter}
              placeholder="Senha"
              placeholderTextColor={c.suave}
            />
            {!!error && text(error, 14, dark ? "#ffbba9" : "#9a301b")}
            {btn(busy ? "Entrando…" : "Entrar", enter)}
            {!busy &&
              btn(
                "Criar conta",
                () => {
                  P("");
                  Err("");
                  Mode("signup");
                },
                true,
              )}
            {!busy && (
              <Pressable
                onPress={() => {
                  P("");
                  Err("");
                  Mode("verify");
                }}
              >
                {text("Confirmar e-mail ou reenviar link", 14, c.verde)}
              </Pressable>
            )}
            {!busy &&
              btn(
                "Explorar sem conta",
                () => {
                  session(null);
                  stackSet(["Início"]);
                },
                true,
              )}
            {!busy && (
              <Pressable onPress={() => go("Aparência")}>
                {text("Personalizar experiência", 15, c.verde)}
              </Pressable>
            )}
          </View>
        );
      case "Aparência":
        return (
          <>
            {text("Escolha uma opção para ver como fica.", 16)}
            {appearance}
            {text("Você pode mudar o tema em Configurações.", 14)}
          </>
        );
      case "Perfil de leitor":
        return (
          <>
            {text(
              "Escolha o perfil que mais combina com o seu momento. Você pode mudar depois.",
              16,
            )}
            {profiles.map((p, i) =>
              choice(
                [Sprout, BookOpen, Library][i],
                p,
                [
                  "Quero começar ou voltar a criar esse hábito.",
                  "Leio alguns livros por ano, no meu ritmo.",
                  "A leitura já faz parte da minha rotina.",
                ][i],
                () => {
                  save({ profile: p });
                  go(next(p));
                },
                p === s.profile,
              ),
            )}
          </>
        );
      case "Já lidos":
        return (
          <>
            {text(
              "Marque quantos quiser para começar seu diário. Você pode avaliar depois.",
            )}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                rowGap: 12,
              }}
            >
              {samples.map((b) => {
                const yes = s.read.some((x) => x.id === b.id);
                return (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: yes }}
                    key={b.id}
                    onPress={() => save({ read: toggle(s.read, b) })}
                    style={[
                      panel,
                      {
                        width: "48%",
                        padding: 12,
                        alignItems: "center",
                        borderColor: yes ? c.verde : c.linha,
                      },
                    ]}
                  >
                    {cover(b, true)}
                    {text(
                      (b.title || "Livro").replace("O Caminho do ", ""),
                      14,
                      c.texto,
                    )}
                    <View
                      style={{
                        position: "absolute",
                        right: 7,
                        top: 7,
                        borderRadius: 15,
                        borderWidth: 1,
                        borderColor: c.verde,
                        backgroundColor: yes ? c.verde : c.card,
                        width: 23,
                        height: 23,
                      }}
                    >
                      {yes && <Check size={20} color={c.sobre} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </>
        );
      case "Leitura atual":
        return (
          <>
            {text(
              "Selecione um livro para acompanhar seu progresso na tela inicial.",
            )}
            {samples.map((b) => book(b, true))}
          </>
        );
      case "Metas":
        return (
          <>
            {text("Escolha uma meta, as duas ou nenhuma.")}
            {goals}
            {text("Você pode ajustar suas metas nas configurações.")}
          </>
        );
      case "Configurações":
        return (
          <>
            {title("Aparência")}
            {appearance}
            {title("Metas")}
            {goals}
            {title("Perfil de leitor")}
            {profiles.map((p) =>
              btn(p, () => save({ profile: p }), p !== s.profile),
            )}
            {btn("Concluir", back)}
          </>
        );
      case "Busca":
        return (
          <>
            {text(
              server
                ? "Toque no livro para iniciar uma leitura local. Entre e use Salvar na estante para sincronizar o status."
                : "Catálogo de demonstração · Toque para começar a ler.",
            )}
            <TextInput
              style={input}
              value={query}
              onChangeText={Q}
              placeholder="Buscar por título"
              placeholderTextColor={c.suave}
              returnKeyType="search"
              onSubmitEditing={find}
            />
            {btn("Buscar", find)}
            {msg ? text(msg) : null}
            {results.map((b) => (
              <View key={b.id} style={{ gap: 6 }}>
                {book(b, true)}
                {user && <Save {...{ b, c, text }} />}
              </View>
            ))}
          </>
        );
      case "Perfil":
        return (
          <>
            {title(user ? "@" + user.username : "Visitante")}
            {text("Metas, progresso e resenhas ficam neste navegador.")}
            {user
              ? btn(
                  "Sair da conta",
                  () => {
                    logout();
                    session(null);
                    stackSet(["Acesso"]);
                  },
                  true,
                )
              : btn("Entrar", () => {
                  Err("");
                  stackSet(["Acesso"]);
                })}
            {title(s.profile || "Leitor")}
            {text(s.read.length + " livros lidos")}
            {text(s.pages ? s.pages + " páginas por dia" : "Sem meta diária")}
            {text(s.year ? s.year + " livros por ano" : "Sem meta anual")}
            {btn("Configurações", () => go("Configurações"))}
          </>
        );
      case "Resenha": {
        const current = s.read.find((b) => b.id === reviewId);
        if (!current)
          return (
            <>
              {text("Escolha um livro lido para avaliar neste aparelho.")}
              {s.read.map((b) => (
                <Pressable
                  accessibilityRole="button"
                  key={b.id}
                  style={panel}
                  onPress={() => {
                    selectReview(b.id);
                    edit(s.reviews[b.id] ?? { rating: 0, body: "" });
                  }}
                >
                  {title(b.title)}
                  {text(
                    s.reviews[b.id]
                      ? "Editar · " + s.reviews[b.id].rating + " ★"
                      : "Escrever resenha",
                  )}
                </Pressable>
              ))}
              {!s.read.length && btn("Escolher leitura", () => go("Busca"))}
            </>
          );
        return (
          <>
            {book(current)}
            {title(
              draft.rating
                ? String(draft.rating).replace(".", ",") + " de 5"
                : "Sua avaliação",
            )}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {Array.from({ length: 10 }, (_, i) => (i + 1) / 2).map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: draft.rating === n }}
                  onPress={() => edit({ ...draft, rating: n })}
                  style={{
                    width: "18%",
                    borderRadius: 12,
                    backgroundColor:
                      n === draft.rating ? colors.destaque : c.card,
                    minHeight: 50,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  {text(
                    String(n).replace(".", ","),
                    16,
                    n === draft.rating ? "#17211C" : c.texto,
                  )}
                </Pressable>
              ))}
            </View>
            <TextInput
              multiline
              value={draft.body}
              onChangeText={(body) => edit({ ...draft, body })}
              placeholder="O que você achou?"
              placeholderTextColor={c.suave}
              style={[input, { minHeight: 124, textAlignVertical: "top" }]}
            />
            {text("A nota e a resenha ficam só neste aparelho.")}
            {btn("Salvar no aparelho", () => {
              if (!draft.rating) return Alert.alert("Escolha uma nota.");
              if (save({ reviews: { ...s.reviews, [current.id]: draft } })) {
                selectReview("");
                Alert.alert("Resenha salva");
              }
            })}
            {btn("Trocar livro", () => selectReview(""), true)}
          </>
        );
      }
      case "Biblioteca":
        if (user)
          return (
            <>
              <AccountLibrary {...{ user, book, text, title, c, btn }} />
              {btn("Buscar livros", () => go("Busca"))}
              {title("Neste aparelho")}
              {s.now && book(s.now)}
              {s.read.map((b) => book(b))}
            </>
          );
        return (
          <>
            {s.now && book(s.now)}
            {title("Já lidos · " + s.read.length)}
            {s.read.map((b) => book(b))}
            {!s.read.length && text("Seus livros concluídos aparecerão aqui.")}
            {btn("Buscar livros", () => go("Busca"))}
          </>
        );
      case "Início":
        return (
          <>
            {s.now ? (
              <>
                {book(s.now)}
                {text("Página " + s.position)}
                {btn("Registrar leitura", () => go("Registro"))}
              </>
            ) : null}
            {feed()}
          </>
        );
      default:
        return (
          <>
            {title("Leitura atual")}
            {s.now ? (
              <>
                {book(s.now)}
                <View style={panel}>
                  {text(
                    "Página " +
                      s.position +
                      (s.now.pageCount
                        ? " de " +
                          s.now.pageCount +
                          " · " +
                          Math.floor((100 * s.position) / s.now.pageCount) +
                          "%"
                        : ""),
                    16,
                    c.texto,
                  )}
                  {!!s.now.pageCount && (
                    <View
                      style={{
                        backgroundColor: c.linha,
                        height: 6,
                        borderRadius: 4,
                      }}
                    >
                      <View
                        style={{
                          width: `${(100 * s.position) / s.now.pageCount}%`,
                          height: 6,
                          backgroundColor: c.verde,
                          borderRadius: 4,
                        }}
                      />
                    </View>
                  )}
                </View>
                {page === "Registro" ? (
                  <>
                    <TextInput
                      value={num}
                      onChangeText={N}
                      style={input}
                      keyboardType="number-pad"
                      placeholder="Até que página você leu?"
                      placeholderTextColor={c.suave}
                    />
                    {btn("Salvar progresso", () => {
                      try {
                        if (save(progress(s, Number(num))))
                          stackSet(["Início"]);
                      } catch {
                        Alert.alert(
                          "Insira uma página posterior à atual, dentro do total do livro.",
                        );
                      }
                    })}
                  </>
                ) : (
                  btn("Registrar leitura", () => go("Registro"))
                )}
              </>
            ) : (
              <>
                {text("Escolha seu próximo livro para acompanhar a leitura.")}
                {btn("Escolher livro", () => go("Busca"))}
              </>
            )}
            {s.pages > 0 && text("Meta diária · " + s.pages + " páginas")}
            {text("Prévia local · Sem sincronização", 13)}
          </>
        );
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.fundo }}>
      <StatusBar style={dark ? "light" : "dark"} />
      <KeyboardAvoidingView
        style={{ flex: 1, width: "100%", maxWidth: 560, alignSelf: "center" }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View
          style={[
            row,
            {
              justifyContent: "space-between",
              paddingHorizontal: 12,
              minHeight: 68,
            },
          ]}
        >
          {stack.length > 1 ? (
            icon(ArrowLeft, "Voltar", back)
          ) : (
            <View style={{ width: 44 }} />
          )}
          <Text style={{ fontFamily: serif, color: c.verde, fontSize: 28 }}>
            Lume
          </Text>
          {step >= 2 ? (
            <Pressable
              style={{ minHeight: 44, justifyContent: "center" }}
              onPress={() => advance(true)}
            >
              {text("Pular", 15, c.verde)}
            </Pressable>
          ) : tab && page !== "Resenha" ? (
            icon(Settings, "Configurações", () => go("Configurações"))
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>
        <ScrollView
          key={page}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingBottom: 24,
            gap: 16,
          }}
        >
          {step >= 0 ? (
            <>
              <View
                style={{ flexDirection: "row", gap: 6, marginVertical: 14 }}
              >
                {flow.map((p, i) => (
                  <View
                    key={p}
                    style={{
                      height: 5,
                      flex: 1,
                      borderRadius: 5,
                      backgroundColor: i <= step ? c.verde : c.linha,
                    }}
                  />
                ))}
              </View>
              {text(
                [
                  "APARÊNCIA",
                  "SEU PERFIL",
                  "SUA ESTANTE",
                  "LEITURA ATUAL",
                  "SUAS METAS",
                ][step],
                12,
                c.verde,
              )}
              {title(titles[page]!, 31)}
            </>
          ) : page !== "Acesso" ? (
            title(page, 31)
          ) : null}
          {content()}
          {step >= 0 && step !== 1 && (
            <View style={{ marginTop: "auto", paddingTop: 18 }}>
              {btn(step === 4 ? "Começar a usar o Lume" : "Continuar", () =>
                advance(),
              )}
            </View>
          )}
        </ScrollView>
        {tab && (
          <View
            style={[
              panel,
              row,
              {
                margin: 12,
                paddingHorizontal: 2,
                paddingVertical: 10,
                gap: 0,
                borderRadius: 36,
              },
            ]}
          >
            {nav.map(([p, I]) => (
              <Pressable
                key={p}
                accessibilityRole="tab"
                accessibilityState={{ selected: p === page }}
                onPress={() => {
                  N("");
                  stackSet(p === "Início" ? [p] : ["Início", p]);
                }}
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  minHeight: 48,
                }}
              >
                <I
                  size={23}
                  color={p === page ? c.verde : c.suave}
                  strokeWidth={p === page ? 3 : 1.7}
                />
                {text(p, 10, p === page ? c.verde : c.suave)}
              </Pressable>
            ))}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

createRoot(document.getElementById("app")).render(<App />);
