(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const sentencesEl = $("#sentences");
  const hintEl = $("#hint");

  const randomizeBtn = /** @type {HTMLButtonElement} */ ($("#randomizeBtn"));
  const clearBtn = /** @type {HTMLButtonElement} */ ($("#clearBtn"));
  const resetLayoutBtn = /** @type {HTMLButtonElement} */ ($("#resetLayoutBtn"));
  const sizeRange = /** @type {HTMLInputElement} */ ($("#size"));
  const sizeLabel = $("#sizeLabel");
  const directedToggle = /** @type {HTMLInputElement} */ ($("#directedToggle"));
  const snapToggle = /** @type {HTMLInputElement} */ ($("#snapToggle"));

  /** @type {CanvasRenderingContext2D | null} */
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const msg = document.createElement("div");
    msg.className = "noscript";
    msg.textContent = "Canvas is not available in this browser.";
    document.body.appendChild(msg);
    return;
  }

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  let dpr = 1;
  function resizeCanvas() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(r.width * dpr));
    const h = Math.max(1, Math.floor(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function px(v) {
    return v * dpr;
  }

  function fmtNode(i) {
    return String(i + 1);
  }

  function fmtPair(i, j) {
    return `(${fmtNode(i)}, ${fmtNode(j)})`;
  }

  function makeMatrix(n, fill = 0) {
    /** @type {number[][]} */
    const m = [];
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      row.fill(fill);
      m.push(row);
    }
    return m;
  }

  function circleLayout(n, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.34;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  }

  function newModel(n) {
    resizeCanvas();
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const layout = circleLayout(n, w, h);
    return {
      n,
      nodes: layout.map((p) => ({ x: p.x, y: p.y })),
      P: new Array(n).fill(false),
      Q: new Array(n).fill(false),
      E: makeMatrix(n, 0),
      directed: false,
    };
  }

  /** @type {ReturnType<typeof newModel>} */
  let model = newModel(8);

  let audio = {
    /** @type {AudioContext | null} */ ctx: null,
    lastAt: 0,
  };

  function ensureAudio() {
    if (audio.ctx) return audio.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audio.ctx = new Ctx();
      return audio.ctx;
    } catch {
      return null;
    }
  }

  function blip(kind = "toggle") {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    if (now - audio.lastAt < 0.03) return;
    audio.lastAt = now;

    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.value = kind === "edge" ? 420 : 540;
    g.gain.value = 0.0001;
    o.connect(g);
    g.connect(ac.destination);
    o.start(now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.10);
    o.stop(now + 0.12);
  }

  function showHint(text, ms = 1400) {
    hintEl.textContent = text;
    hintEl.hidden = false;
    window.clearTimeout(showHint._t);
    showHint._t = window.setTimeout(() => {
      hintEl.hidden = true;
    }, ms);
  }
  showHint._t = 0;

  function countEdges() {
    const n = model.n;
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c += model.E[i][j] ? 1 : 0;
    if (!model.directed) {
      // Each undirected edge is stored twice unless on diagonal.
      let diag = 0;
      for (let i = 0; i < n; i++) diag += model.E[i][i] ? 1 : 0;
      return (c - diag) / 2 + diag;
    }
    return c;
  }

  function modelStatsLine() {
    const n = model.n;
    const p = model.P.reduce((a, b) => a + (b ? 1 : 0), 0);
    const q = model.Q.reduce((a, b) => a + (b ? 1 : 0), 0);
    const e = countEdges();
    return `n=${n}, |P|=${p}, |Q|=${q}, |E|=${e}`;
  }

  function getOutgoing(i) {
    const out = [];
    for (let j = 0; j < model.n; j++) if (model.E[i][j]) out.push(j);
    return out;
  }

  function checkSomeP() {
    const i = model.P.findIndex(Boolean);
    if (i >= 0) {
      return { truth: true, detail: `Witness: x = ${fmtNode(i)}.` , focus: { nodes: [i], edges: [] } };
    }
    return { truth: false, detail: "No node is in P.", focus: { nodes: [], edges: [] } };
  }

  function checkAllPLeadsToQ() {
    const n = model.n;
    for (let x = 0; x < n; x++) {
      if (!model.P[x]) continue;
      let ok = false;
      for (let y = 0; y < n; y++) {
        if (model.E[x][y] && model.Q[y]) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        return {
          truth: false,
          detail: `Counterexample: x = ${fmtNode(x)} is in P, but it has no E-edge to any Q node.`,
          focus: { nodes: [x], edges: [] },
        };
      }
    }
    const px = model.P.findIndex(Boolean);
    if (px >= 0) {
      const y = (() => {
        for (let j = 0; j < n; j++) if (model.E[px][j] && model.Q[j]) return j;
        return -1;
      })();
      const d = y >= 0 ? `For example, x=${fmtNode(px)} has y=${fmtNode(y)}.` : "Every P node points to some Q node.";
      return { truth: true, detail: d, focus: y >= 0 ? { nodes: [px, y], edges: [[px, y]] } : { nodes: [], edges: [] } };
    }
    return { truth: true, detail: "Vacuously true because P is empty.", focus: { nodes: [], edges: [] } };
  }

  function checkHub() {
    const n = model.n;
    for (let x = 0; x < n; x++) {
      let ok = true;
      for (let y = 0; y < n; y++) {
        if (!model.E[x][y]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        return {
          truth: true,
          detail: `Witness: x = ${fmtNode(x)} has E(x,y) for every y.`,
          focus: { nodes: [x], edges: [] },
        };
      }
    }
    // Give a near miss.
    let best = 0;
    let bestCount = -1;
    for (let x = 0; x < n; x++) {
      let c = 0;
      for (let y = 0; y < n; y++) c += model.E[x][y] ? 1 : 0;
      if (c > bestCount) {
        bestCount = c;
        best = x;
      }
    }
    return {
      truth: false,
      detail: `No hub exists. Closest is x = ${fmtNode(best)} with ${bestCount} outgoing edges.`,
      focus: { nodes: [best], edges: [] },
    };
  }

  function checkEveryHasOutgoing() {
    const n = model.n;
    for (let x = 0; x < n; x++) {
      let ok = false;
      for (let y = 0; y < n; y++) {
        if (model.E[x][y]) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        return {
          truth: false,
          detail: `Counterexample: x = ${fmtNode(x)} has no outgoing E-edges.`,
          focus: { nodes: [x], edges: [] },
        };
      }
    }
    const x = Math.floor(Math.random() * n);
    const out = getOutgoing(x);
    const y = out.length ? out[0] : -1;
    const d = y >= 0 ? `For example, x=${fmtNode(x)} has y=${fmtNode(y)}.` : "Every node has an outgoing edge.";
    return { truth: true, detail: d, focus: y >= 0 ? { nodes: [x, y], edges: [[x, y]] } : { nodes: [], edges: [] } };
  }

  function checkSymmetric() {
    const n = model.n;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (model.E[x][y] && !model.E[y][x]) {
          return {
            truth: false,
            detail: `Counterexample: E${fmtPair(x, y)} holds, but E${fmtPair(y, x)} fails.`,
            focus: { nodes: [x, y], edges: [[x, y]] },
          };
        }
      }
    }
    return { truth: true, detail: "Every edge is mirrored.", focus: { nodes: [], edges: [] } };
  }

  function checkIrreflexive() {
    const n = model.n;
    for (let x = 0; x < n; x++) {
      if (model.E[x][x]) {
        return {
          truth: false,
          detail: `Counterexample: E${fmtPair(x, x)} holds.`,
          focus: { nodes: [x], edges: [[x, x]] },
        };
      }
    }
    return { truth: true, detail: "No node has an edge to itself.", focus: { nodes: [], edges: [] } };
  }

  const SENTENCES = [
    {
      id: "s0",
      name: "Stats",
      formula: modelStatsLine,
      check: () => ({ truth: true, detail: "Click a card to focus its witness or counterexample.", focus: { nodes: [], edges: [] } }),
      isMeta: true,
    },
    {
      id: "s1",
      name: "Some P",
      formula: () => "∃x P(x)",
      check: checkSomeP,
    },
    {
      id: "s2",
      name: "P points to Q",
      formula: () => "∀x (P(x) → ∃y (E(x,y) ∧ Q(y)))",
      check: checkAllPLeadsToQ,
    },
    {
      id: "s3",
      name: "A hub",
      formula: () => "∃x ∀y E(x,y)",
      check: checkHub,
    },
    {
      id: "s4",
      name: "Everyone points",
      formula: () => "∀x ∃y E(x,y)",
      check: checkEveryHasOutgoing,
    },
    {
      id: "s5",
      name: "Symmetric",
      formula: () => "∀x∀y (E(x,y) → E(y,x))",
      check: checkSymmetric,
    },
    {
      id: "s6",
      name: "No loops",
      formula: () => "∀x ¬E(x,x)",
      check: checkIrreflexive,
    },
  ];

  /** @type {{nodes:number[], edges:[number,number][]} | null} */
  let focus = null;
  let focusUntil = 0;

  function setFocus(f) {
    focus = f;
    focusUntil = performance.now() + 2200;
  }

  function renderSentences() {
    sentencesEl.innerHTML = "";
    for (const s of SENTENCES) {
      const r = s.check();
      const card = document.createElement("div");
      card.className = "sentence";
      card.tabIndex = 0;

      const top = document.createElement("div");
      top.className = "sentence-top";

      const name = document.createElement("div");
      name.className = "sentence-name";
      name.textContent = s.name;

      const status = document.createElement("div");
      status.className = "sentence-status " + (r.truth ? "ok" : "bad");
      status.textContent = s.isMeta ? "INFO" : r.truth ? "TRUE" : "FALSE";

      top.appendChild(name);
      top.appendChild(status);

      const f = document.createElement("div");
      f.className = "sentence-formula mono";
      f.textContent = typeof s.formula === "function" ? s.formula() : String(s.formula);

      const d = document.createElement("div");
      d.className = "sentence-detail";
      d.textContent = r.detail;

      card.appendChild(top);
      card.appendChild(f);
      card.appendChild(d);

      const onPick = () => {
        if (r.focus && (r.focus.nodes.length || r.focus.edges.length)) {
          setFocus(r.focus);
        } else {
          setFocus({ nodes: [], edges: [] });
        }
      };
      card.addEventListener("click", onPick);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPick();
        }
      });

      sentencesEl.appendChild(card);
    }
  }

  function pickNodeAt(x, y) {
    const r = 16;
    for (let i = model.n - 1; i >= 0; i--) {
      const p = model.nodes[i];
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy <= r * r) return i;
    }
    return -1;
  }

  function toggleEdge(i, j) {
    model.E[i][j] = model.E[i][j] ? 0 : 1;
    if (!model.directed && i !== j) {
      model.E[j][i] = model.E[i][j];
    }
  }

  function randomize() {
    const n = model.n;
    const directed = model.directed;
    model.P = model.P.map(() => Math.random() < 0.32);
    model.Q = model.Q.map(() => Math.random() < 0.32);
    model.E = makeMatrix(n, 0);
    const pEdge = n <= 5 ? 0.32 : 0.22;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (Math.random() < pEdge) model.E[i][j] = 1;
      }
    }
    if (!directed) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const v = Math.random() < pEdge ? 1 : 0;
          model.E[i][j] = v;
          model.E[j][i] = v;
        }
      }
    }
    renderSentences();
    blip("toggle");
    showHint("Randomized. Shift click two nodes to add or remove an edge.", 1600);
  }

  function clearAll() {
    const n = model.n;
    model.P.fill(false);
    model.Q.fill(false);
    model.E = makeMatrix(n, 0);
    renderSentences();
    blip("toggle");
    showHint("Cleared. Start by adding P or Q, then add edges.", 1600);
  }

  function resetLayout() {
    resizeCanvas();
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const pts = circleLayout(model.n, w, h);
    for (let i = 0; i < model.n; i++) {
      model.nodes[i].x = pts[i].x;
      model.nodes[i].y = pts[i].y;
    }
    blip("toggle");
    showHint("Layout reset.", 900);
  }

  function setSize(n) {
    n = clamp(n, 3, 12);
    const old = model;
    const keep = Math.min(old.n, n);

    const directed = old.directed;
    const next = newModel(n);
    next.directed = directed;

    // Preserve structure on overlapping nodes.
    for (let i = 0; i < keep; i++) {
      next.P[i] = old.P[i];
      next.Q[i] = old.Q[i];
    }
    for (let i = 0; i < keep; i++) {
      for (let j = 0; j < keep; j++) {
        next.E[i][j] = old.E[i][j] ? 1 : 0;
      }
    }

    // Preserve layout if requested.
    if (!snapToggle.checked) {
      for (let i = 0; i < keep; i++) {
        next.nodes[i].x = old.nodes[i].x;
        next.nodes[i].y = old.nodes[i].y;
      }
    }

    model = next;
    renderSentences();
    showHint(snapToggle.checked ? "Resized. Snapped to a circle." : "Resized. Kept the current layout.", 1200);
  }

  randomizeBtn.addEventListener("click", randomize);
  clearBtn.addEventListener("click", clearAll);
  resetLayoutBtn.addEventListener("click", resetLayout);

  sizeRange.addEventListener("input", () => {
    sizeLabel.textContent = sizeRange.value;
  });
  sizeRange.addEventListener("change", () => {
    setSize(Number(sizeRange.value));
  });

  directedToggle.addEventListener("change", () => {
    model.directed = directedToggle.checked;
    if (!model.directed) {
      // Mirror existing edges.
      for (let i = 0; i < model.n; i++) {
        for (let j = i + 1; j < model.n; j++) {
          const v = model.E[i][j] || model.E[j][i] ? 1 : 0;
          model.E[i][j] = v;
          model.E[j][i] = v;
        }
      }
    }
    renderSentences();
    blip("toggle");
  });

  window.addEventListener("resize", () => {
    const before = { w: canvas.width / dpr, h: canvas.height / dpr };
    resizeCanvas();
    const after = { w: canvas.width / dpr, h: canvas.height / dpr };
    // Keep positions stable in relative terms.
    const sx = after.w / Math.max(1, before.w);
    const sy = after.h / Math.max(1, before.h);
    for (const p of model.nodes) {
      p.x *= sx;
      p.y *= sy;
    }
  });

  let dragging = {
    on: false,
    i: -1,
    dx: 0,
    dy: 0,
    startX: 0,
    startY: 0,
    moved: false,
  };

  /** @type {number | null} */
  let edgeFrom = null;

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left);
    const y = (e.clientY - r.top);
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = canvasPos(e);
    const i = pickNodeAt(x, y);
    if (i < 0) {
      edgeFrom = null;
      return;
    }

    if (e.shiftKey) {
      if (edgeFrom === null) {
        edgeFrom = i;
        blip("edge");
        showHint(`Edge mode: pick a second node to toggle E(${fmtNode(i)}, y).`, 1400);
        setFocus({ nodes: [i], edges: [] });
        return;
      }
      const a = edgeFrom;
      const b = i;
      toggleEdge(a, b);
      edgeFrom = null;
      renderSentences();
      blip("edge");
      showHint(`Toggled E${fmtPair(a, b)}.`, 900);
      setFocus({ nodes: [a, b], edges: [[a, b]] });
      return;
    }

    // Left click toggles P, right click toggles Q.
    if (e.button === 2) {
      model.Q[i] = !model.Q[i];
      renderSentences();
      blip("toggle");
      showHint(`Toggled Q on node ${fmtNode(i)}.`, 700);
      setFocus({ nodes: [i], edges: [] });
      return;
    }

    if (e.button === 0 && !e.altKey && !e.ctrlKey && !e.metaKey) {
      // Start dragging if pointer moves, otherwise treat as click-to-toggle P.
      dragging.on = true;
      dragging.i = i;
      dragging.dx = x - model.nodes[i].x;
      dragging.dy = y - model.nodes[i].y;
      dragging.startX = x;
      dragging.startY = y;
      dragging.moved = false;
      return;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!dragging.on) return;
    const { x, y } = canvasPos(e);
    const i = dragging.i;
    if (i < 0) return;
    model.nodes[i].x = x - dragging.dx;
    model.nodes[i].y = y - dragging.dy;
    if (!dragging.moved) {
      const d = Math.hypot(x - dragging.startX, y - dragging.startY);
      if (d > 3.0) dragging.moved = true;
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (dragging.on) {
      const i = dragging.i;
      dragging.on = false;
      dragging.i = -1;

      // If this was a tiny move, treat it as a click toggle.
      if (!dragging.moved) {
        model.P[i] = !model.P[i];
        renderSentences();
        blip("toggle");
        showHint(`Toggled P on node ${fmtNode(i)}.`, 700);
        setFocus({ nodes: [i], edges: [] });
      }
    }
  });

  function drawArrow(x1, y1, x2, y2, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-3) return;
    const ux = dx / len;
    const uy = dy / len;
    const head = 9;
    const back = 18;
    const tx = x2 - ux * back;
    const ty = y2 - uy * back;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - ux * head - uy * (head * 0.65), ty - uy * head + ux * (head * 0.65));
    ctx.lineTo(tx - ux * head + uy * (head * 0.65), ty - uy * head - ux * (head * 0.65));
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    resizeCanvas();
    const w = canvas.width;
    const h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.scale(dpr, dpr);

    const now = performance.now();
    const glow = focus && now < focusUntil;
    const glowT = glow ? 1 - (focusUntil - now) / 2200 : 0;
    const pulse = glow ? 0.5 + 0.5 * Math.sin(glowT * TAU * 2.0) : 0;

    // Soft grid.
    const gw = w / dpr;
    const gh = h / dpr;
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    const step = 44;
    for (let x = 0; x <= gw; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, gh);
      ctx.stroke();
    }
    for (let y = 0; y <= gh; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(gw, y);
      ctx.stroke();
    }
    ctx.restore();

    // Edges.
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const edgeColor = "rgba(255,255,255,0.22)";
    const edgeColorHi = "rgba(126,240,178,0.72)";
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = edgeColor;
    ctx.fillStyle = "rgba(255,255,255,0.22)";

    const n = model.n;
    const isFocusedEdge = (i, j) => {
      if (!focus) return false;
      return focus.edges.some(([a, b]) => a === i && b === j);
    };

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!model.E[i][j]) continue;
        const a = model.nodes[i];
        const b = model.nodes[j];
        const hi = glow && isFocusedEdge(i, j);
        const alpha = hi ? 0.75 + 0.25 * pulse : 0.22;
        ctx.strokeStyle = hi ? edgeColorHi : edgeColor;
        ctx.fillStyle = hi ? "rgba(126,240,178,0.80)" : "rgba(255,255,255,0.22)";
        if (model.directed) {
          drawArrow(a.x, a.y, b.x, b.y, alpha);
        } else if (j >= i) {
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }

    // Nodes.
    const isFocusedNode = (i) => focus && focus.nodes.includes(i);
    const r = 15;
    for (let i = 0; i < n; i++) {
      const p = model.nodes[i];
      const inP = model.P[i];
      const inQ = model.Q[i];
      const hi = glow && isFocusedNode(i);

      // Shadow.
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      ctx.arc(p.x + 1.5, p.y + 2.0, r + 1.2, 0, TAU);
      ctx.fill();
      ctx.restore();

      // Base.
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = inQ ? "rgba(255,209,102,0.18)" : "rgba(255,255,255,0.06)";
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // P ring.
      if (inP) {
        ctx.save();
        ctx.strokeStyle = "rgba(118,185,255,0.88)";
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 3.5, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // Focus glow.
      if (hi) {
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.35 * pulse;
        ctx.strokeStyle = "rgba(126,240,178,0.95)";
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 8.0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // Label.
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fmtNode(i), p.x, p.y + 0.5);
      ctx.restore();
    }

    requestAnimationFrame(draw);
  }

  // Init UI state.
  directedToggle.checked = false;
  snapToggle.checked = true;
  sizeRange.value = String(model.n);
  sizeLabel.textContent = String(model.n);
  renderSentences();
  showHint("Tip: Shift click two nodes to toggle an edge.", 1700);

  requestAnimationFrame(draw);
})();
