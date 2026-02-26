const canvas = document.getElementById('c');
const ctx = canvas?.getContext('2d', { alpha: false });

if (!canvas || !ctx) {
  throw new Error('Canvas not available.');
}

const ui = document.getElementById('ui');
const btnNew = document.getElementById('new');
const btnSound = document.getElementById('sound');
const btnExport = document.getElementById('export');
const rngThreads = document.getElementById('threads');
const rngInk = document.getElementById('ink');
const rngDrift = document.getElementById('drift');

const TAU = Math.PI * 2;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

const SETTINGS_KEY = 'k1n-z0a:settings:v1';

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return null;
    return s;
  } catch {
    return null;
  }
}

function saveSettings(next) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

const defaults = {
  threads: 3600,
  ink: 72,
  drift: 56,
  sound: false,
  uiHidden: false,
};

const settings = { ...defaults, ...(loadSettings() || {}) };

function setControlValues() {
  rngThreads.value = String(clamp(Number(settings.threads) || defaults.threads, 600, 9000));
  rngInk.value = String(clamp(Number(settings.ink) || defaults.ink, 0, 100));
  rngDrift.value = String(clamp(Number(settings.drift) || defaults.drift, 0, 100));

  if (settings.uiHidden) ui.classList.add('hidden');
  else ui.classList.remove('hidden');
}

setControlValues();

let W = 0;
let H = 0;
let dpr = 1;

function resize() {
  dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  const rect = canvas.getBoundingClientRect();
  W = Math.max(1, Math.floor(rect.width));
  H = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.max(1, Math.floor(W * dpr));
  canvas.height = Math.max(1, Math.floor(H * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resize();
window.addEventListener('resize', resize, { passive: true });

let paused = false;

const pointer = {
  down: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  lastX: 0,
  lastY: 0,
  lastT: 0,
};

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: clamp(e.clientX - r.left, 0, r.width),
    y: clamp(e.clientY - r.top, 0, r.height),
  };
}

canvas.addEventListener(
  'pointerdown',
  (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = pointerPos(e);
    pointer.down = true;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.lastX = p.x;
    pointer.lastY = p.y;
    pointer.vx = 0;
    pointer.vy = 0;
    pointer.lastT = performance.now();
    maybeEnableAudioFromGesture();
    if (audio.enabled) pluckFromPointer();
  },
  { passive: true }
);

canvas.addEventListener(
  'pointermove',
  (e) => {
    if (!pointer.down) return;
    const p = pointerPos(e);
    const now = performance.now();
    const dt = Math.max(1, now - pointer.lastT);
    pointer.vx = (p.x - pointer.lastX) / dt;
    pointer.vy = (p.y - pointer.lastY) / dt;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.lastX = p.x;
    pointer.lastY = p.y;
    pointer.lastT = now;
    if (audio.enabled) pluckFromPointer();
  },
  { passive: true }
);

canvas.addEventListener(
  'pointerup',
  () => {
    pointer.down = false;
    pointer.vx = 0;
    pointer.vy = 0;
  },
  { passive: true }
);

canvas.addEventListener(
  'pointercancel',
  () => {
    pointer.down = false;
    pointer.vx = 0;
    pointer.vy = 0;
  },
  { passive: true }
);

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

let seedInt = (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0;
let rand = mulberry32(seedInt);

function newSeed() {
  seedInt = (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0;
  rand = mulberry32(seedInt);
}

function hash2(ix, iy) {
  let h =
    (Math.imul(ix | 0, 374761393) +
      Math.imul(iy | 0, 668265263) +
      Math.imul(seedInt | 0, 1442695041)) >>>
    0;
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177) >>> 0;
  h ^= h >>> 16;
  return h / 4294967296;
}

function noise2(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  const ux = smooth(fx);
  const uy = smooth(fy);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbm(x, y) {
  let v = 0;
  let amp = 0.55;
  let f = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * noise2(x * f, y * f);
    f *= 2;
    amp *= 0.5;
  }
  return v;
}

function fieldVec(x, y, t, drift01) {
  const s = 0.0012;
  const u = x * s + t * (0.00008 + 0.00032 * drift01);
  const v = y * s - t * (0.00007 + 0.00028 * drift01);
  const a = TAU * fbm(u, v);
  const b = TAU * fbm(u + 11.7, v + 3.2);

  let vx = Math.cos(a) * 0.9 + Math.cos(b) * 0.6;
  let vy = Math.sin(a) * 0.9 + Math.sin(b) * 0.6;

  const px = -vy;
  const py = vx;
  vx = lerp(vx, px, 0.55);
  vy = lerp(vy, py, 0.55);

  const m = Math.hypot(vx, vy) || 1;
  return { x: vx / m, y: vy / m };
}

function wrap(p) {
  if (p.x < 0) p.x += W;
  else if (p.x >= W) p.x -= W;
  if (p.y < 0) p.y += H;
  else if (p.y >= H) p.y -= H;
}

const particles = [];

function maxParticlesForViewport() {
  const area = W * H;
  const soft = clamp(area / 120, 1200, 9000);
  return Math.floor(soft);
}

function targetCount() {
  const want = clamp(Number(rngThreads.value) || defaults.threads, 600, 9000);
  return Math.min(want, maxParticlesForViewport());
}

function resetParticles(clear = true) {
  const n = targetCount();
  particles.length = 0;
  for (let i = 0; i < n; i++) {
    particles.push({
      x: rand() * W,
      y: rand() * H,
      px: 0,
      py: 0,
      life: Math.floor(220 + rand() * 1200),
      hue: rand() * 360,
    });
    particles[i].px = particles[i].x;
    particles[i].py = particles[i].y;
  }
  if (clear) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

resetParticles(true);

function onControlChange() {
  settings.threads = Number(rngThreads.value);
  settings.ink = Number(rngInk.value);
  settings.drift = Number(rngDrift.value);
  saveSettings(settings);
  resetParticles(false);
}

rngThreads.addEventListener('input', onControlChange, { passive: true });
rngInk.addEventListener('input', () => {
  settings.ink = Number(rngInk.value);
  saveSettings(settings);
});
rngDrift.addEventListener('input', () => {
  settings.drift = Number(rngDrift.value);
  saveSettings(settings);
});

btnNew.addEventListener('click', () => {
  newSeed();
  resetParticles(true);
});

btnExport.addEventListener('click', () => {
  try {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'signal-loom.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // ignore
  }
});

function setSoundUI(enabled) {
  btnSound.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  btnSound.textContent = enabled ? 'Sound on' : 'Sound off';
}

const audio = {
  wanted: Boolean(settings.sound),
  enabled: false,
  ctx: null,
  master: null,
  lastPluckAt: 0,
  drone: null,
};

async function enableAudio() {
  if (audio.enabled) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audio.ctx = audio.ctx || new AudioContext();
  if (audio.ctx.state === 'suspended') {
    try {
      await audio.ctx.resume();
    } catch {
      return;
    }
  }
  audio.master = audio.master || audio.ctx.createGain();
  audio.master.gain.value = 0.55;
  audio.master.connect(audio.ctx.destination);
  startDrone();
  audio.enabled = true;
}

function disableAudio() {
  audio.enabled = false;
  stopDrone();
  if (audio.ctx && audio.ctx.state === 'running') {
    try {
      audio.ctx.suspend();
    } catch {
      // ignore
    }
  }
}

function maybeEnableAudioFromGesture() {
  if (!audio.wanted) return;
  enableAudio();
}

btnSound.addEventListener('click', async () => {
  audio.wanted = !audio.wanted;
  settings.sound = audio.wanted;
  saveSettings(settings);
  setSoundUI(audio.wanted);
  if (audio.wanted) await enableAudio();
  else disableAudio();
});

setSoundUI(audio.wanted);

function startDrone() {
  if (!audio.ctx || !audio.master) return;
  if (audio.drone) return;
  const o1 = audio.ctx.createOscillator();
  const o2 = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  const f = audio.ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1200;
  f.Q.value = 0.7;

  o1.type = 'sine';
  o2.type = 'triangle';
  o1.frequency.value = 55;
  o2.frequency.value = 55 * 2.01;
  g.gain.value = 0.0;

  o1.connect(g);
  o2.connect(g);
  g.connect(f);
  f.connect(audio.master);

  const now = audio.ctx.currentTime;
  g.gain.cancelScheduledValues(now);
  g.gain.setValueAtTime(0.0, now);
  g.gain.linearRampToValueAtTime(0.12, now + 0.8);

  o1.start();
  o2.start();

  audio.drone = { o1, o2, g };
}

function stopDrone() {
  if (!audio.ctx || !audio.drone) return;
  const { o1, o2, g } = audio.drone;
  const now = audio.ctx.currentTime;
  try {
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0.0, now + 0.25);
    o1.stop(now + 0.26);
    o2.stop(now + 0.26);
  } catch {
    // ignore
  }
  audio.drone = null;
}

function playPluck(freq, amp, pan) {
  if (!audio.ctx || !audio.master) return;
  const o = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  const f = audio.ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = Math.max(90, freq * 1.9);
  f.Q.value = 6;

  o.type = 'sine';
  o.frequency.value = freq;

  const now = audio.ctx.currentTime;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(amp, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0007, now + 0.32);

  let out = g;
  if (audio.ctx.createStereoPanner) {
    const p = audio.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    out.connect(p);
    out = p;
  }

  o.connect(f);
  f.connect(g);
  out.connect(audio.master);

  o.start(now);
  o.stop(now + 0.36);
}

function quantizedFreq(x01, y01) {
  const degrees = [0, 3, 5, 7, 10];
  const span = 3 * degrees.length;
  const idx = Math.floor(clamp(x01, 0, 1) * (span - 1e-6));
  const oct = Math.floor(idx / degrees.length);
  const deg = degrees[idx % degrees.length];
  const base = 110;
  const fine = lerp(-0.018, 0.018, clamp(y01, 0, 1));
  return base * 2 ** ((oct * 12 + deg) / 12 + fine);
}

function pluckFromPointer() {
  if (!audio.enabled || !audio.ctx) return;
  const nowMs = performance.now();
  if (nowMs - audio.lastPluckAt < 70) return;
  audio.lastPluckAt = nowMs;

  const x01 = W ? pointer.x / W : 0.5;
  const y01 = H ? pointer.y / H : 0.5;
  const sp = Math.hypot(pointer.vx, pointer.vy);
  const amp = clamp(0.02 + sp * 0.12, 0.02, 0.12);
  const freq = quantizedFreq(x01, y01);
  const pan = x01 * 2 - 1;
  playPluck(freq, amp, pan);
}

function toggleUI() {
  settings.uiHidden = !settings.uiHidden;
  saveSettings(settings);
  setControlValues();
}

document.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    e.preventDefault();
    paused = !paused;
  } else if (e.key === 'r' || e.key === 'R') {
    newSeed();
    resetParticles(true);
  } else if (e.key === 'h' || e.key === 'H') {
    toggleUI();
  }
});

let lastFrameAt = performance.now();

function step(now) {
  const dt = clamp(now - lastFrameAt, 0, 34);
  lastFrameAt = now;

  if (!paused) {
    const drift01 = clamp(Number(rngDrift.value) / 100, 0, 1);
    const ink01 = clamp(Number(rngInk.value) / 100, 0, 1);

    const fade = lerp(0.22, 0.03, ink01);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(5, 5, 16, ${fade})`;
    ctx.fillRect(0, 0, W, H);

    const speed = lerp(0.55, 1.65, drift01);
    const pull = pointer.down ? lerp(0.0, 1.35, drift01) : 0.0;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';

    const subSteps = 2;
    const t = now;

    for (let s = 0; s < subSteps; s++) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const prevX = p.x;
        const prevY = p.y;

        const f = fieldVec(p.x, p.y, t + s * 7.3, drift01);
        let vx = f.x;
        let vy = f.y;

        if (pull > 0) {
          let dx = pointer.x - p.x;
          let dy = pointer.y - p.y;
          const d2 = dx * dx + dy * dy;
          const inv = 1 / Math.sqrt(d2 + 120);
          dx *= inv;
          dy *= inv;
          const g = pull / (1 + d2 * 0.0009);
          vx = lerp(vx, vx + dx, g);
          vy = lerp(vy, vy + dy, g);
        }

        const k = speed * (0.9 + 0.3 * noise2(p.x * 0.01, p.y * 0.01));
        p.x += vx * k;
        p.y += vy * k;
        wrap(p);

        const dx = p.x - prevX;
        const dy = p.y - prevY;
        const sp = Math.hypot(dx, dy);
        const a = clamp(0.03 + sp * 0.05, 0.03, 0.16);
        const hue = (p.hue + t * 0.01 + sp * 12) % 360;

        ctx.strokeStyle = `hsla(${hue}, 95%, 70%, ${a})`;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        p.life -= 1;
        if (p.life <= 0) {
          p.x = rand() * W;
          p.y = rand() * H;
          p.life = Math.floor(220 + rand() * 1200);
          p.hue = rand() * 360;
        }
      }
    }

    if (particles.length !== targetCount() && dt < 26) {
      resetParticles(false);
    }
  }

  requestAnimationFrame(step);
}

requestAnimationFrame(step);

