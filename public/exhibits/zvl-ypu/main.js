(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const moodEl = document.getElementById("mood");
  const densityEl = document.getElementById("density");
  const trailEl = document.getElementById("trail");
  const palEl = document.getElementById("pal");
  const resetEl = document.getElementById("reset");
  const soundEl = document.getElementById("sound");

  const prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const palettes = {
    night: {
      bg: "#070a10",
      ink: ["#a8c6ff", "#94f3ff", "#d3a6ff", "#ffffff"],
    },
    ember: {
      bg: "#0b0606",
      ink: ["#ffb86b", "#ff4d6d", "#ffd6a3", "#ffe8d1"],
    },
    pond: {
      bg: "#041014",
      ink: ["#78ffd6", "#41c7ff", "#b6ff8a", "#e7fffb"],
    },
    paper: {
      bg: "#f4f1ea",
      ink: ["#0f172a", "#1d4ed8", "#7c3aed", "#dc2626"],
    },
  };

  const storeKey = "zvl-ypu.soft-proofs.v1";
  const store = {
    load() {
      try {
        const raw = localStorage.getItem(storeKey);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    save(state) {
      try {
        localStorage.setItem(storeKey, JSON.stringify(state));
      } catch {
        // ignore
      }
    },
  };

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    t: 0,
    mood: "calm",
    palette: "night",
    density: prefersReducedMotion ? 1100 : 2400,
    trail: 12,
    pointerDown: false,
    lastSeedAt: null,
    seeds: [],
    particles: [],
    audio: null,
    soundOn: false,
  };

  const saved = store.load();
  if (saved && typeof saved === "object") {
    if (typeof saved.mood === "string") state.mood = saved.mood;
    if (typeof saved.palette === "string") state.palette = saved.palette;
    if (typeof saved.density === "number") state.density = saved.density;
    if (typeof saved.trail === "number") state.trail = saved.trail;
    if (typeof saved.soundOn === "boolean") state.soundOn = saved.soundOn;
  }

  moodEl.value = state.mood;
  palEl.value = state.palette;
  densityEl.value = String(clamp(Math.round(state.density), 200, 6000));
  trailEl.value = String(clamp(Math.round(state.trail), 1, 40));

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand(seed) {
    const x = Math.sin(seed * 999.123 + seed * seed * 0.0031) * 43758.5453123;
    return x - Math.floor(x);
  }

  function setTheme() {
    const p = palettes[state.palette] || palettes.night;
    document.documentElement.style.setProperty("--bg", p.bg);
    const hudBg = state.palette === "paper" ? "rgba(255, 255, 255, 0.66)" : "rgba(7, 10, 16, 0.62)";
    const hudBorder = state.palette === "paper" ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.12)";
    const hudText = state.palette === "paper" ? "rgba(0, 0, 0, 0.86)" : "rgba(255, 255, 255, 0.92)";
    const hudSub = state.palette === "paper" ? "rgba(0, 0, 0, 0.62)" : "rgba(255, 255, 255, 0.7)";
    document.documentElement.style.setProperty("--hudBg", hudBg);
    document.documentElement.style.setProperty("--hudBorder", hudBorder);
    document.documentElement.style.setProperty("--hudText", hudText);
    document.documentElement.style.setProperty("--hudSub", hudSub);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    reset(false);
  }

  function fadeAlpha() {
    const tr = clamp(state.trail, 1, 40);
    const a = 0.08 * (1 - tr / 40) + 0.006;
    return clamp(a, 0.004, 0.11);
  }

  function addSeed(x, y, strength = 1) {
    const s = {
      x,
      y,
      strength,
      phase: rand(x * 0.01 + y * 0.02 + state.t * 0.0001) * Math.PI * 2,
      born: state.t,
    };
    state.seeds.push(s);
    if (state.seeds.length > 24) state.seeds.shift();
  }

  function reseed() {
    state.seeds.length = 0;
    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    const r = Math.min(state.w, state.h) * 0.22;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addSeed(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1);
    }
    addSeed(cx, cy, 1.2);
  }

  function rebuildParticles() {
    const target = clamp(Math.round(state.density), 200, 6000);
    const capped = prefersReducedMotion ? Math.min(target, 1600) : target;
    const next = [];
    const p = palettes[state.palette] || palettes.night;

    for (let i = 0; i < capped; i++) {
      const s = i + 1;
      next.push({
        x: rand(s * 1.1) * state.w,
        y: rand(s * 1.7) * state.h,
        vx: 0,
        vy: 0,
        hue: i % p.ink.length,
        age: rand(s * 2.9) * 2000,
      });
    }
    state.particles = next;
  }

  function moodParams() {
    if (state.mood === "storm") {
      return { swirl: 2.1, drift: 1.15, jitter: 0.7, pull: 0.15, line: 1.0 };
    }
    if (state.mood === "glass") {
      return { swirl: 1.2, drift: 0.75, jitter: 0.25, pull: 0.08, line: 0.8 };
    }
    return { swirl: 1.55, drift: 0.95, jitter: 0.45, pull: 0.12, line: 0.9 };
  }

  function flow(x, y, t) {
    const mp = moodParams();
    let fx = 0;
    let fy = 0;

    const mx = state.w ? x / state.w : 0;
    const my = state.h ? y / state.h : 0;

    const base =
      Math.sin(mx * 6.0 + t * 0.00055) * 0.7 +
      Math.cos(my * 5.0 - t * 0.00045) * 0.8 +
      Math.sin((mx + my) * 4.0 + t * 0.00025) * 0.35;

    fx += Math.cos(base * 2.1 + mx * 2.6 - t * 0.00032) * mp.drift;
    fy += Math.sin(base * 2.0 + my * 2.4 + t * 0.00028) * mp.drift;

    for (let i = 0; i < state.seeds.length; i++) {
      const s = state.seeds[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const r2 = dx * dx + dy * dy + 90;
      const inv = (s.strength * 520) / r2;
      const wobble = 0.65 + 0.35 * Math.sin(s.phase + t * 0.0012);

      fx += (-dy * inv) * mp.swirl * wobble;
      fy += (dx * inv) * mp.swirl * wobble;

      fx += (dx * inv) * mp.pull;
      fy += (dy * inv) * mp.pull;
    }

    const j =
      Math.sin(mx * 26.0 + t * 0.0017) * Math.cos(my * 22.0 - t * 0.0014);
    fx += Math.cos(j * 6.0 + base) * mp.jitter;
    fy += Math.sin(j * 6.0 - base) * mp.jitter;

    const scale = state.mood === "glass" ? 0.42 : 0.58;
    return { x: fx * scale, y: fy * scale };
  }

  function step(dt) {
    const p = palettes[state.palette] || palettes.night;
    const bg = p.bg;
    ctx.fillStyle = withAlpha(bg, fadeAlpha());
    ctx.fillRect(0, 0, state.w, state.h);

    const mp = moodParams();
    ctx.lineWidth = mp.line;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let speedSum = 0;

    for (let i = 0; i < state.particles.length; i++) {
      const q = state.particles[i];
      const px = q.x;
      const py = q.y;

      const f = flow(q.x, q.y, state.t);
      q.vx = lerp(q.vx, f.x, 0.05);
      q.vy = lerp(q.vy, f.y, 0.05);

      q.x += q.vx * dt * 0.06;
      q.y += q.vy * dt * 0.06;
      q.age += dt;

      if (q.x < -20) q.x = state.w + 20;
      if (q.x > state.w + 20) q.x = -20;
      if (q.y < -20) q.y = state.h + 20;
      if (q.y > state.h + 20) q.y = -20;

      const v = Math.hypot(q.vx, q.vy);
      speedSum += v;

      const ink = p.ink[q.hue % p.ink.length];
      const a = state.mood === "glass" ? 0.22 : 0.17;
      ctx.strokeStyle = withAlpha(ink, a);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();

      if (q.age > 20000 && rand(q.age * 0.001 + i) > 0.995) {
        q.x = rand(state.t * 0.0001 + i * 3.1) * state.w;
        q.y = rand(state.t * 0.0001 + i * 2.9) * state.h;
        q.vx = 0;
        q.vy = 0;
        q.age = 0;
      }
    }

    if (state.soundOn && state.audio) {
      const avg = speedSum / Math.max(1, state.particles.length);
      updateAudio(avg);
    }
  }

  function withAlpha(hex, a) {
    const c = hex.replace("#", "");
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function reset(full = true) {
    setTheme();
    if (full) reseed();
    rebuildParticles();
    const p = palettes[state.palette] || palettes.night;
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function savePrefs() {
    store.save({
      mood: state.mood,
      palette: state.palette,
      density: state.density,
      trail: state.trail,
      soundOn: state.soundOn,
    });
  }

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(ev.clientX - r.left, 0, r.width);
    const y = clamp(ev.clientY - r.top, 0, r.height);
    return { x, y };
  }

  function seedFromPointer(ev, strength) {
    const { x, y } = pointerPos(ev);
    addSeed(x, y, strength);
    pingAudio(x, y);
  }

  canvas.addEventListener("pointerdown", (ev) => {
    state.pointerDown = true;
    state.lastSeedAt = null;
    canvas.setPointerCapture(ev.pointerId);
    seedFromPointer(ev, 1.1);
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!state.pointerDown) return;
    const { x, y } = pointerPos(ev);
    const last = state.lastSeedAt;
    const d = last ? Math.hypot(x - last.x, y - last.y) : 999;
    if (d > 18) {
      addSeed(x, y, 0.9);
      state.lastSeedAt = { x, y };
    }
  });

  function endPointer() {
    state.pointerDown = false;
    state.lastSeedAt = null;
  }

  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  moodEl.addEventListener("change", () => {
    state.mood = moodEl.value;
    savePrefs();
  });

  palEl.addEventListener("change", () => {
    state.palette = palEl.value;
    setTheme();
    reset(false);
    savePrefs();
  });

  densityEl.addEventListener("input", () => {
    state.density = Number(densityEl.value);
    rebuildParticles();
    savePrefs();
  });

  trailEl.addEventListener("input", () => {
    state.trail = Number(trailEl.value);
    savePrefs();
  });

  resetEl.addEventListener("click", () => {
    reset(true);
  });

  soundEl.addEventListener("click", async () => {
    state.soundOn = !state.soundOn;
    if (state.soundOn) {
      await ensureAudio();
    } else {
      stopAudio();
    }
    soundEl.setAttribute("aria-pressed", String(state.soundOn));
    soundEl.textContent = state.soundOn ? "Sound on" : "Sound off";
    savePrefs();
  });

  async function ensureAudio() {
    if (state.audio && state.audio.ctx && state.audio.ctx.state !== "closed") {
      if (state.audio.ctx.state === "suspended") {
        try {
          await state.audio.ctx.resume();
        } catch {
          // ignore
        }
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      state.soundOn = false;
      soundEl.setAttribute("aria-pressed", "false");
      soundEl.textContent = "Sound unavailable";
      return;
    }

    const ctxA = new AudioCtx();
    const master = ctxA.createGain();
    master.gain.value = 0.0;
    master.connect(ctxA.destination);

    const filter = ctxA.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 600;
    filter.Q.value = 0.65;
    filter.connect(master);

    const osc1 = ctxA.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = 110;
    const osc2 = ctxA.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 220;

    const g1 = ctxA.createGain();
    const g2 = ctxA.createGain();
    g1.gain.value = 0.12;
    g2.gain.value = 0.06;

    osc1.connect(g1).connect(filter);
    osc2.connect(g2).connect(filter);
    osc1.start();
    osc2.start();

    const now = ctxA.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(0.0, now);
    master.gain.linearRampToValueAtTime(0.18, now + 0.18);

    state.audio = { ctx: ctxA, master, filter, osc1, osc2 };
  }

  function stopAudio() {
    if (!state.audio) return;
    const a = state.audio;
    state.audio = null;
    try {
      const now = a.ctx.currentTime;
      a.master.gain.cancelScheduledValues(now);
      a.master.gain.setValueAtTime(a.master.gain.value, now);
      a.master.gain.linearRampToValueAtTime(0.0, now + 0.15);
      setTimeout(() => {
        try {
          a.osc1.stop();
          a.osc2.stop();
          a.ctx.close();
        } catch {
          // ignore
        }
      }, 220);
    } catch {
      // ignore
    }
  }

  function updateAudio(avgSpeed) {
    const a = state.audio;
    if (!a) return;
    const now = a.ctx.currentTime;

    const mood = state.mood;
    const sp = clamp(avgSpeed, 0, 7);
    const base = mood === "storm" ? 92 : mood === "glass" ? 124 : 110;
    const spread = mood === "storm" ? 110 : mood === "glass" ? 70 : 85;
    const f1 = base + sp * spread;
    const f2 = f1 * (mood === "glass" ? 1.5 : 2.0);

    a.osc1.frequency.setTargetAtTime(f1, now, 0.06);
    a.osc2.frequency.setTargetAtTime(f2, now, 0.06);

    const cutoff = state.palette === "paper" ? 1200 : 800;
    a.filter.frequency.setTargetAtTime(cutoff + sp * 900, now, 0.08);
  }

  function pingAudio(x, y) {
    if (!state.soundOn || !state.audio) return;
    const a = state.audio;
    const now = a.ctx.currentTime;

    const sx = state.w ? x / state.w : 0.5;
    const sy = state.h ? y / state.h : 0.5;
    const f = 220 + sx * 520 + (1 - sy) * 240;

    const o = a.ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    const g = a.ctx.createGain();
    g.gain.value = 0.0;
    o.connect(g).connect(a.filter);

    g.gain.setValueAtTime(0.0, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
    o.start(now);
    o.stop(now + 0.22);
  }

  function tick(now) {
    const dt = clamp(now - (state._lastNow || now), 0, 40);
    state._lastNow = now;
    state.t = now - state.t0;
    step(dt);
    requestAnimationFrame(tick);
  }

  setTheme();
  resize();
  reseed();
  rebuildParticles();
  soundEl.setAttribute("aria-pressed", String(state.soundOn));
  soundEl.textContent = state.soundOn ? "Sound on" : "Sound off";
  if (state.soundOn) {
    ensureAudio();
  }

  addEventListener("resize", () => resize(), { passive: true });
  requestAnimationFrame(tick);
})();

