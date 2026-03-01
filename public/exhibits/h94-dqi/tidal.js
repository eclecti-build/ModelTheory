(function () {
  'use strict';

  const svg = document.getElementById('field');
  const NS = 'http://www.w3.org/2000/svg';

  const PALETTES = [
    // warm coastal
    ['#c4a882', '#8fb3b8', '#d4a574', '#a8c5b2', '#c9937a', '#7ba3a8'],
    // tide pool
    ['#6b9dab', '#b8946a', '#8aab7f', '#c7886d', '#5f8f9e', '#a3b589'],
    // mineral
    ['#9b8bb4', '#7ca098', '#c49a6c', '#6d8baf', '#b09477', '#89a67d'],
    // kelp
    ['#5d8a6e', '#b49f73', '#7a9cb5', '#a0866d', '#6ca88f', '#8b7da3'],
  ];

  let palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
  let forms = [];
  let maxForms = 40;
  let spawnInterval;

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pickColor() {
    return palette[Math.floor(Math.random() * palette.length)];
  }

  function viewW() {
    return window.innerWidth;
  }

  function viewH() {
    return window.innerHeight;
  }

  function resize() {
    svg.setAttribute('viewBox', `0 0 ${viewW()} ${viewH()}`);
  }

  // Build an organic closed path using cubic bezier curves
  function organicPath(cx, cy, baseRadius, lobes) {
    const points = [];
    const step = (Math.PI * 2) / lobes;

    for (let i = 0; i < lobes; i++) {
      const angle = step * i + rand(-0.3, 0.3);
      const r = baseRadius * rand(0.6, 1.4);
      points.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      });
    }

    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length; i++) {
      const p0 = points[i];
      const p1 = points[(i + 1) % points.length];
      const midX = (p0.x + p1.x) / 2;
      const midY = (p0.y + p1.y) / 2;

      const cpDist = baseRadius * rand(0.3, 0.8);
      const cpAngle = Math.atan2(p1.y - p0.y, p1.x - p0.x) + rand(-0.8, 0.8);

      const cp1x = p0.x + Math.cos(cpAngle) * cpDist;
      const cp1y = p0.y + Math.sin(cpAngle) * cpDist;
      const cp2x = midX + Math.cos(cpAngle + Math.PI) * cpDist * 0.5;
      const cp2y = midY + Math.sin(cpAngle + Math.PI) * cpDist * 0.5;

      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p1.x} ${p1.y}`;
    }
    d += ' Z';
    return d;
  }

  // Build a more elongated, flowing path
  function flowPath(cx, cy, length, width) {
    const angle = rand(0, Math.PI * 2);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const halfL = length / 2;
    const halfW = width / 2;

    const p1 = { x: cx - cos * halfL, y: cy - sin * halfL };
    const p2 = { x: cx + cos * halfL, y: cy + sin * halfL };

    const perpX = -sin;
    const perpY = cos;

    const bulge1 = rand(0.4, 1.0) * halfW;
    const bulge2 = rand(0.4, 1.0) * halfW;
    const shift1 = rand(-0.3, 0.3) * halfL;
    const shift2 = rand(-0.3, 0.3) * halfL;

    const cp1x = cx + cos * shift1 + perpX * bulge1;
    const cp1y = cy + sin * shift1 + perpY * bulge1;
    const cp2x = cx + cos * shift2 - perpX * bulge2;
    const cp2y = cy + sin * shift2 - perpY * bulge2;

    return `M ${p1.x} ${p1.y} Q ${cp1x} ${cp1y} ${p2.x} ${p2.y} Q ${cp2x} ${cp2y} ${p1.x} ${p1.y} Z`;
  }

  // Create nested rings (like ripples)
  function createRipple(cx, cy, maxR, rings) {
    const g = document.createElementNS(NS, 'g');
    const color = pickColor();

    for (let i = 0; i < rings; i++) {
      const r = maxR * ((i + 1) / rings);
      const circle = document.createElementNS(NS, 'ellipse');
      circle.setAttribute('cx', cx);
      circle.setAttribute('cy', cy);
      circle.setAttribute('rx', r * rand(0.85, 1.15));
      circle.setAttribute('ry', r * rand(0.85, 1.15));
      circle.setAttribute('fill', 'none');
      circle.setAttribute('stroke', color);
      circle.setAttribute('stroke-width', rand(0.8, 2.5));
      circle.setAttribute('stroke-opacity', rand(0.15, 0.4));
      g.appendChild(circle);
    }
    return g;
  }

  function setDriftVars(el) {
    const spread = rand(10, 40);
    el.style.setProperty('--dx1', `${rand(-spread, spread)}px`);
    el.style.setProperty('--dy1', `${rand(-spread, spread)}px`);
    el.style.setProperty('--dx2', `${rand(-spread, spread)}px`);
    el.style.setProperty('--dy2', `${rand(-spread, spread)}px`);
    el.style.setProperty('--dx3', `${rand(-spread, spread)}px`);
    el.style.setProperty('--dy3', `${rand(-spread, spread)}px`);
    el.style.setProperty('--dx4', `${rand(-spread, spread)}px`);
    el.style.setProperty('--dy4', `${rand(-spread, spread)}px`);
    el.style.setProperty('--rot1', `${rand(-4, 4)}deg`);
    el.style.setProperty('--rot2', `${rand(-4, 4)}deg`);
    el.style.setProperty('--rot3', `${rand(-4, 4)}deg`);
    el.style.setProperty('--rot4', `${rand(-4, 4)}deg`);
  }

  function spawnForm() {
    if (forms.length >= maxForms) {
      fadeOldest();
    }

    const w = viewW();
    const h = viewH();
    const cx = rand(w * 0.05, w * 0.95);
    const cy = rand(h * 0.05, h * 0.95);
    const kind = Math.random();

    let el;

    if (kind < 0.4) {
      // Organic blob
      const lobes = Math.floor(rand(5, 10));
      const radius = rand(Math.min(w, h) * 0.04, Math.min(w, h) * 0.15);
      el = document.createElementNS(NS, 'path');
      el.setAttribute('d', organicPath(cx, cy, radius, lobes));
      el.setAttribute('fill', pickColor());
      el.setAttribute('stroke', 'none');
      if (Math.random() > 0.5) {
        el.setAttribute('filter', 'url(#watercolor)');
      }
    } else if (kind < 0.65) {
      // Flow shape
      const length = rand(Math.min(w, h) * 0.1, Math.min(w, h) * 0.3);
      const width = rand(length * 0.15, length * 0.5);
      el = document.createElementNS(NS, 'path');
      el.setAttribute('d', flowPath(cx, cy, length, width));
      el.setAttribute('fill', pickColor());
      el.setAttribute('stroke', 'none');
      if (Math.random() > 0.6) {
        el.setAttribute('filter', 'url(#watercolor)');
      }
    } else if (kind < 0.8) {
      // Ripple rings
      const maxR = rand(Math.min(w, h) * 0.04, Math.min(w, h) * 0.1);
      const rings = Math.floor(rand(3, 7));
      el = createRipple(cx, cy, maxR, rings);
    } else {
      // Soft ellipse cluster
      el = document.createElementNS(NS, 'g');
      const count = Math.floor(rand(2, 5));
      const color = pickColor();
      for (let i = 0; i < count; i++) {
        const ellipse = document.createElementNS(NS, 'ellipse');
        ellipse.setAttribute('cx', cx + rand(-30, 30));
        ellipse.setAttribute('cy', cy + rand(-30, 30));
        ellipse.setAttribute('rx', rand(15, 60));
        ellipse.setAttribute('ry', rand(10, 45));
        ellipse.setAttribute('fill', color);
        ellipse.setAttribute('transform', `rotate(${rand(0, 360)} ${cx} ${cy})`);
        el.appendChild(ellipse);
      }
      if (Math.random() > 0.5) {
        el.setAttribute('filter', 'url(#glow)');
      }
    }

    const opacity = rand(0.12, 0.4);
    const emergeDur = rand(4, 10);
    const emergeDelay = rand(0, 2);

    el.classList.add('tidal-form');
    el.style.setProperty('--final-opacity', opacity);
    el.style.setProperty('--emerge-dur', `${emergeDur}s`);
    el.style.setProperty('--emerge-delay', `${emergeDelay}s`);
    el.style.setProperty('--drift-dur', `${rand(20, 50)}s`);
    el.style.setProperty('--drift-delay', `${emergeDelay + emergeDur * 0.5}s`);
    el.style.setProperty('--breathe-dur', `${rand(8, 20)}s`);
    el.style.setProperty('--breathe-delay', `${rand(0, 5)}s`);
    el.style.setProperty('--breathe-scale', `${rand(1.02, 1.1)}`);

    setDriftVars(el);

    // Start drifting after emergence completes
    setTimeout(() => {
      if (el.parentNode) {
        el.classList.add('drifting');
      }
    }, (emergeDelay + emergeDur) * 1000);

    svg.appendChild(el);
    forms.push({ el, born: Date.now() });
  }

  function fadeOldest() {
    if (forms.length === 0) return;

    // Remove the oldest 1-3 forms
    const removeCount = Math.min(Math.floor(rand(1, 4)), forms.length);
    for (let i = 0; i < removeCount; i++) {
      const form = forms.shift();
      if (!form || !form.el.parentNode) continue;

      form.el.classList.remove('drifting');
      form.el.classList.add('fading');

      const el = form.el;
      setTimeout(() => {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      }, 6500);
    }
  }

  // Slow palette shift over time
  function rotatePalette() {
    palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
  }

  function init() {
    resize();
    window.addEventListener('resize', resize);

    // Initial population: stagger a burst
    for (let i = 0; i < 12; i++) {
      setTimeout(spawnForm, i * 600);
    }

    // Ongoing spawning
    spawnInterval = setInterval(() => {
      spawnForm();
    }, rand(2000, 5000));

    // Periodic palette rotation
    setInterval(rotatePalette, 45000);

    // Periodic fade of old forms to keep it breathing
    setInterval(() => {
      if (forms.length > 20) {
        fadeOldest();
      }
    }, 10000);
  }

  // Gentle interaction: clicking adds a ripple at that point
  document.addEventListener('click', function (e) {
    const rect = svg.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width * viewW();
    const y = (e.clientY - rect.top) / rect.height * viewH();

    const maxR = rand(30, 80);
    const rings = Math.floor(rand(3, 6));
    const el = createRipple(x, y, maxR, rings);

    const opacity = rand(0.2, 0.45);
    el.classList.add('tidal-form');
    el.style.setProperty('--final-opacity', opacity);
    el.style.setProperty('--emerge-dur', '3s');
    el.style.setProperty('--emerge-delay', '0s');
    el.style.setProperty('--breathe-dur', `${rand(6, 12)}s`);
    el.style.setProperty('--breathe-scale', `${rand(1.03, 1.12)}`);

    svg.appendChild(el);
    forms.push({ el, born: Date.now() });

    setTimeout(() => {
      if (el.parentNode) {
        el.classList.add('drifting');
        setDriftVars(el);
        el.style.setProperty('--drift-dur', `${rand(15, 30)}s`);
        el.style.setProperty('--drift-delay', '0s');
      }
    }, 3000);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
