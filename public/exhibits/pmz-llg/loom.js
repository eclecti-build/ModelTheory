(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('loom');

  // --- Palette ---
  // Warm earth tones and muted jewel tones, like natural-dyed thread
  const warpPalette = [
    '#c4a882', '#b8956a', '#a67c52', '#d4c4a8', '#c9b896',
    '#8b7355', '#a0926b', '#bfae8e', '#d1c0a5', '#c2ab8a'
  ];
  const weftPalette = [
    '#8e4a49', '#a65d57', '#c2847b', '#6b7c6e', '#7a9178',
    '#556b5e', '#946b8a', '#7b6b8e', '#b0856f', '#9e7c5f',
    '#5c7a8a', '#7a8ea0', '#a8754a', '#cc9966', '#d4a574'
  ];

  let W, H;
  let warpLines = [];
  let weftSegments = [];
  let animFrame;
  let time = 0;

  // --- Utility ---
  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Simple seeded noise-like function for gentle undulation
  function wave(x, freq, phase, amp) {
    return Math.sin(x * freq + phase) * amp;
  }

  // --- Setup ---
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
  }

  function createDefs() {
    const defs = document.createElementNS(NS, 'defs');

    // A subtle texture filter for thread-like appearance
    const filter = document.createElementNS(NS, 'filter');
    filter.setAttribute('id', 'thread-texture');
    filter.setAttribute('x', '-5%');
    filter.setAttribute('y', '-5%');
    filter.setAttribute('width', '110%');
    filter.setAttribute('height', '110%');

    const turb = document.createElementNS(NS, 'feTurbulence');
    turb.setAttribute('type', 'fractalNoise');
    turb.setAttribute('baseFrequency', '0.9');
    turb.setAttribute('numOctaves', '4');
    turb.setAttribute('result', 'noise');

    const disp = document.createElementNS(NS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic');
    disp.setAttribute('in2', 'noise');
    disp.setAttribute('scale', '1.5');
    disp.setAttribute('xChannelSelector', 'R');
    disp.setAttribute('yChannelSelector', 'G');

    filter.appendChild(turb);
    filter.appendChild(disp);
    defs.appendChild(filter);

    svg.appendChild(defs);
  }

  // --- Warp (vertical threads, the static foundation) ---
  function generateWarp() {
    const group = document.createElementNS(NS, 'g');
    group.setAttribute('id', 'warp-group');

    const spacing = rand(8, 16);
    const count = Math.ceil(W / spacing) + 2;

    for (let i = 0; i < count; i++) {
      const x = i * spacing;
      const color = pick(warpPalette);
      const strokeW = rand(1.2, 3.0);
      const phase = rand(0, Math.PI * 2);
      const freq = rand(0.003, 0.008);
      const amp = rand(1, 4);

      const line = document.createElementNS(NS, 'path');
      const warpData = {
        x, phase, freq, amp, strokeW, color, el: line
      };

      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', strokeW);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('opacity', rand(0.5, 0.85));
      if (Math.random() < 0.3) {
        line.setAttribute('filter', 'url(#thread-texture)');
      }

      group.appendChild(line);
      warpLines.push(warpData);
    }

    svg.appendChild(group);
  }

  function updateWarpPaths() {
    for (const w of warpLines) {
      let d = `M ${w.x + wave(0, w.freq, w.phase + time * 0.3, w.amp)} 0`;
      const steps = Math.ceil(H / 20);
      for (let s = 1; s <= steps; s++) {
        const y = (s / steps) * H;
        const xOff = wave(y, w.freq, w.phase + time * 0.3, w.amp);
        d += ` L ${w.x + xOff} ${y}`;
      }
      w.el.setAttribute('d', d);
    }
  }

  // --- Weft (horizontal threads that weave through) ---
  function createWeftSegment(startY) {
    const y = startY !== undefined ? startY : -rand(10, 40);
    const color = pick(weftPalette);
    const strokeW = rand(1.5, 4.5);
    const speed = rand(0.15, 0.6);
    const phase = rand(0, Math.PI * 2);
    const freq = rand(0.004, 0.012);
    const amp = rand(2, 8);
    const opacity = rand(0.45, 0.9);

    // Some weft threads are "over-under" — they have dashed patterns
    const dashArray = Math.random() < 0.4
      ? `${rand(8, 25)} ${rand(4, 12)}`
      : 'none';

    const path = document.createElementNS(NS, 'path');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', strokeW);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('opacity', opacity);
    if (dashArray !== 'none') {
      path.setAttribute('stroke-dasharray', dashArray);
    }
    if (Math.random() < 0.2) {
      path.setAttribute('filter', 'url(#thread-texture)');
    }

    const seg = { y, color, strokeW, speed, phase, freq, amp, el: path, born: time };

    const weftGroup = svg.querySelector('#weft-group');
    weftGroup.appendChild(path);
    weftSegments.push(seg);
  }

  function updateWeft() {
    const toRemove = [];

    for (const seg of weftSegments) {
      seg.y += seg.speed;

      let d = `M 0 ${seg.y + wave(0, seg.freq, seg.phase + time * 0.2, seg.amp)}`;
      const steps = Math.ceil(W / 20);
      for (let s = 1; s <= steps; s++) {
        const x = (s / steps) * W;
        const yOff = wave(x, seg.freq, seg.phase + time * 0.2, seg.amp);
        d += ` L ${x} ${seg.y + yOff}`;
      }
      seg.el.setAttribute('d', d);

      // Fade out near bottom
      if (seg.y > H * 0.8) {
        const fadeRatio = 1 - (seg.y - H * 0.8) / (H * 0.3);
        seg.el.setAttribute('opacity', Math.max(0, fadeRatio * 0.8));
      }

      if (seg.y > H + 50) {
        toRemove.push(seg);
      }
    }

    for (const seg of toRemove) {
      seg.el.remove();
      const idx = weftSegments.indexOf(seg);
      if (idx > -1) weftSegments.splice(idx, 1);
    }
  }

  // --- Shuttle: a visual accent that moves across occasionally ---
  let shuttles = [];

  function createShuttle() {
    const y = rand(H * 0.1, H * 0.9);
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? -30 : W + 30;
    const dir = fromLeft ? 1 : -1;
    const speed = rand(2, 5);

    const group = document.createElementNS(NS, 'g');

    // Shuttle body (small elongated shape)
    const body = document.createElementNS(NS, 'ellipse');
    body.setAttribute('rx', '12');
    body.setAttribute('ry', '3');
    body.setAttribute('fill', pick(weftPalette));
    body.setAttribute('opacity', '0.6');
    group.appendChild(body);

    // Trail
    const trail = document.createElementNS(NS, 'line');
    trail.setAttribute('x1', dir > 0 ? '-40' : '40');
    trail.setAttribute('y1', '0');
    trail.setAttribute('x2', '0');
    trail.setAttribute('y2', '0');
    trail.setAttribute('stroke', pick(weftPalette));
    trail.setAttribute('stroke-width', '1');
    trail.setAttribute('opacity', '0.3');
    group.appendChild(trail);

    group.setAttribute('transform', `translate(${x}, ${y})`);
    svg.appendChild(group);

    shuttles.push({ x, y, dir, speed, el: group });
  }

  function updateShuttles() {
    const toRemove = [];
    for (const s of shuttles) {
      s.x += s.dir * s.speed;
      s.el.setAttribute('transform', `translate(${s.x}, ${s.y})`);

      if ((s.dir > 0 && s.x > W + 60) || (s.dir < 0 && s.x < -60)) {
        toRemove.push(s);
      }
    }
    for (const s of toRemove) {
      s.el.remove();
      const idx = shuttles.indexOf(s);
      if (idx > -1) shuttles.splice(idx, 1);
    }
  }

  // --- Knots: small decorative clusters that appear at intersections ---
  let knots = [];

  function createKnot() {
    const x = rand(W * 0.05, W * 0.95);
    const y = rand(H * 0.05, H * 0.95);
    const color = pick(weftPalette);
    const size = rand(2, 5);

    const circle = document.createElementNS(NS, 'circle');
    circle.setAttribute('cx', x);
    circle.setAttribute('cy', y);
    circle.setAttribute('r', size);
    circle.setAttribute('fill', color);
    circle.setAttribute('opacity', '0');

    svg.appendChild(circle);
    knots.push({ el: circle, born: time, life: rand(120, 300), x, y, size });
  }

  function updateKnots() {
    const toRemove = [];
    for (const k of knots) {
      const age = time - k.born;
      const lifeRatio = age / k.life;

      if (lifeRatio >= 1) {
        toRemove.push(k);
        continue;
      }

      // Fade in, hold, fade out
      let opacity;
      if (lifeRatio < 0.15) {
        opacity = lifeRatio / 0.15;
      } else if (lifeRatio > 0.75) {
        opacity = (1 - lifeRatio) / 0.25;
      } else {
        opacity = 1;
      }
      k.el.setAttribute('opacity', Math.max(0, opacity * 0.5));

      // Gentle pulse
      const pulse = 1 + Math.sin(age * 0.05) * 0.2;
      k.el.setAttribute('r', k.size * pulse);
    }
    for (const k of toRemove) {
      k.el.remove();
      const idx = knots.indexOf(k);
      if (idx > -1) knots.splice(idx, 1);
    }
  }

  // --- Selvedge: decorative edge borders ---
  function createSelvedge() {
    const group = document.createElementNS(NS, 'g');
    group.setAttribute('id', 'selvedge');
    group.setAttribute('opacity', '0.25');

    // Left edge
    for (let i = 0; i < 3; i++) {
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', 3 + i * 4);
      line.setAttribute('y1', '0');
      line.setAttribute('x2', 3 + i * 4);
      line.setAttribute('y2', H);
      line.setAttribute('stroke', pick(warpPalette));
      line.setAttribute('stroke-width', rand(1, 2.5));
      group.appendChild(line);
    }

    // Right edge
    for (let i = 0; i < 3; i++) {
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', W - 3 - i * 4);
      line.setAttribute('y1', '0');
      line.setAttribute('x2', W - 3 - i * 4);
      line.setAttribute('y2', H);
      line.setAttribute('stroke', pick(warpPalette));
      line.setAttribute('stroke-width', rand(1, 2.5));
      group.appendChild(line);
    }

    svg.appendChild(group);
  }

  // --- Main loop ---
  let lastWeftSpawn = 0;
  let lastShuttleSpawn = 0;
  let lastKnotSpawn = 0;

  function tick() {
    time += 1;

    updateWarpPaths();
    updateWeft();
    updateShuttles();
    updateKnots();

    // Spawn new weft threads at intervals
    const weftInterval = Math.max(8, 30 - weftSegments.length);
    if (time - lastWeftSpawn > weftInterval && weftSegments.length < 80) {
      createWeftSegment();
      lastWeftSpawn = time;
    }

    // Occasional shuttle
    if (time - lastShuttleSpawn > rand(200, 500)) {
      createShuttle();
      lastShuttleSpawn = time;
    }

    // Occasional knot
    if (time - lastKnotSpawn > rand(30, 80) && knots.length < 20) {
      createKnot();
      lastKnotSpawn = time;
    }

    animFrame = requestAnimationFrame(tick);
  }

  function init() {
    resize();

    // Clear previous state
    while (svg.firstChild) svg.firstChild.remove();
    warpLines = [];
    weftSegments = [];
    shuttles = [];
    knots = [];
    time = 0;
    lastWeftSpawn = 0;
    lastShuttleSpawn = 0;
    lastKnotSpawn = 0;

    createDefs();
    createSelvedge();
    generateWarp();

    // Weft group sits on top of warp
    const weftGroup = document.createElementNS(NS, 'g');
    weftGroup.setAttribute('id', 'weft-group');
    svg.appendChild(weftGroup);

    // Seed some initial weft threads so it doesn't start empty
    for (let i = 0; i < 25; i++) {
      createWeftSegment(rand(0, H));
    }

    if (animFrame) cancelAnimationFrame(animFrame);
    tick();
  }

  window.addEventListener('resize', () => {
    if (animFrame) cancelAnimationFrame(animFrame);
    init();
  });

  init();
})();
