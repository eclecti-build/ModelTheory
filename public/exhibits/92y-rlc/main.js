(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const soundBtn = $("#soundBtn");
  const shuffleBtn = $("#shuffleBtn");
  const clearBtn = $("#clearBtn");
  const helpBtn = $("#helpBtn");
  const help = $("#help");
  const closeHelpBtn = $("#closeHelpBtn");
  const toast = $("#toast");

  const LS_SOUND = "mt-92y-rlc-sound";

  const state = {
    dpr: Math.max(1, Math.min(2.5, window.devicePixelRatio || 1)),
    w: 800,
    h: 600,
    t: 0,
    nodes: [],
    edges: [],
    dragging: null, // {i, ox, oy}
    linking: null, // {a, x, y}
    hover: -1,
    pointerDown: false,
    pointerId: null,
    lastPointer: { x: 0, y: 0 },
    beats: { nextAt: 0, ms: 260 },
    walkers: [],
    audio: null,
    soundOn: false,
  };

  function now() {
    return performance.now();
  }

  function showToast(text, ms = 1600) {
    toast.textContent = text;
    toast.dataset.show = "1";
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => {
      toast.dataset.show = "0";
    }, ms);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    state.dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    syncSimBounds();
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function nodeAt(x, y) {
    const r = 18;
    const r2 = r * r;
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const n = state.nodes[i];
      if (dist2(x, y, n.x, n.y) <= r2) return i;
    }
    return -1;
  }

  function addNode(x, y) {
    const n = {
      x,
      y,
      vx: rand(-0.4, 0.4),
      vy: rand(-0.4, 0.4),
      mark: false,
      glow: 0,
      fixed: false,
    };
    state.nodes.push(n);

    if (state.nodes.length === 1) {
      state.walkers = [{ at: 0, heat: 0 }];
      state.beats.nextAt = now() + 500;
      showToast("First world added. Thread to another by dragging between worlds.");
    }
    syncSim();
  }

  function addEdge(a, b) {
    if (a === b) return false;
    for (let i = 0; i < state.edges.length; i++) {
      const e = state.edges[i];
      if (e.a === a && e.b === b) return false;
    }
    state.edges.push({ a, b, glow: 0 });
    syncSim();
    return true;
  }

  function clearAll() {
    state.nodes = [];
    state.edges = [];
    state.dragging = null;
    state.linking = null;
    state.hover = -1;
    state.walkers = [];
    syncSim();
    showToast("Cleared.");
  }

  function nudge() {
    for (const n of state.nodes) {
      n.vx += rand(-1.2, 1.2);
      n.vy += rand(-1.2, 1.2);
      n.glow = Math.max(n.glow, 0.35);
    }
    showToast("Nudged.");
    syncSim();
  }

  function toggleHelp(on) {
    help.hidden = !on;
  }

  // Audio
  function makeAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ac = new Ctx();
    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    const bus = ac.createGain();
    bus.gain.value = 0.22;
    bus.connect(master);

    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 1400;
    filt.Q.value = 0.7;
    filt.connect(bus);

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 16;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.004;
    comp.release.value = 0.13;
    bus.disconnect();
    bus.connect(comp);
    comp.connect(master);

    const wave = ac.createPeriodicWave(
      new Float32Array([0, 1, 0.10, 0.06, 0.04, 0.02]),
      new Float32Array([0, 0, 0, 0, 0, 0]),
      { disableNormalization: false }
    );

    function setOn(on) {
      const t = ac.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(on ? 0.9 : 0.0, t, 0.03);
    }

    function ping(voice) {
      const t = ac.currentTime;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      const f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.Q.value = 1.2 + voice.brightness * 2.4;
      f.frequency.value = voice.freq * (1.0 + voice.brightness * 0.8);

      osc.setPeriodicWave(wave);
      osc.frequency.value = voice.freq;
      osc.detune.value = voice.detune;

      const a = 0.004;
      const d = 0.16 + voice.len * 0.15;
      const peak = 0.50 * voice.amp;
      g.gain.setValueAtTime(0.0, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0008, t + a + d);

      osc.connect(f);
      f.connect(g);
      g.connect(filt);

      osc.start(t);
      osc.stop(t + a + d + 0.02);
    }

    return { ac, setOn, ping };
  }

  function setSound(on) {
    state.soundOn = on;
    localStorage.setItem(LS_SOUND, on ? "1" : "0");
    soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
    soundBtn.textContent = `Sound: ${on ? "on" : "off"}`;
    if (state.audio) state.audio.setOn(on);
  }

  function ensureAudioUnlocked() {
    if (state.audio) return;
    const audio = makeAudio();
    if (!audio) {
      showToast("Sound is not available in this browser.");
      return;
    }
    state.audio = audio;
    if (audio.ac.state === "suspended") {
      audio.ac.resume().catch(() => {});
    }
    audio.setOn(state.soundOn);
  }

  // Simulation: try worker, fallback to local tick
  let sim = { worker: null, ready: false, lastStateAt: 0 };

  function buildWorker() {
    try {
      const w = new Worker("./worker.js", { type: "classic" });
      w.onmessage = (ev) => {
        const msg = ev.data || {};
        if (msg.type === "state" && Array.isArray(msg.nodes)) {
          for (let i = 0; i < msg.nodes.length; i++) {
            const s = msg.nodes[i];
            const n = state.nodes[i];
            if (!n) continue;
            if (n.fixed) continue;
            n.x = s.x;
            n.y = s.y;
            n.vx = s.vx;
            n.vy = s.vy;
          }
          sim.lastStateAt = now();
        }
      };
      sim.worker = w;
      sim.ready = true;
      w.postMessage({
        type: "init",
        bounds: { w: state.w, h: state.h, pad: 64 },
        nodes: state.nodes,
        edges: state.edges,
      });
    } catch {
      sim.worker = null;
      sim.ready = false;
    }
  }

  function syncSimBounds() {
    if (!sim.worker) return;
    sim.worker.postMessage({ type: "sync", bounds: { w: state.w, h: state.h, pad: 64 } });
  }

  function syncSim() {
    if (!sim.worker) return;
    sim.worker.postMessage({
      type: "sync",
      nodes: state.nodes.map((n) => ({
        x: n.x,
        y: n.y,
        vx: n.vx,
        vy: n.vy,
        fixed: n.fixed,
      })),
      edges: state.edges.map((e) => ({ a: e.a, b: e.b })),
    });
  }

  function localTick(dt) {
    const n = state.nodes.length;
    if (!n) return;
    const repel = 1200;
    const spring = 0.045;
    const springLen = 90;
    const center = 0.010;
    const damp = 0.86;
    const maxV = 2.6;

    for (let i = 0; i < n; i++) {
      state.nodes[i]._fx = 0;
      state.nodes[i]._fy = 0;
    }
    for (let i = 0; i < n; i++) {
      const a = state.nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = state.nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 0.0001;
        const inv = 1 / Math.sqrt(d2);
        const f = (repel / d2) * 0.6;
        const fx = dx * inv * f;
        const fy = dy * inv * f;
        a._fx += fx;
        a._fy += fy;
        b._fx -= fx;
        b._fy -= fy;
      }
    }
    for (let k = 0; k < state.edges.length; k++) {
      const e = state.edges[k];
      const a = state.nodes[e.a];
      const b = state.nodes[e.b];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.0001;
      const stretch = d - springLen;
      const f = spring * stretch;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      a._fx += fx;
      a._fy += fy;
      b._fx -= fx;
      b._fy -= fy;
    }
    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    for (let i = 0; i < n; i++) {
      const a = state.nodes[i];
      a._fx += (cx - a.x) * center;
      a._fy += (cy - a.y) * center;
    }
    const pad = 64;
    for (let i = 0; i < n; i++) {
      const a = state.nodes[i];
      if (a.fixed) {
        a.vx = 0;
        a.vy = 0;
        continue;
      }
      a.vx = (a.vx + a._fx * dt) * damp;
      a.vy = (a.vy + a._fy * dt) * damp;
      a.vx = Math.max(-maxV, Math.min(maxV, a.vx));
      a.vy = Math.max(-maxV, Math.min(maxV, a.vy));
      a.x += a.vx * dt * 60;
      a.y += a.vy * dt * 60;
      a.x = Math.max(pad, Math.min(state.w - pad, a.x));
      a.y = Math.max(pad, Math.min(state.h - pad, a.y));
    }
  }

  function stepSim(dt) {
    if (sim.worker) {
      sim.worker.postMessage({ type: "step", dt });
    } else {
      localTick(dt);
    }
  }

  // Walkers and beat logic
  function buildOutgoing() {
    const out = Array.from({ length: state.nodes.length }, () => []);
    for (let i = 0; i < state.edges.length; i++) {
      const e = state.edges[i];
      if (out[e.a]) out[e.a].push(e.b);
    }
    return out;
  }

  function edgeIndex(a, b) {
    for (let i = 0; i < state.edges.length; i++) {
      const e = state.edges[i];
      if (e.a === a && e.b === b) return i;
    }
    return -1;
  }

  function beat() {
    if (!state.nodes.length) return;
    if (!state.walkers.length) state.walkers = [{ at: 0, heat: 0 }];

    const out = buildOutgoing();
    for (const w of state.walkers) {
      const from = w.at;
      const outs = out[from] || [];
      let to = from;
      if (outs.length) {
        to = outs[(Math.random() * outs.length) | 0];
        const ei = edgeIndex(from, to);
        if (ei >= 0) state.edges[ei].glow = 1.0;
      } else if (state.nodes.length > 1) {
        to = (from + 1 + ((Math.random() * (state.nodes.length - 1)) | 0)) % state.nodes.length;
      }

      w.at = to;
      state.nodes[to].glow = 1.0;
      w.heat = Math.min(1, w.heat * 0.65 + 0.35);

      if (state.audio && state.soundOn) {
        const deg = outs.length;
        const marked = state.nodes[to].mark ? 1 : 0;
        const base = 176 + (to % 12) * 18.2;
        const freq = base * (1 + Math.min(0.6, deg * 0.06)) * (marked ? 1.26 : 1.0);
        state.audio.ping({
          freq,
          detune: rand(-7, 7),
          amp: 0.55 + w.heat * 0.35,
          len: 0.35 + Math.min(0.65, deg * 0.12),
          brightness: 0.18 + Math.min(0.75, deg * 0.10) + marked * 0.25,
        });
      }
    }
  }

  // Rendering
  function bg() {
    const g = ctx.createLinearGradient(0, 0, 0, state.h);
    g.addColorStop(0, "#060815");
    g.addColorStop(1, "#03040a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function drawEdge(e) {
    const a = state.nodes[e.a];
    const b = state.nodes[e.b];
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) + 0.0001;
    const ux = dx / d;
    const uy = dy / d;

    const pad = 20;
    const ax = a.x + ux * pad;
    const ay = a.y + uy * pad;
    const bx = b.x - ux * pad;
    const by = b.y - uy * pad;

    const glow = e.glow;
    const w = 1.1 + glow * 2.2;

    ctx.lineWidth = w;
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(156, 224, 255, ${0.14 + glow * 0.48})`;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();

    // Arrowhead
    const ah = 10;
    const aw = 6;
    const px = bx - ux * 2;
    const py = by - uy * 2;
    const nx = -uy;
    const ny = ux;
    ctx.fillStyle = `rgba(200, 240, 255, ${0.16 + glow * 0.60})`;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - ux * ah + nx * aw, py - uy * ah + ny * aw);
    ctx.lineTo(px - ux * ah - nx * aw, py - uy * ah - ny * aw);
    ctx.closePath();
    ctx.fill();
  }

  function drawNode(n, i) {
    const hover = i === state.hover;
    const r = 14.5;
    const glow = n.glow;
    const mark = n.mark;

    // Halo
    const haloR = r + 16 + glow * 18;
    const halo = ctx.createRadialGradient(n.x, n.y, r, n.x, n.y, haloR);
    const a0 = (hover ? 0.15 : 0.06) + glow * 0.22 + (mark ? 0.10 : 0.0);
    halo.addColorStop(0, `rgba(137, 245, 255, ${a0})`);
    halo.addColorStop(1, "rgba(137, 245, 255, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(n.x, n.y, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Body
    const body = ctx.createRadialGradient(n.x - 6, n.y - 6, 3, n.x, n.y, r + 12);
    body.addColorStop(0, `rgba(255,255,255,${0.22 + glow * 0.25})`);
    body.addColorStop(0.55, `rgba(${mark ? "255,97,147" : "128,190,255"},${0.20 + glow * 0.25})`);
    body.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r + 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(10, 14, 30, ${0.98})`;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 1.3;
    ctx.strokeStyle = `rgba(233,236,255,${0.20 + (hover ? 0.18 : 0) + glow * 0.25})`;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.stroke();

    if (mark) {
      ctx.fillStyle = "rgba(255, 77, 109, 0.95)";
      ctx.beginPath();
      ctx.arc(n.x, n.y, 3.2 + glow * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLinkPreview() {
    if (!state.linking) return;
    const a = state.nodes[state.linking.a];
    if (!a) return;
    const x = state.linking.x;
    const y = state.linking.y;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "rgba(233,236,255,0.22)";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function render(dt) {
    bg();

    // Threads
    for (const e of state.edges) drawEdge(e);
    drawLinkPreview();

    // Worlds
    for (let i = 0; i < state.nodes.length; i++) drawNode(state.nodes[i], i);

    // Subtle vignette
    const v = ctx.createRadialGradient(state.w * 0.5, state.h * 0.45, 0, state.w * 0.5, state.h * 0.45, Math.max(state.w, state.h) * 0.72);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, state.w, state.h);

    // Decay glows
    const decay = Math.pow(0.06, dt);
    for (const n of state.nodes) n.glow *= decay;
    for (const e of state.edges) e.glow *= decay;
  }

  // Input
  function toCanvasXY(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left),
      y: (ev.clientY - rect.top),
    };
  }

  function onPointerMove(ev) {
    if (state.pointerId !== null && ev.pointerId !== state.pointerId) return;
    const p = toCanvasXY(ev);
    state.lastPointer = p;
    state.hover = nodeAt(p.x, p.y);

    if (state.dragging) {
      const n = state.nodes[state.dragging.i];
      if (n) {
        n.x = p.x + state.dragging.ox;
        n.y = p.y + state.dragging.oy;
        n.fixed = true;
        n.glow = Math.max(n.glow, 0.25);
      }
      syncSim();
      return;
    }

    if (state.linking) {
      state.linking.x = p.x;
      state.linking.y = p.y;
    }
  }

  function onPointerDown(ev) {
    canvas.setPointerCapture(ev.pointerId);
    state.pointerId = ev.pointerId;
    state.pointerDown = true;
    ensureAudioUnlocked();

    const p = toCanvasXY(ev);
    state.lastPointer = p;
    const i = nodeAt(p.x, p.y);
    state.hover = i;

    if (i >= 0) {
      const n = state.nodes[i];
      if (ev.shiftKey) {
        n.mark = !n.mark;
        n.glow = 1.0;
        showToast(n.mark ? "Marked." : "Unmarked.", 900);
        syncSim();
        return;
      }

      if (ev.altKey) {
        state.linking = { a: i, x: p.x, y: p.y };
        return;
      }

      state.dragging = { i, ox: n.x - p.x, oy: n.y - p.y };
      n.fixed = true;
      syncSim();
      return;
    }

    if (state.nodes.length >= 160) {
      showToast("Too many worlds. Clear to start again.");
      return;
    }
    addNode(p.x, p.y);
  }

  function onPointerUp(ev) {
    if (state.pointerId !== null && ev.pointerId !== state.pointerId) return;
    state.pointerDown = false;

    const p = toCanvasXY(ev);
    state.lastPointer = p;
    const i = nodeAt(p.x, p.y);
    state.hover = i;

    if (state.dragging) {
      const n = state.nodes[state.dragging.i];
      if (n) n.fixed = false;
      state.dragging = null;
      syncSim();
    }

    if (state.linking) {
      const a = state.linking.a;
      const b = i;
      state.linking = null;
      if (b >= 0) {
        const ok = addEdge(a, b);
        if (ok) showToast("Thread added.", 900);
        else showToast("That thread already exists.", 900);
      } else {
        showToast("Thread cancelled.", 900);
      }
    }

    state.pointerId = null;
  }

  function onDblClick(ev) {
    const p = toCanvasXY(ev);
    const i = nodeAt(p.x, p.y);
    if (i < 0) return;
    const keep = [];
    for (const e of state.edges) {
      if (e.a !== i && e.b !== i) keep.push(e);
    }
    state.edges = keep.map((e) => ({
      a: e.a > i ? e.a - 1 : e.a,
      b: e.b > i ? e.b - 1 : e.b,
      glow: 0,
    }));
    state.nodes.splice(i, 1);
    if (state.walkers.length) {
      for (const w of state.walkers) {
        if (w.at === i) w.at = 0;
        else if (w.at > i) w.at -= 1;
      }
    }
    syncSim();
    showToast("World removed.", 900);
  }

  // Buttons
  soundBtn.addEventListener("click", () => {
    ensureAudioUnlocked();
    setSound(!state.soundOn);
    showToast(state.soundOn ? "Sound on." : "Sound off.", 900);
  });
  shuffleBtn.addEventListener("click", nudge);
  clearBtn.addEventListener("click", clearAll);
  helpBtn.addEventListener("click", () => toggleHelp(true));
  closeHelpBtn.addEventListener("click", () => toggleHelp(false));
  help.addEventListener("click", (ev) => {
    if (ev.target === help) toggleHelp(false);
  });
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") toggleHelp(false);
  });

  // Canvas events
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  canvas.addEventListener("pointerup", onPointerUp, { passive: true });
  canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
  canvas.addEventListener("dblclick", onDblClick);

  // Loop
  let last = now();
  function frame() {
    const t = now();
    const dt = Math.min(1 / 20, (t - last) / 1000);
    last = t;

    state.t += dt;

    stepSim(dt);

    // Beat scheduling
    if (t >= state.beats.nextAt) {
      beat();
      const density = state.edges.length / Math.max(1, state.nodes.length);
      const ms = 320 - Math.min(160, density * 40) - Math.min(45, state.nodes.length * 0.12);
      state.beats.ms = Math.max(150, Math.min(420, ms));
      state.beats.nextAt = t + state.beats.ms;
    }

    render(dt);
    requestAnimationFrame(frame);
  }

  function init() {
    resize();
    window.addEventListener("resize", resize);

    // Default starter
    const cx = state.w * 0.5;
    const cy = state.h * 0.55;
    addNode(cx - 120, cy);
    addNode(cx + 120, cy);
    addNode(cx, cy - 120);
    addEdge(0, 1);
    addEdge(1, 2);
    addEdge(2, 0);
    state.nodes[0].mark = true;

    buildWorker();
    syncSim();

    const saved = localStorage.getItem(LS_SOUND);
    setSound(saved === "1");

    showToast("Alt-drag to thread. Shift-click to mark. Double-click to remove a world.", 2200);
    requestAnimationFrame(frame);
  }

  init();
})();
