(() => {
  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  /** @type {HTMLInputElement} */
  const nInput = $("#n");
  const nVal = $("#nVal");
  const pRow = $("#pRow");
  const matrix = $("#matrix");
  /** @type {HTMLCanvasElement} */
  const viz = /** @type {HTMLCanvasElement} */ ($("#viz"));
  const sentencesEl = $("#sentences");

  const clearRBtn = $("#clearR");
  const randRBtn = $("#randR");
  const clearPBtn = $("#clearP");
  const randPBtn = $("#randP");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function randBit(p = 0.5) {
    return Math.random() < p;
  }

  function makeMatrix(n, fill = false) {
    const m = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      row.fill(fill);
      m[i] = row;
    }
    return m;
  }

  const state = {
    n: 5,
    P: new Array(5).fill(false),
    R: makeMatrix(5, false),
  };

  function resizeState(newN) {
    const oldN = state.n;
    const oldP = state.P;
    const oldR = state.R;

    state.n = newN;
    state.P = new Array(newN).fill(false);
    state.R = makeMatrix(newN, false);

    const k = Math.min(oldN, newN);
    for (let i = 0; i < k; i++) state.P[i] = oldP[i];
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) state.R[i][j] = oldR[i][j];
    }
  }

  function all(n, pred) {
    for (let i = 0; i < n; i++) if (!pred(i)) return { ok: false, witness: i };
    return { ok: true, witness: null };
  }

  function all2(n, pred) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) if (!pred(i, j)) return { ok: false, w: [i, j] };
    }
    return { ok: true, w: null };
  }

  function all3(n, pred) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < n; k++) if (!pred(i, j, k)) return { ok: false, w: [i, j, k] };
      }
    }
    return { ok: true, w: null };
  }

  function exists(n, pred) {
    for (let i = 0; i < n; i++) if (pred(i)) return { ok: true, witness: i };
    return { ok: false, witness: null };
  }

  function exists2(n, pred) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) if (pred(i, j)) return { ok: true, w: [i, j] };
    }
    return { ok: false, w: null };
  }

  function sentenceChecks() {
    const n = state.n;
    const P = state.P;
    const R = state.R;

    /** @type {Array<{id:string,name:string,formula:string,run:()=>{ok:boolean,witnessText:string}}>} */
    const checks = [
      {
        id: "refl",
        name: "Reflexive",
        formula: "∀x R(x, x)",
        run: () => {
          const res = all(n, (x) => R[x][x]);
          return res.ok
            ? { ok: true, witnessText: "" }
            : { ok: false, witnessText: `Counterexample: x=${res.witness}, but R(x, x) is false.` };
        },
      },
      {
        id: "symm",
        name: "Symmetric",
        formula: "∀x∀y (R(x, y) → R(y, x))",
        run: () => {
          const res = all2(n, (x, y) => !R[x][y] || R[y][x]);
          return res.ok
            ? { ok: true, witnessText: "" }
            : {
                ok: false,
                witnessText: `Counterexample: x=${res.w[0]}, y=${res.w[1]}, R(x, y) is true but R(y, x) is false.`,
              };
        },
      },
      {
        id: "antisymm",
        name: "Antisymmetric",
        formula: "∀x∀y ((R(x, y) ∧ R(y, x)) → x=y)",
        run: () => {
          const res = all2(n, (x, y) => x === y || !(R[x][y] && R[y][x]));
          return res.ok
            ? { ok: true, witnessText: "" }
            : {
                ok: false,
                witnessText: `Counterexample: x=${res.w[0]}, y=${res.w[1]}, both directions hold but x≠y.`,
              };
        },
      },
      {
        id: "trans",
        name: "Transitive",
        formula: "∀x∀y∀z ((R(x, y) ∧ R(y, z)) → R(x, z))",
        run: () => {
          const res = all3(n, (x, y, z) => !(R[x][y] && R[y][z]) || R[x][z]);
          return res.ok
            ? { ok: true, witnessText: "" }
            : {
                ok: false,
                witnessText: `Counterexample: x=${res.w[0]}, y=${res.w[1]}, z=${res.w[2]}, R(x, y) and R(y, z) but not R(x, z).`,
              };
        },
      },
      {
        id: "total",
        name: "Total",
        formula: "∀x∀y (x=y ∨ R(x, y) ∨ R(y, x))",
        run: () => {
          const res = all2(n, (x, y) => x === y || R[x][y] || R[y][x]);
          return res.ok
            ? { ok: true, witnessText: "" }
            : {
                ok: false,
                witnessText: `Counterexample: x=${res.w[0]}, y=${res.w[1]}, neither direction holds.`,
              };
        },
      },
      {
        id: "serial",
        name: "Serial",
        formula: "∀x ∃y R(x, y)",
        run: () => {
          for (let x = 0; x < n; x++) {
            const ex = exists(n, (y) => R[x][y]);
            if (!ex.ok) return { ok: false, witnessText: `Counterexample: x=${x}, no y satisfies R(x, y).` };
          }
          return { ok: true, witnessText: "" };
        },
      },
      {
        id: "hub",
        name: "Hub",
        formula: "∃x ∀y R(x, y)",
        run: () => {
          for (let x = 0; x < n; x++) {
            const a = all(n, (y) => R[x][y]);
            if (a.ok) return { ok: true, witnessText: `Witness: x=${x} points to every y.` };
          }
          return { ok: false, witnessText: "No witness x points to every y." };
        },
      },
      {
        id: "pchain",
        name: "P has a successor in P",
        formula: "∀x (P(x) → ∃y (R(x, y) ∧ P(y)))",
        run: () => {
          for (let x = 0; x < n; x++) {
            if (!P[x]) continue;
            const ex = exists(n, (y) => R[x][y] && P[y]);
            if (!ex.ok) {
              return {
                ok: false,
                witnessText: `Counterexample: x=${x} is in P, but no y is both in P and related by R(x, y).`,
              };
            }
          }
          return { ok: true, witnessText: "" };
        },
      },
      {
        id: "twoP",
        name: "At least two P",
        formula: "∃x∃y (P(x) ∧ P(y) ∧ x≠y)",
        run: () => {
          const res = exists2(n, (x, y) => x !== y && P[x] && P[y]);
          return res.ok
            ? { ok: true, witnessText: `Witness: x=${res.w[0]}, y=${res.w[1]}.` }
            : { ok: false, witnessText: "Not enough P elements." };
        },
      },
    ];

    return checks;
  }

  function renderUniverse() {
    nVal.textContent = `n=${state.n}`;

    pRow.innerHTML = "";
    for (let i = 0; i < state.n; i++) {
      const pill = document.createElement("button");
      pill.className = "pill mono";
      pill.type = "button";
      pill.setAttribute("aria-pressed", state.P[i] ? "true" : "false");
      pill.dataset.on = state.P[i] ? "1" : "0";
      pill.innerHTML = `<span class="dot" aria-hidden="true"></span><span>P(${i})</span>`;
      pill.addEventListener("click", () => {
        state.P[i] = !state.P[i];
        renderAll();
      });
      pRow.appendChild(pill);
    }
  }

  function renderMatrix() {
    const n = state.n;
    matrix.style.gridTemplateColumns = `34px repeat(${n}, 34px)`;
    matrix.innerHTML = "";

    const corner = document.createElement("div");
    corner.className = "headerCell mono";
    corner.textContent = "";
    matrix.appendChild(corner);

    for (let j = 0; j < n; j++) {
      const h = document.createElement("div");
      h.className = "headerCell mono";
      h.textContent = String(j);
      matrix.appendChild(h);
    }

    for (let i = 0; i < n; i++) {
      const r = document.createElement("div");
      r.className = "headerCell mono";
      r.textContent = String(i);
      matrix.appendChild(r);

      for (let j = 0; j < n; j++) {
        const b = document.createElement("button");
        b.className = "cell mono";
        b.type = "button";
        b.dataset.on = state.R[i][j] ? "1" : "0";
        b.setAttribute("aria-label", `Toggle R(${i}, ${j})`);
        b.textContent = state.R[i][j] ? "1" : "0";
        b.addEventListener("click", () => {
          state.R[i][j] = !state.R[i][j];
          renderAll();
        });
        matrix.appendChild(b);
      }
    }
  }

  function renderSentences() {
    const checks = sentenceChecks();
    sentencesEl.innerHTML = "";

    for (const c of checks) {
      const res = c.run();
      const card = document.createElement("div");
      card.className = "card";

      const top = document.createElement("div");
      top.className = "cardTop";

      const name = document.createElement("div");
      name.className = "name";
      name.textContent = c.name;

      const badge = document.createElement("div");
      badge.className = `badge mono ${res.ok ? "ok" : "no"}`;
      badge.textContent = res.ok ? "true" : "false";

      top.appendChild(name);
      top.appendChild(badge);

      const formula = document.createElement("div");
      formula.className = "formula mono";
      formula.textContent = c.formula;

      const witness = document.createElement("div");
      witness.className = "witness";
      witness.textContent = res.witnessText;

      card.appendChild(top);
      card.appendChild(formula);
      if (res.witnessText) card.appendChild(witness);

      sentencesEl.appendChild(card);
    }
  }

  function resizeCanvasToDisplaySize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = viz.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (viz.width !== w || viz.height !== h) {
      viz.width = w;
      viz.height = h;
      return true;
    }
    return false;
  }

  function drawArrow(ctx, x1, y1, x2, y2, head = 7) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const hx = x2 - ux * head;
    const hy = y2 - uy * head;
    const lx = hx + -uy * (head * 0.55);
    const ly = hy + ux * (head * 0.55);
    const rx = hx - -uy * (head * 0.55);
    const ry = hy - ux * (head * 0.55);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(lx, ly);
    ctx.lineTo(rx, ry);
    ctx.closePath();
    ctx.fill();
  }

  function renderViz() {
    resizeCanvasToDisplaySize();
    const ctx = viz.getContext("2d", { alpha: false });
    const w = viz.width;
    const h = viz.height;

    ctx.fillStyle = "#070910";
    ctx.fillRect(0, 0, w, h);

    const n = state.n;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.min(w, h) * 0.33;
    const pts = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI * 0.5;
      pts[i] = { x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad };
    }

    ctx.lineWidth = Math.max(1, Math.floor(Math.min(w, h) / 340));
    ctx.fillStyle = "rgba(210, 170, 255, 0.50)";
    ctx.strokeStyle = "rgba(210, 170, 255, 0.30)";

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.R[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const pad = 16 + Math.min(10, rad * 0.06);
        const x1 = a.x + (dx / d) * pad;
        const y1 = a.y + (dy / d) * pad;
        const x2 = b.x - (dx / d) * pad;
        const y2 = b.y - (dy / d) * pad;
        drawArrow(ctx, x1, y1, x2, y2, 7);
      }
    }

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const on = state.P[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = on ? "rgba(160, 220, 255, 0.90)" : "rgba(248, 250, 255, 0.22)";
      ctx.fill();
      ctx.strokeStyle = on ? "rgba(160, 220, 255, 0.65)" : "rgba(248, 250, 255, 0.20)";
      ctx.stroke();

      ctx.fillStyle = on ? "#071018" : "#0a0c14";
      ctx.font = `${Math.max(11, Math.floor(Math.min(w, h) / 34))}px ui-monospace, Menlo, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5);
    }
  }

  function renderAll() {
    renderUniverse();
    renderMatrix();
    renderViz();
    renderSentences();
  }

  nInput.addEventListener("input", () => {
    const v = clamp(parseInt(nInput.value, 10), 1, 8);
    resizeState(v);
    renderAll();
  });

  clearRBtn.addEventListener("click", () => {
    state.R = makeMatrix(state.n, false);
    renderAll();
  });
  randRBtn.addEventListener("click", () => {
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) state.R[i][j] = randBit(0.28);
    }
    renderAll();
  });
  clearPBtn.addEventListener("click", () => {
    state.P.fill(false);
    renderAll();
  });
  randPBtn.addEventListener("click", () => {
    for (let i = 0; i < state.n; i++) state.P[i] = randBit(0.35);
    renderAll();
  });

  window.addEventListener("resize", () => renderViz(), { passive: true });

  renderAll();
})();

