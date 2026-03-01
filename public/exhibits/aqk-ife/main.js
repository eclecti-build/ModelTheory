(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const statusEl = $("#status");
  const pointerStateEl = $("#pointerState");
  const helpEl = $("#help");
  const toggleHelpBtn = $("#toggleHelp");

  if (!ctx) {
    statusEl.textContent = "Canvas unavailable.";
    return;
  }

  const state = {
    t: 0,
    mode: 0,
    pointerDown: false,
    pointerX: 0,
    pointerY: 0,
    lastMoveT: 0,
    w: 0,
    h: 0,
    dpr: 1,
    particles: [],
    seed: Math.random() * 1000,
    fade: 0.08,
  };

  const modes = [
    { name: "Ink", trail: 0.085, k: 1.0, jitter: 0.25, hueA: 260, hueB: 200 },
    { name: "Dust", trail: 0.06, k: 0.72, jitter: 0.55, hueA: 35, hueB: 310 },
  ];

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7 + state.seed) * 43758.5453123;
    return s - Math.floor(s);
  }

  function field(x, y, t) {
    const s = 0.00115;
    const nx = x * s;
    const ny = y * s;

    const a =
      Math.sin(nx * 3.2 + t * 0.75) +
      Math.cos(ny * 2.7 - t * 0.62) +
      Math.sin((nx + ny) * 2.1 + t * 0.33);

    const b =
      Math.sin(nx * 1.4 - t * 0.4) +
      Math.cos(ny * 1.2 + t * 0.51) +
      Math.sin((nx * 0.9 - ny * 1.1) * 2.9 - t * 0.22);

    const ang = a * 1.4 + b * 1.1;
    let vx = Math.cos(ang);
    let vy = Math.sin(ang);

    if (state.pointerDown) {
      const dx = x - state.pointerX;
      const dy = y - state.pointerY;
      const r2 = dx * dx + dy * dy;
      const r = Math.sqrt(r2) + 1e-6;
      const influence = Math.exp(-r2 / (Math.min(state.w, state.h) * 0.09) ** 2);
      const swirl = 1.25 * influence;

      vx += (-dy / r) * swirl;
      vy += (dx / r) * swirl;
    }

    const n = Math.hypot(vx, vy) || 1;
    return { vx: vx / n, vy: vy / n };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const density = state.mode === 0 ? 0.0019 : 0.0014;
    const target = clamp(Math.floor(state.w * state.h * density), 900, 5200);
    repopulate(target);

    ctx.fillStyle = "#0b0b10";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function repopulate(count) {
    const next = [];
    for (let i = 0; i < count; i++) {
      const x = Math.random() * state.w;
      const y = Math.random() * state.h;
      next.push({
        x,
        y,
        px: x,
        py: y,
        life: Math.random() * 1,
        hue: hash2(x, y) * 360,
      });
    }
    state.particles = next;
  }

  function reset() {
    state.seed = Math.random() * 1000;
    state.t = 0;
    ctx.fillStyle = "#0b0b10";
    ctx.fillRect(0, 0, state.w, state.h);
    repopulate(state.particles.length);
  }

  function setMode(nextMode) {
    state.mode = (nextMode + modes.length) % modes.length;
    const m = modes[state.mode];
    state.fade = m.trail;
    statusEl.textContent = `Mode: ${m.name}. Particles: ${state.particles.length}.`;
    resize();
  }

  function step(ts) {
    const m = modes[state.mode];
    const t = ts * 0.001;
    const dt = Math.min(0.033, (t - state.t) || 0.016);
    state.t = t;

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(11, 11, 16, ${state.fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";

    const speed = lerp(70, 170, m.k) * dt;
    const jit = m.jitter;
    const timeWarp = t * 0.9 + state.seed * 0.01;

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      p.px = p.x;
      p.py = p.y;

      const f = field(p.x, p.y, timeWarp);
      const jx = (hash2(p.x + t, p.y) - 0.5) * jit;
      const jy = (hash2(p.x, p.y + t) - 0.5) * jit;

      p.x += (f.vx + jx) * speed;
      p.y += (f.vy + jy) * speed;

      if (p.x < -20 || p.x > state.w + 20 || p.y < -20 || p.y > state.h + 20) {
        const edge = Math.floor(Math.random() * 4);
        if (edge === 0) {
          p.x = -10;
          p.y = Math.random() * state.h;
        } else if (edge === 1) {
          p.x = state.w + 10;
          p.y = Math.random() * state.h;
        } else if (edge === 2) {
          p.x = Math.random() * state.w;
          p.y = -10;
        } else {
          p.x = Math.random() * state.w;
          p.y = state.h + 10;
        }
        p.px = p.x;
        p.py = p.y;
        p.hue = hash2(p.x, p.y) * 360;
      }

      const v = Math.hypot(p.x - p.px, p.y - p.py);
      p.life = clamp(p.life + v * 0.002, 0, 1);

      const hue = (p.hue + lerp(m.hueA, m.hueB, hash2(p.x, p.y))) % 360;
      const a = lerp(0.05, 0.18, p.life);
      ctx.strokeStyle = `hsla(${hue}, 85%, 68%, ${a})`;

      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      if (p.life > 0.98) p.life *= 0.96;
    }

    requestAnimationFrame(step);
  }

  function pointerPosFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (state.w / rect.width),
      y: (ev.clientY - rect.top) * (state.h / rect.height),
    };
  }

  function onPointerDown(ev) {
    state.pointerDown = true;
    pointerStateEl.textContent = "down";
    const p = pointerPosFromEvent(ev);
    state.pointerX = p.x;
    state.pointerY = p.y;
    state.lastMoveT = performance.now();
    canvas.setPointerCapture?.(ev.pointerId);
  }

  function onPointerMove(ev) {
    const p = pointerPosFromEvent(ev);
    state.pointerX = p.x;
    state.pointerY = p.y;
    state.lastMoveT = performance.now();
  }

  function onPointerUp(ev) {
    state.pointerDown = false;
    pointerStateEl.textContent = "up";
    canvas.releasePointerCapture?.(ev.pointerId);
  }

  function onKeyDown(ev) {
    const k = ev.key.toLowerCase();
    if (k === "m") setMode(state.mode + 1);
    if (k === "r") reset();
    if (k === "h") {
      const expanded = toggleHelpBtn.getAttribute("aria-expanded") === "true";
      setHelpExpanded(!expanded);
    }
  }

  function setHelpExpanded(expanded) {
    toggleHelpBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
    helpEl.style.display = expanded ? "block" : "none";
  }

  toggleHelpBtn.addEventListener("click", () => {
    const expanded = toggleHelpBtn.getAttribute("aria-expanded") === "true";
    setHelpExpanded(!expanded);
  });

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("keydown", onKeyDown);

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  setHelpExpanded(true);
  setMode(0);
  resize();
  requestAnimationFrame(step);
})();
