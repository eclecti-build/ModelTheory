(() => {
  const $ = (id) => document.getElementById(id);

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const reseedBtn = $("reseedBtn");
  const unlockBtn = $("unlockBtn");
  const pauseBtn = $("pauseBtn");
  const statusText = $("statusText");
  const gridText = $("gridText");
  const paletteEl = $("palette");
  const fallback = $("fallback");

  const CATS = {
    q: "q",
    v: "v",
    n: "n",
    c: "c",
    e: "e",
    k: "k",
    b: "b",
  };

  const SYMBOLS = [
    { ch: "∀", cat: CATS.q, hue: 190, lab: "all" },
    { ch: "∃", cat: CATS.q, hue: 200, lab: "some" },
    { ch: "x", cat: CATS.v, hue: 60, lab: "x" },
    { ch: "y", cat: CATS.v, hue: 70, lab: "y" },
    { ch: "¬", cat: CATS.n, hue: 320, lab: "not" },
    { ch: "∧", cat: CATS.c, hue: 140, lab: "and" },
    { ch: "∨", cat: CATS.c, hue: 155, lab: "or" },
    { ch: "→", cat: CATS.c, hue: 170, lab: "then" },
    { ch: "=", cat: CATS.e, hue: 28, lab: "eq" },
    { ch: "c", cat: CATS.k, hue: 12, lab: "c" },
    { ch: "d", cat: CATS.k, hue: 18, lab: "d" },
    { ch: "⊥", cat: CATS.b, hue: 348, lab: "bot" },
  ];

  const state = {
    dpr: 1,
    w: 1,
    h: 1,
    cols: 0,
    rows: 0,
    cell: 26,
    ox: 0,
    oy: 0,
    grid: [],
    locks: Object.create(null),
    active: 0,
    running: true,
    workerOk: false,
    seed: (Math.random() * 1e9) | 0,
    lastSolveAt: 0,
    solveTimer: null,
    lastConflicts: null,
    lastStep: 0,
  };

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function setStatus(txt, ok) {
    statusText.textContent = txt;
    const dot = statusText.closest(".chip")?.querySelector(".dot");
    if (dot) {
      dot.classList.toggle("ok", !!ok);
      dot.classList.toggle("bad", !ok);
    }
  }

  function syncRunBtn() {
    pauseBtn.textContent = state.running ? "Pause" : "Run";
    pauseBtn.setAttribute("aria-pressed", String(state.running));
  }

  function buildPalette() {
    paletteEl.innerHTML = "";
    SYMBOLS.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.setAttribute("role", "listitem");
      b.setAttribute("aria-pressed", String(i === state.active));
      b.title = s.lab;
      b.innerHTML = `<span class="ch">${s.ch}</span><span class="lab">${s.lab}</span>`;
      b.addEventListener("click", () => {
        state.active = i;
        for (const el of paletteEl.querySelectorAll(".swatch")) {
          el.setAttribute("aria-pressed", String(el === b));
        }
      });
      paletteEl.appendChild(b);
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    const targetCell = clamp(Math.floor(Math.min(state.w, state.h) / 22), 18, 34);
    state.cell = targetCell;
    state.cols = clamp(Math.floor(state.w / state.cell) - 2, 12, 46);
    state.rows = clamp(Math.floor(state.h / state.cell) - 3, 10, 30);

    const gridW = state.cols * state.cell;
    const gridH = state.rows * state.cell;
    state.ox = Math.floor((state.w - gridW) / 2);
    state.oy = Math.floor((state.h - gridH) / 2);

    gridText.textContent = `${state.cols}×${state.rows}`;
    ensureGrid();
    scheduleSolve(0);
  }

  function ensureGrid() {
    const n = state.cols * state.rows;
    if (state.grid.length === n) return;
    state.grid = new Array(n);
    for (let i = 0; i < n; i++) state.grid[i] = (Math.random() * SYMBOLS.length) | 0;

    const nextLocks = Object.create(null);
    for (const k of Object.keys(state.locks)) {
      const i = k | 0;
      if (i >= 0 && i < n) nextLocks[i] = state.locks[k] | 0;
    }
    state.locks = nextLocks;
  }

  function posToIndex(px, py) {
    const x = Math.floor((px - state.ox) / state.cell);
    const y = Math.floor((py - state.oy) / state.cell);
    if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return -1;
    return y * state.cols + x;
  }

  function lockAt(i, sym) {
    if (i < 0 || i >= state.grid.length) return;
    state.locks[i] = sym | 0;
    state.grid[i] = sym | 0;
  }

  function unlockAt(i) {
    if (i < 0 || i >= state.grid.length) return;
    delete state.locks[i];
  }

  let worker = null;
  function initWorker() {
    try {
      worker = new Worker("./solver.worker.js");
      state.workerOk = true;
      fallback.hidden = true;

      worker.onmessage = (ev) => {
        const msg = ev.data || {};
        if (!msg || (msg.type !== "progress" && msg.type !== "state")) return;
        if (msg.cols !== state.cols || msg.rows !== state.rows) return;

        state.grid = msg.grid;
        state.lastConflicts = msg.conflicts;
        state.lastStep = msg.step;
        if (msg.done) {
          setStatus("Solved", true);
        } else {
          const c = typeof msg.conflicts === "number" ? msg.conflicts : null;
          setStatus(c === 0 ? "Solved" : `Solving, ${c ?? "?"} rough`, c === 0);
        }
        requestDraw();
      };

      worker.onerror = () => {
        state.workerOk = false;
        fallback.hidden = false;
        setStatus("Worker error", false);
      };
    } catch {
      state.workerOk = false;
      fallback.hidden = false;
      setStatus("No worker", false);
    }
  }

  function scheduleSolve(delayMs) {
    if (!state.running) return;
    if (!state.workerOk || !worker) return;

    if (state.solveTimer) clearTimeout(state.solveTimer);
    state.solveTimer = setTimeout(() => {
      state.solveTimer = null;
      solveNow();
    }, delayMs);
  }

  function solveNow() {
    if (!state.workerOk || !worker) return;
    if (!state.running) return;

    state.seed = (state.seed + 1) | 0;
    state.lastSolveAt = performance.now();
    setStatus("Solving", true);
    worker.postMessage({
      type: "solve",
      cols: state.cols,
      rows: state.rows,
      seed: state.seed,
      locks: state.locks,
    });
  }

  let drawing = false;
  let lastPaint = -1;

  function paintAtIndex(i, ev) {
    if (i < 0) return;
    if (i === lastPaint) return;
    lastPaint = i;

    if (ev.shiftKey) {
      unlockAt(i);
    } else {
      lockAt(i, state.active);
    }
    requestDraw();
    scheduleSolve(90);
  }

  function canvasPos(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    drawing = true;
    const p = canvasPos(ev);
    paintAtIndex(posToIndex(p.x, p.y), ev);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (!drawing) return;
    const p = canvasPos(ev);
    paintAtIndex(posToIndex(p.x, p.y), ev);
  });
  const stop = () => {
    drawing = false;
    lastPaint = -1;
  };
  canvas.addEventListener("pointerup", stop);
  canvas.addEventListener("pointercancel", stop);
  canvas.addEventListener("pointerleave", stop);

  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  reseedBtn.addEventListener("click", () => {
    state.seed = ((Math.random() * 1e9) | 0) ^ state.seed;
    scheduleSolve(0);
  });

  unlockBtn.addEventListener("click", () => {
    state.locks = Object.create(null);
    scheduleSolve(0);
    requestDraw();
  });

  pauseBtn.addEventListener("click", () => {
    state.running = !state.running;
    syncRunBtn();
    if (state.running) scheduleSolve(0);
    setStatus(state.running ? "Solving" : "Paused", true);
  });

  let raf = 0;
  function requestDraw() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw();
    });
  }

  function bg() {
    const g = ctx.createRadialGradient(state.w * 0.55, state.h * 0.35, 40, state.w * 0.55, state.h * 0.35, Math.max(state.w, state.h));
    g.addColorStop(0, "#0a1020");
    g.addColorStop(0.55, "#070a10");
    g.addColorStop(1, "#05070c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function draw() {
    bg();

    const t = performance.now() / 1000;
    const cell = state.cell;
    const ox = state.ox;
    const oy = state.oy;

    ctx.save();
    ctx.translate(ox, oy);

    ctx.strokeStyle = "rgba(120, 160, 220, .08)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= state.cols; x++) {
      const xx = x * cell + 0.5;
      ctx.beginPath();
      ctx.moveTo(xx, 0);
      ctx.lineTo(xx, state.rows * cell);
      ctx.stroke();
    }
    for (let y = 0; y <= state.rows; y++) {
      const yy = y * cell + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(state.cols * cell, yy);
      ctx.stroke();
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const fontPx = Math.max(14, Math.floor(cell * 0.62));
    ctx.font = `${fontPx}px ui-monospace, Menlo, Consolas, "Liberation Mono", monospace`;

    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        const i = y * state.cols + x;
        const sid = state.grid[i] ?? 0;
        const sym = SYMBOLS[sid] || SYMBOLS[0];

        const wob = 0.06 * Math.sin(t * 0.9 + x * 0.22 - y * 0.18);
        const l = 16 + 7 * (0.5 + 0.5 * Math.sin(t * 0.65 + x * 0.13 + y * 0.17));
        ctx.fillStyle = `hsl(${sym.hue}, 75%, ${l + wob * 8}%)`;
        ctx.fillRect(x * cell + 1, y * cell + 1, cell - 1, cell - 1);

        const k = Object.prototype.hasOwnProperty.call(state.locks, i);
        if (k) {
          ctx.strokeStyle = "rgba(105, 240, 200, .55)";
          ctx.lineWidth = 2;
          ctx.strokeRect(x * cell + 1.5, y * cell + 1.5, cell - 3, cell - 3);
          ctx.lineWidth = 1;
        }

        ctx.fillStyle = "rgba(231, 228, 222, .92)";
        ctx.fillText(sym.ch, x * cell + cell / 2, y * cell + cell / 2 + 0.5);
      }
    }

    ctx.restore();
  }

  buildPalette();
  syncRunBtn();
  setStatus("Ready", true);
  initWorker();

  resize();
  addEventListener("resize", resize, { passive: true });
  requestDraw();
  scheduleSolve(120);
})();

