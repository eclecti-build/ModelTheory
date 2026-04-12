const STORAGE_KEY = "cv8-0eh:weather-word:v2";

const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d", { alpha: false });

const input = document.getElementById("word");
const outRain = document.getElementById("rain");
const outCloud = document.getElementById("cloud");
const outWind = document.getElementById("wind");
const outTemp = document.getElementById("temp");
const outSound = document.getElementById("sound");
const toastEl = document.getElementById("toast");

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  window.clearTimeout(toast._t);
  toast._t = window.setTimeout(() => toastEl.classList.remove("show"), 1100);
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function hash32(str) {
  // FNV-1a
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    // xorshift32
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function valueNoise2D(seed, x, y) {
  // Deterministic grid hash based on integer coords.
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = smoothstep(clamp01(xf));
  const v = smoothstep(clamp01(yf));

  function h(ix, iy) {
    let n = seed ^ (ix * 374761393) ^ (iy * 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

function fbm(seed, x, y) {
  let sum = 0;
  let amp = 0.58;
  let freq = 1;
  for (let i = 0; i < 5; i++) {
    sum += amp * valueNoise2D(seed + i * 1013, x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.52;
  }
  return sum;
}

let W = 1;
let H = 1;
let DPR = 1;

function resize() {
  DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  W = Math.max(1, Math.floor(window.innerWidth));
  H = Math.max(1, Math.floor(window.innerHeight));
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

window.addEventListener("resize", resize);
resize();

let pointer = {
  down: false,
  x: W / 2,
  y: H / 2,
  vx: 0,
  vy: 0,
};

function onPointerMove(e) {
  const x = e.clientX;
  const y = e.clientY;
  pointer.vx = x - pointer.x;
  pointer.vy = y - pointer.y;
  pointer.x = x;
  pointer.y = y;
}

window.addEventListener("pointerdown", (e) => {
  pointer.down = true;
  onPointerMove(e);
});
window.addEventListener("pointerup", () => (pointer.down = false));
window.addEventListener("pointermove", onPointerMove);

let audio = {
  enabled: false,
  ctx: null,
  gain: null,
  wind: null,
  rain: null,
  filter: null,
};

function pinkNoiseNode(aCtx, seed) {
  const rng = makeRng(seed);
  const node = aCtx.createScriptProcessor(1024, 1, 1);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  node.onaudioprocess = (e) => {
    const out = e.outputBuffer.getChannelData(0);
    for (let i = 0; i < out.length; i++) {
      const white = rng() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      out[i] = pink * 0.16;
    }
  };
  return node;
}

function ensureAudio(seed) {
  if (audio.ctx) return;
  const aCtx = new (window.AudioContext || window.webkitAudioContext)();
  const gain = aCtx.createGain();
  gain.gain.value = 0;

  const filter = aCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 650;
  filter.Q.value = 0.6;

  const wind = pinkNoiseNode(aCtx, seed ^ 0xa3c59ac3);
  const rain = pinkNoiseNode(aCtx, seed ^ 0x7f4a7c15);

  wind.connect(filter);
  rain.connect(filter);
  filter.connect(gain);
  gain.connect(aCtx.destination);

  audio.ctx = aCtx;
  audio.gain = gain;
  audio.filter = filter;
  audio.wind = wind;
  audio.rain = rain;
}

async function toggleAudio(seed) {
  try {
    ensureAudio(seed);
    if (audio.ctx.state !== "running") await audio.ctx.resume();
    audio.enabled = !audio.enabled;
    outSound.textContent = audio.enabled ? "on" : "off";
    toast(audio.enabled ? "Sound on" : "Sound off");
  } catch {
    audio.enabled = false;
    outSound.textContent = "off";
    toast("Sound blocked");
  }
}

window.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  e.preventDefault();
  toggleAudio(state.seed);
});

let state = {
  word: "",
  seed: 1,
  vibe: {
    rain: 0.4,
    cloud: 0.5,
    wind: 0.35,
    temp: 0.55,
  },
};

function vibeFromWord(word) {
  const clean = (word || "").trim().toLowerCase();
  const seed = hash32(clean || "silence");
  const rng = makeRng(seed);

  // Map a few simple features.
  const letters = clean.replace(/[^a-z]/g, "");
  const len = Math.max(1, letters.length);
  let vowels = 0;
  let hard = 0;
  for (const ch of letters) {
    if ("aeiouy".includes(ch)) vowels++;
    if ("kptxq".includes(ch)) hard++;
  }

  const vowelRatio = vowels / len;
  const hardRatio = hard / len;
  const chaos = rng();

  const rain = clamp01(0.15 + 0.65 * (1 - vowelRatio) + 0.2 * chaos);
  const cloud = clamp01(0.2 + 0.7 * vowelRatio + 0.15 * rng());
  const wind = clamp01(0.1 + 0.75 * hardRatio + 0.25 * rng());
  const temp = clamp01(0.2 + 0.55 * vowelRatio + 0.25 * rng());

  return { seed, vibe: { rain, cloud, wind, temp } };
}

function setWord(word) {
  const { seed, vibe } = vibeFromWord(word);
  state.word = (word || "").trim();
  state.seed = seed;
  state.vibe = vibe;
  localStorage.setItem(STORAGE_KEY, state.word);
  renderReadout();
  if (audio.ctx) {
    // Re-seed by rebuilding nodes on next toggle.
    audio.enabled = false;
    outSound.textContent = "off";
    try {
      audio.ctx.close();
    } catch {}
    audio.ctx = null;
  }
}

function renderReadout() {
  const v = state.vibe;
  outRain.textContent = `${Math.round(v.rain * 100)}%`;
  outCloud.textContent = `${Math.round(v.cloud * 100)}%`;
  outWind.textContent = `${Math.round(v.wind * 100)}%`;
  outTemp.textContent = `${Math.round(lerp(-5, 32, v.temp))}°C`;
}

const saved = localStorage.getItem(STORAGE_KEY) || "latch";
input.value = saved;
setWord(saved);

input.addEventListener("input", () => setWord(input.value));

const drops = [];
const maxDrops = 1200;

function resetDrops() {
  drops.length = 0;
  const rng = makeRng(state.seed ^ 0x9e3779b9);
  const n = Math.floor(lerp(150, maxDrops, state.vibe.rain));
  for (let i = 0; i < n; i++) {
    drops.push({
      x: rng() * W,
      y: rng() * H,
      z: rng(),
      vx: 0,
      vy: 0,
    });
  }
}

resetDrops();

let lastSeed = state.seed;
let t0 = performance.now();

function skyColor() {
  const { temp, cloud } = state.vibe;
  const cold = [18, 38, 80];
  const warm = [64, 38, 22];
  const base = [
    Math.round(lerp(cold[0], warm[0], temp)),
    Math.round(lerp(cold[1], warm[1], temp)),
    Math.round(lerp(cold[2], warm[2], temp)),
  ];

  const dim = lerp(1.05, 0.62, cloud);
  return `rgb(${Math.round(base[0] * dim)}, ${Math.round(
    base[1] * dim
  )}, ${Math.round(base[2] * dim)})`;
}

function windAt(x, y, time) {
  const s = state.seed;
  const scale = lerp(0.0022, 0.0038, state.vibe.wind);
  const n1 = fbm(s, x * scale + time * 0.05, y * scale - time * 0.03);
  const n2 = fbm(s ^ 0x51ed270b, x * scale - time * 0.04, y * scale + time * 0.06);
  const a = (n1 * 2 - 1) * Math.PI * 2;
  const m = lerp(0.12, 1.65, state.vibe.wind) * (0.55 + 0.65 * n2);
  let wx = Math.cos(a) * m;
  let wy = Math.sin(a) * m * 0.55;

  if (pointer.down) {
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    const r2 = dx * dx + dy * dy;
    const influence = Math.exp(-r2 / (Math.max(80, Math.min(W, H) * 0.18) ** 2));
    wx += (pointer.vx * 0.04) * influence;
    wy += (pointer.vy * 0.04) * influence;
  }

  return { wx, wy };
}

function drawClouds(time) {
  const v = state.vibe;
  const s = state.seed;
  const layerCount = 2 + Math.floor(v.cloud * 3);
  const cell = lerp(180, 120, v.cloud);

  ctx.globalCompositeOperation = "source-over";
  for (let layer = 0; layer < layerCount; layer++) {
    const speed = lerp(4, 24, v.wind) * (layer + 1) * 0.08;
    const alpha = lerp(0.04, 0.14, v.cloud) * (1 - layer * 0.15);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;

    const yBias = lerp(0.12, 0.42, v.cloud) * H;
    const ySpan = lerp(0.38, 0.58, v.cloud) * H;

    for (let gy = -1; gy <= Math.ceil(H / cell) + 1; gy++) {
      for (let gx = -1; gx <= Math.ceil(W / cell) + 1; gx++) {
        const x0 = gx * cell + (time * speed) % cell;
        const y0 = gy * cell;

        const n = fbm(s + layer * 777, gx * 0.9, gy * 0.9);
        if (n < lerp(0.44, 0.28, v.cloud)) continue;

        const cx = x0 + cell * (0.25 + 0.5 * valueNoise2D(s, gx + 10.1, gy + 3.2));
        const cy =
          yBias +
          (y0 / (Math.ceil(H / cell) + 1)) * ySpan +
          cell * (valueNoise2D(s ^ 0xdeadbeef, gx + 1.7, gy + 9.1) - 0.5) * 0.65;
        const r = cell * lerp(0.32, 0.62, n) * (0.8 + 0.45 * layer);

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + r * 0.7, cy + r * 0.05, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx - r * 0.62, cy + r * 0.1, r * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawRain(time, dt) {
  const v = state.vibe;
  const intensity = v.rain;

  const targetN = Math.floor(lerp(150, maxDrops, intensity));
  if (drops.length !== targetN || state.seed !== lastSeed) {
    resetDrops();
    lastSeed = state.seed;
  }

  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";

  const baseAlpha = lerp(0.06, 0.18, intensity);
  const baseLen = lerp(10, 26, intensity);

  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    const { wx, wy } = windAt(d.x, d.y, time);
    const fall = lerp(380, 980, intensity) * (0.3 + d.z);

    d.vx = lerp(d.vx, wx * 120, 0.08);
    d.vy = lerp(d.vy, wy * 90 + fall, 0.08);

    d.x += d.vx * dt;
    d.y += d.vy * dt;

    if (d.x < -40) d.x = W + 40;
    if (d.x > W + 40) d.x = -40;
    if (d.y > H + 60) {
      d.y = -60;
      d.x = (d.x + (state.seed % 97)) % W;
      d.z = (d.z * 997.3) % 1;
    }

    const len = baseLen * (0.55 + 1.15 * d.z);
    const a = Math.atan2(d.vy, d.vx);
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;

    const alpha = baseAlpha * (0.3 + 0.9 * d.z);
    ctx.strokeStyle = `rgba(170, 205, 255, ${alpha})`;
    ctx.lineWidth = lerp(1.1, 1.9, d.z);
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - dx, d.y - dy);
    ctx.stroke();
  }
}

function drawVignette() {
  ctx.globalCompositeOperation = "source-over";
  const g = ctx.createRadialGradient(W * 0.5, H * 0.4, 60, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function updateAudio(time) {
  if (!audio.ctx || !audio.gain) return;

  const v = state.vibe;
  const target = audio.enabled ? lerp(0.0, 0.28, v.rain * 0.7 + v.wind * 0.5) : 0;
  audio.gain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.04);

  const lp = lerp(420, 1100, v.temp);
  audio.filter.frequency.setTargetAtTime(lp, audio.ctx.currentTime, 0.05);

  // Tiny flutter so it feels alive.
  const flutter = 1 + 0.06 * Math.sin(time * 0.7) + 0.03 * Math.sin(time * 1.9);
  audio.gain.gain.setTargetAtTime(target * flutter, audio.ctx.currentTime, 0.06);
}

function tick(now) {
  const dt = Math.min(0.033, (now - t0) / 1000);
  t0 = now;

  const time = now / 1000;

  // Sky.
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = skyColor();
  ctx.fillRect(0, 0, W, H);

  // Subtle grain.
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  for (let i = 0; i < 140; i++) {
    const x = (valueNoise2D(state.seed, i * 1.33, time * 0.6) * 1.4 - 0.2) * W;
    const y = (valueNoise2D(state.seed ^ 0x1234, i * 1.17, time * 0.7) * 1.4 - 0.2) * H;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.globalAlpha = 1;

  drawClouds(time);
  drawRain(time, dt);
  drawVignette();
  updateAudio(time);

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);

// Keep readout stable on load.
renderReadout();

// One hint for first-time visitors.
if (!localStorage.getItem("cv8-0eh:seen:v2")) {
  localStorage.setItem("cv8-0eh:seen:v2", "1");
  window.setTimeout(() => toast("Drag to stir the wind"), 700);
}
