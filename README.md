# ZuKanji (図漢字)

A fast, offline-ready Progressive Web App for exploring all **2,136 Jōyō kanji** with animated Japanese stroke order, interactive component highlighting, readings, and meanings.

## Features (v1)

- **Instant Chunked Startup**: Loads only metadata + Grade 1 (~12 KB compressed) on first paint with zero external font fetches, then loads additional grade chunks lazily as you scroll, switch tabs, or search.
- **Kanji Grid**: Browse all 2,136 Jōyō kanji filtered by school grade (Grade 1–6 & Secondary) or sorted by grade, stroke count, or frequency.
- **Instant Search**: Filter by kanji character, English meaning, hiragana, katakana, romaji, or radical/component.
- **Animated Stroke Order**: Tapping any kanji loads its compact 1-of-64 KanjiVG stroke shard (~15 KB compressed) and immediately animates its Japanese stroke order with replay, pause/resume, step-by-step controls, speed toggle (`0.5×` / `1×` / `1.5×`), stroke numbers, and clickable stroke strip.
- **Interactive Components**: View the classical Kangxi radical, KanjiVG structural components (hover or tap to highlight their exact strokes on the canvas, filter the grid, or jump to a component kanji), and KRADFILE visual parts.
- **Readings & Meanings**: On'yomi (katakana), Kun'yomi (with okurigana styling), Nanori (name readings), and English meanings from KANJIDIC2.
- **Offline PWA**: Precaches the core shell + Grade 1, caches visited grades and strokes automatically, and offers a one-click **Download all for offline** option in the info modal.

## Running Locally

Start the built-in zero-dependency HTTP/1.1 + Brotli/Gzip server:

```bash
node scripts/serve.mjs
```

Or use any static file server (e.g., GitHub Pages, Cloudflare Pages, or `python3 -m http.server 8080`).

## Rebuilding the Dataset

To refresh `data/meta.json`, `data/chunks/*.json`, and `data/strokes/{00..3f}.json` from upstream releases:

1. Download `kanjidic2-en-*.json.tgz` and `kradfile-*.json.tgz` from [scriptin/jmdict-simplified](https://github.com/scriptin/jmdict-simplified/releases) and `kanjivg-*.xml.gz` from [KanjiVG/kanjivg](https://github.com/KanjiVG/kanjivg/releases) into a directory (e.g. `raw/`).
2. Run:

```bash
python3 scripts/build_data.py --raw-dir raw --out-dir data
```

## Open Data Licenses & Attribution

- **KanjiVG** (stroke order & component trees): Copyright &copy; Ulrich Apel, licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- **KANJIDIC2 & KRADFILE** (readings, meanings, radicals, metadata): Copyright &copy; Electronic Dictionary Research and Development Group (EDRDG), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), packaged as JSON via [jmdict-simplified](https://github.com/scriptin/jmdict-simplified).
