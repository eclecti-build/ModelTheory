(() => {
  "use strict";

  const el = (id) => document.getElementById(id);

  const canvas = el("world");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    radius: el("radius"),
    radiusValue: el("radiusValue"),
    drift: el("drift"),
    snap: el("snap"),
    btnRandom: el("btnRandom"),
    btnClear: el("btnClear"),
    facts: el("facts"),
    sentences: el("sentences"),
    hint: el("hint"),
  };

  const STORE_KEY = "dx5-bv1:structure:v1";
  const MAX_POINTS = 48;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const makeId = () => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return `p_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
  };

  const state = {
    points: [],
    radius: 120,
    drift: true,
    snapEdges: false,
    selectedId: null,
    dragging: false,
    pointer: { x: 0, y: 0, down: false },
    view: { w: 300, h: 150, dpr: 1 },
    dirty: true,
    lastSaveAt: 0,
    lastPanelAt: 0,
  };

  function setHint(text) {
    ui.hint.textContent = text;
  }

  function seedRandom(count = 10) {
    const w = state.view.w;
    const h = state.view.h;
    const pad = Math.min(w, h) * 0.10;

    const pts = [];
    for (let i = 0; i < count; i++) {
      const x = lerp(pad, w - pad, Math.random());
      const y = lerp(pad, h - pad, Math.random());
      pts.push({ id: makeId(), x, y, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10 });
    }
    state.points = pts;
    state.selectedId = null;
    state.dirty = true;
  }

  function clearAll() {
    state.points = [];
    state.selectedId = null;
    state.dirty = true;
  }

  function saveSoon() {
    state.dirty = true;
  }

  function saveIfNeeded(now) {
    if (!state.dirty) return;
    if (now - state.lastSaveAt < 450) return;

    const payload = {
      radius: state.radius,
      drift: state.drift,
      snapEdges: state.snapEdges,
      points: state.points.map((p) => ({ id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy })),
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
      state.lastSaveAt = now;
      state.dirty = false;
    } catch {
      state.lastSaveAt = now;
      state.dirty = false;
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.points)) return false;

      state.radius = typeof data.radius === "number" ? clamp(data.radius, 30, 240) : state.radius;
      state.drift = typeof data.drift === "boolean" ? data.drift : state.drift;
      state.snapEdges = typeof data.snapEdges === "boolean" ? data.snapEdges : state.snapEdges;

      state.points = data.points
        .filter((p) => p && typeof p.x === "number" && typeof p.y === "number")
        .slice(0, MAX_POINTS)
        .map((p) => ({
          id: typeof p.id === "string" ? p.id : makeId(),
          x: p.x,
          y: p.y,
          vx: typeof p.vx === "number" ? p.vx : 0,
          vy: typeof p.vy === "number" ? p.vy : 0,
        }));

      return true;
    } catch {
      return false;
    }
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    state.view.w = Math.max(1, r.width);
    state.view.h = Math.max(1, r.height);
    state.view.dpr = dpr;

    canvas.width = Math.floor(state.view.w * dpr);
    canvas.height = Math.floor(state.view.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    state.points.forEach((p) => {
      p.x = clamp(p.x, 12, state.view.w - 12);
      p.y = clamp(p.y, 12, state.view.h - 12);
    });

    state.dirty = true;
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function findPointNear(x, y, maxD = 14) {
    const md2 = maxD * maxD;
    let best = null;
    let bestD2 = Infinity;
    for (const p of state.points) {
      const d2 = dist2(x, y, p.x, p.y);
      if (d2 <= md2 && d2 < bestD2) {
        best = p;
        bestD2 = d2;
      }
    }
    return best;
  }

  function addPointAt(x, y) {
    if (state.points.length >= MAX_POINTS) {
      setHint(`Point limit reached (${MAX_POINTS}). Remove some points to add more.`);
      return;
    }
    const p = { id: makeId(), x, y, vx: 0, vy: 0 };
    state.points.push(p);
    state.selectedId = p.id;
    saveSoon();
    setHint("Added a point. Drag it to move. Press Delete to remove the selected point.");
  }

  function removeSelected() {
    const id = state.selectedId;
    if (!id) return;
    const before = state.points.length;
    state.points = state.points.filter((p) => p.id !== id);
    state.selectedId = null;
    if (state.points.length !== before) {
      saveSoon();
      setHint("Removed the selected point.");
    }
  }

  function pointerToLocal(ev) {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);

    const { x, y } = pointerToLocal(ev);
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.down = true;

    const p = findPointNear(x, y, 16);
    if (p) {
      state.selectedId = p.id;
      state.dragging = true;
      p.vx = 0;
      p.vy = 0;
      saveSoon();
      setHint("Selected a point. Drag to move. Press Delete to remove it.");
    } else {
      addPointAt(x, y);
    }
  });

  canvas.addEventListener("pointermove", (ev) => {
    const { x, y } = pointerToLocal(ev);
    state.pointer.x = x;
    state.pointer.y = y;

    if (!state.pointer.down) return;
    if (!state.dragging) return;

    const p = state.points.find((q) => q.id === state.selectedId);
    if (!p) return;

    p.x = clamp(x, 12, state.view.w - 12);
    p.y = clamp(y, 12, state.view.h - 12);
    p.vx = 0;
    p.vy = 0;
    saveSoon();
  });

  canvas.addEventListener("pointerup", (ev) => {
    state.pointer.down = false;
    state.dragging = false;
    canvas.releasePointerCapture(ev.pointerId);
  });

  canvas.addEventListener("pointercancel", (ev) => {
    state.pointer.down = false;
    state.dragging = false;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Delete" || ev.key === "Backspace") {
      ev.preventDefault();
      removeSelected();
      return;
    }
    if (ev.key === "Escape") {
      state.selectedId = null;
      setHint("Selection cleared.");
      return;
    }
    if (ev.key.toLowerCase() === "r") {
      seedRandom(10);
      saveSoon();
      setHint("Randomized.");
      return;
    }
  });

  function syncControls() {
    ui.radius.value = String(Math.round(state.radius));
    ui.radiusValue.textContent = String(Math.round(state.radius));
    ui.drift.checked = state.drift;
    ui.snap.checked = state.snapEdges;
  }

  ui.radius.addEventListener("input", () => {
    state.radius = clamp(Number(ui.radius.value || 120), 30, 240);
    ui.radiusValue.textContent = String(Math.round(state.radius));
    saveSoon();
  });

  ui.drift.addEventListener("change", () => {
    state.drift = !!ui.drift.checked;
    saveSoon();
    setHint(state.drift ? "Drift on." : "Drift off.");
  });

  ui.snap.addEventListener("change", () => {
    state.snapEdges = !!ui.snap.checked;
    saveSoon();
  });

  ui.btnRandom.addEventListener("click", () => {
    seedRandom(10);
    saveSoon();
    setHint("Randomized.");
  });

  ui.btnClear.addEventListener("click", () => {
    clearAll();
    saveSoon();
    setHint("Cleared.");
  });

  function analyze() {
    const pts = state.points;
    const n = pts.length;
    const r2 = state.radius * state.radius;

    const adj = new Uint8Array(n * n);
    let m = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (dist2(pts[i].x, pts[i].y, pts[j].x, pts[j].y) <= r2) {
          adj[i * n + j] = 1;
          adj[j * n + i] = 1;
          m++;
        }
      }
    }

    const deg = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let d = 0;
      for (let j = 0; j < n; j++) d += adj[i * n + j];
      deg[i] = d;
    }

    let isolated = 0;
    let maxDeg = 0;
    for (let i = 0; i < n; i++) {
      if (deg[i] === 0) isolated++;
      if (deg[i] > maxDeg) maxDeg = deg[i];
    }

    const complete = n <= 1 ? true : m === (n * (n - 1)) / 2;
    const existsUniversal = n === 0 ? false : deg.some((d) => d === n - 1);
    const forAllHasNeighbor = n <= 1 ? false : deg.every((d) => d > 0);

    let existsNonEdge = false;
    if (n >= 2 && !complete) existsNonEdge = true;

    let triangle = false;
    if (n >= 3) {
      for (let i = 0; i < n && !triangle; i++) {
        for (let j = i + 1; j < n && !triangle; j++) {
          if (!adj[i * n + j]) continue;
          for (let k = j + 1; k < n; k++) {
            if (adj[i * n + k] && adj[j * n + k]) {
              triangle = true;
              break;
            }
          }
        }
      }
    }

    let components = 0;
    let connected = n <= 1 ? true : false;
    if (n >= 1) {
      const seen = new Uint8Array(n);
      const q = [];
      for (let s = 0; s < n; s++) {
        if (seen[s]) continue;
        components++;
        seen[s] = 1;
        q.length = 0;
        q.push(s);
        while (q.length) {
          const v = q.pop();
          for (let u = 0; u < n; u++) {
            if (!adj[v * n + u]) continue;
            if (seen[u]) continue;
            seen[u] = 1;
            q.push(u);
          }
        }
      }
      connected = components === 1;
    }

    return {
      n,
      m,
      isolated,
      maxDeg,
      components,
      connected,
      complete,
      existsUniversal,
      forAllHasNeighbor,
      triangle,
      existsNonEdge,
    };
  }

  function renderList(target, items) {
    target.textContent = "";
    for (const it of items) {
      const li = document.createElement("li");
      li.className = "item";

      const t = document.createElement("div");
      t.className = "t";
      t.textContent = it.text;

      const b = document.createElement("div");
      b.className = "badge";
      b.textContent = it.badge;

      if (it.kind === "good") b.classList.add("good");
      if (it.kind === "bad") b.classList.add("bad");

      li.appendChild(t);
      li.appendChild(b);
      target.appendChild(li);
    }
  }

  function updatePanel(now) {
    if (now - state.lastPanelAt < 110) return;
    state.lastPanelAt = now;

    const a = analyze();

    const facts = [
      { text: "Points", badge: String(a.n) },
      { text: "Links", badge: String(a.m) },
      { text: "Isolated points", badge: String(a.isolated) },
      { text: "Max degree", badge: String(a.maxDeg) },
      { text: "Components", badge: String(a.components) },
    ];

    const ok = (v) => (v ? { badge: "true", kind: "good" } : { badge: "false", kind: "bad" });

    const sentences = [
      { text: "There is a point linked to every other point.", ...ok(a.existsUniversal) },
      { text: "Every point has a link to a different point.", ...ok(a.forAllHasNeighbor) },
      { text: "There are three points that form a triangle.", ...ok(a.triangle) },
      { text: "Every two different points are linked.", ...ok(a.complete) },
      { text: "The structure is connected.", ...ok(a.connected) },
      { text: "There are two different points with no link between them.", ...ok(a.existsNonEdge) },
    ];

    renderList(ui.facts, facts);
    renderList(ui.sentences, sentences);
  }

  function drawGrid(w, h) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#070A12";
    ctx.fillRect(0, 0, w, h);

    const s = 24;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.beginPath();
    for (let x = (w % s) * 0.5; x < w; x += s) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = (h % s) * 0.5; y < h; y += s) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function stepPhysics(dt) {
    const pts = state.points;
    const n = pts.length;
    if (!state.drift || n === 0) {
      for (const p of pts) {
        p.vx *= Math.pow(0.02, dt);
        p.vy *= Math.pow(0.02, dt);
      }
      return;
    }

    const w = state.view.w;
    const h = state.view.h;
    const cx = w * 0.5;
    const cy = h * 0.5;

    const repulse = 2400;
    const centerPull = 0.65;
    const damp = Math.pow(0.14, dt);
    const pointerPull = state.pointer.down && !state.dragging ? 14 : 0;

    for (let i = 0; i < n; i++) {
      const a = pts[i];
      let fx = 0;
      let fy = 0;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = pts[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 24;
        const inv = 1 / d2;
        fx += dx * inv;
        fy += dy * inv;
      }

      fx *= repulse;
      fy *= repulse;

      fx += (cx - a.x) * centerPull;
      fy += (cy - a.y) * centerPull;

      if (pointerPull) {
        fx += (state.pointer.x - a.x) * pointerPull;
        fy += (state.pointer.y - a.y) * pointerPull;
      }

      a.vx = (a.vx + fx * dt) * damp;
      a.vy = (a.vy + fy * dt) * damp;
    }
  }

  function integrate(dt) {
    const pts = state.points;
    const w = state.view.w;
    const h = state.view.h;
    const pad = 12;

    for (const p of pts) {
      if (state.dragging && p.id === state.selectedId) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < pad) {
        p.x = pad;
        p.vx *= -0.35;
      } else if (p.x > w - pad) {
        p.x = w - pad;
        p.vx *= -0.35;
      }

      if (p.y < pad) {
        p.y = pad;
        p.vy *= -0.35;
      } else if (p.y > h - pad) {
        p.y = h - pad;
        p.vy *= -0.35;
      }
    }
  }

  function drawWorld() {
    const w = state.view.w;
    const h = state.view.h;
    drawGrid(w, h);

    const pts = state.points;
    const n = pts.length;
    const r2 = state.radius * state.radius;

    // edges
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = 1.2;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = pts[i];
        const b = pts[j];
        const d2 = dist2(a.x, a.y, b.x, b.y);
        if (d2 > r2) continue;

        let alpha = 0.24;
        if (!state.snapEdges) {
          const d = Math.sqrt(d2);
          alpha = clamp(1 - d / state.radius, 0, 1);
          alpha = 0.10 + alpha * 0.36;
        }

        ctx.strokeStyle = `rgba(160,200,255,${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // radius ring for selected point
    const sp = pts.find((p) => p.id === state.selectedId);
    if (sp) {
      ctx.save();
      ctx.strokeStyle = "rgba(160,200,255,0.20)";
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, state.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // points
    for (const p of pts) {
      const selected = p.id === state.selectedId;

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, selected ? 8.2 : 6.2, 0, Math.PI * 2);
      ctx.fillStyle = selected ? "rgba(95,190,255,0.98)" : "rgba(235,245,255,0.92)";
      ctx.fill();

      ctx.lineWidth = selected ? 2 : 1.2;
      ctx.strokeStyle = selected ? "rgba(255,255,255,0.70)" : "rgba(255,255,255,0.32)";
      ctx.stroke();

      ctx.restore();
    }
  }

  let lastT = performance.now();
  function frame(t) {
    const dt = clamp((t - lastT) / 1000, 0.001, 0.033);
    lastT = t;

    stepPhysics(dt);
    integrate(dt);
    drawWorld();
    updatePanel(t);
    saveIfNeeded(t);

    requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  window.addEventListener("resize", resize);

  resize();
  const had = load();
  syncControls();
  if (!had) seedRandom(10);

  setHint("Click to add a point. Drag to move. Press Delete to remove the selected point. Press R to randomize.");
  requestAnimationFrame(frame);
})();
