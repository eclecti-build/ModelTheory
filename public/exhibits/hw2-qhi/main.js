(() => {
  "use strict";

  const qs = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ (qs("#c"));
  const audioBtn = /** @type {HTMLButtonElement} */ (qs("#audioBtn"));
  const muteBtn = /** @type {HTMLButtonElement} */ (qs("#muteBtn"));
  const resetBtn = /** @type {HTMLButtonElement} */ (qs("#resetBtn"));
  const statusPill = qs("#statusPill");
  const symCount = qs("#symCount");
  const resLabel = qs("#resLabel");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) throw new Error("2D context not available");

  const buf = document.createElement("canvas");
  /** @type {CanvasRenderingContext2D} */
  const bctx = buf.getContext("2d", { alpha: false, desynchronized: true });
  if (!bctx) throw new Error("Buffer context not available");

  const TAU = Math.PI * 2;
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  const prefersReducedMotion =
    typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const symbolGlyphs = ["∀", "∃", "⊢", "⊨", "∈", "⊂", "≡", "⋆", "◇", "□", "+", "×", "o"];
  const symbolColors = [
    [140, 240, 255],
    [195, 255, 137],
    [255, 175, 245],
    [255, 132, 160],
    [170, 160, 255],
  ];

  /**
   * @typedef {{
   *   x: number,
   *   y: number,
   *   phase: number,
   *   weight: number,
   *   glyph: string,
   *   rgb: [number, number, number],
   * }} SymbolSeed
   */

  /** @type {SymbolSeed[]} */
  let symbols = [];

  const pointer = {
    x: 0.5,
    y: 0.5,
    down: false,
    moved: false,
  };

  const settings = {
    level: 3, // 1..5
    paused: prefersReducedMotion,
    muted: true,
  };

  const levelConfig = {
    1: { scale: 1.0, maxSymbols: 14, targetFps: 42 },
    2: { scale: 0.82, maxSymbols: 22, targetFps: 40 },
    3: { scale: 0.68, maxSymbols: 34, targetFps: 38 },
    4: { scale: 0.54, maxSymbols: 52, targetFps: 34 },
    5: { scale: 0.42, maxSymbols: 80, targetFps: 30 },
  };

  const STORAGE_KEY = "hw2-qhi.settings.v1";
  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (Number.isFinite(parsed.level)) settings.level = clamp(parsed.level | 0, 1, 5);
        if (typeof parsed.muted === "boolean") settings.muted = parsed.muted;
      }
    } catch {
      // ignore
    }
  }
  function saveSettings() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          level: settings.level,
          muted: settings.muted,
        })
      );
    } catch {
      // ignore
    }
  }

  function setStatus(text) {
    statusPill.textContent = text;
  }

  function updateHud() {
    symCount.textContent = String(symbols.length);
    resLabel.textContent = String(settings.level);
  }

  function reset() {
    symbols = [];
    audioEnergy = 0;
    satisfaction = 0.5;
    setStatus(settings.paused ? "Paused" : "Ready");
    updateHud();
  }

  function addSymbol(nx, ny) {
    const cfg = levelConfig[settings.level];
    const glyph = symbolGlyphs[(symbols.length + ((Math.random() * 999) | 0)) % symbolGlyphs.length];
    const rgb = symbolColors[(symbols.length + ((Math.random() * 999) | 0)) % symbolColors.length];
    const weight = lerp(0.6, 1.35, Math.random());
    const phase = Math.random() * TAU;

    symbols.push({ x: nx, y: ny, phase, weight, glyph, rgb });
    if (symbols.length > cfg.maxSymbols) symbols.shift();
    updateHud();
  }

  function pickCanvasPoint(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) / Math.max(1, r.width);
    const y = (ev.clientY - r.top) / Math.max(1, r.height);
    return { x: clamp01(x), y: clamp01(y) };
  }

  function onPointerMove(ev) {
    const p = pickCanvasPoint(ev);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.moved = true;
  }

  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      canvas.setPointerCapture?.(ev.pointerId);
      pointer.down = true;
      onPointerMove(ev);
      addSymbol(pointer.x, pointer.y);
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );

  window.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key >= "1" && ev.key <= "5") {
        settings.level = ev.key.charCodeAt(0) - 48;
        saveSettings();
        setStatus(`Level ${settings.level}`);
        resize(true);
        return;
      }
      if (ev.key === " " || ev.code === "Space") {
        ev.preventDefault();
        settings.paused = !settings.paused;
        setStatus(settings.paused ? "Paused" : "Running");
        return;
      }
      if (ev.key === "m" || ev.key === "M") {
        if (!audioReady) return;
        toggleMute();
      }
      if (ev.key === "r" || ev.key === "R") {
        reset();
      }
    },
    { passive: false }
  );

  resetBtn.addEventListener("click", () => reset());

  // ---------- Field rendering ----------

  let cw = 0;
  let ch = 0;
  let bw = 0;
  let bh = 0;
  /** @type {ImageData | null} */
  let img = null;

  function resize(force = false) {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (!force && w === cw && h === ch) return;

    cw = w;
    ch = h;
    canvas.width = cw;
    canvas.height = ch;

    const cfg = levelConfig[settings.level];
    const scale = cfg.scale;
    const cap = 560 * dpr;
    const minSide = 200 * dpr;
    bw = Math.floor(clamp(Math.min(cw * scale, cap), minSide, cap));
    bh = Math.floor(clamp(Math.min(ch * scale, cap), minSide, cap));

    buf.width = bw;
    buf.height = bh;

    img = bctx.createImageData(bw, bh);
    bctx.imageSmoothingEnabled = true;

    updateHud();
  }

  window.addEventListener("resize", () => resize(false), { passive: true });

  // hash and value noise
  function hash2(ix, iy) {
    const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
  }

  function palette(t) {
    const a = [12, 18, 34];
    const b = [70, 120, 255];
    const c = [255, 120, 210];
    const d = [180, 255, 150];
    const k = clamp01(t);

    const w1 = smoothstep(0.0, 0.55, k);
    const w2 = smoothstep(0.35, 1.0, k);
    const r = lerp(lerp(a[0], b[0], w1), lerp(c[0], d[0], w2), 0.45);
    const g = lerp(lerp(a[1], b[1], w1), lerp(c[1], d[1], w2), 0.45);
    const bl = lerp(lerp(a[2], b[2], w1), lerp(c[2], d[2], w2), 0.45);
    return [r, g, bl];
  }

  let lastFrameMs = 0;
  let lastRenderMs = 0;
  let t0 = performance.now();

  let satisfaction = 0.5;
  let audioEnergy = 0;

  function renderField(nowMs) {
    if (!img) return;
    const cfg = levelConfig[settings.level];
    const minDt = 1000 / cfg.targetFps;
    if (nowMs - lastRenderMs < minDt) return;
    lastRenderMs = nowMs;

    const data = img.data;
    const t = (nowMs - t0) * 0.001;
    const aspect = bw / Math.max(1, bh);

    const px = pointer.x * 2 - 1;
    const py = pointer.y * 2 - 1;
    const driftX = px * 0.55;
    const driftY = py * 0.55;

    let realized = 0;
    let total = 0;

    let idx = 0;
    for (let y = 0; y < bh; y++) {
      const v = (y / Math.max(1, bh - 1) - 0.5) * 2;
      for (let x = 0; x < bw; x++) {
        const u = (x / Math.max(1, bw - 1) - 0.5) * 2 * aspect;

        const ux = u + driftX * 0.9;
        const vy = v + driftY * 0.9;

        let f =
          0.58 * Math.sin(1.9 * ux + 2.4 * vy + t * 0.65) +
          0.43 * Math.cos(2.7 * ux - 1.6 * vy - t * 0.52) +
          0.52 * (noise2(ux * 1.1 + t * 0.08, vy * 1.1 - t * 0.07) - 0.5);

        // Symbols add localized oscillations.
        for (let i = 0; i < symbols.length; i++) {
          const s = symbols[i];
          const sx = (s.x * 2 - 1) * aspect;
          const sy = s.y * 2 - 1;
          const dx = ux - sx;
          const dy = vy - sy;
          const r2 = dx * dx + dy * dy;
          const fall = Math.exp(-r2 * 2.4);
          const r = Math.sqrt(r2 + 1e-6);
          f += s.weight * fall * Math.sin(8.0 * r - t * 0.9 + s.phase);
        }

        const band = Math.abs(f);
        if (band < 0.28) realized++;
        total++;

        const k = clamp01(0.52 + 0.38 * f);
        const col = palette(k);

        // Add a fine grain so flat regions still breathe.
        const g = (hash2(x + ((t * 60) | 0), y) - 0.5) * 10;

        data[idx++] = clamp(col[0] + g, 0, 255);
        data[idx++] = clamp(col[1] + g, 0, 255);
        data[idx++] = clamp(col[2] + g, 0, 255);
        data[idx++] = 255;
      }
    }

    satisfaction = lerp(satisfaction, realized / Math.max(1, total), 0.12);
  }

  function draw(nowMs) {
    if (!img) return;

    // background field
    bctx.putImageData(img, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(buf, 0, 0, cw, ch);

    // bloom-ish vignette
    ctx.globalCompositeOperation = "source-over";
    const vg = ctx.createRadialGradient(cw * 0.5, ch * 0.55, 0, cw * 0.5, ch * 0.55, Math.max(cw, ch) * 0.7);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, cw, ch);

    // symbol glyphs
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${Math.floor(clamp(Math.min(cw, ch) * 0.06, 14, 34))}px ui-sans-serif, system-ui, Segoe UI, sans-serif`;

    for (let i = 0; i < symbols.length; i++) {
      const s = symbols[i];
      const x = s.x * cw;
      const y = s.y * ch;
      const pulse = 0.55 + 0.45 * Math.sin((nowMs - t0) * 0.0012 + s.phase);
      const [r, g, b] = s.rgb;
      ctx.shadowBlur = 22 * pulse;
      ctx.shadowColor = `rgba(${r},${g},${b},${0.55 * pulse})`;
      ctx.fillStyle = `rgba(${r},${g},${b},${0.65 * pulse})`;
      ctx.fillText(s.glyph, x, y);
    }
    ctx.restore();

    // small focus marker when pointer has moved
    if (pointer.moved) {
      const x = pointer.x * cw;
      const y = pointer.y * ch;
      const r = Math.floor(clamp(Math.min(cw, ch) * 0.018, 9, 16));
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.strokeStyle = `rgba(255,255,255,${0.22 + 0.18 * satisfaction})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- Audio ----------
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {BiquadFilterNode | null} */
  let filter = null;
  /** @type {GainNode | null} */
  let padGain = null;
  let audioReady = false;

  function makeAudio() {
    if (audioReady) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      setStatus("Audio not available");
      audioBtn.disabled = true;
      return;
    }

    ac = new AudioCtx();
    master = ac.createGain();
    master.gain.value = 0.0001;
    master.connect(ac.destination);

    filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 500;
    filter.Q.value = 0.7;
    filter.connect(master);

    padGain = ac.createGain();
    padGain.gain.value = 0.18;
    padGain.connect(filter);

    const freqs = [110, 165, 220, 330];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ac.createOscillator();
      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = freqs[i];
      osc.detune.value = (Math.random() * 12 - 6) * 2;

      const g = ac.createGain();
      g.gain.value = 0.0;
      osc.connect(g);
      g.connect(padGain);
      osc.start();

      // gentle drift
      const lfo = ac.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.03 + 0.02 * Math.random();
      const lfoGain = ac.createGain();
      lfoGain.gain.value = 10 + 25 * Math.random();
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      lfo.start();

      // store envelope target on node
      g._target = 0.0;
      g._nodeIndex = i;
      audioEnvelopes.push(g);
    }

    audioReady = true;
    muteBtn.disabled = false;
    setStatus("Audio on");
    audioBtn.textContent = "Audio running";
    audioBtn.disabled = true;

    settings.muted = true;
    applyMuteState(true);
    saveSettings();
  }

  /** @type {GainNode[]} */
  const audioEnvelopes = [];

  function applyMuteState(m) {
    if (!master) return;
    settings.muted = m;
    muteBtn.setAttribute("aria-pressed", String(m));
    muteBtn.textContent = m ? "Unmute" : "Mute";
    const target = m ? 0.0001 : 0.22;
    const now = ac ? ac.currentTime : 0;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, 0.03);
  }

  function toggleMute() {
    applyMuteState(!settings.muted);
    saveSettings();
  }

  audioBtn.addEventListener("click", async () => {
    makeAudio();
    if (!ac) return;
    try {
      if (ac.state !== "running") await ac.resume();
    } catch {
      // ignore
    }
  });

  muteBtn.addEventListener("click", () => {
    if (!audioReady) return;
    toggleMute();
  });

  function updateAudio() {
    if (!audioReady || !ac || !filter || !padGain) return;

    const s = clamp01(satisfaction);
    audioEnergy = lerp(audioEnergy, 0.3 + 0.7 * s, 0.06);

    const now = ac.currentTime;
    const cutoff = 240 + 2600 * Math.pow(s, 1.2);
    filter.frequency.setTargetAtTime(cutoff, now, 0.05);
    filter.Q.setTargetAtTime(0.55 + 4.2 * (1 - s), now, 0.05);

    const drive = 0.08 + 0.18 * audioEnergy;
    padGain.gain.setTargetAtTime(drive, now, 0.07);

    // envelope per oscillator, depends on symbols and satisfaction
    const sym = symbols.length;
    for (let i = 0; i < audioEnvelopes.length; i++) {
      const g = audioEnvelopes[i];
      const wobble = 0.5 + 0.5 * Math.sin((performance.now() - t0) * 0.001 * (0.35 + 0.08 * i));
      const density = clamp01(sym / levelConfig[settings.level].maxSymbols);
      const target = (0.015 + 0.045 * density) * (0.35 + 0.85 * s) * (0.75 + 0.5 * wobble);
      g.gain.setTargetAtTime(target, now, 0.08);
    }
  }

  // ---------- Boot ----------

  loadSettings();
  resize(true);
  reset();

  // Apply saved mute state only after audio starts
  setStatus(settings.paused ? "Paused" : "Ready");
  updateHud();

  let lastNow = performance.now();
  function frame(nowMs) {
    const dt = nowMs - lastNow;
    lastNow = nowMs;
    lastFrameMs = dt;

    if (!settings.paused) {
      renderField(nowMs);
    }
    draw(nowMs);
    updateAudio();

    requestAnimationFrame(frame);
  }

  // seed a few symbols so there is something to look at
  const seedCount = 6;
  for (let i = 0; i < seedCount; i++) addSymbol(0.2 + 0.6 * Math.random(), 0.2 + 0.6 * Math.random());

  // show level in pill
  setTimeout(() => {
    setStatus(settings.paused ? "Paused" : `Level ${settings.level}`);
  }, 40);

  requestAnimationFrame(frame);

  // Nudge: if user never moves, keep a slow drift anyway
  setInterval(() => {
    if (pointer.moved) return;
    const t = (performance.now() - t0) * 0.001;
    pointer.x = 0.5 + 0.18 * Math.sin(t * 0.23);
    pointer.y = 0.5 + 0.14 * Math.cos(t * 0.19);
  }, 120);
})();

