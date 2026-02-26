(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const canvas = $("#world");
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const ui = {
    growth: $("#growth"),
    rigor: $("#rigor"),
    entropy: $("#entropy"),
    mute: $("#mute"),
    btnNewSeed: $("#btnNewSeed"),
    btnReset: $("#btnReset"),
    btnSave: $("#btnSave"),
    btnLoad: $("#btnLoad"),
    statNodes: $("#statNodes"),
    statBranches: $("#statBranches"),
    statSeed: $("#statSeed"),
    selectedFormula: $("#selectedFormula"),
  };

  /** @type {AudioContext | null} */
  let audio = null;
  /** @type {GainNode | null} */
  let master = null;
  let audioReady = false;

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rng() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFromCrypto() {
    try {
      const c = globalThis.crypto;
      if (!c || typeof c.getRandomValues !== "function") throw new Error("no crypto");
      const u = new Uint32Array(1);
      c.getRandomValues(u);
      return u[0] >>> 0;
    } catch {
      return (Math.random() * 4294967296) >>> 0;
    }
  }

  const STORAGE_KEY = "mt_exhibit_9id_cfk_v1";

  function nowMs() {
    return performance.now();
  }

  const ATOMS = ["A", "B", "C", "D", "E", "F", "G", "H"];

  function litToString(lit) {
    return lit.neg ? `¬${lit.name}` : lit.name;
  }

  function negateLit(lit) {
    return { name: lit.name, neg: !lit.neg };
  }

  function litKey(lit) {
    return `${lit.name}:${lit.neg ? 1 : 0}`;
  }

  function oppositeKey(lit) {
    return `${lit.name}:${lit.neg ? 0 : 1}`;
  }

  function makeFormula(rng, baseLit, flavor, otherLit) {
    const P = litToString(baseLit);
    const Q = otherLit ? litToString(otherLit) : pick(rng, ATOMS);
    const ops = [
      () => `${P}`,
      () => `${P} ∧ ${Q}`,
      () => `${P} ∨ ${Q}`,
      () => `${P} → ${Q}`,
      () => `¬(${Q} → ${P})`,
      () => `(${P} ∧ ${Q}) → ${P}`,
      () => `${P} → (${Q} ∨ ${P})`,
    ];
    if (flavor === "flip") return `¬${P}`;
    if (flavor === "imply") return `${P} → ${Q}`;
    if (flavor === "combine") return pick(rng, ops.filter((_, i) => i !== 0))();
    return pick(rng, ops)();
  }

  function ensureAudio() {
    if (audioReady) return;
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      master = audio.createGain();
      master.gain.value = 0.28;
      master.connect(audio.destination);
      audioReady = true;
    } catch {
      audioReady = false;
    }
  }

  function pingTone(freq, dur = 0.06) {
    if (!audioReady || !audio || !master) return;
    if (ui.mute && ui.mute.checked) return;
    const t0 = audio.currentTime;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(0.12, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0007, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function freqFromLit(lit, depth) {
    const base = 180 + ATOMS.indexOf(lit.name) * 24;
    const d = Math.min(10, depth);
    const wobble = lit.neg ? 0.94 : 1.0;
    return (base + d * 12) * wobble;
  }

  /** @typedef {{
   * id: number,
   * parent: number | null,
   * x: number, y: number,
   * vx: number, vy: number,
   * born: number,
   * depth: number,
   * lit: { name: string, neg: boolean },
   * formula: string,
   * life: number,
   * decay: number,
   * cracked: boolean,
   * pinned: boolean
   * }} Node */

  /** @type {Node[]} */
  let nodes = [];
  /** @type {Map<number, number[]>} */
  let children = new Map();
  let nextId = 1;

  let seed = seedFromCrypto();
  let rng = mulberry32(seed);

  let w = 1;
  let h = 1;
  let dpr = 1;

  let pointer = { x: 0, y: 0, down: false };
  /** @type {Node | null} */
  let selected = null;

  function setSeed(newSeed) {
    seed = newSeed >>> 0;
    rng = mulberry32(seed);
    if (ui.statSeed) ui.statSeed.textContent = seed.toString(16).padStart(8, "0");
  }

  function hardReset(keepSeed = true) {
    nodes = [];
    children = new Map();
    nextId = 1;
    selected = null;
    if (ui.selectedFormula) ui.selectedFormula.textContent = "None";
    if (!keepSeed) setSeed(seedFromCrypto());
    plantAt(w * 0.5, h * 0.58, null, 0, null);
    plantAt(w * 0.25, h * 0.62, null, 0, null);
    plantAt(w * 0.75, h * 0.64, null, 0, null);
  }

  function addChildLink(parentId, childId) {
    if (parentId == null) return;
    const arr = children.get(parentId) ?? [];
    arr.push(childId);
    children.set(parentId, arr);
  }

  function makeNode(x, y, parent, depth, lit, formula) {
    /** @type {Node} */
    const n = {
      id: nextId++,
      parent,
      x,
      y,
      vx: (rng() - 0.5) * 16,
      vy: (rng() - 0.5) * 16,
      born: nowMs(),
      depth,
      lit,
      formula,
      life: 1,
      decay: 0,
      cracked: false,
      pinned: false,
    };
    nodes.push(n);
    addChildLink(parent, n.id);
    pingTone(freqFromLit(lit, depth));
    return n;
  }

  function plantAt(x, y, parent, depth, litOverride) {
    const lit = litOverride ?? { name: pick(rng, ATOMS), neg: rng() < 0.25 };
    const formula = makeFormula(rng, lit, "seed");
    return makeNode(x, y, parent, depth, lit, formula);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, rect.width);
    h = Math.max(1, rect.height);
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function settings() {
    const growth = ui.growth ? Number(ui.growth.value) : 0.55;
    const rigor = ui.rigor ? Number(ui.rigor.value) : 0.6;
    const entropy = ui.entropy ? Number(ui.entropy.value) : 0.35;
    return {
      growth: clamp01(growth),
      rigor: clamp01(rigor),
      entropy: clamp01(entropy),
    };
  }

  function buildAncestorLitSet(node) {
    const set = new Set();
    let cur = node;
    while (cur) {
      set.add(litKey(cur.lit));
      cur = cur.parent == null ? null : nodesById.get(cur.parent) || null;
    }
    return set;
  }

  /** @type {Map<number, Node>} */
  let nodesById = new Map();
  function rebuildIndex() {
    nodesById = new Map();
    for (const n of nodes) nodesById.set(n.id, n);
  }

  function deriveChild(parentNode, s) {
    const growth = s.growth;
    const rigor = s.rigor;
    const entropy = s.entropy;

    const parentLit = parentNode.lit;
    const anc = buildAncestorLitSet(parentNode);

    // Base probability to flip into contradiction increases with entropy.
    const flipChance = lerp(0.05, 0.38, entropy);
    const randomAtomChance = lerp(0.12, 0.38, entropy);

    const roll = rng();
    /** @type {{ name: string, neg: boolean }} */
    let lit = parentLit;
    let flavor = "seed";

    if (roll < flipChance) {
      lit = negateLit(parentLit);
      flavor = "flip";
    } else if (roll < flipChance + randomAtomChance) {
      lit = { name: pick(rng, ATOMS), neg: rng() < 0.22 };
      flavor = "combine";
    } else {
      // "Inference": if you have P, sometimes you grow into Q and remember P -> Q.
      if (rng() < lerp(0.25, 0.62, growth)) {
        const q = { name: pick(rng, ATOMS), neg: rng() < 0.2 };
        lit = q;
        flavor = "imply";
      } else {
        lit = parentLit;
        flavor = rng() < 0.5 ? "seed" : "combine";
      }
    }

    const cracked = anc.has(oppositeKey(lit));
    const formula = makeFormula(rng, parentLit, flavor, lit);

    const maxNodes = Math.floor(220 + growth * 520);
    if (nodes.length > maxNodes) {
      // When crowded, stop growing and encourage decay.
      parentNode.decay += lerp(0.01, 0.04, rigor);
      return null;
    }

    // Position child in a branching direction.
    const angleBase = Math.atan2(parentNode.vy, parentNode.vx) + (rng() - 0.5) * 1.2;
    const spread = lerp(26, 78, growth) * (1.0 + entropy * 0.8);
    const nx = parentNode.x + Math.cos(angleBase) * spread;
    const ny = parentNode.y + Math.sin(angleBase) * spread;

    const child = makeNode(
      nx,
      ny,
      parentNode.id,
      parentNode.depth + 1,
      lit,
      formula
    );
    child.cracked = cracked;

    // Contradictions decay faster, more so with rigor.
    if (cracked) child.decay = lerp(0.012, 0.06, rigor);
    else child.decay = lerp(0.002, 0.02, rigor) * (0.4 + 0.6 * (1 - growth));

    return child;
  }

  function findNearest(x, y) {
    let best = null;
    let bestD2 = Infinity;
    for (const n of nodes) {
      if (n.life <= 0.02) continue;
      const dx = n.x - x;
      const dy = n.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    const pickRadius = 22;
    if (best && bestD2 <= pickRadius * pickRadius) return best;
    return null;
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - rect.left);
    pointer.y = (e.clientY - rect.top);
  }

  function onClickPlant(e) {
    ensureAudio();
    if (audio && audio.state === "suspended") audio.resume().catch(() => {});

    onPointer(e);
    const hit = findNearest(pointer.x, pointer.y);
    if (hit) {
      if (selected) selected.pinned = false;
      selected = hit;
      selected.pinned = true;
      if (ui.selectedFormula) ui.selectedFormula.textContent = selected.formula;
      return;
    }

    if (selected) {
      // If something is pinned, new seeds attach to it.
      plantAt(pointer.x, pointer.y, selected.id, selected.depth + 1, null);
    } else {
      plantAt(pointer.x, pointer.y, null, 0, null);
    }
  }

  function updateStats() {
    if (ui.statNodes) ui.statNodes.textContent = String(nodes.filter((n) => n.life > 0.02).length);
    let edges = 0;
    for (const n of nodes) if (n.parent != null) edges++;
    if (ui.statBranches) ui.statBranches.textContent = String(edges);
  }

  function saveState() {
    const s = settings();
    const payload = {
      v: 1,
      seed,
      settings: s,
      selectedId: selected ? selected.id : null,
      nodes: nodes.map((n) => ({
        id: n.id,
        parent: n.parent,
        x: n.x,
        y: n.y,
        vx: n.vx,
        vy: n.vy,
        born: n.born,
        depth: n.depth,
        lit: n.lit,
        formula: n.formula,
        life: n.life,
        decay: n.decay,
        cracked: n.cracked,
        pinned: n.pinned,
      })),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1 || !Array.isArray(data.nodes)) return false;
      setSeed(Number(data.seed) >>> 0);
      if (data.settings) {
        if (ui.growth && typeof data.settings.growth === "number") ui.growth.value = String(clamp01(data.settings.growth));
        if (ui.rigor && typeof data.settings.rigor === "number") ui.rigor.value = String(clamp01(data.settings.rigor));
        if (ui.entropy && typeof data.settings.entropy === "number") ui.entropy.value = String(clamp01(data.settings.entropy));
      }
      nodes = [];
      children = new Map();
      nextId = 1;
      for (const n of data.nodes) {
        if (!n || typeof n.id !== "number") continue;
        nextId = Math.max(nextId, n.id + 1);
        /** @type {Node} */
        const node = {
          id: n.id,
          parent: n.parent == null ? null : n.parent,
          x: typeof n.x === "number" ? n.x : w * 0.5,
          y: typeof n.y === "number" ? n.y : h * 0.5,
          vx: typeof n.vx === "number" ? n.vx : 0,
          vy: typeof n.vy === "number" ? n.vy : 0,
          born: typeof n.born === "number" ? n.born : nowMs(),
          depth: typeof n.depth === "number" ? n.depth : 0,
          lit: n.lit && typeof n.lit.name === "string" ? n.lit : { name: "A", neg: false },
          formula: typeof n.formula === "string" ? n.formula : "A",
          life: typeof n.life === "number" ? n.life : 1,
          decay: typeof n.decay === "number" ? n.decay : 0.002,
          cracked: Boolean(n.cracked),
          pinned: Boolean(n.pinned),
        };
        nodes.push(node);
        addChildLink(node.parent, node.id);
      }
      rebuildIndex();
      selected = null;
      if (data.selectedId != null) {
        const maybe = nodesById.get(Number(data.selectedId));
        if (maybe) {
          selected = maybe;
          selected.pinned = true;
          if (ui.selectedFormula) ui.selectedFormula.textContent = selected.formula;
        } else if (ui.selectedFormula) ui.selectedFormula.textContent = "None";
      } else if (ui.selectedFormula) ui.selectedFormula.textContent = "None";
      return true;
    } catch {
      return false;
    }
  }

  function step(dt) {
    const s = settings();

    // Growth: pick a few active nodes to spawn from.
    const spawnBudget = Math.floor(lerp(0, 7, s.growth) + lerp(0, 5, s.entropy));
    const active = nodes.filter((n) => n.life > 0.15 && !n.cracked);
    for (let i = 0; i < spawnBudget && active.length > 0; i++) {
      const parent = pick(rng, active);
      // Rigor prefers shallow growth.
      const depthPenalty = 1 / (1 + parent.depth * lerp(0.08, 0.22, s.rigor));
      if (rng() > depthPenalty) continue;
      if (rng() > lerp(0.12, 0.7, s.growth)) continue;
      deriveChild(parent, s);
    }

    // Physics via spatial hashing.
    rebuildIndex();
    const cellSize = 72;
    /** @type {Map<string, Node[]>} */
    const grid = new Map();
    const keyOf = (cx, cy) => `${cx},${cy}`;
    for (const n of nodes) {
      const cx = Math.floor(n.x / cellSize);
      const cy = Math.floor(n.y / cellSize);
      const k = keyOf(cx, cy);
      const arr = grid.get(k) ?? [];
      arr.push(n);
      grid.set(k, arr);
    }

    const centerPull = lerp(0.003, 0.012, 1 - s.entropy);
    const repelStrength = lerp(62, 140, s.entropy);
    const spring = lerp(0.013, 0.042, s.rigor);
    const damping = lerp(0.92, 0.86, s.entropy);

    for (const n of nodes) {
      if (n.life <= 0.02) continue;

      // Keep pinned nodes steady.
      if (n.pinned) {
        n.vx *= 0.7;
        n.vy *= 0.7;
      }

      // Pull toward center to keep the orchard in frame.
      const dxC = w * 0.5 - n.x;
      const dyC = h * 0.56 - n.y;
      n.vx += dxC * centerPull;
      n.vy += dyC * centerPull;

      // Spring to parent.
      if (n.parent != null) {
        const p = nodesById.get(n.parent);
        if (p) {
          const dx = p.x - n.x;
          const dy = p.y - n.y;
          const dist = Math.hypot(dx, dy) || 1;
          const rest = lerp(34, 78, s.growth) * (0.7 + 0.3 * Math.min(1, n.depth / 6));
          const f = (dist - rest) * spring;
          n.vx += (dx / dist) * f;
          n.vy += (dy / dist) * f;
        }
      }

      // Repel within neighborhood.
      const cx = Math.floor(n.x / cellSize);
      const cy = Math.floor(n.y / cellSize);
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const arr = grid.get(keyOf(cx + ox, cy + oy));
          if (!arr) continue;
          for (const m of arr) {
            if (m === n || m.life <= 0.02) continue;
            const dx = n.x - m.x;
            const dy = n.y - m.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < 1 || d2 > 160 * 160) continue;
            const d = Math.sqrt(d2);
            const push = (repelStrength / d2) * 12;
            n.vx += (dx / d) * push;
            n.vy += (dy / d) * push;
          }
        }
      }

      // Decay and damping.
      const decay = n.cracked ? n.decay * 1.35 : n.decay;
      n.life = Math.max(0, n.life - decay * (dt / 16.67));
      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx * (dt / 1000);
      n.y += n.vy * (dt / 1000);

      // Soft bounds.
      const pad = 40;
      if (n.x < -pad) n.x = w + pad;
      if (n.x > w + pad) n.x = -pad;
      if (n.y < -pad) n.y = h + pad;
      if (n.y > h + pad) n.y = -pad;
    }

    // If contradictions exist, occasionally mark nearby nodes to crack.
    if (rng() < lerp(0.02, 0.08, s.entropy)) {
      const pool = nodes.filter((n) => n.life > 0.25);
      if (pool.length) {
        const a = pick(rng, pool);
        const litOpp = oppositeKey(a.lit);
        const b = pool.find((n) => litKey(n.lit) === litOpp);
        if (b) {
          a.cracked = true;
          b.cracked = true;
          a.decay = Math.max(a.decay, lerp(0.02, 0.08, s.rigor));
          b.decay = Math.max(b.decay, lerp(0.02, 0.08, s.rigor));
        }
      }
    }

    // Trim dead nodes and rebuild child map.
    if (nodes.length > 40) {
      const before = nodes.length;
      nodes = nodes.filter((n) => n.life > 0.01 || n.pinned);
      if (nodes.length !== before) {
        children = new Map();
        for (const n of nodes) addChildLink(n.parent, n.id);
      }
    }

    // UI stats.
    updateStats();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);

    // Subtle fog.
    const g = ctx.createRadialGradient(w * 0.5, h * 0.52, 0, w * 0.5, h * 0.52, Math.max(w, h) * 0.7);
    g.addColorStop(0, "rgba(110, 170, 255, 0.05)");
    g.addColorStop(1, "rgba(110, 170, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    rebuildIndex();

    // Edges.
    ctx.lineCap = "round";
    for (const n of nodes) {
      if (n.parent == null || n.life <= 0.02) continue;
      const p = nodesById.get(n.parent);
      if (!p || p.life <= 0.02) continue;
      const a = clamp01(Math.min(n.life, p.life));
      const cracked = n.cracked || p.cracked;
      ctx.strokeStyle = cracked ? `rgba(255, 150, 140, ${0.12 + 0.28 * a})` : `rgba(160, 215, 255, ${0.08 + 0.22 * a})`;
      ctx.lineWidth = cracked ? 1.8 : 1.25;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      const mx = (p.x + n.x) * 0.5 + (rng() - 0.5) * 2;
      const my = (p.y + n.y) * 0.5 + (rng() - 0.5) * 2;
      ctx.quadraticCurveTo(mx, my, n.x, n.y);
      ctx.stroke();
    }

    // Nodes.
    for (const n of nodes) {
      if (n.life <= 0.02) continue;
      const age = (nowMs() - n.born) / 1000;
      const rBase = lerp(2.6, 4.6, Math.exp(-age * 0.25));
      const r = rBase + Math.min(3.2, n.depth * 0.08);
      const a = clamp01(n.life);
      const cracked = n.cracked;
      const glowA = cracked ? 0.14 : 0.12;

      // Outer glow.
      ctx.fillStyle = cracked
        ? `rgba(255, 150, 140, ${glowA * a})`
        : `rgba(160, 215, 255, ${glowA * a})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Core.
      ctx.fillStyle = cracked
        ? `rgba(255, 180, 170, ${0.5 * a})`
        : `rgba(235, 245, 255, ${0.52 * a})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (n.pinned) {
        ctx.strokeStyle = `rgba(232, 232, 237, ${0.55 * a})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(n.x, n.y, r * 2.0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  let last = nowMs();
  function frame() {
    const t = nowMs();
    const dt = Math.min(42, Math.max(8, t - last));
    last = t;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function bindUI() {
    window.addEventListener("resize", () => {
      resize();
    });

    canvas.addEventListener("pointermove", onPointer);
    canvas.addEventListener("pointerdown", (e) => {
      pointer.down = true;
      onPointer(e);
    });
    canvas.addEventListener("pointerup", () => {
      pointer.down = false;
    });
    canvas.addEventListener("click", onClickPlant);

    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (k === "r") {
        hardReset(true);
      } else if (k === "m") {
        if (ui.mute) ui.mute.checked = !ui.mute.checked;
      } else if (k === "s") {
        saveState();
      } else if (k === "l") {
        loadState();
      } else if (k === " ") {
        ensureAudio();
        if (audio && audio.state === "suspended") audio.resume().catch(() => {});
        plantAt(w * 0.5 + (rng() - 0.5) * 30, h * 0.62 + (rng() - 0.5) * 30, selected ? selected.id : null, selected ? selected.depth + 1 : 0, null);
      } else if (k === "escape") {
        if (selected) selected.pinned = false;
        selected = null;
        if (ui.selectedFormula) ui.selectedFormula.textContent = "None";
      }
    });

    if (ui.btnReset) ui.btnReset.addEventListener("click", () => hardReset(true));
    if (ui.btnNewSeed) ui.btnNewSeed.addEventListener("click", () => {
      setSeed(seedFromCrypto());
      hardReset(true);
    });
    if (ui.btnSave) ui.btnSave.addEventListener("click", () => saveState());
    if (ui.btnLoad) ui.btnLoad.addEventListener("click", () => {
      if (!loadState()) hardReset(true);
    });
  }

  function init() {
    setSeed(seed);
    resize();
    bindUI();
    if (!loadState()) hardReset(true);
    updateStats();
    requestAnimationFrame(() => {
      last = nowMs();
      frame();
    });
  }

  init();
})();
