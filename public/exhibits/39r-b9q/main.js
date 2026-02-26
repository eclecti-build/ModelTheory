/* eslint-disable no-unused-vars */
(() => {
  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

  const scoreValue = $("scoreValue");
  const nodesValue = $("nodesValue");
  const solverValue = $("solverValue");
  const report = $("report");
  const hint = $("hint");

  const addBtn = /** @type {HTMLButtonElement} */ ($("addBtn"));
  const remBtn = /** @type {HTMLButtonElement} */ ($("remBtn"));
  const randBtn = /** @type {HTMLButtonElement} */ ($("randBtn"));
  const solveBtn = /** @type {HTMLButtonElement} */ ($("solveBtn"));

  const axReflexive = /** @type {HTMLInputElement} */ ($("axReflexive"));
  const axIrreflexive = /** @type {HTMLInputElement} */ ($("axIrreflexive"));
  const axSymmetric = /** @type {HTMLInputElement} */ ($("axSymmetric"));
  const axAntisymmetric = /** @type {HTMLInputElement} */ ($("axAntisymmetric"));
  const axTransitive = /** @type {HTMLInputElement} */ ($("axTransitive"));
  const axTotal = /** @type {HTMLInputElement} */ ($("axTotal"));
  const tempRange = /** @type {HTMLInputElement} */ ($("tempRange"));
  const speedRange = /** @type {HTMLInputElement} */ ($("speedRange"));
  const soundToggle = /** @type {HTMLInputElement} */ ($("soundToggle"));

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** @type {{x:number,y:number,vx:number,vy:number,label:string}[]} */
  let nodes = [];
  /** @type {Uint8Array} */
  let rel = new Uint8Array(0);
  let n = 0;

  let selected = -1;
  let solverOn = false;
  let bestScore = Infinity;
  let lastScore = Infinity;
  let lastImprovementAt = 0;

  const MAX_N = 10;

  const state = {
    wReflexive: 1,
    wIrreflexive: 1,
    wSymmetric: 1,
    wAntisymmetric: 1,
    wTransitive: 1,
    wTotal: 1,
  };

  // Audio is optional and starts only after a user gesture.
  /** @type {AudioContext | null} */
  let ac = null;
  let audioReady = false;

  function ensureAudio() {
    if (!soundToggle.checked) return;
    if (audioReady) return;
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return;
    ac = new AudioContextCtor();
    audioReady = true;
  }

  function ping(freq, dur, gain, type = "sine") {
    if (!audioReady || !ac) return;
    const t0 = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function idx(i, j) {
    return i * n + j;
  }

  function get(i, j) {
    return rel[idx(i, j)];
  }

  function set(i, j, v) {
    rel[idx(i, j)] = v ? 1 : 0;
  }

  function toggle(i, j) {
    const k = idx(i, j);
    rel[k] = rel[k] ? 0 : 1;
  }

  function makeNodes(count) {
    const next = [];
    const cx = 0.5;
    const cy = 0.5;
    const r = 0.33;
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * TAU - Math.PI / 2;
      next.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        vx: 0,
        vy: 0,
        label: String.fromCharCode(97 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : ""),
      });
    }
    return next;
  }

  function resizeRelation(nextN) {
    const next = new Uint8Array(nextN * nextN);
    const m = Math.min(n, nextN);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) next[i * nextN + j] = rel[i * n + j];
    }
    n = nextN;
    rel = next;
  }

  function setNodeCount(nextN) {
    nextN = clamp(nextN, 1, MAX_N);
    if (nextN === n) return;
    if (n === 0) {
      nodes = makeNodes(nextN);
      n = nextN;
      rel = new Uint8Array(n * n);
      selected = -1;
      return;
    }
    const oldNodes = nodes;
    const nextNodes = makeNodes(nextN);
    const m = Math.min(oldNodes.length, nextNodes.length);
    for (let i = 0; i < m; i++) {
      nextNodes[i].x = oldNodes[i].x;
      nextNodes[i].y = oldNodes[i].y;
    }
    nodes = nextNodes;
    resizeRelation(nextN);
    if (selected >= nextN) selected = -1;
  }

  function randomizeRelation() {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = Math.random() < 0.35 ? 1 : 0;
        set(i, j, v);
      }
    }
  }

  function clearRelation() {
    rel.fill(0);
  }

  function axiomConfig() {
    return {
      reflexive: axReflexive.checked,
      irreflexive: axIrreflexive.checked,
      symmetric: axSymmetric.checked,
      antisymmetric: axAntisymmetric.checked,
      transitive: axTransitive.checked,
      total: axTotal.checked,
    };
  }

  function scoreRelation(cfg) {
    let vRef = 0;
    let vIr = 0;
    let vSym = 0;
    let vAnti = 0;
    let vTot = 0;
    let vTrans = 0;

    if (cfg.reflexive || cfg.irreflexive) {
      for (let i = 0; i < n; i++) {
        const d = get(i, i);
        if (cfg.reflexive) vRef += d ? 0 : 1;
        if (cfg.irreflexive) vIr += d ? 1 : 0;
      }
    }

    if (cfg.symmetric || cfg.antisymmetric || cfg.total) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = get(i, j);
          const b = get(j, i);
          if (cfg.symmetric) vSym += a === b ? 0 : 1;
          if (cfg.antisymmetric) vAnti += a && b ? 1 : 0;
          if (cfg.total) vTot += a || b ? 0 : 1;
        }
      }
    }

    if (cfg.transitive) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!get(i, j)) continue;
          for (let k = 0; k < n; k++) {
            if (!get(j, k)) continue;
            if (!get(i, k)) vTrans += 1;
          }
        }
      }
    }

    const total =
      vRef * state.wReflexive +
      vIr * state.wIrreflexive +
      vSym * state.wSymmetric +
      vAnti * state.wAntisymmetric +
      vTrans * state.wTransitive +
      vTot * state.wTotal;

    return {
      total,
      parts: { vRef, vIr, vSym, vAnti, vTrans, vTot },
    };
  }

  function formatReport(cfg, parts) {
    const lines = [];
    if (cfg.reflexive) lines.push(parts.vRef === 0 ? "reflexive ok" : `reflexive: ${parts.vRef} missing loops`);
    if (cfg.irreflexive) lines.push(parts.vIr === 0 ? "irreflexive ok" : `irreflexive: ${parts.vIr} forbidden loops`);
    if (cfg.symmetric) lines.push(parts.vSym === 0 ? "symmetric ok" : `symmetric: ${parts.vSym} mismatches`);
    if (cfg.antisymmetric)
      lines.push(parts.vAnti === 0 ? "antisymmetric ok" : `antisymmetric: ${parts.vAnti} double edges`);
    if (cfg.transitive) lines.push(parts.vTrans === 0 ? "transitive ok" : `transitive: ${parts.vTrans} gaps`);
    if (cfg.total) lines.push(parts.vTot === 0 ? "total ok" : `total: ${parts.vTot} incomparable pairs`);
    if (lines.length === 0) return "No axioms selected. Edit the relation by hand or start the solver and then pick some.";
    return lines.join(" · ");
  }

  function toggleSolver(next) {
    solverOn = typeof next === "boolean" ? next : !solverOn;
    solveBtn.textContent = solverOn ? "stop solver" : "start solver";
    solverValue.textContent = solverOn ? "on" : "off";
    if (solverOn) bestScore = Infinity;
  }

  function stepSolver(steps) {
    const cfg = axiomConfig();
    let cur = scoreRelation(cfg);
    let curScore = cur.total;
    const temp = Number(tempRange.value);
    const t = 0.02 + temp * 3.5;

    for (let s = 0; s < steps; s++) {
      const i = (Math.random() * n) | 0;
      const j = (Math.random() * n) | 0;
      const k = idx(i, j);
      const before = rel[k];
      rel[k] = before ? 0 : 1;
      const next = scoreRelation(cfg);
      const nextScore = next.total;
      const d = nextScore - curScore;

      let accept = false;
      if (d <= 0) accept = true;
      else accept = Math.random() < Math.exp(-d / t);

      if (accept) {
        cur = next;
        curScore = nextScore;
      } else {
        rel[k] = before;
      }

      if (curScore < bestScore) bestScore = curScore;
    }

    return cur;
  }

  function viewToCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    return { x, y, rect };
  }

  function nearestNode(nx, ny) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const dx = nodes[i].x - nx;
      const dy = nodes[i].y - ny;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { i: best, d2: bestD };
  }

  function tickLayout(dt) {
    const cx = 0.5;
    const cy = 0.5;
    // Soft repulsion so nodes do not collapse.
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 1e-6;
        const inv = 1 / d2;
        const f = 0.00045 * inv;
        a.vx += dx * f;
        a.vy += dy * f;
        b.vx -= dx * f;
        b.vy -= dy * f;
      }
    }
    // Gentle pull to center.
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      a.vx += (cx - a.x) * 0.0007;
      a.vy += (cy - a.y) * 0.0007;
      a.vx *= 0.92;
      a.vy *= 0.92;
      a.x = clamp(a.x + a.vx * dt, 0.06, 0.94);
      a.y = clamp(a.y + a.vy * dt, 0.06, 0.94);
    }
  }

  function drawArrow(ax, ay, bx, by, r, curve, color, alpha) {
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.hypot(dx, dy) + 1e-6;
    const ux = dx / d;
    const uy = dy / d;
    const sx = ax + ux * r;
    const sy = ay + uy * r;
    const ex = bx - ux * r;
    const ey = by - uy * r;

    const mx = (sx + ex) * 0.5;
    const my = (sy + ey) * 0.5;
    const px = -uy;
    const py = ux;
    const cpx = mx + px * curve;
    const cpy = my + py * curve;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cpx, cpy, ex, ey);
    ctx.stroke();

    // Arrow head at the end, aligned with curve tangent.
    const tx = ex - cpx;
    const ty = ey - cpy;
    const td = Math.hypot(tx, ty) + 1e-6;
    const tux = tx / td;
    const tuy = ty / td;
    const hx = ex;
    const hy = ey;
    const size = 8.0;
    const leftX = hx - tux * size + -tuy * (size * 0.55);
    const leftY = hy - tuy * size + tux * (size * 0.55);
    const rightX = hx - tux * size + tuy * (size * 0.55);
    const rightY = hy - tuy * size + -tux * (size * 0.55);

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.clearRect(0, 0, w, h);

    // Soft internal vignette so the canvas has its own depth.
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    g.addColorStop(0, "rgba(120, 90, 255, 0.10)");
    g.addColorStop(0.5, "rgba(0, 220, 190, 0.05)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const r = Math.min(w, h) * 0.035;
    const pos = nodes.map((p) => ({ x: p.x * w, y: p.y * h }));

    // Edges.
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (!get(i, j)) continue;

        const back = get(j, i);
        const curve = back ? 18 : 10;
        const sign = back ? (i < j ? 1 : -1) : 0.35;
        const color = i === selected || j === selected ? "rgba(233,233,242,0.75)" : "rgba(233,233,242,0.35)";
        drawArrow(pos[i].x, pos[i].y, pos[j].x, pos[j].y, r * 0.95, curve * sign, color, 1);
      }
    }

    // Nodes.
    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const isSel = i === selected;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fillStyle = isSel ? "rgba(0, 220, 190, 0.14)" : "rgba(10, 10, 23, 0.60)";
      ctx.fill();
      ctx.lineWidth = isSel ? 2.0 : 1.2;
      ctx.strokeStyle = isSel ? "rgba(0, 220, 190, 0.85)" : "rgba(210, 210, 255, 0.16)";
      ctx.stroke();

      ctx.font = `${Math.max(11, Math.floor(r * 0.62))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = isSel ? "rgba(233,233,242,0.95)" : "rgba(233,233,242,0.80)";
      ctx.fillText(nodes[i].label, p.x, p.y + 0.5);
      ctx.restore();
    }
  }

  function updateUI(curScoreObj) {
    const cfg = axiomConfig();
    const scored = curScoreObj || scoreRelation(cfg);
    const s = scored.total;
    scoreValue.textContent = String(Math.round(s));
    nodesValue.textContent = String(n);
    report.textContent = formatReport(cfg, scored.parts);

    if (solverOn) {
      if (s < lastScore - 0.9) {
        lastImprovementAt = performance.now();
        if (soundToggle.checked) ping(260 + Math.random() * 160, 0.11, 0.08, "triangle");
      }
      lastScore = s;
    } else {
      lastScore = s;
    }
  }

  // Pointer interaction.
  const pointer = {
    down: false,
    dragging: false,
    node: -1,
    ox: 0,
    oy: 0,
    startX: 0,
    startY: 0,
  };

  canvas.addEventListener("pointerdown", (e) => {
    ensureAudio();
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = viewToCanvas(e);
    const { i, d2 } = nearestNode(x, y);
    const hit = d2 < 0.0032;
    pointer.down = true;
    pointer.dragging = false;
    pointer.node = hit ? i : -1;
    pointer.ox = x;
    pointer.oy = y;
    pointer.startX = x;
    pointer.startY = y;
    if (!hit) selected = -1;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointer.down) return;
    const { x, y } = viewToCanvas(e);
    const dx = x - pointer.startX;
    const dy = y - pointer.startY;
    const moved = dx * dx + dy * dy > 0.00002;
    if (pointer.node >= 0 && moved) pointer.dragging = true;
    if (pointer.node >= 0 && pointer.dragging) {
      nodes[pointer.node].x = clamp(x, 0.06, 0.94);
      nodes[pointer.node].y = clamp(y, 0.06, 0.94);
      nodes[pointer.node].vx = 0;
      nodes[pointer.node].vy = 0;
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!pointer.down) return;
    pointer.down = false;
    const { x, y } = viewToCanvas(e);
    const { i, d2 } = nearestNode(x, y);
    const hit = d2 < 0.0032;

    if (hit && !pointer.dragging) {
      if (selected < 0) {
        selected = i;
      } else if (selected === i) {
        selected = -1;
      } else {
        if (e.shiftKey) toggle(i, selected);
        else toggle(selected, i);
        selected = i;
      }
      updateUI();
    } else if (pointer.dragging) {
      updateUI();
    }

    pointer.dragging = false;
    pointer.node = -1;
  });

  // Controls.
  addBtn.addEventListener("click", () => {
    ensureAudio();
    if (n >= MAX_N) return;
    setNodeCount(n + 1);
    nodes[n - 1].x = 0.5 + (Math.random() - 0.5) * 0.28;
    nodes[n - 1].y = 0.5 + (Math.random() - 0.5) * 0.28;
    updateUI();
  });

  remBtn.addEventListener("click", () => {
    ensureAudio();
    if (n <= 1) return;
    const drop = selected >= 0 ? selected : n - 1;
    const nextN = n - 1;
    if (drop !== n - 1) {
      // Swap dropped node with last so we can shrink.
      const last = n - 1;
      const tmpNode = nodes[drop];
      nodes[drop] = nodes[last];
      nodes[last] = tmpNode;
      for (let i = 0; i < n; i++) {
        const a = get(drop, i);
        const b = get(last, i);
        set(drop, i, b);
        set(last, i, a);
      }
      for (let i = 0; i < n; i++) {
        const a = get(i, drop);
        const b = get(i, last);
        set(i, drop, b);
        set(i, last, a);
      }
    }
    setNodeCount(nextN);
    selected = -1;
    updateUI();
  });

  randBtn.addEventListener("click", () => {
    ensureAudio();
    randomizeRelation();
    updateUI();
  });

  solveBtn.addEventListener("click", () => {
    ensureAudio();
    toggleSolver();
    updateUI();
  });

  for (const el of [axReflexive, axIrreflexive, axSymmetric, axAntisymmetric, axTransitive, axTotal]) {
    el.addEventListener("change", () => {
      updateUI();
    });
  }

  tempRange.addEventListener("input", () => updateUI());
  speedRange.addEventListener("input", () => updateUI());

  soundToggle.addEventListener("change", () => {
    if (soundToggle.checked) ensureAudio();
  });

  // Keyboard.
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      toggleSolver();
      updateUI();
      return;
    }
    if (e.key === "r" || e.key === "R") {
      randomizeRelation();
      updateUI();
      return;
    }
    if (e.key === "c" || e.key === "C") {
      clearRelation();
      updateUI();
      return;
    }
    if (e.key === "h" || e.key === "H") {
      const hidden = hint.style.display === "none";
      hint.style.display = hidden ? "block" : "none";
      return;
    }
  });

  // Resize.
  const ro = new ResizeObserver(() => draw());
  ro.observe(canvas);

  // Start state.
  setNodeCount(6);
  randomizeRelation();
  axTransitive.checked = true;
  axAntisymmetric.checked = true;
  updateUI();

  let lastT = performance.now();
  function frame(t) {
    const dt = Math.min(32, t - lastT);
    lastT = t;

    tickLayout(dt);

    if (solverOn) {
      const steps = Number(speedRange.value) | 0;
      const scored = stepSolver(steps);
      updateUI(scored);
    }

    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
