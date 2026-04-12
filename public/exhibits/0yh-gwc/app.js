(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const statusEl = $("#status");
  const hintEl = $("#hint");
  const grainEl = $("#grain");
  const calmEl = $("#calm");
  const undoBtn = $("#undo");
  const clearBtn = $("#clear");
  const soundBtn = $("#sound");

  const ctx = canvas.getContext("2d", { alpha: false });
  const inkCanvas = document.createElement("canvas");
  const inkCtx = inkCanvas.getContext("2d", { alpha: true });

  const STORAGE_KEY = "exhibit_0yh_gwc_sand_garden_v1";

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const state = {
    tool: "rake",
    grain: 6,
    calm: 7,
    stones: [],
    strokes: [],
    ripples: [],
    sound: { enabled: false },
  };

  let dpr = 1;
  let w = 0;
  let h = 0;
  let raf = 0;

  let pointer = {
    active: false,
    id: null,
    x: 0,
    y: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    stroke: null,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function nowMs() {
    return performance.now();
  }

  function setStatus(text, ttlMs = 1400) {
    if (!statusEl) return;
    statusEl.textContent = text;
    if (ttlMs > 0) {
      const t0 = nowMs();
      const tick = () => {
        if (nowMs() - t0 >= ttlMs) {
          statusEl.textContent = "";
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  function setActiveTool(tool) {
    state.tool = tool;
    document.querySelectorAll("[data-tool]").forEach((b) => {
      b.classList.toggle("is-active", b.getAttribute("data-tool") === tool);
    });
    if (hintEl) {
      if (tool === "rake") hintEl.textContent = "Tip: drag to rake. Long strokes look great.";
      if (tool === "stone") hintEl.textContent = "Tip: tap to place a stone. Tap a stone to remove it.";
      if (tool === "water") hintEl.textContent = "Tip: tap to ripple. Ripples fade on their own.";
    }
  }

  function backgroundColor() {
    const c = clamp(state.calm, 1, 10);
    const t = (c - 1) / 9;
    const r = Math.round(lerp(18, 10, t));
    const g = Math.round(lerp(20, 12, t));
    const b = Math.round(lerp(26, 16, t));
    return `rgb(${r}, ${g}, ${b})`;
  }

  function sandGradient() {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    const c = clamp(state.calm, 1, 10);
    const t = (c - 1) / 9;
    const top = {
      r: Math.round(lerp(238, 208, t)),
      g: Math.round(lerp(222, 190, t)),
      b: Math.round(lerp(196, 162, t)),
    };
    const bot = {
      r: Math.round(lerp(210, 180, t)),
      g: Math.round(lerp(196, 166, t)),
      b: Math.round(lerp(173, 140, t)),
    };
    g.addColorStop(0, `rgb(${top.r}, ${top.g}, ${top.b})`);
    g.addColorStop(1, `rgb(${bot.r}, ${bot.g}, ${bot.b})`);
    return g;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    inkCanvas.width = canvas.width;
    inkCanvas.height = canvas.height;
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    inkCtx.clearRect(0, 0, w, h);
    inkCtx.imageSmoothingEnabled = true;

    rerenderInkFromState();
  }

  function randomSeeded(seed) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function rerenderInkFromState() {
    inkCtx.clearRect(0, 0, w, h);
    for (const s of state.strokes) drawStrokeToInk(s);
  }

  function drawSandBase() {
    ctx.fillStyle = sandGradient();
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = "#0b0d10";
    const step = clamp(14 - state.calm, 4, 12);
    for (let y = 0; y < h; y += step) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.restore();
  }

  function drawInk() {
    ctx.drawImage(inkCanvas, 0, 0, w, h);
  }

  function stoneAt(x, y) {
    for (let i = state.stones.length - 1; i >= 0; i--) {
      const s = state.stones[i];
      const dx = x - s.x;
      const dy = y - s.y;
      if (dx * dx + dy * dy <= (s.r + 6) * (s.r + 6)) return i;
    }
    return -1;
  }

  function drawStones() {
    for (const s of state.stones) {
      const grad = ctx.createRadialGradient(s.x - s.r * 0.3, s.y - s.r * 0.3, 2, s.x, s.y, s.r * 1.3);
      grad.addColorStop(0, "rgba(255,255,255,0.12)");
      grad.addColorStop(0.35, `rgba(${s.c.r},${s.c.g},${s.c.b},0.96)`);
      grad.addColorStop(1, "rgba(0,0,0,0.35)");

      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.r * 1.1, s.r * 0.92, s.rot, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = "rgba(0,0,0,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + s.r * 0.18, s.r * 1.0, s.r * 0.78, s.rot, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  function addRipple(x, y) {
    const duration = prefersReducedMotion ? 700 : 1300;
    const maxR = Math.max(80, Math.min(Math.max(w, h) * 0.22, 220));
    state.ripples.push({
      x,
      y,
      t0: nowMs(),
      duration,
      maxR,
    });
  }

  function drawRipples() {
    const t = nowMs();
    ctx.save();
    for (const r of state.ripples) {
      const u = clamp((t - r.t0) / r.duration, 0, 1);
      const radius = lerp(8, r.maxR, u);
      const alpha = (1 - u) * 0.25;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = lerp(2.2, 0.6, u);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = "rgba(0,0,0,0.8)";
      ctx.lineWidth = lerp(1.6, 0.5, u);
      ctx.beginPath();
      ctx.arc(r.x + 1, r.y + 1, radius * 0.98, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    state.ripples = state.ripples.filter((r) => t - r.t0 <= r.duration);
  }

  function strokeStyleFor(stroke) {
    const g = clamp(stroke.grain, 1, 10);
    const spacing = lerp(12, 4.5, (g - 1) / 9);
    const width = lerp(1.4, 0.9, (g - 1) / 9);
    return { spacing, width };
  }

  function drawStrokeToInk(stroke) {
    const pts = stroke.points;
    if (!pts || pts.length < 2) return;

    const { spacing, width } = strokeStyleFor(stroke);
    const seedRand = randomSeeded(stroke.seed);

    inkCtx.save();
    inkCtx.lineCap = "round";
    inkCtx.lineJoin = "round";

    const lines = Math.round(lerp(4, 12, (stroke.grain - 1) / 9));
    const wobble = lerp(0.35, 0.12, (stroke.calm - 1) / 9);
    const light = "rgba(255,255,255,0.22)";
    const dark = "rgba(0,0,0,0.16)";

    for (let i = 0; i < lines; i++) {
      const t = (i / Math.max(1, lines - 1)) * 2 - 1;
      const offset = t * spacing;

      inkCtx.strokeStyle = i % 2 === 0 ? dark : light;
      inkCtx.lineWidth = width;

      inkCtx.beginPath();
      for (let p = 0; p < pts.length; p++) {
        const a = p === 0 ? pts[0] : pts[p - 1];
        const b = pts[p];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        const jitter = (seedRand() - 0.5) * wobble * 2;
        const px = b.x + nx * (offset + jitter);
        const py = b.y + ny * (offset + jitter);
        if (p === 0) inkCtx.moveTo(px, py);
        else inkCtx.lineTo(px, py);
      }
      inkCtx.stroke();
    }

    inkCtx.restore();
  }

  function gardenActionLabel() {
    if (state.tool === "rake") return "Raked";
    if (state.tool === "stone") return "Stone";
    if (state.tool === "water") return "Ripple";
    return "Updated";
  }

  function saveState() {
    try {
      const payload = {
        v: 1,
        tool: state.tool,
        grain: state.grain,
        calm: state.calm,
        stones: state.stones,
        strokes: state.strokes,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1) return false;
      state.tool = typeof parsed.tool === "string" ? parsed.tool : state.tool;
      state.grain = clamp(Number(parsed.grain ?? state.grain), 1, 10);
      state.calm = clamp(Number(parsed.calm ?? state.calm), 1, 10);
      state.stones = Array.isArray(parsed.stones) ? parsed.stones : [];
      state.strokes = Array.isArray(parsed.strokes) ? parsed.strokes : [];
      state.ripples = [];
      return true;
    } catch {
      return false;
    }
  }

  function undo() {
    const lastStroke = state.strokes.length ? "stroke" : null;
    const lastStone = state.stones.length ? "stone" : null;

    if (!lastStroke && !lastStone) {
      setStatus("Nothing to undo.");
      return;
    }

    const lastStrokeTime = state.strokes.length ? state.strokes[state.strokes.length - 1].t1 : -1;
    const lastStoneTime = state.stones.length ? state.stones[state.stones.length - 1].t : -1;

    if (lastStrokeTime >= lastStoneTime) {
      state.strokes.pop();
      rerenderInkFromState();
      setStatus("Undid stroke.");
    } else {
      state.stones.pop();
      setStatus("Removed stone.");
    }
    saveState();
  }

  function clearAll() {
    state.stones = [];
    state.strokes = [];
    state.ripples = [];
    rerenderInkFromState();
    saveState();
    setStatus("Cleared.");
  }

  function canvasPointFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left);
    const y = (e.clientY - rect.top);
    return { x: clamp(x, 0, w), y: clamp(y, 0, h) };
  }

  // Sound (optional)
  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio = new AC();
    return audio;
  }

  function ping(freq = 220, dur = 0.22) {
    if (!state.sound.enabled) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = freq * 3.2;
    filt.Q.value = 1.2;

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, t0 + dur);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);

    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBrush(intensity = 0.05, dur = 0.11) {
    if (!state.sound.enabled) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const bufferSize = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, bufferSize, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);

    const src = ac.createBufferSource();
    src.buffer = buf;

    const filt = ac.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 520;
    filt.Q.value = 0.8;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(intensity, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
  }

  // Pointer interactions
  function onPointerDown(e) {
    if (pointer.active) return;
    pointer.active = true;
    pointer.id = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);

    const p = canvasPointFromEvent(e);
    pointer.x = pointer.lastX = p.x;
    pointer.y = pointer.lastY = p.y;
    pointer.moved = false;

    if (state.tool === "rake") {
      pointer.stroke = {
        seed: Math.floor(Math.random() * 1e9),
        grain: state.grain,
        calm: state.calm,
        points: [{ x: p.x, y: p.y }],
        t0: nowMs(),
        t1: nowMs(),
      };
      state.strokes.push(pointer.stroke);
      noiseBrush(lerp(0.025, 0.012, (state.calm - 1) / 9), prefersReducedMotion ? 0.08 : 0.11);
    }

    if (state.tool === "stone") {
      const idx = stoneAt(p.x, p.y);
      if (idx >= 0) {
        state.stones.splice(idx, 1);
        setStatus("Removed stone.");
        ping(lerp(260, 180, (state.calm - 1) / 9), 0.18);
      } else {
        const base = lerp(52, 34, (state.calm - 1) / 9);
        const jitter = () => Math.round(base + (Math.random() * 10 - 5));
        state.stones.push({
          x: p.x,
          y: p.y,
          r: lerp(18, 42, Math.random()),
          rot: (Math.random() * 2 - 1) * 0.8,
          c: { r: jitter(), g: jitter(), b: jitter() },
          t: nowMs(),
        });
        setStatus("Placed stone.");
        ping(lerp(220, 150, (state.calm - 1) / 9), 0.22);
      }
      saveState();
    }

    if (state.tool === "water") {
      addRipple(p.x, p.y);
      setStatus("Ripple.");
      ping(lerp(340, 240, (state.calm - 1) / 9), prefersReducedMotion ? 0.14 : 0.18);
    }
  }

  function onPointerMove(e) {
    if (!pointer.active || e.pointerId !== pointer.id) return;
    const p = canvasPointFromEvent(e);
    pointer.x = p.x;
    pointer.y = p.y;

    const dx = p.x - pointer.lastX;
    const dy = p.y - pointer.lastY;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.8) pointer.moved = true;

    if (state.tool === "rake" && pointer.stroke) {
      const pts = pointer.stroke.points;
      const last = pts[pts.length - 1];
      const step = lerp(6.0, 3.2, (state.grain - 1) / 9);
      if (Math.hypot(p.x - last.x, p.y - last.y) >= step) {
        pts.push({ x: p.x, y: p.y });
        pointer.stroke.t1 = nowMs();
      }
    }

    pointer.lastX = p.x;
    pointer.lastY = p.y;
  }

  function onPointerUp(e) {
    if (!pointer.active || e.pointerId !== pointer.id) return;
    pointer.active = false;
    canvas.releasePointerCapture?.(e.pointerId);

    if (state.tool === "rake" && pointer.stroke) {
      const s = pointer.stroke;
      pointer.stroke = null;

      if (!pointer.moved || s.points.length < 2) {
        state.strokes.pop();
        setStatus("Short tap.");
        saveState();
        return;
      }

      drawStrokeToInk(s);
      setStatus(`${gardenActionLabel()}.`);
      saveState();
    }
  }

  function render() {
    drawSandBase();
    drawInk();
    drawStones();
    drawRipples();

    raf = requestAnimationFrame(render);
  }

  function bindUI() {
    document.querySelectorAll("[data-tool]").forEach((b) => {
      b.addEventListener("click", () => setActiveTool(b.getAttribute("data-tool")));
    });

    grainEl?.addEventListener("input", () => {
      state.grain = clamp(Number(grainEl.value), 1, 10);
      setStatus("Updated grain.");
      saveState();
    });

    calmEl?.addEventListener("input", () => {
      state.calm = clamp(Number(calmEl.value), 1, 10);
      document.body.style.background = backgroundColor();
      setStatus("Updated calm.");
      saveState();
    });

    undoBtn?.addEventListener("click", undo);
    clearBtn?.addEventListener("click", clearAll);

    soundBtn?.addEventListener("click", () => {
      state.sound.enabled = !state.sound.enabled;
      soundBtn.setAttribute("aria-pressed", state.sound.enabled ? "true" : "false");
      soundBtn.textContent = state.sound.enabled ? "Sound: on" : "Sound: off";
      if (state.sound.enabled) {
        ensureAudio();
        ping(220, 0.16);
        setStatus("Sound on.");
      } else {
        setStatus("Sound off.");
      }
    });

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });

    window.addEventListener("resize", () => {
      resize();
      setStatus("Resized.", 800);
    });
  }

  function start() {
    document.body.style.background = backgroundColor();
    if (loadState()) {
      grainEl.value = String(state.grain);
      calmEl.value = String(state.calm);
      setStatus("Loaded saved garden.", 900);
    } else {
      setStatus("Start raking.", 900);
    }
    soundBtn.textContent = state.sound.enabled ? "Sound: on" : "Sound: off";
    soundBtn.setAttribute("aria-pressed", state.sound.enabled ? "true" : "false");

    setActiveTool(["rake", "stone", "water"].includes(state.tool) ? state.tool : "rake");

    resize();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  }

  bindUI();
  start();
})();
