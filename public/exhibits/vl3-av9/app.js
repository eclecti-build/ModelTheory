(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const $ = (id) => document.getElementById(id);

  const ui = {
    togglePause: $("togglePause"),
    reset: $("reset"),
    toggleSound: $("toggleSound"),
    coherence: $("coherence"),
    drift: $("drift"),
    trail: $("trail"),
    density: $("density"),
  };

  const STORAGE_KEY = "mt:vl3-av9:settings:v1";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== "object") return null;
      return s;
    } catch {
      return null;
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // ignore
    }
  }

  const settings = {
    coherence: 0.62,
    drift: 0.18,
    trail: 0.86,
    density: 0.75,
    soundOn: false,
  };

  const loaded = loadSettings();
  if (loaded) {
    if (typeof loaded.coherence === "number") settings.coherence = clamp(loaded.coherence, 0, 1);
    if (typeof loaded.drift === "number") settings.drift = clamp(loaded.drift, 0, 1);
    if (typeof loaded.trail === "number") settings.trail = clamp(loaded.trail, 0, 1);
    if (typeof loaded.density === "number") settings.density = clamp(loaded.density, 0.2, 1);
    if (typeof loaded.soundOn === "boolean") settings.soundOn = loaded.soundOn;
  }

  ui.coherence.value = String(settings.coherence);
  ui.drift.value = String(settings.drift);
  ui.trail.value = String(settings.trail);
  ui.density.value = String(settings.density);

  let w = 1;
  let h = 1;
  let dpr = 1;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    hardClear();
    rebuildParticles();
    seedDefaultSources();
  }

  window.addEventListener("resize", resize, { passive: true });

  function hardClear() {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, w, h);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const seedBase = (() => {
    let n = 0;
    try {
      const u = new Uint32Array(1);
      crypto.getRandomValues(u);
      n = u[0] >>> 0;
    } catch {
      n = (Date.now() >>> 0) ^ ((Math.random() * 0xffffffff) >>> 0);
    }
    return n >>> 0;
  })();

  const rng = mulberry32(seedBase);

  let sources = [];
  let dragging = null; // {idx, dx, dy}
  let paused = false;

  function seedDefaultSources() {
    if (sources.length) return;
    const count = Math.max(2, Math.min(5, Math.round(2 + rng() * 2)));
    for (let i = 0; i < count; i++) {
      sources.push(makeSource(rng() * w, rng() * h, rng() < 0.15 ? -1 : 1));
    }
  }

  function makeSource(x, y, sign) {
    const strength = sign * (0.9 + rng() * 1.1);
    return {
      id: ((rng() * 1e9) | 0) >>> 0,
      x,
      y,
      strength,
      pulse: rng() * Math.PI * 2,
    };
  }

  const particle = {
    n: 0,
    x: new Float32Array(0),
    y: new Float32Array(0),
    px: new Float32Array(0),
    py: new Float32Array(0),
    vx: new Float32Array(0),
    vy: new Float32Array(0),
    hue: new Float32Array(0),
  };

  function targetParticleCount() {
    const area = Math.max(1, w * h);
    const base = 1200;
    const scaled = base * Math.sqrt(area / (900 * 600));
    return Math.floor(clamp(settings.density, 0.2, 1) * scaled);
  }

  function rebuildParticles() {
    const n = targetParticleCount();
    particle.n = n;
    particle.x = new Float32Array(n);
    particle.y = new Float32Array(n);
    particle.px = new Float32Array(n);
    particle.py = new Float32Array(n);
    particle.vx = new Float32Array(n);
    particle.vy = new Float32Array(n);
    particle.hue = new Float32Array(n);
    resetParticles(false);
  }

  function resetParticles(scrambleHue) {
    const n = particle.n;
    for (let i = 0; i < n; i++) {
      const x = rng() * w;
      const y = rng() * h;
      particle.x[i] = x;
      particle.y[i] = y;
      particle.px[i] = x;
      particle.py[i] = y;
      particle.vx[i] = (rng() - 0.5) * 0.2;
      particle.vy[i] = (rng() - 0.5) * 0.2;
      if (scrambleHue) particle.hue[i] = (rng() * 360) | 0;
      else particle.hue[i] = (i * 0.11 + rng() * 12) % 360;
    }
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function pickSource(x, y) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < sources.length; i++) {
      const d2 = dist2(x, y, sources[i].x, sources[i].y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const hitR = 18;
    return bestD2 <= hitR * hitR ? best : -1;
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (w / r.width),
      y: (e.clientY - r.top) * (h / r.height),
    };
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = pointerPos(e);
      const idx = pickSource(p.x, p.y);
      if (idx >= 0) {
        dragging = { idx, dx: sources[idx].x - p.x, dy: sources[idx].y - p.y };
        return;
      }

      const sign = e.shiftKey ? -1 : 1;
      sources.push(makeSource(p.x, p.y, sign));
      if (sources.length > 8) sources.shift();
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!dragging) return;
      const p = pointerPos(e);
      const s = sources[dragging.idx];
      if (!s) return;
      s.x = clamp(p.x + dragging.dx, 0, w);
      s.y = clamp(p.y + dragging.dy, 0, h);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragging = null;
    },
    { passive: true }
  );

  canvas.addEventListener(
    "dblclick",
    (e) => {
      const p = pointerPos(e);
      const idx = pickSource(p.x, p.y);
      if (idx >= 0) sources.splice(idx, 1);
    },
    { passive: true }
  );

  function updateSettingFromUI() {
    settings.coherence = clamp(parseFloat(ui.coherence.value), 0, 1);
    settings.drift = clamp(parseFloat(ui.drift.value), 0, 1);
    settings.trail = clamp(parseFloat(ui.trail.value), 0, 1);
    settings.density = clamp(parseFloat(ui.density.value), 0.2, 1);
    saveSettings(settings);
  }

  ui.coherence.addEventListener("input", () => {
    updateSettingFromUI();
  });
  ui.drift.addEventListener("input", () => {
    updateSettingFromUI();
  });
  ui.trail.addEventListener("input", () => {
    updateSettingFromUI();
  });
  ui.density.addEventListener("input", () => {
    const before = targetParticleCount();
    updateSettingFromUI();
    const after = targetParticleCount();
    if (Math.abs(after - before) > 30) rebuildParticles();
  });

  function setPaused(next) {
    paused = !!next;
    ui.togglePause.textContent = paused ? "Play" : "Pause";
  }

  ui.togglePause.addEventListener("click", () => setPaused(!paused));
  ui.reset.addEventListener("click", () => fullReset());

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      setPaused(!paused);
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "r") {
      e.preventDefault();
      fullReset();
    } else if (k === "s") {
      e.preventDefault();
      toggleSound();
    }
  });

  function fullReset() {
    sources = [];
    dragging = null;
    hardClear();
    resetParticles(true);
    seedDefaultSources();
  }

  // Sound
  let audio = null;
  let audioSmooth = {
    f: 220,
    a: 0,
  };

  function setSoundButton() {
    ui.toggleSound.textContent = settings.soundOn ? "Sound: on" : "Sound: off";
    ui.toggleSound.setAttribute("aria-pressed", settings.soundOn ? "true" : "false");
  }

  setSoundButton();

  function startAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();

    const out = ac.createGain();
    out.gain.value = 0;
    out.connect(ac.destination);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.Q.value = 0.6;
    filter.connect(out);

    const osc1 = ac.createOscillator();
    osc1.type = "sine";
    const osc2 = ac.createOscillator();
    osc2.type = "triangle";

    const g1 = ac.createGain();
    const g2 = ac.createGain();
    g1.gain.value = 0.18;
    g2.gain.value = 0.12;

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);

    osc1.frequency.value = 220;
    osc2.frequency.value = 220 * 1.005;
    osc1.start();
    osc2.start();

    audio = { ac, out, filter, osc1, osc2 };
    return audio;
  }

  async function enableAudio() {
    const a = startAudio();
    if (!a) return;
    if (a.ac.state !== "running") {
      try {
        await a.ac.resume();
      } catch {
        // ignore
      }
    }
  }

  function toggleSound() {
    settings.soundOn = !settings.soundOn;
    saveSettings(settings);
    setSoundButton();
    if (settings.soundOn) enableAudio();
    else if (audio) {
      audio.out.gain.setTargetAtTime(0, audio.ac.currentTime, 0.03);
    }
  }

  ui.toggleSound.addEventListener("click", () => toggleSound());

  // Field math
  function smoothField(x, y, t) {
    const a = Math.sin(x * 0.0031 + t * 0.7) + Math.cos(y * 0.0027 - t * 0.6);
    const b = Math.sin((x + y) * 0.0022 - t * 0.4);
    return a * 0.65 + b * 0.35;
  }

  function step(dt, t) {
    const n = particle.n;
    const coh = settings.coherence;
    const drift = settings.drift;

    const soft = 120;
    const pull = 1200;
    const swirl = 0.8 * coh;
    const base = 1 - 0.35 * coh;

    const maxSpeed = 520;
    const damp = 0.94;

    for (let i = 0; i < sources.length; i++) sources[i].pulse += dt * (0.6 + i * 0.05);

    for (let i = 0; i < n; i++) {
      let x = particle.x[i];
      let y = particle.y[i];
      let vx = particle.vx[i];
      let vy = particle.vy[i];

      let fx = 0;
      let fy = 0;

      for (let j = 0; j < sources.length; j++) {
        const s = sources[j];
        const dx = x - s.x;
        const dy = y - s.y;
        const d2 = dx * dx + dy * dy + soft;
        const inv = 1 / Math.sqrt(d2);
        const pulse = 0.92 + 0.08 * Math.sin(s.pulse);
        const k = (s.strength * pulse * pull) / d2;
        fx += -dx * inv * k;
        fy += -dy * inv * k;
      }

      const rx = -fy;
      const ry = fx;
      fx = fx * base + rx * swirl;
      fy = fy * base + ry * swirl;

      if (drift > 0.0001) {
        const f = smoothField(x, y, t);
        const ang = f * Math.PI;
        fx += Math.cos(ang) * (drift * 160);
        fy += Math.sin(ang) * (drift * 160);
      }

      vx = vx * damp + fx * dt;
      vy = vy * damp + fy * dt;

      const sp = Math.hypot(vx, vy);
      if (sp > maxSpeed) {
        const sc = maxSpeed / sp;
        vx *= sc;
        vy *= sc;
      }

      const px = x;
      const py = y;
      x += vx * dt;
      y += vy * dt;

      const m = 8;
      if (x < -m) x = w + m;
      else if (x > w + m) x = -m;
      if (y < -m) y = h + m;
      else if (y > h + m) y = -m;

      particle.px[i] = px;
      particle.py[i] = py;
      particle.x[i] = x;
      particle.y[i] = y;
      particle.vx[i] = vx;
      particle.vy[i] = vy;

      const heading = Math.atan2(vy, vx);
      particle.hue[i] = (particle.hue[i] + (heading * 8) / Math.PI + 0.25) % 360;
    }
  }

  function render(t) {
    const trail = settings.trail;
    const fade = clamp(0.34 - trail * 0.32, 0.02, 0.34);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(7,10,18,${fade})`;
    ctx.fillRect(0, 0, w, h);

    const n = particle.n;

    const paths = new Array(8).fill(0).map(() => []);
    for (let i = 0; i < n; i++) {
      const bin = ((particle.hue[i] / 360) * 8) | 0;
      paths[clamp(bin, 0, 7)].push(i);
    }

    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.1;

    for (let b = 0; b < 8; b++) {
      const idxs = paths[b];
      if (!idxs.length) continue;
      const hue = (b / 8) * 320 + 10;
      ctx.strokeStyle = `hsla(${hue}, 88%, 70%, 0.9)`;
      ctx.beginPath();
      for (let k = 0; k < idxs.length; k++) {
        const i = idxs[k];
        ctx.moveTo(particle.px[i], particle.py[i]);
        ctx.lineTo(particle.x[i], particle.y[i]);
      }
      ctx.stroke();
    }

    // Draw sources
    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      const sign = s.strength >= 0 ? 1 : -1;
      const r = 10 + 4 * Math.sin(s.pulse * 0.7);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = sign > 0 ? "rgba(140, 202, 255, 0.85)" : "rgba(255, 165, 140, 0.85)";
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.25;
      ctx.strokeStyle = sign > 0 ? "rgba(140, 202, 255, 0.9)" : "rgba(255, 165, 140, 0.9)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function updateAudio(dt) {
    if (!settings.soundOn || !audio) return;
    const a = audio;
    const n = particle.n;
    let energy = 0;
    for (let i = 0; i < n; i += 7) {
      energy += Math.hypot(particle.vx[i], particle.vy[i]);
    }
    energy /= Math.max(1, Math.ceil(n / 7));

    let centerPull = 0;
    for (let i = 0; i < sources.length; i++) centerPull += Math.abs(sources[i].strength);
    centerPull = clamp(centerPull / 5, 0, 2);

    const targetF = clamp(90 + energy * 0.45 + centerPull * 120, 80, 980);
    const targetA = clamp(0.012 + (energy / 520) * 0.08, 0, 0.12);

    audioSmooth.f += (targetF - audioSmooth.f) * clamp(dt * 3.6, 0, 1);
    audioSmooth.a += (targetA - audioSmooth.a) * clamp(dt * 2.8, 0, 1);

    const now = a.ac.currentTime;
    a.osc1.frequency.setTargetAtTime(audioSmooth.f, now, 0.03);
    a.osc2.frequency.setTargetAtTime(audioSmooth.f * 1.006, now, 0.03);
    a.filter.frequency.setTargetAtTime(clamp(650 + audioSmooth.f * 1.7, 400, 2400), now, 0.05);
    a.out.gain.setTargetAtTime(audioSmooth.a, now, 0.06);
  }

  // Drive audio start on first interaction if requested
  window.addEventListener(
    "pointerdown",
    () => {
      if (settings.soundOn) enableAudio();
    },
    { passive: true, once: true }
  );

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.04);
    last = now;

    if (!paused) step(dt, now / 1000);
    render(now / 1000);
    updateAudio(dt);
    requestAnimationFrame(frame);
  }

  resize();
  setPaused(false);

  if (settings.soundOn) {
    // We still require a user gesture to actually start the context.
    startAudio();
    enableAudio();
  }

  requestAnimationFrame(frame);
})();
