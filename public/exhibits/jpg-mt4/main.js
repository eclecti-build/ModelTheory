(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const quality = $("#quality");
  const qualityOut = $("#qualityOut");
  const block = $("#block");
  const blockOut = $("#blockOut");
  const drift = $("#drift");
  const seedBtn = $("#seed");
  const freezeBtn = $("#freeze");
  const hint = $("#hint");
  const stats = $("#stats");

  let W = 0;
  let H = 0;
  let dpr = 1;

  let frozen = false;
  let seed = (Math.random() * 1e9) | 0;
  let t0 = performance.now();
  let lastFrame = t0;
  let pointer = { x: 0.5, y: 0.5, down: false };

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  // Tiny deterministic RNG so "new seed" feels like a different file.
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    W = Math.max(1, Math.floor(rect.width * dpr));
    H = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;
  }

  function setOutputs() {
    qualityOut.value = quality.value;
    blockOut.value = block.value;
  }

  function estimateSize(q, b) {
    const px = (W * H) / (dpr * dpr);
    const blocks = px / (b * b);
    const keep = lerp(0.18, 0.92, Math.pow(q / 100, 1.8));
    const bitsPerBlock = lerp(18, 220, keep);
    const bytes = Math.max(300, Math.round((blocks * bitsPerBlock) / 8));
    return bytes;
  }

  function fmtBytes(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function drawBase(time) {
    const q = Number(quality.value);
    const rng = mulberry32(seed);

    const driftAmt = drift.checked ? 1 : 0;
    const tt = (time - t0) * 0.00025 * driftAmt;

    // Base is drawn at low resolution first.
    const baseScale = lerp(1.0, 0.55, Math.pow((100 - q) / 100, 1.4));
    const bw = Math.max(64, Math.floor((W / dpr) * baseScale));
    const bh = Math.max(64, Math.floor((H / dpr) * baseScale));

    const off = document.createElement("canvas");
    off.width = bw;
    off.height = bh;
    const octx = off.getContext("2d", { alpha: false });
    octx.imageSmoothingEnabled = true;

    // Background gradient.
    const g = octx.createLinearGradient(0, 0, bw, bh);
    g.addColorStop(0, `hsl(${Math.floor(210 + 70 * rng())} 70% 18%)`);
    g.addColorStop(1, `hsl(${Math.floor(260 + 90 * rng())} 65% 10%)`);
    octx.fillStyle = g;
    octx.fillRect(0, 0, bw, bh);

    // Soft "subjects" that look like memory.
    const count = 10 + Math.floor(rng() * 16);
    for (let i = 0; i < count; i++) {
      const cx = rng() * bw;
      const cy = rng() * bh;
      const r = lerp(bw * 0.06, bw * 0.24, rng());
      const hue = Math.floor(190 + 180 * rng());
      const a = lerp(0.10, 0.28, rng());
      const rad = octx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rad.addColorStop(0, `hsla(${hue} 80% 62% / ${a})`);
      rad.addColorStop(1, `hsla(${hue} 80% 20% / 0)`);
      octx.fillStyle = rad;
      octx.beginPath();
      octx.arc(cx, cy, r, 0, Math.PI * 2);
      octx.fill();
    }

    // Subtle structured noise, makes compression artifacts more legible.
    const img = octx.getImageData(0, 0, bw, bh);
    const data = img.data;
    const pxCount = bw * bh;
    const nx = 0.9 + 1.1 * pointer.x;
    const ny = 0.9 + 1.1 * pointer.y;
    for (let i = 0; i < pxCount; i++) {
      const x = i % bw;
      const y = (i / bw) | 0;
      const u = x / bw;
      const v = y / bh;

      const w1 = Math.sin((u * 10.0 + tt * 1.7) * Math.PI * 2) * 0.5 + 0.5;
      const w2 = Math.sin((v * 12.0 - tt * 1.2) * Math.PI * 2) * 0.5 + 0.5;
      const w3 = Math.sin(((u + v) * 8.0 + tt * 0.8) * Math.PI * 2) * 0.5 + 0.5;
      const n = (w1 * 0.34 + w2 * 0.34 + w3 * 0.32) * 2 - 1;

      const k = (i << 2) >>> 0;
      const bump = n * 14.0 * nx * ny;
      data[k + 0] = Math.max(0, Math.min(255, data[k + 0] + bump));
      data[k + 1] = Math.max(0, Math.min(255, data[k + 1] + bump * 0.55));
      data[k + 2] = Math.max(0, Math.min(255, data[k + 2] - bump * 0.35));
    }
    octx.putImageData(img, 0, 0);

    return off;
  }

  function fakeCompress(source) {
    const q = Number(quality.value);
    const b = Number(block.value);

    const sw = source.width;
    const sh = source.height;
    const sctx = source.getContext("2d", { alpha: false });
    const sdata = sctx.getImageData(0, 0, sw, sh).data;

    const out = ctx.createImageData(sw, sh);
    const odata = out.data;

    // Quant step. Lower quality means larger steps.
    const step = lerp(2.0, 42.0, Math.pow((100 - q) / 100, 1.2));

    for (let by = 0; by < sh; by += b) {
      for (let bx = 0; bx < sw; bx += b) {
        const ex = Math.min(sw, bx + b);
        const ey = Math.min(sh, by + b);

        // Block average.
        let r = 0,
          g = 0,
          bl = 0,
          n = 0;
        for (let y = by; y < ey; y++) {
          for (let x = bx; x < ex; x++) {
            const i = (y * sw + x) << 2;
            r += sdata[i + 0];
            g += sdata[i + 1];
            bl += sdata[i + 2];
            n++;
          }
        }
        r /= n;
        g /= n;
        bl /= n;

        // Quantize that average to simulate banding.
        const qr = Math.round(r / step) * step;
        const qg = Math.round(g / step) * step;
        const qb = Math.round(bl / step) * step;

        // Add a mild ringing pattern near edges of blocks.
        const edgeBoost = lerp(0.0, 18.0, Math.pow((100 - q) / 100, 1.6));
        for (let y = by; y < ey; y++) {
          for (let x = bx; x < ex; x++) {
            const fx = (x - bx) / b;
            const fy = (y - by) / b;
            const e =
              (smoothstep(0.0, 0.12, fx) - smoothstep(0.88, 1.0, fx)) *
              (smoothstep(0.0, 0.12, fy) - smoothstep(0.88, 1.0, fy));
            const ring =
              Math.sin((fx + fy) * Math.PI * 6) * (1 - e) * edgeBoost;
            const i = (y * sw + x) << 2;
            odata[i + 0] = Math.max(0, Math.min(255, qr + ring));
            odata[i + 1] = Math.max(0, Math.min(255, qg + ring * 0.65));
            odata[i + 2] = Math.max(0, Math.min(255, qb - ring * 0.25));
            odata[i + 3] = 255;
          }
        }
      }
    }

    return out;
  }

  function render(time) {
    const dt = Math.max(0, Math.min(100, time - lastFrame));
    lastFrame = time;
    if (!frozen) {
      const src = drawBase(time);
      const compressed = fakeCompress(src);

      // Fit source to full canvas.
      const sw = src.width;
      const sh = src.height;
      const tmp = document.createElement("canvas");
      tmp.width = sw;
      tmp.height = sh;
      const tctx = tmp.getContext("2d", { alpha: false });
      tctx.putImageData(compressed, 0, 0);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, W, H);
    }

    const q = Number(quality.value);
    const b = Number(block.value);
    const bytes = estimateSize(q, b);
    stats.textContent = `~${fmtBytes(bytes)}  |  ${(dt ? (1000 / dt) : 0).toFixed(
      0
    )} fps`;

    requestAnimationFrame(render);
  }

  function setSeed() {
    seed = (Math.random() * 1e9) | 0;
  }

  function toggleFreeze() {
    frozen = !frozen;
    freezeBtn.setAttribute("aria-pressed", frozen ? "true" : "false");
    freezeBtn.textContent = frozen ? "unfreeze" : "freeze";
    hint.textContent = frozen
      ? "frozen, sliders still change size estimate"
      : "drag sliders, click canvas";
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    pointer.x = clamp01(x);
    pointer.y = clamp01(y);
  }

  window.addEventListener("resize", () => {
    resize();
  });

  quality.addEventListener("input", setOutputs);
  block.addEventListener("input", setOutputs);

  seedBtn.addEventListener("click", () => {
    setSeed();
  });

  freezeBtn.addEventListener("click", () => {
    toggleFreeze();
  });

  canvas.addEventListener("pointermove", onPointer);
  canvas.addEventListener("pointerdown", (e) => {
    pointer.down = true;
    onPointer(e);
    setSeed();
    hint.textContent = "seed changed";
    setTimeout(() => {
      hint.textContent = frozen
        ? "frozen, sliders still change size estimate"
        : "drag sliders, click canvas";
    }, 700);
  });
  canvas.addEventListener("pointerup", () => {
    pointer.down = false;
  });
  canvas.addEventListener("pointerleave", () => {
    pointer.down = false;
  });

  setOutputs();
  resize();
  requestAnimationFrame(render);
})();

