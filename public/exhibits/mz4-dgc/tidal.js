(function() {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const surface = document.getElementById('surface');
  const wavePaths = document.getElementById('wavePaths');
  const poolsGroup = document.getElementById('pools');
  const ripplesGroup = document.getElementById('ripples');
  const foamGroup = document.getElementById('foam');
  const memoryLayer = document.getElementById('memoryLayer');
  const hint = document.getElementById('hint');
  const turb = document.getElementById('turb');

  let width = window.innerWidth;
  let height = window.innerHeight;
  let time = 0;
  let interactionCount = 0;
  let memories = [];
  let foamParticles = [];
  let activeRipples = [];

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    surface.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  resize();
  window.addEventListener('resize', resize);

  // --- Utility ---

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, v);
    }
    return el;
  }

  function hslColor(h, s, l, a) {
    return `hsla(${h}, ${s}%, ${l}%, ${a})`;
  }

  // --- Wave Paths ---

  function createWavePath(yBase, amplitude, frequency, phase, color, strokeWidth, delay) {
    const points = [];
    const segments = 60;
    for (let i = 0; i <= segments; i++) {
      const x = (i / segments) * (width + 100) - 50;
      const y = yBase + Math.sin((i / segments) * Math.PI * frequency + phase) * amplitude;
      points.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
    }

    const path = svgEl('path', {
      d: points.join(' '),
      class: 'wave-path',
      stroke: color,
      'stroke-width': strokeWidth,
      'animation-delay': delay + 's',
    });

    path._yBase = yBase;
    path._amplitude = amplitude;
    path._frequency = frequency;
    path._phase = phase;
    path._segments = segments;

    return path;
  }

  function updateWavePath(path, t) {
    const points = [];
    const seg = path._segments;
    const freq = path._frequency;
    const amp = path._amplitude;
    const yBase = path._yBase;
    const phase = path._phase;

    for (let i = 0; i <= seg; i++) {
      const ratio = i / seg;
      const x = ratio * (width + 100) - 50;
      const wave1 = Math.sin(ratio * Math.PI * freq + phase + t * 0.3) * amp;
      const wave2 = Math.sin(ratio * Math.PI * (freq * 0.7) + phase * 1.3 + t * 0.17) * (amp * 0.4);
      const y = yBase + wave1 + wave2;
      points.push(i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`);
    }

    path.setAttribute('d', points.join(' '));
  }

  const waves = [];
  const waveColors = [
    { h: 190, s: 35, l: 65 },
    { h: 170, s: 30, l: 70 },
    { h: 35, s: 30, l: 72 },
    { h: 260, s: 20, l: 72 },
    { h: 200, s: 25, l: 68 },
  ];

  for (let i = 0; i < 18; i++) {
    const yBase = rand(height * 0.05, height * 0.95);
    const amplitude = rand(8, 30);
    const frequency = rand(1.5, 4);
    const phase = rand(0, Math.PI * 2);
    const c = waveColors[i % waveColors.length];
    const color = hslColor(c.h, c.s, c.l, rand(0.08, 0.25));
    const strokeWidth = rand(0.5, 2.5);
    const delay = i * 0.15;
    const path = createWavePath(yBase, amplitude, frequency, phase, color, strokeWidth, delay);
    wavePaths.appendChild(path);
    waves.push(path);
  }

  // --- Tidal Pools ---

  const poolGrads = ['poolGrad1', 'poolGrad2', 'poolGrad3'];

  for (let i = 0; i < 7; i++) {
    const cx = rand(width * 0.1, width * 0.9);
    const cy = rand(height * 0.1, height * 0.9);
    const rx = rand(60, 180);
    const ry = rand(50, 150);
    const grad = poolGrads[i % poolGrads.length];
    const delay = rand(0, 2);

    const ellipse = svgEl('ellipse', {
      cx, cy, rx, ry,
      fill: `url(#${grad})`,
      class: 'pool',
      style: `animation-delay: ${delay}s; animation: poolFade 4s ease ${delay}s forwards, breathe ${rand(6, 12)}s ease-in-out ${delay}s infinite, gentleDrift ${rand(15, 30)}s ease-in-out ${delay}s infinite;`,
    });

    poolsGroup.appendChild(ellipse);
  }

  // --- Foam Particles ---

  function spawnFoam(count) {
    for (let i = 0; i < count; i++) {
      const x = rand(0, width);
      const y = rand(0, height);
      const r = rand(1, 3.5);
      const opacity = rand(0.1, 0.35);
      const dur = rand(20, 50);
      const dot = svgEl('circle', {
        cx: x, cy: y, r: r,
        fill: hslColor(rand(30, 50), 15, 85, opacity),
        class: 'foam-dot',
      });
      foamGroup.appendChild(dot);
      foamParticles.push({
        el: dot, x, y, r,
        vx: rand(-0.15, 0.15),
        vy: rand(-0.1, 0.1),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.005, 0.02),
      });
    }
  }

  spawnFoam(40);

  function updateFoam(t) {
    for (const p of foamParticles) {
      p.x += p.vx + Math.sin(t * p.speed + p.phase) * 0.3;
      p.y += p.vy + Math.cos(t * p.speed * 0.7 + p.phase) * 0.2;

      if (p.x < -20) p.x = width + 20;
      if (p.x > width + 20) p.x = -20;
      if (p.y < -20) p.y = height + 20;
      if (p.y > height + 20) p.y = -20;

      p.el.setAttribute('cx', p.x);
      p.el.setAttribute('cy', p.y);
    }
  }

  // --- Ripple Interaction ---

  function createRipple(x, y) {
    const ringCount = rand(3, 6) | 0;
    const ripple = { rings: [], born: time, x, y };

    for (let i = 0; i < ringCount; i++) {
      const c = waveColors[(interactionCount + i) % waveColors.length];
      const ring = svgEl('circle', {
        cx: x, cy: y,
        r: 2,
        class: 'ripple-ring',
        stroke: hslColor(c.h, c.s + 10, c.l - 5, 0.5),
        'stroke-width': rand(0.8, 2),
      });
      ripplesGroup.appendChild(ring);
      ripple.rings.push({
        el: ring,
        delay: i * 0.12,
        maxR: rand(60, 180),
        speed: rand(40, 80),
      });
    }

    activeRipples.push(ripple);
  }

  function updateRipples(t, dt) {
    const toRemove = [];

    for (let i = 0; i < activeRipples.length; i++) {
      const ripple = activeRipples[i];
      const age = t - ripple.born;
      let allDone = true;

      for (const ring of ripple.rings) {
        const ringAge = age - ring.delay;
        if (ringAge < 0) { allDone = false; continue; }

        const r = ringAge * ring.speed;
        const lifeRatio = r / ring.maxR;

        if (lifeRatio > 1) {
          ring.el.setAttribute('opacity', '0');
          continue;
        }

        allDone = false;
        const opacity = 0.5 * (1 - lifeRatio * lifeRatio);
        const sw = parseFloat(ring.el.getAttribute('stroke-width')) * (1 - lifeRatio * 0.5);

        ring.el.setAttribute('r', r);
        ring.el.setAttribute('opacity', Math.max(0, opacity));
        ring.el.setAttribute('stroke-width', Math.max(0.2, sw));
      }

      if (allDone) toRemove.push(i);
    }

    for (let i = toRemove.length - 1; i >= 0; i--) {
      const ripple = activeRipples[toRemove[i]];
      for (const ring of ripple.rings) {
        ring.el.remove();
      }
      activeRipples.splice(toRemove[i], 1);
    }
  }

  // --- Memory Marks ---

  function addMemory(x, y) {
    const type = Math.random();
    let el;

    if (type < 0.33) {
      const r = rand(3, 8);
      el = svgEl('circle', {
        cx: x, cy: y, r: r,
        fill: hslColor(rand(170, 210), 30, 70, 0.3),
        class: 'memory-mark',
      });
    } else if (type < 0.66) {
      const size = rand(4, 10);
      const points = [];
      const sides = (rand(3, 7) | 0);
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2 - Math.PI / 2;
        points.push(`${x + Math.cos(angle) * size},${y + Math.sin(angle) * size}`);
      }
      el = svgEl('polygon', {
        points: points.join(' '),
        fill: hslColor(rand(20, 50), 25, 75, 0.25),
        class: 'memory-mark',
      });
    } else {
      const len = rand(10, 25);
      const angle = rand(0, Math.PI * 2);
      const x2 = x + Math.cos(angle) * len;
      const y2 = y + Math.sin(angle) * len;
      el = svgEl('line', {
        x1: x, y1: y, x2: x2, y2: y2,
        stroke: hslColor(rand(240, 280), 20, 70, 0.3),
        'stroke-width': rand(0.5, 1.5),
        class: 'memory-mark',
      });
    }

    memoryLayer.appendChild(el);
    memories.push({ el, born: time });

    if (memories.length > 80) {
      const old = memories.shift();
      old.el.style.transition = 'opacity 3s ease';
      old.el.style.opacity = '0';
      setTimeout(() => old.el.remove(), 3000);
    }
  }

  // --- Turbulence Animation ---

  function updateTurbulence(t) {
    const bx = 0.012 + Math.sin(t * 0.1) * 0.003;
    const by = 0.016 + Math.cos(t * 0.08) * 0.004;
    turb.setAttribute('baseFrequency', `${bx.toFixed(4)} ${by.toFixed(4)}`);
  }

  // --- Main Loop ---

  let lastTime = 0;

  function animate(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    time += dt;

    updateTurbulence(time);

    for (const wave of waves) {
      updateWavePath(wave, time);
    }

    updateFoam(time);
    updateRipples(time, dt);

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);

  // --- Interaction ---

  function interact(x, y) {
    if (interactionCount === 0) {
      hint.classList.add('hidden');
    }
    interactionCount++;
    createRipple(x, y);
    addMemory(x, y);

    if (interactionCount % 3 === 0) {
      spawnFoam(2);
    }
  }

  surface.addEventListener('pointerdown', function(e) {
    const rect = surface.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    interact(x, y);
  });

  surface.addEventListener('pointermove', function(e) {
    if (e.buttons === 0) return;
    if (Math.random() > 0.3) return;
    const rect = surface.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    interact(x, y);
  });

  // Ambient ripples
  function ambientRipple() {
    const x = rand(width * 0.1, width * 0.9);
    const y = rand(height * 0.1, height * 0.9);
    createRipple(x, y);
    setTimeout(ambientRipple, rand(3000, 8000));
  }

  setTimeout(ambientRipple, 2000);

})();
