"use strict";

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rng() {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function nowSeed() {
  const a = Date.now() >>> 0;
  const b = (performance.now() * 1000) >>> 0;
  return (a ^ (b + 0x9e3779b9)) >>> 0;
}

class Graph {
  constructor(n, p, rng) {
    this.n = n;
    this.adj = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) {
          this.adj[i * n + j] = 1;
          this.adj[j * n + i] = 1;
        }
      }
    }
  }
  hasEdge(i, j) {
    return this.adj[i * this.n + j] === 1;
  }
}

class Layout {
  constructor(n, rng) {
    this.n = n;
    this.pos = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = rng() * 2 - 1;
      const y = rng() * 2 - 1;
      this.pos[i * 4 + 0] = x;
      this.pos[i * 4 + 1] = y;
      this.pos[i * 4 + 2] = 0;
      this.pos[i * 4 + 3] = 0;
    }
  }

  step(graph, dt) {
    const n = this.n;
    const p = this.pos;

    const repel = 0.012;
    const spring = 0.030;
    const center = 0.040;
    const damp = 0.86;

    for (let i = 0; i < n; i++) {
      const ix = p[i * 4 + 0];
      const iy = p[i * 4 + 1];
      let fx = -ix * center;
      let fy = -iy * center;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const jx = p[j * 4 + 0];
        const jy = p[j * 4 + 1];
        let dx = ix - jx;
        let dy = iy - jy;
        const d2 = dx * dx + dy * dy + 0.010;
        const inv = 1 / d2;
        fx += dx * repel * inv;
        fy += dy * repel * inv;
      }

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (!graph.hasEdge(i, j)) continue;
        const jx = p[j * 4 + 0];
        const jy = p[j * 4 + 1];
        const dx = jx - ix;
        const dy = jy - iy;
        fx += dx * spring;
        fy += dy * spring;
      }

      const vx = (p[i * 4 + 2] + fx * dt) * damp;
      const vy = (p[i * 4 + 3] + fy * dt) * damp;
      p[i * 4 + 2] = vx;
      p[i * 4 + 3] = vy;
    }

    for (let i = 0; i < n; i++) {
      p[i * 4 + 0] += p[i * 4 + 2] * dt;
      p[i * 4 + 1] += p[i * 4 + 3] * dt;
      p[i * 4 + 0] = clamp(p[i * 4 + 0], -1.3, 1.3);
      p[i * 4 + 1] = clamp(p[i * 4 + 1], -1.3, 1.3);
    }
  }
}

function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const w = Math.max(2, Math.floor(rect.width * dpr));
  const h = Math.max(2, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height, dpr };
}

function drawGrid(ctx, w, h) {
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  const step = Math.max(26, Math.min(46, Math.floor(Math.min(w, h) / 14)));
  ctx.beginPath();
  for (let x = 0; x <= w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y <= h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function screenPos(layout, i, w, h) {
  const p = layout.pos;
  const x = p[i * 4 + 0];
  const y = p[i * 4 + 1];
  const pad = 26;
  const sx = pad + ((x + 1.35) / 2.7) * (w - pad * 2);
  const sy = pad + ((y + 1.35) / 2.7) * (h - pad * 2);
  return { x: sx, y: sy };
}

function nearestNode(layout, px, py, w, h, radius) {
  const n = layout.n;
  let best = -1;
  let bestD2 = radius * radius;
  for (let i = 0; i < n; i++) {
    const sp = screenPos(layout, i, w, h);
    const dx = sp.x - px;
    const dy = sp.y - py;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return best;
}

function checkPartialIsomorphism(pairs, gA, gB) {
  for (let i = 0; i < pairs.length; i++) {
    for (let j = 0; j < pairs.length; j++) {
      const ai = pairs[i].a;
      const aj = pairs[j].a;
      const bi = pairs[i].b;
      const bj = pairs[j].b;
      const eqA = ai === aj;
      const eqB = bi === bj;
      if (eqA !== eqB) {
        return { ok: false, reason: "Equality mismatch between picked vertices." };
      }
    }
  }

  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const ai = pairs[i].a;
      const aj = pairs[j].a;
      const bi = pairs[i].b;
      const bj = pairs[j].b;
      if (ai === aj || bi === bj) continue;
      const eA = gA.hasEdge(ai, aj);
      const eB = gB.hasEdge(bi, bj);
      if (eA !== eB) {
        return { ok: false, reason: "Adjacency mismatch among the picked vertices." };
      }
    }
  }

  return { ok: true, reason: "" };
}

function bestDuplicatorMove(spoilerSide, spoilerIdx, pairs, gA, gB, n) {
  const needSide = spoilerSide === "A" ? "B" : "A";
  const targetGraph = needSide === "A" ? gA : gB;
  const known = pairs;

  let best = { idx: 0, score: Infinity };
  for (let cand = 0; cand < n; cand++) {
    let score = 0;
    for (let k = 0; k < known.length; k++) {
      const a = known[k].a;
      const b = known[k].b;

      const sV = spoilerSide === "A" ? spoilerIdx : known[k].b;
      const sU = spoilerSide === "A" ? a : spoilerIdx;
      const oV = needSide === "A" ? cand : known[k].b;
      const oU = needSide === "A" ? a : cand;

      const eqSpoiler = sV === sU;
      const eqOther = oV === oU;
      if (eqSpoiler !== eqOther) score += 5;
    }

    for (let k = 0; k < known.length; k++) {
      const a = known[k].a;
      const b = known[k].b;
      if (spoilerSide === "A") {
        if (spoilerIdx === a || cand === b) continue;
        const eS = gA.hasEdge(spoilerIdx, a);
        const eO = gB.hasEdge(cand, b);
        if (eS !== eO) score += 1;
      } else {
        if (spoilerIdx === b || cand === a) continue;
        const eS = gB.hasEdge(spoilerIdx, b);
        const eO = gA.hasEdge(cand, a);
        if (eS !== eO) score += 1;
      }
    }

    score += Math.abs(cand - spoilerIdx) * 0.001;
    if (score < best.score) best = { idx: cand, score };
  }

  return best.idx;
}

function createAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.14;
  master.connect(ctx.destination);
  return { ctx, master };
}

function beep(audio, freq, ms) {
  if (!audio) return;
  const { ctx, master } = audio;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(1.0, t0 + 0.010);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + ms / 1000);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + ms / 1000 + 0.020);
}

function main() {
  const el = (id) => document.getElementById(id);

  const canvasA = el("canvasA");
  const canvasB = el("canvasB");

  const newGameBtn = el("newGameBtn");
  const resetBtn = el("resetBtn");
  const autoBtn = el("autoBtn");
  const soundBtn = el("soundBtn");

  const nodesRange = el("nodesRange");
  const roundsRange = el("roundsRange");
  const pARange = el("pA");
  const pBRange = el("pB");
  const nodesOut = el("nodesOut");
  const roundsOut = el("roundsOut");
  const pAOut = el("pAOut");
  const pBOut = el("pBOut");

  const roundNow = el("roundNow");
  const roundTotal = el("roundTotal");
  const turnLabel = el("turnLabel");
  const resultLabel = el("resultLabel");
  const pillA = el("pillA");
  const pillB = el("pillB");
  const pickedA = el("pickedA");
  const pickedB = el("pickedB");
  const hintA = el("hintA");
  const hintB = el("hintB");
  const pairsEl = el("pairs");
  const mappingNote = el("mappingNote");

  const state = {
    n: 10,
    rounds: 4,
    pA: 0.35,
    pB: 0.65,
    round: 0,
    turn: "spoiler",
    result: "In progress",
    pending: null,
    pairs: [],
    hoverA: -1,
    hoverB: -1,
    autoDup: false,
    soundOn: false,
    audio: null,
  };

  const world = {
    gA: null,
    gB: null,
    layA: null,
    layB: null,
    seed: nowSeed(),
  };

  function setHint(textA, textB) {
    hintA.textContent = textA || "";
    hintB.textContent = textB || "";
  }

  function updateUI() {
    nodesOut.value = String(state.n);
    roundsOut.value = String(state.rounds);
    pAOut.value = state.pA.toFixed(2);
    pBOut.value = state.pB.toFixed(2);

    roundNow.textContent = String(state.round);
    roundTotal.textContent = String(state.rounds);
    pillA.textContent = `p = ${state.pA.toFixed(2)}`;
    pillB.textContent = `p = ${state.pB.toFixed(2)}`;

    turnLabel.textContent = state.turn === "spoiler" ? "Spoiler" : "Duplicator";
    resultLabel.textContent = state.result;

    let countA = 0;
    let countB = 0;
    for (const pr of state.pairs) {
      if (typeof pr.a === "number") countA++;
      if (typeof pr.b === "number") countB++;
    }
    pickedA.textContent = `picked: ${countA}`;
    pickedB.textContent = `picked: ${countB}`;

    autoBtn.classList.toggle("on", state.autoDup);
    autoBtn.setAttribute("aria-pressed", state.autoDup ? "true" : "false");
    autoBtn.textContent = `Auto Duplicator: ${state.autoDup ? "on" : "off"}`;

    soundBtn.classList.toggle("on", state.soundOn);
    soundBtn.setAttribute("aria-pressed", state.soundOn ? "true" : "false");
    soundBtn.textContent = `Sound: ${state.soundOn ? "on" : "off"}`;

    pairsEl.innerHTML = "";
    for (let i = 0; i < state.pairs.length; i++) {
      const li = document.createElement("li");
      const a = state.pairs[i].a;
      const b = state.pairs[i].b;
      const sa = document.createElement("span");
      const sb = document.createElement("span");
      sa.className = "pairA";
      sb.className = "pairB";
      sa.textContent = `A${a}`;
      sb.textContent = `B${b}`;
      li.appendChild(sa);
      li.appendChild(document.createTextNode("  ↔  "));
      li.appendChild(sb);
      pairsEl.appendChild(li);
    }

    if (state.result !== "In progress") {
      mappingNote.textContent = "Game over. New graphs starts again, reset rounds keeps the graphs.";
    } else if (state.turn === "spoiler") {
      mappingNote.textContent = "Spoiler: pick a vertex in either structure.";
    } else {
      const side = state.pending ? state.pending.side : "A";
      const other = side === "A" ? "B" : "A";
      mappingNote.textContent = `Duplicator: answer in structure ${other}.`;
    }
  }

  function newGraphs() {
    world.seed = nowSeed();
    const rngA = mulberry32(world.seed ^ 0xa3b1c2d3);
    const rngB = mulberry32(world.seed ^ 0x1f2e3d4c);
    world.gA = new Graph(state.n, state.pA, rngA);
    world.gB = new Graph(state.n, state.pB, rngB);

    const lra = mulberry32(world.seed ^ 0x7f4a7c15);
    const lrb = mulberry32(world.seed ^ 0x9b2d6f21);
    world.layA = new Layout(state.n, lra);
    world.layB = new Layout(state.n, lrb);

    resetRounds();
  }

  function resetRounds() {
    state.round = 0;
    state.turn = "spoiler";
    state.result = "In progress";
    state.pending = null;
    state.pairs = [];
    setHint("Click any vertex to start.", "Click any vertex to start.");
    updateUI();
  }

  function endGame(who, reason) {
    state.result = who === "spoiler" ? "Spoiler wins" : "Duplicator wins";
    state.turn = "spoiler";
    state.pending = null;
    setHint(reason || "Game over.", reason || "Game over.");
    updateUI();
    if (state.soundOn) {
      if (who === "spoiler") {
        beep(state.audio, 180, 240);
        beep(state.audio, 130, 240);
      } else {
        beep(state.audio, 520, 150);
        beep(state.audio, 660, 190);
      }
    }
  }

  function registerPair(pendingSide, pendingIdx, answerIdx) {
    let a, b;
    if (pendingSide === "A") {
      a = pendingIdx;
      b = answerIdx;
    } else {
      a = answerIdx;
      b = pendingIdx;
    }
    state.pairs.push({ a, b });
    state.round = state.pairs.length;

    const check = checkPartialIsomorphism(state.pairs, world.gA, world.gB);
    if (!check.ok) {
      endGame("spoiler", check.reason);
      return;
    }

    if (state.round >= state.rounds) {
      endGame("duplicator", "You survived all rounds.");
      return;
    }

    state.turn = "spoiler";
    state.pending = null;
    setHint("Spoiler: pick a vertex in either structure.", "Spoiler: pick a vertex in either structure.");
    updateUI();
    if (state.soundOn) beep(state.audio, 420, 70);
  }

  function handlePick(side, idx) {
    if (state.result !== "In progress") return;
    if (idx < 0 || idx >= state.n) return;

    if (state.turn === "spoiler") {
      state.pending = { side, idx };
      state.turn = "duplicator";
      const other = side === "A" ? "B" : "A";
      setHint(
        side === "A" ? `Spoiler picked A${idx}. Duplicator: answer in B.` : "Duplicator: answer in A.",
        side === "B" ? `Spoiler picked B${idx}. Duplicator: answer in A.` : "Duplicator: answer in B."
      );
      updateUI();
      if (state.soundOn) beep(state.audio, 300, 60);

      if (state.autoDup) {
        const pick = bestDuplicatorMove(side, idx, state.pairs, world.gA, world.gB, state.n);
        window.setTimeout(() => {
          if (state.result !== "In progress") return;
          if (!state.pending) return;
          const ansSide = other;
          handlePick(ansSide, pick);
        }, 120);
      }
      return;
    }

    if (state.turn === "duplicator") {
      if (!state.pending) return;
      if (side === state.pending.side) {
        const other = side === "A" ? "B" : "A";
        setHint(`Pick in structure ${other}.`, `Pick in structure ${other}.`);
        if (state.soundOn) beep(state.audio, 120, 60);
        return;
      }
      registerPair(state.pending.side, state.pending.idx, idx);
    }
  }

  function drawSide(side, canvas, hoverIdx, pending, pairs) {
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    drawGrid(ctx, w, h);

    const graph = side === "A" ? world.gA : world.gB;
    const lay = side === "A" ? world.layA : world.layB;
    if (!graph || !lay) return;

    const col = side === "A" ? { node: "#8dd1ff", edge: "rgba(141,209,255,0.18)" } : { node: "#ffc08d", edge: "rgba(255,192,141,0.18)" };
    const ring = side === "A" ? "rgba(141,209,255,0.70)" : "rgba(255,192,141,0.70)";
    const pendingRing = "rgba(255,255,255,0.86)";

    const mapped = new Set();
    for (const pr of pairs) mapped.add(side === "A" ? pr.a : pr.b);

    let pendingIdx = -1;
    if (pending && pending.side === side) pendingIdx = pending.idx;

    ctx.save();
    ctx.lineWidth = 1.2;
    for (let i = 0; i < graph.n; i++) {
      const pi = screenPos(lay, i, w, h);
      for (let j = i + 1; j < graph.n; j++) {
        if (!graph.hasEdge(i, j)) continue;
        const pj = screenPos(lay, j, w, h);
        ctx.strokeStyle = col.edge;
        ctx.beginPath();
        ctx.moveTo(pi.x, pi.y);
        ctx.lineTo(pj.x, pj.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    const baseR = Math.max(10, Math.min(15, Math.floor(Math.min(w, h) / 24)));
    for (let i = 0; i < graph.n; i++) {
      const sp = screenPos(lay, i, w, h);
      const isHover = i === hoverIdx;
      const isMapped = mapped.has(i);
      const isPending = i === pendingIdx;
      const r = baseR + (isHover ? 2 : 0) + (isPending ? 2 : 0);

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath();
      ctx.arc(sp.x + 1.3, sp.y + 2.2, r + 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = col.node;
      ctx.globalAlpha = isHover ? 0.98 : 0.88;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (isMapped || isPending) {
        ctx.save();
        ctx.lineWidth = isPending ? 3.2 : 2.2;
        ctx.strokeStyle = isPending ? pendingRing : ring;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r + 4.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.60)";
      ctx.font = `600 ${Math.max(11, Math.floor(r * 0.86))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), sp.x, sp.y + 0.4);
      ctx.restore();
    }
  }

  function frame(t) {
    const dt = 0.016;
    if (world.gA && world.layA) world.layA.step(world.gA, dt);
    if (world.gB && world.layB) world.layB.step(world.gB, dt);
    drawSide("A", canvasA, state.hoverA, state.pending, state.pairs);
    drawSide("B", canvasB, state.hoverB, state.pending, state.pairs);
    requestAnimationFrame(frame);
  }

  function wireCanvas(side, canvas) {
    function localPos(ev) {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top, w: rect.width, h: rect.height };
    }

    canvas.addEventListener("pointermove", (ev) => {
      const lay = side === "A" ? world.layA : world.layB;
      if (!lay) return;
      const p = localPos(ev);
      const r = Math.max(16, Math.min(26, Math.floor(Math.min(p.w, p.h) / 18)));
      const idx = nearestNode(lay, p.x, p.y, p.w, p.h, r);
      if (side === "A") state.hoverA = idx;
      else state.hoverB = idx;
    });

    canvas.addEventListener("pointerleave", () => {
      if (side === "A") state.hoverA = -1;
      else state.hoverB = -1;
    });

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const lay = side === "A" ? world.layA : world.layB;
      if (!lay) return;
      const p = localPos(ev);
      const r = Math.max(16, Math.min(26, Math.floor(Math.min(p.w, p.h) / 18)));
      const idx = nearestNode(lay, p.x, p.y, p.w, p.h, r);
      if (idx !== -1) handlePick(side, idx);
    });

    canvas.addEventListener("keydown", (ev) => {
      if (state.result !== "In progress") return;
      const lay = side === "A" ? world.layA : world.layB;
      if (!lay) return;
      const max = state.n - 1;
      if (ev.key >= "0" && ev.key <= "9") {
        const d = Number(ev.key);
        if (d <= max) handlePick(side, d);
      }
    });
  }

  function readControls() {
    state.n = Number(nodesRange.value);
    state.rounds = Number(roundsRange.value);
    state.pA = Number(pARange.value);
    state.pB = Number(pBRange.value);
    updateUI();
  }

  nodesRange.addEventListener("input", () => {
    readControls();
    newGraphs();
  });
  roundsRange.addEventListener("input", () => {
    readControls();
    resetRounds();
  });
  pARange.addEventListener("input", () => {
    readControls();
    newGraphs();
  });
  pBRange.addEventListener("input", () => {
    readControls();
    newGraphs();
  });

  newGameBtn.addEventListener("click", () => {
    readControls();
    newGraphs();
  });
  resetBtn.addEventListener("click", () => {
    resetRounds();
  });

  autoBtn.addEventListener("click", () => {
    state.autoDup = !state.autoDup;
    updateUI();
    if (state.autoDup) {
      setHint("Auto Duplicator is on. Pick as Spoiler and see the response.", "Auto Duplicator is on. Pick as Spoiler and see the response.");
    } else {
      setHint("Auto Duplicator is off.", "Auto Duplicator is off.");
    }
  });

  soundBtn.addEventListener("click", async () => {
    state.soundOn = !state.soundOn;
    if (state.soundOn && !state.audio) {
      state.audio = createAudio();
    }
    if (state.audio && state.audio.ctx && state.audio.ctx.state === "suspended") {
      try {
        await state.audio.ctx.resume();
      } catch (_) {
        // ignore
      }
    }
    updateUI();
    if (state.soundOn) beep(state.audio, 520, 90);
  });

  wireCanvas("A", canvasA);
  wireCanvas("B", canvasB);

  const ro = new ResizeObserver(() => {
    fitCanvas(canvasA);
    fitCanvas(canvasB);
  });
  ro.observe(canvasA);
  ro.observe(canvasB);

  readControls();
  newGraphs();
  updateUI();
  requestAnimationFrame(frame);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", main);
} else {
  main();
}

