(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const btnReset = /** @type {HTMLButtonElement} */ ($("btnReset"));
  const btnPause = /** @type {HTMLButtonElement} */ ($("btnPause"));
  const btnMute = /** @type {HTMLButtonElement} */ ($("btnMute"));

  const tAttract = /** @type {HTMLInputElement} */ ($("tAttract"));
  const tRotate = /** @type {HTMLInputElement} */ ($("tRotate"));
  const tNoise = /** @type {HTMLInputElement} */ ($("tNoise"));
  const tMirror = /** @type {HTMLInputElement} */ ($("tMirror"));
  const tMemory = /** @type {HTMLInputElement} */ ($("tMemory"));
  const tBloom = /** @type {HTMLInputElement} */ ($("tBloom"));

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = smoothstep(xf);
    const v = smoothstep(yf);
    const a = hash2(xi, yi);
    const b = hash2(xi + 1, yi);
    const c = hash2(xi, yi + 1);
    const d = hash2(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  /** @type {{x:number,y:number,vx:number,vy:number,px:number,py:number,h:number}[]} */
  let P = [];

  let W = 0;
  let H = 0;
  let DPR = 1;
  let cx = 0;
  let cy = 0;
  let minDim = 1;
  let paused = false;

  const pointer = {
    down: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    dx: 0,
    dy: 0,
    strength: 0,
  };

  const audio = (() => {
    /** @type {AudioContext | null} */
    let ac = null;
    /** @type {GainNode | null} */
    let master = null;
    /** @type {BiquadFilterNode | null} */
    let filter = null;
    /** @type {OscillatorNode[] | null} */
    let osc = null;
    /** @type {GainNode[] | null} */
    let og = null;

    let on = false;

    function supported() {
      return typeof window.AudioContext === "function" || typeof window.webkitAudioContext === "function";
    }

    function ensure() {
      if (!supported()) return false;
      if (ac) return true;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      ac = new Ctor();
      master = ac.createGain();
      master.gain.value = 0.0;
      filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 700;
      filter.Q.value = 0.8;

      master.connect(filter);
      filter.connect(ac.destination);

      osc = [];
      og = [];

      const freqs = [110, 165, 220, 330, 440];
      for (let i = 0; i < freqs.length; i++) {
        const o = ac.createOscillator();
        o.type = i % 2 === 0 ? "sine" : "triangle";
        o.frequency.value = freqs[i];
        const g = ac.createGain();
        g.gain.value = 0.0;
        o.connect(g);
        g.connect(master);
        o.start();
        osc.push(o);
        og.push(g);
      }
      return true;
    }

    function setOn(v) {
      on = v;
      btnMute.setAttribute("aria-pressed", String(on));
      btnMute.textContent = on ? "Sound: on" : "Sound: off";
      if (!ensure() || !ac || !master) return;
      if (ac.state === "suspended") {
        ac.resume().catch(() => {});
      }
      const now = ac.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(on ? 0.12 : 0.0, now, 0.03);
    }

    function pokeFromGesture() {
      if (!ensure() || !ac) return;
      if (ac.state === "suspended") {
        ac.resume().catch(() => {});
      }
    }

    function update(energy, toggles) {
      if (!ac || !master || !filter || !osc || !og) return;
      const now = ac.currentTime;
      const e = clamp(energy, 0, 1);

      const base = 180 + e * 1400;
      const extra = (toggles.noise ? 220 : 0) + (toggles.rotate ? 180 : 0) + (toggles.mirror ? 120 : 0);
      filter.frequency.setTargetAtTime(base + extra, now, 0.06);
      filter.Q.setTargetAtTime(0.7 + e * 2.6, now, 0.06);

      for (let i = 0; i < og.length; i++) {
        const w = (i + 1) / og.length;
        const tgt = on ? (0.02 + 0.16 * e) * (0.9 - 0.75 * w) : 0.0;
        og[i].gain.setTargetAtTime(tgt, now, 0.06);
      }

      const drift = (toggles.attract ? 0.85 : 1.0) * (toggles.mirror ? 0.96 : 1.0);
      for (let i = 0; i < osc.length; i++) {
        const det = (i - (osc.length - 1) / 2) * (toggles.noise ? 0.9 : 0.3);
        const tgtF = (110 * (i + 1)) * (0.85 + 0.65 * e) * drift + det;
        osc[i].frequency.setTargetAtTime(tgtF, now, 0.07);
      }
    }

    return { setOn, update, pokeFromGesture, supported };
  })();

  function loadSettings() {
    try {
      const raw = localStorage.getItem("vb1-d8a:settings");
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s !== "object" || !s) return;
      const set = (el, k) => {
        if (!(k in s)) return;
        if (typeof s[k] !== "boolean") return;
        el.checked = s[k];
      };
      set(tAttract, "attract");
      set(tRotate, "rotate");
      set(tNoise, "noise");
      set(tMirror, "mirror");
      set(tMemory, "memory");
      set(tBloom, "bloom");
      if (typeof s.sound === "boolean") audio.setOn(s.sound);
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    const s = {
      attract: tAttract.checked,
      rotate: tRotate.checked,
      noise: tNoise.checked,
      mirror: tMirror.checked,
      memory: tMemory.checked,
      bloom: tBloom.checked,
      sound: btnMute.textContent === "Sound: on",
    };
    try {
      localStorage.setItem("vb1-d8a:settings", JSON.stringify(s));
    } catch {
      // ignore
    }
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    DPR = clamp(window.devicePixelRatio || 1, 1, 2.5);
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    canvas.width = Math.max(1, Math.floor(W * DPR));
    canvas.height = Math.max(1, Math.floor(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cx = W * 0.5;
    cy = H * 0.5;
    minDim = Math.max(1, Math.min(W, H));

    paintBase();
  }

  function paintBase() {
    ctx.fillStyle = "#07080c";
    ctx.fillRect(0, 0, W, H);
  }

  function reset(seed = (Math.random() * 1e9) | 0) {
    const rand = mulberry32(seed);
    const target = Math.floor(clamp((W * H) / 1100, 600, 2400));
    P = new Array(target);

    for (let i = 0; i < target; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const a = rand() * TAU;
      const s = 0.15 + rand() * 0.75;
      P[i] = {
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        h: rand() * 360,
      };
    }

    paintBase();
  }

  function fieldAt(x, y, t) {
    const nx = (x - cx) / minDim;
    const ny = (y - cy) / minDim;
    const r2 = nx * nx + ny * ny;
    const r = Math.sqrt(r2) + 1e-6;

    let fx = 0;
    let fy = 0;

    if (tAttract.checked) {
      const g = 0.42 / (0.18 + r2);
      fx += (-nx / r) * g;
      fy += (-ny / r) * g;
    }

    if (tRotate.checked) {
      const w = 0.60 / (0.22 + r2);
      fx += (-ny / r) * w;
      fy += (nx / r) * w;
    }

    if (tNoise.checked) {
      const s = 1.9;
      const n = valueNoise(nx * s + t * 0.07, ny * s - t * 0.06);
      const a = (n * 2 - 1) * TAU;
      const m = 0.55;
      fx += Math.cos(a) * m;
      fy += Math.sin(a) * m;
    }

    if (tMirror.checked) {
      const ax = Math.abs(nx);
      const ay = Math.abs(ny);
      const n = valueNoise(ax * 2.3 + 11.1, ay * 2.3 + 7.7);
      const a = n * TAU;
      fx += Math.cos(a) * 0.32 * (nx < 0 ? -1 : 1);
      fy += Math.sin(a) * 0.32 * (ny < 0 ? -1 : 1);
    }

    if (pointer.strength > 0.001) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const d2 = dx * dx + dy * dy;
      const fall = Math.exp(-d2 / (minDim * minDim * 0.015));
      const sw = pointer.strength * fall * 1.9;
      fx += (-dy / (Math.sqrt(d2) + 1e-5)) * sw * 0.10 + pointer.dx * sw * 0.16;
      fy += (dx / (Math.sqrt(d2) + 1e-5)) * sw * 0.10 + pointer.dy * sw * 0.16;
    }

    const mag = Math.sqrt(fx * fx + fy * fy) + 1e-6;
    fx /= mag;
    fy /= mag;
    return { fx, fy };
  }

  function step(ts) {
    if (!paused) {
      const t = ts * 0.001;
      const fade = tMemory.checked ? 0.075 : 0.17;
      ctx.fillStyle = `rgba(7, 8, 12, ${fade})`;
      ctx.fillRect(0, 0, W, H);

      if (tBloom.checked) {
        ctx.globalCompositeOperation = "lighter";
      } else {
        ctx.globalCompositeOperation = "source-over";
      }

      const dt = 1;
      let eSum = 0;

      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        p.px = p.x;
        p.py = p.y;

        const f = fieldAt(p.x, p.y, t);
        const ax = f.fx * 0.95;
        const ay = f.fy * 0.95;

        p.vx = p.vx * 0.92 + ax * 0.55 * dt;
        p.vy = p.vy * 0.92 + ay * 0.55 * dt;

        const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        eSum += sp;

        const lim = 3.2;
        if (sp > lim) {
          const k = lim / sp;
          p.vx *= k;
          p.vy *= k;
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.x < -10) p.x += W + 20;
        if (p.x > W + 10) p.x -= W + 20;
        if (p.y < -10) p.y += H + 20;
        if (p.y > H + 10) p.y -= H + 20;

        const hue = (p.h + t * 14) % 360;
        const a = clamp(0.08 + sp * 0.06, 0.06, 0.28);
        ctx.strokeStyle = `hsla(${hue}, 88%, 68%, ${a})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }

      const e = clamp((eSum / P.length) / 2.0, 0, 1);
      audio.update(e, {
        attract: tAttract.checked,
        rotate: tRotate.checked,
        noise: tNoise.checked,
        mirror: tMirror.checked,
      });

      pointer.strength *= 0.88;
      pointer.dx *= 0.86;
      pointer.dy *= 0.86;
    }

    requestAnimationFrame(step);
  }

  function onPointerMove(ev) {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = x;
    pointer.y = y;
    const dx = pointer.x - pointer.px;
    const dy = pointer.y - pointer.py;
    pointer.dx = clamp(dx / 18, -1.2, 1.2);
    pointer.dy = clamp(dy / 18, -1.2, 1.2);
    if (pointer.down) {
      pointer.strength = clamp(pointer.strength + Math.hypot(dx, dy) / 60, 0, 1);
    }
  }

  function onPointerDown(ev) {
    pointer.down = true;
    audio.pokeFromGesture();
    onPointerMove(ev);
  }

  function onPointerUp() {
    pointer.down = false;
  }

  function setPaused(v) {
    paused = v;
    btnPause.setAttribute("aria-pressed", String(paused));
    btnPause.textContent = paused ? "Resume" : "Pause";
  }

  function init() {
    if (!ctx) return;

    loadSettings();
    if (!audio.supported()) {
      btnMute.disabled = true;
      btnMute.textContent = "Sound: unsupported";
    }

    resize();
    reset();

    window.addEventListener("resize", resize, { passive: true });

    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });

    btnReset.addEventListener("click", () => reset());
    btnPause.addEventListener("click", () => setPaused(!paused));
    btnMute.addEventListener("click", () => {
      const isOn = btnMute.textContent === "Sound: on";
      audio.setOn(!isOn);
      saveSettings();
    });

    const onToggle = () => saveSettings();
    tAttract.addEventListener("change", onToggle);
    tRotate.addEventListener("change", onToggle);
    tNoise.addEventListener("change", onToggle);
    tMirror.addEventListener("change", onToggle);
    tMemory.addEventListener("change", onToggle);
    tBloom.addEventListener("change", onToggle);

    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        setPaused(!paused);
      } else if (e.key === "r" || e.key === "R") {
        reset();
      }
    });

    requestAnimationFrame(step);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
