#!/usr/bin/env python3
"""Build compact, chunked static JSON datasets for ZuKanji PWA.

Combines:
- KANJIDIC2 (EDRDG, CC BY-SA 4.0) via jmdict-simplified JSON
- KRADFILE (EDRDG, CC BY-SA 4.0) via jmdict-simplified JSON
- KanjiVG (Ulrich Apel, CC BY-SA 3.0) XML

Outputs:
- data/meta.json: Version metadata, chunk manifest, and 214 Kangxi radicals (~5 KB)
- data/chunks/{id}.json: Grade-aligned kanji chunks (~14-55 KB each) for instant startup
- data/strokes/{00..3f}.json: 64 small SVG stroke & component shards (~39 KB avg)
"""

from __future__ import annotations

import argparse
import glob
import gzip
import json
import os
import shutil
import tarfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

KVG_NS = "{http://kanjivg.tagaini.net}"
STROKE_SHARD_COUNT = 64
SECONDARY_CHUNK_SIZE = 280

# 214 Kangxi classical radicals: number -> (glyph, English meaning)
KANGXI_RADICALS: dict[int, tuple[str, str]] = {
    1: ("一", "one"), 2: ("丨", "line"), 3: ("丶", "dot"), 4: ("丿", "slash"),
    5: ("乙", "second"), 6: ("亅", "hook"), 7: ("二", "two"), 8: ("亠", "lid"),
    9: ("人", "person"), 10: ("儿", "legs"), 11: ("入", "enter"), 12: ("八", "eight"),
    13: ("冂", "wide"), 14: ("冖", "cover"), 15: ("冫", "ice"), 16: ("几", "table"),
    17: ("凵", "open box"), 18: ("刀", "knife"), 19: ("力", "power"), 20: ("勹", "wrap"),
    21: ("匕", "spoon"), 22: ("匚", "box"), 23: ("匸", "hiding"), 24: ("十", "ten"),
    25: ("卜", "divination"), 26: ("卩", "seal"), 27: ("厂", "cliff"), 28: ("厶", "private"),
    29: ("又", "again"), 30: ("口", "mouth"), 31: ("囗", "enclosure"), 32: ("土", "earth"),
    33: ("士", "scholar"), 34: ("夂", "go"), 35: ("夊", "go slowly"), 36: ("夕", "evening"),
    37: ("大", "big"), 38: ("女", "woman"), 39: ("子", "child"), 40: ("宀", "roof"),
    41: ("寸", "inch"), 42: ("小", "small"), 43: ("尢", "lame"), 44: ("尸", "corpse"),
    45: ("屮", "sprout"), 46: ("山", "mountain"), 47: ("巛", "river"), 48: ("工", "work"),
    49: ("己", "oneself"), 50: ("巾", "cloth"), 51: ("干", "dry"), 52: ("幺", "short thread"),
    53: ("广", "dotted cliff"), 54: ("廴", "long stride"), 55: ("廾", "two hands"), 56: ("弋", "shoot"),
    57: ("弓", "bow"), 58: ("彐", "snout"), 59: ("彡", "bristle"), 60: ("彳", "step"),
    61: ("心", "heart"), 62: ("戈", "halberd"), 63: ("戸", "door"), 64: ("手", "hand"),
    65: ("支", "branch"), 66: ("攴", "rap"), 67: ("文", "script"), 68: ("斗", "dipper"),
    69: ("斤", "axe"), 70: ("方", "square"), 71: ("无", "not"), 72: ("日", "sun"),
    73: ("曰", "say"), 74: ("月", "moon"), 75: ("木", "tree"), 76: ("欠", "lack"),
    77: ("止", "stop"), 78: ("歹", "death"), 79: ("殳", "weapon"), 80: ("毋", "do not"),
    81: ("比", "compare"), 82: ("毛", "fur"), 83: ("氏", "clan"), 84: ("气", "steam"),
    85: ("水", "water"), 86: ("火", "fire"), 87: ("爪", "claw"), 88: ("父", "father"),
    89: ("爻", "trigrams"), 90: ("爿", "split wood"), 91: ("片", "slice"), 92: ("牙", "fang"),
    93: ("牛", "cow"), 94: ("犬", "dog"), 95: ("玄", "profound"), 96: ("玉", "jade"),
    97: ("瓜", "melon"), 98: ("瓦", "tile"), 99: ("甘", "sweet"), 100: ("生", "life"),
    101: ("用", "use"), 102: ("田", "field"), 103: ("疋", "bolt of cloth"), 104: ("疒", "sickness"),
    105: ("癶", "footsteps"), 106: ("白", "white"), 107: ("皮", "skin"), 108: ("皿", "dish"),
    109: ("目", "eye"), 110: ("矛", "spear"), 111: ("矢", "arrow"), 112: ("石", "stone"),
    113: ("示", "spirit"), 114: ("禸", "track"), 115: ("禾", "grain"), 116: ("穴", "cave"),
    117: ("立", "stand"), 118: ("竹", "bamboo"), 119: ("米", "rice"), 120: ("糸", "silk"),
    121: ("缶", "jar"), 122: ("网", "net"), 123: ("羊", "sheep"), 124: ("羽", "feather"),
    125: ("老", "old"), 126: ("而", "and"), 127: ("耒", "plow"), 128: ("耳", "ear"),
    129: ("聿", "brush"), 130: ("肉", "meat"), 131: ("臣", "minister"), 132: ("自", "self"),
    133: ("至", "arrive"), 134: ("臼", "mortar"), 135: ("舌", "tongue"), 136: ("舛", "oppose"),
    137: ("舟", "boat"), 138: ("艮", "stopping"), 139: ("色", "color"), 140: ("艸", "grass"),
    141: ("虍", "tiger"), 142: ("虫", "insect"), 143: ("血", "blood"), 144: ("行", "walk"),
    145: ("衣", "clothes"), 146: ("襾", "cover"), 147: ("見", "see"), 148: ("角", "horn"),
    149: ("言", "speech"), 150: ("谷", "valley"), 151: ("豆", "bean"), 152: ("豕", "pig"),
    153: ("豸", "badger"), 154: ("貝", "shell"), 155: ("赤", "red"), 156: ("走", "run"),
    157: ("足", "foot"), 158: ("身", "body"), 159: ("車", "cart"), 160: ("辛", "bitter"),
    161: ("辰", "morning"), 162: ("辵", "walk"), 163: ("邑", "city"), 164: ("酉", "wine"),
    165: ("釆", "distinguish"), 166: ("里", "village"), 167: ("金", "gold"), 168: ("長", "long"),
    169: ("門", "gate"), 170: ("阜", "mound"), 171: ("隶", "slave"), 172: ("隹", "short-tailed bird"),
    173: ("雨", "rain"), 174: ("青", "blue"), 175: ("非", "wrong"), 176: ("面", "face"),
    177: ("革", "leather"), 178: ("韋", "tanned leather"), 179: ("韭", "leek"), 180: ("音", "sound"),
    181: ("頁", "leaf"), 182: ("風", "wind"), 183: ("飛", "fly"), 184: ("食", "eat"),
    185: ("首", "head"), 186: ("香", "fragrant"), 187: ("馬", "horse"), 188: ("骨", "bone"),
    189: ("高", "tall"), 190: ("髟", "hair"), 191: ("鬥", "fight"), 192: ("鬯", "sacrificial wine"),
    193: ("鬲", "cauldron"), 194: ("鬼", "ghost"), 195: ("魚", "fish"), 196: ("鳥", "bird"),
    197: ("鹵", "salt"), 198: ("鹿", "deer"), 199: ("麥", "wheat"), 200: ("麻", "hemp"),
    201: ("黃", "yellow"), 202: ("黍", "millet"), 203: ("黒", "black"), 204: ("黹", "embroidery"),
    205: ("黽", "frog"), 206: ("鼎", "tripod"), 207: ("鼓", "drum"), 208: ("鼠", "rat"),
    209: ("鼻", "nose"), 210: ("齊", "even"), 211: ("歯", "tooth"), 212: ("龍", "dragon"),
    213: ("龜", "turtle"), 214: ("龠", "flute"),
}

# KRADFILE EUC-JP stand-in glyphs mapped to recognizable radical glyphs
KRAD_DISPLAY_MAP: dict[str, str] = {
    "化": "亻", "个": "𠆢", "并": "丷", "刈": "刂", "込": "⻌", "尚": "⺌",
    "忙": "忄", "扎": "扌", "汁": "氵", "犯": "犭", "艾": "艹", "邦": "⻏",
    "阡": "⻖", "老": "耂", "杰": "灬", "礼": "礻", "初": "衤", "買": "罒",
    "疔": "疒", "禹": "禸", "滴": "啇",
}

# Exact Japanese stroke counts for katakana/variant KRADFILE components
KRAD_STROKE_OVERRIDE: dict[str, int] = {
    "｜": 1, "ノ": 1,
    "ハ": 2, "マ": 2, "ユ": 2, "个": 2, "并": 2, "刈": 2, "化": 2,
    "ヨ": 3, "尚": 3, "忙": 3, "扎": 3, "汁": 3, "犯": 3, "艾": 3, "込": 3, "邦": 3, "阡": 3,
    "杰": 4, "老": 4, "礼": 4,
    "初": 5, "疔": 5, "禹": 5, "買": 5,
    "滴": 11,
}

# Concise English labels for special radical forms & stand-ins
KRAD_LABELS: dict[str, str] = {
    "亻": "person (left)",
    "氵": "water (left)",
    "扌": "hand (left)",
    "忄": "heart (left)",
    "犭": "animal (left)",
    "艹": "grass (top)",
    "⻌": "road / walk",
    "⻏": "city (right)",
    "⻖": "mound (left)",
    "刂": "knife (right)",
    "灬": "fire (bottom)",
    "礻": "spirit (left)",
    "衤": "clothes (left)",
    "疒": "sickness",
    "罒": "net (top)",
    "耂": "old (top)",
    "𠆢": "umbrella / person",
    "丷": "horns",
    "⺌": "small (top)",
    "禸": "track",
    "啇": "stem / base",
    "｜": "vertical line",
    "ノ": "diagonal slash",
    "ハ": "eight / legs",
    "マ": "katakana ma",
    "ユ": "katakana yu",
    "ヨ": "snout",
}


def load_tgz_json(pattern: str) -> dict[str, Any]:
    matches = sorted(glob.glob(pattern))
    if not matches:
        raise FileNotFoundError(f"No archive matched: {pattern}")
    with tarfile.open(matches[-1]) as tf:
        for member in tf.getmembers():
            if member.name.endswith(".json"):
                f = tf.extractfile(member)
                if f is not None:
                    return json.loads(f.read().decode("utf-8-sig"))
    raise ValueError(f"No JSON file found inside {matches[-1]}")


SKIP_MISC_TAGS = {"arch", "obs", "rare", "ok", "oK", "vulg", "derog", "chn", "sl", "col"}
SKIP_KANJI_TAGS = {"oK", "iK", "sK", "rK"}


def is_cjk_kanji(ch: str) -> bool:
    code = ord(ch)
    return (0x4E00 <= code <= 0x9FFF) or (0x3400 <= code <= 0x4DBF)


def extract_kanji_rt(target_kanji: str, furigana: list[list[str]] | None) -> str:
    """Return the reading segment assigned to target_kanji for reading-diversity ranking."""
    if not furigana:
        return ""
    for seg in furigana:
        if len(seg) == 2 and seg[0] == target_kanji:
            return seg[1]
    return ""


def build_examples_index(
    raw_dir: str,
    allowed_set: set[str],
    max_words: int = 6,
    max_sentences: int = 2,
) -> tuple[dict[str, list[Any]], dict[str, list[Any]], dict[str, str]]:
    """Index top common example words (with furigana) and usage sentences per kanji."""
    jmdict_matches = sorted(glob.glob(os.path.join(raw_dir, "jmdict-examples-eng-*.tgz")))
    if not jmdict_matches:
        return {}, {}, {}

    furigana_map: dict[tuple[str, str], list[list[str]]] = {}
    fg_path = os.path.join(raw_dir, "JmdictFurigana.json.tar.gz")
    fg_version = ""
    if os.path.exists(fg_path):
        with tarfile.open(fg_path) as tf:
            member = next((m for m in tf.getmembers() if m.name.endswith(".json")), None)
            if member is not None:
                f = tf.extractfile(member)
                if f is not None:
                    fg_list = json.loads(f.read().decode("utf-8-sig"))
                    for entry in fg_list:
                        text = entry.get("text")
                        reading = entry.get("reading")
                        segs = entry.get("furigana") or []
                        if not text or not reading or not segs:
                            continue
                        compact = [
                            [s["ruby"], s["rt"]] if s.get("rt") else [s["ruby"]]
                            for s in segs
                        ]
                        furigana_map[(text, reading)] = compact
                    fg_version = "2.3.1+2026-11-25"

    with tarfile.open(jmdict_matches[-1]) as tf:
        member = next((m for m in tf.getmembers() if m.name.endswith(".json")), None)
        if member is None:
            return {}, {}, {}
        f = tf.extractfile(member)
        if f is None:
            return {}, {}, {}
        jm = json.loads(f.read().decode("utf-8-sig"))

    jmdict_date = jm.get("dictDate", "")
    jmdict_version = jm.get("version", "")

    # Candidate pools keyed by kanji literal
    word_candidates: dict[str, list[tuple[tuple[Any, ...], list[Any], str]]] = {}
    sentence_candidates: dict[str, list[tuple[tuple[Any, ...], list[Any]]]] = {}

    for word in jm.get("words") or []:
        kanji_forms = word.get("kanji") or []
        kana_forms = word.get("kana") or []
        senses = word.get("sense") or []
        if not kanji_forms or not kana_forms or not senses:
            continue

        # Skip entries whose first sense is obsolete/archaic/vulgar
        first_sense = senses[0]
        misc_tags = set(first_sense.get("misc") or [])
        if misc_tags & SKIP_MISC_TAGS:
            continue

        # Build concise English gloss from first sense (1-2 glosses)
        eng_glosses = [
            g["text"] for g in (first_sense.get("gloss") or [])
            if g.get("lang") == "eng" and g.get("text")
        ]
        if not eng_glosses:
            continue
        gloss_text = "; ".join(eng_glosses[:2])
        if len(gloss_text) > 68:
            gloss_text = eng_glosses[0]
        if len(gloss_text) > 68:
            gloss_text = gloss_text[:65].rstrip(" ,;-") + "…"

        is_uk = "uk" in misc_tags

        # Gather clean example sentences across senses
        clean_examples: list[tuple[str, str, int]] = []
        for sense in senses:
            s_misc = set(sense.get("misc") or [])
            if s_misc & SKIP_MISC_TAGS:
                continue
            for ex in sense.get("examples") or []:
                sents = ex.get("sentences") or []
                jp = next((s["text"] for s in sents if s.get("lang") == "jpn" and s.get("text")), "")
                en = next((s["text"] for s in sents if s.get("lang") == "eng" and s.get("text")), "")
                if not jp or not en:
                    continue
                jp_len = len(jp)
                en_len = len(en)
                if jp_len < 6 or jp_len > 48 or en_len < 8 or en_len > 140:
                    continue
                ideal = 1 if (8 <= jp_len <= 34 and 12 <= en_len <= 100) else 0
                clean_examples.append((jp, en, ideal))

        has_examples = 1 if clean_examples else 0

        # Group target kanji found in this JMdict entry (pick best kanji form per kanji)
        target_kanji_in_entry: dict[str, dict[str, Any]] = {}
        sorted_kforms = sorted(
            kanji_forms,
            key=lambda kf: (
                0 if kf.get("common") else 1,
                1 if (set(kf.get("tags") or []) & SKIP_KANJI_TAGS) else 0,
                len(kf.get("text", "")),
            ),
        )
        for kf in sorted_kforms:
            text = kf.get("text", "")
            if not text or len(text) > 6:
                continue
            if set(kf.get("tags") or []) & SKIP_KANJI_TAGS:
                continue
            for ch in set(text):
                if ch in allowed_set and ch not in target_kanji_in_entry:
                    target_kanji_in_entry[ch] = kf

        if not target_kanji_in_entry:
            continue

        # Sort kana forms preferring common & non-tagged readings
        sorted_rforms = sorted(
            kana_forms,
            key=lambda rf: (
                0 if rf.get("common") else 1,
                len(rf.get("tags") or []),
            ),
        )

        for target_ch, kf in target_kanji_in_entry.items():
            text = kf["text"]
            k_common = bool(kf.get("common"))

            # Pick best reading applicable to this kanji form
            chosen_rf = None
            for rf in sorted_rforms:
                applies = rf.get("appliesToKanji") or ["*"]
                if "*" in applies or text in applies:
                    chosen_rf = rf
                    break
            if chosen_rf is None:
                continue

            reading = chosen_rf.get("text", "")
            r_common = bool(chosen_rf.get("common"))
            if not reading:
                continue

            # Require at least one common flag or a clean example so obscure entries don't dominate
            if not k_common and not r_common and not has_examples:
                continue

            other_kanji = [c for c in text if is_cjk_kanji(c)]
            joyo_only = all(c in allowed_set for c in other_kanji)
            length = len(text)
            len_score = 3 if length == 2 else (2 if length in (1, 3) else (1 if length == 4 else 0))

            fg = furigana_map.get((text, reading))
            is_common_int = 1 if (k_common and r_common) else 0

            # Higher tuple is better
            score = (
                1 if k_common else 0,
                1 if r_common else 0,
                1 if joyo_only else 0,
                0 if is_uk else 1,
                has_examples,
                len_score,
                -length,
            )

            word_record: list[Any] = [text, reading, gloss_text, fg, is_common_int]
            rt_key = extract_kanji_rt(target_ch, fg)
            word_candidates.setdefault(target_ch, []).append((score, word_record, rt_key))

            # Register example sentences containing target_ch directly
            if clean_examples:
                for jp, en, ideal in clean_examples[:2]:
                    if target_ch not in jp:
                        continue
                    sent_score = (
                        1 if k_common else 0,
                        ideal,
                        1 if joyo_only else 0,
                        1 if (text in jp) else 0,
                        -abs(len(jp) - 18),
                    )
                    sentence_candidates.setdefault(target_ch, []).append(
                        (sent_score, [jp, en, text])
                    )

    # Select up to max_words per kanji with reading diversity (common words always prioritized first)
    words_by_kanji: dict[str, list[Any]] = {}
    top_words_set: dict[str, set[str]] = {}
    for ch, cands in word_candidates.items():
        cands.sort(key=lambda x: x[0], reverse=True)
        chosen: list[list[Any]] = []
        seen_texts: set[str] = set()
        seen_rts: set[str] = set()
        deferred_common: list[list[Any]] = []
        deferred_uncommon: list[list[Any]] = []

        # Pass 1: unique readings among common entries (with furigana)
        for _score, rec, rt_key in cands:
            wtext = rec[0]
            if wtext in seen_texts:
                continue
            is_common = rec[4] == 1
            if is_common and rt_key and rt_key not in seen_rts:
                seen_texts.add(wtext)
                seen_rts.add(rt_key)
                chosen.append(rec)
                if len(chosen) >= max_words:
                    break
            elif is_common:
                deferred_common.append(rec)
            else:
                deferred_uncommon.append(rec)

        # Pass 2: fill remaining slots from remaining common words before uncommon ones
        for pool in (deferred_common, deferred_uncommon):
            if len(chosen) >= max_words:
                break
            for rec in pool:
                if rec[0] in seen_texts:
                    continue
                seen_texts.add(rec[0])
                chosen.append(rec)
                if len(chosen) >= max_words:
                    break

        if chosen:
            words_by_kanji[ch] = chosen
            top_words_set[ch] = {r[0] for r in chosen}

    # Select up to max_sentences distinct usage sentences per kanji
    sentences_by_kanji: dict[str, list[Any]] = {}
    for ch, cands in sentence_candidates.items():
        preferred = top_words_set.get(ch, set())
        cands.sort(
            key=lambda x: (1 if x[1][2] in preferred else 0, x[0]),
            reverse=True,
        )
        chosen_s: list[list[Any]] = []
        seen_jp: set[str] = set()
        seen_w: set[str] = set()
        fallback_s: list[list[Any]] = []

        for _score, srec in cands:
            jp, _en, wtext = srec
            if jp in seen_jp:
                continue
            if wtext in seen_w:
                fallback_s.append(srec)
                continue
            seen_jp.add(jp)
            seen_w.add(wtext)
            chosen_s.append(srec)
            if len(chosen_s) >= max_sentences:
                break

        if len(chosen_s) < max_sentences:
            for srec in fallback_s:
                if srec[0] in seen_jp:
                    continue
                seen_jp.add(srec[0])
                chosen_s.append(srec)
                if len(chosen_s) >= max_sentences:
                    break

        if chosen_s:
            sentences_by_kanji[ch] = chosen_s

    ex_meta = {
        "jmdictDate": jmdict_date,
        "jmdictVersion": jmdict_version,
        "furiganaVersion": fg_version,
    }
    return words_by_kanji, sentences_by_kanji, ex_meta


def parse_kanjivg(xml_gz_path: str, allowed_chars: set[str]) -> dict[str, dict[str, Any]]:
    """Extract stroke paths, stroke types, and component-to-stroke mappings."""
    result: dict[str, dict[str, Any]] = {}

    with gzip.open(xml_gz_path, "rb") as f:
        for _, elem in ET.iterparse(f, events=("end",)):
            if elem.tag != "kanji":
                continue

            kid = elem.attrib.get("id", "")
            if not kid.startswith("kvg:kanji_"):
                elem.clear()
                continue

            hex_code = kid.split("_", 1)[1]
            try:
                char = chr(int(hex_code, 16))
            except ValueError:
                elem.clear()
                continue

            if char not in allowed_chars:
                elem.clear()
                continue

            paths: list[str] = []
            types: list[str] = []
            components: list[dict[str, Any]] = []

            def walk(node: ET.Element, depth: int) -> list[int]:
                stroke_indices: list[int] = []
                for child in node:
                    if child.tag == "path":
                        d_attr = child.attrib.get("d", "").strip()
                        if d_attr:
                            idx = len(paths)
                            paths.append(d_attr)
                            types.append(child.attrib.get(f"{KVG_NS}type", ""))
                            stroke_indices.append(idx)
                    elif child.tag == "g":
                        el = child.attrib.get(f"{KVG_NS}element")
                        orig = child.attrib.get(f"{KVG_NS}original")
                        pos = child.attrib.get(f"{KVG_NS}position")
                        rad = child.attrib.get(f"{KVG_NS}radical")
                        phon = child.attrib.get(f"{KVG_NS}phon")
                        part = child.attrib.get(f"{KVG_NS}part")

                        comp_entry: dict[str, Any] | None = None
                        if depth >= 1 and el and el != char:
                            comp_entry = {
                                "el": el,
                                "s": [],
                                "d": depth,
                            }
                            if orig and orig != el:
                                comp_entry["orig"] = orig
                            if pos:
                                comp_entry["pos"] = pos
                            if rad:
                                comp_entry["rad"] = rad
                            if phon:
                                comp_entry["phon"] = phon
                            if part:
                                comp_entry["part"] = part
                            components.append(comp_entry)

                        child_strokes = walk(child, depth + 1)
                        if comp_entry is not None:
                            comp_entry["s"] = child_strokes
                        stroke_indices.extend(child_strokes)
                return stroke_indices

            walk(elem, 0)

            # Merge split parts (kvg:part="1", "2") of the same element at the same depth
            merged_components: list[dict[str, Any]] = []
            part_map: dict[tuple[str, int], dict[str, Any]] = {}
            for comp in components:
                if not comp["s"]:
                    continue
                if "part" in comp:
                    key = (comp["el"], comp["d"])
                    if key in part_map:
                        existing = part_map[key]
                        existing["s"] = sorted(set(existing["s"] + comp["s"]))
                        continue
                    cleaned = {k: v for k, v in comp.items() if k != "part"}
                    part_map[key] = cleaned
                    merged_components.append(cleaned)
                else:
                    merged_components.append(comp)

            result[char] = {
                "p": paths,
                "t": types,
                "c": merged_components,
            }
            elem.clear()

    return result


def build(raw_dir: str, out_dir: str, include_all: bool = False) -> None:
    kd = load_tgz_json(os.path.join(raw_dir, "kanjidic2-en-*.tgz"))
    kr = load_tgz_json(os.path.join(raw_dir, "kradfile-*.tgz"))
    krad_map: dict[str, list[str]] = kr.get("kanji", {})

    vg_files = sorted(glob.glob(os.path.join(raw_dir, "kanjivg-*.xml.gz")))
    if not vg_files:
        raise FileNotFoundError(f"No KanjiVG xml.gz found in {raw_dir}")
    vg_path = vg_files[-1]
    vg_version = Path(vg_path).name.replace(".xml.gz", "")

    # Filter target kanji set (default: all 2,136 Joyo kanji)
    selected_chars: list[dict[str, Any]] = []
    for entry in kd["characters"]:
        grade = entry["misc"].get("grade")
        if include_all or grade in (1, 2, 3, 4, 5, 6, 8):
            selected_chars.append(entry)

    allowed_set = {c["literal"] for c in selected_chars}
    vg_data = parse_kanjivg(vg_path, allowed_set)
    words_by_kanji, sentences_by_kanji, ex_meta = build_examples_index(raw_dir, allowed_set)

    # Sort naturally: Grade 1..6 -> Grade 8 -> Others, then by stroke count, then frequency
    def sort_key(entry: dict[str, Any]) -> tuple[int, int, int, int]:
        g = entry["misc"].get("grade") or 99
        s = (entry["misc"].get("strokeCounts") or [99])[0]
        f = entry["misc"].get("frequency") or 99999
        return (g, s, f, ord(entry["literal"]))

    selected_chars.sort(key=sort_key)

    kanji_by_grade: dict[int, list[dict[str, Any]]] = {}
    buckets: dict[str, dict[str, Any]] = {f"{i:02x}": {} for i in range(STROKE_SHARD_COUNT)}

    total_count = 0
    with_words = 0
    with_sentences = 0
    for entry in selected_chars:
        lit = entry["literal"]
        if lit not in vg_data:
            continue

        misc = entry["misc"]
        rm = entry.get("readingMeaning") or {}
        groups = rm.get("groups") or []

        on_readings: list[str] = []
        kun_readings: list[str] = []
        meanings: list[str] = []

        for grp in groups:
            for r in grp.get("readings") or []:
                rtype = r.get("type")
                val = r.get("value")
                if rtype == "ja_on" and val and val not in on_readings:
                    on_readings.append(val)
                elif rtype == "ja_kun" and val and val not in kun_readings:
                    kun_readings.append(val)
            for m in grp.get("meanings") or []:
                if m.get("lang") == "en" and m.get("value"):
                    val = m["value"]
                    if val not in meanings:
                        meanings.append(val)

        nanori = rm.get("nanori") or []
        classical_rad = next(
            (r["value"] for r in entry.get("radicals", []) if r.get("type") == "classical"),
            None,
        )

        stroke_counts = misc.get("strokeCounts") or []
        vg_entry = vg_data[lit]
        stroke_count = len(vg_entry["p"]) or (stroke_counts[0] if stroke_counts else 0)

        krad_parts = krad_map.get(lit, [])
        vg_parts: list[str] = []
        for comp in vg_entry["c"]:
            el = comp["el"]
            if el not in vg_parts:
                vg_parts.append(el)

        grade = misc.get("grade") or 99
        record: dict[str, Any] = {
            "k": lit,
            "g": misc.get("grade"),
            "j": misc.get("jlptLevel"),
            "f": misc.get("frequency"),
            "s": stroke_count,
            "r": classical_rad,
            "on": on_readings,
            "kun": kun_readings,
            "m": meanings,
            "krad": krad_parts,
        }
        if nanori:
            record["nanori"] = nanori
        if vg_parts:
            record["vg"] = vg_parts

        kanji_by_grade.setdefault(grade, []).append(record)
        total_count += 1

        shard_entry = dict(vg_entry)
        if lit in words_by_kanji:
            shard_entry["w"] = words_by_kanji[lit]
            with_words += 1
        if lit in sentences_by_kanji:
            shard_entry["ex"] = sentences_by_kanji[lit]
            with_sentences += 1

        bucket_key = f"{ord(lit) % STROKE_SHARD_COUNT:02x}"
        buckets[bucket_key][lit] = shard_entry

    out_path = Path(out_dir)
    chunks_dir = out_path / "chunks"
    strokes_dir = out_path / "strokes"

    # Clean stale artifacts so output directory stays exact
    for stale in (chunks_dir, strokes_dir):
        if stale.exists():
            shutil.rmtree(stale)
    legacy_index = out_path / "kanji-index.json"
    if legacy_index.exists():
        legacy_index.unlink()

    chunks_dir.mkdir(parents=True, exist_ok=True)
    strokes_dir.mkdir(parents=True, exist_ok=True)

    # Emit compact grade-aligned chunks (splitting Grade 8 into bite-sized slices)
    chunk_manifest: list[dict[str, Any]] = []
    grade_counts: dict[str, int] = {}
    order_cursor = 0

    for grade in sorted(kanji_by_grade.keys()):
        items = kanji_by_grade[grade]
        grade_counts[str(grade)] = len(items)

        if grade <= 6:
            chunk_id = f"g{grade}"
            slices = [(chunk_id, f"Grade {grade}", items)]
        elif grade == 8:
            slices = []
            for part_idx in range(0, len(items), SECONDARY_CHUNK_SIZE):
                part_num = part_idx // SECONDARY_CHUNK_SIZE + 1
                sub = items[part_idx : part_idx + SECONDARY_CHUNK_SIZE]
                slices.append((f"g8-{part_num}", f"Secondary ({part_num})", sub))
        else:
            chunk_id = f"g{grade}"
            slices = [(chunk_id, f"Other ({grade})", items)]

        for cid, label, sub_items in slices:
            cfile = chunks_dir / f"{cid}.json"
            raw_json = json.dumps(sub_items, ensure_ascii=False, separators=(",", ":"))
            cfile.write_text(raw_json, encoding="utf-8")
            chunk_manifest.append({
                "id": cid,
                "grade": grade,
                "label": label,
                "count": len(sub_items),
                "offset": order_cursor,
            })
            order_cursor += len(sub_items)

    # Build quick lookup maps from KANJIDIC2 & KANGXI_RADICALS for component metadata
    kd_strokes: dict[str, int] = {}
    kd_meaning: dict[str, str] = {}
    for entry in kd["characters"]:
        lit = entry["literal"]
        sc = entry["misc"].get("strokeCounts") or []
        if sc:
            kd_strokes[lit] = sc[0]
        for grp in (entry.get("readingMeaning") or {}).get("groups") or []:
            for m in grp.get("meanings") or []:
                if m.get("lang") == "en" and m.get("value"):
                    kd_meaning[lit] = m["value"]
                    break
            if lit in kd_meaning:
                break
    kangxi_meaning: dict[str, str] = {glyph: name for glyph, name in KANGXI_RADICALS.values()}

    # Count unique KRADFILE components across selected kanji
    comp_counts: dict[str, int] = {}
    for grade_items in kanji_by_grade.values():
        for rec in grade_items:
            for raw_comp in set(rec.get("krad") or []):
                comp_counts[raw_comp] = comp_counts.get(raw_comp, 0) + 1

    components_catalog: list[list[Any]] = []
    for raw_comp, count in comp_counts.items():
        disp_comp = KRAD_DISPLAY_MAP.get(raw_comp, raw_comp)
        strokes = (
            KRAD_STROKE_OVERRIDE.get(raw_comp)
            or kd_strokes.get(disp_comp)
            or kd_strokes.get(raw_comp)
            or 0
        )
        label = (
            KRAD_LABELS.get(disp_comp)
            or kd_meaning.get(disp_comp)
            or kd_meaning.get(raw_comp)
            or kangxi_meaning.get(disp_comp)
            or kangxi_meaning.get(raw_comp)
            or ""
        )
        components_catalog.append([strokes, -count, disp_comp, raw_comp, label])

    components_catalog.sort()
    components_out = [[raw, disp, strokes, label] for strokes, _nc, disp, raw, label in components_catalog]

    # Emit tiny meta.json (radicals + component catalog + chunk manifest + compact char list)
    all_chars = "".join(item["k"] for grade in sorted(kanji_by_grade.keys()) for item in kanji_by_grade[grade])
    meta_payload = {
        "meta": {
            "kanjidic2Date": kd.get("dictDate", ""),
            "kanjidic2Version": kd.get("version", ""),
            "kanjivgVersion": vg_version,
            "count": total_count,
            "strokeShards": STROKE_SHARD_COUNT,
            "gradeCounts": grade_counts,
            "chunks": chunk_manifest,
            **ex_meta,
        },
        "chars": all_chars,
        "radicals": {str(num): list(val) for num, val in KANGXI_RADICALS.items()},
        "components": components_out,
    }
    meta_file = out_path / "meta.json"
    meta_bytes = json.dumps(meta_payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    meta_file.write_bytes(meta_bytes)

    # Emit 64 compact stroke shards
    total_stroke_bytes = 0
    total_stroke_gz = 0
    for bkey, bdata in buckets.items():
        bfile = strokes_dir / f"{bkey}.json"
        bbytes = json.dumps(bdata, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        bfile.write_bytes(bbytes)
        total_stroke_bytes += len(bbytes)
        total_stroke_gz += len(gzip.compress(bbytes))

    zero_strokes = [c for c in components_out if c[2] == 0]
    print(f"Built {total_count} kanji across {len(chunk_manifest)} chunks + {STROKE_SHARD_COUNT} stroke shards")
    print(f"  examples coverage: {with_words}/{total_count} with words ({with_words/total_count*100:.1f}%), {with_sentences}/{total_count} with sentences ({with_sentences/total_count*100:.1f}%)")
    print(f"  components catalog: {len(components_out)} entries ({len(zero_strokes)} with 0 strokes)")
    print(f"  data/meta.json: {len(meta_bytes)/1024:.1f} KB raw ({len(gzip.compress(meta_bytes))/1024:.1f} KB gzip)")
    for c in chunk_manifest:
        cb = (chunks_dir / f"{c['id']}.json").read_bytes()
        print(f"  data/chunks/{c['id']}.json ({c['count']} kanji): {len(cb)/1024:.1f} KB raw ({len(gzip.compress(cb))/1024:.1f} KB gzip)")
    print(f"  data/strokes/00..3f.json: {total_stroke_bytes/1024:.1f} KB raw ({total_stroke_gz/1024:.1f} KB gzip) total | avg {total_stroke_bytes/STROKE_SHARD_COUNT/1024:.1f} KB raw ({total_stroke_gz/STROKE_SHARD_COUNT/1024:.1f} KB gzip)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build ZuKanji chunked static JSON datasets.")
    parser.add_argument("--raw-dir", required=True, help="Directory with downloaded archives")
    parser.add_argument("--out-dir", default="data", help="Output directory (default: data)")
    parser.add_argument("--all", action="store_true", help="Include all KANJIDIC2 kanji present in KanjiVG")
    args = parser.parse_args()
    build(args.raw_dir, args.out_dir, include_all=args.all)


if __name__ == "__main__":
    main()
