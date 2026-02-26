/* Handmade Network (gtn-aa9) */
(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const hudHint = document.getElementById("hint");
  const panel = document.getElementById("panel");
  const soundBtn = document.getElementById("soundBtn");
  const helpBtn = document.getElementById("helpBtn");
  const clearBtn = document.getElementById("clearBtn");
  const closeBtn = document.getElementById("closeBtn");

  const TAU = Math.PI * 2;

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let dpr = DPR();
  let w = 1;
  let h = 1;

  function resize() {
    dpr = DPR();
    w = Math.max(1, Math.floor(window.innerWidth));
    h = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const WORDS = [
    "grain",
    "fold",
    "witness",
    "thread",
    "hinge",
    "echo",
    "proof",
    "edge",
    "field",
    "spark",
    "drift",
    "hold",
    "trace",
    "logic",
    "care",
    "map",
    "glow",
    "salt",
    "slow",
    "pulse",
    "noise",
    "knot",
    "open",
    "close",
    "near",
    "far",
    "tender",
    "shape",
    "weight",
    "note",
    "turn",
    "seek",
    "doubt",
    "keep",
    "light",
    "dark",
    "almost",
    "enough",
  ];

  function randWord() {
    const roll = Math.random();
    if (roll < 0.78) return WORDS[(Math.random() * WORDS.length) | 0];
    const a = ["tri", "con", "sub", "in", "out", "over", "under", "meta", "para", "pre", "post"];
    const b = ["late", "mute", "fold", "tide", "sign", "sense", "pulse", "glass", "grain", "drift"];
    const c = ["ing", "s", "ed", "", "", ""];
    return `${a[(Math.random() * a.length) | 0]}${b[(Math.random() * b.length) | 0]}${c[(Math.random() * c.length) | 0]}`;
  }

  const state = {
    running: true,
    nodes: /** @type {Node[]} */ ([]),
    edges: /** @type {Edge[]} */ ([]),
    pings: /** @type {Ping[]} */ ([]),
    pointer: {
      down: false,
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      draggingId: null,
      dragDx: 0,
      dragDy: 0,
      shift: false,
      heldMs: 0,
    },
    maxNodes: 140,
    lastT: 0,
  };

  /**
   * @typedef {{id:number,x:number,y:number,vx:number,vy:number,r:number,m:number,hue:number,label:string,anchor:boolean,heat:number}} Node
   * @typedef {{a:number,b:number,rest:number,stiff:number}} Edge
   * @typedef {{x:number,y:number,life:number,seed:number}} Ping
   */

  let nextId = 1;

  function addPing(x, y, seed) {
    state.pings.push({ x, y, life: 1, seed });
    if (state.pings.length > 140) state.pings.splice(0, state.pings.length - 140);
  }

  function addNode(x, y, opts = {}) {
    const anchor = !!opts.anchor;
    const hue = (Math.random() * 360) | 0;
    const r = anchor ? 13 + Math.random() * 6 : 10 + Math.random() * 5;
    const m = anchor ? 2.6 : 1.25;
    const n = {
      id: nextId++,
      x,
      y,
      vx: (Math.random() - 0.5) * 30,
      vy: (Math.random() - 0.5) * 30,
      r,
      m,
      hue,
      label: opts.label || randWord(),
      anchor,
      heat: 0,
    };
    state.nodes.push(n);
    if (state.nodes.length > state.maxNodes) state.nodes.splice(0, state.nodes.length - state.maxNodes);

    connectNewNode(n);
    addPing(x, y, n.id * 997);
    return n;
  }

  function getNodeIndexById(id) {
    for (let i = 0; i < state.nodes.length; i++) if (state.nodes[i].id === id) return i;
    return -1;
  }

  function connectNewNode(n) {
    const nodes = state.nodes;
    if (nodes.length <= 1) return;

    const candidates = [];
    for (let i = 0; i < nodes.length; i++) {
      const o = nodes[i];
      if (o.id === n.id) continue;
      const dx = o.x - n.x;
      const dy = o.y - n.y;
      const d2 = dx * dx + dy * dy;
      candidates.push({ id: o.id, d2 });
    }
    candidates.sort((a, b) => a.d2 - b.d2);

    const k = clamp(2 + ((Math.random() * 2) | 0), 1, 4);
    for (let i = 0; i < Math.min(k, candidates.length); i++) {
      const otherId = candidates[i].id;
      const oIdx = getNodeIndexById(otherId);
      if (oIdx < 0) continue;
      const o = state.nodes[oIdx];
      const dx = o.x - n.x;
      const dy = o.y - n.y;
      const dist = Math.max(20, Math.sqrt(dx * dx + dy * dy));
      state.edges.push({
        a: n.id,
        b: otherId,
        rest: dist * (0.85 + Math.random() * 0.35),
        stiff: 0.12 + Math.random() * 0.12,
      });
    }

    if (state.edges.length > 360) state.edges.splice(0, state.edges.length - 360);
  }

  function clearAll() {
    state.nodes.length = 0;
    state.edges.length = 0;
    state.pings.length = 0;
    nextId = 1;
    hint("Cleared. Click to start again.");
  }

  function hint(text) {
    hudHint.textContent = text;
  }

  function togglePanel(force) {
    const next = typeof force === "boolean" ? force : panel.hidden;
    panel.hidden = !next;
  }

  function distToNode(n, x, y) {
    const dx = n.x - x;
    const dy = n.y - y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function hitNode(x, y) {
    let best = null;
    let bestD = 1e9;
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const n = state.nodes[i];
      const d = distToNode(n, x, y);
      if (d < n.r + 10 && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = e.clientX - rect.left;
    state.pointer.y = e.clientY - rect.top;
    state.pointer.shift = !!e.shiftKey;
  }

  const audio = (() => {
    /** @type {{supported:boolean, enabled:boolean, ready:boolean, ctx:AudioContext|null, master:GainNode|null, voices:Voice[]}} */
    const a = {
      supported: false,
      enabled: false,
      ready: false,
      ctx: null,
      master: null,
      voices: [],
    };

    /**
     * @typedef {{osc:OscillatorNode,gain:GainNode,filter:BiquadFilterNode, nodeId:number|null}} Voice
     */

    a.supported = typeof window.AudioContext !== "undefined" || typeof window.webkitAudioContext !== "undefined";

    function makeCtx() {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      return new Ctx({ latencyHint: "interactive" });
    }

    function setupIfNeeded() {
      if (!a.supported || a.ctx) return;
      try {
        a.ctx = makeCtx();
        a.master = a.ctx.createGain();
        a.master.gain.value = 0;
        a.master.connect(a.ctx.destination);

        const waveforms = ["sine", "triangle", "sine", "square", "sine", "triangle", "sine", "triangle"];
        for (let i = 0; i < 8; i++) {
          const osc = a.ctx.createOscillator();
          osc.type = waveforms[i] || "sine";
          osc.frequency.value = 110;

          const filter = a.ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = 900;
          filter.Q.value = 0.6;

          const gain = a.ctx.createGain();
          gain.gain.value = 0;

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(a.master);
          osc.start();

          a.voices.push({ osc, gain, filter, nodeId: null });
        }

        a.ready = true;
      } catch {
        a.ctx = null;
        a.master = null;
        a.voices = [];
        a.ready = false;
      }
    }

    async function enable() {
      setupIfNeeded();
      if (!a.ready || !a.ctx || !a.master) return false;
      try {
        await a.ctx.resume();
      } catch {
        return false;
      }
      a.enabled = true;
      a.master.gain.setTargetAtTime(0.32, a.ctx.currentTime, 0.04);
      return true;
    }

    function disable() {
      if (!a.ctx || !a.master) {
        a.enabled = false;
        return;
      }
      a.enabled = false;
      a.master.gain.setTargetAtTime(0.0, a.ctx.currentTime, 0.03);
      for (const v of a.voices) v.nodeId = null;
    }

    function update() {
      if (!a.enabled || !a.ctx) return;

      const now = a.ctx.currentTime;
      const nodes = state.nodes;
      if (!nodes.length) {
        for (const v of a.voices) v.gain.gain.setTargetAtTime(0.0, now, 0.05);
        return;
      }

      const ranked = nodes
        .map((n) => {
          const speed = Math.sqrt(n.vx * n.vx + n.vy * n.vy);
          const score = (n.anchor ? 0.2 : 1.0) * (0.25 + speed) + n.heat * 0.6;
          return { id: n.id, score };
        })
        .sort((a, b) => b.score - a.score);

      for (let i = 0; i < a.voices.length; i++) {
        const v = a.voices[i];
        const pick = ranked[i];
        v.nodeId = pick ? pick.id : null;
      }

      for (const v of a.voices) {
        if (v.nodeId == null) {
          v.gain.gain.setTargetAtTime(0.0, now, 0.06);
          continue;
        }
        const idx = getNodeIndexById(v.nodeId);
        if (idx < 0) {
          v.gain.gain.setTargetAtTime(0.0, now, 0.06);
          continue;
        }
        const n = nodes[idx];
        const speed = Math.sqrt(n.vx * n.vx + n.vy * n.vy);
        const base = 90 + (n.hue / 360) * 440;
        const bend = clamp(speed * 16, 0, 220);
        const freq = clamp(base + bend, 55, 1100);
        const g = clamp((speed / 110) * 0.28 + n.heat * 0.08, 0, 0.18);
        const lp = clamp(320 + speed * 8 + n.heat * 400, 220, 2600);

        v.osc.frequency.setTargetAtTime(freq, now, 0.03);
        v.filter.frequency.setTargetAtTime(lp, now, 0.04);
        v.gain.gain.setTargetAtTime(g, now, 0.05);
      }
    }

    function setUi(enabled) {
      soundBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
      soundBtn.textContent = enabled ? "Sound: on" : "Sound: off";
    }

    function remember(enabled) {
      try {
        localStorage.setItem("gtn-aa9:soundWanted", enabled ? "1" : "0");
      } catch {
        /* ignore */
      }
    }

    function wanted() {
      try {
        return localStorage.getItem("gtn-aa9:soundWanted") === "1";
      } catch {
        return false;
      }
    }

    return { a, enable, disable, update, setUi, remember, wanted };
  })();

  async function toggleSound() {
    if (!audio.a.supported) {
      hint("Sound is not supported here.");
      return;
    }
    if (audio.a.enabled) {
      audio.disable();
      audio.setUi(false);
      audio.remember(false);
      hint("Sound off.");
      return;
    }
    const ok = await audio.enable();
    if (!ok) {
      audio.disable();
      audio.setUi(false);
      audio.remember(false);
      hint("Could not start sound. Try again.");
      return;
    }
    audio.setUi(true);
    audio.remember(true);
    hint("Sound on. Drag a node to wake it up.");
  }

  function seedScene() {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const base = Math.min(w, h) * 0.22;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      addNode(cx + Math.cos(a) * base, cy + Math.sin(a) * base, { anchor: i % 4 === 0 });
    }
    hint("Click to add. Drag to shape. Hold to pull.");
  }

  function step(dt) {
    const nodes = state.nodes;
    const edges = state.edges;
    const p = state.pointer;

    const repulse = 820;
    const soft = 90;
    const damping = 0.92;
    const edgeDamp = 0.04;

    // Pairwise repulsion
    if (nodes.length <= 170) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          const d2 = dx * dx + dy * dy + soft;
          const inv = 1 / Math.sqrt(d2);
          dx *= inv;
          dy *= inv;
          const f = (repulse / d2) * dt;
          a.vx += dx * f * b.m;
          a.vy += dy * f * b.m;
          b.vx -= dx * f * a.m;
          b.vy -= dy * f * a.m;
        }
      }
    }

    // Springs
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const ia = getNodeIndexById(e.a);
      const ib = getNodeIndexById(e.b);
      if (ia < 0 || ib < 0) continue;
      const a = nodes[ia];
      const b = nodes[ib];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const ext = dist - e.rest;
      dx /= dist;
      dy /= dist;
      const k = e.stiff;
      const fx = dx * ext * k;
      const fy = dy * ext * k;
      a.vx += fx * dt;
      a.vy += fy * dt;
      b.vx -= fx * dt;
      b.vy -= fy * dt;

      // Gentle edge damping
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      a.vx += rvx * edgeDamp * dt;
      a.vy += rvy * edgeDamp * dt;
      b.vx -= rvx * edgeDamp * dt;
      b.vy -= rvy * edgeDamp * dt;
    }

    // Pull field on hold (unless dragging)
    if (p.down && p.draggingId == null) {
      const strength = 5200 * dt;
      for (const n of nodes) {
        const dx = p.x - n.x;
        const dy = p.y - n.y;
        const d2 = dx * dx + dy * dy + 250;
        const inv = 1 / Math.sqrt(d2);
        const f = (strength / d2) * (n.anchor ? 0.28 : 1.0);
        n.vx += dx * inv * f;
        n.vy += dy * inv * f;
        n.heat = clamp(n.heat + 0.012, 0, 1);
      }
    }

    // Integrate, bounds, drag
    for (const n of nodes) {
      n.heat = Math.max(0, n.heat - dt * 0.32);
      if (p.draggingId === n.id) {
        n.x = p.x + p.dragDx;
        n.y = p.y + p.dragDy;
        n.vx *= 0.35;
        n.vy *= 0.35;
        n.heat = clamp(n.heat + 0.18, 0, 1);
        continue;
      }

      const friction = n.anchor ? 0.88 : damping;
      n.vx *= friction;
      n.vy *= friction;
      n.x += n.vx * dt;
      n.y += n.vy * dt;

      const pad = 18;
      if (n.x < pad) {
        n.x = pad;
        n.vx = Math.abs(n.vx) * 0.45;
      } else if (n.x > w - pad) {
        n.x = w - pad;
        n.vx = -Math.abs(n.vx) * 0.45;
      }
      if (n.y < pad) {
        n.y = pad;
        n.vy = Math.abs(n.vy) * 0.45;
      } else if (n.y > h - pad) {
        n.y = h - pad;
        n.vy = -Math.abs(n.vy) * 0.45;
      }
    }

    // Pings
    for (let i = state.pings.length - 1; i >= 0; i--) {
      state.pings[i].life -= dt * 0.9;
      if (state.pings[i].life <= 0) state.pings.splice(i, 1);
    }
  }

  function draw() {
    // Soft trail background
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(5, 5, 16, 0.12)";
    ctx.fillRect(0, 0, w, h);

    const g = ctx.createRadialGradient(w * 0.25, h * 0.22, 0, w * 0.25, h * 0.22, Math.max(w, h));
    g.addColorStop(0, "rgba(24, 24, 60, 0.10)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Pings
    for (const p of state.pings) {
      const t = 1 - p.life;
      const r = 10 + 120 * t * t;
      ctx.strokeStyle = `rgba(220, 220, 255, ${0.25 * p.life})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.stroke();
    }

    // Edges
    ctx.lineCap = "round";
    const nodes = state.nodes;
    for (let i = 0; i < state.edges.length; i++) {
      const e = state.edges[i];
      const ia = getNodeIndexById(e.a);
      const ib = getNodeIndexById(e.b);
      if (ia < 0 || ib < 0) continue;
      const a = nodes[ia];
      const b = nodes[ib];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const stress = clamp(Math.abs(dist - e.rest) / (e.rest * 0.55), 0, 1);
      const alpha = 0.08 + (1 - stress) * 0.14;

      ctx.strokeStyle = `rgba(232, 232, 255, ${alpha})`;
      ctx.lineWidth = 1 + (1 - stress) * 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Nodes
    for (const n of nodes) {
      const hot = n.heat;
      const core = 0.55 + hot * 0.45;
      const edgeA = 0.2 + hot * 0.3;
      const ring = n.anchor ? 0.55 : 0.42;

      ctx.fillStyle = `hsla(${n.hue}, 80%, 62%, ${core})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = `rgba(240, 240, 255, ${edgeA})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 4.5, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = `rgba(240, 240, 255, ${edgeA * 0.8})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 8.5, 0, TAU * ring);
      ctx.stroke();
    }

    // Labels
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
    for (const n of nodes) {
      const a = 0.22 + n.heat * 0.36;
      ctx.fillStyle = `rgba(232, 232, 237, ${a})`;
      ctx.fillText(n.label, n.x, n.y - (n.anchor ? 24 : 20));
    }

    // Pull indicator
    const p = state.pointer;
    if (p.down && p.draggingId == null) {
      const pulse = 0.5 + 0.5 * Math.sin((performance.now() / 1000) * 3.2);
      ctx.strokeStyle = `rgba(232, 232, 237, ${0.05 + pulse * 0.07})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18 + pulse * 10, 0, TAU);
      ctx.stroke();
    }
  }

  function frame(t) {
    const last = state.lastT || t;
    const dt = clamp((t - last) / 1000, 0, 0.033);
    state.lastT = t;

    if (state.running) step(dt);
    audio.update();
    draw();
    requestAnimationFrame(frame);
  }

  // Events
  window.addEventListener("resize", resize, { passive: true });

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      setPointerFromEvent(e);
      const p = state.pointer;
      p.down = true;
      p.px = p.x;
      p.py = p.y;
      p.heldMs = 0;

      const hit = hitNode(p.x, p.y);
      if (hit) {
        p.draggingId = hit.id;
        p.dragDx = hit.x - p.x;
        p.dragDy = hit.y - p.y;
        hit.heat = clamp(hit.heat + 0.35, 0, 1);
        hint("Dragging. Release to let it swing.");
      } else {
        p.draggingId = null;
        p.dragDx = 0;
        p.dragDy = 0;
      }
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      setPointerFromEvent(e);
      const p = state.pointer;
      if (!p.down) return;
      p.heldMs += 16;
    },
    { passive: true },
  );

  function onUp(e) {
    setPointerFromEvent(e);
    const p = state.pointer;
    if (!p.down) return;
    p.down = false;

    const dx = p.x - p.px;
    const dy = p.y - p.py;
    const moved = Math.sqrt(dx * dx + dy * dy) > 6;

    if (p.draggingId != null) {
      p.draggingId = null;
      hint("Click to add a node. Hold to pull.");
      return;
    }

    if (!moved) {
      const anchor = p.shift;
      const n = addNode(p.x, p.y, { anchor });
      if (anchor) {
        n.vx *= 0.15;
        n.vy *= 0.15;
        hint("Anchor placed. It resists, but it still listens.");
      } else {
        hint("Node placed. Add another, or drag one.");
      }
    } else {
      hint("Hold to pull. Click to place.");
    }
  }

  canvas.addEventListener("pointerup", onUp, { passive: true });
  canvas.addEventListener("pointercancel", onUp, { passive: true });

  // Controls
  helpBtn.addEventListener("click", () => togglePanel(true));
  closeBtn.addEventListener("click", () => togglePanel(false));
  panel.addEventListener("click", (e) => {
    if (e.target === panel) togglePanel(false);
  });

  clearBtn.addEventListener("click", () => clearAll());
  soundBtn.addEventListener("click", () => toggleSound());

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      state.running = !state.running;
      hint(state.running ? "Unpaused." : "Paused. Press Space to resume.");
      e.preventDefault();
      return;
    }
    if (e.key === "h" || e.key === "H") {
      togglePanel();
      return;
    }
    if (e.key === "c" || e.key === "C") {
      clearAll();
      return;
    }
    if (e.key === "s" || e.key === "S") {
      toggleSound();
      return;
    }
    if (e.key === "Escape") {
      togglePanel(false);
    }
  });

  // Boot
  resize();
  seedScene();

  if (audio.wanted() && audio.a.supported) {
    hint("Sound is remembered as on. Press S or the sound button to start it.");
  }
  audio.setUi(false);

  // Solid background once, then trails
  ctx.fillStyle = "#050510";
  ctx.fillRect(0, 0, w, h);
  requestAnimationFrame(frame);
})();
