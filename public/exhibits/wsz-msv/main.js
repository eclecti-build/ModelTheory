(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const seedEl = /** @type {HTMLInputElement} */ ($("#seed"));
  const roundsEl = /** @type {HTMLInputElement} */ ($("#rounds"));
  const nodesEl = /** @type {HTMLInputElement} */ ($("#nodes"));
  const densityEl = /** @type {HTMLInputElement} */ ($("#density"));
  const regenEl = /** @type {HTMLButtonElement} */ ($("#regen"));
  const resetEl = /** @type {HTMLButtonElement} */ ($("#reset"));
  const undoEl = /** @type {HTMLButtonElement} */ ($("#undo"));
  const autoDupEl = /** @type {HTMLInputElement} */ ($("#autoDup"));
  const stateTextEl = $("#stateText");
  const mapTextEl = $("#mapText");
  const canvas = /** @type {HTMLCanvasElement} */ ($("#canvas"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

  const STORAGE_KEY = "wsz-msv:ef:v1";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seedStr) {
    const gen = xmur3(seedStr);
    const a = gen();
    return mulberry32(a);
  }

  function randInt(rng, lo, hiInclusive) {
    return lo + Math.floor(rng() * (hiInclusive - lo + 1));
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function formatPairList(pairs) {
    if (!pairs.length) return "∅";
    return pairs
      .map((p, i) => `${i + 1}. L${p.left + 1} ↔ R${p.right + 1}`)
      .join("\n");
  }

  /** @typedef {{ n: number; colors: number[]; adj: boolean[][] }} Graph */
  /** @typedef {{ left: number; right: number; spoilerSide: "left" | "right" }} Pair */

  /** @type {Graph} */
  let Gleft;
  /** @type {Graph} */
  let Gright;

  /** @type {{x:number,y:number}[]} */
  let posLeft = [];
  /** @type {{x:number,y:number}[]} */
  let posRight = [];

  /** @type {{ w: number; h: number; dpr: number }} */
  let surface = { w: 0, h: 0, dpr: 1 };

  /** @type {"spoiler" | "dup" | "ended"} */
  let phase = "spoiler";
  /** @type {number} */
  let round = 0;
  /** @type {number} */
  let maxRounds = 6;
  /** @type {Pair[]} */
  let pairs = [];
  /** @type {{side:"left"|"right"; node:number} | null} */
  let pending = null;
  /** @type {{ winner: "Spoiler" | "Duplicator" | null; reason: string }} */
  let outcome = { winner: null, reason: "" };

  const palette = [
    { fill: "#7cc3ff", stroke: "rgba(124,195,255,0.35)" },
    { fill: "#ba78ff", stroke: "rgba(186,120,255,0.35)" },
    { fill: "#4fe3c2", stroke: "rgba(79,227,194,0.35)" },
  ];

  function defaultSeed() {
    const t = Date.now().toString(36);
    const r = Math.floor(Math.random() * 1e9).toString(36);
    return `wsz-${t}-${r}`.slice(0, 18);
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function saveSettings() {
    try {
      const data = {
        seed: seedEl.value,
        rounds: Number(roundsEl.value),
        nodes: Number(nodesEl.value),
        density: Number(densityEl.value),
        autoDup: !!autoDupEl.checked,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function makeGraph(rng, n, densityPct) {
    /** @type {Graph} */
    const g = {
      n,
      colors: new Array(n).fill(0).map(() => randInt(rng, 0, palette.length - 1)),
      adj: new Array(n).fill(0).map(() => new Array(n).fill(false)),
    };
    const p = clamp(densityPct / 100, 0.02, 0.98);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) {
          g.adj[i][j] = true;
          g.adj[j][i] = true;
        }
      }
    }
    return g;
  }

  function recomputeLayout() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(340, Math.floor(rect.height));
    surface = { w, h, dpr };
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = 26;
    const gap = Math.max(22, Math.floor(w * 0.06));
    const panelW = Math.floor((w - pad * 2 - gap) / 2);
    const panelH = h - pad * 2;
    const leftBox = { x: pad, y: pad, w: panelW, h: panelH };
    const rightBox = { x: pad + panelW + gap, y: pad, w: panelW, h: panelH };

    posLeft = layoutNodes(Gleft, leftBox);
    posRight = layoutNodes(Gright, rightBox);
  }

  function layoutNodes(g, box) {
    const n = g.n;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const radius = Math.max(60, Math.min(box.w, box.h) * 0.34);
    const rng = makeRng(seedEl.value + "|layout|" + box.x);
    const jitter = Math.max(5, radius * 0.09);
    /** @type {{x:number,y:number}[]} */
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const jx = (rng() * 2 - 1) * jitter;
      const jy = (rng() * 2 - 1) * jitter;
      pts.push({
        x: cx + Math.cos(a) * radius + jx,
        y: cy + Math.sin(a) * radius + jy,
      });
    }
    return pts;
  }

  function resetGameState() {
    phase = "spoiler";
    round = 0;
    pairs = [];
    pending = null;
    outcome = { winner: null, reason: "" };
    updateHud();
  }

  function endGame(winner, reason) {
    phase = "ended";
    outcome = { winner, reason };
    pending = null;
    updateHud();
  }

  function mappedSets() {
    const leftUsed = new Set();
    const rightUsed = new Set();
    for (const p of pairs) {
      leftUsed.add(p.left);
      rightUsed.add(p.right);
    }
    return { leftUsed, rightUsed };
  }

  function tryAddPair(leftNode, rightNode, spoilerSide) {
    const { leftUsed, rightUsed } = mappedSets();
    if (leftUsed.has(leftNode) || rightUsed.has(rightNode)) {
      return { ok: false, reason: "Not one-to-one. A node was reused." };
    }
    if (Gleft.colors[leftNode] !== Gright.colors[rightNode]) {
      return { ok: false, reason: "Colors do not match under the pairing." };
    }
    for (const p of pairs) {
      const lOld = p.left;
      const rOld = p.right;
      const eL = Gleft.adj[lOld][leftNode];
      const eR = Gright.adj[rOld][rightNode];
      if (eL !== eR) {
        return { ok: false, reason: "Adjacency does not match under the pairing." };
      }
    }
    pairs.push({ left: leftNode, right: rightNode, spoilerSide });
    round = pairs.length;
    if (round >= maxRounds) {
      return { ok: true, done: true };
    }
    return { ok: true, done: false };
  }

  function updateHud() {
    const turns = maxRounds;
    if (phase === "ended") {
      const title = outcome.winner ? `${outcome.winner} wins.` : "Game ended.";
      stateTextEl.textContent = `${title} ${outcome.reason}`;
    } else {
      const who =
        phase === "spoiler"
          ? "Spoiler: pick any node on either side."
          : "Duplicator: reply on the other side.";
      const rtxt = `Round ${Math.min(round + (phase === "dup" ? 1 : 0), turns)} of ${turns}.`;
      const extra =
        pending && phase === "dup"
          ? ` Spoiler picked ${pending.side === "left" ? "L" : "R"}${pending.node + 1}.`
          : "";
      stateTextEl.textContent = `${rtxt} ${who}${extra}`;
    }
    mapTextEl.textContent = formatPairList(pairs);
  }

  function regenerate() {
    const seedStr = seedEl.value || defaultSeed();
    seedEl.value = seedStr;

    maxRounds = clamp(Number(roundsEl.value) || 6, 1, 12);
    roundsEl.value = String(maxRounds);

    const n = clamp(Number(nodesEl.value) || 14, 6, 22);
    nodesEl.value = String(n);

    const dens = clamp(Number(densityEl.value) || 22, 5, 80);
    densityEl.value = String(dens);

    const rngL = makeRng(seedStr + "|L");
    const rngR = makeRng(seedStr + "|R");
    Gleft = makeGraph(rngL, n, dens);
    Gright = makeGraph(rngR, n, dens);

    resetGameState();
    recomputeLayout();
    saveSettings();
  }

  function hitTest(side, x, y) {
    const pts = side === "left" ? posLeft : posRight;
    const n = pts.length;
    const r = Math.max(10, Math.min(18, Math.min(surface.w, surface.h) * 0.018));
    let best = -1;
    let bestD2 = r * r;
    for (let i = 0; i < n; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  function tryAutoDuplicate() {
    if (!autoDupEl.checked) return;
    if (phase !== "dup" || !pending) return;

    const targetSide = pending.side === "left" ? "right" : "left";
    const targetGraph = targetSide === "left" ? Gleft : Gright;
    const { leftUsed, rightUsed } = mappedSets();

    const candidates = [];
    for (let i = 0; i < targetGraph.n; i++) {
      const used = targetSide === "left" ? leftUsed.has(i) : rightUsed.has(i);
      if (!used) candidates.push(i);
    }
    const rng = makeRng(seedEl.value + "|autodup|" + pairs.length);
    for (let t = 0; t < Math.min(300, candidates.length * 3); t++) {
      const cand = pick(rng, candidates);
      const leftNode = pending.side === "left" ? pending.node : cand;
      const rightNode = pending.side === "left" ? cand : pending.node;
      const check = checkCandidate(leftNode, rightNode);
      if (check.ok) {
        completeDuplicatePick(targetSide, cand, true);
        return;
      }
    }

    endGame("Spoiler", "No legal reply remains.");
  }

  function checkCandidate(leftNode, rightNode) {
    const { leftUsed, rightUsed } = mappedSets();
    if (leftUsed.has(leftNode) || rightUsed.has(rightNode)) {
      return { ok: false };
    }
    if (Gleft.colors[leftNode] !== Gright.colors[rightNode]) {
      return { ok: false };
    }
    for (const p of pairs) {
      const eL = Gleft.adj[p.left][leftNode];
      const eR = Gright.adj[p.right][rightNode];
      if (eL !== eR) return { ok: false };
    }
    return { ok: true };
  }

  function completeDuplicatePick(side, node, fromAuto) {
    if (!pending || phase !== "dup") return;
    const other = pending.side;
    if (side === other) return;

    const leftNode = pending.side === "left" ? pending.node : node;
    const rightNode = pending.side === "left" ? node : pending.node;
    const spoilerSide = pending.side;
    const res = tryAddPair(leftNode, rightNode, spoilerSide);
    if (!res.ok) {
      endGame("Spoiler", res.reason);
      return;
    }
    pending = null;
    phase = "spoiler";
    updateHud();
    if (res.done) {
      endGame("Duplicator", "All rounds completed without breaking the matching.");
    } else {
      if (!fromAuto) saveSettings();
    }
  }

  function onCanvasClick(ev) {
    if (phase === "ended") return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;

    const pad = 26;
    const gap = Math.max(22, Math.floor(surface.w * 0.06));
    const panelW = Math.floor((surface.w - pad * 2 - gap) / 2);
    const leftX0 = pad;
    const leftX1 = pad + panelW;
    const rightX0 = pad + panelW + gap;
    const rightX1 = rightX0 + panelW;

    let side = null;
    if (x >= leftX0 && x <= leftX1) side = "left";
    if (x >= rightX0 && x <= rightX1) side = "right";
    if (!side) return;

    const idx = hitTest(side, x, y);
    if (idx < 0) return;

    if (phase === "spoiler") {
      pending = { side, node: idx };
      phase = "dup";
      updateHud();
      tryAutoDuplicate();
      return;
    }

    if (phase === "dup") {
      completeDuplicatePick(side, idx, false);
    }
  }

  function undoLast() {
    if (pending) {
      pending = null;
      phase = "spoiler";
      outcome = { winner: null, reason: "" };
      updateHud();
      return;
    }
    if (!pairs.length) {
      outcome = { winner: null, reason: "" };
      phase = "spoiler";
      updateHud();
      return;
    }
    pairs.pop();
    round = pairs.length;
    outcome = { winner: null, reason: "" };
    phase = "spoiler";
    pending = null;
    updateHud();
  }

  function draw() {
    const w = surface.w;
    const h = surface.h;
    ctx.clearRect(0, 0, w, h);

    const pad = 26;
    const gap = Math.max(22, Math.floor(w * 0.06));
    const panelW = Math.floor((w - pad * 2 - gap) / 2);
    const panelH = h - pad * 2;
    const leftBox = { x: pad, y: pad, w: panelW, h: panelH };
    const rightBox = { x: pad + panelW + gap, y: pad, w: panelW, h: panelH };

    drawPanel(leftBox, "Left");
    drawPanel(rightBox, "Right");

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(leftBox.x + leftBox.w + gap / 2, pad + 10);
    ctx.lineTo(leftBox.x + leftBox.w + gap / 2, pad + panelH - 10);
    ctx.stroke();
    ctx.restore();

    drawGraph(Gleft, posLeft, leftBox, "left");
    drawGraph(Gright, posRight, rightBox, "right");

    drawMatchingLines(leftBox, rightBox);

    requestAnimationFrame(draw);
  }

  function drawPanel(box, label) {
    ctx.save();
    const r = 16;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    roundRect(ctx, box.x, box.y, box.w, box.h, r);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "rgba(232,235,242,0.70)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace";
    ctx.fillText(label, box.x + 10, box.y + 18);
    ctx.restore();
  }

  function drawGraph(g, pts, box, side) {
    if (!g) return;
    const n = g.n;
    const { leftUsed, rightUsed } = mappedSets();
    const used = side === "left" ? leftUsed : rightUsed;

    ctx.save();

    // Edges
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!g.adj[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        const c = g.colors[i];
        ctx.strokeStyle = palette[c].stroke;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Nodes
    const nodeR = Math.max(10, Math.min(18, Math.min(surface.w, surface.h) * 0.018));
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const c = palette[g.colors[i]];
      const isPending = pending && pending.side === side && pending.node === i;
      const isUsed = used.has(i);
      const isInPairs = isMappedNode(side, i);

      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fillStyle = c.fill;
      ctx.fill();

      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.stroke();

      if (isInPairs) {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "rgba(255,255,255,0.72)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, nodeR + 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isPending) {
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(255,225,132,0.95)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, nodeR + 6, 0, Math.PI * 2);
        ctx.stroke();
      } else if (phase === "dup" && pending && pending.side !== side && !isUsed) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(124,195,255,0.22)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, nodeR + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(10,12,18,0.85)";
      ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    }

    // Little legend
    const lx = box.x + 10;
    const ly = box.y + box.h - 12;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(232,235,242,0.70)";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, Noto Sans, Liberation Sans, sans-serif";
    ctx.fillText("Color is a unary predicate.", lx, ly);

    ctx.restore();
  }

  function isMappedNode(side, idx) {
    for (const p of pairs) {
      if (side === "left" && p.left === idx) return true;
      if (side === "right" && p.right === idx) return true;
    }
    return false;
  }

  function drawMatchingLines(leftBox, rightBox) {
    if (!pairs.length) return;
    const midX = leftBox.x + leftBox.w + Math.max(22, Math.floor(surface.w * 0.06)) / 2;
    const nodeR = Math.max(10, Math.min(18, Math.min(surface.w, surface.h) * 0.018));

    ctx.save();
    ctx.lineWidth = 2;
    for (let i = 0; i < pairs.length; i++) {
      const p = pairs[i];
      const a = posLeft[p.left];
      const b = posRight[p.right];
      const c = palette[Gleft.colors[p.left]].fill;
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(midX, a.y, midX, b.y, b.x, b.y);
      ctx.stroke();

      ctx.fillStyle = c;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 2.5, 0, Math.PI * 2);
      ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // index tag near the middle
      const t = 0.5;
      const mx = bezierAt(a.x, midX, midX, b.x, t);
      const my = bezierAt(a.y, a.y, b.y, b.y, t);
      ctx.fillStyle = "rgba(0,0,0,0.40)";
      ctx.strokeStyle = "rgba(255,255,255,0.10)";
      ctx.lineWidth = 1;
      const bw = 18;
      const bh = 16;
      roundRect(ctx, mx - bw / 2, my - bh / 2, bw, bh, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(232,235,242,0.85)";
      ctx.font =
        "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), mx, my + 0.5);
    }

    if (pending && phase === "dup") {
      const p = pending;
      const a = p.side === "left" ? posLeft[p.node] : posRight[p.node];
      ctx.strokeStyle = "rgba(255,225,132,0.20)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(a.x, a.y, nodeR + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  function bezierAt(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return (
      u * u * u * p0 +
      3 * u * u * t * p1 +
      3 * u * t * t * p2 +
      t * t * t * p3
    );
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function wireUi() {
    const saved = loadSettings();
    seedEl.value = saved?.seed || defaultSeed();
    roundsEl.value = String(clamp(saved?.rounds ?? 6, 1, 12));
    nodesEl.value = String(clamp(saved?.nodes ?? 14, 6, 22));
    densityEl.value = String(clamp(saved?.density ?? 22, 5, 80));
    autoDupEl.checked = !!saved?.autoDup;

    regenEl.addEventListener("click", regenerate);
    resetEl.addEventListener("click", () => {
      resetGameState();
      saveSettings();
    });
    undoEl.addEventListener("click", () => {
      undoLast();
      saveSettings();
    });

    for (const el of [seedEl, roundsEl, nodesEl, densityEl]) {
      el.addEventListener("change", () => {
        regenerate();
      });
    }
    autoDupEl.addEventListener("change", () => {
      saveSettings();
      tryAutoDuplicate();
    });

    canvas.addEventListener("click", onCanvasClick);
    window.addEventListener("resize", () => {
      recomputeLayout();
    });
  }

  function boot() {
    wireUi();
    regenerate();
    updateHud();
    recomputeLayout();
    requestAnimationFrame(draw);
  }

  boot();
})();
