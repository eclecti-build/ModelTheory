const $ = (id) => document.getElementById(id);

const crushEl = $("crush");
const crushVal = $("crushVal");
const driftEl = $("drift");
const driftVal = $("driftVal");
const audioEl = $("audio");
const presetBtn = $("preset");
const clearBtn = $("clear");
const gridCanvas = $("grid");
const outCanvas = $("out");
const selEl = $("sel");
const metaEl = $("meta");
const statusEl = $("status");

const gctx = gridCanvas.getContext("2d");
const octx = outCanvas.getContext("2d", { willReadFrequently: true });

function setStatus(s) {
  statusEl.textContent = s;
}

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

function devicePx() {
  return Math.max(1, Math.min(2, window.devicePixelRatio || 1));
}

// DCT helpers
const COS = new Float64Array(64 * 8);
for (let u = 0; u < 8; u++) {
  for (let x = 0; x < 8; x++) {
    COS[u * 8 + x] = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
  }
}
const SQRT1_2 = 1 / Math.sqrt(2);
function c(u) {
  return u === 0 ? SQRT1_2 : 1;
}

const Q50 = [
  16, 11, 10, 16, 24, 40, 51, 61,
  12, 12, 14, 19, 26, 58, 60, 55,
  14, 13, 16, 24, 40, 57, 69, 56,
  14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77,
  24, 35, 55, 64, 81, 104, 113, 92,
  49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
];

function qScaleForQuality(q) {
  const quality = clamp(q | 0, 1, 100);
  if (quality < 50) return Math.floor(5000 / quality);
  return 200 - 2 * quality;
}

function buildQuant(quality) {
  const scale = qScaleForQuality(quality);
  const qt = new Float64Array(64);
  for (let i = 0; i < 64; i++) {
    const v = Math.floor((Q50[i] * scale + 50) / 100);
    qt[i] = clamp(v, 1, 255);
  }
  return qt;
}

function hash2(x, y) {
  // cheap deterministic jitter
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) | 0;
  n = (n * 1274126177) | 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// State: 8x8 coefficient matrix.
const C = new Float64Array(64);
let selU = 0;
let selV = 0;

function idx(u, v) {
  return u * 8 + v;
}

function setSel(u, v) {
  selU = clamp(u | 0, 0, 7);
  selV = clamp(v | 0, 0, 7);
  selEl.textContent = `u${selU} v${selV}`;
  drawGrid();
}

function quantizeCoeffs(src, qt, amt01) {
  // amt01: 0 = no snap, 1 = full snap
  const out = new Float64Array(64);
  const k = clamp(amt01, 0, 1);
  for (let i = 0; i < 64; i++) {
    const step = qt[i];
    const snapped = Math.round(src[i] / step) * step;
    out[i] = src[i] * (1 - k) + snapped * k;
  }
  return out;
}

function deriveCoeff(src, mode) {
  // mode: 0 = src, 1 = transpose, 2 = rotate180
  const out = new Float64Array(64);
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      const i = idx(u, v);
      let j = i;
      if (mode === 1) j = idx(v, u);
      if (mode === 2) j = idx(7 - u, 7 - v);
      out[i] = src[j];
    }
  }
  return out;
}

function idctBlock(coeff, out64) {
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      let sum = 0;
      for (let u = 0; u < 8; u++) {
        const cu = c(u);
        const cux = COS[u * 8 + x];
        for (let v = 0; v < 8; v++) {
          sum += cu * c(v) * coeff[idx(u, v)] * cux * COS[v * 8 + y];
        }
      }
      out64[x * 8 + y] = 0.25 * sum;
    }
  }
}

function colorize(r, g, b) {
  // compress range and add a gentle curve
  const rr = clamp(128 + r, 0, 255);
  const gg = clamp(128 + g, 0, 255);
  const bb = clamp(128 + b, 0, 255);
  return [rr, gg, bb];
}

let lastRender = 0;
let animOn = false;
let raf = 0;

let workW = 0;
let workH = 0;
let img = null; // ImageData
let offCanvas = null;
let offCtx = null;

function resizeCanvases() {
  const dpr = devicePx();

  const gr = gridCanvas.getBoundingClientRect();
  const gw = Math.max(2, Math.floor(gr.width * dpr));
  const gh = Math.max(2, Math.floor(gr.height * dpr));
  if (gridCanvas.width !== gw || gridCanvas.height !== gh) {
    gridCanvas.width = gw;
    gridCanvas.height = gh;
  }

  const or = outCanvas.getBoundingClientRect();
  const ow = Math.max(2, Math.floor(or.width * dpr));
  const oh = Math.max(2, Math.floor(or.height * dpr));
  if (outCanvas.width !== ow || outCanvas.height !== oh) {
    outCanvas.width = ow;
    outCanvas.height = oh;
  }

  // Work buffer is capped for speed and snapped to 8.
  const cap = 520;
  const tw = Math.max(64, Math.min(cap, outCanvas.width));
  const th = Math.max(64, Math.min(cap, outCanvas.height));
  workW = Math.floor(tw / 8) * 8;
  workH = Math.floor(th / 8) * 8;

  img = new ImageData(workW, workH);
  if (!offCanvas) {
    offCanvas = document.createElement("canvas");
    offCtx = offCanvas.getContext("2d");
  }
  if (offCanvas.width !== workW || offCanvas.height !== workH) {
    offCanvas.width = workW;
    offCanvas.height = workH;
  }
  metaEl.textContent = `${workW}×${workH}`;

  drawGrid();
  renderOnce(performance.now());
}

function drawGrid() {
  const w = gridCanvas.width;
  const h = gridCanvas.height;
  gctx.clearRect(0, 0, w, h);

  const pad = Math.max(10, Math.floor(Math.min(w, h) * 0.06));
  const cell = Math.floor((Math.min(w, h) - pad * 2) / 8);
  const ox = Math.floor((w - cell * 8) / 2);
  const oy = Math.floor((h - cell * 8) / 2);

  gctx.fillStyle = "rgba(255,255,255,0.05)";
  gctx.fillRect(0, 0, w, h);

  // cells
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      const i = idx(u, v);
      const val = C[i];
      const a = clamp(Math.abs(val) / 180, 0, 1);
      const x = ox + v * cell;
      const y = oy + u * cell;
      const pos = val >= 0;
      const hue = pos ? 140 : 318;
      gctx.fillStyle = `hsla(${hue}, 95%, ${pos ? 65 : 62}%, ${0.08 + a * 0.75})`;
      gctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  // axes hint
  gctx.save();
  gctx.globalAlpha = 0.9;
  gctx.strokeStyle = "rgba(255,255,255,0.18)";
  gctx.lineWidth = 1;
  gctx.beginPath();
  for (let k = 0; k <= 8; k++) {
    gctx.moveTo(ox + k * cell + 0.5, oy + 0.5);
    gctx.lineTo(ox + k * cell + 0.5, oy + 8 * cell + 0.5);
    gctx.moveTo(ox + 0.5, oy + k * cell + 0.5);
    gctx.lineTo(ox + 8 * cell + 0.5, oy + k * cell + 0.5);
  }
  gctx.stroke();
  gctx.restore();

  // selection
  const sx = ox + selV * cell;
  const sy = oy + selU * cell;
  gctx.save();
  gctx.strokeStyle = "rgba(198,255,122,0.95)";
  gctx.lineWidth = Math.max(2, Math.floor(cell * 0.07));
  gctx.strokeRect(sx + 1, sy + 1, cell - 2, cell - 2);
  gctx.restore();

  // value readout
  gctx.save();
  gctx.fillStyle = "rgba(233,236,246,0.9)";
  gctx.font = `${Math.max(12, Math.floor(cell * 0.22))}px ui-monospace, monospace`;
  const v = C[idx(selU, selV)];
  const s = (v >= 0 ? "+" : "") + v.toFixed(1);
  gctx.fillText(s, ox, Math.max(18, oy - 10));
  gctx.restore();
}

function pickCell(ev) {
  const r = gridCanvas.getBoundingClientRect();
  const dpr = gridCanvas.width / r.width;
  const px = (ev.clientX - r.left) * dpr;
  const py = (ev.clientY - r.top) * dpr;

  const w = gridCanvas.width;
  const h = gridCanvas.height;
  const pad = Math.max(10, Math.floor(Math.min(w, h) * 0.06));
  const cell = Math.floor((Math.min(w, h) - pad * 2) / 8);
  const ox = Math.floor((w - cell * 8) / 2);
  const oy = Math.floor((h - cell * 8) / 2);

  const v = Math.floor((px - ox) / cell);
  const u = Math.floor((py - oy) / cell);
  if (u < 0 || u > 7 || v < 0 || v > 7) return null;
  return { u, v };
}

function tweakSelected(delta, signMode) {
  const i = idx(selU, selV);
  const base = C[i];
  const s = signMode < 0 ? -1 : signMode > 0 ? 1 : base >= 0 ? 1 : -1;
  const next = clamp(base + delta * s, -320, 320);
  C[i] = Math.abs(next) < 0.05 ? 0 : next;
  drawGrid();
  renderOnce(performance.now());
  updateAudio();
}

// Audio: a simple row+col choir, 16 partials.
let audio = null;
let audioNodes = null;

function ensureAudio() {
  if (audio) return audio;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  master.gain.value = 0.0;
  master.connect(ctx.destination);

  const base = 92;
  const nodes = [];

  function makeVoice(freq) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    g.gain.value = 0.0;
    osc.connect(g);
    g.connect(master);
    osc.start();
    return { osc, g };
  }

  for (let u = 0; u < 8; u++) nodes.push(makeVoice(base * Math.pow(2, u / 8)));
  for (let v = 0; v < 8; v++) nodes.push(makeVoice(base * 2 * Math.pow(2, v / 8)));

  audio = { ctx, master };
  audioNodes = nodes;
  return audio;
}

function stopAudio() {
  if (!audio) return;
  try {
    audio.master.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.03);
  } catch {
    audio.master.gain.value = 0;
  }
}

function updateAudio() {
  if (!audioEl.checked) return;
  const a = ensureAudio();
  const t = a.ctx.currentTime;

  const row = new Float64Array(8);
  const col = new Float64Array(8);
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      const v0 = C[idx(u, v)];
      row[u] += Math.abs(v0) * (1 + v * 0.06);
      col[v] += Math.abs(v0) * (1 + u * 0.06);
    }
  }

  let max = 0;
  for (let i = 0; i < 8; i++) max = Math.max(max, row[i], col[i]);
  const norm = max > 0 ? 1 / max : 0;

  a.master.gain.setTargetAtTime(0.22, t, 0.02);
  for (let i = 0; i < 8; i++) {
    const r = row[i] * norm;
    const c0 = col[i] * norm;
    audioNodes[i].g.gain.setTargetAtTime(r * 0.18, t, 0.03);
    audioNodes[i + 8].g.gain.setTargetAtTime(c0 * 0.18, t, 0.03);
  }
}

function renderOnce(now) {
  lastRender = now;
  if (!img) return;

  const crush = parseInt(crushEl.value, 10);
  const drift = parseInt(driftEl.value, 10);
  crushVal.textContent = String(crush);
  driftVal.textContent = String(drift);

  const qt = buildQuant(100 - Math.floor(crush * 0.92));
  const amt = crush / 100;
  const qC = quantizeCoeffs(C, qt, amt);

  const cR = qC;
  const cG = deriveCoeff(qC, 1);
  const cB = deriveCoeff(qC, 2);

  const t = now * 0.001;
  const driftAmt = drift / 100;

  const px = img.data;
  const bR = new Float64Array(64);
  const bG = new Float64Array(64);
  const bB = new Float64Array(64);
  const blockR = new Float64Array(64);
  const blockG = new Float64Array(64);
  const blockB = new Float64Array(64);

  const bw = workW >> 3;
  const bh = workH >> 3;

  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const j = hash2(bx, by);
      const wob = driftAmt * (0.35 + 0.65 * j);

      // Per-block tiny modulation on a few low freqs.
      for (let i = 0; i < 64; i++) {
        bR[i] = cR[i];
        bG[i] = cG[i];
        bB[i] = cB[i];
      }
      const k0 = idx(0, 0);
      const k1 = idx(0, 1);
      const k2 = idx(1, 0);
      const k3 = idx(1, 1);
      const ph = t * (0.9 + j * 1.8) + (bx + by) * 0.06;
      const m0 = 1 + wob * Math.sin(ph);
      const m1 = 1 + wob * 0.8 * Math.sin(ph * 1.7 + 1.2);
      bR[k0] *= m0;
      bG[k0] *= m0;
      bB[k0] *= m0;
      bR[k1] *= m1;
      bG[k2] *= m1;
      bB[k3] *= m1;

      idctBlock(bR, blockR);
      idctBlock(bG, blockG);
      idctBlock(bB, blockB);

      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const ii = y * 8 + x;
          const [r, g, b] = colorize(blockR[ii], blockG[ii], blockB[ii]);
          const gx = (bx << 3) + x;
          const gy = (by << 3) + y;
          const p = (gy * workW + gx) * 4;
          px[p] = r;
          px[p + 1] = g;
          px[p + 2] = b;
          px[p + 3] = 255;
        }
      }
    }
  }

  // paint scaled to canvas
  offCtx.putImageData(img, 0, 0);

  octx.imageSmoothingEnabled = false;
  octx.clearRect(0, 0, outCanvas.width, outCanvas.height);
  octx.drawImage(offCanvas, 0, 0, outCanvas.width, outCanvas.height);

  setStatus(animOn ? "singing" : "ready");
}

function loop(now) {
  if (!animOn) return;
  const minDt = 1000 / 24;
  if (now - lastRender >= minDt) renderOnce(now);
  raf = requestAnimationFrame(loop);
}

function setAnim(on) {
  animOn = on;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (on) raf = requestAnimationFrame(loop);
  renderOnce(performance.now());
}

function clearCoeffs() {
  for (let i = 0; i < 64; i++) C[i] = 0;
  // a tiny DC to avoid total black
  C[idx(0, 0)] = 24;
  drawGrid();
  renderOnce(performance.now());
  updateAudio();
}

let presetIx = 0;
function applyPreset() {
  presetIx = (presetIx + 1) % 6;
  for (let i = 0; i < 64; i++) C[i] = 0;

  if (presetIx === 0) {
    C[idx(0, 0)] = 22;
    C[idx(0, 1)] = 120;
    C[idx(1, 0)] = 80;
  } else if (presetIx === 1) {
    C[idx(0, 0)] = 24;
    C[idx(2, 0)] = 170;
    C[idx(0, 2)] = -170;
    C[idx(1, 1)] = 90;
  } else if (presetIx === 2) {
    C[idx(0, 0)] = 24;
    for (let k = 1; k < 8; k++) C[idx(k, k)] = (k % 2 ? 1 : -1) * (170 - k * 14);
  } else if (presetIx === 3) {
    C[idx(0, 0)] = 26;
    for (let v = 1; v < 8; v++) C[idx(0, v)] = (v % 2 ? 1 : -1) * (190 - v * 18);
  } else if (presetIx === 4) {
    C[idx(0, 0)] = 22;
    C[idx(3, 0)] = 160;
    C[idx(0, 3)] = 160;
    C[idx(3, 3)] = -140;
    C[idx(1, 4)] = 120;
  } else {
    // noise with bias toward low freqs
    C[idx(0, 0)] = 20;
    for (let u = 0; u < 8; u++) {
      for (let v = 0; v < 8; v++) {
        const w = 1 / (1 + u + v);
        const r = (Math.random() * 2 - 1) * 220 * w;
        C[idx(u, v)] = Math.abs(r) < 12 ? 0 : r;
      }
    }
  }

  drawGrid();
  renderOnce(performance.now());
  updateAudio();
}

function boot() {
  setStatus("ready");
  crushVal.textContent = crushEl.value;
  driftVal.textContent = driftEl.value;

  clearCoeffs();
  setSel(0, 0);

  gridCanvas.addEventListener("contextmenu", (e) => e.preventDefault());
  gridCanvas.addEventListener("pointerdown", (ev) => {
    const c0 = pickCell(ev);
    if (!c0) return;
    setSel(c0.u, c0.v);
    const signMode = ev.shiftKey ? -1 : 0;
    tweakSelected(18, signMode);
    gridCanvas.setPointerCapture(ev.pointerId);
  });
  gridCanvas.addEventListener("pointermove", (ev) => {
    if (ev.buttons !== 1) return;
    const c0 = pickCell(ev);
    if (!c0) return;
    if (c0.u !== selU || c0.v !== selV) setSel(c0.u, c0.v);
  });

  gridCanvas.addEventListener(
    "wheel",
    (ev) => {
      ev.preventDefault();
      const c0 = pickCell(ev);
      if (c0) setSel(c0.u, c0.v);
      const signMode = ev.shiftKey ? -1 : 0;
      const d = ev.deltaY < 0 ? 10 : -10;
      tweakSelected(d, signMode);
    },
    { passive: false },
  );

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowUp") setSel(selU - 1, selV);
    else if (ev.key === "ArrowDown") setSel(selU + 1, selV);
    else if (ev.key === "ArrowLeft") setSel(selU, selV - 1);
    else if (ev.key === "ArrowRight") setSel(selU, selV + 1);
    else if (ev.key === " ") {
      ev.preventDefault();
      const signMode = ev.shiftKey ? -1 : 0;
      tweakSelected(14, signMode);
    } else if (ev.key === "Backspace") {
      C[idx(selU, selV)] = 0;
      drawGrid();
      renderOnce(performance.now());
      updateAudio();
    }
  });

  function onParams() {
    const drift = parseInt(driftEl.value, 10);
    setAnim(drift > 0);
    renderOnce(performance.now());
    updateAudio();
  }

  crushEl.addEventListener("input", onParams);
  driftEl.addEventListener("input", onParams);

  presetBtn.addEventListener("click", applyPreset);
  clearBtn.addEventListener("click", clearCoeffs);

  audioEl.addEventListener("change", async () => {
    if (audioEl.checked) {
      try {
        const a = ensureAudio();
        if (a.ctx.state !== "running") await a.ctx.resume();
        updateAudio();
      } catch {
        audioEl.checked = false;
        stopAudio();
      }
    } else {
      stopAudio();
    }
  });

  window.addEventListener("resize", () => {
    window.clearTimeout(boot._t);
    boot._t = window.setTimeout(resizeCanvases, 80);
  });

  resizeCanvases();
  applyPreset();
  setAnim(parseInt(driftEl.value, 10) > 0);
}

boot();

