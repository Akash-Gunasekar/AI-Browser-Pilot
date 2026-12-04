// Small, safe markdown renderer. Every piece of input text is HTML-escaped before it can reach the output;
// the only tags ever emitted are the fixed ones below. No DOM is touched at import time (works in plain Node).

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const safeUrl = (u) => /^(https?:\/\/|mailto:)[^\s\u0000-\u001f]+$/i.test(u);
const link = (url, inner) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;

function inline(src) {
  const stash = [];
  const put = (h) => `\u0000${stash.push(h) - 1}\u0000`;
  let s = src.replace(/(`+)([^`]+?)\1(?!`)/g, (_, __, c) => put(`<code>${esc(c.trim())}</code>`));
  s = s.replace(/\\([\\`*_{}[\]()#+\-.!|~<>])/g, (_, c) => put(esc(c)));
  s = s.replace(/\[([^\]]+)\]\(\s*<?([^\s)>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_, text, url) => put(safeUrl(url) ? link(url, inline(text)) : inline(text)));
  s = s.replace(/<((?:https?:\/\/|mailto:)[^\s<>]+)>/gi, (_, url) => put(link(url, esc(url))));
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<>]*[^\s<>.,;:!?)\]'"*_~])/gi, (_, pre, url) => pre + put(link(url, esc(url))));
  s = esc(s)
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "<strong>$2</strong>")
    .replace(/\*(?=\S)(.+?)(?<=\S)\*/g, "<em>$1</em>")
    .replace(/(^|[^\w])_(?=\S)(.+?)(?<=\S)_(?!\w)/g, "$1<em>$2</em>")
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, "<del>$1</del>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => stash[n]);
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)[^`]*$/;
const HEAD = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^\s{0,3}>/;
const LI = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const indent = (l) => l.match(/^\s*/)[0].length;
const startsBlock = (l) => FENCE.test(l) || HEAD.test(l) || HR.test(l) || QUOTE.test(l) || LI.test(l);

function cells(line) {
  let t = line.trim();
  if (t.startsWith("|")) t = t.slice(1);
  if (t.endsWith("|") && !t.endsWith("\\|")) t = t.slice(0, -1);
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

function codeBlock(lang, body) {
  const l = lang ? `<span class="md-lang">${esc(lang)}</span>` : `<span class="md-lang">code</span>`;
  return `<div class="md-code"><div class="md-code-head">${l}<button type="button" class="md-copy">Copy</button></div><pre><code${lang ? ` class="language-${esc(lang)}"` : ""}>${esc(body)}</code></pre></div>`;
}

function list(lines, i) {
  const first = lines[i].match(LI), base = first[1].length, ordered = /\d/.test(first[2]);
  const start = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  let cur = null;
  while (i < lines.length) {
    const l = lines[i], m = l.match(LI);
    if (!l.trim()) {
      let j = i + 1;
      while (j < lines.length && !lines[j].trim()) j++;
      const nm = j < lines.length && lines[j].match(LI);
      if (j < lines.length && cur && (indent(lines[j]) > base || (nm && nm[1].length === base && /\d/.test(nm[2]) === ordered))) { cur.lines.push(""); i = j; continue; }
      break;
    }
    if (m && m[1].length <= base) {
      if (m[1].length < base || /\d/.test(m[2]) !== ordered) break;
      cur = { text: m[3], lines: [], off: base + m[2].length + 1 };
      items.push(cur);
    } else if (indent(l) > base) cur.lines.push(l.slice(Math.min(indent(l), cur.off)));
    else if (cur && !cur.lines.length && !startsBlock(l)) cur.text += "\n" + l.trim();
    else break;
    i++;
  }
  const lis = items.map((it) => {
    const t = it.text.match(/^\[( |x|X)\]\s+(.*)$/s);
    const body = blocks([t ? t[2] : it.text, ...it.lines]);
    if (t) return `<li class="task"><input type="checkbox" disabled${t[1] !== " " ? " checked" : ""}> <div>${body}</div></li>`;
    return `<li>${body}</li>`;
  }).join("");
  const tag = ordered ? "ol" : "ul";
  return [`<${tag}${ordered && start !== 1 ? ` start="${start}"` : ""}>${lis}</${tag}>`, i];
}

function blocks(lines) {
  const out = [];
  let i = 0, m;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if ((m = line.match(FENCE))) {
      const close = new RegExp(`^\\s{0,3}${m[1][0] === "`" ? "`" : "~"}{${m[1].length},}\\s*$`);
      const body = [];
      i++;
      while (i < lines.length && !close.test(lines[i])) body.push(lines[i++]);
      i++;
      out.push(codeBlock(m[2], body.join("\n")));
    } else if ((m = line.match(HEAD))) {
      out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
      i++;
    } else if (HR.test(line)) { out.push("<hr>"); i++; }
    else if (QUOTE.test(line)) {
      const q = [];
      while (i < lines.length && lines[i].trim() && QUOTE.test(lines[i])) q.push(lines[i++].replace(/^\s{0,3}> ?/, ""));
      out.push(`<blockquote>${blocks(q)}</blockquote>`);
    } else if (line.includes("|") && i + 1 < lines.length && SEP.test(lines[i + 1]) && lines[i + 1].includes("-") && (lines[i + 1].includes("|") || cells(line).length > 1)) {
      const head = cells(line), al = cells(lines[i + 1]).map((c) => (c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : ""));
      const cell = (tag, c, k) => `<${tag}${al[k] ? ` style="text-align:${al[k]}"` : ""}>${inline(c || "")}</${tag}>`;
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes("|") && !startsBlock(lines[i])) {
        const r = cells(lines[i++]);
        rows.push(`<tr>${head.map((_, k) => cell("td", r[k], k)).join("")}</tr>`);
      }
      out.push(`<div class="md-table"><table><thead><tr>${head.map((c, k) => cell("th", c, k)).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`);
    } else if (LI.test(line)) {
      const [h, ni] = list(lines, i);
      out.push(h);
      i = ni;
    } else {
      const p = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) p.push(lines[i++].trim());
      out.push(`<p>${inline(p.join("\n")).replace(/\n/g, "<br>")}</p>`);
    }
  }
  return out.join("");
}

/** Markdown -> HTML string. All input text is escaped; safe to assign to innerHTML. */
export function mdToHtml(text) {
  return blocks(String(text ?? "").replace(/\r\n?/g, "\n").replace(/\u0000/g, "").replace(/\t/g, "    ").split("\n"));
}

/** Markdown -> <div class="md"> element with working Copy buttons on code blocks. */
export function renderMarkdown(text) {
  const root = document.createElement("div");
  root.className = "md";
  root.innerHTML = mdToHtml(text); // safe: mdToHtml escapes everything and emits only fixed tags
  root.addEventListener("click", async (e) => {
    const b = e.target.closest?.(".md-copy");
    if (!b) return;
    try {
      await navigator.clipboard.writeText(b.closest(".md-code").querySelector("code").textContent);
      b.textContent = "Copied";
    } catch { b.textContent = "Copy failed"; }
    setTimeout(() => (b.textContent = "Copy"), 1500);
  });
  return root;
}
