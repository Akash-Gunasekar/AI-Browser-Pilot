// Background service worker: owns the agent run (so it survives the side panel closing), talks to
// the panel over a port (see docs/ENGINE_PROTOCOL.md), and handles shortcuts, context menu, schedules.
import { Run } from "./agent.js";
import * as store from "./store.js";

const ports = new Set();
let run = null;            // active Run
let pending = null;        // { prompt, resolve } waiting for the user
let interrupted = null;    // saved state of a run the service worker lost
let lastStatus = null;
let keepAlive = 0;

const emit = (msg) => {
  if (msg.t === "status") lastStatus = msg;
  for (const p of ports) { try { p.postMessage(msg); } catch { /* panel went away */ } }
};
const notify = (title, message) =>
  chrome.notifications?.create("abp-" + Date.now(), { type: "basic", iconUrl: "icons/icon128.png", title, message: String(message).slice(0, 200) });

const io = {
  emit,
  prompt(p) {
    return new Promise((resolve) => {
      pending = { prompt: p, resolve };
      emit({ t: "prompt", prompt: p });
      if (!ports.size) notify("AI Browser Pilot needs you", p.title + (p.text ? `: ${p.text}` : ""));
    });
  },
  cancelPrompt() { if (pending) answer(pending.prompt.id, "cancel"); },
};
function answer(id, value, text) {
  if (!pending || pending.prompt.id !== id) return;
  const { resolve } = pending; pending = null;
  emit({ t: "promptClosed", id });
  resolve({ value, text });
}

// ---------- starting / resuming ----------
async function begin({ convId, goal, tabId, hint, attachments, unattended, restore }) {
  if (run) return emit({ t: "error", text: "A run is already in progress." });
  const settings = await store.getSettings(), managed = await store.getManaged();
  if (managed.disabled) return emit({ t: "error", text: "AI Browser Pilot is disabled by your organization." });
  const provider = managed.provider || settings.provider;
  const model = managed.model || settings.models[provider];
  const ks = await store.keyState(provider);
  if (ks === "locked") return emit({ t: "error", text: "Your key is locked. Unlock it with your passphrase in settings." });
  if (ks === "missing") return emit({ t: "error", text: "Add your API key in settings first." });

  let conv = convId ? await store.getConv(convId) : null;
  if (!conv) conv = store.newConv(provider, model);
  conv.provider = provider; conv.model = model;
  const cfg = { provider, model, apiKey: await store.getKey(provider), baseUrl: managed.baseUrl || (provider === "local" ? settings.baseUrl : undefined),
    trusted: settings.trusted && (await chrome.permissions.contains({ permissions: ["debugger"] })) };

  run = new Run({ conv, goal, tabId, settings, managed, cfg, io, hint, attachments, unattended, restore });
  emit({ t: "conv", conv: { id: conv.id, title: conv.title, ts: conv.ts } });
  if (!restore) run.entry({ k: "user", text: goal, ...(attachments?.length ? { attachments: attachments.map((a) => a.name) } : {}) });
  interrupted = null;
  keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), 20000); // keeps the worker alive during long model calls
  const r = run;
  r.go().then(async () => {
    emit({ t: "conv", conv: { id: conv.id, title: conv.title, ts: conv.ts } });
    if (unattended || !ports.size) notify(unattended ? "Scheduled run finished" : "AI Browser Pilot finished", r.finalText);
  }).finally(() => {
    clearInterval(keepAlive); run = null; pending = null;
    emit({ t: "status", convId: conv.id, status: "idle", step: r.step, maxSteps: r.maxSteps, usage: r.usage, activity: "" });
  });
}

async function resume() {
  if (run) return run.resume();
  if (!interrupted) return;
  const s = interrupted, conv = await store.getConv(s.convId);
  if (!conv) return emit({ t: "error", text: "The interrupted conversation was not found." });
  const tabs = [s.tabId, ...s.managed];
  let tabId = null;
  for (const id of tabs) if (await chrome.tabs.get(id).catch(() => null)) { tabId = id; break; }
  if (tabId == null) return emit({ t: "error", text: "The tabs of the interrupted run are gone. Start a new run." });
  await begin({ convId: s.convId, goal: s.goal, tabId, hint: s.hint, unattended: s.unattended, restore: s });
}

async function snapshot() {
  const settings = await store.getSettings(), managed = await store.getManaged();
  const provider = managed.provider || settings.provider;
  const r = run
    ? { convId: run.conv.id, status: run.status, step: run.step, maxSteps: run.maxSteps, usage: run.usage, activity: run.activity }
    : interrupted ? { convId: interrupted.convId, status: "interrupted", step: interrupted.step, maxSteps: settings.maxSteps, usage: interrupted.usage, activity: "Interrupted" } : null;
  return { t: "snapshot", run: r, prompt: pending?.prompt || null, keyState: await store.keyState(provider) };
}

chrome.runtime.onConnect.addListener(async (port) => {
  if (port.name !== "pilot") return;
  ports.add(port);
  port.onDisconnect.addListener(() => ports.delete(port));
  port.onMessage.addListener(async (m) => {
    try {
      switch (m.t) {
        case "snapshot": port.postMessage(await snapshot()); break;
        case "start": await begin(m); break;
        case "answer": answer(m.id, m.value, m.text); break;
        case "pause": run?.pause(); break;
        case "resume": await resume(); break;
        case "stop": if (run) run.stop(); else if (interrupted) { interrupted = null; await chrome.storage.session.remove("runState"); port.postMessage(await snapshot()); } break;
        case "panic": await run?.panic(); break;
      }
    } catch (e) { port.postMessage({ t: "error", text: e.message }); }
  });
  port.postMessage(await snapshot());
});

// a service worker restart mid-run leaves runState behind: offer to resume it
chrome.storage.session.get("runState").then(({ runState }) => { if (runState && !run) interrupted = runState; });

// ---------- shortcut, context menu, side panel ----------
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  chrome.contextMenus.create({ id: "ask-selection", title: "Ask AI Browser Pilot about “%s”", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "ask-page", title: "Ask AI Browser Pilot about this page", contexts: ["page"] });
});
chrome.commands.onCommand.addListener((cmd, tab) => { if (cmd === "open-pilot" && tab) chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {}); });
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const text = info.selectionText ? `About this text on ${tab?.url || "the page"}:\n“${info.selectionText}”\n\n` : `About this page (${tab?.url || ""}): `;
  await chrome.storage.session.set({ prefill: { text } });
  if (tab) chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
});
chrome.notifications?.onClicked.addListener(async () => {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab) chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
});
chrome.downloads?.onCreated.addListener((d) => run?.notice("info", `A download started: ${(d.filename || d.finalUrl || d.url || "").split(/[\\/]/).pop().slice(0, 80)}`));

// ---------- scheduled runs (unattended: anything needing approval is skipped) ----------
async function syncAlarms() {
  const all = await chrome.alarms.getAll();
  const list = await store.listSchedules();
  for (const a of all) if (a.name.startsWith("sched:") && !list.some((s) => s.enabled && "sched:" + s.id === a.name)) await chrome.alarms.clear(a.name);
  for (const s of list) if (s.enabled && !all.some((a) => a.name === "sched:" + s.id))
    chrome.alarms.create("sched:" + s.id, { delayInMinutes: Math.max(1, s.everyMin), periodInMinutes: Math.max(1, s.everyMin) });
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.schedules) syncAlarms(); });
chrome.runtime.onStartup.addListener(syncAlarms);
chrome.runtime.onInstalled.addListener(syncAlarms);
chrome.alarms.onAlarm.addListener(async (al) => {
  if (!al.name.startsWith("sched:")) return;
  const s = (await store.listSchedules()).find((x) => "sched:" + x.id === al.name);
  if (!s || !s.enabled) return;
  if (run) return notify("Scheduled run skipped", `“${s.name}”: another run is in progress.`);
  if (!/^https?:\/\//.test(s.startUrl || "")) return notify("Scheduled run skipped", `“${s.name}” needs a start URL.`);
  await store.saveSchedule({ ...s, lastRun: Date.now() });
  const w = await chrome.windows.create({ url: s.startUrl, focused: false });
  await new Promise((r) => setTimeout(r, 2500)); // let the page load before the agent reads it
  await begin({ convId: null, goal: s.goal, tabId: w.tabs[0].id, unattended: true });
});
