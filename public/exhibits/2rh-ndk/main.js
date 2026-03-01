const canvas = document.getElementById("gl");
const statusEl = document.getElementById("status");
const btnAudio = document.getElementById("toggleAudio");
const btnMotion = document.getElementById("toggleMotion");

function setStatus(text) {
  if (!statusEl) return;
  statusEl.textContent = text;
}

const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

let motionEnabled = !prefersReducedMotion;
let audioEnabled = false;

function setMotionEnabled(next) {
  motionEnabled = !!next;
  btnMotion?.setAttribute("aria-pressed", String(motionEnabled));
  btnMotion && (btnMotion.textContent = motionEnabled ? "Motion on" : "Motion off");
  if (motionEnabled) requestTick();
}

function setAudioEnabled(next) {
  audioEnabled = !!next;
  btnAudio?.setAttribute("aria-pressed", String(audioEnabled));
  btnAudio && (btnAudio.textContent = audioEnabled ? "Sound on" : "Sound off");
}

setMotionEnabled(motionEnabled);
setAudioEnabled(false);

const pointer = {
  x: 0.5,
  y: 0.5,
  dx: 0,
  dy: 0,
  down: 0,
};

let lastPointerX = pointer.x;
let lastPointerY = pointer.y;
let lastPointerT = performance.now();

function updatePointerFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const px = (ev.clientX - rect.left) / Math.max(1, rect.width);
  const py = (ev.clientY - rect.top) / Math.max(1, rect.height);
  const nx = Math.min(1, Math.max(0, px));
  const ny = Math.min(1, Math.max(0, py));

  const t = performance.now();
  const dt = Math.max(1, t - lastPointerT);
  pointer.dx = (nx - lastPointerX) / dt;
  pointer.dy = (ny - lastPointerY) / dt;
  pointer.x = nx;
  pointer.y = ny;
  lastPointerX = nx;
  lastPointerY = ny;
  lastPointerT = t;
}

canvas.addEventListener(
  "pointermove",
  (ev) => {
    updatePointerFromEvent(ev);
    if (!motionEnabled) requestTick();
  },
  { passive: true },
);

canvas.addEventListener(
  "pointerdown",
  (ev) => {
    pointer.down = 1;
    updatePointerFromEvent(ev);
    if (!motionEnabled) requestTick();
  },
  { passive: true },
);

canvas.addEventListener(
  "pointerup",
  () => {
    pointer.down = 0;
  },
  { passive: true },
);

canvas.addEventListener(
  "pointerleave",
  () => {
    pointer.down = 0;
  },
  { passive: true },
);

btnMotion?.addEventListener("click", () => setMotionEnabled(!motionEnabled));

btnAudio?.addEventListener("click", async () => {
  if (!audioEnabled) {
    const ok = await audio.ensureStarted();
    if (!ok) return;
    setAudioEnabled(true);
    setStatus("Sound is on. Space toggles sound.");
  } else {
    audio.stop();
    setAudioEnabled(false);
    setStatus(motionEnabled ? "Motion is on. Space toggles sound." : "Motion is off. Space toggles sound.");
  }
});

window.addEventListener("keydown", async (ev) => {
  if (ev.code === "Space") {
    ev.preventDefault();
    if (!audioEnabled) {
      const ok = await audio.ensureStarted();
      if (!ok) return;
      setAudioEnabled(true);
      setStatus("Sound is on. Space toggles sound.");
    } else {
      audio.stop();
      setAudioEnabled(false);
      setStatus(motionEnabled ? "Motion is on. Space toggles sound." : "Motion is off. Space toggles sound.");
    }
  }
  if (ev.code === "KeyM") {
    setMotionEnabled(!motionEnabled);
    setStatus(motionEnabled ? "Motion is on. Press M to toggle motion." : "Motion is off. Press M to toggle motion.");
  }
});

const glState = initGL(canvas);
if (!glState.ok) {
  setStatus(glState.message);
} else {
  canvas.classList.add("ready");
  setStatus(motionEnabled ? "Move your pointer. Space toggles sound." : "Motion is off. Press M to toggle motion.");
}

const audio = createAudio();

let rafId = 0;
let lastFrame = performance.now();
let timeAcc = 0;

function requestTick() {
  if (!glState.ok) return;
  if (rafId) return;
  rafId = requestAnimationFrame(tick);
}

function tick(t) {
  rafId = 0;
  if (!glState.ok) return;

  const dtMs = Math.min(60, Math.max(0, t - lastFrame));
  lastFrame = t;
  if (motionEnabled) timeAcc += dtMs / 1000;

  glState.draw(timeAcc, pointer);
  audio.update(pointer, motionEnabled ? dtMs / 1000 : 0);

  if (motionEnabled) requestTick();
}

requestTick();

function initGL(canvasEl) {
  const gl =
    canvasEl.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true }) ||
    canvasEl.getContext("experimental-webgl", { alpha: true, antialias: true, premultipliedAlpha: true });

  if (!gl) {
    return {
      ok: false,
      message: "WebGL is not available here. The fallback is running.",
    };
  }

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = 0.5 * (a_pos + 1.0);
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
    precision highp float;

    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec4 u_ptr;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 345.45));
      p += dot(p, p + 34.345);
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

    vec3 palette(float t) {
      vec3 a = vec3(0.92, 0.90, 0.86);
      vec3 b = vec3(0.35, 0.33, 0.38);
      vec3 c = vec3(0.95, 0.55, 0.40);
      vec3 d = vec3(0.55, 0.75, 0.95);
      return a + b * cos(6.2831853 * (c * t + d));
    }

    void main() {
      vec2 frag = gl_FragCoord.xy;
      vec2 uv = (frag - 0.5 * u_res) / max(u_res.y, 1.0);

      vec2 p = vec2(u_ptr.x, 1.0 - u_ptr.y);
      vec2 m = (p - 0.5) * 1.2;

      float t = u_time;
      float press = u_ptr.w;

      float r = length(uv - m * 0.55);
      float swirl = exp(-3.0 * r) * (0.8 + 0.2 * sin(2.0 * t));
      float ang = atan(uv.y - m.y * 0.55, uv.x - m.x * 0.55);

      vec2 q = uv;
      q += swirl * vec2(cos(ang + 2.2), sin(ang + 2.2));
      q += 0.10 * vec2(sin(1.2 * t + uv.y * 3.2), cos(1.0 * t + uv.x * 3.0));

      float n0 = noise(q * 3.0 + vec2(0.0, 0.3 * t));
      float n1 = noise(q * 6.0 - vec2(0.2 * t, 0.0));
      float n2 = noise(q * 12.0 + vec2(0.15 * t, -0.12 * t));
      float n = 0.55 * n0 + 0.30 * n1 + 0.15 * n2;

      float bands = 0.5 + 0.5 * sin(6.0 * (n + 0.07 * t) + 2.0 * uv.x - 1.4 * uv.y);
      float v = mix(n, bands, 0.62);

      float bloom = smoothstep(0.65, 0.0, r);
      float touch = smoothstep(0.22, 0.0, r) * (0.25 + 0.75 * press);

      vec3 col = palette(v);
      col = mix(col, vec3(1.0, 0.98, 0.93), 0.30);
      col += 0.25 * bloom * vec3(0.90, 0.65, 0.55);
      col += 0.18 * touch * vec3(0.55, 0.65, 0.95);

      float grain = hash(frag + vec2(11.7, 3.1)) - 0.5;
      col += 0.018 * grain;

      col = clamp(col, 0.0, 1.0);
      float alpha = 0.72;
      gl_FragColor = vec4(col, alpha);
    }
  `;

  const program = createProgram(gl, vertSrc, fragSrc);
  if (!program) {
    return { ok: false, message: "WebGL failed to compile. The fallback is running." };
  }

  const aPos = gl.getAttribLocation(program, "a_pos");
  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uPtr = gl.getUniformLocation(program, "u_ptr");

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);

  const tri = new Float32Array([
    -1, -1,
    3, -1,
    -1, 3,
  ]);

  gl.bufferData(gl.ARRAY_BUFFER, tri, gl.STATIC_DRAW);

  gl.useProgram(program);
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(canvasEl.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvasEl.clientHeight * dpr));
    if (canvasEl.width !== w || canvasEl.height !== h) {
      canvasEl.width = w;
      canvasEl.height = h;
      gl.viewport(0, 0, w, h);
    }
  };

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      resize();
      if (!motionEnabled) requestTick();
    });
    ro.observe(canvasEl);
  } else {
    window.addEventListener("resize", () => {
      resize();
      if (!motionEnabled) requestTick();
    });
  }
  resize();

  function draw(time, ptr) {
    resize();
    gl.useProgram(program);
    gl.uniform2f(uRes, canvasEl.width, canvasEl.height);
    gl.uniform1f(uTime, time);
    gl.uniform4f(uPtr, ptr.x, ptr.y, ptr.dx * 1000.0, ptr.down);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { ok: true, draw };
}

function createProgram(gl, vsSource, fsSource) {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  gl.shaderSource(vs, vsSource);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    return null;
  }

  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  gl.shaderSource(fs, fsSource);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  const prog = gl.createProgram();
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

function createAudio() {
  /** @type {AudioContext | null} */
  let ctx = null;
  let master = null;
  let filter = null;
  let delay = null;
  let feedback = null;
  let mix = null;

  let osc = [];
  let gains = [];
  let lfo = null;
  let lfoGain = null;

  let started = false;

  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = 0.0;

    filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1100;
    filter.Q.value = 0.7;

    delay = ctx.createDelay(0.8);
    delay.delayTime.value = 0.22;

    feedback = ctx.createGain();
    feedback.gain.value = 0.22;

    mix = ctx.createGain();
    mix.gain.value = 0.25;

    filter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);

    filter.connect(master);
    delay.connect(mix);
    mix.connect(master);
    master.connect(ctx.destination);

    const base = 220;
    const ratios = [1, 5 / 4, 3 / 2];
    osc = ratios.map((r) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = base * r;
      return o;
    });

    gains = ratios.map(() => {
      const g = ctx.createGain();
      g.gain.value = 0.0;
      return g;
    });

    for (let i = 0; i < osc.length; i++) {
      osc[i].connect(gains[i]);
      gains[i].connect(filter);
    }

    lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.08;
    lfoGain = ctx.createGain();
    lfoGain.gain.value = 22;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    osc.forEach((o) => o.start());
    lfo.start();

    return true;
  }

  async function ensureStarted() {
    if (started) {
      if (ctx?.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
          return false;
        }
      }
      master && (master.gain.value = 0.14);
      return true;
    }

    const ok = build();
    if (!ok) {
      setStatus("Audio is not supported here.");
      return false;
    }

    try {
      await ctx.resume();
    } catch {
      setStatus("Audio could not start. Try clicking the button.");
      return false;
    }

    started = true;
    master.gain.value = 0.14;
    return true;
  }

  function stop() {
    if (!ctx || !master) return;
    master.gain.value = 0.0;
  }

  function update(ptr, dt) {
    if (!audioEnabled || !ctx) return;

    const x = ptr.x;
    const y = 1.0 - ptr.y;

    const base = 160 + 220 * (0.15 + 0.85 * x);
    const detune = 10 * Math.sin((performance.now() / 1000) * (0.2 + 0.5 * y));
    const now = ctx.currentTime;

    const freqs = [base, base * (5 / 4), base * (3 / 2)];
    for (let i = 0; i < osc.length; i++) {
      osc[i].frequency.setTargetAtTime(freqs[i] + detune * (i - 1), now, 0.03);
    }

    const energy = Math.min(1, Math.sqrt(ptr.dx * ptr.dx + ptr.dy * ptr.dy) * 80);
    const target = 0.018 + 0.030 * energy + 0.020 * ptr.down;
    for (let i = 0; i < gains.length; i++) {
      const w = i === 0 ? 1.0 : i === 1 ? 0.8 : 0.65;
      gains[i].gain.setTargetAtTime(target * w, now, 0.05);
    }

    filter.frequency.setTargetAtTime(750 + 1400 * (0.25 + 0.75 * y), now, 0.08);
    delay.delayTime.setTargetAtTime(0.16 + 0.22 * (1 - x), now, 0.12);
    feedback.gain.setTargetAtTime(0.12 + 0.22 * (0.25 + 0.75 * energy), now, 0.12);

    if (dt > 0) {
      const targetMaster = 0.11 + 0.05 * energy;
      master.gain.setTargetAtTime(targetMaster, now, 0.12);
    }
  }

  return { ensureStarted, stop, update };
}

