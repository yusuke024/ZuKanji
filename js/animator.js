/**
 * KanjiVG SVG Stroke Animator
 * Renders exact KanjiVG stroke paths with smooth stroke-dashoffset drawing,
 * moving brush tip, stroke numbers, step controls, and component stroke highlighting.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export class StrokeAnimator {
  constructor(elements, callbacks = {}) {
    this.ghostLayer = elements.ghostLayer;
    this.highlightLayer = elements.highlightLayer;
    this.strokeLayer = elements.strokeLayer;
    this.numberLayer = elements.numberLayer;
    this.brushTip = elements.brushTip;
    this.captionEl = elements.captionEl;

    this.onStateChange = callbacks.onStateChange || (() => {});

    this.paths = [];
    this.types = [];
    this.strokeEls = [];
    this.highlightEls = [];
    this.numberEls = [];
    this.lengths = [];

    this.speed = 1;
    this.showNumbers = true;

    this.rafId = null;
    this.isPlaying = false;
    this.completedCount = 0; // 0..N strokes fully drawn
    this.activeIndex = -1;   // stroke currently animating (-1 if none)
    this.activeElapsed = 0;
    this.inPauseGap = false;
    this.gapElapsed = 0;
    this.lastFrameTime = 0;

    this.highlightedSet = new Set();
  }

  load(paths, types = []) {
    this.stop();
    this.paths = paths || [];
    this.types = types || [];
    this.highlightedSet.clear();
    if (this.captionEl) this.captionEl.textContent = '';

    this.ghostLayer.innerHTML = '';
    this.highlightLayer.innerHTML = '';
    this.strokeLayer.innerHTML = '';
    this.numberLayer.innerHTML = '';

    this.strokeEls = [];
    this.highlightEls = [];
    this.numberEls = [];
    this.lengths = [];

    const placedNumbers = [];

    this.paths.forEach((d, idx) => {
      // Ghost reference path
      const ghost = document.createElementNS(SVG_NS, 'path');
      ghost.setAttribute('d', d);
      this.ghostLayer.appendChild(ghost);

      // Component highlight underlay path
      const hl = document.createElementNS(SVG_NS, 'path');
      hl.setAttribute('d', d);
      hl.style.display = 'none';
      this.highlightLayer.appendChild(hl);
      this.highlightEls.push(hl);

      // Animated ink stroke path
      const stroke = document.createElementNS(SVG_NS, 'path');
      stroke.setAttribute('d', d);
      this.strokeLayer.appendChild(stroke);
      this.strokeEls.push(stroke);

      let len = 40;
      try {
        len = Math.max(stroke.getTotalLength(), 1);
      } catch {
        len = 40;
      }
      this.lengths.push(len);

      stroke.style.strokeDasharray = `${len}`;
      stroke.style.strokeDashoffset = `${len}`;

      // Place stroke number near start of stroke with slight nudge away from collisions
      let pt = { x: 10, y: 10 };
      let ptNext = { x: 14, y: 10 };
      try {
        pt = stroke.getPointAtLength(0);
        ptNext = stroke.getPointAtLength(Math.min(6, len));
      } catch {
        // Fallback coordinates already set
      }

      const dx = ptNext.x - pt.x;
      const dy = ptNext.y - pt.y;
      const mag = Math.hypot(dx, dy) || 1;
      // Offset slightly perpendicular/behind the stroke start
      let nx = clamp(pt.x - (dx / mag) * 3.8 - (dy / mag) * 2.8, 6, 103);
      let ny = clamp(pt.y - (dy / mag) * 3.8 + (dx / mag) * 2.8, 7, 103);

      // Avoid overlapping previous stroke numbers
      for (let tries = 0; tries < 6; tries++) {
        const collision = placedNumbers.some(p => Math.hypot(p.x - nx, p.y - ny) < 6.5);
        if (!collision) break;
        nx = clamp(nx + ((tries % 2 === 0 ? 1 : -1) * 4.5), 6, 103);
        ny = clamp(ny + 4.2, 7, 103);
      }
      placedNumbers.push({ x: nx, y: ny });

      const num = document.createElementNS(SVG_NS, 'text');
      num.setAttribute('x', nx.toFixed(1));
      num.setAttribute('y', ny.toFixed(1));
      num.textContent = String(idx + 1);
      this.numberLayer.appendChild(num);
      this.numberEls.push(num);
    });

    this.numberLayer.classList.toggle('is-hidden', !this.showNumbers);
    this.completedCount = 0;
    this.activeIndex = -1;
    this._hideTip();
    this._emitState();
  }

  get total() {
    return this.paths.length;
  }

  strokeDurationMs(idx) {
    const len = this.lengths[idx] || 40;
    // Scale duration naturally by stroke length so short dots feel crisp and long strokes feel fluid
    const baseMs = clamp(240 + len * 3.4, 270, 660);
    return baseMs / this.speed;
  }

  gapDurationMs() {
    return 135 / this.speed;
  }

  play() {
    if (this.total === 0) return;
    if (this.completedCount >= this.total) {
      this.replay();
      return;
    }

    this.isPlaying = true;
    if (this.activeIndex < 0) {
      this.activeIndex = this.completedCount;
      this.activeElapsed = 0;
      this.inPauseGap = false;
      this.gapElapsed = 0;
    }
    this.lastFrameTime = performance.now();
    this._updateClasses();
    this._emitState();
    this._scheduleFrame();
  }

  pause() {
    this.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._emitState();
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  replay() {
    if (this.total === 0) return;
    this.stop();
    this.completedCount = 0;
    this.activeIndex = 0;
    this.activeElapsed = 0;
    this.inPauseGap = false;
    this.gapElapsed = 0;
    this._syncStrokeOffsets();
    this.isPlaying = true;
    this.lastFrameTime = performance.now();
    this._updateClasses();
    this._emitState();
    this._scheduleFrame();
  }

  stop() {
    this.isPlaying = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.activeIndex = -1;
    this.activeElapsed = 0;
    this.inPauseGap = false;
    this.gapElapsed = 0;
    this._hideTip();
  }

  stepNext() {
    if (this.total === 0) return;
    this.pause();
    if (this.completedCount < this.total) {
      this.completedCount += 1;
    }
    this.activeIndex = -1;
    this._hideTip();
    this._syncStrokeOffsets();
    this._updateClasses(this.completedCount - 1);
    this._emitState();
  }

  stepPrev() {
    if (this.total === 0) return;
    this.pause();
    if (this.completedCount > 0) {
      this.completedCount -= 1;
    }
    this.activeIndex = -1;
    this._hideTip();
    this._syncStrokeOffsets();
    this._updateClasses(this.completedCount - 1);
    this._emitState();
  }

  jumpToStroke(strokeIndex) {
    if (strokeIndex < 0 || strokeIndex >= this.total) return;
    this.stop();
    this.completedCount = strokeIndex;
    this.activeIndex = strokeIndex;
    this.activeElapsed = 0;
    this._syncStrokeOffsets();
    this.isPlaying = true;
    this.lastFrameTime = performance.now();
    this._updateClasses();
    this._emitState();
    this._scheduleFrame();
  }

  showAll() {
    this.stop();
    this.completedCount = this.total;
    this._syncStrokeOffsets();
    this._updateClasses();
    this._emitState();
  }

  clear() {
    this.stop();
    this.completedCount = 0;
    this._syncStrokeOffsets();
    this._updateClasses();
    this._emitState();
  }

  setSpeed(newSpeed) {
    this.speed = newSpeed;
    this._emitState();
  }

  setShowNumbers(visible) {
    this.showNumbers = visible;
    this.numberLayer.classList.toggle('is-hidden', !visible);
    this._emitState();
  }

  highlightStrokes(indices = [], caption = '') {
    this.highlightedSet = new Set(indices);
    this.highlightEls.forEach((el, i) => {
      el.style.display = this.highlightedSet.has(i) ? '' : 'none';
    });
    if (this.captionEl) {
      this.captionEl.textContent = caption;
    }
    // If highlighting a component while not animating, make sure all strokes are visible so user sees the whole glyph
    if (this.highlightedSet.size > 0 && !this.isPlaying && this.completedCount < this.total) {
      this.completedCount = this.total;
      this._syncStrokeOffsets();
    }
    this._updateClasses();
  }

  _scheduleFrame() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame((now) => this._tick(now));
  }

  _tick(now) {
    if (!this.isPlaying) return;
    const dt = Math.min(now - this.lastFrameTime, 80);
    this.lastFrameTime = now;

    if (this.inPauseGap) {
      this.gapElapsed += dt;
      if (this.gapElapsed >= this.gapDurationMs()) {
        this.inPauseGap = false;
        this.gapElapsed = 0;
        this.activeIndex = this.completedCount;
        this.activeElapsed = 0;
        if (this.activeIndex >= this.total) {
          this.isPlaying = false;
          this.activeIndex = -1;
          this._hideTip();
          this._updateClasses();
          this._emitState();
          return;
        }
        this._updateClasses();
        this._emitState();
      }
      this._scheduleFrame();
      return;
    }

    const idx = this.activeIndex;
    if (idx < 0 || idx >= this.total) {
      this.isPlaying = false;
      this._hideTip();
      this._emitState();
      return;
    }

    const dur = this.strokeDurationMs(idx);
    this.activeElapsed += dt;
    const progress = clamp(this.activeElapsed / dur, 0, 1);
    const eased = easeOutCubic(progress);
    const len = this.lengths[idx];
    const stroke = this.strokeEls[idx];

    stroke.style.strokeDashoffset = `${len * (1 - eased)}`;

    try {
      const tipPt = stroke.getPointAtLength(len * eased);
      this.brushTip.setAttribute('cx', tipPt.x.toFixed(2));
      this.brushTip.setAttribute('cy', tipPt.y.toFixed(2));
      this.brushTip.setAttribute('opacity', '1');
    } catch {
      this._hideTip();
    }

    if (progress >= 1) {
      stroke.style.strokeDashoffset = '0';
      this.completedCount = idx + 1;
      this.activeIndex = -1;
      this._hideTip();
      this._updateClasses();
      this._emitState();

      if (this.completedCount >= this.total) {
        this.isPlaying = false;
        this._emitState();
        return;
      }

      this.inPauseGap = true;
      this.gapElapsed = 0;
    }

    this._scheduleFrame();
  }

  _syncStrokeOffsets() {
    this.strokeEls.forEach((el, idx) => {
      const len = this.lengths[idx];
      el.style.strokeDashoffset = idx < this.completedCount ? '0' : `${len}`;
    });
  }

  _updateClasses(accentIndex = this.activeIndex) {
    this.strokeEls.forEach((el, idx) => {
      const isHighlighted = this.highlightedSet.has(idx);
      const isActive = idx === accentIndex && !isHighlighted;
      el.classList.toggle('is-active', isActive);
      el.classList.toggle('is-highlighted', isHighlighted);
    });

    this.numberEls.forEach((el, idx) => {
      const isHighlighted = this.highlightedSet.has(idx);
      const isActive = idx === accentIndex && !isHighlighted;
      el.classList.toggle('is-active', isActive);
      el.classList.toggle('is-highlighted', isHighlighted);
    });
  }

  _hideTip() {
    if (this.brushTip) {
      this.brushTip.setAttribute('opacity', '0');
    }
  }

  _emitState() {
    const currentDisplay = this.activeIndex >= 0
      ? this.activeIndex + 1
      : this.completedCount;

    this.onStateChange({
      isPlaying: this.isPlaying,
      completedCount: this.completedCount,
      activeIndex: this.activeIndex,
      currentDisplay,
      total: this.total,
      speed: this.speed,
      showNumbers: this.showNumbers,
    });
  }
}
