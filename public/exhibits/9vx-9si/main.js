/* Small Structures
   Self-contained canvas simulation with optional sound.
*/

(() => {
  const canvas = document.getElementById("world");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const elElements = document.getElementById("m-elements");
  const elRelations = document.getElementById("m-relations");
  const elStrain = document.getElementById("m-strain");
  const elToast = document.getElementById("toast");

  const btnReset = document.getElementById("btn-reset");
  const btnSound = document.getElementById("btn-sound");

  const ruleEls = {
    irreflexive: document.getElementById("rule-irreflexive"),
    symmetric: document.getElementById("rule-symmetric"),
    antisymmetric: document.getElementById("rule-antisymmetric"),
    transitive: document.getElementById("rule-transitive"),
    total: document.getElementById("rule-total"),
  };

  const state = {
    nodes: /** @type {{id:string,x:number,y:number,vx:number,vy:number}[]} */ ([]),
    edges: /** @type {{a:string,b:string}[]} */ ([]),
    selected: /** @type {string|null} */ (null),
    press: /** @type {{id:string,dx:number,dy:number,startX:number,startY:number,moved:boolean,priorSelected:string|null}|null} */ (null),
    dragging: /** @type {{id:string,dx:number,dy:number}|null} */ (null),
    pointer: { x: 0, y: 0, down: false },
    rules: {
      irreflexive: true,
      symmetric: false,
      antisymmetric: true,
      transitive: false,
      total: false,
    },
    strain: 0,
    lastToastAt: 0,
  };

  const storageKey = "mt.exhibit.9vx-9si.v1";

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand(seed) {
    let t = seed + 0x6d2b79f5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function uid() {
    const s = (Math.random() * 1e9) | 0;
    return "e" + s.toString(36) + Date.now().toString(36);
  }

  function toast(msg, kind = "info") {
    const now = performance.now();
    if (now - state.lastToastAt < 280) return;
    state.lastToastAt = now;

    elToast.textContent = msg;
    elToast.classList.add("show");
    elToast.style.borderColor =
      kind === "warn" ? "rgba(253, 164, 175, 0.35)" : "rgba(125, 211, 252, 0.25)";
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => elToast.classList.remove("show"), 1700);
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  }

  function worldSize() {
    return { w: canvas.clientWidth, h: canvas.clientHeight };
  }

  function getNode(id) {
    return state.nodes.find((n) => n.id === id) || null;
  }

  function edgeKey(a, b) {
    return a + "->" + b;
  }

  function hasEdge(a, b, edgeSet) {
    return edgeSet.has(edgeKey(a, b));
  }

  function addNode(x, y) {
    const n = { id: uid(), x, y, vx: 0, vy: 0 };
    state.nodes.push(n);
    state.selected = n.id;
    if (audio.on) audio.ping(220 + Math.random() * 220, 0.07);
    saveSoon();
  }

  function addEdge(a, b) {
    if (!a || !b) return;
    if (a === b && state.rules.irreflexive) {
      toast("Irreflexive: no self-relations.", "warn");
      if (audio.on) audio.ping(140, 0.08);
      return;
    }
    const existing = state.edges.some((e) => e.a === a && e.b === b);
    if (existing) return;
    state.edges.push({ a, b });
    if (audio.on) audio.ping(320 + Math.random() * 180, 0.05);

    if (state.rules.symmetric) {
      const back = state.edges.some((e) => e.a === b && e.b === a);
      if (!back) state.edges.push({ a: b, b: a });
    }
    saveSoon();
  }

  function deleteNode(id) {
    const idx = state.nodes.findIndex((n) => n.id === id);
    if (idx < 0) return;
    state.nodes.splice(idx, 1);
    state.edges = state.edges.filter((e) => e.a !== id && e.b !== id);
    if (state.selected === id) state.selected = null;
    if (state.press?.id === id) state.press = null;
    if (state.dragging?.id === id) state.dragging = null;
    if (audio.on) audio.ping(110, 0.09);
    saveSoon();
  }

  function clearAll() {
    state.nodes = [];
    state.edges = [];
    state.selected = null;
    state.press = null;
    state.dragging = null;
    if (audio.on) audio.ping(90, 0.11);
    saveSoon(true);
  }

  function addRandomNode() {
    const { w, h } = worldSize();
    addNode(w * (0.2 + 0.6 * Math.random()), h * (0.2 + 0.6 * Math.random()));
  }

  function addRandomRelation() {
    if (state.nodes.length < 2) return;
    const a = state.nodes[(Math.random() * state.nodes.length) | 0].id;
    let b = state.nodes[(Math.random() * state.nodes.length) | 0].id;
    if (state.nodes.length > 1) {
      for (let i = 0; i < 5 && b === a; i++) b = state.nodes[(Math.random() * state.nodes.length) | 0].id;
    }
    addEdge(a, b);
  }

  function load() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return;
      if (Array.isArray(data.nodes) && Array.isArray(data.edges)) {
        state.nodes = data.nodes
          .filter((n) => n && typeof n.id === "string")
          .map((n) => ({
            id: n.id,
            x: typeof n.x === "number" ? n.x : 0,
            y: typeof n.y === "number" ? n.y : 0,
            vx: 0,
            vy: 0,
          }));
        state.edges = data.edges
          .filter((e) => e && typeof e.a === "string" && typeof e.b === "string")
          .map((e) => ({ a: e.a, b: e.b }))
          .filter((e) => e.a !== e.b || !state.rules.irreflexive);
      }
      if (data.rules && typeof data.rules === "object") {
        for (const k of Object.keys(state.rules)) {
          if (typeof data.rules[k] === "boolean") state.rules[k] = data.rules[k];
        }
      }
      applyRulesToUI();
    } catch {
      // ignore
    }
  }

  let saveTimer = 0;
  function saveSoon(immediate = false) {
    window.clearTimeout(saveTimer);
    if (immediate) {
      save();
      return;
    }
    saveTimer = window.setTimeout(save, 250);
  }

  function save() {
    try {
      const data = {
        nodes: state.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
        edges: state.edges.map((e) => ({ a: e.a, b: e.b })),
        rules: { ...state.rules },
      };
      localStorage.setItem(storageKey, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function applyRulesFromUI() {
    state.rules.irreflexive = !!ruleEls.irreflexive.checked;
    state.rules.symmetric = !!ruleEls.symmetric.checked;
    state.rules.antisymmetric = !!ruleEls.antisymmetric.checked;
    state.rules.transitive = !!ruleEls.transitive.checked;
    state.rules.total = !!ruleEls.total.checked;

    if (state.rules.symmetric) {
      // auto-close symmetry to reduce surprising strain
      const set = new Set(state.edges.map((e) => edgeKey(e.a, e.b)));
      for (const e of [...state.edges]) {
        if (!set.has(edgeKey(e.b, e.a))) {
          state.edges.push({ a: e.b, b: e.a });
          set.add(edgeKey(e.b, e.a));
        }
      }
    }

    if (state.rules.irreflexive) {
      state.edges = state.edges.filter((e) => e.a !== e.b);
    }

    saveSoon();
  }

  function applyRulesToUI() {
    ruleEls.irreflexive.checked = state.rules.irreflexive;
    ruleEls.symmetric.checked = state.rules.symmetric;
    ruleEls.antisymmetric.checked = state.rules.antisymmetric;
    ruleEls.transitive.checked = state.rules.transitive;
    ruleEls.total.checked = state.rules.total;
  }

  function distance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  function computeStrain() {
    const n = state.nodes.length;
    if (n <= 1) return { strain: 0, details: { v: 0, max: 1 } };
    const edgeSet = new Set(state.edges.map((e) => edgeKey(e.a, e.b)));

    let violations = 0;
    let max = 0;

    if (state.rules.irreflexive) {
      max += n;
      for (const e of state.edges) if (e.a === e.b) violations++;
    }

    if (state.rules.antisymmetric) {
      // count mutual pairs
      max += (n * (n - 1)) / 2;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = state.nodes[i].id;
          const b = state.nodes[j].id;
          if (hasEdge(a, b, edgeSet) && hasEdge(b, a, edgeSet)) violations++;
        }
      }
    }

    if (state.rules.symmetric) {
      max += n * (n - 1);
      for (const e of state.edges) if (!hasEdge(e.b, e.a, edgeSet)) violations++;
    }

    if (state.rules.transitive) {
      // for each a->b and b->c require a->c
      max += state.edges.length * Math.max(1, n - 2);
      const out = new Map();
      for (const node of state.nodes) out.set(node.id, []);
      for (const e of state.edges) {
        if (out.has(e.a)) out.get(e.a).push(e.b);
      }
      for (const e of state.edges) {
        const next = out.get(e.b) || [];
        for (const c of next) {
          if (c === e.a) continue;
          if (!hasEdge(e.a, c, edgeSet)) violations++;
        }
      }
    }

    if (state.rules.total) {
      max += (n * (n - 1)) / 2;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = state.nodes[i].id;
          const b = state.nodes[j].id;
          if (!hasEdge(a, b, edgeSet) && !hasEdge(b, a, edgeSet)) violations++;
        }
      }
    }

    const strain = max <= 0 ? 0 : clamp(violations / max, 0, 1);
    return { strain, details: { v: violations, max } };
  }

  function stepPhysics(dt) {
    const { w, h } = worldSize();
    const center = { x: w * 0.5, y: h * 0.55 };

    // base constants
    const repel = 8500;
    const spring = 0.012;
    const damp = 0.92;
    const pullToCenter = 0.0026;
    const targetEdgeLen = 150;

    const edgeSet = new Set(state.edges.map((e) => edgeKey(e.a, e.b)));

    // repulsion
    for (let i = 0; i < state.nodes.length; i++) {
      const a = state.nodes[i];
      for (let j = i + 1; j < state.nodes.length; j++) {
        const b = state.nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        d2 = Math.max(60, d2);
        const f = repel / d2;
        const invd = 1 / Math.sqrt(d2);
        const fx = dx * invd * f;
        const fy = dy * invd * f;
        a.vx += fx * dt;
        a.vy += fy * dt;
        b.vx -= fx * dt;
        b.vy -= fy * dt;
      }
    }

    // edge springs, treat relations as undirected springs for layout
    for (const e of state.edges) {
      const a = getNode(e.a);
      const b = getNode(e.b);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(10, Math.hypot(dx, dy));
      const k = spring * (d - targetEdgeLen);
      const fx = (dx / d) * k;
      const fy = (dy / d) * k;
      a.vx += fx * dt;
      a.vy += fy * dt;
      b.vx -= fx * dt;
      b.vy -= fy * dt;
    }

    // soft rule forces: reduce obvious violations by motion cues
    if (state.rules.total) {
      // encourage comparability by making distant nodes slightly drift into a ring
      const ring = Math.min(w, h) * 0.28;
      for (const n of state.nodes) {
        const dx = n.x - center.x;
        const dy = n.y - center.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        const diff = d - ring;
        n.vx += (-dx / d) * diff * 0.0012 * dt;
        n.vy += (-dy / d) * diff * 0.0012 * dt;
      }
    }

    if (state.rules.antisymmetric && state.rules.symmetric === false) {
      // if mutual edge exists, push the pair apart a bit
      for (let i = 0; i < state.nodes.length; i++) {
        for (let j = i + 1; j < state.nodes.length; j++) {
          const a = state.nodes[i].id;
          const b = state.nodes[j].id;
          if (hasEdge(a, b, edgeSet) && hasEdge(b, a, edgeSet)) {
            const na = state.nodes[i];
            const nb = state.nodes[j];
            const dx = na.x - nb.x;
            const dy = na.y - nb.y;
            const d = Math.max(10, Math.hypot(dx, dy));
            const fx = (dx / d) * 0.08 * dt;
            const fy = (dy / d) * 0.08 * dt;
            na.vx += fx;
            na.vy += fy;
            nb.vx -= fx;
            nb.vy -= fy;
          }
        }
      }
    }

    // pull to center and integrate
    for (const n of state.nodes) {
      if (state.dragging?.id === n.id) {
        n.vx *= 0.4;
        n.vy *= 0.4;
        continue;
      }
      n.vx += (center.x - n.x) * pullToCenter * dt;
      n.vy += (center.y - n.y) * pullToCenter * dt;

      n.vx *= damp;
      n.vy *= damp;

      n.x += n.vx * dt;
      n.y += n.vy * dt;

      // bounds
      const pad = 26;
      if (n.x < pad) {
        n.x = pad;
        n.vx *= -0.5;
      } else if (n.x > w - pad) {
        n.x = w - pad;
        n.vx *= -0.5;
      }
      if (n.y < pad) {
        n.y = pad;
        n.vy *= -0.5;
      } else if (n.y > h - pad) {
        n.y = h - pad;
        n.vy *= -0.5;
      }
    }
  }

  function draw(t) {
    const { w, h } = worldSize();
    ctx.clearRect(0, 0, w, h);

    // background
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, w, h);

    // subtle grain
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "rgba(125, 211, 252, 0.03)");
    g.addColorStop(1, "rgba(253, 164, 175, 0.02)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const edgeSet = new Set(state.edges.map((e) => edgeKey(e.a, e.b)));
    const strain = state.strain;

    // edges
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const e of state.edges) {
      const a = getNode(e.a);
      const b = getNode(e.b);
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const nx = dx / d;
      const ny = dy / d;

      // curve
      const bend = 14 * Math.sin((t * 0.0006 + d * 0.01) % (Math.PI * 2));
      const cx = (a.x + b.x) * 0.5 + -ny * bend;
      const cy = (a.y + b.y) * 0.5 + nx * bend;

      const mutual = hasEdge(e.b, e.a, edgeSet) && e.a !== e.b;
      const badMutual = state.rules.antisymmetric && mutual && !state.rules.symmetric;

      const baseA = badMutual ? 0.32 : 0.18;
      const aEdge = baseA + 0.25 * (1 - strain);
      const col = badMutual ? `rgba(253, 164, 175, ${aEdge})` : `rgba(125, 211, 252, ${aEdge})`;

      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      ctx.stroke();

      // arrow head
      const ah = 10;
      const aw = 6;
      const px = b.x - nx * 14;
      const py = b.y - ny * 14;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - nx * ah - ny * aw, py - ny * ah + nx * aw);
      ctx.lineTo(px - nx * ah + ny * aw, py - ny * ah - nx * aw);
      ctx.closePath();
      ctx.fill();
    }

    // nodes
    for (const n of state.nodes) {
      const sel = n.id === state.selected;
      const r = sel ? 10.5 : 8.5;
      const glow = 22 + 30 * (1 - strain);
      const aGlow = sel ? 0.22 : 0.12;

      ctx.beginPath();
      ctx.fillStyle = sel ? "rgba(125, 211, 252, 0.16)" : "rgba(244, 247, 255, 0.08)";
      ctx.arc(n.x, n.y, glow, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.fillStyle = sel ? "rgba(125, 211, 252, 0.92)" : "rgba(244, 247, 255, 0.84)";
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.strokeStyle = sel ? `rgba(125, 211, 252, ${0.85})` : `rgba(244, 247, 255, ${0.22})`;
      ctx.lineWidth = sel ? 2 : 1;
      ctx.arc(n.x, n.y, r + 2.2, 0, Math.PI * 2);
      ctx.stroke();

      // tiny id mark
      ctx.fillStyle = `rgba(7, 10, 18, ${0.7})`;
      ctx.font = `11px ${getComputedStyle(document.documentElement).getPropertyValue("--mono") || "monospace"}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = n.id.slice(-2);
      ctx.fillText(label, n.x, n.y + 0.5);

      // selection ring shimmer
      if (sel) {
        ctx.beginPath();
        ctx.strokeStyle = `rgba(125, 211, 252, ${aGlow})`;
        ctx.lineWidth = 10;
        ctx.arc(n.x, n.y, r + 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // cursor hint for second click
    if (state.selected && !state.dragging) {
      const a = getNode(state.selected);
      if (a) {
        ctx.strokeStyle = "rgba(244, 247, 255, 0.14)";
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(state.pointer.x, state.pointer.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  function findNodeAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const n of state.nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < 16 && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * (canvas.clientWidth / r.width),
      y: (ev.clientY - r.top) * (canvas.clientHeight / r.height),
    };
  }

  function onPointerDown(ev) {
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.down = true;

    const hit = findNodeAt(p.x, p.y);
    if (hit) {
      const prior = state.selected;
      state.selected = hit.id;
      state.press = {
        id: hit.id,
        dx: hit.x - p.x,
        dy: hit.y - p.y,
        startX: p.x,
        startY: p.y,
        moved: false,
        priorSelected: prior,
      };
    } else {
      state.press = null;
      addNode(p.x, p.y);
    }
  }

  function onPointerMove(ev) {
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;

    if (!state.pointer.down) return;
    if (!state.press) return;
    const n = getNode(state.press.id);
    if (!n) return;

    if (!state.press.moved) {
      const d = Math.hypot(p.x - state.press.startX, p.y - state.press.startY);
      if (d < 4) return;
      state.press.moved = true;
      state.dragging = { id: state.press.id, dx: state.press.dx, dy: state.press.dy };
    }

    if (!state.dragging) return;
    n.x = p.x + state.dragging.dx;
    n.y = p.y + state.dragging.dy;
    n.vx *= 0.2;
    n.vy *= 0.2;
  }

  function onPointerUp(ev) {
    state.pointer.down = false;
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;

    const press = state.press;
    const wasDrag = !!state.dragging && !!press?.moved;
    const draggedId = press?.id || null;
    const priorSelected = press?.priorSelected || null;
    state.press = null;
    state.dragging = null;

    const hit = findNodeAt(p.x, p.y);
    if (!hit) return;

    if (!wasDrag) {
      // click behavior: create relation from prior selection to clicked node
      if (priorSelected && priorSelected !== hit.id) addEdge(priorSelected, hit.id);
      state.selected = hit.id;
      return;
    }

    // drag ends: keep selection on dragged node
    if (draggedId) state.selected = draggedId;
  }

  btnReset.addEventListener("click", () => {
    clearAll();
    toast("Reset.", "info");
  });

  for (const el of Object.values(ruleEls)) {
    el.addEventListener("change", () => {
      applyRulesFromUI();
      toast("Rules updated.", "info");
      if (audio.on) audio.ping(260, 0.05);
    });
  }

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Backspace") {
      if (state.selected) {
        ev.preventDefault();
        deleteNode(state.selected);
        toast("Deleted.", "info");
      }
      return;
    }
    if (ev.key === "c" || ev.key === "C") {
      clearAll();
      toast("Cleared.", "info");
      return;
    }
    if (ev.key === "r" || ev.key === "R") {
      addRandomRelation();
      toast("Added relation.", "info");
      return;
    }
    if (ev.key === "a" || ev.key === "A") {
      addRandomNode();
      toast("Added element.", "info");
      return;
    }
    if (ev.key === "Escape") {
      state.selected = null;
      toast("Selection cleared.", "info");
    }
  });

  canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerup", onPointerUp, { passive: true });
  canvas.addEventListener("pointercancel", () => {
    state.pointer.down = false;
    state.press = null;
    state.dragging = null;
  });

  // Sound
  const audio = (() => {
    /** @type {AudioContext | null} */
    let ac = null;
    let master = null;
    let drone = null;
    let drone2 = null;
    let filter = null;
    let limiter = null;
    let on = false;

    function ensure() {
      if (ac) return true;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        ac = new AudioCtx();
        master = ac.createGain();
        master.gain.value = 0.0;

        filter = ac.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 1400;
        filter.Q.value = 0.8;

        limiter = ac.createDynamicsCompressor();
        limiter.threshold.value = -18;
        limiter.knee.value = 18;
        limiter.ratio.value = 10;
        limiter.attack.value = 0.01;
        limiter.release.value = 0.15;

        master.connect(filter);
        filter.connect(limiter);
        limiter.connect(ac.destination);

        drone = ac.createOscillator();
        drone.type = "sine";
        drone.frequency.value = 78;
        drone2 = ac.createOscillator();
        drone2.type = "triangle";
        drone2.frequency.value = 117;
        const g1 = ac.createGain();
        const g2 = ac.createGain();
        g1.gain.value = 0.06;
        g2.gain.value = 0.04;
        drone.connect(g1);
        drone2.connect(g2);
        g1.connect(master);
        g2.connect(master);
        drone.start();
        drone2.start();
        return true;
      } catch {
        ac = null;
        return false;
      }
    }

    function setOn(next) {
      if (next === on) return;
      if (next) {
        const ok = ensure();
        if (!ok) {
          toast("Sound not available in this browser.", "warn");
          on = false;
          btnSound.textContent = "Sound: off";
          return;
        }
        ac.resume?.();
        on = true;
        btnSound.textContent = "Sound: on";
        master.gain.cancelScheduledValues(ac.currentTime);
        master.gain.setTargetAtTime(0.22, ac.currentTime, 0.05);
        toast("Sound on.", "info");
      } else {
        on = false;
        btnSound.textContent = "Sound: off";
        if (ac && master) {
          master.gain.cancelScheduledValues(ac.currentTime);
          master.gain.setTargetAtTime(0.0, ac.currentTime, 0.06);
        }
        toast("Sound off.", "info");
      }
    }

    function ping(freq, dur) {
      if (!on || !ac || !master) return;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.value = 0;
      o.connect(g);
      g.connect(master);
      const t0 = ac.currentTime;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.13, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    }

    function update(strain, edgeCount) {
      if (!on || !ac || !filter || !drone || !drone2) return;
      const t = ac.currentTime;
      const s = clamp(strain, 0, 1);
      filter.frequency.setTargetAtTime(650 + (1 - s) * 1450, t, 0.08);
      filter.Q.setTargetAtTime(0.7 + 3.4 * s, t, 0.08);
      drone.frequency.setTargetAtTime(62 + 48 * (1 - s) + Math.min(18, edgeCount) * 1.5, t, 0.08);
      drone2.frequency.setTargetAtTime(93 + 66 * (1 - s) + Math.min(18, edgeCount) * 2.0, t, 0.08);
    }

    btnSound.addEventListener("click", () => setOn(!on));

    return {
      get on() {
        return on;
      },
      setOn,
      ping,
      update,
    };
  })();

  // Seed initial content if empty
  load();
  if (state.nodes.length === 0) {
    const { w, h } = worldSize();
    const seed = ((Date.now() / 1000) | 0) ^ (Math.random() * 1e9);
    for (let i = 0; i < 5; i++) {
      const rx = rand(seed + i * 17);
      const ry = rand(seed + i * 17 + 9);
      addNode(w * (0.28 + 0.44 * rx), h * (0.25 + 0.52 * ry));
    }
    // a couple of relations
    for (let i = 0; i < 4; i++) addRandomRelation();
    state.selected = state.nodes[0]?.id || null;
    saveSoon(true);
  }

  function updateHUD() {
    elElements.textContent = String(state.nodes.length);
    elRelations.textContent = String(state.edges.length);
    const s = Math.round(state.strain * 100);
    elStrain.textContent = s + "%";
    elStrain.style.color = s < 22 ? "rgba(134, 239, 172, 0.92)" : s < 55 ? "rgba(125, 211, 252, 0.92)" : "rgba(253, 164, 175, 0.92)";
  }

  let last = performance.now();
  function loop(now) {
    resize();
    const dt = clamp((now - last) / 16.6667, 0.25, 2.2);
    last = now;

    const cs = computeStrain();
    state.strain = cs.strain;
    stepPhysics(dt);
    draw(now);
    updateHUD();
    audio.update(state.strain, state.edges.length);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  // small welcome
  toast("Try toggling rules. Some combinations fight each other.", "info");
})();

