/* eslint-disable no-unused-vars */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const scene = $("scene");
  const chimesGroup = $("chimes");
  const windValueEl = $("windValue");
  const statusEl = $("status");
  const soundBtn = $("soundBtn");
  const muteBtn = $("muteBtn");
  const resetBtn = $("resetBtn");

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const CONFIG = {
    viewW: 1000,
    viewH: 700,
    anchorY: 182,
    bobMinY: 255,
    bobMaxY: 610,
    count: 9,
    gravity: 550,
    drag: 0.0085,
    windBase: 340,
    windGust: 900,
    constraintIterations: 3,
    collisionIters: 2,
    collisionFriction: 0.02,
    collisionRestitution: 0.08,
    maxDt: 1 / 30,
  };

  const state = {
    windTarget: 0,
    wind: 0,
    gust: 0.55,
    paused: prefersReducedMotion,
    pointerDown: false,
    rafId: 0,
    lastT: 0,
  };

  const rng = mulberry32(seedFromSlug("p8z-7vj"));

  // ---------- SVG helpers ----------

  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (name) => document.createElementNS(NS, name);

  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  }

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function seedFromSlug(slug) {
    let h = 2166136261;
    for (let i = 0; i < slug.length; i++) {
      h ^= slug.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hsl(h, s, l, a = 1) {
    return `hsla(${h} ${s}% ${l}% / ${a})`;
  }

  // ---------- Chime simulation ----------

  function makeChime(i) {
    const x = lerp(220, 780, i / (CONFIG.count - 1));
    const jitter = (rng() - 0.5) * 24;
    const anchor = { x: x + jitter, y: CONFIG.anchorY + (rng() - 0.5) * 10 };

    const length = lerp(195, 360, 0.15 + 0.85 * rng());
    const restLen = length;

    const r = lerp(16, 30, rng());
    const y = clamp(anchor.y + restLen, CONFIG.bobMinY, CONFIG.bobMaxY);
    const px = anchor.x + (rng() - 0.5) * 30;
    const py = y + (rng() - 0.5) * 22;

    const hue = Math.round(lerp(190, 330, rng()));
    const sat = Math.round(lerp(55, 82, rng()));
    const light = Math.round(lerp(48, 64, rng()));

    const g = svgEl("g");
    const string = svgEl("path");
    const bob = svgEl("circle");
    const halo = svgEl("circle");

    const stroke = hsl(hue, sat, 38, 0.35);
    const fill = hsl(hue, sat, light, 0.95);
    const shine = hsl(hue, sat, Math.min(92, light + 28), 0.65);

    setAttrs(string, {
      d: `M ${anchor.x} ${anchor.y} L ${px} ${py}`,
      fill: "none",
      stroke,
      "stroke-width": 2.3,
      "stroke-linecap": "round",
    });

    setAttrs(halo, {
      cx: px,
      cy: py,
      r: r * 1.95,
      fill: shine,
      opacity: 0.0,
    });

    setAttrs(bob, {
      cx: px,
      cy: py,
      r,
      fill,
      stroke: hsl(hue, sat, 30, 0.2),
      "stroke-width": 1.2,
    });

    g.appendChild(string);
    g.appendChild(halo);
    g.appendChild(bob);

    return {
      i,
      anchor,
      len: restLen,
      r,
      pos: { x: px, y: py },
      prev: { x: px, y: py },
      el: { g, string, bob, halo },
      color: { hue, sat, light },
      hitEnergy: 0,
      lastHitT: -999,
      tone: toneForIndex(i, hue),
    };
  }

  function toneForIndex(i, hue) {
    const base = 220 + (hue % 50) * 1.2;
    const steps = [0, 3, 5, 7, 10, 12];
    const step = steps[i % steps.length];
    return base * Math.pow(2, step / 12);
  }

  const chimes = [];

  function buildScene() {
    chimesGroup.innerHTML = "";
    chimes.length = 0;
    for (let i = 0; i < CONFIG.count; i++) {
      const c = makeChime(i);
      chimes.push(c);
      chimesGroup.appendChild(c.el.g);
    }
  }

  function applyForces(c, dt) {
    const x = c.pos.x;
    const y = c.pos.y;
    const vx = x - c.prev.x;
    const vy = y - c.prev.y;

    const drag = 1 - CONFIG.drag;

    const wind = state.wind;
    const windStrength = CONFIG.windBase + state.gust * CONFIG.windGust;
    const t = smoothstep(CONFIG.bobMinY, CONFIG.bobMaxY, y);
    const fx = wind * windStrength * (0.35 + 0.65 * t);

    const nx = x + vx * drag + (fx * dt * dt);
    const ny = y + vy * drag + (CONFIG.gravity * dt * dt);

    c.prev.x = x;
    c.prev.y = y;
    c.pos.x = nx;
    c.pos.y = ny;
  }

  function satisfyConstraints(c) {
    const dx = c.pos.x - c.anchor.x;
    const dy = c.pos.y - c.anchor.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = c.len / d;
    c.pos.x = c.anchor.x + dx * k;
    c.pos.y = c.anchor.y + dy * k;
  }

  function resolveCollisions(dt, now) {
    for (let iter = 0; iter < CONFIG.collisionIters; iter++) {
      for (let a = 0; a < chimes.length; a++) {
        for (let b = a + 1; b < chimes.length; b++) {
          const A = chimes[a];
          const B = chimes[b];
          const dx = B.pos.x - A.pos.x;
          const dy = B.pos.y - A.pos.y;
          const dist = Math.hypot(dx, dy) || 1;
          const min = A.r + B.r;
          if (dist >= min) continue;

          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = min - dist;

          const push = overlap * 0.5;
          A.pos.x -= nx * push;
          A.pos.y -= ny * push;
          B.pos.x += nx * push;
          B.pos.y += ny * push;

          const Avx = A.pos.x - A.prev.x;
          const Avy = A.pos.y - A.prev.y;
          const Bvx = B.pos.x - B.prev.x;
          const Bvy = B.pos.y - B.prev.y;
          const rvx = Bvx - Avx;
          const rvy = Bvy - Avy;
          const relN = rvx * nx + rvy * ny;

          const energy = Math.abs(relN) * 0.012 + overlap * 0.02;

          const impulse = (relN * (1 + CONFIG.collisionRestitution)) * 0.5;
          A.prev.x += nx * impulse;
          A.prev.y += ny * impulse;
          B.prev.x -= nx * impulse;
          B.prev.y -= ny * impulse;

          const fr = CONFIG.collisionFriction;
          A.prev.x = lerp(A.prev.x, A.pos.x, fr);
          A.prev.y = lerp(A.prev.y, A.pos.y, fr);
          B.prev.x = lerp(B.prev.x, B.pos.x, fr);
          B.prev.y = lerp(B.prev.y, B.pos.y, fr);

          const cooldown = 0.09;
          if (now - A.lastHitT > cooldown || now - B.lastHitT > cooldown) {
            const tScale = clamp(energy, 0, 1);
            A.hitEnergy = Math.max(A.hitEnergy, tScale);
            B.hitEnergy = Math.max(B.hitEnergy, tScale);
            A.lastHitT = now;
            B.lastHitT = now;
            audioHitPair(A, B, tScale);
          }
        }
      }
    }
  }

  function updateSVG(dt) {
    for (const c of chimes) {
      const ax = c.anchor.x;
      const ay = c.anchor.y;
      const x = c.pos.x;
      const y = c.pos.y;

      const midx = lerp(ax, x, 0.5);
      const midy = lerp(ay, y, 0.5);
      const bend = (x - ax) * 0.22;
      const d = `M ${ax} ${ay} Q ${midx + bend} ${midy} ${x} ${y}`;

      c.el.string.setAttribute("d", d);
      c.el.bob.setAttribute("cx", String(x));
      c.el.bob.setAttribute("cy", String(y));

      if (c.hitEnergy > 0.001) {
        const e = c.hitEnergy;
        c.hitEnergy = Math.max(0, c.hitEnergy - dt * 2.3);
        c.el.halo.setAttribute("cx", String(x));
        c.el.halo.setAttribute("cy", String(y));
        c.el.halo.setAttribute("opacity", String(0.4 * e));
      } else {
        c.el.halo.setAttribute("opacity", "0");
      }
    }
  }

  // ---------- Audio ----------

  const audio = {
    ctx: null,
    master: null,
    bus: null,
    convolver: null,
    wet: null,
    dry: null,
    limiter: null,
    enabled: false,
    muted: false,
    lastGlobalHit: 0,
  };

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function buildImpulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(seconds * rate));
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        data[i] = (rng() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  async function ensureAudio() {
    if (audio.ctx) return audio.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error("Web Audio not supported");

    const ctx = new Ctx({ latencyHint: "interactive" });

    const master = ctx.createGain();
    master.gain.value = 0.75;

    const dry = ctx.createGain();
    dry.gain.value = 0.85;

    const wet = ctx.createGain();
    wet.gain.value = 0.35;

    const convolver = ctx.createConvolver();
    convolver.buffer = buildImpulse(ctx, 1.6, 2.8);

    const bus = ctx.createGain();
    bus.gain.value = 1.0;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 18;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.006;
    limiter.release.value = 0.18;

    bus.connect(dry);
    bus.connect(convolver);
    convolver.connect(wet);

    dry.connect(master);
    wet.connect(master);
    master.connect(limiter);
    limiter.connect(ctx.destination);

    audio.ctx = ctx;
    audio.master = master;
    audio.bus = bus;
    audio.convolver = convolver;
    audio.wet = wet;
    audio.dry = dry;
    audio.limiter = limiter;
    audio.enabled = true;
    audio.muted = false;

    return ctx;
  }

  function setMuted(muted) {
    audio.muted = muted;
    if (audio.master) audio.master.gain.value = muted ? 0.0 : 0.75;
    muteBtn.textContent = muted ? "Unmute" : "Mute";
  }

  function audioHitPair(A, B, energy) {
    if (!audio.enabled || !audio.ctx || audio.muted) return;
    const now = audio.ctx.currentTime;

    const globalCooldown = 0.015;
    if (now - audio.lastGlobalHit < globalCooldown) return;
    audio.lastGlobalHit = now;

    const f1 = A.tone;
    const f2 = B.tone;
    const f = (f1 + f2) * 0.5;
    const pan = clamp((A.pos.x + B.pos.x) / 2 / CONFIG.viewW, 0, 1) * 2 - 1;

    const ctx = audio.ctx;
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) panner.pan.value = pan * 0.55;

    const out = panner ? panner : gain;

    const filt = ctx.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = f * 2.2;
    filt.Q.value = 10.5;

    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.value = f;

    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = f * 2.01;

    const o3 = ctx.createOscillator();
    o3.type = "sine";
    o3.frequency.value = f * 3.99;

    const bright = ctx.createGain();
    bright.gain.value = 0.18 + 0.24 * energy;

    const body = ctx.createGain();
    body.gain.value = 0.42 + 0.35 * energy;

    const t0 = now + 0.001;
    const atk = 0.008;
    const rel = lerp(0.12, 0.46, clamp(energy, 0, 1));

    gain.gain.cancelScheduledValues(t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.2 + 0.65 * energy, t0 + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + atk + rel);

    o1.connect(body);
    o2.connect(body);
    body.connect(filt);
    filt.connect(gain);

    o3.connect(bright);
    bright.connect(gain);

    if (panner) gain.connect(panner);
    out.connect(audio.bus);

    const det = (rng() - 0.5) * 14;
    o1.detune.value = det;
    o2.detune.value = -det * 0.7;
    o3.detune.value = det * 0.9;

    const end = t0 + atk + rel + 0.02;
    o1.start(t0);
    o2.start(t0);
    o3.start(t0);
    o1.stop(end);
    o2.stop(end);
    o3.stop(end);
  }

  // ---------- Input ----------

  function pointerToWind(ev) {
    const rect = scene.getBoundingClientRect();
    const px = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
    return (px * 2 - 1) * 1.0;
  }

  function onPointerMove(ev) {
    state.windTarget = pointerToWind(ev);
  }

  function onWheel(ev) {
    const delta = clamp(ev.deltaY, -200, 200);
    const dir = delta > 0 ? -1 : 1;
    state.gust = clamp(state.gust + dir * 0.04, 0.05, 1.25);
    ev.preventDefault();
  }

  function reset() {
    buildScene();
    state.wind = 0;
    state.windTarget = 0;
    if (windValueEl) windValueEl.textContent = state.wind.toFixed(2);
    setStatus(audio.enabled ? "Sound is ready. Push the air." : "Sound is off until you click Start sound.");
  }

  function togglePause() {
    state.paused = !state.paused;
    setStatus(state.paused ? "Paused." : "Running.");
  }

  // ---------- Loop ----------

  function step(tMs) {
    const t = tMs / 1000;
    const dtRaw = state.lastT ? t - state.lastT : 1 / 60;
    state.lastT = t;
    const dt = clamp(dtRaw, 1 / 240, CONFIG.maxDt);

    state.wind = lerp(state.wind, state.windTarget, 1 - Math.pow(0.001, dt));
    if (windValueEl) windValueEl.textContent = state.wind.toFixed(2);

    if (!state.paused) {
      for (const c of chimes) applyForces(c, dt);
      for (let i = 0; i < CONFIG.constraintIterations; i++) {
        for (const c of chimes) satisfyConstraints(c);
        resolveCollisions(dt, t);
      }
    }

    updateSVG(dt);
    state.rafId = window.requestAnimationFrame(step);
  }

  // ---------- Init ----------

  buildScene();

  scene.addEventListener("pointermove", onPointerMove);
  scene.addEventListener("pointerdown", (ev) => {
    state.pointerDown = true;
    state.windTarget = pointerToWind(ev);
    scene.setPointerCapture(ev.pointerId);
  });
  scene.addEventListener("pointerup", (ev) => {
    state.pointerDown = false;
    scene.releasePointerCapture(ev.pointerId);
  });
  scene.addEventListener("pointerleave", () => {
    state.windTarget *= 0.7;
  });
  scene.addEventListener("wheel", onWheel, { passive: false });

  window.addEventListener("keydown", (ev) => {
    if (ev.code === "Space") {
      ev.preventDefault();
      togglePause();
    } else if (ev.key === "m" || ev.key === "M") {
      if (audio.enabled) setMuted(!audio.muted);
    } else if (ev.key === "r" || ev.key === "R") {
      reset();
    }
  });

  soundBtn.addEventListener("click", async () => {
    try {
      soundBtn.disabled = true;
      soundBtn.textContent = "Starting...";
      const ctx = await ensureAudio();
      if (ctx.state === "suspended") await ctx.resume();

      muteBtn.disabled = false;
      soundBtn.textContent = "Sound on";
      setStatus("Sound is ready. Push the air.");
    } catch (err) {
      soundBtn.disabled = false;
      soundBtn.textContent = "Start sound";
      setStatus("Sound is not available here.");
    }
  });

  muteBtn.addEventListener("click", () => {
    if (!audio.enabled) return;
    setMuted(!audio.muted);
    setStatus(audio.muted ? "Muted." : "Sound on.");
  });

  resetBtn.addEventListener("click", reset);

  if (prefersReducedMotion) {
    setStatus("Reduced motion is on. Press space to run, then move your pointer.");
  }

  state.rafId = window.requestAnimationFrame(step);
})();
