(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#canvas"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));

  const rangeN = /** @type {HTMLInputElement} */ ($("#rangeN"));
  const outN = $("#outN");

  const btnRandom = $("#btnRandom");
  const btnClear = $("#btnClear");
  const btnCycle = $("#btnCycle");
  const btnSym = $("#btnSym");
  const btnNoLoops = $("#btnNoLoops");
  const btnTournament = $("#btnTournament");
  const btnHelp = $("#btnHelp");

  const hint = $("#hint");
  const statEdges = $("#statEdges");
  const statLoops = $("#statLoops");
  const statSel = $("#statSel");
  const checksRoot = $("#checks");

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  /** @type {{n:number, R:boolean[][], selected:number|null}} */
  const model = {
    n: 5,
    R: [],
    selected: null,
  };

  /** @type {{x:number,y:number}[]} */
  let nodes = [];

  const sentences = [
    {
      id: "outgoing",
      name: "Everyone points to someone",
      formula: "∀x ∃y R(x,y)",
      check: (m) => forall(m.n, (x) => exists(m.n, (y) => m.R[x][y] === true)),
      explain: (m) => witnessOutgoingFailure(m),
    },
    {
      id: "universal-source",
      name: "A universal source exists",
      formula: "∃x ∀y R(x,y)",
      check: (m) => exists(m.n, (x) => forall(m.n, (y) => m.R[x][y] === true)),
      explain: (m) => witnessUniversalSource(m),
    },
    {
      id: "irreflexive",
      name: "No loops",
      formula: "∀x ¬R(x,x)",
      check: (m) => forall(m.n, (x) => m.R[x][x] === false),
      explain: (m) => witnessLoop(m),
    },
    {
      id: "symmetric",
      name: "Symmetric relation",
      formula: "∀x∀y (R(x,y) → R(y,x))",
      check: (m) =>
        forall(m.n, (x) =>
          forall(m.n, (y) => (m.R[x][y] ? m.R[y][x] === true : true)),
        ),
      explain: (m) => witnessAsymmetry(m),
    },
    {
      id: "mutual-partner",
      name: "Everyone has a mutual partner",
      formula: "∀x ∃y (R(x,y) ∧ R(y,x))",
      check: (m) =>
        forall(m.n, (x) => exists(m.n, (y) => m.R[x][y] && m.R[y][x])),
      explain: (m) => witnessNoMutualPartner(m),
    },
    {
      id: "asym-pair",
      name: "An asymmetric pair exists",
      formula: "∃x∃y (x≠y ∧ R(x,y) ∧ ¬R(y,x))",
      check: (m) =>
        exists(m.n, (x) =>
          exists(m.n, (y) => x !== y && m.R[x][y] && !m.R[y][x]),
        ),
      explain: (m) => witnessAsymmetricPair(m),
    },
    {
      id: "two-cycle",
      name: "A 2-cycle exists",
      formula: "∃x∃y (x≠y ∧ R(x,y) ∧ R(y,x))",
      check: (m) =>
        exists(m.n, (x) =>
          exists(m.n, (y) => x !== y && m.R[x][y] && m.R[y][x]),
        ),
      explain: (m) => witnessTwoCycle(m),
    },
    {
      id: "transitive-ish",
      name: "Transitive (over all triples)",
      formula: "∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
      check: (m) =>
        forall(m.n, (x) =>
          forall(m.n, (y) =>
            forall(m.n, (z) => (m.R[x][y] && m.R[y][z] ? m.R[x][z] : true)),
          ),
        ),
      explain: (m) => witnessNonTransitive(m),
    },
  ];

  function initRelation(n) {
    model.n = n;
    model.selected = null;
    model.R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function resizeCanvas() {
    const wrap = canvas.parentElement;
    if (!wrap) return;

    const rect = wrap.getBoundingClientRect();
    const dpr = DPR();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));

    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeNodePositions(rect.width, rect.height);
    draw();
  }

  function computeNodePositions(w, h) {
    const n = model.n;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.max(70, Math.min(w, h) * 0.34);
    const start = -Math.PI / 2;
    nodes = Array.from({ length: n }, (_, i) => {
      const a = start + (i * 2 * Math.PI) / n;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
  }

  function countEdges(m) {
    let edges = 0;
    let loops = 0;
    for (let i = 0; i < m.n; i++) {
      for (let j = 0; j < m.n; j++) {
        if (m.R[i][j]) edges++;
        if (i === j && m.R[i][j]) loops++;
      }
    }
    return { edges, loops };
  }

  function updateStats() {
    const { edges, loops } = countEdges(model);
    statEdges.textContent = String(edges);
    statLoops.textContent = String(loops);
    statSel.textContent = model.selected === null ? "none" : String(model.selected);
  }

  function forall(n, pred) {
    for (let i = 0; i < n; i++) if (!pred(i)) return false;
    return true;
  }
  function exists(n, pred) {
    for (let i = 0; i < n; i++) if (pred(i)) return true;
    return false;
  }

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    ctx.clearRect(0, 0, w, h);

    drawGrid(w, h);
    drawEdges();
    drawNodes();

    updateStats();
    renderChecks();
  }

  function drawGrid(w, h) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "rgba(210,225,255,.09)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function edgeStyle(i, j) {
    const sel = model.selected;
    if (sel === null) return { alpha: 0.9, width: 2.2 };
    if (sel === i) return { alpha: 1.0, width: 2.7 };
    if (sel === j) return { alpha: 0.95, width: 2.4 };
    return { alpha: 0.28, width: 1.6 };
  }

  function drawEdges() {
    const n = model.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!model.R[i][j]) continue;
        drawArrow(i, j);
      }
    }
  }

  function drawArrow(i, j) {
    const a = nodes[i];
    const b = nodes[j];

    const { alpha, width } = edgeStyle(i, j);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    grad.addColorStop(0, "rgba(122,167,255,.95)");
    grad.addColorStop(1, "rgba(167,139,250,.95)");
    ctx.strokeStyle = grad;
    ctx.fillStyle = "rgba(233,238,252,.9)";

    const nodeR = 16;

    if (i === j) {
      const r = 18;
      ctx.beginPath();
      ctx.arc(a.x + nodeR * 0.9, a.y - nodeR * 0.9, r, 0.2, Math.PI * 1.9);
      ctx.stroke();
      drawArrowHead(a.x + nodeR * 0.9 + r * Math.cos(0.2), a.y - nodeR * 0.9 + r * Math.sin(0.2), 0.2);
      ctx.restore();
      return;
    }

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const startX = a.x + ux * (nodeR + 2);
    const startY = a.y + uy * (nodeR + 2);
    const endX = b.x - ux * (nodeR + 3);
    const endY = b.y - uy * (nodeR + 3);

    const mutual = model.R[j][i] === true;
    const bend = mutual ? 26 : 0;
    const perpX = -uy;
    const perpY = ux;

    const midX = (startX + endX) / 2 + perpX * bend * (i < j ? 1 : -1);
    const midY = (startY + endY) / 2 + perpY * bend * (i < j ? 1 : -1);

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    if (bend !== 0) {
      ctx.quadraticCurveTo(midX, midY, endX, endY);
    } else {
      ctx.lineTo(endX, endY);
    }
    ctx.stroke();

    const angle = Math.atan2(endY - midY, endX - midX);
    drawArrowHead(endX, endY, angle);

    ctx.restore();
  }

  function drawArrowHead(x, y, angle) {
    const size = 9;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, size * 0.48);
    ctx.lineTo(-size, -size * 0.48);
    ctx.closePath();
    ctx.fillStyle = "rgba(233,238,252,.9)";
    ctx.fill();
    ctx.restore();
  }

  function drawNodes() {
    const n = model.n;
    for (let i = 0; i < n; i++) drawNode(i);
  }

  function drawNode(i) {
    const p = nodes[i];
    const selected = model.selected === i;

    const r = 16.5;
    ctx.save();

    const baseFill = selected ? "rgba(122,167,255,.33)" : "rgba(255,255,255,.07)";
    ctx.fillStyle = baseFill;
    ctx.strokeStyle = selected ? "rgba(122,167,255,.75)" : "rgba(210,225,255,.22)";
    ctx.lineWidth = selected ? 2.6 : 1.6;

    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(233,238,252,.92)";
    ctx.font = "700 12px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), p.x, p.y + 0.5);

    ctx.restore();
  }

  function hitTestNode(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best = { idx: -1, d: Infinity };
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < best.d) best = { idx: i, d };
    }
    return best.d <= 22 ? best.idx : -1;
  }

  function toggleEdge(i, j) {
    model.R[i][j] = !model.R[i][j];
  }

  function randomize(p = 0.28) {
    const n = model.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        model.R[i][j] = Math.random() < p;
      }
    }
  }

  function clearAll() {
    const n = model.n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) model.R[i][j] = false;
  }

  function makeCycle() {
    clearAll();
    const n = model.n;
    for (let i = 0; i < n; i++) {
      model.R[i][(i + 1) % n] = true;
    }
  }

  function makeSymmetric() {
    const n = model.n;
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        const v = model.R[i][j] || model.R[j][i];
        model.R[i][j] = v;
        model.R[j][i] = v;
      }
    }
  }

  function removeLoops() {
    const n = model.n;
    for (let i = 0; i < n; i++) model.R[i][i] = false;
  }

  function makeTournament() {
    clearAll();
    removeLoops();
    const n = model.n;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.random() < 0.5) model.R[i][j] = true;
        else model.R[j][i] = true;
      }
    }
  }

  function renderChecks() {
    const rows = sentences.map((s) => {
      const ok = s.check(model);
      const pillClass = ok ? "good" : "bad";
      const pillText = ok ? "TRUE" : "FALSE";
      const extra = ok ? "Looks consistent with this sentence." : s.explain(model);
      return `
        <div class="check" role="listitem" data-id="${escapeAttr(s.id)}">
          <div class="checkTop">
            <div>
              <div class="checkName">${escapeHtml(s.name)}</div>
              <div class="checkFormula mono">${escapeHtml(s.formula)}</div>
            </div>
            <div class="pill ${pillClass}">${pillText}</div>
          </div>
          <div class="checkMeta">
            <div>${escapeHtml(extra)}</div>
          </div>
        </div>
      `;
    });
    checksRoot.innerHTML = rows.join("");
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function escapeAttr(s) {
    return escapeHtml(s).replaceAll("`", "&#96;");
  }

  function witnessOutgoingFailure(m) {
    for (let x = 0; x < m.n; x++) {
      let has = false;
      for (let y = 0; y < m.n; y++) if (m.R[x][y]) has = true;
      if (!has) return `Witness: node ${x} has no outgoing edge.`;
    }
    return "No counterexample found.";
  }

  function witnessUniversalSource(m) {
    for (let x = 0; x < m.n; x++) {
      let all = true;
      for (let y = 0; y < m.n; y++) if (!m.R[x][y]) all = false;
      if (all) return `Witness: node ${x} points to everyone.`;
    }
    return "No universal source node exists.";
  }

  function witnessLoop(m) {
    for (let x = 0; x < m.n; x++) if (m.R[x][x]) return `Witness: loop at node ${x}.`;
    return "No loop found.";
  }

  function witnessAsymmetry(m) {
    for (let x = 0; x < m.n; x++) {
      for (let y = 0; y < m.n; y++) {
        if (m.R[x][y] && !m.R[y][x]) return `Witness: R(${x},${y}) holds but R(${y},${x}) does not.`;
      }
    }
    return "No asymmetry found.";
  }

  function witnessNoMutualPartner(m) {
    for (let x = 0; x < m.n; x++) {
      let ok = false;
      for (let y = 0; y < m.n; y++) if (m.R[x][y] && m.R[y][x]) ok = true;
      if (!ok) return `Witness: node ${x} has no mutual partner.`;
    }
    return "No counterexample found.";
  }

  function witnessAsymmetricPair(m) {
    for (let x = 0; x < m.n; x++) {
      for (let y = 0; y < m.n; y++) {
        if (x !== y && m.R[x][y] && !m.R[y][x]) return `Witness: (${x},${y}) is one-way.`;
      }
    }
    return "No asymmetric pair found.";
  }

  function witnessTwoCycle(m) {
    for (let x = 0; x < m.n; x++) {
      for (let y = 0; y < m.n; y++) {
        if (x !== y && m.R[x][y] && m.R[y][x]) return `Witness: ${x} and ${y} point to each other.`;
      }
    }
    return "No 2-cycle found.";
  }

  function witnessNonTransitive(m) {
    for (let x = 0; x < m.n; x++) {
      for (let y = 0; y < m.n; y++) {
        if (!m.R[x][y]) continue;
        for (let z = 0; z < m.n; z++) {
          if (m.R[y][z] && !m.R[x][z]) {
            return `Witness: R(${x},${y}) and R(${y},${z}) hold but R(${x},${z}) does not.`;
          }
        }
      }
    }
    return "No counterexample found.";
  }

  function setN(n) {
    const nn = clamp(Math.round(n), 2, 8);
    rangeN.value = String(nn);
    outN.textContent = String(nn);
    initRelation(nn);
    resizeCanvas();
  }

  function onPointerDown(ev) {
    const idx = hitTestNode(ev.clientX, ev.clientY);
    if (idx < 0) return;

    if (model.selected === null) {
      model.selected = idx;
      draw();
      return;
    }

    const from = model.selected;
    const to = idx;
    toggleEdge(from, to);
    model.selected = null;
    draw();
  }

  function onKeyDown(ev) {
    if (ev.key === "Escape") {
      model.selected = null;
      draw();
    }
  }

  function initUI() {
    rangeN.addEventListener("input", () => setN(Number(rangeN.value)));

    btnRandom.addEventListener("click", () => {
      randomize(0.28);
      model.selected = null;
      draw();
    });
    btnClear.addEventListener("click", () => {
      clearAll();
      model.selected = null;
      draw();
    });
    btnCycle.addEventListener("click", () => {
      makeCycle();
      model.selected = null;
      draw();
    });
    btnSym.addEventListener("click", () => {
      makeSymmetric();
      model.selected = null;
      draw();
    });
    btnNoLoops.addEventListener("click", () => {
      removeLoops();
      model.selected = null;
      draw();
    });
    btnTournament.addEventListener("click", () => {
      makeTournament();
      model.selected = null;
      draw();
    });
    btnHelp.addEventListener("click", () => {
      hint.classList.toggle("hidden");
    });

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", resizeCanvas);
  }

  function boot() {
    initUI();
    setN(5);
    makeCycle();
    hint.classList.remove("hidden");
    draw();
  }

  boot();
})();

