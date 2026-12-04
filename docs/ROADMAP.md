# Roadmap and status

Status key: **Built + tested** = covered by automated tests in `tests/` (fake Chrome / scripted model / headless Chrome).
**Built, not run live** = code exists and passes static checks, but has not been run in a real Chrome profile with a real model.
**Partial** / **Not built** are explained.

## P0: trust and safety
| # | Item | Status | Notes |
|---|---|---|---|
| 1 | Per-site permissions | Built + tested | `policy.js`; prompt once per run, "always" list, sensitive categories ask every run, user and org block/allow lists. Technically the extension still holds optional all-sites access; the policy layer is what restricts it. |
| 2 | Action risk gate | Built + tested | Heuristic (words, file types, sensitive fields). Will miss novel wording; the guard check and confirm mode back it up. |
| 3 | Injection defense | Built + tested | Untrusted-content wrapper with nonce, hidden-text separation (real Chrome test), phrase scan, risky actions gated after a flag, optional guard model call. Heuristic, not a guarantee. |
| 4 | Key safety | Built + tested | Session-only (default) or AES-GCM with passphrase. UI flow for unlock not run live. |
| 5 | Audit log, export, panic | Built, not run live | Every step is saved in the conversation; export and "Stop everything" are in the UI. |

## P1: reliability
| # | Item | Status | Notes |
|---|---|---|---|
| 6 | Iframes and shadow DOM | Built + tested | Open shadow roots and same-origin iframes. Closed shadow roots and cross-origin frames are not readable (use screenshot + click_at). |
| 7 | Loop and stall detection | Built + tested | Nudge, then asks the user. |
| 8 | Smarter page reading | Partial | Size budget, query ranking, element state. Uses DOM heuristics, not the browser accessibility tree. |
| 9 | Wait for page changes, banners | Built + tested (page side) | `settle()` after actions; cookie-banner flagged and hinted. |
| 10 | Robust runs | Built, not run live | Run lives in the service worker with keep-alive, state persisted per step, resume after restart, pause/resume. The restart path has not been exercised for real. |
| 11 | Human handoff | Built, not run live | `ask_user` tool, CAPTCHA detection (frames and text), password fields refused. |
| 12 | Model compatibility | Built (mocked) | Friendly errors, retry with backoff, model list and test-connection. Not tried against live APIs. |

## P1: product value
| # | Item | Status | Notes |
|---|---|---|---|
| 13 | Cost and token meter, caps | Built + tested | Token counts from the API. Cost needs prices you enter (no built-in price list, on purpose). Guard-check tokens are not counted. |
| 14 | Saved workflows | Partial | Saves the goal plus a trace as a *hint* for a fresh agent run. It is guided replay, not a deterministic macro. |
| 15 | Downloads and uploads | Built, not run live | Download gate and notice; upload from attachments. |
| 16 | History and replay | Built, not run live | Replay animates the saved log in the panel, not on the page. |
| 17 | Shortcut, context menu, voice | Built, not run live | Voice uses the browser speech API and may be unavailable in side panels. |

## P2: scale and distribution
| # | Item | Status | Notes |
|---|---|---|---|
| 18 | Scheduled runs | Built, not run live | `chrome.alarms`; unattended runs refuse anything needing approval and notify you. |
| 19 | Local models | Built (mocked) | OpenAI-compatible endpoint (Ollama needs `OLLAMA_ORIGINS` to allow the extension). |
| 20 | Enterprise policy | Built, not run live | `managed_schema.json`: disable, allow/block sites, provider, model, gateway URL, caps. No managed API key by design: policy values are visible; use a gateway URL instead. |
| 21 | Web Store release, native bridge | Not built | Privacy policy and listing text drafted ([`PRIVACY.md`](PRIVACY.md), [`STORE_LISTING.md`](STORE_LISTING.md)). Nothing submitted. The native-messaging bridge is intentionally not included (signed host binary and IT approval). |
| 22 | Evaluation suite | Partial | Automated tests plus ten manual acceptance tasks in `evals/`. No automated model-in-the-loop scoring. |

## Next
1. Run the `evals/` tasks in a real profile and fix what breaks.
2. Use the accessibility tree for page reading (item 8).
3. Deterministic recorded workflows (item 14).
4. Count guard-check tokens; add a prompt-injection benchmark with a live model.
