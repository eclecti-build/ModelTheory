(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const resetBtn = document.getElementById("resetBtn");
  const seedBtn = document.getElementById("seedBtn");
  const soundBtn = document.getElementById("soundBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const qualitySel = document.getElementById("quality");
  const trailRange = document.getElementById("trail");
  const ui = document.getElementById("ui");
  const panel = document.getElementById("panel");
  const statusEl = document.getElementById("status");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) {
    statusEl.textContent = "Canvas not available.";
    return;
  }

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    last: performance.now(),
    paused: false,
    uiHidden: false,
    seed: 0,
    pointer: { x: 0, y: 0, vx: 0, vy: 0, down: false, inside: false },
    worker: null,
    inFlight: false,
    fallback: null,
    segments: null,
    segCount: 0,
    trail: 0.75,
    quality: "med",
    count: 5200,
    fpsSmoothed: 60,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newSeed() {
    const base = (Math.random() * 0xffffffff) >>> 0;
    state.seed = base;
  }

  function setQuality(q) {
    state.quality = q;
    state.count = q === "low" ? 2600 : q === "high" ? 9200 : 5200;
    postToWorker({ type: "setCount", count: state.count });
    if (state.fallback) initFallback(state.count);
    flashStatus(`Quality set to ${q}.`);
  }

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = "#07080c";
    ctx.fillRect(0, 0, w, h);
    postToWorker({ type: "resize", w, h });
    if (state.fallback) {
      state.fallback.w = w;
      state.fallback.h = h;
    }
  }

  function postToWorker(msg, transfer) {
    if (!state.worker) return;
    try {
      if (transfer) state.worker.postMessage(msg, transfer);
      else state.worker.postMessage(msg);
    } catch (e) {
      // ignore
    }
  }

  function initFallback(targetCount) {
    const count = Math.max(600, Math.min(5200, targetCount | 0));
    const rng = mulberry32((state.seed ^ 0xa5a5a5a5) >>> 0);
    const x = new Float32Array(count);
    const y = new Float32Array(count);
    const life = new Float32Array(count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      x[i] = rng() * state.w;
      y[i] = rng() * state.h;
      life[i] = 900 + rng() * 5200;
      phase[i] = rng() * Math.PI * 2;
    }

    state.fallback = { w: state.w, h: state.h, count, x, y, life, phase };
    state.segments = new Float32Array(count * 5);
    state.segCount = count;
  }

  function fieldAngle(x, y, t) {
    const a =
      Math.sin(x * 0.008 + t * 0.0011) +
      0.7 * Math.cos(y * 0.007 - t * 0.0013) +
      0.25 * Math.sin((x + y) * 0.003 + t * 0.0007);
    const b =
      Math.cos(x * 0.006 - t * 0.001) -
      0.9 * Math.sin(y * 0.009 + t * 0.0009) +
      0.2 * Math.cos((x - y) * 0.004 - t * 0.0006);
    return Math.atan2(a, b);
  }

  function stepFallback(tMs, dtMs) {
    if (!state.fallback) initFallback(state.count);
    const F = state.fallback;
    const dt = clamp(dtMs, 2, 40);
    const t = tMs;

    const px = state.pointer.x;
    const py = state.pointer.y;
    const inside = state.pointer.inside;
    const down = state.pointer.down;
    const speed = Math.hypot(state.pointer.vx, state.pointer.vy);
    const energy = clamp(speed * 130, 0, 1);

    const base = 0.08 + 0.14 * energy;
    const pull = down ? 0.75 : 0.18;
    const swirl = down ? 1.05 : 0.55;

    const segs = state.segments;
    const w = Math.max(1, F.w);
    const h = Math.max(1, F.h);

    for (let i = 0; i < F.count; i++) {
      let x0 = F.x[i];
      let y0 = F.y[i];

      const ang = fieldAngle(x0, y0, t);
      let vx = Math.cos(ang);
      let vy = Math.sin(ang);

      if (inside) {
        const dx = px - x0;
        const dy = py - y0;
        const d2 = dx * dx + dy * dy + 160;
        const inv = 1 / Math.sqrt(d2);
        const ax = dx * inv;
        const ay = dy * inv;
        const rx = -ay;
        const ry = ax;
        vx = vx * 0.78 + ax * pull + rx * swirl;
        vy = vy * 0.78 + ay * pull + ry * swirl;
      }

      const vlen = Math.hypot(vx, vy) || 1;
      vx /= vlen;
      vy /= vlen;

      const ph = F.phase[i] + t * 0.001;
      const wobble = 0.7 + 0.3 * Math.sin(ph + (x0 + y0) * 0.002);
      const sp = base * wobble * dt * 3.2;

      let x1 = x0 + vx * sp;
      let y1 = y0 + vy * sp;

      if (x1 < 0) x1 += w;
      else if (x1 >= w) x1 -= w;
      if (y1 < 0) y1 += h;
      else if (y1 >= h) y1 -= h;

      F.x[i] = x1;
      F.y[i] = y1;

      F.life[i] -= dt;
      if (F.life[i] <= 0) {
        const rng = mulberry32(((state.seed + i * 1013) ^ 0x3c6ef372) >>> 0);
        const spread = down ? 120 : 260;
        const sx = inside ? px + (rng() - 0.5) * spread : rng() * w;
        const sy = inside ? py + (rng() - 0.5) * spread : rng() * h;
        F.x[i] = (sx % w + w) % w;
        F.y[i] = (sy % h + h) % h;
        F.life[i] = 900 + rng() * 5200;
        x0 = F.x[i];
        y0 = F.y[i];
        x1 = x0;
        y1 = y0;
      }

      const inten =
        0.15 +
        0.5 * energy +
        0.35 * Math.abs(Math.sin(ang * 1.3 + ph)) +
        (down ? 0.12 : 0);

      const o = i * 5;
      segs[o + 0] = x0;
      segs[o + 1] = y0;
      segs[o + 2] = x1;
      segs[o + 3] = y1;
      segs[o + 4] = inten;
    }
  }

  function initWorker() {
    newSeed();
    let worker;
    try {
      worker = new Worker("./worker.js");
    } catch {
      flashStatus("Worker not available. Using simple mode.");
      state.worker = null;
      initFallback(state.count);
      return;
    }

    state.worker = worker;

    worker.onmessage = (ev) => {
      const data = ev.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "frame") {
        state.inFlight = false;
        state.segCount = data.segCount || 0;
        state.segments = data.buffer ? new Float32Array(data.buffer) : null;
      } else if (data.type === "info") {
        if (typeof data.text === "string") flashStatus(data.text);
      }
    };

    worker.onerror = () => {
      flashStatus("Worker error. Using simple mode.");
      state.worker = null;
      state.inFlight = false;
      initFallback(state.count);
    };

    const rng = mulberry32(state.seed);
    const salt = Math.floor(rng() * 1e9);
    postToWorker({
      type: "init",
      w: state.w,
      h: state.h,
      seed: (state.seed ^ salt) >>> 0,
      count: state.count,
    });
  }

  function flashStatus(text) {
    statusEl.textContent = text;
    statusEl.dataset.t = String(performance.now());
  }

  function updateStatus(dtMs) {
    const fps = 1000 / Math.max(1, dtMs);
    state.fpsSmoothed = state.fpsSmoothed * 0.92 + fps * 0.08;
    const since = performance.now() - Number(statusEl.dataset.t || "0");
    if (since > 2200 && !state.uiHidden) {
      statusEl.textContent = `Seed ${state.seed >>> 0} · ${state.count} lines · ${Math.round(
        state.fpsSmoothed
      )} fps`;
    }
  }

  let lastMoveT = performance.now();
  let lastMoveX = 0;
  let lastMoveY = 0;
  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp(ev.clientX - rect.left, 0, rect.width);
    const y = clamp(ev.clientY - rect.top, 0, rect.height);
    const now = performance.now();
    const dt = Math.max(1, now - lastMoveT);
    const vx = (x - lastMoveX) / dt;
    const vy = (y - lastMoveY) / dt;
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.vx = vx;
    state.pointer.vy = vy;
    state.pointer.inside = true;
    lastMoveT = now;
    lastMoveX = x;
    lastMoveY = y;
  }

  function onPointerDown() {
    state.pointer.down = true;
  }

  function onPointerUp() {
    state.pointer.down = false;
  }

  function onPointerLeave() {
    state.pointer.inside = false;
    state.pointer.down = false;
  }

  function togglePause(force) {
    state.paused = typeof force === "boolean" ? force : !state.paused;
    pauseBtn.setAttribute("aria-pressed", state.paused ? "true" : "false");
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    flashStatus(state.paused ? "Paused." : "Running.");
  }

  function toggleUi() {
    state.uiHidden = !state.uiHidden;
    if (state.uiHidden) {
      panel.classList.add("hidden");
      statusEl.classList.add("hidden");
      ui.querySelector("#top").classList.add("hidden");
    } else {
      panel.classList.remove("hidden");
      statusEl.classList.remove("hidden");
      ui.querySelector("#top").classList.remove("hidden");
    }
  }

  const audio = {
    on: false,
    ctx: null,
    master: null,
    oscA: null,
    oscB: null,
    filt: null,
    delay: null,
    fb: null,
    lastTarget: 0,
  };

  function ensureAudio() {
    if (audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;

    const aCtx = new AC();
    const master = aCtx.createGain();
    master.gain.value = 0.0;
    master.connect(aCtx.destination);

    const oscA = aCtx.createOscillator();
    oscA.type = "sine";
    const oscB = aCtx.createOscillator();
    oscB.type = "triangle";

    const mix = aCtx.createGain();
    mix.gain.value = 0.6;

    const filt = aCtx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 420;
    filt.Q.value = 0.7;

    const delay = aCtx.createDelay(1.0);
    delay.delayTime.value = 0.17;
    const fb = aCtx.createGain();
    fb.gain.value = 0.22;
    delay.connect(fb);
    fb.connect(delay);

    oscA.connect(mix);
    oscB.connect(mix);
    mix.connect(filt);
    filt.connect(delay);
    delay.connect(master);
    filt.connect(master);

    oscA.start();
    oscB.start();

    audio.ctx = aCtx;
    audio.master = master;
    audio.oscA = oscA;
    audio.oscB = oscB;
    audio.filt = filt;
    audio.delay = delay;
    audio.fb = fb;
    return true;
  }

  function setSound(on) {
    if (on) {
      if (!ensureAudio()) {
        flashStatus("Audio not available.");
        return;
      }
      audio.on = true;
      soundBtn.setAttribute("aria-pressed", "true");
      soundBtn.textContent = "Sound: on";
      const now = audio.ctx.currentTime;
      audio.master.gain.cancelScheduledValues(now);
      audio.master.gain.setTargetAtTime(0.16, now, 0.04);
      flashStatus("Sound on.");
    } else {
      audio.on = false;
      soundBtn.setAttribute("aria-pressed", "false");
      soundBtn.textContent = "Sound: off";
      if (audio.ctx) {
        const now = audio.ctx.currentTime;
        audio.master.gain.cancelScheduledValues(now);
        audio.master.gain.setTargetAtTime(0.0, now, 0.04);
      }
      flashStatus("Sound off.");
    }
  }

  function updateAudio(dtMs) {
    if (!audio.on || !audio.ctx) return;
    const speed =
      Math.hypot(state.pointer.vx, state.pointer.vy) * (state.pointer.down ? 1.4 : 1.0);
    const energy = clamp(speed * 120.0, 0, 1);
    const base = 120 + 200 * (0.35 + 0.65 * Math.sin((performance.now() - state.t0) * 0.00018));
    const target = base * (1 + energy * 0.9);
    const now = audio.ctx.currentTime;
    const glide = 0.06;
    audio.oscA.frequency.setTargetAtTime(target, now, glide);
    audio.oscB.frequency.setTargetAtTime(target * 0.501, now, glide);
    audio.filt.frequency.setTargetAtTime(250 + 2400 * energy, now, 0.05);
    audio.fb.gain.setTargetAtTime(0.18 + 0.22 * energy, now, 0.08);
  }

  function drawFromWorker() {
    const segs = state.segments;
    if (!segs || state.segCount <= 0) return;

    const w = state.w;
    const h = state.h;
    const trailAlpha = 1 - clamp(state.trail, 0, 0.99);
    ctx.fillStyle = `rgba(7, 8, 12, ${trailAlpha})`;
    ctx.fillRect(0, 0, w, h);

    const t = (performance.now() - state.t0) * 0.001;
    const hue = ((state.seed >>> 0) % 360) + t * 12;

    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const bands = [
      { lo: 0.0, hi: 0.25, a: 0.08, l: 66 },
      { lo: 0.25, hi: 0.5, a: 0.12, l: 72 },
      { lo: 0.5, hi: 0.75, a: 0.17, l: 78 },
      { lo: 0.75, hi: 2.0, a: 0.23, l: 84 },
    ];

    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      ctx.globalAlpha = band.a;
      ctx.strokeStyle = `hsl(${(hue + b * 22) % 360} 90% ${band.l}%)`;
      ctx.beginPath();
      for (let i = 0; i < state.segCount; i++) {
        const o = i * 5;
        const x0 = segs[o + 0];
        const y0 = segs[o + 1];
        const x1 = segs[o + 2];
        const y1 = segs[o + 3];
        const inten = segs[o + 4];
        if (inten >= band.lo && inten < band.hi) {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
        }
      }
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
  }

  function tick() {
    const now = performance.now();
    const dtMs = now - state.last;
    state.last = now;
    updateStatus(dtMs);

    if (!state.paused) {
      if (state.worker) {
        if (!state.inFlight) {
          state.inFlight = true;
          postToWorker({
            type: "step",
            t: now - state.t0,
            dt: dtMs,
            pointer: {
              x: state.pointer.x,
              y: state.pointer.y,
              vx: state.pointer.vx,
              vy: state.pointer.vy,
              down: state.pointer.down,
              inside: state.pointer.inside,
            },
          });
        }
      } else {
        stepFallback(now - state.t0, dtMs);
      }
      drawFromWorker();
    }

    updateAudio(dtMs);
    requestAnimationFrame(tick);
  }

  function reset(mode) {
    ctx.fillStyle = "#07080c";
    ctx.fillRect(0, 0, state.w, state.h);

    if (mode === "clear") {
      flashStatus("Cleared.");
      return;
    }

    if (mode === "new") {
      newSeed();
      if (state.worker) postToWorker({ type: "reset", seed: state.seed >>> 0 });
      else initFallback(state.count);
      flashStatus("New seed.");
      return;
    }

    if (state.worker) postToWorker({ type: "reset", seed: state.seed >>> 0 });
    else initFallback(state.count);
    flashStatus("Reset.");
  }

  function bind() {
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });

    resetBtn.addEventListener("click", () => reset("same"));
    seedBtn.addEventListener("click", () => reset("new"));
    soundBtn.addEventListener("click", () => setSound(!audio.on));
    pauseBtn.addEventListener("click", () => togglePause());

    qualitySel.addEventListener("change", () => setQuality(String(qualitySel.value)));
    trailRange.addEventListener("input", () => {
      const v = Number(trailRange.value) / 100;
      state.trail = clamp(v, 0.0, 0.98);
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.key === " " || ev.code === "Space") {
        ev.preventDefault();
        togglePause();
        return;
      }
      if (ev.key === "h" || ev.key === "H") {
        toggleUi();
        return;
      }
      if (ev.key === "r" || ev.key === "R") {
        reset("same");
      }
      if (ev.key === "n" || ev.key === "N") {
        reset("new");
      }
      if (ev.key === "c" || ev.key === "C") {
        reset("clear");
      }
    });
  }

  function start() {
    bind();
    resize();
    initWorker();
    setQuality(String(qualitySel.value));
    state.trail = Number(trailRange.value) / 100;
    flashStatus("Ready.");
    requestAnimationFrame(tick);
  }

  start();
})();
