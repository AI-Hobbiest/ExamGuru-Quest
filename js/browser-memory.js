/* Udbhava browser memory adapter.
 * Prefer normal persistent storage. When localStorage is blocked or full, keep
 * same-tab demo/session data in sessionStorage. The in-memory map is a final
 * same-document fallback; it is never presented as durable storage.
 */
(() => {
  "use strict";
  const memory = new Map();
  let lastBackend = "unavailable";
  const nativeStore = name => {
    try { return window[name] || null; } catch (_) { return null; }
  };
  function getItem(key) {
    const name = String(key);
    if (memory.has(name)) return memory.get(name);
    const session = nativeStore("sessionStorage");
    try {
      const value = session && session.getItem(name);
      if (value !== null && value !== undefined) return value;
    } catch (_) {}
    const local = nativeStore("localStorage");
    try {
      const value = local && local.getItem(name);
      if (value !== null && value !== undefined) return value;
    } catch (_) {}
    return null;
  }
  function setItem(key, value) {
    const name = String(key), content = String(value);
    const local = nativeStore("localStorage");
    try {
      if (local) {
        local.setItem(name, content);
        const session = nativeStore("sessionStorage");
        try { session && session.removeItem(name); } catch (_) {}
        memory.delete(name);
        lastBackend = "localStorage";
        return true;
      }
    } catch (_) {}
    const session = nativeStore("sessionStorage");
    try {
      if (session) {
        session.setItem(name, content);
        memory.delete(name);
        lastBackend = "sessionStorage";
        return true;
      }
    } catch (_) {}
    memory.set(name, content);
    lastBackend = "memory";
    return false;
  }
  function removeItem(key) {
    const name = String(key);
    memory.delete(name);
    const local = nativeStore("localStorage"), session = nativeStore("sessionStorage");
    try { local && local.removeItem(name); } catch (_) {}
    try { session && session.removeItem(name); } catch (_) {}
  }
  function persistentBackend() {
    const key = "__udbhava_storage_probe__";
    const local = nativeStore("localStorage");
    try {
      if (local) { local.setItem(key, "1"); local.removeItem(key); return "localStorage"; }
    } catch (_) {}
    const session = nativeStore("sessionStorage");
    try {
      if (session) { session.setItem(key, "1"); session.removeItem(key); return "sessionStorage"; }
    } catch (_) {}
    return "";
  }
  window.ExamGuruBrowserMemory = Object.freeze({
    getItem, setItem, removeItem,
    persistentBackend,
    getMode: () => lastBackend
  });
})();