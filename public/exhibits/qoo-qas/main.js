(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const audioBtn = document.getElementById("audioBtn");
  const helpBtn = document.getElementById("helpBtn");
  const resetBtn = document.getElementById("resetBtn");
  const help = document.getElementById("help");
  const closeHelpBtn = document.getElementById("closeHelpBtn");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const DPR = () => Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  let W = 0;
  let H = 0;
  let dpr = DPR();

  function resize() {
    dpr = DPR();
    W = Math.max(1, Math.floor(canvas.clientWidth));
    H = Math.max(1, Math.floor(canvas.clientHeight));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hypot = Math.hypot;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cyrb128(str) {
    let h1 = 1779033703,
      h2 = 3144134277,
      h3 = 1013904242,
      h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
      const k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
  }

  const storageKey = "qoo-qas-seed-v1";
  const seedStr = (() => {
    try {
      const existing = localStorage.getItem(storageKey);
      if (existing) return existing;
      const s = String(Math.floor(Math.random() * 1e9));
      localStorage.setItem(storageKey, s);
      return s;
    } catch {
      return String(Math.floor(Math.random() * 1e9));
    }
  })();
  const seed = cyrb128(seedStr)[0];
  const rand = mulberry32(seed);

  const pointer = {
    x: 0.5,
    y: 0.5,
    px: 0.5,
    py: 0.5,
    down: false,
    moved: false,
    lastMoveT: 0,
  };

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (("touches" in e ? e.touches[0]?.clientX : e.clientX) - rect.left) / rect.width;
    const y = (("touches" in e ? e.touches[0]?.clientY : e.clientY) - rect.top) / rect.height;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = clamp(x, 0, 1);
    pointer.y = clamp(y, 0, 1);
    pointer.moved = true;
    pointer.lastMoveT = performance.now();
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      pointer.down = true;
      setPointerFromEvent(e);
      canvas.setPointerCapture?.(e.pointerId);
      tryStartAudio();
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      setPointerFromEvent(e);
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointercancel",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );

  const palette = {
    ink: "#e9ecff",
    dim: "rgba(233, 236, 255, 0.15)",
    dim2: "rgba(233, 236, 255, 0.10)",
    glow: "rgba(135, 190, 255, 0.25)",
    warm: "rgba(255, 206, 135, 0.22)",
    bad: "rgba(255, 120, 160, 0.25)",
  };

  function pick(arr) {
    return arr[Math.floor(rand() * arr.length)];
  }

  const baseWords = [
    "quiet",
    "object",
    "open",
    "question",
    "maybe",
    "almost",
    "later",
    "still",
    "there",
    "here",
    "listen",
    "wait",
    "touch",
    "count",
    "close",
    "again",
  ];

  const glyphs = ["?", "·", "○", "□", "◇", "✳", "⊙", "◌", "∴", "∵", "∎", "⟂", "∠", "⊕", "⊗"];

  function makeToken() {
    const r = rand();
    if (r < 0.65) return pick(baseWords);
    if (r < 0.9) return pick(glyphs);
    const letters = "abcdefghijklmnopqrstuvwxyz";
    return letters[Math.floor(rand() * letters.length)];
  }

  function makeParticle(x, y, text, kind = "token") {
    const a = rand() * Math.PI * 2;
    const s = (0.2 + rand() * 0.8) * (prefersReducedMotion ? 0.5 : 1);
    const r = kind === "letter" ? 7 + rand() * 5 : 10 + rand() * 9;
    return {
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      r,
      t: text,
      kind,
      hue: (200 + rand() * 80) % 360,
      w: 0.2 + rand() * 0.8,
      phase: rand() * 10,
      born: performance.now(),
      hot: 0,
    };
  }

  let particles = [];
  let typed = "";

  function resetField() {
    particles = [];
    typed = "";
    const n = prefersReducedMotion ? 120 : 220;
    for (let i = 0; i < n; i++) {
      const x = rand() * W;
      const y = rand() * H;
      particles.push(makeParticle(x, y, makeToken(), "token"));
    }
    const center = { x: W * 0.5, y: H * 0.5 };
    const ring = ["quiet", "objects", "open", "questions"];
    for (let i = 0; i < ring.length; i++) {
      const a = (i / ring.length) * Math.PI * 2 + rand() * 0.15;
      const r = Math.min(W, H) * (0.14 + rand() * 0.03);
      particles.push(makeParticle(center.x + Math.cos(a) * r, center.y + Math.sin(a) * r, ring[i], "token"));
    }
    status("Move, click and hold, type. Press ? for help.");
  }

  resetField();

  function status(msg) {
    statusEl.textContent = msg;
  }

  // Audio (optional)
  const audio = {
    ctx: null,
    master: null,
    muted: true,
    enabled: false,
    lastChimeT: 0,
  };

  function createAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const actx = new AC({ latencyHint: "interactive" });
    const master = actx.createGain();
    master.gain.value = 0.0;
    master.connect(actx.destination);
    audio.ctx = actx;
    audio.master = master;
    audio.muted = false;
    audio.enabled = true;
    setMasterGain(0.65);
    return true;
  }

  function setMasterGain(g) {
    if (!audio.master || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    const gain = clamp(g, 0, 1);
    audio.master.gain.cancelScheduledValues(t);
    audio.master.gain.setTargetAtTime(gain, t, 0.02);
  }

  function tryStartAudio() {
    if (audio.enabled) return;
    const ok = createAudio();
    if (!ok) {
      status("Sound is not available here.");
      audioBtn.disabled = true;
      audioBtn.textContent = "Sound unavailable";
      return;
    }
    status("Sound is on. Press M to mute.");
    audioBtn.textContent = "Mute";
  }

  function toggleMute() {
    if (!audio.enabled) {
      tryStartAudio();
      return;
    }
    audio.muted = !audio.muted;
    setMasterGain(audio.muted ? 0.0 : 0.65);
    audioBtn.textContent = audio.muted ? "Unmute" : "Mute";
    status(audio.muted ? "Muted." : "Unmuted.");
  }

  function chime(freq, amp, dur) {
    if (!audio.enabled || audio.muted || !audio.ctx || !audio.master) return;
    const now = audio.ctx.currentTime;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(freq * (1.0 + 0.02 + rand() * 0.02), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, amp), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    const f = audio.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq * (1.25 + rand() * 0.25);
    f.Q.value = 6 + rand() * 6;
    o.connect(f);
    f.connect(g);
    g.connect(audio.master);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  // UI
  function openHelp() {
    help.setAttribute("data-open", "1");
    help.setAttribute("aria-hidden", "false");
  }
  function closeHelp() {
    help.removeAttribute("data-open");
    help.setAttribute("aria-hidden", "true");
  }

  helpBtn.addEventListener("click", openHelp);
  closeHelpBtn.addEventListener("click", closeHelp);
  help.addEventListener("click", (e) => {
    const t = e.target;
    if (t && t.getAttribute && t.getAttribute("data-close") === "1") closeHelp();
  });
  resetBtn.addEventListener("click", () => resetField());
  audioBtn.addEventListener("click", () => toggleMute());

  function safeChar(s) {
    if (!s) return "";
    const ch = s[0];
    if (ch === "\n" || ch === "\r" || ch === "\t") return "";
    if (ch.length !== 1) return "";
    if (ch === " ") return "·";
    return ch;
  }

  function addLetter(ch) {
    const c = safeChar(ch);
    if (!c) return;
    typed += c;
    if (typed.length > 64) typed = typed.slice(-64);
    const x = lerp(0.15, 0.85, pointer.x) * W + (rand() - 0.5) * 12;
    const y = lerp(0.15, 0.85, pointer.y) * H + (rand() - 0.5) * 12;
    particles.push(makeParticle(x, y, c, "letter"));
    if (particles.length > (prefersReducedMotion ? 220 : 420)) particles.splice(0, 12);
  }

  window.addEventListener("keydown", (e) => {
    if (help.getAttribute("data-open") === "1") {
      if (e.key === "Escape" || e.key === "?") closeHelp();
      return;
    }

    if (e.key === "?") {
      openHelp();
      return;
    }
    if (e.key === "Escape") {
      closeHelp();
      return;
    }
    if (e.key === "m" || e.key === "M") {
      toggleMute();
      return;
    }
    if (e.key === "Enter") {
      addLetter("?");
      return;
    }
    if (e.key === "Backspace") {
      typed = typed.slice(0, -1);
      for (let i = particles.length - 1; i >= 0; i--) {
        if (particles[i].kind === "letter") {
          particles.splice(i, 1);
          break;
        }
      }
      status(typed ? `Typed: ${typed}` : "Move, click and hold, type. Press ? for help.");
      return;
    }
    if (e.key && e.key.length === 1) {
      addLetter(e.key);
      status(typed ? `Typed: ${typed}` : "Move, click and hold, type. Press ? for help.");
    }
  });

  // Spatial hash for neighbor forces
  const grid = {
    size: 64,
    cols: 0,
    rows: 0,
    buckets: [],
  };

  function gridIndex(cx, cy) {
    return cy * grid.cols + cx;
  }

  function rebuildGrid() {
    const s = grid.size;
    grid.cols = Math.max(1, Math.floor(W / s));
    grid.rows = Math.max(1, Math.floor(H / s));
    const count = grid.cols * grid.rows;
    if (grid.buckets.length !== count) grid.buckets = Array.from({ length: count }, () => []);
    for (let i = 0; i < count; i++) grid.buckets[i].length = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const cx = clamp(Math.floor(p.x / s), 0, grid.cols - 1);
      const cy = clamp(Math.floor(p.y / s), 0, grid.rows - 1);
      grid.buckets[gridIndex(cx, cy)].push(i);
    }
  }

  function sampleFlow(x, y, t) {
    const nx = (x / W - 0.5) * 2;
    const ny = (y / H - 0.5) * 2;
    const a = Math.sin(nx * 2.3 + t * 0.5) + Math.cos(ny * 2.1 - t * 0.42);
    const b = Math.cos(nx * 1.7 - t * 0.35) - Math.sin(ny * 2.6 + t * 0.38);
    const fx = a * 0.35 + b * 0.25;
    const fy = b * 0.35 - a * 0.25;
    return [fx, fy];
  }

  function step(dt, t) {
    if (W < 2 || H < 2) return;
    rebuildGrid();

    const px = pointer.x * W;
    const py = pointer.y * H;
    const pSpeed = hypot((pointer.x - pointer.px) * W, (pointer.y - pointer.py) * H) / Math.max(0.001, dt);
    const stir = clamp(pSpeed / 900, 0, 1);

    const s = grid.size;
    const maxV = prefersReducedMotion ? 44 : 70;
    const drag = prefersReducedMotion ? 0.92 : 0.9;
    const gather = pointer.down ? 1 : 0;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      let ax = 0;
      let ay = 0;

      const [fx, fy] = sampleFlow(p.x, p.y, t + p.phase);
      ax += fx * 14;
      ay += fy * 14;

      const cx = clamp(Math.floor(p.x / s), 0, grid.cols - 1);
      const cy = clamp(Math.floor(p.y / s), 0, grid.rows - 1);
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nx = cx + ox;
          const ny = cy + oy;
          if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) continue;
          const bucket = grid.buckets[gridIndex(nx, ny)];
          for (let bi = 0; bi < bucket.length; bi++) {
            const j = bucket[bi];
            if (j === i) continue;
            const q = particles[j];
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const rr = p.r + q.r + 10;
            const d2 = dx * dx + dy * dy;
            if (d2 < rr * rr && d2 > 0.0001) {
              const d = Math.sqrt(d2);
              const push = (rr - d) / rr;
              ax += (dx / d) * push * 120;
              ay += (dy / d) * push * 120;
            }
          }
        }
      }

      if (pointer.moved || pointer.down) {
        const dxp = px - p.x;
        const dyp = py - p.y;
        const d = Math.max(1, Math.sqrt(dxp * dxp + dyp * dyp));
        const near = 1 - clamp(d / Math.max(260, Math.min(W, H) * 0.42), 0, 1);
        const swirl = (p.kind === "letter" ? 1.15 : 1) * (0.45 + 0.55 * stir);
        ax += (-dyp / d) * near * 60 * swirl;
        ay += (dxp / d) * near * 60 * swirl;
        ax += (dxp / d) * near * (gather ? 150 : 0);
        ay += (dyp / d) * near * (gather ? 150 : 0);
        p.hot = lerp(p.hot, near * (gather ? 1 : 0.5), 0.08);
      } else {
        p.hot = lerp(p.hot, 0, 0.02);
      }

      p.vx = (p.vx + ax * dt) * drag;
      p.vy = (p.vy + ay * dt) * drag;
      const v = hypot(p.vx, p.vy);
      if (v > maxV) {
        p.vx = (p.vx / v) * maxV;
        p.vy = (p.vy / v) * maxV;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Soft bounds
      const pad = 18;
      if (p.x < pad) p.vx += (pad - p.x) * 1.6;
      if (p.x > W - pad) p.vx -= (p.x - (W - pad)) * 1.6;
      if (p.y < pad) p.vy += (pad - p.y) * 1.6;
      if (p.y > H - pad) p.vy -= (p.y - (H - pad)) * 1.6;

      p.x = clamp(p.x, -20, W + 20);
      p.y = clamp(p.y, -20, H + 20);
    }

    const nowMs = performance.now();
    if ((pointer.moved || pointer.down) && audio.enabled && !audio.muted) {
      if (nowMs - audio.lastChimeT > (pointer.down ? 110 : 180)) {
        const near = nearestParticles(px, py, 6);
        if (near.length) {
          const base = 180 + (px / Math.max(1, W)) * 520;
          for (let k = 0; k < Math.min(3, near.length); k++) {
            const p = near[k];
            const d = hypot(p.x - px, p.y - py);
            const n = 1 - clamp(d / 260, 0, 1);
            const freq = base * (1 + (p.hue - 220) / 900) * (1 + k * 0.06);
            const amp = 0.022 + 0.04 * n;
            const dur = 0.08 + 0.12 * n;
            chime(freq, amp, dur);
          }
          audio.lastChimeT = nowMs;
        }
      }
    }
  }

  function nearestParticles(x, y, count) {
    const out = [];
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const d = hypot(p.x - x, p.y - y);
      out.push([d, p]);
    }
    out.sort((a, b) => a[0] - b[0]);
    return out.slice(0, count).map((x) => x[1]);
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);

    // Vignette
    const g = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.18, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.62)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Links
    ctx.lineWidth = 1;
    ctx.beginPath();
    const linkR = Math.max(140, Math.min(W, H) * 0.22);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const cx = p.x;
      const cy = p.y;
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dx = q.x - cx;
        const dy = q.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < linkR * linkR) {
          const d = Math.sqrt(d2);
          const a = (1 - d / linkR) * 0.09 * (0.25 + 0.75 * p.w);
          if (a < 0.006) continue;
          ctx.strokeStyle = `rgba(233,236,255,${a})`;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
    }

    // Particles
    ctx.textBaseline = "middle";
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const age = clamp((performance.now() - p.born) / 900, 0, 1);
      const r = p.r * (0.75 + 0.25 * age);
      const halo = r * (1.9 + p.hot * 1.2);
      const a = 0.75 + 0.25 * p.hot;

      const haloGrad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, halo);
      haloGrad.addColorStop(0, `hsla(${p.hue}, 90%, 70%, ${0.12 * a})`);
      haloGrad.addColorStop(0.55, `hsla(${p.hue}, 90%, 60%, ${0.05 * a})`);
      haloGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = haloGrad;
      ctx.fillRect(p.x - halo, p.y - halo, halo * 2, halo * 2);

      ctx.fillStyle = `hsla(${p.hue}, 70%, 72%, ${0.16 + 0.12 * p.hot})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      const fontSize = p.kind === "letter" ? 14 : 12;
      ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.fillStyle = `rgba(233,236,255,${0.8 + 0.18 * p.hot})`;
      const label = p.t;
      ctx.fillText(label, p.x + r + 7, p.y);
    }

    // Pointer hint
    if (pointer.moved || pointer.down) {
      const px = pointer.x * W;
      const py = pointer.y * H;
      const ring = pointer.down ? 26 : 16;
      ctx.strokeStyle = pointer.down ? palette.warm : palette.dim2;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, ring, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Scanline texture
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = "#000";
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    ctx.globalAlpha = 1;
  }

  // Main loop
  let lastT = performance.now();
  let acc = 0;

  function tick(now) {
    const dtRaw = (now - lastT) / 1000;
    lastT = now;
    const dt = clamp(dtRaw, 0, 0.04);
    const time = now / 1000;

    // Fixed-ish stepping for stability
    acc += dt;
    const stepSize = prefersReducedMotion ? 1 / 40 : 1 / 60;
    let steps = 0;
    while (acc >= stepSize && steps < 3) {
      step(stepSize, time);
      acc -= stepSize;
      steps++;
    }

    draw(time);

    // Idle pointer decay
    if (now - pointer.lastMoveT > 1200) pointer.moved = false;

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);

  // Start state
  status("Move, click and hold, type. Press ? for help.");
})();

