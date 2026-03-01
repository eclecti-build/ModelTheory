(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStringToSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function fmtInt(n) {
    return String(Math.round(n));
  }

  const el = {
    svg: document.getElementById("loom"),
    threads: document.getElementById("threads"),
    nodes: document.getElementById("nodes"),
    wrap: document.getElementById("stage-wrap"),
    hint: document.getElementById("hint"),
    btnReshuffle: document.getElementById("btn-reshuffle"),
    btnAudio: document.getElementById("btn-audio"),
    density: document.getElementById("density"),
    tension: document.getElementById("tension"),
    tempo: document.getElementById("tempo"),
    densityValue: document.getElementById("density-value"),
    tensionValue: document.getElementById("tension-value"),
    tempoValue: document.getElementById("tempo-value"),
    pinnedCount: document.getElementById("pinned-count"),
    seed: document.getElementById("seed"),
  };

  if (!el.svg || !el.threads || !el.nodes || !el.wrap) return;

  const state = {
    w: 1000,
    h: 700,
    pointer: { x: 500, y: 350, down: false, active: false },
    seed: 0,
    rng: () => Math.random(),
    nodes: [],
    edges: [],
    edgeEls: [],
    nodeEls: [],
    pinned: 0,
    density: 84,
    tension: 55,
    tempo: 88,
    audio: {
      enabled: false,
      supported: false,
      ctx: null,
      master: null,
      beatTimer: null,
      lastBeatAt: 0,
      playing: false,
    },
    lastT: 0,
    reduceMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
  };

  const supportsAudio = !!(window.AudioContext || window.webkitAudioContext);
  state.audio.supported = supportsAudio;
  if (!supportsAudio && el.btnAudio) {
    el.btnAudio.disabled = true;
    el.btnAudio.textContent = "Sound not supported";
  }

  function getStageSize() {
    const rect = el.wrap.getBoundingClientRect();
    const w = Math.max(320, rect.width || 1000);
    const h = Math.max(360, rect.height || 700);
    state.w = w;
    state.h = h;
    el.svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  }

  function setUiValues() {
    el.densityValue.textContent = fmtInt(state.density);
    el.tensionValue.textContent = fmtInt(state.tension);
    el.tempoValue.textContent = fmtInt(state.tempo);
    el.pinnedCount.textContent = fmtInt(state.pinned);
    el.seed.textContent = String(state.seed >>> 0);
  }

  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function nearestEdges(nodes, k) {
    const edges = [];
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const ds = [];
      const a = nodes[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        ds.push({ j, d2: dx * dx + dy * dy });
      }
      ds.sort((p, q) => p.d2 - q.d2);
      const take = Math.min(k, ds.length);
      for (let t = 0; t < take; t++) {
        const j = ds[t].j;
        const a0 = Math.min(i, j);
        const b0 = Math.max(i, j);
        edges.push(`${a0},${b0}`);
      }
    }
    const uniq = Array.from(new Set(edges)).map((s) => {
      const [a, b] = s.split(",").map((x) => parseInt(x, 10));
      return { a, b };
    });
    return uniq;
  }

  function makeNode(i) {
    const r = lerp(4.0, 9.0, Math.pow(state.rng(), 1.6));
    const hue = Math.floor(lerp(12, 318, state.rng()));
    return {
      i,
      x: lerp(state.w * 0.08, state.w * 0.92, state.rng()),
      y: lerp(state.h * 0.10, state.h * 0.90, state.rng()),
      vx: lerp(-28, 28, state.rng()),
      vy: lerp(-28, 28, state.rng()),
      r,
      hue,
      pinned: false,
      t: state.rng(),
    };
  }

  function rebuild(seedOverride) {
    getStageSize();

    const seedFromTime = (Date.now() ^ ((performance.now() * 1000) | 0)) >>> 0;
    const stored = localStorage.getItem("k7j-p9d:seed");
    const baseSeed =
      typeof seedOverride === "number"
        ? seedOverride >>> 0
        : stored
          ? (parseInt(stored, 10) >>> 0)
          : seedFromTime;

    const seed = baseSeed >>> 0;
    state.seed = seed;
    localStorage.setItem("k7j-p9d:seed", String(seed));
    state.rng = mulberry32(seed);

    state.nodes = [];
    state.edges = [];
    state.edgeEls = [];
    state.nodeEls = [];
    state.pinned = 0;
    setUiValues();

    clearChildren(el.threads);
    clearChildren(el.nodes);

    const count = clamp(state.density | 0, 16, 160);
    for (let i = 0; i < count; i++) state.nodes.push(makeNode(i));

    const k = clamp(Math.round(lerp(3, 8, count / 140)), 3, 8);
    state.edges = nearestEdges(state.nodes, k);

    for (let e = 0; e < state.edges.length; e++) {
      const line = document.createElementNS(NS, "line");
      line.setAttribute("stroke", "url(#thread)");
      line.setAttribute("stroke-width", "1.2");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("opacity", "0.60");
      el.threads.appendChild(line);
      state.edgeEls.push(line);
    }

    for (let i = 0; i < state.nodes.length; i++) {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("r", String(state.nodes[i].r));
      c.setAttribute("fill", `hsl(${state.nodes[i].hue} 82% 54%)`);
      c.setAttribute("opacity", "0.95");
      c.setAttribute("stroke", "rgba(33, 20, 21, 0.20)");
      c.setAttribute("stroke-width", "1");
      c.style.cursor = "pointer";
      c.dataset.index = String(i);
      el.nodes.appendChild(c);
      state.nodeEls.push(c);
    }

    render(0);
  }

  function render(alpha) {
    for (let e = 0; e < state.edges.length; e++) {
      const { a, b } = state.edges[e];
      const na = state.nodes[a];
      const nb = state.nodes[b];
      const line = state.edgeEls[e];
      line.setAttribute("x1", String(na.x));
      line.setAttribute("y1", String(na.y));
      line.setAttribute("x2", String(nb.x));
      line.setAttribute("y2", String(nb.y));
      const dx = na.x - nb.x;
      const dy = na.y - nb.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const op = clamp(0.05 + (1.0 - d / Math.max(state.w, state.h)) * 0.95, 0.06, 0.78);
      line.setAttribute("opacity", String(lerp(op, 0.92, alpha)));
    }

    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const c = state.nodeEls[i];
      c.setAttribute("cx", String(n.x));
      c.setAttribute("cy", String(n.y));
      if (n.pinned) {
        c.setAttribute("stroke", "rgba(214, 87, 79, 0.65)");
        c.setAttribute("stroke-width", "2.2");
      } else {
        c.setAttribute("stroke", "rgba(33, 20, 21, 0.20)");
        c.setAttribute("stroke-width", "1");
      }
    }
  }

  function step(dt) {
    const nodes = state.nodes;
    const edges = state.edges;
    if (!nodes.length) return;

    const w = state.w;
    const h = state.h;
    const cx = w * 0.5;
    const cy = h * 0.5;

    const t = clamp(state.tension / 100, 0, 1);
    const springK = lerp(0.006, 0.030, t);
    const rest = lerp(Math.min(w, h) * 0.12, Math.min(w, h) * 0.065, t);
    const damp = lerp(0.89, 0.94, 1 - t);
    const repel = lerp(1800, 3200, 0.35 + t * 0.65);

    const pointer = state.pointer;
    const pullActive = pointer.active;
    const px = pointer.x;
    const py = pointer.y;
    const pull = pullActive ? (pointer.down ? 7200 : 3200) : 0;

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      if (a.pinned) continue;

      let fx = 0;
      let fy = 0;

      const dxC = cx - a.x;
      const dyC = cy - a.y;
      fx += dxC * 0.002;
      fy += dyC * 0.002;

      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        const b = nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 22;
        const inv = 1 / d2;
        const s = repel * inv;
        fx += dx * s;
        fy += dy * s;
      }

      if (pull) {
        const dxP = px - a.x;
        const dyP = py - a.y;
        const d2p = dxP * dxP + dyP * dyP + 120;
        const s = pull / d2p;
        fx += dxP * s;
        fy += dyP * s;
      }

      a.vx = (a.vx + fx * dt) * damp;
      a.vy = (a.vy + fy * dt) * damp;
    }

    for (let e = 0; e < edges.length; e++) {
      const { a: ia, b: ib } = edges[e];
      const a = nodes[ia];
      const b = nodes[ib];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const ext = d - rest;
      const f = ext * springK;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      if (!a.pinned) {
        a.vx += fx * dt;
        a.vy += fy * dt;
      }
      if (!b.pinned) {
        b.vx -= fx * dt;
        b.vy -= fy * dt;
      }
    }

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.pinned) continue;

      n.x += n.vx * dt;
      n.y += n.vy * dt;

      const margin = 18;
      if (n.x < margin) {
        n.x = margin;
        n.vx = Math.abs(n.vx) * 0.55;
      } else if (n.x > w - margin) {
        n.x = w - margin;
        n.vx = -Math.abs(n.vx) * 0.55;
      }
      if (n.y < margin) {
        n.y = margin;
        n.vy = Math.abs(n.vy) * 0.55;
      } else if (n.y > h - margin) {
        n.y = h - margin;
        n.vy = -Math.abs(n.vy) * 0.55;
      }
    }
  }

  function pickNode(x, y) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < state.nodes.length; i++) {
      const n = state.nodes[i];
      const dx = x - n.x;
      const dy = y - n.y;
      const d2 = dx * dx + dy * dy;
      const r = n.r + 10;
      if (d2 < r * r && d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  function setHint(text) {
    if (!el.hint) return;
    el.hint.textContent = text;
  }

  function getSvgPoint(clientX, clientY) {
    const rect = el.svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * state.w;
    const y = ((clientY - rect.top) / rect.height) * state.h;
    return { x: clamp(x, 0, state.w), y: clamp(y, 0, state.h) };
  }

  function startAudio() {
    if (!state.audio.supported) return false;
    if (state.audio.ctx) return true;

    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx({ latencyHint: "interactive" });
    const master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    state.audio.ctx = ctx;
    state.audio.master = master;
    state.audio.enabled = true;
    state.audio.playing = true;

    setHint("Sound enabled. Click nodes to pin them and play tones.");
    if (el.btnAudio) {
      el.btnAudio.textContent = "Sound on";
      el.btnAudio.classList.add("is-on");
    }
    scheduleBeat();
    return true;
  }

  function stopAudio() {
    state.audio.enabled = false;
    state.audio.playing = false;
    if (state.audio.beatTimer) {
      clearInterval(state.audio.beatTimer);
      state.audio.beatTimer = null;
    }
    if (el.btnAudio) {
      el.btnAudio.textContent = state.audio.supported ? "Enable sound" : "Sound not supported";
      el.btnAudio.classList.remove("is-on");
    }
  }

  function panNode(ctx, pan) {
    const p = clamp(pan, -1, 1);
    if (typeof ctx.createStereoPanner === "function") {
      const sp = ctx.createStereoPanner();
      sp.pan.value = p;
      return sp;
    }
    return null;
  }

  function midiToHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  const scale = [0, 2, 4, 7, 9, 11, 14]; // wide, bright

  function hueToNote(hue, bias) {
    const u = (hue % 360) / 360;
    const degree = Math.floor(clamp(u * scale.length + bias, 0, scale.length - 1));
    const base = 52; // E3-ish
    return base + scale[degree];
  }

  function playTone({ hue, x, y, strong = false }) {
    if (!state.audio.enabled || !state.audio.ctx || !state.audio.master) return;
    const ctx = state.audio.ctx;
    if (ctx.state === "suspended") ctx.resume?.();

    const t0 = ctx.currentTime;
    const dur = strong ? 0.40 : 0.28;

    const bias = strong ? 0.6 : 0.0;
    const midi = hueToNote(hue, bias);
    const f = midiToHz(midi) * lerp(0.98, 1.02, state.rng());

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f1 = ctx.createBiquadFilter();
    f1.type = "lowpass";
    f1.frequency.setValueAtTime(lerp(700, 2100, (hue % 360) / 360), t0);
    f1.Q.setValueAtTime(0.9, t0);

    const wavePick = (hue * 7) % 4;
    osc.type = wavePick < 1 ? "sine" : wavePick < 2 ? "triangle" : wavePick < 3 ? "sawtooth" : "square";
    osc.frequency.setValueAtTime(f, t0);

    const attack = strong ? 0.010 : 0.006;
    const peak = strong ? 0.22 : 0.15;
    const tail = strong ? 0.09 : 0.06;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const pan = (x / state.w) * 2 - 1;
    const sp = panNode(ctx, pan);

    if (sp) {
      osc.connect(f1);
      f1.connect(g);
      g.connect(sp);
      sp.connect(state.audio.master);
    } else {
      osc.connect(f1);
      f1.connect(g);
      g.connect(state.audio.master);
    }

    osc.start(t0);
    osc.stop(t0 + dur + 0.02);

    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (state.rng() * 2 - 1) * Math.pow(1 - i / d.length, 2.2);
    const noise = ctx.createBufferSource();
    noise.buffer = b;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t0);
    ng.gain.exponentialRampToValueAtTime(tail, t0 + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    noise.connect(ng);
    ng.connect(state.audio.master);
    noise.start(t0);
  }

  function scheduleBeat() {
    if (!state.audio.enabled) return;
    if (state.audio.beatTimer) clearInterval(state.audio.beatTimer);

    const ms = Math.round((60_000 / clamp(state.tempo, 40, 200)) * 0.5);
    state.audio.beatTimer = setInterval(() => {
      if (!state.audio.enabled) return;
      const pinned = state.nodes.filter((n) => n.pinned);
      if (!pinned.length) return;
      const pick = pinned[Math.floor(state.rng() * pinned.length)];
      playTone({ hue: pick.hue, x: pick.x, y: pick.y, strong: false });
    }, ms);
  }

  function setPinned(i, pinned) {
    const n = state.nodes[i];
    if (!n) return;
    if (n.pinned === pinned) return;
    n.pinned = pinned;
    state.pinned += pinned ? 1 : -1;
    state.pinned = Math.max(0, state.pinned);
    setUiValues();
  }

  function onPointerMove(ev) {
    const p = getSvgPoint(ev.clientX, ev.clientY);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.active = true;
  }

  function onPointerDown(ev) {
    state.pointer.down = true;
    const p = getSvgPoint(ev.clientX, ev.clientY);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.active = true;

    if (ev.pointerType === "mouse" || ev.pointerType === "pen" || ev.pointerType === "touch") {
      const idx = pickNode(p.x, p.y);
      if (idx >= 0) {
        const n = state.nodes[idx];
        setPinned(idx, !n.pinned);
        if (state.audio.enabled) playTone({ hue: n.hue, x: n.x, y: n.y, strong: n.pinned });
        setHint(n.pinned ? "Pinned. Click again to release." : "Released.");
      } else {
        if (!state.audio.enabled && state.audio.supported) {
          setHint("Tip: enable sound, then click nodes for tones.");
        }
      }
    }
  }

  function onPointerUp() {
    state.pointer.down = false;
  }

  function onPointerLeave() {
    state.pointer.active = false;
    state.pointer.down = false;
  }

  function onReshuffle() {
    const next = (state.seed + 0x9e3779b9) >>> 0;
    rebuild(next);
    setHint("Reshuffled.");
    if (state.audio.enabled) scheduleBeat();
  }

  function loadPrefs() {
    const d = localStorage.getItem("k7j-p9d:density");
    const t = localStorage.getItem("k7j-p9d:tension");
    const m = localStorage.getItem("k7j-p9d:tempo");
    if (d) state.density = clamp(parseInt(d, 10) || state.density, 24, 140);
    if (t) state.tension = clamp(parseInt(t, 10) || state.tension, 0, 100);
    if (m) state.tempo = clamp(parseInt(m, 10) || state.tempo, 40, 160);
    if (el.density) el.density.value = String(state.density);
    if (el.tension) el.tension.value = String(state.tension);
    if (el.tempo) el.tempo.value = String(state.tempo);
  }

  function attach() {
    window.addEventListener("resize", () => {
      getStageSize();
    });

    el.svg.addEventListener("pointermove", onPointerMove, { passive: true });
    el.svg.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    el.svg.addEventListener("pointerleave", onPointerLeave, { passive: true });

    el.btnReshuffle?.addEventListener("click", onReshuffle);

    el.btnAudio?.addEventListener("click", () => {
      if (!state.audio.supported) return;
      if (!state.audio.ctx) {
        startAudio();
      } else if (state.audio.enabled) {
        stopAudio();
        setHint("Sound off.");
      } else {
        state.audio.enabled = true;
        state.audio.playing = true;
        if (el.btnAudio) el.btnAudio.textContent = "Sound on";
        scheduleBeat();
        setHint("Sound enabled.");
      }
    });

    el.density?.addEventListener("input", () => {
      state.density = clamp(parseInt(el.density.value, 10) || 84, 24, 140);
      el.densityValue.textContent = fmtInt(state.density);
    });
    el.density?.addEventListener("change", () => {
      localStorage.setItem("k7j-p9d:density", String(state.density));
      rebuild(state.seed);
    });

    el.tension?.addEventListener("input", () => {
      state.tension = clamp(parseInt(el.tension.value, 10) || 55, 0, 100);
      el.tensionValue.textContent = fmtInt(state.tension);
    });
    el.tension?.addEventListener("change", () => {
      localStorage.setItem("k7j-p9d:tension", String(state.tension));
    });

    el.tempo?.addEventListener("input", () => {
      state.tempo = clamp(parseInt(el.tempo.value, 10) || 88, 40, 160);
      el.tempoValue.textContent = fmtInt(state.tempo);
      if (state.audio.enabled) scheduleBeat();
    });
    el.tempo?.addEventListener("change", () => {
      localStorage.setItem("k7j-p9d:tempo", String(state.tempo));
      if (state.audio.enabled) scheduleBeat();
    });

    document.addEventListener("visibilitychange", () => {
      if (!state.audio.ctx) return;
      if (document.hidden) {
        if (state.audio.enabled) stopAudio();
      }
    });

    const keySeed = hashStringToSeed(navigator.userAgent + ":" + new Date().toDateString());
    if (!localStorage.getItem("k7j-p9d:seed")) localStorage.setItem("k7j-p9d:seed", String(keySeed));
  }

  function animate(tms) {
    const t = tms / 1000;
    const dt = clamp(t - (state.lastT || t), 0.001, 0.020);
    state.lastT = t;

    if (!state.reduceMotion) step(dt);
    render(state.pointer.down ? 0.45 : 0.0);

    requestAnimationFrame(animate);
  }

  function init() {
    loadPrefs();
    attach();
    rebuild();
    setUiValues();
    requestAnimationFrame(animate);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
