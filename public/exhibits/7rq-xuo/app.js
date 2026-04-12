(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const els = {
    size: $("#size"),
    sizeOut: $("#sizeOut"),
    density: $("#density"),
    densityOut: $("#densityOut"),
    randomBtn: $("#randomBtn"),
    clearBtn: $("#clearBtn"),
    invertBtn: $("#invertBtn"),
    equivBtn: $("#equivBtn"),
    posetBtn: $("#posetBtn"),
    copyBtn: $("#copyBtn"),
    matrix: $("#matrix"),
    props: $("#props"),
    notes: $("#notes"),
    hasse: $("#hasse"),
  };

  const state = {
    n: 5,
    p: 0.25,
    R: [],
    focus: { i: 0, j: 0 },
  };

  function clampInt(x, lo, hi) {
    const v = Number.parseInt(String(x), 10);
    if (!Number.isFinite(v)) return lo;
    return Math.min(hi, Math.max(lo, v));
  }

  function label(i) {
    return `a${i}`;
  }

  function makeMatrix(n, fill = false) {
    return Array.from({ length: n }, () => Array.from({ length: n }, () => !!fill));
  }

  function resize(n) {
    state.n = n;
    state.R = makeMatrix(n, false);
    state.focus = { i: 0, j: 0 };
    renderAll();
  }

  function setEdge(i, j, v) {
    state.R[i][j] = !!v;
  }

  function toggleEdge(i, j) {
    state.R[i][j] = !state.R[i][j];
  }

  function randomize() {
    const n = state.n;
    const R = makeMatrix(n, false);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        R[i][j] = Math.random() < state.p;
      }
    }
    state.R = R;
    renderAll();
  }

  function clearAll() {
    state.R = makeMatrix(state.n, false);
    renderAll();
  }

  function invertAll() {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        state.R[i][j] = !state.R[i][j];
      }
    }
    renderAll();
  }

  function makeEquivalence() {
    const n = state.n;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x) => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    const unite = (a, b) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };

    const joins = Math.max(0, Math.round((n * (n - 1)) / 4));
    for (let t = 0; t < joins; t++) {
      unite(Math.floor(Math.random() * n), Math.floor(Math.random() * n));
    }

    const R = makeMatrix(n, false);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        R[i][j] = find(i) === find(j);
      }
    }
    state.R = R;
    renderAll();
  }

  function makePartialOrder() {
    const n = state.n;
    const perm = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
    const pos = Array.from({ length: n }, () => 0);
    for (let k = 0; k < n; k++) pos[perm[k]] = k;

    const R = makeMatrix(n, false);
    for (let i = 0; i < n; i++) R[i][i] = true;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (pos[i] < pos[j] && Math.random() < state.p) R[i][j] = true;
      }
    }

    // Transitive closure (Floyd-Warshall).
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        if (!R[i][k]) continue;
        for (let j = 0; j < n; j++) {
          if (R[k][j]) R[i][j] = true;
        }
      }
    }
    state.R = R;
    renderAll();
  }

  function renderMatrix() {
    const n = state.n;
    const table = document.createElement("table");
    table.className = "grid";

    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "corner";
    corner.textContent = "R";
    hr.appendChild(corner);
    for (let j = 0; j < n; j++) {
      const th = document.createElement("th");
      th.textContent = label(j);
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (let i = 0; i < n; i++) {
      const tr = document.createElement("tr");
      const rh = document.createElement("th");
      rh.textContent = label(i);
      tr.appendChild(rh);

      for (let j = 0; j < n; j++) {
        const td = document.createElement("td");
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cell" + (state.R[i][j] ? " on" : "") + (i === j ? " diag" : "");
        cell.setAttribute("role", "gridcell");
        cell.setAttribute("aria-label", `${label(i)} R ${label(j)}`);
        cell.dataset.i = String(i);
        cell.dataset.j = String(j);
        cell.tabIndex = i === state.focus.i && j === state.focus.j ? 0 : -1;
        cell.textContent = state.R[i][j] ? "1" : "0";

        cell.addEventListener("click", () => {
          toggleEdge(i, j);
          state.focus = { i, j };
          renderAll();
        });

        cell.addEventListener("keydown", (e) => {
          const key = e.key;
          if (key === " " || key === "Enter") {
            e.preventDefault();
            toggleEdge(i, j);
            state.focus = { i, j };
            renderAll();
            return;
          }

          const move = (di, dj) => {
            e.preventDefault();
            state.focus = {
              i: (i + di + n) % n,
              j: (j + dj + n) % n,
            };
            renderAll();
            requestAnimationFrame(() => {
              const next = els.matrix.querySelector(
                `.cell[data-i="${state.focus.i}"][data-j="${state.focus.j}"]`
              );
              if (next) next.focus();
            });
          };

          if (key === "ArrowUp") return move(-1, 0);
          if (key === "ArrowDown") return move(1, 0);
          if (key === "ArrowLeft") return move(0, -1);
          if (key === "ArrowRight") return move(0, 1);
        });

        td.appendChild(cell);
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    els.matrix.innerHTML = "";
    els.matrix.appendChild(table);
  }

  function firstCounterexampleReflexive(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) if (!R[i][i]) return { i };
    return null;
  }

  function firstCounterexampleIrreflexive(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) if (R[i][i]) return { i };
    return null;
  }

  function firstCounterexampleSymmetric(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (R[i][j] && !R[j][i]) return { i, j };
      }
    }
    return null;
  }

  function firstCounterexampleAntisymmetric(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (R[i][j] && R[j][i]) return { i, j };
      }
    }
    return null;
  }

  function firstCounterexampleTransitive(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[i][j]) continue;
        for (let k = 0; k < n; k++) {
          if (R[j][k] && !R[i][k]) return { i, j, k };
        }
      }
    }
    return null;
  }

  function firstCounterexampleTotal(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!R[i][j] && !R[j][i]) return { i, j };
      }
    }
    return null;
  }

  function firstCounterexampleSerial(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) {
      let ok = false;
      for (let j = 0; j < n; j++) if (R[i][j]) { ok = true; break; }
      if (!ok) return { i };
    }
    return null;
  }

  function firstCounterexampleFunctional(R) {
    const n = R.length;
    for (let i = 0; i < n; i++) {
      let first = -1;
      for (let j = 0; j < n; j++) {
        if (!R[i][j]) continue;
        if (first === -1) first = j;
        else return { i, j1: first, j2: j };
      }
    }
    return null;
  }

  function classesIfEquivalence(R) {
    const n = R.length;
    const seen = Array.from({ length: n }, () => false);
    const classes = [];
    for (let i = 0; i < n; i++) {
      if (seen[i]) continue;
      const cls = [];
      for (let j = 0; j < n; j++) {
        if (R[i][j]) {
          cls.push(j);
        }
      }
      for (const x of cls) seen[x] = true;
      classes.push(cls.sort((a, b) => a - b));
    }
    classes.sort((a, b) => a[0] - b[0]);
    return classes;
  }

  function strictEdges(R) {
    const n = R.length;
    const E = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (R[i][j]) E.push([i, j]);
      }
    }
    return E;
  }

  function coverEdgesForPoset(R) {
    const n = R.length;
    const covers = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (!R[i][j]) continue;
        let covered = true;
        for (let k = 0; k < n; k++) {
          if (k === i || k === j) continue;
          if (R[i][k] && R[k][j]) { covered = false; break; }
        }
        if (covered) covers.push([i, j]);
      }
    }
    return covers;
  }

  function renderHasse(R, isPoset) {
    const svg = els.hasse;
    svg.innerHTML = "";

    if (!isPoset) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("fill", "rgba(255,255,255,.65)");
      g.setAttribute("font-family", "ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial");
      g.setAttribute("font-size", "16");
      const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
      t.setAttribute("x", "24");
      t.setAttribute("y", "44");
      t.textContent = "Make it a partial order to see a Hasse diagram.";
      g.appendChild(t);
      svg.appendChild(g);
      return;
    }

    const n = R.length;
    const strict = makeMatrix(n, false);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j && R[i][j]) strict[i][j] = true;
      }
    }

    const covers = coverEdgesForPoset(strict);
    const inc = Array.from({ length: n }, () => []);
    const out = Array.from({ length: n }, () => []);
    const indeg = Array.from({ length: n }, () => 0);
    for (const [a, b] of covers) {
      out[a].push(b);
      inc[b].push(a);
      indeg[b]++;
    }

    // Kahn with level = longest parent path.
    const q = [];
    const level = Array.from({ length: n }, () => 0);
    for (let i = 0; i < n; i++) if (indeg[i] === 0) q.push(i);
    while (q.length) {
      const x = q.shift();
      for (const y of out[x]) {
        level[y] = Math.max(level[y], level[x] + 1);
        indeg[y]--;
        if (indeg[y] === 0) q.push(y);
      }
    }

    const maxL = Math.max(0, ...level);
    const buckets = Array.from({ length: maxL + 1 }, () => []);
    for (let i = 0; i < n; i++) buckets[level[i]].push(i);
    for (const b of buckets) b.sort((a, b2) => a - b2);

    const W = 800;
    const H = 420;
    const padX = 48;
    const padY = 48;
    const nodeR = 18;
    const xOf = Array.from({ length: n }, () => 0);
    const yOf = Array.from({ length: n }, () => 0);
    const dy = maxL === 0 ? 0 : (H - 2 * padY) / maxL;

    for (let l = 0; l < buckets.length; l++) {
      const b = buckets[l];
      const k = b.length;
      const span = W - 2 * padX;
      for (let idx = 0; idx < k; idx++) {
        const x = k === 1 ? W / 2 : padX + (span * idx) / (k - 1);
        const y = H - padY - dy * l;
        xOf[b[idx]] = x;
        yOf[b[idx]] = y;
      }
    }

    const NS = "http://www.w3.org/2000/svg";
    const defs = document.createElementNS(NS, "defs");
    const grad = document.createElementNS(NS, "linearGradient");
    grad.setAttribute("id", "edgeGlow");
    grad.setAttribute("x1", "0");
    grad.setAttribute("x2", "0");
    grad.setAttribute("y1", "0");
    grad.setAttribute("y2", "1");
    const s1 = document.createElementNS(NS, "stop");
    s1.setAttribute("offset", "0%");
    s1.setAttribute("stop-color", "rgba(141,216,255,.35)");
    const s2 = document.createElementNS(NS, "stop");
    s2.setAttribute("offset", "100%");
    s2.setAttribute("stop-color", "rgba(59,227,122,.25)");
    grad.appendChild(s1);
    grad.appendChild(s2);
    defs.appendChild(grad);
    svg.appendChild(defs);

    const edges = document.createElementNS(NS, "g");
    edges.setAttribute("stroke", "url(#edgeGlow)");
    edges.setAttribute("stroke-width", "2.2");
    edges.setAttribute("stroke-linecap", "round");
    edges.setAttribute("fill", "none");
    edges.setAttribute("opacity", "0.95");

    for (const [a, b] of covers) {
      const x1 = xOf[a], y1 = yOf[a];
      const x2 = xOf[b], y2 = yOf[b];
      const dx2 = x2 - x1;
      const dy2 = y2 - y1;
      const len = Math.max(1e-6, Math.hypot(dx2, dy2));
      const ux = dx2 / len;
      const uy = dy2 / len;
      const sx = x1 + ux * nodeR;
      const sy = y1 + uy * nodeR;
      const ex = x2 - ux * nodeR;
      const ey = y2 - uy * nodeR;
      const p = document.createElementNS(NS, "path");
      const bend = Math.min(28, Math.abs(dx2) * 0.18);
      const c1x = sx;
      const c1y = sy - bend;
      const c2x = ex;
      const c2y = ey + bend;
      p.setAttribute("d", `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`);
      edges.appendChild(p);
    }
    svg.appendChild(edges);

    const nodes = document.createElementNS(NS, "g");
    for (let i = 0; i < n; i++) {
      const g = document.createElementNS(NS, "g");
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", String(xOf[i]));
      c.setAttribute("cy", String(yOf[i]));
      c.setAttribute("r", String(nodeR));
      c.setAttribute("fill", "rgba(0,0,0,.25)");
      c.setAttribute("stroke", "rgba(255,255,255,.28)");
      c.setAttribute("stroke-width", "1.2");
      g.appendChild(c);

      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", String(xOf[i]));
      t.setAttribute("y", String(yOf[i] + 4));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("fill", "rgba(255,255,255,.88)");
      t.setAttribute("font-family", "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace");
      t.setAttribute("font-size", "12");
      t.textContent = label(i);
      g.appendChild(t);

      nodes.appendChild(g);
    }
    svg.appendChild(nodes);
  }

  function renderProps() {
    const R = state.R;

    const ceRefl = firstCounterexampleReflexive(R);
    const ceIrrefl = firstCounterexampleIrreflexive(R);
    const ceSym = firstCounterexampleSymmetric(R);
    const ceAnti = firstCounterexampleAntisymmetric(R);
    const ceTrans = firstCounterexampleTransitive(R);
    const ceTotal = firstCounterexampleTotal(R);
    const ceSerial = firstCounterexampleSerial(R);
    const ceFunc = firstCounterexampleFunctional(R);

    const refl = !ceRefl;
    const irrefl = !ceIrrefl;
    const sym = !ceSym;
    const antisym = !ceAnti;
    const trans = !ceTrans;
    const total = !ceTotal;
    const serial = !ceSerial;
    const functional = !ceFunc;

    const equivalence = refl && sym && trans;
    const preorder = refl && trans;
    const poset = refl && antisym && trans;
    const strictPoset = irrefl && trans;

    const props = [
      {
        key: "Reflexive",
        ok: refl,
        detail: refl ? "All diagonal cells are 1." : `Fails at ${label(ceRefl.i)} R ${label(ceRefl.i)}.`,
      },
      {
        key: "Irreflexive",
        ok: irrefl,
        detail: irrefl ? "All diagonal cells are 0." : `Fails at ${label(ceIrrefl.i)} R ${label(ceIrrefl.i)}.`,
      },
      {
        key: "Symmetric",
        ok: sym,
        detail: sym ? "Every arrow has a reverse arrow." : `Has ${label(ceSym.i)} R ${label(ceSym.j)} but not the reverse.`,
      },
      {
        key: "Antisymmetric",
        ok: antisym,
        detail: antisym ? "No two different points point at each other." : `Both ${label(ceAnti.i)} R ${label(ceAnti.j)} and ${label(ceAnti.j)} R ${label(ceAnti.i)}.`,
      },
      {
        key: "Transitive",
        ok: trans,
        detail: trans ? "Two steps implies one step." : `Has ${label(ceTrans.i)} R ${label(ceTrans.j)} and ${label(ceTrans.j)} R ${label(ceTrans.k)} but not ${label(ceTrans.i)} R ${label(ceTrans.k)}.`,
      },
      {
        key: "Total (connex)",
        ok: total,
        detail: total ? "Every pair is comparable in at least one direction." : `Neither direction holds between ${label(ceTotal.i)} and ${label(ceTotal.j)}.`,
      },
      {
        key: "Serial",
        ok: serial,
        detail: serial ? "Each point has at least one outgoing arrow." : `${label(ceSerial.i)} points to nobody.`,
      },
      {
        key: "Functional",
        ok: functional,
        detail: functional ? "Each point points to at most one point." : `${label(ceFunc.i)} points to both ${label(ceFunc.j1)} and ${label(ceFunc.j2)}.`,
      },
      {
        key: "Equivalence relation",
        ok: equivalence,
        detail: equivalence ? "Reflexive, symmetric, transitive." : "Not all three hold.",
      },
      {
        key: "Partial order",
        ok: poset,
        detail: poset ? "Reflexive, antisymmetric, transitive." : "Not all three hold.",
      },
      {
        key: "Preorder",
        ok: preorder,
        detail: preorder ? "Reflexive, transitive." : "Not both hold.",
      },
      {
        key: "Strict partial order",
        ok: strictPoset,
        detail: strictPoset ? "Irreflexive, transitive." : "Not both hold.",
      },
    ];

    els.props.innerHTML = "";
    for (const p of props) {
      const card = document.createElement("div");
      card.className = "prop";
      const top = document.createElement("div");
      top.className = "propTop";
      const name = document.createElement("div");
      name.className = "propName";
      name.textContent = p.key;
      const pill = document.createElement("div");
      pill.className = "pill " + (p.ok ? "good" : "bad");
      pill.textContent = p.ok ? "YES" : "NO";
      top.appendChild(name);
      top.appendChild(pill);
      const detail = document.createElement("div");
      detail.className = "propDetail";
      detail.textContent = p.detail;
      card.appendChild(top);
      card.appendChild(detail);
      els.props.appendChild(card);
    }

    const lines = [];
    lines.push(`Set size: ${state.n}.`);
    lines.push(`Cells set to 1: ${countOn(R)} of ${state.n * state.n}.`);

    if (equivalence) {
      const cls = classesIfEquivalence(R);
      const parts = cls
        .map((c) => `{ ${c.map((x) => label(x)).join(", ")} }`)
        .join("  ");
      lines.push(`Partition: ${parts}.`);
    } else if (preorder && !poset) {
      lines.push("This is a preorder, so you can quotient by mutual reachability to get a partial order.");
    }

    els.notes.innerHTML = lines.map((s) => `<div>${escapeHtml(s)}</div>`).join("");

    renderHasse(state.R, poset);
  }

  function countOn(R) {
    let c = 0;
    for (const row of R) for (const v of row) if (v) c++;
    return c;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function relationToJson() {
    const n = state.n;
    const pairs = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (state.R[i][j]) pairs.push([i, j]);
      }
    }
    return {
      n,
      labels: Array.from({ length: n }, (_, i) => label(i)),
      pairs,
    };
  }

  async function copyJson() {
    const data = relationToJson();
    const text = JSON.stringify(data, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      els.copyBtn.textContent = "Copied";
      window.setTimeout(() => (els.copyBtn.textContent = "Copy JSON"), 900);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
      els.copyBtn.textContent = "Copied";
      window.setTimeout(() => (els.copyBtn.textContent = "Copy JSON"), 900);
    }
  }

  function renderAll() {
    els.sizeOut.textContent = String(state.n);
    els.densityOut.textContent = `${Math.round(state.p * 100)}%`;
    renderMatrix();
    renderProps();
  }

  function wire() {
    els.size.addEventListener("input", () => {
      const n = clampInt(els.size.value, 1, 9);
      resize(n);
    });

    els.density.addEventListener("input", () => {
      const v = clampInt(els.density.value, 0, 100);
      state.p = v / 100;
      els.densityOut.textContent = `${v}%`;
    });

    els.randomBtn.addEventListener("click", randomize);
    els.clearBtn.addEventListener("click", clearAll);
    els.invertBtn.addEventListener("click", invertAll);
    els.equivBtn.addEventListener("click", makeEquivalence);
    els.posetBtn.addEventListener("click", makePartialOrder);
    els.copyBtn.addEventListener("click", copyJson);
  }

  // Init
  state.R = makeMatrix(state.n, false);
  wire();
  renderAll();
})();
