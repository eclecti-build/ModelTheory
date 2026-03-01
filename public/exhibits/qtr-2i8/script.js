(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const buf = /** @type {HTMLCanvasElement} */ (document.createElement("canvas"));
  const bctx = /** @type {CanvasRenderingContext2D} */ (buf.getContext("2d", { alpha: false }));

  const elSeed = /** @type {HTMLInputElement} */ ($("seed"));
  const elRule = /** @type {HTMLSelectElement} */ ($("rule"));
  const elSpeed = /** @type {HTMLInputElement} */ ($("speed"));
  const elRes = /** @type {HTMLInputElement} */ ($("res"));
  const elReset = /** @type {HTMLButtonElement} */ ($("reset"));
  const elSound = /** @type {HTMLButtonElement} */ ($("sound"));
  const elToast = $("toast");

  const LS_KEY = "qtr-2i8:axiom-loom:v1";

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function hashStringToU32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  }

  function makeRng(seedU32) {
    let s = seedU32 >>> 0;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp01(s);
    l = clamp01(l);

    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r1 = 0,
      g1 = 0,
      b1 = 0;
    if (hp >= 0 && hp < 1) [r1, g1, b1] = [c, x, 0];
    else if (hp >= 1 && hp < 2) [r1, g1, b1] = [x, c, 0];
    else if (hp >= 2 && hp < 3) [r1, g1, b1] = [0, c, x];
    else if (hp >= 3 && hp < 4) [r1, g1, b1] = [0, x, c];
    else if (hp >= 4 && hp < 5) [r1, g1, b1] = [x, 0, c];
    else [r1, g1, b1] = [c, 0, x];
    const m = l - c / 2;
    return [
      Math.round((r1 + m) * 255),
      Math.round((g1 + m) * 255),
      Math.round((b1 + m) * 255),
    ];
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function mix3(c0, c1, c2, t) {
    if (t < 0.5) {
      const u = t * 2;
      return [mix(c0[0], c1[0], u), mix(c0[1], c1[1], u), mix(c0[2], c1[2], u)];
    }
    const u = (t - 0.5) * 2;
    return [mix(c1[0], c2[0], u), mix(c1[1], c2[1], u), mix(c1[2], c2[2], u)];
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add("show");
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => elToast.classList.remove("show"), 900);
  }
  showToast._t = 0;

  let dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  let W = 0;
  let H = 0;
  let bW = 0;
  let bH = 0;

  /** @type {Uint8Array} */
  let a = new Uint8Array(1);
  /** @type {Uint8Array} */
  let b = new Uint8Array(1);
  /** @type {Uint8Array} */
  let ageA = new Uint8Array(1);
  /** @type {Uint8Array} */
  let ageB = new Uint8Array(1);

  /** @type {ImageData} */
  let img = bctx.createImageData(1, 1);

  let gridW = 160;
  let gridH = 90;
  let lastT = 0;
  let acc = 0;
  let paused = false;

  let seedText = "";
  let seedU32 = 1;
  let rng = makeRng(1);

  let palette = {
    bg: [11, 15, 20],
    low: [60, 130, 170],
    mid: [135, 210, 255],
    hi: [255, 230, 200],
  };

  function computePalette() {
    const h0 = (seedU32 % 360) >>> 0;
    const h1 = (h0 + 50 + ((seedU32 >>> 9) % 70)) % 360;
    const h2 = (h1 + 70 + ((seedU32 >>> 17) % 90)) % 360;

    const low = hslToRgb(h0, 0.55, 0.45);
    const mid = hslToRgb(h1, 0.62, 0.64);
    const hi = hslToRgb(h2, 0.55, 0.82);
    palette = { bg: [11, 15, 20], low, mid, hi };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.seed === "string") seedText = s.seed;
      if (typeof s.rule === "string") elRule.value = s.rule;
      if (typeof s.speed === "number") elSpeed.value = String(s.speed);
      if (typeof s.res === "number") elRes.value = String(s.res);
    } catch {
      // ignore
    }
  }

  function saveState() {
    try {
      localStorage.setItem(
        LS_KEY,
        JSON.stringify({
          seed: elSeed.value,
          rule: elRule.value,
          speed: Number(elSpeed.value),
          res: Number(elRes.value),
        })
      );
    } catch {
      // ignore
    }
  }

  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const cssW = Math.max(1, window.innerWidth);
    const cssH = Math.max(1, window.innerHeight);
    const newW = Math.max(1, Math.floor(cssW * dpr));
    const newH = Math.max(1, Math.floor(cssH * dpr));

    if (newW === W && newH === H) return;

    W = newW;
    H = newH;
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = true;

    const maxPix = 900_000;
    const pix = W * H;
    const s = pix <= maxPix ? 1 : Math.sqrt(maxPix / pix);
    bW = Math.max(1, Math.floor(W * s));
    bH = Math.max(1, Math.floor(H * s));
    buf.width = bW;
    buf.height = bH;
    bctx.imageSmoothingEnabled = true;
    img = bctx.createImageData(bW, bH);
  }

  function setSeed(text) {
    seedText = text.trim();
    if (!seedText) {
      seedText = "qtr";
    }
    seedU32 = hashStringToU32(seedText);
    rng = makeRng(seedU32 || 1);
    computePalette();
  }

  function allocGrid() {
    const target = Number(elRes.value);
    const aspect = W > 0 && H > 0 ? W / H : 16 / 9;
    gridW = Math.max(60, Math.min(360, Math.floor(target)));
    gridH = Math.max(40, Math.min(300, Math.floor(gridW / aspect)));

    const n = gridW * gridH;
    a = new Uint8Array(n);
    b = new Uint8Array(n);
    ageA = new Uint8Array(n);
    ageB = new Uint8Array(n);
  }

  function scatter(amount = 1.0, cx = 0.5, cy = 0.5) {
    const r = Math.max(8, Math.floor(Math.min(gridW, gridH) * 0.08));
    const x0 = Math.floor(cx * gridW);
    const y0 = Math.floor(cy * gridH);
    const k = Math.floor(1200 * amount);
    for (let i = 0; i < k; i++) {
      const ang = rng() * Math.PI * 2;
      const rr = r * Math.sqrt(rng());
      const x = (x0 + Math.floor(Math.cos(ang) * rr) + gridW) % gridW;
      const y = (y0 + Math.floor(Math.sin(ang) * rr) + gridH) % gridH;
      const idx = y * gridW + x;
      a[idx] = rng() < 0.5 ? 0 : 255;
      ageA[idx] = rng() < 0.5 ? 0 : 255;
    }
  }

  function resetSim() {
    setSeed(elSeed.value || seedText);
    allocGrid();
    a.fill(0);
    b.fill(0);
    ageA.fill(0);
    ageB.fill(0);

    const bursts = 7 + Math.floor(rng() * 8);
    for (let i = 0; i < bursts; i++) {
      scatter(0.9, rng(), rng());
    }
    showToast("Reset");
  }

  function idx(x, y) {
    x = (x + gridW) % gridW;
    y = (y + gridH) % gridH;
    return y * gridW + x;
  }

  function stepMajority() {
    const drift = ((seedU32 >>> 3) % 3) - 1;
    const driftY = ((seedU32 >>> 7) % 3) - 1;
    const n = gridW * gridH;
    for (let i = 0; i < n; i++) {
      const x = i % gridW;
      const y = (i / gridW) | 0;

      const s = a[i];
      const l = a[idx(x - 1, y)];
      const r = a[idx(x + 1, y)];
      const u = a[idx(x, y - 1)];
      const d = a[idx(x, y + 1)];
      const ul = a[idx(x - 1, y - 1)];
      const dr = a[idx(x + 1, y + 1)];

      const avg = (s * 2 + l + r + u + d + ul + dr) / 8;
      let v = avg;

      const adv = a[idx(x - drift, y - driftY)];
      v = mix(v, adv, 0.22);

      const q = v > 128 ? 255 : 0;
      const soften = 0.72;
      const out = (q * soften + v * (1 - soften)) | 0;
      b[i] = out;

      const alive = out > 140 ? 1 : 0;
      const prevAlive = s > 140 ? 1 : 0;
      ageB[i] = alive ? (prevAlive ? Math.min(255, ageA[i] + 6) : 6) : Math.max(0, ageA[i] - 10);
    }
  }

  function stepParity() {
    const n = gridW * gridH;
    const bias = ((seedU32 >>> 11) % 9) / 10;
    for (let i = 0; i < n; i++) {
      const x = i % gridW;
      const y = (i / gridW) | 0;
      const s = a[i] > 127 ? 1 : 0;
      const l = a[idx(x - 1, y)] > 127 ? 1 : 0;
      const r = a[idx(x + 1, y)] > 127 ? 1 : 0;
      const u = a[idx(x, y - 1)] > 127 ? 1 : 0;
      const d = a[idx(x, y + 1)] > 127 ? 1 : 0;
      const p = (l ^ r ^ u ^ d ^ s) & 1;

      const near = l + r + u + d;
      const nudge = near >= 3 ? 0.18 : near <= 1 ? -0.18 : 0;
      const t = clamp01(bias + nudge + (ageA[i] / 255) * 0.08);
      const out = p ? (rng() < t ? 255 : 0) : rng() < 0.08 ? 255 : 0;
      b[i] = out;

      ageB[i] = out > 127 ? Math.min(255, ageA[i] + 10) : Math.max(0, ageA[i] - 18);
    }
  }

  function stepWeave() {
    const n = gridW * gridH;
    const pull = 0.18 + (((seedU32 >>> 19) % 7) / 100);
    for (let i = 0; i < n; i++) {
      const x = i % gridW;
      const y = (i / gridW) | 0;
      const s = a[i];
      const l = a[idx(x - 1, y)];
      const r = a[idx(x + 1, y)];
      const u = a[idx(x, y - 1)];
      const d = a[idx(x, y + 1)];

      const ring = (l + r + u + d) / 4;
      const curl = a[idx(x + 1, y - 1)] - a[idx(x - 1, y + 1)];
      const w = clamp01((curl / 255) * 0.5 + 0.5);

      let v = mix(s, ring, pull);
      v = mix(v, 255 - v, (w - 0.5) * 0.14);

      const kick = ageA[i] > 180 ? 0.12 : ageA[i] < 40 ? -0.09 : 0;
      v = clamp01(v / 255 + kick) * 255;

      const out = v | 0;
      b[i] = out;

      const grow = out > 160 ? 1 : 0;
      ageB[i] = grow ? Math.min(255, ageA[i] + 7) : Math.max(0, ageA[i] - 5);
    }
  }

  function step() {
    const rule = elRule.value;
    if (rule === "majority") stepMajority();
    else if (rule === "parity") stepParity();
    else stepWeave();

    // swap
    let t = a;
    a = b;
    b = t;
    t = ageA;
    ageA = ageB;
    ageB = t;
  }

  function render() {
    const data = img.data;
    const bg = palette.bg;
    const low = palette.low;
    const mid = palette.mid;
    const hi = palette.hi;

    const rw = bW || W;
    const rh = bH || H;
    const scaleX = gridW / rw;
    const scaleY = gridH / rh;
    const warp = 0.06;

    let p = 0;
    for (let y = 0; y < rh; y++) {
      const gy0 = y * scaleY;
      const gy = gy0 | 0;
      const fy = gy0 - gy;
      for (let x = 0; x < rw; x++) {
        const gx0 = x * scaleX;
        const gx = gx0 | 0;
        const fx = gx0 - gx;

        const i00 = idx(gx, gy);
        const i10 = idx(gx + 1, gy);
        const i01 = idx(gx, gy + 1);
        const i11 = idx(gx + 1, gy + 1);

        const v00 = a[i00] / 255;
        const v10 = a[i10] / 255;
        const v01 = a[i01] / 255;
        const v11 = a[i11] / 255;

        const v0 = mix(v00, v10, fx);
        const v1 = mix(v01, v11, fx);
        let v = mix(v0, v1, fy);

        const ag = ageA[i00] / 255;
        v = clamp01(v + (ag - 0.4) * 0.14);

        const nx = (x / rw - 0.5) * 2;
        const ny = (y / rh - 0.5) * 2;
        const vign = 1 - (nx * nx + ny * ny) * 0.25;
        v = clamp01(v * (0.74 + 0.35 * vign));

        const grain = (Math.sin((x + 0.17) * 12.9898 + (y + 0.31) * 78.233 + (seedU32 % 997)) *
          43758.5453) %
          1;
        const g = (grain - 0.5) * 0.04;
        v = clamp01(v + g * warp);

        const c = mix3(low, mid, hi, v);
        const lift = 0.06;
        const r = mix(bg[0], c[0], lift + v);
        const g2 = mix(bg[1], c[1], lift + v);
        const b2 = mix(bg[2], c[2], lift + v);

        data[p++] = r | 0;
        data[p++] = g2 | 0;
        data[p++] = b2 | 0;
        data[p++] = 255;
      }
    }
    bctx.putImageData(img, 0, 0);
    ctx.drawImage(buf, 0, 0, W, H);
  }

  // audio
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {{ gain: GainNode, osc: OscillatorNode, filt: BiquadFilterNode }[]} */
  let voices = [];
  let soundOn = false;

  function ensureAudio() {
    if (ac) return;
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) return;
    ac = new AudioContextCtor();

    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    const makeVoice = (type, base, detune) => {
      const osc = ac.createOscillator();
      const filt = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.value = base;
      osc.detune.value = detune;
      filt.type = "lowpass";
      filt.frequency.value = 1400;
      filt.Q.value = 0.8;
      gain.gain.value = 0.0;
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(master);
      osc.start();
      return { gain, osc, filt };
    };

    voices = [
      makeVoice("sine", 110, -6),
      makeVoice("triangle", 220, 4),
      makeVoice("sine", 330, 2),
    ];

    ensureAudio._master = master;
  }
  ensureAudio._master = /** @type {GainNode | null} */ (null);

  function setSound(on) {
    soundOn = on;
    elSound.setAttribute("aria-pressed", on ? "true" : "false");
    elSound.textContent = on ? "Sound: on" : "Sound: off";
    if (!on) showToast("Sound off");
    if (on) showToast("Sound on");
  }

  function updateAudio(dt) {
    if (!soundOn || !ac || voices.length === 0) return;
    const master = ensureAudio._master;
    if (!master) return;

    if (ac.state === "suspended") {
      ac.resume().catch(() => {});
    }

    const n = gridW * gridH;
    let sum = 0;
    let sum2 = 0;
    for (let i = 0; i < n; i += 7) {
      const v = a[i] / 255;
      sum += v;
      sum2 += v * v;
    }
    const m = sum / (n / 7);
    const v = clamp01(sum2 / (n / 7) - m * m);

    const targetMaster = 0.06 + m * 0.09;
    const fade = 1 - Math.exp(-dt * 2.8);
    master.gain.value = mix(master.gain.value, targetMaster, fade);

    const base = 90 + m * 260;
    const spread = 0.6 + v * 1.3;
    const ratios = [1, 1.25, 1.5];
    for (let i = 0; i < voices.length; i++) {
      const vv = voices[i];
      const f = base * ratios[i] * spread;
      vv.osc.frequency.value = mix(vv.osc.frequency.value, f, fade);
      vv.filt.frequency.value = 700 + 2000 * m;
      const g = (0.015 + 0.025 * (1 - i / voices.length)) * (0.4 + m);
      vv.gain.gain.value = mix(vv.gain.gain.value, g, fade);
    }
  }

  function tick(t) {
    if (!W || !H) resize();
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0);
    lastT = t;

    const stepsPerSec = Number(elSpeed.value);
    const stepDt = 1 / Math.max(1, stepsPerSec);
    if (!paused) {
      acc += dt;
      const maxSteps = 6;
      let s = 0;
      while (acc >= stepDt && s < maxSteps) {
        step();
        acc -= stepDt;
        s++;
      }
    }

    render();
    updateAudio(dt);
    requestAnimationFrame(tick);
  }

  function screenToGrid(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp01((clientX - rect.left) / Math.max(1, rect.width));
    const y = clamp01((clientY - rect.top) / Math.max(1, rect.height));
    return [x, y];
  }

  function stirAt(clientX, clientY, power = 1.0) {
    const [x, y] = screenToGrid(clientX, clientY);
    scatter(power, x, y);
  }

  function bind() {
    window.addEventListener("resize", () => {
      resize();
      allocGrid();
      showToast("Resize");
    });

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      stirAt(e.clientX, e.clientY, 1.25);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (e.buttons !== 1) return;
      stirAt(e.clientX, e.clientY, 0.35);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === " ") {
        e.preventDefault();
        paused = !paused;
        showToast(paused ? "Paused" : "Run");
      } else if (e.key.toLowerCase() === "r") {
        resetSim();
      }
    });

    elReset.addEventListener("click", () => resetSim());

    elSeed.addEventListener("change", () => {
      setSeed(elSeed.value);
      resetSim();
      saveState();
    });
    elRule.addEventListener("change", () => {
      saveState();
      showToast("Rule set");
    });
    elSpeed.addEventListener("input", () => saveState());
    elRes.addEventListener("change", () => {
      allocGrid();
      resetSim();
      saveState();
    });

    elSound.addEventListener("click", async () => {
      ensureAudio();
      if (!ac) {
        showToast("Audio not supported");
        return;
      }
      try {
        if (ac.state === "suspended") await ac.resume();
      } catch {
        // ignore
      }
      setSound(!soundOn);
      saveState();
      if (!soundOn && ensureAudio._master) {
        ensureAudio._master.gain.value = 0.0;
      }
    });

    window.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        paused = true;
      }
    });
  }

  function initSeedDefault() {
    const parts = [];
    parts.push(String(new Date().getFullYear()));
    parts.push(String((seedU32 % 997) + 1));
    parts.push("loom");
    return parts.join("-");
  }

  function boot() {
    loadState();

    resize();

    if (!seedText) seedText = initSeedDefault();
    elSeed.value = seedText;
    setSeed(seedText);

    allocGrid();
    resetSim();

    bind();
    requestAnimationFrame(tick);
  }

  boot();
})();
