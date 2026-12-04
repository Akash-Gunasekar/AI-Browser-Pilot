// Conversation buffer memory (windowed). Pure functions, unit-tested in tests/.
// A "turn" is one finished run: { user: goal, assistant: final summary, facts?: "urls visited / key results" }.

const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Newest turns that fit the window. Always keeps the latest turn, oldest dropped first. */
export function windowMemory(turns, { maxTurns = 10, maxChars = 8000, perMsg = 1500 } = {}) {
  const kept = [];
  let used = 0;
  for (const t of turns.slice(-maxTurns).reverse()) {
    const turn = { user: clip(t.user || "", perMsg), assistant: clip(t.assistant || "", perMsg), facts: t.facts ? clip(t.facts, 600) : "" };
    const size = turn.user.length + turn.assistant.length + turn.facts.length;
    if (kept.length && used + size > maxChars) break;
    kept.push(turn); used += size;
  }
  return kept.reverse();
}

/** Turns -> chat messages that seed the model before the new goal. */
export function memoryMessages(turns, opts) {
  const out = [];
  for (const t of windowMemory(turns, opts)) {
    out.push({ role: "user", text: t.user });
    out.push({ role: "assistant", text: t.assistant + (t.facts ? `\n\n(Notes: ${t.facts})` : "") });
  }
  return out;
}

/** Record a finished run into the conversation's memory. */
export function addTurn(conv, user, assistant, facts = "") {
  conv.memory.push({ user, assistant, facts });
  if (conv.memory.length > 50) conv.memory.splice(0, conv.memory.length - 50); // storage bound
  if (conv.title === "New chat") conv.title = clip(user.replace(/\s+/g, " "), 48);
  return conv;
}
