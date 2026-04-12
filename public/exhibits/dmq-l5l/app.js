(() => {
  "use strict";

  const LS_KEY = "dmq-l5l:tiny-structure-lab:v1";

  /** @typedef {{ n: number, rel: boolean[][] }} State */

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element #${id}`);
    return el;
  };

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  const makeRel = (n, fill = false) =>
    Array.from({ length: n }, () => Array.from({ length: n }, () => fill));

  const cloneRel = (rel) => rel.map((row) => row.slice());

  const makeDefault = () => {
    const n = 7;
    const rel = makeRel(n, false);
    for (let i = 0; i < n; i++) rel[i][i] = true;
    for (let i = 0; i < n - 1; i++) rel[i][i + 1] = true;
    return { n, rel };
  };

  const tryLoad = () => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.n !== "number" || !Array.isArray(parsed.rel)) return null;
      const n = clamp(Math.floor(parsed.n), 2, 12);
      const rel = makeRel(n, false);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          rel[i][j] = !!(parsed.rel?.[i]?.[j]);
        }
      }
      return { n, rel };
    } catch {
      return null;
    }
  };

  const saveState = (state) => {
    localStorage.setItem(LS_KEY, JSON.stringify({ n: state.n, rel: state.rel }));
  };

  const resizeState = (state, n2) => {
    const n = clamp(Math.floor(n2), 2, 12);
    const rel2 = makeRel(n, false);
    const m = Math.min(state.n, n);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) rel2[i][j] = !!state.rel[i][j];
    return { n, rel: rel2 };
  };

  const randomize = (state, p) => {
    const rel = makeRel(state.n, false);
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        rel[i][j] = Math.random() < p;
      }
    }
    return { ...state, rel };
  };

  const makeReflexive = (state) => {
    const rel = cloneRel(state.rel);
    for (let i = 0; i < state.n; i++) rel[i][i] = true;
    return { ...state, rel };
  };

  const symmetrize = (state) => {
    const rel = cloneRel(state.rel);
    for (let i = 0; i < state.n; i++) {
      for (let j = i + 1; j < state.n; j++) {
        const v = rel[i][j] || rel[j][i];
        rel[i][j] = v;
        rel[j][i] = v;
      }
    }
    return { ...state, rel };
  };

  const transitiveClosure = (state) => {
    const n = state.n;
    const rel = cloneRel(state.rel);
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        if (!rel[i][k]) continue;
        for (let j = 0; j < n; j++) {
          if (rel[k][j]) rel[i][j] = true;
        }
      }
    }
    return { ...state, rel };
  };

  const equivalenceClosure = (state) => {
    let s = makeReflexive(state);
    s = symmetrize(s);
    s = transitiveClosure(s);
    return s;
  };

  const encodePair = (i, j) => `(${i + 1}, ${j + 1})`;
  const encodeTriple = (i, j, k) => `(${i + 1}, ${j + 1}, ${k + 1})`;

  const rules = [
    {
      key: "reflexive",
      name: "Reflexive",
      check: (state) => {
        for (let i = 0; i < state.n; i++) if (!state.rel[i][i]) return { ok: false, witness: encodePair(i, i) };
        return { ok: true };
      },
      explain: (w) => `Missing diagonal edge at ${w}.`,
    },
    {
      key: "irreflexive",
      name: "Irreflexive",
      check: (state) => {
        for (let i = 0; i < state.n; i++) if (state.rel[i][i]) return { ok: false, witness: encodePair(i, i) };
        return { ok: true };
      },
      explain: (w) => `Found a diagonal edge at ${w}.`,
    },
    {
      key: "symmetric",
      name: "Symmetric",
      check: (state) => {
        for (let i = 0; i < state.n; i++) {
          for (let j = 0; j < state.n; j++) {
            if (state.rel[i][j] !== state.rel[j][i]) return { ok: false, witness: `${encodePair(i, j)} vs ${encodePair(j, i)}` };
          }
        }
        return { ok: true };
      },
      explain: (w) => `Mismatch between ${w}.`,
    },
    {
      key: "antisymmetric",
      name: "Antisymmetric",
      check: (state) => {
        for (let i = 0; i < state.n; i++) {
          for (let j = i + 1; j < state.n; j++) {
            if (state.rel[i][j] && state.rel[j][i]) return { ok: false, witness: `${encodePair(i, j)} and ${encodePair(j, i)}` };
          }
        }
        return { ok: true };
      },
      explain: (w) => `Two-way edge found: ${w}.`,
    },
    {
      key: "transitive",
      name: "Transitive",
      check: (state) => {
        const n = state.n;
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            if (!state.rel[i][j]) continue;
            for (let k = 0; k < n; k++) {
              if (state.rel[j][k] && !state.rel[i][k]) return { ok: false, witness: encodeTriple(i, j, k) };
            }
          }
        }
        return { ok: true };
      },
      explain: (w) => `Have edges for the first two steps, but not the third. Witness ${w}.`,
    },
    {
      key: "total",
      name: "Total (tournament style)",
      check: (state) => {
        for (let i = 0; i < state.n; i++) {
          for (let j = i + 1; j < state.n; j++) {
            if (!state.rel[i][j] && !state.rel[j][i]) return { ok: false, witness: `${i + 1} and ${j + 1}` };
          }
        }
        return { ok: true };
      },
      explain: (w) => `No edge in either direction between ${w}.`,
    },
    {
      key: "equivalence",
      name: "Equivalence",
      check: (state) => {
        const r = rulesByKey;
        const a = r.reflexive.check(state);
        if (!a.ok) return { ok: false, witness: `Not reflexive. ${r.reflexive.explain(a.witness)}` };
        const b = r.symmetric.check(state);
        if (!b.ok) return { ok: false, witness: `Not symmetric. ${r.symmetric.explain(b.witness)}` };
        const c = r.transitive.check(state);
        if (!c.ok) return { ok: false, witness: `Not transitive. ${r.transitive.explain(c.witness)}` };
        return { ok: true };
      },
      explain: (w) => w,
    },
    {
      key: "partialOrder",
      name: "Partial order",
      check: (state) => {
        const r = rulesByKey;
        const a = r.reflexive.check(state);
        if (!a.ok) return { ok: false, witness: `Not reflexive. ${r.reflexive.explain(a.witness)}` };
        const b = r.antisymmetric.check(state);
        if (!b.ok) return { ok: false, witness: `Not antisymmetric. ${r.antisymmetric.explain(b.witness)}` };
        const c = r.transitive.check(state);
        if (!c.ok) return { ok: false, witness: `Not transitive. ${r.transitive.explain(c.witness)}` };
        return { ok: true };
      },
      explain: (w) => w,
    },
  ];

  const rulesByKey = Object.fromEntries(rules.map((r) => [r.key, r]));

  const checksEl = $("checks");
  const ceEl = $("counterexample");
  const matrixEl = $("matrix");
  const canvas = $("graph");
  const ctx = canvas.getContext("2d");
  const statusEl = $("status");

  const sizeRange = $("size");
  const sizeValue = $("sizeValue");
  const btnRandom = $("btnRandom");
  const btnClear = $("btnClear");
  const btnSave = $("btnSave");
  const btnLoad = $("btnLoad");
  const btnNew = $("btnNew");
  const btnSparse = $("btnSparse");
  const btnDense = $("btnDense");
  const btnMakeReflexive = $("btnMakeReflexive");
  const btnSymmetrize = $("btnSymmetrize");
  const btnTransitiveClosure = $("btnTransitiveClosure");
  const btnEquivClosure = $("btnEquivClosure");
  const toggleArrows = $("toggleArrows");
  const toggleLabels = $("toggleLabels");
  const toggleHeat = $("toggleHeat");

  let state = tryLoad() ?? makeDefault();
  let dragMode = null; // "on" | "off" | null

  const ensureCanvasSize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w, h, dpr };
  };

  const drawGraph = () => {
    if (!ctx) return;
    const { w, h } = ensureCanvasSize();

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(11,16,32,.35)";
    ctx.fillRect(0, 0, w, h);

    const n = state.n;
    const pad = Math.max(18, Math.floor(Math.min(w, h) * 0.08));
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(10, Math.min(w, h) * 0.36);

    /** @type {{x:number,y:number}[]} */
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }

    const arrow = !!toggleArrows.checked;
    const labels = !!toggleLabels.checked;

    const drawArrowHead = (x1, y1, x2, y2, size) => {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const s = size;
      const a1 = ang + Math.PI * 0.82;
      const a2 = ang - Math.PI * 0.82;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 + Math.cos(a1) * s, y2 + Math.sin(a1) * s);
      ctx.lineTo(x2 + Math.cos(a2) * s, y2 + Math.sin(a2) * s);
      ctx.closePath();
      ctx.fill();
    };

    // edges
    ctx.lineWidth = Math.max(1.2, Math.min(w, h) * 0.004);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.rel[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        const nodeR = Math.max(12, Math.min(w, h) * 0.032);
        const startX = a.x + ux * nodeR * 0.8;
        const startY = a.y + uy * nodeR * 0.8;
        const endX = b.x - ux * nodeR * 0.95;
        const endY = b.y - uy * nodeR * 0.95;

        const diag = i === j;
        ctx.strokeStyle = diag ? "rgba(47,230,196,.65)" : "rgba(124,92,255,.45)";
        ctx.fillStyle = diag ? "rgba(47,230,196,.65)" : "rgba(124,92,255,.55)";

        if (diag) {
          // self-loop
          const loopR = nodeR * 0.9;
          ctx.beginPath();
          ctx.arc(a.x + loopR * 0.35, a.y - loopR * 0.9, loopR, 0.2, Math.PI * 1.65);
          ctx.stroke();
          if (arrow) drawArrowHead(a.x + loopR * 0.8, a.y - loopR * 1.55, a.x + loopR * 0.5, a.y - loopR * 1.35, nodeR * 0.28);
          continue;
        }

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        if (arrow) drawArrowHead(startX, startY, endX, endY, Math.max(6, nodeR * 0.26));
      }
    }

    // nodes
    const nodeR = Math.max(12, Math.min(w, h) * 0.032);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(234,240,255,.90)";
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, nodeR * 0.11);
      ctx.strokeStyle = "rgba(15,24,49,.85)";
      ctx.stroke();

      if (labels) {
        ctx.fillStyle = "rgba(11,16,32,.92)";
        ctx.font = `${Math.max(11, Math.floor(nodeR * 0.85))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), p.x, p.y + 0.5);
      }
    }

    // border
    ctx.strokeStyle = "rgba(255,255,255,.08)";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad * 0.18, pad * 0.18, w - pad * 0.36, h - pad * 0.36);
  };

  const renderChecks = () => {
    checksEl.innerHTML = "";
    let firstFail = null;

    for (const r of rules) {
      const res = r.check(state);
      const row = document.createElement("div");
      row.className = "check";

      const left = document.createElement("div");
      left.className = "name";
      left.textContent = r.name;

      const pill = document.createElement("div");
      pill.className = `pill ${res.ok ? "ok" : "bad"}`;
      pill.textContent = res.ok ? "OK" : "No";

      row.appendChild(left);
      row.appendChild(pill);
      checksEl.appendChild(row);

      if (!res.ok && !firstFail) firstFail = { rule: r, witness: res.witness };
    }

    if (firstFail) {
      ceEl.textContent = `${firstFail.rule.name} fails. ${firstFail.rule.explain(firstFail.witness)}`;
    } else {
      ceEl.textContent = "All listed rules pass for this relation.";
    }
  };

  const renderStatus = () => {
    let edges = 0;
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) if (state.rel[i][j]) edges++;
    statusEl.textContent = `n=${state.n}  |  edges=${edges}  |  stored=${localStorage.getItem(LS_KEY) ? "yes" : "no"}`;
  };

  const renderMatrix = () => {
    const n = state.n;
    const heat = !!toggleHeat.checked;

    matrixEl.style.gridTemplateColumns = `repeat(${n + 1}, 34px)`;
    matrixEl.innerHTML = "";

    const corner = document.createElement("div");
    corner.className = "axis corner";
    corner.textContent = "R";
    matrixEl.appendChild(corner);

    for (let j = 0; j < n; j++) {
      const top = document.createElement("div");
      top.className = "axis";
      top.textContent = String(j + 1);
      matrixEl.appendChild(top);
    }

    for (let i = 0; i < n; i++) {
      const left = document.createElement("div");
      left.className = "axis";
      left.textContent = String(i + 1);
      matrixEl.appendChild(left);

      for (let j = 0; j < n; j++) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cell";
        if (state.rel[i][j]) cell.classList.add("on");
        if (heat && i === j) cell.classList.add("diag");
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("aria-label", `R(${i + 1},${j + 1})`);
        cell.dataset.i = String(i);
        cell.dataset.j = String(j);
        cell.textContent = state.rel[i][j] ? "1" : "0";
        matrixEl.appendChild(cell);
      }
    }
  };

  const updateAll = () => {
    sizeRange.value = String(state.n);
    sizeValue.textContent = String(state.n);
    renderMatrix();
    renderChecks();
    drawGraph();
    renderStatus();
  };

  const setCell = (i, j, v) => {
    state.rel[i][j] = !!v;
  };

  const toggleCell = (i, j) => {
    setCell(i, j, !state.rel[i][j]);
  };

  const applyPaint = (target, mode) => {
    if (!(target instanceof HTMLElement)) return;
    if (!target.classList.contains("cell")) return;
    const i = Number(target.dataset.i);
    const j = Number(target.dataset.j);
    if (!Number.isFinite(i) || !Number.isFinite(j)) return;
    setCell(i, j, mode === "on");
  };

  matrixEl.addEventListener("pointerdown", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement) || !t.classList.contains("cell")) return;
    e.preventDefault();
    matrixEl.setPointerCapture(e.pointerId);

    const forceOff = e.altKey;
    const mode = forceOff ? "off" : (state.rel[Number(t.dataset.i)][Number(t.dataset.j)] ? "off" : "on");
    dragMode = mode;
    applyPaint(t, dragMode);
    updateAll();
  });

  matrixEl.addEventListener("pointermove", (e) => {
    if (!dragMode) return;
    const t = document.elementFromPoint(e.clientX, e.clientY);
    applyPaint(t, dragMode);
    renderMatrix();
    renderChecks();
    drawGraph();
    renderStatus();
  });

  const endDrag = () => {
    dragMode = null;
  };
  matrixEl.addEventListener("pointerup", endDrag);
  matrixEl.addEventListener("pointercancel", endDrag);
  matrixEl.addEventListener("lostpointercapture", endDrag);

  matrixEl.addEventListener("click", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement) || !t.classList.contains("cell")) return;
    if (dragMode) return;
    const i = Number(t.dataset.i);
    const j = Number(t.dataset.j);
    if (!Number.isFinite(i) || !Number.isFinite(j)) return;
    toggleCell(i, j);
    updateAll();
  });

  sizeRange.addEventListener("input", () => {
    const n2 = Number(sizeRange.value);
    state = resizeState(state, n2);
    updateAll();
  });

  btnRandom.addEventListener("click", () => {
    state = randomize(state, 0.28);
    updateAll();
  });
  btnSparse.addEventListener("click", () => {
    state = randomize(state, 0.15);
    updateAll();
  });
  btnDense.addEventListener("click", () => {
    state = randomize(state, 0.55);
    updateAll();
  });
  btnClear.addEventListener("click", () => {
    state = { ...state, rel: makeRel(state.n, false) };
    updateAll();
  });
  btnSave.addEventListener("click", () => {
    saveState(state);
    renderStatus();
  });
  btnLoad.addEventListener("click", () => {
    const loaded = tryLoad();
    if (loaded) state = loaded;
    updateAll();
  });
  btnNew.addEventListener("click", () => {
    state = makeDefault();
    updateAll();
  });

  btnMakeReflexive.addEventListener("click", () => {
    state = makeReflexive(state);
    updateAll();
  });
  btnSymmetrize.addEventListener("click", () => {
    state = symmetrize(state);
    updateAll();
  });
  btnTransitiveClosure.addEventListener("click", () => {
    state = transitiveClosure(state);
    updateAll();
  });
  btnEquivClosure.addEventListener("click", () => {
    state = equivalenceClosure(state);
    updateAll();
  });

  toggleArrows.addEventListener("change", drawGraph);
  toggleLabels.addEventListener("change", drawGraph);
  toggleHeat.addEventListener("change", () => {
    renderMatrix();
  });

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      drawGraph();
    });
    ro.observe(canvas);
  } else {
    window.addEventListener("resize", () => drawGraph(), { passive: true });
  }

  updateAll();
})();

