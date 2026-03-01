const NS = "http://www.w3.org/2000/svg";

const STORAGE_KEY = "sa5-3dk:syllable-garden:v1";

const field = document.getElementById("field");
const seedsLayer = document.getElementById("seeds");
const breezeLayer = document.getElementById("breeze");
const turb = document.getElementById("turb");

const soundBtn = document.getElementById("soundBtn");
const clearBtn = document.getElementById("clearBtn");

const state = {
  soundEnabled: true,
  audio: /** @type {AudioContext | null} */ (null),
  master: /** @type {GainNode | null} */ (null),
  seeds: /** @type {Array<Seed>} */ ([]),
  pointer: {
    x: 500,
    y: 350,
    vx: 0,
    vy: 0,
    down: false,
    t: performance.now(),
  },
  wind: {
    x: 0,
    y: 0,
  },
  clock0: performance.now(),
  raf: 0,
};

/**
 * @typedef {object} Seed
 * @property {string} id
 * @property {number} x
 * @property {number} y
 * @property {string} syl
 * @property {number} hue
 * @property {number} note
 * @property {number} born
 * @property {SVGGElement} el
 */

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function now() {
  return performance.now();
}

function pick(arr, r) {
  return arr[Math.floor(clamp(r, 0, 0.999999) * arr.length)];
}

function makeId() {
  const a = Math.floor(Math.random() * 1e9).toString(16);
  const b = Math.floor(now()).toString(16);
  return `${a}-${b}`;
}

function makeSyllable(r1, r2, r3) {
  const onsets = ["b", "d", "g", "k", "l", "m", "n", "p", "r", "s", "t", "v", "z", "sh", "th", "ch"];
  const nuclei = ["a", "e", "i", "o", "u", "ai", "ea", "ou", "oo", "ia", "oa", "ui"];
  const codas = ["", "", "", "n", "m", "s", "t", "l", "r", "sh"];

  const onset = pick(onsets, r1);
  const nuc = pick(nuclei, r2);
  const coda = pick(codas, r3);

  const syl = `${onset}${nuc}${coda}`;
  return syl.length > 6 ? syl.slice(0, 6) : syl;
}

function svgEl(name) {
  return document.createElementNS(NS, name);
}

function setAttrs(el, attrs) {
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
}

function saveGarden() {
  const payload = state.seeds.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    syl: s.syl,
    hue: s.hue,
    note: s.note,
    born: s.born,
  }));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

function loadGarden() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return;
    for (const s of arr) {
      if (!s || typeof s !== "object") continue;
      if (typeof s.x !== "number" || typeof s.y !== "number") continue;
      if (typeof s.syl !== "string") continue;
      const id = typeof s.id === "string" ? s.id : makeId();
      const hue = typeof s.hue === "number" ? s.hue : 240;
      const note = typeof s.note === "number" ? s.note : 0;
      const born = typeof s.born === "number" ? s.born : now();
      const seed = createSeed({ id, x: s.x, y: s.y, syl: s.syl, hue, note, born }, false);
      state.seeds.push(seed);
    }
  } catch {
    // ignore
  }
}

function clearGarden() {
  state.seeds.splice(0, state.seeds.length);
  while (seedsLayer.firstChild) seedsLayer.removeChild(seedsLayer.firstChild);
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

function ensureAudio() {
  if (!state.soundEnabled) return null;
  if (state.audio) return state.audio;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  const audio = new Ctx();
  const master = audio.createGain();
  master.gain.value = 0.62;
  master.connect(audio.destination);
  state.audio = audio;
  state.master = master;
  return audio;
}

function setSoundEnabled(enabled) {
  state.soundEnabled = enabled;
  if (!enabled && state.master) state.master.gain.value = 0.0;
  if (enabled && state.master) state.master.gain.value = 0.62;

  soundBtn.setAttribute("aria-pressed", enabled ? "true" : "false");
  soundBtn.textContent = enabled ? "Sound on" : "Sound off";
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function playSeedTone(seed) {
  const audio = ensureAudio();
  if (!audio || !state.master || !state.soundEnabled) return;

  if (audio.state === "suspended") {
    audio.resume().catch(() => {});
  }

  const t0 = audio.currentTime;
  const dur = 0.55;
  const hz = midiToHz(seed.note);

  const osc = audio.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz, t0);
  osc.frequency.exponentialRampToValueAtTime(hz * 1.01, t0 + dur);

  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1600, t0);
  filter.frequency.exponentialRampToValueAtTime(420, t0 + dur);
  filter.Q.setValueAtTime(0.7, t0);

  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.28, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  const pan = audio.createStereoPanner ? audio.createStereoPanner() : null;
  const panVal = clamp((seed.x - 500) / 560, -0.85, 0.85);
  if (pan) pan.pan.setValueAtTime(panVal, t0);

  osc.connect(filter);
  filter.connect(g);
  if (pan) {
    g.connect(pan);
    pan.connect(state.master);
  } else {
    g.connect(state.master);
  }

  osc.start(t0);
  osc.stop(t0 + dur + 0.04);
}

function pickNote(id, x, y) {
  const base = 57; // A3
  const scale = [0, 2, 3, 5, 7, 10, 12, 14]; // soft minor-ish
  const r = hash01(id) * 0.7 + (x / 1000) * 0.2 + (y / 700) * 0.1;
  const step = Math.floor(clamp(r, 0, 0.99999) * scale.length);
  const octave = Math.floor(hash01(id + ":o") * 3);
  return base + scale[step] + octave * 12;
}

function createSeed(data, save = true) {
  const g = /** @type {SVGGElement} */ (svgEl("g"));
  g.classList.add("seed");
  g.dataset.id = data.id;

  const halo = svgEl("circle");
  setAttrs(halo, {
    cx: 0,
    cy: 0,
    r: 38,
    fill: "url(#seedGlow)",
    opacity: 0.92,
  });

  const core = svgEl("circle");
  setAttrs(core, {
    cx: 0,
    cy: 0,
    r: 12,
    fill: `hsla(${data.hue}, 92%, 62%, 0.92)`,
    opacity: 0.95,
  });

  const ring = svgEl("circle");
  setAttrs(ring, {
    cx: 0,
    cy: 0,
    r: 19,
    fill: "none",
    stroke: `hsla(${data.hue}, 80%, 55%, 0.52)`,
    "stroke-width": 2.2,
    opacity: 0.85,
  });

  const txt = svgEl("text");
  txt.textContent = data.syl;
  setAttrs(txt, {
    x: 0,
    y: 5,
    "text-anchor": "middle",
    "font-size": 18,
    "font-weight": 650,
    "letter-spacing": "0.4",
    fill: "rgba(33, 24, 50, 0.86)",
  });

  g.appendChild(halo);
  g.appendChild(ring);
  g.appendChild(core);
  g.appendChild(txt);

  const seed = /** @type {Seed} */ ({
    id: data.id,
    x: data.x,
    y: data.y,
    syl: data.syl,
    hue: data.hue,
    note: data.note,
    born: data.born,
    el: g,
  });

  g.addEventListener("pointerenter", () => {
    if (!state.pointer.down) return;
    playSeedTone(seed);
  });

  g.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    playSeedTone(seed);
    nudgeSeed(seed, 14);
  });

  seedsLayer.appendChild(g);

  if (save) saveGarden();
  return seed;
}

function nudgeSeed(seed, amt) {
  const r = hash01(seed.id + ":n");
  const a = (r * Math.PI * 2 + now() * 0.001) % (Math.PI * 2);
  seed.x = clamp(seed.x + Math.cos(a) * amt, 64, 936);
  seed.y = clamp(seed.y + Math.sin(a) * amt, 64, 636);
  saveGarden();
}

function toFieldPoint(clientX, clientY) {
  const pt = field.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const m = field.getScreenCTM();
  if (!m) return { x: 500, y: 350 };
  const p = pt.matrixTransform(m.inverse());
  return { x: clamp(p.x, 0, 1000), y: clamp(p.y, 0, 700) };
}

function plantAt(x, y) {
  const id = makeId();
  const r1 = Math.random();
  const r2 = hash01(id + ":b");
  const r3 = Math.random();
  const syl = makeSyllable(r1, r2, r3);
  const hue = Math.floor(lerp(18, 318, hash01(id + ":h")));
  const note = pickNote(id, x, y);
  const born = now();

  const seed = createSeed({ id, x, y, syl, hue, note, born }, true);
  state.seeds.push(seed);
  playSeedTone(seed);
}

function setBreeze(t) {
  const n = 14;
  const cx = 500 + state.wind.x * 70;
  const cy = 350 + state.wind.y * 50;
  const amp = 180 + (Math.abs(state.wind.x) + Math.abs(state.wind.y)) * 110;

  while (breezeLayer.childNodes.length > n) breezeLayer.removeChild(breezeLayer.lastChild);
  while (breezeLayer.childNodes.length < n) {
    const p = svgEl("path");
    p.classList.add("breeze");
    breezeLayer.appendChild(p);
  }

  const paths = Array.from(breezeLayer.childNodes);
  for (let i = 0; i < paths.length; i++) {
    const p = /** @type {SVGPathElement} */ (paths[i]);
    const r = hash01(`breeze:${i}`);
    const phase = t * 0.00055 + r * 6.0;
    const w = lerp(0.7, 1.4, r);

    const x0 = cx + Math.cos(phase * 0.9) * amp * 0.35;
    const y0 = cy + Math.sin(phase * 1.1) * amp * 0.22;
    const x1 = cx + Math.cos(phase * 1.3 + 1.8) * amp * 0.62;
    const y1 = cy + Math.sin(phase * 1.0 + 0.8) * amp * 0.45;
    const x2 = cx + Math.cos(phase * 0.7 + 3.0) * amp * 0.9;
    const y2 = cy + Math.sin(phase * 0.8 + 2.2) * amp * 0.55;

    p.setAttribute("d", `M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${x1.toFixed(1)} ${y1.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", `rgba(120, 96, 180, ${0.08 + r * 0.05})`);
    p.setAttribute("stroke-width", (1.6 * w).toFixed(2));
    p.setAttribute("stroke-linecap", "round");
  }
}

function animate() {
  const t = now();
  const dt = Math.min(48, t - state.pointer.t);
  state.pointer.t = t;

  const windTargetX = clamp(state.pointer.vx * 0.003, -1, 1);
  const windTargetY = clamp(state.pointer.vy * 0.003, -1, 1);
  state.wind.x = lerp(state.wind.x, windTargetX, 0.06);
  state.wind.y = lerp(state.wind.y, windTargetY, 0.06);

  const freq = 0.006 + Math.abs(state.wind.x) * 0.004 + Math.abs(state.wind.y) * 0.003;
  turb.setAttribute("baseFrequency", freq.toFixed(4));

  setBreeze(t);

  for (const s of state.seeds) {
    const age = (t - s.born) * 0.001;
    const r = hash01(s.id);
    const sway = Math.sin(age * (0.8 + r * 0.8) + r * 9.0) * (6 + r * 7);
    const bob = Math.cos(age * (0.9 + r * 1.0) + r * 5.0) * (5 + r * 10);
    const drift = (Math.sin(age * 0.3 + r * 10) + Math.cos(age * 0.27 + r * 3)) * 0.5;

    const wx = state.wind.x * (16 + r * 18);
    const wy = state.wind.y * (12 + r * 15);

    const x = clamp(s.x + wx + sway + drift * 7, 44, 956);
    const y = clamp(s.y + wy + bob, 44, 656);

    const rot = (sway * 0.25 + state.wind.x * 14) * (0.7 + r * 0.7);
    const sc = 1 + Math.sin(age * 1.4 + r * 20) * 0.03;

    s.el.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${sc.toFixed(3)})`);
  }

  state.pointer.vx *= Math.pow(0.12, dt / 1000);
  state.pointer.vy *= Math.pow(0.12, dt / 1000);

  state.raf = requestAnimationFrame(animate);
}

function wireInput() {
  field.addEventListener(
    "pointerdown",
    (e) => {
      state.pointer.down = true;
      field.setPointerCapture(e.pointerId);
      const p = toFieldPoint(e.clientX, e.clientY);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      ensureAudio();
      plantAt(p.x, p.y);
    },
    { passive: false },
  );

  field.addEventListener(
    "pointermove",
    (e) => {
      const p = toFieldPoint(e.clientX, e.clientY);
      const dx = p.x - state.pointer.x;
      const dy = p.y - state.pointer.y;
      state.pointer.vx += dx;
      state.pointer.vy += dy;
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      if (state.pointer.down && (Math.abs(dx) + Math.abs(dy) > 24)) {
        const every = 3;
        const k = state.seeds.length;
        if (k % every === 0) {
          plantAt(p.x, p.y);
        }
      }
    },
    { passive: true },
  );

  field.addEventListener(
    "pointerup",
    (e) => {
      state.pointer.down = false;
      try {
        field.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    { passive: true },
  );

  soundBtn.addEventListener("click", () => {
    setSoundEnabled(!state.soundEnabled);
    if (state.soundEnabled) ensureAudio();
  });

  clearBtn.addEventListener("click", () => {
    clearGarden();
  });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "m") {
      setSoundEnabled(!state.soundEnabled);
      if (state.soundEnabled) ensureAudio();
    }
    if (k === "c") {
      clearGarden();
    }
    if (k === " " || k === "enter") {
      ensureAudio();
      plantAt(500, 350);
    }
  });
}

function boot() {
  setSoundEnabled(true);
  loadGarden();
  wireInput();
  animate();
}

boot();

