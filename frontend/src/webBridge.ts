import { catalog } from "@lume-mobile/catalog";

declare global {
  interface Window {
    deviceStore: {
      getItem(key: string): string | null;
      setItem(key: string, value: string): void;
      removeItem?(key: string): void;
    };
  }
}

const DEFAULT_API_URL = "https://api-bibliotalk.189.24.42.228.sslip.io";
const apiBase = (import.meta.env.VITE_API_URL || DEFAULT_API_URL)
  .trim()
  .replace(/\/+$/, "");

// Provide window.deviceStore backed by localStorage (matching mobile/bridge.js)
const memoryFallback = new Map<string, string>();
window.deviceStore = {
  getItem(key: string) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  },
  setItem(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      memoryFallback.set(key, value);
      throw new Error("storage unavailable");
    }
  },
  removeItem(key: string) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      memoryFallback.delete(key);
    }
  },
};

function base64ToBlob(base64: string, mime = "image/jpeg"): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

const nativeFetch = window.fetch.bind(window);

// Bridge /api/v1/* calls from mobile/client.js directly to the VPS Go API on web
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

  if (
    !urlStr.startsWith("/api/v1/") &&
    urlStr !== "/api/bugs" &&
    !urlStr.startsWith("/api/admin/")
  ) {
    return nativeFetch(input, init);
  }

  // Handle /api/v1/catalog?q=... client-side via mobile/catalog.js (same as LumeMobile.tsx)
  if (urlStr.startsWith("/api/v1/catalog?")) {
    const q = new URL(urlStr, window.location.origin).searchParams.get("q") || "";
    const data = await catalog(q);
    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Convert mobile/client.js internal headers (X-Lume / X-Lume-Session) into CORS-safe standard headers
  const incoming = new Headers(init?.headers);
  const token = incoming.get("X-Lume-Session") || incoming.get("Authorization");
  const headers = new Headers({ Accept: "application/json" });
  if (token) {
    headers.set("Authorization", token);
  }

  let body: BodyInit | null | undefined = init?.body;

  // Convert base64 media upload payload into multipart FormData (matching LumeMobile.tsx)
  if (urlStr === "/api/v1/users/me/media" && typeof body === "string") {
    const { image, kind, mime } = JSON.parse(body) as {
      image: string;
      kind: string;
      mime?: string;
    };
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
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", base64ToBlob(image, safeMime), `foto.${ext}`);
    body = form;
  } else if (body && !(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  return nativeFetch(apiBase + urlStr, {
    method: init?.method || "GET",
    body,
    headers,
    signal: init?.signal,
    credentials: "include",
  });
};
