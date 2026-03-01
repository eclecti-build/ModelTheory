/* eslint-disable no-console */

const $ = (sel) => /** @type {HTMLElement|null} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#gl"));
const stage = $("#stage");
const fallback = $("#fallback");
const help = $("#help");
const btnPause = /** @type {HTMLButtonElement} */ ($("#btnPause"));
const btnReseed = /** @type {HTMLButtonElement} */ ($("#btnReseed"));
const btnHelp = /** @type {HTMLButtonElement} */ ($("#btnHelp"));

/** @type {{x:number,y:number}} */
let mouse = { x: 0.5, y: 0.5 };
/** @type {{x:number,y:number,active:boolean}} */
let pin = { x: 0.5, y: 0.5, active: false };

let paused = false;
let zoom = 1.0;
let seed = Math.random() * 1000;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function setHelpOpen(open) {
  if (!help || !btnHelp) return;
  help.hidden = !open;
  btnHelp.setAttribute("aria-expanded", String(open));
}

function setPaused(next) {
  paused = next;
  if (btnPause) {
    btnPause.textContent = paused ? "Play" : "Pause";
    btnPause.setAttribute("aria-pressed", String(paused));
  }
}

function reseed() {
  seed = (seed + 0.6180339887498949 * 1000) % 1000;
}

function showFallback(message) {
  canvas.style.display = "none";
  if (fallback) fallback.hidden = false;
  if (message) console.warn(message);
}

function createGLContext() {
  /** @type {WebGLRenderingContext|null} */
  let gl = null;
  try {
    gl =
      canvas.getContext("webgl", { antialias: true, alpha: true, preserveDrawingBuffer: false }) ||
      canvas.getContext("experimental-webgl");
  } catch {
    gl = null;
  }
  return gl;
}

function compileShader(gl, type, source) {
  const sh = gl.createShader(type);
  if (!sh) throw new Error("shader alloc failed");
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || "unknown";
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

function createProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
  const prog = gl.createProgram();
  if (!prog) throw new Error("program alloc failed");
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || "unknown";
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

const VS = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = (a_pos + 1.0) * 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FS = `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform vec2 u_pin;
uniform float u_pinActive;
uniform float u_zoom;
uniform float u_seed;

float hash12(vec2 p) {
  vec3 p3  = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  float n = hash12(p);
  return vec2(n, hash12(p + n));
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = dot(hash22(i + vec2(0.0, 0.0)) - 0.5, f - vec2(0.0, 0.0));
  float b = dot(hash22(i + vec2(1.0, 0.0)) - 0.5, f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)) - 0.5, f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)) - 0.5, f - vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p + 0.17;
    a *= 0.55;
  }
  return v;
}

vec3 palette(float t) {
  vec3 a = vec3(0.96, 0.94, 0.90);
  vec3 b = vec3(0.30, 0.33, 0.36);
  vec3 c = vec3(0.95, 0.62, 0.67);
  vec3 d = vec3(0.46, 0.72, 0.92);
  return a + 0.30 * cos(6.28318 * (c * t + d));
}

float softCircle(vec2 p, vec2 c, float r) {
  float d = length(p - c);
  return 1.0 - smoothstep(r, r + 0.12, d);
}

void main() {
  vec2 res = u_res;
  vec2 uv = v_uv;
  vec2 p = (uv - 0.5);
  p.x *= res.x / max(1.0, res.y);

  float t = u_time;
  float z = max(0.25, u_zoom);
  vec2 mp = (u_mouse - 0.5);
  mp.x *= res.x / max(1.0, res.y);

  vec2 pp = (u_pin - 0.5);
  pp.x *= res.x / max(1.0, res.y);

  vec2 focus = mix(mp, pp, clamp(u_pinActive, 0.0, 1.0));
  float attract = exp(-2.5 * length(p - focus));

  vec2 warp = vec2(
    fbm(p * (2.0 + 1.2 / z) + vec2(0.0, t * 0.12) + u_seed),
    fbm(p * (2.0 + 1.2 / z) + vec2(t * 0.12, 0.0) - u_seed)
  );
  p += (warp - 0.12) * (0.35 + 0.9 * attract);

  float n1 = fbm(p * (2.2 / z) + vec2(0.0, t * 0.08) + u_seed * 0.7);
  float n2 = fbm(p * (4.6 / z) - vec2(t * 0.06, 0.0) - u_seed * 0.2);

  float ridges = abs(n2) + 0.35 * abs(n1);
  float lines = smoothstep(0.12, 0.70, ridges);

  float bands = sin((n1 * 2.9 + n2 * 1.7 + attract * 2.0) * 6.28318);
  float contour = smoothstep(-0.15, 0.85, bands);

  float g = 0.55 * lines + 0.45 * contour;
  g = pow(clamp(g, 0.0, 1.0), 1.15);

  vec3 col = palette(g);

  vec3 bg = vec3(0.964, 0.945, 0.905);
  col = mix(bg, col, 0.92);

  float dotA = softCircle(p, focus, 0.08);
  col = mix(col, vec3(0.12, 0.14, 0.18), 0.12 * dotA);

  float vign = smoothstep(1.25, 0.35, length(p));
  col = mix(bg, col, vign);

  gl_FragColor = vec4(col, 1.0);
}
`;

function boot() {
  if (!canvas || !stage) return;

  const gl = createGLContext();
  if (!gl) {
    showFallback("WebGL context not available");
    return;
  }

  /** @type {WebGLProgram} */
  let program;
  try {
    program = createProgram(gl, VS, FS);
  } catch (e) {
    showFallback(String(e));
    return;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const aPos = gl.getAttribLocation(program, "a_pos");
  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uMouse = gl.getUniformLocation(program, "u_mouse");
  const uPin = gl.getUniformLocation(program, "u_pin");
  const uPinActive = gl.getUniformLocation(program, "u_pinActive");
  const uZoom = gl.getUniformLocation(program, "u_zoom");
  const uSeed = gl.getUniformLocation(program, "u_seed");

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const rect = stage.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width * dpr));
    const h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  const reduceMotion = prefersReducedMotion();
  if (reduceMotion) setPaused(true);

  const start = performance.now();
  let last = start;
  let raf = 0;
  let timeOffset = 0;

  function frame(now) {
    raf = requestAnimationFrame(frame);
    resize();
    const dt = Math.min(60, now - last);
    last = now;
    if (!paused) timeOffset += dt;

    const t = timeOffset / 1000;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
    if (uTime) gl.uniform1f(uTime, t);
    if (uMouse) gl.uniform2f(uMouse, mouse.x, mouse.y);
    if (uPin) gl.uniform2f(uPin, pin.x, pin.y);
    if (uPinActive) gl.uniform1f(uPinActive, pin.active ? 1 : 0);
    if (uZoom) gl.uniform1f(uZoom, zoom);
    if (uSeed) gl.uniform1f(uSeed, seed);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function stop() {
    cancelAnimationFrame(raf);
  }

  stage.addEventListener(
    "pointermove",
    (e) => {
      const rect = stage.getBoundingClientRect();
      mouse.x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      mouse.y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    },
    { passive: true }
  );

  stage.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      const rect = stage.getBoundingClientRect();
      pin.x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      pin.y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
      pin.active = !pin.active;
    },
    { passive: true }
  );

  stage.addEventListener(
    "wheel",
    (e) => {
      const delta = Math.sign(e.deltaY);
      const next = zoom * (delta > 0 ? 1.08 : 0.92);
      zoom = clamp(next, 0.35, 4.0);
    },
    { passive: true }
  );

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      reseed();
      return;
    }
    if (e.key.toLowerCase() === "h") {
      if (help) setHelpOpen(help.hidden);
    }
    if (e.key.toLowerCase() === "p") {
      setPaused(!paused);
    }
  });

  if (btnPause) btnPause.addEventListener("click", () => setPaused(!paused));
  if (btnReseed) btnReseed.addEventListener("click", () => reseed());
  if (btnHelp)
    btnHelp.addEventListener("click", () => {
      if (!help) return;
      setHelpOpen(help.hidden);
    });

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("pagehide", stop, { passive: true });

  setHelpOpen(false);
  if (fallback) fallback.hidden = true;
  canvas.style.display = "block";

  requestAnimationFrame(frame);
}

boot();
