# Chrome Web Store listing draft (not submitted)

Publishing needs a Chrome Web Store developer account (one-time fee), a review, and a hosted privacy policy URL
(publish `docs/PRIVACY.md`, for example through GitHub Pages). For internal use choose **Private** or **Unlisted** and have IT
force-install it by extension ID.

**Single purpose:** operate the user's browser tabs on their behalf to complete tasks they describe, using an AI provider key they supply.

**Short description (<=132 chars):** An AI agent that sees and operates your tabs, with per-site permissions and safety checks. Bring your own key.

**Detailed description:**
AI Browser Pilot is a side-panel agent. Describe a task and watch it read pages, click, type and navigate, with an animated cursor and a glowing frame so you always see what it is doing.
- Bring your own Anthropic or OpenAI key, or a local OpenAI-compatible model.
- Per-site permissions, confirmation for risky actions, hidden-text and prompt-injection checks.
- Conversation memory, history, export, saved workflows, scheduled runs.
- Works across a tab group, can open new tabs or a new window when needed.
Independent project, not affiliated with Anthropic or OpenAI.

**Permission justifications to expect questions about:** `debugger` (trusted input, off by default), host access to all sites (optional, requested on first run), `tabs`/`tabGroups`/`scripting` (core), `downloads` (notify only).
Extensions that can act on all sites and use the debugger usually get extra review time. Be ready to show a screencast.

**Not done here:** no store assets (screenshots, promo tiles), no submission, and no native-messaging bridge (it would add a signed host binary and IT approval).
