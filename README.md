# ZuKanji (図漢字)

A fast, offline-ready Progressive Web App for exploring all **2,136 Jōyō kanji** with animated Japanese stroke order, interactive component highlighting, readings, meanings, example words, and usage sentences.

## Features (v1)

- **Instant Chunked Startup**: Loads only metadata + Grade 1 (~15 KB gzipped) on first paint with zero external font fetches, then loads additional grade chunks lazily as you scroll, switch tabs, or search.
- **Kanji Grid & Multi-Component Filter**: Browse all 2,136 Jōyō kanji filtered by school grade (Grade 1–6 & Secondary), sorted by grade/strokes/frequency, or narrowed using the collapsible 241-component picker with stroke-count tabs and live co-occurrence matching.
- **Instant Search**: Filter by kanji character, English meaning, hiragana, katakana, romaji, or radical/component.
- **Animated Stroke Order**: Tapping any kanji loads its compact 1-of-64 shard (~26 KB gzipped) containing KanjiVG stroke order, component tree, example words, and usage sentences, with replay, pause/resume, step controls, speed toggle (`0.5×` / `1×` / `1.5×`), stroke numbers, and clickable stroke strip.
- **Interactive Writing Practice**: Switch to the **Practice** tab to draw each stroke directly on the *masume* canvas with real-time, offline geometric stroke checking (order, direction, position, and accuracy scoring), animated start-point hints, and Trace / Memory guide modes.
- **Interactive Components**: View the classical Kangxi radical, KanjiVG structural components (hover or tap to highlight their exact strokes on the canvas, filter the grid, or jump to a component kanji), and KRADFILE visual parts.
- **Example Words & Usage Examples**: Up to 6 common JMdict words per kanji with per-kanji `<ruby>` furigana from JmdictFurigana (prioritizing reading diversity) plus up to 2 short Japanese–English usage sentences from Tatoeba / Tanaka Corpus.
- **Readings & Meanings**: On'yomi (katakana), Kun'yomi (with okurigana styling), Nanori (name readings), and English meanings from KANJIDIC2.
- **Mobile-Friendly Offline PWA**: Swipe down from the grab handle or top bar to dismiss the mobile detail sheet, automatic caching of visited grades and shards, and one-click **Download all for offline** in the info modal.

## Running Locally

Start the built-in zero-dependency HTTP/1.1 + Brotli/Gzip server:

```bash
node scripts/serve.mjs
```

Or use any static file server (e.g., GitHub Pages, Cloudflare Pages, or `python3 -m http.server 8080`).

## Rebuilding the Dataset

To refresh `data/meta.json`, `data/chunks/*.json`, and `data/strokes/{00..3f}.json` from upstream releases:

1. Download into `raw/`:
   - `kanjidic2-en-*.json.tgz`, `kradfile-*.json.tgz`, and `jmdict-examples-eng-*.json.tgz` from [scriptin/jmdict-simplified](https://github.com/scriptin/jmdict-simplified/releases)
   - `kanjivg-*.xml.gz` from [KanjiVG/kanjivg](https://github.com/KanjiVG/kanjivg/releases)
   - `JmdictFurigana.json.tar.gz` from [Doublevil/JmdictFurigana](https://github.com/Doublevil/JmdictFurigana/releases)
2. Run:

```bash
python3 scripts/build_data.py --raw-dir raw --out-dir data
```

## Open Data Licenses & Attribution

- **KanjiVG** (stroke order & component trees): Copyright &copy; Ulrich Apel, licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- **KANJIDIC2, KRADFILE & JMdict** (readings, meanings, radicals, vocabulary): Copyright &copy; Electronic Dictionary Research and Development Group (EDRDG), licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), packaged as JSON via [jmdict-simplified](https://github.com/scriptin/jmdict-simplified).
- **JmdictFurigana** (per-kanji furigana alignment): Copyright &copy; Doublevil, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Tatoeba / Tanaka Corpus** (usage example sentences): Licensed under [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/).
