# Privacy policy: AI Browser Pilot

AI Browser Pilot is an independent, open-source browser extension. It is not affiliated with Anthropic or OpenAI.
This document describes what the extension does with data. It is not legal advice; have your own legal or security team review it before publishing the extension.

## What stays on your device
- **Your API key.** Kept in extension storage on your device only: in memory for the browser session (default), or encrypted with your passphrase (AES-GCM, PBKDF2). It is never sent anywhere except to the provider you select.
- **Conversations, action logs, saved workflows, schedules and settings** are stored locally (`chrome.storage.local`). Nothing is uploaded by the extension. Delete a conversation in History, or remove the extension, to erase them.
- **The extension has no server, no analytics and no telemetry.**

## What is sent to the AI provider you choose
When you run a task, the extension sends to **your chosen provider** (Anthropic, OpenAI, or the OpenAI-compatible endpoint you configure):
- your goal and the recent conversation (the "memory" window),
- a text view of the web page the agent is working on (URL, title, visible text, interactive elements),
- screenshots, when the agent takes one,
- the results of its own actions.

This includes whatever is on those pages, including personal or confidential information if you point the agent at such pages. The provider's terms and privacy policy apply to that data. If you use a local model (for example Ollama), nothing leaves your machine.

## Controls
- Per-site permission: the agent asks before acting on a site for the first time; financial, health and identity sites ask every run; you can keep allow and block lists.
- Risky actions (purchases, sending, deleting, downloads, sensitive input) always ask.
- Password fields are never typed into. CAPTCHAs, logins and one-time codes are handed back to you.
- Stop and "Stop everything" end a run at once.
- Organizations can disable the extension or restrict sites and providers with a managed policy.

## Permissions, and why
| Permission | Why |
|---|---|
| `sidePanel`, `storage`, `unlimitedStorage` | The chat UI, settings and local history. |
| `scripting`, `tabs`, `tabGroups`, `activeTab` | Read and operate the pages and tab group of a run. |
| Site access (`<all_urls>`, optional) | Requested when you press Run, so the agent can work on pages you point it at. A built-in per-site policy then decides where it may act. |
| `https://api.openai.com`, `https://api.anthropic.com` | Calls to the provider you choose. |
| `debugger` | Only if you enable "Trusted input", for real mouse and keyboard events. Chrome shows a banner while it is attached. |
| `alarms`, `notifications` | Scheduled runs and "needs you" alerts. |
| `contextMenus`, `commands` | Right-click "Ask AI Browser Pilot" and the keyboard shortcut. |
| `downloads` | To tell you when a page starts a download. |
| Microphone (asked by Chrome) | Only if you press the mic button for voice input. Chrome shows its own prompt in a small window the first time. Chrome sends the audio to its speech service to turn it into text; the extension stores no audio. |
| `http://localhost/*` (optional) | Only if you use a local model server. |

## Limits you should know
AI agents can be tricked by hostile web pages (prompt injection). The extension adds checks, but they reduce the risk and do not remove it. Do not use it on pages with regulated or confidential data unless your organization allows it.

## Contact
Open an issue at https://github.com/Akash-Gunasekar/AI-Browser-Pilot.
