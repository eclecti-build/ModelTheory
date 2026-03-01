const canvas = document.getElementById('view');
const panel = document.getElementById('panel');
const controls = document.getElementById('controls');
const btnFold = document.getElementById('btnFold');

const elTool = document.getElementById('tool');
const elBrush = document.getElementById('brush');
const elPreset = document.getElementById('preset');
const elSpeed = document.getElementById('speed');
const elTime = document.getElementById('time');
const elGhost = document.getElementById('ghost');
const elPalette = document.getElementById('palette');
const btnReset = document.getElementById('btnReset');
const btnAudio = document.getElementById('btnAudio');

const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
ctx.imageSmoothingEnabled = true;

const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

let viewW = 0;
let viewH = 0;
let dpr = 1;

let simW = 0;
let simH = 0;

const off = document.createElement('canvas');
const offCtx = off.getContext('2d', { alpha: true });

let worker = null;
let ready = false;

const state = {
  tool: 'dye',
  brush: 26,
  preset: 'calm',
  speed: 6,
  timeIndex: 0,
  ghost: 0,
  palette: 'deep',
  pointer: { down: false, x: 0, y: 0 },
  energy: 0,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function computeSimSize() {
  const cell = Math.max(2, Math.min(4, Math.round(2 + (window.innerWidth * window.innerHeight) / 520000)));
  simW = Math.max(120, Math.min(420, Math.floor(viewW / cell)));
  simH = Math.max(90, Math.min(300, Math.floor(viewH / cell)));
}

function resize() {
  const r = canvas.getBoundingClientRect();
  dpr = DPR();
  viewW = Math.max(1, Math.floor(r.width * dpr));
  viewH = Math.max(1, Math.floor(r.height * dpr));
  canvas.width = viewW;
  canvas.height = viewH;

  computeSimSize();
  off.width = simW;
  off.height = simH;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, viewW, viewH);

  if (worker) {
    ready = false;
    worker.terminate();
    worker = null;
  }

  startWorker();
}

window.addEventListener('resize', resize, { passive: true });

function setFolded(folded) {
  controls.style.display = folded ? 'none' : 'grid';
  btnFold.textContent = folded ? 'Show' : 'Hide';
  btnFold.setAttribute('aria-expanded', folded ? 'false' : 'true');
}

btnFold.addEventListener('click', () => {
  setFolded(controls.style.display !== 'none');
}, { passive: true });

let audio = null;
let audioOn = false;

function ensureAudio() {
  if (audio) return audio;
  const ac = new (window.AudioContext || window.webkitAudioContext)();

  const master = ac.createGain();
  master.gain.value = 0.0;
  master.connect(ac.destination);

  const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const ch = noiseBuf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * 0.35;

  const noise = ac.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;

  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = 55;

  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 240;
  filter.Q.value = 2.2;

  const mix = ac.createGain();
  mix.gain.value = 0.35;

  const noiseGain = ac.createGain();
  noiseGain.gain.value = 0.7;
  const oscGain = ac.createGain();
  oscGain.gain.value = 0.35;

  noise.connect(noiseGain);
  osc.connect(oscGain);
  noiseGain.connect(mix);
  oscGain.connect(mix);
  mix.connect(filter);
  filter.connect(master);

  noise.start();
  osc.start();

  audio = { ac, master, osc, filter, mix };
  return audio;
}

function setAudio(on) {
  const a = ensureAudio();
  audioOn = on;
  btnAudio.setAttribute('aria-pressed', on ? 'true' : 'false');
  btnAudio.textContent = on ? 'Audio on' : 'Audio off';

  const now = a.ac.currentTime;
  a.master.gain.cancelScheduledValues(now);
  a.master.gain.setValueAtTime(a.master.gain.value, now);
  a.master.gain.linearRampToValueAtTime(on ? 0.09 : 0.0, now + 0.15);
}

btnAudio.addEventListener('click', async () => {
  const a = ensureAudio();
  if (a.ac.state === 'suspended') await a.ac.resume();
  setAudio(!audioOn);
}, { passive: true });

function updateAudioFromEnergy(energy) {
  if (!audioOn || !audio) return;
  const a = audio;
  const e = clamp(energy * 18, 0, 1);
  const f = 140 + 720 * (e ** 1.4) + 80 * Math.sin(performance.now() * 0.0006);
  a.filter.frequency.setTargetAtTime(f, a.ac.currentTime, 0.05);
  a.osc.frequency.setTargetAtTime(38 + 68 * e, a.ac.currentTime, 0.06);
  a.mix.gain.setTargetAtTime(0.25 + 0.35 * e, a.ac.currentTime, 0.08);
}

function postParams() {
  if (!worker || !ready) return;
  worker.postMessage({
    type: 'params',
    preset: state.preset,
    speed: state.speed,
    palette: state.palette,
    ghost: state.ghost,
    timeIndex: state.timeIndex,
  });
}

function startWorker() {
  try {
    worker = new Worker(new URL('./sim.worker.js', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }

  if (!worker) {
    drawFallback();
    return;
  }

  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === 'ready') {
      ready = true;
      postParams();
    }
    if (msg.type === 'frame') {
      const buf = msg.buf;
      const W = msg.W;
      const H = msg.H;
      state.energy = msg.energy || 0;
      updateAudioFromEnergy(state.energy);

      const data = new Uint8ClampedArray(buf);
      const img = new ImageData(data, W, H);
      offCtx.putImageData(img, 0, 0);
      drawToView();
    }
  };

  const seed = (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0;
  worker.postMessage({
    type: 'init',
    W: simW,
    H: simH,
    seed,
    params: {
      palette: state.palette,
      speed: state.speed,
      ghost: state.ghost,
      timeIndex: state.timeIndex,
    },
  });
}

function drawToView() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(off, 0, 0, viewW, viewH);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, Math.min(viewW, viewH) * 0.2, viewW * 0.5, viewH * 0.5, Math.max(viewW, viewH) * 0.8);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.restore();

  if (state.pointer.down) {
    const r = state.brush * dpr;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = 'rgba(245, 248, 255, 0.22)';
    ctx.lineWidth = Math.max(1, 1.25 * dpr);
    ctx.beginPath();
    ctx.arc(state.pointer.x, state.pointer.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFallback() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.fillStyle = 'rgba(245, 248, 255, 0.75)';
  ctx.font = `${Math.max(12, Math.floor(12 * dpr))}px ui-sans-serif, system-ui`;
  ctx.fillText('This exhibit needs Web Workers.', Math.floor(18 * dpr), Math.floor(36 * dpr));
}

function viewToSim(ev) {
  const r = canvas.getBoundingClientRect();
  const x = (ev.clientX - r.left) / r.width;
  const y = (ev.clientY - r.top) / r.height;
  const sx = Math.floor(clamp(x, 0, 1) * simW);
  const sy = Math.floor(clamp(y, 0, 1) * simH);
  return { sx, sy };
}

function paintAt(ev, amount = 1.0) {
  if (!worker || !ready) return;
  const { sx, sy } = viewToSim(ev);
  const s = Math.min(simW / viewW, simH / viewH);
  const r = Math.max(2, Math.floor(state.brush * dpr * s));
  worker.postMessage({ type: 'paint', x: sx, y: sy, r, mode: state.tool, amount });
}

canvas.addEventListener('pointerdown', (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  state.pointer.down = true;
  const r = canvas.getBoundingClientRect();
  state.pointer.x = (ev.clientX - r.left) * dpr;
  state.pointer.y = (ev.clientY - r.top) * dpr;
  if (!audio) ensureAudio();
  paintAt(ev, 1.0);
}, { passive: true });

canvas.addEventListener('pointermove', (ev) => {
  const r = canvas.getBoundingClientRect();
  state.pointer.x = (ev.clientX - r.left) * dpr;
  state.pointer.y = (ev.clientY - r.top) * dpr;
  if (!state.pointer.down) return;
  paintAt(ev, 0.85);
}, { passive: true });

canvas.addEventListener('pointerup', () => {
  state.pointer.down = false;
}, { passive: true });

btnReset.addEventListener('click', () => {
  if (worker && ready) worker.postMessage({ type: 'reset' });
}, { passive: true });

elTool.addEventListener('change', () => {
  state.tool = elTool.value;
}, { passive: true });

elBrush.addEventListener('input', () => {
  state.brush = Number(elBrush.value);
}, { passive: true });

elPreset.addEventListener('change', () => {
  state.preset = elPreset.value;
  postParams();
}, { passive: true });

elSpeed.addEventListener('input', () => {
  state.speed = Number(elSpeed.value);
  postParams();
}, { passive: true });

elTime.addEventListener('input', () => {
  state.timeIndex = Number(elTime.value);
  postParams();
}, { passive: true });

elGhost.addEventListener('input', () => {
  state.ghost = Number(elGhost.value) / 100;
  postParams();
}, { passive: true });

elPalette.addEventListener('change', () => {
  state.palette = elPalette.value;
  postParams();
}, { passive: true });

setFolded(false);
resize();

