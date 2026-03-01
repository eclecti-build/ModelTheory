/* eslint-disable no-unused-vars */
(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const elText = /** @type {HTMLInputElement} */ ($("#text"));
  const elDensity = /** @type {HTMLInputElement} */ ($("#density"));
  const elSeed = /** @type {HTMLButtonElement} */ ($("#seed"));
  const elClear = /** @type {HTMLButtonElement} */ ($("#clear"));
  const elPause = /** @type {HTMLButtonElement} */ ($("#pause"));
  const elAudio = /** @type {HTMLButtonElement} */ ($("#audio"));
  const elStatus = $("#status");

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fract = (x) => x - Math.floor(x);

  function hash3(x, y, z) {
    return fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123);
  }

  function softSign(x) {
    return x / (1 + Math.abs(x));
  }

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    t: 0,
    paused: false,
    rngSeed: 1,
    pointer: { x: 0, y: 0, vx: 0, vy: 0, down: false, pulse: 0 },
    phrase: "",
    fieldPoints: /** @type {Array<{x:number,y:number,w:number}>} */ ([]),
    particles: /** @type {Array<{x:number,y:number,vx:number,vy:number,h:number,a:number}>} */ ([]),
    targetCount: 2400,
    energy: 0,
    lastHud: 0,
  };

  function setStatus(msg) {
    elStatus.textContent = msg || "";
  }

  function seedRng() {
    state.rngSeed = (Math.random() * 1e9) | 0;
  }

  function rand() {
    state.rngSeed ^= state.rngSeed << 13;
    state.rngSeed ^= state.rngSeed >>> 17;
    state.rngSeed ^= state.rngSeed << 5;
    return (state.rngSeed >>> 0) / 4294967296;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    rebuildFieldPoints();
    ensureParticleCount();
    paint(true);
  }

  function ensureParticleCount() {
    const want = state.targetCount | 0;
    const p = state.particles;
    while (p.length < want) {
      const x = rand() * state.w;
      const y = rand() * state.h;
      p.push({ x, y, vx: (rand() - 0.5) * 0.6, vy: (rand() - 0.5) * 0.6, h: rand() * 360, a: 0.35 + rand() * 0.55 });
    }
    while (p.length > want) p.pop();
  }

  function rebuildFieldPoints() {
    const phrase = (state.phrase || "").trim();
    const points = [];

    if (!phrase) {
      const n = 140;
      const cx = state.w * 0.5;
      const cy = state.h * 0.54;
      const r = Math.min(state.w, state.h) * 0.22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const wob = 0.35 + 0.65 * hash3(i, state.rngSeed, 1);
        points.push({ x: cx + Math.cos(a) * r * wob, y: cy + Math.sin(a) * r * wob, w: 0.8 });
      }
      state.fieldPoints = points;
      return;
    }

    const off = document.createElement("canvas");
    const ow = Math.max(2, Math.floor(state.w * 0.92));
    const oh = Math.max(2, Math.floor(state.h * 0.32));
    off.width = ow;
    off.height = oh;
    const octx = /** @type {CanvasRenderingContext2D} */ (off.getContext("2d", { willReadFrequently: true }));

    const fontPx = clamp(Math.floor(Math.min(state.w, state.h) * 0.095), 26, 92);
    octx.clearRect(0, 0, ow, oh);
    octx.fillStyle = "#000";
    octx.fillRect(0, 0, ow, oh);
    octx.font = `600 ${fontPx}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    octx.fillStyle = "#fff";
    octx.shadowColor = "rgba(255,255,255,.22)";
    octx.shadowBlur = 14;
    octx.fillText(phrase, ow / 2, oh / 2);

    const img = octx.getImageData(0, 0, ow, oh);
    const data = img.data;

    const step = clamp(Math.floor(fontPx / 10), 3, 10);
    const cx = state.w * 0.5;
    const top = state.h * 0.18;
    const sx = state.w * 0.5 - ow * 0.5;

    for (let y = 0; y < oh; y += step) {
      for (let x = 0; x < ow; x += step) {
        const idx = (y * ow + x) * 4;
        const v = data[idx];
        if (v > 32) {
          const j = hash3(x, y, state.rngSeed);
          if (j < 0.55) continue;
          const w = 0.5 + 0.7 * (v / 255);
          points.push({ x: sx + x, y: top + y, w });
        }
      }
    }

    if (points.length < 40) {
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        const r = Math.min(state.w, state.h) * (0.18 + 0.04 * Math.sin(i));
        points.push({ x: cx + Math.cos(a) * r, y: state.h * 0.50 + Math.sin(a) * r, w: 0.6 });
      }
    }

    state.fieldPoints = points;
  }

  function flowAt(x, y, t) {
    const nx = x / Math.max(1, state.w);
    const ny = y / Math.max(1, state.h);
    const n = hash3(nx * 3.1, ny * 3.9, t * 0.00015);
    const a = n * Math.PI * 2;
    const s = 0.65 + 0.55 * hash3(nx * 1.3 + 8, ny * 1.1 + 3, t * 0.00009);
    return { fx: Math.cos(a) * s, fy: Math.sin(a) * s };
  }

  function pickPoint(i) {
    const pts = state.fieldPoints;
    if (!pts.length) return null;
    const j = (i * 1315423911 + (state.t | 0)) >>> 0;
    return pts[j % pts.length];
  }

  function paint(hard) {
    if (hard) {
      ctx.fillStyle = "#070815";
      ctx.fillRect(0, 0, state.w, state.h);
      return;
    }
    ctx.fillStyle = "rgba(7,8,21,.08)";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function step(dt) {
    const p = state.particles;
    const pts = state.fieldPoints;

    const centerX = state.w * 0.5;
    const centerY = state.h * 0.55;
    const wantPull = pts.length ? 1 : 0.55;
    const mouse = state.pointer;

    let speedSum = 0;
    let pulse = mouse.pulse;
    pulse = Math.max(0, pulse - dt * 0.002);
    mouse.pulse = pulse;

    for (let i = 0; i < p.length; i++) {
      const o = p[i];
      const pt = pickPoint(i);

      let ax = 0;
      let ay = 0;

      if (pt) {
        const dx = pt.x - o.x;
        const dy = pt.y - o.y;
        const d2 = dx * dx + dy * dy + 55;
        const inv = 1 / Math.sqrt(d2);
        const pull = (0.55 + 0.85 * pt.w) * wantPull;
        ax += dx * inv * pull;
        ay += dy * inv * pull;

        const sw = 0.65;
        ax += -dy * inv * sw;
        ay += dx * inv * sw;
      } else {
        const dx = centerX - o.x;
        const dy = centerY - o.y;
        ax += softSign(dx) * 0.08;
        ay += softSign(dy) * 0.08;
      }

      const f = flowAt(o.x, o.y, state.t);
      ax += f.fx * 0.55;
      ay += f.fy * 0.55;

      if (mouse.down || pulse > 0) {
        const dx = o.x - mouse.x;
        const dy = o.y - mouse.y;
        const d2 = dx * dx + dy * dy + 80;
        const inv = 1 / Math.sqrt(d2);
        const mag = (mouse.down ? 1 : 0.7) * (0.9 + 0.6 * pulse);
        ax += dx * inv * mag * 0.35;
        ay += dy * inv * mag * 0.35;
        ax += -dy * inv * 0.35;
        ay += dx * inv * 0.35;
      }

      const damp = 0.985 - 0.015 * clamp(p.length / 6000, 0, 1);
      o.vx = (o.vx + ax * dt * 0.0017) * damp;
      o.vy = (o.vy + ay * dt * 0.0017) * damp;

      const px = o.x;
      const py = o.y;
      o.x += o.vx * dt * 0.06;
      o.y += o.vy * dt * 0.06;

      if (o.x < -20) o.x = state.w + 20;
      if (o.x > state.w + 20) o.x = -20;
      if (o.y < -20) o.y = state.h + 20;
      if (o.y > state.h + 20) o.y = -20;

      const sp = Math.hypot(o.vx, o.vy);
      speedSum += sp;

      const hue = (o.h + sp * 14 + state.t * 0.006) % 360;
      const a = o.a * (0.25 + clamp(sp * 0.55, 0, 1.2));

      ctx.strokeStyle = `hsla(${hue}, 85%, 70%, ${a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(o.x, o.y);
      ctx.stroke();
    }

    const avgSpeed = speedSum / Math.max(1, p.length);
    state.energy = lerp(state.energy, avgSpeed, 0.08);
  }

  let audio = null;

  function setAudioButton(on) {
    elAudio.setAttribute("aria-pressed", on ? "true" : "false");
    elAudio.textContent = on ? "Audio on" : "Audio off";
  }

  async function ensureAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const g = ac.createGain();
    g.gain.value = 0.0;
    g.connect(ac.destination);

    const oscA = ac.createOscillator();
    const oscB = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 680;
    filt.Q.value = 0.7;

    const mix = ac.createGain();
    mix.gain.value = 0.5;

    oscA.type = "sine";
    oscB.type = "triangle";
    oscA.frequency.value = 132;
    oscB.frequency.value = 198;
    oscA.detune.value = -6;
    oscB.detune.value = 7;

    oscA.connect(mix);
    oscB.connect(mix);
    mix.connect(filt);
    filt.connect(g);

    oscA.start();
    oscB.start();

    audio = { ac, g, oscA, oscB, filt, on: false, unlocked: false };
    return audio;
  }

  function setAudio(on) {
    if (!audio) {
      setAudioButton(false);
      return;
    }
    audio.on = on;
    setAudioButton(on);
    const now = audio.ac.currentTime;
    audio.g.gain.cancelScheduledValues(now);
    audio.g.gain.setTargetAtTime(on ? 0.09 : 0.0, now, 0.06);
  }

  async function unlockAudio() {
    const a = await ensureAudio();
    if (!a) {
      setStatus("Audio is not supported here.");
      return;
    }
    if (a.ac.state === "suspended") {
      try {
        await a.ac.resume();
      } catch (_) {}
    }
    a.unlocked = true;
  }

  function tickHud() {
    const now = performance.now();
    if (now - state.lastHud < 120) return;
    state.lastHud = now;

    const pts = state.fieldPoints.length;
    const p = state.particles.length;
    const e = state.energy;
    const audioState = audio && audio.on ? "audio on" : "audio off";
    setStatus(`${p} particles, ${pts} anchors, energy ${e.toFixed(2)}, ${audioState}`);
  }

  function loop(now) {
    if (!state.paused) {
      state.t = now - state.t0;
      const dt = clamp(now - (loop._last || now), 0, 48);
      loop._last = now;
      paint(false);
      step(dt);
      tickHud();
      driveAudio();
    }
    requestAnimationFrame(loop);
  }
  loop._last = 0;

  function driveAudio() {
    if (!audio || !audio.on || !audio.unlocked) return;
    const now = audio.ac.currentTime;
    const e = clamp(state.energy, 0, 4.2);
    const base = 112 + e * 48;
    const drift = 0.5 + 0.5 * Math.sin(state.t * 0.0011);
    const f1 = base * (1 + drift * 0.018);
    const f2 = base * 1.5 * (1 + drift * 0.014);
    audio.oscA.frequency.setTargetAtTime(f1, now, 0.04);
    audio.oscB.frequency.setTargetAtTime(f2, now, 0.04);
    audio.filt.frequency.setTargetAtTime(520 + e * 220, now, 0.05);
  }

  function clearAll() {
    paint(true);
    for (const o of state.particles) {
      o.x = rand() * state.w;
      o.y = rand() * state.h;
      o.vx = (rand() - 0.5) * 0.9;
      o.vy = (rand() - 0.5) * 0.9;
      o.h = rand() * 360;
    }
  }

  let rebuildTimer = 0;
  function scheduleRebuild() {
    if (rebuildTimer) window.clearTimeout(rebuildTimer);
    rebuildTimer = window.setTimeout(() => {
      rebuildTimer = 0;
      rebuildFieldPoints();
    }, 120);
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem("mt_7vl_7kj");
      if (!raw) return;
      const v = JSON.parse(raw);
      if (typeof v.phrase === "string") state.phrase = v.phrase;
      if (typeof v.count === "number") state.targetCount = clamp(v.count | 0, 200, 6000);
    } catch (_) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem("mt_7vl_7kj", JSON.stringify({ phrase: state.phrase, count: state.targetCount }));
    } catch (_) {}
  }

  function wire() {
    loadPrefs();

    elText.value = state.phrase || "";
    elDensity.value = String(state.targetCount | 0);

    elText.addEventListener("input", () => {
      state.phrase = elText.value.slice(0, 60);
      savePrefs();
      scheduleRebuild();
    });

    elDensity.addEventListener("input", () => {
      state.targetCount = clamp(parseInt(elDensity.value, 10) || 2400, 200, 6000);
      savePrefs();
      ensureParticleCount();
    });

    elSeed.addEventListener("click", () => {
      seedRng();
      rebuildFieldPoints();
      clearAll();
    });

    elClear.addEventListener("click", () => {
      clearAll();
    });

    elPause.addEventListener("click", () => {
      state.paused = !state.paused;
      elPause.setAttribute("aria-pressed", state.paused ? "true" : "false");
      elPause.textContent = state.paused ? "Resume" : "Pause";
    });

    elAudio.addEventListener("click", async () => {
      await unlockAudio();
      const a = await ensureAudio();
      if (!a) return;
      setAudio(!a.on);
    });

    const pointer = state.pointer;
    const updatePointer = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = (ev.clientX - rect.left);
      const y = (ev.clientY - rect.top);
      pointer.vx = x - pointer.x;
      pointer.vy = y - pointer.y;
      pointer.x = x;
      pointer.y = y;
    };

    canvas.addEventListener("pointerdown", async (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      updatePointer(ev);
      pointer.down = true;
      pointer.pulse = 1;
      await unlockAudio();
    });
    canvas.addEventListener("pointermove", (ev) => {
      updatePointer(ev);
    });
    canvas.addEventListener("pointerup", (ev) => {
      updatePointer(ev);
      pointer.down = false;
      pointer.pulse = 1;
    });
    canvas.addEventListener("pointercancel", () => {
      pointer.down = false;
    });

    window.addEventListener("resize", () => resize(), { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (audio && audio.on) setAudio(false);
      }
    });

    setAudioButton(false);
    seedRng();
    rebuildFieldPoints();
    ensureParticleCount();
    resize();
    requestAnimationFrame(loop);
  }

  wire();
})();
