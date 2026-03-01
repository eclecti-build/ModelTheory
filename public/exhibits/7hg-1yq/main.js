const canvas = document.getElementById('gl');
const fallback = document.getElementById('fallback');

const soundBtn = document.getElementById('sound');
const pauseBtn = document.getElementById('pause');
const resetBtn = document.getElementById('reset');
const statusEl = document.getElementById('status');
const qualityEl = document.getElementById('quality');

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const state = {
  running: true,
  startTime: performance.now(),
  t: 0,
  pointer: {
    x: 0.5,
    y: 0.5,
    dx: 0,
    dy: 0,
    down: false,
    hasEverMoved: false,
  },
  dpr: 1,
  targetDpr: 1,
  fps: 60,
  fpsSmoothed: 60,
  lastFrame: performance.now(),
  gl: null,
  program: null,
  buffers: null,
  uniforms: null,
  audio: null,
};

function setStatus(text) {
  statusEl.textContent = text;
}

function setQuality(text) {
  qualityEl.textContent = text;
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function safeDpr() {
  const raw = window.devicePixelRatio || 1;
  return clamp(raw, 1, 2);
}

function getPointerFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / Math.max(1, r.width);
  const y = (e.clientY - r.top) / Math.max(1, r.height);
  return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
}

function attachPointer() {
  const onMove = (e) => {
    const p = getPointerFromEvent(e);
    state.pointer.dx = p.x - state.pointer.x;
    state.pointer.dy = p.y - state.pointer.y;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.hasEverMoved = true;
  };

  canvas.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      state.pointer.down = true;
      canvas.setPointerCapture?.(e.pointerId);
      onMove(e);
    },
    { passive: true }
  );
  canvas.addEventListener(
    'pointerup',
    () => {
      state.pointer.down = false;
    },
    { passive: true }
  );
  canvas.addEventListener(
    'pointercancel',
    () => {
      state.pointer.down = false;
    },
    { passive: true }
  );
}

function createGL() {
  const gl =
    canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    }) ||
    canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });

  return gl || null;
}

function compileShader(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const msg = gl.getShaderInfoLog(s) || 'Shader compile failed';
    gl.deleteShader(s);
    throw new Error(msg);
  }
  return s;
}

function linkProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const msg = gl.getProgramInfoLog(p) || 'Program link failed';
    gl.deleteProgram(p);
    throw new Error(msg);
  }
  return p;
}

function setupPipeline(gl) {
  const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;

  const vs = isWebGL2
    ? `#version 300 es
precision highp float;
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`
    : `
precision highp float;
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  const fs = isWebGL2
    ? `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPtr;
uniform vec2 uVel;
uniform float uDown;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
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
  float a = 0.55;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.52;
  }
  return v;
}

vec3 palette(float t) {
  vec3 a = vec3(0.94, 0.90, 0.84);
  vec3 b = vec3(0.40, 0.36, 0.33);
  vec3 c = vec3(0.58, 0.54, 0.51);
  vec3 d = vec3(0.20, 0.16, 0.12);
  return a + b * cos(6.28318 * (c * t + d));
}

void main() {
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);
  vec2 ptr = (uPtr - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);

  float t = uTime * 0.08;
  float v = clamp(length(uVel) * 8.0, 0.0, 1.0);
  float press = mix(0.35, 0.95, uDown);

  float d = length(p - ptr);
  vec2 swirl = vec2(-(p.y - ptr.y), (p.x - ptr.x));
  p += swirl * (0.22 + 0.28 * v) * exp(-d * 3.3) * press;

  vec2 q = p + vec2(0.0, t);
  float n1 = fbm(q * 2.2);
  float n2 = fbm((q + n1) * 2.0 + vec2(3.2, -1.7));
  float n3 = fbm((q + vec2(1.8, -2.1)) * 1.4 + n2);

  float bands = sin((p.x * 2.0 + n2 * 1.7 + t) * 2.0) + cos((p.y * 2.2 - n1 * 1.4 - t) * 2.1);
  float field = 0.55 * n3 + 0.25 * n2 + 0.12 * n1 + 0.08 * bands;

  float tint = 0.55 + 0.45 * smoothstep(0.0, 0.6, 0.8 - d);
  float hue = field * 0.55 + 0.35 * (uv.x - uv.y) + 0.08 * sin(t * 4.0);

  vec3 col = palette(hue);
  col = mix(col, vec3(0.99, 0.97, 0.93), 0.35);
  col *= 0.96 + 0.08 * tint;

  float grain = (hash21(uv * uRes + uTime) - 0.5) * 0.035;
  col += grain;

  col = clamp(col, 0.0, 1.0);
  outColor = vec4(col, 1.0);
}`
    : `
precision highp float;
varying vec2 vUv;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPtr;
uniform vec2 uVel;
uniform float uDown;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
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
  float a = 0.55;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.52;
  }
  return v;
}

vec3 palette(float t) {
  vec3 a = vec3(0.94, 0.90, 0.84);
  vec3 b = vec3(0.40, 0.36, 0.33);
  vec3 c = vec3(0.58, 0.54, 0.51);
  vec3 d = vec3(0.20, 0.16, 0.12);
  return a + b * cos(6.28318 * (c * t + d));
}

void main() {
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);
  vec2 ptr = (uPtr - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);

  float t = uTime * 0.08;
  float v = clamp(length(uVel) * 8.0, 0.0, 1.0);
  float press = mix(0.35, 0.95, uDown);

  float d = length(p - ptr);
  vec2 swirl = vec2(-(p.y - ptr.y), (p.x - ptr.x));
  p += swirl * (0.22 + 0.28 * v) * exp(-d * 3.3) * press;

  vec2 q = p + vec2(0.0, t);
  float n1 = fbm(q * 2.2);
  float n2 = fbm((q + n1) * 2.0 + vec2(3.2, -1.7));
  float n3 = fbm((q + vec2(1.8, -2.1)) * 1.4 + n2);

  float bands = sin((p.x * 2.0 + n2 * 1.7 + t) * 2.0) + cos((p.y * 2.2 - n1 * 1.4 - t) * 2.1);
  float field = 0.55 * n3 + 0.25 * n2 + 0.12 * n1 + 0.08 * bands;

  float tint = 0.55 + 0.45 * smoothstep(0.0, 0.6, 0.8 - d);
  float hue = field * 0.55 + 0.35 * (uv.x - uv.y) + 0.08 * sin(t * 4.0);

  vec3 col = palette(hue);
  col = mix(col, vec3(0.99, 0.97, 0.93), 0.35);
  col *= 0.96 + 0.08 * tint;

  float grain = (hash21(uv * uRes + uTime) - 0.5) * 0.035;
  col += grain;

  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;

  const program = linkProgram(gl, vs, fs);
  gl.useProgram(program);

  const pos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pos);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([
      -1, -1, //
      3, -1, //
      -1, 3,
    ]),
    gl.STATIC_DRAW
  );

  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {
    uRes: gl.getUniformLocation(program, 'uRes'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uPtr: gl.getUniformLocation(program, 'uPtr'),
    uVel: gl.getUniformLocation(program, 'uVel'),
    uDown: gl.getUniformLocation(program, 'uDown'),
  };

  return { program, pos, uniforms };
}

function resize() {
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(r.width * state.dpr));
  const h = Math.max(1, Math.floor(r.height * state.dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  if (state.gl) state.gl.viewport(0, 0, canvas.width, canvas.height);
}

function showFallback() {
  canvas.style.display = 'none';
  fallback.hidden = false;
  setStatus('Fallback');
  setQuality('SVG');
  pauseBtn.disabled = true;
  resetBtn.disabled = true;
  soundBtn.disabled = true;
}

function noteFps(now) {
  const dt = Math.max(1e-3, (now - state.lastFrame) / 1000);
  const fps = 1 / dt;
  state.fpsSmoothed = state.fpsSmoothed * 0.92 + fps * 0.08;
  state.fps = fps;
  state.lastFrame = now;
}

function autoQuality() {
  const base = safeDpr();
  const target = state.fpsSmoothed < 45 ? 1 : base;
  state.targetDpr = target;
  state.dpr = state.dpr * 0.85 + state.targetDpr * 0.15;
  const label = state.dpr < 1.25 ? 'Low' : state.dpr < 1.75 ? 'Medium' : 'High';
  setQuality(`Auto (${label})`);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function tick(now) {
  if (!state.running) return;
  noteFps(now);
  autoQuality();
  resize();

  const gl = state.gl;
  if (!gl || !state.program) return;

  const reduce = prefersReducedMotion();
  const elapsed = (now - state.startTime) / 1000;
  state.t = reduce ? elapsed * 0.35 : elapsed;

  const px = state.pointer.x;
  const py = 1 - state.pointer.y;
  const vx = state.pointer.dx;
  const vy = -state.pointer.dy;

  if (!state.pointer.hasEverMoved) {
    const a = 0.018 * (reduce ? 0.4 : 1);
    state.pointer.x = 0.5 + Math.cos(state.t * 0.55) * a;
    state.pointer.y = 0.5 + Math.sin(state.t * 0.45) * a;
  }

  gl.useProgram(state.program);
  gl.uniform2f(state.uniforms.uRes, canvas.width, canvas.height);
  gl.uniform1f(state.uniforms.uTime, state.t);
  gl.uniform2f(state.uniforms.uPtr, state.pointer.x, 1 - state.pointer.y);
  gl.uniform2f(state.uniforms.uVel, vx, vy);
  gl.uniform1f(state.uniforms.uDown, state.pointer.down ? 1 : 0);

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0.97, 0.95, 0.91, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  updateAudio();
  state.pointer.dx = lerp(state.pointer.dx, 0, 0.65);
  state.pointer.dy = lerp(state.pointer.dy, 0, 0.65);

  requestAnimationFrame(tick);
}

function start() {
  attachPointer();
  state.dpr = safeDpr();

  try {
    const gl = createGL();
    if (!gl) throw new Error('No WebGL context');
    state.gl = gl;

    const { program, uniforms } = setupPipeline(gl);
    state.program = program;
    state.uniforms = uniforms;

    fallback.hidden = true;
    canvas.style.display = 'block';
    setStatus('Running');
    requestAnimationFrame(tick);
  } catch {
    showFallback();
  }
}

function togglePause() {
  if (fallback.hidden === false) return;
  state.running = !state.running;
  pauseBtn.setAttribute('aria-pressed', state.running ? 'false' : 'true');
  pauseBtn.textContent = state.running ? 'Pause' : 'Resume';
  setStatus(state.running ? 'Running' : 'Paused');
  if (state.running) {
    state.lastFrame = performance.now();
    requestAnimationFrame(tick);
  } else {
    if (state.audio) state.audio.master.gain.setTargetAtTime(0, state.audio.ctx.currentTime, 0.03);
  }
}

function resetField() {
  state.pointer.x = 0.5;
  state.pointer.y = 0.5;
  state.pointer.dx = 0;
  state.pointer.dy = 0;
  state.pointer.hasEverMoved = false;
  state.startTime = performance.now();
}

function quantizeToScale(x) {
  const scale = [0, 2, 3, 5, 7, 9, 10];
  const steps = scale.length * 2;
  const idx = clamp(Math.floor(x * steps), 0, steps - 1);
  const oct = idx >= scale.length ? 1 : 0;
  const deg = scale[idx % scale.length];
  return { oct, deg };
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function setupAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  const tone = ctx.createGain();
  tone.gain.value = 0.18;
  tone.connect(master);

  const shimmer = ctx.createGain();
  shimmer.gain.value = 0.12;
  shimmer.connect(master);

  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.18;
  lfoGain.gain.value = 0.18;
  lfo.connect(lfoGain);
  lfoGain.connect(tone.gain);
  lfo.start();

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const osc3 = ctx.createOscillator();
  osc1.type = 'sine';
  osc2.type = 'triangle';
  osc3.type = 'sine';

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  const g3 = ctx.createGain();
  g1.gain.value = 0.0;
  g2.gain.value = 0.0;
  g3.gain.value = 0.0;

  osc1.connect(g1);
  osc2.connect(g2);
  osc3.connect(g3);
  g1.connect(tone);
  g2.connect(tone);
  g3.connect(shimmer);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 120;
  shimmer.disconnect();
  shimmer.connect(hp);
  hp.connect(master);

  osc1.start();
  osc2.start();
  osc3.start();

  return { ctx, master, tone, shimmer, osc1, osc2, osc3, g1, g2, g3 };
}

function toggleSound() {
  if (fallback.hidden === false) return;
  if (!state.audio) {
    state.audio = setupAudio();
    if (!state.audio) {
      soundBtn.textContent = 'Sound unavailable';
      soundBtn.disabled = true;
      return;
    }
    state.audio.master.gain.setTargetAtTime(0.35, state.audio.ctx.currentTime, 0.06);
    soundBtn.setAttribute('aria-pressed', 'true');
    soundBtn.textContent = 'Stop sound';
  } else {
    const a = state.audio;
    a.master.gain.setTargetAtTime(0, a.ctx.currentTime, 0.05);
    soundBtn.setAttribute('aria-pressed', 'false');
    soundBtn.textContent = 'Start sound';
  }
}

function updateAudio() {
  const a = state.audio;
  if (!a) return;
  if (!state.running) return;

  const speed = clamp(Math.hypot(state.pointer.dx, state.pointer.dy) * 45, 0, 1);
  const p = quantizeToScale(state.pointer.x);

  const root = 48 + p.deg + p.oct * 12;
  const chord = [0, 7, 10];
  const f1 = midiToHz(root + chord[0]);
  const f2 = midiToHz(root + chord[1]);
  const f3 = midiToHz(root + chord[2] + 12);

  const now = a.ctx.currentTime;
  const glide = 0.06;
  a.osc1.frequency.setTargetAtTime(f1, now, glide);
  a.osc2.frequency.setTargetAtTime(f2, now, glide);
  a.osc3.frequency.setTargetAtTime(f3, now, glide);

  const y = 1 - state.pointer.y;
  const focus = 0.35 + 0.65 * y;
  a.g1.gain.setTargetAtTime(0.09 * focus, now, 0.07);
  a.g2.gain.setTargetAtTime(0.065 * focus, now, 0.07);
  a.g3.gain.setTargetAtTime(0.04 * (0.25 + 0.75 * speed), now, 0.09);
}

pauseBtn.addEventListener('click', togglePause);
resetBtn.addEventListener('click', resetField);
soundBtn.addEventListener('click', toggleSound);

start();
