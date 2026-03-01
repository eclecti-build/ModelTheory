/* Dip Field — SVG + Web Audio, no Canvas primary rendering */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function makePRNG(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFromString(str) {
  // FNV-1a 32-bit
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2(a, b) {
  let x = (a | 0) * 374761393 + (b | 0) * 668265263;
  x = (x ^ (x >>> 13)) * 1274126177;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function valueNoise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);

  const u = smoothstep(xf);
  const v = smoothstep(yf);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

function flowAngle(x, y, t) {
  const f = 0.0105;
  const n1 = valueNoise2(x * f + t * 0.06, y * f - t * 0.045);
  const n2 = valueNoise2(x * f - t * 0.035, y * f + t * 0.055);
  const n = (n1 * 0.65 + n2 * 0.35) * 2 - 1;
  return n * Math.PI * 2;
}

class SoftSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.on = false;
    this.lastAt = 0;
  }

  async start() {
    if (this.ctx) {
      await this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 1300;
    this.filter.Q.value = 0.6;

    this.filter.connect(this.master);
    this.master.connect(this.ctx.destination);

    const now = this.ctx.currentTime;
    this.master.gain.setValueAtTime(0.0001, now);
    this.master.gain.linearRampToValueAtTime(0.12, now + 0.22);
  }

  setOn(on) {
    this.on = !!on;
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const target = this.on ? 0.12 : 0.0001;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(target, now, 0.04);
  }

  pluck({ x01, y01, strength }) {
    if (!this.on) return;
    if (!this.ctx || !this.master) return;

    const now = this.ctx.currentTime;
    if (now - this.lastAt < 0.02) return;
    this.lastAt = now;

    const base = 180;
    const span = 620;
    const freq = base + span * clamp(x01, 0, 1);
    const brighten = 650 + 1600 * (1 - clamp(y01, 0, 1));
    const amp = 0.02 + 0.055 * clamp(strength, 0, 1);

    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.22);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(brighten, now);
    lp.Q.setValueAtTime(0.7, now);

    const panNode = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panNode) {
      panNode.pan.setValueAtTime(clamp((x01 - 0.5) * 1.2, -1, 1), now);
    }

    osc.connect(gain);
    gain.connect(lp);
    if (panNode) {
      lp.connect(panNode);
      panNode.connect(this.filter);
    } else {
      lp.connect(this.filter);
    }

    osc.start(now);
    osc.stop(now + 0.4);
  }
}

class DropField {
  constructor({ svg, dropsGroup, turb, meta }) {
    this.svg = svg;
    this.dropsGroup = dropsGroup;
    this.turb = turb;
    this.meta = meta;

    this.viewW = 1000;
    this.viewH = 700;

    this.prng = makePRNG(seedFromString("dip-7xm"));
    this.drops = [];
    this.maxDrops = 44;

    this.pointer = {
      x: this.viewW * 0.5,
      y: this.viewH * 0.52,
      vx: 0,
      vy: 0,
      active: false,
      down: false,
      lastX: this.viewW * 0.5,
      lastY: this.viewH * 0.52,
    };

    this.time = 0;
    this.raf = 0;

    this.reduceMotion = prefersReducedMotion();

    this._onResize = () => this._updateRect();
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerUp = () => this._handlePointerUp();
  }

  start() {
    this._updateRect();
    window.addEventListener("resize", this._onResize, { passive: true });
    window.addEventListener("pointermove", this._onPointerMove, { passive: true });
    window.addEventListener("pointerdown", this._onPointerDown, { passive: true });
    window.addEventListener("pointerup", this._onPointerUp, { passive: true });
    window.addEventListener("pointercancel", this._onPointerUp, { passive: true });

    const seedCount = this.reduceMotion ? 16 : 24;
    for (let i = 0; i < seedCount; i++) {
      const x = 80 + this.prng() * (this.viewW - 160);
      const y = 90 + this.prng() * (this.viewH - 180);
      const s = 0.22 + this.prng() * 0.55;
      this.spawn(x, y, s, false);
    }

    const loop = (ts) => {
      this.raf = requestAnimationFrame(loop);
      const dt = this._tick(ts);
      this.update(dt);
      this.render();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerdown", this._onPointerDown);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("pointercancel", this._onPointerUp);
  }

  _tick(ts) {
    if (!this._lastTs) this._lastTs = ts;
    const raw = (ts - this._lastTs) / 1000;
    this._lastTs = ts;
    const dt = clamp(raw, 0, 0.05);
    this.time += dt;
    return dt;
  }

  _updateRect() {
    this.rect = this.svg.getBoundingClientRect();
  }

  _toViewBox(clientX, clientY) {
    const r = this.rect || this.svg.getBoundingClientRect();
    const x01 = (clientX - r.left) / Math.max(1, r.width);
    const y01 = (clientY - r.top) / Math.max(1, r.height);
    return {
      x: clamp(x01, 0, 1) * this.viewW,
      y: clamp(y01, 0, 1) * this.viewH,
      x01: clamp(x01, 0, 1),
      y01: clamp(y01, 0, 1),
    };
  }

  _handlePointerMove(e) {
    const p = this._toViewBox(e.clientX, e.clientY);
    const dx = p.x - this.pointer.lastX;
    const dy = p.y - this.pointer.lastY;
    this.pointer.vx = lerp(this.pointer.vx, dx, 0.35);
    this.pointer.vy = lerp(this.pointer.vy, dy, 0.35);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    this.pointer.x01 = p.x01;
    this.pointer.y01 = p.y01;
    this.pointer.active = true;
    this.pointer.lastX = p.x;
    this.pointer.lastY = p.y;
  }

  _handlePointerDown(e) {
    this.pointer.down = true;
    const p = this._toViewBox(e.clientX, e.clientY);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    this.pointer.x01 = p.x01;
    this.pointer.y01 = p.y01;

    const s = 0.72;
    this.spawn(p.x, p.y, s, true);
    this._pulseAt(p.x, p.y, 0.95);
  }

  _handlePointerUp() {
    this.pointer.down = false;
  }

  _pulseAt(x, y, strength) {
    const n = strength > 0.8 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const jitter = 10 + this.prng() * 26;
      const a = this.prng() * Math.PI * 2;
      const px = x + Math.cos(a) * jitter;
      const py = y + Math.sin(a) * jitter;
      this.spawn(px, py, 0.25 + 0.35 * strength, false);
    }
  }

  spawn(x, y, strength, anchored) {
    if (!this.dropsGroup) return;

    while (this.drops.length >= this.maxDrops) {
      const d = this.drops.shift();
      d?.el?.remove();
    }

    const id = `d${Math.floor(this.prng() * 1e9).toString(36)}`;
    const r = 20 + 64 * strength + this.prng() * 18;
    const pick = this.prng() < 0.5 ? "dropA" : "dropB";

    const el = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    el.setAttribute("id", id);
    el.setAttribute("cx", x.toFixed(2));
    el.setAttribute("cy", y.toFixed(2));
    el.setAttribute("r", r.toFixed(2));
    el.setAttribute("fill", `url(#${pick})`);
    el.setAttribute("opacity", (0.72 + 0.22 * strength).toFixed(3));
    el.style.mixBlendMode = "soft-light";

    this.dropsGroup.appendChild(el);

    const vx = (this.prng() - 0.5) * (anchored ? 20 : 60);
    const vy = (this.prng() - 0.5) * (anchored ? 20 : 60);

    this.drops.push({
      el,
      x,
      y,
      vx,
      vy,
      r,
      r0: r,
      life: 0,
      ttl: 4.2 + this.prng() * 6.2,
      spin: (this.prng() - 0.5) * 0.9,
      drift: 0.55 + this.prng() * 0.85,
      anchored,
      seed: this.prng() * 1000,
    });
  }

  update(dt) {
    const t = this.time;

    const px = this.pointer.x;
    const py = this.pointer.y;
    const pSpeed = Math.hypot(this.pointer.vx, this.pointer.vy);
    const dip = clamp(pSpeed / 30, 0, 1) * (this.pointer.down ? 1.0 : 0.65);

    if (!this.reduceMotion && this.pointer.active && dip > 0.06 && this.prng() < 0.2 * dip) {
      this._pulseAt(px, py, dip);
    }

    for (const d of this.drops) {
      d.life += dt;

      const age = clamp(d.life / d.ttl, 0, 1);
      const fade = 1 - age;

      const ang = flowAngle(d.x + d.seed, d.y - d.seed, t);
      const ax = Math.cos(ang) * (40 * d.drift);
      const ay = Math.sin(ang) * (40 * d.drift);

      d.vx += ax * dt;
      d.vy += ay * dt;

      const dx = d.x - px;
      const dy = d.y - py;
      const dist = Math.hypot(dx, dy);
      const influence = this.pointer.active ? clamp(1 - dist / 260, 0, 1) : 0;
      if (influence > 0) {
        const swirl = (this.pointer.down ? 1.0 : 0.55) * influence * (0.9 + 0.3 * Math.sin(t * 0.7));
        const tx = -dy / Math.max(1e-6, dist);
        const ty = dx / Math.max(1e-6, dist);
        d.vx += tx * 120 * swirl * dt;
        d.vy += ty * 120 * swirl * dt;

        const pull = (this.pointer.down ? 1.0 : 0.35) * influence;
        d.vx += (-dx / Math.max(1e-6, dist)) * 70 * pull * dt;
        d.vy += (-dy / Math.max(1e-6, dist)) * 70 * pull * dt;
      }

      const damping = this.reduceMotion ? 0.92 : 0.88;
      d.vx *= Math.pow(damping, dt * 60);
      d.vy *= Math.pow(damping, dt * 60);

      d.x += d.vx * dt;
      d.y += d.vy * dt;

      const pad = 40;
      if (d.x < pad) {
        d.x = pad;
        d.vx *= -0.75;
      } else if (d.x > this.viewW - pad) {
        d.x = this.viewW - pad;
        d.vx *= -0.75;
      }
      if (d.y < pad) {
        d.y = pad;
        d.vy *= -0.75;
      } else if (d.y > this.viewH - pad) {
        d.y = this.viewH - pad;
        d.vy *= -0.75;
      }

      const breathe = 1 + 0.05 * Math.sin(t * (0.9 + d.spin) + d.seed);
      d.r = d.r0 * (0.65 + 0.45 * fade) * breathe;
      d.opacity = (0.18 + 0.86 * fade) * 0.95;
    }

    for (let i = this.drops.length - 1; i >= 0; i--) {
      if (this.drops[i].life >= this.drops[i].ttl) {
        this.drops[i].el?.remove();
        this.drops.splice(i, 1);
      }
    }

    if (this.turb && !this.reduceMotion) {
      const baseA = 0.0048;
      const baseB = 0.012;
      const wobble = 0.0022 * (0.25 + 0.75 * dip) * (0.6 + 0.4 * Math.sin(t * 0.9));
      const a = clamp(baseA + wobble, 0.001, 0.02);
      const b = clamp(baseB + wobble * 1.2, 0.001, 0.03);
      this.turb.setAttribute("baseFrequency", `${a.toFixed(4)} ${b.toFixed(4)}`);
      this.turb.setAttribute("seed", String(2 + Math.floor((t * 0.2) % 7)));
    }
  }

  render() {
    for (const d of this.drops) {
      d.el.setAttribute("cx", d.x.toFixed(2));
      d.el.setAttribute("cy", d.y.toFixed(2));
      d.el.setAttribute("r", d.r.toFixed(2));
      d.el.setAttribute("opacity", clamp(d.opacity, 0, 0.96).toFixed(3));
    }
  }
}

function init() {
  const svg = document.querySelector("svg.scene");
  const dropsGroup = document.getElementById("drops");
  const turb = document.getElementById("turb");
  const soundBtn = document.querySelector("button.sound");
  const meta = document.querySelector(".meta");

  if (!svg || !dropsGroup) return;

  const synth = new SoftSynth();
  const field = new DropField({ svg, dropsGroup, turb, meta });
  field.start();

  const setSoundUI = (on) => {
    soundBtn?.setAttribute("data-sound", on ? "on" : "off");
    soundBtn?.setAttribute("aria-pressed", on ? "true" : "false");
    if (soundBtn) soundBtn.textContent = `Sound: ${on ? "on" : "off"}`;
    if (meta) meta.textContent = on ? "Move your pointer. Click or press M to mute." : "Click Sound to start. It stays gentle.";
  };

  let soundOn = false;
  setSoundUI(soundOn);

  const toggleSound = async () => {
    if (!soundOn) {
      await synth.start();
    }
    soundOn = !soundOn;
    synth.setOn(soundOn);
    setSoundUI(soundOn);
  };

  soundBtn?.addEventListener("click", () => {
    toggleSound().catch(() => {});
  });

  window.addEventListener("keydown", (e) => {
    const k = (e.key || "").toLowerCase();
    if (k === "m") {
      toggleSound().catch(() => {});
    }
    if (k === " " && !prefersReducedMotion()) {
      const x = 120 + Math.random() * 760;
      const y = 120 + Math.random() * 460;
      field.spawn(x, y, 0.55, true);
      synth.pluck({ x01: x / 1000, y01: y / 700, strength: 0.65 });
    }
  });

  const onDip = (clientX, clientY, strength) => {
    if (!soundOn) return;
    const rect = svg.getBoundingClientRect();
    const x01 = (clientX - rect.left) / Math.max(1, rect.width);
    const y01 = (clientY - rect.top) / Math.max(1, rect.height);
    synth.pluck({ x01, y01, strength });
  };

  window.addEventListener(
    "pointerdown",
    (e) => {
      onDip(e.clientX, e.clientY, 0.95);
    },
    { passive: true },
  );

  let lastMoveAt = 0;
  window.addEventListener(
    "pointermove",
    (e) => {
      const now = performance.now();
      if (now - lastMoveAt < 70) return;
      lastMoveAt = now;
      const dx = field.pointer.vx || 0;
      const dy = field.pointer.vy || 0;
      const speed = Math.hypot(dx, dy);
      const s = clamp(speed / 28, 0, 1);
      if (s > 0.05) onDip(e.clientX, e.clientY, s * 0.55);
    },
    { passive: true },
  );
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

