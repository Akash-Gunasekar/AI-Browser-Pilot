// Shared storage layer for the side panel and the background runner (ES module).
// Settings + conversations + workflows + schedules live in chrome.storage.local.
// API keys live in chrome.storage.session (gone when the browser closes) or, if the user
// chose "encrypted", as AES-GCM ciphertext in chrome.storage.local (unlocked per browser session).

export const DEFAULTS = {
  provider: "anthropic",                       // "anthropic" | "openai" | "local" (OpenAI-compatible, e.g. Ollama)
  models: { anthropic: "claude-sonnet-5-5", openai: "gpt-4o", local: "llama3.1" },
  baseUrl: "http://localhost:11434/v1",        // used by provider "local" (or an org gateway for "openai")
  confirmAll: false,                           // ask before every click / type / navigate
  trusted: false,                              // CDP trusted input (needs optional "debugger" permission)
  guard: true,                                 // second model check on risky actions
  maxSteps: 25,
  maxTokens: 400000,                           // hard cap per run (input + output tokens)
  maxCost: 0,                                  // hard cap per run in dollars; 0 = off (needs prices)
  prices: {},                                  // { "<model>": { in: $/1M tokens, out: $/1M tokens } } set by the user
  keyMode: "session",                          // "session" | "encrypted"
  sites: { allow: [], block: [] },             // user lists, one host pattern each ("example.com", "*.corp.com")
  memoryTurns: 10,                             // conversation buffer window (turns)
};

const L = chrome.storage.local, S = chrome.storage.session;
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export { uid };

// ---------- settings ----------
export async function getSettings() {
  const { settings = {} } = await L.get("settings");
  return { ...DEFAULTS, ...settings, models: { ...DEFAULTS.models, ...settings.models }, sites: { ...DEFAULTS.sites, ...settings.sites } };
}
export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await L.set({ settings: next });
  return next;
}
// Organisation policy (chrome.storage.managed, see managed_schema.json). {} when unmanaged.
export async function getManaged() {
  try { return (await chrome.storage.managed.get(null)) || {}; } catch { return {}; }
}

// ---------- API keys ----------
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derive(pass, salt) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function encryptText(text, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await derive(pass, salt), enc.encode(text));
  return { salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}
export async function decryptText(box, pass) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, await derive(pass, unb64(box.salt)), unb64(box.ct));
  return dec.decode(pt);
}

/** Save a key. mode "session": memory-only for this browser session. mode "encrypted": needs a passphrase. */
export async function setKey(provider, key, mode = "session", passphrase = "") {
  const { keys = {} } = await S.get("keys");
  keys[provider] = key;
  await S.set({ keys });
  const { keysEnc = {} } = await L.get("keysEnc");
  if (mode === "encrypted") {
    if (!passphrase) throw new Error("A passphrase is required for encrypted storage.");
    keysEnc[provider] = await encryptText(key, passphrase);
  } else delete keysEnc[provider];
  await L.set({ keysEnc });
  await saveSettings({ keyMode: mode });
}
/** "ready" (usable now) | "locked" (encrypted, passphrase needed) | "missing" */
export async function keyState(provider) {
  if (provider === "local") return "ready";
  const { keys = {} } = await S.get("keys");
  if (keys[provider]) return "ready";
  const { keysEnc = {} } = await L.get("keysEnc");
  return keysEnc[provider] ? "locked" : "missing";
}
/** Decrypt every stored key into the session. Returns false on a wrong passphrase. */
export async function unlock(passphrase) {
  const { keysEnc = {} } = await L.get("keysEnc");
  const { keys = {} } = await S.get("keys");
  try {
    for (const [p, box] of Object.entries(keysEnc)) keys[p] = await decryptText(box, passphrase);
  } catch { return false; }
  await S.set({ keys });
  return true;
}
export async function getKey(provider) {
  if (provider === "local") return "";
  return ((await S.get("keys")).keys || {})[provider] || "";
}
export async function clearKey(provider) {
  const { keys = {} } = await S.get("keys"); delete keys[provider]; await S.set({ keys });
  const { keysEnc = {} } = await L.get("keysEnc"); delete keysEnc[provider]; await L.set({ keysEnc });
}

// ---------- conversations (index + one record each) ----------
// conv = { id, title, ts, provider, model, log: [entry], memory: [{user, assistant}], usage: {in, out, cost} }
export async function listConvs() {
  const { convIndex = [] } = await L.get("convIndex");
  return convIndex.sort((a, b) => b.ts - a.ts);
}
export async function getConv(id) { return (await L.get("conv:" + id))["conv:" + id] || null; }
export async function saveConv(conv) {
  conv.ts = Date.now();
  await L.set({ ["conv:" + conv.id]: conv });
  const { convIndex = [] } = await L.get("convIndex");
  const row = { id: conv.id, title: conv.title, ts: conv.ts, provider: conv.provider, model: conv.model, turns: conv.memory.length, usage: conv.usage };
  const i = convIndex.findIndex((c) => c.id === conv.id);
  if (i >= 0) convIndex[i] = row; else convIndex.push(row);
  await L.set({ convIndex });
}
export function newConv(provider = "", model = "") {
  return { id: uid(), title: "New chat", ts: Date.now(), provider, model, log: [], memory: [], usage: { inTokens: 0, outTokens: 0, cost: null } };
}
export async function deleteConv(id) {
  await L.remove("conv:" + id);
  const { convIndex = [] } = await L.get("convIndex");
  await L.set({ convIndex: convIndex.filter((c) => c.id !== id) });
}

// ---------- saved workflows & schedules ----------
// workflow = { id, name, goal, trace: [string], ts }     (goal may contain {{placeholders}} the UI asks for)
// schedule = { id, name, goal, startUrl, everyMin, enabled, lastRun }
const listOf = (key) => async () => (await L.get(key))[key] || [];
const putIn = (key) => async (item) => {
  const all = await listOf(key)();
  item.id ||= uid();
  const i = all.findIndex((x) => x.id === item.id);
  if (i >= 0) all[i] = item; else all.push(item);
  await L.set({ [key]: all });
  return item;
};
const delFrom = (key) => async (id) => L.set({ [key]: (await listOf(key)()).filter((x) => x.id !== id) });
export const listWorkflows = listOf("workflows"), saveWorkflow = putIn("workflows"), deleteWorkflow = delFrom("workflows");
export const listSchedules = listOf("schedules"), saveSchedule = putIn("schedules"), deleteSchedule = delFrom("schedules");

// ---------- per-site "always allow" decisions made from the permission prompt ----------
export async function getAlwaysSites() { return (await L.get("alwaysSites")).alwaysSites || []; }
export async function addAlwaysSite(host) { const a = await getAlwaysSites(); if (!a.includes(host)) await L.set({ alwaysSites: [...a, host] }); }
export async function removeAlwaysSite(host) { await L.set({ alwaysSites: (await getAlwaysSites()).filter((h) => h !== host) }); }
