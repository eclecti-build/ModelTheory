(() => {
  "use strict";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element #${id}`);
    return el;
  };

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) throw new Error("2D canvas not available");

  const btnAdd = $("btnAdd");
  const btnSound = $("btnSound");
  const btnPause = $("btnPause");
  const windEl = $("wind");
  const tensionEl = $("tension");
  const toastEl = $("toast");

  const panel = document.querySelector(".panel");
  if (!(panel instanceof HTMLElement)) throw new Error("Missing panel");
  const panelClose = $("panelClose");
  const panelCancel = $("panelCancel");
  const panelOk = $("panelOk");
  const labelInput = $("labelInput");

  const STORE_KEY = "xpd-n3t.constraint-garden.v1";

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function nowMs() {
    return performance.now();
  }

  let toastTimeout = 0;
  function toast(msg, ms = 1400) {
    toastEl.textContent = msg;
    toastEl.style.opacity = "1";
    if (toastTimeout) window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      toastEl.style.opacity = "0.85";
      toastTimeout = 0;
    }, ms);
  }

  function fnv1a32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function hashHue(label) {
    const h = fnv1a32(label);
    return h % 360;
  }

  function hashWeight(label) {
    const h = fnv1a32(label + "::mass");
    return 0.8 + (h % 140) / 100;
  }

  function pxRatio() {
    return Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  }

  let W = 1;
  let H = 1;
  let DPR = 1;

  function resize() {
    DPR = pxRatio();
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width * DPR));
    H = Math.max(1, Math.floor(rect.height * DPR));
    canvas.width = W;
    canvas.height = H;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(DPR, DPR);
  }

  const state = {
    nodes: /** @type {Node[]} */ ([]),
    edges: /** @type {Edge[]} */ ([]),
    paused: false,
    pointer: {
      x: 0,
      y: 0,
      down: false,
      draggingId: null,
      dragDx: 0,
      dragDy: 0,
      linkStartId: null,
    },
    selectedId: null,
    pendingPlant: null, // {x,y}
    lastT: nowMs(),
    clearArmedUntil: 0,
  };

  class Node {
    /** @param {{id:string,x:number,y:number,label:string}} init */
    constructor(init) {
      this.id = init.id;
      this.x = init.x;
      this.y = init.y;
      this.vx = 0;
      this.vy = 0;
      this.label = init.label;
      this.hue = hashHue(init.label);
      this.mass = hashWeight(init.label);
      this.r = 10 + 6 * (this.mass - 0.8);
      this.pulse = 0;
    }
  }

  class Edge {
    /** @param {{a:string,b:string,rest:number}} init */
    constructor(init) {
      this.a = init.a;
      this.b = init.b;
      this.rest = init.rest;
      this.energy = 0;
    }
  }

  function randId() {
    return Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
  }

  function findNode(id) {
    return state.nodes.find((n) => n.id === id) || null;
  }

  function hasEdge(a, b) {
    return state.edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  }

  function addEdge(a, b) {
    if (a === b) return;
    if (hasEdge(a, b)) return;
    const na = findNode(a);
    const nb = findNode(b);
    if (!na || !nb) return;
    const dx = na.x - nb.x;
    const dy = na.y - nb.y;
    const dist = Math.max(20, Math.hypot(dx, dy));
    state.edges.push(new Edge({ a, b, rest: dist }));
  }

  function removeNode(id) {
    state.nodes = state.nodes.filter((n) => n.id !== id);
    state.edges = state.edges.filter((e) => e.a !== id && e.b !== id);
    if (state.selectedId === id) state.selectedId = null;
    if (state.pointer.draggingId === id) state.pointer.draggingId = null;
    if (state.pointer.linkStartId === id) state.pointer.linkStartId = null;
  }

  function clearAll() {
    state.nodes = [];
    state.edges = [];
    state.selectedId = null;
    state.pointer.draggingId = null;
    state.pointer.linkStartId = null;
  }

  function nodeAt(x, y) {
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const n = state.nodes[i];
      const dx = x - n.x;
      const dy = y - n.y;
      const rr = n.r + 6;
      if (dx * dx + dy * dy <= rr * rr) return n;
    }
    return null;
  }

  function openPanel(at) {
    state.pendingPlant = at;
    panel.hidden = false;
    labelInput.value = "";
    window.setTimeout(() => labelInput.focus(), 0);
  }

  function closePanel() {
    panel.hidden = true;
    state.pendingPlant = null;
    canvas.focus?.();
  }

  function plant(label, x, y) {
    const clean = (label || "").trim().slice(0, 32);
    const finalLabel = clean.length ? clean : "∅";
    const id = randId();
    const n = new Node({ id, x, y, label: finalLabel });
    state.nodes.push(n);
    state.selectedId = id;
    n.pulse = 1;
    toast("Planted.");
  }

  function save() {
    const data = {
      nodes: state.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, vx: n.vx, vy: n.vy, label: n.label })),
      edges: state.edges.map((e) => ({ a: e.a, b: e.b, rest: e.rest })),
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
      toast("Saved.");
    } catch {
      toast("Save failed.");
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return toast("Nothing saved yet.");
      const data = JSON.parse(raw);
      const nodes = Array.isArray(data.nodes) ? data.nodes : [];
      const edges = Array.isArray(data.edges) ? data.edges : [];
      state.nodes = nodes
        .filter((n) => n && typeof n.id === "string")
        .map((n) => {
          const nn = new Node({ id: n.id, x: +n.x || 0, y: +n.y || 0, label: String(n.label || "∅") });
          nn.vx = +n.vx || 0;
          nn.vy = +n.vy || 0;
          return nn;
        });
      const seen = new Set();
      const cleaned = [];
      for (const e of edges) {
        if (!e || typeof e.a !== "string" || typeof e.b !== "string") continue;
        const a = e.a;
        const b = e.b;
        if (a === b) continue;
        if (!findNode(a) || !findNode(b)) continue;
        const key = a < b ? `${a}::${b}` : `${b}::${a}`;
        if (seen.has(key)) continue;
        seen.add(key);
        cleaned.push(new Edge({ a, b, rest: clamp(+e.rest || 60, 20, 1200) }));
      }
      state.edges = cleaned;
      state.selectedId = state.nodes.length ? state.nodes[0].id : null;
      toast("Loaded.");
    } catch {
      toast("Load failed.");
    }
  }

  // ---- Audio (optional) ----
  let audio = null;
  function canAudio() {
    return typeof window.AudioContext !== "undefined" || typeof window.webkitAudioContext !== "undefined";
  }
  function makeAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.Q.value = 0.6;
    filter.connect(master);

    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.value = 0.08;
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    function ping(freq, amp, pan, durMs) {
      const t = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const p = ac.createStereoPanner ? ac.createStereoPanner() : null;

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + durMs / 1000);

      if (p) {
        p.pan.setValueAtTime(pan, t);
        osc.connect(gain);
        gain.connect(p);
        p.connect(filter);
      } else {
        osc.connect(gain);
        gain.connect(filter);
      }

      osc.start(t);
      osc.stop(t + durMs / 1000 + 0.02);
    }

    return { ac, master, ping };
  }

  function audioSet(on) {
    if (on) {
      if (!canAudio()) {
        btnSound.style.display = "none";
        toast("Sound not available here.");
        return;
      }
      if (!audio) audio = makeAudio();
      audio.ac.resume?.();
      audio.master.gain.value = 0.18;
      btnSound.textContent = "Sound: on";
      toast("Sound on.");
    } else {
      if (audio) audio.master.gain.value = 0.0;
      btnSound.textContent = "Sound: off";
      toast("Sound off.");
    }
  }

  let soundOn = false;

  // ---- Input wiring ----
  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: (ev.clientX - rect.left), y: (ev.clientY - rect.top) };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const p = pointerPos(ev);
    state.pointer.down = true;
    state.pointer.x = p.x;
    state.pointer.y = p.y;

    if (!panel.hidden) return;

    const hit = nodeAt(p.x, p.y);
    if (hit) {
      state.selectedId = hit.id;

      if (ev.shiftKey) {
        if (!state.pointer.linkStartId) {
          state.pointer.linkStartId = hit.id;
          toast("Link start set.");
        } else {
          addEdge(state.pointer.linkStartId, hit.id);
          state.pointer.linkStartId = null;
          toast("Linked.");
        }
        return;
      }

      state.pointer.draggingId = hit.id;
      state.pointer.dragDx = hit.x - p.x;
      state.pointer.dragDy = hit.y - p.y;
      return;
    }

    if (ev.shiftKey) {
      state.pointer.linkStartId = null;
      toast("Link cancelled.");
      return;
    }

    openPanel({ x: p.x, y: p.y });
  });

  canvas.addEventListener("pointermove", (ev) => {
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    if (!state.pointer.down) return;
    const id = state.pointer.draggingId;
    if (!id) return;
    const n = findNode(id);
    if (!n) return;
    n.x = p.x + state.pointer.dragDx;
    n.y = p.y + state.pointer.dragDy;
    n.vx *= 0.6;
    n.vy *= 0.6;
  });

  canvas.addEventListener("pointerup", () => {
    state.pointer.down = false;
    state.pointer.draggingId = null;
  });

  btnAdd.addEventListener("click", () => {
    if (!panel.hidden) return;
    openPanel({ x: (canvas.clientWidth * 0.5), y: (canvas.clientHeight * 0.55) });
  });

  btnSound.addEventListener("click", () => {
    soundOn = !soundOn;
    audioSet(soundOn);
  });

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    btnPause.textContent = state.paused ? "Pause: on" : "Pause: off";
  });

  panelClose.addEventListener("click", closePanel);
  panelCancel.addEventListener("click", closePanel);
  panelOk.addEventListener("click", () => {
    const at = state.pendingPlant || { x: canvas.clientWidth * 0.5, y: canvas.clientHeight * 0.5 };
    plant(String(labelInput.value || ""), at.x, at.y);
    closePanel();
  });
  labelInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      panelOk.click();
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      closePanel();
    }
  });

  window.addEventListener("keydown", (ev) => {
    if (!panel.hidden) return;

    if (ev.key === " ") {
      ev.preventDefault();
      state.paused = !state.paused;
      btnPause.textContent = state.paused ? "Pause: on" : "Pause: off";
      return;
    }
    const k = ev.key.toLowerCase();
    if (k === "s") return save();
    if (k === "l") return load();
    if (k === "c") {
      const t = nowMs();
      if (t < state.clearArmedUntil) {
        clearAll();
        toast("Cleared.");
      } else {
        state.clearArmedUntil = t + 1200;
        toast("Press C again to clear.");
      }
      return;
    }
    if (ev.key === "Backspace" || ev.key === "Delete") {
      if (state.selectedId) {
        removeNode(state.selectedId);
        toast("Deleted.");
      }
    }
  });

  window.addEventListener("resize", resize);

  // ---- Simulation ----
  function simParams() {
    const wind = clamp(parseInt(String(windEl.value), 10) || 0, 0, 100) / 100;
    const tension = clamp(parseInt(String(tensionEl.value), 10) || 0, 0, 100) / 100;
    return { wind, tension };
  }

  function step(dt, t) {
    const { wind, tension } = simParams();
    const nodes = state.nodes;
    const edges = state.edges;
    if (!nodes.length) return;

    const repulseK = lerp(220, 820, wind);
    const springK = lerp(0.010, 0.05, tension);
    const damp = lerp(0.90, 0.96, 1 - wind);

    // Pair repulsion
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) d2 = 1;
        const d = Math.sqrt(d2);
        const min = a.r + b.r + 10;
        const push = repulseK / d2;
        const overlap = d < min ? (min - d) / min : 0;
        const f = push + overlap * 0.9;
        dx /= d;
        dy /= d;
        a.vx += dx * f * (dt / a.mass);
        a.vy += dy * f * (dt / a.mass);
        b.vx -= dx * f * (dt / b.mass);
        b.vy -= dy * f * (dt / b.mass);
      }
    }

    // Springs
    for (const e of edges) {
      const a = findNode(e.a);
      const b = findNode(e.b);
      if (!a || !b) continue;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d < 1) d = 1;
      const stretch = d - e.rest;
      const f = stretch * springK;
      dx /= d;
      dy /= d;
      a.vx += dx * f * (dt / a.mass);
      a.vy += dy * f * (dt / a.mass);
      b.vx -= dx * f * (dt / b.mass);
      b.vy -= dy * f * (dt / b.mass);

      e.energy = lerp(e.energy, Math.abs(stretch), 0.06);
      if (soundOn && audio && e.energy > 18 && Math.random() < 0.035) {
        const midx = (a.x + b.x) / 2;
        const pan = clamp((midx / canvas.clientWidth) * 2 - 1, -1, 1);
        const hue = (a.hue + b.hue) * 0.5;
        const base = 140 + (hue / 360) * 520;
        const amp = clamp(0.02 + (e.energy / 120) * 0.06, 0.02, 0.08);
        audio.ping(base, amp, pan, 260);
        a.pulse = Math.min(1, a.pulse + 0.18);
        b.pulse = Math.min(1, b.pulse + 0.18);
      }
    }

    // Gentle field + centering
    const cx = canvas.clientWidth * 0.5;
    const cy = canvas.clientHeight * 0.52;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const idSeed = (i + 1) * 0.13;
      const wx = Math.sin(t * 0.0007 + idSeed * 9) + 0.4 * Math.sin(t * 0.0012 + idSeed * 3);
      const wy = Math.cos(t * 0.00065 + idSeed * 7) + 0.4 * Math.cos(t * 0.00135 + idSeed * 2);
      const windF = 16 * wind;
      n.vx += wx * windF * (dt / n.mass);
      n.vy += wy * windF * (dt / n.mass);

      const ax = (cx - n.x) * 0.0012;
      const ay = (cy - n.y) * 0.0012;
      n.vx += ax * dt;
      n.vy += ay * dt;

      n.vx *= damp;
      n.vy *= damp;

      if (state.pointer.draggingId === n.id) {
        // User holds it. Still let it breathe a bit.
        n.vx *= 0.7;
        n.vy *= 0.7;
      } else {
        n.x += n.vx * dt;
        n.y += n.vy * dt;
      }

      // Soft bounds
      const pad = 24;
      if (n.x < pad) n.vx += (pad - n.x) * 0.08;
      if (n.y < pad) n.vy += (pad - n.y) * 0.08;
      if (n.x > canvas.clientWidth - pad) n.vx -= (n.x - (canvas.clientWidth - pad)) * 0.08;
      if (n.y > canvas.clientHeight - pad) n.vy -= (n.y - (canvas.clientHeight - pad)) * 0.08;

      n.pulse = Math.max(0, n.pulse - dt * 0.0022);
    }
  }

  function draw(t) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;

    // Trails
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(6,6,17,0.22)";
    ctx.fillRect(0, 0, w, h);

    // Vignette
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.38)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Edges
    ctx.lineCap = "round";
    for (const e of state.edges) {
      const a = findNode(e.a);
      const b = findNode(e.b);
      if (!a || !b) continue;
      const energy = clamp(e.energy / 70, 0, 1);
      const lw = 1 + 2.2 * energy;

      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, `hsla(${a.hue}, 85%, 70%, ${0.18 + energy * 0.22})`);
      grad.addColorStop(1, `hsla(${b.hue}, 85%, 70%, ${0.18 + energy * 0.22})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Link preview
    if (state.pointer.linkStartId) {
      const a = findNode(state.pointer.linkStartId);
      if (a) {
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(state.pointer.x, state.pointer.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Nodes
    for (const n of state.nodes) {
      const sel = n.id === state.selectedId;
      const p = n.pulse;
      const r = n.r + p * 4;

      // Glow
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `hsla(${n.hue}, 90%, 68%, ${0.05 + p * 0.10})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * 2.1, 0, TAU);
      ctx.fill();

      ctx.globalCompositeOperation = "source-over";
      const core = ctx.createRadialGradient(n.x - r * 0.3, n.y - r * 0.3, 0, n.x, n.y, r * 1.3);
      core.addColorStop(0, `hsla(${n.hue}, 90%, 72%, 0.95)`);
      core.addColorStop(1, `hsla(${n.hue}, 90%, 45%, 0.88)`);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, TAU);
      ctx.fill();

      // Ring
      ctx.strokeStyle = sel ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.20)";
      ctx.lineWidth = sel ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + (sel ? 3 : 2), 0, TAU);
      ctx.stroke();

      // Label
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textBaseline = "middle";
      const pad = 10;
      const text = n.label;
      const tw = ctx.measureText(text).width;
      const bx = n.x + r + 10;
      const by = n.y;
      ctx.fillStyle = "rgba(0,0,0,0.38)";
      ctx.beginPath();
      ctx.roundRect(bx - pad, by - 10, tw + pad * 2, 20, 8);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.10)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = sel ? "rgba(255,255,255,0.95)" : "rgba(231,231,245,0.86)";
      ctx.fillText(text, bx, by + 0.5);
    }

    // Footer hint
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("Shift-click to link. Drag to move. Press S to save, L to load.", 14, h - 16);
    ctx.restore();
  }

  function frame(t) {
    const dtMs = t - state.lastT;
    state.lastT = t;
    const dt = clamp(dtMs, 0, 32) * 0.06; // stable across refresh rates

    if (!state.paused) step(dt, t);
    draw(t);
    requestAnimationFrame(frame);
  }

  function seed() {
    resize();
    ctx.fillStyle = "rgba(6,6,17,1)";
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);

    // A few starting nodes, small and quiet.
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const starts = [
      { label: "closure", x: w * 0.42, y: h * 0.52 },
      { label: "consistency", x: w * 0.56, y: h * 0.48 },
      { label: "witness", x: w * 0.50, y: h * 0.62 },
    ];
    for (const s of starts) plant(s.label, s.x, s.y);
    if (state.nodes.length >= 3) {
      addEdge(state.nodes[0].id, state.nodes[1].id);
      addEdge(state.nodes[1].id, state.nodes[2].id);
    }
    toast("Welcome.");
  }

  // Canvas roundRect polyfill (for older browsers)
  if (!ctx.roundRect) {
    ctx.roundRect = function roundRect(x, y, w, h, r) {
      const rr = typeof r === "number" ? { tl: r, tr: r, br: r, bl: r } : r;
      const tl = rr.tl ?? 0, tr = rr.tr ?? 0, br = rr.br ?? 0, bl = rr.bl ?? 0;
      this.beginPath();
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y);
      this.quadraticCurveTo(x + w, y, x + w, y + tr);
      this.lineTo(x + w, y + h - br);
      this.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
      this.lineTo(x + bl, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - bl);
      this.lineTo(x, y + tl);
      this.quadraticCurveTo(x, y, x + tl, y);
      return this;
    };
  }

  seed();
  requestAnimationFrame(frame);
})();
