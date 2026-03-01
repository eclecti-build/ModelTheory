(() => {
  "use strict";

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const helpBtn = /** @type {HTMLButtonElement} */ (document.getElementById("helpBtn"));
  const panel = /** @type {HTMLElement} */ (document.getElementById("panel"));
  const statusRule = /** @type {HTMLElement} */ (document.getElementById("statusRule"));
  const statusSound = /** @type {HTMLElement} */ (document.getElementById("statusSound"));

  const STORAGE_KEY = "mt:2wg-m1h:v1";

  /** @typedef {{ from: number, to: number, w: number }} Edge */

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  function hash32(x) {
    x |= 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function rand01(seed) {
    return hash32(seed) / 4294967296;
  }

  function pickWeighted(weights, r) {
    let sum = 0;
    for (const w of weights) sum += w;
    if (sum <= 0) return 0;
    let x = r * sum;
    for (let i = 0; i < weights.length; i++) {
      x -= weights[i];
      if (x <= 0) return i;
    }
    return weights.length - 1;
  }

  const PALETTE = [
    { r: 255, g: 58, b: 134 },
    { r: 70, g: 230, b: 255 },
    { r: 183, g: 255, b: 90 },
  ];

  const RULES = [
    { name: "Possible", short: "◇ Possible" },
    { name: "Necessary", short: "□ Necessary" },
    { name: "Memory", short: "Memory" },
    { name: "Reflexive", short: "Reflexive" },
    { name: "Two-step", short: "Two-step" },
  ];

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    pointerDown: false,
    pointerX: 0,
    pointerY: 0,
    selectedClaim: 0,
    ruleIndex: 0,
    soundOn: true,
    seeded: (Math.random() * 1e9) | 0,
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.ruleIndex === "number") state.ruleIndex = s.ruleIndex | 0;
      if (typeof s.selectedClaim === "number") state.selectedClaim = s.selectedClaim | 0;
      if (typeof s.soundOn === "boolean") state.soundOn = s.soundOn;
      if (typeof s.seeded === "number") state.seeded = s.seeded | 0;
    } catch {
      // ignore
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ruleIndex: state.ruleIndex,
          selectedClaim: state.selectedClaim,
          soundOn: state.soundOn,
          seeded: state.seeded,
        })
      );
    } catch {
      // ignore
    }
  }

  loadState();

  const N = 52;
  const pos = new Float32Array(N * 2);
  const vel = new Float32Array(N * 2);
  const val = new Float32Array(N * 3);
  const mem = new Float32Array(N * 3);

  /** @type {Edge[]} */
  let edges = [];
  /** @type {number[][]} */
  let incoming = [];

  function initWorld() {
    edges = [];
    incoming = Array.from({ length: N }, () => []);

    for (let i = 0; i < N; i++) {
      const rx = rand01(state.seeded + i * 17 + 1);
      const ry = rand01(state.seeded + i * 17 + 2);
      pos[i * 2 + 0] = rx;
      pos[i * 2 + 1] = ry;

      const a = rand01(state.seeded + i * 19 + 3) * Math.PI * 2;
      const sp = lerp(0.02, 0.09, rand01(state.seeded + i * 19 + 4));
      vel[i * 2 + 0] = Math.cos(a) * sp;
      vel[i * 2 + 1] = Math.sin(a) * sp;
    }

    val.fill(0);
    mem.fill(0);

    const outK = 3;
    for (let from = 0; from < N; from++) {
      const fx = pos[from * 2 + 0];
      const fy = pos[from * 2 + 1];

      const candidates = [];
      const weights = [];
      for (let to = 0; to < N; to++) {
        if (to === from) continue;
        const tx = pos[to * 2 + 0];
        const ty = pos[to * 2 + 1];
        const dx = tx - fx;
        const dy = ty - fy;
        const d2 = dx * dx + dy * dy;
        const w = 1 / (0.02 + d2);
        candidates.push(to);
        weights.push(w);
      }

      const chosen = new Set();
      for (let k = 0; k < outK; k++) {
        const r = rand01(state.seeded + from * 97 + k * 13 + 5);
        const idx = pickWeighted(weights, r);
        const to = candidates[idx];
        chosen.add(to);
        weights[idx] = 0;
      }

      for (const to of chosen) {
        const w = lerp(0.18, 0.55, rand01(state.seeded + from * 131 + to * 7 + 9));
        edges.push({ from, to, w });
      }
    }

    incoming = Array.from({ length: N }, () => []);
    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei];
      incoming[e.to].push(ei);
    }
  }

  initWorld();

  function resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    state.dpr = dpr;
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  function setRule(idx) {
    state.ruleIndex = ((idx % RULES.length) + RULES.length) % RULES.length;
    saveState();
    updateHud();
  }

  function setClaim(idx) {
    state.selectedClaim = ((idx % 3) + 3) % 3;
    saveState();
    updateHud();
  }

  function toggleSound(force) {
    if (typeof force === "boolean") state.soundOn = force;
    else state.soundOn = !state.soundOn;
    saveState();
    updateHud();
  }

  function updateHud() {
    statusRule.textContent = `Rule: ${RULES[state.ruleIndex].short}`;
    statusSound.textContent = `Sound: ${state.soundOn ? "on" : "off"}`;

    const dots = [
      /** @type {HTMLElement} */ (document.getElementById("dotA")),
      /** @type {HTMLElement} */ (document.getElementById("dotB")),
      /** @type {HTMLElement} */ (document.getElementById("dotC")),
    ];
    for (let i = 0; i < dots.length; i++) {
      dots[i].style.opacity = i === state.selectedClaim ? "1" : "0.35";
      dots[i].style.transform = i === state.selectedClaim ? "scale(1.1)" : "scale(1)";
    }
  }

  updateHud();

  helpBtn.addEventListener("click", () => {
    const isOpen = !panel.hasAttribute("hidden");
    if (isOpen) panel.setAttribute("hidden", "");
    else panel.removeAttribute("hidden");
    helpBtn.setAttribute("aria-expanded", String(!isOpen));
  });

  function eventToCanvas(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const y = (ev.clientY - rect.top) / Math.max(1, rect.height);
    return { x: clamp01(x), y: clamp01(y) };
  }

  function nearestWorld(nx, ny) {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < N; i++) {
      const dx = pos[i * 2 + 0] - nx;
      const dy = pos[i * 2 + 1] - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  function injectClaim(nx, ny, claimIndex, strength) {
    const i = nearestWorld(nx, ny);
    const base = i * 3 + claimIndex;
    val[base] = Math.max(val[base], strength);
    mem[base] = Math.max(mem[base], strength * 0.9);
    if (state.soundOn) beep(claimIndex, strength);
  }

  // Audio: very small synth, only after a gesture.
  /** @type {AudioContext | null} */
  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio = new AC();
    return audio;
  }

  function beep(claimIndex, strength) {
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === "suspended") ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(1200 + 1200 * strength, t0);
    filt.Q.setValueAtTime(0.7, t0);

    const baseHz = [198, 272, 340][claimIndex] || 220;
    const detune = (rand01(((state.t * 1000) | 0) + claimIndex * 77) - 0.5) * 14;
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseHz, t0);
    osc.detune.setValueAtTime(detune, t0);

    const a = 0.004;
    const d = 0.14;
    const peak = 0.05 * (0.4 + 0.6 * strength);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + a);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + a + d);
    gain.gain.linearRampToValueAtTime(0, t0 + a + d + 0.05);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + a + d + 0.08);
  }

  function pointerDown(ev) {
    state.pointerDown = true;
    const p = eventToCanvas(ev);
    state.pointerX = p.x;
    state.pointerY = p.y;
    injectClaim(p.x, p.y, state.selectedClaim, 1);
  }

  function pointerMove(ev) {
    const p = eventToCanvas(ev);
    state.pointerX = p.x;
    state.pointerY = p.y;
    if (state.pointerDown) injectClaim(p.x, p.y, state.selectedClaim, 0.62);
  }

  function pointerUp() {
    state.pointerDown = false;
  }

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    pointerDown(ev);
  });
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

  window.addEventListener("keydown", (ev) => {
    if (ev.key === " " || ev.code === "Space") {
      ev.preventDefault();
      setRule(state.ruleIndex + 1);
      return;
    }
    if (ev.key === "m" || ev.key === "M") {
      toggleSound();
      return;
    }
    if (ev.key === "r" || ev.key === "R") {
      state.seeded = (Math.random() * 1e9) | 0;
      saveState();
      initWorld();
      return;
    }
    if (ev.key === "1") setClaim(0);
    if (ev.key === "2") setClaim(1);
    if (ev.key === "3") setClaim(2);
  });

  const incomingWork = new Float32Array(N * 3);
  const incomingWork2 = new Float32Array(N * 3);

  function step(dt) {
    const speed = 0.10;
    const m = dt * speed;

    for (let i = 0; i < N; i++) {
      let x = pos[i * 2 + 0];
      let y = pos[i * 2 + 1];
      let vx = vel[i * 2 + 0];
      let vy = vel[i * 2 + 1];

      x += vx * m;
      y += vy * m;

      if (x < 0.02) {
        x = 0.02;
        vx = Math.abs(vx);
      }
      if (x > 0.98) {
        x = 0.98;
        vx = -Math.abs(vx);
      }
      if (y < 0.04) {
        y = 0.04;
        vy = Math.abs(vy);
      }
      if (y > 0.96) {
        y = 0.96;
        vy = -Math.abs(vy);
      }

      pos[i * 2 + 0] = x;
      pos[i * 2 + 1] = y;
      vel[i * 2 + 0] = vx;
      vel[i * 2 + 1] = vy;
    }

    const decay = Math.pow(0.985, dt * 60);
    const memDecay = Math.pow(0.992, dt * 60);
    for (let i = 0; i < N * 3; i++) {
      val[i] *= decay;
      mem[i] *= memDecay;
    }

    incomingWork.fill(0);
    incomingWork2.fill(0);

    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei];
      const fromBase = e.from * 3;
      const toBase = e.to * 3;
      const w = e.w;
      incomingWork[toBase + 0] += val[fromBase + 0] * w;
      incomingWork[toBase + 1] += val[fromBase + 1] * w;
      incomingWork[toBase + 2] += val[fromBase + 2] * w;
    }

    if (state.ruleIndex === 4) {
      for (let ei = 0; ei < edges.length; ei++) {
        const e = edges[ei];
        const fromBase = e.from * 3;
        const toBase = e.to * 3;
        const w = e.w * 0.55;
        incomingWork2[toBase + 0] += incomingWork[fromBase + 0] * w;
        incomingWork2[toBase + 1] += incomingWork[fromBase + 1] * w;
        incomingWork2[toBase + 2] += incomingWork[fromBase + 2] * w;
      }
    }

    for (let i = 0; i < N; i++) {
      const base = i * 3;

      if (state.ruleIndex === 0) {
        val[base + 0] = Math.max(val[base + 0], incomingWork[base + 0] * 0.42);
        val[base + 1] = Math.max(val[base + 1], incomingWork[base + 1] * 0.42);
        val[base + 2] = Math.max(val[base + 2], incomingWork[base + 2] * 0.42);
        continue;
      }

      if (state.ruleIndex === 1) {
        for (let c = 0; c < 3; c++) {
          const incList = incoming[i];
          let minv = 0;
          if (incList.length) {
            minv = 1;
            for (let k = 0; k < incList.length; k++) {
              const ei = incList[k];
              const e = edges[ei];
              const v = val[e.from * 3 + c] * e.w;
              if (v < minv) minv = v;
            }
          }
          val[base + c] = Math.max(val[base + c], minv * 0.9);
        }
        continue;
      }

      if (state.ruleIndex === 2) {
        val[base + 0] = Math.max(val[base + 0], incomingWork[base + 0] * 0.28, mem[base + 0] * 0.55);
        val[base + 1] = Math.max(val[base + 1], incomingWork[base + 1] * 0.28, mem[base + 1] * 0.55);
        val[base + 2] = Math.max(val[base + 2], incomingWork[base + 2] * 0.28, mem[base + 2] * 0.55);
        mem[base + 0] = Math.max(mem[base + 0], val[base + 0] * 0.98);
        mem[base + 1] = Math.max(mem[base + 1], val[base + 1] * 0.98);
        mem[base + 2] = Math.max(mem[base + 2], val[base + 2] * 0.98);
        continue;
      }

      if (state.ruleIndex === 3) {
        val[base + 0] = Math.max(val[base + 0], incomingWork[base + 0] * 0.36, val[base + 0] * 0.22);
        val[base + 1] = Math.max(val[base + 1], incomingWork[base + 1] * 0.36, val[base + 1] * 0.22);
        val[base + 2] = Math.max(val[base + 2], incomingWork[base + 2] * 0.36, val[base + 2] * 0.22);
        continue;
      }

      if (state.ruleIndex === 4) {
        val[base + 0] = Math.max(val[base + 0], incomingWork[base + 0] * 0.24 + incomingWork2[base + 0] * 0.16);
        val[base + 1] = Math.max(val[base + 1], incomingWork[base + 1] * 0.24 + incomingWork2[base + 1] * 0.16);
        val[base + 2] = Math.max(val[base + 2], incomingWork[base + 2] * 0.24 + incomingWork2[base + 2] * 0.16);
        continue;
      }
    }

    for (let i = 0; i < N * 3; i++) val[i] = clamp01(val[i]);
  }

  function draw() {
    const w = state.w;
    const h = state.h;

    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, w, h);

    const gx = w * 0.5;
    const gy = h * 0.5;
    const grd = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.8);
    const k = 0.08 + 0.06 * Math.sin(state.t * 0.3);
    grd.addColorStop(0, `rgba(30, 42, 78, ${0.25 + k})`);
    grd.addColorStop(1, "rgba(7, 10, 18, 0)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const px = state.pointerX * w;
    const py = state.pointerY * h;
    const pGlow = ctx.createRadialGradient(px, py, 0, px, py, Math.min(w, h) * 0.22);
    const pr = PALETTE[state.selectedClaim].r;
    const pg = PALETTE[state.selectedClaim].g;
    const pb = PALETTE[state.selectedClaim].b;
    pGlow.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, 0.14)`);
    pGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = pGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();

    // Edges
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";

    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei];
      const fx = pos[e.from * 2 + 0] * w;
      const fy = pos[e.from * 2 + 1] * h;
      const tx = pos[e.to * 2 + 0] * w;
      const ty = pos[e.to * 2 + 1] * h;

      const base = e.from * 3;
      const a = val[base + 0];
      const b = val[base + 1];
      const c = val[base + 2];
      const energy = clamp01(0.6 * (a + b + c));

      const alpha = 0.04 + 0.18 * energy;
      ctx.strokeStyle = `rgba(180, 210, 255, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      const mx = (fx + tx) * 0.5;
      const my = (fy + ty) * 0.5;
      const bend = (rand01(state.seeded + e.from * 997 + e.to * 131) - 0.5) * 0.18;
      const nx = -(ty - fy);
      const ny = tx - fx;
      const nLen = Math.hypot(nx, ny) || 1;
      const cx = mx + (nx / nLen) * bend * Math.min(w, h);
      const cy = my + (ny / nLen) * bend * Math.min(w, h);
      ctx.quadraticCurveTo(cx, cy, tx, ty);
      ctx.stroke();
    }

    ctx.restore();

    // Nodes
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < N; i++) {
      const x = pos[i * 2 + 0] * w;
      const y = pos[i * 2 + 1] * h;
      const base = i * 3;
      const a = val[base + 0];
      const b = val[base + 1];
      const c = val[base + 2];
      const e = clamp01(a + b + c);

      const r = a * PALETTE[0].r + b * PALETTE[1].r + c * PALETTE[2].r;
      const g = a * PALETTE[0].g + b * PALETTE[1].g + c * PALETTE[2].g;
      const bl = a * PALETTE[0].b + b * PALETTE[1].b + c * PALETTE[2].b;

      const core = 2.0 + 2.6 * smoothstep(0.0, 0.7, e);
      const halo = 12 + 50 * smoothstep(0.0, 1.0, e);

      const haloGrad = ctx.createRadialGradient(x, y, 0, x, y, halo);
      haloGrad.addColorStop(0, `rgba(${r | 0}, ${g | 0}, ${bl | 0}, ${0.22 + 0.24 * e})`);
      haloGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(x, y, halo, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,255,255,${0.06 + 0.12 * e})`;
      ctx.beginPath();
      ctx.arc(x, y, core + 1.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${Math.min(255, r + 24) | 0}, ${Math.min(255, g + 24) | 0}, ${
        Math.min(255, bl + 24) | 0
      }, ${0.45 + 0.5 * e})`;
      ctx.beginPath();
      ctx.arc(x, y, core, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // A thin vignette for focus
    ctx.save();
    const vg = ctx.createRadialGradient(gx, gy, Math.min(w, h) * 0.25, gx, gy, Math.max(w, h) * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.48)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    state.t += dt;

    step(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // If the browser blocks audio until a gesture, this will still work,
  // because we only call beep() from pointer events.
  if (!state.soundOn) {
    // Do not create an AudioContext unless needed.
  }
})();

