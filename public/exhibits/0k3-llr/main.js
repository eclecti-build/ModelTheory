(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctxRaw = canvas.getContext("2d", { alpha: false });
  if (!ctxRaw) {
    document.body.innerHTML = `<main style="padding:16px;font-family:ui-sans-serif,system-ui;color:#e8edf6;background:#0b0f14;min-height:70vh">
      <h2 style="margin:0 0 10px 0;font-size:18px">Finite Worlds Lab</h2>
      <p style="margin:0;color:rgba(232,237,246,0.72)">This exhibit needs Canvas 2D. Your browser disabled it.</p>
    </main>`;
    return;
  }
  /** @type {CanvasRenderingContext2D} */
  const ctx = ctxRaw;

  const ui = {
    n: /** @type {HTMLInputElement} */ ($("n")),
    p: /** @type {HTMLInputElement} */ ($("p")),
    nLabel: $("nLabel"),
    pLabel: $("pLabel"),
    axIrreflexive: /** @type {HTMLInputElement} */ ($("axIrreflexive")),
    axSymmetric: /** @type {HTMLInputElement} */ ($("axSymmetric")),
    axTransitive: /** @type {HTMLInputElement} */ ($("axTransitive")),
    axTournament: /** @type {HTMLInputElement} */ ($("axTournament")),
    randomize: /** @type {HTMLButtonElement} */ ($("randomize")),
    solve: /** @type {HTMLButtonElement} */ ($("solve")),
    stop: /** @type {HTMLButtonElement} */ ($("stop")),
    score: $("score"),
    breakdown: $("breakdown"),
    tip: $("tip"),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getAxioms() {
    return {
      irreflexive: !!ui.axIrreflexive.checked,
      symmetric: !!ui.axSymmetric.checked,
      transitive: !!ui.axTransitive.checked,
      tournament: !!ui.axTournament.checked,
    };
  }

  function makeWorld(n, edgePct, rng) {
    const A = new Uint8Array(n * n);
    const p = clamp(edgePct / 100, 0, 1);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        A[i * n + j] = rng() < p ? 1 : 0;
      }
    }
    return A;
  }

  function scoreWorld(A, n, ax) {
    let vIr = 0;
    let vSym = 0;
    let vTr = 0;
    let vTour = 0;

    if (ax.irreflexive) {
      for (let i = 0; i < n; i++) vIr += A[i * n + i] ? 1 : 0;
    }

    if (ax.symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          vSym += A[i * n + j] === A[j * n + i] ? 0 : 1;
        }
      }
    }

    if (ax.tournament) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const s = A[i * n + j] + A[j * n + i];
          vTour += s === 1 ? 0 : 1;
        }
      }
    }

    if (ax.transitive) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!A[i * n + j]) continue;
          for (let k = 0; k < n; k++) {
            if (A[j * n + k] && !A[i * n + k]) vTr++;
          }
        }
      }
    }

    const score = vIr + vSym + vTr + vTour;
    return {
      score,
      breakdown: { irreflexive: vIr, symmetric: vSym, transitive: vTr, tournament: vTour },
    };
  }

  function breakdownText(b) {
    return `irreflexive ${b.irreflexive}, symmetric ${b.symmetric}, transitive ${b.transitive}, tournament ${b.tournament}`;
  }

  function setStatus(s) {
    ui.score.textContent = String(s.score);
    ui.breakdown.textContent = breakdownText(s.breakdown);
  }

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return dpr;
  }

  function layoutPositions(n, w, h) {
    const cx = w * 0.56;
    const cy = h * 0.54;
    const r = Math.max(80, Math.min(w, h) * 0.33);
    const pos = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pos[i] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    }
    return pos;
  }

  function drawArrow(x1, y1, x2, y2, color, alpha, width) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy);
    if (L < 1e-6) return;

    const ux = dx / L;
    const uy = dy / L;
    const head = Math.min(12, Math.max(7, L * 0.12));
    const hx = x2 - ux * head;
    const hy = y2 - uy * head;
    const nx = -uy;
    const ny = ux;

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(hx + nx * (head * 0.42), hy + ny * (head * 0.42));
    ctx.lineTo(hx - nx * (head * 0.42), hy - ny * (head * 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function clear() {
    ctx.fillStyle = "#0b0f14";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  let n = Number(ui.n.value);
  let edgePct = Number(ui.p.value);
  let seed = (Date.now() ^ 0x9e3779b9) >>> 0;
  let rng = mulberry32(seed);
  let A = makeWorld(n, edgePct, rng);
  let selected = -1;
  let hover = -1;

  let worker = null;
  let solving = false;

  function updateLabels() {
    n = Number(ui.n.value);
    edgePct = Number(ui.p.value);
    ui.nLabel.textContent = String(n);
    ui.pLabel.textContent = String(edgePct);
  }

  function refreshStatus() {
    setStatus(scoreWorld(A, n, getAxioms()));
  }

  function setSolving(on) {
    solving = on;
    ui.solve.disabled = on;
    ui.randomize.disabled = on;
    ui.stop.disabled = !on;
    ui.n.disabled = on;
    ui.p.disabled = on;
    ui.axIrreflexive.disabled = on;
    ui.axSymmetric.disabled = on;
    ui.axTransitive.disabled = on;
    ui.axTournament.disabled = on;
  }

  function randomizeWorld() {
    seed = (seed + 0x9e3779b9) >>> 0;
    rng = mulberry32(seed);
    A = makeWorld(n, edgePct, rng);
    selected = -1;
    refreshStatus();
  }

  function stopSolve() {
    if (worker) {
      worker.terminate();
      worker = null;
    }
    setSolving(false);
    ui.tip.textContent = "Stopped. You can edit edges by hand.";
    refreshStatus();
  }

  function startSolve() {
    if (solving) return;
    const ax = getAxioms();
    const iterations = n <= 10 ? 14000 : 22000;
    ui.tip.textContent = "Searching. Some axiom sets fight each other. That is part of the point.";
    setSolving(true);

    const payload = {
      type: "start",
      n,
      seed,
      iterations,
      axioms: ax,
      adj: A.buffer,
    };

    const canWorker = typeof Worker !== "undefined";
    if (canWorker) {
      try {
        worker = new Worker("./solver.worker.js", { type: "classic" });
        worker.onmessage = (ev) => {
          const m = ev.data;
          if (!m || typeof m.type !== "string") return;
          if (m.type === "progress") {
            ui.score.textContent = String(m.bestScore);
            ui.breakdown.textContent = breakdownText(m.bestBreakdown);
            ui.tip.textContent = `Searching: ${m.iter}/${m.totalIter}`;
          } else if (m.type === "done") {
            A = new Uint8Array(m.adj);
            ui.tip.textContent = "Done. Click nodes to keep sculpting.";
            worker.terminate();
            worker = null;
            setSolving(false);
            refreshStatus();
          } else if (m.type === "error") {
            ui.tip.textContent = "Solver error. Falling back to manual edits.";
            stopSolve();
          }
        };
        worker.onerror = () => {
          ui.tip.textContent = "Worker failed. Falling back to manual edits.";
          stopSolve();
        };
        worker.postMessage(payload, [payload.adj]);
        return;
      } catch {
        worker = null;
      }
    }

    // Fallback: run in main thread with cooperative yielding.
    solveInMain(A, n, ax, seed, iterations)
      .then((best) => {
        A = best;
        ui.tip.textContent = "Done. Click nodes to keep sculpting.";
      })
      .catch(() => {
        ui.tip.textContent = "Solver error. Falling back to manual edits.";
      })
      .finally(() => {
        setSolving(false);
        refreshStatus();
      });
  }

  async function solveInMain(adj, n, ax, seed, iterations) {
    const rand = mulberry32(seed ^ 0x85ebca6b);
    let cur = new Uint8Array(adj);
    let best = new Uint8Array(cur);
    let curS = scoreWorld(cur, n, ax);
    let bestScore = curS.score;
    let bestBreakdown = curS.breakdown;

    for (let t = 0; t < iterations; t++) {
      const i = (rand() * n) | 0;
      let j = (rand() * n) | 0;
      if (j === i) j = (j + 1) % n;
      const idx = i * n + j;
      cur[idx] ^= 1;

      const nextS = scoreWorld(cur, n, ax);
      const delta = nextS.score - curS.score;
      const temp = 1.0 - t / iterations;
      const accept = delta <= 0 || rand() < Math.exp(-delta / (0.02 + 0.40 * temp));
      if (accept) {
        curS = nextS;
        if (curS.score < bestScore) {
          bestScore = curS.score;
          bestBreakdown = curS.breakdown;
          best = new Uint8Array(cur);
        }
      } else {
        cur[idx] ^= 1;
      }

      if (t % 500 === 0) {
        ui.score.textContent = String(bestScore);
        ui.breakdown.textContent = breakdownText(bestBreakdown);
        ui.tip.textContent = `Searching: ${t}/${iterations}`;
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    return best;
  }

  function findNode(x, y, pos, r) {
    let best = -1;
    let bestD = r * r;
    for (let i = 0; i < pos.length; i++) {
      const dx = x - pos[i].x;
      const dy = y - pos[i].y;
      const d = dx * dx + dy * dy;
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function toggleEdge(i, j) {
    if (i < 0 || j < 0 || i === j) return;
    A[i * n + j] ^= 1;
    refreshStatus();
  }

  function draw(dpr) {
    clear();
    const w = canvas.width;
    const h = canvas.height;
    const pos = layoutPositions(n, w, h);
    const nodeR = Math.max(12, Math.min(18, Math.min(w, h) * 0.02));

    // Edges
    for (let i = 0; i < n; i++) {
      const p1 = pos[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (!A[i * n + j]) continue;
        const p2 = pos[j];

        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const L = Math.hypot(dx, dy);
        if (L < 1e-6) continue;
        const ux = dx / L;
        const uy = dy / L;

        const fromX = p1.x + ux * (nodeR + 2);
        const fromY = p1.y + uy * (nodeR + 2);
        const toX = p2.x - ux * (nodeR + 2);
        const toY = p2.y - uy * (nodeR + 2);

        const isHot = i === selected || j === hover;
        const color = isHot ? "rgba(123,247,212,1)" : "rgba(232,237,246,1)";
        const alpha = isHot ? 0.55 : 0.18;
        const width = isHot ? 1.6 * dpr : 1.1 * dpr;
        drawArrow(fromX, fromY, toX, toY, color, alpha, width);
      }
    }

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const isSel = i === selected;
      const isHover = i === hover;

      const grad = ctx.createRadialGradient(p.x - nodeR * 0.3, p.y - nodeR * 0.3, nodeR * 0.3, p.x, p.y, nodeR * 1.7);
      grad.addColorStop(0, isSel ? "rgba(123,247,212,0.95)" : "rgba(155,179,255,0.85)");
      grad.addColorStop(1, "rgba(16,22,32,0.98)");

      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = (isSel || isHover ? 2.2 : 1.2) * dpr;
      ctx.strokeStyle = isSel ? "rgba(123,247,212,0.9)" : isHover ? "rgba(232,237,246,0.55)" : "rgba(232,237,246,0.22)";
      ctx.stroke();

      ctx.fillStyle = "rgba(232,237,246,0.90)";
      ctx.font = `${Math.floor(12 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.5 * dpr);
    }

    // Legend text
    ctx.fillStyle = "rgba(232,237,246,0.62)";
    ctx.font = `${Math.floor(12 * dpr)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const note = selected === -1 ? "Click a node, then click another to toggle an edge." : "Pick a target node to toggle the edge.";
    ctx.fillText(note, 16 * dpr, (h - 16 * dpr));

    return { pos, nodeR };
  }

  function frame() {
    const dpr = resizeCanvas();
    const info = draw(dpr);
    lastLayout = { dpr, ...info };
    requestAnimationFrame(frame);
  }

  let lastLayout = { dpr: 1, pos: [], nodeR: 14 };

  function canvasToLocal(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
    return { x, y };
  }

  canvas.addEventListener("pointermove", (ev) => {
    const { x, y } = canvasToLocal(ev);
    const i = findNode(x, y, lastLayout.pos, lastLayout.nodeR * 1.4);
    hover = i;
  });

  canvas.addEventListener("pointerleave", () => {
    hover = -1;
  });

  canvas.addEventListener("pointerdown", (ev) => {
    if (solving) return;
    const { x, y } = canvasToLocal(ev);
    const i = findNode(x, y, lastLayout.pos, lastLayout.nodeR * 1.4);
    if (i === -1) {
      selected = -1;
      return;
    }
    if (selected === -1) {
      selected = i;
    } else {
      toggleEdge(selected, i);
    }
  });

  ui.n.addEventListener("input", () => {
    updateLabels();
    seed = (seed + 0x517cc1b7) >>> 0;
    rng = mulberry32(seed);
    A = makeWorld(n, edgePct, rng);
    selected = -1;
    refreshStatus();
  });

  ui.p.addEventListener("input", () => {
    updateLabels();
    randomizeWorld();
  });

  ui.axIrreflexive.addEventListener("change", refreshStatus);
  ui.axSymmetric.addEventListener("change", refreshStatus);
  ui.axTransitive.addEventListener("change", refreshStatus);
  ui.axTournament.addEventListener("change", refreshStatus);

  ui.randomize.addEventListener("click", randomizeWorld);
  ui.solve.addEventListener("click", startSolve);
  ui.stop.addEventListener("click", stopSolve);

  window.addEventListener("resize", () => resizeCanvas());

  updateLabels();
  refreshStatus();
  requestAnimationFrame(frame);
})();
