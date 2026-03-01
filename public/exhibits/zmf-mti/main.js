const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function randSeed() {
  const u = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) {
    crypto.getRandomValues(u);
    return u[0] >>> 0;
  }
  return (Math.random() * 2 ** 32) >>> 0;
}

function makeGraph(n, p, rng) {
  const words = Math.ceil(n / 32);
  const adj = Array.from({ length: n }, () => new Uint32Array(words));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (rng() < p) {
        adj[i][j >>> 5] |= 1 << (j & 31);
        adj[j][i >>> 5] |= 1 << (i & 31);
      }
    }
  }
  return adj;
}

function edge(adj, i, j) {
  return ((adj[i][j >>> 5] >>> (j & 31)) & 1) === 1;
}

function popcount32(x) {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24;
}

function degree(adj, i) {
  let d = 0;
  const row = adj[i];
  for (let k = 0; k < row.length; k++) d += popcount32(row[k] | 0);
  return d;
}

function layoutCircle(n, cx, cy, r, rng) {
  const pts = [];
  const jitter = r * 0.10;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + rng() * 0.25;
    pts.push({
      x: cx + Math.cos(t) * r + (rng() - 0.5) * jitter,
      y: cy + Math.sin(t) * r + (rng() - 0.5) * jitter,
      vx: 0,
      vy: 0,
    });
  }
  return pts;
}

function relaxPoints(pts, iterations, bounds, rng) {
  const { x0, y0, x1, y1 } = bounds;
  const min = Math.min;
  const max = Math.max;
  for (let it = 0; it < iterations; it++) {
    for (let i = 0; i < pts.length; i++) {
      let fx = 0;
      let fy = 0;
      const a = pts[i];
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue;
        const b = pts[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 1e-4;
        const inv = 1 / d2;
        fx += dx * inv * 42;
        fy += dy * inv * 42;
      }
      a.vx = (a.vx + fx * 0.016) * 0.86;
      a.vy = (a.vy + fy * 0.016) * 0.86;
    }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      p.x = clamp(p.x + p.vx + (rng() - 0.5) * 0.05, x0, x1);
      p.y = clamp(p.y + p.vy + (rng() - 0.5) * 0.05, y0, y1);
    }
  }
}

function paletteColor(k) {
  const hue = (k * 53) % 360;
  return `hsl(${hue} 90% 65%)`;
}

function withAlpha(color, a) {
  if (typeof color !== "string") return color;
  if (color.startsWith("hsl(")) {
    const inner = color.slice(4, -1).trim();
    const base = inner.split("/")[0].trim();
    return `hsl(${base} / ${a})`;
  }
  if (color.startsWith("hsla(")) {
    const inner = color.slice(5, -1).trim();
    const base = inner.split("/")[0].trim();
    return `hsl(${base} / ${a})`;
  }
  if (color.startsWith("rgba(")) {
    const inner = color.slice(5, -1).trim();
    const parts = inner.split(",").map((s) => s.trim());
    if (parts.length >= 3) return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${a})`;
  }
  if (color.startsWith("rgb(")) {
    const inner = color.slice(4, -1).trim();
    const parts = inner.split(",").map((s) => s.trim());
    if (parts.length >= 3) return `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${a})`;
  }
  return color;
}

function createAudio() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    return {
      ctx,
      ping(freq = 440, dur = 0.06, gain = 0.10) {
        const t0 = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = freq;
        g.gain.value = 0;
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t0);
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.stop(t0 + dur + 0.02);
      },
      rumble() {
        const t0 = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(140, t0);
        o.frequency.exponentialRampToValueAtTime(52, t0 + 0.16);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + 0.2);
      },
    };
  } catch {
    return null;
  }
}

function computeFit(mappedPairs, adjA, adjB) {
  let bad = 0;
  for (let i = 0; i < mappedPairs.length; i++) {
    for (let j = i + 1; j < mappedPairs.length; j++) {
      const ai = mappedPairs[i].a;
      const aj = mappedPairs[j].a;
      const bi = mappedPairs[i].b;
      const bj = mappedPairs[j].b;
      if (edge(adjA, ai, aj) !== edge(adjB, bi, bj)) bad++;
    }
  }
  return bad;
}

function nearestNode(pts, x, y, maxDist) {
  let best = { idx: -1, d2: Infinity };
  const m2 = maxDist * maxDist;
  for (let i = 0; i < pts.length; i++) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best.d2) best = { idx: i, d2 };
  }
  if (best.d2 <= m2) return best.idx;
  return -1;
}

function formatFit(bad) {
  if (bad <= 0) return "perfect";
  if (bad === 1) return "cracked";
  if (bad <= 3) return "shaky";
  return "broken";
}

const UI = {
  board: $("#board"),
  newGameBtn: $("#newGameBtn"),
  restartBtn: $("#restartBtn"),
  nodesInput: $("#nodesInput"),
  roundsInput: $("#roundsInput"),
  densityInput: $("#densityInput"),
  nodesOut: $("#nodesOut"),
  roundsOut: $("#roundsOut"),
  densityOut: $("#densityOut"),
  roundPill: $("#roundPill"),
  sidePill: $("#sidePill"),
  healthPill: $("#healthPill"),
  statusText: $("#statusText"),
  sideRadios: $$('input[name="pickSide"]'),
  soundToggle: $("#soundToggle"),
};

const STATE = {
  n: 14,
  rounds: 8,
  density: 0.28,
  seed: randSeed(),
  rng: null,
  side: "A",
  round: 1,
  over: false,
  winner: null,
  thinking: false,
  adjA: null,
  adjB: null,
  ptsA: null,
  ptsB: null,
  usedA: null,
  usedB: null,
  mappedPairs: [],
  last: null, // { side, x, y }
  hover: null, // { side, idx }
  audio: null,
  worker: null,
  dpr: 1,
  view: null,
};

function setStatus(text) {
  UI.statusText.textContent = text;
}

function setPills() {
  UI.roundPill.textContent = STATE.over ? "Done" : `Round ${STATE.round} of ${STATE.rounds}`;
  UI.sidePill.textContent = STATE.side === "A" ? "Picking left" : "Picking right";
  const bad = computeFit(STATE.mappedPairs, STATE.adjA, STATE.adjB);
  UI.healthPill.textContent = `Fit: ${formatFit(bad)}`;
  UI.healthPill.style.borderColor = bad === 0 ? "rgba(124,255,202,0.35)" : "rgba(255,181,77,0.35)";
}

function initWorker() {
  if (STATE.worker) STATE.worker.terminate();
  STATE.worker = new Worker("./solver.worker.js", { type: "classic" });
  STATE.worker.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || msg.type !== "reply") return;
    onWorkerReply(msg.payload);
  };
}

function newGame({ keepSettings = true } = {}) {
  STATE.over = false;
  STATE.winner = null;
  STATE.thinking = false;
  STATE.round = 1;
  STATE.mappedPairs = [];
  STATE.last = null;
  STATE.hover = null;
  STATE.seed = randSeed();
  STATE.rng = mulberry32(STATE.seed);
  const rng = STATE.rng;

  STATE.adjA = makeGraph(STATE.n, STATE.density, rng);
  STATE.adjB = makeGraph(STATE.n, STATE.density, rng);
  STATE.usedA = new Array(STATE.n).fill(false);
  STATE.usedB = new Array(STATE.n).fill(false);

  resizeAndLayout();
  setPills();
  setStatus("Choose a node.");

  if (!keepSettings) {
    UI.nodesInput.value = String(STATE.n);
    UI.roundsInput.value = String(STATE.rounds);
    UI.densityInput.value = String(STATE.density);
    refreshSliders();
  }
}

function restartRounds() {
  if (!STATE.adjA || !STATE.adjB) return;
  STATE.over = false;
  STATE.winner = null;
  STATE.thinking = false;
  STATE.round = 1;
  STATE.mappedPairs = [];
  STATE.last = null;
  STATE.hover = null;
  STATE.usedA.fill(false);
  STATE.usedB.fill(false);
  setPills();
  setStatus("Choose a node.");
}

function refreshSliders() {
  UI.nodesOut.textContent = String(STATE.n);
  UI.roundsOut.textContent = String(STATE.rounds);
  UI.densityOut.textContent = STATE.density.toFixed(2);
}

function setSide(side) {
  STATE.side = side;
  setPills();
  if (!STATE.over) setStatus("Choose a node.");
}

function resizeAndLayout() {
  const wrap = UI.board.parentElement;
  const rect = wrap.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width));
  const h = Math.max(420, Math.floor(rect.height));
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
  STATE.dpr = dpr;
  UI.board.width = Math.floor(w * dpr);
  UI.board.height = Math.floor(h * dpr);

  const pad = 18 * dpr;
  const gap = 34 * dpr;
  const panelW = (UI.board.width - pad * 2 - gap) / 2;
  const panelH = UI.board.height - pad * 2;

  const A = { x: pad, y: pad, w: panelW, h: panelH };
  const B = { x: pad + panelW + gap, y: pad, w: panelW, h: panelH };

  STATE.view = { w: UI.board.width, h: UI.board.height, pad, gap, A, B };

  const rng = STATE.rng || mulberry32(STATE.seed);
  const rA = Math.min(A.w, A.h) * 0.34;
  const rB = Math.min(B.w, B.h) * 0.34;
  STATE.ptsA = layoutCircle(STATE.n, A.x + A.w * 0.5, A.y + A.h * 0.52, rA, rng);
  STATE.ptsB = layoutCircle(STATE.n, B.x + B.w * 0.5, B.y + B.h * 0.52, rB, rng);

  relaxPoints(STATE.ptsA, 90, { x0: A.x + 26 * dpr, y0: A.y + 34 * dpr, x1: A.x + A.w - 26 * dpr, y1: A.y + A.h - 26 * dpr }, rng);
  relaxPoints(STATE.ptsB, 90, { x0: B.x + 26 * dpr, y0: B.y + 34 * dpr, x1: B.x + B.w - 26 * dpr, y1: B.y + B.h - 26 * dpr }, rng);
}

function ctx2d() {
  const ctx = UI.board.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return ctx;
}

function draw() {
  const ctx = ctx2d();
  const { w, h, A, B, dpr } = { ...STATE.view, dpr: STATE.dpr };

  ctx.clearRect(0, 0, w, h);

  // Background mist
  const grad = ctx.createRadialGradient(w * 0.2, h * 0.25, 10, w * 0.2, h * 0.25, Math.max(w, h));
  grad.addColorStop(0, "rgba(121,183,255,0.08)");
  grad.addColorStop(0.45, "rgba(183,255,106,0.05)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Panel frames
  drawPanel(ctx, A, "Left");
  drawPanel(ctx, B, "Right");

  // Mapping threads
  drawThreads(ctx);

  // Edges then nodes
  drawEdges(ctx, "A");
  drawEdges(ctx, "B");

  drawNodes(ctx, "A");
  drawNodes(ctx, "B");

  // Divider label
  ctx.save();
  ctx.globalAlpha = 0.40;
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = `${12 * dpr}px ui-sans-serif, system-ui`;
  ctx.textAlign = "center";
  ctx.fillText("click nodes", (A.x + A.w + B.x) * 0.5, A.y + 16 * dpr);
  ctx.restore();

  requestAnimationFrame(draw);
}

function drawPanel(ctx, panel, label) {
  const { x, y, w, h } = panel;
  const r = 18 * STATE.dpr;
  ctx.save();
  ctx.beginPath();
  roundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "rgba(255,255,255,0.04)");
  g.addColorStop(1, "rgba(255,255,255,0.02)");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1 * STATE.dpr;
  ctx.beginPath();
  roundedRect(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.62)";
  ctx.font = `${12 * STATE.dpr}px ui-sans-serif, system-ui`;
  ctx.textAlign = "left";
  ctx.fillText(label, x + 12 * STATE.dpr, y + 18 * STATE.dpr);
  ctx.restore();
}

function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawEdges(ctx, side) {
  const adj = side === "A" ? STATE.adjA : STATE.adjB;
  const pts = side === "A" ? STATE.ptsA : STATE.ptsB;
  const alphaBase = 0.10;

  ctx.save();
  ctx.lineWidth = 1 * STATE.dpr;
  for (let i = 0; i < STATE.n; i++) {
    for (let j = i + 1; j < STATE.n; j++) {
      if (!edge(adj, i, j)) continue;
      const pi = pts[i];
      const pj = pts[j];
      ctx.strokeStyle = `rgba(255,255,255,${alphaBase})`;
      ctx.beginPath();
      ctx.moveTo(pi.x, pi.y);
      ctx.lineTo(pj.x, pj.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function nodeStyle(side, idx) {
  const used = side === "A" ? STATE.usedA[idx] : STATE.usedB[idx];
  const hover = STATE.hover && STATE.hover.side === side && STATE.hover.idx === idx;
  const last = STATE.last && ((side === "A" && STATE.last.x === idx && STATE.last.side === "A") || (side === "B" && STATE.last.x === idx && STATE.last.side === "B"));
  const mappedIndex = used ? (side === "A" ? STATE.mappedPairs.findIndex((p) => p.a === idx) : STATE.mappedPairs.findIndex((p) => p.b === idx)) : -1;
  const ring = used ? paletteColor(mappedIndex) : "hsl(220 14% 92%)";
  const glow = used ? ring : "hsl(205 90% 70%)";
  const core = used ? ring : "hsl(220 10% 96%)";
  return { used, hover, last, ring, glow, core };
}

function drawNodes(ctx, side) {
  const pts = side === "A" ? STATE.ptsA : STATE.ptsB;
  const radius = 9 * STATE.dpr;
  ctx.save();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const s = nodeStyle(side, i);

    // Glow
    ctx.beginPath();
    ctx.fillStyle = withAlpha(s.glow, s.used ? (s.hover ? 0.22 : 0.18) : (s.hover ? 0.13 : 0.10));
    ctx.arc(p.x, p.y, radius * (s.hover ? 2.4 : 2.0), 0, Math.PI * 2);
    ctx.fill();

    // Core
    ctx.beginPath();
    ctx.fillStyle = withAlpha(s.core, s.used ? 0.78 : 0.12);
    ctx.arc(p.x, p.y, radius * (s.hover ? 1.22 : 1.0), 0, Math.PI * 2);
    ctx.fill();

    // Ring
    ctx.lineWidth = (s.last ? 2.0 : 1.2) * STATE.dpr;
    ctx.strokeStyle = withAlpha(s.ring, s.used ? 0.92 : 0.34);
    if (s.last) ctx.strokeStyle = "hsl(0 0% 100% / 0.92)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * (s.hover ? 1.22 : 1.0), 0, Math.PI * 2);
    ctx.stroke();

    // Tiny degree mark
    const d = side === "A" ? degree(STATE.adjA, i) : degree(STATE.adjB, i);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.font = `${10 * STATE.dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(d), p.x, p.y + radius * 2.05);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawThreads(ctx) {
  if (STATE.mappedPairs.length === 0) return;
  const A = STATE.ptsA;
  const B = STATE.ptsB;
  ctx.save();
  ctx.lineWidth = 1.5 * STATE.dpr;
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < STATE.mappedPairs.length; i++) {
    const { a, b } = STATE.mappedPairs[i];
    const pa = A[a];
    const pb = B[b];
    const col = paletteColor(i);
    ctx.strokeStyle = withAlpha(col, 0.55);
    const mx = (pa.x + pb.x) * 0.5;
    const bend = 34 * STATE.dpr;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.bezierCurveTo(mx, pa.y - bend, mx, pb.y + bend, pb.x, pb.y);
    ctx.stroke();
  }
  ctx.restore();
}

function canvasToLocal(ev) {
  const rect = UI.board.getBoundingClientRect();
  const x = (ev.clientX - rect.left) * STATE.dpr;
  const y = (ev.clientY - rect.top) * STATE.dpr;
  return { x, y };
}

function panelForPoint(x, y) {
  const { A, B } = STATE.view;
  const inA = x >= A.x && x <= A.x + A.w && y >= A.y && y <= A.y + A.h;
  const inB = x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h;
  if (inA) return "A";
  if (inB) return "B";
  return null;
}

function onMove(ev) {
  const { x, y } = canvasToLocal(ev);
  const p = panelForPoint(x, y);
  if (!p) {
    STATE.hover = null;
    return;
  }
  const pts = p === "A" ? STATE.ptsA : STATE.ptsB;
  const idx = nearestNode(pts, x, y, 18 * STATE.dpr);
  if (idx === -1) {
    STATE.hover = null;
    return;
  }
  STATE.hover = { side: p, idx };
}

function onClick(ev) {
  if (STATE.over || STATE.thinking) return;
  const { x, y } = canvasToLocal(ev);

  const intended = STATE.side;
  const panel = panelForPoint(x, y);
  if (panel !== intended) {
    setStatus(intended === "A" ? "Pick a node on the left." : "Pick a node on the right.");
    return;
  }

  const pts = intended === "A" ? STATE.ptsA : STATE.ptsB;
  const idx = nearestNode(pts, x, y, 20 * STATE.dpr);
  if (idx === -1) {
    setStatus("Click closer to a node.");
    return;
  }

  if ((intended === "A" && STATE.usedA[idx]) || (intended === "B" && STATE.usedB[idx])) {
    setStatus("That node is already used. Pick a fresh one.");
    return;
  }

  spoilerPick(intended, idx);
}

function spoilerPick(side, x) {
  if (STATE.audio && UI.soundToggle.checked) STATE.audio.ping(560, 0.06, 0.10);
  STATE.thinking = true;
  setStatus("Thinking.");
  STATE.last = { side, x, y: null };
  setPills();

  const payload = {
    n: STATE.n,
    side,
    x,
    usedA: STATE.usedA,
    usedB: STATE.usedB,
    mappedPairs: STATE.mappedPairs,
    adjA: STATE.adjA,
    adjB: STATE.adjB,
  };
  STATE.worker.postMessage({ type: "pick", payload });
}

function onWorkerReply({ y, mis }) {
  const side = STATE.last.side;
  const x = STATE.last.x;
  const replySide = side === "A" ? "B" : "A";
  const chosen = y;

  if (replySide === "B" && STATE.usedB[chosen]) {
    // Rare race: pick first available.
    chosenFirstAvailable("B");
    return;
  }
  if (replySide === "A" && STATE.usedA[chosen]) {
    chosenFirstAvailable("A");
    return;
  }

  applyPair(side, x, chosen, mis);
}

function chosenFirstAvailable(side) {
  let chosen = 0;
  if (side === "A") {
    for (let i = 0; i < STATE.n; i++) if (!STATE.usedA[i]) { chosen = i; break; }
  } else {
    for (let i = 0; i < STATE.n; i++) if (!STATE.usedB[i]) { chosen = i; break; }
  }
  applyPair(STATE.last.side, STATE.last.x, chosen, 999);
}

function applyPair(spoilerSide, x, y, workerMis) {
  const a = spoilerSide === "A" ? x : y;
  const b = spoilerSide === "A" ? y : x;

  STATE.usedA[a] = true;
  STATE.usedB[b] = true;
  STATE.mappedPairs.push({ a, b });
  STATE.last = { side: spoilerSide, x, y };

  const bad = computeFit(STATE.mappedPairs, STATE.adjA, STATE.adjB);
  setPills();

  const note = workerMis === 0 ? "clean" : `stress ${workerMis}`;
  if (STATE.audio && UI.soundToggle.checked) {
    const f = bad === 0 ? 740 : 220;
    STATE.audio.ping(f, 0.07, bad === 0 ? 0.08 : 0.11);
    if (bad > 0) STATE.audio.rumble();
  }

  if (bad > 0) {
    STATE.over = true;
    STATE.winner = "you";
    STATE.thinking = false;
    setStatus(`Mismatch found. You win. (${note})`);
    setPills();
    return;
  }

  if (STATE.round >= STATE.rounds) {
    STATE.over = true;
    STATE.winner = "other";
    STATE.thinking = false;
    setStatus(`No mismatch after ${STATE.rounds} rounds. The reply side holds. (${note})`);
    setPills();
    return;
  }

  STATE.round += 1;
  STATE.thinking = false;
  setStatus(`Replied. (${note}) Choose the next node.`);
  setPills();
}

function bindUI() {
  UI.newGameBtn.addEventListener("click", () => newGame());
  UI.restartBtn.addEventListener("click", () => restartRounds());

  UI.nodesInput.addEventListener("input", () => {
    STATE.n = Number(UI.nodesInput.value);
    refreshSliders();
  });
  UI.nodesInput.addEventListener("change", () => {
    initWorker();
    newGame();
  });

  UI.roundsInput.addEventListener("input", () => {
    STATE.rounds = Number(UI.roundsInput.value);
    refreshSliders();
    setPills();
  });

  UI.densityInput.addEventListener("input", () => {
    STATE.density = Number(UI.densityInput.value);
    refreshSliders();
  });
  UI.densityInput.addEventListener("change", () => newGame());

  UI.sideRadios.forEach((r) => {
    r.addEventListener("change", () => {
      if (r.checked) setSide(r.value);
    });
  });

  UI.board.addEventListener("mousemove", onMove);
  UI.board.addEventListener("mouseleave", () => (STATE.hover = null));
  UI.board.addEventListener("click", onClick);

  window.addEventListener("resize", () => resizeAndLayout());
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "1") setSide("A");
    if (ev.key === "2") setSide("B");
    if (ev.key.toLowerCase() === "n") newGame();
    if (ev.key.toLowerCase() === "r") restartRounds();
  });

  UI.soundToggle.addEventListener("change", async () => {
    if (!UI.soundToggle.checked) return;
    if (!STATE.audio) STATE.audio = createAudio();
    if (STATE.audio?.ctx?.state === "suspended") {
      try { await STATE.audio.ctx.resume(); } catch { /* ignore */ }
    }
  });
}

function boot() {
  refreshSliders();
  initWorker();
  bindUI();
  newGame({ keepSettings: true });
  requestAnimationFrame(draw);
}

boot();

