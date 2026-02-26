(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  /** @type {HTMLInputElement} */
  const seedInput = document.getElementById("seedInput");
  /** @type {HTMLButtonElement} */
  const reseedBtn = document.getElementById("reseedBtn");
  /** @type {HTMLButtonElement} */
  const resetViewBtn = document.getElementById("resetViewBtn");
  const statusText = document.getElementById("statusText");

  const BG = "#050510";
  const STORE_KEY = "l2c-x73.seed";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hashStringToU32(str) {
    // FNV-1a 32-bit
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function niceSeedFallback() {
    const now = new Date();
    const stamp =
      now.getUTCFullYear().toString() +
      (now.getUTCMonth() + 1).toString().padStart(2, "0") +
      now.getUTCDate().toString().padStart(2, "0") +
      "-" +
      now.getUTCHours().toString().padStart(2, "0") +
      now.getUTCMinutes().toString().padStart(2, "0") +
      now.getUTCSeconds().toString().padStart(2, "0");
    return `x${stamp}`;
  }

  const pointer = {
    x: 0,
    y: 0,
    down: false,
    active: false,
  };

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    t: 0,
    paused: false,
    trails: true,
    heat: 1.0,
    seed: "",
    hue: 220,
    particles: [],
    attractors: [],
    lastMs: performance.now(),
    avgSpeed: 0,
    audio: null,
    soundEnabled: false,
  };

  function setStatus(text) {
    if (!statusText) return;
    statusText.textContent = text;
  }

  function sizeCanvas() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(window.innerWidth));
    const h = Math.max(1, Math.floor(window.innerHeight));
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  function resetView() {
    state.heat = 1.0;
    state.trails = true;
    state.paused = false;
    setStatus("Reset. Drag to bend the field.");
  }

  function buildAttractors(rng) {
    const n = 4 + Math.floor(rng() * 4);
    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    const baseOrbit = Math.min(state.w, state.h) * (0.12 + rng() * 0.18);

    const ats = [];
    for (let i = 0; i < n; i++) {
      const orbit = baseOrbit * (0.55 + rng() * 1.25);
      const speed = (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.9);
      const phase = rng() * Math.PI * 2;
      const pull = 0.65 + rng() * 1.8;
      const swirl = (rng() < 0.5 ? -1 : 1) * (0.65 + rng() * 2.2);
      const soften = (40 + rng() * 180) ** 2;
      const wobble = 0.08 + rng() * 0.25;
      ats.push({
        orbit,
        speed,
        phase,
        pull,
        swirl,
        soften,
        wobble,
        cx,
        cy,
      });
    }
    return ats;
  }

  function fieldAt(x, y, time) {
    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    let fx = 0;
    let fy = 0;

    for (let i = 0; i < state.attractors.length; i++) {
      const a = state.attractors[i];
      const ang = a.phase + time * a.speed;
      const ox = a.cx + Math.cos(ang) * a.orbit * (1 + Math.sin(time * a.wobble + i) * 0.12);
      const oy = a.cy + Math.sin(ang) * a.orbit * (1 + Math.cos(time * a.wobble + i) * 0.12);

      const dx = x - ox;
      const dy = y - oy;
      const d2 = dx * dx + dy * dy + a.soften;
      const inv = 1 / d2;

      // Radial pull toward the attractor.
      fx += -dx * inv * a.pull * 26000;
      fy += -dy * inv * a.pull * 26000;

      // Swirl around the attractor (perpendicular component).
      fx += -dy * inv * a.swirl * 22000;
      fy += dx * inv * a.swirl * 22000;
    }

    // Gentle global swirl around center for coherence.
    const gx = x - cx;
    const gy = y - cy;
    const g2 = gx * gx + gy * gy + 80000;
    const ginv = 1 / g2;
    fx += -gy * ginv * 9000;
    fy += gx * ginv * 9000;

    // Pointer influence. Stronger when held down.
    if (pointer.active) {
      const mx = pointer.x;
      const my = pointer.y;
      const pdx = x - mx;
      const pdy = y - my;
      const p2 = pdx * pdx + pdy * pdy + 6000;
      const pinv = 1 / p2;
      const strength = pointer.down ? 1.0 : 0.45;
      fx += -pdx * pinv * 52000 * strength;
      fy += -pdy * pinv * 52000 * strength;
      fx += -pdy * pinv * 46000 * strength;
      fy += pdx * pinv * 46000 * strength;
    }

    return [fx, fy];
  }

  function particleCountFor(w, h) {
    const area = w * h;
    const base = Math.floor(area / 140);
    return clamp(base, 2600, 14000);
  }

  function buildParticles(rng) {
    const n = particleCountFor(state.w, state.h);
    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    const rad = Math.min(state.w, state.h) * (0.14 + rng() * 0.11);

    const ps = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const r = rad * Math.sqrt(rng());
      const x = cx + Math.cos(a) * r + (rng() - 0.5) * 40;
      const y = cy + Math.sin(a) * r + (rng() - 0.5) * 40;
      ps[i] = {
        x,
        y,
        px: x,
        py: y,
        vx: (rng() - 0.5) * 8,
        vy: (rng() - 0.5) * 8,
        k: rng(),
      };
    }
    return ps;
  }

  function reseed(nextSeed) {
    const raw = (nextSeed ?? "").trim();
    const s = raw.length ? raw : niceSeedFallback();
    state.seed = s;
    try {
      localStorage.setItem(STORE_KEY, s);
    } catch {}

    const seedU32 = hashStringToU32(s);
    const rng = mulberry32(seedU32);

    state.hue = Math.floor(rng() * 360);
    state.attractors = buildAttractors(rng);
    state.particles = buildParticles(rng);

    // Prime the frame.
    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();

    setStatus(`Seed set. Particles: ${state.particles.length}.`);
  }

  function uiSeedSet(s) {
    if (seedInput) seedInput.value = s;
  }

  function fmt(v, digits = 2) {
    return v.toFixed(digits);
  }

  function updateStatusLine() {
    const seedShort = state.seed.length > 20 ? state.seed.slice(0, 18) + "…" : state.seed;
    const trails = state.trails ? "trails on" : "trails off";
    const paused = state.paused ? "paused" : "running";
    const sound = state.soundEnabled ? "sound on" : "sound off";
    setStatus(
      `${paused} | ${trails} | heat ${fmt(state.heat, 2)} | ${sound} | particles ${state.particles.length} | seed ${seedShort}`
    );
  }

  function draw(ms) {
    const dtRaw = Math.min(0.05, Math.max(0.001, (ms - state.lastMs) / 1000));
    state.lastMs = ms;
    if (!state.paused) state.t += dtRaw * 0.9 * state.heat;

    if (state.trails) {
      ctx.fillStyle = "rgba(5, 5, 16, 0.075)";
      ctx.fillRect(0, 0, state.w, state.h);
    } else {
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, state.w, state.h);
    }

    const time = state.t;
    const ps = state.particles;
    const n = ps.length;
    const dt = dtRaw * (0.85 + state.heat * 0.55);

    let speedAcc = 0;
    const baseHue = state.hue;

    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 1.15;

    for (let i = 0; i < n; i++) {
      const p = ps[i];
      const x = p.x;
      const y = p.y;

      const [fx, fy] = fieldAt(x, y, time + p.k * 2.5);

      // Semi-implicit Euler.
      p.vx = (p.vx + fx * dt * 0.000015) * 0.988;
      p.vy = (p.vy + fy * dt * 0.000015) * 0.988;

      const vx = p.vx;
      const vy = p.vy;
      const sp = Math.hypot(vx, vy);
      speedAcc += sp;

      p.px = x;
      p.py = y;
      p.x = x + vx * dt * 60;
      p.y = y + vy * dt * 60;

      // Wrap edges to keep density.
      if (p.x < -40) p.x = state.w + 40;
      if (p.x > state.w + 40) p.x = -40;
      if (p.y < -40) p.y = state.h + 40;
      if (p.y > state.h + 40) p.y = -40;

      const hue = (baseHue + i * 0.018 + sp * 8) % 360;
      const alpha = clamp(0.06 + sp * 0.012, 0.05, 0.22);
      const light = clamp(52 + sp * 4.2, 50, 76);
      ctx.strokeStyle = `hsla(${hue}, 85%, ${light}%, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    state.avgSpeed = lerp(state.avgSpeed, speedAcc / Math.max(1, n), 0.07);
    updateAudio();

    if ((ms | 0) % 250 < 16) updateStatusLine();
    requestAnimationFrame(draw);
  }

  function initAudio() {
    if (state.audio) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;

    const ac = new Ctx();
    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.8;
    filter.connect(master);

    const oscA = ac.createOscillator();
    oscA.type = "triangle";
    oscA.frequency.value = 74;
    oscA.connect(filter);

    const oscB = ac.createOscillator();
    oscB.type = "sine";
    oscB.frequency.value = 111;
    oscB.connect(filter);

    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    oscA.start();
    oscB.start();
    lfo.start();

    state.audio = { ac, master, filter, oscA, oscB };
  }

  function toggleSound(fromUserGesture) {
    if (!state.soundEnabled) {
      initAudio();
      if (!state.audio) {
        setStatus("Sound is not available in this browser.");
        return;
      }
      if (fromUserGesture && state.audio.ac.state === "suspended") {
        state.audio.ac.resume().catch(() => {});
      }
      state.soundEnabled = true;
      setStatus("Sound on.");
      return;
    }

    state.soundEnabled = false;
    if (state.audio) state.audio.master.gain.value = 0.0;
    setStatus("Sound off.");
  }

  function updateAudio() {
    if (!state.audio) return;
    const { master, filter, oscA, oscB, ac } = state.audio;
    if (!state.soundEnabled) return;
    if (ac.state !== "running") return;

    const sp = clamp(state.avgSpeed, 0, 40);
    const heat = state.heat;

    const base = 60 + heat * 18;
    const drift = 0.55 + sp * 0.035;
    oscA.frequency.setTargetAtTime(base * 0.95, ac.currentTime, 0.06);
    oscB.frequency.setTargetAtTime(base * (1.5 + drift * 0.25), ac.currentTime, 0.06);

    const cutoff = clamp(280 + sp * 16 + heat * 60, 220, 2400);
    filter.frequency.setTargetAtTime(cutoff, ac.currentTime, 0.07);

    const targetGain = clamp(0.008 + sp * 0.0007, 0.006, 0.07);
    master.gain.setTargetAtTime(targetGain, ac.currentTime, 0.12);
  }

  function hookInputs() {
    const getXY = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = clamp(e.clientX - rect.left, 0, rect.width);
      const y = clamp(e.clientY - rect.top, 0, rect.height);
      return { x, y };
    };

    window.addEventListener(
      "pointermove",
      (e) => {
        const { x, y } = getXY(e);
        pointer.x = x;
        pointer.y = y;
        pointer.active = true;
      },
      { passive: true }
    );

    window.addEventListener(
      "pointerdown",
      (e) => {
        const { x, y } = getXY(e);
        pointer.x = x;
        pointer.y = y;
        pointer.down = true;
        pointer.active = true;
      },
      { passive: true }
    );

    window.addEventListener(
      "pointerup",
      () => {
        pointer.down = false;
      },
      { passive: true }
    );

    window.addEventListener(
      "wheel",
      (e) => {
        if (e.ctrlKey) return; // browser zoom gesture
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        state.heat = clamp(state.heat * factor, 0.2, 6.0);
        setStatus(`Heat: ${fmt(state.heat, 2)}.`);
      },
      { passive: true }
    );

    window.addEventListener("keydown", (e) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        state.paused = !state.paused;
        setStatus(state.paused ? "Paused." : "Running.");
      } else if (e.key === "t" || e.key === "T") {
        state.trails = !state.trails;
        setStatus(state.trails ? "Trails on." : "Trails off.");
      } else if (e.key === "m" || e.key === "M") {
        toggleSound(true);
      } else if (e.key === "r" || e.key === "R") {
        resetView();
      }
    });

    reseedBtn?.addEventListener("click", () => reseed(seedInput.value));
    resetViewBtn?.addEventListener("click", () => resetView());

    seedInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") reseed(seedInput.value);
    });

    // Start sound from any explicit click if already enabled.
    document.addEventListener(
      "pointerdown",
      () => {
        if (!state.soundEnabled || !state.audio) return;
        if (state.audio.ac.state === "suspended") state.audio.ac.resume().catch(() => {});
      },
      { passive: true }
    );
  }

  function boot() {
    sizeCanvas();
    hookInputs();

    let initial = "";
    try {
      initial = localStorage.getItem(STORE_KEY) || "";
    } catch {}
    if (!initial) initial = "axiom";
    uiSeedSet(initial);

    reseed(initial);
    resetView();
    requestAnimationFrame(draw);
  }

  window.addEventListener("resize", () => {
    sizeCanvas();
    reseed(state.seed);
  });

  boot();
})();
