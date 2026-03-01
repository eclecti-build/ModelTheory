const SVG_NS = "http://www.w3.org/2000/svg";

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rand(seed) {
  // xorshift32
  let x = seed | 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) / 4294967296);
  };
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function pointSegmentDistanceSquared(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const ab2 = abx * abx + aby * aby || 1e-9;
  const t = clamp((apx * abx + apy * aby) / ab2, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { d2: dist2(px, py, cx, cy), t, cx, cy };
}

class ToneBus {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.master = null;
    this.bus = null;
    this.comp = null;
  }

  async ensure() {
    if (this.ctx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;

    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0.95;

    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -22;
    this.comp.knee.value = 24;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.012;
    this.comp.release.value = 0.16;

    this.bus.connect(this.comp);
    this.comp.connect(this.master);
    this.master.connect(this.ctx.destination);
  }

  async setEnabled(on) {
    await this.ensure();
    this.enabled = !!on;
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // ignore
      }
    }
    this.master.gain.setTargetAtTime(on ? 0.9 : 0.0, this.ctx.currentTime, 0.02);
  }

  pluck({ freq, xNorm, energy }) {
    if (!this.ctx || !this.enabled) return;

    const t0 = this.ctx.currentTime;
    const dur = lerp(0.08, 0.35, clamp(energy, 0, 1));
    const amp = lerp(0.02, 0.16, clamp(energy, 0, 1));

    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.93, t0 + dur);

    const nudge = this.ctx.createOscillator();
    nudge.type = "sine";
    nudge.frequency.setValueAtTime(freq * 2.01, t0);

    const nudgeGain = this.ctx.createGain();
    nudgeGain.gain.setValueAtTime(0.0, t0);
    nudgeGain.gain.linearRampToValueAtTime(amp * 0.18, t0 + 0.01);
    nudgeGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.55);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(amp, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(lerp(1200, 5200, clamp(energy, 0, 1)), t0);
    filter.Q.setValueAtTime(lerp(0.4, 1.3, clamp(energy, 0, 1)), t0);

    const pan = this.ctx.createStereoPanner();
    pan.pan.setValueAtTime(lerp(-0.7, 0.7, clamp(xNorm, 0, 1)), t0);

    nudge.connect(nudgeGain);
    nudgeGain.connect(filter);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(pan);
    pan.connect(this.bus);

    // subtle upper partial
    const upper = this.ctx.createOscillator();
    upper.type = "sine";
    upper.frequency.setValueAtTime(freq * 3.0, t0);
    const upperGain = this.ctx.createGain();
    upperGain.gain.setValueAtTime(0.0001, t0);
    upperGain.gain.linearRampToValueAtTime(amp * 0.22, t0 + 0.01);
    upperGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.55);
    upper.connect(upperGain);
    upperGain.connect(pan);

    osc.start(t0);
    nudge.start(t0);
    upper.start(t0);
    osc.stop(t0 + dur + 0.02);
    nudge.stop(t0 + dur * 0.55 + 0.02);
    upper.stop(t0 + dur * 0.55 + 0.02);

    const cleanup = () => {
      try {
        osc.disconnect();
        nudge.disconnect();
        upper.disconnect();
        filter.disconnect();
        gain.disconnect();
        pan.disconnect();
        nudgeGain.disconnect();
        upperGain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.onended = cleanup;
  }
}

class Lattice {
  constructor(svg, edgesG, nodesG, statusEl, toneBus) {
    this.svg = svg;
    this.edgesG = edgesG;
    this.nodesG = nodesG;
    this.statusEl = statusEl;
    this.toneBus = toneBus;

    this.w = 800;
    this.h = 600;
    this.seed = 30_773;
    this.rng = rand(this.seed);

    this.nodes = [];
    this.edges = [];
    this.pointer = {
      x: 0,
      y: 0,
      down: false,
      active: false,
      id: null,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
    };

    this.t = 0;
    this.running = false;
    this.density = 14;

    this._raf = 0;
  }

  setSize(w, h) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.svg.setAttribute("viewBox", `0 0 ${this.w} ${this.h}`);
  }

  clearSvg() {
    while (this.edgesG.firstChild) this.edgesG.removeChild(this.edgesG.firstChild);
    while (this.nodesG.firstChild) this.nodesG.removeChild(this.nodesG.firstChild);
  }

  rebuild({ density = this.density, seed = this.seed } = {}) {
    this.density = density;
    this.seed = seed;
    this.rng = rand(seed);
    this.nodes = [];
    this.edges = [];
    this.clearSvg();

    const cols = density;
    const rows = Math.round(density * (this.h / this.w));
    const margin = Math.min(this.w, this.h) * 0.08;
    const gx0 = margin;
    const gx1 = this.w - margin;
    const gy0 = margin;
    const gy1 = this.h - margin;
    const dx = (gx1 - gx0) / Math.max(1, cols - 1);
    const dy = (gy1 - gy0) / Math.max(1, rows - 1);

    const jitter = Math.min(dx, dy) * 0.22;
    const nodes = [];

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const id = j * cols + i;
        const ox = gx0 + i * dx;
        const oy = gy0 + j * dy;
        const jx = (this.rng() - 0.5) * 2 * jitter;
        const jy = (this.rng() - 0.5) * 2 * jitter;
        const x = ox + jx;
        const y = oy + jy;
        const n = {
          id,
          x,
          y,
          vx: 0,
          vy: 0,
          ox,
          oy,
          mass: lerp(0.85, 1.25, this.rng()),
          e: 0,
          el: null,
        };
        nodes.push(n);
      }
    }

    this.nodes = nodes;

    const edge = (a, b, weight = 1) => {
      const ax = nodes[a].x;
      const ay = nodes[a].y;
      const bx = nodes[b].x;
      const by = nodes[b].y;
      const rest = Math.hypot(bx - ax, by - ay);
      const e = {
        a,
        b,
        rest,
        w: weight,
        pluck: 0,
        pluckV: 0,
        hue: Math.floor(lerp(18, 318, this.rng())),
        el: null,
      };

      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("stroke-width", "1.7");
      path.style.opacity = "0.92";
      this.edgesG.appendChild(path);
      e.el = path;

      this.edges.push(e);
    };

    const connectChance = (base) => clamp(base + (this.rng() - 0.5) * 0.25, 0, 1);

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * cols + i;
        if (i < cols - 1) edge(a, a + 1, lerp(0.9, 1.2, this.rng()));
        if (j < rows - 1) edge(a, a + cols, lerp(0.9, 1.2, this.rng()));

        // diagonals, not everywhere
        if (i < cols - 1 && j < rows - 1 && this.rng() < connectChance(0.38)) {
          edge(a, a + cols + 1, lerp(0.55, 1.05, this.rng()));
        }
        if (i > 0 && j < rows - 1 && this.rng() < connectChance(0.26)) {
          edge(a, a + cols - 1, lerp(0.55, 1.05, this.rng()));
        }
      }
    }

    for (const n of this.nodes) {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("r", "3.2");
      c.setAttribute("cx", `${n.x}`);
      c.setAttribute("cy", `${n.y}`);
      c.setAttribute("fill", "rgba(29, 30, 34, 0.22)");
      c.setAttribute("stroke", "rgba(255, 255, 255, 0.8)");
      c.setAttribute("stroke-width", "1");
      this.nodesG.appendChild(c);
      n.el = c;
    }

    this.setStatus("Ready. Pluck an edge, or just stir the field.");
  }

  setStatus(msg) {
    if (!this.statusEl) return;
    this.statusEl.textContent = msg;
  }

  pluckAt(x, y, strength = 1) {
    if (!this.edges.length) return;

    let best = null;
    let bestD2 = Infinity;
    let bestGeom = null;

    for (const e of this.edges) {
      const a = this.nodes[e.a];
      const b = this.nodes[e.b];
      const g = pointSegmentDistanceSquared(x, y, a.x, a.y, b.x, b.y);
      if (g.d2 < bestD2) {
        bestD2 = g.d2;
        best = e;
        bestGeom = g;
      }
    }

    if (!best || !bestGeom) return;
    const d = Math.sqrt(bestD2);
    const reach = Math.min(this.w, this.h) * 0.06;
    const k = clamp(1 - d / Math.max(1, reach), 0, 1);
    const impulse = (0.9 + 1.6 * k) * strength;

    const a = this.nodes[best.a];
    const b = this.nodes[best.b];
    const nx = (b.y - a.y);
    const ny = -(b.x - a.x);
    const nlen = Math.hypot(nx, ny) || 1;
    const ux = nx / nlen;
    const uy = ny / nlen;

    const push = impulse * 420;
    a.vx += ux * push * (0.55 + 0.35 * this.rng());
    a.vy += uy * push * (0.55 + 0.35 * this.rng());
    b.vx += ux * push * (0.55 + 0.35 * this.rng());
    b.vy += uy * push * (0.55 + 0.35 * this.rng());

    best.pluckV += impulse * 12.5;

    const len = Math.max(12, best.rest);
    const lenNorm = clamp(len / Math.min(this.w, this.h), 0.02, 0.55);
    const freq = lerp(740, 120, lenNorm);
    this.toneBus.pluck({
      freq,
      xNorm: clamp(bestGeom.cx / Math.max(1, this.w), 0, 1),
      energy: clamp(impulse * 0.7, 0, 1),
    });
  }

  step(dt) {
    this.t += dt;

    const nodes = this.nodes;
    const edges = this.edges;

    const kSpring = 220;
    const kHome = 12;
    const damp = 0.92;
    const edgeDamp = 0.86;

    // pointer velocity estimate
    if (this.pointer.active) {
      const vx = (this.pointer.x - this.pointer.px) / Math.max(1e-6, dt);
      const vy = (this.pointer.y - this.pointer.py) / Math.max(1e-6, dt);
      this.pointer.vx = lerp(this.pointer.vx, vx, 0.35);
      this.pointer.vy = lerp(this.pointer.vy, vy, 0.35);
      this.pointer.px = this.pointer.x;
      this.pointer.py = this.pointer.y;
    } else {
      this.pointer.vx *= 0.9;
      this.pointer.vy *= 0.9;
    }

    // springs
    for (const e of edges) {
      const a = nodes[e.a];
      const b = nodes[e.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ext = (len - e.rest) / len;
      const f = kSpring * e.w * ext;
      const fx = dx * f;
      const fy = dy * f;

      a.vx += fx / a.mass;
      a.vy += fy / a.mass;
      b.vx -= fx / b.mass;
      b.vy -= fy / b.mass;

      // pluck oscillator along edge normal
      e.pluckV += (-e.pluck * 18.0) * dt;
      e.pluckV *= Math.pow(edgeDamp, dt * 60);
      e.pluck += e.pluckV * dt;
      e.pluck *= Math.pow(0.86, dt * 60);
    }

    // pointer field
    if (this.pointer.active) {
      const px = this.pointer.x;
      const py = this.pointer.y;
      const radius = Math.min(this.w, this.h) * 0.18;
      const r2 = radius * radius;
      const swirl = this.pointer.down ? 1.0 : 0.32;
      const shove = this.pointer.down ? 1.25 : 0.7;
      const pv = Math.hypot(this.pointer.vx, this.pointer.vy);
      const pBoost = clamp(pv / 1500, 0, 1);

      for (const n of nodes) {
        const dx = n.x - px;
        const dy = n.y - py;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const d = Math.sqrt(d2) || 1;
        const fall = (1 - d / radius);

        const nx = dx / d;
        const ny = dy / d;
        const tx = -ny;
        const ty = nx;

        const s = (swirl * fall * (0.7 + 1.1 * pBoost)) * 2400;
        const p = (shove * fall * (0.5 + 1.2 * pBoost)) * 1400;

        n.vx += tx * s * dt + nx * p * dt;
        n.vy += ty * s * dt + ny * p * dt;
        n.e = clamp(n.e + fall * 0.9 * dt, 0, 1);
      }
    }

    // integrate
    const maxV = 4600;
    for (const n of nodes) {
      // home pull
      const hx = (n.ox - n.x) * kHome;
      const hy = (n.oy - n.y) * kHome;
      n.vx += hx * dt;
      n.vy += hy * dt;

      n.vx *= Math.pow(damp, dt * 60);
      n.vy *= Math.pow(damp, dt * 60);

      const v = Math.hypot(n.vx, n.vy);
      if (v > maxV) {
        n.vx = (n.vx / v) * maxV;
        n.vy = (n.vy / v) * maxV;
      }

      n.x += n.vx * dt;
      n.y += n.vy * dt;

      n.e *= Math.pow(0.88, dt * 60);
    }
  }

  render() {
    const nodes = this.nodes;
    const edges = this.edges;

    // measure general energy to tint the field a bit
    let eSum = 0;
    for (let i = 0; i < nodes.length; i += 3) eSum += nodes[i].e;
    const eAvg = nodes.length ? eSum / Math.max(1, Math.floor(nodes.length / 3)) : 0;
    const hueShift = lerp(0, 46, clamp(eAvg, 0, 1));

    for (const e of edges) {
      const a = nodes[e.a];
      const b = nodes[e.b];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dy / len;
      const ny = -dx / len;

      const amp = e.pluck * Math.min(28, len * 0.12);
      const cx = mx + nx * amp;
      const cy = my + ny * amp;

      e.el.setAttribute("d", `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`);

      const localE = clamp(Math.abs(e.pluck) * 0.9 + (a.e + b.e) * 0.5, 0, 1);
      const hue = (e.hue + hueShift + localE * 90) % 360;
      const sat = lerp(38, 78, localE);
      const lit = lerp(34, 50, localE);
      e.el.setAttribute("stroke", `hsl(${hue.toFixed(0)} ${sat.toFixed(0)}% ${lit.toFixed(0)}%)`);
      e.el.setAttribute("stroke-width", (1.2 + localE * 2.2).toFixed(2));
      e.el.style.opacity = (0.68 + localE * 0.28).toFixed(3);
    }

    for (const n of nodes) {
      n.el.setAttribute("cx", `${n.x.toFixed(2)}`);
      n.el.setAttribute("cy", `${n.y.toFixed(2)}`);
      const localE = clamp(n.e + Math.hypot(n.vx, n.vy) / 4200, 0, 1);
      const fill = `rgba(29, 30, 34, ${lerp(0.18, 0.38, localE).toFixed(3)})`;
      n.el.setAttribute("fill", fill);
      n.el.setAttribute("r", (2.9 + localE * 1.7).toFixed(2));
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();

    const tick = (now) => {
      if (!this.running) return;
      const dt = clamp((now - last) / 1000, 0.001, 0.03);
      last = now;
      this.step(dt);
      this.render();
      this._raf = requestAnimationFrame(tick);
    };

    this._raf = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
  }
}

function main() {
  const svg = document.getElementById("stageSvg");
  const edgesG = document.getElementById("edges");
  const nodesG = document.getElementById("nodes");
  const statusEl = document.getElementById("status");
  const soundBtn = document.getElementById("soundBtn");
  const resetBtn = document.getElementById("resetBtn");
  const densityEl = document.getElementById("density");

  const toneBus = new ToneBus();
  const lattice = new Lattice(svg, edgesG, nodesG, statusEl, toneBus);

  const resize = () => {
    const rect = svg.getBoundingClientRect();
    lattice.setSize(rect.width, rect.height);
    lattice.rebuild({ density: parseInt(densityEl.value, 10) });
  };

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 70);
  });

  const setSoundUi = (on) => {
    soundBtn.textContent = `Sound: ${on ? "on" : "off"}`;
    soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
  };

  setSoundUi(false);

  soundBtn.addEventListener("click", async () => {
    const next = !toneBus.enabled;
    await toneBus.setEnabled(next);
    setSoundUi(next);
    lattice.setStatus(next ? "Sound on. Pluck a line." : "Sound off. It still moves.");
  });

  resetBtn.addEventListener("click", () => {
    lattice.rebuild({ density: parseInt(densityEl.value, 10), seed: (Math.random() * 1e9) | 0 });
  });

  densityEl.addEventListener("input", () => {
    lattice.rebuild({ density: parseInt(densityEl.value, 10) });
  });

  const setPointerFromEvent = (ev) => {
    const rect = svg.getBoundingClientRect();
    lattice.pointer.x = (ev.clientX - rect.left);
    lattice.pointer.y = (ev.clientY - rect.top);
  };

  svg.addEventListener("pointerdown", async (ev) => {
    svg.setPointerCapture(ev.pointerId);
    lattice.pointer.active = true;
    lattice.pointer.down = true;
    lattice.pointer.id = ev.pointerId;
    setPointerFromEvent(ev);
    lattice.pointer.px = lattice.pointer.x;
    lattice.pointer.py = lattice.pointer.y;
    lattice.pointer.vx = 0;
    lattice.pointer.vy = 0;

    // If sound is enabled, resume context on first gesture
    if (toneBus.enabled) await toneBus.setEnabled(true);

    lattice.pluckAt(lattice.pointer.x, lattice.pointer.y, 1.0);
  });

  svg.addEventListener("pointermove", (ev) => {
    if (!lattice.pointer.active) return;
    setPointerFromEvent(ev);
  });

  svg.addEventListener("pointerup", (ev) => {
    if (lattice.pointer.id === ev.pointerId) {
      lattice.pointer.down = false;
      lattice.pluckAt(lattice.pointer.x, lattice.pointer.y, 0.6);
    }
  });

  svg.addEventListener("pointercancel", (ev) => {
    if (lattice.pointer.id === ev.pointerId) {
      lattice.pointer.down = false;
      lattice.pointer.active = false;
      lattice.pointer.id = null;
    }
  });

  svg.addEventListener("pointerleave", () => {
    lattice.pointer.down = false;
  });

  // One-time init
  resize();
  lattice.start();
}

main();

