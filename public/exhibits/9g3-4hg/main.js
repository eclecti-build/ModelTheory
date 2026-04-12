(() => {
  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const soundBtn = document.getElementById("soundBtn");
  const resetBtn = document.getElementById("resetBtn");

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const state = {
    w: 1,
    h: 1,
    t: 0,
    pointer: { x: 0.5, y: 0.5, down: false, strength: 0 },
    seeds: [],
    petals: [],
    reduceMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
  };

  // Small deterministic RNG.
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Use slug-derived seed.
  const slugSeed = Array.from("9g3-4hg").reduce((acc, ch) => ((acc * 33) ^ ch.charCodeAt(0)) >>> 0, 5381);
  let rand = mulberry32(slugSeed);

  function resize() {
    const r = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(r.width));
    state.h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function bg() {
    ctx.fillStyle = "#070812";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function addSeed(x, y, power = 1) {
    const hue = 190 + rand() * 140;
    state.seeds.push({
      x,
      y,
      r: 2 + rand() * 2,
      hue,
      born: state.t,
      power,
    });
    for (let i = 0; i < 22; i++) {
      state.petals.push(makePetal(x, y, hue, power));
    }
  }

  function makePetal(x, y, hue, power) {
    const a = rand() * Math.PI * 2;
    const sp = (0.4 + rand() * 1.3) * (0.6 + power * 0.6);
    return {
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 240 + rand() * 220,
      age: 0,
      hue,
      size: 0.7 + rand() * 2.2,
      tw: rand() * 10,
    };
  }

  // Audio (optional).
  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    const ac = new AudioCtx();
    const master = ac.createGain();
    master.gain.value = 0;
    master.connect(ac.destination);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    filter.connect(master);

    const oscA = ac.createOscillator();
    const oscB = ac.createOscillator();
    oscA.type = "sine";
    oscB.type = "triangle";
    const gA = ac.createGain();
    const gB = ac.createGain();
    gA.gain.value = 0.08;
    gB.gain.value = 0.05;
    oscA.connect(gA).connect(filter);
    oscB.connect(gB).connect(filter);
    oscA.start();
    oscB.start();

    audio = { ac, master, filter, oscA, oscB, enabled: false };
    return audio;
  }

  function setSound(on) {
    const a = ensureAudio();
    if (!a) {
      soundBtn.textContent = "Sound: unavailable";
      soundBtn.disabled = true;
      return;
    }
    a.enabled = on;
    const now = a.ac.currentTime;
    const target = on ? 0.85 : 0;
    a.master.gain.cancelScheduledValues(now);
    a.master.gain.setTargetAtTime(target, now, 0.06);
    soundBtn.textContent = on ? "Sound: on" : "Sound: off";
  }

  function updateAudio() {
    if (!audio || !audio.enabled) return;
    const p = state.pointer;
    const energy = clamp(p.strength, 0, 1);
    const seedCount = state.seeds.length;
    const base = 84 + seedCount * 1.6;
    const bend = 60 + 160 * (0.2 + energy);
    audio.oscA.frequency.value = base + bend * (p.x - 0.5);
    audio.oscB.frequency.value = base * 1.5 + bend * (0.5 - p.y);
    audio.filter.frequency.value = 550 + 1400 * energy;
  }

  function step(dt) {
    state.t += dt;

    // Pointer strength has inertia.
    state.pointer.strength = clamp(state.pointer.strength + (state.pointer.down ? 0.025 : -0.04), 0, 1);

    // Petals drift through a curl-like field.
    const px = state.pointer.x * state.w;
    const py = state.pointer.y * state.h;
    const pull = 0.65 + state.pointer.strength * 1.2;

    for (const pt of state.petals) {
      const dx = pt.x - px;
      const dy = pt.y - py;
      const d2 = dx * dx + dy * dy + 1;
      const inv = 1 / Math.sqrt(d2);
      const nx = dx * inv;
      const ny = dy * inv;

      // Swirl around pointer, with mild attraction.
      const swirl = 0.9 + 0.6 * Math.sin((state.t + pt.tw) * 0.02);
      pt.vx += (-ny * swirl - nx * 0.2) * (pull / d2) * 220;
      pt.vy += (nx * swirl - ny * 0.2) * (pull / d2) * 220;

      // Gentle gravity and damping.
      pt.vy += 0.0035;
      pt.vx *= 0.985;
      pt.vy *= 0.985;
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.age += 1;
    }

    // Cull old petals.
    state.petals = state.petals.filter((p) => p.age < p.life);

    // Slowly shed new petals from existing seeds.
    if (!state.reduceMotion) {
      for (const s of state.seeds) {
        if (rand() < 0.06) state.petals.push(makePetal(s.x, s.y, s.hue, s.power));
      }
    }

    updateAudio();
  }

  function draw() {
    bg();

    // Soft vignette.
    const g = ctx.createRadialGradient(state.w * 0.5, state.h * 0.45, 0, state.w * 0.5, state.h * 0.5, Math.max(state.w, state.h) * 0.7);
    g.addColorStop(0, "rgba(30, 25, 72, 0.0)");
    g.addColorStop(1, "rgba(0, 0, 0, 0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    // Petals.
    ctx.globalCompositeOperation = "lighter";
    for (const p of state.petals) {
      const k = 1 - p.age / p.life;
      const a = 0.06 + 0.22 * k;
      ctx.fillStyle = `hsla(${p.hue}, 90%, ${55 + 12 * k}%, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + 1.2 * k), 0, Math.PI * 2);
      ctx.fill();
    }

    // Seeds.
    ctx.globalCompositeOperation = "screen";
    for (const s of state.seeds) {
      const age = clamp((state.t - s.born) / 800, 0, 1);
      const rr = s.r + age * 8 * (0.5 + s.power * 0.6);
      ctx.strokeStyle = `hsla(${s.hue}, 95%, 65%, ${0.25 + 0.25 * age})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";

    // Status text.
    const s = state.seeds.length;
    statusEl.textContent = s === 0 ? "No seeds yet." : `${s} seed${s === 1 ? "" : "s"} planted.`;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(32, now - last);
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function toNorm(e) {
    const r = canvas.getBoundingClientRect();
    const x = clamp((e.clientX - r.left) / r.width, 0, 1);
    const y = clamp((e.clientY - r.top) / r.height, 0, 1);
    return { x, y };
  }

  function clearAll() {
    state.seeds = [];
    state.petals = [];
    if (audio?.enabled) setSound(false);
  }

  canvas.addEventListener("pointermove", (e) => {
    const p = toNorm(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  });

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    const p = toNorm(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.down = true;
    addSeed(p.x * state.w, p.y * state.h, 0.6);
  });

  canvas.addEventListener("pointerup", () => {
    state.pointer.down = false;
  });

  let holdTimer = 0;
  canvas.addEventListener("pointerdown", () => {
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      const x = state.pointer.x * state.w;
      const y = state.pointer.y * state.h;
      addSeed(x, y, 1.4);
      addSeed(x + (rand() - 0.5) * 40, y + (rand() - 0.5) * 40, 1.2);
      addSeed(x + (rand() - 0.5) * 40, y + (rand() - 0.5) * 40, 1.0);
    }, 420);
  });

  canvas.addEventListener("pointerup", () => window.clearTimeout(holdTimer));
  canvas.addEventListener("pointercancel", () => window.clearTimeout(holdTimer));

  soundBtn.addEventListener("click", async () => {
    const a = ensureAudio();
    if (!a) return;
    if (a.ac.state === "suspended") await a.ac.resume();
    setSound(!a.enabled);
  });

  resetBtn.addEventListener("click", () => clearAll());

  window.addEventListener("resize", resize);
  resize();
  bg();
  requestAnimationFrame(frame);
})();
