#!/usr/bin/env node
/**
 * Build compact offline handwriting recognition index (`data/recognizer.json`)
 * directly from the repo's KanjiVG stroke shards (`data/strokes/*.json`).
 *
 * Format:
 *   {
 *     v: 1,
 *     pts: 5,        // resampled points per stroke
 *     grid: 31,      // quantized 0..31 integer coordinates (base-32 encoded)
 *     count: 2136,
 *     buckets: {
 *       "<strokeCount>": [ ["一", "3f8fcfhfpf"], ... ]
 *     }
 *   }
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const STROKES_DIR = path.join(ROOT, 'data', 'strokes');
const CHUNKS_DIR = path.join(ROOT, 'data', 'chunks');
const OUT_FILE = path.join(ROOT, 'data', 'recognizer.json');

const POINTS_PER_STROKE = 5;
const GRID_MAX = 31;
const MIN_SPAN = 20; // In 0..109 KanjiVG space (~18% of canvas) so flat strokes like 一 keep aspect ratio
const BASE32 = '0123456789abcdefghijklmnopqrstuv';

function tokenizePath(d) {
  const tokens = [];
  const re = /([MmLlHhVvCcSsQqTtZz])|([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;
  let m;
  while ((m = re.exec(d)) !== null) {
    if (m[1]) tokens.push({ type: 'cmd', value: m[1] });
    else tokens.push({ type: 'num', value: parseFloat(m[2]) });
  }
  return tokens;
}

function sampleCubic(p0, p1, p2, p3, steps = 16) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    const x = mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x;
    const y = mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y;
    pts.push({ x, y });
  }
  return pts;
}

function sampleQuad(p0, p1, p2, steps = 12) {
  const pts = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x = mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x;
    const y = mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y;
    pts.push({ x, y });
  }
  return pts;
}

function parseSvgPathToPolyline(d) {
  const tokens = tokenizePath(d);
  const pts = [];
  let idx = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCtrl = null;

  const nextNum = () => {
    if (idx < tokens.length && tokens[idx].type === 'num') {
      return tokens[idx++].value;
    }
    return 0;
  };

  while (idx < tokens.length) {
    if (tokens[idx].type === 'cmd') {
      cmd = tokens[idx++].value;
    }

    switch (cmd) {
      case 'M':
      case 'm': {
        const x = nextNum();
        const y = nextNum();
        cx = cmd === 'm' ? cx + x : x;
        cy = cmd === 'm' ? cy + y : y;
        sx = cx;
        sy = cy;
        pts.push({ x: cx, y: cy });
        lastCtrl = null;
        cmd = cmd === 'm' ? 'l' : 'L';
        break;
      }
      case 'L':
      case 'l': {
        const x = nextNum();
        const y = nextNum();
        cx = cmd === 'l' ? cx + x : x;
        cy = cmd === 'l' ? cy + y : y;
        pts.push({ x: cx, y: cy });
        lastCtrl = null;
        break;
      }
      case 'H':
      case 'h': {
        const x = nextNum();
        cx = cmd === 'h' ? cx + x : x;
        pts.push({ x: cx, y: cy });
        lastCtrl = null;
        break;
      }
      case 'V':
      case 'v': {
        const y = nextNum();
        cy = cmd === 'v' ? cy + y : y;
        pts.push({ x: cx, y: cy });
        lastCtrl = null;
        break;
      }
      case 'C':
      case 'c': {
        const rel = cmd === 'c';
        const x1 = nextNum() + (rel ? cx : 0);
        const y1 = nextNum() + (rel ? cy : 0);
        const x2 = nextNum() + (rel ? cx : 0);
        const y2 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        pts.push(...sampleCubic({ x: cx, y: cy }, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }));
        lastCtrl = { x: x2, y: y2 };
        cx = x;
        cy = y;
        break;
      }
      case 'S':
      case 's': {
        const rel = cmd === 's';
        const x1 = lastCtrl ? 2 * cx - lastCtrl.x : cx;
        const y1 = lastCtrl ? 2 * cy - lastCtrl.y : cy;
        const x2 = nextNum() + (rel ? cx : 0);
        const y2 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        pts.push(...sampleCubic({ x: cx, y: cy }, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y }));
        lastCtrl = { x: x2, y: y2 };
        cx = x;
        cy = y;
        break;
      }
      case 'Q':
      case 'q': {
        const rel = cmd === 'q';
        const x1 = nextNum() + (rel ? cx : 0);
        const y1 = nextNum() + (rel ? cy : 0);
        const x = nextNum() + (rel ? cx : 0);
        const y = nextNum() + (rel ? cy : 0);
        pts.push(...sampleQuad({ x: cx, y: cy }, { x: x1, y: y1 }, { x, y }));
        lastCtrl = { x: x1, y: y1 };
        cx = x;
        cy = y;
        break;
      }
      case 'Z':
      case 'z': {
        cx = sx;
        cy = sy;
        pts.push({ x: cx, y: cy });
        lastCtrl = null;
        break;
      }
      default: {
        idx++;
        break;
      }
    }
  }
  return pts;
}

function resamplePolyline(points, count = POINTS_PER_STROKE) {
  if (!points.length) return Array.from({ length: count }, () => ({ x: 54.5, y: 54.5 }));
  if (points.length === 1) return Array.from({ length: count }, () => ({ ...points[0] }));

  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    totalLen += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  if (totalLen <= 1e-6) {
    return Array.from({ length: count }, () => ({ ...points[0] }));
  }

  const step = totalLen / (count - 1);
  const out = [{ x: points[0].x, y: points[0].y }];
  let acc = 0;
  let i = 1;
  let prev = { x: points[0].x, y: points[0].y };

  while (out.length < count - 1 && i < points.length) {
    const curr = points[i];
    const segLen = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    if (acc + segLen >= step && segLen > 1e-6) {
      const t = (step - acc) / segLen;
      const np = { x: prev.x + (curr.x - prev.x) * t, y: prev.y + (curr.y - prev.y) * t };
      out.push(np);
      prev = np;
      acc = 0;
    } else {
      acc += segLen;
      prev = curr;
      i++;
    }
  }

  const last = points[points.length - 1];
  while (out.length < count) {
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

function normalizeAndEncodeStrokes(rawStrokes) {
  const resampled = rawStrokes.map((pts) => resamplePolyline(pts, POINTS_PER_STROKE));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const stroke of resampled) {
    for (const p of stroke) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }

  const bw = maxX - minX;
  const bh = maxY - minY;
  const span = Math.max(bw, bh, MIN_SPAN);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  let encoded = '';
  for (const stroke of resampled) {
    for (const p of stroke) {
      const nx = ((p.x - cx) / span + 0.5) * GRID_MAX;
      const ny = ((p.y - cy) / span + 0.5) * GRID_MAX;
      const qx = Math.max(0, Math.min(GRID_MAX, Math.round(nx)));
      const qy = Math.max(0, Math.min(GRID_MAX, Math.round(ny)));
      encoded += BASE32[qx] + BASE32[qy];
    }
  }
  return encoded;
}

function loadFrequencyMap() {
  const freq = new Map();
  for (const file of fs.readdirSync(CHUNKS_DIR)) {
    if (!file.endsWith('.json')) continue;
    const arr = JSON.parse(fs.readFileSync(path.join(CHUNKS_DIR, file), 'utf8'));
    for (const item of arr) {
      // Combine grade + newspaper frequency so common kanji win exact ties
      freq.set(item.k, (item.f || 5000) + (item.g || 8) * 10);
    }
  }
  return freq;
}

function main() {
  const freqMap = loadFrequencyMap();
  const buckets = {};
  let count = 0;

  for (const file of fs.readdirSync(STROKES_DIR).sort()) {
    if (!file.endsWith('.json')) continue;
    const shard = JSON.parse(fs.readFileSync(path.join(STROKES_DIR, file), 'utf8'));
    for (const [char, data] of Object.entries(shard)) {
      const paths = data?.p || [];
      if (!paths.length) continue;
      const polylines = paths.map(parseSvgPathToPolyline);
      const encoded = normalizeAndEncodeStrokes(polylines);
      const key = String(paths.length);
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push([char, encoded]);
      count++;
    }
  }

  // Sort entries within each stroke bucket by commonness (more common first)
  for (const key of Object.keys(buckets)) {
    buckets[key].sort((a, b) => (freqMap.get(a[0]) ?? 99999) - (freqMap.get(b[0]) ?? 99999));
  }

  const payload = {
    v: 1,
    pts: POINTS_PER_STROKE,
    grid: GRID_MAX,
    count,
    buckets,
  };

  const json = JSON.stringify(payload);
  fs.writeFileSync(OUT_FILE, json);
  const gz = zlib.gzipSync(json, { level: 9 });
  console.log(
    `Wrote ${OUT_FILE}: ${count} kanji across ${Object.keys(buckets).length} stroke buckets ` +
    `(${(json.length / 1024).toFixed(1)} KB raw, ${(gz.length / 1024).toFixed(1)} KB gzip)`
  );
}

main();
