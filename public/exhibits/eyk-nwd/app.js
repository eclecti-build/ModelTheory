(() => {
  "use strict";

  const MAX_N = 10;
  const STORAGE_KEY = "tiny-structures-eyk-nwd:v1";

  /** @type {HTMLInputElement} */
  const sizeRange = document.getElementById("sizeRange");
  /** @type {HTMLOutputElement} */
  const sizeOut = document.getElementById("sizeOut");
  /** @type {HTMLInputElement} */
  const densityRange = document.getElementById("densityRange");
  /** @type {HTMLOutputElement} */
  const densityOut = document.getElementById("densityOut");

  /** @type {HTMLButtonElement} */
  const clearBtn = document.getElementById("clearBtn");
  /** @type {HTMLButtonElement} */
  const randomBtn = document.getElementById("randomBtn");
  /** @type {HTMLButtonElement} */
  const shareBtn = document.getElementById("shareBtn");
  /** @type {HTMLButtonElement} */
  const loadBtn = document.getElementById("loadBtn");

  /** @type {HTMLTextAreaElement} */
  const snapshotBox = document.getElementById("snapshotBox");
  /** @type {HTMLElement} */
  const msgEl = document.getElementById("msg");

  /** @type {HTMLUListElement} */
  const sentencesEl = document.getElementById("sentences");
  /** @type {HTMLDivElement} */
  const matrixEl = document.getElementById("matrix");
  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("graph");
  /** @type {HTMLInputElement} */
  const animateChk = document.getElementById("animateChk");
  /** @type {HTMLInputElement} */
  const labelsChk = document.getElementById("labelsChk");

  /** @type {{ n: number, rows: number[] }} */
  let state = { n: 5, rows: [0, 0, 0, 0, 0] };

  /** @type {HTMLButtonElement[][]} */
  let cellButtons = [];

  function clampInt(x, lo, hi) {
    x = Number.isFinite(x) ? Math.trunc(x) : lo;
    return Math.max(lo, Math.min(hi, x));
  }

  function labelOf(i) {
    const alphabet = "ABCDEFGHIJ";
    return alphabet[i] ?? String(i);
  }

  function maskFor(n) {
    return n >= 31 ? 0xffffffff : (1 << n) - 1;
  }

  function getBit(i, j) {
    return ((state.rows[i] >>> j) & 1) === 1;
  }

  function setBit(i, j, on) {
    if (on) state.rows[i] |= 1 << j;
    else state.rows[i] &= ~(1 << j);
  }

  function toggleBit(i, j) {
    state.rows[i] ^= 1 << j;
  }

  function resizeUniverse(newN) {
    const oldN = state.n;
    newN = clampInt(newN, 1, MAX_N);
    if (newN === oldN) return;

    const oldRows = state.rows.slice();
    const rows = new Array(newN).fill(0);
    const m = maskFor(newN);

    for (let i = 0; i < Math.min(oldN, newN); i++) {
      rows[i] = oldRows[i] & m;
    }
    state = { n: newN, rows };
  }

  function clearRelation() {
    state.rows.fill(0);
  }

  function randomizeRelation(densityPercent) {
    const p = Math.max(0, Math.min(100, densityPercent)) / 100;
    const n = state.n;
    const rows = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let row = 0;
      for (let j = 0; j < n; j++) {
        if (Math.random() < p) row |= 1 << j;
      }
      rows[i] = row;
    }
    state.rows = rows;
  }

  function countEdges() {
    let c = 0;
    for (let i = 0; i < state.n; i++) {
      c += popcount32(state.rows[i]);
    }
    return c;
  }

  function popcount32(x) {
    x >>>= 0;
    x -= (x >>> 1) & 0x55555555;
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function isReflexive() {
    for (let i = 0; i < state.n; i++) if (!getBit(i, i)) return false;
    return true;
  }

  function isIrreflexive() {
    for (let i = 0; i < state.n; i++) if (getBit(i, i)) return false;
    return true;
  }

  function isSymmetric() {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (getBit(i, j) && !getBit(j, i)) return false;
      }
    }
    return true;
  }

  function isAntisymmetric() {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j && getBit(i, j) && getBit(j, i)) return false;
      }
    }
    return true;
  }

  function isTransitive() {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!getBit(i, j)) continue;
        const rowJ = state.rows[j];
        for (let k = 0; k < n; k++) {
          if (((rowJ >>> k) & 1) === 1 && !getBit(i, k)) return false;
        }
      }
    }
    return true;
  }

  function isTotal() {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!getBit(i, j) && !getBit(j, i)) return false;
      }
    }
    return true;
  }

  function hasDirectedCycle() {
    const n = state.n;
    const color = new Array(n).fill(0); // 0 unvisited, 1 visiting, 2 done

    function dfs(v) {
      color[v] = 1;
      const row = state.rows[v];
      for (let u = 0; u < n; u++) {
        if (((row >>> u) & 1) === 0) continue;
        if (color[u] === 1) return true;
        if (color[u] === 0 && dfs(u)) return true;
      }
      color[v] = 2;
      return false;
    }

    for (let i = 0; i < n; i++) {
      if (color[i] === 0 && dfs(i)) return true;
    }
    return false;
  }

  function isAcyclic() {
    return !hasDirectedCycle();
  }

  function isPreorder() {
    return isReflexive() && isTransitive();
  }

  function isEquivalence() {
    return isReflexive() && isSymmetric() && isTransitive();
  }

  function isPartialOrder() {
    return isReflexive() && isAntisymmetric() && isTransitive();
  }

  function isLinearOrder() {
    return isPartialOrder() && isTotal();
  }

  const SENTENCES = [
    {
      id: "edges",
      name: "Edge count",
      text: () => `There are ${countEdges()} true pairs in R.`,
      truthy: () => countEdges() > 0,
      neutral: true,
    },
    {
      id: "reflexive",
      name: "Reflexive",
      text: "For every a, R(a,a) is true.",
      truthy: isReflexive,
    },
    {
      id: "irreflexive",
      name: "Irreflexive",
      text: "For every a, R(a,a) is false.",
      truthy: isIrreflexive,
    },
    {
      id: "symmetric",
      name: "Symmetric",
      text: "For all a and b, if R(a,b) then R(b,a).",
      truthy: isSymmetric,
    },
    {
      id: "antisymmetric",
      name: "Antisymmetric",
      text: "For all a and b, if R(a,b) and R(b,a) then a equals b.",
      truthy: isAntisymmetric,
    },
    {
      id: "transitive",
      name: "Transitive",
      text: "For all a,b,c, if R(a,b) and R(b,c) then R(a,c).",
      truthy: isTransitive,
    },
    {
      id: "total",
      name: "Total",
      text: "For any two distinct elements a and b, at least one of R(a,b) or R(b,a) holds.",
      truthy: isTotal,
    },
    {
      id: "acyclic",
      name: "Acyclic",
      text: "There is no directed cycle a0 R a1 R ... R a0.",
      truthy: isAcyclic,
    },
    {
      id: "preorder",
      name: "Preorder",
      text: "Reflexive and transitive.",
      truthy: isPreorder,
    },
    {
      id: "equiv",
      name: "Equivalence relation",
      text: "Reflexive, symmetric, and transitive.",
      truthy: isEquivalence,
    },
    {
      id: "po",
      name: "Partial order",
      text: "Reflexive, antisymmetric, and transitive.",
      truthy: isPartialOrder,
    },
    {
      id: "lo",
      name: "Linear order",
      text: "A partial order, and also total.",
      truthy: isLinearOrder,
    },
  ];

  /** @type {Map<string, HTMLLIElement>} */
  const sentenceNodes = new Map();

  function buildSentences() {
    sentencesEl.innerHTML = "";
    sentenceNodes.clear();

    for (const s of SENTENCES) {
      const li = document.createElement("li");
      li.className = "sentence";

      const dot = document.createElement("div");
      dot.className = "dot";
      dot.setAttribute("aria-hidden", "true");

      const wrap = document.createElement("div");
      const name = document.createElement("p");
      name.className = "sentence__name";
      name.textContent = s.name;

      const text = document.createElement("p");
      text.className = "sentence__text";
      text.textContent = typeof s.text === "function" ? s.text() : s.text;
      text.dataset.sentenceText = s.id;

      wrap.appendChild(name);
      wrap.appendChild(text);

      li.appendChild(dot);
      li.appendChild(wrap);
      sentencesEl.appendChild(li);
      sentenceNodes.set(s.id, li);
    }
  }

  function updateSentences() {
    for (const s of SENTENCES) {
      const li = sentenceNodes.get(s.id);
      if (!li) continue;

      const truth = Boolean(s.truthy());
      li.classList.toggle("sentence--true", truth && !s.neutral);
      li.classList.toggle("sentence--false", !truth && !s.neutral);

      const p = li.querySelector(`[data-sentence-text="${cssEscape(s.id)}"]`);
      if (p) p.textContent = typeof s.text === "function" ? s.text() : s.text;

      const aria = s.neutral ? (truth ? "note" : "note") : truth ? "true" : "false";
      li.setAttribute("aria-label", `${s.name}, ${aria}`);
    }
  }

  function cssEscape(str) {
    if (window.CSS?.escape) return window.CSS.escape(str);
    return String(str).replace(/[^a-zA-Z0-9_-]/g, "_");
  }

  function buildMatrix() {
    matrixEl.innerHTML = "";
    cellButtons = [];

    const n = state.n;
    const grid = document.createElement("div");
    grid.className = "matrix__grid";
    grid.style.gridTemplateColumns = `repeat(${n + 1}, 34px)`;

    const blank = document.createElement("div");
    blank.className = "hdr";
    blank.setAttribute("aria-hidden", "true");
    grid.appendChild(blank);

    for (let j = 0; j < n; j++) {
      const h = document.createElement("div");
      h.className = "hdr";
      h.textContent = labelOf(j);
      h.title = `Column ${labelOf(j)} (b)`;
      grid.appendChild(h);
    }

    for (let i = 0; i < n; i++) {
      const rowHdr = document.createElement("div");
      rowHdr.className = "hdr";
      rowHdr.textContent = labelOf(i);
      rowHdr.title = `Row ${labelOf(i)} (a)`;
      grid.appendChild(rowHdr);

      const rowBtns = [];
      for (let j = 0; j < n; j++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cell";
        if (i === j) b.classList.add("cell--diag");
        b.setAttribute("role", "gridcell");
        b.setAttribute("aria-label", `R(${labelOf(i)},${labelOf(j)})`);
        b.addEventListener("click", () => {
          toggleBit(i, j);
          save();
          refresh("matrix");
        });
        rowBtns.push(b);
        grid.appendChild(b);
      }
      cellButtons.push(rowBtns);
    }

    matrixEl.appendChild(grid);
  }

  function updateMatrix() {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const on = getBit(i, j);
        const b = cellButtons[i]?.[j];
        if (!b) continue;
        b.classList.toggle("cell--on", on);
        b.textContent = on ? "1" : "";
        b.setAttribute("aria-pressed", on ? "true" : "false");
      }
    }
  }

  function showMsg(text, ms = 1600) {
    msgEl.textContent = text;
    if (ms > 0) {
      window.clearTimeout(showMsg._t);
      showMsg._t = window.setTimeout(() => {
        msgEl.textContent = "";
      }, ms);
    }
  }
  showMsg._t = 0;

  function encodeSnapshot(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    return `ts1:${b64}`;
  }

  function decodeSnapshot(text) {
    const t = String(text).trim();
    const raw = t.startsWith("ts1:") ? t.slice(4) : t;
    if (!raw) throw new Error("Empty snapshot.");
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((raw.length + 3) % 4);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const obj = JSON.parse(json);
    if (!obj || typeof obj !== "object") throw new Error("Bad snapshot.");
    const n = clampInt(obj.n, 1, MAX_N);
    const rows = Array.isArray(obj.rows) ? obj.rows.map((x) => clampInt(x, 0, 0x7fffffff)) : null;
    if (!rows || rows.length !== n) throw new Error("Bad snapshot.");
    const m = maskFor(n);
    for (let i = 0; i < n; i++) rows[i] &= m;
    return { n, rows };
  }

  function save() {
    try {
      const snap = { n: state.n, rows: state.rows };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // ignore
    }
  }

  function loadSaved() {
    try {
      const txt = localStorage.getItem(STORAGE_KEY);
      if (!txt) return false;
      const obj = JSON.parse(txt);
      if (!obj || typeof obj !== "object") return false;
      const n = clampInt(obj.n, 1, MAX_N);
      const rows = Array.isArray(obj.rows) ? obj.rows.map((x) => clampInt(x, 0, 0x7fffffff)) : null;
      if (!rows || rows.length !== n) return false;
      const m = maskFor(n);
      for (let i = 0; i < n; i++) rows[i] &= m;
      state = { n, rows };
      return true;
    } catch {
      return false;
    }
  }

  // Canvas graph
  const ctx = canvas.getContext("2d", { alpha: true });
  let dpr = 1;
  let raf = 0;
  let lastT = 0;

  /** @type {{x:number,y:number,vx:number,vy:number}[]} */
  let nodes = [];

  function initNodes() {
    const n = state.n;
    nodes = [];
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 400;
    const r = Math.min(w, h) * 0.32;
    const cx = w * 0.5;
    const cy = h * 0.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      nodes.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        vx: 0,
        vy: 0,
      });
    }
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(10, Math.floor(rect.width * dpr));
    const h = Math.max(10, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      initNodes();
      drawOnce();
    }
  }

  function step(dt) {
    const n = state.n;
    if (nodes.length !== n) initNodes();

    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    const centerX = w * 0.5;
    const centerY = h * 0.5;

    const repulseK = 900;
    const springK = 0.08;
    const targetLen = Math.max(56, Math.min(w, h) * 0.22);
    const damping = 0.9;
    const pullToCenter = 0.02;

    for (let i = 0; i < n; i++) {
      let fx = (centerX - nodes[i].x) * pullToCenter;
      let fy = (centerY - nodes[i].y) * pullToCenter;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const d2 = dx * dx + dy * dy + 0.01;
        const f = repulseK / d2;
        fx += (dx / Math.sqrt(d2)) * f;
        fy += (dy / Math.sqrt(d2)) * f;
      }

      nodes[i].vx = (nodes[i].vx + fx * dt) * damping;
      nodes[i].vy = (nodes[i].vy + fy * dt) * damping;
    }

    // Springs for edges, treat edge as present if either direction holds
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const linked = getBit(i, j) || getBit(j, i);
        if (!linked) continue;
        const dx = nodes[j].x - nodes[i].x;
        const dy = nodes[j].y - nodes[i].y;
        const dist = Math.sqrt(dx * dx + dy * dy) + 0.001;
        const stretch = dist - targetLen;
        const f = springK * stretch;
        const ux = dx / dist;
        const uy = dy / dist;
        nodes[i].vx += ux * f * dt;
        nodes[i].vy += uy * f * dt;
        nodes[j].vx -= ux * f * dt;
        nodes[j].vy -= uy * f * dt;
      }
    }

    // Integrate and keep inside
    const pad = 26;
    for (let i = 0; i < n; i++) {
      nodes[i].x += nodes[i].vx * dt;
      nodes[i].y += nodes[i].vy * dt;
      nodes[i].x = Math.max(pad, Math.min(w - pad, nodes[i].x));
      nodes[i].y = Math.max(pad, Math.min(h - pad, nodes[i].y));
    }
  }

  function drawOnce() {
    resizeCanvas();
    draw();
  }

  function draw() {
    const n = state.n;
    const w = canvas.width;
    const h = canvas.height;
    const s = dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(s, 0, 0, s, 0, 0);

    // Soft grid
    const W = w / s;
    const H = h / s;
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    for (let x = 24; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 24; y < H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Edges
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!getBit(i, j)) continue;
        if (i === j) {
          drawSelfLoop(i);
          continue;
        }
        drawArrow(i, j);
      }
    }

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      const r = 11;
      const glow = 18;
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glow);
      grad.addColorStop(0, "rgba(138,242,255,0.22)");
      grad.addColorStop(1, "rgba(138,242,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glow, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (labelsChk.checked) {
        ctx.fillStyle = "rgba(11,15,26,0.92)";
        ctx.font = `600 12px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(labelOf(i), p.x, p.y + 0.5);
      }
    }
  }

  function drawArrow(i, j) {
    const a = nodes[i];
    const b = nodes[j];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy) + 0.001;
    const ux = dx / dist;
    const uy = dy / dist;

    const nodeR = 12.5;
    const startX = a.x + ux * nodeR;
    const startY = a.y + uy * nodeR;
    const endX = b.x - ux * nodeR;
    const endY = b.y - uy * nodeR;

    const linkedBack = getBit(j, i);
    const alpha = linkedBack ? 0.6 : 0.42;
    ctx.strokeStyle = `rgba(138,242,255,${alpha})`;
    ctx.lineWidth = linkedBack ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    const ah = 8;
    const aw = 5.5;
    const tx = endX;
    const ty = endY;
    const lx = tx - ux * ah - uy * aw;
    const ly = ty - uy * ah + ux * aw;
    const rx = tx - ux * ah + uy * aw;
    const ry = ty - uy * ah - ux * aw;
    ctx.fillStyle = `rgba(195,255,138,${linkedBack ? 0.62 : 0.5})`;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(lx, ly);
    ctx.lineTo(rx, ry);
    ctx.closePath();
    ctx.fill();
  }

  function drawSelfLoop(i) {
    const p = nodes[i];
    const r = 12;
    const loopR = 14;
    ctx.strokeStyle = "rgba(195,255,138,0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x + r * 0.8, p.y - r * 0.8, loopR, Math.PI * 0.15, Math.PI * 1.55);
    ctx.stroke();

    // arrow head
    const a = Math.PI * 1.55;
    const cx = p.x + r * 0.8;
    const cy = p.y - r * 0.8;
    const tx = cx + Math.cos(a) * loopR;
    const ty = cy + Math.sin(a) * loopR;
    const ux = -Math.sin(a);
    const uy = Math.cos(a);
    const ah = 7;
    const aw = 5;
    ctx.fillStyle = "rgba(195,255,138,0.62)";
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - ux * ah - uy * aw, ty - uy * ah + ux * aw);
    ctx.lineTo(tx - ux * ah + uy * aw, ty - uy * ah - ux * aw);
    ctx.closePath();
    ctx.fill();
  }

  function tick(t) {
    const on = animateChk.checked;
    if (!on) {
      raf = 0;
      lastT = 0;
      return;
    }
    if (!lastT) lastT = t;
    const dt = Math.min(0.034, (t - lastT) / 1000);
    lastT = t;
    step(dt * 60);
    draw();
    raf = requestAnimationFrame(tick);
  }

  function ensureAnim() {
    if (animateChk.checked && !raf) {
      raf = requestAnimationFrame(tick);
    } else if (!animateChk.checked && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      lastT = 0;
      drawOnce();
    }
  }

  function refresh(reason) {
    updateMatrix();
    updateSentences();
    if (reason === "size") initNodes();
    if (!animateChk.checked) drawOnce();
  }

  // Events
  sizeRange.addEventListener("input", () => {
    const n = clampInt(Number(sizeRange.value), 1, MAX_N);
    sizeOut.value = String(n);
  });

  sizeRange.addEventListener("change", () => {
    const n = clampInt(Number(sizeRange.value), 1, MAX_N);
    resizeUniverse(n);
    save();
    buildMatrix();
    refresh("size");
  });

  densityRange.addEventListener("input", () => {
    const d = clampInt(Number(densityRange.value), 0, 100);
    densityOut.value = `${d}%`;
  });

  clearBtn.addEventListener("click", () => {
    clearRelation();
    save();
    refresh("matrix");
    showMsg("Cleared.");
  });

  randomBtn.addEventListener("click", () => {
    const d = clampInt(Number(densityRange.value), 0, 100);
    randomizeRelation(d);
    save();
    refresh("matrix");
    showMsg("Randomized.");
  });

  shareBtn.addEventListener("click", async () => {
    const snap = encodeSnapshot({ n: state.n, rows: state.rows });
    snapshotBox.value = snap;
    try {
      await navigator.clipboard.writeText(snap);
      showMsg("Copied snapshot.");
    } catch {
      snapshotBox.focus();
      snapshotBox.select();
      showMsg("Snapshot is in the box.");
    }
  });

  loadBtn.addEventListener("click", () => {
    try {
      const next = decodeSnapshot(snapshotBox.value);
      state = next;
      sizeRange.value = String(state.n);
      sizeOut.value = String(state.n);
      save();
      buildMatrix();
      refresh("size");
      showMsg("Loaded.");
    } catch (e) {
      showMsg(e?.message ? String(e.message) : "Could not load.", 2200);
    }
  });

  animateChk.addEventListener("change", () => {
    ensureAnim();
  });

  labelsChk.addEventListener("change", () => {
    if (!animateChk.checked) drawOnce();
  });

  window.addEventListener("resize", () => {
    drawOnce();
  });

  // Init
  buildSentences();
  loadSaved();
  sizeRange.value = String(state.n);
  sizeOut.value = String(state.n);
  densityOut.value = `${clampInt(Number(densityRange.value), 0, 100)}%`;
  buildMatrix();
  refresh("size");
  ensureAnim();
})();

