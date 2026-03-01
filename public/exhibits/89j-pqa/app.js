(() => {
  const canvas = document.getElementById("view");
  const runBtn = document.getElementById("runBtn");
  const resetBtn = document.getElementById("resetBtn");
  const memoryBtn = document.getElementById("memoryBtn");
  const storeBtn = document.getElementById("storeBtn");
  const forgetBtn = document.getElementById("forgetBtn");
  const statusEl = document.getElementById("status");

  if (!(canvas instanceof HTMLCanvasElement)) return;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const hasWorker = typeof Worker !== "undefined";
  const DPR_MAX = 2;

  const ui = {
    setStatus(msg) {
      if (statusEl) statusEl.textContent = msg;
    },
    setRun(paused) {
      if (runBtn) runBtn.textContent = paused ? "Run" : "Pause";
    },
    setMemory(on) {
      if (memoryBtn) memoryBtn.textContent = on ? "Memory: on" : "Memory: off";
    },
  };

  const state = {
    dpr: 1,
    w: 0,
    h: 0,
    paused: false,
    memoryOn: false,
    pointer: { x: 0, y: 0, down: false, pressure: 0.35, invert: false, moved: false },
    sim: { w: 320, h: 200, scale: 1, ox: 0, oy: 0 },
    lastFrame: null,
    lastFrameW: 0,
    lastFrameH: 0,
    lastImageData: null,
    lastFps: 0,
    lastFpsRounded: 0,
    memoryImg: null,
    memoryAlpha: 0.18,
    worker: null,
    simCanvas: document.createElement("canvas"),
    simCtx: null,
    t0: performance.now(),
  };

  state.simCtx = state.simCanvas.getContext("2d", { alpha: false });

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function pickSimSize() {
    const r = canvas.getBoundingClientRect();
    const area = r.width * r.height;
    const target = clamp(Math.sqrt(area) * 0.58, 220, 460);
    const aspect = r.width / Math.max(1, r.height);
    let w = Math.round(target * Math.sqrt(aspect));
    let h = Math.round(target / Math.sqrt(aspect));
    w = clamp(w, 200, 520);
    h = clamp(h, 160, 520);
    w = (w + 1) & ~1;
    h = (h + 1) & ~1;
    return { w, h };
  }

  function layout() {
    const r = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, DPR_MAX);
    const cw = Math.max(1, Math.floor(r.width * dpr));
    const ch = Math.max(1, Math.floor(r.height * dpr));
    if (cw !== state.w || ch !== state.h || dpr !== state.dpr) {
      state.w = cw;
      state.h = ch;
      state.dpr = dpr;
      canvas.width = cw;
      canvas.height = ch;
    }

    const sim = state.sim;
    const scale = Math.min(r.width / sim.w, r.height / sim.h);
    sim.scale = scale;
    sim.ox = (r.width - sim.w * scale) * 0.5;
    sim.oy = (r.height - sim.h * scale) * 0.5;
  }

  function draw() {
    layout();

    const r = canvas.getBoundingClientRect();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#05060a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const sim = state.sim;
    const x = Math.floor(sim.ox * state.dpr);
    const y = Math.floor(sim.oy * state.dpr);
    const w = Math.floor(sim.w * sim.scale * state.dpr);
    const h = Math.floor(sim.h * sim.scale * state.dpr);

    if (state.memoryOn && state.memoryImg && state.memoryImg.complete) {
      ctx.globalAlpha = state.memoryAlpha;
      ctx.drawImage(state.memoryImg, x, y, w, h);
      ctx.globalAlpha = 1;
    }

    if (state.lastFrame && state.simCtx) {
      if (state.simCanvas.width !== state.lastFrameW || state.simCanvas.height !== state.lastFrameH) {
        state.simCanvas.width = state.lastFrameW;
        state.simCanvas.height = state.lastFrameH;
      }
      if (state.lastImageData) state.simCtx.putImageData(state.lastImageData, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(state.simCanvas, x, y, w, h);
    } else {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "rgba(245,246,255,0.10)";
      ctx.strokeStyle = "rgba(245,246,255,0.18)";
      ctx.lineWidth = Math.max(1, 1 * state.dpr);
      ctx.strokeRect(x, y, w, h);
      ctx.font = `${Math.max(12, 13 * state.dpr)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(hasWorker ? "Warming up..." : "Web Workers are not available here.", canvas.width / 2, canvas.height / 2);
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    requestAnimationFrame(draw);
  }

  function simCoords(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const sim = state.sim;
    const x = (clientX - r.left - sim.ox) / Math.max(1e-6, sim.scale);
    const y = (clientY - r.top - sim.oy) / Math.max(1e-6, sim.scale);
    return { x, y };
  }

  function sendPaint(clientX, clientY, pressure) {
    if (!state.worker) return;
    const p = simCoords(clientX, clientY);
    const sim = state.sim;
    const x = clamp(p.x, 0, sim.w - 1);
    const y = clamp(p.y, 0, sim.h - 1);
    const rad = clamp(4 + pressure * 22, 4, 30);
    state.worker.postMessage({ type: "paint", x, y, rad, invert: state.pointer.invert });
  }

  function setPaused(paused) {
    state.paused = paused;
    ui.setRun(paused);
    if (state.worker) state.worker.postMessage({ type: "pause", paused });
    ui.setStatus(paused ? "Paused." : "");
  }

  function reset() {
    if (state.worker) state.worker.postMessage({ type: "reset" });
    ui.setStatus("Reset.");
  }

  function storeMemory() {
    try {
      const dataUrl = state.lastFrame ? state.simCanvas.toDataURL("image/png") : canvas.toDataURL("image/png");
      localStorage.setItem("89j-pqa.memory", dataUrl);
      loadMemoryFromStorage();
      ui.setStatus("Stored.");
    } catch {
      ui.setStatus("Could not store.");
    }
  }

  function forgetMemory() {
    try {
      localStorage.removeItem("89j-pqa.memory");
      state.memoryImg = null;
      ui.setStatus("Forgot.");
    } catch {
      ui.setStatus("Could not forget.");
    }
  }

  function loadMemoryFromStorage() {
    try {
      const dataUrl = localStorage.getItem("89j-pqa.memory");
      if (!dataUrl) return;
      const img = new Image();
      img.src = dataUrl;
      state.memoryImg = img;
    } catch {
      state.memoryImg = null;
    }
  }

  function toggleMemory() {
    state.memoryOn = !state.memoryOn;
    ui.setMemory(state.memoryOn);
    ui.setStatus(state.memoryOn ? "Memory on." : "Memory off.");
  }

  function rebuildWorkerIfNeeded(force = false) {
    if (!hasWorker) return;
    const picked = pickSimSize();
    if (!force && picked.w === state.sim.w && picked.h === state.sim.h) return;

    state.sim.w = picked.w;
    state.sim.h = picked.h;
    state.lastFrame = null;
    state.lastFrameW = 0;
    state.lastFrameH = 0;
    state.lastImageData = null;

    try {
      state.worker?.terminate?.();
    } catch {}
    state.worker = new Worker("./worker.js");
    state.worker.onmessage = (e) => {
      const msg = e.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "frame") {
        const { w, h, buffer, fps } = msg;
        state.lastFrame = new Uint8ClampedArray(buffer);
        state.lastFrameW = w;
        state.lastFrameH = h;
        state.lastImageData = new ImageData(state.lastFrame, w, h);
        state.lastFps = fps || state.lastFps;
        if (!state.paused && state.lastFps) {
          const r = Math.round(state.lastFps);
          if (r !== state.lastFpsRounded) {
            state.lastFpsRounded = r;
            ui.setStatus(`FPS ${r}`);
          }
        }
      } else if (msg.type === "note") {
        if (msg.text) ui.setStatus(String(msg.text));
      }
    };

    state.worker.postMessage({
      type: "init",
      w: state.sim.w,
      h: state.sim.h,
      seed: Math.floor(Math.random() * 1e9),
      paused: state.paused,
    });
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    state.pointer.down = true;
    state.pointer.pressure = clamp(e.pressure || 0.35, 0.05, 1);
    state.pointer.invert = e.shiftKey;
    sendPaint(e.clientX, e.clientY, state.pointer.pressure);
  });

  canvas.addEventListener("pointermove", (e) => {
    state.pointer.invert = e.shiftKey;
    if (!state.pointer.down) return;
    const pr = clamp(e.pressure || 0.35, 0.05, 1);
    state.pointer.pressure = pr;
    sendPaint(e.clientX, e.clientY, pr);
  });

  function pointerUp() {
    state.pointer.down = false;
  }
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  window.addEventListener("blur", pointerUp);

  runBtn?.addEventListener("click", () => setPaused(!state.paused));
  resetBtn?.addEventListener("click", reset);
  memoryBtn?.addEventListener("click", toggleMemory);
  storeBtn?.addEventListener("click", storeMemory);
  forgetBtn?.addEventListener("click", forgetMemory);

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      setPaused(!state.paused);
    } else if (e.key.toLowerCase() === "r") {
      reset();
    } else if (e.key.toLowerCase() === "m") {
      toggleMemory();
    } else if (e.key.toLowerCase() === "s") {
      storeMemory();
    }
  });

  let resizeTimer = 0;
  window.addEventListener(
    "resize",
    () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => rebuildWorkerIfNeeded(false), 120);
    },
    { passive: true }
  );

  ui.setRun(state.paused);
  ui.setMemory(state.memoryOn);
  loadMemoryFromStorage();
  rebuildWorkerIfNeeded(true);
  requestAnimationFrame(draw);
})();

