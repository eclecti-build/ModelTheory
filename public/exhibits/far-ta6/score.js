// Tidal Notation — Procedural score generation and sonification

const SVG_NS = 'http://www.w3.org/2000/svg';

const PALETTE = {
  ink: '#3a322a',
  inkLight: '#7a6e62',
  accent: '#c45a3a',
  accentFade: '#c45a3a66',
  warmGray: '#9e9285',
  paper: '#f4ede4',
};

const SCALES = {
  pentatonic: [0, 2, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  wholetone: [0, 2, 4, 6, 8, 10],
};

class TidalNotation {
  constructor() {
    this.svg = null;
    this.audioCtx = null;
    this.playing = false;
    this.playheadX = 0;
    this.glyphs = [];
    this.staffLines = 12;
    this.measures = 0;
    this.tempo = 48; // pixels per second
    this.scoreWidth = 0;
    this.scoreHeight = 0;
    this.staffSpacing = 0;
    this.topMargin = 0;
    this.startTime = 0;
    this.loopOffset = 0;
    this.currentScale = null;
    this.baseFreq = 220;
    this.masterGain = null;
    this.reverbNode = null;
    this.compressor = null;
    this.animFrameId = null;
    this.resizeTimer = null;
    this.generationSeed = Math.random() * 10000;
  }

  init() {
    this.svg = document.getElementById('score-area');
    this.playhead = document.getElementById('playhead');

    this.computeDimensions();
    this.selectScale();
    this.generateScore();

    window.addEventListener('resize', () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => this.handleResize(), 200);
    });
  }

  computeDimensions() {
    this.scoreWidth = window.innerWidth;
    this.scoreHeight = window.innerHeight;
    this.staffSpacing = Math.max(28, Math.min(50, this.scoreHeight / (this.staffLines + 4)));
    this.topMargin = this.staffSpacing * 2;
    this.measures = Math.ceil(this.scoreWidth / 200) + 2;
    this.svg.setAttribute('viewBox', `0 0 ${this.scoreWidth} ${this.scoreHeight}`);
    this.svg.setAttribute('width', this.scoreWidth);
    this.svg.setAttribute('height', this.scoreHeight);
  }

  seededRandom(i) {
    const x = Math.sin(this.generationSeed + i * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  selectScale() {
    const keys = Object.keys(SCALES);
    const idx = Math.floor(this.seededRandom(0) * keys.length);
    this.currentScale = SCALES[keys[idx]];
  }

  generateScore() {
    while (this.svg.firstChild) {
      this.svg.removeChild(this.svg.firstChild);
    }
    this.glyphs = [];

    this.drawStaffLines();
    this.drawBarLines();
    this.placeGlyphs();
  }

  drawStaffLines() {
    for (let i = 0; i < this.staffLines; i++) {
      const y = this.topMargin + i * this.staffSpacing;
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', 0);
      line.setAttribute('y1', y);
      line.setAttribute('x2', this.scoreWidth);
      line.setAttribute('y2', y);
      line.setAttribute('class', 'staff-line');

      if (i % 5 === 0) {
        line.setAttribute('stroke-width', '1');
        line.setAttribute('stroke', PALETTE.warmGray);
      }

      this.svg.appendChild(line);
    }
  }

  drawBarLines() {
    const measureWidth = this.scoreWidth / this.measures;
    for (let i = 1; i < this.measures; i++) {
      const x = i * measureWidth;
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', x);
      line.setAttribute('y1', this.topMargin - this.staffSpacing * 0.5);
      line.setAttribute('x2', x);
      line.setAttribute('y2', this.topMargin + (this.staffLines - 1) * this.staffSpacing + this.staffSpacing * 0.5);
      line.setAttribute('class', 'bar-line');
      this.svg.appendChild(line);
    }
  }

  placeGlyphs() {
    const measureWidth = this.scoreWidth / this.measures;
    let glyphId = 0;

    for (let m = 0; m < this.measures; m++) {
      const beatsInMeasure = 3 + Math.floor(this.seededRandom(m * 7 + 1) * 6);

      for (let b = 0; b < beatsInMeasure; b++) {
        const r = this.seededRandom(glyphId * 13 + 3);
        if (r < 0.15) { glyphId++; continue; } // rest

        const xOffset = (b + 0.5) / beatsInMeasure * measureWidth;
        const x = m * measureWidth + xOffset;
        const lineIdx = Math.floor(this.seededRandom(glyphId * 17 + 5) * this.staffLines);
        const y = this.topMargin + lineIdx * this.staffSpacing;
        const glyphType = this.pickGlyphType(glyphId);

        const el = this.createGlyph(glyphType, x, y, glyphId);
        if (el) {
          this.svg.appendChild(el);
          this.glyphs.push({
            element: el,
            x: x,
            y: y,
            lineIdx: lineIdx,
            type: glyphType,
            triggered: false,
            id: glyphId,
          });
        }
        glyphId++;
      }
    }
  }

  pickGlyphType(id) {
    const r = this.seededRandom(id * 31 + 7);
    if (r < 0.3) return 'filled-note';
    if (r < 0.5) return 'open-note';
    if (r < 0.65) return 'diamond';
    if (r < 0.78) return 'cross';
    if (r < 0.88) return 'arc';
    return 'cluster';
  }

  createGlyph(type, x, y, id) {
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'glyph');
    g.setAttribute('data-id', id);
    const s = this.staffSpacing * 0.35;

    switch (type) {
      case 'filled-note': {
        const ellipse = document.createElementNS(SVG_NS, 'ellipse');
        ellipse.setAttribute('cx', x);
        ellipse.setAttribute('cy', y);
        ellipse.setAttribute('rx', s * 1.2);
        ellipse.setAttribute('ry', s * 0.85);
        ellipse.setAttribute('fill', PALETTE.ink);
        ellipse.setAttribute('transform', `rotate(-15 ${x} ${y})`);
        g.appendChild(ellipse);

        const stem = document.createElementNS(SVG_NS, 'line');
        stem.setAttribute('x1', x + s * 1.1);
        stem.setAttribute('y1', y);
        stem.setAttribute('x2', x + s * 1.1);
        stem.setAttribute('y2', y - this.staffSpacing * 1.5);
        stem.setAttribute('stroke', PALETTE.ink);
        stem.setAttribute('stroke-width', '1.5');
        g.appendChild(stem);
        break;
      }

      case 'open-note': {
        const ellipse = document.createElementNS(SVG_NS, 'ellipse');
        ellipse.setAttribute('cx', x);
        ellipse.setAttribute('cy', y);
        ellipse.setAttribute('rx', s * 1.2);
        ellipse.setAttribute('ry', s * 0.85);
        ellipse.setAttribute('fill', 'none');
        ellipse.setAttribute('stroke', PALETTE.ink);
        ellipse.setAttribute('stroke-width', '1.5');
        ellipse.setAttribute('transform', `rotate(-15 ${x} ${y})`);
        g.appendChild(ellipse);

        const stem = document.createElementNS(SVG_NS, 'line');
        stem.setAttribute('x1', x + s * 1.1);
        stem.setAttribute('y1', y);
        stem.setAttribute('x2', x + s * 1.1);
        stem.setAttribute('y2', y - this.staffSpacing * 1.5);
        stem.setAttribute('stroke', PALETTE.ink);
        stem.setAttribute('stroke-width', '1.5');
        g.appendChild(stem);
        break;
      }

      case 'diamond': {
        const size = s * 1.1;
        const points = `${x},${y - size} ${x + size},${y} ${x},${y + size} ${x - size},${y}`;
        const poly = document.createElementNS(SVG_NS, 'polygon');
        poly.setAttribute('points', points);
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', PALETTE.accent);
        poly.setAttribute('stroke-width', '1.5');
        g.appendChild(poly);
        break;
      }

      case 'cross': {
        const size = s * 0.9;
        const l1 = document.createElementNS(SVG_NS, 'line');
        l1.setAttribute('x1', x - size);
        l1.setAttribute('y1', y - size);
        l1.setAttribute('x2', x + size);
        l1.setAttribute('y2', y + size);
        l1.setAttribute('stroke', PALETTE.warmGray);
        l1.setAttribute('stroke-width', '2');
        l1.setAttribute('stroke-linecap', 'round');
        g.appendChild(l1);

        const l2 = document.createElementNS(SVG_NS, 'line');
        l2.setAttribute('x1', x + size);
        l2.setAttribute('y1', y - size);
        l2.setAttribute('x2', x - size);
        l2.setAttribute('y2', y + size);
        l2.setAttribute('stroke', PALETTE.warmGray);
        l2.setAttribute('stroke-width', '2');
        l2.setAttribute('stroke-linecap', 'round');
        g.appendChild(l2);
        break;
      }

      case 'arc': {
        const r = s * 1.5;
        const path = document.createElementNS(SVG_NS, 'path');
        const sweep = this.seededRandom(id * 43) > 0.5 ? 1 : 0;
        path.setAttribute('d', `M ${x - r} ${y} A ${r} ${r * 0.6} 0 0 ${sweep} ${x + r} ${y}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', PALETTE.inkLight);
        path.setAttribute('stroke-width', '1.5');
        path.setAttribute('stroke-linecap', 'round');
        g.appendChild(path);

        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', x);
        dot.setAttribute('cy', y + (sweep ? -s * 0.4 : s * 0.4));
        dot.setAttribute('r', 2.5);
        dot.setAttribute('fill', PALETTE.inkLight);
        g.appendChild(dot);
        break;
      }

      case 'cluster': {
        const count = 2 + Math.floor(this.seededRandom(id * 53) * 3);
        for (let c = 0; c < count; c++) {
          const dx = (this.seededRandom(id * 61 + c * 7) - 0.5) * s * 2;
          const dy = (this.seededRandom(id * 71 + c * 11) - 0.5) * s * 2;
          const dot = document.createElementNS(SVG_NS, 'circle');
          dot.setAttribute('cx', x + dx);
          dot.setAttribute('cy', y + dy);
          dot.setAttribute('r', 2 + this.seededRandom(id * 83 + c) * 2.5);
          dot.setAttribute('fill', PALETTE.accent);
          dot.setAttribute('opacity', 0.5 + this.seededRandom(id * 97 + c) * 0.5);
          g.appendChild(dot);
        }
        break;
      }
    }

    return g;
  }

  initAudio() {
    if (this.audioCtx) return;

    this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    this.compressor = this.audioCtx.createDynamicsCompressor();
    this.compressor.threshold.value = -24;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 4;

    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.value = 0.3;

    this.reverbNode = this.createReverb();

    this.masterGain.connect(this.compressor);
    this.compressor.connect(this.audioCtx.destination);

    if (this.reverbNode) {
      const reverbGain = this.audioCtx.createGain();
      reverbGain.gain.value = 0.25;
      this.masterGain.connect(reverbGain);
      reverbGain.connect(this.reverbNode);
      this.reverbNode.connect(this.compressor);
    }
  }

  createReverb() {
    try {
      const convolver = this.audioCtx.createConvolver();
      const rate = this.audioCtx.sampleRate;
      const length = rate * 2.5;
      const impulse = this.audioCtx.createBuffer(2, length, rate);

      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.2);
        }
      }

      convolver.buffer = impulse;
      return convolver;
    } catch (e) {
      return null;
    }
  }

  noteFrequency(lineIdx) {
    const scaleLen = this.currentScale.length;
    const octaveSpan = this.staffLines;
    const normalized = 1 - (lineIdx / (octaveSpan - 1));
    const totalSemitones = normalized * 24; // two octaves
    const scaleIdx = Math.round(totalSemitones / 12 * scaleLen);
    const octave = Math.floor(scaleIdx / scaleLen);
    const degree = ((scaleIdx % scaleLen) + scaleLen) % scaleLen;
    const semitone = this.currentScale[degree] + octave * 12;
    return this.baseFreq * Math.pow(2, semitone / 12);
  }

  playGlyph(glyph) {
    if (!this.audioCtx || !this.playing) return;

    const now = this.audioCtx.currentTime;
    const freq = this.noteFrequency(glyph.lineIdx);

    switch (glyph.type) {
      case 'filled-note':
        this.playSine(freq, 0.3, now, 0.15);
        break;
      case 'open-note':
        this.playSine(freq, 0.6, now, 0.12);
        break;
      case 'diamond':
        this.playBell(freq, 0.5, now);
        break;
      case 'cross':
        this.playNoise(0.08, now);
        break;
      case 'arc':
        this.playSlide(freq, freq * 1.5, 0.4, now);
        break;
      case 'cluster':
        this.playChord(freq, 0.25, now);
        break;
    }

    // Visual feedback
    glyph.element.style.animation = 'noteFlash 0.3s ease';
    glyph.element.classList.add('glyph-triggered');
    setTimeout(() => {
      glyph.element.style.animation = '';
      glyph.element.classList.remove('glyph-triggered');
    }, 400);
  }

  playSine(freq, duration, time, attack) {
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const att = attack || 0.01;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.25, time + att);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  playBell(freq, duration, time) {
    const partials = [1, 2.2, 3.6, 5.1];
    const amps = [0.2, 0.1, 0.06, 0.03];

    for (let i = 0; i < partials.length; i++) {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * partials[i];
      gain.gain.setValueAtTime(amps[i], time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration * (1 - i * 0.15));
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + duration + 0.1);
    }
  }

  playNoise(duration, time) {
    const bufferSize = this.audioCtx.sampleRate * duration;
    const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.3;
    }

    const source = this.audioCtx.createBufferSource();
    source.buffer = buffer;

    const filter = this.audioCtx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2000;

    const gain = this.audioCtx.createGain();
    gain.gain.setValueAtTime(0.15, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(time);
  }

  playSlide(freqStart, freqEnd, duration, time) {
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, time);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, time + duration * 0.7);

    gain.gain.setValueAtTime(0.15, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  playChord(rootFreq, duration, time) {
    const intervals = [1, 1.25, 1.5];
    for (const ratio of intervals) {
      this.playSine(rootFreq * ratio, duration, time, 0.02);
    }
  }

  start() {
    this.initAudio();
    this.playing = true;
    this.startTime = performance.now();
    this.loopOffset = 0;
    this.glyphs.forEach(g => g.triggered = false);
    this.animate();
  }

  stop() {
    this.playing = false;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  animate() {
    if (!this.playing) return;

    const elapsed = performance.now() - this.startTime;
    const totalScroll = (elapsed / 1000) * this.tempo;
    this.playheadX = totalScroll % this.scoreWidth;

    this.playhead.style.left = this.playheadX + 'px';

    // Check for glyph triggers
    const hitZone = this.tempo * 0.06; // narrow trigger window
    for (const glyph of this.glyphs) {
      if (!glyph.triggered && Math.abs(glyph.x - this.playheadX) < hitZone) {
        glyph.triggered = true;
        this.playGlyph(glyph);
      }
    }

    // Reset triggers when playhead wraps
    const prevX = ((elapsed - 16) / 1000 * this.tempo) % this.scoreWidth;
    if (this.playheadX < prevX) {
      this.glyphs.forEach(g => g.triggered = false);
    }

    this.animFrameId = requestAnimationFrame(() => this.animate());
  }

  handleResize() {
    this.computeDimensions();
    this.generateScore();
    if (this.playing) {
      this.glyphs.forEach(g => g.triggered = false);
    }
  }
}

// Initialize
const tidalNotation = new TidalNotation();

document.addEventListener('DOMContentLoaded', () => {
  tidalNotation.init();

  const prompt = document.getElementById('prompt-overlay');
  const startHandler = () => {
    prompt.classList.add('hidden');
    tidalNotation.start();
  };

  prompt.addEventListener('click', startHandler);
  prompt.addEventListener('touchstart', startHandler, { passive: true });
});
