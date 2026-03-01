(() => {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("canvas"));
  const universe = /** @type {HTMLInputElement} */ (document.getElementById("universe"));
  const universeOut = /** @type {HTMLOutputElement} */ (document.getElementById("universeOut"));
  const btnRandom = /** @type {HTMLButtonElement} */ (document.getElementById("random"));
  const btnClear = /** @type {HTMLButtonElement} */ (document.getElementById("clear"));
  const matrixEl = document.getElementById("matrix");
  const matrixNote = document.getElementById("matrixNote");
  const sentencesEl = document.getElementById("sentences");

  /** @type {number} */
  let n = clampInt(parseInt(universe.value, 10) || 5, 2, 9);

  /** @type {boolean[][]} */
  let R = makeMatrix(n, false);

  /** @type {number | null} */
  let source = null;

  /** @type {{edges: Array<[number, number]>, missingEdges: Array<[number, number]>, nodes: number[]}} */
  let highlight = { edges: [], missingEdges: [], nodes: [] };

  const layout = {
    cx: 0,
    cy: 0,
    rad: 0,
    nodes: /** @type {Array<{x:number,y:number}>} */ ([]),
  };

  function clampInt(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v | 0));
  }

  function makeMatrix(size, fill) {
    return Array.from({ length: size }, () => Array.from({ length: size }, () => fill));
  }

  function labelOf(i) {
    return String.fromCharCode("a".charCodeAt(0) + i);
  }

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width * dpr));
    const h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    computeLayout();
  }

  function computeLayout() {
    const w = canvas.width;
    const h = canvas.height;
    layout.cx = w * 0.5;
    layout.cy = h * 0.5;
    layout.rad = Math.max(60, Math.min(w, h) * 0.33);
    layout.nodes = [];
    for (let i = 0; i < n; i++) {
      const a = (-Math.PI / 2) + (i * (Math.PI * 2)) / n;
      layout.nodes.push({
        x: layout.cx + Math.cos(a) * layout.rad,
        y: layout.cy + Math.sin(a) * layout.rad,
      });
    }
  }

  function hitNode(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / Math.max(1, rect.width);
    const x = (clientX - rect.left) * dpr;
    const y = (clientY - rect.top) * dpr;
    const r = Math.max(18, Math.min(canvas.width, canvas.height) * 0.03);
    for (let i = 0; i < n; i++) {
      const p = layout.nodes[i];
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy <= r * r) return i;
    }
    return null;
  }

  function toggleEdge(i, j) {
    R[i][j] = !R[i][j];
    renderAll();
  }

  function clearAll() {
    R = makeMatrix(n, false);
    source = null;
    highlight = { edges: [], missingEdges: [], nodes: [] };
    renderAll();
  }

  function randomize() {
    const density = 0.28;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        R[i][j] = Math.random() < density;
      }
    }
    source = null;
    highlight = { edges: [], missingEdges: [], nodes: [] };
    renderAll();
  }

  function setUniverse(newN) {
    newN = clampInt(newN, 2, 9);
    if (newN === n) return;
    const old = R;
    const oldN = n;
    n = newN;
    universe.value = String(n);
    universeOut.value = String(n);
    R = makeMatrix(n, false);
    for (let i = 0; i < Math.min(oldN, n); i++) {
      for (let j = 0; j < Math.min(oldN, n); j++) {
        R[i][j] = old[i][j];
      }
    }
    source = null;
    highlight = { edges: [], missingEdges: [], nodes: [] };
    resizeCanvas();
    renderAll();
  }

  function evalAll() {
    /** @type {Array<{id:string,name:string,formula:string,ok:boolean,note:string,hl:typeof highlight}>} */
    const items = [];

    // Reflexive: ∀x R(x,x)
    {
      let ok = true;
      let bad = -1;
      for (let i = 0; i < n; i++) {
        if (!R[i][i]) {
          ok = false;
          bad = i;
          break;
        }
      }
      items.push({
        id: "refl",
        name: "Reflexive",
        formula: "∀x R(x,x)",
        ok,
        note: ok ? "All loops are present." : `Missing loop at ${labelOf(bad)}.`,
        hl: ok
          ? { edges: [], missingEdges: [], nodes: [] }
          : { edges: [], missingEdges: [[bad, bad]], nodes: [bad] },
      });
    }

    // Symmetric: ∀x∀y (R(x,y) → R(y,x))
    {
      let ok = true;
      let a = -1,
        b = -1;
      for (let i = 0; i < n && ok; i++) {
        for (let j = 0; j < n; j++) {
          if (R[i][j] && !R[j][i]) {
            ok = false;
            a = i;
            b = j;
            break;
          }
        }
      }
      items.push({
        id: "sym",
        name: "Symmetric",
        formula: "∀x∀y (R(x,y) → R(y,x))",
        ok,
        note: ok ? "Every arrow has a mirror." : `Arrow ${labelOf(a)}→${labelOf(b)} has no mirror.`,
        hl: ok
          ? { edges: [], missingEdges: [], nodes: [] }
          : { edges: [[a, b]], missingEdges: [[b, a]], nodes: [a, b] },
      });
    }

    // Antisymmetric: ∀x∀y ((R(x,y) ∧ R(y,x)) → x=y)
    {
      let ok = true;
      let a = -1,
        b = -1;
      for (let i = 0; i < n && ok; i++) {
        for (let j = i + 1; j < n; j++) {
          if (R[i][j] && R[j][i]) {
            ok = false;
            a = i;
            b = j;
            break;
          }
        }
      }
      items.push({
        id: "antisym",
        name: "Antisymmetric",
        formula: "∀x∀y ((R(x,y) ∧ R(y,x)) → x=y)",
        ok,
        note: ok ? "No two distinct points point at each other." : `Two-cycle between ${labelOf(a)} and ${labelOf(b)}.`,
        hl: ok ? { edges: [], missingEdges: [], nodes: [] } : { edges: [[a, b], [b, a]], missingEdges: [], nodes: [a, b] },
      });
    }

    // Transitive: ∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))
    {
      let ok = true;
      let a = -1,
        b = -1,
        c = -1;
      for (let i = 0; i < n && ok; i++) {
        for (let j = 0; j < n && ok; j++) {
          if (!R[i][j]) continue;
          for (let k = 0; k < n; k++) {
            if (R[j][k] && !R[i][k]) {
              ok = false;
              a = i;
              b = j;
              c = k;
              break;
            }
          }
        }
      }
      items.push({
        id: "trans",
        name: "Transitive",
        formula: "∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
        ok,
        note: ok ? "Composed arrows are already there." : `Have ${labelOf(a)}→${labelOf(b)} and ${labelOf(b)}→${labelOf(c)}, but not ${labelOf(a)}→${labelOf(c)}.`,
        hl: ok
          ? { edges: [], missingEdges: [], nodes: [] }
          : { edges: [[a, b], [b, c]], missingEdges: [[a, c]], nodes: [a, b, c] },
      });
    }

    // Has a 3-cycle: ∃x∃y∃z distinct with R(x,y)∧R(y,z)∧R(z,x)
    {
      let ok = false;
      let a = -1,
        b = -1,
        c = -1;
      for (let i = 0; i < n && !ok; i++) {
        for (let j = 0; j < n && !ok; j++) {
          if (j === i || !R[i][j]) continue;
          for (let k = 0; k < n; k++) {
            if (k === i || k === j) continue;
            if (R[j][k] && R[k][i]) {
              ok = true;
              a = i;
              b = j;
              c = k;
              break;
            }
          }
        }
      }
      items.push({
        id: "3cycle",
        name: "Has a 3-cycle",
        formula: "∃x∃y∃z (x≠y∧y≠z∧z≠x∧R(x,y)∧R(y,z)∧R(z,x))",
        ok,
        note: ok ? `Witness ${labelOf(a)}, ${labelOf(b)}, ${labelOf(c)}.` : "No directed 3-cycle found.",
        hl: ok ? { edges: [[a, b], [b, c], [c, a]], missingEdges: [], nodes: [a, b, c] } : { edges: [], missingEdges: [], nodes: [] },
      });
    }

    // Acyclic (graph property)
    {
      const cycle = findCycle();
      const ok = cycle.length === 0;
      items.push({
        id: "acyc",
        name: "Acyclic",
        formula: "No directed cycles",
        ok,
        note: ok ? "No cycle found." : `Cycle: ${cycle.map(labelOf).join("→")}→${labelOf(cycle[0])}.`,
        hl: ok
          ? { edges: [], missingEdges: [], nodes: [] }
          : {
              edges: cycleEdges(cycle),
              missingEdges: [],
              nodes: cycle,
            },
      });
    }

    // Universal source: ∃x ∀y R(x,y)
    {
      let ok = false;
      let w = -1;
      let missing = /** @type {Array<[number, number]>} */ ([]);
      for (let i = 0; i < n && !ok; i++) {
        missing = [];
        for (let j = 0; j < n; j++) if (!R[i][j]) missing.push([i, j]);
        if (missing.length === 0) {
          ok = true;
          w = i;
          break;
        }
      }
      items.push({
        id: "src",
        name: "Universal source",
        formula: "∃x ∀y R(x,y)",
        ok,
        note: ok ? `Witness ${labelOf(w)}.` : "No point reaches everyone.",
        hl: ok ? { edges: [], missingEdges: [], nodes: [w] } : { edges: [], missingEdges: missing.slice(0, 6), nodes: [] },
      });
    }

    return items;
  }

  function cycleEdges(cycle) {
    /** @type {Array<[number, number]>} */
    const e = [];
    for (let i = 0; i < cycle.length; i++) {
      const a = cycle[i];
      const b = cycle[(i + 1) % cycle.length];
      e.push([a, b]);
    }
    return e;
  }

  function findCycle() {
    /** @type {0|1|2[]} */
    const color = Array.from({ length: n }, () => 0);
    /** @type {number[]} */
    const stack = [];
    /** @type {number[]} */
    const parent = Array.from({ length: n }, () => -1);

    let found = /** @type {number[]} */ ([]);

    function dfs(u) {
      color[u] = 1;
      stack.push(u);
      for (let v = 0; v < n; v++) {
        if (!R[u][v]) continue;
        if (color[v] === 0) {
          parent[v] = u;
          if (dfs(v)) return true;
        } else if (color[v] === 1) {
          const idx = stack.indexOf(v);
          found = stack.slice(idx);
          return true;
        }
      }
      stack.pop();
      color[u] = 2;
      return false;
    }

    for (let i = 0; i < n; i++) {
      if (color[i] === 0 && dfs(i)) break;
    }
    return found;
  }

  function renderMatrix() {
    matrixEl.textContent = "";
    matrixNote.textContent = source === null ? "No source selected." : `Source is ${labelOf(source)}. Click a target.`;

    const grid = document.createElement("div");
    grid.className = "matrixGrid";
    grid.style.gridTemplateColumns = `26px repeat(${n}, 26px)`;

    const corner = document.createElement("div");
    corner.className = "mLab";
    corner.textContent = "";
    grid.appendChild(corner);

    for (let j = 0; j < n; j++) {
      const lab = document.createElement("div");
      lab.className = "mLab";
      lab.textContent = labelOf(j);
      grid.appendChild(lab);
    }

    for (let i = 0; i < n; i++) {
      const rowLab = document.createElement("div");
      rowLab.className = "mLab";
      rowLab.textContent = labelOf(i);
      grid.appendChild(rowLab);

      for (let j = 0; j < n; j++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "mBtn" + (R[i][j] ? " on" : "");
        b.setAttribute("aria-label", `Toggle R(${labelOf(i)},${labelOf(j)})`);
        b.addEventListener("click", () => toggleEdge(i, j));
        b.addEventListener("pointerenter", () => {
          highlight = { edges: R[i][j] ? [[i, j]] : [], missingEdges: R[i][j] ? [] : [[i, j]], nodes: [i, j] };
        });
        b.addEventListener("pointerleave", () => {
          highlight = { edges: [], missingEdges: [], nodes: [] };
        });
        grid.appendChild(b);
      }
    }

    matrixEl.appendChild(grid);
  }

  function renderSentences() {
    const items = evalAll();
    sentencesEl.textContent = "";
    for (const item of items) {
      const row = document.createElement("div");
      row.className = "sentence";
      row.setAttribute("role", "listitem");
      row.tabIndex = 0;

      const left = document.createElement("div");
      const name = document.createElement("div");
      name.className = "sName";
      name.textContent = item.name;
      const formula = document.createElement("div");
      formula.className = "sFormula";
      formula.textContent = item.formula;
      const note = document.createElement("div");
      note.className = "sNote";
      note.textContent = item.note;
      left.appendChild(name);
      left.appendChild(formula);
      left.appendChild(note);

      const badge = document.createElement("div");
      badge.className = "badge " + (item.ok ? "ok" : "no");
      badge.textContent = item.ok ? "true" : "false";

      const onEnter = () => {
        highlight = item.hl;
      };
      const onLeave = () => {
        highlight = { edges: [], missingEdges: [], nodes: [] };
      };

      row.addEventListener("pointerenter", onEnter);
      row.addEventListener("pointerleave", onLeave);
      row.addEventListener("focus", onEnter);
      row.addEventListener("blur", onLeave);

      row.appendChild(left);
      row.appendChild(badge);
      sentencesEl.appendChild(row);
    }
  }

  function hasEdge(i, j) {
    for (const [a, b] of highlight.edges) if (a === i && b === j) return true;
    return false;
  }

  function isMissing(i, j) {
    for (const [a, b] of highlight.missingEdges) if (a === i && b === j) return true;
    return false;
  }

  function nodeIsHot(i) {
    return highlight.nodes.includes(i);
  }

  function drawArrow(ctx, ax, ay, bx, by, color, width, dashed) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const head = Math.max(8, width * 2.2);
    const tx = bx - ux * head;
    const ty = by - uy * head;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(dashed ? [7, 6] : []);

    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    const px = -uy;
    const py = ux;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx + px * (head * 0.55), ty + py * (head * 0.55));
    ctx.lineTo(tx - px * (head * 0.55), ty - py * (head * 0.55));
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawLoop(ctx, x, y, r, color, width, dashed) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dashed ? [7, 6] : []);
    ctx.beginPath();
    ctx.arc(x + r * 0.7, y - r * 0.7, r * 0.62, 0.2 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();

    const bx = x + r * 1.25;
    const by = y - r * 1.05;
    drawArrow(ctx, bx - 1, by + 1, bx, by, color, width, dashed);
    ctx.restore();
  }

  function drawEdge(ctx, i, j, style) {
    const a = layout.nodes[i];
    const b = layout.nodes[j];
    const r = style.nodeR;
    const col = style.color;
    const w = style.width;
    const dashed = style.dashed;

    if (i === j) {
      drawLoop(ctx, a.x, a.y, r, col, w, dashed);
      return;
    }

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const ax = a.x + ux * (r * 1.05);
    const ay = a.y + uy * (r * 1.05);
    const bx = b.x - ux * (r * 1.05);
    const by = b.y - uy * (r * 1.05);

    const both = R[i][j] && R[j][i];
    const sign = i < j ? 1 : -1;
    const bend = both ? 18 * sign : 0;
    const px = -uy;
    const py = ux;
    const mx = (ax + bx) * 0.5 + px * bend;
    const my = (ay + by) * 0.5 + py * bend;

    // quadratic curve sampled into polyline for arrow placement
    const steps = 18;
    let prevX = ax,
      prevY = ay;
    let lastX = ax,
      lastY = ay;

    const ctx2 = ctx;
    ctx2.save();
    ctx2.strokeStyle = col;
    ctx2.lineWidth = w;
    ctx2.lineCap = "round";
    ctx2.lineJoin = "round";
    ctx2.setLineDash(dashed ? [7, 6] : []);
    ctx2.beginPath();
    ctx2.moveTo(ax, ay);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
      const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
      ctx2.lineTo(x, y);
      prevX = lastX;
      prevY = lastY;
      lastX = x;
      lastY = y;
    }
    ctx2.stroke();
    ctx2.restore();

    // arrow head using last segment direction
    drawArrow(ctx, prevX, prevY, lastX, lastY, col, w, dashed);
  }

  function renderCanvas() {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);

    // background
    ctx.fillStyle = "#050611";
    ctx.fillRect(0, 0, w, h);

    const nodeR = Math.max(16, Math.min(w, h) * 0.032);

    // edges base
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[i][j]) continue;
        drawEdge(ctx, i, j, {
          nodeR,
          color: "rgba(180, 200, 255, 0.28)",
          width: 2,
          dashed: false,
        });
      }
    }

    // missing edges highlight
    for (const [i, j] of highlight.missingEdges) {
      drawEdge(ctx, i, j, {
        nodeR,
        color: "rgba(255, 120, 150, 0.85)",
        width: 2.5,
        dashed: true,
      });
    }

    // present edges highlight
    for (const [i, j] of highlight.edges) {
      if (!R[i][j]) continue;
      drawEdge(ctx, i, j, {
        nodeR,
        color: "rgba(90, 255, 200, 0.85)",
        width: 3,
        dashed: false,
      });
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const p = layout.nodes[i];
      const hot = nodeIsHot(i);
      const sel = source === i;

      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR + (sel ? 5 : 0), 0, Math.PI * 2);
      ctx.fillStyle = sel ? "rgba(120, 200, 255, 0.22)" : hot ? "rgba(90, 255, 200, 0.16)" : "rgba(255,255,255,0.06)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = sel ? "rgba(120, 200, 255, 0.85)" : hot ? "rgba(90, 255, 200, 0.65)" : "rgba(246, 248, 255, 0.18)";
      ctx.stroke();

      ctx.fillStyle = "rgba(246, 248, 255, 0.9)";
      ctx.font = `${Math.round(nodeR * 0.95)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labelOf(i), p.x, p.y + 0.5);
    }

    // legend
    ctx.fillStyle = "rgba(246, 248, 255, 0.6)";
    ctx.font = `12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(source === null ? "Click a node to choose a source." : `Source: ${labelOf(source)}. Click a target.`, 14, h - 14);
  }

  function renderAll() {
    renderMatrix();
    renderSentences();
    renderCanvas();
  }

  function boot() {
    universeOut.value = String(n);
    resizeCanvas();
    renderAll();

    window.addEventListener("resize", () => {
      resizeCanvas();
      renderCanvas();
    });

    universe.addEventListener("input", () => setUniverse(parseInt(universe.value, 10) || n));
    btnClear.addEventListener("click", clearAll);
    btnRandom.addEventListener("click", randomize);

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    canvas.addEventListener("pointerdown", (e) => {
      const hit = hitNode(e.clientX, e.clientY);
      if (hit === null) {
        source = null;
        renderAll();
        return;
      }
      if (source === null) {
        source = hit;
        renderAll();
        return;
      }
      toggleEdge(source, hit);
      // keep the same source for quick editing
      renderCanvas();
    });

    canvas.addEventListener("pointermove", (e) => {
      const hit = hitNode(e.clientX, e.clientY);
      if (hit === null) return;
      highlight = { edges: [], missingEdges: [], nodes: [hit] };
      renderCanvas();
    });

    canvas.addEventListener("pointerleave", () => {
      highlight = { edges: [], missingEdges: [], nodes: [] };
      renderCanvas();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        source = null;
        highlight = { edges: [], missingEdges: [], nodes: [] };
        renderAll();
      }
    });
  }

  boot();
})();
