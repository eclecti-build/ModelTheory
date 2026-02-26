(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  /** @type {HTMLInputElement} */
  const rigorEl = /** @type {any} */ ($("rigor"));
  /** @type {HTMLInputElement} */
  const entropyEl = /** @type {any} */ ($("entropy"));
  const resetBtn = $("resetBtn");
  const randomBtn = $("randomBtn");
  const muteBtn = $("muteBtn");
  const helpBtn = $("helpBtn");
  const help = $("help");
  const toast = $("toast");

  const state = {
    w: 1,
    h: 1,
    dpr: Math.max(1, Math.min(2, window.devicePixelRatio || 1)),
    seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
    paused: false,
    muted: false,
    t: 0,
    pointer: {
      x: 0,
      y: 0,
      down: false,
      id: -1,
      dx: 0,
      dy: 0,
      moved: false,
    },
    toastTimer: 0,
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const hypot = Math.hypot;

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function toastMsg(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    state.toastTimer = 1.8;
  }

  /** @type {{x:number,y:number,vx:number,vy:number,t:number,c:number,lock:number,stress:number}[]} */
  let nodes = [];
  /** @type {{a:number,b:number,w:number}[]} */
  let edges = [];
  /** @type {number[]} */
  let inStart = [];
  /** @type {number[]} */
  let inCount = [];
  /** @type {number[]} */
  let inList = [];
  /** @type {number[]} */
  let inW = [];

  function buildTheory(seed) {
    const rand = mulberry32(seed >>> 0);
    const N = 140;
    const E = 420;

    nodes = new Array(N);
    for (let i = 0; i < N; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 0.6);
      const x = 0.5 + 0.46 * r * Math.cos(a);
      const y = 0.5 + 0.46 * r * Math.sin(a);
      nodes[i] = {
        x,
        y,
        vx: (rand() - 0.5) * 0.02,
        vy: (rand() - 0.5) * 0.02,
        t: (rand() * 2 - 1) * 0.15,
        c: 0.6 + rand() * 0.25,
        lock: 0,
        stress: 0,
      };
    }

    edges = [];
    const seen = new Set();
    const key = (a, b) => (a < b ? a + ":" + b : b + ":" + a);

    while (edges.length < E) {
      const a = (rand() * N) | 0;
      let b = (rand() * N) | 0;
      if (a === b) continue;
      if (b < 0) b = 0;
      const k = key(a, b);
      if (seen.has(k)) continue;
      seen.add(k);
      const polarity = rand() < 0.68 ? 1 : -1;
      const strength = 0.18 + Math.pow(rand(), 0.65) * 0.82;
      const w = polarity * strength;
      edges.push({ a, b, w });
    }

    // Build incoming adjacency for efficient updates (bidirectional).
    inCount = new Array(N).fill(0);
    for (const e of edges) {
      inCount[e.a]++;
      inCount[e.b]++;
    }
    inStart = new Array(N);
    let sum = 0;
    for (let i = 0; i < N; i++) {
      inStart[i] = sum;
      sum += inCount[i];
      inCount[i] = 0;
    }

    inList = new Array(sum);
    inW = new Array(sum);
    for (const e of edges) {
      {
        const idx = inStart[e.a] + inCount[e.a]++;
        inList[idx] = e.b;
        inW[idx] = e.w;
      }
      {
        const idx = inStart[e.b] + inCount[e.b]++;
        inList[idx] = e.a;
        inW[idx] = e.w;
      }
    }
  }

  function resetValues(seed) {
    const rand = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.vx = (rand() - 0.5) * 0.02;
      n.vy = (rand() - 0.5) * 0.02;
      n.t = (rand() * 2 - 1) * 0.18;
      n.c = 0.6 + rand() * 0.25;
      n.lock = 0;
      n.stress = 0;
    }
  }

  // Web Audio (lazy-init, user-gesture only).
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  let lastClickT = 0;

  function ensureAudio() {
    if (state.muted) return;
    if (ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.12;
    master.connect(ac.destination);
  }

  function audioClick(intensity, pan) {
    if (state.muted) return;
    if (!ac || !master) return;
    const now = ac.currentTime;
    if (now - lastClickT < 0.035) return;
    lastClickT = now;

    const o = ac.createOscillator();
    const g = ac.createGain();
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;

    const f = 180 + intensity * 760;
    o.type = "sine";
    o.frequency.setValueAtTime(f, now);
    o.frequency.exponentialRampToValueAtTime(f * (0.6 + intensity * 0.6), now + 0.06);

    const a = 0.0008;
    const d = 0.08 + intensity * 0.08;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.7, now + a);
    g.gain.exponentialRampToValueAtTime(0.0001, now + d);

    if (p) {
      p.pan.value = clamp(pan, -1, 1);
      o.connect(g);
      g.connect(p);
      p.connect(master);
    } else {
      o.connect(g);
      g.connect(master);
    }

    o.start(now);
    o.stop(now + d + 0.02);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    state.w = Math.max(1, rect.width);
    state.h = Math.max(1, rect.height);
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function toPxX(x) {
    return x * state.w;
  }
  function toPxY(y) {
    return y * state.h;
  }

  function nearestNode(px, py) {
    const x = px / state.w;
    const y = py / state.h;
    let best = -1;
    let bestD = 1e9;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.x - x;
      const dy = n.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { i: best, d2: bestD };
  }

  function toggleHelp(force) {
    const show = typeof force === "boolean" ? force : help.hidden;
    help.hidden = !show;
    helpBtn.setAttribute("aria-pressed", String(show));
  }

  function setMuted(m) {
    state.muted = m;
    muteBtn.setAttribute("aria-pressed", String(m));
    muteBtn.textContent = m ? "Unmute" : "Mute";
    if (master) master.gain.value = m ? 0 : 0.12;
  }

  function setPaused(p) {
    state.paused = p;
    toastMsg(p ? "Paused" : "Unpaused");
  }

  // Init.
  buildTheory(state.seed);
  resize();
  toggleHelp(false);
  setMuted(false);

  // UI events.
  helpBtn.addEventListener("click", () => toggleHelp());
  muteBtn.addEventListener("click", () => setMuted(!state.muted));
  resetBtn.addEventListener("click", () => {
    resetValues(state.seed);
    toastMsg("Reset values");
  });
  randomBtn.addEventListener("click", () => {
    state.seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    buildTheory(state.seed);
    toastMsg("New theory");
  });

  window.addEventListener("resize", resize, { passive: true });

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, rect.width);
    const y = clamp(e.clientY - rect.top, 0, rect.height);
    const dx = x - state.pointer.x;
    const dy = y - state.pointer.y;
    state.pointer.dx = dx;
    state.pointer.dy = dy;
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.moved = true;
  }

  function clearPointer() {
    state.pointer.down = false;
    state.pointer.id = -1;
    state.pointer.dx = 0;
    state.pointer.dy = 0;
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      ensureAudio();
      canvas.setPointerCapture(e.pointerId);
      state.pointer.down = true;
      state.pointer.id = e.pointerId;
      state.pointer.moved = false;
      onPointerMove(e);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!state.pointer.down && e.pointerType === "mouse") {
        onPointerMove(e);
        return;
      }
      if (state.pointer.down && e.pointerId === state.pointer.id) onPointerMove(e);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerId !== state.pointer.id) return;
      canvas.releasePointerCapture(e.pointerId);
      const moved = state.pointer.moved && hypot(state.pointer.dx, state.pointer.dy) > 3;
      clearPointer();

      if (!moved) {
        const hit = nearestNode(state.pointer.x, state.pointer.y);
        const r = 18 / Math.min(state.w, state.h);
        if (hit.i >= 0 && hit.d2 < r * r) {
          const n = nodes[hit.i];
          const sign = e.shiftKey ? -1 : 1;
          const target = n.t >= 0 ? -0.98 : 0.98;
          n.t = target * sign;
          n.c = 0.98;
          n.lock = 1;
          n.stress = 0.8;
          toastMsg(e.shiftKey ? "Axiom negated" : "Axiom asserted");
          const pan = (n.x - 0.5) * 1.8;
          audioClick(0.85, pan);
        }
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointercancel",
    (e) => {
      if (e.pointerId !== state.pointer.id) return;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      clearPointer();
    },
    { passive: true }
  );

  window.addEventListener("blur", clearPointer, { passive: true });
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState !== "visible") clearPointer();
    },
    { passive: true }
  );

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        setPaused(!state.paused);
      } else if (e.key === "h" || e.key === "H") {
        toggleHelp();
      }
    },
    { passive: false }
  );

  function step(dt) {
    const rigor = rigorEl ? Number(rigorEl.value) / 100 : 0.55;
    const entropy = entropyEl ? Number(entropyEl.value) / 100 : 0.35;

    const N = nodes.length;
    const sW = state.w;
    const sH = state.h;
    const aspect = sW / Math.max(1, sH);

    // Pointer influence.
    const px = state.pointer.x / sW;
    const py = state.pointer.y / sH;
    const pStrength = state.pointer.down ? 0.75 : 0.2;
    const dragVx = (state.pointer.dx / Math.max(1, sW)) * 2.0;
    const dragVy = (state.pointer.dy / Math.max(1, sH)) * 2.0;

    // First pass: constraint pressure and stress.
    for (let i = 0; i < N; i++) {
      const n = nodes[i];
      const start = inStart[i];
      const count = inCount[i];
      let sum = 0;
      let wsum = 0;
      let localContr = 0;
      for (let k = 0; k < count; k++) {
        const j = inList[start + k];
        const w = inW[start + k];
        const tj = nodes[j].t;
        sum += w * tj;
        wsum += Math.abs(w);
        const contr = Math.max(0, -(w * n.t * tj));
        localContr += contr;
      }
      const norm = wsum > 1e-6 ? sum / wsum : 0;
      const desire = Math.tanh((0.8 + rigor * 3.2) * norm);

      const lock = n.lock;
      const gain = lerp(0.035, 0.012, lock);
      const noise = (Math.sin((state.t * 0.9 + i * 11.17) * (1.2 + entropy * 3.4)) * 0.5 + 0.5) * 2 - 1;
      const drift = noise * (0.003 + entropy * 0.022);

      const oldT = n.t;
      const nextT = clamp(lerp(n.t, desire, gain) + drift, -1, 1);
      n.t = lock > 0 ? lerp(nextT, oldT, lock) : nextT;

      const delta = Math.abs(n.t - oldT);
      const targetC = clamp(1 - delta * (2.2 + entropy * 1.6), 0.1, 1);
      n.c = lerp(n.c, targetC, 0.06);

      const contrN = localContr / Math.max(1, count);
      n.stress = lerp(n.stress, contrN, 0.08);

      if (n.lock > 0) n.lock = Math.max(0, n.lock - dt * 0.32);
    }

    // Second pass: spatial motion for readability (soft separation + gentle orbit).
    for (let i = 0; i < N; i++) {
      const n = nodes[i];
      let ax = 0;
      let ay = 0;

      const cx = 0.5;
      const cy = 0.5;
      const dxC = n.x - cx;
      const dyC = n.y - cy;
      const distC = Math.max(1e-4, Math.sqrt(dxC * dxC + dyC * dyC));
      const orbit = 0.004 + entropy * 0.01;
      ax += (-dyC / distC) * orbit;
      ay += (dxC / distC) * orbit;

      // Pairwise repulsion from a small neighborhood sample.
      // This keeps O(N) and still spreads points nicely.
      const stride = 13;
      for (let t = 1; t <= 6; t++) {
        const j = (i + t * stride) % N;
        const m = nodes[j];
        const dx = n.x - m.x;
        const dy = n.y - m.y;
        const d2 = dx * dx + dy * dy;
        const min2 = 0.0022;
        if (d2 < min2 && d2 > 1e-8) {
          const inv = 1 / d2;
          const s = (min2 - d2) * inv * 0.00028;
          ax += dx * s;
          ay += dy * s;
        }
      }

      // Pointer stir.
      const dxP = n.x - px;
      const dyP = n.y - py;
      const dP = Math.sqrt(dxP * dxP + dyP * dyP);
      const pull = smoothstep(clamp(1 - dP / 0.38, 0, 1));
      ax += dragVx * pull * pStrength * 0.08;
      ay += dragVy * pull * pStrength * 0.08;

      // Stress pushes slightly outward to reveal conflict.
      const push = n.stress * (0.004 + rigor * 0.004);
      ax += (dxC / distC) * push;
      ay += (dyC / distC) * push;

      n.vx = (n.vx + ax) * (0.94 - entropy * 0.08);
      n.vy = (n.vy + ay) * (0.94 - entropy * 0.08);

      n.x += n.vx * dt * 1.15;
      n.y += n.vy * dt * 1.15;

      // Soft bounds.
      const pad = 0.05;
      if (n.x < pad) n.vx += (pad - n.x) * 0.02;
      if (n.x > 1 - pad) n.vx -= (n.x - (1 - pad)) * 0.02;
      if (n.y < pad) n.vy += (pad - n.y) * 0.02;
      if (n.y > 1 - pad) n.vy -= (n.y - (1 - pad)) * 0.02;

      // Aspect correction so circles look like circles.
      if (aspect > 1.2) n.x = clamp(n.x, pad, 1 - pad);
      if (aspect < 0.85) n.y = clamp(n.y, pad, 1 - pad);
    }

    // Audio from global contradiction spikes.
    let globalContr = 0;
    for (let e = 0; e < edges.length; e++) {
      const ed = edges[e];
      const a = nodes[ed.a];
      const b = nodes[ed.b];
      globalContr += Math.max(0, -(ed.w * a.t * b.t));
    }
    globalContr /= Math.max(1, edges.length);
    if (!state.muted && ac && master) {
      const now = ac.currentTime;
      const intensity = clamp((globalContr - 0.18) / 0.42, 0, 1);
      if (intensity > 0.01 && now - lastClickT > 0.06) {
        const pan = clamp((px - 0.5) * 1.2, -1, 1);
        audioClick(intensity, pan);
      }
    }
  }

  function draw() {
    const w = state.w;
    const h = state.h;

    ctx.fillStyle = "#070712";
    ctx.fillRect(0, 0, w, h);

    // Edges: glow with contradiction, otherwise faint.
    for (let e = 0; e < edges.length; e++) {
      const ed = edges[e];
      const a = nodes[ed.a];
      const b = nodes[ed.b];
      const ax = toPxX(a.x);
      const ay = toPxY(a.y);
      const bx = toPxX(b.x);
      const by = toPxY(b.y);

      const contr = Math.max(0, -(ed.w * a.t * b.t));
      const base = 0.06 + 0.08 * (1 - Math.abs(ed.w));
      const glow = contr * (0.3 + 0.7 * Math.abs(ed.w));
      const alpha = clamp(base + glow * 0.75, 0, 0.85);

      const mix = clamp((a.t + b.t) * 0.25 + 0.5, 0, 1);
      const r = Math.floor(140 + 80 * mix);
      const g = Math.floor(90 + 55 * (1 - mix));
      const bl = Math.floor(210 + 35 * (1 - Math.abs(mix - 0.5)));

      ctx.strokeStyle = `rgba(${r},${g},${bl},${alpha})`;
      ctx.lineWidth = 1 + glow * 1.3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Nodes.
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const x = toPxX(n.x);
      const y = toPxY(n.y);
      const rBase = 3.2 + n.c * 3.4;
      const stress = n.stress;

      const pos = clamp(n.t * 0.5 + 0.5, 0, 1);
      const rr = Math.floor(120 + 90 * pos);
      const gg = Math.floor(90 + 30 * (1 - pos));
      const bb = Math.floor(170 + 70 * (1 - pos));

      const a = clamp(0.55 + n.c * 0.35, 0, 1);
      ctx.fillStyle = `rgba(${rr},${gg},${bb},${a})`;
      ctx.beginPath();
      ctx.arc(x, y, rBase, 0, Math.PI * 2);
      ctx.fill();

      const halo = clamp(stress * 1.2, 0, 1);
      if (halo > 0.02) {
        ctx.strokeStyle = `rgba(255, 210, 250, ${0.08 + halo * 0.22})`;
        ctx.lineWidth = 1 + halo * 2.1;
        ctx.beginPath();
        ctx.arc(x, y, rBase + 2.5 + halo * 7.0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (n.lock > 0.01) {
        const lk = n.lock;
        ctx.strokeStyle = `rgba(240, 240, 255, ${0.12 + lk * 0.5})`;
        ctx.lineWidth = 1.2 + lk * 1.8;
        ctx.beginPath();
        ctx.arc(x, y, rBase + 6 + lk * 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Pointer hint.
    const px = state.pointer.x;
    const py = state.pointer.y;
    const hit = nearestNode(px, py);
    const r = 18;
    if (hit.i >= 0) {
      const d = Math.sqrt(hit.d2) * Math.min(w, h);
      if (d < r * 1.6) {
        const n = nodes[hit.i];
        const x = toPxX(n.x);
        const y = toPxY(n.y);
        const a = clamp(1 - d / (r * 1.6), 0, 1);
        ctx.strokeStyle = `rgba(245, 245, 255, ${0.05 + a * 0.22})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, 12 + a * 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  let last = performance.now();
  function frame(now) {
    const rawDt = (now - last) / 1000;
    last = now;
    const dt = clamp(rawDt, 1 / 240, 1 / 24);

    if (!state.paused) {
      state.t += dt;
      step(dt);
    }

    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) toast.classList.remove("show");
    }

    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
