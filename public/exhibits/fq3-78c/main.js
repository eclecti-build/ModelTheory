(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

  const btnAudio = /** @type {HTMLButtonElement} */ ($("#btn-audio"));
  const btnMute = /** @type {HTMLButtonElement} */ ($("#btn-mute"));
  const btnReset = /** @type {HTMLButtonElement} */ ($("#btn-reset"));
  const btnNewSeed = /** @type {HTMLButtonElement} */ ($("#btn-new-seed"));
  const seedValueEl = $("#seed-value");
  const statusEl = $("#status");

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const STORAGE_KEY = "fq3-78c:v1";

  /** @returns {{seed: number, muted: boolean}} */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) throw new Error("no state");
      const parsed = JSON.parse(raw);
      const seed = Number.isFinite(parsed?.seed) ? parsed.seed : 0;
      const muted = Boolean(parsed?.muted);
      return { seed, muted };
    } catch {
      return { seed: 0, muted: false };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ seed: state.seed, muted: state.muted }));
    } catch {
      // ignore
    }
  }

  function hashToU32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  const state = loadState();
  if (!state.seed) {
    const salt = `${Date.now()}|${Math.random()}|${navigator.userAgent}`;
    state.seed = hashToU32(salt);
    saveState();
  }

  seedValueEl.textContent = String(state.seed >>> 0);

  /** @type {ReturnType<typeof mulberry32>} */
  let rand = mulberry32(state.seed);

  const pointer = {
    x: 0.5,
    y: 0.5,
    down: false,
    active: false,
  };

  /** @type {{x:number,y:number,vx:number,vy:number,age:number,hue:number,prevx:number,prevy:number}[]} */
  let agents = [];

  const view = {
    w: 1,
    h: 1,
    dpr: 1,
    t: 0,
    last: performance.now(),
  };

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    view.w = w;
    view.h = h;
    view.dpr = dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function targetAgentCount() {
    const area = (view.w * view.h) / (view.dpr * view.dpr);
    const base = prefersReducedMotion ? 360 : 780;
    const scaled = base * clamp(area / (900 * 650), 0.65, 1.35);
    return Math.floor(clamp(scaled, prefersReducedMotion ? 220 : 420, prefersReducedMotion ? 520 : 1200));
  }

  function resetAgents() {
    rand = mulberry32(state.seed);
    agents = [];
    const n = targetAgentCount();
    for (let i = 0; i < n; i++) {
      const x = rand() * view.w;
      const y = rand() * view.h;
      const hue = 190 + Math.floor(rand() * 160);
      agents.push({
        x,
        y,
        prevx: x,
        prevy: y,
        vx: (rand() - 0.5) * 0.6,
        vy: (rand() - 0.5) * 0.6,
        age: rand() * 1,
        hue,
      });
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(11, 15, 20, 1)";
    ctx.fillRect(0, 0, view.w, view.h);
    status("Reset.");
  }

  function status(msg) {
    statusEl.textContent = msg;
  }

  function fieldAt(x, y, t) {
    const nx = x / view.w;
    const ny = y / view.h;

    const px = pointer.active ? pointer.x : 0.5;
    const py = pointer.active ? pointer.y : 0.5;

    const dx = nx - px;
    const dy = ny - py;
    const d2 = dx * dx + dy * dy;
    const pull = Math.exp(-d2 * (pointer.down ? 18 : 10));

    const a = 2.7;
    const b = 3.3;
    const c = 1.9;
    const drift =
      Math.sin((nx * a + t * 0.00018) * Math.PI * 2) +
      Math.cos((ny * b - t * 0.00014) * Math.PI * 2) +
      0.65 * Math.sin(((nx + ny) * c + t * 0.00011) * Math.PI * 2);

    const twist = Math.atan2(dy, dx);
    const angle = drift * 1.25 + twist * (0.85 * pull) + (state.seed % 997) * 0.0009;

    return {
      fx: Math.cos(angle),
      fy: Math.sin(angle),
      pull,
    };
  }

  function step(dt) {
    const t = view.t;
    const w = view.w;
    const h = view.h;

    const fade = prefersReducedMotion ? 0.18 : 0.075;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(11, 15, 20, ${fade})`;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const speedScale = pointer.down ? 1.4 : 1.05;
    const noiseScale = 0.92 + 0.18 * Math.sin(t * 0.00025);
    const lineW = prefersReducedMotion ? 1.0 : 0.85;

    let speedSum = 0;

    for (let i = 0; i < agents.length; i++) {
      const p = agents[i];

      const f = fieldAt(p.x, p.y, t);
      const fx = f.fx * noiseScale;
      const fy = f.fy * noiseScale;

      p.vx = lerp(p.vx, fx * (0.92 + 1.35 * f.pull) * speedScale, 0.06 + 0.06 * f.pull);
      p.vy = lerp(p.vy, fy * (0.92 + 1.35 * f.pull) * speedScale, 0.06 + 0.06 * f.pull);

      const maxV = pointer.down ? 3.2 : 2.4;
      const vmag = Math.hypot(p.vx, p.vy);
      if (vmag > maxV) {
        const s = maxV / (vmag || 1);
        p.vx *= s;
        p.vy *= s;
      }

      p.prevx = p.x;
      p.prevy = p.y;
      p.x += p.vx * dt * 0.06;
      p.y += p.vy * dt * 0.06;

      if (p.x < -10) p.x += w + 20;
      if (p.x > w + 10) p.x -= w + 20;
      if (p.y < -10) p.y += h + 20;
      if (p.y > h + 10) p.y -= h + 20;

      const sp = Math.hypot(p.x - p.prevx, p.y - p.prevy);
      speedSum += sp;

      p.age += dt * 0.00035;
      const a = 0.12 + 0.20 * (0.5 + 0.5 * Math.sin(p.age * 6.283));
      const hue = (p.hue + 26 * Math.sin(p.age * 2.2)) % 360;

      ctx.strokeStyle = `hsla(${hue}, 90%, 65%, ${a})`;
      ctx.lineWidth = lineW * view.dpr;
      ctx.beginPath();
      ctx.moveTo(p.prevx, p.prevy);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    return speedSum / Math.max(1, agents.length);
  }

  function updateAgentCountIfNeeded() {
    const target = targetAgentCount();
    if (agents.length === target) return;
    if (agents.length < target) {
      const add = Math.min(target - agents.length, 80);
      for (let i = 0; i < add; i++) {
        const x = rand() * view.w;
        const y = rand() * view.h;
        const hue = 190 + Math.floor(rand() * 160);
        agents.push({
          x,
          y,
          prevx: x,
          prevy: y,
          vx: (rand() - 0.5) * 0.6,
          vy: (rand() - 0.5) * 0.6,
          age: rand() * 1,
          hue,
        });
      }
    } else {
      agents.length = target;
    }
  }

  // Audio
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {{osc: OscillatorNode, g: GainNode, f: BiquadFilterNode}[] | null} */
  let voices = null;

  function audioSupported() {
    return typeof window.AudioContext === "function" || typeof window.webkitAudioContext === "function";
  }

  function ensureAudio() {
    if (!audioSupported()) return false;
    if (ac) return true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ac = new Ctx();
    master = ac.createGain();
    master.gain.value = state.muted ? 0 : 0.55;
    master.connect(ac.destination);

    const vcount = prefersReducedMotion ? 4 : 6;
    voices = [];
    for (let i = 0; i < vcount; i++) {
      const osc = ac.createOscillator();
      const f = ac.createBiquadFilter();
      const g = ac.createGain();

      osc.type = i % 2 === 0 ? "triangle" : "sine";
      f.type = "bandpass";
      f.Q.value = 8 + i * 1.2;
      g.gain.value = 0.00001;

      osc.connect(f);
      f.connect(g);
      g.connect(master);
      osc.start();
      voices.push({ osc, g, f });
    }

    return true;
  }

  async function startOrResumeAudio() {
    if (!ensureAudio()) {
      btnAudio.disabled = true;
      btnAudio.textContent = "Audio unavailable";
      status("Audio is not available here. Visual only.");
      return;
    }
    try {
      if (ac && ac.state !== "running") await ac.resume();
      btnAudio.textContent = "Audio on";
      status(state.muted ? "Muted." : "Audio is on.");
    } catch {
      status("Could not start audio. Visual only.");
    }
  }

  function setMuted(m) {
    state.muted = Boolean(m);
    if (master) master.gain.value = state.muted ? 0 : 0.55;
    btnMute.textContent = state.muted ? "Unmute" : "Mute";
    saveState();
    status(state.muted ? "Muted." : "Unmuted.");
  }

  function tickAudio(avgSpeed) {
    if (!ac || !master || !voices) return;
    if (ac.state !== "running") return;

    const px = pointer.active ? pointer.x : 0.5;
    const py = pointer.active ? pointer.y : 0.5;

    const s = clamp(avgSpeed * 0.65, 0, 1);
    const base = 90 + 320 * (1 - py);
    const spread = 26 + 110 * px;

    const now = ac.currentTime;
    const targetGain = state.muted ? 0 : (pointer.down ? 0.06 : 0.04) + 0.07 * s;

    for (let i = 0; i < voices.length; i++) {
      const v = voices[i];
      const r = (i + 1) / (voices.length + 1);
      const det = (r - 0.5) * spread;
      const hz = base + det + 40 * Math.sin(view.t * 0.0002 + i * 0.9);
      const cutoff = clamp(hz * (2.8 + 2.0 * s), 120, 5000);

      v.osc.frequency.setTargetAtTime(hz, now, 0.06);
      v.f.frequency.setTargetAtTime(cutoff, now, 0.06);
      v.g.gain.setTargetAtTime(targetGain / voices.length, now, 0.07);
    }
  }

  function setSeed(newSeed) {
    state.seed = newSeed >>> 0;
    seedValueEl.textContent = String(state.seed >>> 0);
    saveState();
    resetAgents();
  }

  function newSeed() {
    const s = hashToU32(`${Date.now()}|${Math.random()}|${(state.seed + 1) >>> 0}`);
    setSeed(s);
  }

  function animationFrame(now) {
    const dt = clamp(now - view.last, 4, 34);
    view.last = now;
    view.t += dt;

    updateAgentCountIfNeeded();
    const avgSpeed = step(dt);
    tickAudio(avgSpeed);

    requestAnimationFrame(animationFrame);
  }

  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const y = (ev.clientY - rect.top) / Math.max(1, rect.height);
    pointer.x = clamp(x, 0, 1);
    pointer.y = clamp(y, 0, 1);
    pointer.active = true;
  }

  function onPointerDown(ev) {
    pointer.down = true;
    onPointerMove(ev);
    void startOrResumeAudio();
  }

  function onPointerUp() {
    pointer.down = false;
  }

  function onKey(ev) {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    if (k === "m") setMuted(!state.muted);
    if (k === "r") resetAgents();
    if (k === " " || k === "enter") void startOrResumeAudio();
  }

  function init() {
    resize();
    resetAgents();

    btnMute.textContent = state.muted ? "Unmute" : "Mute";
    btnAudio.textContent = audioSupported() ? "Start audio" : "Audio unavailable";
    if (!audioSupported()) {
      btnAudio.disabled = true;
      status("Audio is not available here. Visual only.");
    } else {
      status("Click once to enable audio.");
    }

    window.addEventListener("resize", () => {
      resize();
      resetAgents();
    }, { passive: true });

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("keydown", onKey);

    btnAudio.addEventListener("click", () => void startOrResumeAudio());
    btnMute.addEventListener("click", () => setMuted(!state.muted));
    btnReset.addEventListener("click", () => resetAgents());
    btnNewSeed.addEventListener("click", () => newSeed());

    requestAnimationFrame(animationFrame);
  }

  init();
})();
