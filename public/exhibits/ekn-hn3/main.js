(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hypot = Math.hypot;

  function createSvgEl(name, attrs = {}) {
    const el = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildBlobPath(cx, cy, r, t, seed, points = 30, wobble = 0.22) {
    const step = (Math.PI * 2) / points;
    const parts = [];
    for (let i = 0; i <= points; i++) {
      const a = i * step;
      const n =
        Math.sin(a * 3 + t * 0.6 + seed * 1.3) * 0.35 +
        Math.sin(a * 7 - t * 0.35 + seed * 0.7) * 0.22 +
        Math.sin(a * 11 + t * 0.18 + seed * 2.1) * 0.12;
      const rr = r * (1 + wobble * n);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      parts.push([x, y]);
    }
    let d = `M ${parts[0][0].toFixed(2)} ${parts[0][1].toFixed(2)}`;
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i];
      d += ` L ${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
    }
    d += " Z";
    return d;
  }

  class SoftSynth {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.filter = null;
      this.lfo = null;
      this.lfoGain = null;
      this.amp = null;
      this.reverb = null;
      this.isOn = false;
      this.energy = 0;
      this.baseGain = 0.00001;
    }

    async ensure() {
      if (this.ctx) return;
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.baseGain;
      this.master = master;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 650;
      filter.Q.value = 0.9;
      this.filter = filter;

      const amp = ctx.createGain();
      amp.gain.value = 0.9;
      this.amp = amp;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -26;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.12;

      const reverb = ctx.createConvolver();
      reverb.buffer = this._makeImpulse(ctx, 1.7, 2.3);
      this.reverb = reverb;

      const wet = ctx.createGain();
      wet.gain.value = 0.18;
      const dry = ctx.createGain();
      dry.gain.value = 0.82;

      filter.connect(dry);
      filter.connect(reverb);
      reverb.connect(wet);

      dry.connect(comp);
      wet.connect(comp);
      comp.connect(master);
      master.connect(ctx.destination);

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 14;
      lfo.connect(lfoGain);
      this.lfo = lfo;
      this.lfoGain = lfoGain;

      const freqs = [220, 277.18263, 329.62756, 440];
      const gains = [0.18, 0.12, 0.09, 0.05];
      for (let i = 0; i < freqs.length; i++) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = freqs[i];
        o.detune.value = (i - 1.5) * 5.5;

        const g = ctx.createGain();
        g.gain.value = gains[i];

        lfoGain.connect(o.detune);
        o.connect(g);
        g.connect(filter);
        o.start();
      }
      lfo.start();
    }

    _makeImpulse(ctx, seconds, decay) {
      const rate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(rate * seconds));
      const impulse = ctx.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          const t = i / length;
          const env = Math.pow(1 - t, decay);
          data[i] = (Math.random() * 2 - 1) * env;
        }
      }
      return impulse;
    }

    async setOn(on) {
      await this.ensure();
      const ctx = this.ctx;
      if (!ctx) return;

      if (ctx.state === "suspended") await ctx.resume();

      this.isOn = on;
      const now = ctx.currentTime;
      const target = on ? 0.18 : this.baseGain;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(target, now, 0.05);
    }

    setEnergy(e) {
      this.energy = clamp(e, 0, 1);
      if (!this.ctx || !this.filter || !this.master) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const freq = lerp(520, 3400, Math.pow(this.energy, 1.3));
      const q = lerp(0.8, 1.2, this.energy);
      this.filter.frequency.setTargetAtTime(freq, now, 0.04);
      this.filter.Q.setTargetAtTime(q, now, 0.04);
    }
  }

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const scene = document.getElementById("scene");
  const soundBtn = document.getElementById("soundBtn");
  const resetBtn = document.getElementById("resetBtn");

  if (!scene) return;

  scene.setAttribute("preserveAspectRatio", "none");

  const defs = createSvgEl("defs");
  const filterGlow = createSvgEl("filter", {
    id: "glow",
    x: "-40%",
    y: "-40%",
    width: "180%",
    height: "180%",
  });
  filterGlow.appendChild(createSvgEl("feGaussianBlur", { in: "SourceGraphic", stdDeviation: "2.6", result: "b" }));
  filterGlow.appendChild(createSvgEl("feColorMatrix", {
    in: "b",
    type: "matrix",
    values:
      "1 0 0 0 0  " +
      "0 1 0 0 0  " +
      "0 0 1 0 0  " +
      "0 0 0 0.45 0",
    result: "c",
  }));
  filterGlow.appendChild(createSvgEl("feMerge"));
  const merge = filterGlow.querySelector("feMerge");
  merge.appendChild(createSvgEl("feMergeNode", { in: "c" }));
  merge.appendChild(createSvgEl("feMergeNode", { in: "SourceGraphic" }));

  const filterSoft = createSvgEl("filter", {
    id: "soft",
    x: "-30%",
    y: "-30%",
    width: "160%",
    height: "160%",
  });
  filterSoft.appendChild(createSvgEl("feGaussianBlur", { stdDeviation: "0.8" }));

  defs.appendChild(filterGlow);
  defs.appendChild(filterSoft);
  scene.appendChild(defs);

  const layerBack = createSvgEl("g", { id: "back" });
  const layerMid = createSvgEl("g", { id: "mid" });
  const layerFront = createSvgEl("g", { id: "front" });
  scene.appendChild(layerBack);
  scene.appendChild(layerMid);
  scene.appendChild(layerFront);

  let W = 1000;
  let H = 700;
  function resize() {
    const r = scene.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    scene.setAttribute("viewBox", `0 0 ${W} ${H}`);
  }
  resize();
  window.addEventListener("resize", resize, { passive: true });

  const synth = new SoftSynth();
  let soundOn = false;

  function setSoundLabel() {
    soundBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
  }
  setSoundLabel();

  async function toggleSound() {
    soundOn = !soundOn;
    setSoundLabel();
    await synth.setOn(soundOn);
  }

  soundBtn?.addEventListener("click", () => void toggleSound());

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      void toggleSound();
    }
  });

  const pointer = { x: W * 0.5, y: H * 0.45, vx: 0, vy: 0, down: false, lastT: performance.now() };

  function onPointerMove(ev) {
    const r = scene.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    const now = performance.now();
    const dt = Math.max(8, now - pointer.lastT);
    pointer.vx = (x - pointer.x) / dt;
    pointer.vy = (y - pointer.y) / dt;
    pointer.x = x;
    pointer.y = y;
    pointer.lastT = now;
  }

  scene.addEventListener("pointermove", onPointerMove, { passive: true });
  scene.addEventListener("pointerdown", (ev) => {
    pointer.down = true;
    scene.setPointerCapture?.(ev.pointerId);
    onPointerMove(ev);
    dropLandmark(pointer.x, pointer.y);
  });
  scene.addEventListener("pointerup", () => {
    pointer.down = false;
  });
  scene.addEventListener("pointercancel", () => {
    pointer.down = false;
  });

  function windAt(x, y, t) {
    const cx = W * 0.52;
    const cy = H * 0.48;
    const dx = x - cx;
    const dy = y - cy;
    const d = hypot(dx, dy) + 1e-6;

    const swirl = 0.9 + 0.25 * Math.sin(t * 0.3);
    const wx0 = (-dy / d) * swirl;
    const wy0 = (dx / d) * swirl;

    const pdx = x - pointer.x;
    const pdy = y - pointer.y;
    const pd = hypot(pdx, pdy) + 1;
    const pull = clamp(220 / pd, 0, 2.2);
    const wx1 = (-pdx / pd) * pull;
    const wy1 = (-pdy / pd) * pull;

    const drift = 0.35 + 0.12 * Math.sin(t * 0.17) + 0.1 * Math.cos((x + y) * 0.006 + t * 0.09);
    const wx2 = drift;
    const wy2 = -0.06 + 0.08 * Math.sin(x * 0.003 + t * 0.12);

    return { x: wx0 + wx1 + wx2, y: wy0 + wy1 + wy2 };
  }

  class Island {
    constructor(opts) {
      this.x = opts.x;
      this.y = opts.y;
      this.r = opts.r;
      this.seed = opts.seed;
      this.h = opts.h;
      this.s = opts.s;
      this.l = opts.l;
      this.kind = opts.kind;
      this.phase = opts.phase;
      this.el = createSvgEl("g");
      this.rings = [];

      const ringCount = this.kind === "landmark" ? 3 : 5;
      for (let i = 0; i < ringCount; i++) {
        const p = createSvgEl("path", {
          fill: "none",
          stroke: `hsla(${this.h} ${this.s}% ${this.l}% / ${i === 0 ? 0.6 : 0.25})`,
          "stroke-width": (i === 0 ? 2.2 : 1.3).toString(),
          "vector-effect": "non-scaling-stroke",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        });
        if (i === 0) p.setAttribute("filter", "url(#glow)");
        p.style.opacity = String(1 - i * 0.14);
        this.el.appendChild(p);
        this.rings.push(p);
      }

      const core = createSvgEl("circle", {
        cx: this.x,
        cy: this.y,
        r: Math.max(2, this.r * 0.12).toFixed(2),
        fill: `hsla(${this.h} ${this.s}% ${Math.min(95, this.l + 18)}% / 0.55)`,
      });
      core.setAttribute("filter", "url(#soft)");
      this.core = core;
      this.el.appendChild(core);
    }

    update(t) {
      const tt = t + this.phase;
      for (let i = 0; i < this.rings.length; i++) {
        const rr = this.r * (0.85 + i * 0.18);
        const wobble = this.kind === "landmark" ? 0.18 : 0.24;
        const d = buildBlobPath(this.x, this.y, rr, tt, this.seed + i * 0.27, 34 - i * 3, wobble);
        this.rings[i].setAttribute("d", d);
        const dash = 4 + i * 1.5 + 2 * Math.sin(tt * 0.22 + i);
        const gap = 5 + i * 2.0 + 2 * Math.cos(tt * 0.19 - i);
        this.rings[i].setAttribute("stroke-dasharray", `${dash.toFixed(2)} ${gap.toFixed(2)}`);
      }
      this.core.setAttribute("cx", this.x.toFixed(2));
      this.core.setAttribute("cy", this.y.toFixed(2));
    }
  }

  class Floater {
    constructor(rng, palette) {
      this.x = rng() * W;
      this.y = rng() * H;
      this.vx = (rng() * 2 - 1) * 0.18;
      this.vy = (rng() * 2 - 1) * 0.18;
      this.life = rng() * 1000;
      this.r = 1.2 + rng() * 2.6;
      this.h = palette.h + (rng() * 2 - 1) * palette.hVar;
      this.s = palette.s + (rng() * 2 - 1) * 10;
      this.l = palette.l + (rng() * 2 - 1) * 12;
      this.alpha = 0.20 + rng() * 0.25;
      this.trail = [];
      this.trailMax = reduceMotion ? 6 : 12;

      this.el = createSvgEl("circle", {
        cx: this.x,
        cy: this.y,
        r: this.r.toFixed(2),
        fill: `hsla(${this.h} ${this.s}% ${this.l}% / ${this.alpha})`,
      });
      this.el.setAttribute("filter", "url(#soft)");

      this.trailEl = createSvgEl("path", {
        fill: "none",
        stroke: `hsla(${this.h} ${this.s}% ${this.l}% / ${this.alpha * 0.85})`,
        "stroke-width": "1.1",
        "vector-effect": "non-scaling-stroke",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      this.trailEl.style.opacity = "0.7";
    }

    step(t, dt) {
      const w = windAt(this.x, this.y, t);
      const speed = 16;
      this.vx = this.vx * 0.94 + w.x * 0.014 * speed;
      this.vy = this.vy * 0.94 + w.y * 0.014 * speed;

      const n =
        Math.sin((this.x + this.life) * 0.004 + t * 0.25) * 0.05 +
        Math.cos((this.y - this.life) * 0.003 + t * 0.18) * 0.05;
      this.vx += n;
      this.vy -= n * 0.7;

      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life += dt;

      if (this.x < -20) this.x = W + 20;
      if (this.x > W + 20) this.x = -20;
      if (this.y < -20) this.y = H + 20;
      if (this.y > H + 20) this.y = -20;

      this.trail.push([this.x, this.y]);
      if (this.trail.length > this.trailMax) this.trail.shift();

      this.el.setAttribute("cx", this.x.toFixed(2));
      this.el.setAttribute("cy", this.y.toFixed(2));

      if (this.trail.length >= 2) {
        let d = `M ${this.trail[0][0].toFixed(2)} ${this.trail[0][1].toFixed(2)}`;
        for (let i = 1; i < this.trail.length; i++) {
          const p = this.trail[i];
          d += ` L ${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
        }
        this.trailEl.setAttribute("d", d);
      }
    }
  }

  const rng = mulberry32(0x13572468 ^ Math.floor(Date.now() / 1000));
  const palettes = [
    { h: 18, s: 78, l: 58, hVar: 18 },
    { h: 205, s: 70, l: 55, hVar: 16 },
    { h: 278, s: 58, l: 62, hVar: 14 },
    { h: 140, s: 52, l: 56, hVar: 14 },
  ];

  let palette = palettes[Math.floor(rng() * palettes.length)];
  let islands = [];
  let floaters = [];

  function clearLayer(layer) {
    while (layer.firstChild) layer.removeChild(layer.firstChild);
  }

  function populate() {
    clearLayer(layerBack);
    clearLayer(layerMid);
    clearLayer(layerFront);
    islands = [];
    floaters = [];

    palette = palettes[Math.floor(rng() * palettes.length)];

    const count = reduceMotion ? 3 : 5;
    for (let i = 0; i < count; i++) {
      const ix = lerp(W * 0.22, W * 0.84, rng());
      const iy = lerp(H * 0.18, H * 0.84, rng());
      const ir = lerp(Math.min(W, H) * 0.07, Math.min(W, H) * 0.16, rng());
      const h = palette.h + (rng() * 2 - 1) * palette.hVar;
      const s = clamp(palette.s + (rng() * 2 - 1) * 10, 25, 95);
      const l = clamp(palette.l + (rng() * 2 - 1) * 10, 28, 85);
      const island = new Island({
        x: ix,
        y: iy,
        r: ir,
        seed: rng() * 10,
        h,
        s,
        l,
        kind: "island",
        phase: rng() * 10,
      });
      layerMid.appendChild(island.el);
      islands.push(island);
    }

    const floaterCount = reduceMotion ? 38 : 72;
    for (let i = 0; i < floaterCount; i++) {
      const p = palettes[(Math.floor(rng() * palettes.length) + i) % palettes.length];
      const f = new Floater(rng, p);
      layerBack.appendChild(f.trailEl);
      layerBack.appendChild(f.el);
      floaters.push(f);
    }
  }

  function dropLandmark(x, y) {
    const h = palette.h + (rng() * 2 - 1) * palette.hVar;
    const s = clamp(palette.s + (rng() * 2 - 1) * 12, 25, 95);
    const l = clamp(palette.l + 8 + (rng() * 2 - 1) * 10, 30, 90);
    const r = lerp(Math.min(W, H) * 0.035, Math.min(W, H) * 0.09, rng());
    const island = new Island({
      x,
      y,
      r,
      seed: rng() * 10,
      h,
      s,
      l,
      kind: "landmark",
      phase: rng() * 10,
    });
    layerFront.appendChild(island.el);
    islands.push(island);
    if (islands.length > 10) {
      const first = islands.shift();
      first?.el?.remove();
    }
  }

  resetBtn?.addEventListener("click", () => populate());

  function energyFromPointer() {
    const sp = hypot(pointer.vx, pointer.vy);
    const e = clamp(sp * 26, 0, 1);
    return e;
  }

  let last = performance.now();
  let acc = 0;

  function frame(now) {
    const dtMs = now - last;
    last = now;
    const dt = clamp(dtMs, 0, 33) / 16.6667;
    const t = now / 1000;

    const energy = energyFromPointer();
    synth.setEnergy(energy);

    if (reduceMotion) {
      acc += dtMs;
      if (acc < 50) {
        requestAnimationFrame(frame);
        return;
      }
      acc = 0;
    }

    for (const isl of islands) {
      const w = windAt(isl.x, isl.y, t);
      const drift = isl.kind === "landmark" ? 0.015 : 0.022;
      isl.x += w.x * drift;
      isl.y += w.y * drift;
      if (isl.x < -120) isl.x = W + 120;
      if (isl.x > W + 120) isl.x = -120;
      if (isl.y < -120) isl.y = H + 120;
      if (isl.y > H + 120) isl.y = -120;
      isl.update(t);
    }

    for (const f of floaters) f.step(t, dt);

    requestAnimationFrame(frame);
  }

  populate();
  requestAnimationFrame(frame);
})();

