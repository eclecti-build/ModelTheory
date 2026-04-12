(() => {
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

  const ui = {
    subText: document.getElementById("subText"),
    newBtn: document.getElementById("new"),
    undoBtn: document.getElementById("undo"),
    near: document.getElementById("near"),
    rounds: document.getElementById("rounds"),
    roundsVal: document.getElementById("roundsVal"),
  };

  const DPR = Math.min(2, window.devicePixelRatio || 1);
  let W = 0;
  let H = 0;

  const COLORS = [
    { name: "A", fill: "rgba(158,243,255,.95)", glow: "rgba(158,243,255,.22)" },
    { name: "B", fill: "rgba(255,176,122,.95)", glow: "rgba(255,176,122,.20)" },
    { name: "C", fill: "rgba(183,255,158,.95)", glow: "rgba(183,255,158,.18)" },
  ];

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(rng, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function makeGraph(rng, n, p) {
    const colors = new Array(n).fill(0).map(() => (rng() * 3) | 0);
    const adj = Array.from({ length: n }, () => new Array(n).fill(false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    return { n, colors, adj };
  }

  function permuteGraph(G, perm) {
    const n = G.n;
    const colors = new Array(n);
    const adj = Array.from({ length: n }, () => new Array(n).fill(false));
    for (let i = 0; i < n; i++) colors[i] = G.colors[perm[i]];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = G.adj[perm[i]][perm[j]];
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    return { n, colors, adj };
  }

  function flipOneBit(rng, G) {
    const n = G.n;
    const out = {
      n,
      colors: G.colors.slice(),
      adj: G.adj.map((row) => row.slice()),
    };
    if (rng() < 0.55) {
      let i = (rng() * n) | 0;
      let j = (rng() * n) | 0;
      if (i === j) j = (j + 1) % n;
      if (i > j) [i, j] = [j, i];
      out.adj[i][j] = !out.adj[i][j];
      out.adj[j][i] = out.adj[i][j];
    } else {
      const i = (rng() * n) | 0;
      const c = out.colors[i];
      out.colors[i] = (c + 1 + ((rng() * 2) | 0)) % 3;
    }
    return out;
  }

  function layoutPositions(n, box, seed) {
    const rng = mulberry32(seed);
    const rrand = (a, b) => a + rng() * (b - a);
    const pts = new Array(n).fill(0).map(() => ({
      x: rrand(box.x + box.w * 0.20, box.x + box.w * 0.80),
      y: rrand(box.y + box.h * 0.22, box.y + box.h * 0.78),
      vx: rrand(-0.2, 0.2),
      vy: rrand(-0.2, 0.2),
    }));
    const steps = 220;
    const kRepel = 380;
    const kCenter = 0.0018;
    const damp = 0.94;
    const cx = box.x + box.w * 0.5;
    const cy = box.y + box.h * 0.54;

    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        p.vx += (cx - p.x) * kCenter;
        p.vy += (cy - p.y) * kCenter;
      }
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = pts[i];
          const b = pts[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy + 0.01;
          const f = (kRepel / d2) * 0.035;
          const fx = dx * f;
          const fy = dy * f;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx;
        p.y += p.vy;
        p.x = clamp(p.x, box.x + 20, box.x + box.w - 20);
        p.y = clamp(p.y, box.y + 20, box.y + box.h - 20);
      }
    }
    return pts;
  }

  function mappingIsConsistent(A, B, a2b) {
    const n = A.n;
    const mappedA = [];
    for (let a = 0; a < n; a++) if (a2b[a] !== -1) mappedA.push(a);
    for (let i = 0; i < mappedA.length; i++) {
      const a1 = mappedA[i];
      const b1 = a2b[a1];
      if (b1 < 0) return false;
      if (A.colors[a1] !== B.colors[b1]) return false;
      for (let j = i + 1; j < mappedA.length; j++) {
        const a2 = mappedA[j];
        const b2 = a2b[a2];
        if (b2 < 0) return false;
        if (A.adj[a1][a2] !== B.adj[b1][b2]) return false;
      }
    }
    return true;
  }

  function pickReply(A, B, a2b, b2a, pickedSide, pickedIdx, rng) {
    if (pickedSide === "A") {
      const forced = a2b[pickedIdx];
      if (forced !== -1) return forced;
      const candidates = [];
      for (let b = 0; b < B.n; b++) if (b2a[b] === -1) candidates.push(b);
      shuffle(rng, candidates);
      for (const b of candidates) {
        if (A.colors[pickedIdx] !== B.colors[b]) continue;
        let ok = true;
        for (let a = 0; a < A.n; a++) {
          const bb = a2b[a];
          if (bb === -1) continue;
          if (A.adj[pickedIdx][a] !== B.adj[b][bb]) {
            ok = false;
            break;
          }
        }
        if (ok) return b;
      }
      return candidates[0] ?? 0;
    } else {
      const forced = b2a[pickedIdx];
      if (forced !== -1) return forced;
      const candidates = [];
      for (let a = 0; a < A.n; a++) if (a2b[a] === -1) candidates.push(a);
      shuffle(rng, candidates);
      for (const a of candidates) {
        if (A.colors[a] !== B.colors[pickedIdx]) continue;
        let ok = true;
        for (let b = 0; b < B.n; b++) {
          const aa = b2a[b];
          if (aa === -1) continue;
          if (A.adj[a][aa] !== B.adj[pickedIdx][b]) {
            ok = false;
            break;
          }
        }
        if (ok) return a;
      }
      return candidates[0] ?? 0;
    }
  }

  const game = {
    seed: (Math.random() * 1e9) | 0,
    rng: mulberry32(1),
    roundsTotal: 6,
    round: 1,
    nearMiss: true,
    over: false,
    winner: null,
    A: null,
    B: null,
    posA: [],
    posB: [],
    a2b: [],
    b2a: [],
    lastPick: null,
    history: [],
  };

  function setMessage() {
    if (!game.over) {
      ui.subText.textContent = `Round ${game.round} of ${game.roundsTotal}. Click a node on either side.`;
      return;
    }
    if (game.winner === "Spoiler") {
      ui.subText.textContent = "Spoiler wins. The chosen points cannot match the same pattern.";
      return;
    }
    ui.subText.textContent = "Duplicator wins. After these rounds, the two sides still look the same here.";
  }

  function newPair() {
    game.seed = ((Math.random() * 1e9) | 0) ^ ((performance.now() * 1000) | 0);
    game.rng = mulberry32(game.seed);
    const rng = game.rng;

    const n = clamp(7 + ((rng() * 4) | 0), 7, 10);
    const p = 0.22 + rng() * 0.13;
    const base = makeGraph(rng, n, p);

    const perm = shuffle(rng, new Array(n).fill(0).map((_, i) => i));
    let other = permuteGraph(base, perm);
    if (game.nearMiss) other = flipOneBit(rng, other);

    game.A = base;
    game.B = other;
    game.a2b = new Array(n).fill(-1);
    game.b2a = new Array(n).fill(-1);
    game.round = 1;
    game.over = false;
    game.winner = null;
    game.history = [];
    game.lastPick = null;

    const padTop = 10;
    const boxA = { x: 0, y: padTop, w: W * 0.5, h: H - padTop };
    const boxB = { x: W * 0.5, y: padTop, w: W * 0.5, h: H - padTop };
    game.posA = layoutPositions(n, boxA, (game.seed ^ 0x2a2a2a2a) >>> 0);
    game.posB = layoutPositions(n, boxB, (game.seed ^ 0x7f4a1c33) >>> 0);
    setMessage();
    ui.undoBtn.disabled = true;
  }

  function pushHistory(entry) {
    game.history.push(entry);
    ui.undoBtn.disabled = game.history.length === 0;
  }

  function undo() {
    const h = game.history.pop();
    if (!h) return;
    game.over = false;
    game.winner = null;
    game.round = h.round;
    game.a2b = h.a2b.slice();
    game.b2a = h.b2a.slice();
    game.lastPick = h.lastPick;
    setMessage();
    ui.undoBtn.disabled = game.history.length === 0;
  }

  function applyPick(side, idx) {
    if (game.over) return;
    const rng = game.rng;
    pushHistory({
      round: game.round,
      a2b: game.a2b.slice(),
      b2a: game.b2a.slice(),
      lastPick: game.lastPick,
    });

    let a = -1;
    let b = -1;
    if (side === "A") {
      a = idx;
      b = pickReply(game.A, game.B, game.a2b, game.b2a, "A", a, rng);
    } else {
      b = idx;
      a = pickReply(game.A, game.B, game.a2b, game.b2a, "B", b, rng);
    }

    const hadA = game.a2b[a] !== -1;
    const hadB = game.b2a[b] !== -1;
    if (hadA && game.a2b[a] !== b) {
      game.over = true;
      game.winner = "Spoiler";
      game.lastPick = { side, idx, a, b, bad: true };
      setMessage();
      return;
    }
    if (hadB && game.b2a[b] !== a) {
      game.over = true;
      game.winner = "Spoiler";
      game.lastPick = { side, idx, a, b, bad: true };
      setMessage();
      return;
    }

    game.a2b[a] = b;
    game.b2a[b] = a;
    game.lastPick = { side, idx, a, b, bad: false };

    const ok = mappingIsConsistent(game.A, game.B, game.a2b);
    if (!ok) {
      game.over = true;
      game.winner = "Spoiler";
      setMessage();
      return;
    }

    game.round += 1;
    if (game.round > game.roundsTotal) {
      game.over = true;
      game.winner = "Duplicator";
      setMessage();
      return;
    }

    setMessage();
  }

  function hitTest(x, y) {
    const r = 15;
    const r2 = r * r;
    for (let i = 0; i < game.posA.length; i++) {
      const p = game.posA[i];
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy <= r2) return { side: "A", idx: i };
    }
    for (let i = 0; i < game.posB.length; i++) {
      const p = game.posB[i];
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy <= r2) return { side: "B", idx: i };
    }
    return null;
  }

  function drawGraph(G, pos, boxSideLabel) {
    const n = G.n;
    ctx.globalCompositeOperation = "source-over";

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!G.adj[i][j]) continue;
        const a = pos[i];
        const b = pos[j];
        ctx.strokeStyle = "rgba(234,241,251,.09)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    const labelX = boxSideLabel === "A" ? W * 0.25 : W * 0.75;
    ctx.fillStyle = "rgba(234,241,251,.08)";
    ctx.font = "600 14px ui-monospace, IBM Plex Mono, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(boxSideLabel, labelX, 12);

    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const c = COLORS[G.colors[i]];
      const mapped = boxSideLabel === "A" ? game.a2b[i] !== -1 : game.b2a[i] !== -1;

      ctx.fillStyle = c.glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = c.fill;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = mapped ? "rgba(234,241,251,.48)" : "rgba(234,241,251,.16)";
      ctx.lineWidth = mapped ? 2 : 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawMappings() {
    ctx.globalCompositeOperation = "lighter";
    for (let a = 0; a < game.a2b.length; a++) {
      const b = game.a2b[a];
      if (b === -1) continue;
      const pa = game.posA[a];
      const pb = game.posB[b];
      if (!pa || !pb) continue;
      const alpha = game.over && game.winner === "Spoiler" ? 0.10 : 0.14;
      ctx.strokeStyle = `rgba(158,243,255,${alpha})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(pa.x + 10, pa.y);
      ctx.bezierCurveTo(W * 0.48, pa.y, W * 0.52, pb.y, pb.x - 10, pb.y);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function drawFocus() {
    const lp = game.lastPick;
    if (!lp) return;
    const pa = game.posA[lp.a];
    const pb = game.posB[lp.b];
    if (!pa || !pb) return;
    const good = !lp.bad && !(game.over && game.winner === "Spoiler");
    const ring = good ? "rgba(234,241,251,.75)" : "rgba(255,123,123,.78)";

    ctx.strokeStyle = ring;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(pa.x, pa.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pb.x, pb.y, 20, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawDivider() {
    ctx.strokeStyle = "rgba(234,241,251,.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, 0);
    ctx.lineTo(W * 0.5, H);
    ctx.stroke();
  }

  function frame() {
    ctx.clearRect(0, 0, W, H);
    drawDivider();
    drawGraph(game.A, game.posA, "A");
    drawGraph(game.B, game.posB, "B");
    drawMappings();
    drawFocus();
    requestAnimationFrame(frame);
  }

  function canvasPoint(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * (W / r.width);
    const y = (ev.clientY - r.top) * (H / r.height);
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    const p = canvasPoint(ev);
    const hit = hitTest(p.x, p.y);
    if (!hit) return;
    applyPick(hit.side, hit.idx);
  });

  ui.newBtn.addEventListener("click", () => newPair());
  ui.undoBtn.addEventListener("click", () => undo());
  ui.near.addEventListener("change", () => {
    game.nearMiss = !!ui.near.checked;
    newPair();
  });
  ui.rounds.addEventListener("input", () => {
    game.roundsTotal = parseInt(ui.rounds.value, 10);
    ui.roundsVal.textContent = String(game.roundsTotal);
  });
  ui.rounds.addEventListener("change", () => {
    game.roundsTotal = parseInt(ui.rounds.value, 10);
    ui.roundsVal.textContent = String(game.roundsTotal);
    newPair();
  });

  window.addEventListener("resize", () => {
    resize();
    newPair();
  });

  ui.roundsVal.textContent = ui.rounds.value;
  game.roundsTotal = parseInt(ui.rounds.value, 10);
  game.nearMiss = !!ui.near.checked;

  resize();
  newPair();
  requestAnimationFrame(frame);
})();
