(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const canvas = $("#c");
  const statusEl = $("#status");
  const seedEl = $("#seed");
  const complexityEl = $("#complexity");
  const noiseEl = $("#noise");
  const moodEl = $("#mood");
  const speedEl = $("#speed");
  const randomizeBtn = $("#randomize");
  const resetBtn = $("#reset");
  const pauseBtn = $("#pause");
  const soundBtn = $("#sound");
  const saveLink = $("#save");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mix32(x) {
    x |= 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return (x ^ (x >>> 16)) | 0;
  }

  function parseSeed(s) {
    const t = String(s ?? "").trim();
    if (!t) return null;
    const n = Number(t);
    if (Number.isFinite(n)) return (n | 0) || 0;
    let h = 2166136261 | 0;
    for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
    return h | 0;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp(s, 0, 1);
    l = clamp(l, 0, 1);
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0,
      g = 0,
      b = 0;
    if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0];
    else if (hp < 2) [r, g, b] = [x, c, 0];
    else if (hp < 3) [r, g, b] = [0, c, x];
    else if (hp < 4) [r, g, b] = [0, x, c];
    else if (hp < 5) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const m = l - c / 2;
    return [r + m, g + m, b + m];
  }

  function buildPalette(states, mood, seed) {
    const base = ((mood * 330 + 10) | 0) % 360;
    const spread = 220 - mood * 110;
    const jitter = (mix32(seed ^ 0x4c3a19) >>> 0) / 4294967296;
    const data = new Uint8ClampedArray(states * 4);
    for (let i = 0; i < states; i++) {
      const t = states <= 1 ? 0 : i / (states - 1);
      const h = base + spread * t + 22 * Math.sin((t + jitter) * Math.PI * 2);
      const s = 0.66 + 0.2 * Math.sin((t + 0.1) * Math.PI * 2);
      const l = 0.5 + 0.12 * Math.cos((t + 0.3) * Math.PI * 2);
      const [r, g, b] = hslToRgb(h, s, l);
      const o = i * 4;
      data[o + 0] = Math.round(255 * clamp(r, 0, 1));
      data[o + 1] = Math.round(255 * clamp(g, 0, 1));
      data[o + 2] = Math.round(255 * clamp(b, 0, 1));
      data[o + 3] = 255;
    }
    return data;
  }

  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) {
    statusEl.textContent = "Canvas failed to start.";
    return;
  }

  let dpr = 1;
  let w = 0;
  let h = 0;

  let cells = 360;
  let gridH = 420;
  const gridCanvas = document.createElement("canvas");
  const gridCtx = gridCanvas.getContext("2d", { alpha: true });
  let rowImageData = null;

  let worker = null;
  let paused = false;
  let running = false;
  let gen = 0;

  let currentSeed = (Date.now() | 0) ^ ((Math.random() * 1e9) | 0);
  let currentStates = 12;
  let palette = buildPalette(currentStates, Number(moodEl.value), currentSeed);

  let lastEntropy = 0;
  let taps = 0;

  let rafId = 0;
  let lastFrameT = performance.now();
  let fpsSmoothed = 60;

  let audio = null;
  let osc = null;
  let gain = null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    w = Math.max(1, Math.floor(rect.width * dpr));
    h = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;

    const idealCells = Math.floor(w / 2);
    cells = clamp(idealCells, 220, 620);
    gridH = clamp(Math.floor(h / 2.2), 260, 760);
    gridCanvas.width = cells;
    gridCanvas.height = gridH;
    gridCtx.clearRect(0, 0, cells, gridH);
    rowImageData = gridCtx.createImageData(cells, 1);
    ctx.imageSmoothingEnabled = false;

    restartWorker(false);
  }

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker("./worker.js");
    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.type !== "rows") return;
      if ((msg.gen | 0) !== (gen | 0)) return;
      running = false;
      if (msg.states && msg.states !== currentStates) {
        currentStates = msg.states | 0;
        palette = buildPalette(currentStates, Number(moodEl.value), currentSeed);
      }
      if (typeof msg.entropy === "number") lastEntropy = msg.entropy;
      if (msg.buffer) {
        const data = new Uint16Array(msg.buffer);
        const batch = msg.batch | 0;
        for (let r = 0; r < batch; r++) {
          const row = data.subarray(r * cells, (r + 1) * cells);
          ingestRow(row);
        }
      }
    };
    worker.onerror = () => {
      statusEl.textContent = "Worker error. Try Reset.";
    };
    return worker;
  }

  function restartWorker(keepGrid) {
    const seed = currentSeed | 0;
    const complexity = Number(complexityEl.value) | 0;
    const noise = Number(noiseEl.value);
    const mood = Number(moodEl.value);
    gen = (gen + 1) | 0;

    if (!keepGrid) gridCtx.clearRect(0, 0, cells, gridH);

    const wkr = ensureWorker();
    wkr.postMessage({
      type: "init",
      gen,
      cells,
      seed,
      complexity,
      noise,
      mood,
    });

    currentStates = 6 + complexity * 2;
    palette = buildPalette(currentStates, mood, seed);
    lastEntropy = 0;
    running = false;
  }

  function scrollGridUpOne() {
    gridCtx.globalCompositeOperation = "copy";
    gridCtx.drawImage(gridCanvas, 0, 1, cells, gridH - 1, 0, 0, cells, gridH - 1);
    gridCtx.globalCompositeOperation = "source-over";
  }

  function ingestRow(row) {
    scrollGridUpOne();
    const pix = rowImageData.data;
    for (let i = 0; i < cells; i++) {
      const v = row[i] % currentStates;
      const o = v * 4;
      const p = i * 4;
      pix[p + 0] = palette[o + 0];
      pix[p + 1] = palette[o + 1];
      pix[p + 2] = palette[o + 2];
      pix[p + 3] = 255;
    }
    gridCtx.putImageData(rowImageData, 0, gridH - 1);
  }

  function requestMore() {
    if (paused || running) return;
    const speed = Number(speedEl.value);
    const base = 12;
    const batch = clamp(Math.round(base * speed), 3, 56);
    running = true;
    ensureWorker().postMessage({ type: "next", gen, batch });
  }

  function tick(t) {
    const dt = Math.max(0.001, (t - lastFrameT) / 1000);
    lastFrameT = t;
    const fpsNow = 1 / dt;
    fpsSmoothed = fpsSmoothed * 0.92 + fpsNow * 0.08;

    requestMore();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    ctx.globalAlpha = 0.96;
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(gridCanvas, 0, 0, cells, gridH, 0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;

    drawVignette();
    updateAudio();
    updateStatus();

    rafId = requestAnimationFrame(tick);
  }

  let vignette = null;
  function drawVignette() {
    if (!vignette || vignette.w !== w || vignette.h !== h) {
      const g = document.createElement("canvas");
      g.width = w;
      g.height = h;
      const gx = g.getContext("2d");
      const r = Math.max(w, h) * 0.66;
      const grad = gx.createRadialGradient(w * 0.45, h * 0.35, r * 0.06, w * 0.5, h * 0.5, r);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,0.58)");
      gx.fillStyle = grad;
      gx.fillRect(0, 0, w, h);
      vignette = { c: g, w, h };
    }
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.9;
    ctx.drawImage(vignette.c, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function updateStatus() {
    const comp = Number(complexityEl.value) | 0;
    const nz = Number(noiseEl.value);
    const sp = Number(speedEl.value);
    const ent = lastEntropy;
    const s = [
      `seed ${currentSeed}`,
      `states ${currentStates}`,
      `complexity ${comp}`,
      `noise ${nz.toFixed(3)}`,
      `speed ${sp.toFixed(2)}`,
      `entropy ${ent.toFixed(3)}`,
      `fps ${fpsSmoothed.toFixed(0)}`,
      paused ? "paused" : "running",
      `taps ${taps}`,
    ].join("  ");
    statusEl.textContent = s;
  }

  function setupAudio() {
    if (audio) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio = new Ctx();
    osc = audio.createOscillator();
    gain = audio.createGain();
    osc.type = "sine";
    gain.gain.value = 0.0;
    osc.connect(gain).connect(audio.destination);
    osc.start();
  }

  function updateAudio() {
    if (!audio || !osc || !gain) return;
    const on = soundBtn.getAttribute("aria-pressed") === "true";
    const mood = Number(moodEl.value);
    const base = 80 + 200 * mood;
    const f = base + 520 * clamp(lastEntropy, 0, 1);
    osc.frequency.setTargetAtTime(f, audio.currentTime, 0.03);
    const targetGain = on ? 0.06 + 0.08 * (Number(speedEl.value) / 2.5) : 0.0;
    gain.gain.setTargetAtTime(targetGain, audio.currentTime, 0.05);
  }

  function pokeAt(clientX, strength) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 0.999999);
    const at = clamp(Math.floor(x * cells), 0, cells - 1);
    ensureWorker().postMessage({ type: "poke", at, strength });
    taps++;
  }

  function setPaused(v) {
    paused = !!v;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
  }

  function randomSeed() {
    const r = (mix32((Math.random() * 0x7fffffff) | 0) ^ mix32(Date.now() | 0)) | 0;
    return r;
  }

  function syncSeedField() {
    seedEl.value = String(currentSeed);
  }

  function applySeedFromField() {
    const parsed = parseSeed(seedEl.value);
    if (parsed === null) return;
    currentSeed = parsed | 0;
    restartWorker(false);
  }

  function bind() {
    let dragging = false;
    let lastX = 0;
    let lastT = 0;

    const onDown = (e) => {
      dragging = true;
      lastX = e.clientX;
      lastT = performance.now();
      pokeAt(e.clientX, 1);
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e) => {
      if (!dragging) return;
      const t = performance.now();
      const dx = Math.abs(e.clientX - lastX);
      const dt = Math.max(1, t - lastT);
      const vel = dx / dt;
      lastX = e.clientX;
      lastT = t;
      const strength = clamp(1 + Math.floor(vel * 6), 1, 6);
      pokeAt(e.clientX, strength);
    };
    const onUp = () => {
      dragging = false;
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    randomizeBtn.addEventListener("click", () => {
      currentSeed = randomSeed();
      syncSeedField();
      restartWorker(false);
    });

    resetBtn.addEventListener("click", () => {
      restartWorker(false);
    });

    pauseBtn.addEventListener("click", () => {
      setPaused(!paused);
    });

    seedEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") applySeedFromField();
    });
    seedEl.addEventListener("blur", () => applySeedFromField());

    complexityEl.addEventListener("input", () => restartWorker(true));
    noiseEl.addEventListener("input", () => restartWorker(true));
    moodEl.addEventListener("input", () => {
      palette = buildPalette(currentStates, Number(moodEl.value), currentSeed);
    });

    speedEl.addEventListener("input", () => {});

    soundBtn.addEventListener("click", async () => {
      setupAudio();
      if (audio && audio.state === "suspended") {
        try {
          await audio.resume();
        } catch {}
      }
      const pressed = soundBtn.getAttribute("aria-pressed") === "true";
      const next = !pressed;
      soundBtn.setAttribute("aria-pressed", String(next));
      soundBtn.textContent = next ? "Sound on" : "Sound off";
    });

    saveLink.addEventListener("click", (e) => {
      try {
        const url = canvas.toDataURL("image/png");
        saveLink.href = url;
      } catch {
        e.preventDefault();
        statusEl.textContent = "Save failed.";
      }
    });

    window.addEventListener("resize", () => resize());
  }

  function start() {
    bind();
    currentSeed = parseSeed(String(currentSeed)) ?? currentSeed;
    syncSeedField();
    resize();
    setPaused(false);
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tick);
  }

  start();
})();
