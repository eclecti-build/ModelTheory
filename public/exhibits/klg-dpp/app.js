(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const ui = {
    shuffle: document.getElementById("shuffle"),
    calm: document.getElementById("calm"),
    density: document.getElementById("density"),
  };

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const state = {
    w: 0,
    h: 0,
    dpr: Math.min(2.25, window.devicePixelRatio || 1),
    pointer: { x: 0, y: 0, down: false, active: false },
    paused: false,
    calm: false,
    wordIndex: 0,
    density: Number(ui.density?.value || 3),
    points: [],
    particles: [],
    seed: Math.random() * 1e9,
    t: 0,
  };

  const words = ["KLG", "DPP", "DRIFT", "LETTERS", "SETTLE"];

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand() {
    // xorshift32
    let x = (state.seed | 0) + 0x6d2b79f5;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    state.seed = x ^ (x >>> 14);
    return ((state.seed >>> 0) / 4294967296) % 1;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    state.dpr = Math.min(2.25, window.devicePixelRatio || 1);
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    rebuildTargets(true);
  }

  function densityToGap(density) {
    // 1..5 => larger gap..smaller gap
    const gaps = [10, 8, 6, 4, 3];
    return gaps[clamp(density - 1, 0, gaps.length - 1)];
  }

  function makeTextPoints(text) {
    const off = document.createElement("canvas");
    const octx = off.getContext("2d", { willReadFrequently: true });

    const pad = Math.max(18, Math.floor(Math.min(state.w, state.h) * 0.06));
    const w = Math.max(10, state.w - pad * 2);
    const h = Math.max(10, state.h - pad * 2);

    off.width = w;
    off.height = h;

    const base = Math.min(w, h);
    const fontSize = clamp(Math.floor(base * 0.32), 42, 210);
    const weight = 780;

    octx.clearRect(0, 0, w, h);
    octx.fillStyle = "#fff";
    octx.textAlign = "center";
    octx.textBaseline = "middle";
    octx.font = `${weight} ${fontSize}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;

    const lines = String(text).split("\n");
    const lineHeight = Math.floor(fontSize * 1.05);
    const startY = h / 2 - ((lines.length - 1) * lineHeight) / 2;
    for (let i = 0; i < lines.length; i++) {
      octx.fillText(lines[i], w / 2, startY + i * lineHeight);
    }

    const img = octx.getImageData(0, 0, w, h);
    const data = img.data;
    const pts = [];
    const gap = densityToGap(state.density);

    for (let y = 0; y < h; y += gap) {
      for (let x = 0; x < w; x += gap) {
        const idx = (y * w + x) * 4 + 3;
        if (data[idx] > 24) {
          pts.push({
            x: x + pad,
            y: y + pad,
          });
        }
      }
    }

    // Keep points roughly stable by shuffling once per rebuild
    for (let i = pts.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = pts[i];
      pts[i] = pts[j];
      pts[j] = t;
    }
    return pts;
  }

  function rebuildTargets(keepParticles) {
    state.points = makeTextPoints(words[state.wordIndex]);

    const maxParticles = reduceMotion ? 700 : 1400;
    const desired = clamp(state.points.length, 240, maxParticles);
    const count = Math.min(desired, state.points.length);

    if (!keepParticles) state.particles = [];

    if (state.particles.length > count) state.particles.length = count;

    while (state.particles.length < count) {
      const p = makeParticle();
      state.particles.push(p);
    }

    for (let i = 0; i < state.particles.length; i++) {
      state.particles[i].targetIndex = i % state.points.length;
    }
  }

  function makeParticle() {
    const r = 0.8 + rand() * 1.8;
    const hue = lerp(190, 275, rand());
    const alpha = reduceMotion ? 0.72 : 0.86;
    return {
      x: rand() * state.w,
      y: rand() * state.h,
      vx: (rand() - 0.5) * 2,
      vy: (rand() - 0.5) * 2,
      r,
      hue,
      alpha,
      targetIndex: 0,
      drift: (rand() - 0.5) * 0.9,
    };
  }

  function scatter(strength) {
    const s = strength ?? 1;
    for (const p of state.particles) {
      const ang = rand() * Math.PI * 2;
      const mag = (1.6 + rand() * 5.2) * s;
      p.vx += Math.cos(ang) * mag;
      p.vy += Math.sin(ang) * mag;
    }
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = e.clientX - rect.left;
    state.pointer.y = e.clientY - rect.top;
    state.pointer.active = true;
  }

  function onPointerDown() {
    state.pointer.down = true;
    scatter(state.calm ? 0.55 : 1);
  }

  function onPointerUp() {
    state.pointer.down = false;
  }

  function setCalm(next) {
    state.calm = Boolean(next);
    ui.calm?.setAttribute("aria-pressed", state.calm ? "true" : "false");
    ui.calm.textContent = state.calm ? "Calm: on" : "Calm";
  }

  function step(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const dtMs = clamp(ts - state.lastTs, 0, 40);
    state.lastTs = ts;

    if (!state.paused) state.t += dtMs / 1000;

    const dt = reduceMotion ? dtMs / 24 : dtMs / 16;

    const bgFade = 0.14;
    ctx.fillStyle = `rgba(11, 16, 32, ${bgFade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    // subtle bloom behind points
    ctx.globalCompositeOperation = "lighter";
    const pulse = state.calm ? 0.55 : 1.0;
    const pointer = state.pointer;
    const repelRadius = state.calm ? 90 : 140;
    const repelStrength = state.calm ? 0.85 : 1.15;

    const k = state.calm ? 0.016 : 0.022;
    const damp = state.calm ? 0.86 : 0.84;
    const maxV = state.calm ? 10 : 14;

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      const target = state.points[p.targetIndex % state.points.length];
      if (!target) continue;

      if (!state.paused) {
        // attraction to target
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        p.vx += dx * k * dt;
        p.vy += dy * k * dt;

        // slow drift so it never fully freezes
        const wob = Math.sin((state.t + p.drift * 4) * 0.8) * 0.06;
        p.vx += wob * dt;
        p.vy += (-wob * 0.8) * dt;

        // pointer repulsion
        if (pointer.active) {
          const px = p.x - pointer.x;
          const py = p.y - pointer.y;
          const d2 = px * px + py * py;
          const rr = repelRadius * repelRadius;
          if (d2 < rr && d2 > 0.0001) {
            const d = Math.sqrt(d2);
            const f = (1 - d / repelRadius) * repelStrength * 0.9;
            p.vx += (px / d) * f * dt;
            p.vy += (py / d) * f * dt;
          }
        }

        p.vx *= damp;
        p.vy *= damp;
        p.vx = clamp(p.vx, -maxV, maxV);
        p.vy = clamp(p.vy, -maxV, maxV);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      // gentle wrap
      if (p.x < -20) p.x = state.w + 20;
      if (p.x > state.w + 20) p.x = -20;
      if (p.y < -20) p.y = state.h + 20;
      if (p.y > state.h + 20) p.y = -20;

      const glow = 0.95 + 0.15 * Math.sin(state.t * 1.2 + i * 0.02);
      ctx.fillStyle = `hsla(${p.hue}, 90%, ${state.calm ? 72 : 74}%, ${p.alpha * glow * pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";

    requestAnimationFrame(step);
  }

  function nextWord() {
    state.wordIndex = (state.wordIndex + 1) % words.length;
    state.seed = (Math.random() * 1e9) | 0;
    rebuildTargets(false);
    scatter(state.calm ? 0.35 : 0.75);
  }

  function togglePause() {
    state.paused = !state.paused;
    if (!state.paused) state.lastTs = 0;
  }

  function bindUI() {
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("resize", resize, { passive: true });

    ui.shuffle?.addEventListener("click", nextWord);
    ui.calm?.addEventListener("click", () => setCalm(!state.calm));
    ui.density?.addEventListener("input", (e) => {
      const v = Number(e.target.value || 3);
      state.density = clamp(v, 1, 5);
      rebuildTargets(true);
    });

    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.key === "Enter") {
        nextWord();
      }
      if (e.key === "c" || e.key === "C") {
        setCalm(!state.calm);
      }
    });
  }

  function init() {
    setCalm(false);
    resize();
    bindUI();

    // A first scatter makes the initial settle satisfying.
    scatter(reduceMotion ? 0.35 : 0.7);

    if (reduceMotion) {
      // fewer rebuilds from tiny pointer movements
      state.pointer.active = false;
    }

    requestAnimationFrame(step);
  }

  init();
})();
