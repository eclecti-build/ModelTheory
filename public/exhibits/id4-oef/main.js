(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const elN = $("statN");
  const elD = $("statD");
  const elS = $("statS");
  const elCard = $("card");
  const elFormula = $("cardFormula");
  const elValue = $("cardValue");
  const elHelp = $("help");
  const btnHelp = $("btnHelp");
  const btnClose = $("btnClose");

  const STORE_KEY = "mt:id4-oef:small-worlds:v1";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  const TAU = Math.PI * 2;
  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  const colors = {
    bg: "#070910",
    grid: "rgba(255,255,255,0.04)",
    edge: "rgba(124,242,211,0.16)",
    edgeHot: "rgba(124,242,211,0.32)",
    node: "rgba(255,255,255,0.92)",
    nodeFill: "rgba(154,167,255,0.10)",
    nodeHot: "rgba(154,167,255,0.40)",
    text: "rgba(255,255,255,0.85)",
    dim: "rgba(255,255,255,0.55)",
    ok: "rgba(139,255,182,0.92)",
    bad: "rgba(255,122,150,0.92)",
  };

  let W = 0;
  let H = 0;
  let dpr = 1;

  function resize() {
    dpr = DPR();
    W = Math.max(1, canvas.clientWidth | 0);
    H = Math.max(1, canvas.clientHeight | 0);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  const state = {
    nodes: [],
    density: 0.22,
    showHelp: false,
    sound: false,
    last: null,
  };

  function key(i, j) {
    return `${i},${j}`;
  }

  function countPossibleEdges(n) {
    return n * n;
  }

  function computeDensity(n, rel) {
    if (n === 0) return 0;
    return rel.size / countPossibleEdges(n);
  }

  let rel = new Set(); // of "i,j"

  function rebuildRelationAfterResize(oldN) {
    const n = state.nodes.length;
    if (n === oldN) return;
    const next = new Set();
    for (const k of rel) {
      const [a, b] = k.split(",").map((x) => parseInt(x, 10));
      if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= 0 && a < n && b < n) {
        next.add(key(a, b));
      }
    }
    rel = next;
  }

  function randomizeRelation() {
    const n = state.nodes.length;
    rel = new Set();
    if (n === 0) return;
    const p = state.density;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (Math.random() < p) rel.add(key(i, j));
      }
    }
  }

  function addNode(x, y) {
    const id = state.nodes.length;
    const r = 9 + Math.min(10, Math.max(0, id) * 0.08);
    state.nodes.push({
      x,
      y,
      vx: rnd(-0.4, 0.4),
      vy: rnd(-0.4, 0.4),
      r,
    });

    const n = state.nodes.length;
    const p = state.density;
    if (n > 1) {
      const me = n - 1;
      for (let j = 0; j < n; j++) {
        if (Math.random() < p) rel.add(key(me, j));
        if (Math.random() < p) rel.add(key(j, me));
      }
    } else {
      if (Math.random() < p) rel.add(key(0, 0));
    }

    audioPluck("add", id);
  }

  function removeLastNode() {
    if (state.nodes.length === 0) return;
    const oldN = state.nodes.length;
    state.nodes.pop();
    rebuildRelationAfterResize(oldN);
    audioPluck("drop", oldN - 1);
  }

  function clearWorld() {
    state.nodes = [];
    rel = new Set();
    state.last = null;
    elCard.hidden = true;
    audioPluck("clear", 0);
  }

  function centerSpawn() {
    const m = Math.min(W, H);
    return {
      x: W * 0.5 + rnd(-m * 0.15, m * 0.15),
      y: H * 0.55 + rnd(-m * 0.15, m * 0.15),
    };
  }

  function updateHud() {
    const n = state.nodes.length;
    elN.textContent = String(n);
    const d = computeDensity(n, rel);
    elD.textContent = `${Math.round(d * 100)}%`;
    elS.textContent = state.sound ? "on" : "off";
  }

  // ---------- formulas ----------

  const VARS = ["x", "y", "z"];

  function atomR(a, b) {
    return { t: "R", a, b };
  }
  function atomEq(a, b) {
    return { t: "=", a, b };
  }
  function Not(p) {
    return { t: "not", p };
  }
  function And(a, b) {
    return { t: "and", a, b };
  }
  function Or(a, b) {
    return { t: "or", a, b };
  }
  function Implies(a, b) {
    return { t: "imp", a, b };
  }
  function ForAll(v, p) {
    return { t: "all", v, p };
  }
  function Exists(v, p) {
    return { t: "ex", v, p };
  }

  function genAtom(scope) {
    const v1 = pick(scope);
    const v2 = pick(scope);
    if (Math.random() < 0.72) return atomR(v1, v2);
    return atomEq(v1, v2);
  }

  function genFormula(depth, scope) {
    if (scope.length === 0) {
      const v = pick(VARS);
      return (Math.random() < 0.5 ? ForAll : Exists)(v, genFormula(depth, [v]));
    }

    if (depth <= 0) {
      let a = genAtom(scope);
      if (Math.random() < 0.25) a = Not(a);
      return a;
    }

    const roll = Math.random();

    if (roll < 0.28) {
      const v = pick(VARS);
      const innerScope = scope.includes(v) ? scope : scope.concat([v]);
      return (Math.random() < 0.55 ? ForAll : Exists)(v, genFormula(depth - 1, innerScope));
    }

    if (roll < 0.55) {
      const a = genFormula(depth - 1, scope);
      const b = genFormula(depth - 1, scope);
      return (Math.random() < 0.5 ? And : Or)(a, b);
    }

    const a = genFormula(depth - 1, scope);
    const b = genFormula(depth - 1, scope);
    return (Math.random() < 0.5 ? Implies : Or)(a, b);
  }

  function formulaToString(p) {
    switch (p.t) {
      case "R":
        return `R(${p.a}, ${p.b})`;
      case "=":
        return `${p.a} = ${p.b}`;
      case "not": {
        const inner = formulaToString(p.p);
        return p.p.t === "R" || p.p.t === "=" ? `not ${inner}` : `not (${inner})`;
      }
      case "and":
        return `(${formulaToString(p.a)} and ${formulaToString(p.b)})`;
      case "or":
        return `(${formulaToString(p.a)} or ${formulaToString(p.b)})`;
      case "imp":
        return `(${formulaToString(p.a)} implies ${formulaToString(p.b)})`;
      case "all":
        return `forall ${p.v} (${formulaToString(p.p)})`;
      case "ex":
        return `exists ${p.v} (${formulaToString(p.p)})`;
      default:
        return "(unknown)";
    }
  }

  function evalFormula(p, env, n) {
    switch (p.t) {
      case "R": {
        const i = env[p.a];
        const j = env[p.b];
        if (i == null || j == null) return false;
        return rel.has(key(i, j));
      }
      case "=": {
        const i = env[p.a];
        const j = env[p.b];
        if (i == null || j == null) return false;
        return i === j;
      }
      case "not":
        return !evalFormula(p.p, env, n);
      case "and":
        return evalFormula(p.a, env, n) && evalFormula(p.b, env, n);
      case "or":
        return evalFormula(p.a, env, n) || evalFormula(p.b, env, n);
      case "imp":
        return !evalFormula(p.a, env, n) || evalFormula(p.b, env, n);
      case "all": {
        for (let i = 0; i < n; i++) {
          env[p.v] = i;
          if (!evalFormula(p.p, env, n)) return false;
        }
        return true;
      }
      case "ex": {
        for (let i = 0; i < n; i++) {
          env[p.v] = i;
          if (evalFormula(p.p, env, n)) return true;
        }
        return false;
      }
      default:
        return false;
    }
  }

  function askSentence() {
    const n = state.nodes.length;
    if (n === 0) {
      state.last = {
        text: "forall x (x = x)",
        value: true,
      };
      renderCard();
      audioChord(true);
      return;
    }

    const depth = n <= 4 ? 2 : n <= 10 ? 3 : 4;
    const startVar = pick(VARS);
    const base = genFormula(depth, [startVar]);
    const q = Math.random() < 0.5 ? ForAll(startVar, base) : Exists(startVar, base);
    const env = Object.create(null);
    const value = evalFormula(q, env, n);
    state.last = { text: formulaToString(q), value };
    renderCard();
    audioChord(value);
  }

  function renderCard() {
    if (!state.last) {
      elCard.hidden = true;
      return;
    }
    elCard.hidden = false;
    elFormula.textContent = state.last.text;
    elValue.textContent = state.last.value ? "true" : "false";
    elValue.style.color = state.last.value ? colors.ok : colors.bad;
  }

  // ---------- input ----------

  let pointer = { x: 0, y: 0, down: false };
  let dragging = null;
  let dragOffset = { x: 0, y: 0 };

  function toCanvasXY(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (W / r.width),
      y: (e.clientY - r.top) * (H / r.height),
    };
  }

  function hitNode(x, y) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < state.nodes.length; i++) {
      const p = state.nodes[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < p.r + 8 && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      const { x, y } = toCanvasXY(e);
      pointer = { x, y, down: true };
      const h = hitNode(x, y);
      if (h != null) {
        dragging = h;
        dragOffset.x = state.nodes[h].x - x;
        dragOffset.y = state.nodes[h].y - y;
      } else {
        addNode(x, y);
      }
      updateHud();
      scheduleSave();
      tryResumeAudio();
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      const { x, y } = toCanvasXY(e);
      pointer.x = x;
      pointer.y = y;
      if (dragging != null) {
        const p = state.nodes[dragging];
        p.x = x + dragOffset.x;
        p.y = y + dragOffset.y;
        p.vx *= 0.2;
        p.vy *= 0.2;
        scheduleSave();
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      pointer.down = false;
      dragging = null;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      scheduleSave();
    },
    { passive: true }
  );

  function toggleHelp(next) {
    state.showHelp = next != null ? !!next : !state.showHelp;
    elHelp.hidden = !state.showHelp;
    scheduleSave();
  }

  btnHelp.addEventListener("click", () => toggleHelp(true));
  btnClose.addEventListener("click", () => toggleHelp(false));
  elHelp.addEventListener("click", (e) => {
    if (e.target === elHelp) toggleHelp(false);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      askSentence();
      scheduleSave();
      return;
    }

    const k = e.key.toLowerCase();
    if (k === "r") {
      randomizeRelation();
      updateHud();
      scheduleSave();
      audioPluck("shuffle", 0);
    } else if (k === "c") {
      clearWorld();
      updateHud();
      scheduleSave();
    } else if (k === "s") {
      state.sound = !state.sound;
      if (!state.sound) stopAudio();
      updateHud();
      scheduleSave();
      tryResumeAudio();
    } else if (k === "h") {
      toggleHelp();
    } else if (k === "1") {
      state.density = 0.12;
      randomizeRelation();
      updateHud();
      scheduleSave();
      audioPluck("density", 1);
    } else if (k === "2") {
      state.density = 0.22;
      randomizeRelation();
      updateHud();
      scheduleSave();
      audioPluck("density", 2);
    } else if (k === "3") {
      state.density = 0.36;
      randomizeRelation();
      updateHud();
      scheduleSave();
      audioPluck("density", 3);
    } else if (k === "backspace") {
      e.preventDefault();
      const oldN = state.nodes.length;
      removeLastNode();
      rebuildRelationAfterResize(oldN);
      updateHud();
      scheduleSave();
    }
  });

  // ---------- simulation + rendering ----------

  function applyForces(dt) {
    const n = state.nodes.length;
    if (n === 0) return;

    const cx = W * 0.5;
    const cy = H * 0.58;
    const soft = Math.min(W, H);
    const kCenter = 0.0009;
    const friction = 0.985;

    for (let i = 0; i < n; i++) {
      const p = state.nodes[i];
      const dx = cx - p.x;
      const dy = cy - p.y;
      p.vx += dx * kCenter * dt;
      p.vy += dy * kCenter * dt;
    }

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = state.nodes[i];
        const b = state.nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy + 0.001;
        const d = Math.sqrt(d2);
        const minD = a.r + b.r + 18;
        const push = (minD - d) / minD;
        const repulse = push > 0 ? push * 0.85 : 18 / d2;
        const fx = (dx / d) * repulse * 0.9;
        const fy = (dy / d) * repulse * 0.9;
        a.vx -= fx * dt;
        a.vy -= fy * dt;
        b.vx += fx * dt;
        b.vy += fy * dt;
      }
    }

    for (let i = 0; i < n; i++) {
      const p = state.nodes[i];
      p.vx *= friction;
      p.vy *= friction;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const pad = 22;
      if (p.x < pad) {
        p.x = pad;
        p.vx *= -0.35;
      }
      if (p.x > W - pad) {
        p.x = W - pad;
        p.vx *= -0.35;
      }
      if (p.y < pad) {
        p.y = pad;
        p.vy *= -0.35;
      }
      if (p.y > H - pad) {
        p.y = H - pad;
        p.vy *= -0.35;
      }

      const vmax = soft * 0.0022;
      p.vx = clamp(p.vx, -vmax, vmax);
      p.vy = clamp(p.vy, -vmax, vmax);
    }
  }

  function drawGrid() {
    const step = 46;
    ctx.save();
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    const ox = ((Date.now() * 0.00002) % 1) * step;
    const oy = ((Date.now() * 0.00003) % 1) * step;
    for (let x = -step; x < W + step; x += step) {
      ctx.moveTo(x + ox, 0);
      ctx.lineTo(x + ox, H);
    }
    for (let y = -step; y < H + step; y += step) {
      ctx.moveTo(0, y + oy);
      ctx.lineTo(W, y + oy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawArrow(x1, y1, x2, y2, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy) + 0.0001;
    const ux = dx / d;
    const uy = dy / d;
    const back = 10;
    const tipX = x2 - ux * back;
    const tipY = y2 - uy * back;
    const wing = 7;
    const px = -uy;
    const py = ux;

    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - ux * 8 + px * wing, tipY - uy * 8 + py * wing);
    ctx.lineTo(tipX - ux * 8 - px * wing, tipY - uy * 8 - py * wing);
    ctx.closePath();
    ctx.fill();
  }

  function drawEdges(hoverIndex) {
    const n = state.nodes.length;
    if (n === 0 || rel.size === 0) return;

    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = colors.edge;
    ctx.fillStyle = colors.edgeHot;
    for (const k of rel) {
      const [a, b] = k.split(",").map((x) => parseInt(x, 10));
      if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0 || a >= n || b >= n) continue;
      const A = state.nodes[a];
      const B = state.nodes[b];

      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const d = Math.hypot(dx, dy) + 0.001;
      const ux = dx / d;
      const uy = dy / d;
      const x1 = A.x + ux * (A.r + 2);
      const y1 = A.y + uy * (A.r + 2);
      const x2 = B.x - ux * (B.r + 2);
      const y2 = B.y - uy * (B.r + 2);

      const hot = hoverIndex != null && (hoverIndex === a || hoverIndex === b);
      ctx.strokeStyle = hot ? colors.edgeHot : colors.edge;
      ctx.fillStyle = hot ? colors.edgeHot : colors.edge;
      drawArrow(x1, y1, x2, y2, hot ? 0.85 : 0.55);
    }
    ctx.restore();
  }

  function drawNodes(hoverIndex) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "12px ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial";
    for (let i = 0; i < state.nodes.length; i++) {
      const p = state.nodes[i];
      const hot = hoverIndex === i;

      ctx.beginPath();
      ctx.fillStyle = hot ? colors.nodeHot : colors.nodeFill;
      ctx.arc(p.x, p.y, p.r + 8, 0, TAU);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = colors.node;
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();

      ctx.fillStyle = colors.bg;
      ctx.globalAlpha = 0.95;
      ctx.fillText(String(i), p.x, p.y + 0.5);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawCaption(hoverIndex) {
    const n = state.nodes.length;
    ctx.save();
    ctx.fillStyle = colors.text;
    ctx.font = "12px ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";

    const lines = [];
    if (n === 0) {
      lines.push("Click to add elements.");
      lines.push("Then press Space.");
    } else {
      lines.push(`N = ${n}`);
      if (hoverIndex != null) lines.push(`hover: ${hoverIndex}`);
      lines.push("Space asks a sentence.");
    }

    let y = H - 16;
    for (let i = lines.length - 1; i >= 0; i--) {
      ctx.fillStyle = i === lines.length - 1 ? colors.dim : colors.text;
      ctx.fillText(lines[i], 16, y);
      y -= 16;
    }
    ctx.restore();
  }

  function frame(t) {
    const dt = 1;
    applyForces(dt);

    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, W, H);
    drawGrid();

    const hoverIndex = hitNode(pointer.x, pointer.y);
    drawEdges(hoverIndex);
    drawNodes(hoverIndex);
    drawCaption(hoverIndex);

    requestAnimationFrame(frame);
  }

  // ---------- persistence ----------

  let saveTimer = null;
  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      save();
    }, 500);
  }

  function save() {
    try {
      const n = state.nodes.length;
      const edges = [];
      for (const k of rel) {
        const [a, b] = k.split(",").map((x) => parseInt(x, 10));
        if (Number.isFinite(a) && Number.isFinite(b) && a >= 0 && b >= 0 && a < n && b < n) edges.push([a, b]);
      }
      const payload = {
        nodes: state.nodes.map((p) => ({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: p.r })),
        edges,
        density: state.density,
        showHelp: state.showHelp,
        sound: state.sound,
        last: state.last,
        ts: Date.now(),
      };
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const payload = JSON.parse(raw);
      if (!payload || typeof payload !== "object") return;
      if (Array.isArray(payload.nodes)) state.nodes = payload.nodes.map((p) => ({ ...p }));
      state.density = typeof payload.density === "number" ? clamp(payload.density, 0.02, 0.9) : state.density;
      state.showHelp = !!payload.showHelp;
      state.sound = !!payload.sound;
      state.last = payload.last && typeof payload.last === "object" ? payload.last : null;
      rel = new Set();
      const n = state.nodes.length;
      if (Array.isArray(payload.edges)) {
        for (const pair of payload.edges) {
          if (!Array.isArray(pair) || pair.length !== 2) continue;
          const a = pair[0] | 0;
          const b = pair[1] | 0;
          if (a >= 0 && b >= 0 && a < n && b < n) rel.add(key(a, b));
        }
      }
    } catch {
      // ignore
    }
  }

  load();
  toggleHelp(state.showHelp);
  updateHud();
  renderCard();

  if (state.nodes.length === 0) {
    const p = centerSpawn();
    addNode(p.x, p.y);
    const q = centerSpawn();
    addNode(q.x, q.y);
    randomizeRelation();
    scheduleSave();
    updateHud();
  }

  // ---------- audio ----------

  let ac = null;
  let master = null;
  let voices = new Set();

  function tryResumeAudio() {
    if (!state.sound) return;
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain();
        master.gain.value = 0.55;
        master.connect(ac.destination);
      } catch {
        state.sound = false;
        updateHud();
        return;
      }
    }
    if (ac && ac.state === "suspended") ac.resume().catch(() => {});
  }

  function stopAudio() {
    try {
      for (const v of voices) {
        try {
          v.osc.stop();
        } catch {
          // ignore
        }
      }
      voices.clear();
    } catch {
      // ignore
    }
  }

  function envGain(g, t0, a, d) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(a, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  }

  function noteFromIndex(i) {
    const base = 180;
    const steps = [0, 3, 5, 7, 10, 12];
    const s = steps[i % steps.length] + 12 * ((i / steps.length) | 0);
    return base * Math.pow(2, s / 12);
  }

  function audioPluck(kind, i) {
    if (!state.sound) return;
    tryResumeAudio();
    if (!ac || !master) return;
    const t = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    const f = noteFromIndex(i);
    osc.type = kind === "drop" ? "sine" : "triangle";
    osc.frequency.value = f * (kind === "shuffle" ? 1.3 : 1);
    g.connect(master);
    osc.connect(g);
    envGain(g, t, 0.24, kind === "clear" ? 0.18 : 0.12);
    osc.start(t);
    osc.stop(t + 0.22);
    voices.add({ osc, g });
    setTimeout(() => voices.clear(), 500);
  }

  function audioChord(ok) {
    if (!state.sound) return;
    tryResumeAudio();
    if (!ac || !master) return;

    const t = ac.currentTime;
    const g = ac.createGain();
    g.connect(master);
    g.gain.value = 0.0001;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);

    const root = 196;
    const chord = ok ? [0, 4, 7, 12] : [0, 3, 6, 10];
    for (let i = 0; i < chord.length; i++) {
      const osc = ac.createOscillator();
      osc.type = ok ? "sine" : "sawtooth";
      osc.frequency.value = root * Math.pow(2, chord[i] / 12) * (i === 3 ? 0.5 : 1);
      osc.connect(g);
      osc.start(t);
      osc.stop(t + 0.55);
    }
  }

  // ---------- start ----------

  requestAnimationFrame(frame);
})();
