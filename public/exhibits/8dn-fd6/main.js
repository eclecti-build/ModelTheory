(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const hud = $("#hud");
  const toggleUiBtn = /** @type {HTMLButtonElement} */ ($("#toggleUi"));

  const sizeEl = /** @type {HTMLInputElement} */ ($("#size"));
  const densityEl = /** @type {HTMLInputElement} */ ($("#density"));
  const tempEl = /** @type {HTMLInputElement} */ ($("#temp"));
  const speedEl = /** @type {HTMLInputElement} */ ($("#speed"));
  const showBadEl = /** @type {HTMLInputElement} */ ($("#showBad"));

  const sizeVal = $("#sizeVal");
  const densityVal = $("#densityVal");
  const tempVal = $("#tempVal");
  const speedVal = $("#speedVal");
  const energyVal = $("#energy");
  const pinsVal = $("#pins");

  const newTheoryBtn = /** @type {HTMLButtonElement} */ ($("#newTheory"));
  const randomizeBtn = /** @type {HTMLButtonElement} */ ($("#randomize"));
  const pauseBtn = /** @type {HTMLButtonElement} */ ($("#pause"));
  const saveBtn = /** @type {HTMLButtonElement} */ ($("#save"));

  const SETTINGS_KEY = "8dn-fd6.settings.v1";

  /** @type {{n:number, density:number, temp:number, speed:number, showBad:boolean, uiHidden:boolean}} */
  const settings = {
    n: 52,
    density: 0.55,
    temp: 0.28,
    speed: 3000,
    showBad: false,
    uiHidden: false,
  };

  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") Object.assign(settings, parsed);
    }
  } catch {
    // ignore
  }

  const saveSettings = () => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  };

  const rng = (() => {
    let a = (Math.random() * 0xffffffff) >>> 0;
    let b = (Math.random() * 0xffffffff) >>> 0;
    return () => {
      a |= 0;
      b |= 0;
      a = (a + 0x9e3779b9) | 0;
      let t = a ^ (a >>> 16);
      t = Math.imul(t, 0x21f0aaad);
      t ^= t >>> 15;
      t = Math.imul(t, 0x735a2d97);
      t ^= t >>> 15;
      b = (b + t) | 0;
      return ((b >>> 0) / 4294967296);
    };
  })();

  const wrap = (x, n) => {
    const r = x % n;
    return r < 0 ? r + n : r;
  };

  let n = clamp(Math.floor(settings.n), 20, 90);
  /** @type {Uint8Array} */
  let bits = new Uint8Array(n * n);
  /** @type {Float32Array} */
  let pressure = new Float32Array(n * n);
  /** @type {Uint8Array} */
  let allowed = new Uint8Array(16);
  /** @type {Map<number, 0|1>} */
  let pinned = new Map();

  const mini = document.createElement("canvas");
  const miniCtx = /** @type {CanvasRenderingContext2D} */ (mini.getContext("2d", { willReadFrequently: true }));
  /** @type {ImageData} */
  let img = miniCtx.createImageData(n, n);

  const PIN_WEIGHT = 10;
  let paused = false;
  let lastEnergy = 0;
  let lastBadCount = 0;

  /** @type {{x:number, y:number, s:number}} */
  const view = { x: 0, y: 0, s: 1 };

  const rebuildArrays = (newN) => {
    n = clamp(Math.floor(newN), 20, 90);
    bits = new Uint8Array(n * n);
    pressure = new Float32Array(n * n);
    pinned = new Map();
    mini.width = n;
    mini.height = n;
    img = miniCtx.createImageData(n, n);
  };

  const idx = (x, y) => wrap(x, n) + wrap(y, n) * n;

  const pat2x2 = (x, y, overrideIndex = -1) => {
    const i00 = idx(x, y);
    const i10 = idx(x + 1, y);
    const i01 = idx(x, y + 1);
    const i11 = idx(x + 1, y + 1);

    const b00 = (overrideIndex === i00 ? bits[i00] ^ 1 : bits[i00]) & 1;
    const b10 = (overrideIndex === i10 ? bits[i10] ^ 1 : bits[i10]) & 1;
    const b01 = (overrideIndex === i01 ? bits[i01] ^ 1 : bits[i01]) & 1;
    const b11 = (overrideIndex === i11 ? bits[i11] ^ 1 : bits[i11]) & 1;

    return (b00 << 3) | (b10 << 2) | (b01 << 1) | b11;
  };

  const regenTheory = () => {
    allowed.fill(0);
    const k = clamp(Math.round(settings.density * 16), 2, 14);
    const pool = Array.from({ length: 16 }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const t = pool[i];
      pool[i] = pool[j];
      pool[j] = t;
    }
    for (let i = 0; i < k; i++) allowed[pool[i]] = 1;

    pinned.clear();
    const pinsTarget = clamp(Math.round(n * n * 0.004), 6, 40);
    for (let i = 0; i < pinsTarget; i++) {
      const x = (rng() * n) | 0;
      const y = (rng() * n) | 0;
      const ii = idx(x, y);
      pinned.set(ii, /** @type {0|1} */ (rng() < 0.5 ? 0 : 1));
    }
  };

  const randomizeWorld = () => {
    for (let i = 0; i < bits.length; i++) bits[i] = rng() < 0.5 ? 0 : 1;
    pressure.fill(0);
  };

  const pinPenalty = (i, b) => {
    const want = pinned.get(i);
    if (want === undefined) return 0;
    return b === want ? 0 : PIN_WEIGHT;
  };

  const acceptFlip = (x, y) => {
    const i = idx(x, y);
    const delta = (() => {
      let d = 0;
      for (let oy = -1; oy <= 0; oy++) {
        for (let ox = -1; ox <= 0; ox++) {
          const bx = wrap(x + ox, n);
          const by = wrap(y + oy, n);
          const p0 = pat2x2(bx, by, -1);
          const p1 = pat2x2(bx, by, i);
          d += (allowed[p1] ? 0 : 1) - (allowed[p0] ? 0 : 1);
        }
      }
      const before = bits[i] & 1 ? 1 : 0;
      const after = before ^ 1;
      d += pinPenalty(i, after) - pinPenalty(i, before);
      return d;
    })();

    if (delta <= 0) {
      bits[i] ^= 1;
      pressure[i] = Math.min(1, pressure[i] + 0.16);
      return true;
    }

    const t = settings.temp;
    if (t <= 0) return false;
    const p = Math.exp(-delta / t);
    if (rng() < p) {
      bits[i] ^= 1;
      pressure[i] = Math.min(1, pressure[i] + 0.16);
      return true;
    }
    return false;
  };

  const computeEnergy = () => {
    let e = 0;
    let bad = 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const p = pat2x2(x, y, -1);
        if (!allowed[p]) {
          e++;
          bad++;
        }
      }
    }
    for (const [i, want] of pinned) {
      if ((bits[i] & 1) !== want) e += PIN_WEIGHT;
    }
    lastBadCount = bad;
    lastEnergy = e;
  };

  const resize = () => {
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width * dpr));
    const h = Math.max(1, Math.floor(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const scale = Math.max(1, Math.floor(Math.min(w, h) / n));
    const gridW = scale * n;
    const gridH = scale * n;
    view.s = scale;
    view.x = (w - gridW) * 0.5;
    view.y = (h - gridH) * 0.5;
  };

  const draw = (t) => {
    const d = img.data;
    const tt = t * 0.001;

    for (let i = 0; i < pressure.length; i++) {
      pressure[i] *= 0.992;
    }

    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = x + y * n;
        const b = bits[i] & 1;
        const p = clamp(pressure[i], 0, 1);
        const wob = (Math.sin((x * 0.18 + y * 0.14) + tt * 0.9) * 0.5 + 0.5) * 0.08;
        const glow = clamp(p * 0.85 + wob, 0, 1);

        const base = b ? [255, 140, 88] : [62, 96, 242];
        const lift = 18 + glow * 60;
        const r = clamp(base[0] + lift, 0, 255);
        const g = clamp(base[1] + lift * 0.6, 0, 255);
        const bl = clamp(base[2] + lift * 0.9, 0, 255);

        const off = i * 4;
        d[off + 0] = r;
        d[off + 1] = g;
        d[off + 2] = bl;
        d[off + 3] = 255;

        if (pinned.has(i)) {
          d[off + 0] = clamp(d[off + 0] + 18, 0, 255);
          d[off + 1] = clamp(d[off + 1] + 18, 0, 255);
          d[off + 2] = clamp(d[off + 2] + 18, 0, 255);
        }
      }
    }

    miniCtx.putImageData(img, 0, 0);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mini, 0, 0, n, n, view.x, view.y, n * view.s, n * view.s);

    if (settings.showBad) {
      const maxBoxes = 1000;
      let shown = 0;
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.scale(view.s, view.s);
      ctx.lineWidth = 1 / view.s;
      ctx.strokeStyle = "rgba(255, 77, 109, 0.28)";
      for (let y = 0; y < n && shown < maxBoxes; y++) {
        for (let x = 0; x < n && shown < maxBoxes; x++) {
          const p = pat2x2(x, y, -1);
          if (!allowed[p]) {
            ctx.strokeRect(x + 0.02, y + 0.02, 1.0, 1.0);
            shown++;
          }
        }
      }
      ctx.restore();
    }
  };

  const updateHud = () => {
    sizeVal.textContent = String(n);
    densityVal.textContent = settings.density.toFixed(2);
    tempVal.textContent = settings.temp.toFixed(2);
    speedVal.textContent = String(settings.speed | 0);
    energyVal.textContent = `${lastEnergy} (${lastBadCount} local)`;
    pinsVal.textContent = String(pinned.size);
    showBadEl.checked = !!settings.showBad;
  };

  const setUiHidden = (hide) => {
    settings.uiHidden = !!hide;
    if (settings.uiHidden) {
      hud.classList.add("hidden");
      const body = hud.querySelector(".hudBody");
      if (body) body.style.display = "none";
      toggleUiBtn.textContent = "Show";
      toggleUiBtn.title = "Show panel (H)";
    } else {
      hud.classList.remove("hidden");
      const body = hud.querySelector(".hudBody");
      if (body) body.style.display = "";
      toggleUiBtn.textContent = "Hide";
      toggleUiBtn.title = "Hide panel (H)";
    }
    saveSettings();
  };

  const screenToCell = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect();
    const dpr = canvas.width / Math.max(1, r.width);
    const x = (clientX - r.left) * dpr;
    const y = (clientY - r.top) * dpr;
    const gx = (x - view.x) / view.s;
    const gy = (y - view.y) / view.s;
    const cx = Math.floor(gx);
    const cy = Math.floor(gy);
    if (cx < 0 || cy < 0 || cx >= n || cy >= n) return null;
    return { x: cx, y: cy, i: idx(cx, cy) };
  };

  const togglePin = (cell) => {
    const want = pinned.get(cell.i);
    if (want === undefined) {
      pinned.set(cell.i, /** @type {0|1} */ (bits[cell.i] & 1 ? 1 : 0));
      pressure[cell.i] = Math.min(1, pressure[cell.i] + 0.5);
    } else {
      pinned.delete(cell.i);
      pressure[cell.i] = Math.min(1, pressure[cell.i] + 0.25);
    }
  };

  let painting = false;
  let lastPaintI = -1;

  const paintFlip = (cell) => {
    if (!cell) return;
    if (cell.i === lastPaintI) return;
    lastPaintI = cell.i;
    bits[cell.i] ^= 1;
    pressure[cell.i] = Math.min(1, pressure[cell.i] + 0.6);
  };

  canvas.addEventListener("pointerdown", (e) => {
    const cell = screenToCell(e.clientX, e.clientY);
    if (!cell) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.shiftKey) {
      togglePin(cell);
      computeEnergy();
      updateHud();
      return;
    }
    painting = true;
    lastPaintI = -1;
    paintFlip(cell);
    computeEnergy();
    updateHud();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!painting) return;
    const cell = screenToCell(e.clientX, e.clientY);
    paintFlip(cell);
  });

  const endPaint = () => {
    if (!painting) return;
    painting = false;
    lastPaintI = -1;
    computeEnergy();
    updateHud();
  };

  canvas.addEventListener("pointerup", endPaint);
  canvas.addEventListener("pointercancel", endPaint);
  canvas.addEventListener("pointerleave", endPaint);

  toggleUiBtn.addEventListener("click", () => setUiHidden(!settings.uiHidden));

  sizeEl.value = String(n);
  densityEl.value = String(settings.density);
  tempEl.value = String(settings.temp);
  speedEl.value = String(settings.speed);
  showBadEl.checked = !!settings.showBad;

  sizeEl.addEventListener("input", () => {
    const newN = clamp(Math.floor(Number(sizeEl.value) || 52), 20, 90);
    settings.n = newN;
    rebuildArrays(newN);
    regenTheory();
    randomizeWorld();
    computeEnergy();
    updateHud();
    resize();
    saveSettings();
  });

  densityEl.addEventListener("input", () => {
    settings.density = clamp(Number(densityEl.value) || 0.55, 0.2, 0.8);
    regenTheory();
    computeEnergy();
    updateHud();
    saveSettings();
  });

  tempEl.addEventListener("input", () => {
    settings.temp = clamp(Number(tempEl.value) || 0, 0, 2.5);
    updateHud();
    saveSettings();
  });

  speedEl.addEventListener("input", () => {
    settings.speed = clamp(Math.floor(Number(speedEl.value) || 3000), 100, 10000);
    updateHud();
    saveSettings();
  });

  showBadEl.addEventListener("change", () => {
    settings.showBad = !!showBadEl.checked;
    updateHud();
    saveSettings();
  });

  newTheoryBtn.addEventListener("click", () => {
    regenTheory();
    computeEnergy();
    updateHud();
  });

  randomizeBtn.addEventListener("click", () => {
    randomizeWorld();
    computeEnergy();
    updateHud();
  });

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    pauseBtn.title = paused ? "Resume (Space)" : "Pause (Space)";
  });

  saveBtn.addEventListener("click", () => {
    try {
      const a = document.createElement("a");
      a.download = `constraint-weave-${new Date().toISOString().slice(0, 19).replaceAll(":", "")}.png`;
      a.href = canvas.toDataURL("image/png");
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // ignore
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      pauseBtn.textContent = paused ? "Resume" : "Pause";
      pauseBtn.title = paused ? "Resume (Space)" : "Pause (Space)";
      return;
    }
    if (e.key === "h" || e.key === "H") setUiHidden(!settings.uiHidden);
    if (e.key === "r" || e.key === "R") {
      randomizeWorld();
      computeEnergy();
      updateHud();
    }
    if (e.key === "n" || e.key === "N") {
      regenTheory();
      computeEnergy();
      updateHud();
    }
  });

  const step = () => {
    const iters = settings.speed | 0;
    for (let k = 0; k < iters; k++) {
      const x = (rng() * n) | 0;
      const y = (rng() * n) | 0;
      acceptFlip(x, y);
    }
  };

  let lastEnergyAt = 0;
  const loop = (t) => {
    resize();
    if (!paused && !painting) step();
    draw(t);

    if (t - lastEnergyAt > 180) {
      lastEnergyAt = t;
      computeEnergy();
      updateHud();
    }
    requestAnimationFrame(loop);
  };

  regenTheory();
  randomizeWorld();
  computeEnergy();
  updateHud();
  setUiHidden(settings.uiHidden);
  resize();
  requestAnimationFrame(loop);
})();

