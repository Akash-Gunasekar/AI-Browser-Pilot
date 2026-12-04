# AI Browser Pilot

An AI agent that sees and operates your browser tab, in a Chrome side panel. **Bring your own OpenAI or Anthropic API key.**
Independent open-source project, not affiliated with Anthropic or OpenAI.

![Architecture](docs/architecture.svg)

> Animated diagram (renders on GitHub). Static copy: [`docs/architecture.png`](docs/architecture.png).

## What it does

Give it a goal in plain English. It loops **read page → model picks a tool → act in the tab → verify**, up to 25 steps.

- **Animated cursor** glides to each target along an arc, with a click ripple and press squeeze.
- **Glowing gradient border** frames the page while the agent works, with a shimmering status tag.
- **Tools:** `read_page`, `click`, `type`, `press_key`, `scroll`, `navigate`, `wait`, `done`.
- **Providers:** Anthropic (Messages API) and OpenAI (Chat Completions), both with tool calling.
- **Controls:** Stop button, optional "ask before each click / type / navigate".

## Install (unpacked)

1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the `extension/` folder.
2. Click the toolbar icon to open the side panel, then open ⚙ and paste your own API key.
3. Open a normal `http(s)` page, type a goal, press **Run**. Chrome asks once for site access.

## Architecture

| File | Role |
|---|---|
| `extension/background.js` | Opens the side panel when the toolbar icon is clicked. |
| `extension/sidepanel.*` | UI, settings, key storage (`chrome.storage.local`), confirm prompts, Run/Stop. |
| `extension/agent.js` | The agent loop and tool definitions; injects the content script via `chrome.scripting`. |
| `extension/llm.js` | One interface (`addUser`, `step`, `addResults`) over the Anthropic and OpenAI adapters. |
| `extension/content.js` | Page reader (numbered refs), cursor and glow overlay (closed shadow DOM), DOM actions. |

## Safety notes

- Your key is stored on your device and sent only to the provider you choose. It is **not encrypted at rest** by the extension. Use a key with a spend limit, and remove it with *Remove key* when done.
- Page content is treated as untrusted. The system prompt tells the model to ignore instructions found on pages, but prompt injection is not fully solvable, so watch what it does.
- It refuses to type into password fields and is told not to enter payment details or make purchases.
- Site access is requested at runtime (`optional_host_permissions`), not at install.
- Do not use it on pages containing client or confidential data unless your organisation allows it.

## Limits (v0.1)

DOM-based only (no screenshots or vision), current tab only, synthetic (untrusted) DOM events, so a few sites may ignore clicks. Native-messaging bridge for external tools is intentionally not included.

## License

See [LICENSE](LICENSE).
