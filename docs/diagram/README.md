# Rebuilding the architecture diagram

`gen_architecture.py` writes the animated SVG. Every animation period divides the 12 second loop, so frames can be captured into a seamless GIF.

```powershell
python docs/diagram/gen_architecture.py docs/architecture.svg
```

To make the GIF, screenshot the SVG at 80 virtual-time offsets (150 ms apart) with headless Chrome, then join the frames (Pillow) at 150 ms each:

```powershell
# frame i: t = 100 + 150*i ms
chrome --headless=new --disable-gpu --window-size=1600,1000 --virtual-time-budget=<t> --screenshot=f<i>.png file:///.../docs/architecture.svg
```

Colours: application blue `#2F5BEA` for the title and Side Panel, indigo `#6D4AFF` agent loop, amber `#F2A413` LLM adapters, green `#14B87A` content script, coral `#F0592B` background worker, on cream `#FAF6EC`.
