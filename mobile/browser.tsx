import { discover } from "./client";
import { Follow } from "./social";
import { useJournal, Rating } from "./journal";
import { Actions, Signup } from "./connected";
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
  getItemSync: (k) => window.deviceStore.getItem(k),
  setItemSync: (k, v) => {
    try {
      window.deviceStore.setItem(k, v);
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
  Eye,
  EyeOff,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  initial,
  samples,
  toggle,
  next,
  profiles,
  progress,
  cleanAuthors,
  formatLanguageBadge,
  hasValidCoverUrl,
  sanitizeDisplayText,
  type State,
  type Screen,
  type Book,
} from "./model";
import {
  search,
  server,
  request,
  login,
  logout,
  restoreSession,
} from "./client";
import colors from "./tokens.json";

let key = "lume.web.v1.guest";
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
  ["Resenha", Plus],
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
    [showPass, setShowPass] = useState(false),
    [error, Err] = useState(""),
    [busy, B] = useState(false);
  const enteringRef = useRef(false);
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
    setShowPass(false);
    E("");
    Err("");
    Q("");
    reviewQuery("");
    R([]);
    M("");
    N("");
    selectReview(null);
    edit({ rating: 0, body: "" });
    Posts([]);
    F("Global");
    Show([]);
    C("");
    controller.current?.abort();
  }
  async function enter() {
    if (enteringRef.current || busy) return;
    if (!email.trim() || !pass) return Err("Preencha e-mail e senha.");
    enteringRef.current = true;
    B(true);
    Err("");
    try {
      const u = await login(email.trim(), pass);
      session(u);
      stackSet(["Início"]);
    } catch (e) {
      Err(e.message);
    } finally {
      enteringRef.current = false;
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
  const [authTokenParam, setAuthTokenParam] = useState("");
  useEffect(() => {
    let alive = true;
    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const verifyToken = params?.get("verifyToken")?.trim();
    const resetToken = params?.get("resetToken")?.trim();
    if (verifyToken || resetToken) {
      try {
        window.history.replaceState({}, "", window.location.pathname || "/");
      } catch {}
    }
    if (verifyToken) {
      B(true);
      Err("Confirmando seu e-mail…");
      request("/auth/email/verify", {
        method: "POST",
        body: JSON.stringify({ token: verifyToken }),
      })
        .then(() => {
          if (!alive) return;
          Mode("login");
          Err("E-mail confirmado com sucesso! Agora entre com sua senha.");
        })
        .catch((e) => {
          if (!alive) return;
          Mode("verify");
          Err(
            e?.message ||
              "Link de confirmação inválido ou expirado. Solicite um novo link abaixo.",
          );
        })
        .finally(() => {
          if (alive) B(false);
        });
      return () => {
        alive = false;
      };
    }
    if (resetToken) {
      setAuthTokenParam(resetToken);
      Mode("reset");
      return () => {
        alive = false;
      };
    }
    restoreSession().then((u) => {
      if (!alive || !u) return;
      session(u);
      stackSet(["Início"]);
    });
    return () => {
      alive = false;
    };
  }, []);
  const [font] = useFonts({ Fraunces_600SemiBold });
  const [s, set] = useState(restore);
  const [current, selectReview] = useState<Book | null>(null);
  const [sending, sendState] = useState(false);
  const publishing = useRef(false);
  const [draft, edit] = useState({ rating: 0, body: "" });
  const [stack, stackSet] = useState<Screen[]>(["Acesso"]);
  const page = stack[stack.length - 1];
  const [normalQuery, Q] = useState(""),
    [reviewSearch, reviewQuery] = useState("");
  const picking = page === "Resenha";
  const query = picking ? reviewSearch : normalQuery;
  const [num, N] = useState(""),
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
  const activeTab = page === "Nova resenha" ? "Resenha" : page;
  const tab = nav.some(([p]) => activeTab === p);
  function startReview(b: Book) {
    if (current?.id !== b.id) {
      selectReview(b);
      edit(s.reviews[b.id] ?? { rating: 0, body: "", containsSpoilers: false });
    }
    go("Nova resenha");
  }
  const go = (p: Screen) => {
    N("");
    stackSet((a) => [...a, p]);
  };
  const authStep = page === "Acesso" && mode !== "login";
  const canBack = authStep || stack.length > 1;
  const back = () => {
    if (publishing.current) return;
    if (page === "Acesso") {
      Err("");
      P("");
      if (authStep) return Mode("login");
    }
    stackSet((a) => (a.length > 1 ? a.slice(0, -1) : a));
  };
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
      if (canBack) {
        back();
        return true;
      }
      return false;
    });
    return () => h.remove();
  }, [stack, mode]);
  useEffect(() => () => controller.current?.abort(), []);
  const timer = useRef(null);
  useEffect(() => {
    if (page !== "Busca" && !picking) return;
    R([]);
    M("");
    if (query.trim().length !== 1)
      timer.current = setTimeout(() => find(true), query.trim() ? 420 : 0);
    return () => {
      clearTimeout(timer.current);
      controller.current?.abort();
    };
  }, [page, query]);
  async function find(auto = false) {
    clearTimeout(timer.current);
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    M("Buscando…");
    R([]);
    try {
      const list = await discover(query.trim(), ac.signal, (rows) => {
        R(auto ? rows.slice(0, 6) : rows);
        M(auto ? "Sugestões" : "");
      });
      if (!ac.signal.aborted) {
        R(auto && query.trim() ? list.slice(0, 6) : list);
        M(
          list.length
            ? auto && query.trim()
              ? "Sugestões"
              : ""
            : "Nenhum livro encontrado.",
        );
      }
    } catch (e) {
      if (!ac.signal.aborted)
        M(e instanceof Error ? e.message : "Tente novamente.");
    }
  }
  const text = (v: string, size = 15, color = c.suave) => (
    <Text style={{ fontSize: size, lineHeight: size * 1.4, color }}>{v}</Text>
  );
  const title = (v: string, size = 20, heading = false) => (
    <Text
      accessibilityRole={heading ? "header" : undefined}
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
  const btn = (
    v: string,
    onPress: () => void,
    outline = false,
    disabled = false,
  ) => (
    <Pressable
      key={v}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => ({
        borderRadius: 30,
        borderWidth: 1,
        borderColor: c.verde,
        backgroundColor: outline ? "transparent" : c.verde,
        padding: 15,
        alignItems: "center",
        opacity: disabled ? 0.55 : pressed ? 0.7 : 1,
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
    const langBadge = formatLanguageBadge(b.language);
    if (hasValidCoverUrl(b.coverUrl) && !failed[b.coverUrl!])
      return (
        <div
          style={{
            position: "relative",
            width: big ? 96 : 52,
            height: big ? 144 : 76,
            borderRadius: 5,
            overflow: "hidden",
            background: c.linha,
            flexShrink: 0,
          }}
        >
          <img
            onError={() => Failed((old) => ({ ...old, [b.coverUrl!]: true }))}
            src={b.coverUrl!}
            alt=""
            loading="lazy"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
          {langBadge && (
            <span
              className="langBadge"
              title={"Edição em " + langBadge}
              style={{ position: "absolute", top: 4, right: 4 }}
            >
              {langBadge}
            </span>
          )}
        </div>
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
        {langBadge && (
          <span
            className="langBadge"
            title={"Edição em " + langBadge}
            style={{ position: "absolute", top: 4, right: 4 }}
          >
            {langBadge}
          </span>
        )}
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
    const authorsLabel =
      cleanAuthors(b.authors).join(", ") || "Autor não informado";
    const langBadge = formatLanguageBadge(b.language);
    const edCount = Math.max(b.editionsCount || 0, b.editions?.length || 0);
    const metaParts: string[] = [];
    if (langBadge) metaParts.push("Idioma " + langBadge);
    if (edCount > 1) metaParts.push(edCount + " edições");
    return (
      <Pressable
        key={b.id}
        accessibilityRole="button"
        onPress={() =>
          picking
            ? startReview(b)
            : page === "Leitura atual"
              ? choose(b)
              : j.open(b)
        }
        style={[panel, row, { borderColor: active ? c.verde : c.linha }]}
      >
        {cover(b)}
        <View style={{ flex: 1, gap: 2 }}>
          {title(sanitizeDisplayText(b.title), 18)}
          {text(active ? "Em leitura" : authorsLabel, 13)}
          {metaParts.length > 0 && text(metaParts.join(" · "), 11, c.verde)}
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
          {title("Feed literário", 23)}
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
                  go("Acesso");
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
                <span style={{ color: c.verde, "--green": c.verde }}>
                  <Follow name={post.user?.username} user={user} />
                </span>
                {text(new Date(post.createdAt).toLocaleDateString("pt-BR"), 12)}
              </View>
              <Pressable
                style={row}
                onPress={() => post.bookId && j.open({ ...b, id: post.bookId })}
              >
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
              </Pressable>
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
                  enter={() => go("Acesso")}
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
  const j = useJournal({
    s,
    save,
    c,
    go,
    user,
    page,
    stackSet,
    startReview,
  });
  const screen = () => j.screens({ book, cover, text, title, btn });
  function content() {
    switch (page) {
      case "Acesso":
        if (mode !== "login")
          return (
            <Signup
              {...{ c, mode, Mode, email, E, title, text, btn, input, Err }}
              initialToken={authTokenParam}
              initialNotice={error}
            />
          );
        return (
          <View style={{ flex: 1, justifyContent: "center", gap: 18 }}>
            {title("Entre para continuar lendo", 28, true)}
            {text(
              "Use sua conta do Lume ou explore o catálogo como visitante.",
            )}
            <TextInput
              style={input}
              accessibilityLabel="E-mail"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              value={email}
              onChangeText={E}
              placeholder="E-mail"
              placeholderTextColor={c.suave}
            />
            <View style={{ position: "relative", justifyContent: "center" }}>
              <TextInput
                style={[input, { paddingRight: 52 }]}
                accessibilityLabel="Senha"
                secureTextEntry={!showPass}
                autoComplete="current-password"
                value={pass}
                onChangeText={P}
                onSubmitEditing={enter}
                placeholder="Senha"
                placeholderTextColor={c.suave}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showPass ? "Ocultar senha" : "Mostrar senha"
                }
                onPress={() => setShowPass((v) => !v)}
                style={{
                  position: "absolute",
                  right: 6,
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {showPass ? (
                  <EyeOff size={20} color={c.suave} />
                ) : (
                  <Eye size={20} color={c.suave} />
                )}
              </Pressable>
            </View>
            {!!error && (
              <View style={{ gap: 10 }}>
                {text(
                  error,
                  14,
                  /confirmado|redefinida|sucesso/i.test(error)
                    ? c.verde
                    : dark
                      ? "#ffbba9"
                      : "#9a301b",
                )}
                {/não confirmado|verific/i.test(error) &&
                  btn(
                    "Enviar código de confirmação agora",
                    async () => {
                      P("");
                      setAuthTokenParam("");
                      if (email.trim()) {
                        try {
                          await request("/auth/email/verify-request", {
                            method: "POST",
                            body: JSON.stringify({ email: email.trim() }),
                          });
                          Err(
                            "Novo código e link de confirmação enviados para " +
                              email.trim() +
                              ". Abra o link ou clique em Colar código abaixo.",
                          );
                        } catch {
                          Err("");
                        }
                      } else {
                        Err("");
                      }
                      Mode("verify");
                    },
                    false,
                  )}
                {/incorret|inválid/i.test(error) &&
                  btn(
                    "Recuperar conta (redefinir senha)",
                    () => {
                      P("");
                      Err("");
                      setAuthTokenParam("");
                      Mode("reset");
                    },
                    true,
                  )}
              </View>
            )}
            {btn(busy ? "Entrando…" : "Entrar", enter, false, busy)}
            {!busy &&
              btn(
                "Criar conta",
                () => {
                  P("");
                  Err("");
                  setAuthTokenParam("");
                  Mode("signup");
                },
                true,
              )}
            {!busy &&
              btn(
                "Recuperar conta",
                () => {
                  P("");
                  Err("");
                  setAuthTokenParam("");
                  Mode("reset");
                },
                true,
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
      case "Livro":
      case "Sessão de leitura":
      case "Editar perfil":
        return screen();
      case "Configurações":
        return (
          <>
            {title("Hábitos")}
            {btn(
              s.hideHabit ? "Mostrar sequência" : "Ocultar sequência",
              () => save({ hideHabit: !s.hideHabit }),
              true,
            )}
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
      case "Resenha":
      case "Busca":
        return (
          <>
            {text(
              picking
                ? "Busque o livro que você quer avaliar."
                : server
                  ? "Abra um livro para ver sinopse, notas e resenhas."
                  : "Catálogo de demonstração · Toque para começar a ler.",
            )}
            <View style={{ position: "relative", justifyContent: "center" }}>
              <TextInput
                style={[input, query ? { paddingRight: 50 } : null]}
                accessibilityLabel="Buscar por título ou autor"
                value={query}
                onChangeText={picking ? reviewQuery : Q}
                autoFocus={picking}
                placeholder="Buscar por título ou autor"
                placeholderTextColor={c.suave}
                returnKeyType="search"
                onSubmitEditing={() => find()}
              />
              {!!query && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Limpar busca"
                  onPress={() => (picking ? reviewQuery("") : Q(""))}
                  style={{
                    position: "absolute",
                    right: 6,
                    width: 44,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={18} color={c.suave} />
                </Pressable>
              )}
            </View>
            {btn("Buscar", () => find())}
            {msg ? text(msg) : null}
            {results.map((b) => (
              <View key={b.id} style={{ gap: 6 }}>
                {book(b, true)}
                {b.id.startsWith("demo-") &&
                  text("Catálogo externo · disponível no diário local", 12)}
              </View>
            ))}
          </>
        );
      case "Perfil":
        return (
          <>
            {screen()}{" "}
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
                  go("Acesso");
                })}
          </>
        );
      case "Nova resenha": {
        if (!current) return null;
        const eligible = j.eligible.some((b) => b.id === current.id);
        const canPublish = user && !current.id.startsWith("demo-");
        const saveReview = async (publicly) => {
          if (publishing.current || !eligible) return;
          if (!draft.rating) return Alert.alert("Escolha uma nota.");
          if (publicly && !draft.body.trim())
            return Alert.alert("Escreva sua resenha antes de publicar.");
          const accountKey = key;
          const result = { ...draft };
          if (publicly) {
            publishing.current = true;
            sendState(true);
            try {
              const saved = await request(
                draft.logId
                  ? "/logs/" + encodeURIComponent(draft.logId)
                  : "/logs/",
                {
                  method: draft.logId ? "PUT" : "POST",
                  body: JSON.stringify({
                    bookId: current.id,
                    rating: draft.rating,
                    reviewText: draft.body.trim(),
                    containsSpoilers: !!draft.containsSpoilers,
                    isReread: j.status(current) === "Relendo",
                    liked: false,
                  }),
                },
              );
              result.logId = draft.logId || saved?.id || saved?.log?.id;
            } catch (e) {
              if (key === accountKey) Alert.alert(e.message);
              return;
            } finally {
              publishing.current = false;
              sendState(false);
            }
            if (key !== accountKey) return;
          }
          if (
            save({
              events: j.log(current, "Resenha · " + draft.rating + " ★", {
                body: draft.body,
                containsSpoilers: !!draft.containsSpoilers,
              }),
              reviews: { ...s.reviews, [current.id]: result },
            })
          ) {
            selectReview(null);
            back();
            Alert.alert(
              publicly ? "Resenha publicada" : "Resenha salva no diário",
            );
          }
        };
        return (
          <>
            {text("Sobre " + current.title, 17, c.texto)}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Rating
                  rating={draft.rating}
                  onChange={(rating) => edit({ ...draft, rating })}
                />
              </div>
              <span style={{ color: c.suave, fontSize: 14 }}>
                {draft.rating ? String(draft.rating).replace(".", ",") : "–"} /
                5
              </span>
            </div>
            <TextInput
              multiline
              editable={!sending}
              value={draft.body}
              onChangeText={(body) => edit({ ...draft, body })}
              placeholder="O que você achou?"
              placeholderTextColor={c.suave}
              style={[input, { minHeight: 168, textAlignVertical: "top" }]}
            />
            <label
              style={{
                color: c.texto,
                display: "flex",
                gap: 10,
                alignItems: "center",
                minHeight: 40,
              }}
            >
              <input
                type="checkbox"
                checked={!!draft.containsSpoilers}
                onChange={(e) =>
                  edit({ ...draft, containsSpoilers: e.target.checked })
                }
              />
              Contém spoiler
            </label>
            {sending || j.loading || j.pending ? (
              text(sending ? "Publicando…" : "Atualizando estante…")
            ) : eligible ? (
              <>
                {canPublish && (
                  <>
                    {text(
                      "Ao publicar, sua resenha e sua nota serão públicas.",
                      13,
                    )}
                    {btn(
                      draft.logId
                        ? "Atualizar resenha pública"
                        : "Publicar resenha",
                      () => saveReview(true),
                    )}
                  </>
                )}
                {!canPublish && text("Esta resenha fica no diário local.", 13)}
                {btn("Salvar no diário", () => saveReview(false), !!canPublish)}
              </>
            ) : (
              <>
                {!!j.warning && text(j.warning)}
                {!j.status(current) || j.status(current) === "Quero ler" ? (
                  <>
                    {text(
                      "Já terminou o livro? Marque como lido para avaliar.",
                      13,
                    )}
                    {btn("Já li · Marcar como lido", () => j.markRead(current))}
                  </>
                ) : (
                  text(
                    "Para avaliar, conclua ou abandone a leitura na estante.",
                    13,
                  )
                )}
                {btn(
                  "Abrir estante",
                  () => {
                    j.showShelf();
                    go("Biblioteca");
                  },
                  true,
                )}
              </>
            )}
            {!sending &&
              btn(
                "Trocar livro",
                () =>
                  stackSet((a) =>
                    a[a.length - 2] === "Resenha"
                      ? a.slice(0, -1)
                      : [...a.slice(0, -1), "Resenha"],
                  ),
                true,
              )}
          </>
        );
      }
      case "Biblioteca":
        return screen();
      case "Início":
        return (
          <>
            {screen()}
            {feed()}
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
          <View style={{ width: 88 }}>
            {canBack && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Voltar"
                onPress={back}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  minHeight: 44,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: c.linha,
                  backgroundColor: c.card,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <ArrowLeft size={18} color={c.verde} />
                <Text
                  style={{ fontSize: 14, fontWeight: "600", color: c.verde }}
                >
                  Voltar
                </Text>
              </Pressable>
            )}
          </View>
          <Text style={{ fontFamily: serif, color: c.verde, fontSize: 28 }}>
            Lume
          </Text>
          <View style={{ width: 88, alignItems: "flex-end" }}>
            {step >= 2 ? (
              <Pressable
                style={{ minHeight: 44, justifyContent: "center" }}
                onPress={() => advance(true)}
              >
                {text("Pular", 15, c.verde)}
              </Pressable>
            ) : (tab || page === "Livro") &&
              page !== "Resenha" &&
              page !== "Nova resenha" ? (
              icon(Settings, "Configurações", () => go("Configurações"))
            ) : (
              <View style={{ width: 44 }} />
            )}
          </View>
        </View>
        <ScrollView
          key={page + (page === "Acesso" ? mode : "")}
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
              {title(titles[page]!, 31, true)}
            </>
          ) : page !== "Acesso" ? (
            page === "Livro" ? null : (
              title(picking ? "Buscar livro" : page, 31, true)
            )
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
        {(tab || page === "Livro") && (
          <View
            accessibilityRole="tablist"
            accessibilityLabel="Navegação principal"
            style={[
              panel,
              row,
              {
                margin: 12,
                paddingHorizontal: 6,
                paddingVertical: 6,
                gap: 0,
                borderRadius: 30,
              },
            ]}
          >
            {nav.map(([p, I]) => (
              <Pressable
                key={p}
                accessibilityRole="tab"
                accessibilityState={{ selected: p === activeTab }}
                onPress={() => {
                  if (publishing.current) return;
                  N("");
                  if (p === "Biblioteca") j.resetShelf();
                  if (page === p) return;
                  if (p === "Resenha") {
                    reviewQuery("");
                    R([]);
                    M("");
                    stackSet((a) => [
                      ...a.filter(
                        (v) => v !== "Nova resenha" && v !== "Resenha",
                      ),
                      "Resenha",
                    ]);
                    return;
                  }
                  stackSet((history) => {
                    const index = history.lastIndexOf(p);
                    return index < 0
                      ? [...history, p]
                      : history.slice(0, index + 1);
                  });
                }}
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  minHeight: 54,
                  borderRadius: 24,
                  backgroundColor: p === activeTab ? c.verde : "transparent",
                }}
              >
                <I
                  size={23}
                  color={p === activeTab ? c.sobre : c.suave}
                  strokeWidth={p === activeTab ? 2.3 : 1.7}
                />
                {text(p, 11, p === activeTab ? c.sobre : c.suave)}
              </Pressable>
            ))}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

createRoot(document.getElementById("app")).render(<App />);
