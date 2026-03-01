(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    help: document.getElementById("help"),
    pulse: document.getElementById("pulse"),
    clear: document.getElementById("clear"),
    sound: document.getElementById("sound"),
    modeSeed: document.getElementById("mode-seed"),
    modeLink: document.getElementById("mode-link"),
    modeErase: document.getElementById("mode-erase"),
  };

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  const state = {
    w: 0,
    h: 0,
    t: 0,
    mode: "seed", // seed | link | erase
    showHelp: true,
    pointer: { x: 0, y: 0, down: false },
    drag: { active: false, fromId: null },
    energy: 0,
    nodes: /** @type {Node[]} */ ([]),
    edges: /** @type {Edge[]} */ ([]),
    nodesById: new Map(),
    nextId: 1,
    soundOn: false,
    audio: /** @type {null | AudioState} */ (null),
  };

  const palette = {
    bg: "#0b0d12",
    ink: "#e9ecf5",
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function now() {
    return performance.now() * 0.001;
  }

  function pickLabel(n) {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const a = A[n % 26];
    const b = A[(Math.floor(n / 26) + 7) % 26];
    return a + b;
  }

  class Node {
    /**
     * @param {number} id
     * @param {number} x
     * @param {number} y
     */
    constructor(id, x, y) {
      this.id = id;
      this.x = x;
      this.y = y;
      this.vx = (Math.random() - 0.5) * 20;
      this.vy = (Math.random() - 0.5) * 20;
      this.value = Math.random();
      this.bias = (Math.random() - 0.5) * 0.15;
      this.hue = Math.floor(200 + Math.random() * 120);
      this.label = pickLabel(id);
      this.radius = 10 + Math.random() * 6;
      this.pulse = 0;
    }
  }

  class Edge {
    /**
     * @param {number} a
     * @param {number} b
     * @param {number} rest
     * @param {number} strength
     */
    constructor(a, b, rest, strength) {
      this.a = a;
      this.b = b;
      this.rest = rest;
      this.strength = strength;
      this.phase = Math.random() * Math.PI * 2;
      this.heat = 0;
    }
  }

  function resize() {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setMode(mode) {
    state.mode = mode;
    ui.modeSeed.setAttribute("aria-pressed", mode === "seed" ? "true" : "false");
    ui.modeLink.setAttribute("aria-pressed", mode === "link" ? "true" : "false");
    ui.modeErase.setAttribute("aria-pressed", mode === "erase" ? "true" : "false");
    canvas.style.cursor = mode === "link" ? "cell" : "crosshair";
  }

  function nearestNode(x, y, maxDist) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (const n of state.nodes) {
      const d2 = dist2(x, y, n.x, n.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    return best;
  }

  function edgeHit(x, y, threshold) {
    // simple segment distance check
    let best = null;
    let bestD = threshold;
    for (const e of state.edges) {
      const a = state.nodesById.get(e.a);
      const b = state.nodesById.get(e.b);
      if (!a || !b) continue;
      const d = pointToSegmentDistance(x, y, a.x, a.y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  function pointToSegmentDistance(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const apx = px - ax;
    const apy = py - ay;
    const ab2 = abx * abx + aby * aby || 1e-6;
    let t = (apx * abx + apy * aby) / ab2;
    t = clamp(t, 0, 1);
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function addNode(x, y) {
    const n = new Node(state.nextId++, x, y);
    state.nodes.push(n);
    state.nodesById.set(n.id, n);
    tickSound("seed", n.value, 0.8);
    return n;
  }

  function addEdge(aId, bId) {
    if (aId === bId) return null;
    const a = state.nodesById.get(aId);
    const b = state.nodesById.get(bId);
    if (!a || !b) return null;

    // avoid duplicates
    for (const e of state.edges) {
      if ((e.a === aId && e.b === bId) || (e.a === bId && e.b === aId)) return e;
    }

    const d = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
    const rest = clamp(d, 40, 260);
    const strength = clamp(1 / (0.2 + d / 220), 0.25, 1.0);
    const e = new Edge(aId, bId, rest, strength);
    state.edges.push(e);
    tickSound("link", (a.value + b.value) * 0.5, 0.7);
    return e;
  }

  function removeNode(id) {
    state.nodes = state.nodes.filter((n) => n.id !== id);
    state.nodesById.delete(id);
    state.edges = state.edges.filter((e) => e.a !== id && e.b !== id);
    tickSound("erase", 0.12, 0.6);
  }

  function removeEdge(edge) {
    const idx = state.edges.indexOf(edge);
    if (idx >= 0) state.edges.splice(idx, 1);
    tickSound("erase", 0.1, 0.5);
  }

  function clearAll() {
    state.nodes.length = 0;
    state.edges.length = 0;
    state.nodesById.clear();
    state.nextId = 1;
    state.energy = 0;
    tickSound("clear", 0.06, 0.8);
  }

  function pulse() {
    state.energy = Math.min(1.6, state.energy + 0.55);
    for (const n of state.nodes) n.pulse = Math.max(n.pulse, 1);
    for (const e of state.edges) e.heat = Math.max(e.heat, 0.7);
    tickSound("pulse", 0.55, 1.0);
  }

  function step(dt) {
    state.t += dt;
    const nodes = state.nodes;
    const edges = state.edges;

    // mild boundary "gravity" toward center
    const cx = state.w * 0.5;
    const cy = state.h * 0.54;

    const repulseK = 2200;
    const damp = Math.pow(0.00035, dt);
    const centerK = 0.09;
    const energy = state.energy;

    // repulsion
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 28;
        const inv = 1 / d2;
        const f = repulseK * inv * inv;
        dx *= f;
        dy *= f;
        a.vx += dx * dt;
        a.vy += dy * dt;
        b.vx -= dx * dt;
        b.vy -= dy * dt;
      }
    }

    // constraints (springs) + value mixing
    for (const e of edges) {
      const a = state.nodesById.get(e.a);
      const b = state.nodesById.get(e.b);
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      const err = d - e.rest;

      const nx = dx / d;
      const ny = dy / d;

      const k = (0.35 + 0.6 * energy) * e.strength;
      const f = err * k;

      a.vx += nx * f * dt;
      a.vy += ny * f * dt;
      b.vx -= nx * f * dt;
      b.vy -= ny * f * dt;

      // "truth mixing" that depends on tension and a slowly rotating phase
      const phase = e.phase + state.t * 0.6;
      const mix = clamp(0.02 + 0.04 * energy + 0.015 * Math.sin(phase), 0.008, 0.11);
      const tension = clamp(Math.abs(err) / 120, 0, 1);
      const relax = 1 - 0.55 * tension;
      const av = a.value;
      const bv = b.value;
      a.value = clamp(lerp(av, bv, mix * relax) + a.bias * dt, 0, 1);
      b.value = clamp(lerp(bv, av, mix * relax) + b.bias * dt, 0, 1);

      e.heat = clamp(e.heat + (0.25 * energy + 0.6 * tension) * dt - 0.35 * dt, 0, 1);
    }

    // integrate
    for (const n of nodes) {
      // center pull keeps the system together
      n.vx += (cx - n.x) * centerK * dt;
      n.vy += (cy - n.y) * centerK * dt;

      n.vx *= damp;
      n.vy *= damp;

      n.x += n.vx * dt;
      n.y += n.vy * dt;

      // soft bounds
      const pad = 24;
      if (n.x < pad) n.vx += (pad - n.x) * 1.9 * dt;
      if (n.x > state.w - pad) n.vx -= (n.x - (state.w - pad)) * 1.9 * dt;
      if (n.y < pad) n.vy += (pad - n.y) * 1.9 * dt;
      if (n.y > state.h - pad) n.vy -= (n.y - (state.h - pad)) * 1.9 * dt;

      n.pulse = Math.max(0, n.pulse - dt * 0.85);
    }

    state.energy = Math.max(0, state.energy - dt * 0.15);
  }

  function drawGrid() {
    const step = 64;
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.strokeStyle = "#cbd5ff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (state.t * 12) % step; x < state.w + step; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.h);
    }
    for (let y = (state.t * 10) % step; y < state.h + step; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(state.w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    // trailing clear
    ctx.fillStyle = "rgba(11, 13, 18, 0.20)";
    ctx.fillRect(0, 0, state.w, state.h);

    drawGrid();

    // edges
    for (const e of state.edges) {
      const a = state.nodesById.get(e.a);
      const b = state.nodesById.get(e.b);
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      const tension = clamp(Math.abs(d - e.rest) / 140, 0, 1);

      const hue = 190 + 110 * (0.35 + 0.65 * (1 - tension));
      const alpha = 0.12 + 0.32 * e.heat;
      const w = 1 + 2.0 * e.heat;

      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const bend = (Math.sin(e.phase + state.t * 0.7) * 0.55 + a.value - b.value) * 22;
      const nx = (-dy / d) * bend;
      const ny = (dx / d) * bend;

      ctx.strokeStyle = `hsla(${hue.toFixed(1)}, 90%, 70%, ${alpha.toFixed(3)})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx + nx, my + ny, b.x, b.y);
      ctx.stroke();
    }

    // link preview
    if (state.drag.active && state.drag.fromId != null) {
      const a = state.nodesById.get(state.drag.fromId);
      if (a) {
        ctx.strokeStyle = "rgba(160, 190, 255, 0.35)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(state.pointer.x, state.pointer.y);
        ctx.stroke();
      }
    }

    // nodes
    for (const n of state.nodes) {
      const glow = 0.25 + 0.6 * n.pulse;
      const hue = n.hue + (n.value - 0.5) * 55;
      const r = n.radius + 8 * n.pulse;

      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 2.9);
      g.addColorStop(0, `hsla(${hue}, 95%, 70%, ${0.55 * glow})`);
      g.addColorStop(1, "rgba(11, 13, 18, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${hue}, 90%, 78%, ${0.9})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 255, 255, ${0.15 + 0.35 * glow})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius + 2.5, 0, Math.PI * 2);
      ctx.stroke();

      // label
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "rgba(5, 7, 11, 0.85)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(n.label, n.x, n.y + 0.5);
      ctx.restore();
    }
  }

  // ------- sound (optional, user must toggle) -------

  /**
   * @typedef {object} AudioState
   * @property {AudioContext} ctx
   * @property {GainNode} master
   * @property {BiquadFilterNode} lp
   * @property {OscillatorNode} drone
   * @property {GainNode} droneGain
   */

  async function ensureAudio() {
    if (state.audio) return state.audio;
    if (!("AudioContext" in window || "webkitAudioContext" in window)) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    /** @type {AudioContext} */
    const aCtx = new AC();
    const master = aCtx.createGain();
    master.gain.value = 0.18;
    const lp = aCtx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    lp.Q.value = 0.6;
    lp.connect(master);
    master.connect(aCtx.destination);

    const drone = aCtx.createOscillator();
    drone.type = "sine";
    drone.frequency.value = 48;
    const droneGain = aCtx.createGain();
    droneGain.gain.value = 0.0;
    drone.connect(droneGain);
    droneGain.connect(lp);
    drone.start();

    state.audio = { ctx: aCtx, master, lp, drone, droneGain };
    return state.audio;
  }

  function tickSound(kind, v, amp) {
    if (!state.soundOn) return;
    const a = state.audio;
    if (!a) return;
    const t = a.ctx.currentTime;

    // tiny envelope
    const g = a.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12 * amp, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    g.connect(a.lp);

    const o = a.ctx.createOscillator();
    const base = 180 + 520 * v;
    const det = kind === "erase" ? -40 : kind === "pulse" ? 22 : 0;
    o.type = kind === "erase" ? "triangle" : "sine";
    o.frequency.setValueAtTime(base + det, t);
    o.frequency.exponentialRampToValueAtTime(base * 0.84, t + 0.18);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.24);
  }

  // ------- events -------

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (state.w / rect.width),
      y: (ev.clientY - rect.top) * (state.h / rect.height),
    };
  }

  canvas.addEventListener("pointerdown", async (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.down = true;

    const near = nearestNode(p.x, p.y, 18);
    if (state.mode === "seed") {
      if (!near) addNode(p.x, p.y);
      else {
        near.pulse = 1;
        near.value = clamp(near.value + 0.1, 0, 1);
        tickSound("seed", near.value, 0.55);
      }
      return;
    }

    if (state.mode === "link") {
      if (near) {
        state.drag.active = true;
        state.drag.fromId = near.id;
        near.pulse = Math.max(near.pulse, 0.7);
      } else {
        addNode(p.x, p.y);
      }
      return;
    }

    if (state.mode === "erase") {
      if (near) {
        removeNode(near.id);
        return;
      }
      const eh = edgeHit(p.x, p.y, 8);
      if (eh) removeEdge(eh);
    }
  });

  canvas.addEventListener("pointermove", (ev) => {
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  });

  canvas.addEventListener("pointerup", (ev) => {
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.down = false;

    if (state.mode === "link" && state.drag.active && state.drag.fromId != null) {
      const near = nearestNode(p.x, p.y, 22);
      if (near && near.id !== state.drag.fromId) {
        addEdge(state.drag.fromId, near.id);
        near.pulse = Math.max(near.pulse, 0.7);
      }
    }

    state.drag.active = false;
    state.drag.fromId = null;
  });

  canvas.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
  });

  // buttons
  ui.modeSeed.addEventListener("click", () => setMode("seed"));
  ui.modeLink.addEventListener("click", () => setMode("link"));
  ui.modeErase.addEventListener("click", () => setMode("erase"));
  ui.pulse.addEventListener("click", () => pulse());
  ui.clear.addEventListener("click", () => clearAll());

  ui.sound.addEventListener("click", async () => {
    if (!state.soundOn) {
      const a = await ensureAudio();
      if (!a) return;
      await a.ctx.resume().catch(() => {});
      state.soundOn = true;
      ui.sound.setAttribute("aria-pressed", "true");
      a.droneGain.gain.setTargetAtTime(0.06, a.ctx.currentTime, 0.12);
      tickSound("pulse", 0.35, 0.8);
    } else {
      state.soundOn = false;
      ui.sound.setAttribute("aria-pressed", "false");
      if (state.audio) {
        state.audio.droneGain.gain.setTargetAtTime(0.0, state.audio.ctx.currentTime, 0.08);
      }
    }
  });

  window.addEventListener("keydown", async (ev) => {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    if (k === "1") setMode("seed");
    if (k === "2") setMode("link");
    if (k === "3") setMode("erase");
    if (k === "c") clearAll();
    if (k === "h") {
      state.showHelp = !state.showHelp;
      ui.help.style.display = state.showHelp ? "block" : "none";
    }
    if (k === " " || k === "spacebar") {
      ev.preventDefault();
      pulse();
    }
    if (k === "s") {
      ui.sound.click();
    }
  });

  // ------- boot -------

  function seedInitial() {
    const n = 7;
    const r = Math.min(state.w, state.h) * 0.22;
    const cx = state.w * 0.5;
    const cy = state.h * 0.56;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      addNode(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    // some links
    for (let i = 0; i < state.nodes.length; i++) {
      const a = state.nodes[i].id;
      const b = state.nodes[(i + 1) % state.nodes.length].id;
      addEdge(a, b);
      if (i % 2 === 0) addEdge(a, state.nodes[(i + 3) % state.nodes.length].id);
    }
    pulse();
  }

  let last = now();
  function frame() {
    const t = now();
    let dt = t - last;
    last = t;
    dt = clamp(dt, 0.001, 0.033);

    // a clean first frame
    if (state.t === 0) {
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, state.w, state.h);
    }

    step(dt);
    draw();

    requestAnimationFrame(frame);
  }

  function boot() {
    resize();
    setMode("seed");
    ui.help.style.display = "block";
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, state.w, state.h);
    seedInitial();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => {
    resize();
  });

  boot();
})();

