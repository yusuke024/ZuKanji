/**
 * Kanji Writing Practice & Real-Time Geometric Stroke Checker
 * Evaluates user-drawn strokes against exact KanjiVG reference paths in the 0..109 SVG space.
 * Zero external dependencies, works completely offline at 60fps.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const SAMPLE_COUNT = 32;
const TANGENT_SEGMENTS = 8;

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function polylineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += dist(points[i - 1], points[i]);
  }
  return total;
}

export function resamplePoints(points, count = SAMPLE_COUNT) {
  if (!points || points.length === 0) return [];
  if (points.length === 1) {
    return Array.from({ length: count }, () => ({ x: points[0].x, y: points[0].y }));
  }

  const totalLen = polylineLength(points);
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
    const segLen = dist(prev, curr);
    if (acc + segLen >= step && segLen > 1e-6) {
      const t = (step - acc) / segLen;
      const nx = prev.x + (curr.x - prev.x) * t;
      const ny = prev.y + (curr.y - prev.y) * t;
      const np = { x: nx, y: ny };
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

function centroid(points) {
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < points.length; i++) {
    sx += points[i].x;
    sy += points[i].y;
  }
  const n = points.length || 1;
  return { x: sx / n, y: sy / n };
}

function meanDistance(a, b) {
  const n = Math.min(a.length, b.length);
  if (n === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += dist(a[i], b[i]);
  }
  return sum / n;
}

function meanCenteredDistance(a, b) {
  const n = Math.min(a.length, b.length);
  if (n === 0) return Infinity;
  const ca = centroid(a);
  const cb = centroid(b);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += Math.hypot((a[i].x - ca.x) - (b[i].x - cb.x), (a[i].y - ca.y) - (b[i].y - cb.y));
  }
  return sum / n;
}

function meanTangentCosine(userPts, refPts, segments = TANGENT_SEGMENTS) {
  const n = Math.min(userPts.length, refPts.length);
  if (n < 2) return 1;
  const stride = Math.max(1, Math.floor((n - 1) / segments));
  let sum = 0;
  let used = 0;

  for (let i = 0; i < n - 1; i += stride) {
    const j = Math.min(n - 1, i + stride);
    const ux = userPts[j].x - userPts[i].x;
    const uy = userPts[j].y - userPts[i].y;
    const rx = refPts[j].x - refPts[i].x;
    const ry = refPts[j].y - refPts[i].y;
    const um = Math.hypot(ux, uy);
    const rm = Math.hypot(rx, ry);
    if (um < 0.25 || rm < 0.25) continue;
    sum += (ux * rx + uy * ry) / (um * rm);
    used++;
  }

  if (used === 0) {
    // Fallback to overall chord cosine
    const ux = userPts[n - 1].x - userPts[0].x;
    const uy = userPts[n - 1].y - userPts[0].y;
    const rx = refPts[n - 1].x - refPts[0].x;
    const ry = refPts[n - 1].y - refPts[0].y;
    const um = Math.hypot(ux, uy);
    const rm = Math.hypot(rx, ry);
    if (um < 0.25 || rm < 0.25) return 1;
    return (ux * rx + uy * ry) / (um * rm);
  }
  return sum / used;
}

/**
 * Pure stroke geometry evaluator against a single sampled reference stroke.
 */
function scoreAgainstRef(userPts, userLength, ref) {
  const refPts = ref.points;
  const refLen = ref.length;
  const n = refPts.length;
  const userMid = userPts[Math.floor(n / 2)];
  const refMid = refPts[Math.floor(n / 2)];

  // Short strokes / dots
  if (refLen < 16) {
    const maxAllowedLen = Math.max(36, refLen * 3.2);
    const midDist = dist(userMid, refMid);
    const dirCos = userLength >= 6 ? meanTangentCosine(userPts, refPts, 2) : 1;
    const ok = userLength <= maxAllowedLen && midDist <= 22 && dirCos > -0.35;
    if (!ok) {
      return { ok: false, reason: 'shape', score: 0, dirCos, avgDist: midDist, avgRevDist: midDist };
    }
    const raw = 100 - midDist * 1.4 - (dirCos < 0.5 ? (0.5 - dirCos) * 20 : 0);
    return {
      ok: true,
      score: Math.round(clamp(raw, 60, 100)),
      dirCos,
      avgDist: midDist,
      avgRevDist: midDist,
    };
  }

  const startDist = dist(userPts[0], refPts[0]);
  const endDist = dist(userPts[n - 1], refPts[n - 1]);
  const avgDist = meanDistance(userPts, refPts);
  const revUserPts = userPts.slice().reverse();
  const avgRevDist = meanDistance(revUserPts, refPts);
  const centeredDist = meanCenteredDistance(userPts, refPts);
  const dirCos = meanTangentCosine(userPts, refPts, TANGENT_SEGMENTS);

  if (userLength < Math.max(7, refLen * 0.35)) {
    return {
      ok: false,
      reason: 'short',
      message: 'Stroke too short — try again',
      score: 0,
      dirCos,
      avgDist,
      avgRevDist,
    };
  }

  if (dirCos < -0.25 || (avgRevDist < avgDist * 0.68 && avgRevDist < 24)) {
    return {
      ok: false,
      reason: 'reverse',
      message: 'Wrong direction — start from the red dot',
      score: 0,
      dirCos,
      avgDist,
      avgRevDist,
    };
  }

  const lenOk = userLength <= Math.max(refLen * 2.4, refLen + 48);
  const ok =
    lenOk &&
    dirCos >= 0.35 &&
    centeredDist <= 18 &&
    startDist <= 28 &&
    endDist <= 30 &&
    (avgDist <= 23 || (avgDist <= 27 && centeredDist <= 14));

  if (!ok) {
    return {
      ok: false,
      reason: 'shape',
      message: 'Off path — try again',
      score: 0,
      dirCos,
      avgDist,
      avgRevDist,
    };
  }

  const penalty = avgDist * 1.15 + centeredDist * 0.75 + Math.max(0, 0.85 - dirCos) * 24;
  return {
    ok: true,
    score: Math.round(clamp(100 - penalty, 60, 100)),
    dirCos,
    avgDist,
    avgRevDist,
  };
}

/**
 * Evaluate a user polyline against reference strokes starting at expectedIndex.
 * Detects correct stroke, too short, reverse direction, wrong stroke order, or off-path shape.
 */
export function evaluateStroke(rawUserPoints, refs, expectedIndex = 0) {
  if (!refs || expectedIndex < 0 || expectedIndex >= refs.length) {
    return { ok: false, reason: 'done', message: 'All strokes complete', score: 0 };
  }

  const userLength = polylineLength(rawUserPoints);
  const userPts = resamplePoints(rawUserPoints, SAMPLE_COUNT);
  const ref = refs[expectedIndex];

  const primary = scoreAgainstRef(userPts, userLength, ref);
  if (primary.ok) {
    return { ok: true, score: primary.score, message: `Nice! ${primary.score}%` };
  }

  if (primary.reason === 'short' || primary.reason === 'reverse') {
    return primary;
  }

  // Check if the user accidentally drew a later stroke out of order
  for (let j = expectedIndex + 1; j < refs.length; j++) {
    const later = scoreAgainstRef(userPts, userLength, refs[j]);
    if (later.ok) {
      return {
        ok: false,
        reason: 'order',
        message: `Wrong order — try stroke ${expectedIndex + 1} first`,
        matchedIndex: j,
        score: 0,
      };
    }
  }

  return {
    ok: false,
    reason: 'shape',
    message: 'Off path — try again',
    score: 0,
  };
}

function pointsToSvgPath(points) {
  if (!points.length) return '';
  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    d += `L${points[i].x.toFixed(1)},${points[i].y.toFixed(1)}`;
  }
  return d;
}

export class KanjiPractice {
  constructor(elements, callbacks = {}) {
    this.stageFrame = elements.stageFrame;
    this.svgEl = elements.svgEl;
    this.ghostLayer = elements.ghostLayer;
    this.hintLayer = elements.hintLayer;
    this.drawLayer = elements.drawLayer;
    this.captionEl = elements.captionEl;
    this.onStateChange = callbacks.onStateChange || (() => {});

    this.refs = [];
    this.enabled = false;
    this.guideMode = 'trace'; // 'trace' | 'memory'

    this.currentIndex = 0;
    this.scores = [];
    this.hintsUsed = 0;
    this.hintedStrokes = new Set();
    this.consecutiveMisses = 0;

    this.activePointerId = null;
    this.rawPoints = [];
    this.livePathEl = null;
    this.feedbackTimers = new Set();

    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onTouchBlock = this._handleTouchBlock.bind(this);
    this._onSelectStart = this._handleSelectStart.bind(this);
    this._onContextMenu = this._handleContextMenu.bind(this);

    this.stageFrame.addEventListener('pointerdown', this._onPointerDown);
    this.stageFrame.addEventListener('pointermove', this._onPointerMove);
    this.stageFrame.addEventListener('pointerup', this._onPointerUp);
    this.stageFrame.addEventListener('pointercancel', this._onPointerUp);
    this.stageFrame.addEventListener('touchstart', this._onTouchBlock, { passive: false });
    this.stageFrame.addEventListener('touchmove', this._onTouchBlock, { passive: false });
    this.stageFrame.addEventListener('contextmenu', this._onContextMenu);
    document.addEventListener('selectstart', this._onSelectStart);
  }

  get total() {
    return this.refs.length;
  }

  load(paths = []) {
    this._clearTimers();
    this.refs = paths.map((d) => {
      const probe = document.createElementNS(SVG_NS, 'path');
      probe.setAttribute('d', d);
      this.svgEl.appendChild(probe);

      let len = 0;
      const samples = [];
      try {
        len = Math.max(probe.getTotalLength(), 1);
        for (let i = 0; i < SAMPLE_COUNT; i++) {
          const p = probe.getPointAtLength((len * i) / (SAMPLE_COUNT - 1));
          samples.push({ x: p.x, y: p.y });
        }
      } catch {
        for (let i = 0; i < SAMPLE_COUNT; i++) {
          samples.push({ x: 54.5, y: 54.5 });
        }
        len = 1;
      } finally {
        probe.remove();
      }

      return {
        d,
        length: len,
        points: samples,
        start: samples[0],
      };
    });

    this.reset({ emit: this.enabled });
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    document.body.classList.toggle('is-practice-mode', this.enabled);
    if (this.enabled) {
      this._clearSelection();
      this._applyGuideMode();
      this.reset({ emit: true });
    } else {
      document.documentElement.classList.remove('is-drawing');
      this.stageFrame.classList.remove('is-complete');
      this._cancelActiveStroke();
      this._clearTimers();
      this.hintLayer.innerHTML = '';
      this.drawLayer.innerHTML = '';
      this.ghostLayer.classList.remove('is-memory');
      this._setCaption('', '');
    }
  }

  setGuideMode(mode) {
    this.guideMode = mode === 'memory' ? 'memory' : 'trace';
    if (this.enabled) {
      this._applyGuideMode();
    }
    this._emitState();
  }

  toggleGuideMode() {
    this.setGuideMode(this.guideMode === 'trace' ? 'memory' : 'trace');
  }

  _applyGuideMode() {
    this.ghostLayer.classList.toggle('is-memory', this.guideMode === 'memory');
  }

  reset({ emit = true } = {}) {
    this._cancelActiveStroke();
    this._clearTimers();
    this.stageFrame.classList.remove('is-complete');
    this.currentIndex = 0;
    this.scores = [];
    this.hintsUsed = 0;
    this.hintedStrokes.clear();
    this.consecutiveMisses = 0;
    this.hintLayer.innerHTML = '';
    this.drawLayer.innerHTML = '';

    if (this.enabled) {
      this._applyGuideMode();
      this._setCaption(
        this.total > 0 ? `Draw stroke 1 of ${this.total}` : '',
        ''
      );
    }
    if (emit) this._emitState();
  }

  showHint() {
    if (!this.enabled || this.currentIndex >= this.total) return;
    const ref = this.refs[this.currentIndex];
    this.hintLayer.innerHTML = '';

    const hintPath = document.createElementNS(SVG_NS, 'path');
    hintPath.setAttribute('d', ref.d);
    hintPath.setAttribute('class', 'hint-stroke');
    hintPath.style.strokeDasharray = `${ref.length}`;
    hintPath.style.strokeDashoffset = `${ref.length}`;
    this.hintLayer.appendChild(hintPath);

    // Trigger CSS draw-in animation
    hintPath.getBoundingClientRect();
    hintPath.style.strokeDashoffset = '0';

    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', ref.start.x.toFixed(1));
    dot.setAttribute('cy', ref.start.y.toFixed(1));
    dot.setAttribute('r', '4.2');
    dot.setAttribute('class', 'hint-start-dot');
    this.hintLayer.appendChild(dot);

    if (!this.hintedStrokes.has(this.currentIndex)) {
      this.hintedStrokes.add(this.currentIndex);
      this.hintsUsed += 1;
    }
    this._emitState();
  }

  _clientToSvg(clientX, clientY) {
    const ctm = this.svgEl.getScreenCTM();
    if (ctm) {
      const pt = this.svgEl.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const local = pt.matrixTransform(ctm.inverse());
      return { x: local.x, y: local.y };
    }
    const rect = this.svgEl.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / (rect.width || 1)) * 109,
      y: ((clientY - rect.top) / (rect.height || 1)) * 109,
    };
  }

  _clearSelection() {
    const sel = window.getSelection && window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      sel.removeAllRanges();
    }
  }

  _handleTouchBlock(e) {
    if (!this.enabled) return;
    e.preventDefault();
    this._clearSelection();
  }

  _handleContextMenu(e) {
    if (!this.enabled) return;
    e.preventDefault();
  }

  _handleSelectStart(e) {
    if (!this.enabled) return;
    const el = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement;
    if (el && el.closest('input, textarea, [contenteditable="true"]')) return;
    e.preventDefault();
  }

  _handlePointerDown(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    this._clearSelection();
    if (this.currentIndex >= this.total) return;

    this.activePointerId = e.pointerId;
    document.documentElement.classList.add('is-drawing');
    if (typeof this.stageFrame.setPointerCapture === 'function') {
      try {
        this.stageFrame.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures
      }
    }

    const pt = this._clientToSvg(e.clientX, e.clientY);
    this.rawPoints = [pt];

    const live = document.createElementNS(SVG_NS, 'path');
    live.setAttribute('class', 'practice-live-stroke');
    live.setAttribute('d', pointsToSvgPath(this.rawPoints));
    this.drawLayer.appendChild(live);
    this.livePathEl = live;
  }

  _handlePointerMove(e) {
    if (!this.enabled || this.activePointerId !== e.pointerId || !this.livePathEl) return;
    e.preventDefault();
    const pt = this._clientToSvg(e.clientX, e.clientY);
    const last = this.rawPoints[this.rawPoints.length - 1];
    if (last && dist(last, pt) < 0.8) return;
    this.rawPoints.push(pt);
    this.livePathEl.setAttribute('d', pointsToSvgPath(this.rawPoints));
  }

  _handlePointerUp(e) {
    if (!this.enabled || this.activePointerId !== e.pointerId) return;
    e.preventDefault();
    document.documentElement.classList.remove('is-drawing');

    const rawPts = this.rawPoints;
    const liveEl = this.livePathEl;
    this.activePointerId = null;
    this.rawPoints = [];
    this.livePathEl = null;

    if (!liveEl || rawPts.length === 0) return;

    if (e.type === 'pointercancel') {
      liveEl.remove();
      return;
    }

    const result = evaluateStroke(rawPts, this.refs, this.currentIndex);

    if (result.ok) {
      this._acceptStroke(liveEl, result);
    } else {
      this._rejectStroke(liveEl, result);
    }
  }

  _acceptStroke(liveEl, result) {
    const ref = this.refs[this.currentIndex];
    liveEl.remove();
    this.hintLayer.innerHTML = '';

    const doneEl = document.createElementNS(SVG_NS, 'path');
    doneEl.setAttribute('d', ref.d);
    doneEl.setAttribute('class', 'practice-done-stroke');
    this.drawLayer.appendChild(doneEl);

    this.scores.push(result.score);
    this.currentIndex += 1;
    this.consecutiveMisses = 0;

    if (this.currentIndex >= this.total) {
      const avg = Math.round(
        this.scores.reduce((acc, s) => acc + s, 0) / Math.max(this.scores.length, 1)
      );
      const hintLabel = this.hintsUsed === 1 ? '1 hint' : `${this.hintsUsed} hints`;
      this.stageFrame.classList.add('is-complete');
      this._setCaption(`Completed · ${avg}% avg · ${hintLabel}`, 'is-ok');
    } else {
      this._setCaption(result.message, 'is-ok');
    }

    this._emitState();
  }

  _rejectStroke(liveEl, result) {
    this.consecutiveMisses += 1;
    liveEl.setAttribute('class', 'practice-miss-stroke');

    const timer = setTimeout(() => {
      liveEl.remove();
      this.feedbackTimers.delete(timer);
    }, 460);
    this.feedbackTimers.add(timer);

    this._setCaption(result.message || 'Try again', 'is-error');

    if (
      result.reason === 'reverse' ||
      result.reason === 'order' ||
      this.consecutiveMisses >= 2
    ) {
      this.showHint();
    } else {
      this._emitState();
    }
  }

  _cancelActiveStroke() {
    this.activePointerId = null;
    this.rawPoints = [];
    document.documentElement.classList.remove('is-drawing');
    if (this.livePathEl) {
      this.livePathEl.remove();
      this.livePathEl = null;
    }
  }

  _clearTimers() {
    for (const id of this.feedbackTimers) {
      clearTimeout(id);
    }
    this.feedbackTimers.clear();
  }

  _setCaption(text, tone) {
    if (!this.captionEl) return;
    this.captionEl.textContent = text;
    this.captionEl.classList.toggle('is-ok', tone === 'is-ok');
    this.captionEl.classList.toggle('is-error', tone === 'is-error');
  }

  _emitState() {
    this.onStateChange({
      enabled: this.enabled,
      currentIndex: this.currentIndex,
      total: this.total,
      guideMode: this.guideMode,
      hintsUsed: this.hintsUsed,
      completed: this.total > 0 && this.currentIndex >= this.total,
      avgScore: this.scores.length
        ? Math.round(this.scores.reduce((a, b) => a + b, 0) / this.scores.length)
        : 0,
    });
  }
}
