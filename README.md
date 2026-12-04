# AI Browser Pilot

An AI agent that sees and operates your browser tab, in a Chrome side panel. **Bring your own OpenAI or Anthropic API key.**
Independent open-source project, not affiliated with Anthropic or OpenAI.

![Architecture](docs/architecture.svg)

> Animated diagram (renders on GitHub). Static copy: [`docs/architecture.png`](docs/architecture.png).

## What it does

Give it a goal in plain English. It loops **read page → model picks a tool → act in the tab → verify**, up to 25 steps.

- **Live work animations** while it operates your page:
  - an animated cursor that glides along an arc with a fading comet trail, a click ripple and a press squeeze;
  - a pulsing **target-lock** frame with the element's ref number around whatever it is about to touch;
  - a glowing gradient border around the whole page, plus a status pill ("Reading page…", "click(3)…") with animated thinking dots and an idle cursor bob;
  - a scroll chevron, a typing highlight, and a camera flash when it takes a screenshot.
- **Vision:** `screenshot` lets it see canvases, maps and images; `click_at` clicks pixel coordinates from the latest screenshot (needs a vision-capable model).
- **Trusted input (optional):** real, `isTrusted` mouse and keyboard events through the Chrome debugger, for sites that ignore scripted clicks. Off by default; falls back to scripted events if unavailable.
- **Tab-group session:** each run works inside one Chrome tab group (your tab's existing group, or a new purple "AI Browser Pilot" group). It can open new tabs in the group, follow `target=_blank` links, switch between tabs, and open a separate window when needed. It never touches tabs outside the group.
- **Tools:** `read_page`, `screenshot`, `click`, `click_at`, `type`, `press_key`, `scroll`, `navigate`, `list_tabs`, `switch_tab`, `open_tab`, `open_window`, `close_tab`, `wait`, `done`.
- **Providers:** Anthropic (Messages API) and OpenAI (Chat Completions), both with tool calling.
- **Controls:** Stop button, optional "ask before each click / type / navigate".

## Install on another Windows PC

Download the latest packaged build and extract it to a folder you will keep (Chrome loads it from there):

```powershell
$d = "$env:USERPROFILE\AI-Browser-Pilot"
Invoke-WebRequest https://github.com/Akash-Gunasekar/AI-Browser-Pilot/releases/latest/download/ai-browser-pilot-extension.zip -OutFile "$env:TEMP\abp.zip"
Expand-Archive "$env:TEMP\abp.zip" -DestinationPath $d -Force
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick that folder. To update, re-run the commands and press the reload icon on the extension card.

Managed PCs may block developer-mode extensions by policy. Do not work around that; ask IT for an allowlist.

## Install (unpacked, from source)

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

## Limits

- Iframes and shadow DOM are not read, so elements inside them are not listed (use `screenshot` and `click_at` as a workaround).
- The side panel must stay open in the original window while it runs.
- Trusted input needs the `debugger` permission (requested only when you enable it). Chrome shows a "started debugging this browser" banner while it is attached, and managed environments may block or flag that permission. It cannot attach to a tab that already has DevTools open.
- A native-messaging bridge for external tools is intentionally not included.

## License

See [LICENSE](LICENSE).
