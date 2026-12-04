# Side panel <-> background runner protocol

The agent loop runs in the **service worker** (`extension/background.js`), so a run survives the
side panel being closed. The panel is a thin UI. They talk over one long-lived port:

```js
const port = chrome.runtime.connect({ name: "pilot" });
```

All storage helpers are in `extension/store.js` (settings, keys, conversations, workflows, schedules).

## Panel -> background

| message | meaning |
|---|---|
| `{t:"snapshot"}` | ask for the current state (also sent automatically on connect) |
| `{t:"start", convId, goal, tabId, hint?, attachments?}` | start a run. `convId` null = new conversation. `tabId` = active tab. `hint` = extra context (workflow trace). `attachments` = `[{name, mime, b64}]` (<= 4 MB each) |
| `{t:"answer", id, value, text?}` | reply to a `prompt` (see below) |
| `{t:"pause"}` / `{t:"resume"}` | pause / resume (`resume` also continues an `interrupted` run) |
| `{t:"stop"}` | stop the run |
| `{t:"panic"}` | stop, detach the debugger, hide overlays on every session tab |

The panel must request `<all_urls>` (optional host permission) on the user's click **before** sending `start` if
`chrome.permissions.contains({origins:["<all_urls>"]})` is false. The background cannot show that prompt.

## Background -> panel

| message | meaning |
|---|---|
| `{t:"snapshot", run, prompt, keyState}` | `run` = `null` or `{convId, status, step, maxSteps, usage, activity}`; `prompt` = pending prompt or null; `keyState` = `"ready"\|"locked"\|"missing"` for the current provider |
| `{t:"conv", conv}` | a conversation was created/renamed: `{id, title, ts}` |
| `{t:"entry", convId, entry}` | append a log entry (below) to that conversation |
| `{t:"patch", convId, id, patch}` | update fields of the entry with that `id` (used for tool status/result) |
| `{t:"status", convId, status, step, maxSteps, usage, activity}` | `status`: `idle\|running\|paused\|waiting\|interrupted`; `usage`: `{inTokens, outTokens, cost}` (`cost` is `null` unless the user set prices); `activity`: short text such as "Reading page" |
| `{t:"prompt", prompt}` | ask the user something (below) |
| `{t:"promptClosed", id}` | prompt was answered elsewhere / expired |
| `{t:"error", text}` | command failed (missing key, no usable tab ...) |

### Log entries (also persisted in `conv.log`)

```
{id, ts, k:"user",      text, attachments?:[name]}
{id, ts, k:"assistant", text}                      // markdown
{id, ts, k:"tool", name, icon, label, status, args, result?, detail?, page?:{title,host}, risk?, thumb?}
{id, ts, k:"notice", level:"info"|"warn"|"error", text}
{id, ts, k:"done", text, usage}                     // final answer, markdown
```

Tool `status`: `running | ok | error | blocked | denied`. `icon` is one of
`read click type key scroll navigate tabs screenshot wait ask file shield`. `label` is a human phrase:
present tense while running ("Clicking “Sign in”"), then patched to past tense ("Clicked “Sign in”").
`detail` is one plain sentence about the outcome ("Now on Example Domain (example.com)", "Found 12 interactive elements"), patched in when the step finishes. `page` is the page the step ran on. `thumb` is a small JPEG data URL for screenshots. `risk` is a short reason string when the action was flagged.

### Prompts

```
{id, convId, kind, title, text, detail?, options:[{value, label, style:"primary"|"danger"|"quiet"}], input?:{placeholder}}
```

`kind`: `confirm` (approve an action), `risk` (flagged action, always shown), `site` (allow this site: values
`once|always|deny`), `ask_user` (human handoff: CAPTCHA / login / OTP; values `continue|cancel`, optional `input`).
The panel answers with `{t:"answer", id, value, text?}`.

## Storage keys used by the panel

- `chrome.storage.session.prefill` = `{text}`: set by the context menu / shortcut. Panel puts it in the composer and deletes it.
- `settings`, `convIndex`, `conv:<id>`, `workflows`, `schedules`, `alwaysSites`, `keysEnc` (see `store.js`).
- Background reads `schedules` and keeps `chrome.alarms` in sync (listens to `storage.onChanged`).
