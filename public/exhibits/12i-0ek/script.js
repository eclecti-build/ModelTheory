(() => {
  "use strict";

  const qs = (sel) => document.querySelector(sel);
  const qsa = (sel) => Array.from(document.querySelectorAll(sel));

  const canvas = qs("#c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const nRange = qs("#n");
  const nOut = qs("#nOut");
  const energyEl = qs("#energy");
  const edgesEl = qs("#edges");
  const statusEl = qs("#status");
  const btnRandomize = qs("#randomize");
  const btnSolveOnce = qs("#solveOnce");
  const btnToggleAuto = qs("#toggleAuto");

  const meterEls = new Map(qsa("[data-meter]").map((el) => [el.dataset.meter, el]));
  const checkEls = new Map(qsa("[data-rule]").map((el) => [el.dataset.rule, el]));

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  let w = 1;
  let h = 1;
  let dpr = DPR();
  let tPrev = performance.now();

  let n = Number(nRange.value) || 14;
  let nodes = [];
  let R = new Uint8Array(n * n);

  let auto = false;
  let temperature = 0.16;

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const bgFade = reduceMotion ? 1 : 0.14;

  const rand = () => Math.random();
  const randi = (m) => (m <= 0 ? 0 : (Math.random() * m) | 0);

  const idx = (a, b) => a * n + b;
  const getR = (a, b) => R[idx(a, b)] === 1;
  const setR = (a, b, v) => {
    R[idx(a, b)] = v ? 1 : 0;
  };
  const flipR = (a, b) => {
    const k = idx(a, b);
    R[k] = R[k] ? 0 : 1;
  };

  function resize() {
    dpr = DPR();
    w = Math.max(1, window.innerWidth | 0);
    h = Math.max(1, window.innerHeight | 0);
    canvas.width = Math.max(1, (w * dpr) | 0);
    canvas.height = Math.max(1, (h * dpr) | 0);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resetNodes() {
    nodes = [];
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r0 = Math.min(w, h) * 0.28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.25;
      const rr = r0 * (0.72 + rand() * 0.33);
      nodes.push({
        x: cx + Math.cos(a) * rr,
        y: cy + Math.sin(a) * rr,
        vx: (rand() - 0.5) * 20,
        vy: (rand() - 0.5) * 20,
        r: 6 + rand() * 3.5,
        hue: (230 + 120 * rand()) % 360,
        held: false,
      });
    }
  }

  function resetRelation(p = 0.18) {
    R = new Uint8Array(n * n);
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (a === b) continue;
        if (rand() < p) setR(a, b, true);
      }
    }
    temperature = 0.16;
  }

  const RULES = {
    irreflexive: {
      label: "∀x ¬R(x,x)",
      weight: 1.0,
      trial: () => {
        const x = randi(n);
        return getR(x, x) ? 1 : 0;
      },
    },
    serial: {
      label: "∀x ∃y R(x,y)",
      weight: 1.0,
      trial: () => {
        const x = randi(n);
        for (let y = 0; y < n; y++) if (getR(x, y)) return 0;
        return 1;
      },
    },
    functional: {
      label: "∀x ∃!y R(x,y)",
      weight: 1.05,
      trial: () => {
        const x = randi(n);
        let c = 0;
        for (let y = 0; y < n; y++) c += getR(x, y) ? 1 : 0;
        return c === 1 ? 0 : 1;
      },
    },
    antisymmetric: {
      label: "∀x∀y (R(x,y) ∧ R(y,x) → x = y)",
      weight: 0.9,
      trial: () => {
        let x = randi(n);
        let y = randi(n);
        if (x === y) y = (y + 1) % n;
        return getR(x, y) && getR(y, x) ? 1 : 0;
      },
    },
    symmetric: {
      label: "∀x∀y (R(x,y) → R(y,x))",
      weight: 0.85,
      trial: () => {
        let x = randi(n);
        let y = randi(n);
        if (x === y) y = (y + 1) % n;
        return getR(x, y) && !getR(y, x) ? 1 : 0;
      },
    },
    transitive: {
      label: "∀x∀y∀z (R(x,y) ∧ R(y,z) → R(x,z))",
      weight: 0.95,
      trial: () => {
        const x = randi(n);
        const y = randi(n);
        const z = randi(n);
        return getR(x, y) && getR(y, z) && !getR(x, z) ? 1 : 0;
      },
    },
    trianglefree: {
      label: "No directed 3-cycles",
      weight: 0.9,
      trial: () => {
        let x = randi(n);
        let y = randi(n);
        let z = randi(n);
        if (x === y) y = (y + 1) % n;
        if (x === z) z = (z + 1) % n;
        if (y === z) z = (z + 1) % n;
        return getR(x, y) && getR(y, z) && getR(z, x) ? 1 : 0;
      },
    },
    dense: {
      label: "∀x≠y ∃z (R(x,z) ∧ R(z,y))",
      weight: 1.15,
      trial: () => {
        let x = randi(n);
        let y = randi(n);
        if (x === y) y = (y + 1) % n;
        for (let z = 0; z < n; z++) if (getR(x, z) && getR(z, y)) return 0;
        return 1;
      },
    },
  };

  function activeRuleKeys() {
    const keys = [];
    for (const [k, el] of checkEls) if (el.checked) keys.push(k);
    return keys;
  }

  function estimate(samples) {
    const keys = activeRuleKeys();
    const per = {};
    let total = 0;
    for (const k of keys) {
      const rule = RULES[k];
      let v = 0;
      for (let i = 0; i < samples; i++) v += rule.trial();
      const cost = v / samples;
      per[k] = cost;
      total += cost * rule.weight;
    }
    return { total, per };
  }

  let energy = 0;
  let lastPer = {};
  let lastEstimateAt = 0;

  function updateMeters(per) {
    for (const [k, el] of meterEls) {
      const c = per[k];
      const p = typeof c === "number" ? Math.max(0, Math.min(1, 1 - c)) : 0;
      el.style.setProperty("--p", `${(p * 100).toFixed(0)}%`);
      el.style.opacity = checkEls.get(k)?.checked ? "1" : "0.35";
    }
  }

  function countEdges() {
    let c = 0;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) c += getR(a, b) ? 1 : 0;
    return c;
  }

  function solveSweep(steps) {
    if (steps <= 0) return;
    const baseSamples = Math.max(90, Math.min(150, (n * 6) | 0));
    const proposalSamples = Math.max(70, Math.min(120, (n * 5) | 0));

    for (let i = 0; i < steps; i++) {
      const before = estimate(baseSamples).total;

      const a = randi(n);
      const b = randi(n);
      flipR(a, b);
      const after = estimate(proposalSamples).total;
      const dE = after - before;

      const accept = dE <= 0 || rand() < Math.exp(-dE / Math.max(0.02, temperature));
      if (!accept) flipR(a, b);

      temperature = Math.max(0.035, temperature * 0.9992);
    }
  }

  function tickEstimates(now) {
    if (now - lastEstimateAt < 240) return;
    lastEstimateAt = now;
    const samples = Math.max(140, Math.min(420, (n * 18) | 0));
    const e = estimate(samples);
    energy = e.total;
    lastPer = e.per;
    updateMeters(lastPer);
    energyEl.textContent = energy.toFixed(3);
    edgesEl.textContent = String(countEdges());
  }

  function stepPhysics(dt) {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const soft = 0.14;
    const repulse = 1800;
    const damp = 0.94;

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      if (a.held) continue;
      a.vx += (cx - a.x) * soft * dt;
      a.vy += (cy - a.y) * soft * dt;
    }

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 12;
        const f = (repulse / d2) * dt;
        const fx = dx * f;
        const fy = dy * f;
        if (!a.held) {
          a.vx += fx;
          a.vy += fy;
        }
        if (!b.held) {
          b.vx -= fx;
          b.vy -= fy;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      if (a.held) continue;
      a.vx *= damp;
      a.vy *= damp;
      a.x += a.vx * dt;
      a.y += a.vy * dt;

      const pad = 24;
      if (a.x < pad) {
        a.x = pad;
        a.vx *= -0.4;
      }
      if (a.x > w - pad) {
        a.x = w - pad;
        a.vx *= -0.4;
      }
      if (a.y < pad) {
        a.y = pad;
        a.vy *= -0.4;
      }
      if (a.y > h - pad) {
        a.y = h - pad;
        a.vy *= -0.4;
      }
    }
  }

  function drawEdge(ax, ay, bx, by, color, alpha, width, curveK, arrow) {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const cx = mx + nx * curveK;
    const cy = my + ny * curveK;

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cx, cy, bx, by);
    ctx.stroke();

    if (arrow) {
      const t = 0.93;
      const qx = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx;
      const qy = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by;
      const qx2 = (1 - (t - 0.03)) * (1 - (t - 0.03)) * ax +
        2 * (1 - (t - 0.03)) * (t - 0.03) * cx +
        (t - 0.03) * (t - 0.03) * bx;
      const qy2 = (1 - (t - 0.03)) * (1 - (t - 0.03)) * ay +
        2 * (1 - (t - 0.03)) * (t - 0.03) * cy +
        (t - 0.03) * (t - 0.03) * by;

      const vx = qx - qx2;
      const vy = qy - qy2;
      const vlen = Math.hypot(vx, vy) || 1;
      const ux = vx / vlen;
      const uy = vy / vlen;

      const s = 6 + width * 2;
      const px = -uy;
      const py = ux;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(qx, qy);
      ctx.lineTo(qx - ux * s + px * (s * 0.62), qy - uy * s + py * (s * 0.62));
      ctx.lineTo(qx - ux * s - px * (s * 0.62), qy - uy * s - py * (s * 0.62));
      ctx.closePath();
      ctx.fill();
    }
  }

  function draw(now) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = bgFade;
    ctx.fillStyle = "rgb(6 6 17)";
    ctx.fillRect(0, 0, w, h);

    const edgesCount = countEdges();
    const drawBudget = Math.max(220, Math.min(1400, n * 22));
    const tooMany = edgesCount > drawBudget;

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let drawn = 0;
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!getR(a, b)) continue;
        if (tooMany && rand() > drawBudget / Math.max(1, edgesCount)) continue;

        const A = nodes[a];
        const B = nodes[b];
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const len = Math.hypot(dx, dy) || 1;
        const ax = A.x + (dx / len) * (A.r + 2);
        const ay = A.y + (dy / len) * (A.r + 2);
        const bx = B.x - (dx / len) * (B.r + 2);
        const by = B.y - (dy / len) * (B.r + 2);

        const mutual = getR(b, a);
        const color = mutual ? "rgba(169,160,255,0.70)" : "rgba(103,243,198,0.64)";
        const alpha = mutual ? 0.62 : 0.55;
        const width = mutual ? 1.25 : 1.05;
        const curveK = (mutual ? 22 : 14) * (a < b ? 1 : -1);
        drawEdge(ax, ay, bx, by, color, alpha, width, curveK, true);
        drawn++;
      }
    }

    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      const glow = 18;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glow);
      g.addColorStop(0, `hsla(${p.hue}, 90%, 70%, 0.55)`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glow, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${p.hue}, 70%, 70%, 0.86)`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(10,10,20,0.62)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, p.r - 2), 0, Math.PI * 2);
      ctx.fill();
    }

    const live = auto ? "Auto solving" : "Idle";
    statusEl.textContent = `${live} • drawn edges: ${drawn}`;
    btnToggleAuto.setAttribute("aria-pressed", auto ? "true" : "false");
  }

  // Dragging
  let held = -1;
  let pointerId = null;

  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function pickNode(x, y) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      const rr = (p.r + 10) * (p.r + 10);
      if (d2 < rr && d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  canvas.addEventListener("pointerdown", (e) => {
    const p = toLocal(e);
    const i = pickNode(p.x, p.y);
    if (i < 0) return;
    held = i;
    pointerId = e.pointerId;
    canvas.setPointerCapture(pointerId);
    nodes[i].held = true;
    nodes[i].vx = 0;
    nodes[i].vy = 0;
    nodes[i].x = p.x;
    nodes[i].y = p.y;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (held < 0 || e.pointerId !== pointerId) return;
    const p = toLocal(e);
    nodes[held].x = p.x;
    nodes[held].y = p.y;
  });

  function release(e) {
    if (held < 0 || e.pointerId !== pointerId) return;
    nodes[held].held = false;
    held = -1;
    pointerId = null;
  }

  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", () => {
    if (held >= 0) {
      nodes[held].held = false;
      held = -1;
      pointerId = null;
    }
  });

  function setN(newN) {
    n = Math.max(3, Math.min(40, newN | 0));
    nRange.value = String(n);
    nOut.textContent = String(n);
    resetNodes();
    resetRelation(0.18);
    lastEstimateAt = 0;
  }

  // UI events
  nRange.addEventListener("input", () => setN(Number(nRange.value)));
  btnRandomize.addEventListener("click", () => {
    resetRelation(0.18 + rand() * 0.12);
    lastEstimateAt = 0;
  });
  btnSolveOnce.addEventListener("click", () => {
    solveSweep(120);
    lastEstimateAt = 0;
  });
  btnToggleAuto.addEventListener("click", () => {
    auto = !auto;
    lastEstimateAt = 0;
  });
  qsa("[data-rule]").forEach((el) => {
    el.addEventListener("change", () => {
      lastEstimateAt = 0;
    });
  });

  function loop(now) {
    const dtMs = Math.min(40, now - tPrev);
    tPrev = now;
    const dt = dtMs / 1000;

    if (auto) {
      const steps = Math.max(2, Math.min(38, (dtMs * 0.9) | 0));
      solveSweep(steps);
    }

    stepPhysics(dt);
    tickEstimates(now);
    draw(now);
    requestAnimationFrame(loop);
  }

  // Init
  resize();
  resetNodes();
  resetRelation(0.2);
  nOut.textContent = String(n);

  window.addEventListener("resize", () => {
    resize();
    resetNodes();
  });

  requestAnimationFrame(loop);
})();
