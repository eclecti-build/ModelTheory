(() => {
  const canvas = document.getElementById("c");
  const metaEl = document.getElementById("meta");
  const soundBtn = document.getElementById("sound");
  const reseedBtn = document.getElementById("reseed");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const state = {
    seed: (Math.random() * 1e9) | 0,
    t0: performance.now(),
    w: 0,
    h: 0,
    dpr: 1,
    lowW: 0,
    lowH: 0,
    lowCanvas: null,
    lowCtx: null,
    img: null,
    prev: null,
    textMask: null,
    textMaskW: 0,
    textMaskH: 0,
    pointer: {
      x: 0.5,
      y: 0.5,
      px: 0.5,
      py: 0.5,
      down: false,
      lastMoveAt: performance.now(),
      speed: 0,
    },
    audio: {
      enabled: false,
      want: false,
      ctx: null,
      oscA: null,
      oscB: null,
      gain: null,
      filter: null,
      lastClickAt: 0,
    },
  };

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash2i(x, y, seed) {
    let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (seed | 0) * 1442695041;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return h >>> 0;
  }

  function hash01(x, y, seed) {
    return (hash2i(x, y, seed) & 0xffffff) / 0x1000000;
  }

  function valueNoise2(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);

    const a = hash01(xi, yi, seed);
    const b = hash01(xi + 1, yi, seed);
    const c = hash01(xi, yi + 1, seed);
    const d = hash01(xi + 1, yi + 1, seed);

    const ab = lerp(a, b, u);
    const cd = lerp(c, d, u);
    return lerp(ab, cd, v);
  }

  function fbm2(x, y, seed) {
    let f = 0;
    let a = 0.55;
    let fx = x;
    let fy = y;
    for (let i = 0; i < 3; i++) {
      f += a * valueNoise2(fx, fy, seed + i * 1013);
      fx *= 2.02;
      fy *= 2.02;
      a *= 0.5;
    }
    return f;
  }

  function ensureLowBuffers() {
    const targetPixels = prefersReducedMotion ? 160_000 : 240_000;
    const aspect = state.w / Math.max(1, state.h);
    const lowH = Math.max(160, Math.round(Math.sqrt(targetPixels / Math.max(0.2, aspect))));
    const lowW = Math.max(160, Math.round(lowH * aspect));

    state.lowW = lowW;
    state.lowH = lowH;
    state.img = new ImageData(lowW, lowH);
    state.prev = new Uint8ClampedArray(state.img.data.length);

    if (!state.lowCanvas) state.lowCanvas = document.createElement("canvas");
    state.lowCanvas.width = lowW;
    state.lowCanvas.height = lowH;
    state.lowCtx = state.lowCanvas.getContext("2d");
  }

  function buildTextMask() {
    const w = state.lowW;
    const h = state.lowH;

    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const octx = off.getContext("2d");

    octx.clearRect(0, 0, w, h);
    octx.fillStyle = "rgba(0,0,0,0)";
    octx.fillRect(0, 0, w, h);

    octx.textBaseline = "top";
    octx.textAlign = "left";

    const phrases = [
      "a soft scan of nothing in particular",
      "hold to focus",
      "listen for the edges",
      "signal, then silence",
      "you are here",
      "do not rush it",
      "a field with a memory",
      "find one clear patch",
    ];

    const baseSize = Math.max(10, Math.round(Math.min(w, h) * 0.045));
    octx.font = `${baseSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    octx.fillStyle = "rgba(255,255,255,0.9)";

    const s = state.seed;
    let k = 0;
    for (let i = 0; i < 28; i++) {
      const rx = hash01(i * 3 + 1, i * 7 + 2, s);
      const ry = hash01(i * 5 + 9, i * 11 + 4, s);
      const rr = hash01(i * 13 + 8, i * 17 + 1, s);

      const x = Math.round(rx * (w - 10));
      const y = Math.round(ry * (h - 10));
      const line = phrases[k++ % phrases.length];

      octx.globalAlpha = 0.18 + 0.35 * rr;
      octx.fillText(line, x, y);
    }

    octx.globalAlpha = 0.42;
    octx.font = `${Math.max(11, Math.round(baseSize * 1.18))}px ui-sans-serif, system-ui, Segoe UI, sans-serif`;
    octx.textAlign = "center";

    const cx = w * 0.5;
    const cy = h * 0.5;
    const stamp = `seed ${String(state.seed >>> 0).slice(0, 8)}`;
    octx.fillText(stamp, cx, cy);

    const img = octx.getImageData(0, 0, w, h);
    state.textMask = img.data;
    state.textMaskW = w;
    state.textMaskH = h;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.max(1, Math.floor(state.w * dpr));
    canvas.height = Math.max(1, Math.floor(state.h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ensureLowBuffers();
    buildTextMask();
  }

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(y);
  }

  function updatePointerSpeed(now) {
    const p = state.pointer;
    const dx = p.x - p.px;
    const dy = p.y - p.py;
    const d = Math.sqrt(dx * dx + dy * dy);
    p.speed = lerp(p.speed, Math.min(1, d * 18), 0.15);
    p.px = p.x;
    p.py = p.y;
    p.lastMoveAt = now;
  }

  function reseed() {
    state.seed = ((Math.random() * 1e9) | 0) ^ ((performance.now() * 1000) | 0);
    buildTextMask();
  }

  function loadAudioPref() {
    try {
      const v = localStorage.getItem("ssr-p7d:sound");
      return v === "on";
    } catch {
      return false;
    }
  }

  function saveAudioPref(on) {
    try {
      localStorage.setItem("ssr-p7d:sound", on ? "on" : "off");
    } catch {
      // ignore
    }
  }

  function syncSoundUI() {
    const a = state.audio;
    soundBtn.setAttribute("aria-pressed", a.enabled ? "true" : "false");
    if (a.enabled) {
      soundBtn.textContent = "Sound: on";
    } else if (a.want) {
      soundBtn.textContent = "Sound: tap";
    } else {
      soundBtn.textContent = "Sound: off";
    }
  }

  async function enableAudio() {
    if (state.audio.enabled) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    const a = state.audio;
    const actx = new AC({ latencyHint: "interactive" });

    const gain = actx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(actx.destination);

    const filter = actx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.9;
    filter.connect(gain);

    const oscA = actx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.value = 140;
    oscA.connect(filter);

    const oscB = actx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.value = 222;
    oscB.connect(filter);

    oscA.start();
    oscB.start();

    a.ctx = actx;
    a.oscA = oscA;
    a.oscB = oscB;
    a.gain = gain;
    a.filter = filter;
    a.enabled = true;
    a.want = true;

    syncSoundUI();
    saveAudioPref(true);
  }

  function disableAudio() {
    const a = state.audio;
    if (!a.enabled) return;
    a.enabled = false;
    a.want = false;
    syncSoundUI();
    saveAudioPref(false);

    try {
      a.gain?.gain?.setValueAtTime(0.0001, a.ctx.currentTime);
    } catch {
      // ignore
    }
    try {
      a.oscA?.stop();
      a.oscB?.stop();
    } catch {
      // ignore
    }
    try {
      a.ctx?.close();
    } catch {
      // ignore
    }

    a.ctx = null;
    a.oscA = null;
    a.oscB = null;
    a.gain = null;
    a.filter = null;
  }

  function audioTick(now, dt) {
    const a = state.audio;
    if (!a.enabled || !a.ctx) return;

    const p = state.pointer;
    const base = 86;
    const fx = lerp(0.7, 2.1, p.x);
    const fy = lerp(0.5, 1.7, 1 - p.y);

    const focus = p.down ? 1 : 0;
    const speed = p.speed;

    const trem = 0.5 + 0.5 * Math.sin(now * 0.0014 + (state.seed % 1000) * 0.01);
    const fA = base * (1.0 + 1.8 * (fx - 1)) * (1.0 + 0.06 * trem);
    const fB = base * 1.5 * (1.0 + 1.3 * (fy - 1)) * (1.0 - 0.04 * trem);

    const targetGain = 0.02 + 0.06 * (0.25 * speed + 0.65 * focus);
    const targetCutoff = 500 + 2800 * (0.2 + 0.8 * fy) * (0.6 + 0.4 * speed);

    const t = a.ctx.currentTime;
    const tau = prefersReducedMotion ? 0.08 : 0.04;

    a.oscA.frequency.setTargetAtTime(fA, t, tau);
    a.oscB.frequency.setTargetAtTime(fB, t, tau);
    a.filter.frequency.setTargetAtTime(targetCutoff, t, tau);
    a.gain.gain.setTargetAtTime(targetGain, t, tau);

    if (p.down && now - a.lastClickAt > 260) {
      a.lastClickAt = now;
      const bump = a.ctx.createOscillator();
      bump.type = "sine";
      bump.frequency.value = 220 + 180 * speed;
      const bg = a.ctx.createGain();
      bg.gain.value = 0.0;
      bump.connect(bg);
      bg.connect(a.filter);
      const t0 = a.ctx.currentTime;
      bg.gain.setValueAtTime(0.0, t0);
      bg.gain.linearRampToValueAtTime(0.055, t0 + 0.008);
      bg.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.12);
      bump.start(t0);
      bump.stop(t0 + 0.14);
    }
  }

  function render(now) {
    const elapsed = (now - state.t0) * 0.001;
    const p = state.pointer;

    updatePointerSpeed(now);

    const w = state.lowW;
    const h = state.lowH;
    const data = state.img.data;
    const prev = state.prev;
    const tm = state.textMask;

    const px = p.x * w;
    const py = p.y * h;

    const baseR = Math.min(w, h) * (p.down ? 0.29 : 0.20);
    const breath = prefersReducedMotion ? 0 : 0.06 * Math.sin(elapsed * 1.2);
    const r = baseR * (1 + breath);
    const r2 = r * r;

    const scroll = prefersReducedMotion ? elapsed * 0.12 : elapsed * 0.35;
    const driftX = 8.0 * Math.sin(scroll * 0.8) + 6.0 * Math.cos(scroll * 0.37);
    const driftY = 7.0 * Math.cos(scroll * 0.65) - 5.0 * Math.sin(scroll * 0.41);

    const s = state.seed;
    const fade = p.down ? 0.72 : 0.84;

    let energy = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;

        const nx = (x + driftX) * 0.028;
        const ny = (y + driftY) * 0.028;
        const n = fbm2(nx + scroll * 0.45, ny - scroll * 0.33, s);

        const v = 0.10 + 0.90 * n;

        const dx = x - px;
        const dy = y - py;
        const d2 = dx * dx + dy * dy;
        const d = Math.sqrt(d2);
        const scan = smoothstep(r, r * 0.55, d);

        const aTxt = tm ? tm[i + 3] / 255 : 0;
        const txt = scan * aTxt;

        const swirl = Math.sin((dx * 0.05) + (dy * 0.04) + elapsed * 0.9) * 0.5 + 0.5;
        const edge = smoothstep(r * 1.05, r * 0.82, d);

        const cool = 0.70 + 0.30 * Math.sin(elapsed * 0.5 + v * 6.2);
        const warm = 0.70 + 0.30 * Math.cos(elapsed * 0.42 + v * 7.1);

        let rr = 12 + 42 * Math.pow(v, 1.25);
        let gg = 16 + 56 * Math.pow(v, 1.18);
        let bb = 22 + 78 * Math.pow(v, 1.10);

        rr *= 0.90 * warm;
        gg *= 0.95;
        bb *= 1.05 * cool;

        if (scan > 0.001) {
          const ink = scan * (0.35 + 0.65 * swirl);
          const glow = scan * (0.30 + 0.70 * edge);
          rr += 78 * ink + 90 * txt + 30 * glow;
          gg += 64 * ink + 84 * txt + 26 * glow;
          bb += 92 * ink + 112 * txt + 44 * glow;
        }

        const prevR = prev[i];
        const prevG = prev[i + 1];
        const prevB = prev[i + 2];

        rr = rr * fade + prevR * (1 - fade);
        gg = gg * fade + prevG * (1 - fade);
        bb = bb * fade + prevB * (1 - fade);

        rr = rr < 0 ? 0 : rr > 255 ? 255 : rr;
        gg = gg < 0 ? 0 : gg > 255 ? 255 : gg;
        bb = bb < 0 ? 0 : bb > 255 ? 255 : bb;

        data[i] = rr;
        data[i + 1] = gg;
        data[i + 2] = bb;
        data[i + 3] = 255;

        prev[i] = rr;
        prev[i + 1] = gg;
        prev[i + 2] = bb;
        prev[i + 3] = 255;

        energy += scan;
      }
    }

    const scaleX = state.w / w;
    const scaleY = state.h / h;

    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, state.w, state.h);
    state.lowCtx.putImageData(state.img, 0, 0);
    ctx.drawImage(state.lowCanvas, 0, 0, state.w, state.h);

    const idle = now - p.lastMoveAt > 1200;
    const focusText = p.down ? "focus on" : idle ? "idle" : "scan";
    const e = Math.min(1, energy / (w * h * 0.08));
    metaEl.textContent = `${focusText}. energy ${Math.round(e * 100)}%. seed ${String(state.seed >>> 0).slice(0, 8)}.`;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) * 0.001));
    last = now;

    render(now);
    audioTick(now, dt);

    requestAnimationFrame(frame);
  }

  function initEvents() {
    canvas.addEventListener("pointermove", (e) => {
      setPointerFromEvent(e);
    });
    canvas.addEventListener("pointerdown", async (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      state.pointer.down = true;
      setPointerFromEvent(e);
      if (state.audio.want) {
        await enableAudio();
      }
    });
    canvas.addEventListener("pointerup", () => {
      state.pointer.down = false;
    });
    canvas.addEventListener("pointercancel", () => {
      state.pointer.down = false;
    });
    window.addEventListener("resize", () => resize(), { passive: true });

    reseedBtn.addEventListener("click", () => {
      reseed();
    });

    soundBtn.addEventListener("click", async () => {
      if (state.audio.enabled) return disableAudio();
      state.audio.want = true;
      syncSoundUI();
      saveAudioPref(true);
      await enableAudio();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        state.pointer.down = false;
      }
    });
  }

  function start() {
    resize();
    initEvents();

    state.pointer.x = 0.5;
    state.pointer.y = 0.5;
    state.pointer.px = state.pointer.x;
    state.pointer.py = state.pointer.y;

    state.audio.want = loadAudioPref();
    syncSoundUI();

    requestAnimationFrame(frame);
  }

  start();
})();
(() => {
  const $ = (sel) => document.querySelector(sel);

  const els = {
    btnStart: $("#btnStart"),
    btnPause: $("#btnPause"),
    btnReset: $("#btnReset"),
    btnReseed: $("#btnReseed"),
    speed: $("#speed"),
    jitter: $("#jitter"),
    glow: $("#glow"),
    status: $("#status"),
    hydration: $("#hydration"),
    seedOut: $("#seedOut"),
    stream: $("#stream"),
    tree: $("#tree"),
    canvas: $("#paint"),
    hint: $("#hint"),
  };

  const LS_KEY = "ssr-p7d:v1";
  const clamp01 = (n) => Math.max(0, Math.min(1, n));

  function loadSettings() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function saveSettings(partial) {
    const next = { ...state.settings, ...partial };
    state.settings = next;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function seedFromString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newSeedString() {
    const a = Math.random().toString(36).slice(2, 6);
    const b = Math.random().toString(36).slice(2, 6);
    return `${a}-${b}`;
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function times(rng, n, fn) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(fn(i, rng));
    return out;
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"]/g, (c) => {
      if (c === "&") return "&amp;";
      if (c === "<") return "&lt;";
      if (c === ">") return "&gt;";
      return "&quot;";
    });
  }

  function makeScript(seedStr) {
    const rng = mulberry32(seedFromString(seedStr));
    const titles = [
      "A page arrives in fragments",
      "The slow build of a surface",
      "Latency as a mood",
      "Render, then believe",
      "Boxes pretending to be meaning",
      "A stream that wants to be a place",
    ];

    const nouns = [
      "signal",
      "shadow",
      "cache",
      "cursor",
      "packet",
      "glass",
      "trace",
      "loop",
      "seed",
      "edge",
      "hush",
      "frame",
      "echo",
    ];

    const verbs = [
      "arrives",
      "hesitates",
      "repeats",
      "splits",
      "stitches",
      "warms",
      "misreads",
      "settles",
      "learns",
      "pretends",
      "forgives",
      "unfolds",
    ];

    const small = [
      "You can watch the tree form.",
      "Most of it is just waiting.",
      "The boxes have no idea what you meant.",
      "The stream is honest about being incomplete.",
      "Hydration is a second arrival.",
      "Some parts never wake up, and it is fine.",
    ];

    const claim = () => {
      const a = pick(rng, nouns);
      const b = pick(rng, verbs);
      const c = pick(rng, nouns);
      const s = `${a} ${b}, ${c} keeps count.`;
      return s.charAt(0).toUpperCase() + s.slice(1);
    };

    const bullets = times(rng, 5 + Math.floor(rng() * 4), () => {
      const a = pick(rng, nouns);
      const b = pick(rng, verbs);
      const c = pick(rng, nouns);
      return `${a} ${b} near ${c}`;
    });

    const sections = times(rng, 2 + Math.floor(rng() * 2), (i) => ({
      id: `s${i + 1}`,
      title: claim(),
      body: [pick(rng, small), pick(rng, small), claim()].join(" "),
    }));

    const headTitle = pick(rng, titles);
    const sub = `${claim()} ${pick(rng, small)}`;

    const lines = [];
    const push = (s) => lines.push(s);

    push(`! seed ${seedStr}`);
    push(`<page id="p7d">`);
    push(`  <header id="hdr">`);
    push(`    <h2 id="title">`);
    push(`      ~ ${headTitle}`);
    push(`    </h2>`);
    push(`    <p id="sub">`);
    push(`      ~ ${sub}`);
    push(`    </p>`);
    push(`  </header>`);

    push(`  <section id="about">`);
    push(`    <h3 id="aboutTitle">`);
    push(`      ~ What you are seeing`);
    push(`    </h3>`);
    push(`    <p id="aboutBody">`);
    push(`      ~ A pretend server emits text. A pretend browser makes boxes. They agree on almost nothing. That is the point.`);
    push(`    </p>`);
    push(`    <ul id="facts">`);
    bullets.forEach((b, i) => {
      push(`      <li id="fact${i + 1}">`);
      push(`        ~ ${b}.`);
      push(`      </li>`);
    });
    push(`    </ul>`);
    push(`  </section>`);

    sections.forEach((s, i) => {
      push(`  <section id="${s.id}">`);
      push(`    <h3 id="${s.id}t">`);
      push(`      ~ ${s.title}`);
      push(`    </h3>`);
      push(`    <p id="${s.id}p">`);
      push(`      ~ ${s.body}`);
      push(`    </p>`);
      push(`    <div id="${s.id}card">`);
      push(`      <p id="${s.id}note">`);
      push(`        ~ Note ${i + 1}: ${pick(rng, small)}`);
      push(`      </p>`);
      push(`    </div>`);
      push(`  </section>`);
    });

    push(`  <footer id="ftr">`);
    push(`    <p id="fineprint">`);
    push(`      ~ End of stream. The page keeps pretending anyway.`);
    push(`    </p>`);
    push(`  </footer>`);
    push(`</page>`);
    push(`! eof`);

    return lines.join("\n") + "\n";
  }

  function parseTagOpen(line) {
    const t = line.trim();
    if (!t.startsWith("<") || !t.endsWith(">")) return null;
    if (t.startsWith("</")) return null;
    const inside = t.slice(1, -1).trim();
    const m = inside.match(/^([a-zA-Z0-9_-]+)(\s+id="([^"]+)")?\s*$/);
    if (!m) return null;
    return { tag: m[1], id: m[3] || "" };
  }

  function parseTagClose(line) {
    const t = line.trim();
    const m = t.match(/^<\/([a-zA-Z0-9_-]+)>\s*$/);
    if (!m) return null;
    return { tag: m[1] };
  }

  function parseText(line) {
    const t = line.trim();
    if (!t.startsWith("~")) return null;
    return t.replace(/^~\s?/, "");
  }

  function parseComment(line) {
    const t = line.trim();
    if (!t.startsWith("!")) return null;
    return t.slice(1).trim();
  }

  function makeNode(tag, id) {
    return {
      tag,
      id,
      text: "",
      children: [],
      depth: 0,
    };
  }

  function resetModel() {
    state.modelRoot = makeNode("page", "empty");
    state.modelRoot.children = [];
    state.modelRoot.text = "";
    state.stack = [state.modelRoot];
    state.boxes = [];
    state.hover = null;
    state.hydration = 0;
    state.streamShown = "";
    state.streamTarget = "";
    state.streamCursor = 0;
    state.parseBuf = "";
    state.startedAt = null;
    state.hydrateStartedAt = null;
    state.needsTree = true;
    state.needsDraw = true;
    els.stream.textContent = "";
    els.tree.textContent = "";
    els.hint.textContent = "Press Start stream.";
    setHydration(0);
    setStatus("idle");
  }

  function appendToStream(s) {
    const next = state.streamShown + s;
    const limit = 45000;
    state.streamShown = next.length > limit ? next.slice(next.length - limit) : next;
    els.stream.textContent = state.streamShown;
    els.stream.scrollTop = els.stream.scrollHeight;
  }

  function consumeParsedLines() {
    const parts = state.parseBuf.split("\n");
    state.parseBuf = parts.pop() || "";
    for (const raw of parts) {
      const line = raw.replace(/\r/g, "");
      if (!line.trim()) continue;

      if (parseComment(line) !== null) continue;

      const open = parseTagOpen(line);
      if (open) {
        const parent = state.stack[state.stack.length - 1];
        const node = makeNode(open.tag, open.id);
        node.depth = state.stack.length - 1;
        parent.children.push(node);
        state.stack.push(node);
        continue;
      }

      const close = parseTagClose(line);
      if (close) {
        if (state.stack.length > 1) state.stack.pop();
        continue;
      }

      const txt = parseText(line);
      if (txt !== null) {
        const cur = state.stack[state.stack.length - 1];
        cur.text = cur.text ? `${cur.text}\n${txt}` : txt;
        continue;
      }
    }
    state.needsTree = true;
    state.needsDraw = true;
  }

  function setStatus(s) {
    state.status = s;
    els.status.textContent = s;
  }

  function setHydration(p) {
    state.hydration = clamp01(p);
    els.hydration.textContent = `${Math.round(state.hydration * 100)}%`;
  }

  function setSeed(seed) {
    state.seed = seed;
    els.seedOut.textContent = seed;
    saveSettings({ seed });
  }

  function speedToCps(v) {
    const t = clamp01(v / 100);
    const cps = 40 + Math.pow(t, 1.75) * 1550;
    return cps;
  }

  function jitterFactor(v, rng) {
    const t = clamp01(v / 100);
    const amp = t * 0.55;
    const r = (rng() * 2 - 1) * amp;
    return Math.max(0.22, 1 + r);
  }

  function renderTree() {
    if (!state.needsTree) return;
    state.needsTree = false;

    const frag = document.createDocumentFragment();

    const walk = (node) => {
      if (node !== state.modelRoot) {
        const row = document.createElement("div");
        row.className = "node";
        row.style.paddingLeft = `${node.depth * 14}px`;

        const left = document.createElement("span");
        left.className = "tag";
        left.textContent = `<${node.tag}>`;

        const mid = document.createElement("span");
        mid.className = "id";
        mid.textContent = node.id ? `#${node.id}` : "";

        const right = document.createElement("span");
        right.className = node.text ? "txt" : "dim";
        const snippet = (node.text || "(no text)").replace(/\s+/g, " ").slice(0, 64);
        right.textContent = snippet + (snippet.length >= 64 ? "…" : "");

        row.append(left, mid, right);
        frag.append(row);
      }
      node.children.forEach(walk);
    };

    walk(state.modelRoot);
    els.tree.textContent = "";
    els.tree.append(frag);
  }

  function setupCanvas() {
    const ctx = els.canvas.getContext("2d");
    if (!ctx) return null;

    const ro = new ResizeObserver(() => {
      resizeCanvas(ctx);
      state.needsDraw = true;
      requestTick();
    });
    ro.observe(els.canvas);
    resizeCanvas(ctx);
    return ctx;
  }

  function resizeCanvas(ctx) {
    const rect = els.canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (els.canvas.width !== w || els.canvas.height !== h) {
      els.canvas.width = w;
      els.canvas.height = h;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    state.canvasSize = { w: rect.width, h: rect.height, dpr };
  }

  function wrapLines(ctx, text, maxW) {
    const words = text.split(/\s+/g).filter(Boolean);
    if (words.length === 0) return [""];
    const lines = [];
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = line + " " + words[i];
      if (ctx.measureText(test).width <= maxW) line = test;
      else {
        lines.push(line);
        line = words[i];
      }
    }
    lines.push(line);
    return lines;
  }

  function layoutBoxes(ctx) {
    const boxes = [];
    const pad = 16;
    const indent = 18;
    const gap = 10;
    const w = state.canvasSize?.w || els.canvas.clientWidth;
    const maxW = Math.max(260, w - pad * 2);
    let y = pad;

    const styleFor = (tag) => {
      if (tag === "h2") return { font: "700 20px ui-sans-serif, system-ui, Segoe UI, sans-serif", line: 26 };
      if (tag === "h3") return { font: "700 16px ui-sans-serif, system-ui, Segoe UI, sans-serif", line: 22 };
      if (tag === "li") return { font: `500 12.5px ${getComputedStyle(document.documentElement).getPropertyValue("--mono") || "monospace"}`, line: 18 };
      return { font: "500 13.5px ui-sans-serif, system-ui, Segoe UI, sans-serif", line: 20 };
    };

    const walk = (node) => {
      if (node !== state.modelRoot) {
        const depth = node.depth;
        const x = pad + depth * indent;
        const ww = maxW - depth * indent;
        const st = styleFor(node.tag);

        ctx.font = st.font;
        const text = node.text ? node.text.replace(/\n+/g, " ") : "";
        const lines = text ? wrapLines(ctx, text, Math.max(160, ww - 18)) : [];
        const textH = lines.length ? lines.length * st.line : 0;
        const baseH = node.tag.startsWith("h") ? 26 : 20;
        const h = Math.max(baseH, textH + 14);

        boxes.push({ node, x, y, w: Math.max(80, ww), h, depth, lines, font: st.font, lineH: st.line });
        y += h + gap;
      }
      node.children.forEach(walk);
    };

    walk(state.modelRoot);
    state.boxes = boxes;
  }

  function draw(ctx) {
    if (!state.needsDraw) return;
    state.needsDraw = false;

    const w = state.canvasSize?.w || els.canvas.clientWidth;
    const h = state.canvasSize?.h || els.canvas.clientHeight;

    ctx.clearRect(0, 0, w, h);

    const gridA = 22;
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = "rgba(255,255,255,.06)";
    for (let x = 0; x < w; x += gridA) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridA) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    layoutBoxes(ctx);

    const glow = clamp01(state.settings.glow / 100);
    const g = glow * 22 * (0.25 + state.hydration * 0.9);
    const baseAlpha = 0.55 + state.hydration * 0.35;

    for (const b of state.boxes) {
      const t = clamp01(0.10 + b.depth * 0.12);
      const r = Math.round(154 + (177 - 154) * t);
      const gg = Math.round(167 + (241 - 167) * t);
      const bb = Math.round(255);

      const isHover = state.hover && state.hover.node === b.node;
      const hi = isHover ? 1 : 0;

      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.fillStyle = `rgba(${r},${gg},${bb},${0.08 + hi * 0.08})`;
      ctx.strokeStyle = `rgba(${r},${gg},${bb},${0.22 + hi * 0.22})`;
      ctx.lineWidth = 1;
      ctx.shadowColor = `rgba(${r},${gg},${bb},${0.35})`;
      ctx.shadowBlur = hi ? g * 1.3 : g;

      roundRect(ctx, b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      const label = `${b.node.tag}${b.node.id ? `#${b.node.id}` : ""}`;
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = `rgba(${r},${gg},${bb},${0.92})`;
      ctx.font = `600 11px ${getComputedStyle(document.documentElement).getPropertyValue("--mono") || "monospace"}`;
      ctx.fillText(label, b.x + 10, b.y + 16);

      if (b.lines && b.lines.length) {
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = "rgba(245,247,255,.88)";
        ctx.font = b.font;
        const startY = b.y + 16 + 14;
        const maxLines = Math.max(1, Math.floor((b.h - 26) / b.lineH));
        for (let i = 0; i < Math.min(b.lines.length, maxLines); i++) {
          ctx.fillText(b.lines[i], b.x + 10, startY + i * b.lineH);
        }
      }

      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "rgba(245,247,255,.75)";
    ctx.font = `500 12px ${getComputedStyle(document.documentElement).getPropertyValue("--mono") || "monospace"}`;
    const msg =
      state.status === "streaming"
        ? "Streaming…"
        : state.status === "hydrating"
          ? "Hydrating…"
          : state.status === "ready"
            ? "Ready"
            : "Idle";
    ctx.fillText(msg, 16, h - 16);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function hitTestCanvas(px, py) {
    for (let i = state.boxes.length - 1; i >= 0; i--) {
      const b = state.boxes[i];
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b;
    }
    return null;
  }

  function updateHint() {
    if (state.status !== "ready") {
      if (state.status === "hydrating") els.hint.textContent = "Hydration in progress. Almost interactive.";
      else if (state.status === "streaming") els.hint.textContent = "The stream is coming in. The tree is incomplete.";
      else els.hint.textContent = "Press Start stream.";
      return;
    }
    if (state.hydration < 0.98) {
      els.hint.textContent = "The page is awake, but still sluggish.";
      return;
    }
    if (!state.hover) {
      els.hint.textContent = "Move your mouse over the boxes.";
      return;
    }
    const n = state.hover.node;
    const t = n.text ? n.text.replace(/\s+/g, " ").slice(0, 90) : "(no text)";
    els.hint.textContent = `${n.tag}${n.id ? `#${n.id}` : ""}  ${t}${t.length >= 90 ? "…" : ""}`;
  }

  function beginStream() {
    resetModel();
    state.streamTarget = makeScript(state.seed);
    state.streamCursor = 0;
    state.parseBuf = "";
    state.stack = [state.modelRoot];
    state.status = "streaming";
    state.paused = false;
    state.startedAt = performance.now();
    state.jitterRng = mulberry32(seedFromString(state.seed) ^ 0xa53c9e21);
    setStatus("streaming");
    updateHint();
    requestTick();
  }

  function pauseToggle() {
    if (state.status !== "streaming") return;
    state.paused = !state.paused;
    els.btnPause.textContent = state.paused ? "Resume" : "Pause";
    updateHint();
    requestTick();
  }

  function startHydration() {
    state.status = "hydrating";
    state.hydrateStartedAt = performance.now();
    setStatus("hydrating");
    updateHint();
    requestTick();
  }

  function finishHydration() {
    state.status = "ready";
    setStatus("ready");
    updateHint();
    state.needsDraw = true;
    requestTick();
  }

  function tick(now) {
    state.raf = null;
    const dt = state.lastNow ? Math.min(34, now - state.lastNow) : 16;
    state.lastNow = now;

    if (state.status === "streaming" && !state.paused) {
      const cpsBase = speedToCps(state.settings.speed);
      const jf = jitterFactor(state.settings.jitter, state.jitterRng);
      const cps = cpsBase * jf;
      state.charBudget += (dt / 1000) * cps;

      const burstMax = 180;
      let burst = 0;
      while (state.charBudget >= 1 && state.streamCursor < state.streamTarget.length && burst < burstMax) {
        const ch = state.streamTarget[state.streamCursor++];
        appendToStream(ch);
        state.parseBuf += ch;
        if (ch === "\n") consumeParsedLines();
        state.charBudget -= 1;
        burst++;
      }

      state.needsDraw = true;
      if (state.streamCursor >= state.streamTarget.length) {
        startHydration();
      }
    }

    if (state.status === "hydrating") {
      const t = (now - state.hydrateStartedAt) / state.hydrationDuration;
      setHydration(t);
      state.needsDraw = true;
      if (t >= 1) {
        setHydration(1);
        finishHydration();
      }
    }

    renderTree();
    draw(state.ctx);

    const keepRunning = state.status === "streaming" || state.status === "hydrating";
    if (keepRunning) requestTick();
  }

  function requestTick() {
    if (!state.ctx) return;
    if (state.raf) return;
    state.raf = requestAnimationFrame(tick);
  }

  const defaults = {
    seed: "p7d",
    speed: 55,
    jitter: 35,
    glow: 60,
  };

  const loaded = loadSettings() || {};

  const state = {
    ctx: null,
    raf: null,
    lastNow: null,
    charBudget: 0,
    hydrationDuration: 5200,
    settings: {
      seed: typeof loaded.seed === "string" ? loaded.seed : defaults.seed,
      speed: typeof loaded.speed === "number" ? loaded.speed : defaults.speed,
      jitter: typeof loaded.jitter === "number" ? loaded.jitter : defaults.jitter,
      glow: typeof loaded.glow === "number" ? loaded.glow : defaults.glow,
    },
    seed: typeof loaded.seed === "string" ? loaded.seed : defaults.seed,
    status: "idle",
    paused: false,
    hydration: 0,
    startedAt: null,
    hydrateStartedAt: null,
    streamTarget: "",
    streamShown: "",
    streamCursor: 0,
    parseBuf: "",
    modelRoot: makeNode("page", "empty"),
    stack: [],
    boxes: [],
    hover: null,
    canvasSize: null,
    needsTree: true,
    needsDraw: true,
    jitterRng: mulberry32(1),
  };

  function syncControlsToState() {
    els.speed.value = String(state.settings.speed);
    els.jitter.value = String(state.settings.jitter);
    els.glow.value = String(state.settings.glow);
    setSeed(state.seed);
    document.documentElement.style.setProperty("--glow", String(clamp01(state.settings.glow / 100)));
  }

  function bindEvents() {
    els.btnStart.addEventListener("click", () => {
      els.btnPause.textContent = "Pause";
      beginStream();
    });

    els.btnPause.addEventListener("click", () => pauseToggle());

    els.btnReset.addEventListener("click", () => {
      els.btnPause.textContent = "Pause";
      resetModel();
      requestTick();
    });

    els.btnReseed.addEventListener("click", () => {
      const s = newSeedString();
      setSeed(s);
      els.btnPause.textContent = "Pause";
      resetModel();
      requestTick();
    });

    els.speed.addEventListener("input", () => {
      const v = Number(els.speed.value);
      saveSettings({ speed: v });
      requestTick();
    });

    els.jitter.addEventListener("input", () => {
      const v = Number(els.jitter.value);
      saveSettings({ jitter: v });
      requestTick();
    });

    els.glow.addEventListener("input", () => {
      const v = Number(els.glow.value);
      saveSettings({ glow: v });
      document.documentElement.style.setProperty("--glow", String(clamp01(v / 100)));
      state.needsDraw = true;
      requestTick();
    });

    els.canvas.addEventListener("mousemove", (e) => {
      if (state.status !== "ready" || state.hydration < 0.98) return;
      const rect = els.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const hit = hitTestCanvas(x, y);
      if ((hit && state.hover && hit.node === state.hover.node) || (!hit && !state.hover)) return;
      state.hover = hit;
      updateHint();
      state.needsDraw = true;
      requestTick();
    });

    els.canvas.addEventListener("mouseleave", () => {
      if (!state.hover) return;
      state.hover = null;
      updateHint();
      state.needsDraw = true;
      requestTick();
    });
  }

  function init() {
    state.ctx = setupCanvas();
    if (!state.ctx) {
      els.hint.textContent = "Canvas is unavailable in this browser.";
      return;
    }
    syncControlsToState();
    bindEvents();
    resetModel();
    requestTick();
  }

  // Ensure elements exist before init.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
