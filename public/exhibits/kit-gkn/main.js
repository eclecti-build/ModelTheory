(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const ui = {
    btnHelp: $("#btnHelp"),
    help: $("#help"),
    btnAudio: $("#btnAudio"),
    btnReset: $("#btnReset"),
    toast: $("#toast"),
    vPoints: $("#vPoints"),
    vMode: $("#vMode"),
    vAudio: $("#vAudio"),
    vGrain: $("#vGrain"),
  };

  const STATE_KEY = "kit-gkn-state-v1";

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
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

  // Value noise, fast and tiny.
  function hash2(ix, iy, seed) {
    let h = ix * 374761393 + iy * 668265263 + seed * 1442695041;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function noise2(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = smoothstep(fx);
    const v = smoothstep(fy);

    const a = hash2(ix, iy, seed);
    const b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed);
    const d = hash2(ix + 1, iy + 1, seed);

    const ab = lerp(a, b, u);
    const cd = lerp(c, d, u);
    return lerp(ab, cd, v);
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function toast(msg, ms = 1400) {
    ui.toast.textContent = msg;
    ui.toast.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      ui.toast.hidden = true;
    }, ms);
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.on = false;
      this.master = null;
      this.oscA = null;
      this.oscB = null;
      this.filt = null;
      this.gain = null;
      this.lfo = null;
      this.lfoGain = null;
      this.startedAt = 0;
    }

    async enable() {
      if (this.on) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!this.ctx) this.ctx = new AC();

      if (this.ctx.state === "suspended") {
        try {
          await this.ctx.resume();
        } catch {
          return false;
        }
      }

      const t = this.ctx.currentTime;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0;
      this.master.connect(this.ctx.destination);

      this.filt = this.ctx.createBiquadFilter();
      this.filt.type = "lowpass";
      this.filt.frequency.value = 900;
      this.filt.Q.value = 0.8;
      this.filt.connect(this.master);

      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.0;
      this.gain.connect(this.filt);

      this.oscA = this.ctx.createOscillator();
      this.oscA.type = "sine";
      this.oscA.frequency.value = 140;
      this.oscA.connect(this.gain);

      this.oscB = this.ctx.createOscillator();
      this.oscB.type = "triangle";
      this.oscB.frequency.value = 220;
      this.oscB.detune.value = -6;
      this.oscB.connect(this.gain);

      this.lfo = this.ctx.createOscillator();
      this.lfo.type = "sine";
      this.lfo.frequency.value = 0.18;
      this.lfoGain = this.ctx.createGain();
      this.lfoGain.gain.value = 18;
      this.lfo.connect(this.lfoGain);
      this.lfoGain.connect(this.filt.frequency);

      this.oscA.start(t);
      this.oscB.start(t);
      this.lfo.start(t);

      this.master.gain.setTargetAtTime(0.22, t, 0.05);
      this.gain.gain.setTargetAtTime(0.05, t, 0.08);

      this.on = true;
      this.startedAt = performance.now();
      return true;
    }

    disable() {
      if (!this.on) return;
      const t = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(0.0, t, 0.04);
      this.gain.gain.setTargetAtTime(0.0, t, 0.04);
      setTimeout(() => {
        try {
          this.oscA?.stop();
          this.oscB?.stop();
          this.lfo?.stop();
        } catch {
          // ignore
        }
        this.oscA = this.oscB = this.lfo = null;
        this.master = this.gain = this.filt = this.lfoGain = null;
        this.on = false;
      }, 220);
    }

    update(speed01, complexity01) {
      if (!this.on || !this.ctx) return;
      const t = this.ctx.currentTime;
      const base = lerp(88, 210, clamp(complexity01, 0, 1));
      const bend = lerp(0, 150, clamp(speed01, 0, 1));
      const fA = base + bend;
      const fB = fA * 1.5;

      this.oscA.frequency.setTargetAtTime(fA, t, 0.06);
      this.oscB.frequency.setTargetAtTime(fB, t, 0.06);

      const cutoff = lerp(550, 3600, clamp(speed01, 0, 1));
      this.filt.frequency.setTargetAtTime(cutoff, t, 0.07);

      const g = lerp(0.02, 0.09, clamp(speed01, 0, 1));
      this.gain.gain.setTargetAtTime(g, t, 0.08);
    }
  }

  const audio = new AudioEngine();

  // Grain tile.
  const grain = (() => {
    const tile = document.createElement("canvas");
    const gctx = tile.getContext("2d", { alpha: true });
    tile.width = 220;
    tile.height = 220;

    const img = gctx.createImageData(tile.width, tile.height);
    const seed = ((Math.random() * 1e9) | 0) ^ 0x9e3779b9;
    const rnd = mulberry32(seed);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(rnd() * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(26 + rnd() * 24);
    }
    gctx.putImageData(img, 0, 0);

    return {
      tile,
      alpha: 0.18,
      pattern: null,
    };
  })();

  const sim = {
    w: 1,
    h: 1,
    dpr: Math.min(2, window.devicePixelRatio || 1),
    paused: false,
    useGrain: true,
    seed: (Math.random() * 1e9) | 0,
    rng: null,
    points: [],
    drag: {
      id: -1,
      ox: 0,
      oy: 0,
    },
    lastT: performance.now(),
    pointer: { x: 0, y: 0, down: false },
  };

  function resize() {
    const r = canvas.getBoundingClientRect();
    sim.dpr = Math.min(2, window.devicePixelRatio || 1);
    sim.w = Math.max(1, Math.floor(r.width * sim.dpr));
    sim.h = Math.max(1, Math.floor(r.height * sim.dpr));
    canvas.width = sim.w;
    canvas.height = sim.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  window.addEventListener("resize", resize, { passive: true });

  function defaultPoints() {
    const pts = [];
    const cx = sim.w * 0.5;
    const cy = sim.h * 0.52;
    const rad = Math.min(sim.w, sim.h) * 0.2;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const j = (i % 2) ? 0.85 : 1.0;
      const x = cx + Math.cos(a) * rad * j;
      const y = cy + Math.sin(a) * rad * j;
      pts.push(makePoint(x, y));
    }
    return pts;
  }

  function makePoint(x, y) {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      pin: false,
      born: performance.now(),
    };
  }

  function nearestPoint(px, py) {
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < sim.points.length; i++) {
      const p = sim.points[i];
      const d = dist2(px, py, p.x, p.y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return { idx: best, d2: bd };
  }

  function addPoint(px, py) {
    sim.points.push(makePoint(px, py));
    saveStateSoon();
  }

  function removeNearest(px, py) {
    if (sim.points.length === 0) return;
    const n = nearestPoint(px, py);
    if (n.idx < 0) return;
    const rr = 26 * sim.dpr;
    if (n.d2 > rr * rr) return;
    sim.points.splice(n.idx, 1);
    saveStateSoon();
  }

  function burst(px, py) {
    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = (18 + Math.random() * 46) * sim.dpr;
      const p = makePoint(px + Math.cos(a) * r, py + Math.sin(a) * r);
      p.vx += Math.cos(a) * (60 + Math.random() * 90) * sim.dpr;
      p.vy += Math.sin(a) * (60 + Math.random() * 90) * sim.dpr;
      sim.points.push(p);
    }
    saveStateSoon();
  }

  function toCanvasXY(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * sim.dpr;
    const y = (ev.clientY - r.top) * sim.dpr;
    return { x, y };
  }

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const { x, y } = toCanvasXY(ev);
      sim.pointer.down = true;
      sim.pointer.x = x;
      sim.pointer.y = y;

      if (ev.shiftKey) {
        removeNearest(x, y);
        return;
      }

      const n = nearestPoint(x, y);
      const rr = 24 * sim.dpr;
      if (n.idx >= 0 && n.d2 <= rr * rr) {
        sim.drag.id = n.idx;
        sim.drag.ox = sim.points[n.idx].x - x;
        sim.drag.oy = sim.points[n.idx].y - y;
        sim.points[n.idx].pin = true;
      } else {
        addPoint(x, y);
      }
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (ev) => {
      const { x, y } = toCanvasXY(ev);
      sim.pointer.x = x;
      sim.pointer.y = y;
      if (sim.drag.id >= 0) {
        const p = sim.points[sim.drag.id];
        p.x = x + sim.drag.ox;
        p.y = y + sim.drag.oy;
        p.vx *= 0.2;
        p.vy *= 0.2;
      }
    },
    { passive: true },
  );

  function endDrag() {
    if (sim.drag.id >= 0) {
      const p = sim.points[sim.drag.id];
      if (p) p.pin = false;
      sim.drag.id = -1;
      saveStateSoon();
    }
    sim.pointer.down = false;
  }

  canvas.addEventListener("pointerup", endDrag, { passive: true });
  canvas.addEventListener("pointercancel", endDrag, { passive: true });
  canvas.addEventListener("lostpointercapture", endDrag, { passive: true });

  canvas.addEventListener(
    "dblclick",
    (ev) => {
      const { x, y } = toCanvasXY(ev);
      burst(x, y);
      toast("Burst added.");
    },
    { passive: true },
  );

  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      0.5 *
      ((2 * p1) +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  }

  function knotPoint(t) {
    const pts = sim.points;
    const n = pts.length;
    if (n === 0) return { x: 0, y: 0 };
    if (n === 1) return { x: pts[0].x, y: pts[0].y };

    const s = t * n;
    const i1 = Math.floor(s) % n;
    const f = s - Math.floor(s);
    const i0 = (i1 - 1 + n) % n;
    const i2 = (i1 + 1) % n;
    const i3 = (i1 + 2) % n;

    const p0 = pts[i0];
    const p1 = pts[i1];
    const p2 = pts[i2];
    const p3 = pts[i3];

    return {
      x: catmullRom(p0.x, p1.x, p2.x, p3.x, f),
      y: catmullRom(p0.y, p1.y, p2.y, p3.y, f),
    };
  }

  function drawRibbon() {
    const n = sim.points.length;
    if (n < 2) return { avgSpeed: 0, length: 0 };

    const samples = clamp(n * 52, 120, 900);
    let prev = knotPoint(0);
    let length = 0;

    // Draw layered strokes for glow.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let layer = 0; layer < 3; layer++) {
      const a = 0.12 + layer * 0.08;
      const lw = (18 - layer * 5) * sim.dpr;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      for (let i = 1; i <= samples; i++) {
        const t = i / samples;
        const p = knotPoint(t);
        ctx.lineTo(p.x, p.y);
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        length += Math.hypot(dx, dy);
        prev = p;
      }
      ctx.closePath();
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowBlur = (24 + layer * 10) * sim.dpr;
      ctx.shadowColor = "rgba(120,210,255,0.28)";
      ctx.strokeStyle = `rgba(140,200,255,${a})`;
      ctx.stroke();
    }
    ctx.restore();

    // Core line.
    ctx.save();
    ctx.beginPath();
    const p0 = knotPoint(0);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      const p = knotPoint(t);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.lineWidth = 3.0 * sim.dpr;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowBlur = 10 * sim.dpr;
    ctx.shadowColor = "rgba(255,120,220,0.25)";
    ctx.strokeStyle = "rgba(255,255,255,0.82)";
    ctx.stroke();
    ctx.restore();

    // Points.
    for (let i = 0; i < n; i++) {
      const p = sim.points[i];
      const age = clamp((performance.now() - p.born) / 800, 0, 1);
      const r = (5 + 3 * (1 - age)) * sim.dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = p.pin ? "rgba(255,210,120,0.9)" : "rgba(180,210,255,0.72)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3 * sim.dpr, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1 * sim.dpr;
      ctx.stroke();
    }

    // Estimate speed from point velocities.
    let sp = 0;
    for (let i = 0; i < n; i++) {
      const p = sim.points[i];
      sp += Math.hypot(p.vx, p.vy);
    }
    const avgSpeed = sp / n;
    return { avgSpeed, length };
  }

  function drawGrain() {
    if (!sim.useGrain) return;
    ctx.save();
    const prev = ctx.globalCompositeOperation;
    try {
      ctx.globalCompositeOperation = "overlay";
    } catch {
      ctx.globalCompositeOperation = prev;
    }
    ctx.globalAlpha = grain.alpha;
    if (!grain.pattern) grain.pattern = ctx.createPattern(grain.tile, "repeat");
    ctx.fillStyle = grain.pattern;
    ctx.fillRect(0, 0, sim.w, sim.h);
    ctx.restore();
  }

  function step(dt, tNow) {
    const pts = sim.points;
    if (pts.length === 0) return;

    const s = Math.min(sim.w, sim.h);
    const fieldScale = Math.max(140, s * 0.22) / sim.dpr;
    const damp = 0.96;
    const force = 140 * sim.dpr;
    const edge = 18 * sim.dpr;

    const time = tNow * 0.00013;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p.pin) continue;

      const nx = (p.x / sim.dpr) / fieldScale;
      const ny = (p.y / sim.dpr) / fieldScale;

      const a = noise2(nx + time, ny - time * 0.7, sim.seed);
      const b = noise2(nx - time * 0.6, ny + time * 0.9, sim.seed ^ 0x51ed270b);
      const ang = (a * 0.75 + b * 0.25) * Math.PI * 2;

      const ax = Math.cos(ang) * force;
      const ay = Math.sin(ang) * force;

      p.vx = (p.vx + ax * dt) * damp;
      p.vy = (p.vy + ay * dt) * damp;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Soft bounds.
      if (p.x < edge) p.vx += (edge - p.x) * 0.7;
      if (p.x > sim.w - edge) p.vx -= (p.x - (sim.w - edge)) * 0.7;
      if (p.y < edge) p.vy += (edge - p.y) * 0.7;
      if (p.y > sim.h - edge) p.vy -= (p.y - (sim.h - edge)) * 0.7;
    }
  }

  function render() {
    const now = performance.now();
    const dt = clamp((now - sim.lastT) / 1000, 0, 0.033);
    sim.lastT = now;

    // Background with trails.
    if (!sim.paused) {
      ctx.fillStyle = "rgba(7,10,16,0.16)";
      ctx.fillRect(0, 0, sim.w, sim.h);
      step(dt, now);
    } else {
      ctx.fillStyle = "rgba(7,10,16,0.06)";
      ctx.fillRect(0, 0, sim.w, sim.h);
    }

    const info = drawRibbon();
    drawGrain();

    const pts = sim.points.length;
    ui.vPoints.textContent = String(pts);
    ui.vMode.textContent = sim.drag.id >= 0 ? "drag" : "place";
    ui.vAudio.textContent = audio.on ? "on" : "off";
    ui.vGrain.textContent = sim.useGrain ? "on" : "off";

    if (audio.on) {
      const speed01 = clamp(info.avgSpeed / (340 * sim.dpr), 0, 1);
      const complexity01 = clamp((pts - 2) / 10, 0, 1);
      audio.update(speed01, complexity01);
    }

    requestAnimationFrame(render);
  }

  function reset(all = true) {
    sim.seed = (Math.random() * 1e9) | 0;
    sim.rng = mulberry32(sim.seed ^ 0xa5a5a5a5);
    if (all) sim.points = defaultPoints();
    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, sim.w, sim.h);
    saveStateSoon(true);
  }

  // Persist state.
  let saveTimer = 0;
  function saveStateSoon(immediate = false) {
    clearTimeout(saveTimer);
    const delay = immediate ? 0 : 220;
    saveTimer = setTimeout(saveState, delay);
  }

  function saveState() {
    try {
      const pts = sim.points.map((p) => ({
        x: p.x / sim.w,
        y: p.y / sim.h,
        vx: p.vx / sim.w,
        vy: p.vy / sim.h,
      }));
      const payload = {
        seed: sim.seed,
        useGrain: sim.useGrain,
        pts,
      };
      localStorage.setItem(STATE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.pts)) return false;
      sim.seed = typeof s.seed === "number" ? s.seed : sim.seed;
      sim.useGrain = typeof s.useGrain === "boolean" ? s.useGrain : sim.useGrain;
      sim.points = s.pts
        .filter((q) => typeof q.x === "number" && typeof q.y === "number")
        .slice(0, 40)
        .map((q) => {
          const p = makePoint(clamp(q.x, 0, 1) * sim.w, clamp(q.y, 0, 1) * sim.h);
          p.vx = (typeof q.vx === "number" ? q.vx : 0) * sim.w;
          p.vy = (typeof q.vy === "number" ? q.vy : 0) * sim.h;
          return p;
        });
      if (sim.points.length < 2) sim.points = defaultPoints();
      return true;
    } catch {
      return false;
    }
  }

  // UI actions.
  ui.btnHelp.addEventListener("click", () => {
    const open = ui.help.hidden;
    ui.help.hidden = !open;
    ui.btnHelp.setAttribute("aria-expanded", open ? "true" : "false");
  });

  ui.btnReset.addEventListener("click", () => {
    sim.points = defaultPoints();
    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, sim.w, sim.h);
    saveStateSoon(true);
    toast("Reset.");
  });

  ui.btnAudio.addEventListener("click", async () => {
    if (audio.on) {
      audio.disable();
      ui.btnAudio.textContent = "Enable audio";
      toast("Audio off.");
      return;
    }
    const ok = await audio.enable();
    if (!ok) {
      toast("Audio not available here.");
      return;
    }
    ui.btnAudio.textContent = "Disable audio";
    toast("Audio on.");
  });

  // Keys.
  window.addEventListener("keydown", async (ev) => {
    if (ev.key === " " || ev.code === "Space") {
      ev.preventDefault();
      sim.paused = !sim.paused;
      toast(sim.paused ? "Paused." : "Unpaused.");
      return;
    }
    const k = String(ev.key || "").toLowerCase();
    if (k === "r") {
      sim.points = defaultPoints();
      ctx.fillStyle = "#070a10";
      ctx.fillRect(0, 0, sim.w, sim.h);
      saveStateSoon(true);
      toast("Reset.");
      return;
    }
    if (k === "g") {
      sim.useGrain = !sim.useGrain;
      saveStateSoon();
      toast(sim.useGrain ? "Grain on." : "Grain off.");
      return;
    }
    if (k === "a") {
      if (audio.on) {
        audio.disable();
        ui.btnAudio.textContent = "Enable audio";
        toast("Audio off.");
      } else {
        const ok = await audio.enable();
        if (ok) {
          ui.btnAudio.textContent = "Disable audio";
          toast("Audio on.");
        } else {
          toast("Audio not available here.");
        }
      }
    }
  });

  // Boot.
  resize();
  ctx.fillStyle = "#070a10";
  ctx.fillRect(0, 0, sim.w, sim.h);
  const loaded = loadState();
  if (!loaded) sim.points = defaultPoints();
  sim.rng = mulberry32(sim.seed ^ 0xa5a5a5a5);

  toast("Click to place points. Help has more.");
  requestAnimationFrame(render);

  window.addEventListener(
    "pagehide",
    () => {
      saveState();
      audio.disable();
    },
    { passive: true },
  );
})();
