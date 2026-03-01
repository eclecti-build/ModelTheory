const canvas = document.getElementById('gl');
const fallback = document.getElementById('fallback');
const soundBtn = document.getElementById('soundBtn');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');

/** @type {WebGL2RenderingContext | WebGLRenderingContext | null} */
let gl =
  canvas.getContext('webgl2', { antialias: true, alpha: false }) ||
  canvas.getContext('webgl', { antialias: true, alpha: false }) ||
  canvas.getContext('experimental-webgl', { antialias: true, alpha: false });

if (!gl) {
  fallback.hidden = false;
  document.querySelector('.hud')?.setAttribute('hidden', 'true');
  canvas.style.display = 'none';
} else {
  fallback.hidden = true;
}

const isWebGL2 = !!(gl && 'texStorage2D' in gl);

const state = {
  dpr: 1,
  width: 1,
  height: 1,
  startMs: performance.now(),
  timeS: 0,
  paused: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false,
  lastFrameMs: performance.now(),
  pointer: { x: 0.5, y: 0.5, down: false },
  pointerSmoothed: { x: 0.5, y: 0.5 },
  energy: 0.0,
  seed: 1.0,
};

function reseed() {
  const buf = new Uint32Array(2);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
    state.seed =
      (buf[0] / 0xffffffff) * 0.8 + (buf[1] / 0xffffffff) * 0.2 + 0.0001;
  } else {
    state.seed = (Math.random() * 0.999 + 0.001) * 1.0;
  }
}
reseed();

function setPaused(next) {
  state.paused = !!next;
  pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
}
setPaused(state.paused);

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (w === state.width && h === state.height && dpr === state.dpr) return;

  state.dpr = dpr;
  state.width = w;
  state.height = h;
  canvas.width = w;
  canvas.height = h;
  gl.viewport(0, 0, w, h);
}

function compileShader(type, source) {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('shader alloc failed');
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || 'unknown compile error';
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

function linkProgram(vsSrc, fsSrc) {
  const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('program alloc failed');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || 'unknown link error';
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

const VS_GL2 = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FS_GL2 = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_ptr;
uniform float u_energy;
uniform float u_seed;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  vec2 shift = vec2(100.0, 100.0);
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02 + shift;
    a *= 0.5;
  }
  return v;
}

vec3 hsl2rgb(vec3 c) {
  vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  rgb = rgb * rgb * (3.0 - 2.0 * rgb);
  return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
}

void main() {
  vec2 frag = v_uv * u_res;
  vec2 p = (frag - 0.5 * u_res) / min(u_res.x, u_res.y);

  vec2 mp = (u_ptr * u_res - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec2 d = p - mp;
  float dist = length(d);

  float t = u_time;
  float pulse = exp(-2.6 * dist) * (0.35 + 0.65 * u_energy);
  p += normalize(d + 1e-4) * pulse * 0.10;

  float base = fbm(p * (2.4 + 0.4 * sin(t * 0.17)) + u_seed * 7.0);
  float rings = sin((length(p) * 5.8 - t * 0.85) + base * 2.2);
  float weave = sin((p.x * 3.6 + p.y * 2.9) + t * 0.6 + base * 3.0);

  float m = 0.55 + 0.45 * sin(rings * 0.9 + weave * 0.7);
  float hue = fract(0.62 + base * 0.55 + 0.08 * sin(t * 0.12) + 0.06 * weave);
  float sat = 0.55 + 0.18 * m;
  float lit = 0.84 - 0.08 * (0.5 - m) + 0.05 * pulse;

  vec3 col = hsl2rgb(vec3(hue, sat, clamp(lit, 0.72, 0.92)));

  float vign = smoothstep(1.4, 0.2, length(p));
  col = mix(vec3(0.97, 0.95, 0.92), col, 0.90 * vign + 0.10);

  outColor = vec4(col, 1.0);
}
`;

const VS_GL1 = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FS_GL1 = `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_ptr;
uniform float u_energy;
uniform float u_seed;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  vec2 shift = vec2(100.0, 100.0);
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02 + shift;
    a *= 0.5;
  }
  return v;
}

vec3 hsl2rgb(vec3 c) {
  vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  rgb = rgb * rgb * (3.0 - 2.0 * rgb);
  return c.z + c.y * (rgb - 0.5) * (1.0 - abs(2.0 * c.z - 1.0));
}

void main() {
  vec2 frag = v_uv * u_res;
  vec2 p = (frag - 0.5 * u_res) / min(u_res.x, u_res.y);

  vec2 mp = (u_ptr * u_res - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec2 d = p - mp;
  float dist = length(d);

  float t = u_time;
  float pulse = exp(-2.6 * dist) * (0.35 + 0.65 * u_energy);
  p += normalize(d + 1e-4) * pulse * 0.10;

  float base = fbm(p * (2.4 + 0.4 * sin(t * 0.17)) + u_seed * 7.0);
  float rings = sin((length(p) * 5.8 - t * 0.85) + base * 2.2);
  float weave = sin((p.x * 3.6 + p.y * 2.9) + t * 0.6 + base * 3.0);

  float m = 0.55 + 0.45 * sin(rings * 0.9 + weave * 0.7);
  float hue = fract(0.62 + base * 0.55 + 0.08 * sin(t * 0.12) + 0.06 * weave);
  float sat = 0.55 + 0.18 * m;
  float lit = 0.84 - 0.08 * (0.5 - m) + 0.05 * pulse;

  vec3 col = hsl2rgb(vec3(hue, sat, clamp(lit, 0.72, 0.92)));

  float vign = smoothstep(1.4, 0.2, length(p));
  col = mix(vec3(0.97, 0.95, 0.92), col, 0.90 * vign + 0.10);

  gl_FragColor = vec4(col, 1.0);
}
`;

let program = null;
let loc = null;

function initGL() {
  if (!gl) return false;
  const vs = isWebGL2 ? VS_GL2 : VS_GL1;
  const fs = isWebGL2 ? FS_GL2 : FS_GL1;
  program = linkProgram(vs, fs);
  gl.useProgram(program);

  const verts = new Float32Array([-1, -1, 3, -1, -1, 3]);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(program, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  loc = {
    u_res: gl.getUniformLocation(program, 'u_res'),
    u_time: gl.getUniformLocation(program, 'u_time'),
    u_ptr: gl.getUniformLocation(program, 'u_ptr'),
    u_energy: gl.getUniformLocation(program, 'u_energy'),
    u_seed: gl.getUniformLocation(program, 'u_seed'),
  };

  gl.clearColor(0.97, 0.95, 0.92, 1.0);
  return true;
}

if (gl) {
  try {
    initGL();
  } catch (err) {
    console.warn(err);
    fallback.hidden = false;
    document.querySelector('.hud')?.setAttribute('hidden', 'true');
    canvas.style.display = 'none';
    gl = null;
  }
}

function onPointer(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / Math.max(1, rect.width);
  const y = (e.clientY - rect.top) / Math.max(1, rect.height);
  state.pointer.x = clamp01(x);
  state.pointer.y = clamp01(1 - y);
}

canvas.addEventListener('pointermove', (e) => {
  onPointer(e);
});
canvas.addEventListener('pointerdown', (e) => {
  state.pointer.down = true;
  onPointer(e);
  state.energy = 1.0;
});
window.addEventListener('pointerup', () => {
  state.pointer.down = false;
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    setPaused(!state.paused);
  }
});

pauseBtn.addEventListener('click', () => setPaused(!state.paused));
resetBtn.addEventListener('click', () => {
  reseed();
  state.energy = 1.0;
});

// Audio: small, optional, gesture-gated
let audio = {
  ctx: null,
  gain: null,
  oscA: null,
  oscB: null,
  oscC: null,
  on: false,
};

function ensureAudio() {
  if (audio.ctx) return true;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  const ctx = new Ctx();
  const gain = ctx.createGain();
  gain.gain.value = 0.0;
  gain.connect(ctx.destination);

  const mkOsc = (type) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = 220;
    o.connect(gain);
    o.start();
    return o;
  };

  audio.ctx = ctx;
  audio.gain = gain;
  audio.oscA = mkOsc('sine');
  audio.oscB = mkOsc('triangle');
  audio.oscC = mkOsc('sine');
  audio.oscC.detune.value = 7;
  return true;
}

function setSound(on) {
  if (!on) {
    audio.on = false;
    soundBtn.textContent = 'Sound: off';
    if (audio.gain) audio.gain.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.03);
    return;
  }
  if (!ensureAudio()) return;
  audio.on = true;
  soundBtn.textContent = 'Sound: on';
  audio.ctx.resume?.();
}

soundBtn.addEventListener('click', () => setSound(!audio.on));

window.addEventListener(
  'resize',
  () => {
    resize();
  },
  { passive: true }
);

function tick(nowMs) {
  const dtMs = Math.max(0, Math.min(64, nowMs - state.lastFrameMs));
  state.lastFrameMs = nowMs;

  if (!state.paused) state.timeS += dtMs / 1000;

  const relax = 1.0 - Math.pow(0.001, dtMs / 16.666);
  state.pointerSmoothed.x += (state.pointer.x - state.pointerSmoothed.x) * relax;
  state.pointerSmoothed.y += (state.pointer.y - state.pointerSmoothed.y) * relax;

  state.energy = Math.max(0, state.energy - dtMs / 1000 * 0.8);
  if (state.pointer.down) state.energy = Math.min(1, state.energy + dtMs / 1000 * 1.6);

  if (gl && program && loc) {
    resize();
    gl.useProgram(program);
    gl.uniform2f(loc.u_res, state.width, state.height);
    gl.uniform1f(loc.u_time, state.timeS);
    gl.uniform2f(loc.u_ptr, state.pointerSmoothed.x, state.pointerSmoothed.y);
    gl.uniform1f(loc.u_energy, state.energy);
    gl.uniform1f(loc.u_seed, state.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  if (audio.on && audio.ctx && audio.gain) {
    const t = audio.ctx.currentTime;
    const x = state.pointerSmoothed.x;
    const y = state.pointerSmoothed.y;
    const base = 170 + x * 360;
    const wob = 1 + 0.03 * Math.sin(state.timeS * 0.9) + 0.02 * Math.cos(state.timeS * 1.3);
    const fA = base * wob;
    const fB = base * 0.5 * (0.92 + 0.16 * y);
    const fC = base * 1.49;
    audio.oscA.frequency.setTargetAtTime(fA, t, 0.02);
    audio.oscB.frequency.setTargetAtTime(fB, t, 0.02);
    audio.oscC.frequency.setTargetAtTime(fC, t, 0.02);

    const target = state.paused ? 0.0 : 0.06 + 0.12 * state.energy;
    audio.gain.gain.setTargetAtTime(target, t, 0.03);
  }

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
