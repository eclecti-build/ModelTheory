/* Back and Forth: a small EF-style game on colored graphs.
   No external deps. Runs in a sandboxed iframe. */

const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const canvas = /** @type {HTMLCanvasElement} */ ($("canvas"));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

const nEl = /** @type {HTMLInputElement} */ ($("n"));
const pEl = /** @type {HTMLInputElement} */ ($("p"));
const kEl = /** @type {HTMLInputElement} */ ($("k"));
const rEl = /** @type {HTMLInputElement} */ ($("r"));
const cloneEl = /** @type {HTMLInputElement} */ ($("clone"));

const nOut = /** @type {HTMLOutputElement} */ ($("nOut"));
const pOut = /** @type {HTMLOutputElement} */ ($("pOut"));
const kOut = /** @type {HTMLOutputElement} */ ($("kOut"));
const rOut = /** @type {HTMLOutputElement} */ ($("rOut"));

const statusText = $("statusText");
const mapText = $("mapText");

const newBtn = $("newBtn");
const resetBtn = $("resetBtn");
const autoBtn = $("autoBtn");

const palette = [
  "#7ad9ff",
  "#c6ff8f",
  "#ff9bd6",
  "#ffd26a",
  "#b2a0ff",
  "#7fffd1",
];

/** @typedef {{ n:number, colors:number[], adj:Uint8Array[], pos:{x:number,y:number}[], deg:number[] }} Graph */

/** @typedef {{ mapAtoB:Int16Array, mapBtoA:Int16Array, pairs:[number,number][], round:number, rounds:number, over:boolean, winner:""|"Spoiler"|"Duplicator" }} Game */

/** @type {Graph} */
let A;
/** @type {Graph} */
let B;
/** @type {Game} */
let game;

let hover = { side: /** @type {"A"|"B"|""} */ (""), idx: -1 };
let lastMove = { a: -1, b: -1, source: /** @type {"A"|"B"|""} */ ("") };

function rngSeeded(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function resizeCanvas() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width));
  const h = Math.max(360, Math.floor(rect.height));
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function makeGraph(n, p, k, rand) {
  /** @type {Uint8Array[]} */
  const adj = Array.from({ length: n }, () => new Uint8Array(n));
  const colors = Array.from({ length: n }, () => Math.floor(rand() * k));
  const deg = Array.from({ length: n }, () => 0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (rand() < p) {
        adj[i][j] = 1;
        adj[j][i] = 1;
        deg[i]++;
        deg[j]++;
      }
    }
  }
  const pos = Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    const r = 0.34 + 0.06 * (rand() - 0.5);
    return { x: 0.5 + r * Math.cos(t), y: 0.5 + r * Math.sin(t) };
  });
  return { n, colors, adj, pos, deg };
}

function permuteGraph(G, perm) {
  const n = G.n;
  /** @type {Uint8Array[]} */
  const adj = Array.from({ length: n }, () => new Uint8Array(n));
  const colors = Array.from({ length: n }, () => 0);
  const deg = Array.from({ length: n }, () => 0);
  for (let i = 0; i < n; i++) {
    const pi = perm[i];
    colors[i] = G.colors[pi];
  }
  for (let i = 0; i < n; i++) {
    const pi = perm[i];
    for (let j = 0; j < n; j++) {
      const pj = perm[j];
      adj[i][j] = G.adj[pi][pj];
    }
  }
  for (let i = 0; i < n; i++) {
    let d = 0;
    for (let j = 0; j < n; j++) d += adj[i][j];
    deg[i] = d;
  }
  const pos = Array.from({ length: n }, (_, i) => ({ ...G.pos[i] }));
  return { n, colors, adj, pos, deg };
}

function shuffle(n, rand) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function relaxLayout(G, iterations, rand) {
  const n = G.n;
  const repulsion = 0.006;
  const spring = 0.010;
  const springLen = 0.22;
  for (let it = 0; it < iterations; it++) {
    /** @type {{x:number,y:number}[]} */
    const vel = Array.from({ length: n }, () => ({ x: 0, y: 0 }));

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = G.pos[i].x - G.pos[j].x;
        const dy = G.pos[i].y - G.pos[j].y;
        const d2 = dx * dx + dy * dy + 1e-5;
        const f = repulsion / d2;
        vel[i].x += dx * f;
        vel[i].y += dy * f;
        vel[j].x -= dx * f;
        vel[j].y -= dy * f;
      }
    }

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!G.adj[i][j]) continue;
        const dx = G.pos[i].x - G.pos[j].x;
        const dy = G.pos[i].y - G.pos[j].y;
        const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        const f = (d - springLen) * spring;
        vel[i].x -= (dx / d) * f;
        vel[i].y -= (dy / d) * f;
        vel[j].x += (dx / d) * f;
        vel[j].y += (dy / d) * f;
      }
    }

    for (let i = 0; i < n; i++) {
      const jitter = 0.0007 * (rand() - 0.5);
      G.pos[i].x = clamp(G.pos[i].x + vel[i].x + jitter, 0.10, 0.90);
      G.pos[i].y = clamp(G.pos[i].y + vel[i].y - jitter, 0.10, 0.90);
    }
  }
}

function newPair() {
  const n = Number(nEl.value);
  const p = Number(pEl.value);
  const k = Number(kEl.value);
  const seed = (Date.now() ^ (n * 65537) ^ (k * 997)) >>> 0;
  const rand = rngSeeded(seed);

  A = makeGraph(n, p, k, rand);
  relaxLayout(A, 70, rand);

  if (cloneEl.checked) {
    const perm = shuffle(n, rand);
    B = permuteGraph(A, perm);
    relaxLayout(B, 70, rand);
  } else {
    B = makeGraph(n, p, k, rand);
    relaxLayout(B, 70, rand);
  }

  resetGame();
}

function resetGame() {
  const n = A.n;
  const m = B.n;
  game = {
    mapAtoB: new Int16Array(n).fill(-1),
    mapBtoA: new Int16Array(m).fill(-1),
    pairs: [],
    round: 1,
    rounds: Number(rEl.value),
    over: false,
    winner: "",
  };
  hover = { side: "", idx: -1 };
  lastMove = { a: -1, b: -1, source: "" };
  setStatus(`Click any vertex in A or B to start round 1.`);
  updateMappingText();
  draw();
}

function updateOutputs() {
  nOut.value = String(nEl.value);
  pOut.value = String(Number(pEl.value).toFixed(2));
  kOut.value = String(kEl.value);
  rOut.value = String(rEl.value);
}

function setStatus(msg, tone = "") {
  statusText.textContent = msg;
  statusText.dataset.tone = tone;
}

function mappingPairsString(limit = 12) {
  const parts = [];
  for (let i = 0; i < game.pairs.length && i < limit; i++) {
    const [a, b] = game.pairs[i];
    parts.push(`A${a}→B${b}`);
  }
  const extra = game.pairs.length > limit ? ` +${game.pairs.length - limit} more` : "";
  return parts.length ? parts.join(", ") + extra : "Empty.";
}

function updateMappingText() {
  mapText.textContent = mappingPairsString();
}

function isPartialIsoIfAdd(sourceSide, sIdx, tIdx) {
  // Returns true if adding (sIdx -> tIdx) preserves colors and edges on current mapping.
  if (sourceSide === "A") {
    if (A.colors[sIdx] !== B.colors[tIdx]) return false;
    for (const [a2, b2] of game.pairs) {
      if (a2 === sIdx) continue;
      if (A.adj[sIdx][a2] !== B.adj[tIdx][b2]) return false;
    }
    return true;
  } else {
    if (B.colors[sIdx] !== A.colors[tIdx]) return false;
    for (const [a2, b2] of game.pairs) {
      if (b2 === sIdx) continue;
      if (B.adj[sIdx][b2] !== A.adj[tIdx][a2]) return false;
    }
    return true;
  }
}

function checkPartialIso() {
  for (const [a, b] of game.pairs) {
    if (A.colors[a] !== B.colors[b]) return false;
  }
  for (let i = 0; i < game.pairs.length; i++) {
    const [a1, b1] = game.pairs[i];
    for (let j = i + 1; j < game.pairs.length; j++) {
      const [a2, b2] = game.pairs[j];
      if (A.adj[a1][a2] !== B.adj[b1][b2]) return false;
    }
  }
  return true;
}

function duplicatorPick(sourceSide, sourceIdx) {
  // If source already mapped, must respond with mapped partner.
  if (sourceSide === "A") {
    const mapped = game.mapAtoB[sourceIdx];
    if (mapped !== -1) return mapped;
  } else {
    const mapped = game.mapBtoA[sourceIdx];
    if (mapped !== -1) return mapped;
  }

  const targetG = sourceSide === "A" ? B : A;
  const targetN = targetG.n;
  const used = sourceSide === "A" ? game.mapBtoA : game.mapAtoB;
  const srcG = sourceSide === "A" ? A : B;
  const targetDeg = targetG.deg;

  let best = -1;
  let bestScore = Infinity;

  for (let t = 0; t < targetN; t++) {
    if (used[t] !== -1) continue;
    // color match
    if (sourceSide === "A") {
      if (srcG.colors[sourceIdx] !== targetG.colors[t]) continue;
    } else {
      if (srcG.colors[sourceIdx] !== targetG.colors[t]) continue;
    }
    if (!isPartialIsoIfAdd(sourceSide, sourceIdx, t)) continue;

    const score = Math.abs(srcG.deg[sourceIdx] - targetDeg[t]);
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }

  if (best !== -1) return best;

  // Fall back: color-match unused, even if it breaks edges.
  for (let t = 0; t < targetN; t++) {
    if (used[t] !== -1) continue;
    if (srcG.colors[sourceIdx] === targetG.colors[t]) return t;
  }

  // Worst case: any unused.
  for (let t = 0; t < targetN; t++) {
    if (used[t] === -1) return t;
  }
  return 0;
}

function applyMove(sourceSide, sourceIdx) {
  if (game.over) return;

  const targetSide = sourceSide === "A" ? "B" : "A";
  const targetIdx = duplicatorPick(sourceSide, sourceIdx);

  let aIdx, bIdx;
  if (sourceSide === "A") {
    aIdx = sourceIdx;
    bIdx = targetIdx;
  } else {
    aIdx = targetIdx;
    bIdx = sourceIdx;
  }

  lastMove = { a: aIdx, b: bIdx, source: sourceSide };

  const alreadyA = game.mapAtoB[aIdx] !== -1;
  const alreadyB = game.mapBtoA[bIdx] !== -1;

  if (alreadyA && game.mapAtoB[aIdx] !== bIdx) {
    game.over = true;
    game.winner = "Spoiler";
    setStatus(`Round ${game.round}: Duplicator changed an old match. Spoiler wins.`, "bad");
    draw();
    return;
  }
  if (alreadyB && game.mapBtoA[bIdx] !== aIdx) {
    game.over = true;
    game.winner = "Spoiler";
    setStatus(`Round ${game.round}: Duplicator reused a vertex with a new match. Spoiler wins.`, "bad");
    draw();
    return;
  }

  if (!alreadyA && !alreadyB) {
    game.mapAtoB[aIdx] = bIdx;
    game.mapBtoA[bIdx] = aIdx;
    game.pairs.push([aIdx, bIdx]);
  }

  const ok = checkPartialIso();
  updateMappingText();

  if (!ok) {
    game.over = true;
    game.winner = "Spoiler";
    setStatus(`Round ${game.round}: The mapping broke. Spoiler wins.`, "bad");
    draw();
    return;
  }

  if (game.round >= game.rounds) {
    game.over = true;
    game.winner = "Duplicator";
    setStatus(`Survived ${game.rounds} rounds. Duplicator wins.`, "good");
    draw();
    return;
  }

  game.round += 1;
  setStatus(`Round ${game.round}: Click any vertex in A or B.`, "");
  draw();
}

function autoStep() {
  if (game.over) return;
  const side = Math.random() < 0.5 ? "A" : "B";
  const G = side === "A" ? A : B;
  const idx = Math.floor(Math.random() * G.n);
  applyMove(side, idx);
}

function panelRects() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const pad = 14;
  const gap = 18;
  const panelW = (w - pad * 2 - gap) / 2;
  const panelH = h - pad * 2;
  return {
    pad,
    gap,
    A: { x: pad, y: pad, w: panelW, h: panelH },
    B: { x: pad + panelW + gap, y: pad, w: panelW, h: panelH },
  };
}

function toCanvasPoint(side, pos) {
  const R = panelRects();
  const P = side === "A" ? R.A : R.B;
  return {
    x: P.x + pos.x * P.w,
    y: P.y + pos.y * P.h,
  };
}

function drawPanel(side, G) {
  const R = panelRects();
  const P = side === "A" ? R.A : R.B;

  // Panel background.
  const grad = ctx.createLinearGradient(P.x, P.y, P.x, P.y + P.h);
  grad.addColorStop(0, "rgba(255,255,255,0.06)");
  grad.addColorStop(1, "rgba(0,0,0,0.06)");
  ctx.fillStyle = grad;
  roundRect(P.x, P.y, P.w, P.h, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Edges.
  ctx.lineWidth = 1;
  for (let i = 0; i < G.n; i++) {
    for (let j = i + 1; j < G.n; j++) {
      if (!G.adj[i][j]) continue;
      const a = toCanvasPoint(side, G.pos[i]);
      const b = toCanvasPoint(side, G.pos[j]);
      ctx.strokeStyle = "rgba(140,165,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Nodes.
  const radius = nodeRadius(G.n);
  for (let i = 0; i < G.n; i++) {
    const pt = toCanvasPoint(side, G.pos[i]);
    const col = palette[G.colors[i] % palette.length];
    const mapped = side === "A" ? game.mapAtoB[i] !== -1 : game.mapBtoA[i] !== -1;
    const isHover = hover.side === side && hover.idx === i;
    const isLast = side === "A" ? lastMove.a === i : lastMove.b === i;

    // Outer glow.
    if (isLast) {
      ctx.fillStyle = "rgba(240,200,106,0.18)";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius + 10, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Outline.
    ctx.lineWidth = isHover ? 2 : 1;
    ctx.strokeStyle = isHover ? "rgba(255,255,255,0.95)" : "rgba(0,0,0,0.55)";
    ctx.stroke();

    if (mapped) {
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Label.
    ctx.fillStyle = "rgba(0,0,0,0.70)";
    ctx.font = `${Math.max(10, Math.round(radius * 0.9))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), pt.x, pt.y + 0.2);
  }

  // Tone badge.
  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(side, P.x + 10, P.y + 10);
}

function nodeRadius(n) {
  // roughly fit 18 nodes comfortably
  return clamp(18 - (n - 6) * 0.65, 9, 16);
}

function roundRect(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawMidLinks() {
  if (!game.pairs.length) return;
  const R = panelRects();

  // Faint cables connecting matched vertices.
  for (const [a, b] of game.pairs) {
    const pa = toCanvasPoint("A", A.pos[a]);
    const pb = toCanvasPoint("B", B.pos[b]);
    const mx = (R.A.x + R.A.w + R.B.x) / 2;
    const c1 = { x: mx - 25, y: pa.y };
    const c2 = { x: mx + 25, y: pb.y };
    ctx.strokeStyle = "rgba(127,255,209,0.16)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, pb.x, pb.y);
    ctx.stroke();
  }
}

function drawHeaderLine() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const R = panelRects();
  const midX = R.A.x + R.A.w + R.gap / 2;
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midX, R.pad);
  ctx.lineTo(midX, h - R.pad);
  ctx.stroke();

  // Instruction hint near the top.
  ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  let hint = game.over ? `${game.winner} wins.` : `Round ${game.round} of ${game.rounds}. Click a vertex.`;
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText(hint, midX, R.pad + 6);
}

function draw() {
  resizeCanvas();
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;

  ctx.clearRect(0, 0, w, h);

  // Subtle noise.
  ctx.fillStyle = "rgba(255,255,255,0.02)";
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillRect(x, y, 1, 1);
  }

  drawPanel("A", A);
  drawPanel("B", B);
  drawHeaderLine();
  drawMidLinks();

  if (hover.side) {
    const G = hover.side === "A" ? A : B;
    const pt = toCanvasPoint(hover.side, G.pos[hover.idx]);
    const colorIdx = G.colors[hover.idx];
    const deg = G.deg[hover.idx];
    const mapped = hover.side === "A" ? game.mapAtoB[hover.idx] : game.mapBtoA[hover.idx];
    const mapStr = mapped === -1 ? "unmapped" : (hover.side === "A" ? `mapped to B${mapped}` : `mapped to A${mapped}`);
    tooltip(pt.x, pt.y, `${hover.side}${hover.idx}  color ${colorIdx}  deg ${deg}  ${mapStr}`);
  }
}

function tooltip(x, y, text) {
  const pad = 8;
  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  const m = ctx.measureText(text);
  const w = Math.ceil(m.width) + pad * 2;
  const h = 24;
  const tx = clamp(x + 12, 10, canvas.clientWidth - w - 10);
  const ty = clamp(y - h - 10, 10, canvas.clientHeight - h - 10);
  ctx.fillStyle = "rgba(0,0,0,0.60)";
  roundRect(tx, ty, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, tx + pad, ty + h / 2 + 0.5);
}

function hitTest(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const R = panelRects();

  const side = x < R.A.x + R.A.w + R.gap / 2 ? "A" : "B";
  const G = side === "A" ? A : B;
  const rad = nodeRadius(G.n);
  let best = -1;
  let bestD2 = Infinity;
  for (let i = 0; i < G.n; i++) {
    const pt = toCanvasPoint(side, G.pos[i]);
    const dx = pt.x - x;
    const dy = pt.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < (rad + 6) * (rad + 6) && d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { side, idx: best, x, y };
}

function bindUI() {
  const updateAndMaybeReset = () => {
    updateOutputs();
  };
  for (const el of [nEl, pEl, kEl, rEl]) {
    el.addEventListener("input", updateAndMaybeReset);
  }
  cloneEl.addEventListener("change", () => {
    // No auto refresh. New pair makes it explicit.
  });

  newBtn.addEventListener("click", () => newPair());
  resetBtn.addEventListener("click", () => resetGame());
  autoBtn.addEventListener("click", () => autoStep());

  canvas.addEventListener("mousemove", (e) => {
    const h = hitTest(e.clientX, e.clientY);
    const nextHover = h.idx === -1 ? { side: "", idx: -1 } : { side: h.side, idx: h.idx };
    if (nextHover.side !== hover.side || nextHover.idx !== hover.idx) {
      hover = nextHover;
      draw();
    }
  });

  canvas.addEventListener("mouseleave", () => {
    if (hover.side) {
      hover = { side: "", idx: -1 };
      draw();
    }
  });

  canvas.addEventListener("click", (e) => {
    const h = hitTest(e.clientX, e.clientY);
    if (h.idx === -1) return;
    applyMove(h.side, h.idx);
  });

  window.addEventListener("resize", () => draw());
}

function init() {
  updateOutputs();
  const seed = (Date.now() ^ 0xA19B3C11) >>> 0;
  const rand = rngSeeded(seed);
  A = makeGraph(Number(nEl.value), Number(pEl.value), Number(kEl.value), rand);
  B = makeGraph(Number(nEl.value), Number(pEl.value), Number(kEl.value), rand);
  relaxLayout(A, 70, rand);
  relaxLayout(B, 70, rand);
  resetGame();
  bindUI();
  draw();
}

init();
