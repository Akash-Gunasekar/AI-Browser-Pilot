// Two thin adapters (Anthropic, OpenAI) behind one interface:
//   addUser(text) · step() -> {text, calls:[{id,name,args}]} · addResults([{id,result,error}])
// Keys come from the caller and are only ever sent to the provider's own API host.

const OLD = "[older page snapshot omitted]";
const OLD_SHOT = "[older screenshot omitted]";

async function post(url, headers, body, signal) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
  return data;
}

function anthropic({ apiKey, model, system, tools, signal }) {
  const messages = [];
  const headers = { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
  return {
    addUser: (text) => messages.push({ role: "user", content: text }),
    async step() {
      const data = await post("https://api.anthropic.com/v1/messages", headers, {
        model, max_tokens: 1024, system,
        tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
        messages,
      }, signal);
      messages.push({ role: "assistant", content: data.content });
      return {
        text: data.content.filter((b) => b.type === "text").map((b) => b.text).join("\n"),
        calls: data.content.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, args: b.input })),
      };
    },
    addResults(results) {
      for (const m of messages) // shrink old bulky snapshots and screenshots to keep token use flat
        if (m.role === "user" && Array.isArray(m.content))
          for (const b of m.content)
            if (b.type === "tool_result") {
              if (Array.isArray(b.content)) b.content = OLD_SHOT;
              else if (b.content.length > 400) b.content = OLD;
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

function openai({ apiKey, model, system, tools, signal }) {
  const messages = [{ role: "system", content: system }];
  return {
    addUser: (text) => messages.push({ role: "user", content: text }),
    async step() {
      const data = await post("https://api.openai.com/v1/chat/completions", { authorization: `Bearer ${apiKey}` }, {
        model, messages,
        tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })),
      }, signal);
      const msg = data.choices[0].message;
      messages.push(msg);
      return {
        text: msg.content || "",
        calls: (msg.tool_calls || []).map((c) => ({ id: c.id, name: c.function.name, args: JSON.parse(c.function.arguments || "{}") })),
      };
    },
    addResults(results) {
      for (const m of messages) {
        if (m.role === "tool" && m.content.length > 400) m.content = OLD;
        if (m.role === "user" && Array.isArray(m.content) && m.content.some((p) => p.type === "image_url")) m.content = OLD_SHOT;
      }
      for (const r of results) messages.push({ role: "tool", tool_call_id: r.id, content: r.result });
      // tool messages are text-only on this API, so screenshots ride in one follow-up user message
      const shots = results.filter((r) => r.image).map((r) => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${r.image}` } }));
      if (shots.length) messages.push({ role: "user", content: [{ type: "text", text: "Screenshot(s) from the tool call above." }, ...shots] });
    },
  };
}

export const makeProvider = (cfg) => (cfg.provider === "openai" ? openai(cfg) : anthropic(cfg));
export const DEFAULT_MODEL = { anthropic: "claude-sonnet-5-5", openai: "gpt-4o" };
