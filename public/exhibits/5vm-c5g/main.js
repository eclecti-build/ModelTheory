const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

const elStatN = $("statN");
const elStatV = $("statV");
const elStatT = $("statT");

const elSize = /** @type {HTMLInputElement} */ ($("size"));
const elSizeVal = $("sizeVal");
const elReshuffle = /** @type {HTMLButtonElement} */ ($("reshuffle"));
const elPause = /** @type {HTMLButtonElement} */ ($("pause"));

const elAxIrreflexive = /** @type {HTMLInputElement} */ ($("axIrreflexive"));
const elAxSymmetric = /** @type {HTMLInputElement} */ ($("axSymmetric"));
const elAxNoIsolates = /** @type {HTMLInputElement} */ ($("axNoIsolates"));
const elAxBipartite = /** @type {HTMLInputElement} */ ($("axBipartite"));
const elAxPHasWitness = /** @type {HTMLInputElement} */ ($("axPHasWitness"));
const elAxTwoCycleFree = /** @type {HTMLInputElement} */ ($("axTwoCycleFree"));

const elShowEdges = /** @type {HTMLInputElement} */ ($("showEdges"));
const elShowLabels = /** @type {HTMLInputElement} */ ($("showLabels"));
const elSound = /** @type {HTMLInputElement} */ ($("sound"));

const elHelp = /** @type {HTMLButtonElement} */ ($("help"));
const elModal = $("modal");
const elClose = /** @type {HTMLButtonElement} */ ($("close"));
const elBackdrop = /** @type {HTMLButtonElement} */ ($("backdrop"));

const LS_KEY = "mt:exhibit:5vm-c5g:v1";

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function nowMs() {
  return performance.now();
}

function isReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** @typedef {{ irreflexive:boolean, symmetric:boolean, noIsolates:boolean, bipartite:boolean, pHasWitness:boolean, twoCycleFree:boolean }} Axioms */

/** @typedef {{ N:number, pBits:Uint8Array, rBits:Uint8Array, wpr:number, seed:number }} Structure */

function wordsPerRow(N) {
  return Math.ceil(N / 8);
}

function bitIndex(j) {
  return { byte: j >> 3, mask: 1 << (j & 7) };
}

function rGet(S, i, j) {
  const { byte, mask } = bitIndex(j);
  const off = i * S.wpr + byte;
  return (S.rBits[off] & mask) !== 0;
}

function rSet(S, i, j, v) {
  const { byte, mask } = bitIndex(j);
  const off = i * S.wpr + byte;
  if (v) S.rBits[off] |= mask;
  else S.rBits[off] &= ~mask;
}

function rFlip(S, i, j) {
  const { byte, mask } = bitIndex(j);
  const off = i * S.wpr + byte;
  S.rBits[off] ^= mask;
}

function pGet(S, i) {
  return S.pBits[i] === 1;
}

function pSet(S, i, v) {
  S.pBits[i] = v ? 1 : 0;
}

function pFlip(S, i) {
  S.pBits[i] = S.pBits[i] ? 0 : 1;
}

function serializeSettings() {
  const s = {
    N: Number(elSize.value),
    ax: {
      irreflexive: elAxIrreflexive.checked,
      symmetric: elAxSymmetric.checked,
      noIsolates: elAxNoIsolates.checked,
      bipartite: elAxBipartite.checked,
      pHasWitness: elAxPHasWitness.checked,
      twoCycleFree: elAxTwoCycleFree.checked,
    },
    showEdges: elShowEdges.checked,
    showLabels: elShowLabels.checked,
    sound: elSound.checked,
  };
  return s;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (!s || typeof s !== "object") return;
    if (typeof s.N === "number") elSize.value = String(Math.round(s.N));
    if (s.ax && typeof s.ax === "object") {
      if (typeof s.ax.irreflexive === "boolean") elAxIrreflexive.checked = s.ax.irreflexive;
      if (typeof s.ax.symmetric === "boolean") elAxSymmetric.checked = s.ax.symmetric;
      if (typeof s.ax.noIsolates === "boolean") elAxNoIsolates.checked = s.ax.noIsolates;
      if (typeof s.ax.bipartite === "boolean") elAxBipartite.checked = s.ax.bipartite;
      if (typeof s.ax.pHasWitness === "boolean") elAxPHasWitness.checked = s.ax.pHasWitness;
      if (typeof s.ax.twoCycleFree === "boolean") elAxTwoCycleFree.checked = s.ax.twoCycleFree;
    }
    if (typeof s.showEdges === "boolean") elShowEdges.checked = s.showEdges;
    if (typeof s.showLabels === "boolean") elShowLabels.checked = s.showLabels;
    if (typeof s.sound === "boolean") elSound.checked = s.sound;
  } catch {
    // ignore
  }
}

function saveSettings() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(serializeSettings()));
  } catch {
    // ignore
  }
}

function readAxioms() {
  /** @type {Axioms} */
  const ax = {
    irreflexive: elAxIrreflexive.checked,
    symmetric: elAxSymmetric.checked,
    noIsolates: elAxNoIsolates.checked,
    bipartite: elAxBipartite.checked,
    pHasWitness: elAxPHasWitness.checked,
    twoCycleFree: elAxTwoCycleFree.checked,
  };
  return ax;
}

function countViolations(S, ax) {
  const N = S.N;
  let v = 0;

  if (ax.irreflexive) {
    for (let i = 0; i < N; i++) if (rGet(S, i, i)) v++;
  }

  if (ax.symmetric) {
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        if (rGet(S, i, j) !== rGet(S, j, i)) v++;
      }
    }
  }

  if (ax.noIsolates) {
    for (let i = 0; i < N; i++) {
      let deg = 0;
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        if (rGet(S, i, j) || rGet(S, j, i)) deg++;
      }
      if (deg === 0) v++;
    }
  }

  if (ax.bipartite) {
    for (let i = 0; i < N; i++) {
      const pi = pGet(S, i);
      for (let j = 0; j < N; j++) {
        if (!rGet(S, i, j)) continue;
        if (pi === pGet(S, j)) v++;
      }
    }
  }

  if (ax.pHasWitness) {
    let any = false;
    for (let i = 0; i < N; i++) if (pGet(S, i)) any = true;
    if (!any) v++;
  }

  if (ax.twoCycleFree) {
    for (let i = 0; i < N; i++) {
      if (!pGet(S, i)) continue;
      for (let j = i + 1; j < N; j++) {
        if (!pGet(S, j)) continue;
        if (rGet(S, i, j) && rGet(S, j, i)) v++;
      }
    }
  }

  return v;
}

function cloneStructure(S) {
  /** @type {Structure} */
  const T = {
    N: S.N,
    wpr: S.wpr,
    seed: S.seed,
    pBits: new Uint8Array(S.pBits),
    rBits: new Uint8Array(S.rBits),
  };
  return T;
}

function makeStructure(N, seed) {
  const wpr = wordsPerRow(N);
  const rand = mulberry32(seed);
  /** @type {Structure} */
  const S = {
    N,
    wpr,
    seed,
    pBits: new Uint8Array(N),
    rBits: new Uint8Array(N * wpr),
  };

  for (let i = 0; i < N; i++) {
    S.pBits[i] = rand() < 0.5 ? 1 : 0;
  }

  const p = clamp01(0.08 + 0.18 * rand());
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      if (i === j) continue;
      if (rand() < p) rSet(S, i, j, true);
    }
  }

  return S;
}

function enforceHintedMove(S, ax, rand) {
  const N = S.N;
  // Try to pick a move that targets an obvious violation.
  if (ax.irreflexive) {
    for (let k = 0; k < 3; k++) {
      const i = (rand() * N) | 0;
      if (rGet(S, i, i)) return { type: "loopOff", i };
    }
  }

  if (ax.pHasWitness) {
    let any = false;
    for (let i = 0; i < N; i++) if (pGet(S, i)) any = true;
    if (!any) return { type: "makeWitness", i: (rand() * N) | 0 };
  }

  if (ax.symmetric) {
    for (let k = 0; k < 6; k++) {
      const i = (rand() * N) | 0;
      const j = (rand() * N) | 0;
      if (i === j) continue;
      if (rGet(S, i, j) !== rGet(S, j, i)) return { type: "symFix", i, j };
    }
  }

  if (ax.noIsolates) {
    for (let k = 0; k < 8; k++) {
      const i = (rand() * N) | 0;
      let deg = 0;
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        if (rGet(S, i, j) || rGet(S, j, i)) deg++;
      }
      if (deg === 0) {
        let j = (rand() * N) | 0;
        if (j === i) j = (j + 1) % N;
        return { type: "connect", i, j };
      }
    }
  }

  if (ax.bipartite) {
    for (let k = 0; k < 10; k++) {
      const i = (rand() * N) | 0;
      const j = (rand() * N) | 0;
      if (i === j) continue;
      if (rGet(S, i, j) && pGet(S, i) === pGet(S, j)) return { type: "bipFix", i, j };
    }
  }

  if (ax.twoCycleFree) {
    for (let k = 0; k < 10; k++) {
      const i = (rand() * N) | 0;
      const j = (rand() * N) | 0;
      if (i === j) continue;
      if (!pGet(S, i) || !pGet(S, j)) continue;
      if (rGet(S, i, j) && rGet(S, j, i)) return { type: "break2cycle", i, j };
    }
  }

  // Otherwise, explore.
  const t = rand();
  if (t < 0.72) {
    let i = (rand() * N) | 0;
    let j = (rand() * N) | 0;
    if (i === j) j = (j + 1) % N;
    return { type: "edgeFlip", i, j };
  }
  return { type: "pFlip", i: (rand() * N) | 0 };
}

function applyMove(S, ax, move, rand) {
  switch (move.type) {
    case "loopOff":
      rSet(S, move.i, move.i, false);
      break;
    case "makeWitness":
      pSet(S, move.i, true);
      break;
    case "symFix": {
      const v = rand() < 0.5 ? rGet(S, move.i, move.j) : rGet(S, move.j, move.i);
      rSet(S, move.i, move.j, v);
      rSet(S, move.j, move.i, v);
      break;
    }
    case "connect":
      rSet(S, move.i, move.j, true);
      if (ax.symmetric) rSet(S, move.j, move.i, true);
      break;
    case "bipFix": {
      // Either recolor one endpoint or remove the edge.
      if (rand() < 0.55) pFlip(S, rand() < 0.5 ? move.i : move.j);
      else rSet(S, move.i, move.j, false);
      if (ax.symmetric && rand() < 0.4) rSet(S, move.j, move.i, false);
      break;
    }
    case "break2cycle": {
      if (rand() < 0.5) rSet(S, move.i, move.j, false);
      else rSet(S, move.j, move.i, false);
      break;
    }
    case "edgeFlip":
      if (ax.symmetric) {
        const next = !rGet(S, move.i, move.j);
        rSet(S, move.i, move.j, next);
        rSet(S, move.j, move.i, next);
      } else {
        rFlip(S, move.i, move.j);
      }
      break;
    case "pFlip":
      pFlip(S, move.i);
      break;
    default:
      break;
  }
}

function openModal() {
  elModal.dataset.open = "true";
  elModal.setAttribute("aria-hidden", "false");
}

function closeModal() {
  elModal.dataset.open = "false";
  elModal.setAttribute("aria-hidden", "true");
}

function fitCanvas() {
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const r = canvas.getBoundingClientRect();
  const w = Math.max(2, Math.floor(r.width * dpr));
  const h = Math.max(2, Math.floor(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w: r.width, h: r.height };
}

function makeLayout(N, seed) {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const pos = new Float32Array(N * 2);
  const vel = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    pos[i * 2 + 0] = rand();
    pos[i * 2 + 1] = rand();
    vel[i * 2 + 0] = (rand() - 0.5) * 0.002;
    vel[i * 2 + 1] = (rand() - 0.5) * 0.002;
  }
  return { pos, vel };
}

function stepLayout(pos, vel, dt, S, ax, paused, w, h, temp) {
  if (paused) return;
  const N = S.N;
  const damp = 0.992 - 0.08 * clamp01(dt / 16.7);
  const jitter = (0.00012 + 0.00024 * temp) * (isReducedMotion() ? 0.25 : 1);

  // Mild repulsion and spring edges.
  for (let i = 0; i < N; i++) {
    let fx = 0;
    let fy = 0;
    const ix = pos[i * 2 + 0];
    const iy = pos[i * 2 + 1];

    for (let j = i + 1; j < N; j++) {
      const jx = pos[j * 2 + 0];
      const jy = pos[j * 2 + 1];
      let dx = ix - jx;
      let dy = iy - jy;
      const d2 = dx * dx + dy * dy + 0.00002;
      const inv = 1 / d2;
      const rep = 0.00001 * inv;
      fx += dx * rep;
      fy += dy * rep;
      vel[j * 2 + 0] -= dx * rep;
      vel[j * 2 + 1] -= dy * rep;

      // If there is an edge, pull together slightly.
      if (rGet(S, i, j) || rGet(S, j, i)) {
        const pull = 0.000018;
        vel[i * 2 + 0] -= dx * pull;
        vel[i * 2 + 1] -= dy * pull;
        vel[j * 2 + 0] += dx * pull;
        vel[j * 2 + 1] += dy * pull;
      }
    }

    vel[i * 2 + 0] += fx + (Math.random() - 0.5) * jitter;
    vel[i * 2 + 1] += fy + (Math.random() - 0.5) * jitter;
  }

  for (let i = 0; i < N; i++) {
    vel[i * 2 + 0] *= damp;
    vel[i * 2 + 1] *= damp;
    pos[i * 2 + 0] = clamp01(pos[i * 2 + 0] + vel[i * 2 + 0] * (dt / 16.7));
    pos[i * 2 + 1] = clamp01(pos[i * 2 + 1] + vel[i * 2 + 1] * (dt / 16.7));

    // Soft edges of world.
    if (pos[i * 2 + 0] < 0.02 || pos[i * 2 + 0] > 0.98) vel[i * 2 + 0] *= -0.7;
    if (pos[i * 2 + 1] < 0.02 || pos[i * 2 + 1] > 0.98) vel[i * 2 + 1] *= -0.7;
  }

  // If bipartite is on, nudge opposite colors apart a bit for legibility.
  if (ax.bipartite) {
    const k = 0.00005;
    for (let i = 0; i < N; i++) {
      const pi = pGet(S, i) ? 1 : 0;
      for (let j = i + 1; j < N; j++) {
        const pj = pGet(S, j) ? 1 : 0;
        if (pi === pj) continue;
        const dx = pos[i * 2 + 0] - pos[j * 2 + 0];
        const dy = pos[i * 2 + 1] - pos[j * 2 + 1];
        vel[i * 2 + 0] += dx * k;
        vel[i * 2 + 1] += dy * k;
        vel[j * 2 + 0] -= dx * k;
        vel[j * 2 + 1] -= dy * k;
      }
    }
  }
}

function draw(S, ax, pos, w, h, stats) {
  ctx.clearRect(0, 0, w, h);
  const N = S.N;

  const showEdges = elShowEdges.checked;
  const showLabels = elShowLabels.checked;

  const glow = 0.12 + 0.4 * clamp01(stats.temp * 0.9);
  const edgeAlpha = 0.08 + 0.22 * clamp01(stats.temp);

  if (showEdges) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(160, 200, 255, ${edgeAlpha})`;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x1 = pos[i * 2 + 0] * w;
      const y1 = pos[i * 2 + 1] * h;
      for (let j = 0; j < N; j++) {
        if (i === j) continue;
        if (!rGet(S, i, j)) continue;
        const x2 = pos[j * 2 + 0] * w;
        const y2 = pos[j * 2 + 1] * h;
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
      }
    }
    ctx.stroke();
  }

  for (let i = 0; i < N; i++) {
    const x = pos[i * 2 + 0] * w;
    const y = pos[i * 2 + 1] * h;
    const p = pGet(S, i);
    const base = p ? [124, 206, 255] : [255, 178, 230];
    const alpha = 0.78 + 0.18 * glow;
    ctx.fillStyle = `rgba(${base[0]},${base[1]},${base[2]},${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255,255,255,${0.18 + 0.25 * glow})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (showLabels) {
      ctx.font = `12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.fillStyle = `rgba(255,255,255,0.82)`;
      ctx.fillText(`a${i}`, x + 8, y - 8);
    }
  }

  // A small hint text at very low violations.
  if (stats.violations === 0) {
    ctx.font = `12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    ctx.fillStyle = `rgba(255,255,255,0.58)`;
    ctx.fillText(`model found`, 16, h - 18);
  }
}

class SoftAudio {
  constructor() {
    /** @type {AudioContext|null} */
    this.ac = null;
    this.g = null;
    this.osc = [];
    this.enabled = false;
    this.last = 0;
  }

  ensure() {
    if (this.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.g = this.ac.createGain();
    this.g.gain.value = 0;
    this.g.connect(this.ac.destination);

    const freqs = [110, 165, 220, 330];
    for (let i = 0; i < freqs.length; i++) {
      const o = this.ac.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      o.frequency.value = freqs[i];
      const gg = this.ac.createGain();
      gg.gain.value = 0.0;
      o.connect(gg);
      gg.connect(this.g);
      o.start();
      this.osc.push({ o, gg });
    }
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) this.fadeTo(0, 0.15);
  }

  fadeTo(target, secs) {
    if (!this.ac || !this.g) return;
    const t0 = this.ac.currentTime;
    this.g.gain.cancelScheduledValues(t0);
    this.g.gain.setValueAtTime(this.g.gain.value, t0);
    this.g.gain.linearRampToValueAtTime(target, t0 + secs);
  }

  update(stats) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ac || !this.g) return;

    const t = this.ac.currentTime;
    if (t - this.last < 0.03) return;
    this.last = t;

    const v = stats.violations;
    const temp = stats.temp;

    const amp = 0.015 + 0.045 * clamp01(temp) + 0.02 * clamp01(1 / (1 + v));
    this.fadeTo(amp, 0.08);

    const base = 96 + 40 * Math.tanh(temp * 1.5);
    const det = Math.min(18, v * 1.8);

    const chord = v === 0 ? [0, 4, 7, 12] : [0, 3, 6, 10];
    for (let i = 0; i < this.osc.length; i++) {
      const semi = chord[i] ?? 0;
      const f = base * Math.pow(2, semi / 12);
      this.osc[i].o.frequency.setTargetAtTime(f, t, 0.03);
      this.osc[i].o.detune.setTargetAtTime((i - 1.5) * det * 2, t, 0.03);
      const g = 0.18 / (1 + i * 0.25);
      this.osc[i].gg.gain.setTargetAtTime(g, t, 0.05);
    }
  }
}

loadSettings();

let paused = false;
let seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
let S = makeStructure(Number(elSize.value), seed);
let ax = readAxioms();
let layout = makeLayout(S.N, seed);

const audio = new SoftAudio();
audio.setEnabled(elSound.checked);

function rebuildFromUI() {
  seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  S = makeStructure(Number(elSize.value), seed);
  ax = readAxioms();
  layout = makeLayout(S.N, seed);
}

function updateSizeUI() {
  elSizeVal.textContent = String(elSize.value);
}

updateSizeUI();

function setPaused(v) {
  paused = v;
  elPause.setAttribute("aria-pressed", v ? "true" : "false");
  elPause.textContent = v ? "Resume" : "Pause";
}

setPaused(false);

let lastT = nowMs();
let temp = 1.0;
let violations = countViolations(S, ax);
let stagnation = 0;

function tick() {
  const t = nowMs();
  const dt = Math.min(50, Math.max(0, t - lastT));
  lastT = t;

  const { w, h } = fitCanvas();

  ax = readAxioms();
  violations = countViolations(S, ax);

  // Annealing schedule with a little reheating when stuck.
  const base = 0.03;
  const target = 1.0;
  const cool = paused ? 1 : Math.exp(-dt / 9500);
  temp = base + (temp - base) * cool;
  if (!paused && violations > 0) temp = Math.min(target, temp + 0.00025 * dt);
  if (stagnation > 220 && !paused) temp = Math.min(target, temp + 0.0008 * dt);

  if (!paused && !isReducedMotion()) {
    const rand = mulberry32((seed + ((t / 16.7) | 0)) >>> 0);
    const iters = 4 + ((S.N / 10) | 0);
    let improved = false;
    for (let k = 0; k < iters; k++) {
      const move = enforceHintedMove(S, ax, rand);
      const T = cloneStructure(S);
      applyMove(T, ax, move, rand);
      const v2 = countViolations(T, ax);
      const dv = v2 - violations;
      if (dv <= 0) {
        S = T;
        violations = v2;
        improved = improved || dv < 0;
      } else {
        const p = Math.exp(-dv / Math.max(0.0001, temp));
        if (rand() < p) {
          S = T;
          violations = v2;
        }
      }
    }
    stagnation = improved ? 0 : Math.min(9999, stagnation + 1);
  }

  stepLayout(layout.pos, layout.vel, dt, S, ax, paused, w, h, temp);

  const stats = { temp, violations };
  draw(S, ax, layout.pos, w, h, stats);
  audio.update(stats);

  elStatN.textContent = String(S.N);
  elStatV.textContent = String(violations);
  elStatT.textContent = temp.toFixed(2);

  requestAnimationFrame(tick);
}

// Events
window.addEventListener("resize", () => fitCanvas(), { passive: true });

elSize.addEventListener("input", () => {
  updateSizeUI();
});

elSize.addEventListener("change", () => {
  rebuildFromUI();
  saveSettings();
});

for (const el of [
  elAxIrreflexive,
  elAxSymmetric,
  elAxNoIsolates,
  elAxBipartite,
  elAxPHasWitness,
  elAxTwoCycleFree,
  elShowEdges,
  elShowLabels,
]) {
  el.addEventListener("change", () => {
    saveSettings();
  });
}

elReshuffle.addEventListener("click", () => {
  rebuildFromUI();
  saveSettings();
});

elPause.addEventListener("click", () => {
  setPaused(!paused);
});

elHelp.addEventListener("click", () => openModal());
elClose.addEventListener("click", () => closeModal());
elBackdrop.addEventListener("click", () => closeModal());
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModal();
});

// Sound needs a gesture in many browsers.
function enableAudioFromGesture() {
  audio.ensure();
  if (audio.ac && audio.ac.state === "suspended") audio.ac.resume().catch(() => {});
}

elSound.addEventListener("change", () => {
  if (elSound.checked) enableAudioFromGesture();
  audio.setEnabled(elSound.checked);
  saveSettings();
});

canvas.addEventListener(
  "pointerdown",
  () => {
    if (elSound.checked) enableAudioFromGesture();
  },
  { passive: true },
);

fitCanvas();
requestAnimationFrame(tick);

