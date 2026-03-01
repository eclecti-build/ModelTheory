(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  const PREF_KEY = "s1v-4vf:prefs";
  const defaultPrefs = { ink: 55, size: 28, flow: 60, sound: false };
  const prefs = (() => {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (!raw) return { ...defaultPrefs };
      const parsed = JSON.parse(raw);
      return { ...defaultPrefs, ...parsed };
    } catch {
      return { ...defaultPrefs };
    }
  })();

  const $ = (id) => document.getElementById(id);
  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const pauseBtn = $("pauseBtn");
  const resetBtn = $("resetBtn");
  const soundBtn = $("soundBtn");
  const helpBtn = $("helpBtn");
  const helpPanel = $("helpPanel");
  const statusEl = $("status");

  const inkEl = $("ink");
  const sizeEl = $("size");
  const flowEl = $("flow");

  inkEl.value = String(prefs.ink);
  sizeEl.value = String(prefs.size);
  flowEl.value = String(prefs.flow);
  soundBtn.setAttribute("aria-pressed", prefs.sound ? "true" : "false");

  const simCanvas = document.createElement("canvas");
  const simCtx = simCanvas.getContext("2d", { alpha: false });
  let simW = 200;
  let simH = 120;
  let n = simW * simH;
  let density = new Float32Array(n);
  let density2 = new Float32Array(n);
  let pixels = null;
  let imageData = null;

  const pointer = {
    down: false,
    x: 0,
    y: 0,
    nx: 0.5,
    ny: 0.5,
    impulse: 0,
    pulse: 0,
    lastT: 0,
  };

  let paused = false;
  let t = 0;
  let last = performance.now();
  let emaEnergy = 0;
  let frame = 0;

  const rng = (() => {
    let s = 0x1234abcd;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  })();

  function savePrefs() {
    prefs.ink = Number(inkEl.value);
    prefs.size = Number(sizeEl.value);
    prefs.flow = Number(flowEl.value);
    prefs.sound = soundBtn.getAttribute("aria-pressed") === "true";
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const aspect = rect.width / Math.max(1, rect.height);
    const targetLong = clamp(Math.round(220 * Math.sqrt(aspect > 1 ? aspect : 1 / aspect)), 180, 320);
    const nextW = clamp(Math.round(targetLong), 170, 340);
    const nextH = clamp(Math.round(targetLong / Math.max(0.66, aspect)), 110, 260);

    if (nextW !== simW || nextH !== simH || !imageData) {
      const old = density;
      const oldW = simW;
      const oldH = simH;
      simW = nextW;
      simH = nextH;
      n = simW * simH;
      density = new Float32Array(n);
      density2 = new Float32Array(n);
      simCanvas.width = simW;
      simCanvas.height = simH;
      imageData = simCtx.createImageData(simW, simH);
      pixels = imageData.data;

      if (old && old.length && oldW && oldH) {
        for (let y = 0; y < simH; y++) {
          const oy = Math.floor((y / simH) * oldH);
          for (let x = 0; x < simW; x++) {
            const ox = Math.floor((x / simW) * oldW);
            density[y * simW + x] = old[oy * oldW + ox] * 0.95;
          }
        }
      }
    }
  }

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    pointer.nx = clamp(px, 0, 1);
    pointer.ny = clamp(py, 0, 1);
    pointer.x = pointer.nx * (simW - 1);
    pointer.y = pointer.ny * (simH - 1);
  }

  function splat(amount, radius, x, y) {
    const r = radius;
    const r2 = r * r;
    const minX = Math.max(0, Math.floor(x - r));
    const maxX = Math.min(simW - 1, Math.ceil(x + r));
    const minY = Math.max(0, Math.floor(y - r));
    const maxY = Math.min(simH - 1, Math.ceil(y + r));
    const inv = 1 / Math.max(1e-6, r2 * 0.45);
    for (let yy = minY; yy <= maxY; yy++) {
      const dy = yy - y;
      for (let xx = minX; xx <= maxX; xx++) {
        const dx = xx - x;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const w = Math.exp(-d2 * inv);
        const i = yy * simW + xx;
        density[i] += amount * w;
      }
    }
  }

  function sampleBilinear(field, x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = x0 + 1;
    const y1 = y0 + 1;
    const tx = x - x0;
    const ty = y - y0;

    const ix0 = clamp(x0, 0, simW - 1);
    const ix1 = clamp(x1, 0, simW - 1);
    const iy0 = clamp(y0, 0, simH - 1);
    const iy1 = clamp(y1, 0, simH - 1);

    const a = field[iy0 * simW + ix0];
    const b = field[iy0 * simW + ix1];
    const c = field[iy1 * simW + ix0];
    const d = field[iy1 * simW + ix1];

    const ab = a + (b - a) * tx;
    const cd = c + (d - c) * tx;
    return ab + (cd - ab) * ty;
  }

  function step(dt) {
    const ink = Number(inkEl.value) / 100;
    const size = Number(sizeEl.value) / 100;
    const flow = Number(flowEl.value) / 100;

    const diff = lerp(0.15, 1.05, 1 - flow);
    const adv = lerp(0.35, 1.8, flow);
    const decay = lerp(0.15, 0.55, 1 - ink) * 0.75;

    const add = pointer.down ? (0.65 + 2.1 * ink) : 0;
    const rad = lerp(3.5, 20.0, size);

    pointer.impulse = lerp(pointer.impulse, pointer.down ? 1 : 0, 0.12);
    pointer.pulse *= 0.88;

    if (add > 0) {
      const jitterX = (rng() - 0.5) * 0.75;
      const jitterY = (rng() - 0.5) * 0.75;
      splat(add * dt * 60, rad, pointer.x + jitterX, pointer.y + jitterY);
    }
    if (pointer.pulse > 0.001) {
      splat(12.0 * pointer.pulse, rad * 1.6, pointer.x, pointer.y);
    }

    const kDiff = diff * dt * 60;
    const kDecay = decay * dt;
    for (let y = 0; y < simH; y++) {
      const yUp = y === 0 ? 0 : y - 1;
      const yDn = y === simH - 1 ? simH - 1 : y + 1;
      for (let x = 0; x < simW; x++) {
        const xLt = x === 0 ? 0 : x - 1;
        const xRt = x === simW - 1 ? simW - 1 : x + 1;
        const i = y * simW + x;
        const v = density[i];
        const lap =
          density[y * simW + xLt] +
          density[y * simW + xRt] +
          density[yUp * simW + x] +
          density[yDn * simW + x] -
          4 * v;
        let next = v + kDiff * lap;
        next -= next * kDecay;
        density2[i] = next < 0 ? 0 : next;
      }
    }
    {
      const tmp = density;
      density = density2;
      density2 = tmp;
    }

    const freqA = lerp(2.0, 5.2, flow);
    const freqB = lerp(1.4, 3.6, 1 - flow);
    const swirl = pointer.impulse * lerp(0.7, 2.2, flow);

    const advX = adv * dt * 60 * 0.55;
    const advY = adv * dt * 60 * 0.55;

    for (let y = 0; y < simH; y++) {
      const ny = y / Math.max(1, simH - 1);
      for (let x = 0; x < simW; x++) {
        const nx = x / Math.max(1, simW - 1);
        const i = y * simW + x;
        const d = density[i];

        const a =
          Math.sin((nx * TAU * freqA + t * 0.38) + d * 0.9) +
          Math.cos((ny * TAU * freqB - t * 0.44) - d * 0.6) +
          0.55 * Math.sin((nx + ny) * TAU * 1.7 + t * 0.12);

        let u = Math.cos(a);
        let v = Math.sin(a);

        if (swirl > 0.001) {
          const dx = nx - pointer.nx;
          const dy = ny - pointer.ny;
          const falloff = Math.exp(-(dx * dx + dy * dy) * 18.0);
          const w = swirl * falloff;
          u += -dy * w * 2.5;
          v += dx * w * 2.5;
        }

        const sx = x - u * advX * simW;
        const sy = y - v * advY * simH;
        const sampled = sampleBilinear(density, sx, sy);
        density2[i] = sampled * (1 - dt * 0.18);
      }
    }
    {
      const tmp = density;
      density = density2;
      density2 = tmp;
    }
  }

  function render() {
    const flow = Number(flowEl.value) / 100;
    const gain = lerp(0.85, 1.5, Number(inkEl.value) / 100);
    const tint = lerp(0.35, 0.9, flow);

    let sum = 0;
    for (let y = 0; y < simH; y++) {
      const ny = y / Math.max(1, simH - 1);
      const vy = (ny - 0.5) * 1.2;
      for (let x = 0; x < simW; x++) {
        const nx = x / Math.max(1, simW - 1);
        const vx = (nx - 0.5) * 1.2;
        const i = y * simW + x;
        const d = density[i];
        sum += d;

        const m = 1 - Math.exp(-d * gain * 0.55);
        const w = 1 - clamp((vx * vx + vy * vy) * 0.78, 0, 1);

        const band = 0.5 + 0.5 * Math.sin((nx * 2.2 + ny * 1.6) * TAU + t * 0.14 + m * 1.8);

        let r = 14 + 226 * Math.pow(m, 1.7);
        let g = 10 + 200 * Math.pow(m, 1.15);
        let b = 30 + 255 * Math.pow(m, 0.78);

        r += 40 * tint * band * m;
        g += 12 * (1 - tint) * (1 - band) * m;
        b += 26 * tint * (1 - band) * m;

        const grain = (rng() - 0.5) * 10.0 * (0.25 + 0.75 * m);
        r = (r + grain) * w;
        g = (g + grain) * w;
        b = (b + grain) * w;

        const p = i * 4;
        pixels[p] = clamp(r, 0, 255);
        pixels[p + 1] = clamp(g, 0, 255);
        pixels[p + 2] = clamp(b, 0, 255);
        pixels[p + 3] = 255;
      }
    }

    const energy = sum / Math.max(1, simW * simH);
    emaEnergy = lerp(emaEnergy, energy, 0.06);

    simCtx.putImageData(imageData, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(simCanvas, 0, 0, canvas.width, canvas.height);

    ctx.globalAlpha = 0.2;
    ctx.globalCompositeOperation = "lighter";
    const wobble = 1 + 0.004 * Math.sin(t * 0.33);
    const ww = canvas.width * wobble;
    const hh = canvas.height * wobble;
    ctx.drawImage(simCanvas, (canvas.width - ww) / 2, (canvas.height - hh) / 2, ww, hh);
    ctx.restore();

    if ((frame++ & 31) === 0) {
      const s = paused ? "Paused." : "Drag to paint. Click for sound.";
      statusEl.textContent = s;
    }
  }

  function reset() {
    density.fill(0);
    density2.fill(0);
    emaEnergy = 0;
    pointer.pulse = 0;
  }

  function tick(now) {
    const rawDt = (now - last) / 1000;
    last = now;
    const dt = clamp(rawDt, 0, 1 / 20);

    if (!paused) {
      t += dt;
      step(dt);
      updateAudio(dt);
    }
    render();

    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", () => resize(), { passive: true });
  resize();

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      pointer.down = true;
      setPointerFromEvent(e);
      pointer.lastT = performance.now();
    },
    { passive: true },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      setPointerFromEvent(e);
    },
    { passive: true },
  );
  canvas.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true },
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      pointer.down = false;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "dblclick",
    (e) => {
      setPointerFromEvent(e);
      pointer.pulse = 1;
    },
    { passive: true },
  );

  inkEl.addEventListener("input", savePrefs, { passive: true });
  sizeEl.addEventListener("input", savePrefs, { passive: true });
  flowEl.addEventListener("input", savePrefs, { passive: true });

  pauseBtn.addEventListener("click", () => togglePause());
  resetBtn.addEventListener("click", () => reset());
  soundBtn.addEventListener("click", () => toggleSound());

  helpBtn.addEventListener("click", () => {
    const open = helpBtn.getAttribute("aria-expanded") === "true";
    helpBtn.setAttribute("aria-expanded", open ? "false" : "true");
    helpPanel.hidden = open;
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      togglePause();
      return;
    }
    if (e.key === "r" || e.key === "R") {
      reset();
      return;
    }
    if (e.key === "s" || e.key === "S") {
      toggleSound();
      return;
    }
    if (e.key === "h" || e.key === "H") {
      helpBtn.click();
      return;
    }
  });

  function togglePause() {
    paused = !paused;
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
    pauseBtn.textContent = paused ? "Play" : "Pause";
  }

  // Audio
  let audio = null;

  function makeNoiseBuffer(ctxA) {
    const dur = 1.0;
    const sampleRate = ctxA.sampleRate;
    const len = Math.floor(sampleRate * dur);
    const buf = ctxA.createBuffer(1, len, sampleRate);
    const ch = buf.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const white = (rng() * 2 - 1) * 0.6;
      prev = prev * 0.92 + white * 0.08;
      ch[i] = prev;
    }
    return buf;
  }

  function initAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;

    const ctxA = new AudioContext();

    const master = ctxA.createGain();
    master.gain.value = 0.0;
    master.connect(ctxA.destination);

    const filter = ctxA.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 600;
    filter.Q.value = 0.9;
    filter.connect(master);

    const base = ctxA.createGain();
    base.gain.value = 0.4;
    base.connect(filter);

    const o1 = ctxA.createOscillator();
    const o2 = ctxA.createOscillator();
    const o3 = ctxA.createOscillator();
    o1.type = "sine";
    o2.type = "triangle";
    o3.type = "sine";
    o1.frequency.value = 110;
    o2.frequency.value = 110 * 1.5;
    o3.frequency.value = 110 * 2;
    o1.connect(base);
    o2.connect(base);
    o3.connect(base);

    const noise = ctxA.createBufferSource();
    noise.buffer = makeNoiseBuffer(ctxA);
    noise.loop = true;
    const noiseGain = ctxA.createGain();
    noiseGain.gain.value = 0.0;
    noise.connect(noiseGain);
    noiseGain.connect(filter);

    o1.start();
    o2.start();
    o3.start();
    noise.start();

    const startedAt = ctxA.currentTime;

    return {
      ctxA,
      master,
      filter,
      noiseGain,
      o1,
      o2,
      o3,
      startedAt,
      enabled: false,
    };
  }

  function toggleSound() {
    const pressed = soundBtn.getAttribute("aria-pressed") === "true";
    const next = !pressed;
    soundBtn.setAttribute("aria-pressed", next ? "true" : "false");
    savePrefs();

    if (next) {
      if (!audio) audio = initAudio();
      if (!audio) {
        soundBtn.setAttribute("aria-pressed", "false");
        savePrefs();
        statusEl.textContent = "Sound is not available here.";
        return;
      }
      audio.enabled = true;
      audio.ctxA.resume?.();
      statusEl.textContent = "Sound on.";
    } else {
      if (audio) audio.enabled = false;
      statusEl.textContent = "Sound off.";
    }
  }

  function updateAudio(dt) {
    if (!audio || !audio.enabled) return;

    const ctxA = audio.ctxA;
    const now = ctxA.currentTime;

    const e = clamp(emaEnergy * 1.25, 0, 1);
    const flow = Number(flowEl.value) / 100;
    const ink = Number(inkEl.value) / 100;

    const targetGain = clamp(0.16 + 0.42 * e, 0.0, 0.62);
    audio.master.gain.setTargetAtTime(targetGain, now, 0.08);

    const baseHz = 92 + 60 * flow;
    const drift = 0.6 + 0.4 * Math.sin((t + now - audio.startedAt) * 0.17);
    const bend = 1 + 0.015 * Math.sin((t + now) * 0.7);

    const f1 = baseHz * drift * bend;
    const f2 = baseHz * 1.498 * (1 + 0.012 * Math.sin((t + now) * 0.33));
    const f3 = baseHz * 2.003 * (1 + 0.01 * Math.cos((t + now) * 0.29));

    audio.o1.frequency.setTargetAtTime(f1, now, 0.05);
    audio.o2.frequency.setTargetAtTime(f2, now, 0.05);
    audio.o3.frequency.setTargetAtTime(f3, now, 0.05);

    const cutoff = 260 + 2600 * Math.pow(e, 1.2) + 800 * ink;
    audio.filter.frequency.setTargetAtTime(cutoff, now, 0.07);
    audio.filter.Q.setTargetAtTime(0.6 + 2.2 * flow, now, 0.09);

    const hiss = (0.005 + 0.055 * Math.pow(e, 1.4)) * (0.5 + 0.5 * flow);
    audio.noiseGain.gain.setTargetAtTime(hiss, now, 0.12);
  }

  if (prefs.sound) {
    soundBtn.setAttribute("aria-pressed", "false");
    prefs.sound = false;
    savePrefs();
  }

  reset();
  requestAnimationFrame(tick);
})();
