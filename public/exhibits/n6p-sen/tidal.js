(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('world');

  const palette = {
    bg: '#f0ebe3',
    bands: [
      // warm earthy tones
      ['#c4a882', '#d4b896', '#a89070', '#b89878'],
      // dusty rose and terracotta
      ['#c4908a', '#d4a098', '#b07870', '#c08880'],
      // sage and olive
      ['#8aaa8a', '#9aba98', '#708870', '#809880'],
      // slate blue muted
      ['#8a9ab0', '#98aac0', '#708098', '#8090a8'],
      // muted gold
      ['#c4b060', '#d4c070', '#a89848', '#b8a858'],
      // dusty lavender
      ['#a898b8', '#b8a8c8', '#9088a0', '#a098b0'],
    ],
  };

  // Shape grammar symbols
  const SYMBOLS = ['circle', 'rect', 'ellipse', 'polygon', 'line'];

  // L-system-like rewrite rules
  const RULES = {
    circle: ['circle', 'rect'],
    rect: ['ellipse', 'circle', 'line'],
    ellipse: ['polygon', 'rect'],
    polygon: ['circle', 'ellipse'],
    line: ['line', 'circle'],
  };

  let W, H;
  let bands = [];
  let time = 0;
  let bandIdCounter = 0;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
  }

  function rand(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function hslShift(hex, hShift, sShift, lShift) {
    let r = parseInt(hex.slice(1, 3), 16) / 255;
    let g = parseInt(hex.slice(3, 5), 16) / 255;
    let b = parseInt(hex.slice(5, 7), 16) / 255;
    let max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) {
      h = s = 0;
    } else {
      let d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    h = ((h + hShift) % 1 + 1) % 1;
    s = clamp(s + sShift, 0, 1);
    l = clamp(l + lShift, 0, 1);
    function hue2rgb(p, q, t) {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    let q2 = l < 0.5 ? l * (1 + s) : l + s - l * s;
    let p2 = 2 * l - q2;
    let rr = Math.round(hue2rgb(p2, q2, h + 1 / 3) * 255);
    let gg = Math.round(hue2rgb(p2, q2, h) * 255);
    let bb = Math.round(hue2rgb(p2, q2, h - 1 / 3) * 255);
    return '#' + ((1 << 24) + (rr << 16) + (gg << 8) + bb).toString(16).slice(1);
  }

  // Generate a "sentence" of shape symbols via rewriting
  function generateSentence(length) {
    let sentence = [pick(SYMBOLS)];
    while (sentence.length < length) {
      let newSentence = [];
      for (let sym of sentence) {
        if (newSentence.length >= length) break;
        let rewrite = RULES[sym];
        for (let r of rewrite) {
          newSentence.push(r);
          if (newSentence.length >= length) break;
        }
      }
      sentence = newSentence;
    }
    return sentence.slice(0, length);
  }

  // Create an SVG shape element from a grammar symbol
  function createGlyph(symbol, cx, cy, size, color, opacity) {
    let el;
    switch (symbol) {
      case 'circle': {
        el = document.createElementNS(NS, 'circle');
        el.setAttribute('cx', cx);
        el.setAttribute('cy', cy);
        el.setAttribute('r', size * 0.4);
        break;
      }
      case 'rect': {
        el = document.createElementNS(NS, 'rect');
        let w = size * 0.7;
        let h = size * 0.5;
        el.setAttribute('x', cx - w / 2);
        el.setAttribute('y', cy - h / 2);
        el.setAttribute('width', w);
        el.setAttribute('height', h);
        el.setAttribute('rx', size * 0.05);
        break;
      }
      case 'ellipse': {
        el = document.createElementNS(NS, 'ellipse');
        el.setAttribute('cx', cx);
        el.setAttribute('cy', cy);
        el.setAttribute('rx', size * 0.45);
        el.setAttribute('ry', size * 0.25);
        break;
      }
      case 'polygon': {
        let pts = [];
        let sides = Math.floor(rand(3, 7));
        for (let i = 0; i < sides; i++) {
          let a = (i / sides) * Math.PI * 2 - Math.PI / 2;
          let r = size * 0.38;
          pts.push(`${cx + Math.cos(a) * r},${cy + Math.sin(a) * r}`);
        }
        el = document.createElementNS(NS, 'polygon');
        el.setAttribute('points', pts.join(' '));
        break;
      }
      case 'line': {
        el = document.createElementNS(NS, 'line');
        let halfLen = size * 0.4;
        let angle = rand(0, Math.PI);
        el.setAttribute('x1', cx - Math.cos(angle) * halfLen);
        el.setAttribute('y1', cy - Math.sin(angle) * halfLen);
        el.setAttribute('x2', cx + Math.cos(angle) * halfLen);
        el.setAttribute('y2', cy + Math.sin(angle) * halfLen);
        el.setAttribute('stroke', color);
        el.setAttribute('stroke-width', size * 0.08);
        el.setAttribute('stroke-linecap', 'round');
        el.setAttribute('fill', 'none');
        el.setAttribute('opacity', opacity);
        return el;
      }
    }
    el.setAttribute('fill', color);
    el.setAttribute('opacity', opacity);
    return el;
  }

  // A band is a horizontal strip of glyphs that drifts and breathes
  function createBand(yCenter, bandHeight) {
    let paletteSet = pick(palette.bands);
    let sentence = generateSentence(Math.floor(rand(8, 24)));
    let spacing = W / (sentence.length + 1);
    let glyphs = [];
    let group = document.createElementNS(NS, 'g');
    let id = bandIdCounter++;

    for (let i = 0; i < sentence.length; i++) {
      let sym = sentence[i];
      let cx = spacing * (i + 1);
      let cy = yCenter + rand(-bandHeight * 0.2, bandHeight * 0.2);
      let size = rand(bandHeight * 0.3, bandHeight * 0.8);
      let color = pick(paletteSet);
      color = hslShift(color, rand(-0.03, 0.03), rand(-0.05, 0.05), rand(-0.05, 0.05));
      let opacity = rand(0.3, 0.85);
      let el = createGlyph(sym, cx, cy, size, color, opacity);

      let rotation = rand(-15, 15);
      el.setAttribute('transform', `rotate(${rotation} ${cx} ${cy})`);

      let glyph = {
        el: el,
        baseCx: cx,
        baseCy: cy,
        size: size,
        phase: rand(0, Math.PI * 2),
        freqX: rand(0.2, 0.8),
        freqY: rand(0.3, 1.0),
        ampX: rand(2, spacing * 0.15),
        ampY: rand(2, bandHeight * 0.1),
        rotPhase: rand(0, Math.PI * 2),
        rotSpeed: rand(0.1, 0.5),
        rotAmp: rand(3, 12),
        baseRotation: rotation,
        scalePhase: rand(0, Math.PI * 2),
        scaleSpeed: rand(0.15, 0.4),
        scaleAmp: rand(0.05, 0.15),
      };

      group.appendChild(el);
      glyphs.push(glyph);
    }

    svg.appendChild(group);

    return {
      id: id,
      group: group,
      glyphs: glyphs,
      yCenter: yCenter,
      bandHeight: bandHeight,
      driftX: rand(-0.3, 0.3),
      driftY: 0,
      age: 0,
      lifetime: rand(600, 1200),
      fadingIn: true,
      fadingOut: false,
      opacity: 0,
    };
  }

  function updateBand(band, dt) {
    band.age += dt;

    // Fade lifecycle
    let fadeInDuration = 120;
    let fadeOutDuration = 180;

    if (band.fadingIn) {
      band.opacity = clamp(band.age / fadeInDuration, 0, 1);
      if (band.age >= fadeInDuration) {
        band.fadingIn = false;
        band.opacity = 1;
      }
    }

    if (!band.fadingOut && band.age > band.lifetime - fadeOutDuration) {
      band.fadingOut = true;
    }

    if (band.fadingOut) {
      let fadeAge = band.age - (band.lifetime - fadeOutDuration);
      band.opacity = clamp(1 - fadeAge / fadeOutDuration, 0, 1);
    }

    band.group.setAttribute('opacity', band.opacity);

    // Animate each glyph
    for (let g of band.glyphs) {
      let t = time * 0.01;
      let dx = Math.sin(t * g.freqX + g.phase) * g.ampX + band.driftX * band.age * 0.1;
      let dy = Math.cos(t * g.freqY + g.phase) * g.ampY;
      let rot = g.baseRotation + Math.sin(t * g.rotSpeed + g.rotPhase) * g.rotAmp;
      let scale = 1 + Math.sin(t * g.scaleSpeed + g.scalePhase) * g.scaleAmp;

      let cx = g.baseCx + dx;
      let cy = g.baseCy + dy;

      let transform = `translate(${dx}, ${dy}) rotate(${rot} ${g.baseCx} ${g.baseCy}) scale(${scale})`;

      // For scale, we need to pivot around the glyph center
      // SVG transforms apply from right to left, so:
      // 1. translate to origin, 2. scale, 3. translate back, 4. rotate, 5. drift
      let pivotTransform =
        `translate(${dx} ${dy}) ` +
        `translate(${g.baseCx} ${g.baseCy}) ` +
        `rotate(${rot}) ` +
        `scale(${scale}) ` +
        `translate(${-g.baseCx} ${-g.baseCy})`;

      g.el.setAttribute('transform', pivotTransform);
    }

    return band.age < band.lifetime;
  }

  // Tidal rhythm: new bands emerge in waves
  let nextBandTime = 0;
  let wavePhase = 0;

  function spawnBands() {
    let bandCount = Math.floor(rand(1, 4));
    let minBandH = H * 0.06;
    let maxBandH = H * 0.18;

    for (let i = 0; i < bandCount; i++) {
      let yCenter = rand(H * 0.08, H * 0.92);
      let bandHeight = rand(minBandH, maxBandH);
      bands.push(createBand(yCenter, bandHeight));
    }
  }

  // Decorative connecting lines between bands (like tidal threads)
  let threads = [];
  let threadGroup = document.createElementNS(NS, 'g');
  threadGroup.setAttribute('opacity', '0.15');
  svg.appendChild(threadGroup);

  function spawnThread() {
    if (bands.length < 2) return;
    let b1 = pick(bands);
    let b2 = pick(bands);
    if (b1 === b2) return;

    let path = document.createElementNS(NS, 'path');
    let x1 = rand(W * 0.1, W * 0.9);
    let x2 = rand(W * 0.1, W * 0.9);
    let y1 = b1.yCenter;
    let y2 = b2.yCenter;
    let cp1x = rand(x1, x2);
    let cp1y = rand(y1, y2);

    let d = `M ${x1} ${y1} Q ${cp1x} ${cp1y} ${x2} ${y2}`;
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    let paletteSet = pick(palette.bands);
    path.setAttribute('stroke', pick(paletteSet));
    path.setAttribute('stroke-width', rand(0.5, 2.5));
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-dasharray', `${rand(4, 20)} ${rand(6, 30)}`);

    threadGroup.appendChild(path);

    threads.push({
      el: path,
      age: 0,
      lifetime: rand(300, 800),
      x1: x1, y1: y1, x2: x2, y2: y2,
      cp1x: cp1x, cp1y: cp1y,
      phaseX: rand(0, Math.PI * 2),
      phaseY: rand(0, Math.PI * 2),
    });
  }

  function updateThreads(dt) {
    for (let i = threads.length - 1; i >= 0; i--) {
      let th = threads[i];
      th.age += dt;

      let t = time * 0.008;
      let waveCp1x = th.cp1x + Math.sin(t + th.phaseX) * 20;
      let waveCp1y = th.cp1y + Math.cos(t + th.phaseY) * 15;

      let d = `M ${th.x1} ${th.y1} Q ${waveCp1x} ${waveCp1y} ${th.x2} ${th.y2}`;
      th.el.setAttribute('d', d);

      let lifeRatio = th.age / th.lifetime;
      let op = lifeRatio < 0.15 ? lifeRatio / 0.15 : lifeRatio > 0.7 ? (1 - lifeRatio) / 0.3 : 1;
      th.el.setAttribute('opacity', clamp(op, 0, 1));

      if (th.age >= th.lifetime) {
        threadGroup.removeChild(th.el);
        threads.splice(i, 1);
      }
    }
  }

  // Subtle grain overlay via SVG filter
  function createGrainFilter() {
    let defs = document.createElementNS(NS, 'defs');
    let filter = document.createElementNS(NS, 'filter');
    filter.setAttribute('id', 'grain');
    filter.setAttribute('x', '0%');
    filter.setAttribute('y', '0%');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');

    let turbulence = document.createElementNS(NS, 'feTurbulence');
    turbulence.setAttribute('type', 'fractalNoise');
    turbulence.setAttribute('baseFrequency', '0.65');
    turbulence.setAttribute('numOctaves', '3');
    turbulence.setAttribute('stitchTiles', 'stitch');
    turbulence.setAttribute('result', 'noise');

    let colorMatrix = document.createElementNS(NS, 'feColorMatrix');
    colorMatrix.setAttribute('type', 'saturate');
    colorMatrix.setAttribute('values', '0');
    colorMatrix.setAttribute('in', 'noise');
    colorMatrix.setAttribute('result', 'grayNoise');

    let blend = document.createElementNS(NS, 'feBlend');
    blend.setAttribute('mode', 'multiply');
    blend.setAttribute('in', 'SourceGraphic');
    blend.setAttribute('in2', 'grayNoise');

    filter.appendChild(turbulence);
    filter.appendChild(colorMatrix);
    filter.appendChild(blend);
    defs.appendChild(filter);
    svg.insertBefore(defs, svg.firstChild);
  }

  // Background rect
  function createBackground() {
    let rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', 0);
    rect.setAttribute('y', 0);
    rect.setAttribute('width', W);
    rect.setAttribute('height', H);
    rect.setAttribute('fill', palette.bg);
    rect.id = 'bg-rect';
    // Insert after defs
    let defs = svg.querySelector('defs');
    if (defs && defs.nextSibling) {
      svg.insertBefore(rect, defs.nextSibling);
    } else {
      svg.insertBefore(rect, svg.firstChild);
    }
  }

  // Main loop
  let lastFrame = 0;
  let nextThreadTime = 0;

  function loop(timestamp) {
    if (!lastFrame) lastFrame = timestamp;
    let dt = Math.min((timestamp - lastFrame) / 16.67, 3); // normalize to ~60fps ticks
    lastFrame = timestamp;
    time += dt;

    // Tidal spawning rhythm
    if (time >= nextBandTime) {
      spawnBands();
      wavePhase += 0.3;
      // Varying intervals create a tidal rhythm
      let interval = rand(80, 250) + Math.sin(wavePhase) * 60;
      nextBandTime = time + interval;
    }

    // Spawn threads occasionally
    if (time >= nextThreadTime) {
      spawnThread();
      nextThreadTime = time + rand(40, 120);
    }

    // Update bands, remove dead ones
    for (let i = bands.length - 1; i >= 0; i--) {
      let alive = updateBand(bands[i], dt);
      if (!alive) {
        svg.removeChild(bands[i].group);
        bands.splice(i, 1);
      }
    }

    // Keep thread group on top
    svg.appendChild(threadGroup);

    updateThreads(dt);

    requestAnimationFrame(loop);
  }

  function init() {
    resize();
    createGrainFilter();
    createBackground();

    // Seed initial bands
    let initialBands = Math.floor(rand(4, 8));
    for (let i = 0; i < initialBands; i++) {
      let yCenter = (H / (initialBands + 1)) * (i + 1) + rand(-H * 0.05, H * 0.05);
      let bandHeight = rand(H * 0.06, H * 0.16);
      let band = createBand(yCenter, bandHeight);
      band.age = rand(0, 200); // stagger initial ages
      bands.push(band);
    }

    nextBandTime = time + rand(100, 200);

    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', () => {
    resize();
    // Recreate background on resize
    let oldBg = document.getElementById('bg-rect');
    if (oldBg) oldBg.remove();
    createBackground();
  });

  init();
})();
