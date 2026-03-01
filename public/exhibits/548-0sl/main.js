/* Harmonic Field
   SVG-driven motion + optional Web Audio, no Canvas 2D.
*/

const scene = document.getElementById("scene");
const underlay = document.getElementById("underlay");
const threads = document.getElementById("threads");
const cursorG = document.getElementById("cursor");
const cursorHalo = document.getElementById("cursorHalo");
const hintEl = document.getElementById("hint");
const audioBtn = document.getElementById("audioBtn");
const resetBtn = document.getElementById("resetBtn");

const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

const W = 1000;
const H = 700;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function toViewBoxPoint(clientX, clientY) {
  const rect = scene.getBoundingClientRect();
  const x = ((clientX - rect.left) / rect.width) * W;
  const y = ((clientY - rect.top) / rect.height) * H;
  return { x: clamp(x, 0, W), y: clamp(y, 0, H) };
}

function pathFromPoints(points, tension = 0.35) {
  if (points.length < 2) return "";
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;

    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = p1.y + (p2.y - p0.y) * tension;
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = p2.y - (p3.y - p1.y) * tension;

    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(
      2
    )}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

const palette = [
  { a: "#ff5c7a", b: "#ffb86b" },
  { a: "#5a6bff", b: "#a26bff" },
  { a: "#0aa7c2", b: "#5fe1b1" },
  { a: "#ff7a3d", b: "#ffd36e" },
  { a: "#6c3cff", b: "#24c6ff" },
  { a: "#17b890", b: "#ff6bcb" },
];

function makeStroke(i, alpha = 0.62) {
  const p = palette[i % palette.length];
  return {
    stroke: `url(#grad${i})`,
    "stroke-opacity": alpha,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    fill: "none",
  };
}

// Build per-thread gradients in defs by appending to the existing <defs>.
const defs = scene.querySelector("defs");
for (let i = 0; i < 18; i++) {
  const g = svgEl("linearGradient", {
    id: `grad${i}`,
    x1: "0",
    y1: "0",
    x2: "1",
    y2: "1",
  });
  const p = palette[i % palette.length];
  g.appendChild(svgEl("stop", { offset: "0%", "stop-color": p.a, "stop-opacity": "0.95" }));
  g.appendChild(svgEl("stop", { offset: "100%", "stop-color": p.b, "stop-opacity": "0.95" }));
  defs.appendChild(g);
}

// Field state.
const pointer = {
  x: W * 0.53,
  y: H * 0.46,
  vx: 0,
  vy: 0,
  down: false,
  energy: 0,
};

let lastT = performance.now();

// Underlay: a soft "lattice" of quiet dots. Drawn once.
function buildUnderlay() {
  underlay.replaceChildren();
  const cols = 22;
  const rows = 16;
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= cols; x++) {
      const px = (x / cols) * W;
      const py = (y / rows) * H;
      const jitter = ((x * 17 + y * 31) % 9) / 9;
      const r = 0.8 + jitter * 1.6;
      const c = svgEl("circle", {
        cx: px.toFixed(2),
        cy: py.toFixed(2),
        r: r.toFixed(2),
        fill: "rgba(18,18,18,0.10)",
      });
      underlay.appendChild(c);
    }
  }
}

buildUnderlay();

// Threads: ribbons that follow the pointer with different time constants and harmonic offsets.
const THREADS = 18;
const SEGMENTS = 22;

const threadState = Array.from({ length: THREADS }, (_, i) => {
  const pts = Array.from({ length: SEGMENTS }, () => ({ x: pointer.x, y: pointer.y }));
  const path = svgEl("path", {
    ...makeStroke(i, 0.68),
    "stroke-width": (1.25 + (i % 6) * 0.35).toFixed(2),
  });
  threads.appendChild(path);
  return {
    i,
    pts,
    path,
    phase: (i / THREADS) * Math.PI * 2,
    drift: 0,
    hueSpin: 0,
  };
});

function setCursor(x, y) {
  cursorG.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
}

setCursor(pointer.x, pointer.y);

function tick(now) {
  const dt = clamp((now - lastT) / 1000, 0.0, 0.05);
  lastT = now;

  // Ease energy down.
  pointer.energy = lerp(pointer.energy, pointer.down ? 1 : 0, 1 - Math.pow(0.0008, dt));

  // Pointer speed feeds shimmer.
  const speed = Math.hypot(pointer.vx, pointer.vy);
  const shimmer = smoothstep(0, 900, speed);

  cursorHalo.setAttribute("opacity", (0.22 + pointer.energy * 0.36 + shimmer * 0.22).toFixed(3));
  cursorHalo.setAttribute("r", (52 + pointer.energy * 24 + shimmer * 18).toFixed(2));

  // Animate gradient directions a little.
  for (let i = 0; i < THREADS; i++) {
    const g = defs.querySelector(`#grad${i}`);
    if (!g) continue;
    const a = now * 0.0001 + i * 0.4;
    const x2 = 0.5 + Math.cos(a) * 0.5;
    const y2 = 0.5 + Math.sin(a * 0.9) * 0.5;
    g.setAttribute("x2", x2.toFixed(3));
    g.setAttribute("y2", y2.toFixed(3));
  }

  for (const t of threadState) {
    const k = (t.i + 3) / (THREADS + 3);
    const lag = lerp(0.045, 0.20, k);
    const spring = 1 - Math.pow(0.001, dt / lag);

    t.drift += dt * (0.25 + k * 0.8);
    const r = lerp(10, 140, k) * (0.75 + pointer.energy * 0.55);
    const hx = Math.cos(t.phase + t.drift * (1.4 + k * 2.2)) * r;
    const hy = Math.sin(t.phase * 1.13 + t.drift * (1.2 + k * 1.8)) * r;

    const targetX = clamp(pointer.x + hx, 0, W);
    const targetY = clamp(pointer.y + hy, 0, H);

    // Head follows pointer, rest follows previous segment.
    const pts = t.pts;
    pts[0].x = lerp(pts[0].x, targetX, spring);
    pts[0].y = lerp(pts[0].y, targetY, spring);

    for (let s = 1; s < SEGMENTS; s++) {
      const pull = lerp(0.20, 0.40, pointer.energy) * lerp(0.55, 0.95, shimmer);
      pts[s].x = lerp(pts[s].x, pts[s - 1].x, spring * pull);
      pts[s].y = lerp(pts[s].y, pts[s - 1].y, spring * pull);
    }

    t.path.setAttribute("d", pathFromPoints(pts, 0.22 + (1 - k) * 0.14));
    t.path.setAttribute("stroke-opacity", (0.22 + 0.52 * pointer.energy + 0.35 * shimmer).toFixed(3));
  }

  setCursor(pointer.x, pointer.y);

  if (!prefersReducedMotion) requestAnimationFrame(tick);
}

if (!prefersReducedMotion) requestAnimationFrame(tick);
else {
  hintEl.textContent = "Reduced motion is on. The field is paused, but you can still start sound.";
}

// Pointer interaction.
let lastMove = performance.now();
function handleMove(e) {
  const t = performance.now();
  const p = "touches" in e && e.touches?.[0] ? e.touches[0] : e;
  const { x, y } = toViewBoxPoint(p.clientX, p.clientY);

  const dt = clamp((t - lastMove) / 1000, 0.001, 0.05);
  lastMove = t;
  pointer.vx = (x - pointer.x) / dt;
  pointer.vy = (y - pointer.y) / dt;
  pointer.x = x;
  pointer.y = y;
  updateAudioFromPointer();
}

function handleDown(e) {
  pointer.down = true;
  handleMove(e);
  updateAudioFromPointer(true);
}

function handleUp() {
  pointer.down = false;
  updateAudioFromPointer();
}

scene.addEventListener("pointermove", handleMove, { passive: true });
scene.addEventListener("pointerdown", handleDown, { passive: true });
window.addEventListener("pointerup", handleUp, { passive: true });
scene.addEventListener("touchmove", handleMove, { passive: true });
scene.addEventListener("touchstart", handleDown, { passive: true });
window.addEventListener("touchend", handleUp, { passive: true });

resetBtn.addEventListener("click", () => {
  pointer.x = W * 0.53;
  pointer.y = H * 0.46;
  pointer.vx = 0;
  pointer.vy = 0;
  pointer.down = false;
  pointer.energy = 0;
  updateAudioFromPointer();
});

// Audio
let audio = null;

function createAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0.0001;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  filter.Q.value = 0.7;

  // A gentle feedback delay for space.
  const delay = ctx.createDelay(0.9);
  delay.delayTime.value = 0.19;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.26;
  const wet = ctx.createGain();
  wet.gain.value = 0.24;
  const dry = ctx.createGain();
  dry.gain.value = 0.86;

  filter.connect(dry);
  filter.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  dry.connect(master);
  wet.connect(master);
  master.connect(ctx.destination);

  const ratios = [1, 9 / 8, 5 / 4, 3 / 2, 15 / 8, 2];
  const voices = ratios.map((ratio, i) => {
    const osc = ctx.createOscillator();
    osc.type = i % 3 === 0 ? "triangle" : "sine";
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    osc.connect(gain);
    gain.connect(filter);
    osc.start();
    return { osc, gain, ratio, i };
  });

  return { ctx, master, filter, delay, feedback, wet, dry, voices, startedAt: performance.now() };
}

function updateAudioFromPointer(isDownEdge = false) {
  if (!audio) return;
  const { ctx, master, filter, voices } = audio;

  const nx = pointer.x / W;
  const ny = pointer.y / H;
  const speed = Math.hypot(pointer.vx, pointer.vy);
  const motion = smoothstep(0, 1100, speed);

  const base = 80 + 420 * (1 - ny);
  const detune = (nx - 0.5) * 18;

  const targetMaster = 0.02 + pointer.energy * 0.06 + motion * 0.05;
  master.gain.setTargetAtTime(targetMaster, ctx.currentTime, 0.03);

  const cutoff = 700 + 3300 * (pointer.energy * 0.8 + motion * 0.65);
  filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.05);
  filter.Q.setTargetAtTime(0.65 + motion * 0.9, ctx.currentTime, 0.08);

  for (const v of voices) {
    const spread = (v.i - (voices.length - 1) / 2) / voices.length;
    const glide = 0.03 + v.i * 0.006;
    const f = base * v.ratio * (1 + spread * 0.013);
    v.osc.frequency.setTargetAtTime(f, ctx.currentTime, glide);
    v.osc.detune.setTargetAtTime(detune * 10, ctx.currentTime, 0.08);

    const w = 1 - Math.abs(spread) * 0.95;
    const a = (0.002 + pointer.energy * 0.018 + motion * 0.010) * w;
    v.gain.gain.setTargetAtTime(a, ctx.currentTime, 0.05);
    if (isDownEdge) v.gain.gain.setTargetAtTime(a * 1.35, ctx.currentTime, 0.01);
  }
}

async function startAudio() {
  if (audio?.ctx?.state === "running") return;
  if (!audio) audio = createAudio();
  if (!audio) {
    audioBtn.textContent = "No audio support";
    hintEl.textContent = "Audio is not available in this browser. The visuals still work.";
    return;
  }

  try {
    await audio.ctx.resume();
    audioBtn.textContent = "Sound on";
    hintEl.textContent = "Sound is on. Drag to push energy into the field.";
    updateAudioFromPointer();
  } catch {
    audioBtn.textContent = "Start sound";
    hintEl.textContent = "Sound is blocked. Try clicking the button again.";
  }
}

audioBtn.addEventListener("click", startAudio);

// Also allow a first interaction on the scene to start sound, without breaking if blocked.
scene.addEventListener(
  "pointerdown",
  () => {
    if (audioBtn.textContent === "Start sound") startAudio();
  },
  { passive: true }
);

// Initial hint tune-up for touch screens.
if (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) {
  hintEl.textContent = "Drag your finger to shape the field. Tap to excite it.";
}
