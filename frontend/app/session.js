const storage = "bachat.access.v1";

export function access() {
  try { return JSON.parse(sessionStorage.getItem(storage)) || {}; }
  catch { return {}; }
}

export function enter(mode, value = "", section = "") {
  sessionStorage.setItem(storage, JSON.stringify({mode, value}));
  if (location.pathname === "/app") location.reload();
  else location.assign(section ? "/app#" + encodeURIComponent(section) : "/app");
}

export function request(path, options = {}) {
  const {mode, value} = access();
  const headers = new Headers(options.headers);
  if (mode === "live") headers.set("X-Access-Code", value);
  if (mode === "byok") headers.set("X-Sarvam-Api-Key", value);
  return fetch(path, {...options, headers, cache: "no-store"});
}
