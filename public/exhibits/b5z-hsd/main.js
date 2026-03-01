(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const canvas = $("canvas");
  const hintEl = $("hint");
  const noteEl = $("note");

  const modeEl = $("mode");
  const nEl = $("n");
  const pEl = $("p");
  const kEl = $("k");
  const nValEl = $("nVal");
  const pValEl = $("pVal");
  const kValEl = $("kVal");

  const roundEl = $("round");
  const goalEl = $("goal");
  const resultEl = $("result");

  const newGameBtn = $("newGame");
  const resetMapBtn = $("resetMap");
  const autoPlayBtn = $("autoPlay");

  if (!canvas || !hintEl) return;
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const palette = {
    left: "#6ee7ff",
    right: "#caa6ff",
    map: "#ffe27a",
    bgStroke: "rgba(255,255,255,0.08)",
    edgeLeft: "rgba(110,231,255,0.12)",
    edgeRight: "rgba(202,166,255,0.12)",
    text: "rgba(231,237,246,0.92)",
    muted: "rgba(167,181,201,0.90)",
    faint: "rgba(167,181,201,0.55)",
    bad: "#ff5a6b",
    good: "#6cffb2",
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function makeAdj(n) {
    const A = Array.from({ length: n }, () => new Uint8Array(n));
    return A;
  }

  function randomGraph(n, p, rng) {
    const A = makeAdj(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const bit = rng() < p ? 1 : 0;
        A[i][j] = bit;
        A[j][i] = bit;
      }
    }
    return A;
  }

  function degrees(A) {
    const n = A.length;
    const d = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const row = A[i];
      for (let j = 0; j < n; j++) s += row[j];
      d[i] = s;
    }
    return d;
  }

  function permutedCopy(A, permLeftToRight) {
    const n = A.length;
    const B = makeAdj(n);
    for (let i = 0; i < n; i++) {
      const ii = permLeftToRight[i];
      for (let j = i + 1; j < n; j++) {
        const jj = permLeftToRight[j];
        const bit = A[i][j];
        B[ii][jj] = bit;
        B[jj][ii] = bit;
      }
    }
    return B;
  }

  function flipEdgesSym(A, rate, rng) {
    const n = A.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < rate) {
          const bit = A[i][j] ? 0 : 1;
          A[i][j] = bit;
          A[j][i] = bit;
        }
      }
    }
  }

  function invPerm(perm) {
    const inv = new Int32Array(perm.length);
    for (let i = 0; i < perm.length; i++) inv[perm[i]] = i;
    return inv;
  }

  function countViolationsIfAdd(A, B, mapLtoR, u, v) {
    const n = A.length;
    let violations = 0;
    for (let uu = 0; uu < n; uu++) {
      const vv = mapLtoR[uu];
      if (vv < 0) continue;
      if (uu === u) continue;
      if (A[u][uu] !== B[v][vv]) violations++;
    }
    return violations;
  }

  function checkPartialIso(A, B, mapLtoR) {
    const n = A.length;
    for (let i = 0; i < n; i++) {
      const ri = mapLtoR[i];
      if (ri < 0) continue;
      for (let j = i + 1; j < n; j++) {
        const rj = mapLtoR[j];
        if (rj < 0) continue;
        if (A[i][j] !== B[ri][rj]) return false;
      }
    }
    return true;
  }

  function fmtDensity(p) {
    return (Math.round(p * 100) / 100).toFixed(2);
  }

  const storageKey = "b5z-hsd:settings:v1";
  function loadSettings() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== "object") return null;
      return s;
    } catch {
      return null;
    }
  }
  function saveSettings(s) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(s));
    } catch {
      // ignore
    }
  }

  const defaults = {
    mode: "near",
    n: 12,
    p: 0.34,
    k: 8,
  };

  const settings = { ...defaults, ...(loadSettings() || {}) };

  modeEl.value = settings.mode;
  nEl.value = String(settings.n);
  pEl.value = String(settings.p);
  kEl.value = String(settings.k);

  function syncLabels() {
    nValEl.textContent = String(nEl.value);
    pValEl.textContent = fmtDensity(parseFloat(pEl.value));
    kValEl.textContent = String(kEl.value);
    goalEl.textContent = String(kEl.value);
  }
  syncLabels();

  const view = {
    panX: 0,
    panY: 0,
    zoom: 1,
  };

  const interaction = {
    hover: null,
    isDragging: false,
    dragStart: { x: 0, y: 0 },
    panStart: { x: 0, y: 0 },
    lastPointer: { x: 0, y: 0 },
  };

  const game = {
    rng: mulberry32((Math.random() * 1e9) | 0),
    n: settings.n,
    p: settings.p,
    k: settings.k,
    mode: settings.mode,
    A: makeAdj(settings.n),
    B: makeAdj(settings.n),
    degA: new Int32Array(settings.n),
    degB: new Int32Array(settings.n),
    mapLtoR: new Int32Array(settings.n).fill(-1),
    mapRtoL: new Int32Array(settings.n).fill(-1),
    round: 0,
    finished: false,
    winner: "none",
    lastMove: "",
    permLtoR: null,
    invRtoL: null,
    seed: ((Math.random() * 1e9) | 0) >>> 0,
  };

  function setResult(text, kind) {
    resultEl.textContent = text;
    if (kind === "good") {
      resultEl.style.color = palette.good;
    } else if (kind === "bad") {
      resultEl.style.color = palette.bad;
    } else {
      resultEl.style.color = "";
    }
  }

  function setHint(text) {
    hintEl.textContent = text;
  }

  function updateNote() {
    if (!noteEl) return;
    const m = game.mode;
    if (m === "mirror") {
      noteEl.textContent = "Mirror mode: the right graph is a relabeling of the left. A perfect response exists.";
    } else if (m === "near") {
      noteEl.textContent = "Near mode: start from a relabeling, then flip a few edges. Similar, but not identical.";
    } else {
      noteEl.textContent = "Random mode: two unrelated graphs. Spoiler often finds a mismatch quickly.";
    }
  }

  function clearMapping() {
    game.mapLtoR.fill(-1);
    game.mapRtoL.fill(-1);
    game.round = 0;
    game.finished = false;
    game.winner = "none";
    game.lastMove = "";
    roundEl.textContent = "0";
    setResult("Ready", "neutral");
    setHint("Click a vertex on either side.");
  }

  function newGame(seedOverride) {
    const mode = modeEl.value;
    const n = parseInt(nEl.value, 10);
    const p = parseFloat(pEl.value);
    const k = parseInt(kEl.value, 10);

    game.mode = mode;
    game.n = n;
    game.p = p;
    game.k = k;
    game.seed = (seedOverride ?? ((Math.random() * 1e9) | 0)) >>> 0;
    game.rng = mulberry32(game.seed);

    const rng = game.rng;

    const A = randomGraph(n, p, rng);
    let B;
    let perm = null;
    let inv = null;

    if (mode === "mirror" || mode === "near") {
      const permArr = Array.from({ length: n }, (_, i) => i);
      shuffle(permArr, rng);
      perm = Int32Array.from(permArr);
      inv = invPerm(perm);
      B = permutedCopy(A, perm);
      if (mode === "near") {
        const flipRate = clamp(0.018 + (0.12 - p) * 0.01 + (p - 0.6) * 0.02, 0.012, 0.06);
        flipEdgesSym(B, flipRate, rng);
      }
    } else {
      B = randomGraph(n, p, rng);
    }

    game.A = A;
    game.B = B;
    game.degA = degrees(A);
    game.degB = degrees(B);
    game.permLtoR = perm;
    game.invRtoL = inv;

    game.mapLtoR = new Int32Array(n).fill(-1);
    game.mapRtoL = new Int32Array(n).fill(-1);

    clearMapping();
    syncLabels();
    updateNote();

    const s = {
      mode,
      n,
      p,
      k,
    };
    saveSettings(s);
  }

  function cssSize(el) {
    const r = el.getBoundingClientRect();
    return { w: Math.max(1, Math.floor(r.width)), h: Math.max(1, Math.floor(r.height)) };
  }

  function resize() {
    const { w, h } = cssSize(canvas);
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function applyView(x, y, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    return {
      x: (x - cx) * view.zoom + cx + view.panX,
      y: (y - cy) * view.zoom + cy + view.panY,
    };
  }

  function invertView(x, y, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    return {
      x: (x - cx - view.panX) / view.zoom + cx,
      y: (y - cy - view.panY) / view.zoom + cy,
    };
  }

  function computeLayout(w, h) {
    const n = game.n;
    const leftCenter = { x: w * 0.28, y: h * 0.52 };
    const rightCenter = { x: w * 0.72, y: h * 0.52 };
    const baseR = Math.min(w, h);
    const radius = clamp(baseR * 0.24, 120, Math.min(w * 0.28, h * 0.42));

    const jitter = clamp(0.18 - n * 0.004, 0.06, 0.14);

    const posL = new Array(n);
    const posR = new Array(n);

    const rng = mulberry32(game.seed ^ 0x9e3779b9);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const jt = (rng() - 0.5) * jitter;
      const rr = radius * (0.84 + (rng() - 0.5) * 0.16);
      posL[i] = {
        x: leftCenter.x + Math.cos(t + jt) * rr,
        y: leftCenter.y + Math.sin(t + jt) * rr,
      };
      const t2 = t + (rng() - 0.5) * 0.2;
      const rr2 = radius * (0.84 + (rng() - 0.5) * 0.16);
      posR[i] = {
        x: rightCenter.x + Math.cos(t2) * rr2,
        y: rightCenter.y + Math.sin(t2) * rr2,
      };
    }

    return { posL, posR, leftCenter, rightCenter, radius };
  }

  function nodeRadius(n, w, h) {
    const base = Math.min(w, h);
    return clamp(base * (0.02 + (22 - n) * 0.00045), 8, 18);
  }

  function drawBackground(w, h) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.clearRect(0, 0, w, h);

    const grid = 34;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.beginPath();
    for (let x = 0; x <= w; x += grid) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = 0; y <= h; y += grid) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + 0.5, 0);
    ctx.lineTo(w * 0.5 + 0.5, h);
    ctx.stroke();
    ctx.restore();
  }

  function drawEdges(A, pos, color) {
    const n = A.length;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const pi = pos[i];
      for (let j = i + 1; j < n; j++) {
        if (!A[i][j]) continue;
        const pj = pos[j];
        ctx.beginPath();
        ctx.moveTo(pi.x, pi.y);
        ctx.lineTo(pj.x, pj.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function hexToRgb(hex) {
    const h = String(hex || "").trim().replace(/^#/, "");
    if (h.length === 3) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      return { r, g, b };
    }
    if (h.length === 6) {
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      return { r, g, b };
    }
    return { r: 255, g: 255, b: 255 };
  }

  function colorForIndex(i, baseHex) {
    const t = (i * 0.6180339887) % 1;
    const wave = 0.5 + 0.5 * Math.sin(t * Math.PI * 2);
    const lighten = 0.10 + 0.28 * wave;
    const base = hexToRgb(baseHex);
    const r = Math.round(base.r * (1 - lighten) + 255 * lighten);
    const g = Math.round(base.g * (1 - lighten) + 255 * lighten);
    const b = Math.round(base.b * (1 - lighten) + 255 * lighten);
    return `rgba(${r},${g},${b},0.92)`;
  }

  function drawNodes(pos, baseColor, side, r, hover) {
    const n = pos.length;
    ctx.save();
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const mapped = side === "L" ? game.mapLtoR[i] >= 0 : game.mapRtoL[i] >= 0;
      const isHover = hover && hover.side === side && hover.i === i;

      const fill = mapped ? colorForIndex(i, baseColor) : "rgba(0,0,0,0.12)";
      const stroke = isHover ? "rgba(255,255,255,0.40)" : "rgba(255,255,255,0.22)";

      ctx.beginPath();
      ctx.arc(p.x, p.y, isHover ? r * 1.15 : r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = isHover ? 2 : 1.2;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      ctx.fillStyle = mapped ? "rgba(0,0,0,0.72)" : palette.text;
      ctx.globalAlpha = mapped ? 0.9 : 0.85;
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawMapping(posL, posR, r) {
    const n = game.n;
    ctx.save();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "rgba(255,226,122,0.44)";
    ctx.fillStyle = "rgba(255,226,122,0.18)";
    for (let u = 0; u < n; u++) {
      const v = game.mapLtoR[u];
      if (v < 0) continue;
      const a = posL[u];
      const b = posR[v];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) / 2;
      const dx = Math.max(40, Math.abs(b.x - a.x) * 0.12);
      ctx.bezierCurveTo(mx - dx, a.y, mx + dx, b.y, b.x, b.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(a.x, a.y, r * 0.35, 0, Math.PI * 2);
      ctx.arc(b.x, b.y, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function pickNodeAt(posL, posR, x, y, r) {
    const n = game.n;
    const rr = r * 1.3;
    const rr2 = rr * rr;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const p = posL[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr2 && d2 < bestD) {
        bestD = d2;
        best = { side: "L", i };
      }
    }
    for (let i = 0; i < n; i++) {
      const p = posR[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr2 && d2 < bestD) {
        bestD = d2;
        best = { side: "R", i };
      }
    }
    return best;
  }

  function duplicatorRespond(side, i) {
    const n = game.n;
    const A = game.A;
    const B = game.B;

    if (side === "L") {
      const already = game.mapLtoR[i];
      if (already >= 0) return { side: "R", i: already, forced: true };
    } else {
      const already = game.mapRtoL[i];
      if (already >= 0) return { side: "L", i: already, forced: true };
    }

    if (game.mode === "mirror" && game.permLtoR && game.invRtoL) {
      if (side === "L") return { side: "R", i: game.permLtoR[i], forced: true };
      return { side: "L", i: game.invRtoL[i], forced: true };
    }

    if (side === "L") {
      let bestV = -1;
      let bestScore = Infinity;
      for (let v = 0; v < n; v++) {
        if (game.mapRtoL[v] >= 0) continue;
        const score = countViolationsIfAdd(A, B, game.mapLtoR, i, v);
        if (score < bestScore) {
          bestScore = score;
          bestV = v;
          if (bestScore === 0) break;
        }
      }
      if (bestV < 0) bestV = 0;
      return { side: "R", i: bestV, forced: false };
    } else {
      let bestU = -1;
      let bestScore = Infinity;
      for (let u = 0; u < n; u++) {
        if (game.mapLtoR[u] >= 0) continue;
        // mirror check with swapped roles
        let violations = 0;
        for (let vv = 0; vv < n; vv++) {
          const uu = game.mapRtoL[vv];
          if (uu < 0) continue;
          if (vv === i) continue;
          if (B[i][vv] !== A[u][uu]) violations++;
        }
        if (violations < bestScore) {
          bestScore = violations;
          bestU = u;
          if (bestScore === 0) break;
        }
      }
      if (bestU < 0) bestU = 0;
      return { side: "L", i: bestU, forced: false };
    }
  }

  function applyMove(spoilerPick) {
    if (game.finished) return;

    const side = spoilerPick.side;
    const i = spoilerPick.i;

    const response = duplicatorRespond(side, i);

    if (side === "L") {
      const u = i;
      const v = response.i;
      game.mapLtoR[u] = v;
      game.mapRtoL[v] = u;
      game.lastMove = `Spoiler: L${u + 1}, Duplicator: R${v + 1}`;
    } else {
      const v = i;
      const u = response.i;
      game.mapRtoL[v] = u;
      game.mapLtoR[u] = v;
      game.lastMove = `Spoiler: R${v + 1}, Duplicator: L${u + 1}`;
    }

    game.round++;
    roundEl.textContent = String(game.round);

    const ok = checkPartialIso(game.A, game.B, game.mapLtoR);
    if (!ok) {
      game.finished = true;
      game.winner = "spoiler";
      setResult("Spoiler", "bad");
      setHint(game.lastMove + ". Mismatch found. Spoiler wins.");
      return;
    }

    if (game.round >= game.k) {
      game.finished = true;
      game.winner = "duplicator";
      setResult("Duplicator", "good");
      setHint(game.lastMove + ". No mismatch. Duplicator survives the set rounds.");
      return;
    }

    setResult("Playing", "neutral");
    setHint(game.lastMove + ". Pick the next vertex.");
  }

  function autoOneRound() {
    if (game.finished) return;
    const n = game.n;
    const rng = mulberry32(game.seed ^ 0xa511e9b3 ^ (game.round * 1013));
    const side = rng() < 0.5 ? "L" : "R";
    const i = Math.floor(rng() * n);
    applyMove({ side, i });
  }

  function render() {
    const w = Math.floor(canvas.getBoundingClientRect().width);
    const h = Math.floor(canvas.getBoundingClientRect().height);
    if (w <= 1 || h <= 1) return;

    drawBackground(w, h);
    const layout = computeLayout(w, h);
    const r = nodeRadius(game.n, w, h);

    const posL = layout.posL.map((p) => applyView(p.x, p.y, w, h));
    const posR = layout.posR.map((p) => applyView(p.x, p.y, w, h));

    drawEdges(game.A, posL, palette.edgeLeft);
    drawEdges(game.B, posR, palette.edgeRight);
    drawMapping(posL, posR, r);

    drawNodes(posL, palette.left, "L", r, interaction.hover);
    drawNodes(posR, palette.right, "R", r, interaction.hover);

    ctx.save();
    ctx.fillStyle = palette.faint;
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const tag = `seed ${game.seed.toString(16)}  •  n ${game.n}  •  p ${fmtDensity(game.p)}  •  mode ${game.mode}`;
    ctx.fillText(tag, 12, 10);
    ctx.restore();

    requestAnimationFrame(render);
  }

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top, w: r.width, h: r.height };
  }

  canvas.addEventListener("pointermove", (ev) => {
    const p = pointerPos(ev);
    interaction.lastPointer.x = p.x;
    interaction.lastPointer.y = p.y;
    if (interaction.isDragging) {
      const dx = p.x - interaction.dragStart.x;
      const dy = p.y - interaction.dragStart.y;
      view.panX = interaction.panStart.x + dx;
      view.panY = interaction.panStart.y + dy;
      return;
    }
    const inv = invertView(p.x, p.y, p.w, p.h);
    const layout = computeLayout(p.w, p.h);
    const rNode = nodeRadius(game.n, p.w, p.h);
    interaction.hover = pickNodeAt(layout.posL, layout.posR, inv.x, inv.y, rNode);
  });

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const p = pointerPos(ev);
    interaction.isDragging = true;
    interaction.dragStart = { x: p.x, y: p.y };
    interaction.panStart = { x: view.panX, y: view.panY };
  });

  canvas.addEventListener("pointerup", (ev) => {
    canvas.releasePointerCapture(ev.pointerId);
    const wasDragging = interaction.isDragging;
    interaction.isDragging = false;
    const p = pointerPos(ev);
    const moved = Math.hypot(p.x - interaction.dragStart.x, p.y - interaction.dragStart.y);
    if (!wasDragging || moved > 6) return;

    const inv = invertView(p.x, p.y, p.w, p.h);
    const layout = computeLayout(p.w, p.h);
    const rNode = nodeRadius(game.n, p.w, p.h);
    const pick = pickNodeAt(layout.posL, layout.posR, inv.x, inv.y, rNode);
    if (!pick) return;
    applyMove(pick);
  });

  canvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const p = pointerPos(ev);
      const delta = clamp(-ev.deltaY, -120, 120);
      const factor = 1 + (delta / 120) * 0.12;

      const world = invertView(p.x, p.y, p.w, p.h);
      view.zoom = clamp(view.zoom * factor, 0.6, 2.8);
      const cx = p.w / 2;
      const cy = p.h / 2;
      view.panX = p.x - cx - (world.x - cx) * view.zoom;
      view.panY = p.y - cy - (world.y - cy) * view.zoom;
    },
    { passive: false }
  );

  function onAnySettingChange() {
    syncLabels();
    const s = {
      mode: modeEl.value,
      n: parseInt(nEl.value, 10),
      p: parseFloat(pEl.value),
      k: parseInt(kEl.value, 10),
    };
    saveSettings(s);
  }

  modeEl.addEventListener("change", () => {
    onAnySettingChange();
    newGame(game.seed ^ 0x1b873593);
  });
  nEl.addEventListener("input", onAnySettingChange);
  pEl.addEventListener("input", onAnySettingChange);
  kEl.addEventListener("input", onAnySettingChange);

  newGameBtn.addEventListener("click", () => newGame());
  resetMapBtn.addEventListener("click", () => clearMapping());
  autoPlayBtn.addEventListener("click", () => autoOneRound());

  window.addEventListener("resize", () => resize());

  function boot() {
    resize();
    updateNote();
    goalEl.textContent = String(kEl.value);
    setHint("Click a vertex on either side.");
    setResult("Ready", "neutral");
    newGame(game.seed);
    requestAnimationFrame(render);
  }

  boot();
})();
