(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const ui = {
    n: $("n"),
    nVal: $("nVal"),
    find: $("find"),
    random: $("random"),
    clear: $("clear"),
    status: $("status"),
    explain: $("explain"),
    contradiction: $("contradiction"),
    keepDiag: $("keepDiag"),
    showLabels: $("showLabels"),
    props: {
      reflexive: $("reflexive"),
      irreflexive: $("irreflexive"),
      symmetric: $("symmetric"),
      antisymmetric: $("antisymmetric"),
      transitive: $("transitive"),
      total: $("total"),
      serial: $("serial"),
      functional: $("functional"),
    },
    matrix: $("matrix"),
    canvas: $("graph"),
  };

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const state = {
    n: 4,
    R: new Uint8Array(16),
    spin: 0,
    spinV: 0,
    scale: 1,
    dragging: false,
    dragX: 0,
    lastT: performance.now(),
  };

  function idx(n, x, y) {
    return x * n + y;
  }

  function setN(n) {
    state.n = n;
    state.R = new Uint8Array(n * n);
    ui.nVal.textContent = String(n);
    buildMatrixUI();
    resizeCanvas();
    renderAll();
  }

  function readProps() {
    const p = {};
    for (const [k, el] of Object.entries(ui.props)) p[k] = !!el.checked;
    return p;
  }

  function contradiction(p) {
    if (p.reflexive && p.irreflexive) return "Reflexive and irreflexive conflict.";
    if (p.functional && p.irreflexive && state.n === 1) return "With one element, functional forces R(0,0).";
    if (p.total && p.irreflexive && state.n === 1) return null;
    return null;
  }

  function setStatus(s) {
    ui.status.textContent = s;
  }

  function card(k, v) {
    const d = document.createElement("div");
    d.className = "card";
    const kk = document.createElement("div");
    kk.className = "k";
    kk.textContent = k;
    const vv = document.createElement("div");
    vv.className = "v";
    vv.textContent = v;
    d.append(kk, vv);
    return d;
  }

  function explainCurrent(p) {
    ui.explain.innerHTML = "";
    const n = state.n;
    const R = state.R;

    const res = checkAll(n, R, p);
    ui.explain.appendChild(card("satisfaction", res.ok ? "All selected properties hold." : "Not all selected properties hold."));
    if (!res.ok) ui.explain.appendChild(card("first failure", res.why || "Unknown."));
    ui.explain.appendChild(card("density", `${countOn(n, R)} of ${n * n} cells are on.`));
  }

  function countOn(n, R) {
    let c = 0;
    for (let i = 0; i < n * n; i++) c += R[i] ? 1 : 0;
    return c;
  }

  function buildMatrixUI() {
    const n = state.n;
    ui.matrix.innerHTML = "";
    ui.matrix.style.gridTemplateColumns = `repeat(${n + 1}, 34px)`;

    const showLabels = ui.showLabels.checked;

    const mk = (text, cls = "cell header") => {
      const d = document.createElement("div");
      d.className = cls;
      d.textContent = text;
      return d;
    };

    ui.matrix.appendChild(mk(showLabels ? "R" : ""));
    for (let y = 0; y < n; y++) ui.matrix.appendChild(mk(showLabels ? String(y) : ""));

    for (let x = 0; x < n; x++) {
      ui.matrix.appendChild(mk(showLabels ? String(x) : ""));
      for (let y = 0; y < n; y++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cell";
        b.dataset.x = String(x);
        b.dataset.y = String(y);
        b.addEventListener("click", () => {
          if (!ui.keepDiag.checked && x === y) return;
          toggleEdge(x, y);
        });
        ui.matrix.appendChild(b);
      }
    }
    syncMatrixUI();
  }

  function syncMatrixUI() {
    const n = state.n;
    const R = state.R;
    const kids = ui.matrix.children;
    let k = 0;
    const showLabels = ui.showLabels.checked;
    if (!showLabels) {
      for (let i = 0; i < kids.length; i++) {
        const el = kids[i];
        if (el.classList.contains("header")) el.textContent = "";
      }
    }

    for (let i = 0; i < kids.length; i++) {
      const el = kids[i];
      if (!el.classList.contains("cell") || el.classList.contains("header")) continue;
      const x = Number(el.dataset.x);
      const y = Number(el.dataset.y);
      const v = R[idx(n, x, y)];
      el.classList.toggle("on", !!v);
      el.classList.toggle("off", !v);
      el.classList.toggle("diag", x === y);
      el.textContent = v ? "1" : "0";
      k++;
    }
  }

  function toggleEdge(x, y) {
    const n = state.n;
    const i = idx(n, x, y);
    state.R[i] = state.R[i] ? 0 : 1;
    renderAll();
  }

  function clearR() {
    state.R.fill(0);
    renderAll();
  }

  function randomR() {
    const n = state.n;
    const R = state.R;
    const seed = (Date.now() ^ (n * 99991)) >>> 0;
    for (let i = 0; i < n * n; i++) {
      const r = xorshift32(seed + i * 2654435761);
      R[i] = (r & 1) ? 1 : 0;
    }
    renderAll();
  }

  function xorshift32(x) {
    x >>>= 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  }

  function checkAll(n, R, p) {
    if (p.reflexive) {
      for (let x = 0; x < n; x++) if (!R[idx(n, x, x)]) return { ok: false, why: `Reflexive fails at ${x}.` };
    }
    if (p.irreflexive) {
      for (let x = 0; x < n; x++) if (R[idx(n, x, x)]) return { ok: false, why: `Irreflexive fails at ${x}.` };
    }
    if (p.symmetric) {
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (R[idx(n, x, y)] && !R[idx(n, y, x)]) return { ok: false, why: `Symmetry fails at (${x},${y}).` };
    }
    if (p.antisymmetric) {
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
        if (x === y) continue;
        if (R[idx(n, x, y)] && R[idx(n, y, x)]) return { ok: false, why: `Antisymmetry fails at ${x} and ${y}.` };
      }
    }
    if (p.transitive) {
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
        if (!R[idx(n, x, y)]) continue;
        for (let z = 0; z < n; z++) {
          if (R[idx(n, y, z)] && !R[idx(n, x, z)]) return { ok: false, why: `Transitivity fails at (${x},${y},${z}).` };
        }
      }
    }
    if (p.total) {
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
        if (x === y) continue;
        if (!R[idx(n, x, y)] && !R[idx(n, y, x)]) return { ok: false, why: `Totality fails at ${x},${y}.` };
      }
    }
    if (p.serial) {
      for (let x = 0; x < n; x++) {
        let ok = false;
        for (let y = 0; y < n; y++) ok ||= !!R[idx(n, x, y)];
        if (!ok) return { ok: false, why: `Seriality fails at ${x}.` };
      }
    }
    if (p.functional) {
      for (let x = 0; x < n; x++) {
        let cnt = 0;
        for (let y = 0; y < n; y++) cnt += R[idx(n, x, y)] ? 1 : 0;
        if (cnt !== 1) return { ok: false, why: `Functional fails at row ${x} (has ${cnt}).` };
      }
    }
    return { ok: true, why: "" };
  }

  // Tri-state SAT-ish solver: -1 unknown, 0 false, 1 true
  function solve(n, p, timeBudgetMs = 650) {
    const start = performance.now();
    const A = new Int8Array(n * n);
    A.fill(-1);

    const setEdge = (x, y, v) => {
      const i = idx(n, x, y);
      const cur = A[i];
      if (cur === v) return true;
      if (cur !== -1 && cur !== v) return false;
      A[i] = v;
      return true;
    };

    const getEdge = (x, y) => A[idx(n, x, y)];

    const propagate = () => {
      let changed = true;
      let steps = 0;
      while (changed) {
        if ((performance.now() - start) > timeBudgetMs) return { ok: false, timeout: true };
        changed = false;
        steps++;
        if (steps > 2000) break;

        if (p.reflexive) {
          for (let x = 0; x < n; x++) if (!setEdge(x, x, 1)) return { ok: false };
        }
        if (p.irreflexive) {
          for (let x = 0; x < n; x++) if (!setEdge(x, x, 0)) return { ok: false };
        }

        if (p.symmetric) {
          for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) {
            const a = getEdge(x, y);
            const b = getEdge(y, x);
            if (a !== -1 && b === -1) {
              if (!setEdge(y, x, a)) return { ok: false };
              changed = true;
            } else if (b !== -1 && a === -1) {
              if (!setEdge(x, y, b)) return { ok: false };
              changed = true;
            } else if (a !== -1 && b !== -1 && a !== b) return { ok: false };
          }
        }

        if (p.antisymmetric) {
          for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
            if (x === y) continue;
            const a = getEdge(x, y);
            const b = getEdge(y, x);
            if (a === 1 && b === 1) return { ok: false };
            if (a === 1 && b === -1) {
              if (!setEdge(y, x, 0)) return { ok: false };
              changed = true;
            }
            if (b === 1 && a === -1) {
              if (!setEdge(x, y, 0)) return { ok: false };
              changed = true;
            }
          }
        }

        if (p.total) {
          for (let x = 0; x < n; x++) for (let y = x + 1; y < n; y++) {
            const a = getEdge(x, y);
            const b = getEdge(y, x);
            if (a === 0 && b === 0) return { ok: false };
            if (a === 0 && b === -1) {
              if (!setEdge(y, x, 1)) return { ok: false };
              changed = true;
            }
            if (b === 0 && a === -1) {
              if (!setEdge(x, y, 1)) return { ok: false };
              changed = true;
            }
          }
        }

        if (p.transitive) {
          for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
            if (getEdge(x, y) !== 1) continue;
            for (let z = 0; z < n; z++) {
              if (getEdge(y, z) !== 1) continue;
              const e = getEdge(x, z);
              if (e === 0) return { ok: false };
              if (e === -1) {
                if (!setEdge(x, z, 1)) return { ok: false };
                changed = true;
              }
            }
          }
        }

        if (p.functional) {
          for (let x = 0; x < n; x++) {
            let trues = 0;
            let unknowns = 0;
            let lastUnknown = -1;
            let lastTrue = -1;
            for (let y = 0; y < n; y++) {
              const v = getEdge(x, y);
              if (v === 1) {
                trues++;
                lastTrue = y;
              } else if (v === -1) {
                unknowns++;
                lastUnknown = y;
              }
            }
            if (trues > 1) return { ok: false };
            if (trues === 0 && unknowns === 0) return { ok: false };
            if (trues === 1) {
              for (let y = 0; y < n; y++) {
                if (y === lastTrue) continue;
                const v = getEdge(x, y);
                if (v === 1) return { ok: false };
                if (v === -1) {
                  if (!setEdge(x, y, 0)) return { ok: false };
                  changed = true;
                }
              }
            } else if (trues === 0 && unknowns === 1) {
              if (!setEdge(x, lastUnknown, 1)) return { ok: false };
              changed = true;
            }
          }
        }

        if (p.serial) {
          for (let x = 0; x < n; x++) {
            let hasTrue = false;
            let unknowns = 0;
            let lastUnknown = -1;
            for (let y = 0; y < n; y++) {
              const v = getEdge(x, y);
              if (v === 1) hasTrue = true;
              else if (v === -1) {
                unknowns++;
                lastUnknown = y;
              }
            }
            if (hasTrue) continue;
            if (unknowns === 0) return { ok: false };
            if (unknowns === 1) {
              if (!setEdge(x, lastUnknown, 1)) return { ok: false };
              changed = true;
            }
          }
        }
      }
      return { ok: true };
    };

    const chooseVar = () => {
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (A[idx(n, x, y)] === -1) return [x, y];
      return null;
    };

    const snapshot = () => new Int8Array(A);
    const restore = (snap) => A.set(snap);

    const dfs = () => {
      const pr = propagate();
      if (!pr.ok) return pr.timeout ? { ok: false, timeout: true } : { ok: false };

      const v = chooseVar();
      if (!v) return { ok: true };

      if ((performance.now() - start) > timeBudgetMs) return { ok: false, timeout: true };
      const [x, y] = v;
      const snap = snapshot();

      if (setEdge(x, y, 0) && dfs().ok) return { ok: true };
      restore(snap);
      if (setEdge(x, y, 1) && dfs().ok) return { ok: true };
      restore(snap);
      return { ok: false };
    };

    const r = dfs();
    if (!r.ok) return r;
    const out = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) out[i] = A[i] === 1 ? 1 : 0;
    return { ok: true, R: out };
  }

  function drawGraph() {
    const canvas = ui.canvas;
    const ctx = canvas.getContext("2d", { alpha: true });
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * DPR);
    canvas.height = Math.floor(h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const n = state.n;
    const R = state.R;

    const cx = w * 0.5;
    const cy = h * 0.52;
    const radius = Math.min(w, h) * 0.33 * state.scale;

    const pts = [];
    const base = state.spin;
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
    }

    ctx.clearRect(0, 0, w, h);

    ctx.globalAlpha = 0.9;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!R[idx(n, x, y)]) continue;
        const a = pts[x];
        const b = pts[y];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const bend = (x === y) ? 0 : 18;
        const mx = (a.x + b.x) * 0.5 + nx * bend;
        const my = (a.y + b.y) * 0.5 + ny * bend;

        const hue = 210 + (x * 37 + y * 19) % 90;
        ctx.strokeStyle = `hsla(${hue} 85% 70% / 0.55)`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (x === y) {
          ctx.arc(a.x + 10, a.y - 10, 10, 0, Math.PI * 2);
        } else {
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(mx, my, b.x, b.y);
        }
        ctx.stroke();

        if (x !== y) {
          const t = 0.88;
          const qx = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x;
          const qy = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * my + t * t * b.y;
          const tx = 2 * (1 - t) * (mx - a.x) + 2 * t * (b.x - mx);
          const ty = 2 * (1 - t) * (my - a.y) + 2 * t * (b.y - my);
          const td = Math.hypot(tx, ty) || 1;
          const ux = tx / td;
          const uy = ty / td;

          ctx.fillStyle = `hsla(${hue} 90% 75% / 0.75)`;
          ctx.beginPath();
          ctx.moveTo(qx, qy);
          ctx.lineTo(qx - ux * 10 + -uy * 5, qy - uy * 10 + ux * 5);
          ctx.lineTo(qx - ux * 10 - -uy * 5, qy - uy * 10 - ux * 5);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const hue = 200 + (i * 44) % 120;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 22);
      g.addColorStop(0, `hsla(${hue} 85% 70% / 0.95)`);
      g.addColorStop(1, `hsla(${hue} 85% 70% / 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5);
    }
  }

  function resizeCanvas() {
    drawGraph();
  }

  function renderAll() {
    const p = readProps();
    const msg = contradiction(p);
    ui.contradiction.hidden = !msg;
    if (msg) ui.contradiction.textContent = msg;
    syncMatrixUI();
    drawGraph();
    explainCurrent(p);
  }

  async function findModel() {
    const p = readProps();
    const msg = contradiction(p);
    if (msg) {
      setStatus("Fix the conflict first.");
      renderAll();
      return;
    }

    setStatus("Searching...");
    ui.find.disabled = true;
    const n = state.n;
    const budget = 900 + n * 160;

    await new Promise((r) => setTimeout(r, 20));
    const r = solve(n, p, budget);
    if (r.ok) {
      state.R = r.R;
      setStatus("Found a model.");
    } else if (r.timeout) {
      setStatus("Timed out. Try stronger constraints, smaller n, or hit Find again.");
    } else {
      setStatus("No model found (under this search). Try changing constraints.");
    }
    ui.find.disabled = false;
    buildMatrixUI();
    renderAll();
  }

  function tick() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - state.lastT) / 1000);
    state.lastT = now;
    state.spinV *= Math.pow(0.0005, dt);
    state.spin += state.spinV * dt;
    drawGraph();
    requestAnimationFrame(tick);
  }

  ui.n.addEventListener("input", () => {
    setN(Number(ui.n.value));
  });

  for (const el of Object.values(ui.props)) el.addEventListener("change", renderAll);

  ui.keepDiag.addEventListener("change", renderAll);
  ui.showLabels.addEventListener("change", buildMatrixUI);

  ui.find.addEventListener("click", () => void findModel());
  ui.random.addEventListener("click", () => {
    randomR();
    setStatus("Randomized.");
  });
  ui.clear.addEventListener("click", () => {
    clearR();
    setStatus("Cleared.");
  });

  ui.canvas.addEventListener("pointerdown", (ev) => {
    ui.canvas.setPointerCapture(ev.pointerId);
    state.dragging = true;
    state.dragX = ev.clientX;
  });
  ui.canvas.addEventListener("pointermove", (ev) => {
    if (!state.dragging) return;
    const dx = ev.clientX - state.dragX;
    state.dragX = ev.clientX;
    state.spinV = dx * 0.012;
    state.spin += dx * 0.0022;
    drawGraph();
  });
  ui.canvas.addEventListener("pointerup", () => {
    state.dragging = false;
  });
  ui.canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const d = Math.sign(ev.deltaY);
    state.scale = Math.max(0.55, Math.min(1.6, state.scale * (d > 0 ? 0.92 : 1.08)));
    drawGraph();
  }, { passive: false });

  window.addEventListener("resize", resizeCanvas);

  setN(Number(ui.n.value));
  setStatus("Ready.");
  requestAnimationFrame(tick);
})();

