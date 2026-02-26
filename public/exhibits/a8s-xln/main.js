const $ = (id) => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSeed() {
  try {
    const u = new Uint32Array(1);
    crypto.getRandomValues(u);
    return u[0] >>> 0;
  } catch {
    return (Math.random() * 2 ** 32) >>> 0;
  }
}

function makeGraph(n, p, rand) {
  const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const e = rand() < p;
      adj[i][j] = e;
      adj[j][i] = e;
    }
  }
  return adj;
}

function degrees(adj) {
  const n = adj.length;
  const deg = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let d = 0;
    for (let j = 0; j < n; j++) if (adj[i][j]) d++;
    deg[i] = d;
  }
  return deg;
}

function fmtProb(p) {
  return (Math.round(p * 100) / 100).toFixed(2);
}

const els = {
  canvas: $("scene"),
  toast: $("toast"),
  n: $("n"),
  p: $("p"),
  k: $("k"),
  nOut: $("nOut"),
  pOut: $("pOut"),
  kOut: $("kOut"),
  auto: $("auto"),
  sound: $("sound"),
  regen: $("regen"),
  reset: $("reset"),
  undo: $("undo"),
  status: $("status"),
  roundLine: $("roundLine"),
  pairs: $("pairs"),
};

const ctx = els.canvas.getContext("2d", { alpha: false });
if (!ctx) {
  els.status.querySelector(".statusTitle").textContent = "Canvas is not available.";
  els.status.querySelector(".statusBody").textContent = "This exhibit needs a browser that supports HTML canvas.";
  throw new Error("Canvas 2D context not available");
}

const statusTitleEl = els.status.querySelector(".statusTitle");
const statusBodyEl = els.status.querySelector(".statusBody");

let audio = /** @type {AudioContext | null} */ (null);
function beep(kind) {
  if (!els.sound.checked) return;
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const o = audio.createOscillator();
    const g = audio.createGain();
    const now = audio.currentTime;
    o.type = "sine";
    o.frequency.value = kind === "bad" ? 170 : kind === "good" ? 660 : 420;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    o.connect(g);
    g.connect(audio.destination);
    o.start(now);
    o.stop(now + 0.12);
  } catch {
    // ignore
  }
}

let toastTimer = 0;
function toast(msg) {
  window.clearTimeout(toastTimer);
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  toastTimer = window.setTimeout(() => els.toast.classList.remove("show"), 1300);
}

const ui = {
  n: Number(els.n.value),
  p: Number(els.p.value),
  k: Number(els.k.value),
};

const state = {
  n: ui.n,
  p: ui.p,
  k: ui.k,
  seed: randomSeed(),
  left: /** @type {boolean[][]} */ ([]),
  right: /** @type {boolean[][]} */ ([]),
  leftDeg: /** @type {number[]} */ ([]),
  rightDeg: /** @type {number[]} */ ([]),
  lToR: /** @type {number[]} */ ([]),
  rToL: /** @type {number[]} */ ([]),
  pairs: /** @type {{l:number,r:number, spoilerSide:'L'|'R', spoilerV:number, dupV:number}[]} */ ([]),
  pending: /** @type {null | {side:'L'|'R', v:number}} */ (null),
  over: /** @type {null | {winner:'S'|'D', title:string, body:string, witness?:{l:number, li:number, r:number, ri:number, eL:boolean, eR:boolean}}} */ (null),
  hover: /** @type {null | {side:'L'|'R', v:number}} */ (null),
  layout: /** @type {null | {w:number,h:number, left:{x:number,y:number}[], right:{x:number,y:number}[], r:number}} */ (null),
};

function setStatus(title, body) {
  statusTitleEl.textContent = title;
  statusBodyEl.textContent = body;
}

function updatePairsList() {
  els.pairs.innerHTML = "";
  for (let i = 0; i < state.pairs.length; i++) {
    const pr = state.pairs[i];
    const li = document.createElement("li");
    const s = document.createElement("span");
    s.className = "spoiler";
    s.textContent = `${pr.l}`;
    const d = document.createElement("span");
    d.className = "dup";
    d.textContent = `${pr.r}`;
    li.appendChild(s);
    li.appendChild(document.createTextNode(" ↔ "));
    li.appendChild(d);
    els.pairs.appendChild(li);
  }
}

function updateRoundLine() {
  els.roundLine.textContent = `Round ${state.pairs.length}${state.pending ? " (reply)" : ""} of ${state.k}`;
}

function resetMappingOnly() {
  state.lToR = new Array(state.n).fill(-1);
  state.rToL = new Array(state.n).fill(-1);
  state.pairs = [];
  state.pending = null;
  state.over = null;
  updatePairsList();
  updateRoundLine();
  setStatus("Waiting for a move.", "Tip: pick a node with a distinctive neighborhood.");
}

function regenerate() {
  state.n = ui.n;
  state.p = ui.p;
  state.k = ui.k;
  state.seed = randomSeed();
  const rand = mulberry32(state.seed);
  state.left = makeGraph(state.n, state.p, rand);
  state.right = makeGraph(state.n, state.p, rand);
  state.leftDeg = degrees(state.left);
  state.rightDeg = degrees(state.right);
  resetMappingOnly();
  toast(`seed ${state.seed.toString(16)}  n=${state.n}  p=${fmtProb(state.p)}  k=${state.k}`);
  draw();
}

function syncOutputs() {
  ui.n = Number(els.n.value);
  ui.p = Number(els.p.value);
  ui.k = Number(els.k.value);
  els.nOut.textContent = String(ui.n);
  els.pOut.textContent = fmtProb(ui.p);
  els.kOut.textContent = String(ui.k);

  const needsApply = ui.n !== state.n || ui.p !== state.p;
  els.regen.textContent = needsApply ? "Regenerate (apply)" : "Regenerate";

  // k does not change the graphs, so apply it immediately.
  const prevK = state.k;
  state.k = ui.k;

  if (state.over?.winner === "D" && state.pairs.length < state.k) {
    state.over = null;
    setStatus("Continuing.", "Rounds k increased. Keep playing.");
  }
  if (!state.over && !state.pending && state.pairs.length >= state.k) {
    state.over = {
      winner: "D",
      title: "Duplicator wins.",
      body: `All ${state.k} rounds stayed consistent.`,
    };
    setStatus(state.over.title, state.over.body);
    if (prevK !== state.k) beep("good");
  }

  updateRoundLine();
}

function findMismatch(l, r) {
  for (let i = 0; i < state.pairs.length; i++) {
    const { l: li, r: ri } = state.pairs[i];
    const eL = state.left[l][li];
    const eR = state.right[r][ri];
    if (eL !== eR) return { li, ri, eL, eR };
  }
  return null;
}

function applyPair(pending, dupV) {
  if (!pending) return;
  if (state.over) return;
  if (state.pairs.length >= state.k) return;

  const l = pending.side === "L" ? pending.v : dupV;
  const r = pending.side === "L" ? dupV : pending.v;

  if (l < 0 || l >= state.n || r < 0 || r >= state.n) return;

  const existingR = state.lToR[l];
  if (existingR !== -1 && existingR !== r) {
    state.over = {
      winner: "S",
      title: "Spoiler wins.",
      body: `Left node ${l} was already paired with right node ${existingR}.`,
    };
    state.pending = null;
    setStatus(state.over.title, state.over.body);
    updateRoundLine();
    beep("bad");
    draw();
    return;
  }
  const existingL = state.rToL[r];
  if (existingL !== -1 && existingL !== l) {
    state.over = {
      winner: "S",
      title: "Spoiler wins.",
      body: `Right node ${r} was already paired with left node ${existingL}.`,
    };
    state.pending = null;
    setStatus(state.over.title, state.over.body);
    updateRoundLine();
    beep("bad");
    draw();
    return;
  }

  const mismatch = findMismatch(l, r);
  if (mismatch) {
    const a = mismatch.eL ? "edge" : "no edge";
    const b = mismatch.eR ? "edge" : "no edge";
    state.over = {
      winner: "S",
      title: "Spoiler wins.",
      body: `Compared to a previous pair, left has ${a} while right has ${b}.`,
      witness: { l, li: mismatch.li, r, ri: mismatch.ri, eL: mismatch.eL, eR: mismatch.eR },
    };
    state.pending = null;
    setStatus(state.over.title, state.over.body);
    updateRoundLine();
    beep("bad");
    draw();
    return;
  }

  state.lToR[l] = r;
  state.rToL[r] = l;
  state.pairs.push({ l, r, spoilerSide: pending.side, spoilerV: pending.v, dupV });
  state.pending = null;
  updatePairsList();
  updateRoundLine();

  if (state.pairs.length >= state.k) {
    state.over = {
      winner: "D",
      title: "Duplicator wins.",
      body: `All ${state.k} rounds stayed consistent.`,
    };
    setStatus(state.over.title, state.over.body);
    beep("good");
  } else {
    setStatus("Pair accepted.", "Keep going. Spoiler can choose from either graph next round.");
    beep("ok");
  }
  draw();
}

function candidateScore(l, r) {
  // lower is better
  let mismatches = 0;
  for (let i = 0; i < state.pairs.length; i++) {
    const { l: li, r: ri } = state.pairs[i];
    if (state.left[l][li] !== state.right[r][ri]) mismatches++;
  }
  const degDiff = Math.abs(state.leftDeg[l] - state.rightDeg[r]);
  return mismatches * 100 + degDiff;
}

function autoPick(pending) {
  if (!pending) return null;
  if (pending.side === "L") {
    const l = pending.v;
    const forced = state.lToR[l];
    if (forced !== -1) return forced;
    let best = 0;
    let bestScore = Infinity;
    for (let r = 0; r < state.n; r++) {
      if (state.rToL[r] !== -1) continue;
      const sc = candidateScore(l, r);
      if (sc < bestScore) {
        bestScore = sc;
        best = r;
      }
    }
    return best;
  } else {
    const r = pending.v;
    const forced = state.rToL[r];
    if (forced !== -1) return forced;
    let best = 0;
    let bestScore = Infinity;
    for (let l = 0; l < state.n; l++) {
      if (state.lToR[l] !== -1) continue;
      const sc = candidateScore(l, r);
      if (sc < bestScore) {
        bestScore = sc;
        best = l;
      }
    }
    return best;
  }
}

function computeLayout(w, h) {
  const n = state.n;
  const pad = 26;
  const cxL = w * 0.27;
  const cxR = w * 0.73;
  const cy = h * 0.55;
  const rad = clamp(Math.min(w, h) * 0.22, 82, 220);
  const nodeR = clamp(Math.min(w, h) * 0.017, 9, 16);
  const rand = mulberry32(state.seed ^ 0x9e3779b9);
  const phase = rand() * Math.PI * 2;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const t = phase + (i / n) * Math.PI * 2;
    left.push({ x: cxL + Math.cos(t) * rad, y: clamp(cy + Math.sin(t) * rad, pad, h - pad) });
    right.push({ x: cxR + Math.cos(t) * rad, y: clamp(cy + Math.sin(t) * rad, pad, h - pad) });
  }
  return { w, h, left, right, r: nodeR };
}

function draw() {
  const { width: cssW, height: cssH } = els.canvas.getBoundingClientRect();
  if (cssW < 2 || cssH < 2) return;
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const W = Math.floor(cssW * dpr);
  const H = Math.floor(cssH * dpr);
  if (els.canvas.width !== W || els.canvas.height !== H) {
    els.canvas.width = W;
    els.canvas.height = H;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  state.layout = computeLayout(cssW, cssH);

  // background
  ctx.fillStyle = "#070812";
  ctx.fillRect(0, 0, cssW, cssH);

  // subtle grid
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  const step = clamp(Math.min(cssW, cssH) / 10, 42, 88);
  for (let x = 0; x <= cssW; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, cssH);
    ctx.stroke();
  }
  for (let y = 0; y <= cssH; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(cssW, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const L = state.layout.left;
  const R = state.layout.right;
  const nodeR = state.layout.r;

  // titles
  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.fillStyle = "rgba(245,245,255,0.72)";
  ctx.fillText("LEFT", Math.max(10, L[0].x - 40), 18);
  ctx.fillText("RIGHT", Math.max(10, R[0].x - 40), 18);

  // edges
  function drawEdges(adj, pts) {
    for (let i = 0; i < state.n; i++) {
      for (let j = i + 1; j < state.n; j++) {
        if (!adj[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = "rgba(245,245,255,0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
  drawEdges(state.left, L);
  drawEdges(state.right, R);

  // mapping lines
  for (let i = 0; i < state.pairs.length; i++) {
    const { l, r } = state.pairs[i];
    const a = L[l];
    const b = R[r];
    const midX = (a.x + b.x) / 2;
    const bulge = clamp((b.x - a.x) * 0.15, 34, 90);
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(midX, (a.y + b.y) / 2 - bulge, b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // witness highlighting on loss
  if (state.over?.winner === "S" && state.over.witness) {
    const w = state.over.witness;
    const a1 = L[w.l];
    const a2 = L[w.li];
    const b1 = R[w.r];
    const b2 = R[w.ri];
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = "rgba(251, 113, 133, 0.95)";

    function drawMaybeEdge(p1, p2, on) {
      if (!on) return;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }

    // draw the edge that exists, so you can see what differs
    drawMaybeEdge(a1, a2, w.eL);
    drawMaybeEdge(b1, b2, w.eR);

    ctx.globalAlpha = 1;
  }

  // nodes
  function drawNode(pt, label, kind) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, nodeR + (kind === "hover" ? 2 : 0), 0, Math.PI * 2);
    ctx.fillStyle = kind === "spoiler" ? "rgba(125, 211, 252, 0.92)" : kind === "dup" ? "rgba(74, 222, 128, 0.9)" : "rgba(255,255,255,0.85)";
    if (kind === "normal") ctx.fillStyle = "rgba(255,255,255,0.78)";
    if (kind === "hover") ctx.fillStyle = "rgba(255,255,255,0.92)";
    if (kind === "bad") ctx.fillStyle = "rgba(251, 113, 133, 0.95)";
    ctx.fill();

    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.font = `600 ${Math.max(10, Math.floor(nodeR * 0.95))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(label), pt.x, pt.y + 0.5);
  }

  const involvedBad = new Set();
  if (state.over?.winner === "S" && state.over.witness) {
    involvedBad.add(`L${state.over.witness.l}`);
    involvedBad.add(`L${state.over.witness.li}`);
    involvedBad.add(`R${state.over.witness.r}`);
    involvedBad.add(`R${state.over.witness.ri}`);
  }

  for (let i = 0; i < state.n; i++) {
    let kindL = "normal";
    let kindR = "normal";
    if (state.hover && state.hover.side === "L" && state.hover.v === i) kindL = "hover";
    if (state.hover && state.hover.side === "R" && state.hover.v === i) kindR = "hover";
    if (state.pending && state.pending.side === "L" && state.pending.v === i) kindL = "spoiler";
    if (state.pending && state.pending.side === "R" && state.pending.v === i) kindR = "spoiler";
    if (involvedBad.has(`L${i}`)) kindL = "bad";
    if (involvedBad.has(`R${i}`)) kindR = "bad";
    drawNode(L[i], i, kindL);
    drawNode(R[i], i, kindR);
  }

  // hint text
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.fillStyle = "rgba(245,245,255,0.62)";
  const hint = state.pending ? "Pick a reply on the other graph." : "Pick a node on either graph.";
  ctx.fillText(hint, 12, cssH - 14);
}

function pickNodeAt(x, y) {
  if (!state.layout) return null;
  const nodeR = state.layout.r + 6;
  const best = { d: Infinity, hit: null };

  function consider(side, pts) {
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = Math.hypot(dx, dy);
      if (d < nodeR && d < best.d) {
        best.d = d;
        best.hit = { side, v: i };
      }
    }
  }

  consider("L", state.layout.left);
  consider("R", state.layout.right);
  return best.hit;
}

function handleClick(hit) {
  if (!hit) return;
  if (state.over) {
    toast("Game over. Use Undo or Reset.");
    return;
  }
  if (state.pairs.length >= state.k) {
    toast("Finished. Use Reset or Regenerate.");
    return;
  }

  if (!state.pending) {
    state.pending = hit;
    updateRoundLine();
    setStatus("Spoiler picked a node.", `Now answer on the ${hit.side === "L" ? "right" : "left"} graph.`);
    beep("ok");
    draw();
    if (els.auto.checked) {
      const dupV = autoPick(state.pending);
      if (dupV == null) return;
      applyPair(state.pending, dupV);
    }
    return;
  }

  if (hit.side === state.pending.side) {
    toast("Reply must be on the other graph.");
    return;
  }

  applyPair(state.pending, hit.v);
}

function undo() {
  if (state.pairs.length === 0) {
    toast("Nothing to undo.");
    return;
  }
  const last = state.pairs.pop();
  if (last) {
    state.lToR[last.l] = -1;
    state.rToL[last.r] = -1;
  }
  state.pending = null;
  state.over = null;
  updatePairsList();
  updateRoundLine();
  setStatus("Undone.", "Pick a node on either graph.");
  beep("ok");
  draw();
}

function reset() {
  resetMappingOnly();
  toast("Reset.");
  draw();
}

function bind() {
  els.n.addEventListener("input", () => {
    syncOutputs();
  });
  els.p.addEventListener("input", () => {
    syncOutputs();
  });
  els.k.addEventListener("input", () => {
    syncOutputs();
  });
  els.regen.addEventListener("click", () => regenerate());
  els.reset.addEventListener("click", () => reset());
  els.undo.addEventListener("click", () => undo());

  const ro = new ResizeObserver(() => draw());
  ro.observe(els.canvas);

  els.canvas.addEventListener("pointermove", (e) => {
    const rect = els.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = pickNodeAt(x, y);
    const prev = state.hover ? `${state.hover.side}${state.hover.v}` : "";
    const next = hit ? `${hit.side}${hit.v}` : "";
    if (prev !== next) {
      state.hover = hit;
      draw();
    }
  });
  els.canvas.addEventListener("pointerleave", () => {
    if (state.hover) {
      state.hover = null;
      draw();
    }
  });
  els.canvas.addEventListener("pointerdown", (e) => {
    els.canvas.setPointerCapture(e.pointerId);
    const rect = els.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = pickNodeAt(x, y);
    handleClick(hit);
  });
}

syncOutputs();
bind();
regenerate();

