(() => {
  const canvas = document.getElementById("c");
  const reseedBtn = document.getElementById("reseed");
  const pauseBtn = document.getElementById("pause");

  /** @type {CanvasRenderingContext2D | null} */
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    document.getElementById("hud")?.remove();
    const msg = document.createElement("div");
    msg.style.cssText =
      "position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;color:rgba(255,255,255,.86);background:#07070a;font:14px/1.3 system-ui,Segoe UI,Roboto,Arial";
    msg.textContent = "Canvas is not available in this browser.";
    document.body.appendChild(msg);
    return;
  }

  let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const sim = {
    w: 320,
    h: 320,
    a: new Float32Array(320 * 320),
    b: new Float32Array(320 * 320),
    na: new Float32Array(320 * 320),
    nb: new Float32Array(320 * 320),
    img: /** @type {ImageData | null} */ (null),
  };

  const params = {
    feed: 0.035,
    kill: 0.061,
    da: 1.0,
    db: 0.5,
    dt: 1.0,
    brush: 10,
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const idx = (x, y) => x + y * sim.w;

  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function seed() {
    const n = sim.w * sim.h;
    for (let i = 0; i < n; i++) {
      sim.a[i] = 1.0;
      sim.b[i] = 0.0;
    }

    const bursts = 18;
    for (let k = 0; k < bursts; k++) {
      const cx = (Math.random() * 0.7 + 0.15) * sim.w;
      const cy = (Math.random() * 0.7 + 0.15) * sim.h;
      const r = (Math.random() * 0.06 + 0.02) * sim.w;
      const r2 = r * r;
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(sim.h, Math.ceil(cy + r)); y++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(sim.w, Math.ceil(cx + r)); x++) {
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy <= r2) {
            const i = idx(x, y);
            sim.b[i] = Math.min(1, sim.b[i] + 0.9);
            sim.a[i] = Math.max(0, sim.a[i] - 0.3);
          }
        }
      }
    }
  }

  function lap(arr, x, y) {
    const xm = x === 0 ? sim.w - 1 : x - 1;
    const xp = x === sim.w - 1 ? 0 : x + 1;
    const ym = y === 0 ? sim.h - 1 : y - 1;
    const yp = y === sim.h - 1 ? 0 : y + 1;

    const c = arr[idx(x, y)];
    return (
      -1.0 * c +
      0.2 * (arr[idx(xm, y)] + arr[idx(xp, y)] + arr[idx(x, ym)] + arr[idx(x, yp)]) +
      0.05 * (arr[idx(xm, ym)] + arr[idx(xp, ym)] + arr[idx(xm, yp)] + arr[idx(xp, yp)])
    );
  }

  function step(iterations) {
    for (let it = 0; it < iterations; it++) {
      for (let y = 0; y < sim.h; y++) {
        for (let x = 0; x < sim.w; x++) {
          const i = idx(x, y);
          const a = sim.a[i];
          const b = sim.b[i];

          const reaction = a * b * b;
          const la = lap(sim.a, x, y);
          const lb = lap(sim.b, x, y);

          let na = a + (params.da * la - reaction + params.feed * (1.0 - a)) * params.dt;
          let nb = b + (params.db * lb + reaction - (params.kill + params.feed) * b) * params.dt;

          sim.na[i] = clamp(na, 0, 1.2);
          sim.nb[i] = clamp(nb, 0, 1.2);
        }
      }
      const ta = sim.a;
      sim.a = sim.na;
      sim.na = ta;
      const tb = sim.b;
      sim.b = sim.nb;
      sim.nb = tb;
    }
  }

  function ensureImageData() {
    if (!sim.img || sim.img.width !== sim.w || sim.img.height !== sim.h) {
      sim.img = ctx.createImageData(sim.w, sim.h);
    }
    return sim.img;
  }

  function shade(t) {
    // t in [0,1], return rgb
    const a = clamp(t, 0, 1);
    const r = 10 + 245 * Math.pow(a, 0.9);
    const g = 8 + 220 * Math.pow(a, 1.2);
    const b = 18 + 200 * Math.pow(1 - a, 1.7);
    return [r, g, b];
  }

  function render() {
    const img = ensureImageData();
    const d = img.data;
    for (let i = 0; i < sim.w * sim.h; i++) {
      const a = sim.a[i];
      const b = sim.b[i];
      const v = clamp((b - a + 1) * 0.5, 0, 1);
      const [r, g, bl] = shade(v);
      const o = i * 4;
      d[o + 0] = r | 0;
      d[o + 1] = g | 0;
      d[o + 2] = bl | 0;
      d[o + 3] = 255;
    }

    // draw scaled to fit
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.putImageData(img, 0, 0);

    // scale up with drawImage for smoother look
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(canvas, 0, 0, sim.w, sim.h, 0, 0, canvas.width, canvas.height);
  }

  function inject(nx, ny, strength) {
    const x0 = Math.floor(nx * sim.w);
    const y0 = Math.floor(ny * sim.h);
    const r = params.brush;
    const r2 = r * r;
    for (let y = y0 - r; y <= y0 + r; y++) {
      const yy = (y + sim.h) % sim.h;
      for (let x = x0 - r; x <= x0 + r; x++) {
        const xx = (x + sim.w) % sim.w;
        const dx = x - x0;
        const dy = y - y0;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const fall = 1 - d2 / r2;
        const i = idx(xx, yy);
        sim.b[i] = clamp(sim.b[i] + strength * fall, 0, 1.2);
        sim.a[i] = clamp(sim.a[i] - 0.25 * strength * fall, 0, 1.2);
      }
    }
  }

  let paused = false;
  function setPaused(v) {
    paused = v;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
  }

  reseedBtn.addEventListener("click", () => seed());
  pauseBtn.addEventListener("click", () => setPaused(!paused));
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      setPaused(!paused);
    }
    if (e.key && (e.key === "r" || e.key === "R")) seed();
  });

  let dragging = false;
  let last = { x: 0, y: 0, t: 0 };
  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
  }

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    const p = pointerPos(e);
    last = { x: p.x, y: p.y, t: performance.now() };
    inject(p.x, p.y, 0.9);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const p = pointerPos(e);
    const now = performance.now();
    const dt = Math.max(1, now - last.t);
    const vx = (p.x - last.x) / dt;
    const vy = (p.y - last.y) / dt;
    const speed = Math.sqrt(vx * vx + vy * vy);
    inject(p.x, p.y, clamp(0.35 + speed * 80, 0.25, 1.1));
    last = { x: p.x, y: p.y, t: now };
  });

  function endPointer() {
    dragging = false;
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", endPointer);

  let lastFrame = performance.now();
  function frame() {
    resize();

    const now = performance.now();
    const dt = now - lastFrame;
    lastFrame = now;

    if (!paused) {
      const iters = clamp(Math.round(dt / 16), 1, 3);
      step(iters);
    }
    render();
    requestAnimationFrame(frame);
  }

  // init
  resize();
  seed();
  requestAnimationFrame(frame);
})();
