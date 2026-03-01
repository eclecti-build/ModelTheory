const $ = (id) => document.getElementById(id);

const canvas = $("gl");

const ui = {
  btnStart: $("btnStart"),
  btnStop: $("btnStop"),
  btnNudge: $("btnNudge"),
  qRow: $("qRow"),
  len: $("len"),
  lenVal: $("lenVal"),
  n: $("n"),
  nVal: $("nVal"),
  density: $("density"),
  dVal: $("dVal"),
  stat: $("stat"),
  k: {
    irreflexive: $("k_irreflexive"),
    symmetric: $("k_symmetric"),
    totalOut: $("k_total_out"),
    pNonempty: $("k_p_nonempty"),
  },
};

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function hash32(n) {
  n |= 0;
  n = (n + 0x7ed55d16) + (n << 12);
  n = (n ^ 0xc761c23c) ^ (n >>> 19);
  n = (n + 0x165667b1) + (n << 5);
  n = (n + 0xd3a2646c) ^ (n << 9);
  n = (n + 0xfd7046c5) + (n << 3);
  n = (n ^ 0xb55a4f09) ^ (n >>> 16);
  return n >>> 0;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = hash32(s);
    return (s >>> 0) / 4294967296;
  };
}

function resizeCanvas() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const w = Math.max(1, Math.floor(innerWidth * dpr));
  const h = Math.max(1, Math.floor(innerHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  return { w, h, dpr };
}

function readCfg() {
  return {
    len: Number(ui.len.value),
    n: Number(ui.n.value),
    density: Number(ui.density.value),
    k: {
      irreflexive: ui.k.irreflexive.checked,
      symmetric: ui.k.symmetric.checked,
      totalOut: ui.k.totalOut.checked,
      pNonempty: ui.k.pNonempty.checked,
    },
  };
}

function alternation(prefix) {
  let a = 0;
  for (let i = 1; i < prefix.length; i++) if (prefix[i] !== prefix[i - 1]) a++;
  return prefix.length <= 1 ? 0 : a / (prefix.length - 1);
}

function mkPrefix(len, base = "E") {
  const p = [];
  for (let i = 0; i < len; i++) p.push(i % 2 === 0 ? base : base === "E" ? "A" : "E");
  return p;
}

let prefix = mkPrefix(Number(ui.len.value), "E");

function renderPrefix() {
  ui.qRow.innerHTML = "";
  prefix = prefix.slice(0, Number(ui.len.value));
  while (prefix.length < Number(ui.len.value)) prefix.push("E");

  for (let i = 0; i < prefix.length; i++) {
    const b = document.createElement("button");
    b.className = "qBtn";
    b.type = "button";
    const q = prefix[i];
    b.dataset.q = q;
    b.textContent = q === "A" ? "∀" : "∃";
    b.title = "Click to toggle";
    b.addEventListener("click", () => {
      prefix[i] = prefix[i] === "A" ? "E" : "A";
      renderPrefix();
      if (running) restart();
    });
    ui.qRow.appendChild(b);
  }
}

function syncLabels() {
  ui.lenVal.textContent = String(ui.len.value);
  ui.nVal.textContent = String(ui.n.value);
  ui.dVal.textContent = `${ui.density.value}%`;
}

let worker = null;
let running = false;
let seedBase = 1;

let lastProgress = { tries: 0, dt: 0 };
let lastFound = null;
let energy = 0;
let energyT0 = 0;

function setStat(s) {
  ui.stat.textContent = s;
}

function stopWorker() {
  running = false;
  ui.btnStart.disabled = false;
  ui.btnStop.disabled = true;
  if (worker) {
    try {
      worker.postMessage({ cmd: "stop" });
    } catch {}
    worker.terminate();
    worker = null;
  }
}

function startWorker() {
  stopWorker();
  running = true;
  ui.btnStart.disabled = true;
  ui.btnStop.disabled = false;
  lastProgress = { tries: 0, dt: 0 };
  setStat("Starting…");

  worker = new Worker("./worker.js");
  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === "progress") {
      lastProgress = msg.payload || lastProgress;
      const tps = lastProgress.dt > 0 ? (lastProgress.tries / (lastProgress.dt / 1000)) : 0;
      setStat(`Searching. Tries ${lastProgress.tries}. ${tps.toFixed(0)} per second.`);
      return;
    }
    if (msg.type === "found") {
      lastFound = msg.payload;
      running = false;
      ui.btnStart.disabled = false;
      ui.btnStop.disabled = true;
      setStat(`Found after ${lastFound.tries} tries. Seed ${lastFound.seed}.`);
      onFound(lastFound);
      try {
        ping(lastFound.prefix);
      } catch {}
    }
  };

  const cfg = readCfg();
  worker.postMessage({
    cmd: "start",
    n: cfg.n,
    density: cfg.density,
    prefix,
    seedBase,
    k: cfg.k,
  });
}

function restart() {
  if (!running) return;
  startWorker();
}

function nudge() {
  seedBase = hash32(seedBase + 1);
  if (running) startWorker();
  else setStat("Seed nudged. Press Start.");
}

let audio = null;

function ensureAudio() {
  if (audio) return audio;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0.10;
  master.connect(ctx.destination);
  audio = { ctx, master };
  return audio;
}

function ping(prefixNow) {
  const a = ensureAudio();
  if (!a) return;
  if (a.ctx.state !== "running") a.ctx.resume().catch(() => {});

  const alt = alternation(prefixNow);
  const base = 160 + 260 * (1 - alt);
  const t0 = a.ctx.currentTime;

  const freqs = [
    base,
    base * (alt > 0.5 ? 1.25 : 1.3333333),
    base * (alt > 0.5 ? 1.5 : 2.0),
  ];

  for (let i = 0; i < freqs.length; i++) {
    const o = a.ctx.createOscillator();
    const g = a.ctx.createGain();
    o.type = i === 0 ? "sine" : i === 1 ? "triangle" : "sine";
    o.frequency.value = freqs[i];
    g.gain.value = 0;
    o.connect(g);
    g.connect(a.master);
    const a1 = 0.002;
    const d1 = 0.24 + 0.18 * i;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(0.55 / (i + 1), t0 + a1);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + d1);
    o.start(t0);
    o.stop(t0 + d1 + 0.02);
  }
}

function glTry() {
  const gl =
    canvas.getContext("webgl", { antialias: false, depth: false, stencil: false, alpha: false }) ||
    canvas.getContext("experimental-webgl");
  return gl;
}

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const e = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(e || "Shader compile failed");
  }
  return sh;
}

function link(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const e = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw new Error(e || "Program link failed");
  }
  return p;
}

const MAXN = 12;
const MAXE = 32;
const MAXT = 8;

const vert = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = (a_pos + 1.0) * 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const frag = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform float u_alt;
uniform float u_energy;
uniform float u_nodeCount;
uniform vec2 u_nodes[${MAXN}];
uniform float u_p[${MAXN}];
uniform float u_edgeCount;
uniform vec4 u_edges[${MAXE}];
uniform float u_trailLen;
uniform vec2 u_trail[${MAXT}];

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.6;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.02;
    a *= 0.55;
  }
  return v;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  vec2 fragCoord = v_uv * u_res;
  vec2 p = (fragCoord / u_res) * 2.0 - 1.0;
  p.x *= u_res.x / u_res.y;

  float t = u_time;

  vec3 baseA = vec3(0.06, 0.08, 0.14);
  vec3 baseB = vec3(0.05, 0.14, 0.10);
  vec3 col = mix(baseA, baseB, clamp(u_alt, 0.0, 1.0));

  float f = fbm(p * 1.15 + vec2(0.0, t * 0.05));
  col += 0.09 * vec3(f, f * 0.8, f * 1.2);

  float glow = 0.0;
  for (int i = 0; i < ${MAXN}; i++) {
    if (float(i) >= u_nodeCount) break;
    vec2 q = u_nodes[i];
    float d = length(p - q);
    float g = exp(-d * (10.0 + 12.0 * u_alt));
    glow += g;
    vec3 nodeCol = mix(vec3(0.45, 0.55, 1.0), vec3(0.42, 1.0, 0.76), u_p[i]);
    col += nodeCol * g * 0.12;
  }

  float lines = 0.0;
  for (int e = 0; e < ${MAXE}; e++) {
    if (float(e) >= u_edgeCount) break;
    vec4 seg = u_edges[e];
    vec2 a = seg.xy;
    vec2 b = seg.zw;
    float d = sdSegment(p, a, b);
    lines += exp(-d * 40.0) * 0.55;
  }
  col += lines * mix(vec3(0.30, 0.40, 0.85), vec3(0.22, 0.85, 0.55), u_alt) * 0.12;

  float pulse = 0.0;
  if (u_trailLen > 1.0) {
    float u = fract(t * (0.11 + 0.10 * u_alt));
    float idxF = u * max(1.0, u_trailLen - 1.0);
    float i0 = floor(idxF);
    float aF = fract(idxF);
    int iA = int(clamp(i0, 0.0, u_trailLen - 1.0));
    int iB = int(clamp(i0 + 1.0, 0.0, u_trailLen - 1.0));
    vec2 ta = u_trail[iA];
    vec2 tb = u_trail[iB];
    vec2 tp = mix(ta, tb, smoothstep(0.0, 1.0, aF));
    float d = length(p - tp);
    pulse = exp(-d * 18.0) * (0.35 + 0.65 * u_energy);
  }

  col += pulse * vec3(0.9, 0.95, 1.0) * 0.22;

  float v = smoothstep(1.35, 0.2, length(p));
  col *= 0.85 + 0.15 * v;
  col += glow * 0.01;

  col = pow(col, vec3(0.92));
  gl_FragColor = vec4(col, 1.0);
}
`;

let gl = null;
let prog = null;
let loc = null;

let nodes = new Float32Array(MAXN * 2);
let pMask = new Float32Array(MAXN);
let edges = new Float32Array(MAXE * 4);
let trail = new Float32Array(MAXT * 2);
let nodeCount = 0;
let edgeCount = 0;
let trailLen = 0;
let altNow = alternation(prefix);

function clearModel() {
  nodeCount = 0;
  edgeCount = 0;
  trailLen = 0;
  for (let i = 0; i < nodes.length; i++) nodes[i] = 0;
  for (let i = 0; i < pMask.length; i++) pMask[i] = 0;
  for (let i = 0; i < edges.length; i++) edges[i] = 0;
  for (let i = 0; i < trail.length; i++) trail[i] = 0;
}

function positionsFor(n, seed, aspect) {
  const r = rng(seed ^ 0x6d2b79f5);
  const pts = [];
  const rad = 0.62;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.22;
    const rr = rad + (r() - 0.5) * 0.10;
    let x = Math.cos(a) * rr;
    let y = Math.sin(a) * rr;
    x *= aspect;
    pts.push([x, y]);
  }
  return pts;
}

function onFound(found) {
  const { w, h } = resizeCanvas();
  const aspect = w / h;
  altNow = alternation(found.prefix || prefix);

  const n = Math.min(MAXN, found.n | 0);
  const pts = positionsFor(n, found.seed >>> 0, aspect);

  clearModel();
  nodeCount = n;

  for (let i = 0; i < n; i++) {
    nodes[i * 2 + 0] = pts[i][0];
    nodes[i * 2 + 1] = pts[i][1];
    pMask[i] = found.P && found.P[i] ? 1 : 0;
  }

  const es = Array.isArray(found.edges) ? found.edges : [];
  edgeCount = Math.min(MAXE, es.length);
  for (let e = 0; e < edgeCount; e++) {
    const ij = es[e];
    const i = Math.max(0, Math.min(n - 1, ij[0] | 0));
    const j = Math.max(0, Math.min(n - 1, ij[1] | 0));
    edges[e * 4 + 0] = nodes[i * 2 + 0];
    edges[e * 4 + 1] = nodes[i * 2 + 1];
    edges[e * 4 + 2] = nodes[j * 2 + 0];
    edges[e * 4 + 3] = nodes[j * 2 + 1];
  }

  const tr = Array.isArray(found.trail) ? found.trail : [];
  trailLen = Math.min(MAXT, tr.length);
  for (let i = 0; i < trailLen; i++) {
    const v = Math.max(0, Math.min(n - 1, tr[i] | 0));
    trail[i * 2 + 0] = nodes[v * 2 + 0];
    trail[i * 2 + 1] = nodes[v * 2 + 1];
  }

  energy = 1;
  energyT0 = performance.now();
}

function initGL() {
  gl = glTry();
  if (!gl) return false;

  const vs = compile(gl, gl.VERTEX_SHADER, vert);
  const fs = compile(gl, gl.FRAGMENT_SHADER, frag);
  prog = link(gl, vs, fs);

  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  loc = {
    u_res: gl.getUniformLocation(prog, "u_res"),
    u_time: gl.getUniformLocation(prog, "u_time"),
    u_alt: gl.getUniformLocation(prog, "u_alt"),
    u_energy: gl.getUniformLocation(prog, "u_energy"),
    u_nodeCount: gl.getUniformLocation(prog, "u_nodeCount"),
    u_nodes: gl.getUniformLocation(prog, "u_nodes[0]"),
    u_p: gl.getUniformLocation(prog, "u_p[0]"),
    u_edgeCount: gl.getUniformLocation(prog, "u_edgeCount"),
    u_edges: gl.getUniformLocation(prog, "u_edges[0]"),
    u_trailLen: gl.getUniformLocation(prog, "u_trailLen"),
    u_trail: gl.getUniformLocation(prog, "u_trail[0]"),
  };

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.clearColor(0, 0, 0, 1);
  return true;
}

function draw2D(now) {
  const { w, h, dpr } = resizeCanvas();
  const ctx = canvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  const W = w / dpr;
  const H = h / dpr;
  ctx.clearRect(0, 0, W, H);

  const t = now * 0.001;
  const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.min(W, H) * 0.55);
  g.addColorStop(0, `rgba(120,150,255,${0.09 + 0.05 * altNow})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const aspect = W / H;
  const n = nodeCount || 7;
  const pts = positionsFor(n, (lastFound?.seed || 1) >>> 0, aspect);

  const cx = W / 2;
  const cy = H / 2;
  const s = Math.min(W, H) * 0.42;

  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const x = cx + pts[i][0] * s;
    const y = cy + pts[i][1] * s;
    const d = Math.sin(t * 0.8 + i) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(200,220,255,${0.06 + 0.06 * d})`;
    ctx.beginPath();
    ctx.arc(x, y, 18 + 12 * d, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";

  ctx.fillStyle = "rgba(238,241,252,0.75)";
  ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
  ctx.fillText("WebGL unavailable. Fallback mode.", 14, H - 18);
}

function frame(now) {
  const { w, h } = resizeCanvas();

  if (!gl) {
    draw2D(now);
    requestAnimationFrame(frame);
    return;
  }

  gl.viewport(0, 0, w, h);

  const t = now * 0.001;
  energy = energyT0 > 0 ? Math.exp(-(now - energyT0) / 2400) : 0;
  energy = Math.max(0, Math.min(1, energy));

  gl.useProgram(prog);
  gl.uniform2f(loc.u_res, w, h);
  gl.uniform1f(loc.u_time, t);
  gl.uniform1f(loc.u_alt, altNow);
  gl.uniform1f(loc.u_energy, energy);
  gl.uniform1f(loc.u_nodeCount, nodeCount);
  gl.uniform2fv(loc.u_nodes, nodes);
  gl.uniform1fv(loc.u_p, pMask);
  gl.uniform1f(loc.u_edgeCount, edgeCount);
  gl.uniform4fv(loc.u_edges, edges);
  gl.uniform1f(loc.u_trailLen, trailLen);
  gl.uniform2fv(loc.u_trail, trail);

  gl.drawArrays(gl.TRIANGLES, 0, 3);

  requestAnimationFrame(frame);
}

function attach() {
  syncLabels();
  renderPrefix();

  ui.len.addEventListener("input", () => {
    syncLabels();
    prefix = prefix.slice(0, Number(ui.len.value));
    renderPrefix();
  }, { passive: true });
  ui.len.addEventListener("change", () => { if (running) restart(); });

  ui.n.addEventListener("input", syncLabels, { passive: true });
  ui.density.addEventListener("input", syncLabels, { passive: true });
  ui.n.addEventListener("change", () => { if (running) restart(); });
  ui.density.addEventListener("change", () => { if (running) restart(); });

  for (const el of Object.values(ui.k)) el.addEventListener("change", () => { if (running) restart(); });

  ui.btnStart.addEventListener("click", () => {
    ensureAudio();
    startWorker();
  });
  ui.btnStop.addEventListener("click", () => stopWorker());
  ui.btnNudge.addEventListener("click", () => nudge());

  window.addEventListener("visibilitychange", () => {
    if (document.hidden) stopWorker();
  });

  let ok = false;
  try {
    ok = initGL();
  } catch {
    ok = false;
  }
  if (!ok) {
    gl = null;
    setStat("WebGL not available. Fallback mode.");
  } else {
    setStat("Idle. Press Start.");
  }

  requestAnimationFrame(frame);
}

attach();

