const STORAGE_KEY = "lfy-tue.backAndForth.v2";

const DIFFICULTIES = [
  { id: "easy", name: "Easy", n: 7, rounds: 5, p: 0.22 },
  { id: "normal", name: "Normal", n: 9, rounds: 6, p: 0.26 },
  { id: "hard", name: "Hard", n: 11, rounds: 7, p: 0.30 },
];

const PALETTE = [
  { name: "green", fill: "#50fa7b" },
  { name: "violet", fill: "#bd93f9" },
  { name: "pink", fill: "#ff79c6" },
];

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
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

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { difficultyId: "normal" };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.difficultyId !== "string") return { difficultyId: "normal" };
    return { difficultyId: parsed.difficultyId };
  } catch {
    return { difficultyId: "normal" };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function makeGraph(n, p, rng) {
  const colors = Array.from({ length: n }, () => Math.floor(rng() * PALETTE.length));
  const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (rng() < p) {
        adj[i][j] = true;
        adj[j][i] = true;
      }
    }
  }
  return { n, colors, adj };
}

function degree(g, i) {
  let d = 0;
  for (let j = 0; j < g.n; j++) if (g.adj[i][j]) d++;
  return d;
}

function otherSide(side) {
  return side === "A" ? "B" : "A";
}

function init() {
  const canvas = document.getElementById("board");
  const status = document.getElementById("status");
  const difficultyEl = document.getElementById("difficulty");
  const roundInfo = document.getElementById("roundInfo");

  const btnNew = document.getElementById("newGame");
  const btnEasier = document.getElementById("easier");
  const btnHarder = document.getElementById("harder");

  const ctx = canvas.getContext("2d", { alpha: true });
  const prefs = loadPrefs();

  let difficultyIndex = DIFFICULTIES.findIndex((d) => d.id === prefs.difficultyId);
  if (difficultyIndex < 0) difficultyIndex = 1;

  let game = null;
  let layout = null;
  let raf = 0;
  let lastNow = 0;

  function setStatus(text, tone = "neutral") {
    status.textContent = text;
    status.style.color =
      tone === "bad"
        ? "var(--bad)"
        : tone === "good"
          ? "var(--good)"
          : "rgba(255,255,255,0.92)";
  }

  function setDifficulty(idx) {
    difficultyIndex = clamp(idx, 0, DIFFICULTIES.length - 1);
    savePrefs({ difficultyId: DIFFICULTIES[difficultyIndex].id });
    newGame();
  }

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function computeLayout() {
    const w = canvas.width;
    const h = canvas.height;
    const cxA = w * 0.28;
    const cxB = w * 0.72;
    const cy = h * 0.52;
    const ring = Math.min(w, h) * 0.23;
    const nodeR = clamp(Math.min(w, h) * 0.030, 14, 28);

    const posA = [];
    const posB = [];
    for (let i = 0; i < game.A.n; i++) {
      const t = (i / game.A.n) * Math.PI * 2 - Math.PI / 2;
      posA.push({ x: cxA + Math.cos(t) * ring, y: cy + Math.sin(t) * ring });
    }
    for (let i = 0; i < game.B.n; i++) {
      const t = (i / game.B.n) * Math.PI * 2 - Math.PI / 2;
      posB.push({ x: cxB + Math.cos(t) * ring, y: cy + Math.sin(t) * ring });
    }

    return { w, h, nodeR, cxA, cxB, cy, ring, posA, posB };
  }

  function mappingAtoB() {
    return game.mapA;
  }

  function mappingBtoA() {
    return game.mapB;
  }

  function isConsistentNewPair(a, b) {
    if (mappingAtoB()[a] !== -1) return false;
    if (mappingBtoA()[b] !== -1) return false;
    if (game.A.colors[a] !== game.B.colors[b]) return false;

    for (let a2 = 0; a2 < game.A.n; a2++) {
      const b2 = mappingAtoB()[a2];
      if (b2 === -1) continue;
      const left = game.A.adj[a][a2];
      const right = game.B.adj[b][b2];
      if (left !== right) return false;
    }
    return true;
  }

  function candidateCountForPick(side, node) {
    const target = otherSide(side);
    if (side === "A") {
      let c = 0;
      for (let b = 0; b < game.B.n; b++) if (isConsistentNewPair(node, b)) c++;
      return c;
    }
    let c = 0;
    for (let a = 0; a < game.A.n; a++) if (isConsistentNewPair(a, node)) c++;
    return c;
  }

  function spoilerChoose() {
    const unmappedA = [];
    const unmappedB = [];
    for (let i = 0; i < game.A.n; i++) if (mappingAtoB()[i] === -1) unmappedA.push(i);
    for (let i = 0; i < game.B.n; i++) if (mappingBtoA()[i] === -1) unmappedB.push(i);

    const side =
      game.round % 2 === 1
        ? "A"
        : "B";

    const pool = side === "A" ? unmappedA : unmappedB;
    let best = pool[0] ?? 0;
    let bestScore = Infinity;

    for (const node of pool) {
      const cands = candidateCountForPick(side, node);
      const deg = side === "A" ? degree(game.A, node) : degree(game.B, node);
      const score = cands * 100 + Math.abs(deg - Math.round((side === "A" ? game.B : game.A).n * game.p));
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
      if (cands === 0) {
        best = node;
        break;
      }
    }

    game.pick = { side, node: best };
    game.phase = "await-user";

    const colorName = PALETTE[(side === "A" ? game.A : game.B).colors[best]].name;
    setStatus(
      `Spoiler picked ${side === "A" ? "left" : "right"} node ${best + 1} (${colorName}). Pick a match on the other side.`,
      "neutral"
    );
  }

  function applyUserChoice(clickedSide, clickedNode) {
    if (game.phase !== "await-user") return;
    const need = otherSide(game.pick.side);
    if (clickedSide !== need) {
      setStatus(`Pick on the ${need === "A" ? "left" : "right"} side.`, "neutral");
      return;
    }

    let a = -1;
    let b = -1;
    if (game.pick.side === "A") {
      a = game.pick.node;
      b = clickedNode;
    } else {
      a = clickedNode;
      b = game.pick.node;
    }

    if (mappingAtoB()[a] !== -1 || mappingBtoA()[b] !== -1) {
      setStatus("That node is already matched. Pick a fresh one.", "neutral");
      return;
    }

    if (game.A.colors[a] !== game.B.colors[b]) {
      game.phase = "lost";
      game.fail = { a, b, type: "color" };
      setStatus("No. Color mismatch. Spoiler wins.", "bad");
      return;
    }

    for (let a2 = 0; a2 < game.A.n; a2++) {
      const b2 = mappingAtoB()[a2];
      if (b2 === -1) continue;
      const left = game.A.adj[a][a2];
      const right = game.B.adj[b][b2];
      if (left !== right) {
        game.phase = "lost";
        game.fail = { a, b, a2, b2, type: "edge" };
        setStatus("No. The connections do not line up. Spoiler wins.", "bad");
        return;
      }
    }

    mappingAtoB()[a] = b;
    mappingBtoA()[b] = a;
    game.matched++;

    if (game.round >= game.rounds) {
      game.phase = "won";
      setStatus("You kept the match alive. Duplicator wins.", "good");
      return;
    }

    game.round++;
    spoilerChoose();
  }

  function pickFromPoint(x, y) {
    const r = layout.nodeR;
    let best = null;
    let bestD2 = Infinity;

    const consider = (side, i, p) => {
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r * r && d2 < bestD2) {
        bestD2 = d2;
        best = { side, node: i };
      }
    };

    for (let i = 0; i < layout.posA.length; i++) consider("A", i, layout.posA[i]);
    for (let i = 0; i < layout.posB.length; i++) consider("B", i, layout.posB[i]);
    return best;
  }

  function draw(now) {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - lastNow) / 1000 || 0);
    lastNow = now;

    resizeCanvas();
    layout = computeLayout();

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // center divider
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.12);
    ctx.lineTo(w / 2, h * 0.92);
    ctx.stroke();
    ctx.restore();

    function drawGraph(g, side, pos, tint) {
      // edges
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 2;
      for (let i = 0; i < g.n; i++) {
        for (let j = i + 1; j < g.n; j++) {
          if (!g.adj[i][j]) continue;
          ctx.beginPath();
          ctx.moveTo(pos[i].x, pos[i].y);
          ctx.lineTo(pos[j].x, pos[j].y);
          ctx.stroke();
        }
      }
      ctx.restore();

      // nodes
      const r = layout.nodeR;
      for (let i = 0; i < g.n; i++) {
        const c = PALETTE[g.colors[i]];
        const mapped = side === "A" ? mappingAtoB()[i] !== -1 : mappingBtoA()[i] !== -1;
        const isPick = game && game.pick && game.phase === "await-user" && game.pick.side === side && game.pick.node === i;

        // node fill
        ctx.save();
        ctx.beginPath();
        ctx.arc(pos[i].x, pos[i].y, r, 0, Math.PI * 2);
        ctx.fillStyle = c.fill;
        ctx.globalAlpha = mapped ? 0.92 : 0.78;
        ctx.fill();

        // outline
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.stroke();
        ctx.restore();

        // ring for matched
        if (mapped) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos[i].x, pos[i].y, r + 6, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,255,255,0.85)";
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.85;
          ctx.stroke();
          ctx.restore();
        }

        // pulse for spoiler pick
        if (isPick) {
          const t = now / 1000;
          const pulse = 0.55 + 0.45 * Math.sin(t * 4.2);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos[i].x, pos[i].y, r + 10 + pulse * 2, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,255,255,0.92)";
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.30 + pulse * 0.25;
          ctx.stroke();
          ctx.restore();
        }

        // labels
        ctx.save();
        ctx.fillStyle = "rgba(10,12,20,0.92)";
        ctx.font = `700 ${Math.max(11, Math.round(r * 0.75))}px var(--mono)`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), pos[i].x, pos[i].y + 0.5);
        ctx.restore();
      }

      // failure witness highlight
      if (game && game.phase === "lost" && game.fail) {
        const f = game.fail;
        const a = f.a;
        const b = f.b;
        if (side === "A" && Number.isInteger(a)) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos[a].x, pos[a].y, layout.nodeR + 14, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,85,85,0.95)";
          ctx.lineWidth = 4;
          ctx.globalAlpha = 0.8;
          ctx.stroke();
          ctx.restore();
        }
        if (side === "B" && Number.isInteger(b)) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos[b].x, pos[b].y, layout.nodeR + 14, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,85,85,0.95)";
          ctx.lineWidth = 4;
          ctx.globalAlpha = 0.8;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (!game) return;
    drawGraph(game.A, "A", layout.posA, "rgba(139,233,253,0.55)");
    drawGraph(game.B, "B", layout.posB, "rgba(255,184,108,0.55)");

    // top labels
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = `700 ${Math.round(Math.max(12, Math.min(18, layout.nodeR * 0.8)))}px var(--sans)`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Left", layout.cxA, layout.h * 0.10);
    ctx.fillText("Right", layout.cxB, layout.h * 0.10);
    ctx.restore();
  }

  function newGame() {
    const d = DIFFICULTIES[difficultyIndex];
    const seed = Math.floor(Math.random() * 2 ** 31);
    const rng = mulberry32(seed);

    game = {
      seed,
      difficultyId: d.id,
      rounds: d.rounds,
      round: 1,
      p: d.p,
      A: makeGraph(d.n, d.p, rng),
      B: makeGraph(d.n, d.p, rng),
      mapA: Array.from({ length: d.n }, () => -1),
      mapB: Array.from({ length: d.n }, () => -1),
      matched: 0,
      phase: "init",
      pick: null,
      fail: null,
    };

    difficultyEl.textContent = `Difficulty: ${d.name}`;
    roundInfo.textContent = `Rounds: ${d.rounds}`;

    game.phase = "playing";
    game.fail = null;
    spoilerChoose();
    setRoundBadge();
  }

  function setRoundBadge() {
    const d = DIFFICULTIES[difficultyIndex];
    roundInfo.textContent = `Round ${game ? game.round : 0} of ${d.rounds}`;
  }

  btnNew.addEventListener("click", () => newGame());
  btnEasier.addEventListener("click", () => setDifficulty(difficultyIndex - 1));
  btnHarder.addEventListener("click", () => setDifficulty(difficultyIndex + 1));

  canvas.addEventListener("pointerdown", (e) => {
    if (!game) return;
    if (game.phase !== "await-user") return;

    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / rect.width;
    const x = (e.clientX - rect.left) * dpr;
    const y = (e.clientY - rect.top) * dpr;
    const pick = pickFromPoint(x, y);
    if (!pick) return;
    applyUserChoice(pick.side, pick.node);
    setRoundBadge();
  });

  window.addEventListener("resize", () => {
    resizeCanvas();
    layout = computeLayout();
  });

  resizeCanvas();
  newGame();

  raf = requestAnimationFrame(draw);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
