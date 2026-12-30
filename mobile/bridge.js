const state = __LOCAL_STATE__,
  pending = new Map();
let sequence = 0;
function post(data) {
  window.ReactNativeWebView.postMessage(JSON.stringify(data));
}
window.deviceStore = {
  getItem: (k) => state[k],
  setItem: (key, value) => {
    state[key] = value;
    post({ key, value });
  },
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
  if (crop) { crop.requestClose ? crop.requestClose() : crop.dispatchEvent(new Event("cancel")); return; }
  const b = document.querySelector('[aria-label="Voltar"]');
  if (b) b.click();
  else post({ exit: true });
};
