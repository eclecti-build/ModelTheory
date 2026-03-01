(() => {
  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const nEl = $("#n");
  const pEl = $("#p");
  const kEl = $("#k");
  const nOut = $("#nOut");
  const pOut = $("#pOut");
  const kOut = $("#kOut");

  const statusEl = $("#status");
  const roundsLeftEl = $("#roundsLeft");
  const pairsEl = $("#pairs");

  const newPairBtn = $("#newPair");
  const restartBtn = $("#restart");
  const hintBtn = $("#hint");

  const palette = [
    "#78A2FF",
    "#FFB86C",
    "#5AF7C7",
    "#FF6B8B",
    "#C792EA",
    "#FFD866",
    "#5CC8FF",
    "#F973D5",
    "#A6FF7A",
  ];

  function rngFactory() {
    const buf = new Uint32Array(1);
    const hasCrypto = typeof crypto !== "undefined" && crypto.getRandomValues;
    return () => {
      if (hasCrypto) crypto.getRandomValues(buf);
      else buf[0] = (Math.random() * 0xffffffff) >>> 0;
      return buf[0] / 0x100000000;
    };
  }

  const rand = rngFactory();

  let w = 0;
  let h = 0;
  let dpr = 1;
  let layout = null;

  let n = 10;
  let p = 0.35;
  let k = 5;

  let leftAdj = new Uint32Array(0);
  let rightAdj = new Uint32Array(0);

  let leftToRight = new Int16Array(0);
  let pairs = [];
  let roundsLeft = 0;
  let gameOver = false;

  let memo = new Map();
  let hint = null;

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function formatP(x) {
    return x.toFixed(2);
  }

  function readControls() {
    n = parseInt(nEl.value, 10);
    p = parseFloat(pEl.value);
    k = parseInt(kEl.value, 10);
    nOut.textContent = String(n);
    pOut.textContent = formatP(p);
    kOut.textContent = String(k);
  }

  function makeGraph(nLocal, pLocal) {
    const adj = new Uint32Array(nLocal);
    for (let i = 0; i < nLocal; i++) adj[i] = 0;
    for (let i = 0; i < nLocal; i++) {
      for (let j = i + 1; j < nLocal; j++) {
        if (rand() < pLocal) {
          adj[i] |= 1 << j;
          adj[j] |= 1 << i;
        }
      }
    }
    return adj;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout = computeLayout();
  }

  function computeLayout() {
    const padX = 28;
    const padY = 26;
    const leftCx = w * 0.28;
    const rightCx = w * 0.72;
    const cy = h * 0.54;
    const usable = Math.min(w * 0.26, h * 0.34);
    const r = clamp(usable, 110, Math.min(w, h) * 0.45);

    const left = [];
    const right = [];
    const rotL = rand() * Math.PI * 2;
    const rotR = rand() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const jx = (rand() - 0.5) * 6;
      const jy = (rand() - 0.5) * 6;
      left.push({
        x: clamp(leftCx + Math.cos(t + rotL) * r + jx, padX, w - padX),
        y: clamp(cy + Math.sin(t + rotL) * r + jy, padY, h - padY),
      });
      right.push({
        x: clamp(rightCx + Math.cos(t + rotR) * r + jx, padX, w - padX),
        y: clamp(cy + Math.sin(t + rotR) * r + jy, padY, h - padY),
      });
    }
    return { left, right, leftCx, rightCx, cy, r };
  }

  function buildRightToLeft(map) {
    const r2l = new Int16Array(n);
    for (let i = 0; i < n; i++) r2l[i] = -1;
    for (let l = 0; l < n; l++) {
      const r = map[l];
      if (r >= 0) r2l[r] = l;
    }
    return r2l;
  }

  function edge(adj, a, b) {
    return ((adj[a] >>> b) & 1) !== 0;
  }

  function isConsistentExtension(map, r2l, lNew, rNew) {
    if (map[lNew] !== -1) return false;
    if (r2l[rNew] !== -1) return false;
    for (let l = 0; l < n; l++) {
      const r = map[l];
      if (r === -1) continue;
      const eL = edge(leftAdj, lNew, l);
      const eR = edge(rightAdj, rNew, r);
      if (eL !== eR) return false;
    }
    return true;
  }

  function memoKey(map, r) {
    return `${r}|${Array.prototype.join.call(map, ",")}`;
  }

  function survive(map, r) {
    if (r === 0) return true;
    const key = memoKey(map, r);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    const r2l = buildRightToLeft(map);

    // Spoiler chooses left.
    for (let lPick = 0; lPick < n; lPick++) {
      if (map[lPick] !== -1) continue;
      let ok = false;
      for (let rPick = 0; rPick < n; rPick++) {
        if (r2l[rPick] !== -1) continue;
        if (!isConsistentExtension(map, r2l, lPick, rPick)) continue;
        const next = new Int16Array(map);
        next[lPick] = rPick;
        if (survive(next, r - 1)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        memo.set(key, false);
        return false;
      }
    }

    // Spoiler chooses right.
    for (let rPick = 0; rPick < n; rPick++) {
      if (r2l[rPick] !== -1) continue;
      let ok = false;
      for (let lPick = 0; lPick < n; lPick++) {
        if (map[lPick] !== -1) continue;
        if (!isConsistentExtension(map, r2l, lPick, rPick)) continue;
        const next = new Int16Array(map);
        next[lPick] = rPick;
        if (survive(next, r - 1)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        memo.set(key, false);
        return false;
      }
    }

    memo.set(key, true);
    return true;
  }

  function computeHint() {
    if (gameOver) return null;
    if (roundsLeft <= 0) return null;
    const map = leftToRight;
    const r2l = buildRightToLeft(map);

    // Try a left move.
    for (let lPick = 0; lPick < n; lPick++) {
      if (map[lPick] !== -1) continue;
      let hasReply = false;
      for (let rPick = 0; rPick < n; rPick++) {
        if (r2l[rPick] !== -1) continue;
        if (!isConsistentExtension(map, r2l, lPick, rPick)) continue;
        const next = new Int16Array(map);
        next[lPick] = rPick;
        if (survive(next, roundsLeft - 1)) {
          hasReply = true;
          break;
        }
      }
      if (!hasReply) return { side: "L", idx: lPick };
    }

    // Try a right move.
    for (let rPick = 0; rPick < n; rPick++) {
      if (r2l[rPick] !== -1) continue;
      let hasReply = false;
      for (let lPick = 0; lPick < n; lPick++) {
        if (map[lPick] !== -1) continue;
        if (!isConsistentExtension(map, r2l, lPick, rPick)) continue;
        const next = new Int16Array(map);
        next[lPick] = rPick;
        if (survive(next, roundsLeft - 1)) {
          hasReply = true;
          break;
        }
      }
      if (!hasReply) return { side: "R", idx: rPick };
    }

    return null;
  }

  function applyMove(side, idx) {
    if (gameOver) return;
    if (roundsLeft <= 0) return;

    hint = null;
    const r2l = buildRightToLeft(leftToRight);

    if (side === "L") {
      if (leftToRight[idx] !== -1) {
        setStatus("That vertex is already used.");
        return;
      }
      setStatus("Thinking...");
      requestAnimationFrame(() => {
        const reply = pickReplyForLeft(idx);
        if (reply == null) {
          gameOver = true;
          setStatus("No reply exists. Spoiler wins.");
          updateHud();
          return;
        }
        leftToRight[idx] = reply;
        pairs.push({ l: idx, r: reply });
        roundsLeft -= 1;
        if (roundsLeft === 0) {
          gameOver = true;
          setStatus("Duplicator held on. Duplicator wins.");
        } else {
          setStatus("Reply found. Pick the next vertex.");
        }
        memo = new Map();
        updateHud();
      });
      return;
    }

    if (side === "R") {
      if (r2l[idx] !== -1) {
        setStatus("That vertex is already used.");
        return;
      }
      setStatus("Thinking...");
      requestAnimationFrame(() => {
        const reply = pickReplyForRight(idx);
        if (reply == null) {
          gameOver = true;
          setStatus("No reply exists. Spoiler wins.");
          updateHud();
          return;
        }
        leftToRight[reply] = idx;
        pairs.push({ l: reply, r: idx });
        roundsLeft -= 1;
        if (roundsLeft === 0) {
          gameOver = true;
          setStatus("Duplicator held on. Duplicator wins.");
        } else {
          setStatus("Reply found. Pick the next vertex.");
        }
        memo = new Map();
        updateHud();
      });
    }
  }

  function pickReplyForLeft(lPick) {
    const map = leftToRight;
    const r2l = buildRightToLeft(map);
    for (let rPick = 0; rPick < n; rPick++) {
      if (r2l[rPick] !== -1) continue;
      if (!isConsistentExtension(map, r2l, lPick, rPick)) continue;
      const next = new Int16Array(map);
      next[lPick] = rPick;
      if (survive(next, roundsLeft - 1)) return rPick;
    }
    return null;
  }

  function pickReplyForRight(rPick) {
    const map = leftToRight;
    const r2l = buildRightToLeft(map);
    for (let lPick = 0; lPick < n; lPick++) {
      if (map[lPick] !== -1) continue;
      if (!isConsistentExtension(map, r2l, lPick, rPick)) continue;
      const next = new Int16Array(map);
      next[lPick] = rPick;
      if (survive(next, roundsLeft - 1)) return lPick;
    }
    return null;
  }

  function pickVertexAt(x, y) {
    if (!layout) return null;
    const hitR = 16;
    let best = null;
    let bestD2 = hitR * hitR;
    for (let i = 0; i < n; i++) {
      const a = layout.left[i];
      const dx = a.x - x;
      const dy = a.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = { side: "L", idx: i };
      }
      const b = layout.right[i];
      const dx2 = b.x - x;
      const dy2 = b.y - y;
      const d22 = dx2 * dx2 + dy2 * dy2;
      if (d22 <= bestD2) {
        bestD2 = d22;
        best = { side: "R", idx: i };
      }
    }
    return best;
  }

  function updateHud() {
    roundsLeftEl.textContent = String(roundsLeft);
    if (pairs.length === 0) pairsEl.textContent = "∅";
    else {
      pairsEl.textContent = pairs
        .map((pr) => `L${pr.l + 1} ↔ R${pr.r + 1}`)
        .join(", ");
    }
  }

  function restartGame(keepGraphs) {
    readControls();
    if (!keepGraphs) {
      leftAdj = makeGraph(n, p);
      rightAdj = makeGraph(n, p);
      layout = computeLayout();
    }
    leftToRight = new Int16Array(n);
    for (let i = 0; i < n; i++) leftToRight[i] = -1;
    pairs = [];
    roundsLeft = k;
    gameOver = false;
    hint = null;
    memo = new Map();
    setStatus("Pick a vertex.");
    updateHud();
  }

  function draw() {
    if (!layout) return;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, w, h);

    const gridA = "rgba(255,255,255,0.05)";
    ctx.strokeStyle = gridA;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const step = 44;
    for (let x = (w % step) - step; x < w + step; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = (h % step) - step; y < h + step; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    drawGraph(layout.left, leftAdj, "rgba(255,255,255,0.08)");
    drawGraph(layout.right, rightAdj, "rgba(255,255,255,0.08)");

    drawMappings();
    drawVertices();

    requestAnimationFrame(draw);
  }

  function drawGraph(pos, adj, stroke) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = stroke;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!edge(adj, i, j)) continue;
        ctx.beginPath();
        ctx.moveTo(pos[i].x, pos[i].y);
        ctx.lineTo(pos[j].x, pos[j].y);
        ctx.stroke();
      }
    }
  }

  function drawMappings() {
    if (pairs.length === 0) return;
    ctx.lineWidth = 2;
    for (let i = 0; i < pairs.length; i++) {
      const pr = pairs[i];
      const a = layout.left[pr.l];
      const b = layout.right[pr.r];
      const c = palette[i % palette.length];
      ctx.strokeStyle = c;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      const mx = (a.x + b.x) * 0.5;
      const bend = clamp(Math.abs(b.x - a.x) * 0.18, 28, 110);
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(mx, a.y - bend, mx, b.y + bend, b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawVertices() {
    const r2l = buildRightToLeft(leftToRight);
    const baseR = 9.5;
    const ringR = 13.5;
    const labelColor = "rgba(233,236,242,0.85)";
    const dimColor = "rgba(233,236,242,0.55)";

    for (let i = 0; i < n; i++) {
      drawOne(layout.left[i].x, layout.left[i].y, baseR, ringR, leftToRight[i] !== -1, "L", i);
      drawOne(layout.right[i].x, layout.right[i].y, baseR, ringR, r2l[i] !== -1, "R", i);
    }

    const sideLabel = (x, text) => {
      ctx.fillStyle = dimColor;
      ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x, 18);
    };
    sideLabel(layout.leftCx, "Left");
    sideLabel(layout.rightCx, "Right");

    function drawOne(x, y, rFill, rRing, used, side, idx) {
      const isHint = hint && hint.side === side && hint.idx === idx && !gameOver;
      const col = used ? palette[(usedIndex(side, idx) % palette.length + palette.length) % palette.length] : null;

      if (isHint) {
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.fillStyle = "rgba(120,162,255,0.12)";
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.beginPath();
      ctx.fillStyle = used ? "#0f1420" : "#0e121c";
      ctx.arc(x, y, rFill, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.beginPath();
      ctx.arc(x, y, rFill, 0, Math.PI * 2);
      ctx.stroke();

      if (used) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, rRing, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = used ? labelColor : dimColor;
      ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(idx + 1), x, y);
    }

    function usedIndex(side, idx) {
      if (side === "L") {
        const r = leftToRight[idx];
        if (r === -1) return -1;
        return pairs.findIndex((pr) => pr.l === idx && pr.r === r);
      }
      const l = r2l[idx];
      if (l === -1) return -1;
      return pairs.findIndex((pr) => pr.l === l && pr.r === idx);
    }
  }

  function wireEvents() {
    window.addEventListener("resize", () => {
      resize();
    });

    canvas.addEventListener("pointerdown", (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const hit = pickVertexAt(x, y);
      if (!hit) return;
      applyMove(hit.side, hit.idx);
    });

    const onControl = () => {
      readControls();
      restartGame(false);
    };
    nEl.addEventListener("input", onControl);
    pEl.addEventListener("input", onControl);
    kEl.addEventListener("input", onControl);

    newPairBtn.addEventListener("click", () => restartGame(false));
    restartBtn.addEventListener("click", () => restartGame(true));
    hintBtn.addEventListener("click", () => {
      if (gameOver) return;
      setStatus("Thinking...");
      requestAnimationFrame(() => {
        hint = computeHint();
        if (hint) setStatus("Hint: try the glowing vertex.");
        else setStatus("Hint: I do not see a forced win from here.");
      });
    });
  }

  function init() {
    readControls();
    resize();
    leftAdj = makeGraph(n, p);
    rightAdj = makeGraph(n, p);
    restartGame(true);
    wireEvents();
    requestAnimationFrame(draw);
  }

  init();
})();
