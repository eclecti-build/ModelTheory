(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement|null} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($("#gl"));
  const fallback = /** @type {HTMLElement} */ ($("#fallback"));
  const btnSound = /** @type {HTMLButtonElement} */ ($("#btnSound"));
  const btnPause = /** @type {HTMLButtonElement} */ ($("#btnPause"));
  const quality = /** @type {HTMLInputElement} */ ($("#quality"));

  const KEY = "mt:9b3-uci:v1";

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /** @type {{quality:number, paused:boolean, sound:boolean, seed:number}} */
  let settings = {
    quality: 0.85,
    paused: prefersReducedMotion,
    sound: false,
    seed: Math.floor(Math.random() * 1e9),
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed !== "object" || !parsed) return;
      if (typeof parsed.quality === "number") settings.quality = clamp(parsed.quality, 0.5, 1);
      if (typeof parsed.paused === "boolean") settings.paused = parsed.paused;
      if (typeof parsed.sound === "boolean") settings.sound = parsed.sound;
      if (typeof parsed.seed === "number") settings.seed = Math.floor(parsed.seed);
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }

  loadSettings();

  quality.value = String(settings.quality);
  btnPause.setAttribute("aria-pressed", String(settings.paused));
  btnPause.textContent = settings.paused ? "Resume" : "Pause";
  btnSound.setAttribute("aria-pressed", String(settings.sound));
  btnSound.textContent = settings.sound ? "Sound: on" : "Sound: off";

  /** @type {{x:number,y:number,dx:number,dy:number,down:boolean}} */
  const pointer = { x: 0.5, y: 0.5, dx: 0, dy: 0, down: false };

  function setFallbackPointerVars() {
    const mx = Math.round(pointer.x * 1000) / 10;
    const my = Math.round(pointer.y * 1000) / 10;
    document.documentElement.style.setProperty("--mx", `${mx}%`);
    document.documentElement.style.setProperty("--my", `${my}%`);
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const y = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    pointer.dx = x - pointer.x;
    pointer.dy = y - pointer.y;
    pointer.x = x;
    pointer.y = y;
    setFallbackPointerVars();
  }

  function onPointerDown() {
    pointer.down = true;
    if (settings.sound) audioEnsure();
  }

  function onPointerUp() {
    pointer.down = false;
  }

  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerUp, { passive: true });

  setFallbackPointerVars();

  // Audio (optional)
  /** @type {AudioContext|null} */
  let audioCtx = null;
  /** @type {{master:GainNode, a:OscillatorNode, b:OscillatorNode, n:AudioBufferSourceNode, nGain:GainNode, filter:BiquadFilterNode}|null} */
  let audioNodes = null;
  let audioEnergy = 0;

  function makeNoiseBuffer(ctx) {
    const sampleRate = ctx.sampleRate;
    const dur = 1.0;
    const buf = ctx.createBuffer(1, Math.floor(sampleRate * dur), sampleRate);
    const data = buf.getChannelData(0);
    let x1 = 0.0;
    let x2 = 0.0;
    let x3 = 0.0;
    let x4 = 0.0;
    for (let i = 0; i < data.length; i++) {
      // 4-pole-ish filtered noise (soft, not harsh)
      const white = Math.random() * 2 - 1;
      x1 = 0.98 * x1 + 0.02 * white;
      x2 = 0.98 * x2 + 0.02 * x1;
      x3 = 0.98 * x3 + 0.02 * x2;
      x4 = 0.98 * x4 + 0.02 * x3;
      data[i] = x4 * 0.6;
    }
    return buf;
  }

  function audioEnsure() {
    if (audioCtx && audioNodes) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    const master = audioCtx.createGain();
    master.gain.value = 0.0;
    master.connect(audioCtx.destination);

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.7;
    filter.connect(master);

    const a = audioCtx.createOscillator();
    a.type = "sine";
    const aGain = audioCtx.createGain();
    aGain.gain.value = 0.0;
    a.connect(aGain).connect(filter);
    a.start();

    const b = audioCtx.createOscillator();
    b.type = "triangle";
    const bGain = audioCtx.createGain();
    bGain.gain.value = 0.0;
    b.connect(bGain).connect(filter);
    b.start();

    const n = audioCtx.createBufferSource();
    n.buffer = makeNoiseBuffer(audioCtx);
    n.loop = true;
    const nGain = audioCtx.createGain();
    nGain.gain.value = 0.0;
    n.connect(nGain).connect(filter);
    n.start();

    audioNodes = { master, a, b, n, nGain, filter };

    // Keep references to gains on nodes for updates
    audioNodes._aGain = aGain;
    audioNodes._bGain = bGain;
  }

  function audioSet(on) {
    settings.sound = on;
    btnSound.setAttribute("aria-pressed", String(on));
    btnSound.textContent = on ? "Sound: on" : "Sound: off";
    saveSettings();

    if (!on) {
      audioEnergy = 0;
      if (audioNodes) {
        audioNodes.master.gain.setTargetAtTime(0.0, audioCtx?.currentTime ?? 0, 0.06);
        audioNodes._aGain.gain.setTargetAtTime(0.0, audioCtx?.currentTime ?? 0, 0.06);
        audioNodes._bGain.gain.setTargetAtTime(0.0, audioCtx?.currentTime ?? 0, 0.06);
        audioNodes.nGain.gain.setTargetAtTime(0.0, audioCtx?.currentTime ?? 0, 0.06);
      }
      return;
    }

    audioEnsure();
    if (!audioCtx || !audioNodes) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  }

  btnSound.addEventListener("click", () => audioSet(!settings.sound));

  // WebGL
  /** @type {WebGL2RenderingContext|null} */
  let gl = null;

  function glInit() {
    gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false });
    if (!gl) return false;
    return true;
  }

  const vert = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

  const frag = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;     // 0..1
uniform float uDown;       // 0 or 1
uniform float uEnergy;     // 0..1
uniform float uSeed;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i + vec2(0.0, 0.0));
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p + 0.07;
    a *= 0.52;
  }
  return v;
}

vec3 palette(float t) {
  vec3 a = vec3(0.92, 0.87, 0.77);
  vec3 b = vec3(0.24, 0.48, 0.56);
  vec3 c = vec3(0.84, 0.62, 0.34);
  vec3 d = vec3(0.22, 0.35, 0.43);
  return a + b * cos(6.2831853 * (c * t + d));
}

void main() {
  vec2 uv = vUv;
  vec2 px = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);

  vec2 p = uPointer - 0.5;
  p.x *= uRes.x / uRes.y;
  float press = mix(0.35, 0.95, uDown);
  float e = clamp(uEnergy, 0.0, 1.0);

  float t = uTime * (0.26 + 0.24 * e);
  vec2 warp = px;
  float r = length(warp - p);
  float bend = press / (0.18 + r * 1.35);
  warp += (warp - p) * bend * 0.045;

  float n1 = fbm(warp * 2.3 + vec2(0.0, t) + uSeed * 0.000001);
  float n2 = fbm((warp + n1) * 3.2 - vec2(t * 0.8, t * 0.35));
  float ridges = 1.0 - abs(2.0 * n2 - 1.0);
  ridges = smoothstep(0.05, 0.92, ridges);

  float glow = exp(-r * (2.2 - 0.9 * press)) * (0.4 + 0.8 * e);
  float field = 0.55 * n1 + 0.35 * n2 + 0.45 * ridges + 0.25 * glow;

  vec3 col = palette(field);

  // "glass" highlight
  float sheen = pow(clamp(dot(normalize(vec3(dFdx(field), dFdy(field), 0.35)), normalize(vec3(-0.6, 0.8, 0.9))), 0.0, 1.0), 8.0);
  col += vec3(0.22, 0.28, 0.30) * sheen;

  // keep it airy
  col = mix(vec3(0.97, 0.94, 0.88), col, 0.88);

  // subtle vignette
  float v = smoothstep(1.12, 0.2, length(px));
  col *= 0.86 + 0.18 * v;

  // dither
  float d = hash21(uv * uRes + uTime) - 0.5;
  col += d * 0.008;

  outColor = vec4(col, 1.0);
}
`;

  function compileShader(type, src) {
    if (!gl) return null;
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(vsSrc, fsSrc) {
    if (!gl) return null;
    const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  /** @type {WebGLProgram|null} */
  let prog = null;
  /** @type {WebGLVertexArrayObject|null} */
  let vao = null;
  const uni = {
    uRes: null,
    uTime: null,
    uPointer: null,
    uDown: null,
    uEnergy: null,
    uSeed: null,
  };

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const q = clamp(settings.quality, 0.5, 1);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr * q));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr * q));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      if (gl) gl.viewport(0, 0, w, h);
    }
  }

  window.addEventListener("resize", resize, { passive: true });

  function showFallback() {
    canvas.style.display = "none";
    fallback.hidden = false;
  }

  function init() {
    if (!canvas) return;
    if (!glInit()) {
      showFallback();
      return;
    }

    prog = createProgram(vert, frag);
    if (!prog) {
      showFallback();
      return;
    }

    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    uni.uRes = gl.getUniformLocation(prog, "uRes");
    uni.uTime = gl.getUniformLocation(prog, "uTime");
    uni.uPointer = gl.getUniformLocation(prog, "uPointer");
    uni.uDown = gl.getUniformLocation(prog, "uDown");
    uni.uEnergy = gl.getUniformLocation(prog, "uEnergy");
    uni.uSeed = gl.getUniformLocation(prog, "uSeed");

    gl.useProgram(prog);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    resize();
    if (settings.sound) audioEnsure();
  }

  init();

  function pauseSet(paused) {
    settings.paused = paused;
    btnPause.setAttribute("aria-pressed", String(paused));
    btnPause.textContent = paused ? "Resume" : "Pause";
    saveSettings();
  }

  btnPause.addEventListener("click", () => pauseSet(!settings.paused));

  quality.addEventListener("input", () => {
    const v = Number(quality.value);
    if (!Number.isFinite(v)) return;
    settings.quality = clamp(v, 0.5, 1);
    saveSettings();
    resize();
  });

  function reseed() {
    settings.seed = Math.floor(Math.random() * 1e9);
    saveSettings();
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      pauseSet(!settings.paused);
      return;
    }
    if (e.key === "m" || e.key === "M") {
      audioSet(!settings.sound);
      return;
    }
    if (e.key === "r" || e.key === "R") {
      reseed();
      return;
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (!settings.paused) pauseSet(true);
      return;
    }
    if (!prefersReducedMotion) pauseSet(false);
  });

  let raf = 0;
  let t0 = performance.now();

  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (!gl || !prog || !vao) return;

    resize();
    if (settings.paused) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - t0) / 1000));
    t0 = now;

    const speed = Math.hypot(pointer.dx, pointer.dy) / Math.max(1e-6, dt);
    pointer.dx *= 0.85;
    pointer.dy *= 0.85;
    const targetEnergy = clamp(speed * 0.25 + (pointer.down ? 0.22 : 0.0), 0, 1);
    audioEnergy = lerp(audioEnergy, targetEnergy, 0.06);

    if (settings.sound && audioCtx && audioNodes) {
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});

      const time = audioCtx.currentTime;
      const base = 120 + pointer.x * 220;
      const mod = 0.5 + 0.5 * Math.sin((now / 1000) * 0.6);
      const f1 = base * (1.0 + 0.12 * mod);
      const f2 = (base * 1.5 + 50) * (1.0 - 0.08 * mod);
      audioNodes.a.frequency.setTargetAtTime(f1, time, 0.05);
      audioNodes.b.frequency.setTargetAtTime(f2, time, 0.05);

      const amp = 0.02 + 0.10 * audioEnergy;
      const press = pointer.down ? 1 : 0;

      audioNodes.master.gain.setTargetAtTime(0.20, time, 0.12);
      audioNodes._aGain.gain.setTargetAtTime(amp * (0.6 + 0.4 * press), time, 0.07);
      audioNodes._bGain.gain.setTargetAtTime(amp * 0.75, time, 0.07);
      audioNodes.nGain.gain.setTargetAtTime(amp * 0.12, time, 0.07);
      audioNodes.filter.frequency.setTargetAtTime(650 + 1600 * (pointer.y * 0.8 + 0.2) + 900 * press, time, 0.08);
    }

    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.uniform2f(uni.uRes, canvas.width, canvas.height);
    gl.uniform1f(uni.uTime, now / 1000);
    gl.uniform2f(uni.uPointer, pointer.x, 1 - pointer.y);
    gl.uniform1f(uni.uDown, pointer.down ? 1 : 0);
    gl.uniform1f(uni.uEnergy, audioEnergy);
    gl.uniform1f(uni.uSeed, settings.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  raf = requestAnimationFrame(tick);

  // If WebGL is absent, keep a small interactive response in fallback mode.
  if (!gl) {
    fallback.hidden = false;
    document.documentElement.style.setProperty("--mx", "50%");
    document.documentElement.style.setProperty("--my", "50%");
  }
})();
