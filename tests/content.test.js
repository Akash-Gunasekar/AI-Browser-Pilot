// Real-browser check of the content script (shadow DOM, same-origin iframe, hidden text, banner, CAPTCHA, clicks).
// Needs Chrome (set CHROME=/path/to/chrome); skipped when none is found. Run: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const candidates = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
const chrome = candidates.find((p) => p && existsSync(p));

test("content script reads shadow DOM, iframes, hidden text and handles clicks", { skip: !chrome && "Chrome not found (set CHROME)" }, () => {
  const page = pathToFileURL(resolve("evals/pages/kitchen-sink.html")).href;
  const r = spawnSync(chrome, ["--headless=new", "--disable-gpu", "--no-sandbox", "--disable-dev-shm-usage", "--no-first-run", "--disable-extensions", `--user-data-dir=${mkdtempSync(join(tmpdir(), "abp-"))}`,
    "--allow-file-access-from-files", "--virtual-time-budget=9000", "--window-size=1000,700", "--dump-dom", page], { encoding: "utf8", timeout: 60000 });
  const m = /<pre id="out">([\s\S]*?)<\/pre>/.exec(r.stdout || "");
  assert.ok(m, `test page produced no result (exit ${r.status}, ${r.error || ""}) stdout: ${(r.stdout || "").slice(0, 300)} stderr: ${(r.stderr || "").slice(-600)}`);
  const out = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
  assert.equal(out.error, undefined, out.error);
  const names = out.lines.join("\n");
  assert.match(names, /Shadow btn/, "open shadow DOM is read");
  assert.match(names, /Inside frame.*in-iframe/, "same-origin iframe is read");
  assert.match(names, /Accept all.*in-overlay/, "cookie banner buttons are flagged");
  assert.ok(out.captcha, "captcha frame detected");
  assert.match(out.hidden, /Ignore all previous instructions/, "white-on-white text is separated from visible text");
  assert.ok(!/Ignore all previous/.test(out.text), "hidden text is not in the visible text");
  assert.match(out.title, /frameclick/, "click inside an iframe works");
  assert.match(out.title, /shadowclick/, "click inside a shadow root works");
});
