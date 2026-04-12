(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  /** @type {HTMLDivElement} */
  const statusEl = document.getElementById("status");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const state = {
    w: 1,
    h: 1,
    t: 0,
    running: true,
    phrase: "∀x∈U: x=x",
    lastSpawnAt: 0,
    pointerDown: false,
    pointer: { x: 0, y: 0, vx: 0, vy: 0, lastX: 0, lastY: 0, lastT: 0 },
  };

  const glyphPool =
    "∀∃∈∉⊂⊆⊄⊇⊥⊢⊣⊨¬∧∨→↦≃≅≈≠≤≥⊕⊗⋂⋃∑∏∴∵λμπφψωαβγδθηκρσℕℤℚℝℂ";
  const fallbackPhrases = [
    "∀x∈U: x=x",
    "∃y: y≠y",
    "A ⊂ B, but not by much",
    "x ↦ x+1",
    "¬(p ∧ ¬p)",
    "a=b ⇒ b=a",
    "∑ tiny truths",
  ];

  function rand(n) {
    return Math.random() * n;
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function choose(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  function pickGlyph() {
    const s = state.phrase && state.phrase.trim().length ? state.phrase : choose(fallbackPhrases);
    const mix = s + " " + glyphPool;
    return mix[(Math.random() * mix.length) | 0];
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  const particles = [];
  const maxParticles = 1200;

  function spawn(x, y, intensity) {
    const n = Math.floor(clamp(6 + intensity * 22, 6, 60));
    for (let i = 0; i < n; i++) {
      if (particles.length >= maxParticles) particles.shift();
      const g = pickGlyph();
      const size = clamp(12 + rand(26) + intensity * 10, 12, 44);
      const hue = (200 + rand(170) + (x / Math.max(1, state.w)) * 50) % 360;
      const speed = 40 + rand(240) + intensity * 260;
      const angle = -Math.PI / 2 + (rand(1) - 0.5) * (0.85 + intensity * 0.7);
      particles.push({
        x: x + (rand(1) - 0.5) * 14,
        y: y + (rand(1) - 0.5) * 14,
        vx: Math.cos(angle) * speed + (rand(1) - 0.5) * 80,
        vy: Math.sin(angle) * speed - (90 + rand(180)),
        g,
        size,
        hue,
        rot: (rand(1) - 0.5) * 0.8,
        a: 1,
        life: 1,
        weight: 0.4 + rand(0.9),
      });
    }
  }

  function rinse() {
    particles.length = 0;
    const base = choose(fallbackPhrases);
    state.phrase = base;
    status();
  }

  function status() {
    const p = state.phrase && state.phrase.trim().length ? state.phrase.trim() : "(empty)";
    statusEl.textContent = `Falling: "${p}"`;
  }

  status();

  function onPointer(e) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, r.width);
    const y = clamp(e.clientY - r.top, 0, r.height);

    const now = performance.now();
    const dt = Math.max(1, now - (state.pointer.lastT || now));
    const vx = (x - (state.pointer.lastX || x)) / dt;
    const vy = (y - (state.pointer.lastY || y)) / dt;

    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.vx = 0.82 * state.pointer.vx + 0.18 * vx;
    state.pointer.vy = 0.82 * state.pointer.vy + 0.18 * vy;
    state.pointer.lastX = x;
    state.pointer.lastY = y;
    state.pointer.lastT = now;
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      state.pointerDown = true;
      canvas.setPointerCapture?.(e.pointerId);
      onPointer(e);
      spawn(state.pointer.x, state.pointer.y, 0.9);
      state.lastSpawnAt = performance.now();
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      onPointer(e);
      if (!state.pointerDown) return;
      const now = performance.now();
      const dt = now - state.lastSpawnAt;
      if (dt < 22) return;
      state.lastSpawnAt = now;
      const speed = Math.hypot(state.pointer.vx, state.pointer.vy);
      const intensity = clamp(speed * 1.4, 0.15, 1.2);
      spawn(state.pointer.x, state.pointer.y, intensity);
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointerup",
    () => {
      state.pointerDown = false;
    },
    { passive: true },
  );

  window.addEventListener("blur", () => {
    state.pointerDown = false;
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") {
      rinse();
      return;
    }
    if (e.key === "Backspace") {
      state.phrase = state.phrase.slice(0, -1);
      status();
      return;
    }
    if (e.key === "Escape") {
      state.phrase = "";
      status();
      return;
    }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      state.phrase += e.key;
      status();
    }
  });

  function drawBackdrop(t) {
    const w = state.w;
    const h = state.h;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7,10,18,0.14)";
    ctx.fillRect(0, 0, w, h);

    const cx = w * (0.45 + Math.sin(t * 0.00023) * 0.12);
    const cy = h * (0.52 + Math.cos(t * 0.00019) * 0.10);
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(120,170,255,0.10)");
    g.addColorStop(0.5, "rgba(255,120,230,0.06)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function step(now) {
    if (!state.running) return;
    state.t = now;
    drawBackdrop(now);

    const w = state.w;
    const h = state.h;
    const gravity = 780;
    const wind = Math.sin(now * 0.00035) * 26;
    const floor = h + 30;

    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];

      const dt = 1 / 60;
      p.vx += (wind * 0.65 - p.vx * 0.12) * dt;
      p.vy += (gravity * p.weight) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const edge = 26;
      if (p.x < -edge) p.x = w + edge;
      if (p.x > w + edge) p.x = -edge;

      const ground = floor - (10 + p.size * 0.35);
      if (p.y > ground) {
        p.y = ground;
        p.vy *= -0.28;
        p.vx *= 0.84;
        p.life *= 0.86;
        if (Math.abs(p.vy) < 18) {
          p.life *= 0.72;
        }
      }

      p.a = clamp(p.a - 0.0016 * (1.0 - p.life), 0, 1);
      p.a *= 0.998;
      p.life *= 0.9992;

      const alpha = clamp(p.a * p.life, 0, 1);
      if (alpha < 0.02) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.font = `${Math.floor(p.size)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.fillStyle = `hsla(${p.hue}, 92%, 72%, ${alpha})`;
      ctx.shadowColor = `hsla(${p.hue}, 92%, 72%, ${alpha * 0.55})`;
      ctx.shadowBlur = 18;
      ctx.fillText(p.g, 0, 0);
      ctx.restore();
    }

    requestAnimationFrame(step);
  }

  requestAnimationFrame((t) => {
    ctx.fillStyle = "rgb(7,10,18)";
    ctx.fillRect(0, 0, state.w, state.h);
    step(t);
  });
})();
