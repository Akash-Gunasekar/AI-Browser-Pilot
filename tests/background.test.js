// Wiring test for background.js: a panel connects over the port, starts a run, answers the site prompt,
// sees entries/patches/status, and the conversation + memory are persisted. Fake Chrome, scripted model.
import test from "node:test";
import assert from "node:assert/strict";

const mem = (o = {}) => ({
  async get(k) { if (k == null) return { ...o }; const keys = Array.isArray(k) ? k : [k]; return Object.fromEntries(keys.filter((x) => x in o).map((x) => [x, o[x]])); },
  async set(v) { Object.assign(o, structuredClone(v)); }, async remove(k) { for (const x of [].concat(k)) delete o[x]; },
});
const noop = { addListener() {}, removeListener() {} };
let onConnect;
const page = { url: "https://example.com/", title: "Example Domain" };
globalThis.window = { __bp: {
  setActive: () => "ok", setLabel: () => "ok", setVisible: () => "ok", flash: () => "ok", unlock: () => "ok", settle: () => "ok", isPassword: () => false, viewport: () => ({ w: 1000, h: 700 }),
  readPage: () => ({ url: page.url, title: page.title, viewport: "1000x700", scroll: "0/0", lines: ['[1] link "More information"'], omitted: 0, text: "Example", hiddenText: "", hints: [], captcha: false }),
} };
globalThis.chrome = {
  storage: { local: mem(), session: mem(), managed: { get: async () => ({}) }, onChanged: noop },
  runtime: { onConnect: { addListener: (f) => (onConnect = f) }, onInstalled: noop, onStartup: noop, getPlatformInfo: async () => ({}) },
  sidePanel: { setPanelBehavior() {}, open: async () => {} }, contextMenus: { create() {}, onClicked: noop }, commands: { onCommand: noop },
  notifications: { create() {}, onClicked: noop }, alarms: { getAll: async () => [], create() {}, clear: async () => {}, onAlarm: noop },
  permissions: { contains: async () => false },
  tabs: { get: async (id) => ({ id, ...page, groupId: -1, windowId: 1, status: "complete" }), query: async () => [{ id: 7 }], group: async () => 1, update: async (id) => ({ id, windowId: 1 }),
    onCreated: noop, onRemoved: noop, onUpdated: noop },
  tabGroups: { update: async () => {} }, windows: { update: async () => {} },
  scripting: { executeScript: async ({ func, args }) => (func ? [{ result: await func(...args) }] : [{}]) },
  debugger: { detach: async () => {} },
};
const script = [
  { content: [{ type: "text", text: "Reading the page." }, { type: "tool_use", id: "t1", name: "read_page", input: {} }] },
  { content: [{ type: "tool_use", id: "t2", name: "done", input: { summary: "All **done**." } }] },
];
globalThis.fetch = async () => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ usage: { input_tokens: 10, output_tokens: 5 }, ...script.shift() }) });

const store = await import("../extension/store.js");
await import("../extension/background.js");

test("panel connects, starts a run, answers the site prompt; everything is persisted", async () => {
  await store.setKey("anthropic", "sk-test", "session");
  assert.equal(await store.keyState("anthropic"), "ready");

  const msgs = [];
  let handler;
  const port = { name: "pilot", postMessage: (m) => msgs.push(structuredClone(m)), onMessage: { addListener: (f) => (handler = f) }, onDisconnect: { addListener() {} } };
  await onConnect(port);
  assert.equal(msgs[0].t, "snapshot");
  assert.equal(msgs[0].run, null);
  assert.equal(msgs[0].keyState, "ready");

  const idle = () => new Promise((resolve) => {
    const t = setInterval(() => { if (msgs.some((m) => m.t === "status" && m.status === "idle" && m.step >= 2)) { clearInterval(t); resolve(); } }, 10);
  });
  await handler({ t: "start", convId: null, goal: "Open the example page", tabId: 7 });
  for (let i = 0; i < 200 && !msgs.some((m) => m.t === "prompt"); i++) await new Promise((r) => setTimeout(r, 10));
  const prompt = msgs.find((m) => m.t === "prompt").prompt;
  assert.equal(prompt.kind, "site");
  await handler({ t: "answer", id: prompt.id, value: "once" });
  await idle();

  const kinds = msgs.filter((m) => m.t === "entry").map((m) => m.entry.k);
  assert.deepEqual(kinds, ["user", "assistant", "tool", "done"]);
  assert.ok(msgs.some((m) => m.t === "patch" && m.patch.status === "ok" && /Found 1 interactive element/.test(m.patch.detail)));
  assert.ok(msgs.some((m) => m.t === "promptClosed"));

  const [row] = await store.listConvs();
  const conv = await store.getConv(row.id);
  assert.equal(conv.title, "Open the example page");
  assert.equal(conv.memory.length, 1);
  assert.equal(conv.log.at(-1).k, "done");
  assert.ok(conv.usage.inTokens > 0);

  // a second run in the same conversation while idle is accepted (no stale lock)
  script.push({ content: [{ type: "tool_use", id: "t3", name: "done", input: { summary: "again" } }] });
  const before = msgs.length;
  await handler({ t: "start", convId: conv.id, goal: "And again", tabId: 7 });
  for (let i = 0; i < 200 && !msgs.slice(before).some((m) => m.t === "prompt"); i++) await new Promise((r) => setTimeout(r, 10));
  await handler({ t: "answer", id: msgs.slice(before).find((m) => m.t === "prompt").prompt.id, value: "once" }); // "once" is per run, so it asks again
  for (let i = 0; i < 200 && !msgs.slice(before).some((m) => m.t === "status" && m.status === "idle"); i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal((await store.getConv(conv.id)).memory.length, 2, JSON.stringify(msgs.slice(before).map((m) => `${m.t}:${m.status || m.text || m.entry?.k || m.entry?.text || ""}`)));
});

test("encrypted key storage round-trips and rejects a wrong passphrase", async () => {
  await store.setKey("openai", "sk-secret-123", "encrypted", "correct horse");
  const raw = JSON.stringify(await chrome.storage.local.get("keysEnc"));
  assert.ok(!raw.includes("sk-secret-123"), "plaintext key is not stored");
  await chrome.storage.session.remove("keys");
  assert.equal(await store.keyState("openai"), "locked");
  assert.equal(await store.unlock("wrong"), false);
  assert.equal(await store.unlock("correct horse"), true);
  assert.equal(await store.getKey("openai"), "sk-secret-123");
});
