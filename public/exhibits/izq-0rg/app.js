(() => {
  "use strict";

  /** @typedef {{x:number,y:number}} Vec2 */

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const snapEl = /** @type {HTMLInputElement} */ (document.getElementById("snap"));
  const reseedBtn = /** @type {HTMLButtonElement} */ (document.getElementById("seed"));
  const calmBtn = /** @type {HTMLButtonElement} */ (document.getElementById("calm"));

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  /** @param {number} a */
  const clamp01 = (a) => Math.max(0, Math.min(1, a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
  const len = (v) => Math.hypot(v.x, v.y);
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  const mul = (a, s) => ({ x: a.x * s, y: a.y * s });
  const norm = (v) => {
    const l = len(v) || 1;
    return { x: v.x / l, y: v.y / l };
  };

  const state = {
    t0: performance.now(),
    w: 1,
    h: 1,
    pointer: { x: 0.5, y: 0.5 },
    pointerVel: { x: 0, y: 0 },
    pointerDown: false,
    snap: false,
    seed: 1,
    calm: 0,
    last: performance.now(),
  };

  const storeKey = "izq-0rg:signal-garden:v1";
  try {
    const raw = localStorage.getItem(storeKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.snap === "boolean") state.snap = parsed.snap;
      if (typeof parsed?.seed === "number") state.seed = parsed.seed;
    }
  } catch {
    // ignore
  }

  snapEl.checked = state.snap;
  snapEl.addEventListener("change", () => {
    state.snap = !!snapEl.checked;
    persist();
  });
  reseedBtn.addEventListener("click", () => {
    state.seed = (state.seed + 1) % 1_000_000;
    state.calm = 0;
    persist();
  });
  calmBtn.addEventListener("click", () => {
    state.calm = 1;
  });

  function persist() {
    try {
      localStorage.setItem(storeKey, JSON.stringify({ snap: state.snap, seed: state.seed }));
    } catch {
      // ignore
    }
  }

  function resize() {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    state.w = w;
    state.h = h;
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  /** @param {PointerEvent} e */
  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const next = { x: clamp01(px), y: clamp01(py) };
    const dv = sub(next, state.pointer);
    state.pointerVel = add(mul(state.pointerVel, 0.75), mul(dv, 0.25));
    state.pointer = next;
  }

  canvas.addEventListener("pointerdown", (e) => {
    state.pointerDown = true;
    state.calm = 0;
    canvas.setPointerCapture(e.pointerId);
    onPointer(e);
  });
  canvas.addEventListener("pointermove", (e) => onPointer(e));
  canvas.addEventListener("pointerup", () => (state.pointerDown = false));
  canvas.addEventListener("pointercancel", () => (state.pointerDown = false));

  // Audio: simple, optional, user-gesture gated.
  const audio = {
    ctx: /** @type {AudioContext | null} */ (null),
    master: /** @type {GainNode | null} */ (null),
    osc: /** @type {OscillatorNode | null} */ (null),
    lfo: /** @type {OscillatorNode | null} */ (null),
    lfoGain: /** @type {GainNode | null} */ (null),
    enabled: false,
  };

  function ensureAudio() {
    if (audio.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctxA = new AC();
    const master = ctxA.createGain();
    master.gain.value = 0.0;
    master.connect(ctxA.destination);

    const osc = ctxA.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 160;

    const lfo = ctxA.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.15;
    const lfoGain = ctxA.createGain();
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    osc.connect(master);
    osc.start();
    lfo.start();

    audio.ctx = ctxA;
    audio.master = master;
    audio.osc = osc;
    audio.lfo = lfo;
    audio.lfoGain = lfoGain;
  }

  function toggleAudio() {
    ensureAudio();
    if (!audio.ctx || !audio.master) return;
    if (audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
    audio.enabled = !audio.enabled;
    audio.master.gain.setTargetAtTime(audio.enabled ? 0.07 : 0.0, audio.ctx.currentTime, 0.05);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      toggleAudio();
    }
    if (e.key.toLowerCase() === "r") {
      state.seed = (state.seed + 1) % 1_000_000;
      state.calm = 0;
      persist();
    }
  });

  // Deterministic-ish PRNG from seed
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** @param {number} x */
  function hash1(x) {
    const s = Math.sin(x * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  /** @param {Vec2} p */
  function flow(p, time, seed) {
    const a = Math.sin((p.x * 3.1 + seed * 0.0007) + time * 0.0008);
    const b = Math.cos((p.y * 3.9 - seed * 0.0006) - time * 0.0006);
    const c = Math.sin((p.x + p.y) * 2.6 + time * 0.0004);
    const ang = (a + b + c) * Math.PI;
    return { x: Math.cos(ang), y: Math.sin(ang) };
  }

  function draw(now) {
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;

    const t = now - state.t0;
    resize();

    const w = state.w;
    const h = state.h;

    const bgFade = state.calm > 0 ? lerp(1, 0.25, clamp01((now - state.t0) / 700)) : 1;
    state.calm = Math.max(0, state.calm - dt * 0.35);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(7, 10, 18, ${0.12 * bgFade})`;
    ctx.fillRect(0, 0, w, h);

    const rng = mulberry32(state.seed >>> 0);
    const center = {
      x: state.snap ? state.pointer.x : 0.5,
      y: state.snap ? state.pointer.y : 0.52,
    };

    const p = { x: center.x * w, y: center.y * h };
    const v = mul(state.pointerVel, w);

    const energy = clamp01(len(v) / (0.25 * w));
    const press = state.pointerDown ? 1 : 0;
    const mood = clamp01(0.25 + energy * 0.6 + press * 0.35);

    const baseLines = Math.floor(70 + 110 * mood);
    const steps = Math.floor(36 + 42 * mood);
    const jitter = 0.7 + 2.2 * mood;

    const hueA = 188 + 30 * Math.sin(t * 0.00025);
    const hueB = 110 + 35 * Math.cos(t * 0.00022);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < baseLines; i++) {
      const f = i / Math.max(1, baseLines - 1);
      const band = (hash1(state.seed * 0.001 + i * 0.031) - 0.5) * 0.9;
      const radius = (0.06 + 0.58 * Math.pow(rng(), 0.65)) * Math.min(w, h);

      const start = add(
        p,
        mul(
          { x: Math.cos((f * 8.0 + band) * Math.PI * 2), y: Math.sin((f * 7.0 - band) * Math.PI * 2) },
          radius
        )
      );

      const thick = 0.8 + 2.2 * (1 - f) * mood;
      const alpha = 0.06 + 0.11 * (1 - f) * (0.5 + mood * 0.5);
      const hue = lerp(hueA, hueB, f);
      const sat = 82 + 10 * Math.sin(f * 3.2 + t * 0.0003);
      const lum = 58 + 10 * (1 - f);

      ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${lum}%, ${alpha})`;
      ctx.lineWidth = thick * DPR();

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);

      let cur = { x: start.x, y: start.y };
      let dir = norm(sub(p, start));

      for (let s = 0; s < steps; s++) {
        const n = flow({ x: cur.x / w, y: cur.y / h }, t, state.seed + i * 17);
        const pull = mix(dir, n, 0.42 + 0.28 * mood);
        const stepLen = (6 + 18 * mood) * DPR();
        const jig = (rng() - 0.5) * jitter * DPR();
        dir = norm(add(pull, { x: jig / 25, y: -jig / 40 }));
        cur = add(cur, mul(dir, stepLen));

        ctx.lineTo(cur.x, cur.y);

        if (cur.x < -50 || cur.x > w + 50 || cur.y < -50 || cur.y > h + 50) break;
      }

      ctx.stroke();
    }

    // Subtle focus ring
    ctx.globalCompositeOperation = "source-over";
    const ringR = (18 + 26 * mood) * DPR();
    const ringX = state.pointer.x * w;
    const ringY = state.pointer.y * h;
    const grd = ctx.createRadialGradient(ringX, ringY, 0, ringX, ringY, ringR * 3.1);
    grd.addColorStop(0, "rgba(141, 240, 255, 0.18)");
    grd.addColorStop(0.45, "rgba(183, 255, 155, 0.10)");
    grd.addColorStop(1, "rgba(7, 10, 18, 0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(ringX, ringY, ringR * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Audio mapping
    if (audio.enabled && audio.ctx && audio.osc && audio.lfo && audio.lfoGain && audio.master) {
      const freq = 110 + 250 * mood + 80 * Math.sin(t * 0.0009);
      audio.osc.frequency.setTargetAtTime(freq, audio.ctx.currentTime, 0.05);
      audio.lfo.frequency.setTargetAtTime(0.08 + 0.65 * mood, audio.ctx.currentTime, 0.1);
      audio.lfoGain.gain.setTargetAtTime(10 + 36 * mood, audio.ctx.currentTime, 0.1);
      audio.master.gain.setTargetAtTime(0.03 + 0.06 * mood, audio.ctx.currentTime, 0.08);
    }

    requestAnimationFrame(draw);
  }

  // First paint is solid (no trails), then we go into the slow fade.
  ctx.fillStyle = "#070a12";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  requestAnimationFrame((t) => {
    state.last = t;
    requestAnimationFrame(draw);
  });
})();
