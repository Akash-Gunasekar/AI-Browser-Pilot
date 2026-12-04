// Injected on demand by the side panel. Idempotent: safe to inject repeatedly.
// Provides: page reader (numbered refs), live work animations (cursor + trail, target lock,
// glowing border, status pill, scroll/typing/screenshot effects) and DOM actions.
(() => {
  if (window.__bp) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const hidden = () => document.visibilityState === "hidden";
  const pace = (ms) => (hidden() ? Promise.resolve() : sleep(ms)); // pacing only; real waits (settle) still use sleep
  // rAF is paused in background/occluded tabs, so race it against a timer: motion must never block an action
  const raf = (f) => { let done = false; const g = (t) => { if (!done) { done = true; f(t ?? performance.now()); } }; requestAnimationFrame(g); setTimeout(g, 50); };
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  // ---------- overlay (closed shadow DOM so page CSS can't touch it) ----------
  let host, root, cursor, label, glow, pill, pillText, target;
  function ensureOverlay() {
    if (host && host.isConnected) return;
    host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>
        @property --a { syntax:'<angle>'; inherits:false; initial-value:0deg; }
        * { pointer-events:none; }
        .glow { position:fixed; inset:0; opacity:0; transition:opacity .45s ease; padding:5px;
          background:conic-gradient(from var(--a), #7c5cff, #00d4ff, #2dff9a, #ffd34d, #ff5fa2, #7c5cff);
          -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
          -webkit-mask-composite:xor; mask-composite:exclude;
          animation:spin 4s linear infinite, breathe 3s ease-in-out infinite; filter:blur(.4px) drop-shadow(0 0 10px #7c5cffaa); }
        .glow.on { opacity:.95; }
        .halo { position:fixed; inset:0; opacity:0; transition:opacity .45s ease;
          box-shadow:inset 0 0 90px 10px #7c5cff55, inset 0 0 160px 20px #00d4ff22; }
        .halo.on { opacity:1; }
        @keyframes spin { to { --a:360deg; } }
        @keyframes breathe { 50% { filter:blur(.4px) drop-shadow(0 0 20px #00d4ffcc); } }

        .cur { position:fixed; left:0; top:0; width:28px; height:28px; opacity:0; transform:translate(-100px,-100px); transition:opacity .25s; will-change:transform; }
        .cur.on { opacity:1; }
        .cur svg { filter:drop-shadow(0 2px 4px #0006); }
        .cur.idle svg { animation:bob 1.6s ease-in-out infinite; }
        @keyframes bob { 50% { transform:translateY(-5px) rotate(-5deg); } }
        .tag { position:absolute; left:22px; top:22px; white-space:nowrap; font:600 12px system-ui,sans-serif; color:#fff; max-width:260px; overflow:hidden; text-overflow:ellipsis;
          padding:4px 9px; border-radius:999px; background:linear-gradient(90deg,#7c5cff,#00b8ff,#2dff9a,#7c5cff); background-size:300% 100%;
          animation:shimmer 3s linear infinite; box-shadow:0 2px 10px #0005; }
        @keyframes shimmer { to { background-position:-300% 0; } }

        .trail { position:fixed; width:14px; height:14px; margin:-7px 0 0 -7px; border-radius:50%;
          background:radial-gradient(circle,#00d4ffcc,#7c5cff00 70%); animation:tr .55s ease-out forwards; }
        @keyframes tr { to { opacity:0; transform:scale(.2); } }
        .rip { position:fixed; width:12px; height:12px; margin:-6px 0 0 -6px; border-radius:50%; border:2px solid #00d4ff; animation:rip .6s ease-out forwards; }
        @keyframes rip { to { transform:scale(5); opacity:0; } }

        .target { position:fixed; border:2px solid #00d4ff; border-radius:9px; box-shadow:0 0 0 4px #00d4ff2e, 0 0 26px #00d4ff88;
          animation:lock .35s cubic-bezier(.2,.9,.3,1.2) both, tpulse 1.2s ease-in-out .35s infinite; }
        .target.out { animation:fade .4s forwards; }
        .target .b { position:absolute; top:-23px; left:-2px; background:#00b8ff; color:#04121c; font:700 11px system-ui,sans-serif; padding:2px 7px; border-radius:6px; }
        @keyframes lock { from { transform:scale(1.35); opacity:0; } to { transform:scale(1); opacity:1; } }
        @keyframes tpulse { 50% { box-shadow:0 0 0 7px #00d4ff22, 0 0 34px #7c5cffaa; } }
        @keyframes fade { to { opacity:0; transform:scale(1.04); } }

        .pill { position:fixed; left:50%; bottom:30px; transform:translate(-50%,24px); opacity:0; display:flex; align-items:center; gap:10px;
          padding:9px 18px; border-radius:999px; background:#0f1020ee; color:#fff; font:600 14px system-ui,sans-serif;
          border:1px solid #ffffff26; box-shadow:0 8px 30px #000a; transition:opacity .3s, transform .35s cubic-bezier(.2,.9,.3,1.2); }
        .pill.on { opacity:1; transform:translate(-50%,0); }
        .pill.pop .pt { animation:pop .35s ease-out; }
        @keyframes pop { from { opacity:0; transform:translateY(6px); } }
        .pill i { width:10px; height:10px; border-radius:50%; background:conic-gradient(#7c5cff,#00d4ff,#2dff9a,#7c5cff); animation:spin2 1.1s linear infinite; }
        @keyframes spin2 { to { transform:rotate(360deg); } }
        .dots { display:none; gap:3px; } .pill.think .dots { display:flex; }
        .dots u { width:5px; height:5px; border-radius:50%; background:#00d4ff; animation:dot 1s ease-in-out infinite; }
        .dots u:nth-child(2) { animation-delay:.15s; } .dots u:nth-child(3) { animation-delay:.3s; }
        @keyframes dot { 50% { transform:translateY(-5px); opacity:.4; } }

        .scr { position:fixed; right:30px; top:46%; font:700 30px system-ui,sans-serif; color:#00d4ff; text-shadow:0 0 14px #00d4ff; animation:nudge .8s ease-out forwards; }
        .scr.up { animation-name:nudgeUp; }
        @keyframes nudge { 0% { opacity:0; transform:translateY(-22px); } 30% { opacity:1; } 100% { opacity:0; transform:translateY(22px); } }
        @keyframes nudgeUp { 0% { opacity:0; transform:translateY(22px); } 30% { opacity:1; } 100% { opacity:0; transform:translateY(-22px); } }
        .flash { position:fixed; inset:0; background:#fff; opacity:0; animation:fl .5s ease-out; }
        @keyframes fl { 0% { opacity:.85; } 100% { opacity:0; } }
      </style>
      <div class="halo"></div><div class="glow"></div>
      <div class="cur"><svg viewBox="0 0 24 24" width="28" height="28"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#00d4ff"/></linearGradient></defs>
        <path d="M3 2l7.5 19 2.7-7.8L21 10.5z" fill="url(#g)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
        <div class="tag">AI Browser Pilot</div></div>
      <div class="pill"><i></i><span class="pt">AI Browser Pilot</span><span class="dots"><u></u><u></u><u></u></span></div>`;
    cursor = root.querySelector(".cur");
    label = root.querySelector(".tag");
    pill = root.querySelector(".pill");
    pillText = root.querySelector(".pt");
    glow = [root.querySelector(".glow"), root.querySelector(".halo")];
    (document.documentElement || document.body).appendChild(host);
  }

  const temp = (cls, x, y, ms) => {
    ensureOverlay();
    const d = document.createElement("div");
    d.className = cls;
    if (x != null) { d.style.left = x + "px"; d.style.top = y + "px"; }
    root.appendChild(d); setTimeout(() => d.remove(), ms);
    return d;
  };

  let pos = { x: innerWidth / 2, y: innerHeight / 2 };
  function place(x, y) { cursor.style.transform = `translate(${x}px,${y}px)`; pos = { x, y }; }

  async function moveTo(x, y) {
    ensureOverlay();
    cursor.classList.add("on"); cursor.classList.remove("idle");
    if (hidden()) { place(x, y); return; }
    const from = { ...pos };
    const dist = Math.hypot(x - from.x, y - from.y);
    const dur = Math.min(900, 250 + dist * 0.6);
    // gentle arc: control point offset perpendicular to the straight line
    const cx = (from.x + x) / 2 + (from.y - y) * 0.15;
    const cy = (from.y + y) / 2 + (x - from.x) * 0.15;
    const t0 = performance.now();
    let frame = 0;
    await new Promise((res) => {
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / dur), e = ease(t), u = 1 - e;
        const px = u * u * from.x + 2 * u * e * cx + e * e * x, py = u * u * from.y + 2 * u * e * cy + e * e * y;
        place(px, py);
        if (frame++ % 2 === 0) temp("trail", px, py, 560); // fading comet trail
        t < 1 ? raf(tick) : res();
      };
      raf(tick);
    });
  }

  const ripple = (x, y) => {
    temp("rip", x, y, 650);
    cursor.querySelector("svg").animate([{ transform: "scale(1)" }, { transform: "scale(.78)" }, { transform: "scale(1)" }], { duration: 240 });
  };

  // target lock: pulsing frame (+ ref badge) around the element being operated
  function unlock(now) {
    const t = target; target = null;
    if (!t) return;
    if (now) t.remove(); else { t.classList.add("out"); setTimeout(() => t.remove(), 400); }
  }
  function lock(el, ref) {
    unlock(true);
    const r = rectFor(el);
    target = temp("target", r.left - 4, r.top - 4, 60000);
    target.style.width = r.width + 8 + "px"; target.style.height = r.height + 8 + "px";
    if (ref != null) target.innerHTML = `<span class="b">${ref}</span>`;
  }

  // ---------- page reader (open shadow roots + same-origin iframes) ----------
  const SEL = "a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=checkbox],[role=tab],[role=menuitem],[role=option],[role=switch],[contenteditable=''],[contenteditable=true],[onclick]";
  const refs = new Map();
  let nextRef = 1;

  const winOf = (el) => el.ownerDocument.defaultView;
  // rect in top-window coordinates, adding the offsets of any same-origin iframes the element sits in
  function absRect(el) {
    const r = el.getBoundingClientRect();
    let x = r.left, y = r.top, w = winOf(el);
    try { while (w && w.frameElement) { const f = w.frameElement.getBoundingClientRect(); x += f.left; y += f.top; w = w.parent; } } catch { /* cross-origin parent */ }
    return { left: x, top: y, width: r.width, height: r.height, right: x + r.width, bottom: y + r.height };
  }
  function rectFor(el) { return absRect(el); } // used by lock() in the overlay half

  const visible = (el) => {
    if (el.type === "file") return true; // file inputs are usually hidden behind a styled label
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = winOf(el).getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0;
  };
  const nameOf = (el) => {
    const d = el.ownerDocument;
    let s = el.getAttribute("aria-label");
    if (!s && el.getAttribute("aria-labelledby"))
      s = el.getAttribute("aria-labelledby").split(/\s+/).map((i) => d.getElementById(i)?.innerText || "").join(" ");
    if (!s && el.labels?.[0]) s = el.labels[0].innerText;
    return (s || el.innerText || el.value || el.placeholder || el.title || el.alt || el.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  };

  // walk the DOM, descending into open shadow roots and same-origin iframes
  function collect(root, out, info, depth, budget) {
    const doc = root.ownerDocument || root;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = walker.nextNode())) {
      if (++budget.n > 25000) return;
      if (n.matches(SEL)) out.push(n);
      if (n.shadowRoot && depth < 5) collect(n.shadowRoot, out, info, depth + 1, budget);
      if (n.tagName === "IFRAME" || n.tagName === "FRAME") {
        if (/captcha|turnstile/i.test(n.src || n.title || "")) info.captcha = true;
        let d = null;
        try { d = n.contentDocument; } catch { /* cross-origin */ }
        if (d && d.body && depth < 4) collect(d.body, out, info, depth + 1, budget);
        else if (n.getClientRects().length) info.crossFrames++;
      }
    }
  }

  function inOverlay(el) {
    for (let n = el, hops = 0; n && hops < 10; n = n.parentNode || n.host, hops++) {
      if (n.nodeType !== 1) continue;
      if (n.getAttribute("role") === "dialog" || n.getAttribute("aria-modal") === "true") return true;
      const p = winOf(n).getComputedStyle(n).position;
      if ((p === "fixed" || p === "sticky") && /cookie|consent|privacy|gdpr/i.test((n.innerText || "").slice(0, 500))) return true;
    }
    return false;
  }

  // text split into what a person can see and what is rendered but hidden (white-on-white, tiny, off-screen...)
  const rgb = (s) => (s.match(/[\d.]+/g) || [0, 0, 0, 1]).map(Number);
  function bgOf(el) {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if ((c[3] ?? 1) > 0.5) return c;
    }
    return [255, 255, 255];
  }
  function hiddenKind(p) {
    if (!p.getClientRects().length) return "none";                 // not rendered at all
    const cs = getComputedStyle(p), r = p.getBoundingClientRect();
    if (cs.visibility === "hidden") return "none";
    if (+cs.opacity < 0.05 || parseFloat(cs.fontSize) < 4 || parseFloat(cs.textIndent) < -500) return "hidden";
    if (r.right < -50 || r.bottom < -50) return "hidden";           // parked off-screen
    const fg = rgb(cs.color), bg = bgOf(p);
    if (Math.abs(fg[0] - bg[0]) + Math.abs(fg[1] - bg[1]) + Math.abs(fg[2] - bg[2]) < 24 && (fg[3] ?? 1) > 0.5) return "hidden";
    return "";
  }
  function pageText(limit) {
    const vis = [], hid = [], cache = new Map();
    const w = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
    let n, count = 0, visLen = 0, hidLen = 0;
    while ((n = w.nextNode()) && count++ < 6000) {
      const t = n.nodeValue.replace(/\s+/g, " ").trim();
      const p = n.parentElement;
      if (!t || !p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName)) continue;
      let c = cache.get(p);
      if (!c) { c = { h: hiddenKind(p), block: !getComputedStyle(p).display.startsWith("inline") }; cache.set(p, c); }
      if (c.h === "none") continue;
      if (c.h) { if (hidLen < 3000) { hid.push(t); hidLen += t.length; } continue; }
      if (visLen < limit) { vis.push((c.block ? "\n" : " ") + t); visLen += t.length; }
    }
    return { text: vis.join("").replace(/\n\s*\n+/g, "\n").trim().slice(0, limit), hiddenText: hid.join(" ").slice(0, 3000) };
  }

  function readPage({ query = "" } = {}) {
    refs.clear(); nextRef = 1;
    const found = [], info = { captcha: false, crossFrames: 0 };
    collect(document.documentElement, found, info, 0, { n: 0 });
    if (document.querySelector(".g-recaptcha,.h-captcha,.cf-turnstile,[data-sitekey]")) info.captcha = true;

    const words = String(query).toLowerCase().split(/\W+/).filter((w) => w.length > 2);
    const cands = [];
    found.forEach((el, order) => {
      if (!visible(el)) return;
      const r = absRect(el);
      const inView = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      const near = r.top < innerHeight * 2 && r.bottom > -innerHeight * 0.5;
      const name = nameOf(el);
      const hit = words.length && words.some((w) => name.toLowerCase().includes(w));
      const score = (inView ? 2 : near ? 1 : 0) + (hit ? 3 : 0);
      if (score > 0 || el.type === "file") cands.push({ el, r, name, score, order });
    });
    // budget: take the best-scoring elements until the character budget is spent, then restore reading order
    cands.sort((a, b) => b.score - a.score || a.order - b.order);
    const chosen = [];
    let used = 0;
    for (const c of cands) {
      if (chosen.length >= 220 || used > 7500) break;
      chosen.push(c); used += c.name.length + 40;
    }
    chosen.sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);

    let overlay = false;
    const lines = chosen.map(({ el, name }) => {
      const id = nextRef++;
      refs.set(id, el);
      const tag = el.tagName.toLowerCase();
      const kind = el.getAttribute("role") || (tag === "input" ? `input:${el.type}` : tag);
      const val = el.type === "password" ? "" : el.value && el.type !== "file" ? ` value="${String(el.value).slice(0, 40)}"` : "";
      const flags = [
        el.checked && "checked", el.getAttribute("aria-checked") === "true" && "checked",
        el.getAttribute("aria-expanded") && `expanded=${el.getAttribute("aria-expanded")}`,
        el.getAttribute("aria-selected") === "true" && "selected",
        el.required && "required", el.readOnly && "readonly", el.disabled && "disabled",
        el.ownerDocument !== document && "in-iframe",
      ].filter(Boolean);
      const ov = inOverlay(el);
      if (ov) { overlay = true; flags.push("in-overlay"); }
      return `[${id}] ${kind} "${name}"${val}${flags.length ? ` (${flags.join(", ")})` : ""}`;
    });

    const { text, hiddenText } = pageText(3500);
    const hints = [];
    if (overlay) hints.push("A cookie/consent banner or dialog is open. Deal with it first (prefer 'reject' or 'necessary only').");
    if (info.captcha) hints.push("A CAPTCHA appears to be on this page. Do not try to solve it: call ask_user.");
    if (info.crossFrames) hints.push(`${info.crossFrames} cross-origin frame(s) are not readable. Use screenshot + click_at for them.`);
    if (!lines.length) hints.push("No interactive elements found. The page may still be loading or drawn on a canvas: try wait or screenshot.");
    return {
      url: location.href, title: document.title, viewport: `${innerWidth}x${innerHeight}`,
      scroll: `${Math.round(scrollY)}/${Math.max(0, document.documentElement.scrollHeight - innerHeight)}`,
      lines, omitted: Math.max(0, cands.length - chosen.length), text, hiddenText, hints, captcha: info.captcha,
    };
  }

  const getEl = (ref) => {
    const el = refs.get(Number(ref));
    if (!el || !el.isConnected) throw new Error(`ref ${ref} not found; call read_page again`);
    return el;
  };

  function deepFromPoint(x, y) {
    let el = document.elementFromPoint(x, y), ox = 0, oy = 0;
    for (let i = 0; i < 4 && el && /^I?FRAME$/.test(el.tagName); i++) {
      let d = null;
      try { d = el.contentDocument; } catch { break; }
      if (!d) break;
      const r = el.getBoundingClientRect(); ox += r.left; oy += r.top;
      const inner = d.elementFromPoint(x - ox, y - oy);
      if (!inner) break;
      el = inner;
    }
    for (let i = 0; i < 4 && el?.shadowRoot; i++) {
      const inner = el.shadowRoot.elementFromPoint(x - ox, y - oy);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  }
  const activeEl = () => {
    let el = document.activeElement;
    for (let i = 0; i < 4 && el; i++) {
      if (el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
      else if (/^I?FRAME$/.test(el.tagName)) { try { el = el.contentDocument?.activeElement || el; } catch { break; } if (/^I?FRAME$/.test(el.tagName)) break; }
      else break;
    }
    return el;
  };

  async function aim(el, ref) {
    const target = el.getClientRects().length ? el : (el.closest?.("label") || el.parentElement || el);
    target.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    await pace(120);
    const r = absRect(target);
    const x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2;
    lock(target, ref);
    await moveTo(x, y);
    return { x, y };
  }

  const setNative = (el, v) => {
    const win = winOf(el);
    const proto = el.tagName === "TEXTAREA" ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
  };
  const focused = (ref) => (ref != null ? getEl(ref) : activeEl());
  const mouse = (el, x, y) => {
    const view = winOf(el);
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup"])
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, composed: true, clientX: x, clientY: y, view }));
    el.focus?.(); el.click?.();
  };
  const textOf = (el) => (el ? (el.getAttribute?.("aria-label") || el.innerText || el.value || el.alt || "").replace(/\s+/g, " ").trim().slice(0, 80) : "");

  // ---------- actions ----------
  const api = {
    setActive(on) {
      ensureOverlay();
      glow.forEach((g) => g.classList.toggle("on", on));
      pill.classList.toggle("on", on);
      if (!on) { cursor.classList.remove("on", "idle"); unlock(); }
      return "ok";
    },
    setLabel(t) {
      ensureOverlay();
      const thinking = /^Thinking/.test(t || "");
      label.textContent = thinking ? "AI Browser Pilot" : String(t).slice(0, 40);
      pillText.textContent = t || "AI Browser Pilot";
      pill.classList.toggle("think", thinking);
      cursor.classList.toggle("idle", thinking && cursor.classList.contains("on"));
      pill.classList.remove("pop"); void pill.offsetWidth; pill.classList.add("pop");
      return "ok";
    },
    setVisible(v) { ensureOverlay(); host.style.visibility = v ? "visible" : "hidden"; return "ok"; },
    flash() { ensureOverlay(); temp("flash", null, null, 520); return "ok"; },
    viewport: () => ({ w: innerWidth, h: innerHeight }),
    readPage,
    isPassword: ({ ref }) => focused(ref)?.type === "password",
    unlock() { unlock(); return "ok"; },
    // wait until the DOM has been quiet for `quiet` ms (or `timeout` passes): replaces fixed sleeps after actions
    settle({ timeout = 1800, quiet = 350 } = {}) {
      return new Promise((resolve) => {
        let t;
        const done = () => { mo.disconnect(); clearTimeout(t); clearTimeout(cap); resolve("settled"); };
        const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(done, quiet); });
        mo.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
        t = setTimeout(done, quiet);
        const cap = setTimeout(done, timeout);
      });
    },
    // facts the risk gate needs about the element an action is about to touch
    describe({ ref, x, y }) {
      const el = ref != null ? getEl(ref) : deepFromPoint(x, y);
      if (!el) return {};
      const a = el.closest?.("a");
      return {
        name: textOf(el), tag: el.tagName.toLowerCase(), type: el.type || "", role: el.getAttribute?.("role") || "",
        href: el.href || a?.href || "", download: !!(el.hasAttribute?.("download") || a?.hasAttribute("download")),
        autocomplete: el.getAttribute?.("autocomplete") || "", label: el.labels?.[0]?.innerText?.slice(0, 60) || "", inForm: !!el.form,
      };
    },
    // animate to a target and report viewport coordinates (used for trusted/real input)
    async locate({ ref, x, y }) {
      ensureOverlay();
      if (ref != null) ({ x, y } = await aim(getEl(ref), ref));
      else {
        const el = deepFromPoint(x, y);
        if (el) lock(el);
        await moveTo(x, y);
      }
      ripple(x, y);
      setTimeout(() => unlock(), 700);
      return { x, y };
    },
    async clear() {
      const el = activeEl();
      if (el?.isContentEditable) el.textContent = "";
      else if (el && "value" in el) { setNative(el, ""); el.dispatchEvent(new Event("input", { bubbles: true })); }
      return "ok";
    },
    async click({ ref }) {
      const el = getEl(ref);
      const { x, y } = await aim(el, ref);
      ripple(x, y);
      await pace(150);
      mouse(el, x, y);
      unlock();
      await api.settle();
      return `clicked [${ref}]`;
    },
    async click_at({ x, y }) {
      ensureOverlay();
      const el = deepFromPoint(x, y);
      if (!el) throw new Error(`nothing at (${x}, ${y})`);
      lock(el);
      await moveTo(x, y);
      ripple(x, y);
      await pace(150);
      mouse(el, x, y);
      unlock();
      await api.settle();
      return `clicked at (${x}, ${y}) on <${el.tagName.toLowerCase()}>`;
    },
    async type({ ref, text, submit }) {
      const el = focused(ref);
      if (!el) throw new Error("no element to type into; click a field first");
      if (el.type === "password") throw new Error("Refusing to type into a password field. Ask the user to do it.");
      if (ref != null) { await aim(el, ref); el.focus(); }
      if (el.isContentEditable) el.textContent = ""; else setNative(el, "");
      for (const ch of String(text)) { // char-by-char so frameworks and the eye both see it
        if (el.isContentEditable) el.textContent += ch; else setNative(el, el.value + ch);
        el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, data: ch, inputType: "insertText" }));
        await pace(25);
      }
      el.dispatchEvent(new Event("change", { bubbles: true }));
      unlock();
      if (submit) await api.press_key({ key: "Enter" });
      return ref != null ? `typed into [${ref}]` : "typed into focused field";
    },
    async press_key({ key }) {
      const el = activeEl() || document.body;
      for (const t of ["keydown", "keypress", "keyup"])
        el.dispatchEvent(new KeyboardEvent(t, { key, code: key, bubbles: true, composed: true, cancelable: true }));
      if (key === "Enter") el.form?.requestSubmit?.();
      await api.settle();
      return `pressed ${key}`;
    },
    async scroll({ direction = "down", amount = 0.8 }) {
      ensureOverlay();
      const up = direction === "up";
      temp("scr" + (up ? " up" : ""), null, null, 850).textContent = up ? "▲" : "▼";
      scrollBy({ top: innerHeight * amount * (up ? -1 : 1), behavior: "smooth" });
      await pace(500);
      return `scrolled ${direction}`;
    },
    async upload_file({ ref, name, mime, b64 }) {
      const el = getEl(ref);
      if (el.type !== "file") throw new Error(`[${ref}] is not a file input`);
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type: mime || "application/octet-stream" }));
      await aim(el, ref);
      el.files = dt.files;
      el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
      unlock();
      return `attached ${name} to [${ref}]`;
    },
  };

  window.__bp = api;
})();
