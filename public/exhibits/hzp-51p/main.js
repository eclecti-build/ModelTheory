(() => {
  "use strict";

  const LAYER_COUNT = 9;
  const BG = "#050510";

  const $ = (sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Missing element: ${sel}`);
    return el;
  };

  const canvas = $("#loom");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("2D context unavailable");

  const statusEl = $("#status");
  const layersEl = $("#layers");

  const ruleEl = $("#rule");
  const thresholdEl = $("#threshold");
  const speedEl = $("#speed");
  const seedEl = $("#seed");
  const regenEl = $("#regen");
  const pauseEl = $("#pause");
  const clearEl = $("#clear");

  const hudLayersEl = $("#hudLayers");
  const hudThresholdEl = $("#hudThreshold");
  const hudRuleEl = $("#hudRule");

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  /** @type {{ row: Uint8Array, next: Uint8Array, enabled: boolean, hue: number, mini: HTMLCanvasElement, mctx: CanvasRenderingContext2D }[]} */
  let layers = [];

  let cols = 0;
  let cell = 2;
  let ruleNum = clampInt(parseInt(ruleEl.value, 10), 0, 255);
  let ruleMap = ruleToMap(ruleNum);
  let threshold = clamp(parseFloat(thresholdEl.value), 0, 1);
  let rowsPerSecond = clamp(parseInt(speedEl.value, 10), 1, 240);
  let paused = prefersReduced;

  let lastT = performance.now();
  let acc = 0;
  let rowsDrawn = 0;
  let statsT = performance.now();
  let lastFpsRows = 0;

  initLayersUI();
  resizeAll(true);
  reseedAll();
  clearCanvas();
  renderHud();
  updatePauseUI();
  setStatus(prefersReduced ? "Reduced motion: paused" : "Running");

  thresholdEl.addEventListener("input", () => {
    threshold = clamp(parseFloat(thresholdEl.value), 0, 1);
    renderHud();
  });

  speedEl.addEventListener("input", () => {
    rowsPerSecond = clamp(parseInt(speedEl.value, 10), 1, 240);
    setStatus(paused ? "Paused" : "Running");
  });

  ruleEl.addEventListener("change", () => {
    ruleNum = clampInt(parseInt(ruleEl.value, 10), 0, 255);
    ruleMap = ruleToMap(ruleNum);
    renderHud();
  });

  seedEl.addEventListener("change", () => {
    reseedAll();
    clearCanvas();
  });

  regenEl.addEventListener("click", () => {
    reseedAll();
    clearCanvas();
    setStatus("Regenerated");
  });

  clearEl.addEventListener("click", () => {
    clearCanvas();
    clearMinis();
    setStatus("Cleared");
  });

  pauseEl.addEventListener("click", () => {
    paused = !paused;
    updatePauseUI();
    setStatus(paused ? "Paused" : "Running");
  });

  window.addEventListener("resize", () => resizeAll(false), { passive: true });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      updatePauseUI();
      setStatus(paused ? "Paused" : "Running");
      return;
    }
    if (e.key.toLowerCase() === "r") {
      reseedAll();
      clearCanvas();
      setStatus("Regenerated");
      return;
    }
    if (e.key.toLowerCase() === "c") {
      clearCanvas();
      clearMinis();
      setStatus("Cleared");
      return;
    }
    const n = parseInt(e.key, 10);
    if (Number.isFinite(n) && n >= 1 && n <= LAYER_COUNT) {
      const idx = n - 1;
      layers[idx].enabled = !layers[idx].enabled;
      const input = layersEl.querySelector(`input[data-layer="${idx}"]`);
      if (input) input.checked = layers[idx].enabled;
      renderHud();
      setStatus(`Layer ${n} ${layers[idx].enabled ? "on" : "off"}`);
    }
  });

  requestAnimationFrame(tick);

  function tick(now) {
    const dt = Math.min(80, now - lastT);
    lastT = now;

    if (!paused) {
      acc += dt;
      const interval = 1000 / rowsPerSecond;
      while (acc >= interval) {
        stepOnce();
        acc -= interval;
      }
    }

    if (now - statsT > 500) {
      const dRows = rowsDrawn - lastFpsRows;
      lastFpsRows = rowsDrawn;
      statsT = now;
      const selected = selectedCount();
      const rowsPerSec = dRows * 2;
      statusEl.textContent = `${paused ? "Paused" : "Running"} · ${rowsPerSec} rows/sec · ${selected}/${LAYER_COUNT} layers`;
    }

    requestAnimationFrame(tick);
  }

  function stepOnce() {
    const enabled = enabledIndices();
    const k = enabled.length;
    if (k === 0) return;

    const required = Math.max(1, Math.ceil(threshold * k));
    const y = canvas.height - cell;

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.986;
    ctx.drawImage(canvas, 0, -cell);
    ctx.restore();

    ctx.fillStyle = BG;
    ctx.fillRect(0, y, canvas.width, cell);

    const fillByCount = makeCountPalette(k);

    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      stepLayer(L);
      drawMini(L);
    }

    // Composite and draw as run-length segments for speed.
    let x = 0;
    while (x < cols) {
      const count = liveCountAt(x, enabled);
      const on = count >= required;
      if (!on) {
        x++;
        continue;
      }
      const x0 = x;
      let lastCount = count;
      x++;
      while (x < cols) {
        const c = liveCountAt(x, enabled);
        if (c < required || c !== lastCount) break;
        x++;
      }
      ctx.fillStyle = fillByCount[lastCount];
      ctx.fillRect(x0 * cell, y, (x - x0) * cell, cell);
    }

    // Glow pass.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = "rgba(120, 230, 255, 0.55)";
    ctx.fillRect(0, y, canvas.width, cell);
    ctx.restore();

    rowsDrawn++;
  }

  function stepLayer(L) {
    const r = L.row;
    const n = L.next;
    if (cols === 0) return;
    for (let i = 0; i < cols; i++) {
      const left = r[(i - 1 + cols) % cols];
      const mid = r[i];
      const right = r[(i + 1) % cols];
      const idx = (left << 2) | (mid << 1) | right;
      n[i] = ruleMap[idx];
    }
    L.row = n;
    L.next = r;
  }

  function drawMini(L) {
    const m = L.mini;
    const mctx = L.mctx;
    const h = m.height;
    const w = m.width;
    const stepY = Math.max(1, Math.round(h / 24));

    mctx.save();
    mctx.globalCompositeOperation = "source-over";
    mctx.globalAlpha = 0.985;
    mctx.drawImage(m, 0, -stepY);
    mctx.restore();

    mctx.fillStyle = BG;
    mctx.fillRect(0, h - stepY, w, stepY);

    const color = layerColor(L.hue, L.enabled ? 0.88 : 0.22);
    mctx.fillStyle = color;

    const miniCols = L.row.length;
    const px = w / miniCols;
    const y = h - stepY;
    let x = 0;
    while (x < miniCols) {
      if (!L.row[x]) {
        x++;
        continue;
      }
      const x0 = x;
      x++;
      while (x < miniCols && L.row[x]) x++;
      mctx.fillRect(x0 * px, y, (x - x0) * px, stepY);
    }

    if (!L.enabled) {
      mctx.fillStyle = "rgba(0,0,0,0.25)";
      mctx.fillRect(0, 0, w, h);
    }
  }

  function liveCountAt(i, enabled) {
    let c = 0;
    for (let j = 0; j < enabled.length; j++) c += layers[enabled[j]].row[i];
    return c;
  }

  function makeCountPalette(k) {
    const arr = new Array(k + 1);
    arr[0] = "rgba(0,0,0,0)";
    for (let c = 1; c <= k; c++) {
      const t = c / k;
      const hue = 195 + 105 * t;
      const sat = 90;
      const light = 52 + 12 * t;
      const alpha = 0.75 + 0.25 * t;
      arr[c] = `hsla(${hue.toFixed(1)}, ${sat}%, ${light.toFixed(1)}%, ${alpha.toFixed(3)})`;
    }
    return arr;
  }

  function initLayersUI() {
    layersEl.innerHTML = "";
    layers = [];

    for (let i = 0; i < LAYER_COUNT; i++) {
      const hue = 200 + (i * 140) / Math.max(1, LAYER_COUNT - 1);

      const card = document.createElement("div");
      card.className = "layer";

      const top = document.createElement("div");
      top.className = "layer-top";

      const name = document.createElement("div");
      name.className = "layer-name";
      name.textContent = `L${i + 1}`;

      const label = document.createElement("label");
      label.className = "toggle";

      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = true;
      box.dataset.layer = String(i);
      box.addEventListener("change", () => {
        const idx = clampInt(parseInt(box.dataset.layer ?? "0", 10), 0, LAYER_COUNT - 1);
        layers[idx].enabled = box.checked;
        renderHud();
        setStatus(`Layer ${idx + 1} ${box.checked ? "on" : "off"}`);
      });

      const caption = document.createElement("span");
      caption.textContent = "use";

      label.appendChild(box);
      label.appendChild(caption);

      top.appendChild(name);
      top.appendChild(label);

      const mini = document.createElement("canvas");
      mini.width = 240;
      mini.height = 72;
      const mctx = mini.getContext("2d", { alpha: false });
      if (!mctx) throw new Error("Mini canvas context unavailable");
      mctx.imageSmoothingEnabled = false;
      mctx.fillStyle = BG;
      mctx.fillRect(0, 0, mini.width, mini.height);

      card.appendChild(top);
      card.appendChild(mini);
      layersEl.appendChild(card);

      layers.push({
        row: new Uint8Array(1),
        next: new Uint8Array(1),
        enabled: true,
        hue,
        mini,
        mctx,
      });
    }
  }

  function resizeAll(first) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cell = Math.max(1, Math.round(2 * dpr));

    const cssW = Math.max(320, canvas.clientWidth || 640);
    const cssH = Math.max(320, canvas.clientHeight || 520);
    const w = Math.floor(cssW * dpr);
    const h = Math.floor(cssH * dpr);

    const newCols = Math.max(96, Math.floor(w / cell));
    const needsReset = first || newCols !== cols;

    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);

    if (needsReset) {
      cols = newCols;
      for (const L of layers) {
        L.row = new Uint8Array(cols);
        L.next = new Uint8Array(cols);
      }
      reseedAll();
      clearCanvas();
      clearMinis();
    }
  }

  function reseedAll() {
    const mode = seedEl.value;
    for (let i = 0; i < layers.length; i++) {
      seedLayer(layers[i], mode, i);
    }
  }

  function seedLayer(L, mode, idx) {
    const r = L.row;
    r.fill(0);

    if (mode === "center") {
      const center = (Math.floor(cols / 2) + idx * 7) % cols;
      r[center] = 1;
      r[(center + 1) % cols] = idx % 2;
      return;
    }

    if (mode === "stripes") {
      const step = 6 + (idx % 7);
      const phase = (idx * 11) % step;
      for (let i = 0; i < cols; i++) r[i] = ((i + phase) % step === 0 ? 1 : 0);
      return;
    }

    if (mode === "sparse") {
      const p = 0.035 + ((idx * 13) % 17) / 900;
      for (let i = 0; i < cols; i++) r[i] = Math.random() < p ? 1 : 0;
      return;
    }

    // random
    const p = 0.18 + ((idx * 19) % 29) / 140;
    for (let i = 0; i < cols; i++) r[i] = Math.random() < p ? 1 : 0;
  }

  function clearCanvas() {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    rowsDrawn = 0;
    lastFpsRows = 0;
  }

  function clearMinis() {
    for (const L of layers) {
      L.mctx.fillStyle = BG;
      L.mctx.fillRect(0, 0, L.mini.width, L.mini.height);
    }
  }

  function enabledIndices() {
    const arr = [];
    for (let i = 0; i < layers.length; i++) if (layers[i].enabled) arr.push(i);
    return arr;
  }

  function selectedCount() {
    let c = 0;
    for (let i = 0; i < layers.length; i++) c += layers[i].enabled ? 1 : 0;
    return c;
  }

  function renderHud() {
    hudLayersEl.textContent = String(selectedCount());
    hudThresholdEl.textContent = threshold.toFixed(2);
    hudRuleEl.textContent = String(ruleNum);
  }

  function updatePauseUI() {
    pauseEl.textContent = paused ? "Resume" : "Pause";
    pauseEl.setAttribute("aria-pressed", paused ? "true" : "false");
  }

  function setStatus(msg) {
    const selected = selectedCount();
    statusEl.textContent = `${msg} · ${rowsPerSecond} rps · ${selected}/${LAYER_COUNT} layers`;
  }

  function layerColor(h, a) {
    return `hsla(${h.toFixed(1)}, 92%, 62%, ${a.toFixed(3)})`;
  }

  function ruleToMap(n) {
    const m = new Uint8Array(8);
    for (let i = 0; i < 8; i++) m[i] = (n >> i) & 1;
    return m;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function clampInt(v, lo, hi) {
    if (!Number.isFinite(v)) return lo;
    return Math.max(lo, Math.min(hi, v | 0));
  }
})();
