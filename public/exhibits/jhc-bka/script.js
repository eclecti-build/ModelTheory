(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const soundBtn = $("#soundBtn");
  const helpBtn = $("#helpBtn");
  const help = $("#help");

  if (!canvas || !canvas.getContext) {
    const msg = document.createElement("div");
    msg.className = "noscript";
    msg.textContent = "Canvas is not available in this browser.";
    document.body.appendChild(msg);
    return;
  }

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    t: 0,
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    pointer: { x: 0, y: 0, vx: 0, vy: 0, active: false, lastX: 0, lastY: 0 },
    axioms: [],
    particles: [],
    field: {
      cols: 0,
      rows: 0,
      vec: null, // Float32Array [x0,y0,x1,y1,...]
      updatedAt: 0,
      workerOk: false,
      worker: null,
      pending: false,
      lastSentAt: 0,
    },
  };

  // ---------- Worker-driven field ----------
  function computeGridSize() {
    const px = Math.max(1, state.w * state.h);
    const base = clamp(Math.floor(Math.sqrt(px) / 12), 56, 120);
    const cols = base;
    const rows = clamp(Math.floor((base * state.h) / Math.max(1, state.w)), 38, 92);
    return { cols, rows };
  }

  function tryStartWorker() {
    if (!("Worker" in window)) return;
    try {
      const w = new Worker("./field-worker.js");
      w.onmessage = (ev) => {
        const data = ev.data;
        if (!data || data.type !== "field") return;
        if (typeof data.cols !== "number" || typeof data.rows !== "number") return;
        if (!data.buffer) return;
        const arr = new Float32Array(data.buffer);
        state.field.cols = data.cols;
        state.field.rows = data.rows;
        state.field.vec = arr;
        state.field.updatedAt = performance.now();
        state.field.pending = false;
      };
      w.onerror = () => {
        state.field.workerOk = false;
        state.field.worker = null;
      };
      state.field.worker = w;
      state.field.workerOk = true;
    } catch {
      state.field.workerOk = false;
      state.field.worker = null;
    }
  }

  function stopWorker() {
    if (state.field.worker) {
      try {
        state.field.worker.terminate();
      } catch {}
    }
    state.field.worker = null;
    state.field.workerOk = false;
    state.field.pending = false;
  }

  function sendFieldTick() {
    if (!state.field.workerOk || !state.field.worker) return;
    if (state.field.pending) return;

    const now = performance.now();
    const interval = state.reducedMotion ? 140 : 80;
    if (now - state.field.lastSentAt < interval) return;
    state.field.lastSentAt = now;
    state.field.pending = true;

    const { cols, rows } = computeGridSize();
    const axioms = state.axioms.map((a) => ({ x: a.x, y: a.y, age: a.age, life: a.life }));
    const msg = {
      type: "tick",
      w: state.w,
      h: state.h,
      cols,
      rows,
      t: state.t,
      pointer: { x: state.pointer.x, y: state.pointer.y, active: state.pointer.active },
      axioms,
    };
    try {
      state.field.worker.postMessage(msg);
    } catch {
      state.field.pending = false;
    }
  }

  function sampleField(x, y) {
    const F = state.field;
    if (F.vec && F.cols > 1 && F.rows > 1) {
      const u = clamp(x / Math.max(1, state.w), 0, 1) * (F.cols - 1);
      const v = clamp(y / Math.max(1, state.h), 0, 1) * (F.rows - 1);
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const x1 = Math.min(F.cols - 1, x0 + 1);
      const y1 = Math.min(F.rows - 1, y0 + 1);
      const tx = u - x0;
      const ty = v - y0;

      const idx = (xi, yi) => (yi * F.cols + xi) * 2;
      const i00 = idx(x0, y0);
      const i10 = idx(x1, y0);
      const i01 = idx(x0, y1);
      const i11 = idx(x1, y1);

      const vx00 = F.vec[i00];
      const vy00 = F.vec[i00 + 1];
      const vx10 = F.vec[i10];
      const vy10 = F.vec[i10 + 1];
      const vx01 = F.vec[i01];
      const vy01 = F.vec[i01 + 1];
      const vx11 = F.vec[i11];
      const vy11 = F.vec[i11 + 1];

      const vx0 = lerp(vx00, vx10, tx);
      const vy0 = lerp(vy00, vy10, tx);
      const vx1 = lerp(vx01, vx11, tx);
      const vy1 = lerp(vy01, vy11, tx);
      return { x: lerp(vx0, vx1, ty), y: lerp(vy0, vy1, ty) };
    }

    // Fallback field if worker is unavailable.
    const nx = x / Math.max(1, state.w);
    const ny = y / Math.max(1, state.h);
    const t = state.t;
    const a = Math.sin((nx * 2.9 + ny * 1.4) * Math.PI * 2 + t * 0.18);
    const b = Math.cos((nx * 1.2 - ny * 2.6) * Math.PI * 2 - t * 0.14);
    let fx = a * 0.9 + b * 0.6;
    let fy = b * 0.9 - a * 0.6;

    if (state.pointer.active) {
      const dx = x - state.pointer.x;
      const dy = y - state.pointer.y;
      const r2 = dx * dx + dy * dy + 1400;
      const inv = 1 / r2;
      const swirl = 56000 * inv;
      const pull = 22000 * inv;
      fx += (-dy * swirl - dx * pull) / 520;
      fy += (dx * swirl - dy * pull) / 520;
    }

    for (let i = 0; i < state.axioms.length; i++) {
      const a0 = state.axioms[i];
      const dx = x - a0.x;
      const dy = y - a0.y;
      const d = Math.hypot(dx, dy);
      const r = a0.age;
      const w = 40;
      const band = Math.abs(d - r);
      if (band < w) {
        const k = (1 - band / w) * (0.9 * a0.life);
        const ndx = dx / (d + 1e-6);
        const ndy = dy / (d + 1e-6);
        fx += ndx * k;
        fy += ndy * k;
      }
    }

    return { x: fx, y: fy };
  }

  // ---------- Particles ----------
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnParticles() {
    const area = state.w * state.h;
    const base = state.reducedMotion ? 16000 : 9000;
    const target = clamp(Math.floor(area / base), 50, state.reducedMotion ? 150 : 260);
    state.particles.length = 0;
    for (let i = 0; i < target; i++) {
      const hue = (195 + (i * 11) % 120) % 360;
      state.particles.push({
        x: Math.random() * state.w,
        y: Math.random() * state.h,
        vx: 0,
        vy: 0,
        hue,
        ink: 0.35 + Math.random() * 0.55,
        size: 0.9 + Math.random() * 1.9,
        bias: Math.random() * 2 - 1,
      });
    }
  }

  function addAxiom(x, y) {
    const base = Math.min(state.w, state.h);
    state.axioms.push({
      x,
      y,
      age: 0,
      v: 560 + base * 0.12,
      life: 1,
    });
    if (state.axioms.length > 7) state.axioms.shift();
    audio.chime(x, y);
  }

  function step(dt) {
    state.t = (performance.now() - state.t0) / 1000;
    sendFieldTick();

    const drag = state.reducedMotion ? 0.9 : 0.86;
    const accel = state.reducedMotion ? 92 : 120;

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const f = sampleField(p.x, p.y);

      const jitter = 0.06 * p.bias;
      p.vx = p.vx * drag + (f.x + jitter) * accel * dt;
      p.vy = p.vy * drag + (f.y - jitter) * accel * dt;

      const sp = Math.hypot(p.vx, p.vy);
      const cap = state.reducedMotion ? 240 : 320;
      if (sp > cap) {
        p.vx = (p.vx / sp) * cap;
        p.vy = (p.vy / sp) * cap;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < -10) p.x = state.w + 10;
      if (p.x > state.w + 10) p.x = -10;
      if (p.y < -10) p.y = state.h + 10;
      if (p.y > state.h + 10) p.y = -10;

      // Near axioms, shift hue slightly.
      for (let j = 0; j < state.axioms.length; j++) {
        const a0 = state.axioms[j];
        const d = Math.hypot(p.x - a0.x, p.y - a0.y);
        if (d < 90) {
          p.hue = (p.hue + (1 - d / 90) * 0.8) % 360;
          break;
        }
      }
    }

    for (let i = state.axioms.length - 1; i >= 0; i--) {
      const a0 = state.axioms[i];
      a0.age += a0.v * dt;
      a0.life = clamp(a0.life - dt * 0.44, 0, 1);
      if (a0.life <= 0 || a0.age > Math.hypot(state.w, state.h) * 1.2) {
        state.axioms.splice(i, 1);
      }
    }

    audio.update(dt);
  }

  function draw() {
    const fade = state.reducedMotion ? 0.17 : 0.055;
    ctx.fillStyle = `rgba(7, 10, 16, ${fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    // Axioms as rings plus a soft core.
    for (let i = 0; i < state.axioms.length; i++) {
      const a0 = state.axioms[i];
      const a = a0.life;
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = `rgba(170, 220, 255, ${0.18 * a})`;
      ctx.beginPath();
      ctx.arc(a0.x, a0.y, a0.age, 0, Math.PI * 2);
      ctx.stroke();

      const r = 18;
      const g = ctx.createRadialGradient(a0.x, a0.y, 0, a0.x, a0.y, r);
      g.addColorStop(0, `rgba(180, 120, 255, ${0.18 * a})`);
      g.addColorStop(1, "rgba(180, 120, 255, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(a0.x, a0.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particle strokes.
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const sp = Math.hypot(p.vx, p.vy);
      const a = clamp((sp / 260) * p.ink, 0.06, 0.6);
      const len = clamp(sp * 0.022, 2, state.reducedMotion ? 10 : 18);
      const ang = Math.atan2(p.vy, p.vx);
      const x2 = p.x - Math.cos(ang) * len;
      const y2 = p.y - Math.sin(ang) * len;

      ctx.strokeStyle = `hsla(${p.hue}, 92%, 72%, ${a})`;
      ctx.lineWidth = p.size;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    if (state.pointer.active) {
      const p = state.pointer;
      const r = 24;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, "rgba(220, 245, 255, 0.10)");
      g.addColorStop(1, "rgba(220, 245, 255, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- Optional audio ----------
  const audio = (() => {
    let enabled = false;
    let ctxA = null;
    let master = null;
    let filter = null;
    let pad = null;
    let noise = null;
    let lfo = null;
    let lfoGain = null;
    let lastChimeAt = 0;

    function canAudio() {
      return typeof window.AudioContext === "function" || typeof window.webkitAudioContext === "function";
    }

    function ensure() {
      if (!canAudio()) return false;
      if (ctxA) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      ctxA = new AC();

      master = ctxA.createGain();
      master.gain.value = 0.0001;
      master.connect(ctxA.destination);

      filter = ctxA.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 650;
      filter.Q.value = 0.9;
      filter.connect(master);

      // Quiet noise bed.
      const bufLen = Math.floor(ctxA.sampleRate * 1.0);
      const buf = ctxA.createBuffer(1, bufLen, ctxA.sampleRate);
      const ch = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        ch[i] = last * 0.35;
      }
      const src = ctxA.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const ng = ctxA.createGain();
      ng.gain.value = 0.0;
      src.connect(ng);
      ng.connect(filter);
      src.start();
      noise = { src, g: ng };

      lfo = ctxA.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.09;
      lfoGain = ctxA.createGain();
      lfoGain.gain.value = 16;
      lfo.connect(lfoGain);

      pad = [];
      const baseFreqs = [98, 147, 196];
      for (let i = 0; i < baseFreqs.length; i++) {
        const o = ctxA.createOscillator();
        o.type = i === 1 ? "triangle" : "sine";
        o.frequency.value = baseFreqs[i];
        lfoGain.connect(o.frequency);
        const g = ctxA.createGain();
        g.gain.value = 0;
        o.connect(g);
        g.connect(filter);
        o.start();
        pad.push({ o, g, base: baseFreqs[i] });
      }
      lfo.start();
      return true;
    }

    function updateButton() {
      if (!soundBtn) return;
      soundBtn.textContent = `Sound: ${enabled ? "on" : "off"}`;
      soundBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
    }

    function setEnabled(next, fromGesture) {
      enabled = !!next;
      if (!enabled) {
        try {
          ctxA && ctxA.suspend();
        } catch {}
        updateButton();
        return;
      }
      if (!ensure()) {
        enabled = false;
        updateButton();
        return;
      }
      try {
        fromGesture ? ctxA.resume() : ctxA.resume();
      } catch {}
      updateButton();
    }

    function toggle(fromGesture = false) {
      setEnabled(!enabled, fromGesture);
      try {
        localStorage.setItem("jhc-bka:sound", enabled ? "on" : "off");
      } catch {}
    }

    function initFromStorage() {
      let pref = "off";
      try {
        pref = localStorage.getItem("jhc-bka:sound") || "off";
      } catch {}
      setEnabled(pref === "on", false);
    }

    function update() {
      if (!enabled || !ctxA || !master || !pad || !noise) return;
      const now = ctxA.currentTime;
      const ptr = state.pointer;
      const speed = Math.hypot(ptr.vx, ptr.vy);
      const motion = clamp(speed / 1400, 0, 1);
      const presence = ptr.active ? 1 : 0;
      const pop = clamp(1 - (performance.now() - lastChimeAt) / 700, 0, 1);

      master.gain.setTargetAtTime((0.02 + 0.06 * motion + 0.05 * pop) * 0.35, now, 0.12);
      filter.frequency.setTargetAtTime(520 + 1700 * motion + 800 * presence + 900 * pop, now, 0.09);
      noise.g.gain.setTargetAtTime(0.005 + 0.02 * motion, now, 0.25);

      const x = clamp(ptr.x / Math.max(1, state.w), 0, 1);
      const y = clamp(ptr.y / Math.max(1, state.h), 0, 1);
      for (let i = 0; i < pad.length; i++) {
        const v = pad[i];
        const det = (x - 0.5) * 1.7 + (i - 1) * 0.7;
        v.o.frequency.setTargetAtTime(v.base * (1 + det / 100), now, 0.16);
        const base = 0.010 + i * 0.004;
        const wob = (0.5 + 0.5 * Math.sin(state.t * (0.42 + i * 0.17) + y * 2.2)) * 0.012;
        v.g.gain.setTargetAtTime(base + wob + 0.01 * pop, now, 0.22);
      }
    }

    function chime(x, y) {
      lastChimeAt = performance.now();
      if (!enabled || !ctxA) return;
      const now = ctxA.currentTime;
      const o = ctxA.createOscillator();
      const g = ctxA.createGain();
      o.type = "sine";
      const nx = clamp(x / Math.max(1, state.w), 0, 1);
      const ny = clamp(y / Math.max(1, state.h), 0, 1);
      const f = 420 + nx * 520 + (1 - ny) * 140;
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      o.connect(g);
      g.connect(filter);
      o.start(now);
      o.stop(now + 0.26);
    }

    return { canAudio, toggle, initFromStorage, update, chime };
  })();

  // ---------- UI ----------
  function setHelp(open) {
    const isOpen = !!open;
    if (!help) return;
    help.hidden = !isOpen;
    if (helpBtn) helpBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }

  function toggleHelp() {
    if (!help) return;
    setHelp(help.hidden);
  }

  function bindUI() {
    if (helpBtn) helpBtn.addEventListener("click", () => toggleHelp());
    if (help) {
      help.addEventListener("pointerdown", (e) => {
        const card = help.querySelector(".help__card");
        if (card && !card.contains(e.target)) setHelp(false);
      });
    }

    if (soundBtn) {
      soundBtn.addEventListener("click", () => audio.toggle(true));
      if (!audio.canAudio()) {
        soundBtn.disabled = true;
        soundBtn.textContent = "Sound: unavailable";
      }
    }

    window.addEventListener("keydown", (e) => {
      if (e.key === "h" || e.key === "H") toggleHelp();
      else if (e.key === "m" || e.key === "M") {
        if (soundBtn && !soundBtn.disabled) audio.toggle(true);
      } else if (e.key === "Escape") setHelp(false);
    });
  }

  // ---------- Pointer ----------
  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (state.w / Math.max(1, rect.width));
    const y = (e.clientY - rect.top) * (state.h / Math.max(1, rect.height));
    const p = state.pointer;
    if (!p.active) {
      p.lastX = x;
      p.lastY = y;
      p.vx = 0;
      p.vy = 0;
    } else {
      const dx = x - p.lastX;
      const dy = y - p.lastY;
      p.vx = lerp(p.vx, dx * 60, 0.22);
      p.vy = lerp(p.vy, dy * 60, 0.22);
      p.lastX = x;
      p.lastY = y;
    }
    p.x = x;
    p.y = y;
    p.active = true;
  }

  function bindPointer() {
    canvas.addEventListener(
      "pointermove",
      (e) => setPointerFromEvent(e),
      { passive: true },
    );

    canvas.addEventListener("pointerdown", (e) => {
      setPointerFromEvent(e);
      addAxiom(state.pointer.x, state.pointer.y);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    });

    canvas.addEventListener(
      "pointerleave",
      () => {
        state.pointer.active = false;
      },
      { passive: true },
    );
  }

  // ---------- Loop ----------
  let last = performance.now();
  function frame(now) {
    const dtRaw = (now - last) / 1000;
    last = now;
    const dt = clamp(dtRaw, 0, 1 / 20);
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function init() {
    resize();
    spawnParticles();
    bindPointer();
    bindUI();
    audio.initFromStorage();
    tryStartWorker();

    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, state.w, state.h);
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => {
    resize();
    spawnParticles();
    stopWorker();
    tryStartWorker();
  });

  init();
})();
