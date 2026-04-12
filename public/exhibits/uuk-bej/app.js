/* Pocket Constellations. No network calls. */

(() => {
  const STORAGE_KEY = "uuk-bej:pocket-constellations:v1";
  const STAR_COUNT = 190;

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("sky");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const meta = document.getElementById("metaStatus");
  const btnNew = document.getElementById("btnNew");
  const btnFinish = document.getElementById("btnFinish");
  const btnUndo = document.getElementById("btnUndo");
  const btnClear = document.getElementById("btnClear");

  const state = {
    seed: (crypto?.getRandomValues?.(new Uint32Array(1))?.[0] ?? (Date.now() >>> 0)) >>> 0,
    stars: /** @type {{nx:number,ny:number,x:number,y:number,r:number,heat:number,tw:number}[]} */ ([]),
    lines: /** @type {number[][]} */ ([]),
    hover: /** @type {number | null} */ (null),
    pointer: { x: 0, y: 0, down: false },
    toast: { text: "", until: 0 },
    dpr: 1,
    size: { w: 0, h: 0 },
    t0: performance.now(),
  };

  function xorshift32(seed) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function setToast(text, ms = 1200) {
    state.toast.text = text;
    state.toast.until = performance.now() + ms;
    if (meta) meta.textContent = text;
  }

  function setMetaQuiet(text) {
    if (meta) meta.textContent = text;
  }

  function save() {
    try {
      const payload = {
        seed: state.seed >>> 0,
        lines: state.lines,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.seed !== "number" || !Array.isArray(parsed.lines)) return false;
      state.seed = (parsed.seed >>> 0) || state.seed;
      state.lines = parsed.lines
        .filter((l) => Array.isArray(l))
        .map((l) => l.map((n) => (typeof n === "number" ? (n | 0) : -1)).filter((n) => n >= 0));
      return true;
    } catch {
      return false;
    }
  }

  function buildStarsFromSeed() {
    const rand = xorshift32(state.seed);
    state.stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      const nx = rand();
      const ny = rand();
      const mag = rand(); // 0..1
      const r = 0.8 + (1 - mag) * 1.8;
      const heat = rand(); // 0 blue, 1 pink
      const tw = rand() * Math.PI * 2;
      state.stars.push({ nx, ny, x: 0, y: 0, r, heat, tw });
    }
  }

  function rescaleStarsToSize() {
    const { w, h } = state.size;
    for (const s of state.stars) {
      s.x = s.nx * w;
      s.y = s.ny * h;
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    state.dpr = dpr;
    state.size.w = w;
    state.size.h = h;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state.stars.length === 0) buildStarsFromSeed();
    rescaleStarsToSize();
    setMetaQuiet(statusLine());
  }

  function statusLine() {
    const points = state.lines.reduce((acc, l) => acc + l.length, 0);
    const constellations = state.lines.filter((l) => l.length >= 2).length;
    const loose = state.lines.filter((l) => l.length === 1).length;
    const parts = [];
    parts.push(`${state.stars.length} stars`);
    parts.push(`${constellations} lines`);
    if (loose) parts.push(`${loose} single`);
    parts.push(`${points} points`);
    return parts.join(" · ");
  }

  function nearestStar(px, py) {
    let best = -1;
    let bestD2 = Infinity;
    const maxR = 28;
    const maxD2 = maxR * maxR;
    for (let i = 0; i < state.stars.length; i++) {
      const s = state.stars[i];
      const dx = s.x - px;
      const dy = s.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    if (bestD2 <= maxD2) return best;
    return null;
  }

  function currentLine() {
    if (state.lines.length === 0) state.lines.push([]);
    return state.lines[state.lines.length - 1];
  }

  function addPoint(i) {
    const line = currentLine();
    if (line.length && line[line.length - 1] === i) return;
    line.push(i);
    save();
    setMetaQuiet(statusLine());
  }

  function finishLine() {
    const line = currentLine();
    if (line.length === 0) return;
    state.lines.push([]);
    save();
    setToast("Line finished.");
    setMetaQuiet(statusLine());
  }

  function undo() {
    if (state.lines.length === 0) return;
    const line = currentLine();
    if (line.length > 0) {
      line.pop();
    } else if (state.lines.length > 1) {
      state.lines.pop();
      const prev = currentLine();
      if (prev.length) prev.pop();
    }
    while (state.lines.length && state.lines[state.lines.length - 1].length === 0 && state.lines.length > 1) {
      state.lines.pop();
    }
    save();
    setToast("Undone.");
    setMetaQuiet(statusLine());
  }

  function clearLines() {
    state.lines = [[]];
    save();
    setToast("Cleared.");
    setMetaQuiet(statusLine());
  }

  function newSky() {
    state.seed = (crypto?.getRandomValues?.(new Uint32Array(1))?.[0] ?? ((Math.random() * 2 ** 32) >>> 0)) >>> 0;
    state.lines = [[]];
    buildStarsFromSeed();
    rescaleStarsToSize();
    save();
    setToast("New sky.");
    setMetaQuiet(statusLine());
  }

  function lineColor(t, alpha = 1) {
    const a = clamp(alpha, 0, 1);
    const hue = 230 + Math.sin(t * 0.7) * 10;
    return `hsla(${hue}, 95%, 75%, ${a})`;
  }

  function starFill(heat, a) {
    const hue = 210 + heat * 110; // blue to pink
    return `hsla(${hue}, 95%, 80%, ${a})`;
  }

  function draw(t) {
    const { w, h } = state.size;
    ctx.clearRect(0, 0, w, h);

    // Soft fog
    const g = ctx.createRadialGradient(w * 0.25, h * 0.15, 0, w * 0.25, h * 0.15, Math.max(w, h));
    g.addColorStop(0, "rgba(120, 150, 255, 0.10)");
    g.addColorStop(0.6, "rgba(7, 9, 21, 0)");
    g.addColorStop(1, "rgba(7, 9, 21, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Lines
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const line of state.lines) {
      if (line.length < 2) continue;
      ctx.beginPath();
      for (let k = 0; k < line.length; k++) {
        const s = state.stars[line[k]];
        if (!s) continue;
        if (k === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      }
      ctx.strokeStyle = lineColor(t, 0.75);
      ctx.lineWidth = 2.2;
      ctx.shadowColor = lineColor(t, 0.9);
      ctx.shadowBlur = 12;
      ctx.stroke();
    }
    ctx.restore();

    // Stars
    ctx.save();
    for (let i = 0; i < state.stars.length; i++) {
      const s = state.stars[i];
      const tw = 0.55 + 0.45 * Math.sin(t * 2.2 + s.tw);
      const a = 0.35 + tw * 0.65;
      ctx.beginPath();
      ctx.fillStyle = starFill(s.heat, a);
      const rr = s.r * (0.85 + tw * 0.4);
      ctx.arc(s.x, s.y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Hover
    if (state.hover != null) {
      const s = state.stars[state.hover];
      if (s) {
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 1.2;
        ctx.shadowColor = "rgba(150,190,255,0.8)";
        ctx.shadowBlur = 14;
        ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Pointer preview line
    const active = currentLine();
    if (active.length) {
      const last = state.stars[active[active.length - 1]];
      if (last) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(state.pointer.x, state.pointer.y);
        ctx.strokeStyle = lineColor(t, 0.25);
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 8]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Toast overlay on canvas so it stays visible on small screens
    const now = performance.now();
    if (state.toast.text && now < state.toast.until) {
      ctx.save();
      ctx.font = "600 12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const pad = 10;
      const text = state.toast.text;
      const metrics = ctx.measureText(text);
      const boxW = Math.ceil(metrics.width + pad * 2);
      const boxH = 30;
      const x = Math.round(clamp(w - boxW - 14, 10, w - boxW - 10));
      const y = 14;
      ctx.fillStyle = "rgba(9, 11, 28, 0.62)";
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(233, 236, 255, 0.92)";
      ctx.fillText(text, x + pad, y + 8);
      ctx.restore();
    } else if (state.toast.text) {
      state.toast.text = "";
    }
  }

  function roundRect(context, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + rr, y);
    context.arcTo(x + w, y, x + w, y + h, rr);
    context.arcTo(x + w, y + h, x, y + h, rr);
    context.arcTo(x, y + h, x, y, rr);
    context.arcTo(x, y, x + w, y, rr);
    context.closePath();
  }

  function tick(now) {
    const t = (now - state.t0) / 1000;
    draw(t);
    requestAnimationFrame(tick);
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, rect.width);
    const y = clamp(e.clientY - rect.top, 0, rect.height);
    // state coordinates are in CSS pixels
    state.pointer.x = x;
    state.pointer.y = y;
    state.hover = nearestStar(x, y);
  }

  function onClick() {
    if (state.hover == null) {
      setToast("No star there.");
      return;
    }
    addPoint(state.hover);
  }

  function onKey(e) {
    if (e.repeat) return;
    const k = (e.key || "").toLowerCase();
    if (k === "n") {
      e.preventDefault();
      newSky();
    } else if (k === "z") {
      e.preventDefault();
      undo();
    } else if (k === "c") {
      e.preventDefault();
      clearLines();
    } else if (k === "f") {
      e.preventDefault();
      finishLine();
    }
  }

  function init() {
    const hadSave = load();
    buildStarsFromSeed();
    resize();
    if (state.lines.length === 0) state.lines = [[]];

    if (hadSave) setToast("Loaded your saved lines.");
    else setToast("Make a line. Keep it small.");

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("keydown", onKey);

    canvas.addEventListener("pointermove", onPointer, { passive: true });
    canvas.addEventListener("pointerdown", (e) => {
      state.pointer.down = true;
      onPointer(e);
    });
    canvas.addEventListener("pointerup", (e) => {
      state.pointer.down = false;
      onPointer(e);
      onClick();
    });

    btnNew?.addEventListener("click", newSky);
    btnFinish?.addEventListener("click", finishLine);
    btnUndo?.addEventListener("click", undo);
    btnClear?.addEventListener("click", clearLines);

    setMetaQuiet(statusLine());
    requestAnimationFrame(tick);
  }

  init();
})();
