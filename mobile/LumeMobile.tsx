import React, { useRef, useMemo, useEffect } from "react";
import {
  BackHandler,
  Platform,
  KeyboardAvoidingView,
  Alert,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import WebView, { WebViewMessageEvent } from "react-native-webview";
import Storage from "expo-sqlite/kv-store";
import { File, Paths } from "expo-file-system";
import { catalog } from "./catalog";
const base = (
  process.env.EXPO_PUBLIC_API_URL ||
  "https://api-bibliotalk.189.24.42.228.sslip.io"
).replace(/\/+$/, "");
const prefix = "lume.web.v1.";
export default function Mobile() {
  const view = useRef<WebView<{}>>(null);
  const source = useMemo(() => {
    const data = Object.fromEntries(
      Storage.getAllKeysSync()
        .filter((k) => k.startsWith(prefix))
        .map((k) => [k, Storage.getItemSync(k)]),
    );
    const html: string = require("./generated.cjs");
    return {
      html: html.replace("__LOCAL_STATE__", () =>
        JSON.stringify(data).replace(/</g, "\\u003c"),
      ),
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
    const { id, path, method, body, token, key, value, exit } = JSON.parse(
      e.nativeEvent.data,
    );
    if (exit) {
      BackHandler.exitApp();
      return;
    }
    if (key?.startsWith(prefix)) {
      try {
        Storage.setItemSync(key, value);
      } catch {
        Alert.alert("Não foi possível gravar o diário.");
      }
      return;
    }
    if (
      !Number.isSafeInteger(id) ||
      !/^\/api\/v1\/(auth|books|feed|users|shelf|library|notes|logs|bug-reports|bugs|admin|catalog)([/?]|$)/.test(
        path,
      ) ||
      !base.startsWith("https://")
    )
      return;
    const reply = (status: number, data: unknown) =>
      view.current?.injectJavaScript(
        "window.lumeReply(" + JSON.stringify({ id, status, data }) + ");true;",
      );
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
        });
      } else if (body) headers["Content-Type"] = "application/json";
      const r = await fetch(base + path, {
        method,
        body: payload,
        headers,
        credentials: "omit",
        signal: ac.signal,
      });
      reply(r.status, r.status === 204 ? null : await r.json());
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
      <SafeAreaView style={{ flex: 1, backgroundColor: "#233e35" }}>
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
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
