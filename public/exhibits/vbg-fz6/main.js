(() => {
  const $ = (id) => document.getElementById(id);

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const panel = document.querySelector(".panel");

  const ui = {
    n: $("n"),
    nVal: $("nVal"),
    triangleFree: $("triangleFree"),
    squareFree: $("squareFree"),
    connected: $("connected"),
    regular: $("regular"),
    kRow: $("kRow"),
    k: $("k"),
    kVal: $("kVal"),
    toggleRun: $("toggleRun"),
    shake: $("shake"),
    newSeed: $("newSeed"),
    freeze: $("freeze"),
    clearSaved: $("clearSaved"),
    listen: $("listen"),
    score: $("score"),
    tri: $("tri"),
    sq: $("sq"),
    deg: $("deg"),
    cmp: $("cmp"),
    step: $("step"),
    hint: $("hint"),
    mixSection: $("mixSection"),
    mix: $("mix"),
    mixVal: $("mixVal"),
    pickA: $("pickA"),
    pickB: $("pickB"),
    blendView: $("blendView"),
  };

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    layout: null,
    solver: {
      n: parseInt(ui.n.value, 10),
      edges: null,
      score: null,
      breakdown: null,
      step: 0,
      seed: 0,
      running: true,
      temp: 0.7,
    },
    saved: [],
    worker: null,
    hasWorker: true,
    audio: null,
    lastWitnessPulseAt: 0,
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function edgeCount(n) {
    return (n * (n - 1)) / 2;
  }

  function idxOf(i, j, n) {
    if (i === j) return -1;
    if (i > j) {
      const t = i;
      i = j;
      j = t;
    }
    const base = (i * (2 * n - i - 1)) / 2;
    return base + (j - i - 1);
  }

  function getEdge(edges, i, j, n) {
    if (!edges) return 0;
    if (i === j) return 0;
    const idx = idxOf(i, j, n);
    return edges[idx] ? 1 : 0;
  }

  function computeDegrees(edges, n) {
    const deg = new Int16Array(n);
    let k = 0;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        if (edges[k++]) {
          deg[i]++;
          deg[j]++;
        }
      }
    }
    return deg;
  }

  function xorshift32(x) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  }

  function mixEdges(edgesA, edgesB, mix) {
    const m = clamp(mix, 0, 1);
    const out = new Uint8Array(edgesA.length);
    for (let i = 0; i < out.length; i++) {
      let h = (i * 2654435761) >>> 0;
      h = xorshift32(h ^ 0x9e3779b9);
      const u = h / 4294967296;
      out[i] = u < m ? edgesB[i] : edgesA[i];
    }
    return out;
  }

  function fmt(num) {
    if (num === null || num === undefined) return "...";
    return String(num);
  }

  function ensureAudio() {
    if (state.audio) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      ui.hint.textContent = state.hasWorker
        ? "Working in a background thread. Sound is unavailable here."
        : "Sound is unavailable here.";
      return;
    }
    const ac = new AudioCtx();
    const master = ac.createGain();
    master.gain.value = 0.0001;
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1100;
    master.connect(filter);
    filter.connect(ac.destination);

    const oscs = [];
    for (let i = 0; i < 3; i++) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = i === 0 ? "sine" : i === 1 ? "triangle" : "sine";
      g.gain.value = i === 0 ? 0.12 : 0.06;
      o.connect(g).connect(master);
      o.start();
      oscs.push({ o, g });
    }
    state.audio = { ac, master, filter, oscs, on: true };
    ac.resume().catch(() => {});
    master.gain.setTargetAtTime(0.28, ac.currentTime, 0.05);
    ui.listen.textContent = "Mute";
  }

  function setAudioOn(on) {
    if (!state.audio) return;
    state.audio.on = on;
    const { ac, master } = state.audio;
    master.gain.setTargetAtTime(on ? 0.28 : 0.0001, ac.currentTime, 0.05);
    ui.listen.textContent = on ? "Mute" : "Listen";
  }

  function updateAudio(activeEdges, n) {
    if (!state.audio || !state.audio.on) return;
    const { ac, oscs, filter } = state.audio;
    const score = state.solver.score ?? 999;
    const deg = activeEdges ? computeDegrees(activeEdges, n) : null;
    let mean = 0;
    let varr = 0;
    if (deg) {
      for (let i = 0; i < deg.length; i++) mean += deg[i];
      mean /= deg.length;
      for (let i = 0; i < deg.length; i++) varr += (deg[i] - mean) * (deg[i] - mean);
      varr /= deg.length;
    }
    const rough = clamp(Math.log(1 + score) / 6, 0, 1);
    const base = 95 + 18 * (n - 6) + 22 * (deg ? Math.sqrt(varr) : 0);
    const det = 1 + 0.008 * (rough * 80);

    const ratios = score === 0 ? [1, 5 / 4, 3 / 2] : [1, 1.26 * det, 1.49 / det];
    oscs[0].o.frequency.setTargetAtTime(base * ratios[0], ac.currentTime, 0.04);
    oscs[1].o.frequency.setTargetAtTime(base * ratios[1], ac.currentTime, 0.05);
    oscs[2].o.frequency.setTargetAtTime(base * ratios[2], ac.currentTime, 0.06);
    filter.frequency.setTargetAtTime(900 + 2000 * (1 - rough), ac.currentTime, 0.08);
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(window.innerWidth));
    state.h = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function computeLayout() {
    const pad = 18;
    const pr = panel.getBoundingClientRect();

    let x = pr.right + pad;
    let y = pad;
    if (x + 220 > state.w) {
      x = pad;
      y = pr.bottom + pad;
    }

    const maxW = Math.max(120, state.w - x - pad);
    const maxH = Math.max(120, state.h - y - pad);
    const size = clamp(Math.min(maxW * 0.58, maxH * 0.58, 560), 140, 560);

    const rightW = state.w - (x + size) - pad;
    let gx = x + size + rightW / 2;
    let gy = y + size / 2;
    let gr = Math.min(rightW / 2 - 18, size / 2 - 12);

    if (gr < 92) {
      gx = x + size / 2;
      const belowH = state.h - (y + size) - pad;
      gy = y + size + belowH / 2;
      gr = Math.min(size / 2 - 12, belowH / 2 - 18);
    }

    if (gr < 72) {
      gx = x + size * 0.5;
      gy = y + size * 0.5;
      gr = Math.max(60, size * 0.26);
    }

    return {
      pad,
      panelRect: pr,
      matrix: { x, y, size },
      graph: { cx: gx, cy: gy, r: gr },
    };
  }

  function drawBackground() {
    ctx.fillStyle = "#07090d";
    ctx.fillRect(0, 0, state.w, state.h);

    const t = performance.now() * 0.0001;
    const g = ctx.createRadialGradient(
      state.w * (0.62 + 0.08 * Math.sin(t * 2.1)),
      state.h * (0.48 + 0.06 * Math.cos(t * 1.7)),
      10,
      state.w * 0.55,
      state.h * 0.5,
      Math.max(state.w, state.h) * 0.9
    );
    g.addColorStop(0, "rgba(255, 220, 160, 0.08)");
    g.addColorStop(0.5, "rgba(120, 185, 255, 0.04)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.fillStyle = "rgba(255,255,255,0.02)";
    const stride = 6;
    for (let y = 0; y < state.h; y += stride) {
      const a = 0.008 + 0.014 * (0.5 + 0.5 * Math.sin(t * 6 + y * 0.05));
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(0, y, state.w, 1);
    }
  }

  function drawMatrix(edges, n, box) {
    const { x, y, size } = box;
    const cell = size / n;

    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, 12);
    ctx.clip();

    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const xx = j * cell;
        const yy = i * cell;
        if (i === j) {
          ctx.fillStyle = "rgba(255,255,255,0.03)";
        } else {
          const e = getEdge(edges, i, j, n);
          if (e) ctx.fillStyle = "rgba(255,220,160,0.72)";
          else ctx.fillStyle = "rgba(180,205,255,0.06)";
        }
        ctx.fillRect(xx, yy, cell + 0.5, cell + 0.5);
      }
    }

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);

    ctx.restore();

    ctx.fillStyle = "rgba(244,247,255,0.86)";
    ctx.font = "600 12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillText("Structure (adjacency)", x + 8, y - 8);
  }

  function drawGraph(edges, n, circle) {
    const { cx, cy, r } = circle;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    const deg = computeDegrees(edges, n);

    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // edges
    let k = 0;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = edges[k++];
        if (!e) continue;
        const p = pts[i];
        const q = pts[j];
        const w = 0.05 + 0.02 * Math.min(10, (deg[i] + deg[j]) / 2);
        ctx.strokeStyle = `rgba(255,220,160,${w})`;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const rr = 3 + 0.9 * Math.sqrt(deg[i] + 0.1);
      ctx.fillStyle = "rgba(244,247,255,0.82)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.stroke();
      if (n <= 14) {
        ctx.fillStyle = "rgba(244,247,255,0.55)";
        ctx.font = "500 11px ui-sans-serif, system-ui";
        ctx.fillText(String(i + 1), p.x + rr + 2, p.y + 3);
      }
    }

    ctx.restore();

    ctx.fillStyle = "rgba(244,247,255,0.86)";
    ctx.font = "600 12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillText("Graph view", cx - 36, cy - r - 10);
  }

  function drawTopRightText() {
    const pad = state.layout.pad;
    const x = state.w - pad;
    const y = pad + 6;

    const parts = [];
    if (ui.triangleFree.checked) parts.push("triangle-free");
    if (ui.squareFree.checked) parts.push("square-free");
    if (ui.connected.checked) parts.push("connected");
    if (ui.regular.checked) parts.push(`regular k=${ui.k.value}`);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(244,247,255,0.74)";
    ctx.font = "500 12px ui-sans-serif, system-ui";
    ctx.fillText(parts.length ? parts.join(", ") : "no constraints", x, y);
    ctx.textAlign = "left";
  }

  function render() {
    state.layout = computeLayout();
    drawBackground();

    const n = state.solver.n;
    const baseEdges = state.solver.edges;
    if (!baseEdges) return;

    const eligible = state.saved.filter((s) => s.n === n);
    const doBlend =
      ui.blendView.checked && ui.mixSection.hidden === false && eligible.length >= 2;

    let activeEdges = baseEdges;
    if (doBlend) {
      const aId = ui.pickA.value;
      const bId = ui.pickB.value;
      const a = eligible.find((s) => s.id === aId) || eligible[0];
      const b = eligible.find((s) => s.id === bId) || eligible[1];
      activeEdges = mixEdges(a.edges, b.edges, parseFloat(ui.mix.value));
    }

    drawMatrix(activeEdges, n, state.layout.matrix);
    drawGraph(activeEdges, n, state.layout.graph);
    drawTopRightText();

    // witness pulse
    if (state.solver.score === 0) {
      const now = performance.now();
      const age = Math.min(1, (now - state.lastWitnessPulseAt) / 700);
      const a = 0.18 * (1 - age);
      ctx.fillStyle = `rgba(255,220,160,${a})`;
      ctx.fillRect(0, 0, state.w, state.h);
    }

    updateAudio(activeEdges, n);
  }

  let raf = 0;
  function requestRender() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      render();
    });
  }

  function sendConfig() {
    const n = parseInt(ui.n.value, 10);
    ui.nVal.textContent = String(n);
    ui.k.max = String(n - 1);
    const k = clamp(parseInt(ui.k.value, 10), 0, n - 1);
    ui.k.value = String(k);
    ui.kVal.textContent = String(k);
    ui.kRow.hidden = !ui.regular.checked;

    state.solver.n = n;
    const msg = {
      type: "config",
      n,
      triangleFree: ui.triangleFree.checked,
      squareFree: ui.squareFree.checked,
      connected: ui.connected.checked,
      regular: ui.regular.checked,
      k,
      weights: { tri: 20, sq: 12, deg: 1, cmp: 30 },
    };
    if (state.worker) state.worker.postMessage(msg);
  }

  function updateStatus() {
    ui.score.textContent = fmt(state.solver.score);
    const b = state.solver.breakdown || {};
    ui.tri.textContent = fmt(b.tri);
    ui.sq.textContent = fmt(b.sq);
    ui.deg.textContent = fmt(b.deg);
    ui.cmp.textContent = fmt(b.cmp);
    ui.step.textContent = fmt(state.solver.step);
    if (state.solver.score === 0) ui.hint.textContent = "Witness found. Freeze it.";
    else ui.hint.textContent = state.hasWorker ? "Working in a background thread." : "Working on the main thread.";
  }

  function rebuildMixUI() {
    const n = state.solver.n;
    const eligible = state.saved.filter((s) => s.n === n);
    const visible = eligible.length >= 2;
    ui.mixSection.hidden = !visible;
    if (!visible) return;

    const prevA = ui.pickA.value;
    const prevB = ui.pickB.value;

    ui.pickA.innerHTML = "";
    ui.pickB.innerHTML = "";
    for (const s of eligible) {
      const o1 = document.createElement("option");
      o1.value = s.id;
      o1.textContent = s.label;
      ui.pickA.appendChild(o1);
      const o2 = document.createElement("option");
      o2.value = s.id;
      o2.textContent = s.label;
      ui.pickB.appendChild(o2);
    }

    ui.pickA.value = eligible.some((s) => s.id === prevA) ? prevA : eligible[0].id;
    ui.pickB.value = eligible.some((s) => s.id === prevB) ? prevB : eligible[1].id;
  }

  function newSeed() {
    const s = (Math.random() * 0xffffffff) >>> 0;
    state.solver.seed = s;
    if (state.worker) state.worker.postMessage({ type: "seed", seed: s });
  }

  function toggleRun() {
    state.solver.running = !state.solver.running;
    ui.toggleRun.textContent = state.solver.running ? "Pause" : "Run";
    if (state.worker) state.worker.postMessage({ type: "run", running: state.solver.running });
  }

  function shake() {
    if (state.worker) state.worker.postMessage({ type: "shake" });
  }

  function freeze() {
    if (!state.solver.edges) return;
    const n = state.solver.n;
    const label = state.solver.score === 0 ? `witness (n=${n})` : `snapshot (n=${n})`;
    const id = String(Date.now()) + "-" + String((Math.random() * 1e6) | 0);
    state.saved.unshift({
      id,
      n,
      label,
      edges: new Uint8Array(state.solver.edges),
    });
    state.saved = state.saved.slice(0, 10);
    rebuildMixUI();
    requestRender();
  }

  function clearSaved() {
    state.saved = [];
    rebuildMixUI();
    requestRender();
  }

  function onCanvasPointer(ev) {
    if (!state.worker) return;
    if (!state.solver.edges) return;

    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const box = state.layout?.matrix;
    if (!box) return;

    const mx = box.x;
    const my = box.y;
    const ms = box.size;
    if (x < mx || x > mx + ms || y < my || y > my + ms) return;

    const n = state.solver.n;
    const cell = ms / n;
    const j = clamp(Math.floor((x - mx) / cell), 0, n - 1);
    const i = clamp(Math.floor((y - my) / cell), 0, n - 1);
    if (i === j) return;

    const cur = getEdge(state.solver.edges, i, j, n);
    state.worker.postMessage({ type: "forceEdge", i, j, v: cur ? 0 : 1 });
  }

  function hookUI() {
    const onCfg = () => {
      sendConfig();
      rebuildMixUI();
    };

    ui.n.addEventListener("input", onCfg);
    ui.triangleFree.addEventListener("change", onCfg);
    ui.squareFree.addEventListener("change", onCfg);
    ui.connected.addEventListener("change", onCfg);
    ui.regular.addEventListener("change", onCfg);
    ui.k.addEventListener("input", onCfg);

    ui.toggleRun.addEventListener("click", toggleRun);
    ui.shake.addEventListener("click", shake);
    ui.newSeed.addEventListener("click", newSeed);
    ui.freeze.addEventListener("click", freeze);
    ui.clearSaved.addEventListener("click", clearSaved);

    ui.listen.addEventListener("click", () => {
      if (!state.audio) ensureAudio();
      else setAudioOn(!state.audio.on);
    });

    ui.mix.addEventListener("input", () => {
      ui.mixVal.textContent = Number(ui.mix.value).toFixed(2);
      requestRender();
    });
    ui.pickA.addEventListener("change", requestRender);
    ui.pickB.addEventListener("change", requestRender);
    ui.blendView.addEventListener("change", requestRender);

    canvas.addEventListener("pointerdown", (ev) => {
      ensureAudio();
      onCanvasPointer(ev);
    });
  }

  function startWorker() {
    try {
      const w = new Worker("./solver-worker.js");
      state.worker = w;
      state.hasWorker = true;
      w.onmessage = (ev) => {
        const msg = ev.data || {};
        if (msg.type === "tick") {
          state.solver.n = msg.n;
          state.solver.seed = msg.seed >>> 0;
          state.solver.step = msg.step | 0;
          state.solver.running = !!msg.running;
          state.solver.temp = msg.temp;
          state.solver.score = msg.score | 0;
          state.solver.breakdown = msg.breakdown || null;
          state.solver.edges = new Uint8Array(msg.edges);

          if (state.solver.score === 0) state.lastWitnessPulseAt = performance.now();

          ui.toggleRun.textContent = state.solver.running ? "Pause" : "Run";
          updateStatus();
          rebuildMixUI();
          requestRender();
        }
      };
      w.onerror = () => {
        state.hasWorker = false;
        ui.hint.textContent = "Worker failed. The exhibit may run slower.";
      };
    } catch {
      state.worker = null;
      state.hasWorker = false;
      ui.hint.textContent = "Worker unavailable. The exhibit may run slower.";
    }
  }

  function init() {
    resize();
    hookUI();
    startWorker();

    ui.mixVal.textContent = Number(ui.mix.value).toFixed(2);
    sendConfig();
    updateStatus();
    requestRender();
  }

  window.addEventListener("resize", () => {
    resize();
    requestRender();
  });

  // Polyfill: roundRect in some older canvases.
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  }

  init();
})();

