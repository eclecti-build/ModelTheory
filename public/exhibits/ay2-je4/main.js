(() => {
  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const hud = $("hud");
  const help = $("help");
  const btnHelp = /** @type {HTMLButtonElement} */ ($("btnHelp"));
  const btnMode = /** @type {HTMLButtonElement} */ ($("btnMode"));
  const btnReset = /** @type {HTMLButtonElement} */ ($("btnReset"));
  const btnAudio = /** @type {HTMLButtonElement} */ ($("btnAudio"));
  const paletteSel = /** @type {HTMLSelectElement} */ ($("palette"));

  const brush = /** @type {HTMLInputElement} */ ($("brush"));
  const diffusion = /** @type {HTMLInputElement} */ ($("diffusion"));
  const reaction = /** @type {HTMLInputElement} */ ($("reaction"));
  const entropy = /** @type {HTMLInputElement} */ ($("entropy"));
  const speed = /** @type {HTMLInputElement} */ ($("speed"));

  const brushOut = $("brushOut");
  const diffusionOut = $("diffusionOut");
  const reactionOut = $("reactionOut");
  const entropyOut = $("entropyOut");
  const speedOut = $("speedOut");

  const tensionBar = $("tensionBar");
  const tensionText = $("tensionText");
  const status = $("status");

  const SIM_W = 240;
  const SIM_H = 240;

  /** @type {{x:number,y:number,scale:number,ox:number,oy:number}} */
  let view = { x: 0, y: 0, scale: 1, ox: 0, oy: 0 };

  /** @type {Uint8Array | null} */
  let latestField = null;
  let latestTension = 0;
  let latestAvg = 0;

  let paused = false;
  let helpVisible = true;
  let eraseMode = false;

  let cssW = 1;
  let cssH = 1;

  const off = document.createElement("canvas");
  off.width = SIM_W;
  off.height = SIM_H;
  const offCtx = /** @type {CanvasRenderingContext2D} */ (off.getContext("2d", { willReadFrequently: false }));
  let img = offCtx.createImageData(SIM_W, SIM_H);

  const palettes = {
    ink: [
      [6, 8, 11],
      [30, 36, 58],
      [100, 110, 180],
      [240, 246, 255],
    ],
    ember: [
      [10, 7, 8],
      [70, 16, 22],
      [220, 66, 24],
      [255, 232, 170],
    ],
    glacier: [
      [6, 10, 18],
      [12, 40, 70],
      [36, 160, 190],
      [232, 255, 252],
    ],
    orchard: [
      [7, 10, 10],
      [16, 66, 44],
      [146, 202, 92],
      [255, 244, 214],
    ],
  };

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  function colorize(v01, pal) {
    const t = clamp01(v01);
    const a = pal[0], b = pal[1], c = pal[2], d = pal[3];
    if (t < 0.33) {
      const u = t / 0.33;
      return [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
      ];
    }
    if (t < 0.66) {
      const u = (t - 0.33) / 0.33;
      return [
        b[0] + (c[0] - b[0]) * u,
        b[1] + (c[1] - b[1]) * u,
        b[2] + (c[2] - b[2]) * u,
      ];
    }
    const u = (t - 0.66) / 0.34;
    return [
      c[0] + (d[0] - c[0]) * u,
      c[1] + (d[1] - c[1]) * u,
      c[2] + (d[2] - c[2]) * u,
    ];
  }

  function updateReadouts() {
    brushOut.textContent = `${Number(brush.value)}px`;
    diffusionOut.textContent = Number(diffusion.value).toFixed(3);
    reactionOut.textContent = Number(reaction.value).toFixed(3);
    entropyOut.textContent = Number(entropy.value).toFixed(3);
    speedOut.textContent = `${Number(speed.value)}`;
  }

  updateReadouts();

  function computeView() {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, rect.width);
    const ch = Math.max(1, rect.height);
    const minScale = Math.min(cw / SIM_W, ch / SIM_H);
    const s = Math.max(0.25, minScale < 1 ? minScale : Math.floor(minScale));
    const rw = SIM_W * s;
    const rh = SIM_H * s;
    const ox = (cw - rw) * 0.5;
    const oy = (ch - rh) * 0.5;
    view = { x: 0, y: 0, scale: s, ox, oy };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeView();
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  const hasWorker = typeof Worker !== "undefined";
  /** @type {Worker | null} */
  let worker = null;

  function sendParams() {
    if (!worker) return;
    worker.postMessage({
      type: "params",
      diffusion: Number(diffusion.value),
      reaction: Number(reaction.value),
      entropy: Number(entropy.value),
      speed: Number(speed.value),
      paused,
    });
  }

  function setStatus(text) {
    status.textContent = text;
  }

  if (hasWorker) {
    worker = new Worker("./worker.js");
    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "ready") {
        setStatus("Ready");
        sendParams();
        return;
      }
      if (msg.type === "frame") {
        latestField = msg.field;
        latestTension = msg.tension || 0;
        latestAvg = msg.avg || 0;
        return;
      }
      if (msg.type === "note") {
        setStatus(String(msg.text || ""));
      }
    };
    worker.postMessage({ type: "init", w: SIM_W, h: SIM_H, seed: Math.random() });
  } else {
    setStatus("No worker support");
  }

  for (const el of [brush, diffusion, reaction, entropy, speed, paletteSel]) {
    el.addEventListener("input", () => {
      updateReadouts();
      sendParams();
    });
  }

  btnReset.addEventListener("click", () => {
    if (worker) worker.postMessage({ type: "reset", seed: Math.random() });
    setStatus("Reset");
  });

  btnHelp.addEventListener("click", () => {
    helpVisible = !helpVisible;
    help.style.display = helpVisible ? "block" : "none";
    btnHelp.setAttribute("aria-pressed", helpVisible ? "true" : "false");
  });

  btnMode.addEventListener("click", () => {
    eraseMode = !eraseMode;
    btnMode.setAttribute("aria-pressed", eraseMode ? "true" : "false");
    btnMode.textContent = eraseMode ? "Mode: Erase" : "Mode: Paint";
    setStatus(eraseMode ? "Erasing" : "Painting");
  });

  function toggleHudHidden() {
    document.body.classList.toggle("hud-hidden");
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      sendParams();
      setStatus(paused ? "Paused" : "Running");
      return;
    }
    if (e.key === "h" || e.key === "H") {
      toggleHudHidden();
      return;
    }
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function screenToSim(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const sx = (x - view.ox) / view.scale;
    const sy = (y - view.oy) / view.scale;
    return { x: sx, y: sy };
  }

  let painting = false;
  let paintButton = 0;

  function brushSend(clientX, clientY, button, soft) {
    if (!worker) return;
    const p = screenToSim(clientX, clientY);
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    if (x < 0 || y < 0 || x >= SIM_W || y >= SIM_H) return;
    const r = Number(brush.value);
    const strength = soft ? 0.35 : 1;
    const mode = eraseMode || button === 2 ? "erase" : "paint";
    worker.postMessage({ type: "brush", x, y, r, mode, strength });
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!(e.pointerType === "mouse" || e.pointerType === "pen" || e.pointerType === "touch")) return;
    painting = true;
    paintButton = e.button;
    canvas.setPointerCapture(e.pointerId);
    brushSend(e.clientX, e.clientY, paintButton, e.shiftKey);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!painting) return;
    brushSend(e.clientX, e.clientY, paintButton, e.shiftKey);
  });

  canvas.addEventListener("pointerup", (e) => {
    painting = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}
  });

  canvas.addEventListener("pointercancel", () => {
    painting = false;
  });

  // Audio
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {{gain: GainNode, osc1: OscillatorNode, osc2: OscillatorNode, filter: BiquadFilterNode} | null} */
  let synth = null;

  function ensureAudio() {
    if (ac && synth) return true;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      setStatus("Audio not available");
      return false;
    }
    const gain = ac.createGain();
    gain.gain.value = 0.0;

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.9;

    const osc1 = ac.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = 110;
    const osc2 = ac.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 110 * 1.5;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    osc1.start();
    osc2.start();

    synth = { gain, osc1, osc2, filter };
    return true;
  }

  let audioOn = false;
  btnAudio.addEventListener("click", async () => {
    audioOn = !audioOn;
    btnAudio.setAttribute("aria-pressed", audioOn ? "true" : "false");

    if (audioOn) {
      if (!ensureAudio()) {
        audioOn = false;
        btnAudio.setAttribute("aria-pressed", "false");
        return;
      }
      if (ac && ac.state === "suspended") {
        try {
          await ac.resume();
        } catch {}
      }
      setStatus("Audio on");
    } else {
      setStatus("Audio off");
      if (synth && ac) {
        synth.gain.gain.setTargetAtTime(0.0, ac.currentTime, 0.02);
      }
    }
  });

  function updateAudio() {
    if (!audioOn || !synth || !ac) return;
    const t = clamp01(latestTension);
    const a = clamp01(latestAvg);
    const base = 85 + 180 * a;
    const drift = 60 * t;
    const f1 = base + drift;
    const f2 = f1 * (1.498 + 0.02 * Math.sin(performance.now() * 0.0004));

    synth.osc1.frequency.setTargetAtTime(f1, ac.currentTime, 0.03);
    synth.osc2.frequency.setTargetAtTime(f2, ac.currentTime, 0.03);

    const cutoff = 600 + 2400 * (0.2 + 0.8 * t);
    synth.filter.frequency.setTargetAtTime(cutoff, ac.currentTime, 0.04);

    const g = 0.02 + 0.09 * t;
    synth.gain.gain.setTargetAtTime(g, ac.currentTime, 0.06);
  }

  function draw() {
    ctx.fillStyle = "#07080b";
    ctx.fillRect(0, 0, cssW, cssH);

    if (latestField) {
      const pal = palettes[paletteSel.value] || palettes.ink;
      const data = img.data;
      const field = latestField;
      for (let i = 0, p = 0; i < field.length; i++, p += 4) {
        const v01 = field[i] / 255;
        const col = colorize(v01, pal);
        data[p + 0] = col[0] | 0;
        data[p + 1] = col[1] | 0;
        data[p + 2] = col[2] | 0;
        data[p + 3] = 255;
      }
      offCtx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = view.scale < 1;
      ctx.drawImage(off, view.ox, view.oy, SIM_W * view.scale, SIM_H * view.scale);
    } else {
      ctx.imageSmoothingEnabled = false;
    }

    const t = clamp01(latestTension);
    tensionBar.style.width = `${(t * 100).toFixed(1)}%`;
    tensionText.textContent = t.toFixed(2);
    updateAudio();
    requestAnimationFrame(draw);
  }

  sendParams();
  requestAnimationFrame(draw);

  // Tiny hint if the panel is hidden
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") return;
    resize();
  });

  if (!hasWorker) {
    setStatus("This browser needs Worker support");
  }

  // Safety, in case the HUD blocks pointer on touch
  hud.addEventListener("pointerdown", (e) => {
    if (e.target && e.target.tagName === "INPUT") return;
  });
})();
