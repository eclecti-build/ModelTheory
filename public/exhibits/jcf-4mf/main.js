(() => {
  const app = document.getElementById("app");
  const canvas = document.getElementById("gl");
  const fallback = document.getElementById("fallback");
  const soundBtn = document.getElementById("soundBtn");
  const seedBtn = document.getElementById("seedBtn");

  if (!app || !canvas || !fallback || !soundBtn || !seedBtn) return;

  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  const state = {
    dpr: 1,
    w: 1,
    h: 1,
    t0: performance.now(),
    ptrX: 0.5,
    ptrY: 0.5,
    ptrVX: 0,
    ptrVY: 0,
    press: 0,
    seed: Math.random() * 1000,
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
    audio: {
      enabled: false,
      ctx: null,
      master: null,
      oscA: null,
      oscB: null,
      lfo: null,
      lfoGain: null,
      filter: null,
    },
  };

  const savedSound = (() => {
    try {
      return localStorage.getItem("jcf-4mf:sound") === "on";
    } catch {
      return false;
    }
  })();

  function setSoundLabel() {
    soundBtn.setAttribute("aria-pressed", state.audio.enabled ? "true" : "false");
    soundBtn.textContent = state.audio.enabled ? "Sound: on" : "Sound: off";
  }

  function saveSoundPref(on) {
    try {
      localStorage.setItem("jcf-4mf:sound", on ? "on" : "off");
    } catch {
      // ignore
    }
  }

  function resize() {
    const r = app.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(r.width));
    state.h = Math.max(1, Math.floor(r.height));
    state.dpr = Math.max(1, Math.min(2, Math.floor((window.devicePixelRatio || 1) * 100) / 100));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    canvas.style.width = `${state.w}px`;
    canvas.style.height = `${state.h}px`;
  }

  let lastPtr = { x: 0.5, y: 0.5, t: performance.now() };
  function setPointerFromEvent(ev) {
    const r = app.getBoundingClientRect();
    const x = clamp01((ev.clientX - r.left) / Math.max(1, r.width));
    const y = clamp01((ev.clientY - r.top) / Math.max(1, r.height));
    const now = performance.now();
    const dt = Math.max(8, Math.min(50, now - lastPtr.t));
    const vx = (x - lastPtr.x) / dt;
    const vy = (y - lastPtr.y) / dt;
    state.ptrVX = state.ptrVX * 0.84 + vx * 0.16;
    state.ptrVY = state.ptrVY * 0.84 + vy * 0.16;
    state.ptrX = x;
    state.ptrY = y;
    lastPtr = { x, y, t: now };
  }

  app.addEventListener("pointermove", (ev) => setPointerFromEvent(ev), { passive: true });
  app.addEventListener("pointerdown", (ev) => {
    setPointerFromEvent(ev);
    state.press = 1;
    try {
      app.setPointerCapture?.(ev.pointerId);
    } catch {
      // ignore
    }
  });
  app.addEventListener("pointerup", () => {
    state.press = 0;
  });
  app.addEventListener("pointercancel", () => {
    state.press = 0;
  });
  window.addEventListener("resize", resize, { passive: true });

  seedBtn.addEventListener("click", () => {
    state.seed = Math.random() * 1000;
  });

  function startAudio() {
    if (state.audio.ctx) return true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.0;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.6;

    const oscA = ctx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.value = 196;

    const oscB = ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.value = 196 * 1.5;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);

    oscA.start();
    oscB.start();
    lfo.start();

    state.audio.ctx = ctx;
    state.audio.master = master;
    state.audio.oscA = oscA;
    state.audio.oscB = oscB;
    state.audio.lfo = lfo;
    state.audio.lfoGain = lfoGain;
    state.audio.filter = filter;
    return true;
  }

  function stopAudio() {
    const a = state.audio;
    try {
      a.oscA?.stop();
      a.oscB?.stop();
      a.lfo?.stop();
    } catch {
      // ignore
    }
    try {
      a.ctx?.close();
    } catch {
      // ignore
    }
    state.audio.ctx = null;
    state.audio.master = null;
    state.audio.oscA = null;
    state.audio.oscB = null;
    state.audio.lfo = null;
    state.audio.lfoGain = null;
    state.audio.filter = null;
  }

  soundBtn.addEventListener("click", async () => {
    state.audio.enabled = !state.audio.enabled;
    setSoundLabel();
    saveSoundPref(state.audio.enabled);
    if (state.audio.enabled) {
      const ok = startAudio();
      if (!ok) {
        state.audio.enabled = false;
        setSoundLabel();
        saveSoundPref(false);
        return;
      }
      try {
        if (state.audio.ctx?.state === "suspended") await state.audio.ctx.resume();
      } catch {
        // ignore
      }
    } else {
      stopAudio();
    }
  });

  state.audio.enabled = savedSound;
  setSoundLabel();

  // WebGL path
  resize();
  const gl =
    canvas.getContext("webgl", { antialias: false, depth: false, stencil: false, premultipliedAlpha: true }) ||
    canvas.getContext("experimental-webgl", { antialias: false, depth: false, stencil: false, premultipliedAlpha: true });

  if (!gl) {
    canvas.style.display = "none";
    fallback.style.display = "block";
    animateFallback();
    return;
  }

  fallback.style.display = "none";
  canvas.style.display = "block";

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
    precision highp float;
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec3 u_ptr;
    uniform vec2 u_vel;
    uniform float u_seed;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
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
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.55;
      mat2 m = mat2(1.18, 0.22, -0.22, 1.18);
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = m * p * 2.02;
        a *= 0.52;
      }
      return v;
    }

    vec3 paper(vec2 uv, float t) {
      vec2 p = uv;
      float g1 = noise(p * (u_res / 2.2) + u_seed);
      float g2 = fbm(p * 5.0 + vec2(0.0, 0.7) * t);
      float grain = (g1 * 0.65 + g2 * 0.35);
      vec3 base = vec3(0.965, 0.945, 0.905);
      base *= 0.985 + 0.03 * (grain - 0.5);
      return base;
    }

    float ridge(float x) {
      x = abs(x);
      return exp(-x * 18.0);
    }

    void main() {
      vec2 uv = v_uv;
      vec2 aspect = vec2(u_res.x / u_res.y, 1.0);
      vec2 p = (uv - 0.5) * aspect;

      float t = u_time;
      vec2 ptr = u_ptr.xy;
      float press = u_ptr.z;
      vec2 q = (ptr - 0.5) * aspect;

      float speed = clamp(length(u_vel) * 2600.0, 0.0, 1.0);
      float motion = mix(1.0, 0.18, float(${state.reducedMotion ? 1 : 0}));
      float tt = t * 0.16 * motion;

      vec2 warp = vec2(
        fbm(p * 1.2 + vec2(0.0, 0.3) * tt + u_seed),
        fbm(p * 1.2 + vec2(0.2, 0.0) * tt - u_seed)
      );
      warp = warp - 0.5;

      vec2 flow = p + 0.22 * warp + 0.05 * vec2(sin(tt + p.y * 2.0), cos(tt * 1.1 + p.x * 2.2));
      float f = fbm(flow * 2.3 + u_seed);
      float f2 = fbm(flow * 3.6 - u_seed * 0.7);

      float d = length(p - q);
      float hand = smoothstep(0.55, 0.02, d);

      vec2 dir = normalize(vec2(u_vel.x, -u_vel.y) + vec2(0.001, 0.0));
      float creaseLine = dot(p - q, dir);
      float crease = ridge(creaseLine) * smoothstep(0.75, 0.0, d);
      crease *= (0.25 + 0.95 * press) * (0.35 + 0.65 * speed);

      vec3 col = paper(uv, tt);

      vec3 inkA = vec3(0.98, 0.62, 0.70);
      vec3 inkB = vec3(0.52, 0.74, 0.98);
      vec3 inkC = vec3(0.56, 0.88, 0.74);

      float a = smoothstep(0.30, 0.78, f + 0.12 * sin(tt + p.x * 2.0));
      float b = smoothstep(0.25, 0.74, f2 + 0.10 * cos(tt * 0.8 + p.y * 2.3));
      float c = smoothstep(0.28, 0.80, fbm(flow * 2.0 + vec2(0.8, -0.4) * tt) );

      float wash = 0.55;
      vec3 inks = vec3(0.0);
      inks += inkA * (a * 0.55);
      inks += inkB * (b * 0.50);
      inks += inkC * (c * 0.45);
      inks *= wash;

      float vign = smoothstep(1.25, 0.35, length(p));
      float lift = 0.05 * vign;

      col = mix(col, col + inks, 0.62);
      col += lift;

      col += vec3(0.06, 0.05, 0.04) * (crease * 0.75);
      col -= vec3(0.035, 0.030, 0.025) * (crease * 0.55);

      float shimmer = noise(flow * (u_res.y / 220.0) + vec2(u_seed, -u_seed));
      col *= 0.995 + 0.02 * (shimmer - 0.5);

      col = mix(col, col + vec3(0.015, 0.013, 0.010) * hand, 0.65);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh) || "shader compile failed";
      gl.deleteShader(sh);
      throw new Error(msg);
    }
    return sh;
  }

  function link(vs, fs) {
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(prog) || "program link failed";
      gl.deleteProgram(prog);
      throw new Error(msg);
    }
    return prog;
  }

  let program;
  try {
    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    program = link(vs, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  } catch {
    canvas.style.display = "none";
    fallback.style.display = "block";
    animateFallback();
    return;
  }

  const posLoc = gl.getAttribLocation(program, "a_pos");
  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uPtr = gl.getUniformLocation(program, "u_ptr");
  const uVel = gl.getUniformLocation(program, "u_vel");
  const uSeed = gl.getUniformLocation(program, "u_seed");

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([
      -1, -1,
      3, -1,
      -1, 3,
    ]),
    gl.STATIC_DRAW
  );

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  function tick() {
    const now = performance.now();
    const t = (now - state.t0) / 1000;

    if (canvas.width !== Math.floor(state.w * state.dpr) || canvas.height !== Math.floor(state.h * state.dpr)) {
      resize();
    }

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform3f(uPtr, state.ptrX, state.ptrY, state.press);
    gl.uniform2f(uVel, state.ptrVX, state.ptrVY);
    gl.uniform1f(uSeed, state.seed);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (state.audio.enabled && state.audio.ctx && state.audio.master && state.audio.oscA && state.audio.oscB && state.audio.filter) {
      const a = state.audio;
      const x = state.ptrX;
      const y = state.ptrY;
      const press = state.press;
      const base = 130 + 220 * (1 - y);
      const tilt = 26 * Math.sin(t * 0.18) + 18 * (x - 0.5);
      const wob = 10 * Math.sin(t * 0.41 + x * 4.0);
      const fA = Math.max(40, base + tilt + wob);
      const fB = Math.max(40, base * 1.498 + (tilt * 0.6) - (wob * 0.8));
      a.oscA.frequency.setTargetAtTime(fA, a.ctx.currentTime, 0.03);
      a.oscB.frequency.setTargetAtTime(fB, a.ctx.currentTime, 0.03);
      a.filter.frequency.setTargetAtTime(650 + 1100 * x, a.ctx.currentTime, 0.08);
      a.master.gain.setTargetAtTime(0.02 + 0.06 * press, a.ctx.currentTime, 0.06);
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);

  if (state.audio.enabled) {
    const ok = startAudio();
    if (!ok) {
      state.audio.enabled = false;
      setSoundLabel();
      saveSoundPref(false);
    }
  }

  function animateFallback() {
    const svg = fallback.querySelector("svg");
    const g = svg?.querySelector("g");
    if (!svg || !g) return;
    let start = performance.now();
    const step = () => {
      const now = performance.now();
      const t = (now - start) / 1000;
      const a = state.reducedMotion ? 0.0 : 1.0;
      const dx = Math.sin(t * 0.22) * 18 * a;
      const dy = Math.cos(t * 0.19) * 14 * a;
      const s = 1.0 + 0.015 * Math.sin(t * 0.27) * a;
      g.setAttribute("transform", `translate(${dx} ${dy}) scale(${s})`);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
})();
