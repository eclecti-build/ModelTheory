(() => {
  "use strict";

  const canvas = document.getElementById("view");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const el = {
    btnToggle: document.getElementById("btnToggle"),
    btnReseed: document.getElementById("btnReseed"),
    btnClear: document.getElementById("btnClear"),
    pace: document.getElementById("pace"),
    brush: document.getElementById("brush"),
    axWrap: document.getElementById("axWrap"),
    axSym: document.getElementById("axSym"),
    axLong: document.getElementById("axLong"),
    axNoise: document.getElementById("axNoise"),
    axDrag: document.getElementById("axDrag"),
    status: document.getElementById("status"),
  };

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const now = () => performance.now();

  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hashSeed() {
    const t = (Date.now() ^ (performance.now() * 1e6)) >>> 0;
    return (t + ((t << 11) ^ (t >>> 7))) >>> 0;
  }

  const sim = {
    running: true,
    pace: Number(el.pace.value) | 0,
    brush: Number(el.brush.value) | 0,
    axioms: {
      wrap: el.axWrap.checked,
      symmetry: el.axSym.checked,
      longReach: el.axLong.checked,
      noise: el.axNoise.checked,
      drag: el.axDrag.checked,
    },
    seed: hashSeed(),
    rng: null,
    cssW: 0,
    cssH: 0,
    dpr: 1,
    w: 0,
    h: 0,
    u: null,
    v: null,
    u2: null,
    v2: null,
    img: null,
    imgData: null,
    simCanvas: document.createElement("canvas"),
    simCtx: null,
    lastT: now(),
    fps: 60,
    paint: { down: false, alt: false, x: 0, y: 0 },
  };

  sim.simCtx = sim.simCanvas.getContext("2d", { alpha: false, willReadFrequently: true });

  function setStatus(text) {
    el.status.textContent = text;
  }

  function sizeToGrid(cssW, cssH) {
    const area = cssW * cssH;
    let target = 150_000;
    if (area < 420_000) target = 70_000;
    if (area > 1_600_000) target = 220_000;

    const aspect = cssW / Math.max(1, cssH);
    const h = Math.max(120, Math.min(520, Math.floor(Math.sqrt(target / aspect))));
    const w = Math.max(120, Math.min(740, Math.floor(h * aspect)));
    return { w, h };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.floor(rect.width));
    const cssH = Math.max(1, Math.floor(rect.height));
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

    const pxW = Math.max(1, Math.floor(cssW * dpr));
    const pxH = Math.max(1, Math.floor(cssH * dpr));

    sim.cssW = cssW;
    sim.cssH = cssH;
    sim.dpr = dpr;
    canvas.width = pxW;
    canvas.height = pxH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;

    const g = sizeToGrid(cssW, cssH);
    const needsRebuild = g.w !== sim.w || g.h !== sim.h;
    sim.w = g.w;
    sim.h = g.h;
    sim.simCanvas.width = sim.w;
    sim.simCanvas.height = sim.h;
    sim.imgData = sim.simCtx.createImageData(sim.w, sim.h);

    if (needsRebuild) {
      allocate();
      reseed(false);
    }
  }

  function allocate() {
    const n = sim.w * sim.h;
    sim.u = new Float32Array(n);
    sim.v = new Float32Array(n);
    sim.u2 = new Float32Array(n);
    sim.v2 = new Float32Array(n);
  }

  function clear() {
    const n = sim.w * sim.h;
    for (let i = 0; i < n; i++) {
      sim.u[i] = 1.0;
      sim.v[i] = 0.0;
    }
  }

  function reseed(keepSize = true) {
    sim.seed = hashSeed();
    sim.rng = makeRng(sim.seed);
    if (!keepSize) {
      // no-op, placeholder for future
    }
    clear();

    const cx = (sim.w * 0.5) | 0;
    const cy = (sim.h * 0.5) | 0;
    const blobs = 6 + ((sim.rng() * 6) | 0);
    for (let b = 0; b < blobs; b++) {
      const ox = ((sim.rng() - 0.5) * sim.w * 0.6) | 0;
      const oy = ((sim.rng() - 0.5) * sim.h * 0.6) | 0;
      const r = 10 + ((sim.rng() * 22) | 0);
      inject(cx + ox, cy + oy, r, false);
    }

    setStatus(`Seed ${sim.seed.toString(16)} · grid ${sim.w}×${sim.h}`);
  }

  function idx(x, y) {
    return y * sim.w + x;
  }

  function wrap(x, max) {
    x %= max;
    return x < 0 ? x + max : x;
  }

  function sample(arr, x, y) {
    if (sim.axioms.wrap) {
      x = wrap(x, sim.w);
      y = wrap(y, sim.h);
      return arr[idx(x, y)];
    }
    if (x < 0 || y < 0 || x >= sim.w || y >= sim.h) return arr[idx(Math.max(0, Math.min(sim.w - 1, x)), Math.max(0, Math.min(sim.h - 1, y)))];
    return arr[idx(x, y)];
  }

  function laplace(arr, x, y) {
    const c = sample(arr, x, y);
    const n = sample(arr, x, y - 1);
    const s = sample(arr, x, y + 1);
    const e = sample(arr, x + 1, y);
    const w = sample(arr, x - 1, y);

    if (!sim.axioms.longReach) {
      return -c + 0.25 * (n + s + e + w);
    }

    const ne = sample(arr, x + 1, y - 1);
    const nw = sample(arr, x - 1, y - 1);
    const se = sample(arr, x + 1, y + 1);
    const sw = sample(arr, x - 1, y + 1);

    const n2 = sample(arr, x, y - 2);
    const s2 = sample(arr, x, y + 2);
    const e2 = sample(arr, x + 2, y);
    const w2 = sample(arr, x - 2, y);

    return (
      -1.0 * c +
      0.19 * (n + s + e + w) +
      0.055 * (ne + nw + se + sw) +
      0.015 * (n2 + s2 + e2 + w2)
    );
  }

  function step() {
    const w = sim.w;
    const h = sim.h;
    const u = sim.u;
    const v = sim.v;
    const u2 = sim.u2;
    const v2 = sim.v2;

    const rng = sim.rng || Math.random;

    const drag = sim.axioms.drag ? 0.98 : 1.0;
    const noiseAmt = sim.axioms.noise ? 0.005 : 0.0;

    const Du = 0.16;
    const Dv = 0.08;

    const F = 0.035 + (sim.axioms.longReach ? 0.004 : 0.0);
    const K = 0.062 + (sim.axioms.drag ? -0.004 : 0.004);
    const dt = 1.1;

    let i = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const U = u[i];
        const V = v[i];

        const lu = laplace(u, x, y);
        const lv = laplace(v, x, y);

        const uvv = U * V * V;
        let dU = Du * lu - uvv + F * (1 - U);
        let dV = Dv * lv + uvv - (F + K) * V;

        let Un = U + dU * dt;
        let Vn = V + dV * dt;

        if (noiseAmt) {
          Vn += (rng() - 0.5) * noiseAmt;
        }

        Un = clamp01(Un);
        Vn = clamp01(Vn);

        if (drag !== 1.0) {
          Un = lerp(1.0, Un, drag);
          Vn = Vn * drag;
        }

        u2[i] = Un;
        v2[i] = Vn;
      }
    }

    sim.u = u2;
    sim.v = v2;
    sim.u2 = u;
    sim.v2 = v;
  }

  function palette(t) {
    t = clamp01(t);
    const a = [6, 10, 26];
    const b = [18, 40, 70];
    const c = [138, 247, 208];
    const d = [185, 156, 255];

    const s1 = t * t;
    const s2 = Math.sqrt(t);

    const r = a[0] + b[0] * s1 + c[0] * (0.8 * s2) + d[0] * (0.22 * t);
    const g = a[1] + b[1] * s1 + c[1] * (0.9 * s2) + d[1] * (0.18 * t);
    const bch = a[2] + b[2] * s1 + c[2] * (0.55 * s2) + d[2] * (0.32 * t);
    return [r, g, bch];
  }

  function render() {
    const w = sim.w;
    const h = sim.h;
    const data = sim.imgData.data;
    const u = sim.u;
    const v = sim.v;

    let j = 0;
    const n = w * h;
    for (let i = 0; i < n; i++) {
      const U = u[i];
      const V = v[i];
      const t = clamp01((V - 0.22 * U) * 1.35 + 0.18);
      const [r, g, b] = palette(t);

      data[j++] = r | 0;
      data[j++] = g | 0;
      data[j++] = b | 0;
      data[j++] = 255;
    }

    sim.simCtx.putImageData(sim.imgData, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sim.simCanvas, 0, 0, canvas.width, canvas.height);
  }

  function inject(gx, gy, radius, alt) {
    const r2 = radius * radius;
    const sym = sim.axioms.symmetry;

    const points = [{ x: gx, y: gy }];
    if (sym) {
      points.push({ x: sim.w - 1 - gx, y: gy });
      points.push({ x: gx, y: sim.h - 1 - gy });
      points.push({ x: sim.w - 1 - gx, y: sim.h - 1 - gy });
    }

    for (const p of points) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          let x = p.x + dx;
          let y = p.y + dy;
          if (sim.axioms.wrap) {
            x = wrap(x, sim.w);
            y = wrap(y, sim.h);
          } else {
            if (x < 0 || y < 0 || x >= sim.w || y >= sim.h) continue;
          }
          const i = idx(x, y);
          const falloff = 1 - (dx * dx + dy * dy) / r2;
          if (!alt) {
            sim.v[i] = clamp01(sim.v[i] + 0.65 * falloff);
            sim.u[i] = clamp01(sim.u[i] - 0.32 * falloff);
          } else {
            sim.v[i] = clamp01(sim.v[i] - 0.25 * falloff);
            sim.u[i] = clamp01(sim.u[i] + 0.15 * falloff);
          }
        }
      }
    }
  }

  function canvasToGrid(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / Math.max(1, rect.width);
    const y = (clientY - rect.top) / Math.max(1, rect.height);
    return {
      gx: Math.max(0, Math.min(sim.w - 1, (x * sim.w) | 0)),
      gy: Math.max(0, Math.min(sim.h - 1, (y * sim.h) | 0)),
    };
  }

  function onPointer(e, down) {
    const pt = canvasToGrid(e.clientX, e.clientY);
    sim.paint.x = pt.gx;
    sim.paint.y = pt.gy;
    sim.paint.alt = !!e.shiftKey;
    sim.paint.down = down;
    if (down) inject(pt.gx, pt.gy, sim.brush, sim.paint.alt);
  }

  function tick() {
    const t = now();
    const dt = t - sim.lastT;
    sim.lastT = t;
    sim.fps = lerp(sim.fps, 1000 / Math.max(1, dt), 0.06);

    sim.pace = Number(el.pace.value) | 0;
    sim.brush = Number(el.brush.value) | 0;
    sim.axioms.wrap = el.axWrap.checked;
    sim.axioms.symmetry = el.axSym.checked;
    sim.axioms.longReach = el.axLong.checked;
    sim.axioms.noise = el.axNoise.checked;
    sim.axioms.drag = el.axDrag.checked;

    if (sim.running) {
      for (let k = 0; k < sim.pace; k++) step();
      if (sim.paint.down) inject(sim.paint.x, sim.paint.y, sim.brush, sim.paint.alt);
    }

    render();

    const flags = [
      sim.axioms.wrap ? "wrap" : "open",
      sim.axioms.symmetry ? "sym" : "free",
      sim.axioms.longReach ? "long" : "near",
      sim.axioms.noise ? "noise" : "clean",
      sim.axioms.drag ? "drag" : "sharp",
    ].join(" · ");
    el.status.textContent = `Seed ${sim.seed.toString(16)} · ${sim.w}×${sim.h} · ${flags} · ${sim.fps.toFixed(0)} fps`;

    requestAnimationFrame(tick);
  }

  function toggleRunning() {
    sim.running = !sim.running;
    el.btnToggle.textContent = sim.running ? "Pause" : "Play";
  }

  function wire() {
    window.addEventListener("resize", resize, { passive: true });

    el.btnToggle.addEventListener("click", () => toggleRunning());
    el.btnReseed.addEventListener("click", () => reseed(true));
    el.btnClear.addEventListener("click", () => {
      clear();
      setStatus(`Cleared · grid ${sim.w}×${sim.h}`);
    });

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      onPointer(e, true);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!sim.paint.down) return;
      onPointer(e, true);
    });
    canvas.addEventListener("pointerup", (e) => onPointer(e, false));
    canvas.addEventListener("pointercancel", (e) => onPointer(e, false));

    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        toggleRunning();
        return;
      }
      if (e.key === "r" || e.key === "R") reseed(true);
      if (e.key === "c" || e.key === "C") clear();
    });
  }

  function start() {
    sim.rng = makeRng(sim.seed);
    resize();
    wire();
    requestAnimationFrame(tick);
  }

  start();
})();
