(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const field = document.getElementById('field');
  const glyphLayer = document.getElementById('glyph-layer');
  const tideLayer = document.getElementById('tide-layer');

  const PALETTE = {
    terracotta:  '#C4765B',
    teal:        '#4A8C8C',
    gold:        '#C9A85C',
    clay:        '#A0705A',
    sage:        '#7A9E7E',
    ink:         '#5B4A3F',
    sand:        '#D4C4A8',
    rust:        '#B05A3A',
    ocean:       '#3D7A8A',
    parchment:   '#E8DCC8',
  };

  const COLORS = Object.values(PALETTE);

  function rand(min, max) {
    return Math.random() * (max - min) + min;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    field.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }

  // ---- Glyph Primitives ----
  // Each returns an SVG path "d" string, centered around (0,0)

  function glyphArc(size) {
    const r = size * 0.5;
    const sweep = Math.random() > 0.5 ? 1 : 0;
    return `M ${-r},0 A ${r},${r} 0 0 ${sweep} ${r},0`;
  }

  function glyphLine(size) {
    const half = size * 0.5;
    const angle = rand(0, Math.PI);
    const dx = Math.cos(angle) * half;
    const dy = Math.sin(angle) * half;
    return `M ${-dx},${-dy} L ${dx},${dy}`;
  }

  function glyphDot(size) {
    const r = size * 0.15;
    return `M ${r},0 A ${r},${r} 0 1 1 ${-r},0 A ${r},${r} 0 1 1 ${r},0 Z`;
  }

  function glyphTriangle(size) {
    const s = size * 0.4;
    const h = s * Math.sqrt(3) / 2;
    return `M 0,${-h * 0.66} L ${s * 0.5},${h * 0.33} L ${-s * 0.5},${h * 0.33} Z`;
  }

  function glyphHook(size) {
    const r = size * 0.3;
    return `M 0,${-r} Q ${r},${-r} ${r},0 Q ${r},${r * 0.5} ${r * 0.4},${r}`;
  }

  function glyphCross(size) {
    const s = size * 0.3;
    return `M ${-s},0 L ${s},0 M 0,${-s} L 0,${s}`;
  }

  function glyphSpiral(size) {
    const r = size * 0.35;
    const pts = [];
    const turns = 1.5 + Math.random();
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2;
      const radius = r * t;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      pts.push(i === 0 ? `M ${x},${y}` : `L ${x},${y}`);
    }
    return pts.join(' ');
  }

  function glyphWave(size) {
    const w = size * 0.5;
    const a = size * 0.15;
    return `M ${-w},0 Q ${-w * 0.5},${-a} 0,0 Q ${w * 0.5},${a} ${w},0`;
  }

  const GLYPH_FNS = [
    glyphArc, glyphLine, glyphDot, glyphTriangle,
    glyphHook, glyphCross, glyphSpiral, glyphWave,
  ];

  // ---- Compound Glyph (a cluster of primitives that looks like one character) ----

  function buildCompoundGlyph(size) {
    const count = Math.floor(rand(1, 4));
    const parts = [];
    for (let i = 0; i < count; i++) {
      const fn = pick(GLYPH_FNS);
      const subSize = size * rand(0.5, 1.0);
      const offsetX = rand(-size * 0.15, size * 0.15);
      const offsetY = rand(-size * 0.15, size * 0.15);
      parts.push({ d: fn(subSize), ox: offsetX, oy: offsetY });
    }
    return parts;
  }

  // ---- Glyph Entity ----

  class Glyph {
    constructor(x, y, size, row) {
      this.baseX = x;
      this.baseY = y;
      this.size = size;
      this.row = row;
      this.color = pick(COLORS);
      this.opacity = 0;
      this.targetOpacity = rand(0.3, 0.85);
      this.phase = rand(0, Math.PI * 2);
      this.freq = rand(0.0004, 0.0015);
      this.driftAmpX = rand(1, 6);
      this.driftAmpY = rand(0.5, 3);
      this.rotation = rand(-15, 15);
      this.lifespan = rand(6000, 18000);
      this.born = performance.now();
      this.dying = false;

      this.parts = buildCompoundGlyph(size);
      this.el = this._createSVG();
      glyphLayer.appendChild(this.el);
    }

    _createSVG() {
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('transform', `translate(${this.baseX},${this.baseY}) rotate(${this.rotation})`);
      g.setAttribute('opacity', '0');

      for (const part of this.parts) {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', part.d);
        path.setAttribute('transform', `translate(${part.ox},${part.oy})`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', this.color);
        path.setAttribute('stroke-width', rand(1, 2.5).toFixed(1));
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');

        if (Math.random() > 0.7) {
          path.setAttribute('fill', this.color);
          path.setAttribute('fill-opacity', rand(0.05, 0.25).toFixed(2));
        }

        g.appendChild(path);
      }

      return g;
    }

    update(now) {
      const age = now - this.born;
      const life = age / this.lifespan;

      if (life > 1 && !this.dying) {
        this.dying = true;
      }

      // Fade in over first 15%, hold, fade out over last 20%
      if (life < 0.15) {
        this.opacity = (life / 0.15) * this.targetOpacity;
      } else if (life > 0.8) {
        const fadeOut = this.dying ? Math.max(0, 1 - (life - 0.8) / 0.3) : 1;
        this.opacity = this.targetOpacity * fadeOut;
      } else {
        this.opacity = this.targetOpacity;
      }

      const dx = Math.sin(now * this.freq + this.phase) * this.driftAmpX;
      const dy = Math.cos(now * this.freq * 0.7 + this.phase) * this.driftAmpY;

      this.el.setAttribute('transform',
        `translate(${this.baseX + dx},${this.baseY + dy}) rotate(${this.rotation})`
      );
      this.el.setAttribute('opacity', Math.max(0, this.opacity).toFixed(3));

      return life < 1.3;
    }

    remove() {
      if (this.el.parentNode) {
        this.el.parentNode.removeChild(this.el);
      }
    }
  }

  // ---- Tide Lines (the undulating background suggestion of water) ----

  class TideLine {
    constructor(y, w) {
      this.y = y;
      this.w = w;
      this.phase = rand(0, Math.PI * 2);
      this.freq = rand(0.0002, 0.0008);
      this.amplitude = rand(8, 30);
      this.color = pick([PALETTE.sand, PALETTE.parchment, PALETTE.ocean, PALETTE.teal]);
      this.opacity = rand(0.04, 0.15);
      this.segments = Math.floor(rand(8, 16));

      this.el = document.createElementNS(SVG_NS, 'path');
      this.el.setAttribute('fill', 'none');
      this.el.setAttribute('stroke', this.color);
      this.el.setAttribute('stroke-width', rand(0.5, 2).toFixed(1));
      this.el.setAttribute('stroke-linecap', 'round');
      this.el.setAttribute('opacity', this.opacity.toFixed(3));
      tideLayer.appendChild(this.el);
    }

    update(now) {
      const pts = [];
      for (let i = 0; i <= this.segments; i++) {
        const t = i / this.segments;
        const x = t * this.w;
        const wave1 = Math.sin(t * Math.PI * 2 + now * this.freq + this.phase) * this.amplitude;
        const wave2 = Math.sin(t * Math.PI * 3.7 + now * this.freq * 1.3 + this.phase * 0.5) * this.amplitude * 0.4;
        const y = this.y + wave1 + wave2;
        if (i === 0) {
          pts.push(`M ${x.toFixed(1)},${y.toFixed(1)}`);
        } else {
          pts.push(`L ${x.toFixed(1)},${y.toFixed(1)}`);
        }
      }
      this.el.setAttribute('d', pts.join(' '));
    }
  }

  // ---- Layout: row-based glyph placement ----

  function getRowPositions(w, h) {
    const rows = [];
    const rowSpacing = rand(40, 70);
    const marginY = h * 0.12;
    const marginX = w * 0.08;
    let y = marginY;
    let rowIndex = 0;
    while (y < h - marginY) {
      const glyphsInRow = Math.floor(rand(4, 12));
      const spacing = (w - marginX * 2) / (glyphsInRow + 1);
      for (let i = 0; i < glyphsInRow; i++) {
        const x = marginX + spacing * (i + 1) + rand(-spacing * 0.2, spacing * 0.2);
        const size = rand(14, 32);
        rows.push({ x, y: y + rand(-4, 4), size, row: rowIndex });
      }
      y += rowSpacing + rand(-10, 10);
      rowIndex++;
    }
    return rows;
  }

  // ---- Main Loop ----

  let glyphs = [];
  let tideLines = [];
  let positions = [];
  let posIndex = 0;
  let lastSpawn = 0;
  const SPAWN_INTERVAL = 350;

  function init() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    // Clear existing
    while (glyphLayer.firstChild) glyphLayer.removeChild(glyphLayer.firstChild);
    while (tideLayer.firstChild) tideLayer.removeChild(tideLayer.firstChild);
    glyphs = [];
    tideLines = [];

    // Create tide lines
    const tideCount = Math.floor(h / rand(50, 80));
    for (let i = 0; i < tideCount; i++) {
      const y = (i / tideCount) * h + rand(-20, 20);
      tideLines.push(new TideLine(y, w));
    }

    // Build glyph target positions
    positions = getRowPositions(w, h);
    // Shuffle so arrival order feels organic
    for (let i = positions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }
    posIndex = 0;
  }

  function tick(now) {
    // Spawn new glyphs gradually
    if (now - lastSpawn > SPAWN_INTERVAL && posIndex < positions.length) {
      const p = positions[posIndex++];
      glyphs.push(new Glyph(p.x, p.y, p.size, p.row));
      lastSpawn = now;
    }

    // When all positions used and most glyphs have faded, regenerate
    if (posIndex >= positions.length) {
      const aliveCount = glyphs.filter(g => !g.dying).length;
      if (aliveCount < 3) {
        // Start a new cycle
        const w = window.innerWidth;
        const h = window.innerHeight;
        positions = getRowPositions(w, h);
        for (let i = positions.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [positions[i], positions[j]] = [positions[j], positions[i]];
        }
        posIndex = 0;
      }
    }

    // Update tide
    for (const line of tideLines) {
      line.update(now);
    }

    // Update glyphs, remove dead ones
    for (let i = glyphs.length - 1; i >= 0; i--) {
      const alive = glyphs[i].update(now);
      if (!alive) {
        glyphs[i].remove();
        glyphs.splice(i, 1);
      }
    }

    requestAnimationFrame(tick);
  }

  // ---- Bootstrap ----

  resize();
  window.addEventListener('resize', () => {
    resize();
    init();
  });

  init();
  requestAnimationFrame(tick);
})();
