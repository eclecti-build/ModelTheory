(() => {
  "use strict";

  const MAX_N = 12;
  const STORAGE_KEY = "mt-eg9-fwo-structure-v1";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const chipMode = document.getElementById("chipMode");
  const chipHint = document.getElementById("chipHint");
  const statsEl = document.getElementById("stats");
  const formulasEl = document.getElementById("formulas");

  const btnAdd = document.getElementById("btnAdd");
  const btnClear = document.getElementById("btnClear");
  const btnRandom = document.getElementById("btnRandom");
  const btnHelp = document.getElementById("btnHelp");
  const btnExport = document.getElementById("btnExport");
  const btnCopy = document.getElementById("btnCopy");

  const togglePaintP = document.getElementById("togglePaintP");
  const toggleKeepSource = document.getElementById("toggleKeepSource");

  const exportBox = document.getElementById("exportBox");

  const helpModal = document.getElementById("helpModal");
  const helpBackdrop = document.getElementById("helpBackdrop");
  const btnCloseHelp = document.getElementById("btnCloseHelp");

  const state = {
    elements: /** @type {{id:number, x:number, y:number, p:boolean}[]} */ ([]),
    rel: new Set(), // keys "a|b" on indices, not ids
    source: /** @type {number | null} */ (null), // index in elements
    pointer: {
      id: /** @type {number | null} */ (null),
      downX: 0,
      downY: 0,
      lastX: 0,
      lastY: 0,
      downIndex: /** @type {number | null} */ (null),
      draggingIndex: /** @type {number | null} */ (null),
      dragOffsetX: 0,
      dragOffsetY: 0,
      moved: false,
      isPrimary: false,
    },
    viewport: { w: 0, h: 0, dpr: 1 },
    nextId: 1,
    dirty: true,
    saveTimer: /** @type {number | null} */ (null),
    hintTimer: /** @type {number | null} */ (null),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);

  function key(a, b) {
    return `${a}|${b}`;
  }

  function hasR(a, b) {
    return state.rel.has(key(a, b));
  }

  function setR(a, b, on) {
    const k = key(a, b);
    if (on) state.rel.add(k);
    else state.rel.delete(k);
  }

  function toggleR(a, b) {
    setR(a, b, !hasR(a, b));
  }

  function setHint(msg, ms = 1400) {
    chipHint.textContent = msg;
    if (state.hintTimer !== null) window.clearTimeout(state.hintTimer);
    state.hintTimer = window.setTimeout(() => {
      chipHint.textContent = "Click empty space to add. Drag to move.";
      state.hintTimer = null;
    }, ms);
  }

  function quantForall(n, pred) {
    for (let x = 0; x < n; x++) if (!pred(x)) return false;
    return true;
  }

  function quantExists(n, pred) {
    for (let x = 0; x < n; x++) if (pred(x)) return true;
    return false;
  }

  function quantExists2(n, pred) {
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (pred(x, y)) return true;
      }
    }
    return false;
  }

  const FORMULAS = [
    {
      name: "Total out",
      body: "∀x ∃y R(x,y)",
      eval: (m) => quantForall(m.n, (x) => quantExists(m.n, (y) => m.R(x, y))),
    },
    {
      name: "Total in",
      body: "∀x ∃y R(y,x)",
      eval: (m) => quantForall(m.n, (x) => quantExists(m.n, (y) => m.R(y, x))),
    },
    {
      name: "Universal source",
      body: "∃x ∀y R(x,y)",
      eval: (m) => quantExists(m.n, (x) => quantForall(m.n, (y) => m.R(x, y))),
    },
    {
      name: "Some P",
      body: "∃x P(x)",
      eval: (m) => quantExists(m.n, (x) => m.P(x)),
    },
    {
      name: "P flows",
      body: "∀x (P(x) → ∃y (R(x,y) ∧ P(y)))",
      eval: (m) =>
        quantForall(m.n, (x) => !m.P(x) || quantExists(m.n, (y) => m.R(x, y) && m.P(y))),
    },
    {
      name: "Two-cycle",
      body: "∃x∃y (x≠y ∧ R(x,y) ∧ R(y,x))",
      eval: (m) => quantExists2(m.n, (x, y) => x !== y && m.R(x, y) && m.R(y, x)),
    },
    {
      name: "No mutual edges",
      body: "∀x∀y ((R(x,y) ∧ R(y,x)) → x=y)",
      eval: (m) =>
        quantForall(m.n, (x) => quantForall(m.n, (y) => !(m.R(x, y) && m.R(y, x)) || x === y)),
    },
    {
      name: "Incoming is P",
      body: "∃x ∀y (R(y,x) ↔ P(y))",
      eval: (m) =>
        quantExists(m.n, (x) => quantForall(m.n, (y) => m.R(y, x) === m.P(y))),
    },
    {
      name: "Irreflexive",
      body: "∀x ¬R(x,x)",
      eval: (m) => quantForall(m.n, (x) => !m.R(x, x)),
    },
  ];

  function updateFormulaList() {
    const m = {
      n: state.elements.length,
      R: (a, b) => hasR(a, b),
      P: (a) => !!state.elements[a]?.p,
    };

    const frag = document.createDocumentFragment();
    for (const f of FORMULAS) {
      const ok = f.eval(m);
      const li = document.createElement("li");
      li.className = "formula";

      const pill = document.createElement("span");
      pill.className = `pill ${ok ? "pill--t" : "pill--f"}`;
      pill.title = ok ? "true" : "false";

      const text = document.createElement("div");
      text.className = "fText";
      const name = document.createElement("span");
      name.className = "fName";
      name.textContent = f.name;
      const body = document.createElement("span");
      body.className = "fBody";
      body.textContent = f.body;

      text.appendChild(name);
      text.appendChild(body);
      li.appendChild(pill);
      li.appendChild(text);
      frag.appendChild(li);
    }
    formulasEl.replaceChildren(frag);
  }

  function updateStats() {
    const n = state.elements.length;
    const e = state.rel.size;
    const denom = n * n;
    const density = denom === 0 ? 0 : e / denom;
    const pCount = state.elements.reduce((acc, el) => acc + (el.p ? 1 : 0), 0);

    const lines = [
      `Elements: ${n} (max ${MAX_N})`,
      `Edges in R: ${e} (density ${(density * 100).toFixed(1)}%)`,
      `P true on: ${pCount}`,
      state.source === null ? "Selected source: none" : `Selected source: ${state.source + 1}`,
    ];
    statsEl.textContent = lines.join("\n");

    if (state.source === null) chipMode.textContent = "Mode: edges";
    else chipMode.textContent = `Mode: edges (source ${state.source + 1})`;
  }

  function markDirty() {
    state.dirty = true;
    scheduleSave();
  }

  function scheduleSave() {
    if (state.saveTimer !== null) window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(() => {
      state.saveTimer = null;
      saveToStorage();
    }, 250);
  }

  function snapshot() {
    const { w, h } = state.viewport;
    const safeW = Math.max(1, w);
    const safeH = Math.max(1, h);
    return {
      v: 1,
      elements: state.elements.map((el) => ({
        x: clamp(el.x / safeW, 0, 1),
        y: clamp(el.y / safeH, 0, 1),
        p: !!el.p,
      })),
      rel: Array.from(state.rel).map((k) => k.split("|").map((s) => Number(s))),
    };
  }

  function saveToStorage() {
    try {
      const data = snapshot();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage failures
    }
  }

  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1 || !Array.isArray(data.elements) || !Array.isArray(data.rel)) return false;

      const { w, h } = state.viewport;
      state.elements = data.elements.slice(0, MAX_N).map((el) => ({
        id: state.nextId++,
        x: clamp(el.x, 0, 1) * w,
        y: clamp(el.y, 0, 1) * h,
        p: !!el.p,
      }));

      state.rel = new Set();
      const n = state.elements.length;
      for (const pair of data.rel) {
        if (!Array.isArray(pair) || pair.length !== 2) continue;
        const a = Number(pair[0]);
        const b = Number(pair[1]);
        if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= 0 && a < n && b < n) {
          state.rel.add(key(a, b));
        }
      }
      state.source = null;
      return true;
    } catch {
      return false;
    }
  }

  function seed() {
    const n = 6;
    const { w, h } = state.viewport;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.28;
    state.elements = [];
    state.rel = new Set();
    state.source = null;

    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      state.elements.push({
        id: state.nextId++,
        x: cx + Math.cos(t) * r + rand(-8, 8),
        y: cy + Math.sin(t) * r + rand(-8, 8),
        p: i % 3 === 0,
      });
    }

    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (Math.random() < 0.18) state.rel.add(key(a, b));
      }
    }
  }

  function addElement(atX, atY) {
    if (state.elements.length >= MAX_N) {
      setHint(`Max is ${MAX_N}. Clear to start over.`, 1600);
      return;
    }
    const { w, h } = state.viewport;
    const x = typeof atX === "number" ? atX : rand(w * 0.2, w * 0.8);
    const y = typeof atY === "number" ? atY : rand(h * 0.2, h * 0.8);
    state.elements.push({ id: state.nextId++, x, y, p: false });
    markDirty();
  }

  function clearAll() {
    state.elements = [];
    state.rel = new Set();
    state.source = null;
    markDirty();
  }

  function randomizeAll() {
    const n = state.elements.length;
    const { w, h } = state.viewport;
    for (let i = 0; i < n; i++) {
      state.elements[i].x = rand(w * 0.12, w * 0.88);
      state.elements[i].y = rand(h * 0.12, h * 0.88);
      state.elements[i].p = Math.random() < 0.28;
    }
    state.rel = new Set();
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (Math.random() < 0.20) state.rel.add(key(a, b));
      }
    }
    state.source = null;
    markDirty();
  }

  function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    state.viewport = { w, h, dpr };
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.dirty = true;
  }

  function nodeAt(x, y) {
    const r = 16;
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const el = state.elements[i];
      const dx = x - el.x;
      const dy = y - el.y;
      if (dx * dx + dy * dy <= r * r) return i;
    }
    return null;
  }

  function drawArrow(ax, ay, bx, by, color, width = 1.4) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const pad = 18;
    const startX = ax + ux * pad;
    const startY = ay + uy * pad;
    const endX = bx - ux * pad;
    const endY = by - uy * pad;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    const ah = 7;
    const angle = Math.atan2(endY - startY, endX - startX);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX - Math.cos(angle - 0.45) * ah, endY - Math.sin(angle - 0.45) * ah);
    ctx.lineTo(endX - Math.cos(angle + 0.45) * ah, endY - Math.sin(angle + 0.45) * ah);
    ctx.closePath();
    ctx.fill();
  }

  function drawLoop(x, y, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x + 16, y - 12, 10, 0.1, Math.PI * 2 - 0.7);
    ctx.stroke();

    // arrow head for loop
    const ex = x + 16 + Math.cos(0.1) * 10;
    const ey = y - 12 + Math.sin(0.1) * 10;
    const angle = 0.1 + Math.PI / 2;
    const ah = 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(angle - 0.55) * ah, ey - Math.sin(angle - 0.55) * ah);
    ctx.lineTo(ex - Math.cos(angle + 0.55) * ah, ey - Math.sin(angle + 0.55) * ah);
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    requestAnimationFrame(draw);
    if (!state.dirty) return;
    state.dirty = false;

    const { w, h } = state.viewport;

    // background
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#0b1020");
    g.addColorStop(1, "#070a14");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // subtle haze
    const haze = ctx.createRadialGradient(w * 0.25, h * 0.1, 10, w * 0.25, h * 0.1, Math.max(w, h));
    haze.addColorStop(0, "rgba(109,240,207,0.10)");
    haze.addColorStop(0.6, "rgba(135,125,255,0.07)");
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    // edges
    const edgeColor = "rgba(233,238,252,0.35)";
    const edgeHot = "rgba(135,125,255,0.62)";
    const n = state.elements.length;
    for (const k of state.rel) {
      const parts = k.split("|");
      const a = Number(parts[0]);
      const b = Number(parts[1]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      if (a < 0 || b < 0 || a >= n || b >= n) continue;

      const A = state.elements[a];
      const B = state.elements[b];
      const color = state.source === a ? edgeHot : edgeColor;
      if (a === b) {
        drawLoop(A.x, A.y, color);
      } else {
        drawArrow(A.x, A.y, B.x, B.y, color, state.source === a ? 1.7 : 1.3);
      }
    }

    // nodes
    for (let i = 0; i < state.elements.length; i++) {
      const el = state.elements[i];
      const isSource = state.source === i;
      const r = 14;

      // glow
      ctx.beginPath();
      ctx.arc(el.x, el.y, r + 7, 0, Math.PI * 2);
      ctx.fillStyle = el.p ? "rgba(109,240,207,0.10)" : "rgba(233,238,252,0.06)";
      ctx.fill();

      // body
      ctx.beginPath();
      ctx.arc(el.x, el.y, r, 0, Math.PI * 2);
      ctx.fillStyle = el.p ? "rgba(109,240,207,0.88)" : "rgba(233,238,252,0.42)";
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = isSource ? "rgba(135,125,255,0.90)" : "rgba(255,255,255,0.10)";
      ctx.stroke();

      // label
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = el.p ? "rgba(8, 10, 20, 0.95)" : "rgba(8, 10, 20, 0.95)";
      ctx.fillText(String(i + 1), el.x, el.y + 0.5);
    }
  }

  function uiSync() {
    updateFormulaList();
    updateStats();
    state.dirty = true;
  }

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top,
    };
  }

  function onPointerDown(ev) {
    if (!ev.isPrimary) return;
    canvas.setPointerCapture(ev.pointerId);
    const { x, y } = pointerPos(ev);
    const idx = nodeAt(x, y);

    state.pointer.id = ev.pointerId;
    state.pointer.isPrimary = true;
    state.pointer.downX = x;
    state.pointer.downY = y;
    state.pointer.lastX = x;
    state.pointer.lastY = y;
    state.pointer.downIndex = idx;
    state.pointer.draggingIndex = null;
    state.pointer.moved = false;

    if (idx !== null) {
      const el = state.elements[idx];
      state.pointer.dragOffsetX = x - el.x;
      state.pointer.dragOffsetY = y - el.y;
    }
  }

  function onPointerMove(ev) {
    if (state.pointer.id !== ev.pointerId) return;
    const { x, y } = pointerPos(ev);
    state.pointer.lastX = x;
    state.pointer.lastY = y;

    const dx = x - state.pointer.downX;
    const dy = y - state.pointer.downY;
    const dist2 = dx * dx + dy * dy;
    if (dist2 > 16) state.pointer.moved = true;

    const idx = state.pointer.downIndex;
    if (idx !== null) {
      if (state.pointer.moved && state.pointer.draggingIndex === null) state.pointer.draggingIndex = idx;
      if (state.pointer.draggingIndex !== null) {
        const el = state.elements[state.pointer.draggingIndex];
        el.x = clamp(x - state.pointer.dragOffsetX, 18, state.viewport.w - 18);
        el.y = clamp(y - state.pointer.dragOffsetY, 18, state.viewport.h - 18);
        state.dirty = true;
        scheduleSave();
      }
    }
  }

  function toggleP(idx) {
    state.elements[idx].p = !state.elements[idx].p;
    markDirty();
  }

  function onPointerUp(ev) {
    if (state.pointer.id !== ev.pointerId) return;
    const { x, y } = pointerPos(ev);
    const idx = state.pointer.downIndex;
    const moved = state.pointer.moved;
    const dragging = state.pointer.draggingIndex !== null;

    state.pointer.id = null;
    state.pointer.downIndex = null;
    state.pointer.draggingIndex = null;

    if (idx === null) {
      if (!moved) addElement(x, y);
      uiSync();
      return;
    }

    if (dragging) {
      uiSync();
      return;
    }

    const paintP = !!togglePaintP.checked;
    if (ev.altKey || paintP) {
      toggleP(idx);
      uiSync();
      return;
    }

    if (state.source === null) {
      state.source = idx;
      setHint(`Selected ${idx + 1}. Click a target to toggle an arrow.`, 1400);
      uiSync();
      return;
    }

    const src = state.source;
    toggleR(src, idx);
    setHint(hasR(src, idx) ? "Edge added." : "Edge removed.", 950);
    if (!toggleKeepSource.checked) state.source = null;
    uiSync();
  }

  function onKeyDown(ev) {
    if (ev.key === "Escape") {
      if (state.source !== null) {
        state.source = null;
        uiSync();
        setHint("Selection cleared.", 900);
      }
      closeHelp();
      return;
    }
    if (ev.key === "a" || ev.key === "A") {
      addElement();
      uiSync();
      return;
    }
    if (ev.key === "c" || ev.key === "C") {
      clearAll();
      uiSync();
      return;
    }
    if (ev.key === "r" || ev.key === "R") {
      randomizeAll();
      uiSync();
      return;
    }
    if (ev.key === "h" || ev.key === "H" || ev.key === "?") {
      openHelp();
    }
  }

  function exportJSON() {
    const data = snapshot();
    const txt = JSON.stringify(data, null, 2);
    exportBox.value = txt;
    exportBox.focus();
    exportBox.select();
    setHint("JSON generated below.", 1200);
  }

  async function copyExport() {
    const txt = exportBox.value.trim();
    if (!txt) {
      setHint("Generate JSON first.", 1200);
      return;
    }
    try {
      await navigator.clipboard.writeText(txt);
      setHint("Copied.", 1000);
    } catch {
      exportBox.focus();
      exportBox.select();
      setHint("Copy failed. Use Ctrl+C.", 1500);
    }
  }

  function openHelp() {
    helpModal.setAttribute("aria-hidden", "false");
    btnCloseHelp.focus();
  }

  function closeHelp() {
    if (helpModal.getAttribute("aria-hidden") === "false") {
      helpModal.setAttribute("aria-hidden", "true");
      btnHelp.focus();
    }
  }

  function bindUI() {
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", () => {
      setCanvasSize();
      uiSync();
    });

    btnAdd.addEventListener("click", () => {
      addElement();
      uiSync();
    });

    btnClear.addEventListener("click", () => {
      clearAll();
      uiSync();
      setHint("Cleared.", 900);
    });

    btnRandom.addEventListener("click", () => {
      if (state.elements.length === 0) seed();
      else randomizeAll();
      uiSync();
      setHint("Randomized.", 1000);
    });

    btnHelp.addEventListener("click", openHelp);
    helpBackdrop.addEventListener("click", closeHelp);
    btnCloseHelp.addEventListener("click", closeHelp);

    btnExport.addEventListener("click", exportJSON);
    btnCopy.addEventListener("click", copyExport);

    exportBox.addEventListener("input", () => {
      // user edits are fine
    });
  }

  function init() {
    setCanvasSize();
    bindUI();

    const ok = loadFromStorage();
    if (!ok) seed();

    uiSync();
    requestAnimationFrame(draw);
  }

  init();
})();
