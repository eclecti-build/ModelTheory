(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('score');
  const stavesGroup = document.getElementById('staves');
  const glyphsGroup = document.getElementById('glyphs');
  const dynamicsGroup = document.getElementById('dynamics');
  const titleOverlay = document.getElementById('title-overlay');

  let W, H;
  let audioCtx = null;
  let hasInteracted = false;
  let generationTimer = null;
  let staveData = [];

  // Pentatonic scale frequencies (A minor pentatonic across octaves)
  const SCALE = [
    220.00, 261.63, 293.66, 349.23, 392.00,
    440.00, 523.25, 587.33, 698.46, 783.99,
    880.00, 1046.50
  ];

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  // --- Stave generation ---
  function generateStavePath(y, amplitude, frequency) {
    let d = `M 0 ${y}`;
    const steps = Math.ceil(W / 4);
    for (let i = 1; i <= steps; i++) {
      const x = (i / steps) * W;
      const wave = Math.sin((i / steps) * Math.PI * frequency) * amplitude;
      const drift = Math.sin((i / steps) * Math.PI * 0.3) * (amplitude * 0.5);
      d += ` L ${x.toFixed(1)} ${(y + wave + drift).toFixed(1)}`;
    }
    return d;
  }

  function createStaves() {
    stavesGroup.innerHTML = '';
    staveData = [];

    const numSystems = Math.floor(rand(3, 6));
    const systemSpacing = H / (numSystems + 1);

    for (let s = 0; s < numSystems; s++) {
      const baseY = systemSpacing * (s + 1);
      const linesInSystem = Math.floor(rand(3, 6));
      const lineGap = rand(8, 16);
      const amplitude = rand(3, 12);
      const frequency = rand(1, 4);
      const phase = rand(0, Math.PI * 2);

      const system = { baseY, lines: [], linesInSystem, lineGap };
      staveData.push(system);

      for (let l = 0; l < linesInSystem; l++) {
        const y = baseY + (l - linesInSystem / 2) * lineGap;
        const path = document.createElementNS(SVG_NS, 'path');
        const d = generateStavePath(y, amplitude, frequency + l * 0.15);
        path.setAttribute('d', d);
        path.classList.add('stave-line');
        path.style.animationDelay = `${-rand(0, 8)}s`;
        path.style.animationDuration = `${rand(6, 14)}s`;
        stavesGroup.appendChild(path);
        system.lines.push({ y, element: path });
      }
    }
  }

  // --- Glyph shapes ---
  function makeNoteHead(cx, cy, size) {
    const el = document.createElementNS(SVG_NS, 'ellipse');
    el.setAttribute('cx', cx);
    el.setAttribute('cy', cy);
    el.setAttribute('rx', size * 1.3);
    el.setAttribute('ry', size);
    el.setAttribute('transform', `rotate(${rand(-20, -5)} ${cx} ${cy})`);
    return el;
  }

  function makeStem(cx, cy, height) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', cx);
    line.setAttribute('y1', cy);
    line.setAttribute('x2', cx);
    line.setAttribute('y2', cy - height);
    line.setAttribute('stroke', 'var(--ink)');
    line.setAttribute('stroke-width', '1');
    line.setAttribute('opacity', '0.6');
    return line;
  }

  function makeFlag(cx, cy, height) {
    const path = document.createElementNS(SVG_NS, 'path');
    const tip = cy - height;
    path.setAttribute('d', `M ${cx} ${tip} Q ${cx + 12} ${tip + height * 0.3} ${cx + 6} ${tip + height * 0.5}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'var(--ink)');
    path.setAttribute('stroke-width', '1');
    path.setAttribute('opacity', '0.5');
    return path;
  }

  function makeRestGlyph(cx, cy, size) {
    const g = document.createElementNS(SVG_NS, 'g');
    // Squiggly rest mark
    const path = document.createElementNS(SVG_NS, 'path');
    const s = size;
    path.setAttribute('d',
      `M ${cx - s} ${cy - s * 2} ` +
      `Q ${cx + s} ${cy - s} ${cx - s * 0.5} ${cy} ` +
      `Q ${cx + s * 1.5} ${cy + s} ${cx - s * 0.3} ${cy + s * 2}`
    );
    path.classList.add('glyph-rest');
    g.appendChild(path);
    return g;
  }

  function makeDotCluster(cx, cy, count) {
    const g = document.createElementNS(SVG_NS, 'g');
    for (let i = 0; i < count; i++) {
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', cx + rand(-8, 8));
      dot.setAttribute('cy', cy + rand(-8, 8));
      dot.setAttribute('r', rand(1, 3));
      dot.classList.add('glyph-water');
      g.appendChild(dot);
    }
    return g;
  }

  function makeArc(cx, cy, width) {
    const path = document.createElementNS(SVG_NS, 'path');
    const h = rand(8, 20);
    path.setAttribute('d',
      `M ${cx - width / 2} ${cy} Q ${cx} ${cy - h} ${cx + width / 2} ${cy}`
    );
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'var(--accent)');
    path.setAttribute('stroke-width', rand(0.5, 1.5).toFixed(1));
    path.setAttribute('opacity', rand(0.3, 0.6).toFixed(2));
    return path;
  }

  function makeAccentMark(cx, cy) {
    const g = document.createElementNS(SVG_NS, 'g');
    const size = rand(3, 7);

    const types = ['diamond', 'chevron', 'cross'];
    const type = pick(types);

    if (type === 'diamond') {
      const poly = document.createElementNS(SVG_NS, 'polygon');
      poly.setAttribute('points',
        `${cx},${cy - size} ${cx + size * 0.7},${cy} ${cx},${cy + size} ${cx - size * 0.7},${cy}`
      );
      poly.classList.add('glyph-accent');
      g.appendChild(poly);
    } else if (type === 'chevron') {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', `M ${cx - size} ${cy + size * 0.5} L ${cx} ${cy - size * 0.5} L ${cx + size} ${cy + size * 0.5}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'var(--accent)');
      path.setAttribute('stroke-width', '1.5');
      path.setAttribute('opacity', '0.6');
      g.appendChild(path);
    } else {
      const l1 = document.createElementNS(SVG_NS, 'line');
      l1.setAttribute('x1', cx - size); l1.setAttribute('y1', cy);
      l1.setAttribute('x2', cx + size); l1.setAttribute('y2', cy);
      const l2 = document.createElementNS(SVG_NS, 'line');
      l2.setAttribute('x1', cx); l2.setAttribute('y1', cy - size);
      l2.setAttribute('x2', cx); l2.setAttribute('y2', cy + size);
      [l1, l2].forEach(l => {
        l.setAttribute('stroke', 'var(--accent-warm)');
        l.setAttribute('stroke-width', '1');
        l.setAttribute('opacity', '0.5');
        g.appendChild(l);
      });
    }
    return g;
  }

  // --- Compose a "phrase" of glyphs along a stave system ---
  function composePhrase(system) {
    const numNotes = Math.floor(rand(4, 14));
    const startX = rand(W * 0.05, W * 0.2);
    const endX = rand(W * 0.8, W * 0.95);
    const span = endX - startX;

    for (let i = 0; i < numNotes; i++) {
      const t = i / (numNotes - 1 || 1);
      const x = startX + t * span + rand(-10, 10);
      const lineIdx = Math.floor(rand(0, system.linesInSystem));
      const y = system.baseY + (lineIdx - system.linesInSystem / 2) * system.lineGap + rand(-4, 4);

      const g = document.createElementNS(SVG_NS, 'g');
      g.classList.add('glyph');
      if (Math.random() > 0.5) g.classList.add('glyph-down');

      const duration = rand(8, 18);
      const delay = rand(0, 4) + t * 2;
      g.style.animationDuration = `${duration}s`;
      g.style.animationDelay = `${delay}s`;

      const roll = Math.random();

      if (roll < 0.4) {
        // Full note with stem
        const noteSize = rand(3, 5);
        const head = makeNoteHead(x, y, noteSize);
        head.classList.add('glyph-note');
        g.appendChild(head);

        if (Math.random() > 0.3) {
          const stemH = rand(18, 35);
          g.appendChild(makeStem(x + noteSize * 1.2, y, stemH));
          if (Math.random() > 0.5) {
            g.appendChild(makeFlag(x + noteSize * 1.2, y, stemH));
          }
        }
      } else if (roll < 0.55) {
        // Rest
        g.appendChild(makeRestGlyph(x, y, rand(3, 6)));
      } else if (roll < 0.7) {
        // Dot cluster (like tremolo or texture)
        g.appendChild(makeDotCluster(x, y, Math.floor(rand(3, 9))));
      } else if (roll < 0.85) {
        // Accent mark
        g.appendChild(makeAccentMark(x, y));
      } else {
        // Open note head (hollow)
        const noteSize = rand(3, 5);
        const el = document.createElementNS(SVG_NS, 'ellipse');
        el.setAttribute('cx', x);
        el.setAttribute('cy', y);
        el.setAttribute('rx', noteSize * 1.3);
        el.setAttribute('ry', noteSize);
        el.setAttribute('transform', `rotate(${rand(-20, -5)} ${x} ${y})`);
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke', 'var(--ink)');
        el.setAttribute('stroke-width', '1.2');
        el.setAttribute('opacity', '0.6');
        g.appendChild(el);

        const stemH = rand(18, 35);
        g.appendChild(makeStem(x + noteSize * 1.2, y, stemH));
      }

      glyphsGroup.appendChild(g);

      // Slurs and ties between some adjacent notes
      if (i > 0 && Math.random() > 0.65) {
        const prevX = startX + ((i - 1) / (numNotes - 1 || 1)) * span;
        const arc = makeArc((prevX + x) / 2, y - rand(5, 15), Math.abs(x - prevX) * 0.8);
        arc.classList.add('glyph');
        arc.style.animationDuration = `${duration}s`;
        arc.style.animationDelay = `${delay - 0.5}s`;
        glyphsGroup.appendChild(arc);
      }
    }
  }

  // --- Dynamic markings ---
  const DYNAMICS = ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz', 'cresc.', 'dim.', 'rit.', 'accel.', 'rubato', 'legato', 'tenuto'];

  function placeDynamics() {
    const numMarks = Math.floor(rand(2, 6));
    for (let i = 0; i < numMarks; i++) {
      if (staveData.length === 0) break;
      const system = pick(staveData);
      const text = document.createElementNS(SVG_NS, 'text');
      text.textContent = pick(DYNAMICS);
      text.setAttribute('x', rand(W * 0.1, W * 0.9));
      text.setAttribute('y', system.baseY + system.linesInSystem * system.lineGap * 0.5 + rand(10, 25));
      text.classList.add('dynamic-mark');
      text.style.animationDelay = `${rand(1, 6)}s`;
      text.style.animationDuration = `${rand(12, 20)}s`;
      text.style.fontSize = `${rand(11, 18)}px`;
      dynamicsGroup.appendChild(text);
    }
  }

  // --- Measure lines ---
  function placeMeasureLines() {
    staveData.forEach(system => {
      const numBars = Math.floor(rand(2, 6));
      const spacing = W / (numBars + 1);
      for (let b = 1; b <= numBars; b++) {
        const x = spacing * b + rand(-20, 20);
        const topY = system.baseY - (system.linesInSystem / 2) * system.lineGap - 5;
        const botY = system.baseY + (system.linesInSystem / 2) * system.lineGap + 5;
        const line = document.createElementNS(SVG_NS, 'line');
        line.setAttribute('x1', x);
        line.setAttribute('y1', topY);
        line.setAttribute('x2', x + rand(-3, 3));
        line.setAttribute('y2', botY);
        line.classList.add('measure-line');
        stavesGroup.appendChild(line);
      }
    });
  }

  // --- Full score generation ---
  function generateScore() {
    glyphsGroup.innerHTML = '';
    dynamicsGroup.innerHTML = '';

    staveData.forEach(system => composePhrase(system));
    placeDynamics();
  }

  function fullGeneration() {
    createStaves();
    placeMeasureLines();
    generateScore();
  }

  // Periodically add new phrases to keep the score alive
  function scheduleRegeneration() {
    if (generationTimer) clearInterval(generationTimer);
    generationTimer = setInterval(() => {
      // Fade out old glyphs and add new ones
      const oldGlyphs = glyphsGroup.querySelectorAll('.glyph');
      oldGlyphs.forEach(g => {
        const opacity = parseFloat(getComputedStyle(g).opacity);
        if (opacity < 0.05) g.remove();
      });

      const oldDyn = dynamicsGroup.querySelectorAll('.dynamic-mark');
      oldDyn.forEach(d => {
        const opacity = parseFloat(getComputedStyle(d).opacity);
        if (opacity < 0.05) d.remove();
      });

      // Add a new phrase to a random system
      if (staveData.length > 0) {
        composePhrase(pick(staveData));
        if (Math.random() > 0.5) placeDynamics();
      }
    }, 6000);
  }

  // --- Audio ---
  function initAudio() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      // Web Audio not available, that's fine
    }
  }

  function playTone(freq, duration, volume) {
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = pick(['sine', 'triangle']);
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      freq * rand(0.98, 1.02),
      audioCtx.currentTime + duration
    );

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2000, audioCtx.currentTime);

    gain.gain.setValueAtTime(0, audioCtx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, audioCtx.currentTime + 0.08);
    gain.gain.setValueAtTime(volume, audioCtx.currentTime + duration * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(audioCtx.currentTime);
    osc.stop(audioCtx.currentTime + duration);
  }

  function playChord(x, y) {
    const yRatio = y / H;
    const xRatio = x / W;

    // Map y position to frequency range
    const baseIdx = Math.floor(yRatio * (SCALE.length - 3));
    const freq1 = SCALE[Math.min(baseIdx, SCALE.length - 1)];
    const freq2 = SCALE[Math.min(baseIdx + 2, SCALE.length - 1)];

    const vol = 0.06 + xRatio * 0.04;
    const dur = 1.5 + (1 - xRatio) * 2;

    playTone(freq1, dur, vol);
    setTimeout(() => playTone(freq2, dur * 0.8, vol * 0.7), 80);

    // Occasional third note
    if (Math.random() > 0.6) {
      const freq3 = SCALE[Math.min(baseIdx + 4, SCALE.length - 1)];
      setTimeout(() => playTone(freq3, dur * 0.6, vol * 0.5), 200);
    }
  }

  // --- Interaction ---
  function addRipple(x, y) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', x);
    circle.setAttribute('cy', y);
    circle.setAttribute('r', '3');
    circle.classList.add('interaction-ripple');
    svg.appendChild(circle);

    requestAnimationFrame(() => circle.classList.add('active'));
    setTimeout(() => circle.remove(), 2200);
  }

  function spawnLocalGlyphs(x, y) {
    const count = Math.floor(rand(2, 5));
    for (let i = 0; i < count; i++) {
      const gx = x + rand(-30, 30);
      const gy = y + rand(-15, 15);
      const g = document.createElementNS(SVG_NS, 'g');
      g.classList.add('glyph');
      if (Math.random() > 0.5) g.classList.add('glyph-down');
      g.style.animationDuration = `${rand(6, 12)}s`;
      g.style.animationDelay = `${rand(0, 0.5)}s`;

      const roll = Math.random();
      if (roll < 0.5) {
        const head = makeNoteHead(gx, gy, rand(3, 5));
        head.classList.add('glyph-note');
        g.appendChild(head);
        if (Math.random() > 0.4) {
          g.appendChild(makeStem(gx + 5, gy, rand(15, 30)));
        }
      } else if (roll < 0.7) {
        g.appendChild(makeAccentMark(gx, gy));
      } else {
        g.appendChild(makeDotCluster(gx, gy, Math.floor(rand(3, 7))));
      }

      glyphsGroup.appendChild(g);
    }
  }

  function handleInteraction(e) {
    const rect = svg.getBoundingClientRect();
    let clientX, clientY;

    if (e.touches) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = (clientX - rect.left) / rect.width * W;
    const y = (clientY - rect.top) / rect.height * H;

    if (!hasInteracted) {
      hasInteracted = true;
      initAudio();
      titleOverlay.classList.add('faded');
    }

    addRipple(x, y);
    spawnLocalGlyphs(x, y);
    playChord(x, y);
  }

  // --- Init ---
  resize();
  fullGeneration();
  scheduleRegeneration();

  window.addEventListener('resize', () => {
    resize();
    fullGeneration();
  });

  document.addEventListener('click', handleInteraction);
  document.addEventListener('touchstart', handleInteraction, { passive: true });

  // Regenerate staves occasionally for a "tidal" feel
  setInterval(() => {
    createStaves();
    placeMeasureLines();
  }, 30000);
})();
