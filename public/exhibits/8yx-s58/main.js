(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("canvas"));
  const stage = /** @type {HTMLElement} */ (canvas.parentElement);
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

  const btnHelp = /** @type {HTMLButtonElement} */ ($("btnHelp"));
  const btnCloseHelp = /** @type {HTMLButtonElement} */ ($("btnCloseHelp"));
  const help = /** @type {HTMLElement} */ ($("help"));

  const btnReset = /** @type {HTMLButtonElement} */ ($("btnReset"));
  const btnUndo = /** @type {HTMLButtonElement} */ ($("btnUndo"));
  const btnRedo = /** @type {HTMLButtonElement} */ ($("btnRedo"));
  const btnRandom = /** @type {HTMLButtonElement} */ ($("btnRandom"));
  const btnComplement = /** @type {HTMLButtonElement} */ ($("btnComplement"));
  const btnClear = /** @type {HTMLButtonElement} */ ($("btnClear"));
  const btnCopy = /** @type {HTMLButtonElement} */ ($("btnCopy"));
  const btnSave = /** @type {HTMLButtonElement} */ ($("btnSave"));
  const btnLoad = /** @type {HTMLButtonElement} */ ($("btnLoad"));

  const nRange = /** @type {HTMLInputElement} */ ($("nRange"));
  const nLabel = /** @type {HTMLElement} */ ($("nLabel"));
  const densityRange = /** @type {HTMLInputElement} */ ($("densityRange"));
  const densityLabel = /** @type {HTMLElement} */ ($("densityLabel"));
  const seedInput = /** @type {HTMLInputElement} */ ($("seedInput"));

  const sentencesEl = /** @type {HTMLElement} */ ($("sentences"));
  const exportEl = /** @type {HTMLTextAreaElement} */ ($("export"));
  const statusEl = /** @type {HTMLElement} */ ($("status"));
  const fingerprintEl = /** @type {HTMLElement} */ ($("fingerprint"));

  /** @typedef {{ n: number, R: boolean[][], P: boolean[] }} Model */

  /** @param {number} n */
  function makeEmptyModel(n) {
    /** @type {boolean[][]} */
    const R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    /** @type {boolean[]} */
    const P = Array.from({ length: n }, () => false);
    return /** @type {Model} */ ({ n, R, P });
  }

  /** @param {Model} m */
  function cloneModel(m) {
    return {
      n: m.n,
      R: m.R.map((row) => row.slice()),
      P: m.P.slice(),
    };
  }

  /** @param {Model} m @param {number} newN */
  function resizedCopy(m, newN) {
    const out = makeEmptyModel(newN);
    const k = Math.min(m.n, newN);
    for (let i = 0; i < k; i++) {
      out.P[i] = !!m.P[i];
      for (let j = 0; j < k; j++) out.R[i][j] = !!m.R[i][j];
    }
    return out;
  }

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  /** FNV-1a 32-bit */
  function fnv1a32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function base32u32(x) {
    const alphabet = "0123456789abcdefghijklmnopqrstuv";
    let out = "";
    for (let i = 0; i < 7; i++) {
      out = alphabet[x & 31] + out;
      x >>>= 5;
    }
    return out;
  }

  /** @param {string} seed */
  function mulberry32FromSeed(seed) {
    let a = fnv1a32(seed) >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** @param {Model} m */
  function serializeModel(m) {
    /** @type {[number, number][]} */
    const edges = [];
    for (let i = 0; i < m.n; i++) for (let j = 0; j < m.n; j++) if (m.R[i][j]) edges.push([i, j]);
    /** @type {number[]} */
    const p = [];
    for (let i = 0; i < m.n; i++) if (m.P[i]) p.push(i);
    return {
      n: m.n,
      P: p,
      R: edges,
    };
  }

  /** @param {any} obj */
  function parseModel(obj) {
    if (!obj || typeof obj !== "object") return null;
    const n = obj.n;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 3 || n > 12) return null;
    const m = makeEmptyModel(n);
    const p = Array.isArray(obj.P) ? obj.P : [];
    for (const v of p) if (Number.isInteger(v) && v >= 0 && v < n) m.P[v] = true;
    const r = Array.isArray(obj.R) ? obj.R : [];
    for (const e of r) {
      if (!Array.isArray(e) || e.length !== 2) continue;
      const a = e[0], b = e[1];
      if (Number.isInteger(a) && Number.isInteger(b) && a >= 0 && a < n && b >= 0 && b < n) m.R[a][b] = true;
    }
    return m;
  }

  /** @type {Model} */
  let model = makeEmptyModel(7);

  /** @type {Model[]} */
  let past = [];
  /** @type {Model[]} */
  let future = [];
  let roll = 0;

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = "small muted " + (kind ? `status-${kind}` : "");
  }

  function updateUndoRedoUI() {
    btnUndo.disabled = past.length === 0;
    btnRedo.disabled = future.length === 0;
  }

  /** @param {() => void} fn */
  function commit(fn) {
    past.push(cloneModel(model));
    if (past.length > 220) past.shift();
    future = [];
    fn();
    updateEverything();
  }

  function undo() {
    if (!past.length) return;
    future.push(cloneModel(model));
    model = past.pop();
    updateEverything();
  }

  function redo() {
    if (!future.length) return;
    past.push(cloneModel(model));
    model = future.pop();
    updateEverything();
  }

  /** @param {Model} m @param {string} seed @param {number} density */
  function randomizedCopy(m, seed, density) {
    const rng = mulberry32FromSeed(seed);
    const out = cloneModel(m);
    const d = clamp01(density);
    for (let i = 0; i < out.n; i++) {
      out.P[i] = rng() < 0.35;
      for (let j = 0; j < out.n; j++) out.R[i][j] = rng() < d;
    }
    return out;
  }

  function setInitial() {
    const seed = (seedInput.value || "8yx-s58").trim();
    const n = 7;
    nRange.value = String(n);
    nLabel.textContent = String(n);
    densityRange.value = "28";
    densityLabel.textContent = "0.28";
    past = [];
    future = [];
    roll = 0;
    model = randomizedCopy(makeEmptyModel(n), seed + "|init", 0.28);
    computeNodeLayout();
    setStatus("Ready.", "");
    updateEverything();
  }

  /** @type {{ id: string, text: string, check: (m: Model) => { ok: boolean, detail: string } }[]} */
  const SENTENCES = [
    {
      id: "S1",
      text: "∀x ∃y R(x,y)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let w = -1;
          for (let y = 0; y < m.n; y++) if (m.R[x][y]) { w = y; break; }
          if (w === -1) return { ok: false, detail: `fails at x=${x} (no outgoing edge).` };
        }
        return { ok: true, detail: "every element has at least one successor." };
      },
    },
    {
      id: "S2",
      text: "∀x ∃y R(y,x)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let w = -1;
          for (let y = 0; y < m.n; y++) if (m.R[y][x]) { w = y; break; }
          if (w === -1) return { ok: false, detail: `fails at x=${x} (no incoming edge).` };
        }
        return { ok: true, detail: "every element has at least one predecessor." };
      },
    },
    {
      id: "S3",
      text: "∃x ∀y R(x,y)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let ok = true;
          for (let y = 0; y < m.n; y++) if (!m.R[x][y]) { ok = false; break; }
          if (ok) return { ok: true, detail: `witness x=${x}.` };
        }
        return { ok: false, detail: "no universal source." };
      },
    },
    {
      id: "S4",
      text: "∃x ∀y R(y,x)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let ok = true;
          for (let y = 0; y < m.n; y++) if (!m.R[y][x]) { ok = false; break; }
          if (ok) return { ok: true, detail: `witness x=${x}.` };
        }
        return { ok: false, detail: "no universal sink." };
      },
    },
    {
      id: "S5",
      text: "∀x R(x,x)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) if (!m.R[x][x]) return { ok: false, detail: `fails at x=${x} (missing loop).` };
        return { ok: true, detail: "R is reflexive." };
      },
    },
    {
      id: "S6",
      text: "∀x∀y (R(x,y) → R(y,x))",
      check: (m) => {
        for (let x = 0; x < m.n; x++) for (let y = 0; y < m.n; y++) {
          if (m.R[x][y] && !m.R[y][x]) return { ok: false, detail: `counterexample: R(${x},${y}) but not R(${y},${x}).` };
        }
        return { ok: true, detail: "R is symmetric." };
      },
    },
    {
      id: "S7",
      text: "∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
      check: (m) => {
        for (let x = 0; x < m.n; x++) for (let y = 0; y < m.n; y++) for (let z = 0; z < m.n; z++) {
          if (m.R[x][y] && m.R[y][z] && !m.R[x][z]) return { ok: false, detail: `counterexample: x=${x}, y=${y}, z=${z}.` };
        }
        return { ok: true, detail: "R is transitive." };
      },
    },
    {
      id: "S8",
      text: "∀x (P(x) → ∃y (R(x,y) ∧ P(y)))",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          if (!m.P[x]) continue;
          let found = false;
          for (let y = 0; y < m.n; y++) if (m.R[x][y] && m.P[y]) { found = true; break; }
          if (!found) return { ok: false, detail: `fails at x=${x} (in P, but no P-successor).` };
        }
        return { ok: true, detail: "P is forward-supported by R." };
      },
    },
    {
      id: "S9",
      text: "∃x P(x)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) if (m.P[x]) return { ok: true, detail: `witness x=${x}.` };
        return { ok: false, detail: "P is empty." };
      },
    },
    {
      id: "S10",
      text: "∀x ∃!y R(x,y)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let c = 0;
          let w = -1;
          for (let y = 0; y < m.n; y++) if (m.R[x][y]) { c++; if (w === -1) w = y; }
          if (c !== 1) return { ok: false, detail: `fails at x=${x} (outdegree ${c}).` };
        }
        return { ok: true, detail: "R is a total function (exactly one successor each)." };
      },
    },
    {
      id: "S11",
      text: "∀x ∃y (R(x,y) ∧ x≠y)",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let found = false;
          for (let y = 0; y < m.n; y++) if (x !== y && m.R[x][y]) { found = true; break; }
          if (!found) return { ok: false, detail: `fails at x=${x} (no edge to a different element).` };
        }
        return { ok: true, detail: "no element is forced to point only to itself." };
      },
    },
    {
      id: "S12",
      text: "∃x∃y (x≠y ∧ R(x,y) ∧ R(y,x))",
      check: (m) => {
        for (let x = 0; x < m.n; x++) for (let y = 0; y < m.n; y++) {
          if (x !== y && m.R[x][y] && m.R[y][x]) return { ok: true, detail: `witness pair (x,y)=(${x},${y}).` };
        }
        return { ok: false, detail: "no mutual pair." };
      },
    },
    {
      id: "S13",
      text: "∃x ∀y (P(y) ↔ R(x,y))",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let ok = true;
          let badY = -1;
          for (let y = 0; y < m.n; y++) {
            if (m.P[y] !== m.R[x][y]) { ok = false; badY = y; break; }
          }
          if (ok) return { ok: true, detail: `witness x=${x} (P is exactly the out-neighborhood of x).` };
          if (x === 0 && badY !== -1) {
            return { ok: false, detail: `example mismatch for x=0 at y=${badY}.` };
          }
        }
        return { ok: false, detail: "no element has out-neighborhood equal to P." };
      },
    },
    {
      id: "S14",
      text: "∀x ∃y (R(x,y) ∧ R(y,x))",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let found = false;
          for (let y = 0; y < m.n; y++) if (m.R[x][y] && m.R[y][x]) { found = true; break; }
          if (!found) return { ok: false, detail: `fails at x=${x} (no mutual neighbor).` };
        }
        return { ok: true, detail: "every element participates in at least one mutual edge." };
      },
    },
    {
      id: "S15",
      text: "∃x ∀y (R(y,x) → P(y))",
      check: (m) => {
        for (let x = 0; x < m.n; x++) {
          let ok = true;
          let badY = -1;
          for (let y = 0; y < m.n; y++) {
            if (m.R[y][x] && !m.P[y]) { ok = false; badY = y; break; }
          }
          if (ok) return { ok: true, detail: `witness x=${x} (all predecessors lie in P).` };
          if (x === 0 && badY !== -1) return { ok: false, detail: `example predecessor outside P: y=${badY} with R(${badY},0).` };
        }
        return { ok: false, detail: "no element has all predecessors inside P." };
      },
    },
  ];

  /** @type {{ ok: boolean, detail: string }[]} */
  let sentenceValues = SENTENCES.map(() => ({ ok: false, detail: "" }));

  function computeSentences() {
    sentenceValues = SENTENCES.map((s) => {
      try {
        return s.check(model);
      } catch (e) {
        return { ok: false, detail: "error while checking." };
      }
    });
  }

  function computeFingerprint() {
    const bits = sentenceValues.map((v) => (v.ok ? "1" : "0")).join("");
    const h = fnv1a32(`${model.n}|${bits}`);
    const tag = base32u32(h).slice(-7);
    return `fp: n${model.n}-${tag}`;
  }

  function updateExport() {
    const obj = serializeModel(model);
    const bits = sentenceValues.map((v) => (v.ok ? 1 : 0));
    const packed = { ...obj, truth: bits };
    exportEl.value = JSON.stringify(packed, null, 2);
  }

  function renderSentenceList() {
    if (sentencesEl.childElementCount !== SENTENCES.length) {
      sentencesEl.innerHTML = "";
      for (let i = 0; i < SENTENCES.length; i++) {
        const row = document.createElement("div");
        row.className = "sentence";
        row.setAttribute("role", "listitem");
        row.dataset.idx = String(i);

        const dot = document.createElement("div");
        dot.className = "dot unk";

        const main = document.createElement("div");
        main.className = "sentence-main";

        const text = document.createElement("div");
        text.className = "sentence-text mono";
        text.textContent = `${SENTENCES[i].id}. ${SENTENCES[i].text}`;

        const detail = document.createElement("div");
        detail.className = "sentence-detail";
        detail.textContent = "";

        main.appendChild(text);
        main.appendChild(detail);
        row.appendChild(dot);
        row.appendChild(main);

        row.addEventListener("click", () => {
          row.classList.toggle("open");
        });

        sentencesEl.appendChild(row);
      }
    }

    for (let i = 0; i < SENTENCES.length; i++) {
      const row = /** @type {HTMLElement} */ (sentencesEl.children[i]);
      const dot = /** @type {HTMLElement} */ (row.children[0]);
      const main = /** @type {HTMLElement} */ (row.children[1]);
      const detail = /** @type {HTMLElement} */ (main.children[1]);
      const v = sentenceValues[i];
      dot.className = "dot " + (v.ok ? "good" : "bad");
      detail.textContent = v.detail;
    }
  }

  function updateControls() {
    nLabel.textContent = String(model.n);
    nRange.value = String(model.n);
    const d = Number(densityRange.value) / 100;
    densityLabel.textContent = d.toFixed(2);
    updateUndoRedoUI();
  }

  function updateEverything() {
    computeSentences();
    fingerprintEl.textContent = computeFingerprint();
    renderSentenceList();
    updateExport();
    updateControls();
    needsDraw = true;
  }

  // ----------------- Canvas drawing -----------------

  let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let cw = 0, ch = 0;
  /** @type {{x:number,y:number}[]} */
  let nodes = [];
  let nodeRadius = 18;

  /** @type {{ from: number, x: number, y: number, px: number, py: number } | null} */
  let drag = null;
  let needsDraw = true;

  function resizeCanvas() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(r.width));
    const h = Math.max(1, Math.floor(r.height));
    cw = Math.floor(w * dpr);
    ch = Math.floor(h * dpr);
    canvas.width = cw;
    canvas.height = ch;
    nodeRadius = Math.max(14, Math.min(26, Math.floor(Math.min(w, h) * 0.030)));
    computeNodeLayout();
    needsDraw = true;
  }

  function computeNodeLayout() {
    const w = cw / dpr;
    const h = ch / dpr;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const R = Math.max(60, Math.min(w, h) * 0.34);
    nodes = [];
    for (let i = 0; i < model.n; i++) {
      const t = (i / model.n) * Math.PI * 2 - Math.PI / 2;
      nodes.push({ x: cx + Math.cos(t) * R, y: cy + Math.sin(t) * R });
    }
  }

  /** @param {number} x @param {number} y */
  function hitNode(x, y) {
    const rr = nodeRadius * 1.15;
    const rr2 = rr * rr;
    for (let i = 0; i < nodes.length; i++) {
      const dx = x - nodes[i].x;
      const dy = y - nodes[i].y;
      if (dx * dx + dy * dy <= rr2) return i;
    }
    return -1;
  }

  function drawArrowQuad(x0, y0, cx, cy, x1, y1, color, widthPx) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = widthPx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    const dx = x1 - cx;
    const dy = y1 - cy;
    const len = Math.max(0.0001, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const ax = x1 - ux * 10;
    const ay = y1 - uy * 10;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(ax + px * 5, ay + py * 5);
    ctx.lineTo(ax - px * 5, ay - py * 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLoop(i, color) {
    const p = nodes[i];
    const r = nodeRadius * 0.95;
    const loopR = r * 0.92;
    const a0 = -Math.PI * 0.25;
    const a1 = Math.PI * 1.10;
    const cx = p.x + Math.cos(-Math.PI / 2) * (r * 1.05);
    const cy = p.y + Math.sin(-Math.PI / 2) * (r * 1.05);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, loopR, a0, a1, false);
    ctx.stroke();
    // Arrow head near end
    const ex = cx + Math.cos(a1) * loopR;
    const ey = cy + Math.sin(a1) * loopR;
    const tx = -Math.sin(a1);
    const ty = Math.cos(a1);
    const ax = ex - tx * 10;
    const ay = ey - ty * 10;
    const px = -ty;
    const py = tx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ax + px * 5, ay + py * 5);
    ctx.lineTo(ax - px * 5, ay - py * 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    if (!needsDraw) return;
    needsDraw = false;

    const w = cw / dpr;
    const h = ch / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Backdrop glow
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    g.addColorStop(0, "rgba(155,140,255,0.10)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Edges
    for (let i = 0; i < model.n; i++) {
      for (let j = 0; j < model.n; j++) {
        if (!model.R[i][j]) continue;
        if (i === j) continue;
        const a = nodes[i];
        const b = nodes[j];
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const dist = Math.max(1, Math.hypot(vx, vy));
        const ux = vx / dist;
        const uy = vy / dist;
        const sx = a.x + ux * (nodeRadius + 2);
        const sy = a.y + uy * (nodeRadius + 2);
        const ex = b.x - ux * (nodeRadius + 7);
        const ey = b.y - uy * (nodeRadius + 7);

        const mutual = model.R[j][i];
        const sign = i < j ? 1 : -1;
        const curve = (mutual ? 0.18 : 0.08) * dist * sign;
        const px = -uy;
        const py = ux;
        const cx = (sx + ex) * 0.5 + px * curve;
        const cy = (sy + ey) * 0.5 + py * curve;

        const base = model.P[i] ? "rgba(155,140,255,0.78)" : "rgba(240,240,250,0.48)";
        drawArrowQuad(sx, sy, cx, cy, ex, ey, base, 2);
      }
    }

    // Loops
    for (let i = 0; i < model.n; i++) {
      if (!model.R[i][i]) continue;
      const c = model.P[i] ? "rgba(155,140,255,0.85)" : "rgba(240,240,250,0.50)";
      drawLoop(i, c);
    }

    // Drag preview
    if (drag) {
      const a = nodes[drag.from];
      const dx = drag.x - a.x;
      const dy = drag.y - a.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / dist;
      const uy = dy / dist;
      const sx = a.x + ux * (nodeRadius + 2);
      const sy = a.y + uy * (nodeRadius + 2);
      const ex = drag.x - ux * 10;
      const ey = drag.y - uy * 10;
      const cx = (sx + ex) * 0.5 + (-uy) * dist * 0.12;
      const cy = (sy + ey) * 0.5 + (ux) * dist * 0.12;
      drawArrowQuad(sx, sy, cx, cy, ex, ey, "rgba(255,211,110,0.65)", 2);
    }

    // Nodes
    for (let i = 0; i < model.n; i++) {
      const p = nodes[i];
      const r = nodeRadius;

      ctx.save();
      // Outer ring
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 1.0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.40)";
      ctx.fill();

      // Fill
      const fill = model.P[i] ? "rgba(155,140,255,0.78)" : "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r - 0.5, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();

      // Border
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = model.P[i] ? "rgba(155,140,255,0.65)" : "rgba(255,255,255,0.22)";
      ctx.stroke();

      // Label
      ctx.fillStyle = "rgba(240,240,250,0.92)";
      ctx.font = `600 ${Math.floor(r * 0.75)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5);
      ctx.restore();
    }
  }

  function tick() {
    draw();
    requestAnimationFrame(tick);
  }

  // ----------------- Interaction -----------------

  /** @param {PointerEvent} ev */
  function toLocal(ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left),
      y: (ev.clientY - r.top),
    };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const p = toLocal(ev);
    const i = hitNode(p.x, p.y);
    if (i === -1) return;

    if (ev.shiftKey) {
      commit(() => { model.P[i] = !model.P[i]; });
      setStatus(`Toggled P(${i}).`, "good");
      return;
    }

    drag = { from: i, x: p.x, y: p.y, px: p.x, py: p.y };
    canvas.setPointerCapture(ev.pointerId);
    needsDraw = true;
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!drag) return;
    const p = toLocal(ev);
    drag.x = p.x;
    drag.y = p.y;
    needsDraw = true;
  });

  canvas.addEventListener("pointerup", (ev) => {
    if (!drag) return;
    const p = toLocal(ev);
    const j = hitNode(p.x, p.y);
    const from = drag.from;
    drag = null;
    needsDraw = true;
    try { canvas.releasePointerCapture(ev.pointerId); } catch {}

    if (j === -1) return;
    commit(() => { model.R[from][j] = !model.R[from][j]; });
    setStatus(`Toggled R(${from},${j}).`, "good");
  });

  canvas.addEventListener("pointercancel", () => {
    drag = null;
    needsDraw = true;
  });

  // ----------------- Controls -----------------

  function isTypingContext() {
    const a = document.activeElement;
    if (!a) return false;
    if (a === seedInput || a === exportEl) return true;
    if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) return true;
    return false;
  }

  document.addEventListener("keydown", (ev) => {
    if (isTypingContext()) return;

    const ctrl = ev.ctrlKey || ev.metaKey;
    if (ctrl && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
      return;
    }
    if (ctrl && ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      redo();
      return;
    }

    const k = ev.key.toLowerCase();
    if (k === "r") {
      ev.preventDefault();
      btnRandom.click();
    } else if (k === "c") {
      ev.preventDefault();
      btnClear.click();
    } else if (k === "x") {
      ev.preventDefault();
      btnComplement.click();
    }
  });

  btnUndo.addEventListener("click", () => { undo(); setStatus("Undo.", ""); });
  btnRedo.addEventListener("click", () => { redo(); setStatus("Redo.", ""); });

  btnClear.addEventListener("click", () => {
    commit(() => {
      model = makeEmptyModel(model.n);
    });
    setStatus("Cleared R and P.", "warn");
  });

  btnComplement.addEventListener("click", () => {
    commit(() => {
      for (let i = 0; i < model.n; i++) for (let j = 0; j < model.n; j++) model.R[i][j] = !model.R[i][j];
    });
    setStatus("Complemented R.", "warn");
  });

  btnRandom.addEventListener("click", () => {
    const seed = (seedInput.value || "8yx-s58").trim();
    const density = Number(densityRange.value) / 100;
    commit(() => {
      roll += 1;
      model = randomizedCopy(model, `${seed}|roll=${roll}`, density);
    });
    setStatus("Randomized R and P.", "good");
  });

  nRange.addEventListener("input", () => {
    nLabel.textContent = nRange.value;
  });

  nRange.addEventListener("change", () => {
    const newN = Number(nRange.value);
    commit(() => {
      model = resizedCopy(model, newN);
      computeNodeLayout();
    });
    setStatus(`Set universe size to ${newN}.`, "warn");
  });

  densityRange.addEventListener("input", () => {
    const d = Number(densityRange.value) / 100;
    densityLabel.textContent = d.toFixed(2);
  });

  btnReset.addEventListener("click", () => setInitial());

  btnHelp.addEventListener("click", () => {
    help.hidden = false;
    btnHelp.setAttribute("aria-expanded", "true");
  });
  btnCloseHelp.addEventListener("click", () => {
    help.hidden = true;
    btnHelp.setAttribute("aria-expanded", "false");
  });
  help.addEventListener("click", (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    if (t && t.dataset && t.dataset.close) {
      help.hidden = true;
      btnHelp.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !help.hidden) {
      help.hidden = true;
      btnHelp.setAttribute("aria-expanded", "false");
    }
  });

  async function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
    exportEl.focus();
    exportEl.select();
    try {
      const ok = document.execCommand("copy");
      return ok;
    } catch {
      return false;
    }
  }

  btnCopy.addEventListener("click", async () => {
    const ok = await copyText(exportEl.value);
    if (ok) setStatus("Copied JSON.", "good");
    else setStatus("Copy failed. Select the text and copy manually.", "bad");
  });

  const SAVE_KEY = "8yx-s58.save.v1";

  btnSave.addEventListener("click", () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(serializeModel(model)));
      setStatus("Saved to local storage.", "good");
    } catch {
      setStatus("Save failed. Local storage may be blocked.", "bad");
    }
  });

  btnLoad.addEventListener("click", () => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) { setStatus("No saved structure found.", "warn"); return; }
      const obj = JSON.parse(raw);
      const m = parseModel(obj);
      if (!m) { setStatus("Saved data is invalid.", "bad"); return; }
      commit(() => {
        model = m;
        computeNodeLayout();
      });
      setStatus("Loaded from local storage.", "good");
    } catch {
      setStatus("Load failed.", "bad");
    }
  });

  // ----------------- Boot -----------------

  const ro = new ResizeObserver(() => resizeCanvas());
  ro.observe(stage);

  function boot() {
    resizeCanvas();
    setInitial();
    tick();
  }

  boot();
})();

