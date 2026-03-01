(() => {
  "use strict";

  const svg = document.getElementById("stage");
  const ribbonsRoot = document.getElementById("ribbons");
  const tokensRoot = document.getElementById("tokens");
  const soundBtn = document.getElementById("sound");
  const resetBtn = document.getElementById("reset");
  const statusEl = document.getElementById("status");

  const W = 1000;
  const H = 700;

  const prefersReducedMotion = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)",
  )?.matches;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStringToSeed(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeNoise1D(seed) {
    const rand = mulberry32(seed);
    const table = new Float32Array(2048);
    for (let i = 0; i < table.length; i++) table[i] = rand() * 2 - 1;
    const mask = table.length - 1;
    const smooth = (t) => t * t * (3 - 2 * t);
    return (x) => {
      const xi = Math.floor(x);
      const xf = x - xi;
      const a = table[xi & mask];
      const b = table[(xi + 1) & mask];
      return lerp(a, b, smooth(xf));
    };
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  const palette = [
    "#ff5a7a",
    "#ffd166",
    "#06d6a0",
    "#4d96ff",
    "#7c4dff",
    "#ff8a3d",
  ];

  let seed = hashStringToSeed(
    `${new Date().toISOString().slice(0, 10)}|ihj-zpe`,
  );
  let rand = mulberry32(seed);
  let noise = makeNoise1D(seed ^ 0x9e3779b9);

  let pointer = { x: 0.5, y: 0.5, down: false };
  let pointerSmooth = { x: 0.5, y: 0.5 };

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function reseed() {
    seed = (seed + ((Math.random() * 1e9) | 0)) >>> 0;
    rand = mulberry32(seed);
    noise = makeNoise1D(seed ^ 0x85ebca6b);
    build();
    setStatus("Reseeded.");
  }

  const ribbons = [];
  const tokens = [];

  function build() {
    clearNode(ribbonsRoot);
    clearNode(tokensRoot);
    ribbons.length = 0;
    tokens.length = 0;

    const ribbonCount = prefersReducedMotion ? 10 : 18;
    const steps = prefersReducedMotion ? 18 : 26;
    const dx = W / (steps - 1);

    for (let i = 0; i < ribbonCount; i++) {
      const hue = palette[(i + ((rand() * palette.length) | 0)) % palette.length];
      const base = lerp(0.1, 0.9, i / (ribbonCount - 1));
      const baseY = lerp(90, H - 90, base);

      const strokeWidth = lerp(1.1, 3.4, rand());
      const alpha = lerp(0.35, 0.75, rand());
      const freq = lerp(0.7, 2.6, rand());
      const speed = lerp(0.15, 0.55, rand());
      const twist = lerp(0.7, 1.8, rand());

      const path = svgEl("path", {
        fill: "none",
        stroke: hue,
        "stroke-width": strokeWidth,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: alpha,
        "vector-effect": "non-scaling-stroke",
      });
      path.style.mixBlendMode = "multiply";
      ribbonsRoot.appendChild(path);

      ribbons.push({
        path,
        baseY,
        freq,
        speed,
        twist,
        dx,
        steps,
      });
    }

    const tokenCount = prefersReducedMotion ? 20 : 44;
    for (let i = 0; i < tokenCount; i++) {
      const r = lerp(3.5, 10, rand()) * (prefersReducedMotion ? 0.85 : 1);
      const x = lerp(40, W - 40, rand());
      const y = lerp(40, H - 40, rand());
      const drift = lerp(0.08, 0.28, rand());
      const wobble = lerp(0.8, 2.2, rand());
      const phase = rand() * Math.PI * 2;
      const c = palette[((rand() * palette.length) | 0) % palette.length];
      const fill = c;
      const o = lerp(0.18, 0.42, rand());

      const circle = svgEl("circle", {
        cx: x,
        cy: y,
        r,
        fill,
        opacity: o,
      });
      circle.style.mixBlendMode = "multiply";
      tokensRoot.appendChild(circle);

      tokens.push({ circle, x, y, r, drift, wobble, phase });
    }

    setStatus("Built.");
  }

  function buildPath(points) {
    let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      d += ` L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    }
    return d;
  }

  function tick(t) {
    const time = t * 0.001;
    pointerSmooth.x = lerp(pointerSmooth.x, pointer.x, 0.08);
    pointerSmooth.y = lerp(pointerSmooth.y, pointer.y, 0.08);

    const px = pointerSmooth.x * W;
    const py = pointerSmooth.y * H;
    const energy = pointer.down ? 1 : 0.55;

    for (const r of ribbons) {
      const points = [];
      for (let i = 0; i < r.steps; i++) {
        const x = i * r.dx;
        const nx = x / W;
        const dist = Math.hypot(x - px, r.baseY - py);
        const pull = 1 - clamp(dist / 560, 0, 1);
        const amp = (18 + 54 * pull) * energy;

        const n =
          noise(nx * 14.0 + time * 0.3) * 0.7 +
          noise(nx * 42.0 - time * 0.5) * 0.22;
        const wave =
          Math.sin(nx * Math.PI * 2 * r.freq + time * r.speed * 2.2) +
          0.55 * Math.sin(nx * Math.PI * 2 * (r.freq * r.twist) - time * 0.9);

        const y = r.baseY + amp * (0.55 * wave + 0.8 * n);
        points.push({ x, y });
      }
      r.path.setAttribute("d", buildPath(points));
    }

    for (const tok of tokens) {
      const k = prefersReducedMotion ? 0.5 : 1;
      const bob =
        Math.sin(time * tok.drift * 3.0 + tok.phase) *
        (8 * k + 10 * k * (1 - Math.abs(pointerSmooth.y - 0.5)));
      const sway = Math.cos(time * tok.drift * 2.2 + tok.phase) * (10 * k);

      const dx = sway + (pointerSmooth.x - 0.5) * tok.wobble * 8 * k;
      const dy = bob + (pointerSmooth.y - 0.5) * tok.wobble * 6 * k;

      tok.circle.setAttribute("cx", (tok.x + dx).toFixed(2));
      tok.circle.setAttribute("cy", (tok.y + dy).toFixed(2));
    }

    if (!prefersReducedMotion) requestAnimationFrame(tick);
  }

  function getPointer01(evt) {
    const rect = svg.getBoundingClientRect();
    const x = (evt.clientX - rect.left) / rect.width;
    const y = (evt.clientY - rect.top) / rect.height;
    return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
  }

  function setupPointer() {
    const onMove = (evt) => {
      const p = getPointer01(evt);
      pointer.x = p.x;
      pointer.y = p.y;
      audio?.setXY(pointer.x, pointer.y);
    };

    svg.addEventListener("pointermove", onMove, { passive: true });
    svg.addEventListener(
      "pointerdown",
      (evt) => {
        svg.setPointerCapture?.(evt.pointerId);
        pointer.down = true;
        audio?.pulse();
      },
      { passive: true },
    );
    window.addEventListener(
      "pointerup",
      () => {
        pointer.down = false;
        audio?.release();
      },
      { passive: true },
    );
  }

  function createAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    const ctx = new Ctx();

    const out = ctx.createGain();
    out.gain.value = 0.55;

    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(out);
    out.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.65;
    filter.connect(master);

    const delay = ctx.createDelay(0.45);
    delay.delayTime.value = 0.19;
    const fb = ctx.createGain();
    fb.gain.value = 0.22;
    delay.connect(fb);
    fb.connect(delay);

    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    delay.connect(wet);
    wet.connect(master);

    const dry = ctx.createGain();
    dry.gain.value = 0.72;
    dry.connect(master);

    const bus = ctx.createGain();
    bus.gain.value = 0.22;
    bus.connect(dry);
    bus.connect(delay);

    const base = 110 + rand() * 40;
    const ratios = [1, 6 / 5, 3 / 2, 5 / 3, 2, 9 / 8];
    const voices = [];

    for (let i = 0; i < 5; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 ? "triangle" : "sine";
      const g = ctx.createGain();
      g.gain.value = 0.0;

      const detune = (rand() * 14 - 7) * 1;
      osc.frequency.value = base * ratios[(i + ((rand() * ratios.length) | 0)) % ratios.length];
      osc.detune.value = detune;

      osc.connect(g);
      g.connect(bus);
      osc.start();
      voices.push({ osc, g });
    }

    let enabled = false;
    let lastXY = { x: 0.5, y: 0.5 };

    function setEnabled(on) {
      enabled = on;
      const now = ctx.currentTime;
      const target = on ? 0.9 : 0.0;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(target, now, 0.03);
      setStatus(on ? "Sound on." : "Sound off.");
    }

    function setXY(x, y) {
      lastXY = { x, y };
      const now = ctx.currentTime;
      const f = lerp(360, 2800, 1 - y);
      filter.frequency.setTargetAtTime(f, now, 0.02);
      filter.Q.setTargetAtTime(lerp(0.5, 1.4, x), now, 0.04);

      const spread = lerp(0.0, 12.0, Math.abs(x - 0.5) * 2);
      for (let i = 0; i < voices.length; i++) {
        voices[i].osc.detune.setTargetAtTime((i - 2) * spread, now, 0.05);
      }
    }

    function pulse() {
      if (!enabled) return;
      const now = ctx.currentTime;
      const t = clamp(1 - Math.abs(lastXY.x - 0.5) * 2, 0, 1);
      for (let i = 0; i < voices.length; i++) {
        const a = 0.02 + 0.055 * t * (1 - i * 0.12);
        voices[i].g.gain.cancelScheduledValues(now);
        voices[i].g.gain.setTargetAtTime(a, now, 0.01);
      }
    }

    function release() {
      const now = ctx.currentTime;
      for (const v of voices) v.g.gain.setTargetAtTime(0.0, now, 0.08);
    }

    return {
      ctx,
      isEnabled: () => enabled,
      ensureRunning: async () => {
        if (ctx.state !== "running") await ctx.resume();
      },
      setEnabled,
      setXY,
      pulse,
      release,
    };
  }

  let audio = null;

  function setupControls() {
    soundBtn.addEventListener("click", async () => {
      try {
        if (!audio) audio = createAudio();
        if (!audio) {
          setStatus("Audio not available.");
          return;
        }
        await audio.ensureRunning();
        const next = !audio.isEnabled();
        audio.setEnabled(next);
        soundBtn.setAttribute("aria-pressed", String(next));
        soundBtn.textContent = next ? "Sound: on" : "Sound: off";
      } catch {
        setStatus("Could not start audio.");
      }
    });

    resetBtn.addEventListener("click", reseed);
  }

  build();
  setupPointer();
  setupControls();

  if (prefersReducedMotion) {
    setStatus("Reduced motion. Static field.");
  } else {
    requestAnimationFrame(tick);
  }
})();
