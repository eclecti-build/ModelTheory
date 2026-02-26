(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const hudStatus = $("#chipStatus");
  const vBrush = $("#vBrush");
  const vEnergy = $("#vEnergy");
  const vThreads = $("#vThreads");
  const vMood = $("#vMood");
  const caption = $("#caption");
  const help = $("#help");
  const btnReset = /** @type {HTMLButtonElement} */ ($("#btnReset"));
  const btnPause = /** @type {HTMLButtonElement} */ ($("#btnPause"));
  const btnHelp = /** @type {HTMLButtonElement} */ ($("#btnHelp"));

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const storageKey = "dat-k2p:v1";
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}");
    } catch {
      return {};
    }
  })();

  const state = {
    running: true,
    showHelp: false,
    brushPx: clampNumber(Number(saved.brushPx ?? 24), 6, 120),
    down: false,
    erase: false,
    pointerId: /** @type {number | null} */ (null),
    t0: performance.now(),
    lastFrame: performance.now(),
    lastUi: 0,
  };

  const sim = {
    w: 0,
    h: 0,
    a: /** @type {Float32Array} */ (new Float32Array(0)),
    b: /** @type {Float32Array} */ (new Float32Array(0)),
    na: /** @type {Float32Array} */ (new Float32Array(0)),
    nb: /** @type {Float32Array} */ (new Float32Array(0)),
    xPrev: /** @type {Int32Array} */ (new Int32Array(0)),
    xNext: /** @type {Int32Array} */ (new Int32Array(0)),
    yPrev: /** @type {Int32Array} */ (new Int32Array(0)),
    yNext: /** @type {Int32Array} */ (new Int32Array(0)),
    off: /** @type {HTMLCanvasElement | null} */ (null),
    offCtx: /** @type {CanvasRenderingContext2D | null} */ (null),
    img: /** @type {ImageData | null} */ (null),
  };

  const params = {
    Da: 1.0,
    Db: 0.5,
    feed: 0.037,
    kill: 0.064,
    dt: 1.0,
    stepsPerFrame: 10,
  };

  function clampNumber(x, lo, hi) {
    return Math.max(lo, Math.min(hi, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clampNumber((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    const cellSize = pickCellSize(w, h);
    const gw = clampNumber(Math.floor(w / cellSize), 120, 380);
    const gh = clampNumber(Math.floor(h / cellSize), 90, 260);
    allocateSim(gw, gh);
    seed();
  }

  function pickCellSize(w, h) {
    const s = Math.max(2, Math.floor(Math.min(w, h) / 180));
    return clampNumber(s, 2, 7);
  }

  function allocateSim(w, h) {
    sim.w = w;
    sim.h = h;
    const n = w * h;
    sim.a = new Float32Array(n);
    sim.b = new Float32Array(n);
    sim.na = new Float32Array(n);
    sim.nb = new Float32Array(n);

    sim.xPrev = new Int32Array(w);
    sim.xNext = new Int32Array(w);
    for (let x = 0; x < w; x++) {
      sim.xPrev[x] = (x - 1 + w) % w;
      sim.xNext[x] = (x + 1) % w;
    }

    sim.yPrev = new Int32Array(h);
    sim.yNext = new Int32Array(h);
    for (let y = 0; y < h; y++) {
      sim.yPrev[y] = (y - 1 + h) % h;
      sim.yNext[y] = (y + 1) % h;
    }

    sim.off = document.createElement("canvas");
    sim.off.width = w;
    sim.off.height = h;
    sim.offCtx = sim.off.getContext("2d", { alpha: false });
    sim.img = sim.offCtx ? sim.offCtx.createImageData(w, h) : null;
  }

  function seed() {
    const { w, h, a, b } = sim;
    const n = w * h;
    for (let i = 0; i < n; i++) {
      a[i] = 1;
      b[i] = 0;
    }

    const seeds = 6 + Math.floor(Math.random() * 6);
    for (let s = 0; s < seeds; s++) {
      const cx = Math.floor((0.2 + Math.random() * 0.6) * w);
      const cy = Math.floor((0.2 + Math.random() * 0.6) * h);
      const r = Math.floor(Math.min(w, h) * (0.03 + Math.random() * 0.05));
      paintToGrid(cx, cy, r, 1.0, false);
    }
  }

  function paintToGrid(cx, cy, r, strength, erase) {
    const { w, h, a, b } = sim;
    const r2 = r * r;
    const x0 = Math.max(0, cx - r);
    const x1 = Math.min(w - 1, cx + r);
    const y0 = Math.max(0, cy - r);
    const y1 = Math.min(h - 1, cy + r);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const fall = 1 - Math.sqrt(d2 / (r2 + 1e-6));
        const amt = strength * fall * fall;
        const i = x + y * w;
        if (erase) {
          b[i] = clampNumber(b[i] - amt * 0.9, 0, 1);
          a[i] = clampNumber(a[i] + amt * 0.35, 0, 1);
        } else {
          b[i] = clampNumber(b[i] + amt, 0, 1);
          a[i] = clampNumber(a[i] - amt * 0.25, 0, 1);
        }
      }
    }
  }

  function paintAtCanvas(px, py, strength, erase) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const gx = Math.floor((px / rect.width) * sim.w);
    const gy = Math.floor((py / rect.height) * sim.h);
    const cellPx = rect.width / sim.w;
    const r = Math.max(2, Math.floor(state.brushPx / cellPx));
    paintToGrid(gx, gy, r, strength, erase);
  }

  function stepOnce() {
    const { w, h, a, b, na, nb, xPrev, xNext, yPrev, yNext } = sim;
    const { Da, Db, feed, kill, dt } = params;

    for (let y = 0; y < h; y++) {
      const y0 = yPrev[y];
      const y1 = yNext[y];
      const row = y * w;
      const row0 = y0 * w;
      const row1 = y1 * w;

      for (let x = 0; x < w; x++) {
        const x0 = xPrev[x];
        const x1 = xNext[x];

        const i = row + x;
        const iN = row0 + x;
        const iS = row1 + x;
        const iW = row + x0;
        const iE = row + x1;
        const iNW = row0 + x0;
        const iNE = row0 + x1;
        const iSW = row1 + x0;
        const iSE = row1 + x1;

        const A = a[i];
        const B = b[i];

        const lapA =
          -A +
          0.2 * (a[iN] + a[iS] + a[iW] + a[iE]) +
          0.05 * (a[iNW] + a[iNE] + a[iSW] + a[iSE]);
        const lapB =
          -B +
          0.2 * (b[iN] + b[iS] + b[iW] + b[iE]) +
          0.05 * (b[iNW] + b[iNE] + b[iSW] + b[iSE]);

        const reaction = A * B * B;
        let nA = A + (Da * lapA - reaction + feed * (1 - A)) * dt;
        let nB = B + (Db * lapB + reaction - (kill + feed) * B) * dt;
        nA = nA < 0 ? 0 : nA > 1 ? 1 : nA;
        nB = nB < 0 ? 0 : nB > 1 ? 1 : nB;
        na[i] = nA;
        nb[i] = nB;
      }
    }

    sim.a = na;
    sim.b = nb;
    sim.na = a;
    sim.nb = b;
  }

  function render(now) {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.floor(rect.width));
    const ch = Math.max(1, Math.floor(rect.height));
    const { w, h, a, b, off, offCtx, img } = sim;
    if (!off || !offCtx || !img || w <= 0 || h <= 0) return { energy: 0, threads: 0, meanB: 0 };

    const data = img.data;
    const n = w * h;

    let meanB = 0;
    let varianceB = 0;
    for (let i = 0; i < n; i++) meanB += b[i];
    meanB /= Math.max(1, n);
    for (let i = 0; i < n; i++) {
      const d = b[i] - meanB;
      varianceB += d * d;
    }
    varianceB /= Math.max(1, n);
    const energy = Math.sqrt(varianceB) * 1.6;

    const t = (now - state.t0) * 0.001;
    const wobble = 0.015 * Math.sin(t * 0.9);

    for (let i = 0; i < n; i++) {
      const A = a[i];
      const B = b[i];
      const raw = (B * 1.18 - A * 0.14 + wobble) * 0.9 + 0.12;
      const u = clampNumber(raw, 0, 1);

      const ink = smoothstep(0.08, 0.86, u);
      const glow = smoothstep(0.55, 1.0, u);

      const r = Math.floor(lerp(10, 215, glow) + 18 * ink);
      const g = Math.floor(lerp(8, 190, glow) + 36 * ink);
      const bl = Math.floor(lerp(22, 245, glow) + 60 * ink);

      const j = i * 4;
      data[j + 0] = r;
      data[j + 1] = g;
      data[j + 2] = bl;
      data[j + 3] = 255;
    }

    offCtx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(off, 0, 0, cw, ch);

    const threads = drawThreads(now, energy, meanB);
    drawVignette(cw, ch);
    return { energy, threads, meanB };
  }

  function drawVignette(cw, ch) {
    const g = ctx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.2, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.7);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  }

  function drawThreads(now, energy, meanB) {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, rect.width);
    const ch = Math.max(1, rect.height);
    const { w, h, b } = sim;

    const base = clampNumber(Math.floor(18 + energy * 70), 10, 90);
    const nLines = clampNumber(base, 8, 96);
    const steps = clampNumber(Math.floor(16 + energy * 28), 10, 44);
    const stepPx = lerp(7, 18, clampNumber(energy, 0, 1));
    const thr = lerp(0.48, 0.64, clampNumber(1 - meanB, 0, 1));

    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = `rgba(210, 235, 255, ${lerp(0.06, 0.16, clampNumber(energy, 0, 1))})`;

    let drawn = 0;
    const t = (now - state.t0) * 0.001;

    for (let k = 0; k < nLines; k++) {
      // biased random search for interesting cells
      let tries = 0;
      let gx = 0;
      let gy = 0;
      while (tries++ < 12) {
        gx = Math.floor(Math.random() * w);
        gy = Math.floor(Math.random() * h);
        const v = b[gx + gy * w];
        if (v > thr) break;
      }

      const px0 = (gx / w) * cw;
      const py0 = (gy / h) * ch;

      let px = px0;
      let py = py0;
      ctx.beginPath();
      ctx.moveTo(px, py);

      let alive = false;
      for (let s = 0; s < steps; s++) {
        const x = clampNumber(Math.floor((px / cw) * w), 0, w - 1);
        const y = clampNumber(Math.floor((py / ch) * h), 0, h - 1);
        const i = x + y * w;
        const v = b[i];
        if (v < thr * 0.88) break;

        const gx0 = b[(Math.max(0, x - 1)) + y * w];
        const gx1 = b[(Math.min(w - 1, x + 1)) + y * w];
        const gy0 = b[x + (Math.max(0, y - 1)) * w];
        const gy1 = b[x + (Math.min(h - 1, y + 1)) * w];
        let dx = gx1 - gx0;
        let dy = gy1 - gy0;

        // rotate a bit so it feels like a reading, not a raw vector field
        const ang = 0.8 + 0.35 * Math.sin(t * 0.7 + v * 6.0);
        const rx = dx * Math.cos(ang) - dy * Math.sin(ang);
        const ry = dx * Math.sin(ang) + dy * Math.cos(ang);
        dx = rx;
        dy = ry;

        const m = Math.hypot(dx, dy) + 1e-6;
        const sp = stepPx * (0.55 + 0.75 * v);
        px += (dx / m) * sp;
        py += (dy / m) * sp;

        if (px < -20 || py < -20 || px > cw + 20 || py > ch + 20) break;
        ctx.lineTo(px, py);
        alive = true;
      }

      if (alive) {
        ctx.stroke();
        drawn++;
      }
    }

    ctx.restore();
    return drawn;
  }

  function moodFrom(energy, meanB) {
    if (energy < 0.05 && meanB < 0.08) return { mood: "quiet", line: "Almost nothing moves until you touch it." };
    if (energy < 0.09) return { mood: "waiting", line: "It is thinking in place." };
    if (energy < 0.15) return { mood: "forming", line: "Edges are learning to persist." };
    if (energy < 0.24) return { mood: "arguing", line: "Several stories fit the same marks." };
    if (meanB > 0.28 && energy > 0.22) return { mood: "overloaded", line: "Too much signal, not enough structure." };
    return { mood: "alive", line: "Threads appear, then deny they were ever drawn." };
  }

  function setRunning(on) {
    state.running = on;
    hudStatus.textContent = on ? "running" : "paused";
    btnPause.textContent = on ? "pause" : "resume";
  }

  function setHelp(on) {
    state.showHelp = on;
    help.classList.toggle("hidden", !on);
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ brushPx: state.brushPx }));
    } catch {
      // ignore
    }
  }

  function updateUi(metrics) {
    vBrush.textContent = String(Math.round(state.brushPx));
    vEnergy.textContent = metrics.energy.toFixed(2);
    vThreads.textContent = String(metrics.threads);
    const m = moodFrom(metrics.energy, metrics.meanB);
    vMood.textContent = m.mood;
    caption.textContent = m.line;
  }

  function loop(now) {
    const dt = now - state.lastFrame;
    state.lastFrame = now;

    if (state.running) {
      const speed = clampNumber(dt / 16.67, 0.6, 2.2);
      const steps = Math.floor(params.stepsPerFrame * speed);
      for (let i = 0; i < steps; i++) stepOnce();
    }

    const metrics = render(now);

    if (now - state.lastUi > 120) {
      state.lastUi = now;
      updateUi(metrics);
    }

    requestAnimationFrame(loop);
  }

  function onPointerDown(e) {
    if (!(e instanceof PointerEvent)) return;
    state.down = true;
    state.erase = !!e.shiftKey;
    state.pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    paintAtCanvas(e.clientX - canvas.getBoundingClientRect().left, e.clientY - canvas.getBoundingClientRect().top, 0.95, state.erase);
  }

  function onPointerMove(e) {
    if (!(e instanceof PointerEvent)) return;
    if (!state.down) return;
    if (state.pointerId !== null && e.pointerId !== state.pointerId) return;
    state.erase = !!e.shiftKey;
    paintAtCanvas(e.clientX - canvas.getBoundingClientRect().left, e.clientY - canvas.getBoundingClientRect().top, 0.65, state.erase);
  }

  function onPointerUp(e) {
    if (!(e instanceof PointerEvent)) return;
    if (state.pointerId !== null && e.pointerId !== state.pointerId) return;
    state.down = false;
    state.pointerId = null;
  }

  function onWheel(e) {
    e.preventDefault();
    const delta = Math.sign(e.deltaY);
    const step = e.shiftKey ? 6 : 3;
    state.brushPx = clampNumber(state.brushPx - delta * step, 6, 120);
    persist();
    vBrush.textContent = String(Math.round(state.brushPx));
  }

  function onKeyDown(e) {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      setRunning(!state.running);
      return;
    }
    if (e.key === "r" || e.key === "R") {
      seed();
      return;
    }
    if (e.key === "h" || e.key === "H") {
      setHelp(!state.showHelp);
      return;
    }
  }

  function hookEvents() {
    window.addEventListener("resize", resize, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown, { passive: false });

    btnReset.addEventListener("click", () => seed());
    btnPause.addEventListener("click", () => setRunning(!state.running));
    btnHelp.addEventListener("click", () => setHelp(!state.showHelp));
  }

  // boot
  setRunning(true);
  setHelp(false);
  vBrush.textContent = String(Math.round(state.brushPx));
  hookEvents();
  resize();
  requestAnimationFrame(loop);
})();
