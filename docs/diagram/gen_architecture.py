"""Generates docs/architecture.svg (animated, cream + blue theme). Usage: python docs/diagram/gen_architecture.py docs/architecture.svg

The animation loops every LOOP seconds so it can be captured as a seamless GIF
(see docs/diagram/README.md). Every period below divides LOOP.
"""
import re
import sys

STATIC = "--static" in sys.argv   # still image: no animation elements at all
OUT = next((x for x in sys.argv[1:] if not x.startswith("--")), "architecture.svg")
LOOP = 12          # seconds for one full loop
DOT = 6            # seconds for a data dot to travel its arrow (two trips per loop)

BLUE = "#2F5BEA"   # the application blue (title, panel accents)
INK, DIM, SOFT = "#1F2433", "#5C6177", "#7F88AD"
# accent: (main, ink for text on cream, band start, band end)
PANEL = (BLUE, "#1E40AF", "#2447C9", "#3B6BFF")
AGENT = ("#6D4AFF", "#4C32D9", "#5B3CE0", "#8A6CFF")
LLM = ("#F2A413", "#9A5F00", "#B96A00", "#E39406")
CONTENT = ("#14B87A", "#0B7D52", "#0A8A5B", "#16B87E")
WORKER = ("#F0592B", "#B93810", "#C23A12", "#F0592B")

def pale(hex_, k=0.8):  # mix an accent with cream: a light highlight that keeps dark text readable
    c = [int(hex_[i:i + 2], 16) for i in (1, 3, 5)]; w = (0xFF, 0xFD, 0xF7)
    return "#%02X%02X%02X" % tuple(round(a_ * (1 - k) + b_ * k) for a_, b_ in zip(c, w))


F = "font-family=\"'Segoe UI',system-ui,-apple-system,sans-serif\""
M = "font-family=\"Consolas,'SF Mono',monospace\""
s = []
a = s.append

a(f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1600 1000" width="1600" height="1000">
<defs>
<pattern id="dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="{INK}" opacity=".08"/></pattern>
<radialGradient id="w1" cx=".08" cy=".1" r=".6"><stop offset="0" stop-color="{BLUE}" stop-opacity=".26"/><stop offset="1" stop-color="{BLUE}" stop-opacity="0"/></radialGradient>
<radialGradient id="w2" cx=".95" cy=".08" r=".5"><stop offset="0" stop-color="{LLM[0]}" stop-opacity=".22"/><stop offset="1" stop-color="{LLM[0]}" stop-opacity="0"/></radialGradient>
<radialGradient id="w3" cx=".92" cy=".97" r=".55"><stop offset="0" stop-color="{CONTENT[0]}" stop-opacity=".24"/><stop offset="1" stop-color="{CONTENT[0]}" stop-opacity="0"/></radialGradient>
<radialGradient id="w4" cx=".35" cy=".98" r=".5"><stop offset="0" stop-color="{AGENT[0]}" stop-opacity=".16"/><stop offset="1" stop-color="{AGENT[0]}" stop-opacity="0"/></radialGradient>
<filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="drop" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#1F2433" flood-opacity=".14"/></filter>''')
for name, c in (("panel", PANEL), ("agent", AGENT), ("llm", LLM), ("content", CONTENT), ("worker", WORKER)):
    a(f'<linearGradient id="band-{name}" x1="0" x2="1"><stop offset="0" stop-color="{c[0]}" stop-opacity=".30"/><stop offset="1" stop-color="{c[0]}" stop-opacity=".12"/></linearGradient>')
a(f'''</defs>
<rect width="1600" height="1000" fill="#FAF6EC"/>
<rect width="1600" height="1000" fill="url(#w1)"/><rect width="1600" height="1000" fill="url(#w2)"/>
<rect width="1600" height="1000" fill="url(#w3)"/><rect width="1600" height="1000" fill="url(#w4)"/>
<rect width="1600" height="1000" fill="url(#dots)"/>
<text x="80" y="82" {F} font-size="40" font-weight="700" fill="{BLUE}">AI Browser Pilot</text>
<rect x="82" y="94" width="150" height="4" rx="2" fill="{BLUE}"/><rect x="236" y="94" width="40" height="4" rx="2" fill="{AGENT[0]}"/><rect x="280" y="94" width="24" height="4" rx="2" fill="{CONTENT[0]}"/><rect x="308" y="94" width="14" height="4" rx="2" fill="{LLM[0]}"/>
<text x="82" y="126" {F} font-size="16" fill="{DIM}" letter-spacing="3">ARCHITECTURE  ·  CHROME MV3 EXTENSION  ·  BRING YOUR OWN KEY</text>''')


def PULSE(i, c):  # ring label lights up as the orbiting dot passes it
    b = f"{i * (LOOP / 4) - 1.2 - LOOP}s"
    return (f'<animate attributeName="stroke-opacity" values=".4;1;.4;.4" keyTimes="0;.1;.3;1" dur="{LOOP}s" begin="{b}" repeatCount="indefinite"/>'
            f'<animate attributeName="fill" values="#FFFDF7;{pale(c[0], .62)};#FFFDF7;#FFFDF7" keyTimes="0;.1;.3;1" dur="{LOOP}s" begin="{b}" repeatCount="indefinite"/>')


def box(x, y, w, h, key, c, title, sub, dash=False):
    d = ' stroke-dasharray="10 8"' if dash else ""
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="22" fill="#FFFDF7" stroke="{c[0]}" stroke-width="2.5"{d} filter="url(#drop)"/>')
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="22" fill="{c[0]}" opacity=".06"/>')
    # coloured header band, clipped to the box's rounded top
    a(f'<clipPath id="c-{key}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="22"/></clipPath>')
    a(f'<rect x="{x}" y="{y}" width="{w}" height="78" fill="url(#band-{key})" clip-path="url(#c-{key})"/>')
    a(f'<rect x="{x}" y="{y+76}" width="{w}" height="2.5" fill="{c[0]}" opacity=".55" clip-path="url(#c-{key})"/>' if h > 80 else '')
    a(f'<text x="{x+24}" y="{y+42}" {F} font-size="23" font-weight="700" fill="{c[1]}">{title}</text>')
    a(f'<text x="{x+24}" y="{y+65}" {M} font-size="13" fill="{DIM}">{sub}</text>')


def chip(x, y, w, h, c, t1, t2):
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{c[0]}" fill-opacity=".14" stroke="{c[0]}" stroke-opacity=".9" stroke-width="1.6"/>')
    a(f'<rect x="{x}" y="{y+10}" width="5" height="{h-20}" rx="2.5" fill="{c[0]}"/>')
    a(f'<text x="{x+20}" y="{y+34}" {F} font-size="17" font-weight="600" fill="{INK}">{t1}</text>')
    a(f'<text x="{x+20}" y="{y+58}" {M} font-size="12.5" fill="{c[1]}">{t2}</text>')


# user
a(f'<circle cx="110" cy="520" r="54" fill="#FFFDF7" stroke="{BLUE}" stroke-width="3" filter="url(#drop)"/>')
a(f'<circle cx="110" cy="504" r="12" fill="{BLUE}"/><path d="M86 548 q24 -28 48 0" fill="{BLUE}"/>')
a(f'<text x="110" y="604" {F} font-size="19" font-weight="700" fill="{INK}" text-anchor="middle">You</text>')
a(f'<text x="110" y="626" {M} font-size="12" fill="{DIM}" text-anchor="middle">a goal in words</text>')

# background worker + side panel
box(260, 150, 300, 78, "worker", WORKER, "Background worker", "runs the agent · outlives the panel")
box(260, 320, 300, 400, "panel", PANEL, "Side Panel", "sidepanel.html · .js")
chip(284, 410, 252, 76, PANEL, "Chat &amp; history", "markdown · tool steps · memory")
chip(284, 498, 252, 76, PANEL, "Bring your own key", "session or encrypted")
chip(284, 586, 252, 76, PANEL, "Provider &amp; model", "Anthropic | OpenAI | local")

# agent loop
box(640, 280, 320, 480, "agent", AGENT, "Agent loop", "agent.js · runs in the worker")
cx, cy, r = 800, 540, 100
RING_ANIM = "" if STATIC else f'<animate attributeName="stroke-dashoffset" from="0" to="-42" dur="{LOOP}s" repeatCount="indefinite"/>'
a(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{AGENT[0]}" fill-opacity=".07" stroke="{AGENT[0]}" stroke-opacity=".6" stroke-width="2.5" stroke-dasharray="4 10">{RING_ANIM}</circle>')
if STATIC:
    a(f'<circle cx="{cx + r * 0.7071:.1f}" cy="{cy - r * 0.7071:.1f}" r="8" fill="{AGENT[0]}" filter="url(#glow)"/>')
else:
    a(f'<circle r="8" fill="{AGENT[0]}" filter="url(#glow)"><animateMotion dur="{LOOP}s" repeatCount="indefinite" path="M{cx} {cy-r} A{r} {r} 0 1 1 {cx-0.01} {cy-r}"/></circle>')
for i, (lab, c, dx, dy) in enumerate([("READ", PANEL, 0, -r), ("THINK", AGENT, r, 0), ("ACT", CONTENT, 0, r), ("VERIFY", LLM, -r, 0)]):
    x, y = cx + dx, cy + dy
    pulse = "" if STATIC else PULSE(i, c)
    a(f'<rect x="{x-42}" y="{y-17}" width="84" height="34" rx="17" fill="#FFFDF7" stroke="{c[0]}" stroke-width="2.5">{pulse}</rect>')
    a(f'<text x="{x}" y="{y+5}" {F} font-size="13" font-weight="700" fill="{c[1]}" text-anchor="middle">{lab}</text>')
a(f'<text x="{cx}" y="{cy-2}" {F} font-size="32" font-weight="700" fill="{AGENT[1]}" text-anchor="middle">≤ 25</text><text x="{cx}" y="{cy+22}" {M} font-size="12" fill="{DIM}" text-anchor="middle">steps</text>')
for i, (t, c) in enumerate([("site policy", PANEL), ("risk gate", WORKER), ("guard", CONTENT)]):
    x = 662 + i * 98
    a(f'<rect x="{x}" y="696" width="86" height="34" rx="17" fill="{c[0]}" fill-opacity=".16" stroke="{c[0]}" stroke-width="1.6"/><text x="{x+43}" y="718" {F} font-size="13" font-weight="600" fill="{c[1]}" text-anchor="middle">{t}</text>')

# llm adapters
box(1060, 150, 460, 290, "llm", LLM, "LLM adapters", "llm.js · tool calling")
chip(1084, 240, 206, 84, LLM, "Anthropic", "Messages · tool_use")
chip(1302, 240, 206, 84, LLM, "OpenAI / local", "Chat · tool_calls")
a(f'<text x="1084" y="362" {M} font-size="13" fill="{INK}">addUser()  ·  step()  ·  addResults()</text>')
a(f'<text x="1084" y="388" {M} font-size="12.5" fill="{DIM}">key goes only to its own API host</text>')
a(f'<text x="1084" y="412" {M} font-size="12.5" fill="{DIM}">old page snapshots shrunk each turn</text>')

# content script
box(1060, 520, 460, 340, "content", CONTENT, "Content script", "injected into the active tab", dash=True)
if not STATIC: a(f'<rect x="1060" y="520" width="460" height="340" rx="22" fill="none" stroke="{CONTENT[0]}" stroke-width="4" pathLength="1600" stroke-dasharray="46 {1600-46}" filter="url(#glow)"><animate attributeName="stroke-dashoffset" from="0" to="-1600" dur="{LOOP}s" repeatCount="indefinite"/></rect>')
chip(1084, 604, 206, 84, CONTENT, "Page reader", "shadow DOM · iframes")
chip(1302, 604, 206, 84, WORKER, "Animated cursor", "arc · trail · target lock")
chip(1084, 704, 206, 84, PANEL, "Glow border", "conic-gradient frame")
chip(1302, 704, 206, 84, AGENT, "Actions", "click · type · screenshot")
a(f'<text x="1084" y="830" {M} font-size="12.5" fill="{DIM}">closed shadow DOM · status pill · trusted input via debugger</text>')

# arrows + travelling dots (each arrow takes its sender's colour)
paths = {
    "p1": ("M170 520 H260", BLUE), "p2": ("M560 540 H640", PANEL[0]),
    "p3": ("M960 480 C1010 480 1010 340 1060 340", LLM[0]), "p3r": ("M1060 410 C1010 410 1010 530 960 530", LLM[0]),
    "p4": ("M960 610 C1010 610 1010 700 1060 700", CONTENT[0]), "p4r": ("M1060 770 C1010 770 1010 670 960 670", CONTENT[0]),
    "p5": ("M410 228 V320", WORKER[0]),
}
for k, (d, col) in paths.items():
    a(f'<marker id="ah-{k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto"><path d="M0 1 L9 5 L0 9z" fill="{col}"/></marker>')
    a(f'<path id="{k}" d="{d}" fill="none" stroke="{col}" stroke-opacity=".75" stroke-width="3" stroke-linecap="round" marker-end="url(#ah-{k})"/>')
def point_on(d, t):  # position at fraction t along a simple path: "M x y H x", "M x y V y" or "M x y C ..."
    n = [float(v) for v in re.findall(r"-?\d+\.?\d*", d)]
    if "C" in d:
        (x0, y0, x1, y1, x2, y2, x3, y3), u = n, 1 - t
        return tuple(u**3 * a_ + 3 * u * u * t * b_ + 3 * u * t * t * c_ + t**3 * e_ for a_, b_, c_, e_ in ((x0, x1, x2, x3), (y0, y1, y2, y3)))
    if "H" in d: return (n[0] + (n[2] - n[0]) * t, n[1])
    return (n[0], n[1] + (n[2] - n[1]) * t)


if STATIC:  # a still keeps the "data is flowing" cue: one dot per arrow, spread out so they don't line up
    for i, (k, (d, col)) in enumerate(paths.items()):
        x_, y_ = point_on(d, 0.42 + 0.07 * (i % 3))
        a(f'<circle cx="{x_:.1f}" cy="{y_:.1f}" r="6.5" fill="{col}" filter="url(#glow)"/>')
for i, (k, (d, col)) in enumerate([] if STATIC else paths.items()):
    for trip in range(LOOP // DOT):
        a(f'<circle r="6.5" fill="{col}" filter="url(#glow)"><animateMotion dur="{DOT}s" begin="{-(i*0.8 + trip*DOT)}s" repeatCount="indefinite"><mpath xlink:href="#{k}"/></animateMotion></circle>')
a(f'<text x="1010" y="312" {M} font-size="12.5" font-weight="700" fill="{LLM[1]}" text-anchor="middle">tools</text>')
a(f'<text x="1010" y="585" {M} font-size="12.5" font-weight="700" fill="{CONTENT[1]}" text-anchor="middle">scripting</text>')
a(f'<text x="1010" y="800" {M} font-size="12.5" font-weight="700" fill="{CONTENT[1]}" text-anchor="middle">snapshot</text>')

# footer
a(f'<rect x="80" y="920" width="1440" height="1" fill="{INK}" opacity=".16"/>')
a(f'<text x="80" y="954" {F} font-size="15" fill="{DIM}">Independent open-source project · not affiliated with Anthropic or OpenAI · keys never leave your device except to the provider you pick</text>')
a('</svg>')
open(OUT, "w", encoding="utf-8").write("\n".join(s))
print("wrote", OUT)
