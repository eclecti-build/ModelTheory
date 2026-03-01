const $ = (sel) => document.querySelector(sel);

const elFormula = $("#formula");
const elEval = $("#eval");
const elRand = $("#rand");
const elFindTrue = $("#findTrue");
const elFindFalse = $("#findFalse");
const elMute = $("#mute");

const elN = $("#n");
const elEdgeP = $("#edgeP");
const elPredP = $("#predP");
const elNLabel = $("#nLabel");
const elEdgePLabel = $("#edgePLabel");
const elPredPLabel = $("#predPLabel");

const elToggleEdit = $("#toggleEdit");
const elClear = $("#clear");
const elExamples = $("#examples");

const elStatusLine = $("#statusLine");
const elStatusSub = $("#statusSub");
const elTruthPill = $("#truthPill");
const elWitnessPill = $("#witnessPill");

const elMatrix = $("#matrix");
const elProw = $("#prow");
const canvas = $("#c");
const ctx = canvas.getContext("2d", { alpha: false });

const worker = new Worker("./checker-worker.js", { type: "classic" });

let editing = false;
let n = Number(elN.value) | 0;
let E = [];
let P = [];
let lastCert = {};
let lastValue = null;

const EXAMPLES = [
  {
    name: "No fixed points",
    f: "forall x. !E(x,x)",
  },
  {
    name: "Has a 3-cycle",
    f: "exists x,y,z. (E(x,y) & E(y,z) & E(z,x) & !(x=y) & !(y=z) & !(x=z))",
  },
  {
    name: "Every node points to a P node",
    f: "forall x. exists y. (E(x,y) & P(y))",
  },
  {
    name: "P is nonempty and closed under successors",
    f: "exists x. P(x) & forall x,y. ((P(x) & E(x,y)) -> P(y))",
  },
];

let exampleIdx = 0;

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function dpr() {
  return Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
}

function resize() {
  const r = canvas.getBoundingClientRect();
  const s = dpr();
  canvas.width = Math.max(1, Math.floor(r.width * s));
  canvas.height = Math.max(1, Math.floor(r.height * s));
}

window.addEventListener("resize", () => {
  resize();
  draw();
});

function idx(i, j) {
  return i * n + j;
}

function setStatus(main, sub = "") {
  elStatusLine.textContent = main;
  elStatusSub.textContent = sub;
}

function setPills(val, cert) {
  lastValue = val;
  lastCert = cert || {};

  if (val === true) {
    elTruthPill.textContent = "True";
    elTruthPill.style.borderColor = "rgba(176,255,184,0.28)";
    elTruthPill.style.background = "rgba(176,255,184,0.12)";
  } else if (val === false) {
    elTruthPill.textContent = "False";
    elTruthPill.style.borderColor = "rgba(255,140,140,0.28)";
    elTruthPill.style.background = "rgba(255,140,140,0.10)";
  } else {
    elTruthPill.textContent = "-";
    elTruthPill.style.borderColor = "rgba(255,255,255,0.10)";
    elTruthPill.style.background = "rgba(0,0,0,0.35)";
  }

  const keys = Object.keys(lastCert || {}).sort();
  if (!keys.length) {
    elWitnessPill.textContent = "No assignment to show.";
    return;
  }
  const parts = keys.map((k) => `${k}=${lastCert[k]}`);
  elWitnessPill.textContent = `Assignment: ${parts.join(" ")}`;
}

function initStructure() {
  E = new Array(n * n).fill(0);
  P = new Array(n).fill(0);
}

function randomizeStructure() {
  const edgeP = Number(elEdgeP.value) | 0;
  const predP = Number(elPredP.value) | 0;
  for (let i = 0; i < n * n; i++) E[i] = Math.random() * 100 < edgeP ? 1 : 0;
  for (let i = 0; i < n; i++) P[i] = Math.random() * 100 < predP ? 1 : 0;
}

function structure() {
  return { n, E: E.slice(), P: P.slice() };
}

function rebuildMatrix() {
  elMatrix.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  elMatrix.innerHTML = "";
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cell" + (i === j ? " diag" : "");
      b.dataset.i = String(i);
      b.dataset.j = String(j);
      b.setAttribute("aria-label", `E(${i},${j})`);
      b.addEventListener("click", () => {
        if (!editing) return;
        const ii = Number(b.dataset.i) | 0;
        const jj = Number(b.dataset.j) | 0;
        E[idx(ii, jj)] = E[idx(ii, jj)] ? 0 : 1;
        syncMatrix();
        draw();
      });
      elMatrix.appendChild(b);
    }
  }

  elProw.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  elProw.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pbit";
    b.dataset.i = String(i);
    b.setAttribute("aria-label", `P(${i})`);
    b.addEventListener("click", () => {
      if (!editing) return;
      const ii = Number(b.dataset.i) | 0;
      P[ii] = P[ii] ? 0 : 1;
      syncMatrix();
      draw();
    });
    elProw.appendChild(b);
  }

  syncMatrix();
}

function syncMatrix() {
  const cells = elMatrix.querySelectorAll(".cell");
  for (const c of cells) {
    const ii = Number(c.dataset.i) | 0;
    const jj = Number(c.dataset.j) | 0;
    const on = !!E[idx(ii, jj)];
    c.classList.toggle("on", on);
    c.disabled = !editing;
  }
  const pbits = elProw.querySelectorAll(".pbit");
  for (const b of pbits) {
    const ii = Number(b.dataset.i) | 0;
    b.classList.toggle("on", !!P[ii]);
    b.disabled = !editing;
  }
  elToggleEdit.textContent = editing ? "Done" : "Edit matrix";
}

function colorsForVars(cert) {
  const keys = Object.keys(cert || {}).sort();
  const map = new Map();
  const n = Math.max(1, keys.length);
  for (let i = 0; i < keys.length; i++) {
    const t = i / n;
    const h = (200 + 160 * t) % 360;
    map.set(keys[i], `hsl(${h} 85% 65% / 0.95)`);
  }
  return map;
}

function draw() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = "#05060b";
  ctx.fillRect(0, 0, w, h);

  const s = dpr();
  ctx.save();
  ctx.scale(s, s);
  const cssW = w / s;
  const cssH = h / s;

  const cx = cssW / 2;
  const cy = cssH / 2;
  const r = Math.min(cssW, cssH) * 0.33;

  const pos = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pos.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.globalAlpha = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!E[idx(i, j)]) continue;
      const a = pos[i];
      const b = pos[j];

      if (i === j) {
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(a.x, a.y - 10, 12, 0.2, Math.PI * 1.8);
        ctx.stroke();
        continue;
      }

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const pad = 14;
      const x1 = a.x + ux * pad;
      const y1 = a.y + uy * pad;
      const x2 = b.x - ux * pad;
      const y2 = b.y - uy * pad;

      ctx.strokeStyle = "rgba(124,195,255,0.16)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const ah = 6;
      const ax = x2 - ux * ah;
      const ay = y2 - uy * ah;
      ctx.fillStyle = "rgba(124,195,255,0.18)";
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(ax + -uy * 3.2, ay + ux * 3.2);
      ctx.lineTo(ax + uy * 3.2, ay + -ux * 3.2);
      ctx.closePath();
      ctx.fill();
    }
  }

  const varColors = colorsForVars(lastCert);
  const nodeR = 11.5;
  for (let i = 0; i < n; i++) {
    const p = pos[i];
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (P[i]) {
      ctx.strokeStyle = "rgba(176,255,184,0.35)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR + 5.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), p.x, p.y);
  }

  const keys = Object.keys(lastCert || {}).sort();
  let ring = 0;
  for (const k of keys) {
    const v = lastCert[k];
    if (typeof v !== "number") continue;
    if (v < 0 || v >= n) continue;
    const p = pos[v];
    const col = varColors.get(k) || "rgba(255,255,255,0.8)";
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, nodeR + 9 + ring * 4.8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(k, p.x + nodeR + 12 + ring * 4.8, p.y + 4);
    ring++;
  }

  ctx.restore();
}

let audio = null;

function ensureAudio() {
  if (audio) return audio;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  const ac = new AudioCtx();
  const master = ac.createGain();
  master.gain.value = 0.0;
  master.connect(ac.destination);

  function mk(type) {
    const o = ac.createOscillator();
    o.type = type;
    const g = ac.createGain();
    g.gain.value = 0.0;
    o.connect(g).connect(master);
    o.start();
    return { o, g };
  }

  const a = mk("sine");
  const b = mk("triangle");
  const c = mk("square");
  audio = { ac, master, a, b, c };
  return audio;
}

function playResultTone(val, cert) {
  if (elMute.checked) return;
  const a = ensureAudio();
  if (!a) return;
  if (a.ac.state === "suspended") a.ac.resume().catch(() => {});

  const t = a.ac.currentTime;
  const keys = Object.keys(cert || {}).sort();
  const mix = keys.reduce((acc, k) => acc + (cert[k] | 0), 0);
  const base = 170 + (mix % 7) * 20;

  const major = [1, 5 / 4, 3 / 2];
  const minor = [1, 6 / 5, 3 / 2];
  const chord = val ? major : minor;

  a.master.gain.cancelScheduledValues(t);
  a.master.gain.setValueAtTime(a.master.gain.value, t);
  a.master.gain.linearRampToValueAtTime(0.10, t + 0.01);
  a.master.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

  a.a.o.frequency.setValueAtTime(base * chord[0], t);
  a.b.o.frequency.setValueAtTime(base * chord[1], t);
  a.c.o.frequency.setValueAtTime(base * chord[2], t);

  a.a.g.gain.setValueAtTime(0, t);
  a.b.g.gain.setValueAtTime(0, t);
  a.c.g.gain.setValueAtTime(0, t);
  a.a.g.gain.linearRampToValueAtTime(0.42, t + 0.01);
  a.b.g.gain.linearRampToValueAtTime(0.24, t + 0.01);
  a.c.g.gain.linearRampToValueAtTime(0.09, t + 0.01);
  a.a.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  a.b.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  a.c.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
}

function doEval() {
  setStatus("Evaluating.", "");
  worker.postMessage({ type: "eval", formula: elFormula.value, structure: structure() });
}

function doSearch(want) {
  setStatus("Searching.", "Trying random structures.");
  worker.postMessage({
    type: "search",
    want,
    formula: elFormula.value,
    params: {
      n,
      edgeP: Number(elEdgeP.value) | 0,
      predP: Number(elPredP.value) | 0,
      tries: 650,
    },
  });
}

worker.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === "result") {
    if (!msg.ok) {
      setStatus("Error.", msg.error || "Unknown error");
      setPills(null, {});
      draw();
      return;
    }
    const val = !!msg.value;
    const cert = msg.cert || {};
    setPills(val, cert);
    setStatus(val ? "True." : "False.", Object.keys(cert).length ? "See the assignment." : "");
    draw();
    playResultTone(val, cert);
    return;
  }

  if (msg.type === "searchResult") {
    if (!msg.ok) {
      setStatus("Error.", msg.error || "Unknown error");
      return;
    }
    if (!msg.found) {
      setStatus("Not found.", `Tried ${msg.tried} random structures.`);
      return;
    }
    const st = msg.structure;
    n = st.n;
    elN.value = String(n);
    elNLabel.textContent = String(n);
    E = st.E.slice();
    P = st.P.slice();
    rebuildMatrix();
    const val = !!msg.value;
    const cert = msg.cert || {};
    setPills(val, cert);
    setStatus("Found.", `Tried ${msg.tried}. Result is ${val ? "true" : "false"}.`);
    draw();
    playResultTone(val, cert);
    return;
  }
};

function applyLabels() {
  elNLabel.textContent = String(n);
  elEdgePLabel.textContent = String(elEdgeP.value);
  elPredPLabel.textContent = String(elPredP.value);
}

elN.addEventListener("input", () => {
  n = Number(elN.value) | 0;
  n = clamp(n, 2, 9);
  initStructure();
  randomizeStructure();
  rebuildMatrix();
  applyLabels();
  setPills(null, {});
  setStatus("Ready.", "");
  draw();
});

elEdgeP.addEventListener("input", applyLabels);
elPredP.addEventListener("input", applyLabels);

elToggleEdit.addEventListener("click", () => {
  editing = !editing;
  syncMatrix();
  setStatus(editing ? "Editing enabled." : "Editing disabled.", editing ? "Click cells to toggle E and P." : "");
});

elClear.addEventListener("click", () => {
  initStructure();
  rebuildMatrix();
  setPills(null, {});
  setStatus("Cleared.", "");
  draw();
});

elRand.addEventListener("click", () => {
  randomizeStructure();
  rebuildMatrix();
  setPills(null, {});
  setStatus("Random structure.", "");
  draw();
});

elEval.addEventListener("click", () => {
  ensureAudio();
  doEval();
});

elFindTrue.addEventListener("click", () => {
  ensureAudio();
  doSearch(true);
});

elFindFalse.addEventListener("click", () => {
  ensureAudio();
  doSearch(false);
});

elExamples.addEventListener("click", () => {
  exampleIdx = (exampleIdx + 1) % EXAMPLES.length;
  const ex = EXAMPLES[exampleIdx];
  elFormula.value = ex.f;
  setStatus("Example loaded.", ex.name);
});

canvas.addEventListener("pointerdown", () => {
  ensureAudio();
  if (audio && audio.ac.state === "suspended") audio.ac.resume().catch(() => {});
});

resize();
initStructure();
randomizeStructure();
rebuildMatrix();
applyLabels();
setPills(null, {});
setStatus("Ready.", "");
draw();

