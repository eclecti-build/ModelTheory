(() => {
  const $ = (sel) => document.querySelector(sel);
  const sizeEl = $("#size");
  const sizeValueEl = $("#sizeValue");
  const clearEl = $("#clear");
  const randomEl = $("#random");
  const svg = $("#svg");
  const stage = $("#stage");
  const status = $("#status");
  const sentencesEl = $("#sentences");
  const matrixHead = $("#matrixHead");
  const matrixBody = $("#matrixBody");

  const state = {
    n: Number(sizeEl.value),
    R: [],
    selected: null,
    hotEdge: null,
  };

  function mkMatrix(n) {
    return Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function sampleBool(p) {
    return Math.random() < p;
  }

  function setStatus(msg) {
    status.textContent = msg || "";
  }

  function initForN(n) {
    state.n = n;
    state.R = mkMatrix(n);
    state.selected = null;
    state.hotEdge = null;
    sizeValueEl.textContent = String(n);
    setStatus("Ready.");
    renderAll();
  }

  function toggleEdge(i, j) {
    state.R[i][j] = !state.R[i][j];
    state.hotEdge = [i, j];
    renderAll();
  }

  function clearAll() {
    state.R = mkMatrix(state.n);
    state.selected = null;
    state.hotEdge = null;
    setStatus("Cleared.");
    renderAll();
  }

  function randomize() {
    const n = state.n;
    const R = mkMatrix(n);
    const p = clamp(0.18 + (n - 2) * 0.05, 0.18, 0.42);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        R[i][j] = sampleBool(p);
      }
    }
    state.R = R;
    state.selected = null;
    state.hotEdge = null;
    setStatus("Randomized.");
    renderAll();
  }

  function pointsFor(n, w, h) {
    const pad = 36;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(40, Math.min(w, h) / 2 - pad);
    const pts = [];
    for (let k = 0; k < n; k++) {
      const t = -Math.PI / 2 + (k * 2 * Math.PI) / n;
      pts.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) });
    }
    return pts;
  }

  function setSvgSize() {
    const rect = stage.getBoundingClientRect();
    svg.setAttribute("viewBox", `0 0 ${Math.max(1, rect.width)} ${Math.max(1, rect.height)}`);
    return { w: rect.width, h: rect.height };
  }

  function mkEl(name, attrs = {}, children = []) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    for (const ch of children) el.appendChild(ch);
    return el;
  }

  function edgePath(a, b, bend) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const cx = mx + nx * bend;
    const cy = my + ny * bend;
    return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(
      2
    )} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  }

  function loopPath(p, radius) {
    const r = radius;
    const x = p.x;
    const y = p.y;
    const a1 = -Math.PI / 3;
    const a2 = -Math.PI * 1.55;
    const x1 = x + r * Math.cos(a1);
    const y1 = y + r * Math.sin(a1);
    const x2 = x + r * Math.cos(a2);
    const y2 = y + r * Math.sin(a2);
    const cx1 = x + r * 1.3;
    const cy1 = y - r * 0.7;
    const cx2 = x - r * 1.1;
    const cy2 = y - r * 1.0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} C ${cx1.toFixed(2)} ${cy1.toFixed(
      2
    )} ${cx2.toFixed(2)} ${cy2.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  function renderGraph() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    const { w, h } = setSvgSize();
    const n = state.n;
    const pts = pointsFor(n, w, h);

    const defs = mkEl("defs");
    const marker = mkEl("marker", {
      id: "arrow",
      viewBox: "0 0 10 10",
      refX: "9.0",
      refY: "5.0",
      markerWidth: "7.5",
      markerHeight: "7.5",
      orient: "auto-start-reverse",
    });
    marker.appendChild(mkEl("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "rgba(210,225,255,.75)" }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    const edgeLayer = mkEl("g", { "aria-hidden": "true" });
    const nodeLayer = mkEl("g");

    const nodeRadius = clamp(Math.min(w, h) / 18, 16, 24);
    const shrink = nodeRadius + 5;

    function shrinkPoint(from, to) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      const t = shrink / d;
      return { x: to.x - dx * t, y: to.y - dy * t };
    }

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.R[i][j]) continue;

        const a0 = pts[i];
        const b0 = pts[j];
        let pathD = "";

        const isHot = state.hotEdge && state.hotEdge[0] === i && state.hotEdge[1] === j;

        if (i === j) {
          pathD = loopPath(a0, nodeRadius * 1.25);
        } else {
          const a = shrinkPoint(b0, a0);
          const b = shrinkPoint(a0, b0);
          const both = state.R[j][i];
          const bend = both ? (i < j ? 22 : -22) : 0;
          pathD = edgePath(a, b, bend);
        }

        const path = mkEl("path", {
          d: pathD,
          class: `edge${isHot ? " hot" : ""}${state.R[j][i] && i !== j ? " back" : ""}`,
          "marker-end": "url(#arrow)",
        });
        edgeLayer.appendChild(path);
      }
    }

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const g = mkEl("g", { class: `node${state.selected === i ? " sel" : ""}`, "data-i": String(i) });
      const c = mkEl("circle", { cx: p.x, cy: p.y, r: nodeRadius });
      const t = mkEl("text", { x: p.x, y: p.y }, []);
      t.textContent = String(i);
      g.appendChild(c);
      g.appendChild(t);
      g.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onNodeClick(i);
      });
      nodeLayer.appendChild(g);
    }

    svg.addEventListener("click", () => {
      state.selected = null;
      renderAll();
    });

    svg.appendChild(edgeLayer);
    svg.appendChild(nodeLayer);
  }

  function onNodeClick(i) {
    if (state.selected == null) {
      state.selected = i;
      setStatus(`Selected ${i}. Pick a target.`);
      renderAll();
      return;
    }
    const a = state.selected;
    const b = i;
    state.selected = null;
    toggleEdge(a, b);
    setStatus(`Toggled R(${a}, ${b}).`);
  }

  function renderMatrix() {
    const n = state.n;
    matrixHead.textContent = "";
    matrixBody.textContent = "";

    const tr = document.createElement("tr");
    const corner = document.createElement("th");
    corner.textContent = "R";
    corner.style.minWidth = "34px";
    tr.appendChild(corner);
    for (let j = 0; j < n; j++) {
      const th = document.createElement("th");
      th.textContent = String(j);
      th.style.minWidth = "34px";
      th.style.textAlign = "center";
      tr.appendChild(th);
    }
    matrixHead.appendChild(tr);

    for (let i = 0; i < n; i++) {
      const row = document.createElement("tr");
      const rh = document.createElement("td");
      rh.className = "rowHead";
      rh.textContent = String(i);
      rh.style.textAlign = "center";
      row.appendChild(rh);
      for (let j = 0; j < n; j++) {
        const td = document.createElement("td");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `cellBtn${state.R[i][j] ? " on" : ""}`;
        btn.textContent = state.R[i][j] ? "1" : "0";
        btn.setAttribute("aria-label", `Toggle R(${i}, ${j})`);
        btn.addEventListener("click", () => {
          toggleEdge(i, j);
          setStatus(`Toggled R(${i}, ${j}).`);
        });
        td.appendChild(btn);
        row.appendChild(td);
      }
      matrixBody.appendChild(row);
    }
  }

  function neq(a, b) {
    return a !== b;
  }

  function evalSentences() {
    const n = state.n;
    const R = state.R;
    const U = Array.from({ length: n }, (_, i) => i);

    const sentences = [
      {
        name: "∀x ∃y R(x, y)",
        desc: "Every element points to something.",
        check: () => U.every((x) => U.some((y) => R[x][y])),
      },
      {
        name: "∀x ∃y R(y, x)",
        desc: "Every element is pointed to by something.",
        check: () => U.every((x) => U.some((y) => R[y][x])),
      },
      {
        name: "∀x ¬R(x, x)",
        desc: "No self loops.",
        check: () => U.every((x) => !R[x][x]),
      },
      {
        name: "∀x∀y (R(x, y) → R(y, x))",
        desc: "Symmetric relation.",
        check: () => U.every((x) => U.every((y) => (!R[x][y] ? true : R[y][x]))),
      },
      {
        name: "∀x∀y∀z ((R(x, y) ∧ R(y, z)) → R(x, z))",
        desc: "Transitive relation.",
        check: () =>
          U.every((x) =>
            U.every((y) =>
              U.every((z) => {
                if (!(R[x][y] && R[y][z])) return true;
                return R[x][z];
              })
            )
          ),
      },
      {
        name: "∃x ∀y R(x, y)",
        desc: "There is a universal source.",
        check: () => U.some((x) => U.every((y) => R[x][y])),
      },
      {
        name: "∃x ∀y (y ≠ x → ¬R(y, x))",
        desc: "There is an element with no incoming edges from others.",
        check: () => U.some((x) => U.every((y) => (neq(y, x) ? !R[y][x] : true))),
      },
      {
        name: "∃x∃y∃z (distinct) cycle3",
        desc: "There is a 3 cycle.",
        check: () => {
          for (let x = 0; x < n; x++) {
            for (let y = 0; y < n; y++) {
              if (y === x) continue;
              for (let z = 0; z < n; z++) {
                if (z === x || z === y) continue;
                if (R[x][y] && R[y][z] && R[z][x]) return true;
              }
            }
          }
          return false;
        },
      },
    ];

    return sentences.map((s) => ({ ...s, value: Boolean(s.check()) }));
  }

  function renderSentences() {
    const items = evalSentences();
    sentencesEl.textContent = "";
    for (const it of items) {
      const li = document.createElement("li");
      li.className = "sentence";

      const b = document.createElement("div");
      b.className = `badge ${it.value ? "good" : "bad"}`;
      b.textContent = it.value ? "true" : "false";

      const wrap = document.createElement("div");
      wrap.className = "sText";
      const name = document.createElement("div");
      name.className = "sName";
      name.textContent = it.name;
      const desc = document.createElement("div");
      desc.className = "sDesc";
      desc.textContent = it.desc;
      wrap.appendChild(name);
      wrap.appendChild(desc);

      li.appendChild(b);
      li.appendChild(wrap);
      sentencesEl.appendChild(li);
    }
  }

  function renderAll() {
    renderGraph();
    renderMatrix();
    renderSentences();
  }

  let resizeTick = 0;
  function onResize() {
    cancelAnimationFrame(resizeTick);
    resizeTick = requestAnimationFrame(() => {
      renderGraph();
    });
  }

  sizeEl.addEventListener("input", () => {
    const n = Number(sizeEl.value);
    sizeValueEl.textContent = String(n);
  });
  sizeEl.addEventListener("change", () => {
    initForN(Number(sizeEl.value));
  });
  clearEl.addEventListener("click", clearAll);
  randomEl.addEventListener("click", randomize);
  window.addEventListener("resize", onResize);

  initForN(state.n);
})();
