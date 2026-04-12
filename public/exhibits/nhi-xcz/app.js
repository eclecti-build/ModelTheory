(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    density: $("#density"),
    trail: $("#trail"),
    palette: $("#palette"),
    reset: $("#reset"),
    pause: $("#pause"),
    help: $("#help"),
    helpPanel: $("#helpPanel"),
  };

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    paused: false,
    pointerDown: false,
    pointerId: null,
    lastPointer: null,
    field: null,
    fieldW: 0,
    fieldH: 0,
    cell: 26,
    particles: [],
    targetParticles: 0,
    tick: 0,
    bg: "#070a12",
  };

  const palettes = {
    dusk: ["#87a7ff", "#e1c6ff", "#ff5ea8", "#ffd36a", "#b8fff2"],
    ice: ["#8ef3ff", "#c9fbff", "#f5fbff", "#7aa7ff", "#b3ffe9"],
    heat: ["#ffcc66", "#ff7a63", "#ff3d8f", "#ffd6d6", "#ffeab3"],
  };

  const storageKey = "nhi-xcz.windfield.v1";

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function rand(n = 1) {
    return Math.random() * n;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function mod(a, n) {
    return ((a % n) + n) % n;
  }

  function pick(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  function saveSettings() {
    const payload = {
      density: ui.density.value,
      trail: ui.trail.value,
      palette: ui.palette.value,
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.density) ui.density.value = String(parsed.density);
      if (parsed?.trail) ui.trail.value = String(parsed.trail);
      if (parsed?.palette) ui.palette.value = String(parsed.palette);
    } catch {
      // ignore
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initField();
    retargetParticles();
    softReset(true);
  }

  function initField() {
    const cell = state.cell;
    state.fieldW = Math.max(12, Math.floor(state.w / cell));
    state.fieldH = Math.max(10, Math.floor(state.h / cell));

    const n = state.fieldW * state.fieldH;
    state.field = new Float32Array(n * 2);

    for (let j = 0; j < state.fieldH; j++) {
      for (let i = 0; i < state.fieldW; i++) {
        const idx = (j * state.fieldW + i) * 2;
        const a = (i / state.fieldW) * Math.PI * 2;
        state.field[idx + 0] = Math.cos(a) * 0.1;
        state.field[idx + 1] = Math.sin(a) * 0.1;
      }
    }
  }

  function fieldIndex(ix, iy) {
    const x = mod(ix, state.fieldW);
    const y = mod(iy, state.fieldH);
    return (y * state.fieldW + x) * 2;
  }

  function sampleField(x, y) {
    const cell = state.cell;
    const fx = x / cell;
    const fy = y / cell;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;

    const i00 = fieldIndex(x0, y0);
    const i10 = fieldIndex(x0 + 1, y0);
    const i01 = fieldIndex(x0, y0 + 1);
    const i11 = fieldIndex(x0 + 1, y0 + 1);

    const vx0 = lerp(state.field[i00], state.field[i10], tx);
    const vy0 = lerp(state.field[i00 + 1], state.field[i10 + 1], tx);
    const vx1 = lerp(state.field[i01], state.field[i11], tx);
    const vy1 = lerp(state.field[i01 + 1], state.field[i11 + 1], tx);

    return [lerp(vx0, vx1, ty), lerp(vy0, vy1, ty)];
  }

  function injectGust(x, y, dx, dy, strength = 1) {
    const cell = state.cell;
    const fx = x / cell;
    const fy = y / cell;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);

    const mag = Math.hypot(dx, dy) || 1;
    const ux = dx / mag;
    const uy = dy / mag;

    const radius = 3;
    for (let oy = -radius; oy <= radius; oy++) {
      for (let ox = -radius; ox <= radius; ox++) {
        const d2 = ox * ox + oy * oy;
        const fall = Math.exp(-d2 / 4.5);

        const idx = fieldIndex(ix + ox, iy + oy);
        const swirl = (ox * uy - oy * ux) * 0.22;

        state.field[idx + 0] += (ux * 0.9 + swirl) * fall * 0.9 * strength;
        state.field[idx + 1] += (uy * 0.9 - swirl) * fall * 0.9 * strength;
      }
    }
  }

  function retargetParticles() {
    const density = clamp01(parseFloat(ui.density.value || "0.7"));
    const base = Math.floor((state.w * state.h) / 2400);
    const max = Math.floor((state.w * state.h) / 950);
    const target = Math.floor(lerp(base, max, density));
    state.targetParticles = prefersReducedMotion ? Math.min(520, Math.floor(target * 0.45)) : target;
  }

  function makeParticle() {
    const p = {
      x: rand(state.w),
      y: rand(state.h),
      vx: (rand(2) - 1) * 0.3,
      vy: (rand(2) - 1) * 0.3,
      hue: rand(1),
      life: 0,
      maxLife: 250 + rand(600),
      size: 0.9 + rand(1.6),
      tint: pick(palettes[ui.palette.value] || palettes.dusk),
    };
    return p;
  }

  function softReset(clearAll = false) {
    const bg = state.bg;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, state.w, state.h);

    if (clearAll) {
      state.particles.length = 0;
    }

    while (state.particles.length < state.targetParticles) {
      state.particles.push(makeParticle());
    }

    while (state.particles.length > state.targetParticles) {
      state.particles.pop();
    }
  }

  function setHelp(open) {
    const isOpen = !!open;
    ui.helpPanel.setAttribute("aria-hidden", isOpen ? "false" : "true");
    ui.help.setAttribute("aria-expanded", isOpen ? "true" : "false");
  }

  function setPaused(p) {
    state.paused = !!p;
    ui.pause.setAttribute("aria-pressed", state.paused ? "true" : "false");
    ui.pause.textContent = state.paused ? "Resume" : "Pause";
  }

  function tickField() {
    const n = state.fieldW * state.fieldH;
    const t = state.tick * 0.003;
    for (let k = 0; k < n; k++) {
      const i = k * 2;
      const vx = state.field[i];
      const vy = state.field[i + 1];
      const damp = 0.986;
      state.field[i] = vx * damp;
      state.field[i + 1] = vy * damp;
    }

    const sweep = 0.16;
    for (let j = 0; j < state.fieldH; j++) {
      for (let i = 0; i < state.fieldW; i++) {
        const idx = (j * state.fieldW + i) * 2;
        const a = t + (i / state.fieldW) * Math.PI * 2 + (j / state.fieldH) * 0.9;
        state.field[idx + 0] += Math.cos(a) * sweep * 0.005;
        state.field[idx + 1] += Math.sin(a * 1.1) * sweep * 0.005;
      }
    }
  }

  function step() {
    if (state.paused) return;

    state.tick++;
    tickField();
    retargetParticles();

    const trail = clamp01(parseFloat(ui.trail.value || "0.72"));
    const fade = prefersReducedMotion ? 0.22 : lerp(0.08, 0.34, 1 - trail);

    ctx.fillStyle = `rgba(7, 10, 18, ${fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    const pal = palettes[ui.palette.value] || palettes.dusk;
    const toAdd = state.targetParticles - state.particles.length;
    if (toAdd > 0) {
      for (let i = 0; i < Math.min(60, toAdd); i++) state.particles.push(makeParticle());
    } else if (toAdd < 0) {
      state.particles.length = state.targetParticles;
    }

    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];

      const [fx, fy] = sampleField(p.x, p.y);
      p.vx = p.vx * 0.92 + fx * 1.25;
      p.vy = p.vy * 0.92 + fy * 1.25;

      p.x += p.vx;
      p.y += p.vy;

      const speed = Math.hypot(p.vx, p.vy);
      const wrap = 18;
      if (p.x < -wrap) p.x = state.w + wrap;
      if (p.x > state.w + wrap) p.x = -wrap;
      if (p.y < -wrap) p.y = state.h + wrap;
      if (p.y > state.h + wrap) p.y = -wrap;

      p.life++;
      if (p.life > p.maxLife) {
        p.x = rand(state.w);
        p.y = rand(state.h);
        p.vx = (rand(2) - 1) * 0.2;
        p.vy = (rand(2) - 1) * 0.2;
        p.life = 0;
        p.maxLife = 220 + rand(700);
        p.size = 0.8 + rand(1.7);
        p.tint = pick(pal);
      }

      const a = prefersReducedMotion ? 0.5 : clamp01(0.15 + speed * 0.28);
      ctx.fillStyle = hexToRgba(p.tint, a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function hexToRgba(hex, a) {
    const h = String(hex || "#ffffff").replace("#", "");
    const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(v, 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function raf() {
    step();
    requestAnimationFrame(raf);
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    state.pointerDown = true;
    state.pointerId = e.pointerId;
    const p = pointerPos(e);
    state.lastPointer = p;
    injectGust(p.x, p.y, rand(2) - 1, rand(2) - 1, 0.9);
  }

  function onPointerMove(e) {
    if (!state.pointerDown) return;
    if (state.pointerId != null && e.pointerId !== state.pointerId) return;
    const p = pointerPos(e);
    const last = state.lastPointer || p;
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    state.lastPointer = p;
    const strength = prefersReducedMotion ? 0.55 : 1;
    injectGust(p.x, p.y, dx, dy, strength);
  }

  function onPointerUp(e) {
    if (state.pointerId != null && e.pointerId !== state.pointerId) return;
    state.pointerDown = false;
    state.pointerId = null;
    state.lastPointer = null;
  }

  function wireUI() {
    const onChange = () => {
      for (const p of state.particles) {
        p.tint = pick(palettes[ui.palette.value] || palettes.dusk);
      }
      saveSettings();
    };

    ui.density.addEventListener("input", onChange);
    ui.trail.addEventListener("input", onChange);
    ui.palette.addEventListener("change", onChange);

    ui.reset.addEventListener("click", () => softReset(true));
    ui.pause.addEventListener("click", () => setPaused(!state.paused));
    ui.help.addEventListener("click", () => {
      const open = ui.helpPanel.getAttribute("aria-hidden") === "true";
      setHelp(open);
    });

    ui.helpPanel.addEventListener("click", (e) => {
      if (e.target === ui.helpPanel) setHelp(false);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        setPaused(!state.paused);
      } else if (e.key === "r" || e.key === "R") {
        softReset(true);
      } else if (e.key === "h" || e.key === "H") {
        const open = ui.helpPanel.getAttribute("aria-hidden") === "true";
        setHelp(open);
      } else if (e.key === "Escape") {
        setHelp(false);
      }
    });

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
  }

  function start() {
    loadSettings();
    wireUI();
    resize();
    setPaused(false);
    setHelp(false);

    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);

    requestAnimationFrame(raf);
  }

  start();
})();
