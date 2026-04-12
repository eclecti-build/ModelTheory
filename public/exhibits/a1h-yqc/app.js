(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const ui = {
    nRange: $("nRange"),
    nValue: $("nValue"),
    buildBtn: $("buildBtn"),
    shuffleBtn: $("shuffleBtn"),
    statusLine: $("statusLine"),
    statusMeta: $("statusMeta"),
    canvas: $("canvas"),
    inspect: $("inspect"),
    cSym: $("cSym"),
    cIrr: $("cIrr"),
    cNeighbor: $("cNeighbor"),
    cPartition: $("cPartition"),
    cExistsP: $("cExistsP"),
    cPImpQ: $("cPImpQ"),
    cEdgePNotP: $("cEdgePNotP"),
  };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function readConstraints() {
    return {
      sym: ui.cSym.checked,
      irr: ui.cIrr.checked,
      neighbor: ui.cNeighbor.checked,
      partition: ui.cPartition.checked,
      existsP: ui.cExistsP.checked,
      pImpQ: ui.cPImpQ.checked,
      edgePNotP: ui.cEdgePNotP.checked,
    };
  }

  function inconsistencyReason(n, c) {
    if (n < 3) return "Domain size must be at least 3.";
    if (c.partition && c.pImpQ && (c.existsP || c.edgePNotP)) {
      return "With “exactly one of P or Q”, the rule “P implies Q” forces P to be empty.";
    }
    if (c.edgePNotP && n < 2) return "That mixed rule needs at least two points.";
    return null;
  }

  function validateModel(m, c) {
    const n = m.n;
    const P = m.P;
    const Q = m.Q;
    const R = m.R;

    if (c.sym) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (R[i][j] !== R[j][i]) return false;
        }
      }
    }

    if (c.irr) {
      for (let i = 0; i < n; i++) if (R[i][i]) return false;
    }

    if (c.neighbor) {
      for (let i = 0; i < n; i++) {
        let ok = false;
        for (let j = 0; j < n; j++) {
          if (R[i][j]) {
            ok = true;
            break;
          }
        }
        if (!ok) return false;
      }
    }

    if (c.partition) {
      for (let i = 0; i < n; i++) {
        const p = P[i];
        const q = Q[i];
        if ((p && q) || (!p && !q)) return false;
      }
    }

    if (c.existsP) {
      if (!P.some(Boolean)) return false;
    }

    if (c.pImpQ) {
      for (let i = 0; i < n; i++) {
        if (P[i] && !Q[i]) return false;
      }
    }

    if (c.edgePNotP) {
      let found = false;
      for (let x = 0; x < n && !found; x++) {
        if (!P[x]) continue;
        for (let y = 0; y < n; y++) {
          if (R[x][y] && !P[y]) {
            found = true;
            break;
          }
        }
      }
      if (!found) return false;
    }

    return true;
  }

  function makeEmptyMatrix(n) {
    const M = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      for (let j = 0; j < n; j++) row[j] = false;
      M[i] = row;
    }
    return M;
  }

  function buildCandidate(n, c, rng) {
    const P = new Array(n).fill(false);
    let Q = new Array(n).fill(false);

    if (c.partition) {
      for (let i = 0; i < n; i++) P[i] = rng() < 0.5;
      if (c.pImpQ) {
        for (let i = 0; i < n; i++) P[i] = false;
      }
      if (c.existsP) {
        P[(rng() * n) | 0] = true;
      }
      if (c.edgePNotP) {
        const x = (rng() * n) | 0;
        let y = (rng() * n) | 0;
        if (y === x) y = (y + 1) % n;
        P[x] = true;
        P[y] = false;
      }
      Q = P.map((v) => !v);
    } else {
      for (let i = 0; i < n; i++) {
        P[i] = rng() < 0.45;
        Q[i] = rng() < 0.55;
      }
      if (c.existsP) P[(rng() * n) | 0] = true;
      if (c.pImpQ) {
        for (let i = 0; i < n; i++) if (P[i]) Q[i] = true;
      }
      if (c.edgePNotP) {
        const x = (rng() * n) | 0;
        let y = (rng() * n) | 0;
        if (y === x) y = (y + 1) % n;
        P[x] = true;
        P[y] = false;
        if (c.pImpQ) Q[x] = true;
      }
    }

    const R = makeEmptyMatrix(n);

    if (c.neighbor) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        R[i][j] = true;
        if (c.sym) R[j][i] = true;
      }
    }

    const density = c.neighbor ? 0.18 : 0.28;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (rng() < density) {
          R[i][j] = true;
          if (c.sym) R[j][i] = true;
        }
      }
    }

    if (c.irr) {
      for (let i = 0; i < n; i++) R[i][i] = false;
    }
    if (c.sym) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const v = R[i][j] || R[j][i];
          R[i][j] = v;
          R[j][i] = v;
        }
      }
    }

    if (c.edgePNotP) {
      let x = -1;
      let y = -1;
      for (let i = 0; i < n; i++) if (P[i]) { x = i; break; }
      for (let j = 0; j < n; j++) if (!P[j]) { y = j; break; }
      if (x !== -1 && y !== -1 && x !== y) {
        R[x][y] = true;
        if (c.sym) R[y][x] = true;
        if (c.irr) R[x][x] = false;
      }
    }

    return { n, P, Q, R };
  }

  function findModel(n, c, seed) {
    const reason = inconsistencyReason(n, c);
    if (reason) return { ok: false, reason };

    const base = (seed >>> 0) || 1;
    const maxTries = 220;
    for (let k = 0; k < maxTries; k++) {
      const rng = mulberry32((base + k * 1013904223) >>> 0);
      const m = buildCandidate(n, c, rng);
      if (validateModel(m, c)) return { ok: true, model: m, tries: k + 1 };
    }

    return { ok: false, reason: "No model found in time. Try shuffling or relaxing a rule." };
  }

  const state = {
    seed: hash32(String(Date.now())),
    constraints: readConstraints(),
    model: null,
    selected: -1,
    points: [],
    raf: 0,
  };

  const ctx = ui.canvas.getContext("2d", { alpha: true, desynchronized: true });
  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  function resizeCanvas() {
    const r = ui.canvas.getBoundingClientRect();
    const dpr = DPR();
    const w = Math.max(1, Math.floor(r.width * dpr));
    const h = Math.max(1, Math.floor(r.height * dpr));
    if (ui.canvas.width !== w) ui.canvas.width = w;
    if (ui.canvas.height !== h) ui.canvas.height = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function layoutPoints(n) {
    const pts = new Array(n);
    const r = ui.canvas.getBoundingClientRect();
    const W = r.width;
    const H = r.height;
    const cx = W * 0.5;
    const cy = H * 0.52;
    const rad = Math.min(W, H) * 0.34;

    const rng = mulberry32(state.seed ^ 0xa53a9b91);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.22;
      const rr = rad * (0.92 + (rng() - 0.5) * 0.10);
      pts[i] = {
        x: cx + Math.cos(a) * rr,
        y: cy + Math.sin(a) * rr,
        vx: 0,
        vy: 0,
        a,
      };
    }
    return pts;
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function countEdges(R) {
    let e = 0;
    for (let i = 0; i < R.length; i++) {
      for (let j = 0; j < R.length; j++) if (R[i][j]) e++;
    }
    return e;
  }

  function setStatus(line, meta = "") {
    ui.statusLine.textContent = line;
    ui.statusMeta.textContent = meta;
  }

  function updateInspect() {
    const m = state.model;
    const i = state.selected;
    if (!m || i < 0) {
      ui.inspect.style.opacity = "0";
      ui.inspect.textContent = "";
      return;
    }

    let out = `Point ${i + 1}. `;
    out += m.P[i] ? "P holds. " : m.Q[i] ? "Q holds. " : "Neither P nor Q holds. ";
    let deg = 0;
    for (let j = 0; j < m.n; j++) if (m.R[i][j]) deg++;
    out += `Out-neighbors: ${deg}.`;
    ui.inspect.textContent = out;
    ui.inspect.style.opacity = "1";
  }

  function draw(t) {
    resizeCanvas();
    const r = ui.canvas.getBoundingClientRect();
    const W = r.width;
    const H = r.height;

    ctx.clearRect(0, 0, W, H);

    const m = state.model;
    if (!m) {
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.font = "600 14px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.fillText("Build a model to see it here.", 14, 22);
      state.raf = requestAnimationFrame(draw);
      return;
    }

    const pts = state.points;
    const n = m.n;
    const selected = state.selected;

    const ring = cssVar("--ring") || "rgba(255,255,255,.12)";
    const pCol = cssVar("--p") || "#7cffb2";
    const qCol = cssVar("--q") || "#79b7ff";

    const time = (t || 0) * 0.001;
    const wobble = 0.45;
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const nx = Math.cos(p.a * 2.1 + time * 0.7) * wobble;
      const ny = Math.sin(p.a * 1.7 + time * 0.8) * wobble;
      p.vx = p.vx * 0.92 + nx * 0.06;
      p.vy = p.vy * 0.92 + ny * 0.06;
      p.x += p.vx;
      p.y += p.vy;
    }

    const neighborOfSelected = new Array(n).fill(false);
    if (selected >= 0) {
      for (let j = 0; j < n; j++) {
        if (m.R[selected][j] || m.R[j][selected]) neighborOfSelected[j] = true;
      }
    }

    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!m.R[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        const highlight = selected >= 0 && (i === selected || j === selected);
        ctx.strokeStyle = highlight ? "rgba(114,229,255,.45)" : "rgba(255,255,255,.10)";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const isSel = i === selected;
      const isNear = selected >= 0 && neighborOfSelected[i] && !isSel;
      const radius = isSel ? 12 : isNear ? 10 : 9;

      let fill = "rgba(255,255,255,.22)";
      if (m.P[i]) fill = pCol;
      else if (m.Q[i]) fill = qCol;

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isSel ? "rgba(255,255,255,.70)" : ring;
      ctx.lineWidth = isSel ? 2 : 1;
      ctx.stroke();

      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.font = "700 12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    }

    state.raf = requestAnimationFrame(draw);
  }

  function pickPoint(clientX, clientY) {
    const r = ui.canvas.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    if (!state.model) return -1;
    const pts = state.points;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    const maxR = 14 * 14;
    return bestD <= maxR ? best : -1;
  }

  function rebuild() {
    const n = parseInt(ui.nRange.value, 10);
    ui.nValue.textContent = String(n);
    const c = readConstraints();
    state.constraints = c;

    setStatus("Building…", "");
    const res = findModel(n, c, state.seed);
    if (!res.ok) {
      state.model = null;
      state.selected = -1;
      state.points = [];
      updateInspect();
      setStatus(res.reason, "");
      return;
    }

    state.model = res.model;
    state.selected = -1;
    state.points = layoutPoints(n);
    updateInspect();

    const edges = countEdges(state.model.R);
    const pCount = state.model.P.filter(Boolean).length;
    setStatus("Model found.", `tries: ${res.tries} • edges: ${edges} • P: ${pCount}/${n}`);
  }

  function shuffle() {
    state.seed = (state.seed + 0x9e3779b9) >>> 0;
    rebuild();
  }

  function hook() {
    ui.nRange.addEventListener("input", () => {
      ui.nValue.textContent = String(parseInt(ui.nRange.value, 10));
    });
    ui.nRange.addEventListener("change", rebuild);

    for (const el of [
      ui.cSym,
      ui.cIrr,
      ui.cNeighbor,
      ui.cPartition,
      ui.cExistsP,
      ui.cPImpQ,
      ui.cEdgePNotP,
    ]) {
      el.addEventListener("change", rebuild);
    }

    ui.buildBtn.addEventListener("click", rebuild);
    ui.shuffleBtn.addEventListener("click", shuffle);

    ui.canvas.addEventListener("click", (e) => {
      const i = pickPoint(e.clientX, e.clientY);
      state.selected = i;
      updateInspect();
    });

    const ro = new ResizeObserver(() => {
      if (state.model) state.points = layoutPoints(state.model.n);
    });
    ro.observe(ui.canvas);
  }

  hook();
  rebuild();
  state.raf = requestAnimationFrame(draw);
})();
