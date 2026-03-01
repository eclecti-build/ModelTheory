(() => {
  const elCanvas = document.getElementById("gl");
  const elFallback = document.getElementById("fallback");
  const elStatus = document.getElementById("status");
  const elSeedBtn = document.getElementById("seedBtn");
  const elSoundBtn = document.getElementById("soundBtn");

  const state = {
    pointer: { x: 0.5, y: 0.5, dx: 0, dy: 0, down: false },
    pointerSmooth: { x: 0.5, y: 0.5 },
    seed: Math.random() * 1000,
    startMs: performance.now(),
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
  };

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const fmt = (v) => (Number.isFinite(v) ? v : 0);

  function setStatus(text) {
    if (elStatus) elStatus.textContent = text;
  }

  function setFallbackVisible(visible) {
    if (!elFallback) return;
    elFallback.classList.toggle("is-hidden", !visible);
  }

  function setCanvasLive(live) {
    if (!elCanvas) return;
    elCanvas.classList.toggle("is-live", !!live);
  }

  function updatePointerFromEvent(ev) {
    const rect = elCanvas.getBoundingClientRect();
    const cx = clamp01((ev.clientX - rect.left) / rect.width);
    const cy = clamp01((ev.clientY - rect.top) / rect.height);
    const ox = state.pointer.x;
    const oy = state.pointer.y;
    state.pointer.x = cx;
    state.pointer.y = cy;
    state.pointer.dx = cx - ox;
    state.pointer.dy = cy - oy;
  }

  function onPointerDown(ev) {
    state.pointer.down = true;
    updatePointerFromEvent(ev);
  }
  function onPointerMove(ev) {
    updatePointerFromEvent(ev);
  }
  function onPointerUp() {
    state.pointer.down = false;
  }

  elCanvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerUp, { passive: true });

  function newSeed() {
    state.seed = (Math.random() * 10000 + performance.now() * 0.001) % 10000;
  }
  elSeedBtn?.addEventListener(
    "click",
    () => {
      newSeed();
      setStatus("New seed.");
    },
    { passive: true }
  );

  const gl = elCanvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  });

  if (!gl) {
    setFallbackVisible(true);
    setCanvasLive(false);
    setStatus("WebGL not available. Showing fallback.");
    return;
  }

  function compileShader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || "Shader compile failed.";
      gl.deleteShader(sh);
      throw new Error(log);
    }
    return sh;
  }

  function linkProgram(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p) || "Program link failed.";
      gl.deleteProgram(p);
      throw new Error(log);
    }
    return p;
  }

  const VERT = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = (a_pos * 0.5) + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FRAG = `
    precision highp float;
    varying vec2 v_uv;
    uniform vec2 u_resolution;
    uniform vec2 u_pointer;
    uniform float u_time;
    uniform float u_seed;
    uniform float u_press;

    float hash11(float p) {
      p = fract(p * 0.1031);
      p *= p + 33.33;
      p *= p + p;
      return fract(p);
    }

    vec2 hash21(float p) {
      vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.11369, 0.13787));
      p3 += dot(p3, p3.yzx + 19.19);
      return fract((p3.xx + p3.yz) * p3.zy);
    }

    float softLine(vec2 p, float w) {
      float d = abs(p.y);
      return 1.0 - smoothstep(w, w * 1.8, d);
    }

    mat2 rot(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    vec3 palette(float t) {
      vec3 a = vec3(0.98, 0.95, 0.90);
      vec3 b = vec3(0.24, 0.33, 0.40);
      vec3 c = vec3(1.0, 0.78, 0.45);
      vec3 d = vec3(0.70, 0.45, 0.92);
      return clamp(a + b * cos(6.28318 * (c * t + d)), 0.0, 1.0);
    }

    float grain(vec2 uv) {
      float n = hash11(dot(uv, vec2(127.1, 311.7)) + u_seed * 0.17);
      return (n - 0.5) * 0.035;
    }

    void main() {
      vec2 res = max(u_resolution, vec2(1.0));
      vec2 frag = v_uv * res;
      vec2 uv = (frag - 0.5 * res) / res.y;
      vec2 puv = ((u_pointer * res) - 0.5 * res) / res.y;

      float t = u_time;
      float press = u_press;

      vec3 base = vec3(0.985, 0.955, 0.90);
      vec3 col = base;

      float bend = 0.95 + 0.85 * smoothstep(0.0, 0.35, length(uv - puv));
      vec2 p = uv;
      p += (puv - uv) * (0.08 + 0.08 * press) / bend;

      float drift = 0.12 * sin(t * 0.35 + u_seed * 0.07) + 0.08 * cos(t * 0.27);
      p *= rot(drift);

      float glow = 0.0;
      vec3 ink = vec3(0.0);

      for (int i = 0; i < 7; i++) {
        float fi = float(i);
        vec2 h = hash21(fi + floor(u_seed));
        vec2 q = p;
        q *= rot(0.45 * fi + (h.x - 0.5) * 1.2 + 0.25 * sin(t * 0.25));
        q += vec2(h.x - 0.5, h.y - 0.5) * 0.55;

        float wav = sin(q.x * (6.0 + 2.2 * h.y) + t * (0.75 + 0.14 * fi) + u_seed * 0.03);
        float rib = sin(q.y * (10.0 + 4.0 * h.x) - t * (0.55 + 0.11 * fi));
        q.y += 0.14 * wav + 0.06 * rib;

        float band = softLine(vec2(q.x, fract(q.y + 0.15 * fi) - 0.5), 0.035 + 0.012 * h.x);
        float notch = softLine(vec2(q.y, fract(q.x + 0.23 * fi) - 0.5), 0.022 + 0.010 * h.y);
        float g = band * (0.55 + 0.45 * notch);

        float field = length(q) - (0.18 + 0.18 * h.x);
        float halo = 1.0 - smoothstep(0.0, 0.85, abs(field));

        float k = g * (0.40 + 0.60 * halo);
        float tt = fract(0.18 * fi + 0.08 * u_seed + 0.06 * t + h.x);
        vec3 pcol = palette(tt);

        ink += pcol * k;
        glow += k;
      }

      float fog = exp(-1.65 * length(uv));
      col = mix(col, ink / max(glow, 0.001), clamp(glow * 0.85, 0.0, 0.92));
      col += vec3(0.05, 0.08, 0.11) * fog * (0.6 + 0.4 * sin(t * 0.3));

      col += grain(v_uv * res / 3.0);
      col = clamp(col, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  let program;
  let loc = null;
  let buffer;
  try {
    const vs = compileShader(gl.VERTEX_SHADER, VERT);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAG);
    program = linkProgram(vs, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  } catch (err) {
    setFallbackVisible(true);
    setCanvasLive(false);
    setStatus("Shader failed. Showing fallback.");
    return;
  }

  buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([
      -1, -1,
      3, -1,
      -1, 3,
    ]),
    gl.STATIC_DRAW
  );

  gl.useProgram(program);
  const aPos = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  loc = {
    res: gl.getUniformLocation(program, "u_resolution"),
    ptr: gl.getUniformLocation(program, "u_pointer"),
    time: gl.getUniformLocation(program, "u_time"),
    seed: gl.getUniformLocation(program, "u_seed"),
    press: gl.getUniformLocation(program, "u_press"),
  };

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = elCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (elCanvas.width !== w || elCanvas.height !== h) {
      elCanvas.width = w;
      elCanvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(elCanvas);
  resize();

  setFallbackVisible(false);
  setCanvasLive(true);
  setStatus("Ready.");

  const audio = (() => {
    let ctx = null;
    let out = null;
    let gain = null;
    let lp = null;
    let oscA = null;
    let oscB = null;
    let enabled = false;

    function ensure() {
      if (ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();

      gain = ctx.createGain();
      gain.gain.value = 0.0;
      lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 900;
      lp.Q.value = 0.7;

      oscA = ctx.createOscillator();
      oscA.type = "sine";
      oscA.frequency.value = 220;

      oscB = ctx.createOscillator();
      oscB.type = "triangle";
      oscB.frequency.value = 330;

      oscA.connect(lp);
      oscB.connect(lp);
      lp.connect(gain);
      out = ctx.destination;
      gain.connect(out);

      oscA.start();
      oscB.start();
      return true;
    }

    async function setEnabled(on) {
      if (on) {
        if (!ensure()) return false;
        if (ctx.state === "suspended") {
          try {
            await ctx.resume();
          } catch {
            return false;
          }
        }
        enabled = true;
        gain.gain.setTargetAtTime(0.09, ctx.currentTime, 0.04);
        return true;
      }
      if (ctx) {
        enabled = false;
        gain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.06);
      }
      return true;
    }

    function tick(timeSec) {
      if (!ctx || !enabled) return;
      const x = state.pointerSmooth.x;
      const y = state.pointerSmooth.y;
      const v = Math.min(1, Math.hypot(state.pointer.dx, state.pointer.dy) * 8);
      const base = 150 + 220 * x + 60 * Math.sin(timeSec * 0.35 + state.seed * 0.01);
      const spread = 1.25 + 0.35 * (1 - y);
      const fA = base;
      const fB = base * spread;
      const cut = 550 + 1600 * (1 - y) + 900 * v;
      const amp = 0.06 + 0.06 * v;

      oscA.frequency.setTargetAtTime(fA, ctx.currentTime, 0.05);
      oscB.frequency.setTargetAtTime(fB, ctx.currentTime, 0.05);
      lp.frequency.setTargetAtTime(cut, ctx.currentTime, 0.06);
      gain.gain.setTargetAtTime(amp, ctx.currentTime, 0.08);
    }

    return {
      get enabled() {
        return enabled;
      },
      setEnabled,
      tick,
    };
  })();

  elSoundBtn?.addEventListener(
    "click",
    async () => {
      const next = !audio.enabled;
      const ok = await audio.setEnabled(next);
      if (!ok) {
        setStatus("Audio blocked.");
        return;
      }
      elSoundBtn.textContent = audio.enabled ? "Sound on" : "Sound off";
      setStatus(audio.enabled ? "Sound on." : "Sound off.");
    },
    { passive: false }
  );

  let lastMs = performance.now();
  function frame(nowMs) {
    const dt = Math.min(0.05, Math.max(0.0, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    const targetX = fmt(state.pointer.x);
    const targetY = fmt(state.pointer.y);
    const ease = state.reducedMotion ? 0.22 : 0.09;
    state.pointerSmooth.x += (targetX - state.pointerSmooth.x) * ease;
    state.pointerSmooth.y += (targetY - state.pointerSmooth.y) * ease;

    resize();

    const timeSec = (nowMs - state.startMs) / 1000;
    const w = elCanvas.width;
    const h = elCanvas.height;

    gl.useProgram(program);
    gl.uniform2f(loc.res, w, h);
    gl.uniform2f(loc.ptr, state.pointerSmooth.x, state.pointerSmooth.y);
    gl.uniform1f(loc.time, timeSec * (state.reducedMotion ? 0.6 : 1.0));
    gl.uniform1f(loc.seed, state.seed);
    gl.uniform1f(loc.press, state.pointer.down ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    audio.tick(timeSec);
    requestAnimationFrame(frame);
  }

  elCanvas.addEventListener(
    "click",
    () => {
      newSeed();
    },
    { passive: true }
  );

  requestAnimationFrame(frame);
})();

