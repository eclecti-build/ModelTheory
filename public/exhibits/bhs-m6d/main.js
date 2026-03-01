(() => {
  const canvas = document.getElementById("gl");
  const fallback = document.getElementById("fallback");
  const soundBtn = document.getElementById("soundBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const statusEl = document.getElementById("status");
  const pointerEl = document.getElementById("pointer");
  const modeEl = document.getElementById("mode");

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    t0: performance.now(),
    paused: prefersReducedMotion,
    pointer: { x: 0.5, y: 0.5 },
    down: 0,
    mode: 0, // 0 = Day, 1 = Paper
    soundWanted: false,
    lastPointerEventAt: performance.now(),
  };

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function setModeLabel() {
    modeEl.textContent = state.mode === 0 ? "Day" : "Paper";
  }

  setModeLabel();
  pauseBtn.setAttribute("aria-pressed", String(state.paused));
  pauseBtn.textContent = state.paused ? "Resume" : "Pause";

  const gl =
    canvas.getContext("webgl2", { antialias: true, alpha: false }) ||
    canvas.getContext("webgl", { antialias: true, alpha: false });

  if (!gl) {
    canvas.style.display = "none";
    fallback.hidden = false;
    setStatus("WebGL unavailable");
    soundBtn.disabled = true;
    pauseBtn.disabled = true;
    return;
  }

  const isWebGL2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;

  function compileShader(type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh) || "Unknown shader compile error";
      gl.deleteShader(sh);
      throw new Error(info);
    }
    return sh;
  }

  function linkProgram(vsSource, fsSource) {
    const program = gl.createProgram();
    const vs = compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program) || "Unknown program link error";
      gl.deleteProgram(program);
      throw new Error(info);
    }
    return program;
  }

  const vsSource = isWebGL2
    ? `#version 300 es
      precision highp float;
      layout(location=0) in vec2 aPos;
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

  const fsSource = isWebGL2
    ? `#version 300 es
      precision highp float;
      in vec2 vUv;
      out vec4 outColor;
      uniform vec2 uRes;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uDown;
      uniform float uMode;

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
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      vec3 palette(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
        return a + b * cos(6.2831853 * (c * t + d));
      }

      void main() {
        vec2 uv = vUv;
        vec2 p = (uv * 2.0 - 1.0);
        p.x *= uRes.x / max(uRes.y, 1.0);

        vec2 m = uPointer * 2.0 - 1.0;
        m.x *= uRes.x / max(uRes.y, 1.0);

        float t = uTime;
        float press = smoothstep(0.0, 1.0, uDown);

        float r = length(p - m);
        float attract = exp(-3.5 * r) * (0.35 + 0.65 * press);

        vec2 q = p;
        q += 0.22 * vec2(
          sin(1.7 * q.y + 0.9 * t),
          sin(1.9 * q.x - 1.1 * t)
        );
        q += attract * 0.55 * vec2(
          sin(3.2 * (q.y + 0.2 * t)),
          cos(3.0 * (q.x - 0.2 * t))
        );

        float n = 0.0;
        n += 0.65 * noise(q * 1.2 + vec2(0.0, 0.12 * t));
        n += 0.25 * noise(q * 2.6 - vec2(0.08 * t, 0.0));
        n += 0.10 * noise(q * 6.2);

        float latticeA = sin(4.0 * q.x + 0.7 * t) * sin(4.0 * q.y - 0.6 * t);
        float latticeB = cos(7.0 * q.x - 0.4 * t) * sin(5.0 * q.y + 0.5 * t);
        float lattice = mix(latticeA, latticeB, 0.35 + 0.35 * sin(0.35 * t));

        float field = 0.55 * n + 0.45 * (0.5 + 0.5 * lattice);
        field = smoothstep(0.08, 0.98, field);

        float shimmer = 0.08 * sin(18.0 * q.x + 16.0 * q.y + 2.0 * t);
        field = clamp(field + shimmer * (0.3 + 0.7 * press), 0.0, 1.0);

        vec3 colDay = palette(
          field,
          vec3(0.86, 0.83, 0.92),
          vec3(0.12, 0.14, 0.10),
          vec3(1.00, 1.00, 1.00),
          vec3(0.06, 0.24, 0.42)
        );

        vec3 colPaper = palette(
          field,
          vec3(0.94, 0.88, 0.76),
          vec3(0.10, 0.10, 0.12),
          vec3(1.00, 1.00, 1.00),
          vec3(0.14, 0.37, 0.08)
        );

        vec3 col = mix(colDay, colPaper, clamp(uMode, 0.0, 1.0));

        float vign = smoothstep(1.35, 0.25, length(p) + 0.22 * sin(0.15 * t));
        vec3 base = mix(vec3(0.99, 0.97, 0.94), vec3(0.96, 0.98, 1.00), 0.6 + 0.4 * sin(0.11 * t));
        col = mix(base, col, 0.85);
        col = mix(base, col, 0.65 + 0.35 * vign);

        float highlight = exp(-6.0 * r) * (0.45 + 0.55 * press);
        col += highlight * vec3(0.14, 0.09, 0.06);

        col = clamp(col, 0.0, 1.0);
        outColor = vec4(col, 1.0);
      }`
    : `
      precision highp float;
      varying vec2 vUv;
      uniform vec2 uRes;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uDown;
      uniform float uMode;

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
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      vec3 palette(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
        return a + b * cos(6.2831853 * (c * t + d));
      }

      void main() {
        vec2 uv = vUv;
        vec2 p = (uv * 2.0 - 1.0);
        p.x *= uRes.x / max(uRes.y, 1.0);

        vec2 m = uPointer * 2.0 - 1.0;
        m.x *= uRes.x / max(uRes.y, 1.0);

        float t = uTime;
        float press = smoothstep(0.0, 1.0, uDown);

        float r = length(p - m);
        float attract = exp(-3.5 * r) * (0.35 + 0.65 * press);

        vec2 q = p;
        q += 0.22 * vec2(
          sin(1.7 * q.y + 0.9 * t),
          sin(1.9 * q.x - 1.1 * t)
        );
        q += attract * 0.55 * vec2(
          sin(3.2 * (q.y + 0.2 * t)),
          cos(3.0 * (q.x - 0.2 * t))
        );

        float n = 0.0;
        n += 0.65 * noise(q * 1.2 + vec2(0.0, 0.12 * t));
        n += 0.25 * noise(q * 2.6 - vec2(0.08 * t, 0.0));
        n += 0.10 * noise(q * 6.2);

        float latticeA = sin(4.0 * q.x + 0.7 * t) * sin(4.0 * q.y - 0.6 * t);
        float latticeB = cos(7.0 * q.x - 0.4 * t) * sin(5.0 * q.y + 0.5 * t);
        float lattice = mix(latticeA, latticeB, 0.35 + 0.35 * sin(0.35 * t));

        float field = 0.55 * n + 0.45 * (0.5 + 0.5 * lattice);
        field = smoothstep(0.08, 0.98, field);

        float shimmer = 0.08 * sin(18.0 * q.x + 16.0 * q.y + 2.0 * t);
        field = clamp(field + shimmer * (0.3 + 0.7 * press), 0.0, 1.0);

        vec3 colDay = palette(
          field,
          vec3(0.86, 0.83, 0.92),
          vec3(0.12, 0.14, 0.10),
          vec3(1.00, 1.00, 1.00),
          vec3(0.06, 0.24, 0.42)
        );

        vec3 colPaper = palette(
          field,
          vec3(0.94, 0.88, 0.76),
          vec3(0.10, 0.10, 0.12),
          vec3(1.00, 1.00, 1.00),
          vec3(0.14, 0.37, 0.08)
        );

        vec3 col = mix(colDay, colPaper, clamp(uMode, 0.0, 1.0));

        float vign = smoothstep(1.35, 0.25, length(p) + 0.22 * sin(0.15 * t));
        vec3 base = mix(vec3(0.99, 0.97, 0.94), vec3(0.96, 0.98, 1.00), 0.6 + 0.4 * sin(0.11 * t));
        col = mix(base, col, 0.85);
        col = mix(base, col, 0.65 + 0.35 * vign);

        float highlight = exp(-6.0 * r) * (0.45 + 0.55 * press);
        col += highlight * vec3(0.14, 0.09, 0.06);

        col = clamp(col, 0.0, 1.0);
        gl_FragColor = vec4(col, 1.0);
      }`;

  let program;
  try {
    program = linkProgram(vsSource, fsSource);
  } catch (err) {
    canvas.style.display = "none";
    fallback.hidden = false;
    setStatus("Shader error");
    soundBtn.disabled = true;
    pauseBtn.disabled = true;
    return;
  }

  gl.useProgram(program);
  gl.clearColor(1, 1, 1, 1);

  const loc = {
    uRes: gl.getUniformLocation(program, "uRes"),
    uTime: gl.getUniformLocation(program, "uTime"),
    uPointer: gl.getUniformLocation(program, "uPointer"),
    uDown: gl.getUniformLocation(program, "uDown"),
    uMode: gl.getUniformLocation(program, "uMode"),
  };

  const vao = isWebGL2 ? gl.createVertexArray() : null;
  if (vao) gl.bindVertexArray(vao);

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

  const aPosLoc = isWebGL2 ? 0 : gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPosLoc);
  gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);

  if (vao) gl.bindVertexArray(null);

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function updatePointerReadout() {
    pointerEl.textContent = `${state.pointer.x.toFixed(2)}, ${state.pointer.y.toFixed(2)}`;
  }

  function setPointerFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const y = (ev.clientY - rect.top) / Math.max(1, rect.height);
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(1 - y);
    state.lastPointerEventAt = performance.now();
    updatePointerReadout();
  }

  canvas.addEventListener(
    "pointermove",
    (ev) => {
      setPointerFromEvent(ev);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      canvas.setPointerCapture?.(ev.pointerId);
      setPointerFromEvent(ev);
      state.down = 1;
    },
    { passive: true }
  );

  function releasePointer(ev) {
    try {
      canvas.releasePointerCapture?.(ev.pointerId);
    } catch {
      // ignore
    }
    state.down = 0;
  }

  canvas.addEventListener("pointerup", releasePointer, { passive: true });
  canvas.addEventListener("pointercancel", releasePointer, { passive: true });
  canvas.addEventListener("pointerleave", () => (state.down = 0), { passive: true });

  function toggleMode() {
    state.mode = state.mode === 0 ? 1 : 0;
    setModeLabel();
  }

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "m" || ev.key === "M") toggleMode();
    if (ev.key === " " || ev.code === "Space") {
      ev.preventDefault();
      togglePause();
    }
  });

  canvas.addEventListener("dblclick", () => toggleMode(), { passive: true });

  let audio = null;

  function createAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 1200;
    filt.Q.value = 0.65;

    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.value = 220;

    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = 330;

    const mix = ctx.createGain();
    mix.gain.value = 0.55;

    o1.connect(mix);
    o2.connect(mix);
    mix.connect(filt);
    filt.connect(gain);
    gain.connect(ctx.destination);

    o1.start();
    o2.start();

    return { ctx, gain, filt, o1, o2 };
  }

  function syncSound() {
    if (!state.soundWanted) {
      soundBtn.setAttribute("aria-pressed", "false");
      soundBtn.textContent = "Enable sound";
      if (audio) {
        audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
        audio.gain.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.05);
      }
      return;
    }

    if (!audio) {
      audio = createAudio();
      if (!audio) {
        soundBtn.disabled = true;
        state.soundWanted = false;
        soundBtn.setAttribute("aria-pressed", "false");
        soundBtn.textContent = "Enable sound";
        return;
      }
    }

    if (audio.ctx.state === "suspended") audio.ctx.resume?.();

    const actuallyOn = !state.paused;
    soundBtn.setAttribute("aria-pressed", String(actuallyOn));
    soundBtn.textContent = actuallyOn ? "Sound on" : "Sound ready";

    const target = actuallyOn ? 0.22 : 0.0;
    audio.gain.gain.cancelScheduledValues(audio.ctx.currentTime);
    audio.gain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.05);
  }

  function toggleSound() {
    state.soundWanted = !state.soundWanted;
    syncSound();
  }

  soundBtn.addEventListener("click", () => toggleSound());

  function togglePause() {
    state.paused = !state.paused;
    pauseBtn.setAttribute("aria-pressed", String(state.paused));
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    setStatus(state.paused ? "Paused" : "Running");
    syncSound();
  }

  pauseBtn.addEventListener("click", () => togglePause());

  function step(now) {
    resize();

    const time = (now - state.t0) / 1000;
    const idleSeconds = (now - state.lastPointerEventAt) / 1000;

    if (idleSeconds > 4.0) {
      const drift = 0.10 * Math.sin(0.33 * time) + 0.07 * Math.sin(0.71 * time);
      const drift2 = 0.09 * Math.cos(0.27 * time) + 0.06 * Math.sin(0.62 * time);
      state.pointer.x = clamp01(0.5 + drift);
      state.pointer.y = clamp01(0.5 + drift2);
      updatePointerReadout();
    }

    if (!state.paused) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);

      if (vao) gl.bindVertexArray(vao);

      gl.uniform2f(loc.uRes, canvas.width, canvas.height);
      gl.uniform1f(loc.uTime, time);
      gl.uniform2f(loc.uPointer, state.pointer.x, state.pointer.y);
      gl.uniform1f(loc.uDown, state.down);
      gl.uniform1f(loc.uMode, state.mode);

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (vao) gl.bindVertexArray(null);

      if (audio) {
        const x = state.pointer.x;
        const y = state.pointer.y;
        const press = state.down ? 1 : 0;

        const base = 140 + 380 * x;
        const wobble = 28 * Math.sin(2.2 * time + 6.0 * y) + 18 * Math.sin(0.8 * time + 4.0 * x);
        const bright = 0.6 + 0.4 * (state.mode === 0 ? 1.0 : 0.85);

        const f1 = Math.max(60, base + wobble + 45 * press);
        const f2 = Math.max(80, 1.5 * base - 40 + 0.8 * wobble);

        audio.o1.frequency.setTargetAtTime(f1, audio.ctx.currentTime, 0.03);
        audio.o2.frequency.setTargetAtTime(f2, audio.ctx.currentTime, 0.03);
        audio.filt.frequency.setTargetAtTime(900 + 1300 * y * bright, audio.ctx.currentTime, 0.06);
      }
    }

    requestAnimationFrame(step);
  }

  setStatus(state.paused ? "Paused (reduced motion)" : "Running");
  requestAnimationFrame(step);
})();

