(() => {
  const canvas = document.getElementById("c");
  const multEl = document.getElementById("mult");
  const speedEl = document.getElementById("speed");
  const fadeEl = document.getElementById("fade");
  const inkEl = document.getElementById("ink");
  const randomEl = document.getElementById("random");
  const clearEl = document.getElementById("clear");
  const soundEl = document.getElementById("sound");
  const statusTextEl = document.getElementById("statusText");
  const fpsTextEl = document.getElementById("fpsText");

  if (!(canvas instanceof HTMLCanvasElement)) return;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  const bg = { r: 7, g: 10, b: 18 };

  const state = {
    dpr: 1,
    w: 0,
    h: 0,
    cx: 0,
    cy: 0,
    minDim: 0,
    pointerX: 0.5,
    pointerY: 0.5,
    pointerActive: false,
    multBase: Number(multEl?.value ?? 7),
    speed: Number(speedEl?.value ?? 2.2),
    fade: Number(fadeEl?.value ?? 0.09),
    ink: Number(inkEl?.value ?? 1.0),
    t: 0,
    frameCount: 0,
    fps: 0,
    lastFpsTime: performance.now(),
    lastFrameTime: performance.now(),
  };

  const layers = [];
  const LAYER_COUNT = 9;

  function reseedLayers() {
    layers.length = 0;
    for (let k = 0; k < LAYER_COUNT; k++) {
      const modulus = 180 + k * 60;
      layers.push({
        k,
        modulus,
        i: Math.floor(Math.random() * modulus),
        energy: 0,
        hue: 205 + k * 13,
        phase: Math.random() * TAU,
      });
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    state.cx = state.w / 2;
    state.cy = state.h / 2;
    state.minDim = Math.min(state.w, state.h);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    clearNow();
  }

  function clearNow() {
    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.fillStyle = `rgb(${bg.r} ${bg.g} ${bg.b})`;
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();
  }

  function ringRadius(k) {
    const base = state.minDim * 0.16;
    const span = state.minDim * 0.33;
    return base + (span * k) / Math.max(1, LAYER_COUNT - 1);
  }

  function pointOnRing(angle, radius, wobble) {
    const r = radius * (1 + wobble);
    return { x: state.cx + Math.cos(angle) * r, y: state.cy + Math.sin(angle) * r };
  }

  function wobbleFor(layer, angle, drift) {
    if (drift <= 0) return 0;
    const s =
      Math.sin(angle * 3 + layer.phase + state.t * 0.0007) +
      0.6 * Math.sin(angle * 7 - layer.phase * 0.7 + state.t * 0.0005) +
      0.35 * Math.sin(angle * 11 + layer.phase * 1.4 - state.t * 0.0004);
    return (s / 1.95) * 0.015 * drift;
  }

  function currentMultiplier() {
    const bias = (state.pointerX - 0.5) * 2.2;
    const m = state.multBase + bias;
    return clamp(m, 0, 60);
  }

  function updateStatus() {
    const m = currentMultiplier();
    statusTextEl.textContent = `Multiplier: ${m.toFixed(3)}`;
    fpsTextEl.textContent = `fps: ${state.fps.toFixed(0)}`;
  }

  function bindUI() {
    multEl?.addEventListener("input", () => {
      state.multBase = Number(multEl.value);
      updateStatus();
    });
    speedEl?.addEventListener("input", () => {
      state.speed = Number(speedEl.value);
    });
    fadeEl?.addEventListener("input", () => {
      state.fade = Number(fadeEl.value);
    });
    inkEl?.addEventListener("input", () => {
      state.ink = Number(inkEl.value);
    });

    randomEl?.addEventListener("click", () => {
      state.multBase = lerp(0.8, 14.5, Math.random());
      state.speed = lerp(0.6, 4.8, Math.random());
      state.fade = lerp(0.045, 0.14, Math.random());
      state.ink = lerp(0.65, 1.7, Math.random());

      multEl.value = String(state.multBase);
      speedEl.value = String(state.speed);
      fadeEl.value = String(state.fade);
      inkEl.value = String(state.ink);

      reseedLayers();
      clearNow();
      updateStatus();
    });

    clearEl?.addEventListener("click", () => {
      clearNow();
    });

    const setPointerFromEvent = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left) / Math.max(1, rect.width);
      const y = (ev.clientY - rect.top) / Math.max(1, rect.height);
      state.pointerX = clamp(x, 0, 1);
      state.pointerY = clamp(y, 0, 1);
    };

    window.addEventListener(
      "pointermove",
      (ev) => {
        state.pointerActive = true;
        setPointerFromEvent(ev);
      },
      { passive: true },
    );

    window.addEventListener(
      "pointerdown",
      (ev) => {
        state.pointerActive = true;
        setPointerFromEvent(ev);
      },
      { passive: true },
    );

    window.addEventListener(
      "pointerleave",
      () => {
        state.pointerActive = false;
      },
      { passive: true },
    );

    window.addEventListener(
      "blur",
      () => {
        state.pointerActive = false;
      },
      { passive: true },
    );
  }

  let audio = null;

  async function toggleSound() {
    if (!audio) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error("AudioContext not available");
        const ac = new AudioContext();
        const master = ac.createGain();
        master.gain.value = 0.45;
        master.connect(ac.destination);

        const bank = [];
        for (let k = 0; k < LAYER_COUNT; k++) {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = k % 3 === 0 ? "triangle" : k % 3 === 1 ? "sine" : "sawtooth";
          gain.gain.value = 0;
          osc.connect(gain);
          gain.connect(master);
          osc.start();
          bank.push({ osc, gain });
        }

        audio = { ac, master, bank, on: true };
        soundEl.setAttribute("aria-pressed", "true");
        soundEl.textContent = "Sound: on";
      } catch {
        soundEl.textContent = "Sound: unavailable";
        soundEl.disabled = true;
        return;
      }
    } else {
      audio.on = !audio.on;
      if (audio.on) {
        try {
          await audio.ac.resume();
        } catch {}
      }
      soundEl.setAttribute("aria-pressed", audio.on ? "true" : "false");
      soundEl.textContent = audio.on ? "Sound: on" : "Sound: off";
    }
  }

  soundEl?.addEventListener("click", () => {
    toggleSound();
  });

  function audioTick(mult) {
    if (!audio) return;
    const now = audio.ac.currentTime;
    const base = 55;
    const on = audio.on;

    for (let k = 0; k < layers.length; k++) {
      const layer = layers[k];
      const node = audio.bank[k];
      const step = ((k * 2 + (mult % 9)) / 12) * Math.log2(2);
      const freq = base * Math.pow(2, step);

      node.osc.frequency.setTargetAtTime(freq, now, 0.06);
      const g = on ? clamp(layer.energy * 0.05, 0, 0.028) : 0;
      node.gain.gain.setTargetAtTime(g, now, 0.08);
    }
  }

  function tickFps(now) {
    state.frameCount += 1;
    const dt = now - state.lastFpsTime;
    if (dt >= 500) {
      state.fps = (state.frameCount * 1000) / dt;
      state.frameCount = 0;
      state.lastFpsTime = now;
      updateStatus();
    }
  }

  function frame(now) {
    const dt = now - state.lastFrameTime;
    state.lastFrameTime = now;
    state.t += dt;

    const mult = currentMultiplier();
    const drift = clamp((state.pointerY - 0.5) * -2, -1, 1);
    const driftAmt = Math.max(0, drift);

    const fade = clamp(state.fade, 0.01, 0.5) * (prefersReducedMotion ? 0.7 : 1);
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(${bg.r}, ${bg.g}, ${bg.b}, ${fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    const speed = clamp(state.speed, 0.2, 10) * (prefersReducedMotion ? 0.55 : 1);
    const linesPerLayer = Math.floor(10 + 18 * speed);

    for (const layer of layers) {
      const M = layer.modulus;
      const radius = ringRadius(layer.k);
      const mLayer = mult * (1 + layer.k * 0.018);
      const alphaBase = (0.055 * state.ink) / Math.sqrt(layer.k + 1);
      const lw = (0.7 + layer.k * 0.06) * state.ink;

      ctx.lineWidth = lw;
      ctx.strokeStyle = `hsla(${layer.hue + mult * 2.2}, 86%, 70%, ${clamp(alphaBase, 0, 0.22)})`;

      for (let n = 0; n < linesPerLayer; n++) {
        const i0 = layer.i;
        const j = Math.floor((i0 * mLayer) % M);
        layer.i = (layer.i + 1 + Math.floor(speed)) % M;

        const a0 = (TAU * i0) / M;
        const a1 = (TAU * j) / M;
        const w0 = wobbleFor(layer, a0, driftAmt);
        const w1 = wobbleFor(layer, a1, driftAmt);

        const p0 = pointOnRing(a0, radius, w0);
        const p1 = pointOnRing(a1, radius, w1);

        const delta = Math.abs(j - i0) / M;
        layer.energy = lerp(layer.energy, delta, 0.05);

        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }

    ctx.restore();
    audioTick(mult);
    tickFps(now);
    requestAnimationFrame(frame);
  }

  reseedLayers();
  bindUI();
  resize();

  window.addEventListener("resize", resize, { passive: true });

  if (prefersReducedMotion) {
    state.speed = Math.min(state.speed, 1.8);
    state.fade = Math.max(state.fade, 0.11);
    speedEl.value = String(state.speed);
    fadeEl.value = String(state.fade);
  }

  updateStatus();
  requestAnimationFrame(frame);
})();
