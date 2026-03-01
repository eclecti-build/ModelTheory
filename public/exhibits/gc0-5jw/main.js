(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = /** @type {any} */ (document.getElementById("c"));
  const ctx = canvas.getContext("2d", { alpha: false });

  const sizeEl = /** @type {HTMLInputElement} */ (document.getElementById("size"));
  const sizeValEl = /** @type {HTMLElement} */ (document.getElementById("sizeVal"));
  const densityEl = /** @type {HTMLInputElement} */ (document.getElementById("density"));
  const densityValEl = /** @type {HTMLElement} */ (document.getElementById("densityVal"));
  const modeEl = /** @type {HTMLSelectElement} */ (document.getElementById("mode"));
  const newEl = /** @type {HTMLButtonElement} */ (document.getElementById("new"));
  const clearEl = /** @type {HTMLButtonElement} */ (document.getElementById("clear"));
  const soundEl = /** @type {HTMLInputElement} */ (document.getElementById("sound"));
  const pillEl = /** @type {HTMLElement} */ (document.getElementById("pill"));
  const countsEl = /** @type {HTMLElement} */ (document.getElementById("counts"));

  const DPR_MAX = 2.5;
  const TAU = Math.PI * 2;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, min, maxInclusive) {
    return Math.floor(rng() * (maxInclusive - min + 1)) + min;
  }

  function shuffle(rng, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function makeAdjacency(rng, n, p) {
    /** @type {boolean[][]} */
    const A = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p;
        A[i][j] = e;
        A[j][i] = e;
      }
    }
    return A;
  }

  function permuteAdjacency(A, perm) {
    const n = perm.length;
    /** @type {boolean[][]} */
    const B = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        B[i][j] = A[perm[i]][perm[j]];
      }
    }
    return B;
  }

  function makePoints(rng, n, cx, cy, radius, jitter) {
    /** @type {{x:number,y:number,vx:number,vy:number}[]} */
    const pts = [];
    const rot = rng() * TAU;
    for (let i = 0; i < n; i++) {
      const t = rot + (i / n) * TAU;
      const r = radius * lerp(0.72, 1.0, rng());
      const x = cx + Math.cos(t) * r + (rng() * 2 - 1) * jitter;
      const y = cy + Math.sin(t) * r + (rng() * 2 - 1) * jitter;
      pts.push({ x, y, vx: 0, vy: 0 });
    }
    return pts;
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function nearestNode(nodes, x, y, maxR) {
    let best = -1;
    let bestD = maxR * maxR;
    for (let i = 0; i < nodes.length; i++) {
      const d = dist2(nodes[i].x, nodes[i].y, x, y);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Audio */
  let ac = /** @type {AudioContext | null} */ (null);
  let master = /** @type {GainNode | null} */ (null);
  let lastBlipAt = 0;
  function audioInit() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = 0.25;
    master.connect(ac.destination);
  }

  function blip(kind) {
    if (!soundEl.checked) return;
    const now = performance.now();
    if (now - lastBlipAt < 35) return;
    lastBlipAt = now;
    audioInit();
    if (!ac || !master) return;

    const t0 = ac.currentTime;
    const g = ac.createGain();
    g.gain.value = 0;
    g.connect(master);

    const freqs =
      kind === "ok"
        ? [220, 330, 440]
        : kind === "select"
          ? [392]
          : [196, 233, 277];

    for (const f of freqs) {
      const o = ac.createOscillator();
      o.type = kind === "bad" ? "sawtooth" : "sine";
      o.frequency.setValueAtTime(f, t0);
      o.connect(g);
      o.start(t0);
      o.stop(t0 + 0.11);
    }

    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(kind === "bad" ? 0.18 : 0.14, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.11);
  }

  /** State */
  const state = {
    n: Number(sizeEl.value),
    p: Number(densityEl.value),
    mode: modeEl.value,
    seed: 0,
    seedRng: mulberry32(1),
    A: /** @type {boolean[][]} */ ([]),
    B: /** @type {boolean[][]} */ ([]),
    left: /** @type {{x:number,y:number,vx:number,vy:number}[]} */ ([]),
    right: /** @type {{x:number,y:number,vx:number,vy:number}[]} */ ([]),
    mappingL2R: /** @type {(number | null)[]} */ ([]),
    mappingR2L: /** @type {(number | null)[]} */ ([]),
    selectedL: /** @type {number | null} */ (null),
    selectedR: /** @type {number | null} */ (null),
    conflicts: /** @type {Set<number>} */ (new Set()),
    lastTouch: 0,
  };

  function resetGraph() {
    state.n = Number(sizeEl.value);
    state.p = Number(densityEl.value);
    state.mode = modeEl.value;

    const now = Date.now();
    const mix = (now ^ ((now / 1000) | 0) ^ randInt(state.seedRng, 0, 1_000_000_000)) >>> 0;
    state.seed = mix;
    const rng = mulberry32(state.seed);

    const n = state.n;
    const p = state.p;

    state.A = makeAdjacency(rng, n, p);
    if (state.mode === "iso") {
      const perm = shuffle(rng, Array.from({ length: n }, (_, i) => i));
      state.B = permuteAdjacency(state.A, perm);
    } else {
      state.B = makeAdjacency(rng, n, p);
    }

    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;
    const pad = Math.max(26, Math.min(w, h) * 0.05);

    const leftCx = w * 0.25;
    const rightCx = w * 0.75;
    const cy = h * 0.56;

    const radius = Math.min(w * 0.18, h * 0.3);
    const jitter = Math.min(22, Math.min(w, h) * 0.03);
    state.left = makePoints(rng, n, leftCx, cy, radius, jitter);
    state.right = makePoints(rng, n, rightCx, cy, radius, jitter);

    for (const pts of [state.left, state.right]) {
      for (const pt of pts) {
        pt.x = clamp(pt.x, pad, w - pad);
        pt.y = clamp(pt.y, pad + 44, h - pad);
      }
    }

    state.mappingL2R = Array.from({ length: n }, () => null);
    state.mappingR2L = Array.from({ length: n }, () => null);
    state.selectedL = null;
    state.selectedR = null;
    state.conflicts = new Set();

    validateAndUpdateUI();
  }

  function clearMapping() {
    const n = state.n;
    state.mappingL2R = Array.from({ length: n }, () => null);
    state.mappingR2L = Array.from({ length: n }, () => null);
    state.selectedL = null;
    state.selectedR = null;
    state.conflicts = new Set();
    validateAndUpdateUI();
  }

  function validateMapping() {
    /** @type {Set<number>} */
    const badLeft = new Set();
    const n = state.n;
    const A = state.A;
    const B = state.B;
    const map = state.mappingL2R;

    const mappedLeft = [];
    for (let i = 0; i < n; i++) {
      if (map[i] !== null) mappedLeft.push(i);
    }

    for (let ai = 0; ai < mappedLeft.length; ai++) {
      const u = mappedLeft[ai];
      const u2 = /** @type {number} */ (map[u]);
      for (let bi = ai + 1; bi < mappedLeft.length; bi++) {
        const v = mappedLeft[bi];
        const v2 = /** @type {number} */ (map[v]);
        if (A[u][v] !== B[u2][v2]) {
          badLeft.add(u);
          badLeft.add(v);
        }
      }
    }
    return badLeft;
  }

  function validateAndUpdateUI() {
    state.conflicts = validateMapping();
    const mappedCount = state.mappingL2R.reduce((acc, x) => acc + (x === null ? 0 : 1), 0);
    countsEl.textContent = `${mappedCount} mapped`;

    if (state.conflicts.size > 0) {
      pillEl.textContent = "Conflict";
      pillEl.setAttribute("data-state", "bad");
    } else {
      pillEl.textContent = "Consistent";
      pillEl.removeAttribute("data-state");
    }
  }

  function resize() {
    const dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawBackground(w, h, t) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#060715");
    g.addColorStop(0.55, "#070a1a");
    g.addColorStop(1, "#050611");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.56;
    const pulse = 0.18 + 0.1 * Math.sin(t * 0.0006);
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.62);
    rg.addColorStop(0, `rgba(154,176,255,${pulse})`);
    rg.addColorStop(0.4, "rgba(154,176,255,0.06)");
    rg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  function drawEdges(nodes, A, alpha, color, lineW) {
    const n = nodes.length;
    ctx.lineWidth = lineW;
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!A[i][j]) continue;
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(nodes[j].x, nodes[j].y);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawNodes(nodes, side, t) {
    const n = nodes.length;
    const r = Math.max(10, Math.min(16, Math.min(canvas.clientWidth, canvas.clientHeight) * 0.018));
    for (let i = 0; i < n; i++) {
      const pt = nodes[i];
      const selected = side === "L" ? state.selectedL === i : state.selectedR === i;
      const mapped =
        side === "L" ? state.mappingL2R[i] !== null : state.mappingR2L[i] !== null;
      const conflict = side === "L" ? state.conflicts.has(i) : false;

      const wig = 0.6 * Math.sin(t * 0.003 + i * 1.7);
      const rr = r + (selected ? 2.3 : 0) + (mapped ? 0.8 : 0) + wig * 0.35;

      const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, rr * 2.2);
      if (conflict) {
        glow.addColorStop(0, "rgba(255,106,147,0.35)");
        glow.addColorStop(0.6, "rgba(255,106,147,0.10)");
        glow.addColorStop(1, "rgba(255,106,147,0)");
      } else {
        glow.addColorStop(0, selected ? "rgba(238,240,255,0.35)" : "rgba(154,176,255,0.28)");
        glow.addColorStop(0.6, selected ? "rgba(238,240,255,0.10)" : "rgba(154,176,255,0.08)");
        glow.addColorStop(1, "rgba(154,176,255,0)");
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rr * 2.0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = conflict ? "#ff6a93" : selected ? "#eef0ff" : "#9ab0ff";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rr, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rr, 0, TAU);
      ctx.stroke();

      ctx.fillStyle = "rgba(7,8,21,0.9)";
      ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), pt.x, pt.y + 0.3);
    }
  }

  function drawMapping(t) {
    const n = state.n;
    const L = state.left;
    const R = state.right;
    for (let i = 0; i < n; i++) {
      const j = state.mappingL2R[i];
      if (j === null) continue;
      const a = L[i];
      const b = R[j];

      const ok = !state.conflicts.has(i);
      const base = ok ? [154, 176, 255] : [255, 106, 147];
      const pulse = 0.35 + 0.25 * Math.sin(t * 0.002 + i * 1.2);
      const alpha = ok ? 0.62 + 0.18 * pulse : 0.74 + 0.18 * pulse;
      ctx.strokeStyle = `rgba(${base[0]},${base[1]},${base[2]},${alpha})`;
      ctx.lineWidth = ok ? 2.25 : 2.75;

      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const bend = (ok ? 1 : -1) * (18 + 10 * Math.sin(t * 0.001 + i));

      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my + bend, b.x, b.y);
      ctx.stroke();
    }
  }

  function stepPhysics(nodes, w, h, dt) {
    const n = nodes.length;
    const pad = Math.max(20, Math.min(w, h) * 0.06);
    const k = 1100;
    const damping = 0.86;

    for (let i = 0; i < n; i++) {
      let fx = 0;
      let fy = 0;
      const a = nodes[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = nodes[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 40;
        const inv = 1 / d2;
        const s = k * inv;
        fx += dx * s;
        fy += dy * s;
      }

      const centerPull = 0.012;
      fx += (w * 0.5 - a.x) * centerPull;
      fy += (h * 0.56 - a.y) * centerPull;

      a.vx = (a.vx + fx * dt) * damping;
      a.vy = (a.vy + fy * dt) * damping;
    }

    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.x = clamp(a.x, pad, w - pad);
      a.y = clamp(a.y, pad + 46, h - pad);
    }
  }

  function canvasPointFromEvent(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left);
    const y = (ev.clientY - r.top);
    return { x, y, w: r.width, h: r.height };
  }

  function onPointerDown(ev) {
    state.lastTouch = performance.now();
    if (ac && ac.state === "suspended") ac.resume();

    const pt = canvasPointFromEvent(ev);
    const x = pt.x;
    const y = pt.y;
    const w = pt.w;
    const h = pt.h;

    const nodeR = Math.max(12, Math.min(18, Math.min(w, h) * 0.02));
    const lHit = nearestNode(state.left, x, y, nodeR * 1.35);
    const rHit = nearestNode(state.right, x, y, nodeR * 1.35);

    if (lHit !== -1 && rHit !== -1) {
      // Pick the closer one if the user clicks near the center.
      const dl = dist2(state.left[lHit].x, state.left[lHit].y, x, y);
      const dr = dist2(state.right[rHit].x, state.right[rHit].y, x, y);
      if (dl <= dr) {
        pickLeft(lHit);
      } else {
        pickRight(rHit);
      }
      return;
    }
    if (lHit !== -1) {
      pickLeft(lHit);
      return;
    }
    if (rHit !== -1) {
      pickRight(rHit);
      return;
    }

    state.selectedL = null;
    state.selectedR = null;
  }

  function removeMappingForLeft(i) {
    const j = state.mappingL2R[i];
    if (j === null) return;
    state.mappingL2R[i] = null;
    state.mappingR2L[j] = null;
  }

  function removeMappingForRight(j) {
    const i = state.mappingR2L[j];
    if (i === null) return;
    state.mappingR2L[j] = null;
    state.mappingL2R[i] = null;
  }

  function setPair(i, j) {
    removeMappingForLeft(i);
    removeMappingForRight(j);
    state.mappingL2R[i] = j;
    state.mappingR2L[j] = i;
  }

  function pickLeft(i) {
    state.selectedL = i;
    blip("select");
    const j = state.selectedR;
    if (j !== null) {
      setPair(i, j);
      state.selectedL = null;
      state.selectedR = null;
      validateAndUpdateUI();
      blip(state.conflicts.size ? "bad" : "ok");
    }
  }

  function pickRight(j) {
    state.selectedR = j;
    blip("select");
    const i = state.selectedL;
    if (i !== null) {
      setPair(i, j);
      state.selectedL = null;
      state.selectedR = null;
      validateAndUpdateUI();
      blip(state.conflicts.size ? "bad" : "ok");
    }
  }

  function onKeyDown(ev) {
    if (ev.key === "Escape") {
      state.selectedL = null;
      state.selectedR = null;
    }
  }

  function tick(t) {
    resize();
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 600;

    drawBackground(w, h, t);

    const dt = 1 / 60;
    stepPhysics(state.left, w, h, dt);
    stepPhysics(state.right, w, h, dt);

    const glowA = 0.24 + 0.08 * Math.sin(t * 0.0007);
    const glowB = 0.22 + 0.06 * Math.cos(t * 0.0008);
    drawEdges(state.left, state.A, glowA, "rgba(154,176,255,0.18)", 1.25);
    drawEdges(state.right, state.B, glowB, "rgba(154,176,255,0.18)", 1.25);

    drawMapping(t);

    const sep = w * 0.5;
    const grad = ctx.createLinearGradient(sep - 60, 0, sep + 60, 0);
    grad.addColorStop(0, "rgba(154,176,255,0)");
    grad.addColorStop(0.5, "rgba(154,176,255,0.16)");
    grad.addColorStop(1, "rgba(154,176,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(sep - 60, 0, 120, h);

    drawNodes(state.left, "L", t);
    drawNodes(state.right, "R", t);

    requestAnimationFrame(tick);
  }

  function wireUI() {
    function updateLabels() {
      sizeValEl.textContent = String(sizeEl.value);
      densityValEl.textContent = String(Number(densityEl.value).toFixed(2));
    }
    updateLabels();

    sizeEl.addEventListener("input", () => {
      updateLabels();
    });
    densityEl.addEventListener("input", () => {
      updateLabels();
    });
    modeEl.addEventListener("change", () => {});

    sizeEl.addEventListener("change", resetGraph);
    densityEl.addEventListener("change", resetGraph);
    modeEl.addEventListener("change", resetGraph);
    newEl.addEventListener("click", resetGraph);
    clearEl.addEventListener("click", () => {
      clearMapping();
      blip("select");
    });

    soundEl.addEventListener("change", () => {
      if (!soundEl.checked) return;
      audioInit();
      blip("select");
    });

    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", () => {});
  }

  function boot() {
    try {
      state.seedRng = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
      wireUI();
      resetGraph();
      requestAnimationFrame(tick);
    } catch (e) {
      const pre = document.createElement("pre");
      pre.style.whiteSpace = "pre-wrap";
      pre.style.padding = "16px";
      pre.style.background = "#070815";
      pre.style.color = "#eef0ff";
      pre.textContent = String(e && e.stack ? e.stack : e);
      document.body.innerHTML = "";
      document.body.appendChild(pre);
    }
  }

  boot();
})();
