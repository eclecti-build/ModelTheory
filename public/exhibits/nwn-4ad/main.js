const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });

const runBtn = document.getElementById('runBtn');
const stepBtn = document.getElementById('stepBtn');
const resetBtn = document.getElementById('resetBtn');
const audioBtn = document.getElementById('audioBtn');
const helpBtn = document.getElementById('helpBtn');
const helpEl = document.getElementById('help');
const closeHelpBtn = document.getElementById('closeHelpBtn');

const rulesEl = document.getElementById('rules');
const parseStateEl = document.getElementById('parseState');

const inkSymbolEl = document.getElementById('inkSymbol');
const inkCountEl = document.getElementById('inkCount');
const gravEl = document.getElementById('grav');
const fricEl = document.getElementById('fric');

const saveBtn = document.getElementById('saveBtn');
const loadBtn = document.getElementById('loadBtn');
const shuffleBtn = document.getElementById('shuffleBtn');

const nodesV = document.getElementById('nodesV');
const eventsV = document.getElementById('eventsV');
const fpsV = document.getElementById('fpsV');
const toastEl = document.getElementById('toast');

const DPR_CAP = 2;
let dpr = 1;
let W = 1;
let H = 1;

let running = false;
let state = { nodes: [], edges: [], events: 0 };
let paletteSeed = (Math.random() * 1e9) | 0;
let worker = new Worker('./worker.js');

let audio = null;
let fps = { last: performance.now(), frames: 0, value: 0 };

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function hash2(ix, iy, seed) {
  const x = Math.imul(ix ^ seed, 374761393);
  const y = Math.imul(iy ^ (seed * 31), 668265263);
  let h = x ^ y;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function fract(x) {
  return x - Math.floor(x);
}

function hslToRgb(h, s, l) {
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return { r, g, b };
}

function rgbToCss({ r, g, b }, a = 1) {
  const R = Math.round(clamp(r, 0, 1) * 255);
  const G = Math.round(clamp(g, 0, 1) * 255);
  const B = Math.round(clamp(b, 0, 1) * 255);
  return `rgba(${R},${G},${B},${a})`;
}

function basePalette(seed) {
  const h1 = hash2(seed, seed ^ 0x9e3779b9, 1337);
  const h2 = hash2(seed + 9, seed ^ 0x7f4a7c15, 1337);
  return {
    a: hslToRgb(fract(h1 + 0.05), 0.62, 0.60),
    b: hslToRgb(fract(h2 + 0.72), 0.72, 0.62),
    glow: hslToRgb(fract((h1 + h2) * 0.5 + 0.33), 0.92, 0.70),
  };
}

function symColor(sym, pal) {
  const c = sym.codePointAt(0) || 65;
  const t = hash2(c, c ^ 0x45d9f3b, paletteSeed);
  const base = {
    r: mix(pal.a.r, pal.b.r, t),
    g: mix(pal.a.g, pal.b.g, t),
    b: mix(pal.a.b, pal.b.b, t),
  };
  const g = hash2(c + 11, c - 7, paletteSeed);
  return {
    r: mix(base.r, pal.glow.r, g * 0.25),
    g: mix(base.g, pal.glow.g, g * 0.25),
    b: mix(base.b, pal.glow.b, g * 0.25),
  };
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
  W = Math.max(1, Math.floor(rect.width * dpr));
  H = Math.max(1, Math.floor(rect.height * dpr));
  canvas.width = W;
  canvas.height = H;
}

function toast(msg) {
  toastEl.textContent = msg;
}

function setParseState(ok, text) {
  parseStateEl.textContent = text;
  parseStateEl.style.background = ok ? 'rgba(120,255,200,.12)' : 'rgba(255,120,180,.12)';
  parseStateEl.style.color = ok ? 'rgba(245,246,255,.72)' : 'rgba(245,246,255,.82)';
  parseStateEl.style.borderColor = ok ? 'rgba(120,255,200,.22)' : 'rgba(255,120,180,.22)';
}

function postRules() {
  worker.postMessage({ type: 'setRules', text: rulesEl.value });
}

function postTune() {
  worker.postMessage({
    type: 'tune',
    gravity: clamp((+gravEl.value || 0) / 100, 0, 1),
    friction: clamp((+fricEl.value || 0) / 100, 0, 1),
  });
}

function clientToNorm(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  const p = clientToNorm(e);
  const sym = String(inkSymbolEl.value || 'A').slice(0, 1) || 'A';
  const count = clamp(parseInt(inkCountEl.value || '8', 10) || 8, 1, 40);
  worker.postMessage({ type: 'ink', sym, count, x: p.x, y: p.y });
});

rulesEl.addEventListener('input', () => {
  saveRulesDraft();
  postRules();
});

gravEl.addEventListener('input', postTune);
fricEl.addEventListener('input', postTune);

saveBtn.addEventListener('click', saveRules);
loadBtn.addEventListener('click', loadRules);
shuffleBtn.addEventListener('click', () => {
  paletteSeed = (Math.random() * 1e9) | 0;
  toast('Palette shuffled.');
});

runBtn.addEventListener('click', toggleRun);
stepBtn.addEventListener('click', () => worker.postMessage({ type: 'step' }));
resetBtn.addEventListener('click', () => {
  worker.postMessage({ type: 'boot' });
  paletteSeed = (Math.random() * 1e9) | 0;
  toast('Reset.');
});

audioBtn.addEventListener('click', toggleAudio);

helpBtn.addEventListener('click', toggleHelp);
closeHelpBtn.addEventListener('click', toggleHelp);
helpEl.addEventListener('click', (e) => {
  if (e.target === helpEl) toggleHelp();
});

window.addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'h') toggleHelp();
  if (e.key.toLowerCase() === ' ') {
    e.preventDefault();
    toggleRun();
  }
});

function toggleHelp() {
  helpEl.hidden = !helpEl.hidden;
}

function toggleRun() {
  running = !running;
  runBtn.textContent = running ? 'Pause' : 'Run';
  worker.postMessage({ type: running ? 'run' : 'stop' });
  toast(running ? 'Running. Click to add ink.' : 'Paused.');
}

async function toggleAudio() {
  if (!audio) {
    try {
      audio = await createAudio();
      audioBtn.textContent = 'Audio on';
      toast('Audio on.');
    } catch {
      audio = null;
      toast('Audio blocked by the browser.');
    }
  } else {
    audio.stop();
    audio = null;
    audioBtn.textContent = 'Audio off';
    toast('Audio off.');
  }
}

async function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  await ac.resume();
  const out = ac.createGain();
  out.gain.value = 0.18;
  out.connect(ac.destination);

  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -22;
  comp.knee.value = 24;
  comp.ratio.value = 3;
  comp.attack.value = 0.006;
  comp.release.value = 0.18;
  comp.connect(out);

  const bus = ac.createGain();
  bus.gain.value = 0.9;
  bus.connect(comp);

  function ping(sym = 'A', mixVal = 0.3) {
    const c = sym.codePointAt(0) || 65;
    const base = 180;
    const scale = [0, 3, 5, 7, 10];
    const st = scale[c % scale.length] + 12 * ((c % 3) - 1);
    const f = base * Math.pow(2, st / 12);

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = f;

    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 900 + 1400 * mixVal;
    filt.Q.value = 0.7;

    const g = ac.createGain();
    const a = 0.005;
    const r = 0.15 + 0.12 * mixVal;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.10, now + a);
    g.gain.exponentialRampToValueAtTime(0.0001, now + a + r);

    osc.connect(filt);
    filt.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + a + r + 0.03);
  }

  return {
    ping,
    stop() {
      ac.close();
    },
  };
}

worker.onmessage = (e) => {
  const msg = e.data || {};
  if (msg.type === 'state') {
    state = { nodes: msg.nodes || [], edges: msg.edges || [], events: msg.events || 0 };
    nodesV.textContent = String(state.nodes.length);
    eventsV.textContent = String(state.events);
    return;
  }
  if (msg.type === 'rules') {
    if (msg.ok) {
      setParseState(true, `OK (${msg.count})`);
    } else {
      setParseState(false, 'Fix');
      toast(msg.error || 'Rule error.');
    }
    return;
  }
  if (msg.type === 'ping') {
    if (audio) audio.ping(msg.sym, msg.mix);
    return;
  }
};

function drawBackground(pal) {
  const grad = ctx.createRadialGradient(W * 0.18, H * 0.15, 0, W * 0.18, H * 0.15, Math.max(W, H) * 0.95);
  grad.addColorStop(0, rgbToCss({ r: pal.a.r * 0.22, g: pal.a.g * 0.22, b: pal.a.b * 0.22 }, 0.75));
  grad.addColorStop(1, rgbToCss({ r: pal.b.r * 0.12, g: pal.b.g * 0.12, b: pal.b.b * 0.12 }, 0.78));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const step = Math.max(1, Math.floor(2 * dpr));
  ctx.fillStyle = 'rgba(255,255,255,.035)';
  const t = (performance.now() / 1000) * 30;
  for (let y = 0; y < H; y += step) {
    for (let x = 0; x < W; x += step) {
      const n = hash2(x, y, paletteSeed + (t | 0));
      if (n > 0.989) ctx.fillRect(x, y, step, step);
    }
  }
}

function drawEdges(pal) {
  if (!state.edges.length) return;
  const byId = new Map(state.nodes.map((n) => [n.id, n]));
  ctx.save();
  ctx.lineWidth = Math.max(1, 1.1 * dpr);
  ctx.globalCompositeOperation = 'lighter';

  for (const e of state.edges) {
    const a = byId.get(e.a);
    const b = byId.get(e.b);
    if (!a || !b) continue;
    const ax = a.x * W;
    const ay = a.y * H;
    const bx = b.x * W;
    const by = b.y * H;

    const life = clamp((e.life || 0) / 120, 0, 1);
    const mid = { r: mix(pal.a.r, pal.glow.r, 0.5), g: mix(pal.a.g, pal.glow.g, 0.5), b: mix(pal.a.b, pal.glow.b, 0.5) };
    ctx.strokeStyle = rgbToCss(mid, 0.05 + 0.20 * life);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();
}

function drawNodes(pal) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.max(12, Math.round(12 * dpr))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.globalCompositeOperation = 'lighter';

  for (const n of state.nodes) {
    const x = n.x * W;
    const y = n.y * H;
    const age = clamp(n.age / 6, 0, 1);
    const r = (4.8 + 7.0 * (1 - age)) * dpr;
    const c = symColor(n.s, pal);

    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3.6);
    glow.addColorStop(0, rgbToCss(c, 0.35));
    glow.addColorStop(1, rgbToCss(c, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgbToCss(c, 0.55);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(245,246,255,.80)';
    ctx.fillText(n.s, x, y + 0.2 * dpr);
  }

  ctx.restore();
}

function tickFps() {
  fps.frames += 1;
  const now = performance.now();
  const dt = now - fps.last;
  if (dt > 400) {
    fps.value = Math.round((fps.frames * 1000) / dt);
    fps.frames = 0;
    fps.last = now;
    fpsV.textContent = String(fps.value);
  }
}

function render() {
  const pal = basePalette(paletteSeed);
  ctx.clearRect(0, 0, W, H);
  drawBackground(pal);
  drawEdges(pal);
  drawNodes(pal);
  tickFps();
  requestAnimationFrame(render);
}

function defaultRules() {
  return [
    '# Try editing these lines, or add your own.',
    '# Format: AB -> C',
    'AB -> C',
    'BC -> D',
    'CD -> A',
    'DA -> B',
    'A -> .',
  ].join('\n');
}

function saveRulesDraft() {
  try {
    localStorage.setItem('nwn-4ad.rules.draft', rulesEl.value);
  } catch {}
}

function saveRules() {
  try {
    localStorage.setItem('nwn-4ad.rules.saved', rulesEl.value);
    toast('Saved.');
  } catch {
    toast('Save failed.');
  }
}

function loadRules() {
  try {
    const v = localStorage.getItem('nwn-4ad.rules.saved');
    if (v) {
      rulesEl.value = v;
      postRules();
      toast('Loaded.');
    } else {
      toast('Nothing saved yet.');
    }
  } catch {
    toast('Load failed.');
  }
}

function initRules() {
  let v = '';
  try {
    v = localStorage.getItem('nwn-4ad.rules.draft') || '';
  } catch {}
  rulesEl.value = v || defaultRules();
  postRules();
}

function init() {
  resize();
  worker.postMessage({ type: 'boot' });
  initRules();
  postTune();
  toast('Space runs. Click to add ink.');
  requestAnimationFrame(render);
}

window.addEventListener('resize', resize, { passive: true });
init();

