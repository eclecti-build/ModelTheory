(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const el = {
    stage: $("#stage"),
    canvas: /** @type {HTMLCanvasElement} */ ($("#gl")),
    fallback: $("#fallback"),
    status: $("#status"),
    seedReadout: $("#seedReadout"),
    sound: /** @type {HTMLButtonElement} */ ($("#sound")),
    pause: /** @type {HTMLButtonElement} */ ($("#pause")),
    newSeed: /** @type {HTMLButtonElement} */ ($("#newSeed")),
    reset: /** @type {HTMLButtonElement} */ ($("#reset")),
    flow: /** @type {HTMLInputElement} */ ($("#flow")),
    grain: /** @type {HTMLInputElement} */ ($("#grain")),
    bloom: /** @type {HTMLInputElement} */ ($("#bloom")),
  };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const nowSec = () => performance.now() * 0.001;

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function makeSeed() {
    const u = crypto.getRandomValues(new Uint32Array(4));
    const s =
      u[0].toString(16).padStart(8, "0") +
      u[1].toString(16).padStart(8, "0") +
      u[2].toString(16).padStart(8, "0") +
      u[3].toString(16).padStart(8, "0");
    return s.slice(0, 12);
  }

  function hash12ToFloat01(seed12) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed12.length; i++) {
      h ^= seed12.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return (h >>> 0) / 4294967295;
  }

  function seedToVec3(seed12, a, b, c) {
    const f = hash12ToFloat01(seed12);
    const x = (Math.sin((f + a) * 6.283185307) * 0.5 + 0.5);
    const y = (Math.sin((f + b) * 6.283185307) * 0.5 + 0.5);
    const z = (Math.sin((f + c) * 6.283185307) * 0.5 + 0.5);
    return [x, y, z];
  }

  const state = {
    running: true,
    paused: prefersReducedMotion(),
    hasFocus: false,
    seed: makeSeed(),
    pointer: { x: 0.5, y: 0.5, down: 0 },
    pointerVel: { x: 0, y: 0 },
    knobs: {
      flow: 0.62,
      grain: 0.28,
      bloom: 0.38,
    },
    audio: {
      on: false,
      ctx: /** @type {AudioContext | null} */ (null),
      master: /** @type {GainNode | null} */ (null),
      filter: /** @type {BiquadFilterNode | null} */ (null),
      oscA: /** @type {OscillatorNode | null} */ (null),
      oscB: /** @type {OscillatorNode | null} */ (null),
      lfo: /** @type {OscillatorNode | null} */ (null),
      lfoGain: /** @type {GainNode | null} */ (null),
      beat: 0,
      beatTarget: 0,
      lastBeatT: 0,
      tempo: 92,
    },
  };

  function setStatus(s) {
    if (el.status) el.status.textContent = s;
  }

  function setSeed(seed12) {
    state.seed = seed12;
    el.seedReadout.textContent = `seed ${seed12}`;
  }

  setSeed(state.seed);

  function readKnobsFromUI() {
    state.knobs.flow = clamp(parseFloat(el.flow.value) / 100, 0, 1);
    state.knobs.grain = clamp(parseFloat(el.grain.value) / 100, 0, 1);
    state.knobs.bloom = clamp(parseFloat(el.bloom.value) / 100, 0, 1);
  }

  function setKnobsUI() {
    el.flow.value = String(Math.round(state.knobs.flow * 100));
    el.grain.value = String(Math.round(state.knobs.grain * 100));
    el.bloom.value = String(Math.round(state.knobs.bloom * 100));
  }

  setKnobsUI();

  function saveSettings() {
    try {
      const payload = {
        seed: state.seed,
        knobs: state.knobs,
        audioOn: state.audio.on,
      };
      localStorage.setItem("wc3-fa0", JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem("wc3-fa0");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (typeof p.seed === "string" && p.seed.length >= 6) setSeed(p.seed.slice(0, 12));
      if (p.knobs && typeof p.knobs === "object") {
        if (typeof p.knobs.flow === "number") state.knobs.flow = clamp(p.knobs.flow, 0, 1);
        if (typeof p.knobs.grain === "number") state.knobs.grain = clamp(p.knobs.grain, 0, 1);
        if (typeof p.knobs.bloom === "number") state.knobs.bloom = clamp(p.knobs.bloom, 0, 1);
        setKnobsUI();
      }
      if (typeof p.audioOn === "boolean") state.audio.on = p.audioOn;
    } catch {
      // ignore
    }
  }

  loadSettings();

  function updateButtons() {
    el.pause.setAttribute("aria-pressed", String(state.paused));
    el.pause.textContent = state.paused ? "Resume" : "Pause";

    el.sound.setAttribute("aria-pressed", String(state.audio.on));
    el.sound.textContent = state.audio.on ? "Sound: on" : "Sound: off";
  }

  updateButtons();

  function supportsWebGL2() {
    try {
      return !!el.canvas.getContext("webgl2", { antialias: false, depth: false, stencil: false });
    } catch {
      return false;
    }
  }

  /** @type {WebGL2RenderingContext | null} */
  let gl = null;
  /** @type {WebGLProgram | null} */
  let program = null;
  /** @type {WebGLVertexArrayObject | null} */
  let vao = null;

  const u = {
    time: /** @type {WebGLUniformLocation | null} */ (null),
    res: /** @type {WebGLUniformLocation | null} */ (null),
    pointer: /** @type {WebGLUniformLocation | null} */ (null),
    pointerVel: /** @type {WebGLUniformLocation | null} */ (null),
    down: /** @type {WebGLUniformLocation | null} */ (null),
    seedA: /** @type {WebGLUniformLocation | null} */ (null),
    seedB: /** @type {WebGLUniformLocation | null} */ (null),
    seedC: /** @type {WebGLUniformLocation | null} */ (null),
    flow: /** @type {WebGLUniformLocation | null} */ (null),
    grain: /** @type {WebGLUniformLocation | null} */ (null),
    bloom: /** @type {WebGLUniformLocation | null} */ (null),
    beat: /** @type {WebGLUniformLocation | null} */ (null),
  };

  const vertSrc = `#version 300 es
precision highp float;
out vec2 vUv;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  const fragSrc = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform float uTime;
uniform vec2 uRes;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uDown;
uniform vec3 uSeedA;
uniform vec3 uSeedB;
uniform vec3 uSeedC;
uniform float uFlow;
uniform float uGrain;
uniform float uBloom;
uniform float uBeat;

float hash21(vec2 p){
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

vec3 cosinePalette(float t, vec3 a, vec3 b, vec3 c){
  return a + b * cos(6.283185307 * (c * t + vec3(0.0, 0.33, 0.67)));
}

float softPulse(float x){
  x = clamp(x, 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}

void main(){
  vec2 uv = vUv;
  vec2 p = (uv - 0.5);
  p.x *= uRes.x / max(uRes.y, 1.0);

  vec2 ptr = uPointer - 0.5;
  ptr.x *= uRes.x / max(uRes.y, 1.0);
  float d = length(p - ptr);

  float t = uTime;
  float flow = mix(0.12, 1.20, uFlow);
  float beat = softPulse(uBeat);

  vec2 q = p;
  q += 0.22 * sin(vec2(1.2, 1.7) * (t * flow) + vec2(2.0, 3.0));
  q += 0.11 * cos(vec2(2.1, 1.4) * (t * flow) + vec2(1.0, 4.0));

  float pull = (0.22 + 0.18 * beat) * uDown * exp(-6.0 * d);
  q += pull * normalize(p - ptr + 1e-5) * (0.4 + 0.6 * sin(t * 0.9));
  q += (0.12 * uDown) * uPointerVel * exp(-4.5 * d);

  float w = 0.0;
  w += sin(3.0 * q.x + 2.2 * q.y + t * (0.6 * flow + 0.2));
  w += sin(2.6 * q.x - 3.3 * q.y - t * (0.45 * flow + 0.25));
  w += cos(4.2 * q.x + 1.6 * q.y + t * (0.35 * flow + 0.35));
  w *= 0.33;

  float ridge = abs(sin(w * 2.2 + t * 0.15));
  float bands = 0.55 + 0.45 * sin(w * 3.1 + 1.2 * sin(t * 0.12));
  float v = mix(bands, ridge, 0.35 + 0.20 * beat);

  vec3 a = mix(vec3(0.56, 0.54, 0.50), uSeedA, 0.55);
  vec3 b = mix(vec3(0.22, 0.25, 0.28), uSeedB, 0.75);
  vec3 c = mix(vec3(0.95, 0.73, 0.86), uSeedC, 0.65);
  vec3 col = cosinePalette(v + 0.07 * sin(t * 0.08), a, b, c);

  float vign = smoothstep(1.05, 0.25, length(p));
  col *= mix(0.95, 1.08 + 0.10 * beat, vign);

  float n = hash21(uv * uRes + fract(t) * 19.7) - 0.5;
  col += n * (0.10 * uGrain);

  float bloom = mix(0.0, 1.0, uBloom);
  float light = pow(clamp(dot(col, vec3(0.333)), 0.0, 1.0), 2.1);
  col += bloom * (0.35 + 0.35 * beat) * light * vec3(0.20, 0.16, 0.10);

  col = clamp(col, 0.0, 1.0);
  outColor = vec4(col, 1.0);
}`;

  function compileShader(type, src) {
    if (!gl) return null;
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh) || "Unknown shader error";
      gl.deleteShader(sh);
      throw new Error(msg);
    }
    return sh;
  }

  function initGL() {
    if (!supportsWebGL2()) return false;
    gl = /** @type {WebGL2RenderingContext} */ (el.canvas.getContext("webgl2", { antialias: false, depth: false, stencil: false }));
    if (!gl) return false;

    const vs = compileShader(gl.VERTEX_SHADER, vertSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return false;

    program = gl.createProgram();
    if (!program) return false;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(program) || "Unknown program link error";
      throw new Error(msg);
    }

    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    gl.useProgram(program);
    u.time = gl.getUniformLocation(program, "uTime");
    u.res = gl.getUniformLocation(program, "uRes");
    u.pointer = gl.getUniformLocation(program, "uPointer");
    u.pointerVel = gl.getUniformLocation(program, "uPointerVel");
    u.down = gl.getUniformLocation(program, "uDown");
    u.seedA = gl.getUniformLocation(program, "uSeedA");
    u.seedB = gl.getUniformLocation(program, "uSeedB");
    u.seedC = gl.getUniformLocation(program, "uSeedC");
    u.flow = gl.getUniformLocation(program, "uFlow");
    u.grain = gl.getUniformLocation(program, "uGrain");
    u.bloom = gl.getUniformLocation(program, "uBloom");
    u.beat = gl.getUniformLocation(program, "uBeat");

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

    return true;
  }

  function showFallback(note) {
    el.canvas.style.display = "none";
    el.fallback.hidden = false;
    setStatus(note || "WebGL fallback");
  }

  function hideFallback() {
    el.canvas.style.display = "block";
    el.fallback.hidden = true;
  }

  function resize() {
    const r = el.stage.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const w = Math.max(1, Math.floor(r.width * dpr));
    const h = Math.max(1, Math.floor(r.height * dpr));
    if (el.canvas.width !== w || el.canvas.height !== h) {
      el.canvas.width = w;
      el.canvas.height = h;
      if (gl) {
        gl.viewport(0, 0, w, h);
      }
    }
  }

  function stagePointerPos(ev) {
    const r = el.stage.getBoundingClientRect();
    const x = clamp((ev.clientX - r.left) / Math.max(r.width, 1), 0, 1);
    const y = clamp((ev.clientY - r.top) / Math.max(r.height, 1), 0, 1);
    return { x, y };
  }

  function nudgePointer(dx, dy) {
    const x = clamp(state.pointer.x + dx, 0, 1);
    const y = clamp(state.pointer.y + dy, 0, 1);
    state.pointerVel.x = (x - state.pointer.x) * 6.0;
    state.pointerVel.y = (y - state.pointer.y) * 6.0;
    state.pointer.x = x;
    state.pointer.y = y;
  }

  el.stage.addEventListener("pointerdown", (ev) => {
    el.stage.setPointerCapture(ev.pointerId);
    const p = stagePointerPos(ev);
    state.pointer.down = 1;
    state.pointerVel.x = (p.x - state.pointer.x) * 10.0;
    state.pointerVel.y = (p.y - state.pointer.y) * 10.0;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.hasFocus = true;
  });

  el.stage.addEventListener("pointermove", (ev) => {
    const p = stagePointerPos(ev);
    const dx = p.x - state.pointer.x;
    const dy = p.y - state.pointer.y;
    state.pointerVel.x = dx * 10.0;
    state.pointerVel.y = dy * 10.0;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  });

  el.stage.addEventListener("pointerup", () => {
    state.pointer.down = 0;
  });

  el.stage.addEventListener("pointercancel", () => {
    state.pointer.down = 0;
  });

  el.stage.addEventListener("mouseenter", () => {
    state.hasFocus = true;
  });

  window.addEventListener("keydown", (ev) => {
    if (!state.hasFocus) return;
    const step = ev.shiftKey ? 0.02 : 0.008;
    if (ev.key === "ArrowLeft") nudgePointer(-step, 0);
    else if (ev.key === "ArrowRight") nudgePointer(step, 0);
    else if (ev.key === "ArrowUp") nudgePointer(0, -step);
    else if (ev.key === "ArrowDown") nudgePointer(0, step);
    else return;
    ev.preventDefault();
  });

  function initAudioIfNeeded() {
    if (state.audio.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;

    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    filter.connect(master);

    const oscA = ctx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.value = 110;
    oscA.connect(filter);

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.value = 220;
    oscB.connect(filter);

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = state.audio.tempo / 60;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.18;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    oscA.start();
    oscB.start();
    lfo.start();

    state.audio.ctx = ctx;
    state.audio.master = master;
    state.audio.filter = filter;
    state.audio.oscA = oscA;
    state.audio.oscB = oscB;
    state.audio.lfo = lfo;
    state.audio.lfoGain = lfoGain;
  }

  function setAudio(on) {
    state.audio.on = on;
    updateButtons();
    saveSettings();

    if (!on) {
      state.audio.beatTarget = 0;
      if (state.audio.master) state.audio.master.gain.setTargetAtTime(0.0001, state.audio.ctx.currentTime, 0.08);
      return;
    }

    initAudioIfNeeded();
    if (!state.audio.ctx || !state.audio.master) return;
    state.audio.ctx.resume().catch(() => {});
    state.audio.master.gain.setTargetAtTime(0.07, state.audio.ctx.currentTime, 0.05);
  }

  function resetAll() {
    state.pointer.x = 0.5;
    state.pointer.y = 0.5;
    state.pointer.down = 0;
    state.pointerVel.x = 0;
    state.pointerVel.y = 0;
    state.knobs.flow = 0.62;
    state.knobs.grain = 0.28;
    state.knobs.bloom = 0.38;
    setKnobsUI();
    readKnobsFromUI();
    saveSettings();
  }

  el.pause.addEventListener("click", () => {
    state.paused = !state.paused;
    updateButtons();
  });

  el.sound.addEventListener("click", () => {
    setAudio(!state.audio.on);
  });

  el.newSeed.addEventListener("click", () => {
    setSeed(makeSeed());
    saveSettings();
  });

  el.reset.addEventListener("click", () => {
    resetAll();
  });

  el.flow.addEventListener("input", () => {
    readKnobsFromUI();
    saveSettings();
  });
  el.grain.addEventListener("input", () => {
    readKnobsFromUI();
    saveSettings();
  });
  el.bloom.addEventListener("input", () => {
    readKnobsFromUI();
    saveSettings();
  });

  if (state.audio.on) {
    // Do not start audio without a gesture. Just reflect state in UI.
    updateButtons();
    state.audio.on = false;
    updateButtons();
  }

  function beatStep(t) {
    const a = state.audio;
    const period = 60 / a.tempo;
    if (t - a.lastBeatT > period) {
      a.lastBeatT += period * Math.floor((t - a.lastBeatT) / period);
      a.beatTarget = 1;
    }
    a.beatTarget *= 0.86;
    a.beat = lerp(a.beat, a.beatTarget, 0.12);
  }

  function updateAudioParams(t) {
    const a = state.audio;
    if (!a.on || !a.ctx || !a.filter || !a.oscA || !a.oscB) return;
    beatStep(t);

    const k = state.knobs.flow;
    const base = lerp(85, 150, k);
    const spread = lerp(1.7, 2.25, 1 - k);
    a.oscA.frequency.setTargetAtTime(base, a.ctx.currentTime, 0.03);
    a.oscB.frequency.setTargetAtTime(base * spread, a.ctx.currentTime, 0.03);

    const f = lerp(650, 1550, state.knobs.bloom) + 420 * a.beat;
    a.filter.frequency.setTargetAtTime(f, a.ctx.currentTime, 0.04);
  }

  function render(t) {
    if (!gl || !program || !vao) return;
    resize();

    gl.useProgram(program);
    gl.bindVertexArray(vao);

    const w = el.canvas.width;
    const h = el.canvas.height;

    const seedA = seedToVec3(state.seed, 0.10, 0.33, 0.78);
    const seedB = seedToVec3(state.seed, 0.51, 0.19, 0.93);
    const seedC = seedToVec3(state.seed, 0.72, 0.41, 0.07);

    if (u.time) gl.uniform1f(u.time, t);
    if (u.res) gl.uniform2f(u.res, w, h);
    if (u.pointer) gl.uniform2f(u.pointer, state.pointer.x, state.pointer.y);
    if (u.pointerVel) gl.uniform2f(u.pointerVel, state.pointerVel.x, state.pointerVel.y);
    if (u.down) gl.uniform1f(u.down, state.pointer.down);
    if (u.seedA) gl.uniform3f(u.seedA, seedA[0], seedA[1], seedA[2]);
    if (u.seedB) gl.uniform3f(u.seedB, seedB[0], seedB[1], seedB[2]);
    if (u.seedC) gl.uniform3f(u.seedC, seedC[0], seedC[1], seedC[2]);
    if (u.flow) gl.uniform1f(u.flow, state.knobs.flow);
    if (u.grain) gl.uniform1f(u.grain, state.knobs.grain);
    if (u.bloom) gl.uniform1f(u.bloom, state.knobs.bloom);
    if (u.beat) gl.uniform1f(u.beat, state.audio.beat);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    state.pointerVel.x *= 0.86;
    state.pointerVel.y *= 0.86;
  }

  function tick() {
    if (!state.running) return;
    const t = nowSec();

    if (!state.paused) {
      updateAudioParams(t);
      render(t);
      setStatus(state.audio.on ? "Running with sound" : "Running");
    } else {
      setStatus("Paused");
      if (state.audio.on) updateAudioParams(t);
    }

    requestAnimationFrame(tick);
  }

  try {
    const ok = initGL();
    if (!ok) {
      showFallback("WebGL not available");
      return;
    }
    hideFallback();
    readKnobsFromUI();
    resize();
    updateButtons();
    setStatus(state.paused ? "Paused" : "Running");
    requestAnimationFrame(tick);
  } catch (err) {
    showFallback("Shader error");
    const msg = err instanceof Error ? err.message : String(err);
    setStatus(`Error: ${msg}`);
  }
})();
