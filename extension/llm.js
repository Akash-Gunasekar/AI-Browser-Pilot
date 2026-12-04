// Provider adapters (Anthropic, OpenAI, and any OpenAI-compatible endpoint such as Ollama) behind one interface:
//   seed(msgs) · addUser(text) · step() -> {text, calls:[{id,name,args}], usage} · addResults([{id,result,error,image}])
//   dump() / load(messages) persist the transcript (images stripped) so a run can resume after a restart.
// Keys come from the caller and are only ever sent to the provider's own API host (or the base URL the user set).

const OLD = "[older page snapshot omitted]";
const OLD_SHOT = "[older screenshot omitted]";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class LLMError extends Error {
  constructor(message, { status = 0, retryable = false } = {}) { super(message); this.status = status; this.retryable = retryable; }
}

function friendly(status, apiMsg, provider) {
  const m = apiMsg ? ` (${apiMsg})` : "";
  if (status === 401 || status === 403) return `The ${provider} key was rejected${m}. Check the key, its permissions and billing.`;
  if (status === 404) return `Model or endpoint not found${m}. Check the model name in settings.`;
  if (status === 400 && /max_tokens|max_completion_tokens|temperature|unsupported/i.test(apiMsg || ""))
    return `This model rejected a request parameter${m}. Try another model or report this.`;
  if (status === 400 && /image|vision|multimodal/i.test(apiMsg || "")) return `This model can't take screenshots${m}. Choose a vision-capable model.`;
  if (status === 429) return `Rate limit or quota reached${m}. Wait a moment or check your plan.`;
  if (status >= 500) return `${provider} is having trouble (HTTP ${status})${m}. Try again shortly.`;
  return `${provider} error ${status}${m}`;
}

async function http(method, url, headers, body, signal, provider) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { method, headers: { "content-type": "application/json", ...headers }, body: body && JSON.stringify(body), signal });
    } catch (e) {
      if (e.name === "AbortError") throw e;
      if (attempt < 2) { await sleep(800 * 2 ** attempt); continue; }
      throw new LLMError(provider === "local" ? "Can't reach the local model server. Is it running, and does it allow this extension origin?" : `Network error talking to ${provider}.`, { retryable: true });
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data;
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < 2) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 1000 * 2 ** attempt;
      await sleep(Math.min(wait, 8000)); continue;
    }
    throw new LLMError(friendly(res.status, data?.error?.message, provider), { status: res.status, retryable });
  }
}

const base = (cfg) => (cfg.baseUrl || (cfg.provider === "local" ? "http://localhost:11434/v1" : "https://api.openai.com/v1")).replace(/\/+$/, "");
const aHeaders = (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" });
const strip = (msgs) => JSON.parse(JSON.stringify(msgs, (k, v) => (k === "source" && v?.type === "base64" ? { type: "text", note: OLD_SHOT } : v)));

function anthropic({ apiKey, model, system, tools, signal }) {
  let messages = [];
  return {
    seed: (turns) => turns.forEach((t) => messages.push({ role: t.role, content: t.text })),
    addUser: (text) => messages.push({ role: "user", content: text }),
    dump: () => strip(messages), load: (m) => { messages = m; },
    async step() {
      const data = await http("POST", "https://api.anthropic.com/v1/messages", aHeaders(apiKey), {
        model, max_tokens: 2048, system,
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
        messages,
      }, signal, "Anthropic");
      messages.push({ role: "assistant", content: data.content });
      return {
        text: data.content.filter((b) => b.type === "text").map((b) => b.text).join("\n"),
        calls: data.content.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, args: b.input })),
        usage: { inTokens: (data.usage?.input_tokens || 0) + (data.usage?.cache_read_input_tokens || 0), outTokens: data.usage?.output_tokens || 0 },
      };
    },
    addResults(results) {
      for (const m of messages) // shrink old bulky snapshots and screenshots to keep token use flat
        if (m.role === "user" && Array.isArray(m.content))
          for (const b of m.content)
            if (b.type === "tool_result") {
              if (Array.isArray(b.content)) b.content = OLD_SHOT;
              else if (typeof b.content === "string" && b.content.length > 400) b.content = OLD;
            }
      messages.push({
        role: "user",
        content: results.map((r) => ({
          type: "tool_result", tool_use_id: r.id, is_error: !!r.error,
          content: r.image
            ? [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: r.image } }, { type: "text", text: r.result }]
            : r.result,
        })),
      });
    },
  };
}

function openai(cfg) {
  const { apiKey, model, system, tools, signal } = cfg;
  let messages = [{ role: "system", content: system }];
  const headers = apiKey ? { authorization: `Bearer ${apiKey}` } : {};
  const name = cfg.provider === "local" ? "local" : "OpenAI";
  return {
    seed: (turns) => turns.forEach((t) => messages.push({ role: t.role, content: t.text })),
    addUser: (text) => messages.push({ role: "user", content: text }),
    dump: () => messages.map((m) => (Array.isArray(m.content) && m.content.some((p) => p.type === "image_url") ? { role: "user", content: OLD_SHOT } : m)),
    load: (m) => { messages = m; },
    async step() {
      const data = await http("POST", `${base(cfg)}/chat/completions`, headers, {
        model, messages,
        tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })),
      }, signal, name);
      const msg = data.choices[0].message;
      messages.push(msg);
      return {
        text: msg.content || "",
        calls: (msg.tool_calls || []).map((c) => {
          let args = {};
          try { args = JSON.parse(c.function.arguments || "{}"); } catch { /* model sent bad JSON: run with no args and let the tool error explain */ }
          return { id: c.id, name: c.function.name, args };
        }),
        usage: { inTokens: data.usage?.prompt_tokens || 0, outTokens: data.usage?.completion_tokens || 0 },
      };
    },
    addResults(results) {
      for (const m of messages) {
        if (m.role === "tool" && typeof m.content === "string" && m.content.length > 400) m.content = OLD;
        if (m.role === "user" && Array.isArray(m.content) && m.content.some((p) => p.type === "image_url")) m.content = OLD_SHOT;
      }
      for (const r of results) messages.push({ role: "tool", tool_call_id: r.id, content: r.result });
      // tool messages are text-only on this API, so screenshots ride in one follow-up user message
      const shots = results.filter((r) => r.image).map((r) => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${r.image}` } }));
      if (shots.length) messages.push({ role: "user", content: [{ type: "text", text: "Screenshot(s) from the tool call above." }, ...shots] });
    },
  };
}

export const makeProvider = (cfg) => (cfg.provider === "anthropic" ? anthropic(cfg) : openai(cfg));

/** One plain completion without tools (used for the guard check). Returns the text. */
export async function complete({ provider, apiKey, model, baseUrl, system, prompt, signal }) {
  if (provider === "anthropic") {
    const d = await http("POST", "https://api.anthropic.com/v1/messages", aHeaders(apiKey), { model, max_tokens: 200, system, messages: [{ role: "user", content: prompt }] }, signal, "Anthropic");
    return d.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  }
  const d = await http("POST", `${base({ provider, baseUrl })}/chat/completions`, apiKey ? { authorization: `Bearer ${apiKey}` } : {},
    { model, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }, signal, provider === "local" ? "local" : "OpenAI");
  return d.choices[0].message.content || "";
}

/** Model ids the key can use. */
export async function listModels({ provider, apiKey, baseUrl }) {
  const d = provider === "anthropic"
    ? await http("GET", "https://api.anthropic.com/v1/models?limit=100", aHeaders(apiKey), null, undefined, "Anthropic")
    : await http("GET", `${base({ provider, baseUrl })}/models`, apiKey ? { authorization: `Bearer ${apiKey}` } : {}, null, undefined, provider === "local" ? "local" : "OpenAI");
  return (d.data || []).map((m) => m.id).filter(Boolean).sort();
}

/** Settings "Test connection": verifies key/endpoint and that the chosen model exists. */
export async function testConnection(cfg) {
  try {
    const models = await listModels(cfg);
    if (cfg.model && models.length && !models.includes(cfg.model))
      return { ok: true, models, message: `Connected, but “${cfg.model}” is not in this account's model list. Pick one from the list.` };
    return { ok: true, models, message: `Connected. ${models.length} models available.` };
  } catch (e) { return { ok: false, models: [], message: e.message }; }
}
