(() => {
  const $ = (sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Missing element: ${sel}`);
    return el;
  };

  const canvas = $("#gl");
  const statusEl = $("#status");
  const fallback = $("#fallback");
  const threadsGroup = document.getElementById("threads");

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const state = {
    t0: performance.now(),
    pointer: { x: 0.5, y: 0.5, down: false },
    reduceMotion: prefersReduced,
    muted: true,
    audioReady: false,
    webglOk: false,
  };

  const store = {
    getBool(key, fallbackValue) {
      try {
        const v = localStorage.getItem(key);
        if (v === null) return fallbackValue;
        return v === "1";
      } catch {
        return fallbackValue;
      }
    },
    setBool(key, value) {
      try {
        localStorage.setItem(key, value ? "1" : "0");
      } catch {
        // ignore
      }
    },
  };

  state.muted = store.getBool("h5m-j4x:muted", true);
  state.reduceMotion = store.getBool("h5m-j4x:reduceMotion", prefersReduced);

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(y);
  }

  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener(
    "pointerdown",
    (e) => {
      state.pointer.down = true;
      onPointer(e);
    },
    { passive: true }
  );
  window.addEventListener(
    "pointerup",
    () => {
      state.pointer.down = false;
    },
    { passive: true }
  );

  window.addEventListener("keydown", (e) => {
    if (e.key === "m" || e.key === "M") {
      state.muted = !state.muted;
      store.setBool("h5m-j4x:muted", state.muted);
      if (!state.muted) {
        initAudio();
        if (audio) {
          audio.ctx.resume?.().catch(() => {});
        }
      }
      updateAudioGains();
      setStatus(state.muted ? "Muted." : "Sound on.");
    }
    if (e.key === "r" || e.key === "R") {
      state.reduceMotion = !state.reduceMotion;
      store.setBool("h5m-j4x:reduceMotion", state.reduceMotion);
      setStatus(state.reduceMotion ? "Reduced motion on." : "Reduced motion off.");
    }
  });

  // Click toggles sound (works even if WebGL is blocked).
  window.addEventListener(
    "pointerdown",
    async () => {
      initAudio();
      if (!audio) return;
      try {
        if (audio.ctx.state === "suspended") await audio.ctx.resume();
      } catch {
        // ignore
      }
      state.muted = !state.muted;
      store.setBool("h5m-j4x:muted", state.muted);
      updateAudioGains();
      setStatus(state.muted ? "Muted." : "Sound on.");
    },
    { passive: true }
  );

  // SVG veil (always available)
  function buildVeil() {
    if (!threadsGroup) return;
    threadsGroup.innerHTML = "";

    const count = 26;
    for (let i = 0; i < count; i++) {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const w = 1000;
      const h = 1000;

      const y0 = (i + 0.5) * (h / count);
      const amp = 26 + (i % 5) * 7;
      const drift = (i % 2 === 0 ? 1 : -1) * (55 + (i % 7) * 9);

      const d = [
        `M ${-80} ${y0}`,
        `C ${w * 0.18} ${y0 + amp}, ${w * 0.32} ${y0 - amp}, ${w * 0.5} ${y0}`,
        `S ${w * 0.78} ${y0 + amp}, ${w + 80} ${y0}`,
      ].join(" ");
      p.setAttribute("d", d);
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", "url(#ink)");
      p.setAttribute("stroke-width", String(1.1 + (i % 4) * 0.55));
      p.setAttribute("stroke-linecap", "round");
      p.setAttribute("stroke-opacity", String(0.38 + (i % 6) * 0.045));
      p.style.transformOrigin = "50% 50%";
      p.style.willChange = "transform";
      p.dataset.amp = String(amp);
      p.dataset.drift = String(drift);
      threadsGroup.appendChild(p);
    }
  }
  buildVeil();

  function animateVeil(t) {
    if (!threadsGroup) return;
    const children = threadsGroup.children;
    const mx = (state.pointer.x - 0.5) * 2;
    const my = (state.pointer.y - 0.5) * 2;
    const base = state.reduceMotion ? 0.00012 : 0.00034;
    const tt = t * base;

    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      const amp = Number(el.dataset.amp || 20);
      const drift = Number(el.dataset.drift || 30);

      const sway = Math.sin(tt * 2.2 + i * 0.33) * amp * 0.22;
      const sway2 = Math.cos(tt * 1.6 + i * 0.21) * amp * 0.12;
      const px = (mx * 10 + sway) * 0.12;
      const py = (my * 12 + sway2) * 0.12;
      const rot = (mx * 0.6 + Math.sin(tt + i * 0.25) * 0.26) * 0.02;

      el.style.transform = `translate(${px}px, ${py + Math.sin(tt * 2.6 + i) * 0.08}px) rotate(${rot}rad) translateX(${Math.sin(tt * 1.9 + i * 0.6) * drift * 0.004}px)`;
    }
  }

  // WebGL field
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });

  if (!gl) {
    state.webglOk = false;
    fallback.hidden = false;
    setStatus("WebGL unavailable. Veil only.");
    const loop = (t) => {
      animateVeil(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return;
  }

  state.webglOk = true;

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = (a_pos + 1.0) * 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
    precision mediump float;
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_ptr;
    uniform float u_down;
    uniform float u_reduce;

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

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    mat2 rot(float a) {
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    void main() {
      vec2 uv = v_uv;
      vec2 p = (uv - 0.5) * vec2(u_res.x / max(1.0, u_res.y), 1.0);

      vec2 ptr = (u_ptr - 0.5) * 2.0;
      float t = u_time * mix(0.28, 0.11, u_reduce);

      float r = length(p - ptr * 0.35);
      float pull = exp(-r * 3.8) * (0.12 + 0.14 * u_down);
      p += (ptr * 0.18) * pull;

      vec2 q = p;
      q *= rot(0.28 * sin(t * 0.35) + ptr.x * 0.22);
      q += vec2(0.07, -0.03) * t;

      float n1 = fbm(q * 2.1 + vec2(0.0, t * 0.15));
      float n2 = fbm(q * 3.4 - vec2(t * 0.09, 0.0));
      float n = 0.55 * n1 + 0.45 * n2;

      float ridge = smoothstep(0.42, 0.9, abs(sin((q.x + q.y) * 6.0 + n * 3.0)));
      float grain = noise(uv * u_res / 2.2);

      vec3 paperA = vec3(0.976, 0.953, 0.905);
      vec3 paperB = vec3(0.937, 0.909, 0.842);
      vec3 sky = vec3(0.830, 0.930, 0.950);
      vec3 rose = vec3(0.965, 0.820, 0.875);

      float wash = smoothstep(0.0, 1.0, 0.5 + 0.5 * sin(t * 0.13 + (p.x * 0.9 + p.y * 0.6)));
      vec3 paper = mix(paperA, paperB, 0.55 + 0.25 * n);
      vec3 tint = mix(sky, rose, wash);

      float ink = smoothstep(0.30, 0.92, ridge) * (0.55 + 0.45 * n);
      ink *= 0.68 + 0.45 * pull;

      vec3 col = paper;
      col = mix(col, tint, 0.16 + 0.14 * n);
      col *= 0.985 + 0.04 * grain;
      col = mix(col, col * vec3(0.76, 0.84, 0.90), ink * 0.22);

      float vign = smoothstep(1.05, 0.25, length(p));
      col *= 0.92 + 0.11 * vign;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    if (!sh) throw new Error("Shader create failed");
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh) || "Unknown shader error";
      gl.deleteShader(sh);
      throw new Error(info);
    }
    return sh;
  }

  function link(vs, fs) {
    const prog = gl.createProgram();
    if (!prog) throw new Error("Program create failed");
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog) || "Unknown link error";
      gl.deleteProgram(prog);
      throw new Error(info);
    }
    return prog;
  }

  let prog;
  try {
    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    prog = link(vs, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  } catch (err) {
    state.webglOk = false;
    fallback.hidden = false;
    setStatus("Shader failed. Veil only.");
    const loop = (t) => {
      animateVeil(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const aPos = gl.getAttribLocation(prog, "a_pos");
  const uRes = gl.getUniformLocation(prog, "u_res");
  const uTime = gl.getUniformLocation(prog, "u_time");
  const uPtr = gl.getUniformLocation(prog, "u_ptr");
  const uDown = gl.getUniformLocation(prog, "u_down");
  const uReduce = gl.getUniformLocation(prog, "u_reduce");

  function resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.STENCIL_TEST);
  gl.disable(gl.CULL_FACE);

  function render(tNow) {
    const skip = state.reduceMotion ? 2 : 0;
    if (skip && Math.floor(tNow / 16) % (skip + 1) !== 0) {
      animateVeil(tNow);
      tickAudio(tNow);
      requestAnimationFrame(render);
      return;
    }

    resize();

    const t = (tNow - state.t0) / 1000;
    gl.useProgram(prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uPtr, state.pointer.x, 1 - state.pointer.y);
    gl.uniform1f(uDown, state.pointer.down ? 1 : 0);
    gl.uniform1f(uReduce, state.reduceMotion ? 1 : 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    animateVeil(tNow);
    tickAudio(tNow);

    requestAnimationFrame(render);
  }

  setStatus("Move. Click for sound. M mutes. R reduces motion.");
  requestAnimationFrame(render);

  // Audio (optional)
  let audio = null;
  function initAudio() {
    if (audio) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();

      const osc = ctx.createOscillator();
      osc.type = "triangle";

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.12;

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 120;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 540;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 0.0;

      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      lfo.start();

      audio = { ctx, osc, lfo, filter, gain };
      state.audioReady = true;
      updateAudioGains();
    } catch {
      audio = null;
      state.audioReady = false;
    }
  }

  function updateAudioGains() {
    if (!audio) return;
    const target = state.muted ? 0.0 : 0.06;
    const t = audio.ctx.currentTime;
    audio.gain.gain.cancelScheduledValues(t);
    audio.gain.gain.setTargetAtTime(target, t, 0.02);
  }

  function tickAudio() {
    if (!audio) return;
    const t = audio.ctx.currentTime;
    const x = state.pointer.x;
    const y = state.pointer.y;

    const base = 140 + x * 420;
    const bend = (0.5 - y) * 70;
    const press = state.pointer.down ? 1.0 : 0.0;
    const freq = base + bend + press * 40;
    audio.osc.frequency.setTargetAtTime(freq, t, 0.03);

    const f = 420 + x * 1800 + press * 250;
    audio.filter.frequency.setTargetAtTime(f, t, 0.05);
    audio.filter.Q.setTargetAtTime(0.6 + (1 - y) * 0.9, t, 0.08);
  }
})();
