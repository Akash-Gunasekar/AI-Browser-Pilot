import { runAgent } from "./agent.js";
import { DEFAULT_MODEL } from "./llm.js";

const $ = (id) => document.getElementById(id);
let cfg = { provider: "anthropic", keys: {}, models: {}, confirm: false, trusted: false };
let abort = null;

// ---------- settings ----------
async function load() {
  cfg = { ...cfg, ...(await chrome.storage.local.get(["provider", "keys", "models", "confirm", "trusted"])) };
  cfg.keys ||= {}; cfg.models ||= {};
  $("provider").value = cfg.provider;
  $("confirm").checked = !!cfg.confirm;
  $("trusted").checked = !!cfg.trusted;
  showProvider();
  if (!cfg.keys[cfg.provider]) $("settings").hidden = false; // first run: open settings
}
function showProvider() {
  const p = $("provider").value;
  $("key").value = cfg.keys[p] || "";
  $("model").value = cfg.models[p] || DEFAULT_MODEL[p];
}
$("gear").onclick = () => ($("settings").hidden = !$("settings").hidden);
$("provider").onchange = showProvider;
$("save").onclick = async () => {
  // permission prompt must be the first await so it counts as a user gesture
  if ($("trusted").checked && !(await chrome.permissions.request({ permissions: ["debugger"] }))) $("trusted").checked = false;
  const p = $("provider").value;
  cfg.provider = p; cfg.keys[p] = $("key").value.trim(); cfg.models[p] = $("model").value.trim() || DEFAULT_MODEL[p];
  cfg.confirm = $("confirm").checked; cfg.trusted = $("trusted").checked;
  await chrome.storage.local.set({ provider: p, keys: cfg.keys, models: cfg.models, confirm: cfg.confirm, trusted: cfg.trusted });
  $("settings").hidden = true;
};
$("wipe").onclick = async () => {
  delete cfg.keys[$("provider").value]; $("key").value = "";
  await chrome.storage.local.set({ keys: cfg.keys });
};

// ---------- log ----------
function log(kind, text) {
  $("log").querySelector(".empty")?.remove();
  const d = document.createElement("div");
  d.className = `msg ${kind}`; d.textContent = text;
  $("log").append(d); $("log").scrollTop = 1e9;
}

function confirmAction(text) {
  if (!$("confirm").checked) return Promise.resolve(true);
  $("askText").textContent = text; $("ask").hidden = false;
  return new Promise((res) => {
    const end = (v) => { $("ask").hidden = true; res(v); };
    $("yes").onclick = () => end(true); $("no").onclick = () => end(false);
  });
}

// ---------- run ----------
$("run").onclick = async () => {
  const goal = $("goal").value.trim();
  const p = $("provider").value, apiKey = cfg.keys[p];
  if (!goal) return;
  if (!apiKey) { $("settings").hidden = false; return log("err", "Add your API key in settings first."); }

  // must be requested inside the click; grants the agent access to pages you point it at
  if (!(await chrome.permissions.request({ origins: ["<all_urls>"] })))
    return log("err", "Site access was not granted, so I can't operate pages.");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url || "")) return log("err", "Open a normal http(s) page first (browser pages are off-limits).");

  log("user", goal); $("goal").value = "";
  abort = new AbortController();
  $("run").hidden = true; $("stop").hidden = false;
  try {
    await runAgent({
      cfg: { provider: p, apiKey, model: cfg.models[p] || DEFAULT_MODEL[p],
        trusted: cfg.trusted && (await chrome.permissions.contains({ permissions: ["debugger"] })) },
      goal, tab, ui: { log, confirm: confirmAction, signal: abort.signal },
    });
  } catch (e) {
    log("err", e.name === "AbortError" ? "Stopped" : e.message);
  } finally {
    $("run").hidden = false; $("stop").hidden = true; $("ask").hidden = true; abort = null;
  }
};
$("stop").onclick = () => abort?.abort();
$("goal").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("run").click(); } });

load();
