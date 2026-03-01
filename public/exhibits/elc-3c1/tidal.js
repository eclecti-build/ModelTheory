(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('field');
  const wordDisplay = document.getElementById('word-display');
  const hint = document.getElementById('hint');

  // Palette: warm ink tones on parchment
  const COLORS = [
    '#3a3025', '#5c4a3a', '#7a6455', '#946b4e',
    '#a0522d', '#6b4226', '#4a3728', '#8b6f5e',
    '#c49a6c', '#b0845a'
  ];

  const ACCENT_COLORS = [
    '#c75c2a', '#a04020', '#d4906c', '#b86840',
    '#cc7744'
  ];

  // Words that cycle on interaction
  const WORDS = [
    'TIDE', 'DRIFT', 'SWELL', 'PULL', 'SHORE',
    'WAKE', 'CREST', 'FOAM', 'DEPTH', 'SURGE',
    'RIPPLE', 'FLOW', 'EDDY', 'WAVE', 'SALT',
    'REEF', 'GULF', 'MIST', 'GALE', 'CALM'
  ];

  let wordIndex = 0;
  let width = window.innerWidth;
  let height = window.innerHeight;
  let time = 0;
  let interactionCount = 0;

  // Wave field parameters
  const ROWS = 28;
  const POINTS_PER_ROW = 60;
  let waveLines = [];
  let letterPaths = [];
  let activeLetterSet = null;
  let letterProgress = 0;
  let letterFading = false;
  let letterHoldScheduled = false;

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  // Simple seeded randomish function
  function pseudoRandom(seed) {
    let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Letter path data: each letter as a set of normalized polylines (0-1 space)
  // These are hand-designed simplified letterforms
  const LETTER_FORMS = {
    T: [[[0.1, 0], [0.9, 0]], [[0.5, 0], [0.5, 1]]],
    I: [[[0.2, 0], [0.8, 0]], [[0.5, 0], [0.5, 1]], [[0.2, 1], [0.8, 1]]],
    D: [[[0.2, 0], [0.2, 1]], [[0.2, 0], [0.6, 0], [0.85, 0.2], [0.85, 0.5], [0.85, 0.8], [0.6, 1], [0.2, 1]]],
    E: [[[0.2, 0], [0.8, 0]], [[0.2, 0], [0.2, 1]], [[0.2, 0.5], [0.7, 0.5]], [[0.2, 1], [0.8, 1]]],
    R: [[[0.2, 0], [0.2, 1]], [[0.2, 0], [0.6, 0], [0.8, 0.12], [0.8, 0.25], [0.8, 0.38], [0.6, 0.5], [0.2, 0.5]], [[0.55, 0.5], [0.8, 1]]],
    F: [[[0.2, 0], [0.8, 0]], [[0.2, 0], [0.2, 1]], [[0.2, 0.5], [0.65, 0.5]]],
    S: [[[0.8, 0.1], [0.65, 0], [0.35, 0], [0.2, 0.12], [0.2, 0.25], [0.2, 0.4], [0.5, 0.5], [0.8, 0.6], [0.8, 0.75], [0.8, 0.88], [0.65, 1], [0.35, 1], [0.2, 0.9]]],
    W: [[[0.05, 0], [0.25, 1], [0.5, 0.4], [0.75, 1], [0.95, 0]]],
    L: [[[0.2, 0], [0.2, 1]], [[0.2, 1], [0.8, 1]]],
    P: [[[0.2, 0], [0.2, 1]], [[0.2, 0], [0.6, 0], [0.8, 0.12], [0.8, 0.25], [0.8, 0.38], [0.6, 0.5], [0.2, 0.5]]],
    U: [[[0.2, 0], [0.2, 0.75], [0.3, 0.92], [0.5, 1], [0.7, 0.92], [0.8, 0.75], [0.8, 0]]],
    H: [[[0.2, 0], [0.2, 1]], [[0.8, 0], [0.8, 1]], [[0.2, 0.5], [0.8, 0.5]]],
    O: [[[0.5, 0], [0.75, 0.08], [0.85, 0.25], [0.85, 0.5], [0.85, 0.75], [0.75, 0.92], [0.5, 1], [0.25, 0.92], [0.15, 0.75], [0.15, 0.5], [0.15, 0.25], [0.25, 0.08], [0.5, 0]]],
    A: [[[0.1, 1], [0.5, 0], [0.9, 1]], [[0.28, 0.6], [0.72, 0.6]]],
    C: [[[0.8, 0.15], [0.6, 0], [0.4, 0], [0.2, 0.15], [0.15, 0.35], [0.15, 0.65], [0.2, 0.85], [0.4, 1], [0.6, 1], [0.8, 0.85]]],
    K: [[[0.2, 0], [0.2, 1]], [[0.8, 0], [0.2, 0.5]], [[0.35, 0.35], [0.8, 1]]],
    G: [[[0.8, 0.15], [0.6, 0], [0.4, 0], [0.2, 0.15], [0.15, 0.35], [0.15, 0.65], [0.2, 0.85], [0.4, 1], [0.6, 1], [0.8, 0.85], [0.8, 0.5], [0.55, 0.5]]],
    M: [[[0.1, 1], [0.1, 0], [0.5, 0.6], [0.9, 0], [0.9, 1]]],
    N: [[[0.2, 1], [0.2, 0], [0.8, 1], [0.8, 0]]],
    V: [[[0.1, 0], [0.5, 1], [0.9, 0]]],
    Y: [[[0.1, 0], [0.5, 0.5]], [[0.9, 0], [0.5, 0.5]], [[0.5, 0.5], [0.5, 1]]],
    B: [[[0.2, 0], [0.2, 1]], [[0.2, 0], [0.6, 0], [0.78, 0.1], [0.78, 0.2], [0.6, 0.35], [0.2, 0.45]], [[0.2, 0.45], [0.65, 0.5], [0.82, 0.65], [0.82, 0.8], [0.65, 0.95], [0.2, 1]]],
    J: [[[0.3, 0], [0.7, 0]], [[0.5, 0], [0.5, 0.8], [0.4, 0.95], [0.25, 1], [0.15, 0.9]]],
    Q: [[[0.5, 0], [0.75, 0.08], [0.85, 0.25], [0.85, 0.5], [0.85, 0.75], [0.75, 0.92], [0.5, 1], [0.25, 0.92], [0.15, 0.75], [0.15, 0.5], [0.15, 0.25], [0.25, 0.08], [0.5, 0]], [[0.6, 0.75], [0.9, 1.05]]],
    X: [[[0.15, 0], [0.85, 1]], [[0.85, 0], [0.15, 1]]],
    Z: [[[0.15, 0], [0.85, 0], [0.15, 1], [0.85, 1]]]
  };

  function createWaveField() {
    waveLines = [];
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    // Background defs for subtle gradients
    const defs = document.createElementNS(SVG_NS, 'defs');

    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', 'roughen');
    const turbulence = document.createElementNS(SVG_NS, 'feTurbulence');
    turbulence.setAttribute('type', 'fractalNoise');
    turbulence.setAttribute('baseFrequency', '0.04');
    turbulence.setAttribute('numOctaves', '4');
    turbulence.setAttribute('result', 'noise');
    const displace = document.createElementNS(SVG_NS, 'feDisplacementMap');
    displace.setAttribute('in', 'SourceGraphic');
    displace.setAttribute('in2', 'noise');
    displace.setAttribute('scale', '2');
    displace.setAttribute('xChannelSelector', 'R');
    displace.setAttribute('yChannelSelector', 'G');
    filter.appendChild(turbulence);
    filter.appendChild(displace);
    defs.appendChild(filter);
    svg.appendChild(defs);

    const spacing = height / (ROWS + 1);

    for (let r = 0; r < ROWS; r++) {
      const y = spacing * (r + 1);
      const path = document.createElementNS(SVG_NS, 'path');
      const colorIdx = Math.floor(pseudoRandom(r * 7.3) * COLORS.length);
      const baseAlpha = 0.15 + pseudoRandom(r * 3.1) * 0.35;

      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', COLORS[colorIdx]);
      path.setAttribute('stroke-opacity', baseAlpha.toFixed(2));
      path.setAttribute('stroke-width', (0.5 + pseudoRandom(r * 11.7) * 1.5).toFixed(1));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('filter', 'url(#roughen)');

      svg.appendChild(path);

      waveLines.push({
        el: path,
        baseY: y,
        row: r,
        phase: pseudoRandom(r * 19.3) * Math.PI * 2,
        amplitude: 3 + pseudoRandom(r * 5.7) * 12,
        frequency: 0.008 + pseudoRandom(r * 2.9) * 0.012,
        speed: 0.3 + pseudoRandom(r * 8.1) * 0.7,
        colorIdx: colorIdx,
        baseAlpha: baseAlpha
      });
    }
  }

  function createLetterGroup(word) {
    letterPaths = [];
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('id', 'letter-group');

    const letters = word.split('');
    const totalLetters = letters.length;
    const letterW = Math.min(width * 0.12, 90);
    const letterH = letterW * 1.4;
    const gap = letterW * 0.2;
    const totalW = totalLetters * letterW + (totalLetters - 1) * gap;
    const startX = (width - totalW) / 2;
    const startY = (height - letterH) / 2 - height * 0.05;

    letters.forEach((ch, i) => {
      const form = LETTER_FORMS[ch];
      if (!form) return;

      const lx = startX + i * (letterW + gap);
      const ly = startY;

      form.forEach((polyline, pi) => {
        const path = document.createElementNS(SVG_NS, 'path');
        const accentIdx = Math.floor(pseudoRandom(i * 13 + pi * 7) * ACCENT_COLORS.length);

        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', ACCENT_COLORS[accentIdx]);
        path.setAttribute('stroke-width', (1.8 + pseudoRandom(i * 3 + pi) * 1.2).toFixed(1));
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('stroke-opacity', '0');

        group.appendChild(path);

        const points = polyline.map(([px, py]) => [
          lx + px * letterW,
          ly + py * letterH
        ]);

        letterPaths.push({
          el: path,
          points: points,
          letterIndex: i,
          segIndex: pi,
          phase: pseudoRandom(i * 5 + pi * 11) * Math.PI * 2
        });
      });
    });

    return group;
  }

  function buildWaveD(line, t) {
    const pts = [];
    const { baseY, phase, amplitude, frequency, speed, row } = line;

    for (let i = 0; i <= POINTS_PER_ROW; i++) {
      const x = (i / POINTS_PER_ROW) * width;
      const normalX = x / width;

      // Multiple wave harmonics
      const w1 = Math.sin(x * frequency + t * speed + phase) * amplitude;
      const w2 = Math.sin(x * frequency * 2.3 + t * speed * 0.7 + phase * 1.5) * amplitude * 0.3;
      const w3 = Math.cos(x * frequency * 0.5 + t * speed * 1.3 + phase * 0.8) * amplitude * 0.15;

      // Gentle center bulge responding to letters
      let letterInfluence = 0;
      if (activeLetterSet && letterProgress > 0) {
        const centerDist = Math.abs(normalX - 0.5);
        const vertDist = Math.abs(baseY - height * 0.45) / height;
        const proximity = Math.max(0, 1 - centerDist * 2.5) * Math.max(0, 1 - vertDist * 3);
        letterInfluence = proximity * letterProgress * 8 * Math.sin(t * 0.5 + row * 0.3);
      }

      const y = baseY + w1 + w2 + w3 + letterInfluence;
      pts.push([x, y]);
    }

    // Build smooth cubic bezier path
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const next = pts[i + 1];
      const cpx1 = prev[0] + (curr[0] - prev[0]) * 0.5;
      const cpx2 = curr[0] - (next[0] - prev[0]) * 0.15;
      d += ` C ${cpx1.toFixed(1)} ${prev[1].toFixed(1)} ${cpx2.toFixed(1)} ${curr[1].toFixed(1)} ${curr[0].toFixed(1)} ${curr[1].toFixed(1)}`;
    }
    return d;
  }

  function buildLetterPathD(lp, t, progress) {
    const { points, phase, letterIndex } = lp;

    // Stagger entrance per letter
    const delay = letterIndex * 0.12;
    const localProgress = Math.max(0, Math.min(1, (progress - delay) / (1 - delay * 0.5)));
    const eased = localProgress < 0.5
      ? 4 * localProgress * localProgress * localProgress
      : 1 - Math.pow(-2 * localProgress + 2, 3) / 2;

    if (eased <= 0.001) return { d: '', opacity: 0 };

    const visiblePoints = Math.max(2, Math.ceil(points.length * eased));
    const subset = points.slice(0, visiblePoints);

    // Apply wave distortion to letter points
    const distorted = subset.map(([px, py], idx) => {
      const waveX = Math.sin(t * 0.8 + py * 0.02 + phase) * 2 * (1 - eased * 0.5);
      const waveY = Math.cos(t * 0.6 + px * 0.015 + phase) * 3 * (1 - eased * 0.5);
      return [px + waveX, py + waveY];
    });

    if (distorted.length < 2) return { d: '', opacity: 0 };

    let d = `M ${distorted[0][0].toFixed(1)} ${distorted[0][1].toFixed(1)}`;
    if (distorted.length === 2) {
      d += ` L ${distorted[1][0].toFixed(1)} ${distorted[1][1].toFixed(1)}`;
    } else {
      for (let i = 1; i < distorted.length; i++) {
        const prev = distorted[i - 1];
        const curr = distorted[i];
        const cpx = prev[0] + (curr[0] - prev[0]) * 0.5;
        d += ` Q ${cpx.toFixed(1)} ${prev[1].toFixed(1)} ${curr[0].toFixed(1)} ${curr[1].toFixed(1)}`;
      }
    }

    const fadeOpacity = letterFading ? Math.max(0, 1 - letterProgress) : eased;
    return { d, opacity: Math.min(1, fadeOpacity * 0.85) };
  }

  function triggerWord() {
    // Remove old letter group
    const oldGroup = document.getElementById('letter-group');
    if (oldGroup) oldGroup.remove();

    const word = WORDS[wordIndex % WORDS.length];
    wordIndex++;

    wordDisplay.textContent = word;
    wordDisplay.style.opacity = '0.7';

    activeLetterSet = createLetterGroup(word);
    svg.appendChild(activeLetterSet);
    letterProgress = 0;
    letterFading = false;
    letterHoldScheduled = false;

    interactionCount++;
    if (interactionCount === 1) {
      hint.style.opacity = '0';
    }
  }

  function animate() {
    time += 0.016;

    // Update wave field
    waveLines.forEach(line => {
      const d = buildWaveD(line, time);
      line.el.setAttribute('d', d);
    });

    // Update letter paths
    if (activeLetterSet && !letterFading) {
      letterProgress = Math.min(1, letterProgress + 0.012);

      letterPaths.forEach(lp => {
        const { d, opacity } = buildLetterPathD(lp, time, letterProgress);
        lp.el.setAttribute('d', d);
        lp.el.setAttribute('stroke-opacity', opacity.toFixed(3));
      });

      if (letterProgress >= 1 && !letterHoldScheduled) {
        letterHoldScheduled = true;
        setTimeout(() => {
          letterFading = true;
          letterProgress = 0;
        }, 2800);
      }
    }

    if (letterFading) {
      letterProgress = Math.min(1, letterProgress + 0.008);

      letterPaths.forEach(lp => {
        const fadeOut = Math.max(0, 1 - letterProgress);
        const delay = lp.letterIndex * 0.08;
        const localFade = Math.max(0, fadeOut - delay * 0.3);

        lp.el.setAttribute('stroke-opacity', (localFade * 0.85).toFixed(3));

        // Add dissolve distortion
        if (lp.el.getAttribute('d')) {
          const { d } = buildLetterPathD(lp, time, 1);
          lp.el.setAttribute('d', d);
        }
      });

      if (letterProgress >= 1) {
        letterFading = false;
        letterHoldScheduled = false;
        activeLetterSet = null;
        letterPaths = [];
        const group = document.getElementById('letter-group');
        if (group) group.remove();
        wordDisplay.style.opacity = '0';
      }
    }

    requestAnimationFrame(animate);
  }

  // Slowly oscillate wave colors
  function colorCycle() {
    waveLines.forEach(line => {
      const shift = Math.sin(time * 0.1 + line.row * 0.4);
      const alpha = line.baseAlpha + shift * 0.08;
      line.el.setAttribute('stroke-opacity', Math.max(0.05, Math.min(0.6, alpha)).toFixed(2));
    });
    setTimeout(colorCycle, 100);
  }

  function init() {
    resize();
    createWaveField();

    window.addEventListener('resize', () => {
      resize();
      createWaveField();
    });

    document.addEventListener('click', triggerWord);
    document.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      triggerWord();
    });

    // Start with first word after a brief pause
    setTimeout(triggerWord, 1200);

    animate();
    setTimeout(colorCycle, 2000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
