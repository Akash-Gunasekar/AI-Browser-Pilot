# Rebuilding the architecture diagram

`gen_architecture.py` writes the diagram as SVG. The README uses the static PNG.

```powershell
python docs/diagram/gen_architecture.py docs/architecture.svg --static
chrome --headless=new --window-size=1600,1000 --force-device-scale-factor=2 --screenshot=docs/architecture.png file:///.../docs/architecture.svg
```

Leave out `--static` for an animated SVG (flowing dots, pulsing ring; a seamless 12 second loop).

Colours: application blue `#2F5BEA` for the title and Side Panel, indigo `#6D4AFF` agent loop, amber `#F2A413` LLM adapters, green `#14B87A` content script, coral `#F0592B` background worker, on cream `#FAF6EC`.
