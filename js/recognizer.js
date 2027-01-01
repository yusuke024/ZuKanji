/**
 * Offline KanjiVG Stroke-Vector Handwriting Recognizer for ZuKanji.
 * Matches user-drawn strokes against all 2,136 Jōyō kanji in <10 ms with:
 * - Uniform aspect-preserving normalization (position & scale invariant)
 * - Stroke-order-independent matching (greedy + 2-opt bipartite refinement) with exact-order bonus
 * - Backwards-stroke tolerance with forward-direction preference
 * - ±1 stroke count tolerance for missed dots or split hooks
 */

const POINTS_PER_STROKE = 5;
const FLOATS_PER_STROKE = POINTS_PER_STROKE * 2;
const GRID_MAX = 31;
const REVERSE_PENALTY = 3.2;
const ORDER_MISMATCH_PENALTY = 1.1;
const STROKE_DIFF_PENALTY = 4.6;

function decodeBase32Char(code) {
  // '0'-'9' => 48..57 -> 0..9; 'a'-'v' => 97..118 -> 10..31
  return code <= 57 ? code - 48 : code - 87;
}

function decodeEncodedStrokes(str) {
  const arr = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    arr[i] = decodeBase32Char(str.charCodeAt(i));
  }
  return arr;
}

function resamplePolyline(points, count = POINTS_PER_STROKE) {
  if (!points || points.length === 0) {
    return Array.from({ length: count }, () => ({ x: 0, y: 0 }));
  }
  if (points.length === 1) {
    return Array.from({ length: count }, () => ({ x: points[0].x, y: points[0].y }));
  }

  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    totalLen += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  if (totalLen <= 1e-6) {
    return Array.from({ length: count }, () => ({ x: points[0].x, y: points[0].y }));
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

/**
 * Normalize raw user strokes (in canvas coordinate space) into the same
 * uniform aspect-preserving 0..31 space used by `data/recognizer.json`.
 */
export function normalizeUserStrokes(rawStrokes, canvasSize = 256) {
  const valid = (rawStrokes || []).filter((s) => Array.isArray(s) && s.length > 0);
  const count = valid.length;
  if (count === 0) return new Float32Array(0);

  const resampled = valid.map((pts) => resamplePolyline(pts, POINTS_PER_STROKE));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let s = 0; s < count; s++) {
    const st = resampled[s];
    for (let p = 0; p < POINTS_PER_STROKE; p++) {
      const pt = st[p];
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const bw = maxX - minX;
  const bh = maxY - minY;
  const minSpan = canvasSize * (20 / 109);
  const span = Math.max(bw, bh, minSpan);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const out = new Float32Array(count * FLOATS_PER_STROKE);
  for (let s = 0; s < count; s++) {
    const st = resampled[s];
    const base = s * FLOATS_PER_STROKE;
    for (let p = 0; p < POINTS_PER_STROKE; p++) {
      const nx = ((st[p].x - cx) / span + 0.5) * GRID_MAX;
      const ny = ((st[p].y - cy) / span + 0.5) * GRID_MAX;
      out[base + p * 2] = Math.max(0, Math.min(GRID_MAX, nx));
      out[base + p * 2 + 1] = Math.max(0, Math.min(GRID_MAX, ny));
    }
  }
  return out;
}

function strokePairDist(uArr, uOff, rArr, rOff) {
  let fwd = 0;
  let rev = 0;

  for (let p = 0; p < POINTS_PER_STROKE; p++) {
    const ux = uArr[uOff + p * 2];
    const uy = uArr[uOff + p * 2 + 1];

    const rxF = rArr[rOff + p * 2];
    const ryF = rArr[rOff + p * 2 + 1];
    fwd += Math.hypot(ux - rxF, uy - ryF);

    const rp = POINTS_PER_STROKE - 1 - p;
    const rxR = rArr[rOff + rp * 2];
    const ryR = rArr[rOff + rp * 2 + 1];
    rev += Math.hypot(ux - rxR, uy - ryR);
  }

  fwd /= POINTS_PER_STROKE;
  rev = rev / POINTS_PER_STROKE + REVERSE_PENALTY;

  // Mild chord direction bonus/penalty for forward strokes
  const udx = uArr[uOff + 8] - uArr[uOff];
  const udy = uArr[uOff + 9] - uArr[uOff + 1];
  const rdx = rArr[rOff + 8] - rArr[rOff];
  const rdy = rArr[rOff + 9] - rArr[rOff + 1];
  const um = Math.hypot(udx, udy);
  const rm = Math.hypot(rdx, rdy);
  if (um > 2.5 && rm > 2.5) {
    const cos = (udx * rdx + udy * rdy) / (um * rm);
    fwd += (1 - cos) * 2.2;
  }

  return fwd < rev ? fwd : rev;
}

/**
 * Compute minimum-cost assignment between uCount user strokes and rCount ref strokes
 * using greedy initialization followed by 2-opt pairwise swap refinement.
 */
function matchStrokeBags(costMatrix, uCount, rCount) {
  const m = Math.min(uCount, rCount);
  // Assign along the smaller dimension
  const rows = uCount <= rCount ? uCount : rCount;
  const cols = uCount <= rCount ? rCount : uCount;
  const transposed = uCount > rCount;

  const getCost = (r, c) => (transposed ? costMatrix[c * rCount + r] : costMatrix[r * rCount + c]);

  const assign = new Int16Array(rows).fill(-1);
  const usedCol = new Uint8Array(cols);

  // Greedy pick lowest-cost unassigned pair m times
  for (let step = 0; step < m; step++) {
    let bestCost = Infinity;
    let bestR = -1;
    let bestC = -1;
    for (let r = 0; r < rows; r++) {
      if (assign[r] !== -1) continue;
      for (let c = 0; c < cols; c++) {
        if (usedCol[c]) continue;
        const cost = getCost(r, c);
        if (cost < bestCost) {
          bestCost = cost;
          bestR = r;
          bestC = c;
        }
      }
    }
    if (bestR === -1) break;
    assign[bestR] = bestC;
    usedCol[bestC] = 1;
  }

  // 2-opt pairwise swap refinement (2 passes is plenty for kanji stroke counts)
  for (let pass = 0; pass < 2; pass++) {
    let improved = false;
    for (let i = 0; i < rows; i++) {
      const ci = assign[i];
      for (let j = i + 1; j < rows; j++) {
        const cj = assign[j];
        const cur = getCost(i, ci) + getCost(j, cj);
        const swp = getCost(i, cj) + getCost(j, ci);
        if (swp + 1e-4 < cur) {
          assign[i] = cj;
          assign[j] = ci;
          improved = true;
        }
      }
    }
    // Also try swapping each assigned row with any unused column when rows < cols
    if (rows < cols) {
      for (let i = 0; i < rows; i++) {
        let bestC = assign[i];
        let bestVal = getCost(i, bestC);
        for (let c = 0; c < cols; c++) {
          if (usedCol[c]) continue;
          const val = getCost(i, c);
          if (val + 1e-4 < bestVal) {
            bestVal = val;
            bestC = c;
          }
        }
        if (bestC !== assign[i]) {
          usedCol[assign[i]] = 0;
          assign[i] = bestC;
          usedCol[bestC] = 1;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }

  let total = 0;
  let outOfOrder = 0;
  for (let i = 0; i < rows; i++) {
    total += getCost(i, assign[i]);
    if (assign[i] !== i) outOfOrder++;
  }

  return { meanCost: total / (m || 1), outOfOrderRatio: outOfOrder / (m || 1) };
}

export class KanjiRecognizer {
  constructor() {
    this.buckets = new Map(); // strokeCount -> [{ char, strokes: Uint8Array, rank }]
    this.loaded = false;
  }

  loadFromIndex(indexPayload) {
    this.buckets.clear();
    const rawBuckets = indexPayload?.buckets || {};
    for (const [key, entries] of Object.entries(rawBuckets)) {
      const strokeCount = Number(key);
      if (!Number.isFinite(strokeCount) || !Array.isArray(entries)) continue;
      const decoded = entries.map(([char, encoded], rank) => ({
        char,
        strokes: decodeEncodedStrokes(encoded),
        rank,
      }));
      this.buckets.set(strokeCount, decoded);
    }
    this.loaded = true;
  }

  /**
   * Recognize top-K candidate kanji from raw user stroke polylines.
   * Returns [{ char, score, strokeDiff }] sorted best-first.
   */
  recognize(rawStrokes, { canvasSize = 256, limit = 12, tolerance = 1 } = {}) {
    if (!this.loaded) return [];
    const uNorm = normalizeUserStrokes(rawStrokes, canvasSize);
    const uCount = uNorm.length / FLOATS_PER_STROKE;
    if (uCount === 0) return [];

    const effectiveTol = uCount === 1 ? 0 : tolerance;
    const targetCounts = [uCount];
    for (let d = 1; d <= effectiveTol; d++) {
      if (uCount - d >= 1) targetCounts.push(uCount - d);
      targetCounts.push(uCount + d);
    }

    const candidates = [];

    for (const rCount of targetCounts) {
      const list = this.buckets.get(rCount);
      if (!list || list.length === 0) continue;

      const strokeDiff = Math.abs(uCount - rCount);
      const costMatrix = new Float32Array(uCount * rCount);

      for (let idx = 0; idx < list.length; idx++) {
        const entry = list[idx];
        const rArr = entry.strokes;

        let seqSum = 0;
        for (let u = 0; u < uCount; u++) {
          const uOff = u * FLOATS_PER_STROKE;
          for (let r = 0; r < rCount; r++) {
            const d = strokePairDist(uNorm, uOff, rArr, r * FLOATS_PER_STROKE);
            costMatrix[u * rCount + r] = d;
            if (u === r) seqSum += d;
          }
        }

        let score;
        if (strokeDiff === 0) {
          const seqCost = seqSum / uCount;
          if (uCount === 1) {
            score = seqCost;
          } else {
            const { meanCost, outOfOrderRatio } = matchStrokeBags(costMatrix, uCount, rCount);
            const bagCost = meanCost + outOfOrderRatio * ORDER_MISMATCH_PENALTY;
            score = seqCost < bagCost ? seqCost : bagCost;
          }
        } else {
          const { meanCost } = matchStrokeBags(costMatrix, uCount, rCount);
          score = meanCost + strokeDiff * STROKE_DIFF_PENALTY;
        }

        // Gentle commonness tie-breaker (negligible vs shape distance)
        score += Math.min(entry.rank, 250) * 0.0012;
        candidates.push({ char: entry.char, score, strokeDiff });
      }
    }

    candidates.sort((a, b) => a.score - b.score);
    return candidates.slice(0, limit);
  }
}

/**
 * Render drawn stroke polylines onto a clean white offscreen canvas for Vision AI fallback.
 */
export function renderStrokesToJpeg(rawStrokes, { canvasSize = 256, outSize = 384 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, outSize, outSize);

  const scale = outSize / canvasSize;
  ctx.strokeStyle = '#14130F';
  ctx.lineWidth = Math.max(8, Math.round(outSize * 0.032));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const pts of rawStrokes || []) {
    if (!pts || pts.length === 0) continue;
    ctx.beginPath();
    ctx.moveTo(pts[0].x * scale, pts[0].y * scale);
    if (pts.length === 1) {
      ctx.lineTo(pts[0].x * scale + 0.5, pts[0].y * scale + 0.5);
    } else {
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x * scale, pts[i].y * scale);
      }
    }
    ctx.stroke();
  }

  const mimeType = 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, 0.9);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
  return { base64, mimeType, dataUrl, width: outSize, height: outSize };
}
