// AI Browser Pilot side panel: a thin UI over the port protocol in docs/ENGINE_PROTOCOL.md.
import * as store from "./store.js";
import { renderMarkdown } from "./markdown.js";

const $ = (id) => document.getElementById(id);
const h = (tag, a = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "html") e.innerHTML = v; // only ever static icon markup
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c);
  return e;
};

// ---------- icons (16px, stroke) ----------
const P = {
  read: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  click: '<path d="M4.5 2.5l7 5.2-3.2.7 1.9 3.3-1.5.9-1.9-3.3-2.3 2.2z"/>',
  type: '<rect x="1.5" y="4" width="13" height="8" rx="1.5"/><path d="M4 7h.01M6.7 7h.01M9.3 7h.01M12 7h.01M5 9.8h6"/>',
  key: '<rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><path d="M5.8 9.8L8 6.3l2.2 3.5"/>',
  scroll: '<path d="M8 2v12M4.5 5.5L8 2l3.5 3.5M4.5 10.5L8 14l3.5-3.5"/>',
  navigate: '<circle cx="8" cy="8" r="6"/><path d="M10.6 5.4L9 9 5.4 10.6 7 7z"/>',
  tabs: '<rect x="1.5" y="5" width="13" height="8.5" rx="1.5"/><path d="M4.5 5V2.8h4V5"/>',
  screenshot: '<path d="M2 5.5h2.5L5.5 4h5l1 1.5H14v7H2z"/><circle cx="8" cy="9" r="2.3"/>',
  wait: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.2 1.4"/>',
  ask: '<circle cx="8" cy="8" r="6"/><path d="M6.2 6.3a1.8 1.8 0 113 1.3c-.6.5-1.2.8-1.2 1.6M8 11.2h.01"/>',
  file: '<path d="M4 1.5h5l3.5 3.5v9.5H4z"/><path d="M9 1.5V5h3.5"/>',
  shield: '<path d="M8 1.5l5 2v4c0 3-2 5.5-5 7-3-1.5-5-4-5-7v-4z"/><path d="M5.8 8l1.6 1.6L10.3 6.5"/>',
  clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.2 1.4"/>',
  flow: '<circle cx="4" cy="4" r="1.8"/><circle cx="12" cy="12" r="1.8"/><path d="M5.8 4H9a2 2 0 012 2v4.2"/>',
  gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/>',
  plus: '<path d="M8 3v10M3 8h10"/>', x: '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>',
  download: '<path d="M8 2v8M4.5 7L8 10.5 11.5 7M2.5 13.5h11"/>',
  braces: '<path d="M6 2.5C4.5 2.5 4.5 4 4.5 5s-.5 3-2 3c1.5 0 2 2 2 3s0 2.5 1.5 2.5M10 2.5c1.5 0 1.5 1.5 1.5 2.5s.5 3 2 3c-1.5 0-2 2-2 3s0 2.5-1.5 2.5"/>',
  replay: '<path d="M3 8a5 5 0 105-5H4.5"/><path d="M6.5 1L4 3l2.5 2.2"/>',
  bookmark: '<path d="M4 2h8v12l-4-3-4 3z"/>',
  clip: '<path d="M12.5 7.5l-4.7 4.7a2.8 2.8 0 01-4-4l5-5a1.9 1.9 0 112.7 2.7L6.5 11a1 1 0 01-1.4-1.4L9.5 5.2"/>',
  mic: '<rect x="6" y="1.5" width="4" height="8" rx="2"/><path d="M3.5 7.5a4.5 4.5 0 009 0M8 12v2.5"/>',
  send: '<path d="M8 13V3M3.5 7.5L8 3l4.5 4.5" stroke-width="2"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/>',
  chev: '<path d="M6 3.5L10.5 8 6 12.5"/>', check: '<path d="M3 8.5l3.2 3.2L13 4.8"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>',
  play: '<path d="M5 3l8 5-8 5z" fill="currentColor"/>',
  pencil: '<path d="M2.5 13.5l.7-3L11 2.7l2.3 2.3-7.8 7.8z"/>',
};
const ic = (n, cls = "") => `<svg class="i ${cls}" viewBox="0 0 16 16" aria-hidden="true">${P[n] || P.read}</svg>`;

// ---------- state ----------
const st = { convId: null, conv: null, run: null, settings: null, managed: {}, keyState: "missing", awaiting: false, resync: false, atts: [], replaying: false };
const ACTIVE = ["running", "paused", "waiting"];
const active = () => ACTIVE.includes(st.run?.status);
const kfmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "k" : String(n || 0));
const PROV = { anthropic: "Anthropic", openai: "OpenAI", local: "Local" };

let toastTimer;
function toast(text) {
  const t = $("toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 4500);
}

// ---------- modal dialog (confirm / text prompt) ----------
function ask({ title, text = "", input = false, type = "text", value = "", ok = "OK", danger = false }) {
  return new Promise((res) => {
    $("dlgTitle").textContent = title; $("dlgText").textContent = text; $("dlgText").hidden = !text;
    const i = $("dlgInput"); i.hidden = !input; i.type = type; i.value = value; i.setAttribute("aria-label", title);
    const okb = $("dlgOk"); okb.textContent = ok; okb.className = "btn " + (danger ? "danger" : "primary");
    $("dlg").onclose = () => res($("dlg").returnValue === "ok" ? (input ? i.value.trim() || null : true) : null);
    $("dlgCancel").onclick = () => $("dlg").close("cancel");
    $("dlg").returnValue = "";
    $("dlg").showModal();
    (input ? i : okb).focus();
  });
}

// ---------- port to the background runner ----------
let port = null, retry = 0;
function connect() {
  try { port = chrome.runtime.connect({ name: "pilot" }); } catch { return later(); }
  port.onMessage.addListener((m) => { retry = 0; $("offline").hidden = true; onMsg(m); });
  port.onDisconnect.addListener(() => { port = null; st.resync = true; $("offline").hidden = false; later(); });
  send({ t: "snapshot" });
}
const later = () => setTimeout(connect, Math.min(300 * 2 ** retry++, 5000));
function send(m) {
  if (!port) { toast("Not connected to the background worker yet. Retrying..."); return false; }
  try { port.postMessage(m); return true; } catch { return false; }
}

async function onMsg(m) {
  const adopt = (id) => {
    if (id && st.convId == null && st.awaiting) { st.awaiting = false; setConv({ id, title: "New chat", log: [] }); }
  };
  switch (m.t) {
    case "snapshot":
      st.run = m.run; st.keyState = m.keyState || st.keyState;
      renderKeyState();
      if (m.run?.convId && (m.run.convId !== st.convId || st.resync) && !st.replaying) { st.resync = false; await loadConv(m.run.convId); }
      st.resync = false;
      for (const el of [...$("prompts").children]) el.remove();
      if (m.prompt) showPrompt(m.prompt);
      renderRun();
      break;
    case "conv":
      adopt(m.conv?.id);
      if (m.conv?.id === st.convId && st.conv) { st.conv.title = m.conv.title; renderBar(); }
      if (!$("dHistory").hidden) renderHistory();
      break;
    case "entry":
      adopt(m.convId);
      if (m.convId !== st.convId || !st.conv) break;
      if (st.conv.log.some((e) => e.id === m.entry.id)) break;
      st.conv.log.push(m.entry);
      if (!st.replaying) addEntry(m.entry);
      renderBar();
      break;
    case "patch": {
      if (m.convId !== st.convId || !st.conv) break;
      const e = st.conv.log.find((x) => x.id === m.id);
      if (e) Object.assign(e, m.patch);
      if (!st.replaying) patchRow(m.id);
      break;
    }
    case "status":
      adopt(m.convId);
      st.run = { convId: m.convId, status: m.status, step: m.step, maxSteps: m.maxSteps, usage: m.usage, activity: m.activity };
      if (st.conv && m.convId === st.convId && m.usage) st.conv.usage = m.usage;
      renderRun();
      break;
    case "prompt": showPrompt(m.prompt); break;
    case "promptClosed": $("prompts").querySelector(`[data-pid="${CSS.escape(m.id)}"]`)?.remove(); break;
    case "error": toast(m.text || "Something went wrong."); st.awaiting = false; break;
  }
}

// ---------- log rendering ----------
const stage = $("stage"), logEl = $("log");
const rows = new Map(); // tool entry id -> row element
const nearBottom = () => stage.scrollHeight - stage.scrollTop - stage.clientHeight < 80;
const toBottom = () => { stage.scrollTop = stage.scrollHeight; $("jump").hidden = true; };
stage.addEventListener("scroll", () => { if (nearBottom()) $("jump").hidden = true; }, { passive: true });
$("jump").onclick = toBottom;

function clearLog() { logEl.replaceChildren(); rows.clear(); syncEmpty(); }
function syncEmpty() { $("empty").hidden = logEl.childElementCount > 0 || st.replaying; }

function resultText(r) { return r == null ? "" : typeof r === "string" ? r : JSON.stringify(r, null, 2); }
function toolBody(e) {
  const kids = [];
  const args = e.args && typeof e.args === "object" ? Object.entries(e.args) : [];
  if (args.length) kids.push(h("dl", { class: "kv" }, args.flatMap(([k, v]) => [h("dt", { text: k }), h("dd", { text: typeof v === "string" ? v : JSON.stringify(v) })])));
  if (e.url) kids.push(h("div", { class: "url", text: e.url }));
  if (e.risk) kids.push(h("div", { class: "risk", text: "Flagged: " + e.risk }));
  const r = resultText(e.result);
  if (r) {
    const pre = h("pre", { class: "res", text: r.length > 20000 ? r.slice(0, 20000) + "\n... (truncated)" : r });
    kids.push(pre);
    if (r.length > 280 || r.split("\n").length > 6) {
      const b = h("button", { class: "more", type: "button", text: "Show more", "aria-expanded": "false", onclick: () => {
        const full = pre.classList.toggle("full");
        b.textContent = full ? "Show less" : "Show more"; b.setAttribute("aria-expanded", String(full));
      } });
      kids.push(b);
    }
  }
  if (typeof e.thumb === "string" && e.thumb.startsWith("data:image/")) kids.push(h("img", { class: "thumb", src: e.thumb, alt: "Screenshot taken by the agent", loading: "lazy" }));
  if (!kids.length) kids.push(h("div", { class: "url", text: "No details." }));
  return kids;
}
function toolRow(e) {
  const head = h("button", { class: "tool-head", type: "button", "aria-expanded": "false" });
  const body = h("div", { class: "tool-body", hidden: true });
  const row = h("div", { class: "tool" }, head, body);
  row._e = e;
  row._paint = () => {
    const e = row._e, open = !body.hidden;
    row.dataset.status = e.status || "running";
    const bad = ["error", "blocked", "denied"].includes(e.status);
    const state = e.status === "running" || !e.status ? h("span", { class: "st" }, h("span", { class: "spin" })) : e.status === "ok" ? h("span", { class: "st ok", html: ic("check") }) : null;
    head.replaceChildren(...[
      h("span", { class: "ico", html: ic(e.icon) }),
      h("span", { class: "txt" }, h("span", { class: "lbl", text: e.label || e.name || "Action" }), e.detail ? h("span", { class: "det", text: e.detail }) : null),
      e.page?.host ? h("span", { class: "host", text: e.page.host, title: e.page.title || e.page.host }) : null,
      e.risk && !bad ? h("span", { class: "badge blocked", text: "flagged" }) : null,
      bad ? h("span", { class: `badge ${e.status}`, text: e.status }) : state,
      h("span", { class: "chev", html: ic("chev") }),
    ].filter(Boolean));
    head.setAttribute("aria-label", `${e.label || e.name}, ${e.status || "running"}`);
    head.setAttribute("aria-expanded", String(open));
    if (open) body.replaceChildren(...toolBody(e));
  };
  head.onclick = () => { body.hidden = !body.hidden; row._paint(); };
  row._paint();
  return row;
}
function newGroup() {
  const head = h("button", { class: "steps-head", type: "button", "aria-expanded": "true" });
  const g = h("div", { class: "steps" }, head);
  head.onclick = () => { g.classList.toggle("collapsed"); g.dataset.user = "1"; paintGroup(g); };
  return g;
}
function paintGroup(g) {
  const tools = g.querySelectorAll(".tool"), run = [...tools].reverse().find((t) => t.dataset.status === "running");
  const head = g.firstElementChild, open = !g.classList.contains("collapsed");
  head.setAttribute("aria-expanded", String(open));
  head.replaceChildren(h("span", { class: "chev", html: ic("chev") }), h("span", { class: "sum", text: `${tools.length} step${tools.length === 1 ? "" : "s"}${run ? " · " + (run._e.label || "working") : ""}` }));
  head.setAttribute("aria-label", `${tools.length} steps, ${open ? "expanded" : "collapsed"}`);
}
function fmtUsage(u) {
  if (!u) return "";
  const t = (u.inTokens || 0) + (u.outTokens || 0);
  return t ? `${kfmt(t)} tokens${u.cost != null ? " · $" + Number(u.cost).toFixed(4) : ""}` : "";
}
function entryNode(e) {
  switch (e.k) {
    case "user": return h("div", { class: "msg-user" }, h("span", { text: e.text }), e.attachments?.length ? h("div", {}, e.attachments.map((n) => h("span", { class: "att", text: n }))) : null);
    case "assistant": return h("div", { class: "msg-ai" }, renderMarkdown(e.text));
    case "done": return h("div", { class: "msg-ai done" }, renderMarkdown(e.text), fmtUsage(e.usage) ? h("div", { class: "usage", text: fmtUsage(e.usage) }) : null);
    case "notice": return h("div", { class: `notice-line ${e.level || "info"}`, role: e.level === "error" ? "alert" : null, text: e.text });
    default: return null;
  }
}
function addEntry(e, { replay = false } = {}) {
  if (e.k === "tool" && rows.has(e.id)) return patchRow(e.id);
  const stick = nearBottom();
  if (e.k === "tool") {
    let g = logEl.lastElementChild;
    if (!g?.classList.contains("steps")) logEl.append((g = newGroup()));
    const row = toolRow(replay ? { ...e, status: "running", result: undefined } : e);
    rows.set(e.id, row);
    g.append(row);
    paintGroup(g);
    if (replay) setTimeout(() => { if (rows.get(e.id) === row) { row._e = e; row._paint(); paintGroup(g); } }, 450);
  } else {
    const n = entryNode(e);
    if (!n) return;
    const g = logEl.lastElementChild;
    if (g?.classList.contains("steps") && !g.dataset.user) { g.classList.add("collapsed"); paintGroup(g); }
    logEl.append(n);
  }
  syncEmpty();
  if (stick || e.k === "user") toBottom(); else $("jump").hidden = false;
}
function patchRow(id) {
  const row = rows.get(id);
  if (!row) return;
  const stick = nearBottom();
  row._e = st.conv?.log.find((x) => x.id === id) || row._e;
  row._paint();
  paintGroup(row.parentElement);
  if (stick) toBottom();
}
function renderConv(conv) {
  clearLog();
  const frag = [];
  for (const e of conv?.log || []) addEntry(e);
  toBottom();
  const g = logEl.lastElementChild;
  if (g?.classList.contains("steps") && !active()) { g.classList.add("collapsed"); paintGroup(g); }
  void frag;
}
function setConv(conv) {
  st.conv = conv; st.convId = conv?.id ?? null;
  chrome.storage.local.set({ lastConvId: st.convId });
  renderBar(); renderRun();
}
async function loadConv(id) {
  const c = await store.getConv(id);
  if (!c) { toast("That conversation no longer exists."); if (st.convId === id) newChat(); return; }
  endReplay(false);
  setConv(c);
  renderConv(c);
}
function newChat() {
  endReplay(false);
  st.awaiting = false;
  setConv(null);
  clearLog();
}

// ---------- header / bars / status ----------
function effective() {
  const s = st.settings || {}, m = st.managed || {};
  const provider = m.provider ?? s.provider ?? "anthropic";
  return { provider, model: m.model ?? s.models?.[provider] ?? "" };
}
function renderBar() {
  const n = st.settings?.memoryTurns ?? 10;
  $("memHint").textContent = n > 0 ? `Remembers last ${n} turns` + (st.convId ? "" : " · new chat") : "Memory off";
  const has = !!st.conv?.log.length;
  for (const id of ["bExportMd", "bExportJson", "bSaveFlow"]) $(id).disabled = !has;
  $("bReplay").disabled = !has || active();
}
function renderRun() {
  const run = st.run, act = active(), dis = !!st.managed.disabled;
  $("panic").hidden = !act;
  $("bPause").hidden = !act;
  $("bPause").textContent = run?.status === "paused" ? "Resume" : "Pause";
  $("interrupted").hidden = run?.status !== "interrupted";
  $("blocked").hidden = !dis;
  const b = $("bSend");
  b.classList.toggle("stop", act);
  b.innerHTML = ic(act ? "stop" : "send");
  b.setAttribute("aria-label", act ? "Stop" : "Send"); b.title = act ? "Stop" : "Send";
  b.disabled = dis || (!act && !$("goal").value.trim());
  $("goal").disabled = dis;
  $("goal").placeholder = dis ? "Disabled by your organization" : act ? "Running... you can type your next message" : "Tell me what to do on this page...";
  const { provider, model } = effective();
  const u = run?.usage || st.conv?.usage;
  const parts = [PROV[provider] || provider, model];
  if (act) parts.push(`step ${run.step ?? 0}/${run.maxSteps ?? "?"}`);
  const tok = fmtUsage(u);
  if (tok) parts.push(tok);
  const s = $("status");
  s.replaceChildren(parts.join(" · "));
  if (act && run.activity) s.append(" · ", h("span", { class: "act", text: run.activity }));
  renderBar();
}
function renderKeyState() {
  const u = $("unlock");
  u.hidden = st.keyState !== "locked";
  if (!u.hidden && !u.childElementCount) u.append(...unlockForm());
  if (u.hidden) u.replaceChildren();
  if (!$("dSettings").hidden) renderSettingsKey();
}
function unlockForm() {
  const msg = h("span", { text: "Your API key is locked. Enter your passphrase." });
  const inp = h("input", { type: "password", autocomplete: "off", "aria-label": "Passphrase", placeholder: "Passphrase" });
  const go = async () => {
    if (await store.unlock(inp.value)) { toast("Unlocked for this browser session."); await refreshKeyState(); }
    else { msg.textContent = "Wrong passphrase. Try again."; inp.select(); }
  };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
  return [msg, inp, h("button", { class: "btn small primary", type: "button", text: "Unlock", onclick: go })];
}
async function refreshKeyState() {
  st.settings = await store.getSettings();
  st.keyState = await store.keyState(effective().provider);
  renderKeyState();
}

// ---------- composer ----------
const goal = $("goal");
function grow() { goal.style.height = "auto"; goal.style.height = Math.min(goal.scrollHeight, 160) + "px"; $("bSend").disabled = !!st.managed.disabled || (!active() && !goal.value.trim()); }
goal.addEventListener("input", grow);
goal.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!active()) $("composer").requestSubmit(); }
});
$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  if (active()) send({ t: "stop" });
  else startRun({ goal: goal.value.trim() });
});
$("bPause").onclick = () => send({ t: st.run?.status === "paused" ? "resume" : "pause" });
$("panic").onclick = () => send({ t: "panic" });
$("bResume").onclick = () => send({ t: "resume" });

const EXAMPLES = [
  "Summarize this page in five bullet points",
  "Find the pricing on this site and compare the plans in a table",
  "Fill in the contact form with placeholder text, but do not submit it",
  "List every link in the main navigation and what it leads to",
];
for (const ex of EXAMPLES) $("chips").append(h("button", { type: "button", text: ex, onclick: () => { goal.value = ex; grow(); goal.focus(); } }));

// attachments
const MAX_ATT = 4 * 1024 * 1024;
$("bAttach").onclick = () => $("file").click();
$("file").onchange = () => {
  for (const f of $("file").files) {
    if (f.size > MAX_ATT) toast(`"${f.name}" is larger than 4 MB and was skipped.`);
    else st.atts.push(f);
  }
  $("file").value = "";
  renderAtts();
};
function renderAtts() {
  $("atts").replaceChildren(...st.atts.map((f, i) => h("span", { class: "attchip" }, h("span", { text: f.name, title: f.name }), h("button", { type: "button", "aria-label": `Remove ${f.name}`, html: ic("x"), onclick: () => { st.atts.splice(i, 1); renderAtts(); } }))));
}
async function b64(file) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}

// voice: Chrome cannot show the microphone prompt inside a side panel, so the first use opens a small window
// (mic.html) where Chrome asks, the user taps Allow, and the answer is remembered for the extension.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
async function micState() {
  try { return (await navigator.permissions.query({ name: "microphone" })).state; } catch { return "prompt"; }
}
async function askMicPermission() {
  toast("Chrome needs your OK to use the microphone. Allow it in the window that just opened, then press the mic again.");
  await chrome.windows.create({ url: chrome.runtime.getURL("mic.html"), type: "popup", width: 460, height: 430 });
}
chrome.runtime.onMessage.addListener((m) => { if (m?.t === "mic-granted") { toast("Microphone is ready. Press the mic and speak."); } });
function startListening() {
  try {
    rec = new SR();
    rec.interimResults = true; rec.lang = navigator.language || "en-US";
    const base = goal.value ? goal.value + " " : "";
    rec.onresult = (e) => { goal.value = base + [...e.results].map((r) => r[0].transcript).join(""); grow(); };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") askMicPermission();
      else toast(e.error === "no-speech" ? "I didn't hear anything. Press the mic and try again." : `Voice input failed (${e.error}).`);
    };
    rec.onend = () => { rec = null; $("bMic").classList.remove("on"); $("bMic").setAttribute("aria-pressed", "false"); };
    rec.start();
    $("bMic").classList.add("on"); $("bMic").setAttribute("aria-pressed", "true");
  } catch { rec = null; toast("Could not start voice input."); }
}
$("bMic").onclick = async () => {
  if (rec) return rec.stop();
  if (!SR) return toast("Voice input is not available in this browser. Please type instead.");
  if ((await micState()) !== "granted") return askMicPermission();
  startListening();
};

// ---------- start a run (click handler: permission request must be the first await) ----------
async function startRun({ goal: text, hint, fresh = false }) {
  if (!text || st.managed.disabled) return;
  const ALL = { origins: ["<all_urls>"] };
  if (!(await chrome.permissions.contains(ALL))) {
    if (!(await chrome.permissions.request(ALL))) return toast("I need permission to work on web pages. You can grant it again when you press Send.");
  }
  const s = await store.getSettings();
  st.settings = s;
  const ks = await store.keyState(effective().provider);
  st.keyState = ks; renderKeyState();
  if (ks === "missing") { toast("Add your API key first."); return openDrawer("dSettings", $("bSettings")); }
  if (ks === "locked") return toast("Unlock your API key with your passphrase first.");
  let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return toast("No active tab in this window.");
  if (!/^https?:\/\//i.test(tab.url || "")) { // new-tab / browser page / Web Store can't be scripted: start from a normal page and let the agent navigate
    tab = await chrome.tabs.update(tab.id, { url: "https://www.google.com/" });
    for (let i = 0; i < 40 && tab.status !== "complete"; i++) { await new Promise((r) => setTimeout(r, 250)); tab = await chrome.tabs.get(tab.id); }
  }
  let attachments;
  try { attachments = await Promise.all(st.atts.map(async (f) => ({ name: f.name, mime: f.type || "application/octet-stream", b64: await b64(f) }))); }
  catch { return toast("Could not read an attachment."); }
  if (fresh) newChat();
  const msg = { t: "start", convId: st.convId, goal: text, tabId: tab.id };
  if (hint) msg.hint = hint;
  if (attachments.length) msg.attachments = attachments;
  if (!send(msg)) return;
  st.awaiting = st.convId == null;
  goal.value = ""; st.atts = []; renderAtts(); grow();
}

// ---------- prompt cards ----------
const DEFAULT_OPTS = {
  confirm: [{ value: "allow", label: "Allow", style: "primary" }, { value: "deny", label: "Deny", style: "quiet" }],
  risk: [{ value: "allow", label: "Allow anyway", style: "danger" }, { value: "deny", label: "Deny", style: "primary" }],
  site: [{ value: "once", label: "Allow once", style: "primary" }, { value: "always", label: "Always allow", style: "quiet" }, { value: "deny", label: "Deny", style: "quiet" }],
  ask_user: [{ value: "continue", label: "I've done it, continue", style: "primary" }, { value: "cancel", label: "Cancel", style: "quiet" }],
};
function showPrompt(p) {
  if (!p || $("prompts").querySelector(`[data-pid="${CSS.escape(p.id)}"]`)) return;
  const kind = DEFAULT_OPTS[p.kind] ? p.kind : "confirm";
  const input = p.input ? h("input", { type: "text", placeholder: p.input.placeholder || "", "aria-label": p.input.placeholder || "Your reply" }) : null;
  const answer = (value) => { send({ t: "answer", id: p.id, value, ...(input ? { text: input.value } : {}) }); card.remove(); };
  const opts = p.options?.length ? p.options : DEFAULT_OPTS[kind];
  const card = h("div", { class: `pcard ${kind}`, "data-pid": p.id, role: "group", "aria-label": p.title || "Question" },
    h("h4", { text: (kind === "risk" ? "Risky action: " : "") + (p.title || "Confirm") }),
    p.text ? h("p", { text: p.text }) : null,
    p.detail ? h("div", { class: "detail", text: p.detail }) : null,
    input,
    h("div", { class: "row" }, opts.map((o) => h("button", { type: "button", class: `btn small ${o.style === "primary" ? "primary" : o.style === "danger" ? "danger" : "ghost"}`, text: o.label, onclick: () => answer(o.value) }))),
  );
  input?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); answer(opts[0].value); } });
  $("prompts").append(card);
}

// ---------- drawers ----------
let opener = null;
function openDrawer(id, from) {
  for (const d of document.querySelectorAll(".drawer")) d.hidden = d.id !== id;
  opener = from || opener;
  for (const el of document.querySelectorAll("body > :not(.drawer):not(dialog):not(script)")) el.inert = true;
  const d = $(id);
  if (id === "dHistory") renderHistory();
  if (id === "dFlows") renderFlows();
  if (id === "dSettings") loadSettingsForm();
  (d.querySelector("[data-close]"))?.focus();
}
function closeDrawers() {
  for (const d of document.querySelectorAll(".drawer")) d.hidden = true;
  for (const el of document.querySelectorAll("body > [inert]")) el.inert = false;
  opener?.focus();
}
for (const b of document.querySelectorAll("[data-close]")) b.onclick = closeDrawers;
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("dlg").open && document.querySelector(".drawer:not([hidden])")) closeDrawers(); });
$("bHistory").onclick = (e) => openDrawer("dHistory", e.currentTarget);
$("bFlows").onclick = (e) => openDrawer("dFlows", e.currentTarget);
$("bSettings").onclick = (e) => openDrawer("dSettings", e.currentTarget);
$("bNew").onclick = newChat;
$("hNew").onclick = () => { newChat(); closeDrawers(); goal.focus(); };

// ---------- history ----------
function relTime(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(ts).toLocaleDateString();
}
async function renderHistory() {
  const q = $("hSearch").value.trim().toLowerCase();
  const all = (await store.listConvs()).filter((c) => !q || (c.title || "").toLowerCase().includes(q));
  const ul = $("hList");
  ul.replaceChildren();
  if (!all.length) ul.append(h("li", { class: "hint", text: q ? "No conversations match." : "No conversations yet. Your chats will show up here." }));
  for (const c of all) {
    ul.append(h("li", { class: "li" + (c.id === st.convId ? " cur" : "") },
      h("button", { class: "open", type: "button", onclick: async () => { await loadConv(c.id); closeDrawers(); } },
        h("span", { class: "t", text: c.title || "Untitled" }),
        h("span", { class: "s", text: `${relTime(c.ts)} · ${c.turns ?? 0} turn${c.turns === 1 ? "" : "s"}` })),
      h("button", { class: "icon sm", type: "button", "aria-label": `Delete ${c.title || "conversation"}`, html: ic("trash"), onclick: async () => {
        if (!(await ask({ title: "Delete this conversation?", text: c.title || "", ok: "Delete", danger: true }))) return;
        await store.deleteConv(c.id);
        if (c.id === st.convId) newChat();
        renderHistory();
      } })));
  }
}
$("hSearch").addEventListener("input", renderHistory);

// ---------- per-conversation actions ----------
const iso = (t) => (t ? new Date(t).toISOString() : "");
function download(name, mime, text) {
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: mime })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const slug = () => ((st.conv?.title || "chat").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "chat") + "-" + new Date().toISOString().slice(0, 10);
const fence = (t) => "```\n" + String(t).replace(/```/g, "'''") + "\n```";
function toMarkdown(c) {
  const out = [`# ${c.title || "Conversation"}`, "", `- ID: ${c.id}`, `- Model: ${c.provider || ""} ${c.model || ""}`, `- Exported: ${new Date().toISOString()}`, ""];
  for (const e of c.log) {
    const t = iso(e.ts);
    if (e.k === "user") out.push(`## ${t} User`, "", e.text, e.attachments?.length ? `\nAttachments: ${e.attachments.join(", ")}` : "", "");
    else if (e.k === "assistant" || e.k === "done") out.push(`## ${t} Assistant${e.k === "done" ? " (final)" : ""}`, "", e.text, "");
    else if (e.k === "notice") out.push(`## ${t} Notice (${e.level})`, "", e.text, "");
    else if (e.k === "tool") {
      out.push(`## ${t} Action: ${e.label} [${e.status}]`, "", `- Tool: ${e.name}`);
      if (e.url) out.push(`- URL: ${e.url}`);
      if (e.risk) out.push(`- Risk flag: ${e.risk}`);
      if (e.args) out.push("- Arguments:", "", fence(JSON.stringify(e.args, null, 2)));
      if (e.result != null && e.result !== "") out.push("", "- Result:", "", fence(resultText(e.result)));
      out.push("");
    }
  }
  return out.join("\n");
}
$("bExportMd").onclick = () => st.conv && download(slug() + ".md", "text/markdown", toMarkdown(st.conv));
$("bExportJson").onclick = () => st.conv && download(slug() + ".json", "application/json", JSON.stringify({ schema: "ai-browser-pilot.audit/1", exportedAt: new Date().toISOString(), id: st.conv.id, title: st.conv.title, provider: st.conv.provider, model: st.conv.model, usage: st.conv.usage, log: st.conv.log.map((e) => ({ ...e, time: iso(e.ts) })) }, null, 2));
$("bSaveFlow").onclick = async () => {
  const c = st.conv, last = c && [...c.log].reverse().find((e) => e.k === "user");
  if (!last) return toast("There is no user message to save yet.");
  const name = await ask({ title: "Save as workflow", text: "Give this workflow a name. Use {{placeholders}} in the goal later to make it reusable.", input: true, value: c.title || "", ok: "Save" });
  if (!name) return;
  await store.saveWorkflow({ name, goal: last.text, trace: c.log.filter((e) => e.k === "tool").map((e) => e.label), ts: Date.now() });
  toast("Saved. Find it under Workflows.");
};
let replayTimer;
$("bReplay").onclick = () => {
  const log = st.conv?.log;
  if (!log?.length || active()) return;
  st.replaying = true; clearLog(); $("replayBar").hidden = false;
  let i = 0;
  const step = () => {
    if (i >= log.length) return endReplay(true);
    addEntry(log[i++], { replay: true });
    replayTimer = setTimeout(step, 600);
  };
  step();
};
$("bSkip").onclick = () => endReplay(true);
function endReplay(render) {
  clearTimeout(replayTimer);
  if (!st.replaying) return;
  st.replaying = false; $("replayBar").hidden = true;
  if (render) renderConv(st.conv);
}

// ---------- workflows & schedules ----------
const PH = /\{\{\s*([^{}]+?)\s*\}\}/g;
async function renderFlows() {
  const wl = await store.listWorkflows(), ul = $("wList");
  ul.replaceChildren();
  if (!wl.length) ul.append(h("li", { class: "hint", text: "No workflows yet. Open a finished conversation and use the bookmark button to save it." }));
  for (const w of wl) ul.append(workflowCard(w));
  const sl = await store.listSchedules(), su = $("sList");
  su.replaceChildren();
  if (!sl.length) su.append(h("li", { class: "hint", text: "No schedules yet." }));
  for (const s of sl) su.append(h("li", { class: "li wf card" },
    h("div", { class: "head" },
      h("span", { class: "nm", text: s.name }),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: !!s.enabled, "aria-label": `Enable ${s.name}`, onchange: async (e) => { await store.saveSchedule({ ...s, enabled: e.target.checked }); renderFlows(); } })),
      h("button", { class: "icon sm", type: "button", "aria-label": `Edit ${s.name}`, html: ic("pencil"), onclick: () => editSchedule(s) }),
      h("button", { class: "icon sm", type: "button", "aria-label": `Delete ${s.name}`, html: ic("trash"), onclick: async () => { if (await ask({ title: "Delete schedule?", text: s.name, ok: "Delete", danger: true })) { await store.deleteSchedule(s.id); renderFlows(); } } })),
    h("div", { class: "goal", text: s.goal }),
    h("div", { class: "hint", text: `Every ${s.everyMin} min${s.startUrl ? " · " + s.startUrl : ""}${s.lastRun ? " · last run " + relTime(s.lastRun) : ""}` })));
}
function workflowCard(w) {
  const card = h("li", { class: "card wf" });
  const view = () => {
    const names = [...new Set([...w.goal.matchAll(PH)].map((m) => m[1]))];
    const ph = h("div", { class: "ph", hidden: true });
    const inputs = names.map((n) => h("input", { type: "text", placeholder: n, "aria-label": n, class: "phin", "data-n": n }));
    const go = (vals) => {
      const g = w.goal.replace(PH, (_, n) => vals[n] ?? "");
      closeDrawers();
      startRun({ goal: g, hint: w.trace?.length ? "A previous run of this workflow took these steps: " + w.trace.join(" -> ") : undefined, fresh: true });
    };
    ph.append(...inputs.map((i) => h("label", { class: "hint", text: i.dataset.n }, i)), h("button", { class: "btn primary small", type: "button", text: "Start", onclick: () => { const v = {}; inputs.forEach((i) => (v[i.dataset.n] = i.value)); go(v); } }));
    card.replaceChildren(
      h("div", { class: "head" },
        h("span", { class: "nm", text: w.name }),
        h("button", { class: "btn small primary", type: "button", html: ic("play") + " Run", onclick: () => { if (names.length) { ph.hidden = !ph.hidden; inputs[0]?.focus(); } else go({}); } }),
        h("button", { class: "icon sm", type: "button", "aria-label": `Edit ${w.name}`, html: ic("pencil"), onclick: edit }),
        h("button", { class: "icon sm", type: "button", "aria-label": `Delete ${w.name}`, html: ic("trash"), onclick: async () => { if (await ask({ title: "Delete workflow?", text: w.name, ok: "Delete", danger: true })) { await store.deleteWorkflow(w.id); renderFlows(); } } })),
      h("div", { class: "goal", text: w.goal }),
      h("div", { class: "hint", text: `${w.trace?.length || 0} recorded step${w.trace?.length === 1 ? "" : "s"}` }),
      ph);
  };
  const edit = () => {
    const n = h("input", { value: w.name, "aria-label": "Workflow name" }), g = h("textarea", { rows: 3, "aria-label": "Goal" });
    g.value = w.goal;
    card.replaceChildren(h("div", { class: "form" },
      h("label", { text: "Name" }, n), h("label", { text: "Goal ({{placeholder}} asks for a value when run)" }, g),
      h("div", { class: "row" },
        h("button", { class: "btn primary small", type: "button", text: "Save", onclick: async () => { if (!n.value.trim() || !g.value.trim()) return; w = await store.saveWorkflow({ ...w, name: n.value.trim(), goal: g.value.trim() }); view(); } }),
        h("button", { class: "btn ghost small", type: "button", text: "Cancel", onclick: view }))));
    n.focus();
  };
  view();
  return card;
}
let editingSched = null;
function editSchedule(s) {
  editingSched = s;
  $("sFormTitle").textContent = s ? "Edit schedule" : "New schedule";
  $("sName").value = s?.name || ""; $("sGoal").value = s?.goal || ""; $("sUrl").value = s?.startUrl || ""; $("sEvery").value = s?.everyMin || 60; $("sOn").checked = s ? !!s.enabled : true;
  $("sCancel").hidden = !s;
  $("sName").focus();
}
$("sCancel").onclick = () => editSchedule(null);
$("sForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const every = Math.max(1, Math.round(Number($("sEvery").value) || 60));
  const url = $("sUrl").value.trim();
  if (url && !/^https?:\/\//i.test(url)) return toast("Start URL must begin with http:// or https://");
  await store.saveSchedule({ ...(editingSched || {}), name: $("sName").value.trim(), goal: $("sGoal").value.trim(), startUrl: url, everyMin: every, enabled: $("sOn").checked });
  editSchedule(null);
  renderFlows();
});

// ---------- settings ----------
const S = {}; // field refs
for (const id of ["provider", "key", "pass", "model", "baseUrl", "confirmAll", "trusted", "guard", "allow", "block", "maxSteps", "maxTokens", "maxCost", "memoryTurns", "priceIn", "priceOut"]) S[id] = $(id);
const lines = (t) => t.split("\n").map((x) => x.trim()).filter(Boolean);
const num = (el, d, min = 0) => { const v = Number(el.value); return Number.isFinite(v) && el.value !== "" ? Math.max(min, v) : d; };
function msg(id, t) { $(id).textContent = t; }

async function loadSettingsForm() {
  const s = await store.getSettings(), m = (st.managed = await store.getManaged());
  st.settings = s;
  const prov = m.provider ?? s.provider;
  S.provider.value = prov;
  S.model.value = m.model ?? s.models[prov] ?? "";
  S.baseUrl.value = m.baseUrl ?? s.baseUrl;
  S.confirmAll.checked = s.confirmAll; S.trusted.checked = s.trusted; S.guard.checked = s.guard;
  S.allow.value = (m.allowedSites ?? s.sites.allow).join("\n"); S.block.value = (m.blockedSites ?? s.sites.block).join("\n");
  S.maxSteps.value = m.maxSteps ?? s.maxSteps; S.maxTokens.value = s.maxTokens; S.maxCost.value = s.maxCost; S.memoryTurns.value = s.memoryTurns;
  document.querySelector(`input[name=keyMode][value=${s.keyMode}]`).checked = true;
  S.key.value = ""; S.pass.value = "";
  for (const [k, f] of [["provider", "provider"], ["model", "model"], ["baseUrl", "baseUrl"], ["maxSteps", "maxSteps"], ["allowedSites", "allow"], ["blockedSites", "block"]]) S[f].disabled = m[k] !== undefined && m[k] !== null;
  $("dSettings").querySelector(".mgd")?.remove();
  const keys = ["provider", "model", "baseUrl", "maxSteps", "allowedSites", "blockedSites"].filter((k) => m[k] != null);
  if (keys.length) $("sForm2").prepend(h("div", { class: "notice warn mgd", role: "note", text: `Managed by your organization: ${keys.join(", ")}. These fields are read-only.` }));
  syncSettingsView();
  renderSettingsKey();
  renderManagedBanner();
  msg("saveMsg", ""); msg("testMsg", "");
  fillDatalist([]);
  renderAlways();
}
function syncSettingsView() {
  const prov = S.provider.value, s = st.settings;
  $("keyRow").hidden = $("keyModeRow").hidden = prov === "local";
  $("urlRow").hidden = prov === "anthropic";
  $("passRow").hidden = document.querySelector("input[name=keyMode]:checked")?.value !== "encrypted" || prov === "local";
  const p = s.prices?.[S.model.value.trim()] || {};
  S.priceIn.value = p.in ?? ""; S.priceOut.value = p.out ?? "";
}
async function renderSettingsKey() {
  const prov = S.provider.value, ks = await store.keyState(prov);
  S.key.placeholder = ks === "missing" ? "Paste your API key" : ks === "locked" ? "•••• saved (locked)" : "•••• saved";
  $("unlockSlot").replaceChildren(...(ks === "locked" ? [h("div", { class: "banner warn" }, ...unlockForm())] : []));
}
function renderManagedBanner() {
  const m = st.managed, keys = Object.keys(m).filter((k) => m[k] != null);
  const b = $("managedBanner");
  b.hidden = !keys.length;
  b.textContent = keys.length ? `Managed by your organization: ${keys.join(", ")}` : "";
}
function fillDatalist(models) { $("modelList").replaceChildren(...models.map((m) => h("option", { value: m }))); }
async function renderAlways() {
  const ul = $("always"), sites = await store.getAlwaysSites();
  ul.replaceChildren();
  if (!sites.length) ul.append(h("li", { class: "hint", text: "None yet. Sites you choose Always allow for appear here." }));
  for (const host of sites) ul.append(h("li", { class: "li" }, h("span", { class: "open", text: host }), h("button", { class: "icon sm", type: "button", "aria-label": `Remove ${host}`, html: ic("x"), onclick: async () => { await store.removeAlwaysSite(host); renderAlways(); } })));
}
S.provider.addEventListener("change", () => { S.model.value = st.settings.models[S.provider.value] || ""; fillDatalist([]); syncSettingsView(); renderSettingsKey(); });
S.model.addEventListener("input", syncSettingsView);
for (const r of document.querySelectorAll("input[name=keyMode]")) r.addEventListener("change", syncSettingsView);
$("bTest").onclick = async () => {
  msg("testMsg", "Testing...");
  try {
    const { testConnection } = await import("./llm.js");
    if (typeof testConnection !== "function") return msg("testMsg", "Connection test is not available in this build.");
    const provider = S.provider.value;
    const r = await testConnection({ provider, apiKey: S.key.value || (await store.getKey(provider)), model: S.model.value.trim(), baseUrl: S.baseUrl.value.trim() });
    msg("testMsg", (r.ok ? "OK. " : "Failed. ") + (r.message || ""));
    if (r.models?.length) fillDatalist(r.models);
  } catch (e) { msg("testMsg", "Test failed: " + (e.message || e)); }
};
$("sForm2").addEventListener("submit", async (e) => {
  e.preventDefault();
  const prov = S.provider.value, m = st.managed, s = st.settings;
  let origin = null;
  if (prov === "local") {
    try { origin = new URL(S.baseUrl.value.trim()).origin; } catch { return msg("saveMsg", "Enter a valid base URL, e.g. http://localhost:11434/v1"); }
  }
  if (origin) { // first await in the click handler
    let ok = false;
    try { ok = await chrome.permissions.request({ origins: [origin + "/*"] }); } catch { /* invalid pattern */ }
    if (!ok) return msg("saveMsg", `Permission for ${origin} was not granted, so the local model cannot be reached.`);
  }
  try {
    const mode = document.querySelector("input[name=keyMode]:checked").value;
    const model = S.model.value.trim() || s.models[prov];
    const prices = { ...s.prices };
    if (S.priceIn.value !== "" || S.priceOut.value !== "") prices[model] = { in: num(S.priceIn, 0), out: num(S.priceOut, 0) };
    else delete prices[model];
    const patch = { confirmAll: S.confirmAll.checked, trusted: S.trusted.checked, guard: S.guard.checked, maxTokens: num(S.maxTokens, s.maxTokens, 1000), maxCost: num(S.maxCost, 0), memoryTurns: Math.round(num(S.memoryTurns, s.memoryTurns)), prices, keyMode: mode };
    patch.models = { ...s.models, [prov]: m.model ?? model };
    if (m.provider == null) patch.provider = prov;
    if (m.baseUrl == null) patch.baseUrl = S.baseUrl.value.trim() || s.baseUrl;
    if (m.maxSteps == null) patch.maxSteps = Math.round(num(S.maxSteps, s.maxSteps, 1));
    patch.sites = { allow: m.allowedSites ?? lines(S.allow.value), block: m.blockedSites ?? lines(S.block.value) };
    st.settings = await store.saveSettings(patch);
    if (prov !== "local") {
      const key = S.key.value || ((await store.keyState(prov)) === "ready" ? await store.getKey(prov) : "");
      if (key) await store.setKey(prov, key, mode, S.pass.value); // setKey also stores keyMode
      else if (mode === "encrypted" && S.pass.value) msg("saveMsg", "Settings saved. Enter your API key to store it encrypted.");
    }
    S.key.value = ""; S.pass.value = "";
    await refreshKeyState();
    renderSettingsKey(); renderRun();
    if (!$("saveMsg").textContent.startsWith("Settings saved.")) msg("saveMsg", "Saved.");
  } catch (err) { msg("saveMsg", "Could not save: " + (err.message || err)); }
});

// ---------- boot ----------
async function consumePrefill() {
  try {
    const { prefill } = await chrome.storage.session.get("prefill");
    if (prefill?.text) { goal.value = prefill.text; grow(); goal.focus(); }
    if (prefill) await chrome.storage.session.remove("prefill");
  } catch { /* session storage unavailable */ }
}
chrome.storage.onChanged.addListener((ch, area) => {
  if (area === "session" && ch.prefill?.newValue) consumePrefill();
  if (area === "session" && ch.keys) refreshKeyState();
  if (area === "local" && ch.settings) store.getSettings().then((s) => { st.settings = s; renderRun(); });
});

async function boot() {
  for (const b of document.querySelectorAll("[data-icon]")) b.insertAdjacentHTML("afterbegin", ic(b.dataset.icon));
  st.managed = await store.getManaged();
  renderManagedBanner();
  st.settings = await store.getSettings();
  st.keyState = await store.keyState(effective().provider);
  renderKeyState(); renderRun(); grow();
  if (!st.managed.disabled) {
    const { lastConvId } = await chrome.storage.local.get("lastConvId");
    if (lastConvId) await loadConv(lastConvId);
  }
  syncEmpty();
  await consumePrefill();
  connect();
}
boot();
