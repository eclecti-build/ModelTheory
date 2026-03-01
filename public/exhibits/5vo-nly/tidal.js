(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const stage = document.getElementById('stage');

  const palette = {
    warm:    ['#c45d3e', '#d4886b', '#e8b59a', '#a33b20'],
    cool:    ['#3e7c8c', '#5ba3b5', '#8dcad6', '#2b5e6b'],
    earth:   ['#8b7355', '#a69279', '#c4b396', '#6b5740'],
    accent:  ['#d4a843', '#b5c44d', '#c45d8c', '#5d6bc4'],
    neutral: ['#9b9183', '#b8ae9e', '#d5cfc5', '#7a7060'],
  };

  const allColors = Object.values(palette).flat();

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function rand(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }

  function randInt(lo, hi) {
    return Math.floor(rand(lo, hi));
  }

  let W, H;

  function measure() {
    W = window.innerWidth;
    H = window.innerHeight;
    stage.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  measure();
  window.addEventListener('resize', measure);

  // --- Phoneme shapes (atomic visual units) ---

  function createCircle(cx, cy, r, fill, opacity) {
    const el = document.createElementNS(SVG_NS, 'circle');
    el.setAttribute('cx', cx);
    el.setAttribute('cy', cy);
    el.setAttribute('r', r);
    el.setAttribute('fill', fill);
    el.setAttribute('opacity', opacity);
    return el;
  }

  function createEllipse(cx, cy, rx, ry, fill, opacity, rotation) {
    const el = document.createElementNS(SVG_NS, 'ellipse');
    el.setAttribute('cx', cx);
    el.setAttribute('cy', cy);
    el.setAttribute('rx', rx);
    el.setAttribute('ry', ry);
    el.setAttribute('fill', fill);
    el.setAttribute('opacity', opacity);
    el.setAttribute('transform', `rotate(${rotation} ${cx} ${cy})`);
    return el;
  }

  function createLine(x1, y1, x2, y2, stroke, width, opacity) {
    const el = document.createElementNS(SVG_NS, 'line');
    el.setAttribute('x1', x1);
    el.setAttribute('y1', y1);
    el.setAttribute('x2', x2);
    el.setAttribute('y2', y2);
    el.setAttribute('stroke', stroke);
    el.setAttribute('stroke-width', width);
    el.setAttribute('stroke-linecap', 'round');
    el.setAttribute('opacity', opacity);
    return el;
  }

  function createArc(cx, cy, r, startAngle, sweep, stroke, width, opacity) {
    const el = document.createElementNS(SVG_NS, 'path');
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(startAngle + sweep);
    const y2 = cy + r * Math.sin(startAngle + sweep);
    const largeArc = Math.abs(sweep) > Math.PI ? 1 : 0;
    const sweepFlag = sweep > 0 ? 1 : 0;
    el.setAttribute('d', `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${x2} ${y2}`);
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke', stroke);
    el.setAttribute('stroke-width', width);
    el.setAttribute('stroke-linecap', 'round');
    el.setAttribute('opacity', opacity);
    return el;
  }

  function createPolygon(cx, cy, r, sides, fill, opacity, rotation) {
    const el = document.createElementNS(SVG_NS, 'polygon');
    const points = [];
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides + rotation;
      points.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
    }
    el.setAttribute('points', points.join(' '));
    el.setAttribute('fill', fill);
    el.setAttribute('opacity', opacity);
    return el;
  }

  // --- Grammar: sentence = phrase+, phrase = glyph cluster with shared motion ---

  // A Glyph is one SVG element with animation parameters
  class Glyph {
    constructor(el, cx, cy, phase, speed, amplitude, drift) {
      this.el = el;
      this.cx = cx;
      this.cy = cy;
      this.phase = phase;
      this.speed = speed;
      this.amplitude = amplitude;
      this.drift = drift;
      this.born = performance.now();
      this.lifespan = rand(12000, 30000);
      this.fadeIn = 2000;
      this.fadeOut = 3000;
      this.alive = true;
      el.classList.add('glyph');
    }

    age(now) {
      return now - this.born;
    }

    progress(now) {
      return this.age(now) / this.lifespan;
    }

    opacityEnvelope(now) {
      const age = this.age(now);
      if (age < this.fadeIn) return age / this.fadeIn;
      const remaining = this.lifespan - age;
      if (remaining < this.fadeOut) return Math.max(0, remaining / this.fadeOut);
      return 1;
    }
  }

  // A Phrase is a cluster of glyphs that move together
  class Phrase {
    constructor() {
      this.glyphs = [];
      this.cx = rand(W * 0.1, W * 0.9);
      this.cy = rand(H * 0.1, H * 0.9);
      this.driftAngle = rand(0, Math.PI * 2);
      this.driftSpeed = rand(0.2, 1.2);
      this.rotationSpeed = rand(-0.0003, 0.0003);
      this.born = performance.now();
    }

    add(glyph) {
      this.glyphs.push(glyph);
    }

    alive() {
      return this.glyphs.some(g => g.alive);
    }
  }

  const phrases = [];
  const orphanGlyphs = [];

  // --- Phoneme generators: functions that produce a glyph near (cx, cy) ---

  function phonemeCircle(cx, cy) {
    const r = rand(3, 40);
    const color = pick(allColors);
    const opacity = rand(0.15, 0.7);
    const el = createCircle(cx, cy, r, color, opacity);
    return new Glyph(el, cx, cy, rand(0, Math.PI * 2), rand(0.0005, 0.003), rand(5, 30), rand(0.1, 0.8));
  }

  function phonemeEllipse(cx, cy) {
    const rx = rand(8, 50);
    const ry = rand(3, 20);
    const color = pick(allColors);
    const opacity = rand(0.1, 0.5);
    const rotation = rand(0, 360);
    const el = createEllipse(cx, cy, rx, ry, color, opacity, rotation);
    return new Glyph(el, cx, cy, rand(0, Math.PI * 2), rand(0.0003, 0.002), rand(8, 25), rand(0.1, 0.6));
  }

  function phonemeLine(cx, cy) {
    const angle = rand(0, Math.PI * 2);
    const len = rand(15, 80);
    const x1 = cx + Math.cos(angle) * len * 0.5;
    const y1 = cy + Math.sin(angle) * len * 0.5;
    const x2 = cx - Math.cos(angle) * len * 0.5;
    const y2 = cy - Math.sin(angle) * len * 0.5;
    const color = pick(allColors);
    const width = rand(1, 4);
    const opacity = rand(0.2, 0.6);
    const el = createLine(x1, y1, x2, y2, color, width, opacity);
    return new Glyph(el, cx, cy, rand(0, Math.PI * 2), rand(0.0005, 0.003), rand(5, 20), rand(0.2, 1.0));
  }

  function phonemeArc(cx, cy) {
    const r = rand(15, 60);
    const startAngle = rand(0, Math.PI * 2);
    const sweep = rand(Math.PI * 0.3, Math.PI * 1.5);
    const color = pick(allColors);
    const width = rand(1.5, 4);
    const opacity = rand(0.2, 0.55);
    const el = createArc(cx, cy, r, startAngle, sweep, color, width, opacity);
    return new Glyph(el, cx, cy, rand(0, Math.PI * 2), rand(0.0004, 0.002), rand(8, 25), rand(0.15, 0.7));
  }

  function phonemePolygon(cx, cy) {
    const sides = randInt(3, 7);
    const r = rand(6, 35);
    const color = pick(allColors);
    const opacity = rand(0.1, 0.45);
    const rotation = rand(0, Math.PI * 2);
    const el = createPolygon(cx, cy, r, sides, color, opacity, rotation);
    return new Glyph(el, cx, cy, rand(0, Math.PI * 2), rand(0.0003, 0.002), rand(6, 22), rand(0.1, 0.5));
  }

  function phonemeDot(cx, cy) {
    const r = rand(1.5, 6);
    const color = pick(allColors);
    const opacity = rand(0.3, 0.8);
    const el = createCircle(cx, cy, r, color, opacity);
    return new Glyph(el, cx, cy, rand(0, Math.PI * 2), rand(0.001, 0.005), rand(2, 12), rand(0.3, 1.5));
  }

  const phonemes = [
    phonemeCircle, phonemeEllipse, phonemeLine,
    phonemeArc, phonemePolygon, phonemeDot, phonemeDot
  ];

  // --- Sentence construction ---

  function buildPhrase() {
    const phrase = new Phrase();
    const count = randInt(3, 12);
    const spread = rand(30, 120);
    const paletteKey = pick(Object.keys(palette));
    const phraseColors = palette[paletteKey];

    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const dist = rand(0, spread);
      const gx = phrase.cx + Math.cos(angle) * dist;
      const gy = phrase.cy + Math.sin(angle) * dist;
      const gen = pick(phonemes);
      const glyph = gen(gx, gy);

      // Override color to stay in phrase palette sometimes
      if (Math.random() < 0.6) {
        const c = pick(phraseColors);
        const el = glyph.el;
        if (el.hasAttribute('fill') && el.getAttribute('fill') !== 'none') {
          el.setAttribute('fill', c);
        }
        if (el.hasAttribute('stroke')) {
          el.setAttribute('stroke', c);
        }
      }

      phrase.add(glyph);
      stage.appendChild(glyph.el);
    }

    phrases.push(phrase);
  }

  function spawnScattered() {
    const count = randInt(1, 4);
    for (let i = 0; i < count; i++) {
      const cx = rand(0, W);
      const cy = rand(0, H);
      const gen = pick(phonemes);
      const glyph = gen(cx, cy);
      orphanGlyphs.push(glyph);
      stage.appendChild(glyph.el);
    }
  }

  // --- Tide: a slow global wave that shifts phrase positions ---

  let tidePhase = 0;
  const tideSpeed = 0.00015;
  const tideAmplitudeX = 0.02;
  const tideAmplitudeY = 0.015;

  // --- Animation ---

  function updateGlyph(glyph, now, tideDx, tideDy) {
    const t = now * glyph.speed + glyph.phase;
    const env = glyph.opacityEnvelope(now);

    if (env <= 0) {
      glyph.alive = false;
      if (glyph.el.parentNode) glyph.el.parentNode.removeChild(glyph.el);
      return;
    }

    const dx = Math.sin(t) * glyph.amplitude + tideDx * glyph.drift;
    const dy = Math.cos(t * 0.7 + 1.3) * glyph.amplitude * 0.6 + tideDy * glyph.drift;

    glyph.el.setAttribute('transform', `translate(${dx.toFixed(2)}, ${dy.toFixed(2)})`);
    glyph.el.style.opacity = env;
  }

  let lastSpawn = 0;
  const spawnInterval = 2500;
  let lastScatter = 0;
  const scatterInterval = 4000;

  function frame(now) {
    tidePhase += tideSpeed;
    const tideDx = Math.sin(tidePhase) * W * tideAmplitudeX;
    const tideDy = Math.cos(tidePhase * 0.73) * H * tideAmplitudeY;

    // Spawn new phrases periodically
    if (now - lastSpawn > spawnInterval && phrases.length < 18) {
      buildPhrase();
      lastSpawn = now;
    }

    // Spawn scattered orphan glyphs
    if (now - lastScatter > scatterInterval) {
      spawnScattered();
      lastScatter = now;
    }

    // Update all phrase glyphs
    for (let i = phrases.length - 1; i >= 0; i--) {
      const phrase = phrases[i];
      const phraseAge = now - phrase.born;
      const phraseDx = Math.cos(phrase.driftAngle) * phrase.driftSpeed * phraseAge * 0.01;
      const phraseDy = Math.sin(phrase.driftAngle) * phrase.driftSpeed * phraseAge * 0.01;
      const rotation = phrase.rotationSpeed * phraseAge;

      for (const glyph of phrase.glyphs) {
        if (!glyph.alive) continue;
        const t = now * glyph.speed + glyph.phase;
        const env = glyph.opacityEnvelope(now);

        if (env <= 0) {
          glyph.alive = false;
          if (glyph.el.parentNode) glyph.el.parentNode.removeChild(glyph.el);
          continue;
        }

        const localDx = Math.sin(t) * glyph.amplitude;
        const localDy = Math.cos(t * 0.7 + 1.3) * glyph.amplitude * 0.6;

        // Compose: local oscillation + phrase drift + tide
        const totalDx = localDx + phraseDx + tideDx * glyph.drift;
        const totalDy = localDy + phraseDy + tideDy * glyph.drift;

        const cosR = Math.cos(rotation);
        const sinR = Math.sin(rotation);
        const rx = totalDx * cosR - totalDy * sinR;
        const ry = totalDx * sinR + totalDy * cosR;

        glyph.el.setAttribute('transform', `translate(${rx.toFixed(2)}, ${ry.toFixed(2)})`);
        glyph.el.style.opacity = env;
      }

      if (!phrase.alive()) {
        phrases.splice(i, 1);
      }
    }

    // Update orphan glyphs
    for (let i = orphanGlyphs.length - 1; i >= 0; i--) {
      const glyph = orphanGlyphs[i];
      if (!glyph.alive) {
        orphanGlyphs.splice(i, 1);
        continue;
      }
      updateGlyph(glyph, now, tideDx, tideDy);
    }

    requestAnimationFrame(frame);
  }

  // --- Initial population ---

  for (let i = 0; i < 8; i++) {
    buildPhrase();
  }
  for (let i = 0; i < 15; i++) {
    spawnScattered();
  }

  lastSpawn = performance.now();
  lastScatter = performance.now();

  requestAnimationFrame(frame);

  // --- Interaction: click/tap spawns a new phrase at that point ---

  stage.addEventListener('click', function (e) {
    const rect = stage.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;

    const phrase = new Phrase();
    phrase.cx = cx;
    phrase.cy = cy;
    const count = randInt(5, 15);
    const spread = rand(20, 80);

    for (let i = 0; i < count; i++) {
      const angle = rand(0, Math.PI * 2);
      const dist = rand(0, spread);
      const gx = cx + Math.cos(angle) * dist;
      const gy = cy + Math.sin(angle) * dist;
      const gen = pick(phonemes);
      const glyph = gen(gx, gy);
      glyph.lifespan = rand(5000, 15000);
      phrase.add(glyph);
      stage.appendChild(glyph.el);
    }

    phrases.push(phrase);
  });

})();
