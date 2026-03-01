(() => {
  "use strict";

  const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const nEl = /** @type {HTMLInputElement} */ (el("n"));
  const nVal = el("nVal");
  const statusEl = el("status");
  const matrixWrap = el("matrixWrap");
  const findBtn = /** @type {HTMLButtonElement} */ (el("find"));
  const againBtn = /** @type {HTMLButtonElement} */ (el("again"));

  const cReflexive = /** @type {HTMLInputElement} */ (el("reflexive"));
  const cSymmetric = /** @type {HTMLInputElement} */ (el("symmetric"));
  const cAntisymmetric = /** @type {HTMLInputElement} */ (el("antisymmetric"));
  const cTransitive = /** @type {HTMLInputElement} */ (el("transitive"));
  const cTotal = /** @type {HTMLInputElement} */ (el("total"));

  const canvas = /** @type {HTMLCanvasElement} */ (el("graph"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));
  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  let w = 0;
  let h = 0;

  /** @type {Worker|null} */
  let worker = null;
  let seed = 1;

  /** @type {number} */
  let n = parseInt(nEl.value, 10) || 5;
  /** @type {number[]|null} */
  let matrix = null;

  const nodes = [];
  const drag = { i: -1, dx: 0, dy: 0 };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function freshSeed() {
    const a = new Uint32Array(2);
    try {
      crypto.getRandomValues(a);
      seed = (a[0] ^ (a[1] << 1)) | 0;
    } catch {
      seed = ((Math.random() * 0x7fffffff) | 0) ^ ((Date.now() / 11) | 0);
    }
  }

  function constraints() {
    return {
      reflexive: !!cReflexive.checked,
      symmetric: !!cSymmetric.checked,
      antisymmetric: !!cAntisymmetric.checked,
      transitive: !!cTransitive.checked,
      total: !!cTotal.checked,
    };
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(r.width * DPR));
    h = Math.max(1, Math.floor(r.height * DPR));
    canvas.width = w;
    canvas.height = h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function setBusy(b) {
    findBtn.disabled = b;
    againBtn.disabled = b;
    nEl.disabled = b;
    cReflexive.disabled = b;
    cSymmetric.disabled = b;
    cAntisymmetric.disabled = b;
    cTransitive.disabled = b;
    cTotal.disabled = b;
  }

  function initWorker() {
    if (worker) return;
    worker = new Worker("./worker.js");
    worker.onmessage = (ev) => onSolved(ev.data);
    worker.onerror = () => {
      statusEl.textContent = "Worker error. Try reloading.";
      setBusy(false);
    };
  }

  function solve(variant) {
    initWorker();
    freshSeed();
    if (variant === "again") seed = (seed ^ 0x9e3779b9) | 0;

    statusEl.textContent = "Searching.";
    setBusy(true);
    matrix = null;

    const msg = {
      n,
      constraints: constraints(),
      seed,
      timeLimitMs: 650,
      stepLimit: 140000,
    };
    worker.postMessage(msg);
  }

  function onSolved(res) {
    setBusy(false);
    if (!res || typeof res.status !== "string") {
      statusEl.textContent = "Bad response.";
      return;
    }

    const ms = typeof res.ms === "number" ? res.ms : 0;
    const steps = typeof res.steps === "number" ? res.steps : 0;

    if (res.status === "found") {
      matrix = Array.isArray(res.matrix) ? res.matrix : null;
      if (!matrix || matrix.length !== n * n) {
        statusEl.textContent = "Found, but could not parse the model.";
        return;
      }
      statusEl.textContent = `Found a model in ${ms} ms. Tried ${steps} steps.`;
      buildNodes();
      renderMatrix();
    } else if (res.status === "none") {
      statusEl.textContent = `No model found at size ${n}. Try changing rules or size. (${ms} ms, ${steps} steps)`;
      matrixWrap.innerHTML = "";
      matrix = null;
    } else {
      statusEl.textContent = `Timed out at size ${n}. Try again, or simplify the rules. (${ms} ms, ${steps} steps)`;
      matrixWrap.innerHTML = "";
      matrix = null;
    }
  }

  function buildNodes() {
    nodes.length = 0;
    const R = Math.min(w, h) * 0.32;
    const cx = w * 0.5;
    const cy = h * 0.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      nodes.push({
        x: cx + Math.cos(a) * R,
        y: cy + Math.sin(a) * R,
        vx: 0,
        vy: 0,
        r: Math.max(11 * DPR, Math.min(18 * DPR, (26 * DPR) / Math.sqrt(n))),
      });
    }
  }

  function edge(i, j) {
    if (!matrix) return 0;
    return matrix[i * n + j] ? 1 : 0;
  }

  function renderMatrix() {
    if (!matrix) return;
    const table = document.createElement("table");
    table.className = "matrix";

    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "corner";
    corner.textContent = "R";
    hr.appendChild(corner);
    for (let j = 0; j < n; j++) {
      const th = document.createElement("th");
      th.textContent = `a${j}`;
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < n; i++) {
      const tr = document.createElement("tr");
      const rowHdr = document.createElement("td");
      rowHdr.className = "rowhdr";
      rowHdr.textContent = `a${i}`;
      tr.appendChild(rowHdr);
      for (let j = 0; j < n; j++) {
        const td = document.createElement("td");
        const v = edge(i, j);
        td.textContent = v ? "1" : "0";
        td.className = v ? "cell1" : "cell0";
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    matrixWrap.innerHTML = "";
    matrixWrap.appendChild(table);
  }

  function arrow(x1, y1, x2, y2, bend, color, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;

    const nx = -dy / dist;
    const ny = dx / dist;
    const mx = (x1 + x2) * 0.5 + nx * bend;
    const my = (y1 + y2) * 0.5 + ny * bend;

    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(1, 1.3 * DPR);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();

    const t = 0.92;
    const ax = (1 - t) * ((1 - t) * x1 + t * mx) + t * ((1 - t) * mx + t * x2);
    const ay = (1 - t) * ((1 - t) * y1 + t * my) + t * ((1 - t) * my + t * y2);
    const bx = (1 - 0.96) * ((1 - 0.96) * x1 + 0.96 * mx) + 0.96 * ((1 - 0.96) * mx + 0.96 * x2);
    const by = (1 - 0.96) * ((1 - 0.96) * y1 + 0.96 * my) + 0.96 * ((1 - 0.96) * my + 0.96 * y2);
    const vx = bx - ax;
    const vy = by - ay;
    const vd = Math.hypot(vx, vy) || 1;
    const ux = vx / vd;
    const uy = vy / vd;
    const side = 5.5 * DPR;
    const back = 9 * DPR;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * back + -uy * side, y2 - uy * back + ux * side);
    ctx.lineTo(x2 - ux * back + uy * side, y2 - uy * back + -ux * side);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function stepLayout() {
    if (!nodes.length) return;

    const cx = w * 0.5;
    const cy = h * 0.5;
    const rep = 5400 * DPR;
    const pull = 0.0013;
    const damp = 0.88;

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      if (drag.i === i) {
        a.vx = 0;
        a.vy = 0;
        continue;
      }

      let fx = (cx - a.x) * pull;
      let fy = (cy - a.y) * pull;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 30;
        const f = rep / d2;
        fx += (dx / Math.sqrt(d2)) * f;
        fy += (dy / Math.sqrt(d2)) * f;
      }

      a.vx = (a.vx + fx) * damp;
      a.vy = (a.vy + fy) * damp;
      a.x = clamp(a.x + a.vx, 24 * DPR, w - 24 * DPR);
      a.y = clamp(a.y + a.vy, 24 * DPR, h - 24 * DPR);
    }
  }

  function draw() {
    ctx.fillStyle = "#07070b";
    ctx.fillRect(0, 0, w, h);

    if (!matrix || nodes.length !== n) return;

    stepLayout();

    const edgeColorA = "rgba(170, 245, 220, 1)";
    const edgeColorB = "rgba(255, 175, 226, 1)";

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (!edge(i, j)) continue;
        const a = nodes[i];
        const b = nodes[j];
        const both = edge(j, i) === 1;
        const bend = both ? (i < j ? 18 * DPR : -18 * DPR) : 0;
        const r1 = a.r + 2;
        const r2 = b.r + 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const x1 = a.x + (dx / d) * r1;
        const y1 = a.y + (dy / d) * r1;
        const x2 = b.x - (dx / d) * r2;
        const y2 = b.y - (dy / d) * r2;
        arrow(x1, y1, x2, y2, bend, both ? edgeColorB : edgeColorA, both ? 0.68 : 0.62);
      }
    }

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      ctx.fillStyle = "rgba(12, 12, 18, 0.72)";
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r + 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(236, 235, 255, 0.92)";
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(7, 7, 11, 0.95)";
      ctx.font = `${Math.round(12 * DPR)}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`a${i}`, a.x, a.y + 0.5 * DPR);
    }
  }

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * DPR;
    const y = (ev.clientY - r.top) * DPR;
    return { x, y };
  }

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      if (!nodes.length) return;
      const p = pointerPos(ev);
      let best = -1;
      let bestD2 = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const dx = p.x - a.x;
        const dy = p.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < (a.r + 8 * DPR) * (a.r + 8 * DPR) && d2 < bestD2) {
          best = i;
          bestD2 = d2;
        }
      }
      if (best !== -1) {
        drag.i = best;
        drag.dx = nodes[best].x - p.x;
        drag.dy = nodes[best].y - p.y;
        canvas.setPointerCapture(ev.pointerId);
      }
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointermove",
    (ev) => {
      if (drag.i === -1) return;
      const p = pointerPos(ev);
      const a = nodes[drag.i];
      a.x = clamp(p.x + drag.dx, 24 * DPR, w - 24 * DPR);
      a.y = clamp(p.y + drag.dy, 24 * DPR, h - 24 * DPR);
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointerup",
    (ev) => {
      if (drag.i !== -1) {
        drag.i = -1;
        try {
          canvas.releasePointerCapture(ev.pointerId);
        } catch {
          // ignore
        }
      }
    },
    { passive: true }
  );

  nEl.addEventListener("input", () => {
    n = clamp(parseInt(nEl.value, 10) || 5, 2, 9);
    nVal.textContent = String(n);
    matrixWrap.innerHTML = "";
    matrix = null;
    statusEl.textContent = "Ready.";
  });

  findBtn.addEventListener("click", () => solve("find"));
  againBtn.addEventListener("click", () => solve("again"));

  window.addEventListener("resize", () => {
    resize();
    if (matrix) buildNodes();
  });

  resize();
  nVal.textContent = String(n);
  statusEl.textContent = "Ready.";
  loop();
})();

