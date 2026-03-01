(() => {
  const SIM_W = 256;
  const SIM_H = 256;

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));
  canvas.style.touchAction = "none";

  const simCanvas = document.createElement("canvas");
  simCanvas.width = SIM_W;
  simCanvas.height = SIM_H;
  const simCtx = /** @type {CanvasRenderingContext2D} */ (simCanvas.getContext("2d", { alpha: false }));

  const ui = {
    seed: /** @type {HTMLInputElement} */ ($("seed")),
    btnReseed: $("btnReseed"),
    btnPause: $("btnPause"),
    btnReset: $("btnReset"),
    btnSound: $("btnSound"),
    exists: /** @type {HTMLInputElement} */ ($("exists")),
    forall: /** @type {HTMLInputElement} */ ($("forall")),
    diff: /** @type {HTMLInputElement} */ ($("diff")),
    heat: /** @type {HTMLInputElement} */ ($("heat")),
    speed: /** @type {HTMLInputElement} */ ($("speed")),
    brush: /** @type {HTMLInputElement} */ ($("brush")),
    existsOut: $("existsOut"),
    forallOut: $("forallOut"),
    diffOut: $("diffOut"),
    heatOut: $("heatOut"),
    speedOut: $("speedOut"),
    brushOut: $("brushOut"),
    mean: $("mean"),
    motion: $("motion"),
  };

  /** @type {Worker | null} */
  let worker = null;
  let running = true;
  let lastFrameReady = false;
  /** @type {ImageData | null} */
  let lastImage = null;
  /** @type {{mean: number, motion: number}} */
  let lastStats = { mean: 0, motion: 0 };

  /** @type {AudioContext | null} */
  let audioCtx = null;
  /** @type {GainNode | null} */
  let audioGain = null;
  /** @type {BiquadFilterNode | null} */
  let audioFilter = null;
  /** @type {OscillatorNode[] | null} */
  let oscillators = null;
  let soundOn = false;

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function randToken() {
    const a = new Uint32Array(3);
    crypto.getRandomValues(a);
    return `${a[0].toString(16)}${a[1].toString(16)}${a[2].toString(16)}`.slice(0, 12);
  }

  function loadSeed() {
    const saved = localStorage.getItem("7ep-jpj-seed");
    return saved && saved.trim() ? saved : randToken();
  }

  function saveSeed(s) {
    localStorage.setItem("7ep-jpj-seed", s);
  }

  function paramsFromUI() {
    return {
      exists: parseInt(ui.exists.value, 10) / 100,
      forall: parseInt(ui.forall.value, 10) / 100,
      diff: parseInt(ui.diff.value, 10) / 100,
      heat: parseInt(ui.heat.value, 10) / 100,
      speed: parseInt(ui.speed.value, 10) / 100,
    };
  }

  function refreshOutputs() {
    ui.existsOut.textContent = ui.exists.value;
    ui.forallOut.textContent = ui.forall.value;
    ui.diffOut.textContent = ui.diff.value;
    ui.heatOut.textContent = ui.heat.value;
    ui.speedOut.textContent = ui.speed.value;
    ui.brushOut.textContent = ui.brush.value;
  }

  function post(msg) {
    if (!worker) return;
    worker.postMessage(msg);
  }

  function bootWorker(seed) {
    if (worker) worker.terminate();
    worker = new Worker("./worker.js");
    lastFrameReady = false;
    lastImage = null;

    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg.type !== "string") return;

      if (msg.type === "frame") {
        const rgba = new Uint8ClampedArray(msg.rgba);
        lastImage = new ImageData(rgba, msg.w, msg.h);
        lastStats = { mean: msg.mean || 0, motion: msg.motion || 0 };
        lastFrameReady = true;
        ui.mean.textContent = (lastStats.mean || 0).toFixed(3);
        ui.motion.textContent = (lastStats.motion || 0).toFixed(3);
        if (soundOn) driveSound(lastStats);
      }
    };

    post({
      type: "init",
      w: SIM_W,
      h: SIM_H,
      seed,
      params: paramsFromUI(),
      run: running,
    });
  }

  function resize() {
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width * dpr));
    const h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function render() {
    resize();

    if (lastFrameReady && lastImage) {
      simCtx.putImageData(lastImage, 0, 0);
      lastFrameReady = false;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(simCanvas, 0, 0, canvas.width, canvas.height);

    drawOverlay();
    requestAnimationFrame(render);
  }

  function drawOverlay() {
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

    const glyphs = ["∀", "∃", "¬", "∧", "∨", "→", "↔", "⊤", "⊥"];
    const energy = clamp01((lastStats.motion || 0) * 2.5);
    const count = Math.floor(6 + energy * 18);

    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    for (let i = 0; i < count; i++) {
      const x = (w * (hash01(i * 17 + 3) * 0.92 + 0.04)) | 0;
      const y = (h * (hash01(i * 31 + 9) * 0.92 + 0.04)) | 0;
      const g = glyphs[(i + Math.floor((lastStats.mean || 0) * 1000)) % glyphs.length];
      ctx.globalAlpha = 0.08 + 0.18 * energy;
      ctx.fillText(g, x, y);
    }
    ctx.restore();
  }

  function hash01(n) {
    let x = (n | 0) + 0x9e3779b9;
    x ^= x >>> 15;
    x = Math.imul(x, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return (x >>> 0) / 4294967295;
  }

  function sendParams() {
    post({ type: "params", params: paramsFromUI() });
  }

  function togglePause() {
    running = !running;
    ui.btnPause.setAttribute("aria-pressed", running ? "false" : "true");
    ui.btnPause.textContent = running ? "Pause" : "Play";
    post({ type: "run", run: running });
    if (!running && soundOn) driveSound({ mean: lastStats.mean, motion: 0 });
  }

  function reset() {
    const seed = ui.seed.value.trim() || randToken();
    ui.seed.value = seed;
    saveSeed(seed);
    bootWorker(seed);
    sendParams();
  }

  function reseed() {
    ui.seed.value = randToken();
    reset();
  }

  function audioAvailable() {
    return typeof window.AudioContext === "function" || typeof window.webkitAudioContext === "function";
  }

  function ensureAudio() {
    if (!audioAvailable()) return false;
    if (audioCtx) return true;

    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
    audioGain = audioCtx.createGain();
    audioGain.gain.value = 0.0;
    audioFilter = audioCtx.createBiquadFilter();
    audioFilter.type = "lowpass";
    audioFilter.frequency.value = 160;
    audioFilter.Q.value = 0.8;

    const o1 = audioCtx.createOscillator();
    const o2 = audioCtx.createOscillator();
    const o3 = audioCtx.createOscillator();
    o1.type = "sine";
    o2.type = "triangle";
    o3.type = "sine";
    o1.frequency.value = 55;
    o2.frequency.value = 110;
    o3.frequency.value = 220;
    o2.detune.value = -7;
    o3.detune.value = 9;

    o1.connect(audioFilter);
    o2.connect(audioFilter);
    o3.connect(audioFilter);
    audioFilter.connect(audioGain);
    audioGain.connect(audioCtx.destination);

    o1.start();
    o2.start();
    o3.start();
    oscillators = [o1, o2, o3];
    return true;
  }

  function toggleSound() {
    if (!audioAvailable()) {
      ui.btnSound.textContent = "Sound: unavailable";
      ui.btnSound.setAttribute("aria-pressed", "false");
      ui.btnSound.setAttribute("disabled", "true");
      return;
    }

    soundOn = !soundOn;
    ui.btnSound.setAttribute("aria-pressed", soundOn ? "true" : "false");
    ui.btnSound.textContent = soundOn ? "Sound: on" : "Sound: off";

    if (soundOn) {
      if (!ensureAudio()) return;
      audioCtx.resume?.();
      if (audioGain) audioGain.gain.setTargetAtTime(0.02, audioCtx.currentTime, 0.08);
      driveSound(lastStats);
    } else {
      if (audioCtx && audioGain) audioGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.08);
    }
  }

  function driveSound(stats) {
    if (!audioCtx || !audioGain || !audioFilter || !oscillators) return;
    const mean = clamp01(stats.mean || 0);
    const motion = clamp01(stats.motion || 0);

    const base = 44 + mean * 74;
    const drift = 1 + motion * 0.18;
    oscillators[0].frequency.setTargetAtTime(base * drift, audioCtx.currentTime, 0.06);
    oscillators[1].frequency.setTargetAtTime(base * 2.0 * (1 + motion * 0.10), audioCtx.currentTime, 0.06);
    oscillators[2].frequency.setTargetAtTime(base * 4.0 * (1 - motion * 0.06), audioCtx.currentTime, 0.06);

    const f = 120 + mean * 700 + motion * 900;
    audioFilter.frequency.setTargetAtTime(f, audioCtx.currentTime, 0.06);
    audioFilter.Q.setTargetAtTime(0.7 + motion * 4.5, audioCtx.currentTime, 0.06);

    const g = 0.004 + 0.05 * Math.pow(motion, 0.75);
    audioGain.gain.setTargetAtTime(soundOn && running ? g : 0.0, audioCtx.currentTime, 0.08);
  }

  function pointerToSim(ev) {
    const rect = canvas.getBoundingClientRect();
    const px = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const py = (ev.clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: Math.max(0, Math.min(SIM_W - 1, Math.floor(px * SIM_W))),
      y: Math.max(0, Math.min(SIM_H - 1, Math.floor(py * SIM_H))),
    };
  }

  function poke(ev) {
    const { x, y } = pointerToSim(ev);
    const r = parseInt(ui.brush.value, 10) | 0;
    const erase = ev.shiftKey || (ev.buttons === 2);
    post({ type: "poke", x, y, r, v: erase ? -1 : 1 });
  }

  function bindUI() {
    const onSlider = () => {
      refreshOutputs();
      sendParams();
    };

    ui.exists.addEventListener("input", onSlider);
    ui.forall.addEventListener("input", onSlider);
    ui.diff.addEventListener("input", onSlider);
    ui.heat.addEventListener("input", onSlider);
    ui.speed.addEventListener("input", onSlider);
    ui.brush.addEventListener("input", refreshOutputs);

    ui.seed.addEventListener("change", reset);
    ui.btnReseed.addEventListener("click", reseed);
    ui.btnPause.addEventListener("click", togglePause);
    ui.btnReset.addEventListener("click", reset);
    ui.btnSound.addEventListener("click", toggleSound);

    let drawing = false;
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (ev) => {
      drawing = true;
      canvas.setPointerCapture(ev.pointerId);
      poke(ev);
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (!drawing) return;
      poke(ev);
    });
    canvas.addEventListener("pointerup", (ev) => {
      drawing = false;
      try { canvas.releasePointerCapture(ev.pointerId); } catch {}
    });
    canvas.addEventListener("pointercancel", () => { drawing = false; });

    window.addEventListener("keydown", (ev) => {
      if (ev.key === " " && (ev.target === document.body || ev.target === canvas)) {
        ev.preventDefault();
        togglePause();
      }
      if ((ev.key === "r" || ev.key === "R") && (ev.ctrlKey || ev.metaKey)) return;
      if (ev.key === "r" || ev.key === "R") reset();
      if (ev.key === "s" || ev.key === "S") toggleSound();
    });
  }

  function start() {
    refreshOutputs();
    ui.seed.value = loadSeed();
    saveSeed(ui.seed.value);
    bindUI();

    if (!audioAvailable()) {
      ui.btnSound.textContent = "Sound: unavailable";
      ui.btnSound.setAttribute("disabled", "true");
    }

    bootWorker(ui.seed.value);
    render();
  }

  start();
})();
