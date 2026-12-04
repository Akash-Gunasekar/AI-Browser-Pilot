import { test } from "node:test";
import assert from "node:assert/strict";
import { mdToHtml as md } from "../extension/markdown.js";

const has = (s, sub) => assert.ok(s.includes(sub), `expected ${JSON.stringify(sub)} in ${s}`);
const no = (s, sub) => assert.ok(!s.includes(sub), `unexpected ${JSON.stringify(sub)} in ${s}`);

test("headings, emphasis, strike, inline code", () => {
  has(md("## Title"), "<h2>Title</h2>");
  has(md("**b** *i* _j_ ~~x~~ `c<d>`"), "<strong>b</strong> <em>i</em> <em>j</em> <del>x</del> <code>c&lt;d&gt;</code>");
  no(md("snake_case_word"), "<em>");
});

test("paragraphs and line breaks", () => {
  assert.equal(md("a\nb\n\nc"), "<p>a<br>b</p><p>c</p>");
});

test("fenced code keeps markdown literal and has Copy button", () => {
  const h = md("```js\nconst a = '<b>' * 2;\n```");
  has(h, 'class="language-js"');
  has(h, "md-copy");
  has(h, "&lt;b&gt;");
  no(h, "<em>");
});

test("unclosed fence does not swallow nothing / throw", () => {
  has(md("```\nabc"), "abc");
});

test("lists: unordered, ordered, nested, tasks", () => {
  has(md("- a\n- b"), "<ul><li><p>a</p></li><li><p>b</p></li></ul>");
  has(md("3. x\n4. y"), '<ol start="3">');
  const n = md("- a\n  - b\n  - c\n- d");
  assert.equal((n.match(/<ul>/g) || []).length, 2);
  const t = md("- [x] done\n- [ ] todo");
  has(t, "checked");
  assert.equal((t.match(/type="checkbox"/g) || []).length, 2);
});

test("blockquote and hr", () => {
  has(md("> quote\n> more"), "<blockquote><p>quote<br>more</p></blockquote>");
  has(md("a\n\n---\n\nb"), "<hr>");
});

test("tables with alignment", () => {
  const h = md("| A | B |\n|:--|--:|\n| 1 | 2 |");
  has(h, "<table>");
  has(h, '<th style="text-align:left">A</th>');
  has(h, '<td style="text-align:right">2</td>');
});

test("links: safe schemes only, target and rel set", () => {
  const h = md("[ok](https://example.com/a?b=1&c=2) <https://x.org> see https://y.org/z. mail [m](mailto:a@b.co)");
  has(h, 'href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer"');
  has(h, 'href="https://x.org"');
  has(h, 'href="https://y.org/z"');
  has(h, 'href="mailto:a@b.co"');
});

test("XSS: script tags escaped", () => {
  const h = md("<script>alert(1)</script> hi");
  no(h, "<script");
  has(h, "&lt;script&gt;");
});

test("XSS: javascript:/data: links are dropped", () => {
  for (const u of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<b>x", "vbscript:x", " javascript:alert(1)"]) {
    const h = md(`[click](${u})`);
    no(h.toLowerCase(), "href=");
    no(h.toLowerCase(), "javascript:alert(1)\"");
  }
});

test("XSS: onerror/img/attribute injection stays inert text", () => {
  const h = md('<img src=x onerror=alert(1)> [a](https://e.com" onclick="alert(1))');
  no(h, "<img");
  no(h, '" onclick=');
  has(h, "&lt;img");
  const h2 = md('[x](https://e.com/"onmouseover="alert(1))');
  no(h2, '"onmouseover="');
});

test("XSS: html inside code, tables, headings, emphasis is escaped", () => {
  const h = md("# <b>h</b>\n\n| <i>a</i> | b |\n|---|---|\n| <svg onload=1> | `<u>` |\n\n**<script>**");
  no(h, "<b>h");
  no(h, "<i>a");
  no(h, "<svg");
  no(h, "<script");
  no(h, "<u>");
});

test("escapes with backslash, null bytes stripped, empty input", () => {
  has(md("\\*not em\\*"), "*not em*");
  no(md("a\u0000b"), "\u0000");
  assert.equal(md(""), "");
  assert.equal(md(null), "");
});
