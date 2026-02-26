/* Axiom Tuner, self-contained finite-structure sandbox. */

const $ = (id) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element: ${id}`);
  return el;
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function hashStringToUint32(str) {
  // FNV-1a
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seedText) {
  const seed = hashStringToUint32(String(seedText ?? "").trim() || "0");
  return mulberry32(seed);
}

function makeState(n, rng) {
  const P = new Array(n).fill(false);
  const Q = new Array(n).fill(false);
  const R = new Array(n);
  for (let i = 0; i < n; i++) {
    R[i] = new Array(n).fill(false);
  }

  // Softly avoid trivial emptiness by default.
  for (let i = 0; i < n; i++) {
    P[i] = rng() < 0.5;
    Q[i] = rng() < 0.25;
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (rng() < 0.12) R[i][j] = true;
    }
  }

  return {
    n,
    P,
    Q,
    R,
  };
}

function cloneState(s) {
  const n = s.n;
  const P = s.P.slice();
  const Q = s.Q.slice();
  const R = new Array(n);
  for (let i = 0; i < n; i++) R[i] = s.R[i].slice();
  return { n, P, Q, R };
}

function countEdges(state) {
  let c = 0;
  const n = state.n;
  const R = state.R;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) if (R[i][j]) c++;
  }
  return c;
}

function outDegree(state, i) {
  let d = 0;
  for (let j = 0; j < state.n; j++) if (state.R[i][j]) d++;
  return d;
}

function inDegree(state, i) {
  let d = 0;
  for (let j = 0; j < state.n; j++) if (state.R[j][i]) d++;
  return d;
}

function penaltyTotal(state, ax) {
  const n = state.n;
  const R = state.R;
  const P = state.P;
  const Q = state.Q;

  let p = 0;

  if (ax.irreflexive) {
    let c = 0;
    for (let i = 0; i < n; i++) if (R[i][i]) c++;
    p += 8 * c;
  }
  if (ax.symmetric) {
    let c = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) if (R[i][j] !== R[j][i]) c++;
    }
    p += 3 * c;
  }
  if (ax.antisymmetric) {
    let c = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) if (R[i][j] && R[j][i]) c++;
    }
    p += 4 * c;
  }
  if (ax.transitive) {
    let c = 0;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!R[x][y]) continue;
        for (let z = 0; z < n; z++) {
          if (R[y][z] && !R[x][z]) c++;
        }
      }
    }
    p += 1 * c;
  }
  if (ax.total) {
    let c = 0;
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        if (!R[x][y] && !R[y][x]) c++;
      }
    }
    p += 3 * c;
  }
  if (ax.noIsolated) {
    let c = 0;
    for (let x = 0; x < n; x++) {
      let ok = false;
      for (let y = 0; y < n; y++) {
        if (x === y) continue;
        if (R[x][y] || R[y][x]) {
          ok = true;
          break;
        }
      }
      if (!ok) c++;
    }
    p += 6 * c;
  }
  if (ax.bipartite) {
    let c = 0;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!R[x][y]) continue;
        const good = P[x] ? !P[y] : P[y];
        if (!good) c++;
      }
    }
    p += 2 * c;
  }
  if (ax.qSubsetP) {
    let c = 0;
    for (let x = 0; x < n; x++) if (Q[x] && !P[x]) c++;
    p += 6 * c;
  }

  // Soft "entropy" nudges. These keep the search from collapsing to boring
  // corner cases when axioms are loose.
  const pCount = P.reduce((a, b) => a + (b ? 1 : 0), 0);
  const qCount = Q.reduce((a, b) => a + (b ? 1 : 0), 0);
  const eCount = countEdges(state);
  const targetE = Math.max(1, Math.floor((n * n) / 12));
  p += Math.abs(pCount - Math.floor(n / 2)) * 0.12;
  p += Math.abs(qCount - Math.floor(n / 4)) * 0.08;
  p += Math.abs(eCount - targetE) * 0.03;

  return p;
}

function readAxioms() {
  return {
    irreflexive: $("axIrreflexive").checked,
    symmetric: $("axSymmetric").checked,
    antisymmetric: $("axAntisymmetric").checked,
    transitive: $("axTransitive").checked,
    total: $("axTotal").checked,
    noIsolated: $("axNoIsolated").checked,
    bipartite: $("axBipartite").checked,
    qSubsetP: $("axQsubsetP").checked,
  };
}

function sentenceList() {
  return [
    {
      id: "s_existsP",
      text: "∃x P(x)",
      eval: (s) => s.P.some(Boolean),
    },
    {
      id: "s_existsQ",
      text: "∃x Q(x)",
      eval: (s) => s.Q.some(Boolean),
    },
    {
      id: "s_qsubsetp",
      text: "∀x (Q(x) → P(x))",
      eval: (s) => {
        for (let x = 0; x < s.n; x++) if (s.Q[x] && !s.P[x]) return false;
        return true;
      },
    },
    {
      id: "s_every_has_out",
      text: "∀x ∃y (x≠y ∧ R(x, y))",
      eval: (s) => {
        for (let x = 0; x < s.n; x++) {
          let ok = false;
          for (let y = 0; y < s.n; y++) {
            if (x === y) continue;
            if (s.R[x][y]) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        return true;
      },
    },
    {
      id: "s_every_has_in",
      text: "∀x ∃y (x≠y ∧ R(y, x))",
      eval: (s) => {
        for (let x = 0; x < s.n; x++) {
          let ok = false;
          for (let y = 0; y < s.n; y++) {
            if (x === y) continue;
            if (s.R[y][x]) {
              ok = true;
              break;
            }
          }
          if (!ok) return false;
        }
        return true;
      },
    },
    {
      id: "s_no_sinks",
      text: "¬∃x ∀y ¬R(x, y)",
      eval: (s) => {
        for (let x = 0; x < s.n; x++) {
          let allNo = true;
          for (let y = 0; y < s.n; y++) if (s.R[x][y]) allNo = false;
          if (allNo) return false;
        }
        return true;
      },
    },
    {
      id: "s_transitive",
      text: "∀x∀y∀z (R(x, y) ∧ R(y, z) → R(x, z))",
      eval: (s) => {
        for (let x = 0; x < s.n; x++) {
          for (let y = 0; y < s.n; y++) {
            if (!s.R[x][y]) continue;
            for (let z = 0; z < s.n; z++) if (s.R[y][z] && !s.R[x][z]) return false;
          }
        }
        return true;
      },
    },
    {
      id: "s_definable_p",
      text: "∃x ∀y (R(x, y) → P(y))",
      eval: (s) => {
        for (let x = 0; x < s.n; x++) {
          let ok = true;
          for (let y = 0; y < s.n; y++) if (s.R[x][y] && !s.P[y]) ok = false;
          if (ok) return true;
        }
        return false;
      },
    },
  ];
}

function renderSentences(container, sentences, state) {
  container.innerHTML = "";
  for (const s of sentences) {
    const row = document.createElement("div");
    row.className = "sentence";
    const left = document.createElement("div");
    left.className = "sentenceText";
    left.textContent = s.text;
    const badge = document.createElement("div");
    const ok = !!s.eval(state);
    badge.className = `badge ${ok ? "good" : "bad"}`;
    badge.textContent = ok ? "true" : "false";
    row.append(left, badge);
    container.appendChild(row);
  }
}

function updateCounts(state) {
  const pCount = state.P.reduce((a, b) => a + (b ? 1 : 0), 0);
  const qCount = state.Q.reduce((a, b) => a + (b ? 1 : 0), 0);
  const eCount = countEdges(state);
  $("pCount").textContent = String(pCount);
  $("qCount").textContent = String(qCount);
  $("eCount").textContent = String(eCount);
}

function statusSet(kind, text) {
  const dot = $("statusDot");
  const pill = $("statusPill");
  $("statusText").textContent = text;
  pill.dataset.kind = kind;
  const c =
    kind === "running"
      ? "rgba(139,92,246,.95)"
      : kind === "solved"
        ? "rgba(52,211,153,.95)"
        : kind === "paused"
          ? "rgba(249,115,22,.95)"
          : "rgba(85,85,111,.95)";
  dot.style.background = c;
  dot.style.boxShadow =
    kind === "running"
      ? "0 0 0 4px rgba(139,92,246,.11)"
      : kind === "solved"
        ? "0 0 0 4px rgba(52,211,153,.12)"
        : kind === "paused"
          ? "0 0 0 4px rgba(249,115,22,.12)"
          : "0 0 0 4px rgba(139,92,246,.07)";
}

function makeLayout(n, rng) {
  const pos = new Array(n);
  const vel = new Array(n);
  const angle0 = rng() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = angle0 + (i * Math.PI * 2) / n;
    pos[i] = { x: Math.cos(a), y: Math.sin(a) };
    vel[i] = { x: 0, y: 0 };
  }
  return { pos, vel };
}

function tickLayout(layout, state, dt, canvasW, canvasH) {
  const n = state.n;
  const pos = layout.pos;
  const vel = layout.vel;
  const R = state.R;

  const cx = canvasW * 0.5;
  const cy = canvasH * 0.5;
  const scale = Math.min(canvasW, canvasH) * 0.34;

  // Forces are computed in normalized space around (0,0), then mapped to pixels.
  const kRepel = 0.38;
  const kSpring = 0.14;
  const kCenter = 0.20;
  const damp = Math.pow(0.0012, dt);

  for (let i = 0; i < n; i++) {
    vel[i].x *= damp;
    vel[i].y *= damp;
  }

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = pos[i].x - pos[j].x;
      const dy = pos[i].y - pos[j].y;
      const d2 = dx * dx + dy * dy + 0.002;
      const inv = 1 / d2;
      const fx = dx * inv * kRepel;
      const fy = dy * inv * kRepel;
      vel[i].x += fx * dt;
      vel[i].y += fy * dt;
      vel[j].x -= fx * dt;
      vel[j].y -= fy * dt;
    }
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (!R[i][j]) continue;
      const dx = pos[j].x - pos[i].x;
      const dy = pos[j].y - pos[i].y;
      const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const rest = 0.78;
      const pull = (dist - rest) * kSpring;
      vel[i].x += (dx / dist) * pull * dt;
      vel[i].y += (dy / dist) * pull * dt;
      vel[j].x -= (dx / dist) * pull * dt;
      vel[j].y -= (dy / dist) * pull * dt;
    }
  }

  for (let i = 0; i < n; i++) {
    vel[i].x += -pos[i].x * kCenter * dt;
    vel[i].y += -pos[i].y * kCenter * dt;
  }

  for (let i = 0; i < n; i++) {
    pos[i].x += vel[i].x * dt;
    pos[i].y += vel[i].y * dt;
  }

  // Return pixel positions.
  const px = new Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = { x: cx + pos[i].x * scale, y: cy + pos[i].y * scale };
  }
  return px;
}

function colorFor(P, Q) {
  // Four colors, one per (P,Q).
  if (P && Q) return "#22c55e";
  if (P && !Q) return "#8b5cf6";
  if (!P && Q) return "#f97316";
  return "#60a5fa";
}

function draw(ctx, px, state, hoverIdx, dragIdx, dpr) {
  const n = state.n;
  const R = state.R;

  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // Edges
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!R[i][j]) continue;
      const a = px[i];
      const b = px[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const ux = dx / dist;
      const uy = dy / dist;

      const pad = 14 * dpr;
      const ax = a.x + ux * pad;
      const ay = a.y + uy * pad;
      const bx = b.x - ux * pad;
      const by = b.y - uy * pad;

      const isBack = R[j][i];
      const glow = i === hoverIdx || j === hoverIdx;
      ctx.strokeStyle = isBack
        ? glow
          ? "rgba(139,92,246,.38)"
          : "rgba(232,232,237,.15)"
        : glow
          ? "rgba(34,197,94,.40)"
          : "rgba(232,232,237,.10)";
      ctx.lineWidth = (isBack ? 1.4 : 1.1) * dpr;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      if (!isBack) {
        // Tiny direction hint.
        const t = 0.62;
        const mx = ax + (bx - ax) * t;
        const my = ay + (by - ay) * t;
        const size = 6.2 * dpr;
        const nx = -uy;
        const ny = ux;
        ctx.fillStyle = glow ? "rgba(34,197,94,.55)" : "rgba(232,232,237,.18)";
        ctx.beginPath();
        ctx.moveTo(mx + ux * size, my + uy * size);
        ctx.lineTo(mx - ux * size + nx * size * 0.7, my - uy * size + ny * size * 0.7);
        ctx.lineTo(mx - ux * size - nx * size * 0.7, my - uy * size - ny * size * 0.7);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Nodes
  for (let i = 0; i < n; i++) {
    const p = px[i];
    const r = (i === hoverIdx ? 12.8 : 11.2) * dpr;
    const isDrag = i === dragIdx;

    ctx.fillStyle = colorFor(state.P[i], state.Q[i]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = (isDrag ? 2.4 : 1.4) * dpr;
    ctx.strokeStyle = isDrag
      ? "rgba(232,232,237,.65)"
      : i === hoverIdx
        ? "rgba(232,232,237,.55)"
        : "rgba(232,232,237,.22)";
    ctx.stroke();

    // Label
    ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.beginPath();
    ctx.arc(p.x + 6.5 * dpr, p.y - 6.5 * dpr, 7.6 * dpr, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(232,232,237,.9)";
    ctx.font = `${10.5 * dpr}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), p.x + 6.5 * dpr, p.y - 6.5 * dpr);
  }
}

function parseN(inputEl) {
  const n = Number(inputEl.value);
  if (!Number.isFinite(n)) return 10;
  return clamp(Math.round(n), 3, 18);
}

function sanitizeSeedText(t) {
  const s = String(t ?? "").trim();
  if (!s) return "0";
  // Keep it short-ish to avoid weird UI and accidental huge values.
  return s.slice(0, 32);
}

function main() {
  const canvas = $("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const nRange = $("nRange");
  const nValue = $("nValue");
  const seedInput = $("seedInput");
  const reseedBtn = $("reseedBtn");
  const randomizeBtn = $("randomizeBtn");
  const clearBtn = $("clearBtn");

  const runBtn = $("runBtn");
  const stepBtn = $("stepBtn");
  const pauseBtn = $("pauseBtn");
  const speedRange = $("speedRange");
  const speedValue = $("speedValue");

  const penaltyValue = $("penaltyValue");
  const penaltyFill = $("penaltyFill");
  const stepsValue = $("stepsValue");
  const tempValue = $("tempValue");

  const sentencesEl = $("sentences");
  const hoverInfo = $("hoverInfo");

  const helpBtn = $("helpBtn");
  const helpDialog = $("helpDialog");
  const closeHelpBtn = $("closeHelpBtn");

  let rng = makeRng(seedInput.value);
  let state = makeState(parseN(nRange), rng);
  let layout = makeLayout(state.n, rng);

  let ax = readAxioms();
  let currentPenalty = penaltyTotal(state, ax);
  let steps = 0;
  let temp = 0.0;
  let running = false;

  const sentences = sentenceList();

  let px = [];
  let lastT = performance.now();
  let hoverIdx = -1;
  let dragIdx = -1;
  let dragOffset = { x: 0, y: 0 };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { dpr, w, h };
  }

  function updateUI() {
    updateCounts(state);

    const p = currentPenalty;
    penaltyValue.textContent = p < 0.005 ? "0" : p.toFixed(2);

    // Meter scaling: relative to n^3 is intuitive here.
    const maxRef = Math.max(20, (state.n * state.n * state.n) / 4);
    const frac = clamp(p / maxRef, 0, 1);
    penaltyFill.style.width = `${(frac * 100).toFixed(1)}%`;

    stepsValue.textContent = String(steps);
    tempValue.textContent = temp.toFixed(2);

    speedValue.textContent = String(Number(speedRange.value) | 0);

    renderSentences(sentencesEl, sentences, state);

    if (running) {
      pauseBtn.disabled = false;
      statusSet("running", "Running");
    } else if (currentPenalty < 0.005) {
      pauseBtn.disabled = true;
      statusSet("solved", "Solved");
    } else {
      pauseBtn.disabled = true;
      statusSet("idle", "Idle");
    }
  }

  function setRunning(on) {
    running = on;
    pauseBtn.disabled = !on;
    if (on) {
      temp = Math.max(0.25, temp || 2.4);
      statusSet("running", "Running");
      pauseBtn.textContent = "Pause";
    } else {
      statusSet("paused", "Paused");
      pauseBtn.textContent = "Resume";
    }
  }

  function resetFromControls({ randomize = true } = {}) {
    const n = parseN(nRange);
    nRange.value = String(n);
    nValue.textContent = String(n);
    seedInput.value = sanitizeSeedText(seedInput.value);

    rng = makeRng(seedInput.value);
    state = makeState(n, rng);
    if (!randomize) {
      // Clear to a sparse neutral structure.
      state.P.fill(false);
      state.Q.fill(false);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) state.R[i][j] = false;
    }

    layout = makeLayout(n, rng);
    ax = readAxioms();
    currentPenalty = penaltyTotal(state, ax);
    steps = 0;
    temp = 0;
    setRunning(false);
    updateUI();
  }

  function proposeMutation(s, rngLocal) {
    const n = s.n;
    const kind = rngLocal();
    if (kind < 0.62) {
      // Toggle an edge.
      const i = Math.floor(rngLocal() * n);
      const j = Math.floor(rngLocal() * n);
      s.R[i][j] = !s.R[i][j];
    } else if (kind < 0.82) {
      // Flip P(x)
      const i = Math.floor(rngLocal() * n);
      s.P[i] = !s.P[i];
    } else {
      // Flip Q(x)
      const i = Math.floor(rngLocal() * n);
      s.Q[i] = !s.Q[i];
    }
  }

  function annealStep(iterations) {
    ax = readAxioms();
    const basePenalty = currentPenalty;
    let localBestPenalty = basePenalty;
    let localBestState = null;

    for (let t = 0; t < iterations; t++) {
      const cand = cloneState(state);
      proposeMutation(cand, rng);
      const candPenalty = penaltyTotal(cand, ax);
      const delta = candPenalty - currentPenalty;

      let accept = false;
      if (delta <= 0) accept = true;
      else {
        const prob = Math.exp(-delta / Math.max(0.04, temp));
        accept = rng() < prob;
      }

      if (accept) {
        state = cand;
        currentPenalty = candPenalty;
        steps++;
      }

      if (candPenalty < localBestPenalty) {
        localBestPenalty = candPenalty;
        localBestState = cand;
      }

      temp = Math.max(0.02, temp * 0.9995);
      if (currentPenalty < 0.005) break;
    }

    // Occasional "snap" to the best seen in this burst.
    if (localBestState && localBestPenalty + 0.001 < currentPenalty) {
      state = localBestState;
      currentPenalty = localBestPenalty;
    }

    if (currentPenalty < 0.005) setRunning(false);
  }

  function setHoverInfo(idx) {
    if (idx < 0) {
      hoverInfo.textContent = "Nothing selected.";
      return;
    }
    const p = state.P[idx] ? "P" : "¬P";
    const q = state.Q[idx] ? "Q" : "¬Q";
    const od = outDegree(state, idx);
    const id = inDegree(state, idx);
    hoverInfo.textContent = `Element ${idx + 1}: ${p}, ${q}. Out ${od}, in ${id}.`;
  }

  function pickNodeAt(x, y, dpr) {
    if (!px.length) return -1;
    let best = -1;
    let bestD2 = Infinity;
    const r = 13.5 * dpr;
    const rr = r * r;
    for (let i = 0; i < px.length; i++) {
      const dx = px[i].x - x;
      const dy = px[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr && d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  function toCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    return {
      x: (ev.clientX - rect.left) * dpr,
      y: (ev.clientY - rect.top) * dpr,
      dpr,
    };
  }

  canvas.addEventListener("mousemove", (ev) => {
    const { x, y, dpr } = toCanvasCoords(ev);
    if (dragIdx >= 0) {
      // Pull the dragged node in normalized layout space by moving pixel target.
      const canvasW = canvas.width;
      const canvasH = canvas.height;
      const cx = canvasW * 0.5;
      const cy = canvasH * 0.5;
      const scale = Math.min(canvasW, canvasH) * 0.34;
      const nx = (x - dragOffset.x - cx) / scale;
      const ny = (y - dragOffset.y - cy) / scale;
      layout.pos[dragIdx].x = nx;
      layout.pos[dragIdx].y = ny;
      layout.vel[dragIdx].x = 0;
      layout.vel[dragIdx].y = 0;
      return;
    }

    const idx = pickNodeAt(x, y, dpr);
    if (idx !== hoverIdx) {
      hoverIdx = idx;
      setHoverInfo(hoverIdx);
    }
  });

  canvas.addEventListener("mouseleave", () => {
    hoverIdx = -1;
    setHoverInfo(-1);
  });

  canvas.addEventListener("mousedown", (ev) => {
    const { x, y, dpr } = toCanvasCoords(ev);
    const idx = pickNodeAt(x, y, dpr);
    if (idx < 0) return;
    dragIdx = idx;
    dragOffset.x = px[idx].x - x;
    dragOffset.y = px[idx].y - y;
  });
  window.addEventListener("mouseup", () => {
    dragIdx = -1;
  });

  function tick() {
    const now = performance.now();
    const dtMs = clamp(now - lastT, 1, 50);
    lastT = now;
    const dt = dtMs / 1000;

    const { dpr, w, h } = resizeCanvas();

    if (running) {
      const iters = clamp(Number(speedRange.value) | 0, 1, 2000);
      // Time budget: keep UI responsive even at high settings.
      const budgetMs = clamp(1.5 + iters * 0.01, 2.5, 12);
      const start = performance.now();
      let done = 0;
      while (done < iters && performance.now() - start < budgetMs) {
        annealStep(1);
        done++;
      }
      if (done > 0) updateUI();
    }

    px = tickLayout(layout, state, dt, w, h);
    draw(ctx, px, state, hoverIdx, dragIdx, dpr);

    requestAnimationFrame(tick);
  }

  // UI wiring
  nRange.addEventListener("input", () => {
    const n = parseN(nRange);
    nValue.textContent = String(n);
  });
  nRange.addEventListener("change", () => resetFromControls({ randomize: true }));

  seedInput.addEventListener("change", () => resetFromControls({ randomize: true }));

  reseedBtn.addEventListener("click", () => {
    const next = String((hashStringToUint32(seedInput.value) + 1) >>> 0);
    seedInput.value = next;
    resetFromControls({ randomize: true });
  });

  randomizeBtn.addEventListener("click", () => resetFromControls({ randomize: true }));
  clearBtn.addEventListener("click", () => resetFromControls({ randomize: false }));

  speedRange.addEventListener("input", () => updateUI());

  const axIds = [
    "axIrreflexive",
    "axSymmetric",
    "axAntisymmetric",
    "axTransitive",
    "axTotal",
    "axNoIsolated",
    "axBipartite",
    "axQsubsetP",
  ];
  for (const id of axIds) {
    $(id).addEventListener("change", () => {
      ax = readAxioms();
      currentPenalty = penaltyTotal(state, ax);
      steps = steps; // no-op, but keeps intent obvious
      updateUI();
    });
  }

  runBtn.addEventListener("click", () => {
    if (currentPenalty < 0.005) return;
    temp = Math.max(2.2, temp || 0);
    setRunning(true);
    updateUI();
  });

  pauseBtn.addEventListener("click", () => {
    setRunning(!running);
    updateUI();
  });

  stepBtn.addEventListener("click", () => {
    ax = readAxioms();
    if (temp < 0.25) temp = 0.9;
    annealStep(40);
    updateUI();
  });

  helpBtn.addEventListener("click", () => {
    if (typeof helpDialog.showModal === "function") helpDialog.showModal();
    else helpDialog.setAttribute("open", "true");
  });
  closeHelpBtn.addEventListener("click", () => {
    helpDialog.close?.();
    helpDialog.removeAttribute("open");
  });

  // First paint.
  nValue.textContent = String(parseN(nRange));
  speedValue.textContent = String(Number(speedRange.value) | 0);
  setHoverInfo(-1);
  setRunning(false);
  updateUI();
  requestAnimationFrame(tick);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", main, { once: true });
} else {
  main();
}
