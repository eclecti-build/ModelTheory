(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    btnReset: document.getElementById("btnReset"),
    btnMute: document.getElementById("btnMute"),
    btnSave: document.getElementById("btnSave"),
    btnLoad: document.getElementById("btnLoad"),
    rename: document.getElementById("rename"),
    toast: document.getElementById("toast"),
  };

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let W = 0;
  let H = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width));
    H = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  const rng = (() => {
    let s = (Math.random() * 2 ** 32) >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  })();

  const DEFAULT_WORDS = [
    "∃ a witness",
    "∀ x",
    "a = a",
    "x ∈ X",
    "f preserves",
    "compact",
    "consistent",
    "satisfiable",
    "type",
    "diagram",
    "extension",
    "elementary",
    "ultrafilter",
    "definable",
    "structure",
    "language",
    "model",
    "proof sketch",
    "counterexample",
    "limit",
    "rank",
    "invariant",
  ];

  function toast(msg) {
    ui.toast.textContent = msg;
    ui.toast.classList.add("show");
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => ui.toast.classList.remove("show"), 1300);
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function len2(x, y) {
    return x * x + y * y;
  }

  function pick(arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  const state = {
    nodes: [],
    edges: [],
    t: 0,
    dragId: null,
    dragOffset: { x: 0, y: 0 },
    pointer: { x: W / 2, y: H / 2, down: false },
    sound: { enabled: false },
  };

  function newNode(x, y, label) {
    const r = 14 + Math.floor(rng() * 10);
    const node = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Math.floor(rng() * 1e12)),
      x,
      y,
      vx: (rng() - 0.5) * 0.9,
      vy: (rng() - 0.5) * 0.9,
      r,
      label: label ?? pick(DEFAULT_WORDS),
      hue: Math.floor(200 + rng() * 90),
    };
    state.nodes.push(node);
    return node;
  }

  function reset(seedCount = 16) {
    state.nodes = [];
    state.edges = [];
    state.dragId = null;
    for (let i = 0; i < seedCount; i++) {
      newNode(rng() * W, rng() * H);
    }
    toast("Reset.");
  }

  function nearestNode(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const n of state.nodes) {
      const d = len2(n.x - x, n.y - y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return { node: best, d2: bestD };
  }

  function rebuildEdges() {
    const maxD = Math.min(220, Math.max(120, Math.sqrt(W * H) * 0.17));
    const maxD2 = maxD * maxD;
    const edges = [];
    for (let i = 0; i < state.nodes.length; i++) {
      const a = state.nodes[i];
      let near = [];
      for (let j = 0; j < state.nodes.length; j++) {
        if (i === j) continue;
        const b = state.nodes[j];
        const d2 = len2(a.x - b.x, a.y - b.y);
        if (d2 < maxD2) near.push({ j, d2 });
      }
      near.sort((p, q) => p.d2 - q.d2);
      near = near.slice(0, 3);
      for (const n of near) {
        const b = state.nodes[n.j];
        if (a.id < b.id) edges.push({ a: a.id, b: b.id, w: 1 - Math.sqrt(n.d2) / maxD });
      }
    }
    state.edges = edges;
  }

  // Audio (simple, optional)
  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);
    audio = { ac, master };
    return audio;
  }

  function setSoundEnabled(enabled) {
    state.sound.enabled = enabled;
    ui.btnMute.setAttribute("aria-pressed", enabled ? "true" : "false");
    ui.btnMute.textContent = enabled ? "Sound: on" : "Sound: off";
    const a = ensureAudio();
    if (!a) {
      state.sound.enabled = false;
      ui.btnMute.setAttribute("aria-pressed", "false");
      ui.btnMute.textContent = "Sound: off";
      toast("Audio not available.");
      return;
    }
    if (a.ac.state === "suspended") a.ac.resume().catch(() => {});
    a.master.gain.setTargetAtTime(enabled ? 0.08 : 0.0, a.ac.currentTime, 0.02);
  }

  function ping(intensity) {
    if (!state.sound.enabled) return;
    const a = ensureAudio();
    if (!a) return;
    const t0 = a.ac.currentTime;
    const o = a.ac.createOscillator();
    const g = a.ac.createGain();
    o.type = "triangle";
    o.frequency.value = 220 + intensity * 520;
    g.gain.value = 0.0;
    o.connect(g);
    g.connect(a.master);
    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(0.18 * clamp(intensity, 0.05, 1), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    o.start(t0);
    o.stop(t0 + 0.2);
  }

  const STORAGE_KEY = "mt_oyh_97k_axiom_drift_v1";

  function save() {
    const payload = {
      v: 1,
      nodes: state.nodes.map((n) => ({ x: n.x / W, y: n.y / H, label: n.label, hue: n.hue })),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      toast("Saved.");
    } catch {
      toast("Could not save.");
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        toast("Nothing saved.");
        return;
      }
      const payload = JSON.parse(raw);
      if (!payload || payload.v !== 1 || !Array.isArray(payload.nodes)) {
        toast("Save format mismatch.");
        return;
      }
      state.nodes = [];
      state.edges = [];
      state.dragId = null;
      for (const n of payload.nodes.slice(0, 60)) {
        const nn = newNode(clamp(n.x, 0, 1) * W, clamp(n.y, 0, 1) * H, String(n.label ?? pick(DEFAULT_WORDS)));
        nn.hue = typeof n.hue === "number" ? n.hue : nn.hue;
      }
      toast("Loaded.");
    } catch {
      toast("Could not load.");
    }
  }

  function renameNearest(newLabel) {
    const { node } = nearestNode(state.pointer.x, state.pointer.y);
    if (!node) return;
    const label = String(newLabel || "").trim();
    if (!label) return;
    node.label = label.slice(0, 44);
    ping(0.7);
    toast("Renamed.");
  }

  function beginDrag(x, y) {
    const { node, d2 } = nearestNode(x, y);
    if (!node) return;
    if (d2 > (node.r + 28) * (node.r + 28)) return;
    state.dragId = node.id;
    state.dragOffset.x = node.x - x;
    state.dragOffset.y = node.y - y;
    ping(0.35);
  }

  function moveDrag(x, y) {
    if (!state.dragId) return;
    const node = state.nodes.find((n) => n.id === state.dragId);
    if (!node) return;
    const tx = x + state.dragOffset.x;
    const ty = y + state.dragOffset.y;
    node.vx += (tx - node.x) * 0.06;
    node.vy += (ty - node.y) * 0.06;
  }

  function endDrag() {
    if (!state.dragId) return;
    state.dragId = null;
    ping(0.2);
  }

  function dropNode(x, y) {
    newNode(x, y);
    ping(0.55);
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      state.pointer.down = true;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      state.pointer.x = x;
      state.pointer.y = y;
      beginDrag(x, y);
      canvas.setPointerCapture(e.pointerId);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      state.pointer.x = x;
      state.pointer.y = y;
      moveDrag(x, y);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      state.pointer.down = false;
      endDrag();
      canvas.releasePointerCapture(e.pointerId);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "dblclick",
    (e) => {
      const rect = canvas.getBoundingClientRect();
      dropNode(e.clientX - rect.left, e.clientY - rect.top);
    },
    { passive: true }
  );

  ui.btnReset.addEventListener("click", () => reset(), { passive: true });
  ui.btnSave.addEventListener("click", () => save(), { passive: true });
  ui.btnLoad.addEventListener("click", () => load(), { passive: true });
  ui.btnMute.addEventListener("click", () => setSoundEnabled(!state.sound.enabled), { passive: true });

  ui.rename.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      renameNearest(ui.rename.value);
      ui.rename.value = "";
      ui.rename.blur();
    } else if (e.key === "Escape") {
      ui.rename.value = "";
      ui.rename.blur();
    }
  });

  function step(dt) {
    const centerPull = 0.0009;
    const repulsion = 1200;
    const damping = 0.985;

    // Soft n-body repulsion.
    for (let i = 0; i < state.nodes.length; i++) {
      const a = state.nodes[i];
      for (let j = i + 1; j < state.nodes.length; j++) {
        const b = state.nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 20;
        const f = repulsion / d2;
        const fx = (dx / Math.sqrt(d2)) * f;
        const fy = (dy / Math.sqrt(d2)) * f;
        a.vx += fx * dt;
        a.vy += fy * dt;
        b.vx -= fx * dt;
        b.vy -= fy * dt;
      }
    }

    for (const n of state.nodes) {
      const cx = W * 0.5 - n.x;
      const cy = H * 0.5 - n.y;
      n.vx += cx * centerPull * dt;
      n.vy += cy * centerPull * dt;

      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx * dt;
      n.y += n.vy * dt;

      const pad = 18;
      if (n.x < pad) {
        n.x = pad;
        n.vx *= -0.55;
      }
      if (n.x > W - pad) {
        n.x = W - pad;
        n.vx *= -0.55;
      }
      if (n.y < pad) {
        n.y = pad;
        n.vy *= -0.55;
      }
      if (n.y > H - pad) {
        n.y = H - pad;
        n.vy *= -0.55;
      }
    }
  }

  function draw() {
    // Background
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#070913");
    g.addColorStop(0.6, "#090b1d");
    g.addColorStop(1, "#05040b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    rebuildEdges();

    // Edges
    ctx.lineCap = "round";
    for (const e of state.edges) {
      const a = state.nodes.find((n) => n.id === e.a);
      const b = state.nodes.find((n) => n.id === e.b);
      if (!a || !b) continue;
      const w = clamp(e.w, 0, 1);
      ctx.strokeStyle = `rgba(170, 200, 255, ${0.06 + w * 0.22})`;
      ctx.lineWidth = 1 + w * 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Nodes
    const { node: near } = nearestNode(state.pointer.x, state.pointer.y);
    for (const n of state.nodes) {
      const isNear = near && near.id === n.id;
      const ring = isNear ? 1 : 0;

      ctx.fillStyle = `hsla(${n.hue}, 80%, 62%, ${0.16 + ring * 0.08})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 8 + ring * 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${n.hue}, 90%, 72%, ${0.75 + ring * 0.15})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r * (0.72 + ring * 0.05), 0, Math.PI * 2);
      ctx.fill();

      // Label
      ctx.font = `${12 + (n.r - 14) * 0.25}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.fillText(n.label, n.x, n.y - (n.r + 18));
    }

    // Hint bubble for nearest
    if (near) {
      const m = 12;
      const text = `Nearest: ${near.label}`;
      ctx.font = `12px ui-sans-serif, system-ui`;
      const w = ctx.measureText(text).width + m * 2;
      const x = clamp(near.x - w / 2, 12, W - 12 - w);
      const y = clamp(near.y + 16, 56, H - 16 - 28);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.strokeStyle = "rgba(255,255,255,0.10)";
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, w, 26, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x + w / 2, y + 13);
    }
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  let last = performance.now();
  function frame(now) {
    const dt = clamp((now - last) / 16.666, 0.2, 2.0);
    last = now;
    state.t += dt;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // Boot
  reset();
  requestAnimationFrame(frame);

  // First interaction often required to unlock audio
  window.addEventListener(
    "pointerdown",
    () => {
      if (!audio) ensureAudio();
      if (audio && audio.ac.state === "suspended") audio.ac.resume().catch(() => {});
    },
    { passive: true, once: true }
  );
})();

