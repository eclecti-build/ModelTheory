const $ = (id) => document.getElementById(id);

const canvas = $("view");
const ctx = canvas.getContext("2d", { alpha: false });
const DPR = Math.min(2, window.devicePixelRatio || 1);

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeEnergy(n, R, axioms) {
  let e = 0;

  if (axioms.reflexive) for (let i = 0; i < n; i++) e += R[i * n + i] ? 0 : 1;
  if (axioms.irreflexive) for (let i = 0; i < n; i++) e += R[i * n + i] ? 1 : 0;

  if (axioms.symmetric) {
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) e += R[i * n + j] === R[j * n + i] ? 0 : 1;
  }
  if (axioms.antisymmetric) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (i !== j && R[i * n + j] && R[j * n + i]) e += 1;
  }
  if (axioms.total) {
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) e += R[i * n + j] || R[j * n + i] ? 0 : 1;
  }
  if (axioms.serial) {
    for (let i = 0; i < n; i++) {
      let has = false;
      for (let j = 0; j < n; j++) if (R[i * n + j]) { has = true; break; }
      e += has ? 0 : 1;
    }
  }
  if (axioms.functional) {
    for (let i = 0; i < n; i++) {
      let out = 0;
      for (let j = 0; j < n; j++) out += R[i * n + j] ? 1 : 0;
      if (out > 1) e += out - 1;
    }
  }
  if (axioms.transitive) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (!R[i * n + j]) continue;
        for (let k = 0; k < n; k++) if (R[j * n + k] && !R[i * n + k]) e += 1;
      }
  }

  return e;
}

function mutate(n, R, flips, rand, densityTarget) {
  for (let t = 0; t < flips; t++) {
    const i = (rand() * n) | 0;
    const j = (rand() * n) | 0;
    const p = i * n + j;
    R[p] = R[p] ? 0 : 1;
  }
  if (densityTarget != null) {
    let ones = 0;
    for (let i = 0; i < n * n; i++) ones += R[i];
    const cur = ones / (n * n);
    const delta = cur - densityTarget;
    if (Math.abs(delta) > 0.07) {
      const adjust = Math.min(2 * n, Math.floor(Math.abs(delta) * n * n));
      for (let t = 0; t < adjust; t++) {
        const i = (rand() * n) | 0;
        const j = (rand() * n) | 0;
        const p = i * n + j;
        if (delta > 0) {
          if (R[p]) R[p] = 0;
        } else {
          if (!R[p]) R[p] = 1;
        }
      }
    }
  }
}

let W = 0;
let H = 0;

function resize() {
  const r = canvas.getBoundingClientRect();
  W = Math.max(1, Math.floor(r.width));
  H = Math.max(1, Math.floor(r.height));
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
addEventListener("resize", resize, { passive: true });
resize();

const controls = {
  n: $("n"),
  nOut: $("nOut"),
  effort: $("effort"),
  effortOut: $("effortOut"),
  density: $("density"),
  densityOut: $("densityOut"),
  randomize: $("randomize"),
  pause: $("pause"),
  energy: $("energy"),
  best: $("best"),
  sat: $("sat"),
  steps: $("steps"),
  note: $("note"),
  axioms: {
    reflexive: $("ax_reflexive"),
    irreflexive: $("ax_irreflexive"),
    symmetric: $("ax_symmetric"),
    antisymmetric: $("ax_antisymmetric"),
    transitive: $("ax_transitive"),
    total: $("ax_total"),
    functional: $("ax_functional"),
    serial: $("ax_serial"),
  },
};

function readAxioms() {
  return {
    reflexive: !!controls.axioms.reflexive.checked,
    irreflexive: !!controls.axioms.irreflexive.checked,
    symmetric: !!controls.axioms.symmetric.checked,
    antisymmetric: !!controls.axioms.antisymmetric.checked,
    transitive: !!controls.axioms.transitive.checked,
    total: !!controls.axioms.total.checked,
    functional: !!controls.axioms.functional.checked,
    serial: !!controls.axioms.serial.checked,
  };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

let paused = false;
let n = parseInt(controls.n.value, 10);
let effort = parseInt(controls.effort.value, 10);
let density = parseInt(controls.density.value, 10) / 100;
let seed = (Date.now() ^ 0x9e3779b9) >>> 0;

controls.nOut.textContent = String(n);
controls.effortOut.textContent = String(effort);
controls.densityOut.textContent = String(Math.round(density * 100));

let worker = null;
let engine = null;
let lastState = {
  n,
  R: new Uint8Array(n * n),
  energy: 0,
  bestEnergy: 0,
  steps: 0,
};

function makeWorker() {
  try {
    return new Worker("./worker.js", { type: "classic" });
  } catch {
    return null;
  }
}

worker = makeWorker();

function initEngine() {
  const rand = mulberry32(seed || 1);
  const R = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) R[i] = rand() < density ? 1 : 0;
  const axioms = readAxioms();
  const e = computeEnergy(n, R, axioms);
  engine = { n, rand, R, axioms, energy: e, bestEnergy: e, steps: 0 };
  lastState = { n, R: R.slice(), energy: e, bestEnergy: e, steps: 0 };
  updateUI();
}

function postInit(shake = false) {
  seed = ((seed + 0x9e3779b9) ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0;
  if (!worker) {
    initEngine();
    return;
  }
  worker.postMessage({
    type: "init",
    n,
    seed,
    density: density,
    axioms: readAxioms(),
    shake,
  });
}

function postSet({ shake = false } = {}) {
  if (!worker) {
    if (!engine || engine.n !== n) initEngine();
    engine.axioms = readAxioms();
    if (shake) {
      for (let i = 0; i < n * n; i++) engine.R[i] = engine.rand() < density ? 1 : 0;
    }
    engine.energy = computeEnergy(n, engine.R, engine.axioms);
    engine.bestEnergy = Math.min(engine.bestEnergy, engine.energy);
    lastState = {
      n,
      R: engine.R.slice(),
      energy: engine.energy,
      bestEnergy: engine.bestEnergy,
      steps: engine.steps,
    };
    updateUI();
    return;
  }
  worker.postMessage({
    type: "set",
    axioms: readAxioms(),
    density: density,
    effort,
    shake,
  });
}

function setNote(text) {
  controls.note.textContent = text || "";
}

function updateUI() {
  controls.energy.textContent = String(lastState.energy);
  controls.best.textContent = String(lastState.bestEnergy);
  controls.steps.textContent = String(lastState.steps);
  controls.sat.textContent = lastState.energy === 0 ? "yes" : "no";

  if (controls.axioms.reflexive.checked && controls.axioms.irreflexive.checked) {
    setNote("Reflexive and irreflexive conflict unless the universe is empty.");
  } else if (lastState.energy === 0) {
    setNote("Woven. Try adding one more axiom.");
  } else {
    setNote("");
  }
}

if (worker) {
  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type !== "state") return;
    if (msg.n !== n) return;
    lastState = {
      n: msg.n,
      R: msg.R ? new Uint8Array(msg.R) : lastState.R,
      energy: msg.energy | 0,
      bestEnergy: msg.bestEnergy | 0,
      steps: msg.steps | 0,
      bestR: msg.bestR ? new Uint8Array(msg.bestR) : lastState.bestR,
    };
    updateUI();
  };
} else {
  setNote("Worker unavailable. Running slower on the main thread.");
}

postInit();

controls.n.addEventListener(
  "input",
  () => {
    n = parseInt(controls.n.value, 10);
    controls.nOut.textContent = String(n);
  },
  { passive: true },
);

controls.n.addEventListener(
  "change",
  () => {
    n = parseInt(controls.n.value, 10);
    lastState = { n, R: new Uint8Array(n * n), energy: 0, bestEnergy: 0, steps: 0 };
    postInit();
  },
  { passive: true },
);

controls.effort.addEventListener(
  "input",
  () => {
    effort = parseInt(controls.effort.value, 10);
    controls.effortOut.textContent = String(effort);
    postSet();
  },
  { passive: true },
);

controls.density.addEventListener(
  "input",
  () => {
    density = clamp01(parseInt(controls.density.value, 10) / 100);
    controls.densityOut.textContent = String(Math.round(density * 100));
    postSet();
  },
  { passive: true },
);

for (const k of Object.keys(controls.axioms)) {
  controls.axioms[k].addEventListener(
    "change",
    () => {
      postSet();
    },
    { passive: true },
  );
}

controls.randomize.addEventListener(
  "click",
  () => {
    postSet({ shake: true });
  },
  { passive: true },
);

controls.pause.addEventListener(
  "click",
  () => {
    paused = !paused;
    controls.pause.textContent = paused ? "Run" : "Pause";
  },
  { passive: true },
);

function draw() {
  ctx.fillStyle = "#070812";
  ctx.fillRect(0, 0, W, H);

  const pad = 22;
  const usableW = W - pad * 2;
  const usableH = H - pad * 2;
  const leftW = Math.min(usableW * 0.55, usableW - 240);
  const rightW = usableW - leftW - 18;

  const matrixX = pad;
  const matrixY = pad;
  const matrixSize = Math.min(leftW, usableH);
  const graphX = matrixX + matrixSize + 18;
  const graphY = pad;
  const graphW = Math.max(1, rightW);
  const graphH = usableH;

  const nn = lastState.n || 2;
  const R = lastState.R || new Uint8Array(nn * nn);

  const cell = matrixSize / nn;

  ctx.save();
  ctx.translate(0.5, 0.5);

  ctx.fillStyle = "rgba(120, 170, 255, 0.08)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 1;
  ctx.fillRect(matrixX, matrixY, matrixSize, matrixSize);
  ctx.strokeRect(matrixX, matrixY, matrixSize, matrixSize);

  for (let i = 0; i < nn; i++) {
    for (let j = 0; j < nn; j++) {
      const v = R[i * nn + j] ? 1 : 0;
      if (!v) continue;
      ctx.fillStyle = "rgba(120, 170, 255, 0.85)";
      ctx.fillRect(
        matrixX + j * cell + 1,
        matrixY + i * cell + 1,
        Math.max(0, cell - 2),
        Math.max(0, cell - 2),
      );
    }
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  for (let i = 1; i < nn; i++) {
    ctx.beginPath();
    ctx.moveTo(matrixX, matrixY + i * cell);
    ctx.lineTo(matrixX + matrixSize, matrixY + i * cell);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(matrixX + i * cell, matrixY);
    ctx.lineTo(matrixX + i * cell, matrixY + matrixSize);
    ctx.stroke();
  }

  const nodes = [];
  const cx = graphX + graphW * 0.52;
  const cy = graphY + graphH * 0.5;
  const rad = Math.min(graphW, graphH) * 0.34;
  for (let i = 0; i < nn; i++) {
    const a = (i / nn) * Math.PI * 2 - Math.PI / 2;
    nodes.push({
      x: cx + Math.cos(a) * rad,
      y: cy + Math.sin(a) * rad,
    });
  }

  const ax = readAxioms();
  const violations = new Set();
  if (ax.reflexive) for (let i = 0; i < nn; i++) if (!R[i * nn + i]) violations.add(`d:${i}`);
  if (ax.irreflexive) for (let i = 0; i < nn; i++) if (R[i * nn + i]) violations.add(`d:${i}`);
  if (ax.symmetric) {
    for (let i = 0; i < nn; i++)
      for (let j = i + 1; j < nn; j++)
        if ((R[i * nn + j] ? 1 : 0) !== (R[j * nn + i] ? 1 : 0)) {
          violations.add(`p:${i},${j}`);
          violations.add(`p:${j},${i}`);
        }
  }
  if (ax.antisymmetric) {
    for (let i = 0; i < nn; i++)
      for (let j = 0; j < nn; j++)
        if (i !== j && R[i * nn + j] && R[j * nn + i]) {
          violations.add(`p:${i},${j}`);
          violations.add(`p:${j},${i}`);
        }
  }
  if (ax.total) {
    for (let i = 0; i < nn; i++)
      for (let j = i + 1; j < nn; j++)
        if (!R[i * nn + j] && !R[j * nn + i]) {
          violations.add(`p:${i},${j}`);
          violations.add(`p:${j},${i}`);
        }
  }
  if (ax.serial) {
    for (let i = 0; i < nn; i++) {
      let has = false;
      for (let j = 0; j < nn; j++) if (R[i * nn + j]) has = true;
      if (!has) violations.add(`row:${i}`);
    }
  }
  if (ax.functional) {
    for (let i = 0; i < nn; i++) {
      let out = 0;
      for (let j = 0; j < nn; j++) out += R[i * nn + j] ? 1 : 0;
      if (out > 1) violations.add(`row:${i}`);
    }
  }

  ctx.lineWidth = 1.25;
  for (let i = 0; i < nn; i++) {
    for (let j = 0; j < nn; j++) {
      if (!R[i * nn + j]) continue;
      const a = nodes[i];
      const b = nodes[j];
      const bad = violations.has(`p:${i},${j}`);
      ctx.strokeStyle = bad ? "rgba(255, 90, 90, 0.75)" : "rgba(255, 150, 210, 0.28)";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const k = i === j ? 0.22 : 0.14;
      const nx = (my - cy) * k;
      const ny = -(mx - cx) * k;
      ctx.quadraticCurveTo(mx + nx, my + ny, b.x, b.y);
      ctx.stroke();
    }
  }

  for (let i = 0; i < nn; i++) {
    const p = nodes[i];
    const bad = violations.has(`d:${i}`) || violations.has(`row:${i}`);
    ctx.fillStyle = bad ? "rgba(255, 90, 90, 0.95)" : "rgba(230, 238, 255, 0.92)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(7, 8, 18, 0.9)";
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), p.x, p.y + 0.5);
  }

  ctx.restore();

  ctx.fillStyle = "rgba(234, 240, 255, 0.6)";
  ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("R matrix", matrixX, matrixY + matrixSize + 10);
  ctx.fillText("graph view", graphX, graphY + graphH - 16);
}

let lastStepAt = 0;
function frame(t) {
  requestAnimationFrame(frame);
  draw();
  if (paused) return;

  const dt = t - lastStepAt;
  const interval = 42;
  if (dt < interval) return;
  lastStepAt = t;

  if (worker) {
    worker.postMessage({ type: "step", effort });
    return;
  }

  if (!engine || engine.n !== n) initEngine();
  const batch = 250 * effort;
  const flips = 1 + ((effort / 10) * 5) | 0;

  for (let it = 0; it < batch; it++) {
    const cand = engine.R.slice();
    mutate(n, cand, flips, engine.rand, density);
    const ce = computeEnergy(n, cand, engine.axioms);
    const accept =
      ce <= engine.energy ||
      engine.rand() < Math.exp((engine.energy - ce) / (1 + 0.65 * effort));
    if (accept) {
      engine.R = cand;
      engine.energy = ce;
      if (ce < engine.bestEnergy) engine.bestEnergy = ce;
    }
    engine.steps++;
    if (engine.energy === 0) break;
  }

  lastState = {
    n,
    R: engine.R.slice(),
    energy: engine.energy,
    bestEnergy: engine.bestEnergy,
    steps: engine.steps,
  };
  updateUI();
}
requestAnimationFrame(frame);

