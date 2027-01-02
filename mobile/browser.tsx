import { ReaderSearch, ReaderPage } from "./readers";
import { SettingsPage, Reminder } from "./preferences";
import { discover } from "./client";
import { Follow } from "./social";
import { useJournal, Rating } from "./journal";
import { Actions, Signup } from "./connected";
import { BugReportModal, ToastBanner } from "./bugReport";
import { AdminPanel } from "./admin";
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
      throw Error("Armazenamento indisponível");
    }
  },
};
const Alert = {
  alert: (title, body, actions) => {
    const confirmAction = actions?.at(-1)?.onPress;
    if (typeof window !== "undefined" && (window as any).lumeNative?.alert) {
      (window as any).lumeNative.alert(
        title,
        body,
        actions ? confirmAction : undefined,
      );
      return;
    }
    if (!actions) window.alert(title);
    else if (confirm(title + " " + body)) confirmAction?.();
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
  Bug,
  Shield,
  Heart,
  Bookmark,
  Link2,
  Pencil,
  LogIn,
  Globe,
  Lock,
  type LucideIcon,
} from "lucide-react";
import {
  initial,
  samples,
  toggle,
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

const guestKey = "lume.web.v1.guest";
let key = guestKey;
function loadAccount(local, remote) {
  if (remote?.offlineSetup)
    return {
      ...local,
      done: local.done === true && profiles.includes(local.profile),
    };
  if (!remote?.done || !profiles.includes(remote.profile))
    return { ...local, done: false };
  return { ...local, ...remote };
}
async function uploadSetup(state) {
  const { theme, profile, pages, year, genres = [], now, read } = state;
  const res = await request("/users/me/personalization", {
    method: "PUT",
    body: JSON.stringify({
      theme,
      profile,
      pages,
      year,
      genres,
      now,
      read,
      done: true,
    }),
  });
  if (pages > 0) {
    try {
      await request("/users/me/goals", {
        method: "PUT",
        body: JSON.stringify({
          year: new Date().getFullYear(),
          type: "daily",
          targetPages: pages,
        }),
      });
    } catch {}
  }
  return res;
}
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
const allSteps: Screen[] = [
  "Aparência",
  "Perfil de leitor",
  "Gêneros favoritos",
  "Já lidos",
  "Leitura atual",
  "Foto",
  "Encontrar amigos",
  "Metas",
];
const themes = ["auto", "light", "dark"] as const;
const titles: Partial<Record<Screen, string>> = {
  Aparência: "Qual tema você\nprefere usar?",
  "Perfil de leitor": "Que tipo de leitor\nvocê é hoje?",
  "Gêneros favoritos": "Que gêneros você gosta de ler?",
  "Já lidos": "Quais livros você\njá leu?",
  "Leitura atual": "O que você está\nlendo agora?",
  Foto: "Quer adicionar\numa foto?",
  "Encontrar amigos": "Encontre seus amigos",
  Metas: "Quais são suas\nmetas de leitura?",
};
const row = { flexDirection: "row", alignItems: "center", gap: 12 } as const;
type DeepLink =
  | { type: "book"; id: string }
  | { type: "list"; id: string }
  | { type: "user"; username: string }
  | { type: "admin" }
  | { type: "login" }
  | null;
function parseDeepLink(pathname: string): DeepLink {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  if (clean === "/admin" || clean.startsWith("/admin/"))
    return { type: "admin" };
  if (clean === "/login") return { type: "login" };
  const bookMatch = clean.match(/^\/books\/([^/]+)$/);
  if (bookMatch)
    return { type: "book", id: decodeURIComponent(bookMatch[1]) };
  const listMatch = clean.match(/^\/lists\/([^/]+)$/);
  if (listMatch)
    return { type: "list", id: decodeURIComponent(listMatch[1]) };
  const userMatch = clean.match(/^\/users\/([^/]+)$/);
  if (userMatch)
    return { type: "user", username: decodeURIComponent(userMatch[1]) };
  return null;
}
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
  const pendingIntent = useRef<{
    type: "save_list" | "like_list";
    listId: string;
  } | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 768 : false,
  );
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const [filter, F] = useState("Global"),
    [posts, Posts] = useState([]),
    [status, Status] = useState(""),
    [cursor, C] = useState(""),
    [shown, Show] = useState([]),
    [tick, T] = useState(0);
  const [registration, registered] = useState(null);
  function personalize(username, emailSent) {
    registered({ username, emailSent });
    Mode("verify");
    stackSet(["Acesso"]);
  }
  const [localSetup, setLocalSetup] = useState(false);
  const syncing = useRef(false);
  const queue = useRef(Promise.resolve());
  const initialDeepLink =
    typeof window !== "undefined"
      ? parseDeepLink(window.location.pathname)
      : null;
  const initialSearchParams =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : null;
  const hasAuthParam = !!(
    initialSearchParams?.get("verifyToken")?.trim() ||
    initialSearchParams?.get("resetToken")?.trim()
  );
  const [activeListId, setActiveListId] = useState<string>(
    initialDeepLink?.type === "list" ? initialDeepLink.id : "",
  );
  const [listDetail, setListDetail] = useState<any>(null);
  const [listStatus, setListStatus] = useState<string>("");
  const [listBusy, setListBusy] = useState(false);
  const [listTick, setListTick] = useState(0);
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftNotice, setDraftNotice] = useState("");
  const pendingBookDeepLink = useRef<string | null>(
    initialDeepLink?.type === "book" ? initialDeepLink.id : null,
  );
  function session(u, remote = null, preserveWho = false) {
    Mode("login");
    key = "lume.web.v1." + (u?.id || "guest");
    U(u);
    People(false);
    Term("");
    if (!preserveWho) Who("");
    registered(null);
    const state = u ? loadAccount(restore(), remote) : restore();
    setLocalSetup(!!remote?.offlineSetup);
    set(state);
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
    edit({ rating: 0, body: "", containsSpoilers: false });
    Posts([]);
    F("Global");
    Show([]);
    C("");
    controller.current?.abort();
    return !!u && !state.done;
  }
  async function enter() {
    if (enteringRef.current || busy) return;
    if (!email.trim() || !pass) return Err("Preencha e-mail e senha.");
    enteringRef.current = true;
    B(true);
    Err("");
    try {
      const u = await login(email.trim(), pass);
      let remote;
      try {
        remote = await request("/users/me/personalization");
      } catch (e) {
        logout();
        throw e;
      }
      const resume = session(u, remote);
      if (!resume && pendingIntent.current) {
        const intent = pendingIntent.current;
        pendingIntent.current = null;
        try {
          const endpoint =
            intent.type === "save_list"
              ? "/lists/" + encodeURIComponent(intent.listId) + "/save"
              : "/lists/" + encodeURIComponent(intent.listId) + "/like";
          await request(endpoint, { method: "POST" });
          notify(
            intent.type === "save_list"
              ? "Lista salva na sua biblioteca!"
              : "Lista curtida!",
          );
        } catch (intentErr: any) {
          notify(
            intentErr?.message || "Esta lista não está mais disponível.",
            "error",
          );
        }
        setActiveListId(intent.listId);
        setListTick((t) => t + 1);
        try {
          window.history.replaceState(
            {},
            "",
            "/lists/" + encodeURIComponent(intent.listId),
          );
        } catch {}
        stackSet(["Início", "Lista"]);
      } else {
        stackSet([resume ? "Aparência" : "Início"]);
      }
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
  const [bugModalOpen, setBugModalOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind?: string } | null>(
    null,
  );
  const [authChecked, setAuthChecked] = useState(false);
  const notify = (text: string, kind = "success") => setToast({ text, kind });
  const isAdminPath = () =>
    typeof window !== "undefined" &&
    (window.location.pathname === "/admin" ||
      window.location.pathname.startsWith("/admin/"));
  useEffect(() => {
    let alive = true;
    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const verifyToken = params?.get("verifyToken")?.trim();
    const resetToken = params?.get("resetToken")?.trim();
    const dl =
      typeof window !== "undefined"
        ? parseDeepLink(window.location.pathname)
        : null;
    const requestedAdmin = dl?.type === "admin";
    if (verifyToken || resetToken) {
      try {
        window.history.replaceState({}, "", window.location.pathname || "/");
      } catch {}
    }
    if (verifyToken) {
      setAuthChecked(true);
      stackSet(["Acesso"]);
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
      setAuthChecked(true);
      stackSet(["Acesso"]);
      setAuthTokenParam(resetToken);
      Mode("reset");
      return () => {
        alive = false;
      };
    }
    restoreSession()
      .then(async (u) => {
        if (!alive) return;
        if (!u) {
          if (requestedAdmin) {
            try {
              window.history.replaceState({}, "", "/");
            } catch {}
            stackSet(["Acesso"]);
          }
          return;
        }
        try {
          const remote = await request("/users/me/personalization");
          if (!alive) return;
          const needsOnboarding = session(u, remote, dl?.type === "user");
          if (needsOnboarding) {
            stackSet(["Aparência"]);
          } else if (requestedAdmin) {
            if (u.role === "admin") {
              stackSet(["Início", "Painel Admin"]);
            } else {
              try {
                window.history.replaceState({}, "", "/");
              } catch {}
              stackSet(["Início"]);
            }
          } else if (dl?.type === "list") {
            setActiveListId(dl.id);
            setListTick((t) => t + 1);
            stackSet(["Início", "Lista"]);
          } else if (dl?.type === "user") {
            Who(dl.username);
            stackSet([
              "Início",
              dl.username === u.username ? "Perfil" : "Leitor",
            ]);
          } else if (dl?.type === "book") {
            pendingBookDeepLink.current = dl.id;
          } else {
            stackSet(["Início"]);
          }
        } catch (e) {
          if (alive) Err(e.message);
        }
      })
      .finally(() => {
        if (alive) setAuthChecked(true);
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
  const [draft, edit] = useState<{
    rating: number;
    body: string;
    containsSpoilers?: boolean;
    logId?: string;
    draftId?: string;
  }>({ rating: 0, body: "", containsSpoilers: false });
  const [stack, stackSet] = useState<Screen[]>(() => {
    if (hasAuthParam || initialDeepLink?.type === "login") return ["Acesso"];
    if (initialDeepLink?.type === "list") return ["Início", "Lista"];
    if (initialDeepLink?.type === "user") return ["Início", "Leitor"];
    return ["Início"];
  });
  const page = stack[stack.length - 1];
  useEffect(() => {
    if (!authChecked || typeof window === "undefined") return;
    if (page === "Painel Admin") {
      if (user?.role !== "admin") {
        try {
          window.history.replaceState({}, "", "/");
        } catch {}
        stackSet([user ? "Início" : "Acesso"]);
        return;
      }
      if (!isAdminPath()) {
        try {
          window.history.pushState({ screen: "Painel Admin" }, "", "/admin");
        } catch {}
      }
    } else if (isAdminPath()) {
      try {
        window.history.replaceState({}, "", "/");
      } catch {}
    } else if (
      page !== "Lista" &&
      window.location.pathname.startsWith("/lists/")
    ) {
      try {
        window.history.replaceState({}, "", "/");
      } catch {}
    }
  }, [page, user, authChecked]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const dl = parseDeepLink(window.location.pathname);
      if (dl?.type === "admin") {
        if (user?.role === "admin") {
          stackSet((a) =>
            a[a.length - 1] === "Painel Admin" ? a : [...a, "Painel Admin"],
          );
        } else {
          try {
            window.history.replaceState({}, "", "/");
          } catch {}
          stackSet([user ? "Início" : "Acesso"]);
        }
      } else if (dl?.type === "list") {
        setActiveListId(dl.id);
        setListTick((t) => t + 1);
        stackSet(["Início", "Lista"]);
      } else if (dl?.type === "user") {
        Who(dl.username);
        stackSet([
          "Início",
          dl.username === user?.username ? "Perfil" : "Leitor",
        ]);
      } else {
        stackSet((a) =>
          ["Painel Admin", "Lista", "Livro", "Leitor"].includes(
            a[a.length - 1],
          )
            ? a.length > 1
              ? a.slice(0, -1)
              : ["Início"]
            : a,
        );
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [user]);
  const [normalQuery, Q] = useState(""),
    [reviewSearch, reviewQuery] = useState("");
  const [people, People] = useState(false),
    [who, Who] = useState(
      initialDeepLink?.type === "user" ? initialDeepLink.username : "",
    ),
    [term, Term] = useState("");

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
  useEffect(() => {
    if (typeof window !== "undefined") {
      (window as any).lumeNative?.setTheme?.(dark, c.fundo);
    }
  }, [dark, c.fundo]);
  const readerStyle = {
    "--ink": c.texto,
    "--sub": c.suave,
    "--green": c.verde,
    "--card": c.card,
    "--line": c.linha,
    "--on": c.sobre,
  };
  const serif = font ? "Fraunces_600SemiBold" : undefined;
  const flow =
    s.profile === "Iniciante"
      ? allSteps.filter((x) => x !== "Já lidos" && x !== "Leitura atual")
      : allSteps;
  const step = flow.indexOf(page);
  const optional = step >= 0 && page !== "Perfil de leitor";
  const setupBooks = page === "Já lidos" || page === "Leitura atual";
  const activeTab = page === "Nova resenha" ? "Resenha" : page;
  const tab = nav.some(([p]) => activeTab === p);
  const showNav =
    tab || page === "Livro" || page === "Lista" || page === "Leitor";
  function openList(id: string) {
    if (!id) return;
    setActiveListId(id);
    setListDetail(null);
    setListStatus("");
    try {
      window.history.pushState(
        { screen: "Lista", id },
        "",
        "/lists/" + encodeURIComponent(id),
      );
    } catch {}
    go("Lista");
  }
  useEffect(() => {
    if (page !== "Lista" || !activeListId) return;
    const ac = new AbortController();
    setListDetail(null);
    setListStatus("Carregando lista…");
    request("/lists/" + encodeURIComponent(activeListId), { signal: ac.signal })
      .then((d) => {
        if (ac.signal.aborted) return;
        setListDetail(d);
        setListStatus("");
      })
      .catch(() => {
        if (ac.signal.aborted) return;
        setListDetail(null);
        setListStatus(
          "Esta lista é privada ou não está disponível para visualização.",
        );
      });
    return () => ac.abort();
  }, [page, activeListId, listTick, user]);
  function startReview(b: Book, existing?: any) {
    setDraftNotice("");
    if (existing?.id) {
      selectReview(b);
      edit({
        rating: Number(existing.rating) || 0,
        body: existing.reviewText || "",
        containsSpoilers: !!existing.containsSpoilers,
        logId: existing.id,
      });
      go("Nova resenha");
      return;
    }
    if (current?.id !== b.id || draft.logId) {
      selectReview(b);
      edit(s.reviews[b.id] ?? { rating: 0, body: "", containsSpoilers: false });
    }
    go("Nova resenha");
  }
  useEffect(() => {
    if (
      page !== "Nova resenha" ||
      !current ||
      !user ||
      current.id.startsWith("demo-") ||
      draft.logId
    )
      return;
    const ac = new AbortController();
    request("/reviews/drafts?bookId=" + encodeURIComponent(current.id), {
      signal: ac.signal,
    })
      .then((rows) => {
        if (ac.signal.aborted || !Array.isArray(rows) || !rows.length) return;
        const d = rows[0];
        if (!d?.id) return;
        edit((prev) =>
          prev.logId
            ? prev
            : {
                ...prev,
                rating: Number(d.rating) || prev.rating || 0,
                body: d.reviewText ?? prev.body ?? "",
                containsSpoilers:
                  typeof d.containsSpoilers === "boolean"
                    ? d.containsSpoilers
                    : !!prev.containsSpoilers,
                draftId: d.id,
              },
        );
        setDraftNotice("Rascunho privado carregado.");
      })
      .catch(() => {});
    return () => ac.abort();
  }, [page, current?.id, user]);
  const go = (p: Screen) => {
    N("");
    stackSet((a) => [...a, p]);
  };
  const authStep = page === "Acesso" && mode !== "login";
  const canBack =
    authStep || stack.length > 1 || (page === "Aparência" && !!user);
  const back = () => {
    if (publishing.current || syncing.current) return;
    if (page === "Aparência" && user && stack.length === 1) {
      logout();
      session(null);
      stackSet(["Acesso"]);
      return;
    }

    if (page === "Acesso") {
      Err("");
      P("");
      if (authStep) return Mode("login");
    }
    stackSet((a) => (a.length > 1 ? a.slice(0, -1) : a));
  };
  function save(p: Partial<State>) {
    const updated = { ...s, ...p };
    if (
      user &&
      !localSetup &&
      s.done &&
      step < 0 &&
      Object.keys(p).some((k) =>
        ["theme", "profile", "genres", "pages", "year", "read", "now"].includes(
          k,
        ),
      )
    ) {
      const owner = key;
      queue.current = queue.current
        .then(() => owner === key && uploadSetup(updated))
        .catch((e) => {
          if (owner === key) Alert.alert(e.message);
        });
    }
    if ("revealSpoilers" in p || "revealNotes" in p) Show([]);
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
    if (page === "Busca" && people) return;
    if (page !== "Busca" && !picking && !setupBooks) return;
    R([]);
    M("");
    if (query.trim().length !== 1)
      timer.current = setTimeout(() => find(true), query.trim() ? 420 : 0);
    return () => {
      clearTimeout(timer.current);
      controller.current?.abort();
    };
  }, [page, query, people]);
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
    cta = false,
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
        borderColor: cta ? c.cta : c.verde,
        backgroundColor: outline ? "transparent" : cta ? c.cta : c.verde,
        padding: 15,
        alignItems: "center",
        opacity: disabled ? 0.55 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={{
          color: outline ? (cta ? c.cta : c.verde) : cta ? "#FFFEFA" : c.sobre,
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
    if (!user) {
      Err("Entre na sua conta para registrar leituras.");
      return go("Acesso");
    }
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
  async function advance() {
    if (!optional) return;
    if (page === "Metas") {
      if (!profiles.includes(s.profile)) return go("Perfil de leitor");
      if (syncing.current || !user) return;
      syncing.current = true;
      B(true);
      try {
        await queue.current;
        if (!localSetup) await uploadSetup(s);
        set({ ...s, done: true });
        try {
          Storage.setItemSync(key, JSON.stringify({ ...s, done: true }));
        } catch {}
        stackSet(["Início"]);
      } catch (e) {
        Alert.alert(e.message);
      } finally {
        syncing.current = false;
        B(false);
      }
      return;
    }
    const upcoming = flow[step + 1];
    if (upcoming) {
      Q("");
      go(upcoming);
    }
  }
  const setupSearch = (
    <>
      <TextInput
        style={input}
        placeholder="Buscar por título"
        placeholderTextColor={c.suave}
        value={query}
        onChangeText={Q}
        returnKeyType="search"
        onSubmitEditing={() => find()}
      />
      {!!msg && text(msg, 14)}
    </>
  );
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
            isActivity = post.source === "activity",
            activityLabel =
              post.activityType === "started_book"
                ? "Começou a ler"
                : post.activityType === "finished_book"
                  ? "Terminou de ler"
                  : post.activityType === "want_to_read"
                    ? "Adicionou a Quero ler"
                    : "Atualização de leitura",
            isOwnLog =
              !!user &&
              post.source === "log" &&
              post.user?.username === user.username,
            serverProtected = Boolean(post.spoilerProtected),
            hidden =
              !isActivity &&
              !serverProtected &&
              ((post.containsSpoilers && !s.revealSpoilers) ||
                (post.source === "note" && !s.revealNotes)) &&
              !shown.includes(post.id);
          return (
            <View key={post.id + i} style={panel}>
              <View
                style={[
                  row,
                  { justifyContent: "space-between", flexWrap: "wrap" },
                ]}
              >
                <Pressable
                  onPress={() => {
                    if (!post.user?.username) return;
                    Who(post.user.username);
                    go(
                      post.user.username === user?.username
                        ? "Perfil"
                        : "Leitor",
                    );
                  }}
                >
                  {text("@" + post.user?.username, 15, c.verde)}
                </Pressable>
                <span style={{ color: c.verde, "--green": c.verde }}>
                  <Follow name={post.user?.username} user={user} />
                </span>
                {text(
                  new Date(post.createdAt).toLocaleDateString(
                    s.locale || "pt-BR",
                  ),
                  12,
                )}
              </View>
              {isActivity && (
                <View style={[row, { gap: 8 }]}>
                  {text(activityLabel + " · Só para amigos", 13, c.verde)}
                </View>
              )}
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
                    !serverProtected &&
                    !!post.rating &&
                    text(
                      "★ " + String(post.rating).replace(".", ",") + " / 5",
                      15,
                      c.verde,
                    )}
                </View>
              </Pressable>
              {!isActivity &&
                (serverProtected
                  ? text(
                      post.spoilerWarning ||
                        "Anotação protegida contra spoilers até você avançar na leitura.",
                      14,
                      c.suave,
                    )
                  : hidden
                    ? btn(
                        "Revelar possível spoiler",
                        () => Show((old) => [...old, post.id]),
                        true,
                      )
                    : !!post.reviewText && text(post.reviewText, 16, c.texto))}
              {isOwnLog && !hidden && !serverProtected && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    startReview({ ...b, id: post.bookId }, post)
                  }
                  style={[row, { gap: 6, alignSelf: "flex-start" }]}
                >
                  <Pencil size={14} color={c.verde} />
                  {text("Editar resenha", 13, c.verde)}
                </Pressable>
              )}
              {!isActivity && !hidden && !serverProtected && (
                <Actions
                  {...{ user, post, c, text, btn, input }}
                  revealSpoilers={s.revealSpoilers}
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
    openList,
    notify,
  });
  useEffect(() => {
    if (!authChecked) return;
    const bookId = pendingBookDeepLink.current;
    if (!bookId) return;
    pendingBookDeepLink.current = null;
    j.open({ id: bookId, title: "Carregando…", authors: [] });
  }, [authChecked]);
  const screen = () => j.screens({ book, cover, text, title, btn });
  function content() {
    switch (page) {
      case "Acesso":
        if (mode !== "login")
          return (
            <Signup
              initialToken={authTokenParam}
              initialNotice={error}
              {...{
                c,
                mode,
                Mode,
                email,
                E,
                title,
                text,
                btn,
                input,
                Err,
                personalize,
                registration,
              }}
            />
          );
        return (
          <View style={{ flex: 1, justifyContent: "center", gap: 15 }}>
            <View style={{ gap: 10, marginBottom: 12 }}>
              {title("Sua vida em livros.", 30, true)}
              {text(
                "Registre suas leituras, descubra novas histórias e acompanhe seus amigos.",
                16,
              )}
            </View>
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
            {btn(busy ? "Entrando…" : "Entrar", enter, false, busy, true)}
            {!busy &&
              btn(
                "Criar conta",
                () => {
                  P("");
                  Err("");
                  setAuthTokenParam("");
                  registered(null);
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
            {!busy && (
              <Pressable
                accessibilityRole="link"
                style={{ alignSelf: "center", paddingVertical: 6 }}
                onPress={() => {
                  P("");
                  Err("");
                  registered(null);
                  Mode("verify");
                }}
              >
                {text("Confirmar e-mail ou reenviar link", 14, c.verde)}
              </Pressable>
            )}
            {!busy && (
              <Pressable
                accessibilityRole="link"
                style={{
                  alignSelf: "center",
                  minHeight: 44,
                  justifyContent: "center",
                }}
                onPress={() => {
                  session(null);
                  stackSet(["Início"]);
                }}
              >
                {text("Explorar sem conta", 13, c.suave)}
              </Pressable>
            )}
          </View>
        );
      case "Aparência":
        return (
          <>
            {text(
              localSetup
                ? "Escolha um tema. Neste teste, suas preferências ficam neste aparelho."
                : "Escolha um tema. Suas preferências ficam salvas na sua conta.",
              16,
            )}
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
                  if (save({ profile: p })) go("Gêneros favoritos");
                },
                p === s.profile,
              ),
            )}
          </>
        );
      case "Gêneros favoritos":
        return (
          <>
            {text(
              "Escolha até cinco. Você pode mudar depois em Preferências de leitura.",
            )}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {[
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
              ].map((g) => {
                const list = s.genres || [],
                  active = list.includes(g);
                return (
                  <button
                    key={g}
                    aria-pressed={active}
                    disabled={!active && list.length >= 5}
                    onClick={() =>
                      save({
                        genres: active
                          ? list.filter((v) => v !== g)
                          : [...list, g],
                      })
                    }
                    style={{
                      padding: "12px 16px",
                      borderRadius: 24,
                      border: "1px solid " + c.linha,
                      background: active ? c.verde : c.card,
                      color: active ? c.sobre : c.texto,
                      font: "500 15px system-ui",
                      cursor: "pointer",
                    }}
                  >
                    {active ? "✓ " : ""}
                    {g}
                  </button>
                );
              })}
            </div>
          </>
        );
      case "Já lidos":
        return (
          <>
            {text(
              "Marque quantos quiser para começar seu diário. Você pode avaliar depois.",
            )}
            {setupSearch}
            {s.read.length > 0 && text("Selecionados: " + s.read.length, 14)}
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                rowGap: 12,
              }}
            >
              {results.slice(0, 6).map((b) => {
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
            {setupSearch}
            {s.now && text("Em leitura: " + s.now.title, 14)}
            {results.slice(0, 5).map((b) => book(b, true))}
          </>
        );
      case "Foto":
        return (
          <>
            {text(
              "Adicione uma foto para que seus amigos reconheçam você. Etapa opcional — você pode mudar depois em Editar perfil.",
              16,
            )}
            <View style={[panel, { alignItems: "center", gap: 14 }]}>
              <View
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: 48,
                  backgroundColor: colors.destaque,
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                {s.bio?.avatarUrl ? (
                  <img
                    src={s.bio.avatarUrl}
                    alt="Prévia da foto de perfil"
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <Text
                    style={{
                      fontFamily: serif,
                      fontSize: 36,
                      color: "#10221C",
                    }}
                  >
                    {(user?.username || "L")[0].toUpperCase()}
                  </Text>
                )}
              </View>
              <TextInput
                style={[input, { width: "100%" }]}
                accessibilityLabel="URL da foto de perfil (opcional)"
                placeholder="Cole a URL de uma imagem (opcional)"
                placeholderTextColor={c.suave}
                value={s.bio?.avatarUrl || ""}
                onChangeText={(avatarUrl) =>
                  save({ bio: { ...(s.bio || {}), avatarUrl } })
                }
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => go("Editar perfil")}
              >
                {text("Ou editar foto e perfil completo agora", 14, c.verde)}
              </Pressable>
            </View>
          </>
        );
      case "Encontrar amigos":
        return (
          <>
            {text(
              "Procure leitores pelo nome ou @usuário para acompanhar resenhas e trocas. Você pode pular e fazer isso depois.",
              16,
            )}
            <div className="journal" style={readerStyle}>
              <ReaderSearch
                query={term}
                change={Term}
                visit={(name) => {
                  Who(name);
                  go(name === user?.username ? "Perfil" : "Leitor");
                }}
              />
            </div>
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
      case "Sessões e segurança":
      case "Dados e encerramento":
      case "Preferências de leitura":
      case "Idioma e região":
      case "Visibilidade do conteúdo":
      case "Spoilers e conteúdo":
      case "Notificações":
      case "Importar histórico":
      case "Ajuda e suporte":
        return (
          <SettingsPage
            key={page}
            {...{ page, c, s, user, go, save, profiles, goals }}
            onReportBug={() => setBugModalOpen(true)}
            exit={(deleted) => {
              if (deleted === true) {
                try {
                  window.deviceStore.setItem(key, "null");
                } catch {}
              }
              logout();
              session(null);
              stackSet(["Acesso"]);
            }}
          />
        );
      case "Painel Admin":
        return user?.role === "admin" ? (
          <AdminPanel user={user} locale={s.locale} onNotify={notify} />
        ) : null;
      case "Leitor":
        return (
          <div className="journal" style={readerStyle}>
            <ReaderPage
              name={who}
              user={user}
              go={go}
              open={j.open}
              cover={cover}
            />
          </div>
        );
      case "Resenha":
      case "Busca":
        return (
          <>
            {!picking && (
              <div className="journal" style={readerStyle}>
                <div className="readerTabs">
                  {["Livros", "Usuários"].map((label, i) => (
                    <button
                      key={label}
                      aria-pressed={people === !!i}
                      className={people === !!i ? "primary" : ""}
                      onClick={() => People(!!i)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {people && (
                  <ReaderSearch
                    query={term}
                    change={Term}
                    visit={(name) => {
                      Who(name);
                      go(name === user?.username ? "Perfil" : "Leitor");
                    }}
                  />
                )}
              </div>
            )}
            {(picking || !people) && (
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
            )}
          </>
        );
      case "Perfil":
        return (
          <>
            {screen()}{" "}
            <View
              style={[
                row,
                {
                  justifyContent: "center",
                  flexWrap: "wrap",
                  gap: 16,
                  paddingVertical: 4,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => setBugModalOpen(true)}
                style={[row, { gap: 6, paddingVertical: 8, paddingHorizontal: 10 }]}
              >
                <Bug size={15} color={c.suave} />
                {text("Reportar problema", 13, c.suave)}
              </Pressable>
              {user?.role === "admin" && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => go("Painel Admin")}
                  style={[row, { gap: 6, paddingVertical: 8, paddingHorizontal: 10 }]}
                >
                  <Shield size={15} color={c.verde} />
                  {text("Painel Admin", 13, c.verde)}
                </Pressable>
              )}
            </View>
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
      case "Lista": {
        const list = listDetail?.list;
        const items = listDetail?.items || [];
        const isOwner = !!user && !!list && user.id === list.userId;
        const toggleListAction = async (kind: "like" | "save") => {
          if (!list?.id || listBusy) return;
          if (!user) {
            pendingIntent.current = {
              type: kind === "save" ? "save_list" : "like_list",
              listId: list.id,
            };
            Err(
              kind === "save"
                ? "Entre na sua conta para salvar esta lista."
                : "Entre na sua conta para curtir esta lista.",
            );
            go("Acesso");
            return;
          }
          const active =
            kind === "save" ? !!listDetail?.savedByMe : !!listDetail?.likedByMe;
          setListBusy(true);
          try {
            const res = await request(
              "/lists/" + encodeURIComponent(list.id) + "/" + kind,
              { method: active ? "DELETE" : "POST" },
            );
            setListDetail((old: any) =>
              old
                ? {
                    ...old,
                    ...(kind === "save"
                      ? {
                          savedByMe: !active,
                          savesCount:
                            res?.savesCount ??
                            Math.max(
                              0,
                              (old.savesCount || 0) + (active ? -1 : 1),
                            ),
                        }
                      : {
                          likedByMe: !active,
                          likesCount:
                            res?.likesCount ??
                            Math.max(
                              0,
                              (old.likesCount || 0) + (active ? -1 : 1),
                            ),
                        }),
                  }
                : old,
            );
            notify(
              kind === "save"
                ? active
                  ? "Lista removida das salvas."
                  : "Lista salva na sua biblioteca!"
                : active
                  ? "Curtida removida."
                  : "Lista curtida!",
            );
          } catch (e: any) {
            notify(
              e?.message || "Esta lista não está mais disponível.",
              "error",
            );
            setListTick((t) => t + 1);
          } finally {
            setListBusy(false);
          }
        };
        const copyShareLink = async () => {
          if (!list?.id) return;
          const rawOrigin =
            typeof window !== "undefined" ? window.location?.origin || "" : "";
          const origin = /^https?:\/\//i.test(rawOrigin)
            ? rawOrigin
            : (typeof window !== "undefined" &&
                (window as any).lumeNative?.webOrigin) ||
              "https://biblio-talk.vercel.app";
          const url = origin + "/lists/" + encodeURIComponent(list.id);
          if (
            typeof window !== "undefined" &&
            (window as any).lumeNative?.share
          ) {
            (window as any).lumeNative.share({
              title: list.name || "Lista no Lume",
              message: url,
              url,
            });
            notify("Compartilhando link da lista…");
            return;
          }
          try {
            await navigator?.clipboard?.writeText(url);
            notify("Link da lista copiado!");
          } catch {
            notify("Link da lista: " + url);
          }
        };
        if (!list) {
          return (
            <View style={panel}>
              {text(listStatus || "Carregando lista…", 15, c.texto)}
              {listStatus &&
                listStatus !== "Carregando lista…" &&
                btn(
                  "Voltar ao Início",
                  () => {
                    try {
                      window.history.replaceState({}, "", "/");
                    } catch {}
                    stackSet(["Início"]);
                  },
                  true,
                )}
            </View>
          );
        }
        return (
          <>
            <View style={panel}>
              <View
                style={[
                  row,
                  { justifyContent: "space-between", flexWrap: "wrap" },
                ]}
              >
                {title(list.title, 26, true)}
                <View style={[row, { gap: 5 }]}>
                  {list.isPrivate ? (
                    <Lock size={15} color={c.suave} />
                  ) : (
                    <Globe size={15} color={c.verde} />
                  )}
                  {text(
                    list.isPrivate ? "Privada" : "Pública",
                    13,
                    list.isPrivate ? c.suave : c.verde,
                  )}
                </View>
              </View>
              {!!listDetail.ownerUsername && (
                <Pressable
                  onPress={() => {
                    Who(listDetail.ownerUsername);
                    go(
                      listDetail.ownerUsername === user?.username
                        ? "Perfil"
                        : "Leitor",
                    );
                  }}
                >
                  {text("Criada por @" + listDetail.ownerUsername, 14, c.verde)}
                </Pressable>
              )}
              {!!list.description && text(list.description, 15, c.texto)}
              {text(
                items.length +
                  (items.length === 1 ? " livro" : " livros") +
                  " · " +
                  (listDetail.likesCount || 0) +
                  " curtidas · " +
                  (listDetail.savesCount || 0) +
                  " salvamentos",
                13,
                c.suave,
              )}
              <View style={[row, { flexWrap: "wrap", gap: 8, marginTop: 4 }]}>
                <Pressable
                  accessibilityRole="button"
                  disabled={listBusy}
                  onPress={() => toggleListAction("like")}
                  style={[
                    row,
                    {
                      gap: 6,
                      paddingVertical: 9,
                      paddingHorizontal: 14,
                      borderRadius: 22,
                      borderWidth: 1,
                      borderColor: c.verde,
                      backgroundColor: listDetail.likedByMe
                        ? c.verde
                        : "transparent",
                    },
                  ]}
                >
                  <Heart
                    size={16}
                    color={listDetail.likedByMe ? c.sobre : c.verde}
                    fill={listDetail.likedByMe ? c.sobre : "none"}
                  />
                  {text(
                    listDetail.likedByMe ? "Curtido" : "Curtir",
                    14,
                    listDetail.likedByMe ? c.sobre : c.verde,
                  )}
                </Pressable>
                {!isOwner && !list.isPrivate && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={listBusy}
                    onPress={() => toggleListAction("save")}
                    style={[
                      row,
                      {
                        gap: 6,
                        paddingVertical: 9,
                        paddingHorizontal: 14,
                        borderRadius: 22,
                        borderWidth: 1,
                        borderColor: c.verde,
                        backgroundColor: listDetail.savedByMe
                          ? c.verde
                          : "transparent",
                      },
                    ]}
                  >
                    <Bookmark
                      size={16}
                      color={listDetail.savedByMe ? c.sobre : c.verde}
                      fill={listDetail.savedByMe ? c.sobre : "none"}
                    />
                    {text(
                      listDetail.savedByMe ? "Lista salva" : "Salvar lista",
                      14,
                      listDetail.savedByMe ? c.sobre : c.verde,
                    )}
                  </Pressable>
                )}
                {!list.isPrivate && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={copyShareLink}
                    style={[
                      row,
                      {
                        gap: 6,
                        paddingVertical: 9,
                        paddingHorizontal: 14,
                        borderRadius: 22,
                        borderWidth: 1,
                        borderColor: c.linha,
                        backgroundColor: c.card,
                      },
                    ]}
                  >
                    <Link2 size={16} color={c.verde} />
                    {text("Copiar link", 14, c.verde)}
                  </Pressable>
                )}
              </View>
            </View>
            {items.length ? (
              items.map((it: any) => it.book && book(it.book))
            ) : (
              <View style={panel}>
                {text("Esta lista ainda não tem livros.", 14, c.suave)}
              </View>
            )}
          </>
        );
      }
      case "Nova resenha": {
        if (!current) return null;
        const eligible = j.eligible.some((b) => b.id === current.id);
        const canPublish = user && !current.id.startsWith("demo-");
        const saveDraft = async () => {
          if (!canPublish || draftSaving || publishing.current) return;
          if (!draft.body.trim() && !draft.rating)
            return Alert.alert(
              "Escreva algo ou escolha uma nota para salvar o rascunho.",
            );
          setDraftSaving(true);
          setDraftNotice("");
          try {
            const payload = {
              bookId: current.id,
              rating: draft.rating > 0 ? draft.rating : null,
              reviewText: draft.body,
              containsSpoilers: !!draft.containsSpoilers,
            };
            const saved = await request(
              draft.draftId
                ? "/reviews/drafts/" + encodeURIComponent(draft.draftId)
                : "/reviews/drafts",
              {
                method: draft.draftId ? "PUT" : "POST",
                body: JSON.stringify(payload),
              },
            );
            const nextId = saved?.id || draft.draftId;
            edit((prev) => ({ ...prev, draftId: nextId }));
            setDraftNotice("Rascunho privado salvo (visível apenas para você).");
            notify("Rascunho salvo com privacidade!");
          } catch (e: any) {
            Alert.alert(e?.message || "Não foi possível salvar o rascunho.");
          } finally {
            setDraftSaving(false);
          }
        };
        const saveReview = async (publicly) => {
          if (publishing.current || !eligible) return;
          if (!draft.rating) return Alert.alert("Escolha uma nota.");
          if (publicly && !draft.body.trim())
            return Alert.alert("Escreva sua resenha antes de publicar.");
          const accountKey = key;
          const wasEditing = !!draft.logId;
          const result = { ...draft, isPrivate: !publicly };
          if (canPublish) {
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
                    reviewText: draft.body.trim() || null,
                    containsSpoilers: !!draft.containsSpoilers,
                    isPrivate: !publicly,
                    isReread: j.status(current) === "Relendo",
                    liked: false,
                  }),
                },
              );
              result.logId = draft.logId || saved?.id || saved?.log?.id;
              T((v) => v + 1);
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
              events: j.log(
                current,
                (publicly ? "Resenha · " : "Nota privada · ") +
                  draft.rating +
                  " ★",
                {
                  body: draft.body,
                  containsSpoilers: !!draft.containsSpoilers,
                },
              ),
              reviews: { ...s.reviews, [current.id]: result },
            })
          ) {
            selectReview(null);
            back();
            Alert.alert(
              publicly
                ? wasEditing
                  ? "Resenha atualizada"
                  : "Resenha publicada"
                : canPublish
                  ? "Nota privada salva (entra na média sem expor seu nome)"
                  : "Resenha salva no diário",
            );
          }
        };
        return (
          <>
            {text(
              (draft.logId ? "Editando resenha de " : "Sobre ") + current.title,
              17,
              c.texto,
            )}
            {!!draftNotice && text(draftNotice, 13, c.verde)}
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
            {canPublish && !draft.logId && !sending && (
              <>
                {btn(
                  draftSaving ? "Salvando rascunho…" : "Salvar rascunho",
                  saveDraft,
                  true,
                  draftSaving,
                )}
              </>
            )}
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
            <Reminder {...{ s, save }} />
            {feed()}
          </>
        );
    }
  }
  const navigateTab = (p: Screen) => {
    if (publishing.current || syncing.current) return;
    N("");
    if (p === "Biblioteca") j.resetShelf();
    if (page === p) return;
    if (p === "Resenha") {
      reviewQuery("");
      R([]);
      M("");
      stackSet((a) => [
        ...a.filter((v) => v !== "Nova resenha" && v !== "Resenha"),
        "Resenha",
      ]);
      return;
    }
    stackSet((history) => {
      const index = history.lastIndexOf(p);
      return index < 0 ? [...history, p] : history.slice(0, index + 1);
    });
  };
  const showDesktopSidebar = isDesktop && showNav;
  const mainBody = (
    <ScrollView
      key={page + (page === "Acesso" ? mode : "")}
      style={{ flex: 1, minHeight: 0 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        flexGrow: 1,
        width: "100%",
        maxWidth: showDesktopSidebar
          ? page === "Painel Admin"
            ? 900
            : 760
          : undefined,
        alignSelf: showDesktopSidebar ? "center" : undefined,
        paddingHorizontal: isDesktop ? 32 : 20,
        paddingTop: showDesktopSidebar ? 20 : 0,
        paddingBottom: 28,
        gap: 16,
      }}
    >
      {step >= 0 ? (
        <>
          <View style={{ flexDirection: "row", gap: 6, marginVertical: 14 }}>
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
            page.toLocaleUpperCase("pt-BR") +
              " · " +
              (optional ? "OPCIONAL" : "OBRIGATÓRIO"),
            12,
            c.verde,
          )}
          {title(titles[page]!, 31, true)}
        </>
      ) : page !== "Acesso" ? (
        page === "Livro" || page === "Lista" || page === "Painel Admin" ? null : (
          title(picking ? "Buscar livro" : page, 31, true)
        )
      ) : null}
      {content()}
      {optional && (
        <View style={{ marginTop: "auto", paddingTop: 18 }}>
          {btn(
            page === "Metas"
              ? busy
                ? "Salvando…"
                : "Começar a usar o Lume"
              : "Continuar",
            () => advance(),
          )}
        </View>
      )}
    </ScrollView>
  );
  return (
    <SafeAreaView style={{ flex: 1, height: "100%", backgroundColor: c.fundo }}>
      <StatusBar style={dark ? "light" : "dark"} />
      {showDesktopSidebar ? (
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            width: "100%",
            height: "100%",
            minHeight: 0,
            maxWidth: 1180,
            alignSelf: "center",
          }}
        >
          <View
            accessibilityRole="navigation"
            accessibilityLabel="Navegação principal"
            style={{
              width: 236,
              backgroundColor: c.card,
              borderRightWidth: 1,
              borderColor: c.linha,
              paddingVertical: 22,
              paddingHorizontal: 14,
              justifyContent: "space-between",
            }}
          >
            <View style={{ gap: 18 }}>
              <Pressable
                onPress={() => navigateTab("Início")}
                style={{ paddingHorizontal: 10 }}
              >
                <Text
                  style={{ fontFamily: serif, color: c.verde, fontSize: 30 }}
                >
                  Lume
                </Text>
              </Pressable>
              <View style={{ gap: 6 }}>
                {nav.map(([p, I]) => {
                  const active = p === activeTab;
                  return (
                    <Pressable
                      key={p}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => navigateTab(p)}
                      style={[
                        row,
                        {
                          paddingVertical: 12,
                          paddingHorizontal: 14,
                          borderRadius: 18,
                          backgroundColor: active ? c.verde : "transparent",
                        },
                      ]}
                    >
                      <I
                        size={20}
                        color={active ? c.sobre : c.suave}
                        strokeWidth={active ? 2.3 : 1.8}
                      />
                      {text(p, 15, active ? c.sobre : c.texto)}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => go("Configurações")}
                style={[
                  row,
                  {
                    paddingVertical: 11,
                    paddingHorizontal: 14,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: c.linha,
                  },
                ]}
              >
                <Settings size={18} color={c.verde} />
                {text("Configurações", 14, c.texto)}
              </Pressable>
              {user ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigateTab("Perfil")}
                  style={{ paddingHorizontal: 14, paddingVertical: 6 }}
                >
                  {text("@" + user.username, 13, c.verde)}
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    Err("");
                    go("Acesso");
                  }}
                  style={[
                    row,
                    {
                      justifyContent: "center",
                      paddingVertical: 11,
                      paddingHorizontal: 14,
                      borderRadius: 22,
                      backgroundColor: c.cta,
                    },
                  ]}
                >
                  <LogIn size={16} color="#FFFEFA" />
                  {text("Entrar", 14, "#FFFEFA")}
                </Pressable>
              )}
            </View>
          </View>
          <KeyboardAvoidingView
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              height: "100%",
            }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            {canBack && (
              <View
                style={[
                  row,
                  {
                    paddingHorizontal: 28,
                    paddingTop: 16,
                    paddingBottom: 4,
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Voltar"
                  onPress={back}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingHorizontal: 14,
                    minHeight: 40,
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
              </View>
            )}
            {mainBody}
          </KeyboardAvoidingView>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{
            flex: 1,
            width: "100%",
            maxWidth: page === "Painel Admin" ? 900 : 560,
            alignSelf: "center",
          }}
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
            <View style={{ minWidth: 84 }}>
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
                    paddingHorizontal: 10,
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
            <View
              style={[
                row,
                { minWidth: 84, justifyContent: "flex-end", gap: 4 },
              ]}
            >
              {optional ? (
                <Pressable
                  style={{ minHeight: 44, justifyContent: "center" }}
                  onPress={() => advance()}
                >
                  {text("Pular", 15, c.verde)}
                </Pressable>
              ) : showNav && page !== "Resenha" && page !== "Nova resenha" ? (
                <>
                  {!user && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        Err("");
                        go("Acesso");
                      }}
                      style={{
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                        borderRadius: 18,
                        backgroundColor: c.cta,
                      }}
                    >
                      {text("Entrar", 13, "#FFFEFA")}
                    </Pressable>
                  )}
                  {icon(Settings, "Configurações", () => go("Configurações"))}
                </>
              ) : (
                <View style={{ width: 44 }} />
              )}
            </View>
          </View>
          {mainBody}
          {showNav && (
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
                  onPress={() => navigateTab(p)}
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
      )}
      <BugReportModal
        open={bugModalOpen}
        onClose={() => setBugModalOpen(false)}
        onSuccess={(message) => notify(message, "success")}
        c={c}
        screenName={page}
      />
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} c={c} />
    </SafeAreaView>
  );
}

createRoot(document.getElementById("app")).render(<App />);
