import React, { useRef, useMemo, useEffect, useState } from "react";
import {
  BackHandler,
  Platform,
  KeyboardAvoidingView,
  Alert,
  Share,
  useColorScheme,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import WebView, { WebViewMessageEvent } from "react-native-webview";
import Storage from "expo-sqlite/kv-store";
import { File, Paths } from "expo-file-system";
import { catalog } from "./catalog";
import colors from "./tokens.json";
import appConfig from "./app.json";

const DEFAULT_API_URL = "https://api-bibliotalk.189.24.42.228.sslip.io";
const DEFAULT_WEB_URL = "https://biblio-talk.vercel.app";

const base = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL)
  .trim()
  .replace(/\/api\/v1\/?$/i, "")
  .replace(/\/+$/, "");

const webOrigin = (process.env.EXPO_PUBLIC_WEB_URL || DEFAULT_WEB_URL)
  .trim()
  .replace(/\/+$/, "");

const appVersion = appConfig?.expo?.version || "0.2.0";

const ALLOWED_KEY_PREFIXES = ["lume.web.v1.", "lume.like."];
const ALLOWED_EXACT_KEYS = new Set(["lume.session.active"]);
const REFRESH_STORAGE_KEY = "lume.native.refresh";
const ALLOWED_API_PATH =
  /^\/api\/v1\/(auth|books|feed|users|shelf|library|notes|logs|lists|reviews|reports|bug-reports|bugs|admin|catalog)([/?]|$)/;

function isAllowedStorageKey(k: unknown): k is string {
  return (
    typeof k === "string" &&
    (ALLOWED_EXACT_KEYS.has(k) ||
      ALLOWED_KEY_PREFIXES.some((p) => k.startsWith(p)))
  );
}

function isAllowedBaseUrl(url: string): boolean {
  if (url.startsWith("https://")) return true;
  if (typeof __DEV__ !== "undefined" && __DEV__ && url.startsWith("http://")) {
    return true;
  }
  return false;
}

function syncRefreshCookieFromResponse(res: Response) {
  const raw = res.headers.get("set-cookie");
  if (!raw) return;
  const match = raw.match(/(?:^|,\s*)biblio-talk-refresh=([^;]*)/i);
  if (!match) return;
  const value = (match[1] || "").trim();
  const after = raw.slice((match.index || 0) + match[0].length);
  const expired = /;\s*max-age\s*=\s*-?0\b/i.test(after);
  try {
    if (!value || expired) {
      Storage.removeItemSync(REFRESH_STORAGE_KEY);
    } else {
      Storage.setItemSync(REFRESH_STORAGE_KEY, value);
    }
  } catch {}
}

function clearRefreshCookie() {
  try {
    Storage.removeItemSync(REFRESH_STORAGE_KEY);
  } catch {}
}

export default function Mobile() {
  const view = useRef<WebView<{}>>(null);
  const systemScheme = useColorScheme();
  const [theme, setTheme] = useState(() => ({
    dark: systemScheme === "dark",
    bg: systemScheme === "dark" ? colors.escuro.fundo : colors.claro.fundo,
  }));

  const source = useMemo(() => {
    const data = Object.fromEntries(
      Storage.getAllKeysSync()
        .filter((k) => isAllowedStorageKey(k))
        .map((k) => [k, Storage.getItemSync(k)]),
    );
    const html: string = require("./generated.cjs");
    const safeJson = (v: unknown) =>
      JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    return {
      html: html
        .replace("__LOCAL_STATE__", () => safeJson(data))
        .replace("__WEB_ORIGIN__", () => safeJson(webOrigin))
        .replace("__APP_VERSION__", () => safeJson(appVersion)),
    };
  }, []);

  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      view.current?.injectJavaScript("window.lumeBack?.();true;");
      return true;
    });
    return () => h.remove();
  }, []);

  async function message(e: WebViewMessageEvent) {
    let parsed: Record<string, any>;
    try {
      parsed = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;

    const {
      id,
      path,
      method,
      body,
      token,
      key,
      value,
      remove,
      exit,
      theme: nextTheme,
      share,
      alert: nativeAlert,
    } = parsed;

    if (exit) {
      BackHandler.exitApp();
      return;
    }

    if (nextTheme && typeof nextTheme.bg === "string") {
      setTheme({ dark: Boolean(nextTheme.dark), bg: nextTheme.bg });
      return;
    }

    if (share && typeof share === "object") {
      try {
        await Share.share({
          title: typeof share.title === "string" ? share.title : "Lume",
          message: typeof share.message === "string" ? share.message : "",
          url: typeof share.url === "string" ? share.url : undefined,
        });
      } catch {}
      return;
    }

    if (nativeAlert && typeof nativeAlert === "object") {
      const alertId = nativeAlert.id;
      const title =
        typeof nativeAlert.title === "string" ? nativeAlert.title : "Lume";
      const alertMsg =
        typeof nativeAlert.message === "string"
          ? nativeAlert.message
          : undefined;
      const replyAlert = (confirmed: boolean) => {
        if (!Number.isSafeInteger(alertId)) return;
        view.current?.injectJavaScript(
          "window.lumeAlertReply?.(" +
            JSON.stringify({ id: alertId, confirmed }) +
            ");true;",
        );
      };
      if (nativeAlert.confirm) {
        Alert.alert(title, alertMsg, [
          {
            text: "Cancelar",
            style: "cancel",
            onPress: () => replyAlert(false),
          },
          {
            text: "Confirmar",
            onPress: () => replyAlert(true),
          },
        ]);
      } else {
        Alert.alert(title, alertMsg, [
          { text: "OK", onPress: () => replyAlert(true) },
        ]);
      }
      return;
    }

    if (key !== undefined) {
      if (!isAllowedStorageKey(key)) return;
      try {
        if (remove || value == null) {
          Storage.removeItemSync(key);
        } else {
          Storage.setItemSync(key, String(value));
        }
      } catch {
        Alert.alert("Não foi possível gravar o diário.");
      }
      return;
    }

    if (!Number.isSafeInteger(id)) return;

    const reply = (status: number, data: unknown) =>
      view.current?.injectJavaScript(
        "window.lumeReply(" +
          JSON.stringify({ id, status, data })
            .replace(/\u2028/g, "\\u2028")
            .replace(/\u2029/g, "\\u2029") +
          ");true;",
      );

    if (typeof path !== "string" || !ALLOWED_API_PATH.test(path)) {
      reply(400, {
        success: false,
        message: "Rota não permitida pelo cliente móvel.",
      });
      return;
    }

    if (!isAllowedBaseUrl(base)) {
      reply(503, {
        success: false,
        message: "URL da API inválida. Use HTTPS.",
      });
      return;
    }

    let file: File | undefined;
    const ac = new AbortController(),
      timer = setTimeout(() => ac.abort(), 40000);
    try {
      if (path.startsWith("/api/v1/catalog?")) {
        reply(200, {
          success: true,
          data: await catalog(
            new URL("https://local" + path).searchParams.get("q") || "",
          ),
        });
        return;
      }

      const headers: Record<string, string> = { Accept: "application/json" };
      if (token) headers.Authorization = token;

      const isRefresh = path === "/api/v1/auth/refresh";
      const isLogin = path === "/api/v1/auth/login";
      const isLogout = path === "/api/v1/auth/logout";
      const isDeleteAccount =
        path === "/api/v1/users/me" && String(method).toUpperCase() === "DELETE";

      if (isRefresh) {
        let savedRefresh: string | null = null;
        try {
          savedRefresh = Storage.getItemSync(REFRESH_STORAGE_KEY);
        } catch {}
        if (!savedRefresh) {
          reply(401, {
            success: false,
            message: "Sessão expirada.",
          });
          return;
        }
        headers.Cookie = "biblio-talk-refresh=" + savedRefresh;
      }

      let payload = body;
      if (path === "/api/v1/users/me/media") {
        const { image, kind, mime } = JSON.parse(body);
        const safeMime =
          mime && /^image\/(webp|png|jpeg|jpg)$/i.test(mime)
            ? mime.toLowerCase()
            : "image/jpeg";
        const ext =
          safeMime === "image/webp"
            ? "webp"
            : safeMime === "image/png"
              ? "png"
              : "jpg";
        file = new File(Paths.cache, "lume-" + Date.now() + "." + ext);
        file.create();
        file.write(image, { encoding: "base64" });
        payload = new FormData();
        payload.append("kind", kind);
        payload.append("file", {
          uri: file.uri,
          name: "foto." + ext,
          type: safeMime,
        } as unknown as Blob);
      } else if (body) {
        headers["Content-Type"] = "application/json";
      }

      const r = await fetch(base + path, {
        method,
        body: payload,
        headers,
        credentials: "omit",
        signal: ac.signal,
      });

      if (isLogin || isRefresh) {
        syncRefreshCookieFromResponse(r);
        if (isRefresh && r.status === 401) {
          clearRefreshCookie();
        }
      } else if (isLogout || isDeleteAccount) {
        clearRefreshCookie();
      }

      if (r.status === 204) {
        reply(204, null);
        return;
      }

      const rawText = await r.text();
      let parsedBody: unknown = null;
      if (rawText) {
        try {
          parsedBody = JSON.parse(rawText);
        } catch {
          parsedBody = {
            success: false,
            message:
              r.status === 413
                ? "Arquivo muito grande para envio."
                : r.status >= 500
                  ? "Servidor temporariamente indisponível. Tente novamente."
                  : "Resposta inesperada do servidor.",
          };
        }
      }
      reply(r.status, parsedBody);
    } catch {
      reply(503, {
        success: false,
        message: "Não foi possível conectar ao Lume. Tente novamente.",
      });
    } finally {
      clearTimeout(timer);
      if (file?.exists) file.delete();
    }
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={theme.dark ? "light" : "dark"} />
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <WebView<{}>
            ref={view}
            source={source}
            onMessage={message}
            originWhitelist={["*"]}
            onShouldStartLoadWithRequest={(r) =>
              r.url === "about:blank" || r.url.startsWith("data:text/html")
            }
            allowFileAccess={false}
            setSupportMultipleWindows={false}
            scrollEnabled={false}
            style={{ flex: 1, backgroundColor: theme.bg }}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

