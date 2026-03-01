const $ = (id) => document.getElementById(id);

const ui = {
  n: $("n"),
  nLabel: $("nLabel"),
  heat: $("heat"),
  heatLabel: $("heatLabel"),
  run: $("run"),
  shake: $("shake"),
  clear: $("clear"),

  reflexive: $("reflexive"),
  irreflexive: $("irreflexive"),
  symmetric: $("symmetric"),
  antisymmetric: $("antisymmetric"),
  transitive: $("transitive"),
  serial: $("serial"),
  functional: $("functional"),
  total: $("total"),
  acyclic: $("acyclic"),

  status: $("status"),
  best: $("best"),
  now: $("now"),
  witness: $("witness"),
  svg: $("svg"),
};

const constraintsOrder = [
  "reflexive",
  "irreflexive",
  "symmetric",
  "antisymmetric",
  "transitive",
  "serial",
  "functional",
  "total",
  "acyclic",
];

const app = {
  running: true,
  n: 6,
  heat: 0.35,
  constraints: {},
  lastAdj: null,
  lastWitness: null,
  bestPenalty: null,
  currentPenalty: null,
  audio: null,
  lastSoundAt: 0,
};

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function fmt(x) {
  if (x == null) return "?";
  return String(x);
}

function getConstraints() {
  const out = {};
  for (const k of constraintsOrder) out[k] = !!ui[k].checked;
  return out;
}

function setDefaults() {
  ui.n.value = String(app.n);
  ui.heat.value = String(app.heat);
  ui.nLabel.textContent = String(app.n);
  ui.heatLabel.textContent = app.heat.toFixed(2);

  ui.irreflexive.checked = true;
  ui.transitive.checked = true;
  ui.acyclic.checked = false;

  app.constraints = getConstraints();
}

function syncLabels() {
  ui.nLabel.textContent = String(app.n);
  ui.heatLabel.textContent = app.heat.toFixed(2);
}

function updateRunButton() {
  ui.run.setAttribute("aria-pressed", String(app.running));
  ui.run.textContent = app.running ? "Running" : "Paused";
}

function getAudio() {
  if (app.audio) return app.audio;
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const master = ac.createGain();
  master.gain.value = 0.12;
  master.connect(ac.destination);
  app.audio = { ac, master };
  return app.audio;
}

function canSound() {
  const t = performance.now();
  if (t - app.lastSoundAt < 40) return false;
  app.lastSoundAt = t;
  return true;
}

function clickSound() {
  if (!canSound()) return;
  let ac;
  let master;
  try {
    ({ ac, master } = getAudio());
  } catch {
    return;
  }
  if (ac.state === "suspended") ac.resume().catch(() => {});

  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = "triangle";
  o.frequency.value = 260 + Math.random() * 120;
  const t0 = ac.currentTime;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.6, t0 + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
  o.connect(g);
  g.connect(master);
  o.start();
  o.stop(t0 + 0.09);
}

function foundSound() {
  if (!canSound()) return;
  let ac;
  let master;
  try {
    ({ ac, master } = getAudio());
  } catch {
    return;
  }
  if (ac.state === "suspended") ac.resume().catch(() => {});

  const base = 180 + Math.random() * 25;
  const freqs = [1, 5 / 4, 3 / 2, 2].map((m) => base * m);
  const t0 = ac.currentTime;

  for (let i = 0; i < freqs.length; i++) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = "sine";
    o.frequency.value = freqs[i];
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.35 / (1 + i), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(t0 + 0.5);
  }
}

function keyEdge(a, b) {
  return `${a},${b}`;
}

function renderGraph(n, adj, witness) {
  const cx = 500;
  const cy = 500;
  const r = 320;
  const nodes = [];
  for (let i = 0; i < n; i++) {
    const ang = (-Math.PI / 2) + (i * Math.PI * 2) / n;
    nodes.push({ i, x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r });
  }

  const highlightEdges = new Set();
  const highlightNodes = new Set();
  if (witness?.edges) for (const [a, b] of witness.edges) highlightEdges.add(keyEdge(a, b));
  if (witness?.nodes) for (const a of witness.nodes) highlightNodes.add(String(a));

  const edges = [];
  const idx = (a, b) => a * n + b;

  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (!adj[idx(a, b)]) continue;
      const A = nodes[a];
      const B = nodes[b];

      const isHot = highlightEdges.has(keyEdge(a, b));
      const stroke = isHot ? "rgba(255, 175, 214, 0.9)" : "rgba(238, 241, 255, 0.34)";
      const width = isHot ? 2.2 : 1.35;
      const glow = isHot ? ' filter="url(#softGlow)"' : "";

      if (a === b) {
        const loopR = 26;
        const x = A.x;
        const y = A.y;
        const d = `M ${x} ${y - 16} C ${x + loopR} ${y - loopR}, ${x + loopR} ${y + loopR}, ${x} ${y + 16}`;
        edges.push(
          `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" marker-end="url(#arrow)"${glow} />`,
        );
      } else {
        const hasReverse = !!adj[idx(b, a)];
        const mx = (A.x + B.x) / 2;
        const my = (A.y + B.y) / 2;
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const px = (-dy / len);
        const py = (dx / len);

        const sep = hasReverse ? 74 : 38;
        const sign = a < b ? 1 : -1;
        const bend = sep * sign;
        const qx = mx + px * bend;
        const qy = my + py * bend;

        const d = `M ${A.x} ${A.y} Q ${qx} ${qy} ${B.x} ${B.y}`;
        edges.push(
          `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" marker-end="url(#arrow)"${glow} />`,
        );
      }
    }
  }

  const circles = nodes.map((p) => {
    const hot = highlightNodes.has(String(p.i));
    const fill = hot ? "rgba(255, 175, 214, 0.95)" : "rgba(238, 241, 255, 0.85)";
    const ring = hot ? "rgba(255, 175, 214, 0.35)" : "rgba(183, 185, 255, 0.28)";
    const g = hot ? ' filter="url(#softGlow)"' : "";
    return `
      <g${g}>
        <circle cx="${p.x}" cy="${p.y}" r="20" fill="rgba(6, 6, 10, 0.76)" stroke="${ring}" stroke-width="2" />
        <circle cx="${p.x}" cy="${p.y}" r="6.5" fill="${fill}" />
        <text x="${p.x}" y="${p.y + 42}" text-anchor="middle" font-size="18" fill="rgba(238, 241, 255, 0.78)" class="mono">${p.i}</text>
      </g>
    `;
  });

  ui.svg.innerHTML = `
    <defs>
      ${ui.svg.querySelector("defs")?.innerHTML || ""}
    </defs>
    <rect x="0" y="0" width="1000" height="1000" fill="rgba(0,0,0,0)" />
    <g stroke-linecap="round" stroke-linejoin="round">
      ${edges.join("\n")}
    </g>
    <g>
      ${circles.join("\n")}
    </g>
  `;
}

const worker = new Worker("./solver.worker.js", { type: "module" });

function sendAll() {
  worker.postMessage({
    type: "set",
    n: app.n,
    heat: app.heat,
    running: app.running,
    constraints: app.constraints,
  });
}

function setStatusText(text) {
  ui.status.textContent = text;
}

worker.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || !msg.type) return;

  if (msg.type === "update") {
    app.bestPenalty = msg.bestPenalty;
    app.currentPenalty = msg.currentPenalty;
    ui.best.textContent = fmt(msg.bestPenalty);
    ui.now.textContent = fmt(msg.currentPenalty);

    if (msg.found) setStatusText("Found a model.");
    else if (!app.running) setStatusText("Paused.");
    else setStatusText("Searching.");

    ui.witness.textContent = msg.witness?.text || "";

    if (msg.adj) {
      app.lastAdj = msg.adj;
      app.lastWitness = msg.witness || null;
      renderGraph(app.n, app.lastAdj, app.lastWitness);
    }
  } else if (msg.type === "event") {
    if (msg.name === "improve") clickSound();
    if (msg.name === "found") foundSound();
  }
};

function applyAndSend() {
  app.constraints = getConstraints();
  sendAll();
}

ui.n.addEventListener("input", () => {
  app.n = Number(ui.n.value);
  syncLabels();
  sendAll();
});

ui.heat.addEventListener("input", () => {
  app.heat = clamp01(Number(ui.heat.value));
  syncLabels();
  sendAll();
});

for (const k of constraintsOrder) ui[k].addEventListener("change", applyAndSend);

ui.run.addEventListener("click", () => {
  app.running = !app.running;
  updateRunButton();
  sendAll();
});

ui.shake.addEventListener("click", () => {
  worker.postMessage({ type: "shake" });
});

ui.clear.addEventListener("click", () => {
  for (const k of constraintsOrder) ui[k].checked = false;
  applyAndSend();
  worker.postMessage({ type: "clearEdges" });
});

document.addEventListener(
  "pointerdown",
  () => {
    // create audio context on first gesture only
    try {
      getAudio();
    } catch {
      // ignore
    }
  },
  { once: true, passive: true },
);

setDefaults();
syncLabels();
updateRunButton();
sendAll();

