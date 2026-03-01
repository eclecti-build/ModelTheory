(() => {
  const $ = (sel) => document.querySelector(sel);

  const stage = $("#stage");
  const canvas = $("#gl");
  const fallback = $("#fallback");
  const statusEl = $("#status");
  const btnPause = $("#btnPause");
  const btnSound = $("#btnSound");
  const btnReset = $("#btnReset");

  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")
    ?.matches;

  const state = {
    paused: false,
    simTime: 0,
    lastFrame: performance.now(),
    pointer: { x: 0.5, y: 0.5, active: false },
    pulse: { x: 0.5, y: 0.5, t: -10 },
    energy: 0.0,
    soundOn: false,
  };

  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  function setStatus(text) {
    if (!statusEl) return;
    statusEl.textContent = text;
  }

  function supportsWebGL() {
    try {
      const gl =
        canvas.getContext("webgl", { antialias: true, alpha: true }) ||
        canvas.getContext("experimental-webgl");
      return !!gl;
    } catch {
      return false;
    }
  }

  const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`.trim();

  const FRAG = `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_ptr;
uniform float u_energy;
uniform vec3 u_pulse;
uniform float u_reduce;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  float n = hash12(p);
  return vec2(n, hash12(p + n + 19.19));
}

float smoothNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i + vec2(0.0, 0.0));
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * smoothNoise(p);
    p = m * p + 0.11;
    a *= 0.52;
  }
  return v;
}

float voronoi(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float md = 10.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      md = min(md, d);
    }
  }
  return sqrt(md);
}

vec3 palette(float t) {
  vec3 a = vec3(0.98, 0.94, 0.86);
  vec3 b = vec3(0.20, 0.28, 0.38);
  vec3 c = vec3(1.00, 0.70, 0.45);
  vec3 d = vec3(0.55, 0.72, 1.00);
  return a + 0.20 * sin(6.28318 * (c * t + d)) + 0.09 * b;
}

float pulseField(vec2 uv) {
  vec2 p = u_pulse.xy;
  float age = max(0.0, u_time - u_pulse.z);
  float r = length((uv - p) * vec2(u_res.x / u_res.y, 1.0));
  float w = 0.012 + 0.020 * (1.0 - exp(-age * 2.0));
  float ring = exp(-pow((r - (0.10 + 0.26 * age)), 2.0) / (w * w));
  return ring * exp(-age * 1.35);
}

void main() {
  vec2 uv = v_uv;
  vec2 asp = vec2(u_res.x / u_res.y, 1.0);
  vec2 p = (uv - 0.5) * asp;

  vec2 ptr = (u_ptr - 0.5) * asp;
  float t = u_time;
  t *= mix(0.18, 1.0, 1.0 - u_reduce);

  float n1 = fbm(p * 2.3 + ptr * 0.75 + vec2(0.1, -0.05) * t);
  float n2 = fbm(p * 4.4 - ptr * 0.55 + vec2(-0.08, 0.12) * t);
  float v = voronoi(p * 3.0 + vec2(0.25, -0.10) * t);

  float flow = 0.55 * n1 + 0.35 * n2 + 0.20 * (1.0 - v);
  float w = 0.5 + 0.5 * sin(6.28318 * (flow + 0.12 * t));

  float e = clamp(u_energy, 0.0, 1.0);
  float pulse = pulseField(uv);
  float lift = 0.35 * e + 0.55 * pulse;

  vec3 col = palette(0.18 + 0.62 * w + 0.25 * n2);
  col = mix(col, vec3(0.92, 0.98, 0.97), 0.20 + 0.10 * (1.0 - n1));
  col += lift * vec3(0.18, 0.22, 0.30);

  float vign = smoothstep(0.95, 0.25, length(p));
  col *= (0.82 + 0.18 * vign);

  col = clamp(col, 0.0, 1.0);

  float d = hash12(gl_FragCoord.xy) - 0.5;
  col += d / 255.0;

  gl_FragColor = vec4(col, 1.0);
}
`.trim();

  function createGL() {
    const gl = canvas.getContext("webgl", {
      antialias: true,
      alpha: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) return null;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh) || "shader compile failed";
        gl.deleteShader(sh);
        throw new Error(log);
      }
      return sh;
    };

    const link = (vs, fs) => {
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(prog) || "program link failed";
        gl.deleteProgram(prog);
        throw new Error(log);
      }
      return prog;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const prog = link(vs, fs);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    gl.useProgram(prog);
    const aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uni = {
      res: gl.getUniformLocation(prog, "u_res"),
      time: gl.getUniformLocation(prog, "u_time"),
      ptr: gl.getUniformLocation(prog, "u_ptr"),
      energy: gl.getUniformLocation(prog, "u_energy"),
      pulse: gl.getUniformLocation(prog, "u_pulse"),
      reduce: gl.getUniformLocation(prog, "u_reduce"),
    };

    return { gl, prog, uni };
  }

  function fitCanvas(gl) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    return { w, h, dpr };
  }

  function setFallbackMode(on, reason) {
    if (on) {
      stage.classList.add("fallback-on");
      if (fallback) fallback.removeAttribute("aria-hidden");
      setStatus(reason || "Fallback mode");
    } else {
      stage.classList.remove("fallback-on");
      if (fallback) fallback.setAttribute("aria-hidden", "true");
    }
  }

  function installInputHandlers() {
    const updatePointer = (clientX, clientY) => {
      const r = stage.getBoundingClientRect();
      const x = (clientX - r.left) / Math.max(1, r.width);
      const y = (clientY - r.top) / Math.max(1, r.height);
      state.pointer.x = clamp01(x);
      state.pointer.y = clamp01(y);
      state.pointer.active = true;
    };

    stage.addEventListener(
      "pointermove",
      (e) => {
        updatePointer(e.clientX, e.clientY);
        state.energy = Math.min(1, state.energy + 0.02);
      },
      { passive: true },
    );

    stage.addEventListener(
      "pointerdown",
      (e) => {
        updatePointer(e.clientX, e.clientY);
        const t = state.simTime;
        state.pulse.x = state.pointer.x;
        state.pulse.y = state.pointer.y;
        state.pulse.t = t;
        state.energy = Math.min(1, state.energy + 0.28);
      },
      { passive: true },
    );

    window.addEventListener(
      "pointerleave",
      () => {
        state.pointer.active = false;
      },
      { passive: true },
    );

    window.addEventListener(
      "keydown",
      (e) => {
        const key = (e.key || "").toLowerCase();
        if (key === "p") togglePause();
        if (key === "r") resetField();
        if (key === "m") toggleSound();
      },
      { passive: true },
    );

    btnPause?.addEventListener("click", () => togglePause());
    btnReset?.addEventListener("click", () => resetField());
    btnSound?.addEventListener("click", () => toggleSound());
  }

  function togglePause(force) {
    state.paused = typeof force === "boolean" ? force : !state.paused;
    if (btnPause) btnPause.textContent = state.paused ? "Play" : "Pause";
    setStatus(state.paused ? "Paused" : "Playing");
  }

  function resetField() {
    state.energy = 0.0;
    state.pulse.t = -10;
    setStatus("Reset");
  }

  let audio = null;

  function createAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    gain.connect(ctx.destination);

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 900;
    filt.Q.value = 0.8;

    oscA.type = "sine";
    oscB.type = "triangle";
    oscA.frequency.value = 196;
    oscB.frequency.value = 294;

    oscA.connect(filt);
    oscB.connect(filt);
    filt.connect(gain);

    oscA.start();
    oscB.start();

    return { ctx, gain, oscA, oscB, filt };
  }

  function toggleSound(force) {
    const next = typeof force === "boolean" ? force : !state.soundOn;
    state.soundOn = next;

    try {
      localStorage.setItem("f91-ort:sound", next ? "1" : "0");
    } catch {
      // ignore
    }

    if (btnSound) {
      btnSound.setAttribute("aria-pressed", next ? "true" : "false");
      btnSound.textContent = next ? "Sound on" : "Sound off";
    }

    if (next) {
      if (!audio) audio = createAudio();
      if (!audio) {
        state.soundOn = false;
        if (btnSound) {
          btnSound.setAttribute("aria-pressed", "false");
          btnSound.textContent = "Sound off";
        }
        setStatus("Sound not available");
        return;
      }
      audio.ctx.resume?.();
      const t = audio.ctx.currentTime;
      audio.gain.gain.cancelScheduledValues(t);
      audio.gain.gain.setValueAtTime(audio.gain.gain.value, t);
      audio.gain.gain.linearRampToValueAtTime(0.12, t + 0.08);
      setStatus("Sound on");
    } else {
      if (audio) {
        const t = audio.ctx.currentTime;
        audio.gain.gain.cancelScheduledValues(t);
        audio.gain.gain.setValueAtTime(audio.gain.gain.value, t);
        audio.gain.gain.linearRampToValueAtTime(0.0, t + 0.12);
      }
      setStatus("Sound off");
    }
  }

  function loadSoundPref() {
    try {
      const v = localStorage.getItem("f91-ort:sound");
      if (v === "1") {
        if (btnSound) {
          btnSound.setAttribute("aria-pressed", "false");
          btnSound.textContent = "Sound off";
        }
      }
    } catch {
      // ignore
    }
  }

  function updateAudio(t) {
    if (!audio || !state.soundOn) return;
    const px = state.pointer.x;
    const py = state.pointer.y;
    const e = state.energy;
    const base = 165 + 220 * px;
    const detune = 0.8 + 0.25 * Math.sin(t * 1.6 + py * 3.0);
    const a = base * detune;
    const b = base * (1.5 + 0.2 * (0.5 - py));
    audio.oscA.frequency.setTargetAtTime(a, audio.ctx.currentTime, 0.03);
    audio.oscB.frequency.setTargetAtTime(b, audio.ctx.currentTime, 0.03);
    audio.filt.frequency.setTargetAtTime(650 + 1400 * e, audio.ctx.currentTime, 0.05);
  }

  function start() {
    installInputHandlers();
    loadSoundPref();

    if (!supportsWebGL()) {
      setFallbackMode(true, "No WebGL, showing SVG");
      return;
    }

    let glBundle = null;
    try {
      glBundle = createGL();
    } catch (err) {
      setFallbackMode(true, "Shader failed, showing SVG");
      return;
    }
    if (!glBundle) {
      setFallbackMode(true, "No WebGL context, showing SVG");
      return;
    }

    setFallbackMode(false);
    setStatus(reduceMotion ? "Reduced motion" : "Ready");

    const { gl, uni } = glBundle;

    const tick = () => {
      const frameNow = performance.now();
      const dt = Math.min(0.05, Math.max(0, (frameNow - state.lastFrame) / 1000));
      state.lastFrame = frameNow;

      if (!state.paused) {
        state.simTime += dt;
        state.energy *= 0.985;
      }

      const { w, h } = fitCanvas(gl);
      gl.uniform2f(uni.res, w, h);

      gl.uniform1f(uni.time, state.simTime);
      gl.uniform2f(uni.ptr, state.pointer.x, 1.0 - state.pointer.y);
      gl.uniform1f(uni.energy, state.energy);
      gl.uniform3f(uni.pulse, state.pulse.x, 1.0 - state.pulse.y, state.pulse.t);
      gl.uniform1f(uni.reduce, reduceMotion ? 1.0 : 0.0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      updateAudio(state.simTime);

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  start();
})();
