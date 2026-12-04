<p align="center">
  <img src="docs/logo.png" alt="AI Browser Pilot logo" width="120" />
</p>

<h1 align="center">AI Browser Pilot</h1>

An AI agent that sees and operates your browser tabs, in a Chrome side panel. **Bring your own Anthropic or OpenAI key** (or a local OpenAI-compatible model such as Ollama).
Independent open-source project, not affiliated with Anthropic or OpenAI.

![Architecture](docs/architecture.png)

> Vector version: [`docs/architecture.svg`](docs/architecture.svg).

## What it does

Give it a goal in plain English. It loops **read page → model picks a tool → safety gates → act in the tab → verify**. Every step is narrated like a person would ("Capturing a screenshot of “Example Domain” (example.com)", "Clicking the “Sign in” button").

- **Chat UI** (cream and blue): markdown answers, collapsible tool steps with status, history of every conversation, export of the full audit log (Markdown/JSON), animated replay.
- **Conversation memory:** a windowed buffer of the last turns (default 10) is sent with each new goal, so follow-ups work. "New chat" resets it.
- **Live work animations** on the page: gliding cursor with trail and click ripple, a target-lock frame around the element it is about to touch, a glowing border, and a status pill with thinking dots.
- **Tab-group sessions:** works inside one Chrome tab group, can open tabs or a new window, and never touches tabs outside the group.
- **Vision:** `screenshot` and `click_at` for canvases, maps and cross-origin frames (needs a vision-capable model).
- **Reads modern pages:** open shadow DOM and same-origin iframes, element state (checked, expanded, required), size-budgeted with query ranking, waits for the page to settle instead of fixed sleeps, flags cookie banners.
- **Runs in the background worker:** closing the panel does not stop a run. Pause, resume, stop, and "Stop everything". An interrupted run (service-worker restart) can be resumed.
- **Providers:** Anthropic, OpenAI, or local (OpenAI-compatible base URL). Test-connection button, friendly errors, retries, token counter, optional cost (you enter prices) and hard step/token/spend caps.
- **Workflows and schedules:** save a run as a guided workflow with `{{placeholders}}`; schedule it with `chrome.alarms` (unattended runs skip anything that needs approval).
- **Shortcuts:** `Ctrl+Shift+Y` opens the panel, right-click "Ask AI Browser Pilot", voice input (browser speech API), file attachments for uploads.

## Demo

<p align="center">
  <a href="docs/demo/ai-browser-pilot-demo.mp4"><img src="docs/demo/poster.jpg" alt="Demo video: the extension working on a real shopping site" width="760" /></a>
</p>
<p align="center"><sub>Click to play (1 min 24 s, with narration and music). The middle is a live run of the real extension in Chrome with a live model: it searches a real shopping site, opens a result in a new tab, compares ratings and reports price and features. Read-only: nothing was bought. The use-case scene shows what it is built for; only the shopping run is demonstrated.<br>Music: "Techno Fest Vibes" from Mixkit (Mixkit Stock Music Free License). Narration: Kokoro-82M, voice af_heart.</sub></p>
<p align="center"><sub>▶ <a href="docs/demo/ai-browser-pilot-demo.mp4">Watch here</a> · <a href="https://github.com/Akash-Gunasekar/AI-Browser-Pilot/releases/download/v0.2.5/ai-browser-pilot-demo.mp4">Download the MP4</a> (release v0.2.5) · <a href="https://github.com/Akash-Gunasekar/AI-Browser-Pilot/releases/download/v0.2.5/ai-browser-pilot-cover.jpg">Cover image</a></sub></p>

## Screenshots

<p align="center">
  <img src="docs/screenshots/page-overlay.png" alt="The agent working on a page: gliding cursor, target-lock frame around the button, rainbow edge glow and a status pill" width="760" />
</p>
<p align="center"><sub>On the page: the cursor glides to the button, a frame locks on it, the edges glow and a status pill says what is happening.</sub></p>

<p align="center">
  <img src="docs/screenshots/panel-chat.png" alt="Chat with collapsible tool steps" width="230" />
  <img src="docs/screenshots/panel-risk-prompt.png" alt="A risky action waiting for approval" width="230" />
  <img src="docs/screenshots/panel-injection.png" alt="A prompt-injection warning and a blocked action" width="230" />
</p>
<p align="center"><sub>Plain-language steps · asks before it buys · warns about hidden instructions and blocks the hijacked click.</sub></p>

<p align="center">
  <img src="docs/screenshots/panel-site-prompt.png" alt="Per-site permission prompt" width="230" />
  <img src="docs/screenshots/panel-history.png" alt="Conversation history" width="230" />
  <img src="docs/screenshots/panel-settings.png" alt="Settings: provider, key storage, safety" width="230" />
</p>
<p align="center"><sub>Per-site permission · history · settings.</sub></p>

<p align="center"><sub>These are real screenshots of the extension running in Chrome against a local demo page. The model's replies are scripted so the run is repeatable (no live API key); everything else is the real extension.</sub></p>

## Safety model

| Layer | What it does |
|---|---|
| **Per-site permission** | First visit asks (allow this run / always / deny). Financial, health and identity sites ask every run. Your allow and block lists apply. |
| **Risk gate** | Buying, sending, deleting, downloads and sensitive input always ask, even with "confirm every action" off. |
| **Injection defense** | Page text is wrapped as untrusted, hidden text (white-on-white, tiny, off-screen) is separated out, attack phrases are flagged, and after a flag every risky action needs approval. A second model call can block off-goal actions (guard check). |
| **Human handoff** | CAPTCHAs, logins and one-time codes pause the run and ask you. Password fields are never typed into. |
| **Stall detection** | Repeated actions on an unchanged page trigger a nudge, then a question to you. |
| **Key safety** | Key kept in memory for the browser session, or encrypted with your passphrase. Never in plain storage. |
| **Org policy** | `managed_schema.json` lets IT disable it, allow or block sites, force provider/model/gateway URL and caps. |

These checks reduce risk; they do not remove it. Prompt injection is not a solved problem, so watch what it does, use a spend-limited key, and do not point it at confidential or regulated data unless your organization allows it. See [`docs/PRIVACY.md`](docs/PRIVACY.md).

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
2. Click the toolbar icon to open the side panel, open ⚙ Settings, choose a provider and paste your own API key.
3. Open a normal `http(s)` page, type a goal, press **Send**. Chrome asks once for site access.

## Develop and test

```powershell
npm test      # 28 tests: unit, agent run with a fake Chrome and scripted model, background wiring, markdown/XSS, real headless Chrome
```

`evals/` has demo pages and ten manual acceptance tasks (risk gate, injection, cookie banner, CAPTCHA handoff, memory ...). Releases are built by `.github/workflows/release.yml` on a `v*` tag.

| File | Role |
|---|---|
| `extension/background.js` | Hosts the run, the panel port, shortcuts, context menu, schedules, notifications. |
| `extension/agent.js` | The run loop, tools, gates, trusted input, session handling. |
| `extension/llm.js` | Anthropic / OpenAI / local adapters, retries, usage, model list. |
| `extension/policy.js`, `risk.js`, `usage.js`, `memory.js` | Pure, unit-tested: site policy, risk and injection heuristics, cost caps, memory window. |
| `extension/store.js` | Settings, key vault, conversations, workflows, schedules. |
| `extension/content.js` | Page reader, overlay animations, DOM actions. |
| `extension/sidepanel.*`, `markdown.js` | The UI and a safe markdown renderer. |
| `docs/ENGINE_PROTOCOL.md` | Panel ↔ background message protocol. |

## License

See [LICENSE](LICENSE).

---

**Made with ❤️ by Akash Gunasekar**
_Star ⭐ this repo if it helped you build something awesome!_
