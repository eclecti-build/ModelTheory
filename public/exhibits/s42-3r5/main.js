const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

const ui = {
  reset: document.getElementById('reset'),
  pause: document.getElementById('pause'),
  trails: document.getElementById('trails'),
  hi: document.getElementById('hi'),
};

let w = 0;
let h = 0;
let dpr = 1;

let running = true;
let pointer = { x: 0, y: 0, down: false };
let t0 = performance.now();

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function hash32(str) {
  let h = 2166136261;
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
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSeed() {
  const raw =
    (crypto?.getRandomValues ? crypto.getRandomValues(new Uint32Array(2)) : null) ??
    new Uint32Array([hash32(String(Math.random())), hash32(String(Date.now()))]);
  return (raw[0] ^ (raw[1] << 1)) >>> 0;
}

let seed = makeSeed();
let rng = mulberry32(seed);

let particles = [];

function setCanvasSize() {
  const rect = canvas.getBoundingClientRect();
  dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
  w = Math.max(1, Math.floor(rect.width));
  h = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
}

function makeParticles() {
  const target = Math.floor(clamp((w * h) / 180, 1600, 9000));
  particles = new Array(target);
  for (let i = 0; i < target; i++) {
    particles[i] = {
      x: rng() * w,
      y: rng() * h,
      vx: 0,
      vy: 0,
      hue: rng(),
    };
  }
}

function palette(p) {
  if (ui.hi.checked) {
    const v = p.hue < 0.5 ? 1 : 0;
    return v ? 'rgba(255,255,255,0.9)' : 'rgba(120,170,255,0.9)';
  }
  const a = 0.75;
  const hue = 205 + 110 * (p.hue - 0.5);
  return `hsla(${hue.toFixed(1)}, 80%, 65%, ${a})`;
}

function flowAngle(x, y, time) {
  const s = (seed % 10000) / 10000;
  const k1 = 0.004 + 0.003 * s;
  const k2 = 0.003 + 0.002 * (1 - s);
  const px = (x - w * 0.5) * k1;
  const py = (y - h * 0.5) * k1;
  const tt = time * (0.00025 + 0.0002 * s);

  let a =
    Math.sin(px * 1.7 + tt) +
    Math.cos(py * 1.3 - tt * 1.1) +
    Math.sin((px + py) * 1.1 + tt * 0.8) * 0.6 +
    Math.cos((px - py) * 1.4 - tt * 0.7) * 0.5;

  const mx = (pointer.x - x) * k2;
  const my = (pointer.y - y) * k2;
  const m = Math.hypot(mx, my);
  const swirl = pointer.down ? 1.2 : 0.25;
  a += swirl * Math.sin(m * 2.4 - tt * 3.0) * Math.exp(-m * 0.9);

  return a * Math.PI;
}

function step(now) {
  if (!running) return;

  const time = now - t0;

  if (ui.trails.checked) {
    ctx.fillStyle = ui.hi.checked ? 'rgba(0,0,0,0.12)' : 'rgba(7,8,12,0.08)';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = ui.hi.checked ? 'rgb(0,0,0)' : 'rgb(7,8,12)';
    ctx.fillRect(0, 0, w, h);
  }

  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 1;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const a = flowAngle(p.x, p.y, time);
    const ax = Math.cos(a);
    const ay = Math.sin(a);

    p.vx = p.vx * 0.92 + ax * 0.42;
    p.vy = p.vy * 0.92 + ay * 0.42;

    const ox = p.x;
    const oy = p.y;
    p.x += p.vx;
    p.y += p.vy;

    if (p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) {
      p.x = (rng() * 1.2 - 0.1) * w;
      p.y = (rng() * 1.2 - 0.1) * h;
      p.vx = 0;
      p.vy = 0;
      p.hue = rng();
      continue;
    }

    ctx.strokeStyle = palette(p);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'source-over';
  requestAnimationFrame(step);
}

function resetAll() {
  seed = makeSeed();
  rng = mulberry32(seed);
  makeParticles();
  ctx.fillStyle = 'rgb(7,8,12)';
  ctx.fillRect(0, 0, w, h);
}

function setPause(next) {
  running = next;
  ui.pause.setAttribute('aria-pressed', String(!running ? true : false));
  ui.pause.textContent = running ? 'Pause' : 'Resume';
  if (running) {
    t0 = performance.now() - 16;
    requestAnimationFrame(step);
  }
}

function onPointer(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = (e.clientX - rect.left);
  pointer.y = (e.clientY - rect.top);
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointer.down = true;
  onPointer(e);
});

canvas.addEventListener('pointermove', (e) => {
  onPointer(e);
});

canvas.addEventListener('pointerup', () => {
  pointer.down = false;
});

canvas.addEventListener('pointercancel', () => {
  pointer.down = false;
});

ui.reset.addEventListener('click', resetAll);
ui.pause.addEventListener('click', () => setPause(!running));

window.addEventListener('resize', () => {
  setCanvasSize();
  makeParticles();
});

setCanvasSize();
makeParticles();
resetAll();
requestAnimationFrame(step);
