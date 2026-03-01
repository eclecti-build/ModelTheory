(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const pauseBtn = /** @type {HTMLButtonElement} */ ($("pauseBtn"));
  const resetBtn = /** @type {HTMLButtonElement} */ ($("resetBtn"));
  const soundBtn = /** @type {HTMLButtonElement} */ ($("soundBtn"));

  const rateEl = /** @type {HTMLInputElement} */ ($("rate"));
  const limitEl = /** @type {HTMLInputElement} */ ($("limit"));
  const trailEl = /** @type {HTMLInputElement} */ ($("trail"));

  const seedEl = $("seed");
  const nodesEl = $("nodes");
  const depthEl = $("depth");
  const motionNote = $("motionNote");

  /** @type {number} */
  let W = 0;
  /** @type {number} */
  let H = 0;
  /** @type {number} */
  let DPR = 1;

  /** @type {boolean} */
  let paused = false;
  /** @type {boolean} */
  let dragging = false;
  /** @type {{x:number, y:number}} */
  let stir = { x: 0, y: 0 };

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  if (prefersReduced) {
    paused = true;
    motionNote.hidden = false;
    pauseBtn.textContent = "Resume";
  }

  const STORAGE_KEY = "azo-wsk:v1";
  const loadSettings = () => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  };
  const saveSettings = () => {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          rate: +rateEl.value,
          limit: +limitEl.value,
          trail: +trailEl.value,
          sound: audio.enabled,
        }),
      );
    } catch {
      // ignore
    }
  };

  const settings = loadSettings();
  rateEl.value = String(settings?.rate ?? 0.55);
  limitEl.value = String(settings?.limit ?? 1200);
  trailEl.value = String(settings?.trail ?? 0.82);

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // FNV-1a 32-bit
  const hashString = (s) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  };

  const mix32 = (x) => {
    x = (x + 0x7ed55d16) >>> 0;
    x = (x ^ (x >>> 12)) >>> 0;
    x = (x + 0xc761c23c) >>> 0;
    x = (x ^ (x >>> 19)) >>> 0;
    x = (x + 0x165667b1) >>> 0;
    x = (x ^ (x >>> 5)) >>> 0;
    x = (x + 0xd3a2646c) >>> 0;
    x = (x ^ (x >>> 9)) >>> 0;
    x = (x + 0xfd7046c5) >>> 0;
    x = (x ^ (x >>> 3)) >>> 0;
    x = (x + 0xb55a4f09) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    return x >>> 0;
  };

  const u01 = (seed, salt) => {
    const x = mix32((seed ^ (salt * 0x9e3779b1)) >>> 0);
    return x / 4294967296;
  };

  const now = () => performance.now();

  const audio = (() => {
    /** @type {AudioContext | null} */
    let ac = null;
    /** @type {GainNode | null} */
    let master = null;

    const state = {
      enabled: Boolean(settings?.sound ?? false),
    };

    const ensure = async () => {
      if (!state.enabled) return false;
      if (!ac) {
        // @ts-ignore
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return false;
        ac = new Ctx({ latencyHint: "interactive" });
        master = ac.createGain();
        master.gain.value = 0.12;
        master.connect(ac.destination);
      }
      if (ac.state === "suspended") {
        try {
          await ac.resume();
        } catch {
          return false;
        }
      }
      return true;
    };

    const setEnabled = async (v) => {
      state.enabled = Boolean(v);
      soundBtn.setAttribute("aria-pressed", state.enabled ? "true" : "false");
      soundBtn.textContent = state.enabled ? "Sound: on" : "Sound: off";
      if (state.enabled) await ensure();
      saveSettings();
    };

    const ping = async (h, intensity = 1) => {
      if (!state.enabled) return;
      const ok = await ensure();
      if (!ok || !ac || !master) return;

      const t0 = ac.currentTime;
      const g = ac.createGain();
      const o = ac.createOscillator();
      const type = (h & 3) === 0 ? "sine" : (h & 3) === 1 ? "triangle" : "sawtooth";

      const scale = [0, 2, 3, 5, 7, 8, 10];
      const step = scale[h % scale.length];
      const oct = 2 + ((h >>> 8) % 4);
      const base = 55 * Math.pow(2, oct);
      const freq = base * Math.pow(2, step / 12);

      o.type = type;
      o.frequency.setValueAtTime(freq, t0);

      const a = 0.004;
      const d = 0.12;
      const peak = 0.08 * clamp(intensity, 0.2, 1.6);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0009, t0 + a + d);

      o.connect(g);
      g.connect(master);

      o.start(t0);
      o.stop(t0 + a + d + 0.04);
    };

    void setEnabled(state.enabled);
    return { get enabled() { return state.enabled; }, setEnabled, ping };
  })();

  /** @typedef {{ key: string, h: number, depth: number, a: number, b: number, t: number, x: number, y: number, vx: number, vy: number }} Node */

  /** @type {Map<string, number>} */
  const indexByKey = new Map();
  /** @type {Node[]} */
  let nodes = [];
  /** @type {number} */
  let seed = 0;
  /** @type {number} */
  let maxDepth = 0;
  /** @type {number} */
  let constCount = 0;

  const randomSeed = () => {
    const a = (Math.random() * 4294967296) >>> 0;
    const b = (Math.random() * 4294967296) >>> 0;
    return (a ^ mix32(b)) >>> 0;
  };

  const setSeed = (v) => {
    seed = v >>> 0;
    seedEl.textContent = String(seed);
  };

  const reset = () => {
    indexByKey.clear();
    nodes = [];
    maxDepth = 0;
    constCount = 0;
    stir = { x: 0, y: 0 };
    setSeed(randomSeed());

    addConstant();
    addConstant();
    addConstant();
    updateMeta();
  };

  const chooseIndex = (salt) => {
    if (nodes.length === 0) return 0;
    const r = u01(seed, salt);
    return Math.floor(r * nodes.length) % nodes.length;
  };

  const posFromHash = (h) => {
    const a = u01(h, 11);
    const b = u01(h, 23);
    const r = Math.pow(a, 0.72) * Math.min(W, H) * 0.46;
    const ang = b * Math.PI * 2;
    return { x: W * 0.5 + Math.cos(ang) * r, y: H * 0.5 + Math.sin(ang) * r };
  };

  const addNode = (key, depth, a, b, t) => {
    const existing = indexByKey.get(key);
    if (existing != null) return existing;

    const h = hashString(key);
    const p = posFromHash(h ^ seed);
    const n = /** @type {Node} */ ({
      key,
      h,
      depth,
      a,
      b,
      t,
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
    });
    const idx = nodes.length;
    nodes.push(n);
    indexByKey.set(key, idx);
    maxDepth = Math.max(maxDepth, depth);
    void audio.ping(h, depth <= 2 ? 1.2 : 0.8);
    return idx;
  };

  const addConstant = () => {
    const key = `c${constCount++}`;
    addNode(key, 0, -1, -1, now());
  };

  const step = (saltBase) => {
    const limit = +limitEl.value;
    if (nodes.length >= limit) return;
    if (nodes.length === 0) addConstant();

    const pUnary = 0.58;
    const pick = u01(seed, saltBase);
    if (pick < pUnary || nodes.length < 2) {
      const i = chooseIndex(saltBase + 7);
      const a = nodes[i];
      const key = `s(${a.key})`;
      addNode(key, a.depth + 1, i, -1, now());
    } else {
      const i = chooseIndex(saltBase + 17);
      const j = chooseIndex(saltBase + 19);
      const a = nodes[i];
      const b = nodes[j];
      const key = i <= j ? `m(${a.key},${b.key})` : `m(${b.key},${a.key})`;
      addNode(key, Math.max(a.depth, b.depth) + 1, i, j, now());
    }
  };

  const resize = () => {
    DPR = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
  };

  const updateMeta = () => {
    nodesEl.textContent = String(nodes.length);
    depthEl.textContent = String(maxDepth);
  };

  const clear = () => {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#07060b";
    ctx.fillRect(0, 0, W, H);
  };

  const colorFor = (n, ageMs) => {
    const hue = (210 + (n.h % 140) + n.depth * 9) % 360;
    const sat = 78;
    const lit = 58 + Math.sin((n.h % 97) / 97 * Math.PI * 2) * 6;
    const a = clamp(0.14 + Math.exp(-ageMs / 5200) * 0.22, 0.08, 0.34);
    return `hsla(${hue} ${sat}% ${lit}% / ${a})`;
  };

  const tick = (() => {
    let lastT = now();
    let acc = 0;
    let salt = 1;
    return (t) => {
      const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000));
      lastT = t;

      if (!paused) {
        const rate = +rateEl.value; // 0..1
        const stepsPerSec = lerp(10, 240, Math.pow(rate, 1.2));
        acc += dt * stepsPerSec;
        const maxSteps = 28;
        const steps = Math.min(maxSteps, Math.floor(acc));
        if (steps > 0) {
          acc -= steps;
          for (let k = 0; k < steps; k++) step(salt++);
          updateMeta();
        }
      }

      const trail = +trailEl.value; // 0..1
      const fade = lerp(1.0, 0.06, clamp(trail, 0, 1));
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = `rgba(7, 6, 11, ${fade})`;
      ctx.fillRect(0, 0, W, H);

      // physics
      const cx = W * 0.5;
      const cy = H * 0.5;
      const stirLen = Math.hypot(stir.x, stir.y);
      const stirX = stirLen > 0 ? stir.x / stirLen : 0;
      const stirY = stirLen > 0 ? stir.y / stirLen : 0;
      const stirStrength = dragging ? 0.9 : 0.28;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const hh = (n.h ^ seed) >>> 0;
        const wob = Math.sin((t / 1000) * (0.35 + (hh % 17) * 0.01) + (hh % 1000) * 0.001);
        const pull = 0.0005 + n.depth * 0.00002;

        const dx = cx - n.x;
        const dy = cy - n.y;
        n.vx += dx * pull;
        n.vy += dy * pull;

        const nx = (u01(hh, 41) - 0.5) * 0.18 + stirX * stirStrength * 0.55;
        const ny = (u01(hh, 43) - 0.5) * 0.18 + stirY * stirStrength * 0.55;
        n.vx += nx * (0.65 + wob * 0.1);
        n.vy += ny * (0.65 - wob * 0.1);

        const damp = 0.88;
        n.vx *= damp;
        n.vy *= damp;

        n.x += n.vx;
        n.y += n.vy;

        if (n.x < -60) n.x = W + 60;
        if (n.x > W + 60) n.x = -60;
        if (n.y < -60) n.y = H + 60;
        if (n.y > H + 60) n.y = -60;
      }

      // edges
      ctx.globalCompositeOperation = "lighter";
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const ageMs = Math.max(0, t - n.t);
        if (n.a < 0 && n.b < 0) continue;

        const a = n.a >= 0 ? nodes[n.a] : null;
        const b = n.b >= 0 ? nodes[n.b] : null;
        const alpha = clamp(0.06 + Math.exp(-ageMs / 2400) * 0.12, 0.03, 0.18);
        const hue = (190 + (n.h % 160)) % 360;
        ctx.strokeStyle = `hsla(${hue} 80% 60% / ${alpha})`;
        ctx.beginPath();
        if (a) {
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(a.x, a.y);
        }
        if (b) {
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
      }

      // nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const ageMs = Math.max(0, t - n.t);
        const r = clamp(1.6 + Math.sqrt(n.depth + 1) * 0.55, 1.8, 5.2);
        ctx.fillStyle = colorFor(n, ageMs);
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(tick);
    };
  })();

  const togglePause = () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    if (!paused) motionNote.hidden = true;
  };

  pauseBtn.addEventListener("click", () => {
    togglePause();
  });

  resetBtn.addEventListener("click", () => {
    reset();
    clear();
  });

  soundBtn.addEventListener("click", async () => {
    await audio.setEnabled(!audio.enabled);
  });

  rateEl.addEventListener("input", saveSettings);
  limitEl.addEventListener("input", saveSettings);
  trailEl.addEventListener("input", saveSettings);

  const pointerToCanvas = (ev) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width,
      y: (ev.clientY - r.top) / r.height,
    };
  };

  const onPointerDown = async (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    dragging = true;
    const p = pointerToCanvas(ev);
    stir.x = (p.x - 0.5) * 2;
    stir.y = (p.y - 0.5) * 2;

    // Click adds a seed, drag changes direction
    if (ev.isPrimary) {
      addConstant();
      updateMeta();
      if (audio.enabled) {
        await audio.ping(hashString(`click:${seed}:${nodes.length}`), 1.1);
      }
    }
  };

  const onPointerMove = (ev) => {
    if (!dragging) return;
    const p = pointerToCanvas(ev);
    stir.x = (p.x - 0.5) * 2;
    stir.y = (p.y - 0.5) * 2;
  };

  const onPointerUp = (ev) => {
    dragging = false;
    canvas.releasePointerCapture(ev.pointerId);
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  window.addEventListener("keydown", async (ev) => {
    if (ev.key === " " || ev.code === "Space") {
      ev.preventDefault();
      togglePause();
      return;
    }
    if (ev.key === "r" || ev.key === "R") {
      reset();
      clear();
      return;
    }
    if (ev.key === "s" || ev.key === "S") {
      await audio.setEnabled(!audio.enabled);
      return;
    }
  });

  window.addEventListener("resize", () => {
    resize();
    clear();
  });

  resize();
  reset();
  clear();
  requestAnimationFrame(tick);
})();

