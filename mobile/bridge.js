const state = __LOCAL_STATE__,
  webOrigin = __WEB_ORIGIN__,
  appVersion = __APP_VERSION__,
  pending = new Map(),
  pendingAlerts = new Map();
let sequence = 0,
  alertSequence = 0;
function post(data) {
  window.ReactNativeWebView.postMessage(JSON.stringify(data));
}
window.deviceStore = {
  getItem: (k) => (k in state ? state[k] : null),
  setItem: (key, value) => {
    state[key] = value;
    post({ key, value });
  },
  removeItem: (key) => {
    delete state[key];
    post({ key, remove: true });
  },
};
window.lumeNative = {
  webOrigin,
  appVersion,
  share: (payload) => post({ share: payload }),
  setTheme: (dark, bg) => post({ theme: { dark: Boolean(dark), bg } }),
  alert: (title, message, onConfirm) => {
    const id = ++alertSequence;
    if (typeof onConfirm === "function") {
      pendingAlerts.set(id, onConfirm);
    }
    post({
      alert: {
        id,
        title: String(title || "Lume"),
        message: message ? String(message) : undefined,
        confirm: typeof onConfirm === "function",
      },
    });
  },
};
window.lumeAlertReply = ({ id, confirmed }) => {
  const cb = pendingAlerts.get(id);
  pendingAlerts.delete(id);
  if (confirmed && typeof cb === "function") cb();
};
window.lumeReply = ({ id, status, data }) => {
  pending.get(id)?.({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
    text: async () => (data == null ? "" : JSON.stringify(data)),
  });
  pending.delete(id);
};
window.fetch = (path, { method = "GET", headers, body, signal } = {}) =>
  new Promise((resolve, reject) => {
    const id = ++sequence;
    if (signal?.aborted) return reject(Error("Cancelado"));
    signal?.addEventListener(
      "abort",
      () => {
        pending.delete(id);
        reject(Error("Cancelado"));
      },
      { once: true },
    );
    pending.set(id, resolve);
    post({ path, id, method, body, token: headers?.["X-Lume-Session"] });
  });
window.lumeBack = () => {
  const crop = document.querySelector("dialog.cropDialog[open]");
  if (crop) {
    crop.requestClose
      ? crop.requestClose()
      : crop.dispatchEvent(new Event("cancel"));
    return;
  }
  const modalClose = document.querySelector(
    '.lumeModalBackdrop [aria-label="Fechar"]',
  );
  if (modalClose) {
    modalClose.click();
    return;
  }
  const b = document.querySelector('[aria-label="Voltar"]');
  if (b) b.click();
  else post({ exit: true });
};

