const canvas = document.getElementById("c");
const statsEl = document.getElementById("stats");

const elPause = document.getElementById("pause");
const elReset = document.getElementById("reset");
const elShuffle = document.getElementById("shuffle");

const elAxSym = document.getElementById("axSym");
const elAxTrans = document.getElementById("axTrans");
const elAxAnti = document.getElementById("axAnti");
const elRepair = document.getElementById("repair");

const elThr = document.getElementById("thr");
const elSig = document.getElementById("sig");

/** @type {CanvasRenderingContext2D} */
const ctx = canvas.getContext("2d", { alpha: false });

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const state = {
  paused: false,
  phase: 0,
  time: 0,
  seed: (Math.random() * 1e9) | 0,
  cam: { x: 0, y: 0, s: 1.0 },
  pointer: {
    x: 0,
    y: 0,
    down: false,
    shift: false,
    id: null,
    over: -1,
    grabbed: -1,
  },
  opts: {
    thr: Number(elThr.value),
    sigma: Number(elSig.value),
    sym: elAxSym.getAttribute("aria-pressed") === "true",
    trans: elAxTrans.getAttribute("aria-pressed") === "true",
    anti: elAxAnti.getAttribute("aria-pressed") === "true",
    repair: elRepair.getAttribute("aria-pressed") === "true",
  },
  dom: [],
  maxN: 36,
};

function hash32(x) {
  x |= 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

function rand01(key) {
  return hash32(key) / 4294967296;
}

function resize() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const w = Math.floor(canvas.clientWidth * dpr);
  const h = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function worldFromScreen(sx, sy) {
  const dpr = canvas.width / Math.max(1, canvas.clientWidth);
  const x = (sx * dpr - canvas.width * 0.5) / state.cam.s + state.cam.x;
  const y = (sy * dpr - canvas.height * 0.5) / state.cam.s + state.cam.y;
  return { x, y };
}

function screenFromWorld(wx, wy) {
  const x = (wx - state.cam.x) * state.cam.s + canvas.width * 0.5;
  const y = (wy - state.cam.y) * state.cam.s + canvas.height * 0.5;
  return { x, y };
}

function setPressed(el, v) {
  el.setAttribute("aria-pressed", v ? "true" : "false");
}

function togglePressed(el) {
  const now = el.getAttribute("aria-pressed") === "true";
  setPressed(el, !now);
  return !now;
}

function initDomain(n = 14) {
  state.dom = [];
  state.seed = (Math.random() * 1e9) | 0;
  state.phase = rand01(state.seed) * TAU;
  state.cam.x = 0;
  state.cam.y = 0;
  state.cam.s = 1.0;

  for (let i = 0; i < n; i++) addElement();
}

function addElement(x = null, y = null) {
  if (state.dom.length >= state.maxN) return;
  const i = state.dom.length;
  const a = rand01(state.seed ^ (i * 2654435761)) * TAU;
  const r = lerp(80, 180, rand01(state.seed + i * 977));
  const px = x ?? Math.cos(a) * r + (rand01(state.seed + i * 19) - 0.5) * 22;
  const py = y ?? Math.sin(a) * r + (rand01(state.seed + i * 23) - 0.5) * 22;
  state.dom.push({
    x: px,
    y: py,
    vx: 0,
    vy: 0,
    hue: (rand01(state.seed + i * 991) * 360) | 0,
    mass: lerp(0.6, 1.4, rand01(state.seed + i * 733)),
  });
}

function removeNearest(wx, wy) {
  if (state.dom.length <= 1) return;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < state.dom.length; i++) {
    const p = state.dom[i];
    const dx = p.x - wx;
    const dy = p.y - wy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      best = i;
    }
  }
  if (best >= 0) state.dom.splice(best, 1);
}

function shuffle() {
  const n = state.dom.length;
  const keep = n;
  initDomain(0);
  for (let i = 0; i < keep; i++) addElement();
}

function nearestIndex(wx, wy, pxRadius) {
  let best = -1;
  let bestD = pxRadius * pxRadius;
  for (let i = 0; i < state.dom.length; i++) {
    const p = state.dom[i];
    const dx = p.x - wx;
    const dy = p.y - wy;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD) {
      bestD = d2;
      best = i;
    }
  }
  return best;
}

function scoreEdge(i, j, thr, sigma) {
  if (i === j) return 0;
  const a = state.dom[i];
  const b = state.dom[j];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const g = Math.exp(-d2 / (2 * sigma * sigma));
  const ang = Math.atan2(dy, dx);
  const wiggle = 0.5 + 0.5 * Math.sin(ang * 3 + state.phase + i * 0.27 - j * 0.19);
  const drift = 0.5 + 0.5 * Math.cos(state.time * 0.24 + (i + 1) * 0.11 + (j + 3) * 0.07);
  const s = g * (0.72 + 0.28 * drift) * (0.75 + 0.25 * wiggle);
  return s > thr ? 1 : 0;
}

function buildAdjacency() {
  const n = state.dom.length;
  const thr = state.opts.thr;
  const sigma = state.opts.sigma;
  const A = new Uint8Array(n * n);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      A[i * n + j] = scoreEdge(i, j, thr, sigma);
    }
  }

  if (state.opts.repair) repairAdjacency(A, n);
  return { A, n };
}

function repairAdjacency(A, n) {
  if (state.opts.sym) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ij = i * n + j;
        const ji = j * n + i;
        const v = A[ij] | A[ji];
        A[ij] = v;
        A[ji] = v;
      }
    }
  }

  if (state.opts.anti) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ij = i * n + j;
        const ji = j * n + i;
        if (A[ij] && A[ji]) {
          const key = hash32(state.seed ^ (i * 73856093) ^ (j * 19349663));
          if (key & 1) A[ij] = 0;
          else A[ji] = 0;
        }
      }
    }
  }

  if (state.opts.trans) {
    // A |= A^2, then A |= A^2 again. This is a cheap closure.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const rowI = i * n;
        for (let j = 0; j < n; j++) {
          if (!A[rowI + j]) continue;
          const rowJ = j * n;
          for (let k = 0; k < n; k++) {
            if (A[rowJ + k]) A[rowI + k] = 1;
          }
        }
      }
      for (let i = 0; i < n; i++) A[i * n + i] = 0;
    }
  }
}

function countViolations(A, n) {
  let symV = 0;
  let antiV = 0;
  let transV = 0;

  if (state.opts.sym) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ij = A[i * n + j];
        const ji = A[j * n + i];
        if (ij !== ji) symV++;
      }
    }
  }

  if (state.opts.anti) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (A[i * n + j] && A[j * n + i]) antiV++;
      }
    }
  }

  if (state.opts.trans) {
    // Sample triples for speed when n is bigger.
    const samples = Math.min(1600, n * n * n);
    for (let s = 0; s < samples; s++) {
      const key = hash32(state.seed + ((state.time * 60) | 0) + s * 31);
      const i = key % n;
      const j = (key >>> 10) % n;
      const k = (key >>> 20) % n;
      if (i === j || j === k || i === k) continue;
      if (A[i * n + j] && A[j * n + k] && !A[i * n + k]) transV++;
    }
  }

  return { symV, antiV, transV };
}

function edgeCount(A, n) {
  let e = 0;
  for (let i = 0; i < n; i++) {
    const row = i * n;
    for (let j = 0; j < n; j++) e += A[row + j];
  }
  return e;
}

function stepPhysics(dt) {
  const n = state.dom.length;
  const damp = Math.pow(0.18, dt);
  const pull = 0.04;

  for (let i = 0; i < n; i++) {
    const p = state.dom[i];
    if (i === state.pointer.grabbed) {
      p.vx *= 0.5;
      p.vy *= 0.5;
      continue;
    }
    const ax = -p.x * pull;
    const ay = -p.y * pull;
    p.vx = (p.vx + ax * dt) * damp;
    p.vy = (p.vy + ay * dt) * damp;
  }

  const repK = 2200;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = state.dom[i];
      const b = state.dom[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy + 18;
      const inv = 1 / d2;
      const f = repK * inv * inv;
      const fx = dx * f;
      const fy = dy * f;
      if (i !== state.pointer.grabbed) {
        a.vx -= fx * dt * 0.35;
        a.vy -= fy * dt * 0.35;
      }
      if (j !== state.pointer.grabbed) {
        b.vx += fx * dt * 0.35;
        b.vy += fy * dt * 0.35;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const p = state.dom[i];
    if (i === state.pointer.grabbed) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function draw(A, n, v) {
  const w = canvas.width;
  const h = canvas.height;

  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#050714");
  g.addColorStop(1, "#0a0b1c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Grid in world space.
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(state.cam.s, state.cam.s);
  ctx.translate(-state.cam.x, -state.cam.y);
  const grid = 60;
  const gx0 = Math.floor((state.cam.x - w / state.cam.s) / grid) * grid;
  const gy0 = Math.floor((state.cam.y - h / state.cam.s) / grid) * grid;
  const gx1 = Math.ceil((state.cam.x + w / state.cam.s) / grid) * grid;
  const gy1 = Math.ceil((state.cam.y + h / state.cam.s) / grid) * grid;
  ctx.lineWidth = 1 / state.cam.s;
  ctx.strokeStyle = "rgba(255,255,255,0.03)";
  ctx.beginPath();
  for (let x = gx0; x <= gx1; x += grid) {
    ctx.moveTo(x, gy0);
    ctx.lineTo(x, gy1);
  }
  for (let y = gy0; y <= gy1; y += grid) {
    ctx.moveTo(gx0, y);
    ctx.lineTo(gx1, y);
  }
  ctx.stroke();

  // Edges.
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const ij = A[i * n + j];
      if (!ij) continue;
      const a = state.dom[i];
      const b = state.dom[j];
      const back = A[j * n + i] === 1;
      const alpha = back ? 0.16 : 0.10;
      ctx.strokeStyle = `rgba(200,185,255,${alpha})`;
      ctx.lineWidth = (back ? 2.1 : 1.3) / state.cam.s;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const bend = 0.09;
      ctx.quadraticCurveTo(mx - dy * bend, my + dx * bend, b.x, b.y);
      ctx.stroke();

      // Target dot.
      const t = 0.82;
      const tx = lerp(a.x, b.x, t);
      const ty = lerp(a.y, b.y, t);
      ctx.fillStyle = `rgba(236,232,255,${back ? 0.35 : 0.24})`;
      ctx.beginPath();
      ctx.arc(tx, ty, (back ? 2.3 : 1.8) / state.cam.s, 0, TAU);
      ctx.fill();
    }
  }

  // Elements.
  for (let i = 0; i < n; i++) {
    const p = state.dom[i];
    const over = i === state.pointer.over;
    const grab = i === state.pointer.grabbed;
    const r = (over || grab ? 10 : 8) / state.cam.s;
    const hue = p.hue;
    ctx.fillStyle = `hsla(${hue}, 95%, 70%, 0.95)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = `hsla(${hue}, 95%, 75%, ${over || grab ? 0.65 : 0.35})`;
    ctx.lineWidth = 2 / state.cam.s;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 3 / state.cam.s, 0, TAU);
    ctx.stroke();
  }

  ctx.restore();

  // Subtle vignette in screen space.
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  const e = edgeCount(A, n);
  const repair = state.opts.repair ? "on" : "off";
  const lines = [
    `elements: ${n}  edges: ${e}`,
    `repair: ${repair}`,
    `symmetry: ${state.opts.sym ? "on" : "off"}  transitive: ${state.opts.trans ? "on" : "off"}  antisymmetric: ${state.opts.anti ? "on" : "off"}`,
    `violations: sym ${v.symV}  trans ${v.transV}  anti ${v.antiV}`,
    `threshold: ${state.opts.thr.toFixed(2)}  range: ${Math.round(state.opts.sigma)}`,
  ];
  statsEl.textContent = lines.join("\n");
}

function updatePointerOver() {
  const wx = state.pointer.x;
  const wy = state.pointer.y;
  const pxRadius = 14 / state.cam.s;
  state.pointer.over = nearestIndex(wx, wy, pxRadius);
}

function frame(ts) {
  resize();
  const t = ts * 0.001;
  const dt = clamp(t - state.time, 1 / 240, 1 / 20);
  state.time = t;
  if (!state.paused) {
    state.phase += dt * 0.38;
    stepPhysics(dt);
  }
  updatePointerOver();

  const { A, n } = buildAdjacency();
  const v = countViolations(A, n);
  draw(A, n, v);
  requestAnimationFrame(frame);
}

function storePrefs() {
  const p = {
    thr: state.opts.thr,
    sigma: state.opts.sigma,
    sym: state.opts.sym,
    trans: state.opts.trans,
    anti: state.opts.anti,
    repair: state.opts.repair,
  };
  try {
    localStorage.setItem("mt-1h8-8cf", JSON.stringify(p));
  } catch {
    // ignore
  }
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem("mt-1h8-8cf");
    if (!raw) return;
    const p = JSON.parse(raw);
    if (typeof p.thr === "number") state.opts.thr = clamp(p.thr, 0, 1);
    if (typeof p.sigma === "number") state.opts.sigma = clamp(p.sigma, 40, 240);
    if (typeof p.sym === "boolean") state.opts.sym = p.sym;
    if (typeof p.trans === "boolean") state.opts.trans = p.trans;
    if (typeof p.anti === "boolean") state.opts.anti = p.anti;
    if (typeof p.repair === "boolean") state.opts.repair = p.repair;

    elThr.value = String(state.opts.thr);
    elSig.value = String(state.opts.sigma);
    setPressed(elAxSym, state.opts.sym);
    setPressed(elAxTrans, state.opts.trans);
    setPressed(elAxAnti, state.opts.anti);
    setPressed(elRepair, state.opts.repair);
  } catch {
    // ignore
  }
}

function onPointerMove(e) {
  const r = canvas.getBoundingClientRect();
  const sx = e.clientX - r.left;
  const sy = e.clientY - r.top;
  const w = worldFromScreen(sx, sy);
  state.pointer.x = w.x;
  state.pointer.y = w.y;
  state.pointer.shift = e.shiftKey;
  if (state.pointer.grabbed >= 0 && state.pointer.down) {
    const p = state.dom[state.pointer.grabbed];
    p.x = w.x;
    p.y = w.y;
  }
}

function onPointerDown(e) {
  canvas.setPointerCapture(e.pointerId);
  state.pointer.down = true;
  state.pointer.id = e.pointerId;
  state.pointer.shift = e.shiftKey;
  onPointerMove(e);
  const hit = nearestIndex(state.pointer.x, state.pointer.y, 14 / state.cam.s);
  if (hit >= 0) state.pointer.grabbed = hit;
}

function onPointerUp(e) {
  if (state.pointer.id === e.pointerId) {
    state.pointer.down = false;
    state.pointer.id = null;
  }
  const w = { x: state.pointer.x, y: state.pointer.y };
  const hit = nearestIndex(w.x, w.y, 14 / state.cam.s);
  const wasGrab = state.pointer.grabbed;
  state.pointer.grabbed = -1;

  // Click behavior. If you dragged, do nothing.
  if (wasGrab === -1 && hit === -1) {
    if (e.shiftKey) {
      const rm = nearestIndex(w.x, w.y, 26 / state.cam.s);
      if (rm >= 0) state.dom.splice(rm, 1);
    } else {
      addElement(w.x, w.y);
    }
    return;
  }
  if (wasGrab === hit && wasGrab >= 0) {
    // Tiny click on an element.
    if (e.shiftKey) state.dom.splice(wasGrab, 1);
  }
}

function onWheel(e) {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  const sx = e.clientX - r.left;
  const sy = e.clientY - r.top;
  const before = worldFromScreen(sx, sy);

  const delta = -e.deltaY;
  const k = Math.exp(delta * 0.0012);
  state.cam.s = clamp(state.cam.s * k, 0.35, 3.2);

  const after = worldFromScreen(sx, sy);
  state.cam.x += before.x - after.x;
  state.cam.y += before.y - after.y;
}

function bindUI() {
  elPause.addEventListener("click", () => {
    state.paused = !state.paused;
    elPause.textContent = state.paused ? "Resume" : "Pause";
    setPressed(elPause, state.paused);
  });
  elReset.addEventListener("click", () => initDomain(14));
  elShuffle.addEventListener("click", () => shuffle());

  elAxSym.addEventListener("click", () => {
    state.opts.sym = togglePressed(elAxSym);
    storePrefs();
  });
  elAxTrans.addEventListener("click", () => {
    state.opts.trans = togglePressed(elAxTrans);
    storePrefs();
  });
  elAxAnti.addEventListener("click", () => {
    state.opts.anti = togglePressed(elAxAnti);
    storePrefs();
  });
  elRepair.addEventListener("click", () => {
    state.opts.repair = togglePressed(elRepair);
    storePrefs();
  });

  elThr.addEventListener("input", () => {
    state.opts.thr = Number(elThr.value);
    storePrefs();
  });
  elSig.addEventListener("input", () => {
    state.opts.sigma = Number(elSig.value);
    storePrefs();
  });
}

function start() {
  loadPrefs();
  bindUI();
  initDomain(14);

  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);
}

start();
