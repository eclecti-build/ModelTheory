/* eslint-disable no-mixed-operators */
(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const statusEl = $("#status");
  const densityEl = $("#density");
  const densityOut = $("#densityOut");
  const ruleBtns = {
    compact: $("#rule-compact"),
    saturate: $("#rule-saturate"),
    ultra: $("#rule-ultra"),
  };

  const glyphs = [
    "∀",
    "∃",
    "¬",
    "→",
    "↔",
    "⊨",
    "⊢",
    "∧",
    "∨",
    "≡",
    "≺",
    "≈",
    "ℵ",
    "𝔐",
    "𝕋",
    "⊥",
    "⊤",
  ];

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    pointer: { x: 0, y: 0, vx: 0, vy: 0, down: false, seen: false },
    mode: "compact",
    targetCount: 240,
    particles: [],
    lastFrameMs: performance.now(),
  };

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function pick(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  function setMode(next) {
    state.mode = next;
    try {
      localStorage.setItem("uel-69b:mode", next);
    } catch (_) {}

    for (const [k, btn] of Object.entries(ruleBtns)) {
      const on = k === next;
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    }
    bumpStatus();
  }

  function setDensity(n) {
    state.targetCount = clamp(n | 0, 80, 560);
    densityEl.value = String(state.targetCount);
    densityOut.textContent = String(state.targetCount);
    try {
      localStorage.setItem("uel-69b:density", String(state.targetCount));
    } catch (_) {}
    bumpStatus();
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    state.w = Math.max(1, r.width);
    state.h = Math.max(1, r.height);
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function makeParticle() {
    const g = pick(glyphs);
    const base = rand(10, 18);
    return {
      x: rand(0, state.w),
      y: rand(0, state.h),
      vx: rand(-0.6, 0.6),
      vy: rand(-0.6, 0.6),
      spin: rand(-0.02, 0.02),
      a: rand(0, Math.PI * 2),
      size: base,
      mass: rand(0.6, 1.4),
      glyph: g,
      hue: rand(180, 305),
      alpha: rand(0.35, 0.9),
    };
  }

  function ensureCount() {
    const target = state.targetCount;
    const cur = state.particles.length;
    if (cur < target) {
      const add = Math.min(40, target - cur);
      for (let i = 0; i < add; i++) state.particles.push(makeParticle());
    } else if (cur > target) {
      state.particles.length = target;
    }
  }

  function bumpStatus() {
    const modeLabel =
      state.mode === "compact"
        ? "Compact"
        : state.mode === "saturate"
          ? "Saturate"
          : "Ultra";
    const hint = state.pointer.seen
      ? state.pointer.down
        ? "Press R to reset."
        : "Click to switch rules."
      : "Move your pointer.";
    statusEl.textContent = `${modeLabel} rule. ${state.targetCount} symbols. ${hint}`;
  }

  function reset() {
    state.particles = [];
    ensureCount();
    bumpStatus();
  }

  function onPointer(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;

    const px = clamp(x, 0, 1) * state.w;
    const py = clamp(y, 0, 1) * state.h;

    const dx = px - state.pointer.x;
    const dy = py - state.pointer.y;
    state.pointer.vx = lerp(state.pointer.vx, dx, 0.35);
    state.pointer.vy = lerp(state.pointer.vy, dy, 0.35);
    state.pointer.x = px;
    state.pointer.y = py;
    state.pointer.seen = true;
  }

  function cycleMode() {
    const next =
      state.mode === "compact"
        ? "saturate"
        : state.mode === "saturate"
          ? "ultra"
          : "compact";
    setMode(next);
  }

  function step(dt) {
    ensureCount();

    const { pointer } = state;
    const px = pointer.x;
    const py = pointer.y;
    const pv = Math.hypot(pointer.vx, pointer.vy);
    const stillness = clamp(1 - pv / 40, 0, 1);

    const edge = 24;
    const w = state.w;
    const h = state.h;

    const params =
      state.mode === "compact"
        ? { pull: 0.9, swirl: 0.4, glue: 0.55, jitter: 0.15, fade: 0.08 }
        : state.mode === "saturate"
          ? { pull: 1.3, swirl: 0.7, glue: 0.15, jitter: 0.35, fade: 0.06 }
          : { pull: 0.65, swirl: 1.1, glue: 0.05, jitter: 0.45, fade: 0.05 };

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];

      const fx0 = rand(-1, 1) * params.jitter;
      const fy0 = rand(-1, 1) * params.jitter;

      let fx = fx0;
      let fy = fy0;

      if (pointer.seen) {
        const dx = px - p.x;
        const dy = py - p.y;
        const d2 = dx * dx + dy * dy + 80;
        const inv = 1 / Math.sqrt(d2);

        const pull = params.pull * (0.6 + 1.1 * stillness);
        const att = pull * inv;
        fx += dx * att;
        fy += dy * att;

        const sw = params.swirl * inv;
        fx += -dy * sw * (0.6 + 0.9 * Math.sin(state.t * 0.7 + p.mass));
        fy += dx * sw * (0.6 + 0.9 * Math.cos(state.t * 0.6 + p.mass));

        if (pointer.down) {
          const rep = 14 / (d2 + 100);
          fx += -dx * rep;
          fy += -dy * rep;
        }
      }

      if (params.glue > 0.01) {
        const j = (i * 13 + 7) % state.particles.length;
        if (j !== i) {
          const q = state.particles[j];
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d = Math.hypot(dx, dy) + 0.001;
          const target = 44 + 22 * Math.sin(state.t * 0.9 + p.mass);
          const k = (d - target) * params.glue * 0.002;
          fx += dx * k;
          fy += dy * k;
        }
      }

      p.vx = lerp(p.vx, p.vx + fx / p.mass, 0.9);
      p.vy = lerp(p.vy, p.vy + fy / p.mass, 0.9);

      const drag = state.mode === "ultra" ? 0.992 : 0.988;
      p.vx *= drag;
      p.vy *= drag;

      p.x += p.vx * (dt * 60);
      p.y += p.vy * (dt * 60);
      p.a += p.spin * (dt * 60);

      if (p.x < -edge) p.x = w + edge;
      if (p.x > w + edge) p.x = -edge;
      if (p.y < -edge) p.y = h + edge;
      if (p.y > h + edge) p.y = -edge;
    }

    state.pointer.vx *= 0.85;
    state.pointer.vy *= 0.85;
  }

  function draw() {
    const fade = state.mode === "compact" ? 0.13 : state.mode === "saturate" ? 0.09 : 0.07;
    ctx.fillStyle = `rgba(7, 9, 20, ${fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    const grd = ctx.createRadialGradient(
      state.w * 0.2,
      state.h * 0.15,
      0,
      state.w * 0.2,
      state.h * 0.15,
      Math.max(state.w, state.h) * 0.9
    );
    grd.addColorStop(0, "rgba(139,242,255,0.06)");
    grd.addColorStop(1, "rgba(214,166,255,0.00)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, state.w, state.h);

    const fontBase = Math.max(12, Math.min(20, Math.sqrt(state.w * state.h) / 70));

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const s = p.size * (0.75 + 0.35 * Math.sin(state.t * 0.6 + p.mass));
      const a = p.alpha * (0.7 + 0.3 * Math.cos(state.t * 0.9 + i * 0.17));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.font = `600 ${Math.floor(fontBase + s)}px "IBM Plex Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = `hsla(${p.hue}, 92%, 76%, ${a})`;
      ctx.fillText(p.glyph, 0, 0);

      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(244,246,255, ${a * 0.22})`;
      ctx.fillText(p.glyph, 1, 1);
      ctx.restore();
    }

    if (state.pointer.seen) {
      const pulse = 0.5 + 0.5 * Math.sin(state.t * 1.9);
      const r = 22 + 18 * pulse;
      ctx.beginPath();
      ctx.arc(state.pointer.x, state.pointer.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(139,242,255, ${0.14 + 0.12 * pulse})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function frame(now) {
    const dt = clamp((now - state.lastFrameMs) / 1000, 0, 0.05);
    state.lastFrameMs = now;
    state.t += dt;

    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function initFromStorage() {
    try {
      const m = localStorage.getItem("uel-69b:mode");
      if (m && (m === "compact" || m === "saturate" || m === "ultra")) state.mode = m;
      const d = localStorage.getItem("uel-69b:density");
      if (d) state.targetCount = clamp(parseInt(d, 10) || 240, 80, 560);
    } catch (_) {}
  }

  function init() {
    initFromStorage();
    resize();
    reset();
    setMode(state.mode);
    setDensity(state.targetCount);

    window.addEventListener("resize", () => {
      resize();
      bumpStatus();
    });

    canvas.addEventListener("pointermove", onPointer, { passive: true });
    canvas.addEventListener("pointerdown", (e) => {
      state.pointer.down = true;
      onPointer(e);
    });
    window.addEventListener("pointerup", () => {
      state.pointer.down = false;
    });

    canvas.addEventListener("click", (e) => {
      onPointer(e);
      cycleMode();
    });

    ruleBtns.compact.addEventListener("click", () => setMode("compact"));
    ruleBtns.saturate.addEventListener("click", () => setMode("saturate"));
    ruleBtns.ultra.addEventListener("click", () => setMode("ultra"));

    densityEl.addEventListener("input", () => setDensity(parseInt(densityEl.value, 10) || 240));

    window.addEventListener("keydown", (e) => {
      if (e.key === "r" || e.key === "R") reset();
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        cycleMode();
      }
    });

    bumpStatus();
    requestAnimationFrame(frame);
  }

  if (!ctx) {
    statusEl.textContent = "Your browser does not support canvas.";
    return;
  }

  init();
})();
