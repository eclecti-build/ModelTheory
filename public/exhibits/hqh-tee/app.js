(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const elHelp = document.getElementById("help");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const btnSound = document.getElementById("btnSound");
  const btnReset = document.getElementById("btnReset");
  const btnBrew = document.getElementById("btnBrew");
  const btnScatter = document.getElementById("btnScatter");
  const modeLeaf = document.getElementById("modeLeaf");
  const modeLink = document.getElementById("modeLink");
  const modeHelp = document.getElementById("modeHelp");
  const hintLine = document.getElementById("hintLine");
  const notes = document.getElementById("notes");
  const stats = document.getElementById("stats");

  const state = {
    mode: /** @type {"leaf" | "link"} */ ("leaf"),
    nodes: /** @type {Array<{id:number,x:number,y:number,r:number,h:number,spin:number,seed:number,label:string, vx:number, vy:number}>} */ ([]),
    edges: /** @type {Array<{a:number,b:number, w:number, t:number}>} */ ([]),
    nextId: 1,
    drag: /** @type {null | {id:number, dx:number, dy:number}>} */ (null),
    linkFrom: /** @type {null | {id:number, x:number, y:number}>} */ (null),
    hoveredNodeId: /** @type {null | number} */ (null),
    hoveredEdgeIdx: /** @type {null | number} */ (null),
    selectedNodeId: /** @type {null | number} */ (null),
    selectedEdgeIdx: /** @type {null | number} */ (null),
    audioOn: false,
    audioCtx: /** @type {null | AudioContext} */ (null),
    lastT: performance.now(),
  };

  function setMode(mode) {
    state.mode = mode;
    const isLeaf = mode === "leaf";
    modeLeaf.classList.toggle("segBtnOn", isLeaf);
    modeLink.classList.toggle("segBtnOn", !isLeaf);
    modeHelp.textContent = isLeaf
      ? "Leaves mode: click empty space to add. Drag a leaf to move."
      : "Links mode: drag from one leaf to another to connect them. Click a link to select it.";
    hintLine.textContent = isLeaf
      ? "Click to drop a leaf."
      : "Drag from one leaf to another to link.";
    clearSelection();
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand(seed) {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  }

  function screenToWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function findNodeAt(x, y) {
    let best = null;
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const n = state.nodes[i];
      const dx = x - n.x;
      const dy = y - n.y;
      if (dx * dx + dy * dy <= n.r * n.r) return n;
      if (!best) best = n;
    }
    return null;
  }

  function pointSegDist2(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const apx = px - ax;
    const apy = py - ay;
    const ab2 = abx * abx + aby * aby;
    const t = ab2 === 0 ? 0 : clamp((apx * abx + apy * aby) / ab2, 0, 1);
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy;
  }

  function findEdgeAt(x, y) {
    const hitR = 10;
    let bestIdx = null;
    let bestD2 = Infinity;
    for (let i = 0; i < state.edges.length; i++) {
      const e = state.edges[i];
      const a = state.nodes.find((n) => n.id === e.a);
      const b = state.nodes.find((n) => n.id === e.b);
      if (!a || !b) continue;
      const d2 = pointSegDist2(x, y, a.x, a.y, b.x, b.y);
      if (d2 < hitR * hitR && d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function clearSelection() {
    state.selectedNodeId = null;
    state.selectedEdgeIdx = null;
  }

  function labelForIndex(i) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (i < alphabet.length) return alphabet[i];
    return `L${i + 1}`;
  }

  function addNode(x, y) {
    const rect = canvas.getBoundingClientRect();
    const rMin = Math.max(14, Math.min(22, Math.min(rect.width, rect.height) * 0.03));
    const rMax = rMin + 14;
    const seed = (Date.now() ^ (state.nextId * 2654435761)) >>> 0;
    const rr = rMin + rand(seed) * (rMax - rMin);
    const h = 110 + Math.floor(rand(seed + 2) * 160);
    const id = state.nextId++;
    const idx = state.nodes.length;
    state.nodes.push({
      id,
      x,
      y,
      r: rr,
      h,
      spin: rand(seed + 3) * Math.PI * 2,
      seed,
      label: labelForIndex(idx),
      vx: (rand(seed + 7) - 0.5) * 10,
      vy: (rand(seed + 8) - 0.5) * 10,
    });
    state.selectedNodeId = id;
    state.selectedEdgeIdx = null;
    ping(h, 0.03);
    updateText();
  }

  function hasEdge(a, b) {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    return state.edges.some((e) => Math.min(e.a, e.b) === lo && Math.max(e.a, e.b) === hi);
  }

  function addEdge(a, b) {
    if (a === b) return;
    if (hasEdge(a, b)) return;
    state.edges.push({ a, b, w: 0, t: performance.now() });
    state.selectedEdgeIdx = state.edges.length - 1;
    state.selectedNodeId = null;
    ping(220, 0.025);
    updateText();
  }

  function deleteSelected() {
    if (state.selectedNodeId != null) {
      const id = state.selectedNodeId;
      state.nodes = state.nodes.filter((n) => n.id !== id);
      state.edges = state.edges.filter((e) => e.a !== id && e.b !== id);
      state.selectedNodeId = null;
      relabelNodes();
      ping(350, 0.02);
      updateText();
      return;
    }
    if (state.selectedEdgeIdx != null) {
      const i = state.selectedEdgeIdx;
      if (i >= 0 && i < state.edges.length) {
        state.edges.splice(i, 1);
        state.selectedEdgeIdx = null;
        ping(330, 0.018);
        updateText();
      }
    }
  }

  function relabelNodes() {
    for (let i = 0; i < state.nodes.length; i++) {
      state.nodes[i].label = labelForIndex(i);
    }
  }

  function scatter() {
    const rect = canvas.getBoundingClientRect();
    const pad = 28;
    const w = rect.width;
    const h = rect.height;
    const seed0 = (Date.now() >>> 0) ^ 0xa5f1523d;
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const seed = (seed0 + i * 1337) >>> 0;
      n.x = pad + rand(seed) * Math.max(1, w - pad * 2);
      n.y = pad + rand(seed + 1) * Math.max(1, h - pad * 2);
      n.vx = (rand(seed + 2) - 0.5) * 20;
      n.vy = (rand(seed + 3) - 0.5) * 20;
    }
    ping(190, 0.02);
  }

  function resetAll() {
    state.nodes = [];
    state.edges = [];
    state.nextId = 1;
    clearSelection();
    state.drag = null;
    state.linkFrom = null;
    notes.textContent = "Start with a few leaves.";
    stats.textContent = "";
    updateText();
  }

  function updateText() {
    const n = state.nodes.length;
    const m = state.edges.length;
    const mode = state.mode === "leaf" ? "Leaves" : "Links";
    const sel =
      state.selectedNodeId != null
        ? `Selected leaf: ${nodeById(state.selectedNodeId)?.label || "?"}`
        : state.selectedEdgeIdx != null
          ? "Selected link"
          : "Nothing selected";
    const hint =
      state.mode === "leaf"
        ? n === 0
          ? "Click to drop a leaf."
          : "Add more leaves, or switch to Links."
        : m === 0
          ? "Drag from one leaf to another to link."
          : "Brew notes when you like.";
    hintLine.textContent = `${mode} mode. ${hint} ${sel}.`;
  }

  function nodeById(id) {
    return state.nodes.find((n) => n.id === id) || null;
  }

  function neighbors() {
    /** @type {Map<number, number[]>} */
    const adj = new Map();
    for (const n of state.nodes) adj.set(n.id, []);
    for (const e of state.edges) {
      if (!adj.has(e.a) || !adj.has(e.b)) continue;
      adj.get(e.a).push(e.b);
      adj.get(e.b).push(e.a);
    }
    return adj;
  }

  function analyze() {
    const n = state.nodes.length;
    const m = state.edges.length;
    if (n === 0) {
      return {
        text: "No leaves yet. Click the table to drop one.",
        stats: "",
      };
    }
    if (n === 1) {
      return {
        text:
          "One leaf. Quiet and clean.\nAdd another leaf, then connect them for a first link.",
        stats: `Leaves: ${n}\nLinks: ${m}`,
      };
    }

    const adj = neighbors();
    const seen = new Set();
    let comps = 0;
    let largest = 0;
    let hasCycle = false;
    let bipartiteOk = true;

    /** @type {Map<number, 0 | 1>} */
    const color = new Map();

    for (const start of state.nodes) {
      if (seen.has(start.id)) continue;
      comps++;
      let size = 0;
      let edgeCount2 = 0;
      const q = [start.id];
      seen.add(start.id);
      color.set(start.id, 0);

      for (let qi = 0; qi < q.length; qi++) {
        const v = q[qi];
        size++;
        const ns = adj.get(v) || [];
        edgeCount2 += ns.length;
        for (const u of ns) {
          if (!seen.has(u)) {
            seen.add(u);
            color.set(u, /** @type {0|1} */ (1 - color.get(v)));
            q.push(u);
          } else if (color.has(u) && color.has(v)) {
            if (color.get(u) === color.get(v)) bipartiteOk = false;
          }
        }
      }

      const edgesInComp = edgeCount2 / 2;
      if (edgesInComp >= size) hasCycle = true;
      largest = Math.max(largest, size);
    }

    const density = n <= 1 ? 0 : (2 * m) / (n * (n - 1));
    const smooth = (x) => Math.round(x * 100);

    const lines = [];
    if (m === 0) {
      lines.push("Lots of leaf, no links. That is a bowl, not a brew.");
      lines.push("Switch to Links mode and connect a couple.");
    } else {
      if (comps === 1) lines.push("Everything is in one steeping cluster.");
      else lines.push(`It split into ${comps} clusters. Each one brews its own mood.`);

      if (hasCycle) lines.push("There is a loop in the links. The taste lingers.");
      else lines.push("No loops yet. The taste is direct.");

      if (bipartiteOk) lines.push("The links alternate cleanly. It feels balanced.");
      else lines.push("Some links fight their own pattern. It feels sharp.");

      if (density < 0.18) lines.push("Light body. Airy finish.");
      else if (density < 0.35) lines.push("Medium body. Soft pull.");
      else lines.push("Heavy body. Strong pull.");
    }

    const flavor = pickFlavor(n, m, comps, largest, hasCycle, bipartiteOk, density);
    const text = `${lines.join("\n")}\n\nFlavor notes: ${flavor}`;
    const s =
      `Leaves: ${n}\n` +
      `Links: ${m}\n` +
      `Clusters: ${comps}\n` +
      `Largest cluster: ${largest}\n` +
      `Link density: ${smooth(density)}%`;
    return { text, stats: s };
  }

  function pickFlavor(n, m, comps, largest, hasCycle, bipartiteOk, density) {
    const bag = [];
    if (m === 0) bag.push("warm water", "paper cup", "nothing much");
    if (comps > 2) bag.push("separate cups", "split brew", "side by side");
    if (comps === 1 && n >= 5) bag.push("shared pot", "communal mug", "one table");
    if (largest >= 6) bag.push("deep steep", "long finish", "late-night tea");
    if (hasCycle) bag.push("toasted sugar", "dried citrus", "sticky plum");
    if (!hasCycle && m > 0) bag.push("fresh cut grass", "clean linen", "green apple");
    if (bipartiteOk) bag.push("mint", "cucumber", "soft melon");
    if (!bipartiteOk) bag.push("black pepper", "grapefruit peel", "sharp cocoa");
    if (density > 0.35) bag.push("thick honey", "dark caramel", "bold tannin");
    if (density >= 0.18 && density <= 0.35) bag.push("brown rice", "hazelnut", "butter toast");
    if (density < 0.18) bag.push("jasmine", "light pear", "white grape");

    const seed = ((n * 31 + m * 97 + comps * 11 + (hasCycle ? 19 : 0)) ^ 0x9e3779b9) >>> 0;
    const pick = (k) => bag[Math.floor(rand(seed + k * 777) * bag.length)] || "tea";
    const a = pick(1);
    const b = pick(2);
    const c = pick(3);
    const end = m === 0 ? "Add a link and try again." : "Try moving a leaf to change the shape.";
    return `${a}, ${b}, and ${c}. ${end}`;
  }

  function brewNow() {
    const a = analyze();
    notes.textContent = a.text;
    stats.textContent = a.stats;
    ping(160, 0.03);
  }

  function setHelp(open) {
    elHelp.hidden = !open;
    btnHelp.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function setSound(on) {
    state.audioOn = on;
    btnSound.setAttribute("aria-pressed", on ? "true" : "false");
    btnSound.textContent = on ? "Sound: on" : "Sound: off";
    if (on && !state.audioCtx) {
      try {
        state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        state.audioOn = false;
        btnSound.setAttribute("aria-pressed", "false");
        btnSound.textContent = "Sound: off";
      }
    }
    if (on && state.audioCtx && state.audioCtx.state === "suspended") {
      state.audioCtx.resume().catch(() => {});
    }
  }

  function ping(baseHz, seconds) {
    if (!state.audioOn || !state.audioCtx) return;
    const ac = state.audioCtx;
    const now = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    const f = baseHz * (0.9 + Math.random() * 0.2);
    o.type = "sine";
    o.frequency.setValueAtTime(f, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.03, seconds));
    o.connect(g);
    g.connect(ac.destination);
    o.start(now);
    o.stop(now + Math.max(0.05, seconds + 0.02));
  }

  function onPointerDown(e) {
    const p = screenToWorld(e);
    const n = findNodeAt(p.x, p.y);
    const ei = findEdgeAt(p.x, p.y);
    canvas.setPointerCapture(e.pointerId);

    state.hoveredNodeId = n ? n.id : null;
    state.hoveredEdgeIdx = ei;

    if (state.mode === "leaf") {
      if (n) {
        state.drag = { id: n.id, dx: p.x - n.x, dy: p.y - n.y };
        state.selectedNodeId = n.id;
        state.selectedEdgeIdx = null;
        updateText();
        return;
      }
      if (ei != null) {
        state.selectedEdgeIdx = ei;
        state.selectedNodeId = null;
        updateText();
        return;
      }
      addNode(p.x, p.y);
      return;
    }

    if (state.mode === "link") {
      if (n) {
        state.linkFrom = { id: n.id, x: p.x, y: p.y };
        state.selectedNodeId = n.id;
        state.selectedEdgeIdx = null;
        updateText();
        return;
      }
      if (ei != null) {
        state.selectedEdgeIdx = ei;
        state.selectedNodeId = null;
        updateText();
      } else {
        clearSelection();
        updateText();
      }
    }
  }

  function onPointerMove(e) {
    const p = screenToWorld(e);
    const n = findNodeAt(p.x, p.y);
    const ei = findEdgeAt(p.x, p.y);
    state.hoveredNodeId = n ? n.id : null;
    state.hoveredEdgeIdx = ei;

    if (state.drag) {
      const dn = nodeById(state.drag.id);
      if (dn) {
        dn.x = p.x - state.drag.dx;
        dn.y = p.y - state.drag.dy;
      }
      return;
    }
    if (state.linkFrom) {
      state.linkFrom.x = p.x;
      state.linkFrom.y = p.y;
    }
  }

  function onPointerUp(e) {
    const p = screenToWorld(e);
    const hit = findNodeAt(p.x, p.y);
    if (state.drag) {
      state.drag = null;
      return;
    }
    if (state.linkFrom) {
      const fromId = state.linkFrom.id;
      state.linkFrom = null;
      if (hit && hit.id !== fromId) addEdge(fromId, hit.id);
    }
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      setHelp(false);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      deleteSelected();
      e.preventDefault();
      return;
    }
    if (e.key.toLowerCase() === "l") {
      setMode("leaf");
    }
    if (e.key.toLowerCase() === "k") {
      setMode("link");
    }
    if (e.key.toLowerCase() === "b") {
      brewNow();
    }
  }

  function tick(t) {
    const rect = canvas.getBoundingClientRect();
    const dt = Math.min(0.033, Math.max(0.001, (t - state.lastT) / 1000));
    state.lastT = t;

    // Soft motion
    const pad = 24;
    for (const n of state.nodes) {
      const r = n.r;
      const drift = 0.12 + rand(n.seed + Math.floor(t / 800)) * 0.16;
      const ax = (rand(n.seed + 10) - 0.5) * drift;
      const ay = (rand(n.seed + 11) - 0.5) * drift;
      n.vx += ax;
      n.vy += ay;
      n.vx *= 0.985;
      n.vy *= 0.985;
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      n.x = clamp(n.x, pad + r, Math.max(pad + r, rect.width - pad - r));
      n.y = clamp(n.y, pad + r, Math.max(pad + r, rect.height - pad - r));
      n.spin += dt * 0.25;
    }

    draw(rect.width, rect.height, t);
    requestAnimationFrame(tick);
  }

  function draw(w, h, t) {
    ctx.clearRect(0, 0, w, h);

    // Table glow
    const g = ctx.createRadialGradient(w * 0.35, h * 0.25, 20, w * 0.35, h * 0.25, Math.max(w, h));
    g.addColorStop(0, "rgba(183,242,210,0.08)");
    g.addColorStop(0.45, "rgba(201,182,255,0.03)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Edges
    for (let i = 0; i < state.edges.length; i++) {
      const e = state.edges[i];
      const a = nodeById(e.a);
      const b = nodeById(e.b);
      if (!a || !b) continue;
      const isSel = state.selectedEdgeIdx === i;
      const isHover = state.hoveredEdgeIdx === i;
      const age = Math.min(1, (t - e.t) / 300);
      const w0 = isSel ? 3.2 : isHover ? 2.6 : 2.0;

      ctx.save();
      ctx.globalAlpha = 0.75 + age * 0.25;
      ctx.lineWidth = w0;
      ctx.lineCap = "round";
      const hue = Math.floor((a.h + b.h) * 0.5);
      const col = isSel
        ? `hsla(${hue}, 80%, 74%, 0.95)`
        : isHover
          ? `hsla(${hue}, 70%, 70%, 0.75)`
          : `hsla(${hue}, 60%, 65%, 0.45)`;
      ctx.strokeStyle = col;

      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const nx = b.y - a.y;
      const ny = -(b.x - a.x);
      const nlen = Math.hypot(nx, ny) || 1;
      const bend = (Math.sin((t / 1000) * 0.7 + i) * 10) / nlen;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx + nx * bend, my + ny * bend, b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    // Link preview
    if (state.linkFrom) {
      const a = nodeById(state.linkFrom.id);
      if (a) {
        ctx.save();
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(state.linkFrom.x, state.linkFrom.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Nodes
    for (const n of state.nodes) {
      const isSel = state.selectedNodeId === n.id;
      const isHover = state.hoveredNodeId === n.id;
      const r = n.r;

      // Shadow
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.beginPath();
      ctx.ellipse(n.x + 2, n.y + 6, r * 0.95, r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Leaf body
      const grad = ctx.createRadialGradient(n.x - r * 0.25, n.y - r * 0.35, r * 0.2, n.x, n.y, r * 1.3);
      grad.addColorStop(0, `hsla(${n.h}, 85%, 78%, 0.95)`);
      grad.addColorStop(0.55, `hsla(${n.h}, 55%, 56%, 0.85)`);
      grad.addColorStop(1, `hsla(${n.h}, 55%, 36%, 0.9)`);

      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(Math.sin(n.spin) * 0.25);
      ctx.scale(1, 0.82 + Math.sin(n.spin * 0.7) * 0.04);

      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.74, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Rim
      ctx.lineWidth = isSel ? 2.6 : isHover ? 2.2 : 1.6;
      ctx.strokeStyle = isSel
        ? "rgba(255,255,255,0.85)"
        : isHover
          ? "rgba(255,255,255,0.55)"
          : "rgba(255,255,255,0.22)";
      ctx.stroke();

      // Vein
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, 0);
      ctx.quadraticCurveTo(0, r * 0.15, r * 0.58, 0);
      ctx.stroke();

      ctx.restore();

      // Label
      ctx.save();
      ctx.font = `600 12px Literata, ui-serif, Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillText(n.label, n.x + 0.8, n.y + 1.2);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillText(n.label, n.x, n.y);
      ctx.restore();
    }
  }

  // UI bindings
  btnHelp.addEventListener("click", () => setHelp(true));
  btnCloseHelp.addEventListener("click", () => setHelp(false));
  elHelp.addEventListener("click", (e) => {
    if (e.target === elHelp) setHelp(false);
  });

  btnSound.addEventListener("click", () => setSound(!state.audioOn));
  btnReset.addEventListener("click", () => resetAll());
  btnBrew.addEventListener("click", () => brewNow());
  btnScatter.addEventListener("click", () => scatter());

  modeLeaf.addEventListener("click", () => setMode("leaf"));
  modeLink.addEventListener("click", () => setMode("link"));

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  window.addEventListener("keydown", onKeyDown, { passive: false });

  window.addEventListener("resize", () => resize());

  // Kick off
  setMode("leaf");
  resize();
  updateText();
  requestAnimationFrame(tick);
})();
