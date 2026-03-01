(() => {
  const canvas = document.getElementById("view");
  const soundBtn = document.getElementById("sound");
  const clearBtn = document.getElementById("clear");
  const undoBtn = document.getElementById("undo");
  const statusEl = document.getElementById("status");
  const modeEl = document.getElementById("mode");

  if (!canvas) return;

  const DPR_MAX = 2;
  const MAX_KNOTS = 24;
  const STORAGE_KEY = "mbt-wof.knots.v2";

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    t: 0,
    last: 0,
    pointer: { x: 0, y: 0, down: false, inside: false, vx: 0, vy: 0 },
    knots: [],
    gl: null,
    prog: null,
    uni: null,
    fallback: null,
    audio: null,
    soundOn: false,
    lastSpawn: { x: 0, y: 0 },
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hash01(x) {
    const s = Math.sin(x * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    state.dpr = Math.min(DPR_MAX, window.devicePixelRatio || 1);
    state.w = Math.max(1, Math.floor(r.width));
    state.h = Math.max(1, Math.floor(r.height));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    if (state.gl) {
      state.gl.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  function saveKnots() {
    try {
      const compact = state.knots.map((k) => [k.x, k.y, k.s, k.p]);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore
    }
  }

  function loadKnots() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      state.knots = arr
        .slice(0, MAX_KNOTS)
        .map((v) => ({ x: clamp(v[0], 0, 1), y: clamp(v[1], 0, 1), s: clamp(v[2], 0.1, 2.0), p: Number(v[3]) || 0 }));
    } catch {
      // ignore
    }
  }

  function setStatus() {
    if (statusEl) statusEl.textContent = `${state.knots.length} knot${state.knots.length === 1 ? "" : "s"}`;
  }

  function addKnot(nx, ny, strength, phase) {
    const k = { x: clamp(nx, 0, 1), y: clamp(ny, 0, 1), s: clamp(strength, 0.12, 1.8), p: phase };
    state.knots.push(k);
    if (state.knots.length > MAX_KNOTS) state.knots.shift();
    saveKnots();
    setStatus();
  }

  function undoKnot() {
    if (state.knots.length === 0) return;
    state.knots.pop();
    saveKnots();
    setStatus();
  }

  function clearKnots() {
    state.knots.length = 0;
    saveKnots();
    setStatus();
  }

  function getPointer(e) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, r.width);
    const y = clamp(e.clientY - r.top, 0, r.height);
    return { x, y, nx: x / Math.max(1, r.width), ny: y / Math.max(1, r.height) };
  }

  function initGL() {
    const gl =
      canvas.getContext("webgl", { antialias: false, depth: false, alpha: false, premultipliedAlpha: false }) ||
      canvas.getContext("experimental-webgl");
    if (!gl) return null;

    const vs = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const fs = `
      precision mediump float;
      varying vec2 vUv;
      uniform vec2 uRes;
      uniform float uTime;
      uniform float uCount;
      uniform vec4 uKnots[${MAX_KNOTS}];

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      vec3 palette(float t) {
        vec3 a = vec3(0.03, 0.04, 0.07);
        vec3 b = vec3(0.40, 0.62, 1.00);
        vec3 c = vec3(0.92, 0.95, 1.00);
        vec3 d = vec3(0.16, 0.12, 0.22);
        return a + b * cos(6.28318 * (c * t + d));
      }

      void main() {
        vec2 p = gl_FragCoord.xy / uRes.xy;
        vec2 q = p - 0.5;
        q.x *= uRes.x / max(1.0, uRes.y);

        float acc = 0.0;
        float glow = 0.0;
        float count = uCount;

        for (int i = 0; i < ${MAX_KNOTS}; i++) {
          float fi = float(i);
          float on = step(fi, count - 1.0);
          vec4 k = uKnots[i];
          vec2 kp = k.xy - 0.5;
          kp.x *= uRes.x / max(1.0, uRes.y);
          float s = k.z;
          float ph = k.w;

          vec2 d = q - kp;
          float r = max(0.0025, length(d));

          float w1 = sin(r * 18.0 - uTime * 1.15 + ph);
          float w2 = sin(r * 7.0 + uTime * 0.55 + ph * 1.7);
          float w = (w1 * 0.72 + w2 * 0.28);
          acc += on * s * w / (1.0 + r * 10.0);
          glow += on * s * exp(-r * 40.0);
        }

        float v = 0.5 + 0.5 * tanh(acc * 1.25);
        vec3 col = palette(v);

        col += vec3(0.26, 0.35, 0.55) * glow * 0.28;

        float g = hash(gl_FragCoord.xy + uTime * 60.0) - 0.5;
        col += g * 0.03;

        float vign = smoothstep(1.05, 0.25, length(q));
        col *= (0.70 + 0.30 * vign);

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vsh = compile(gl.VERTEX_SHADER, vs);
    const fsh = compile(gl.FRAGMENT_SHADER, fs);
    if (!vsh || !fsh) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vsh);
    gl.attachShader(prog, fsh);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const tri = new Float32Array([-1, -1, 3, -1, -1, 3]);
    gl.bufferData(gl.ARRAY_BUFFER, tri, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uni = {
      uRes: gl.getUniformLocation(prog, "uRes"),
      uTime: gl.getUniformLocation(prog, "uTime"),
      uCount: gl.getUniformLocation(prog, "uCount"),
      uKnots: gl.getUniformLocation(prog, "uKnots[0]"),
    };

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1);

    return { gl, prog, uni };
  }

  function initFallback() {
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) return null;
    return { ctx };
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();

    const out = ac.createGain();
    out.gain.value = 0.0;
    out.connect(ac.destination);

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.02;
    comp.release.value = 0.25;
    comp.connect(out);

    const oscs = [];
    for (let i = 0; i < 4; i++) {
      const o = ac.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      const g = ac.createGain();
      g.gain.value = i === 0 ? 0.10 : 0.06;
      o.connect(g);
      g.connect(comp);
      o.start();
      oscs.push({ o, g });
    }

    state.audio = { ac, out, oscs };
    return state.audio;
  }

  function setSound(on) {
    const a = ensureAudio();
    if (!a) {
      if (soundBtn) soundBtn.textContent = "Sound: unavailable";
      return;
    }
    const now = a.ac.currentTime;
    const target = on ? 0.78 : 0.0;
    a.out.gain.cancelScheduledValues(now);
    a.out.gain.setValueAtTime(a.out.gain.value, now);
    a.out.gain.linearRampToValueAtTime(target, now + 0.18);
    state.soundOn = on;
    if (soundBtn) soundBtn.textContent = `Sound: ${on ? "on" : "off"}`;
  }

  function updateAudio() {
    if (!state.audio) return;
    const a = state.audio;
    const now = a.ac.currentTime;
    const n = state.knots.length;
    const energy = clamp(Math.hypot(state.pointer.vx, state.pointer.vy) / 1400, 0, 1);
    const gate = smoothstep(0.02, 0.75, energy) * 0.55 + smoothstep(0, 1, Math.min(1, n / 10)) * 0.45;

    const k0 = state.knots[n - 1] || { x: 0.5, y: 0.5, s: 1, p: 0 };
    const k1 = state.knots[(n - 5 + MAX_KNOTS) % Math.max(1, n)] || k0;
    const k2 = state.knots[(n - 9 + MAX_KNOTS) % Math.max(1, n)] || k0;
    const k3 = state.knots[0] || k0;

    const ks = [k0, k1, k2, k3];
    for (let i = 0; i < a.oscs.length; i++) {
      const k = ks[i];
      const base = 110 + k.x * 520 + (1 - k.y) * 90;
      const wob = Math.sin(state.t * (0.3 + i * 0.17) + k.p) * (2 + k.s * 4);
      a.oscs[i].o.frequency.setTargetAtTime(base + wob, now, 0.06);
      const amp = (i === 0 ? 0.09 : 0.06) * gate * (0.6 + 0.4 * clamp(k.s / 1.2, 0, 1));
      a.oscs[i].g.gain.setTargetAtTime(amp, now, 0.08);
    }
  }

  function renderGL() {
    const gl = state.gl;
    const uni = state.uni;
    gl.useProgram(state.prog);

    gl.uniform2f(uni.uRes, canvas.width, canvas.height);
    gl.uniform1f(uni.uTime, state.t);
    gl.uniform1f(uni.uCount, state.knots.length);

    const data = new Float32Array(MAX_KNOTS * 4);
    for (let i = 0; i < MAX_KNOTS; i++) {
      const k = state.knots[i];
      data[i * 4 + 0] = k ? k.x : 0.0;
      data[i * 4 + 1] = k ? k.y : 0.0;
      data[i * 4 + 2] = k ? k.s : 0.0;
      data[i * 4 + 3] = k ? k.p : 0.0;
    }
    gl.uniform4fv(uni.uKnots, data);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function renderFallback() {
    const ctx = state.fallback.ctx;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.fillStyle = "#07090f";
    ctx.fillRect(0, 0, state.w, state.h);

    const g = ctx.createRadialGradient(state.w * 0.52, state.h * 0.44, 0, state.w * 0.52, state.h * 0.44, Math.max(state.w, state.h) * 0.7);
    g.addColorStop(0, "rgba(18, 26, 44, 0.90)");
    g.addColorStop(1, "rgba(4, 5, 10, 0.98)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < state.knots.length; i++) {
      const k = state.knots[i];
      const x = k.x * state.w;
      const y = k.y * state.h;
      const r = 260 * (0.6 + 0.4 * Math.sin(state.t * 0.7 + k.p));
      const gg = ctx.createRadialGradient(x, y, 0, x, y, Math.max(40, r));
      gg.addColorStop(0, `rgba(150, 190, 255, ${0.22 * k.s})`);
      gg.addColorStop(0.5, `rgba(80, 120, 255, ${0.08 * k.s})`);
      gg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(40, r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function frame(now) {
    const t = now * 0.001;
    const dt = clamp(t - state.last, 0.001, 0.05);
    state.last = t;
    state.t = t;

    if (state.gl) renderGL();
    else if (state.fallback) renderFallback();

    updateAudio();
    state.pointer.vx *= Math.pow(0.2, dt * 60);
    state.pointer.vy *= Math.pow(0.2, dt * 60);
    requestAnimationFrame(frame);
  }

  // Input
  let lastPX = null;
  let lastPY = null;
  let lastPT = 0;

  function updatePointer(e) {
    const p = getPointer(e);
    const now = performance.now();
    const dt = Math.max(1, now - lastPT);
    if (lastPX != null) {
      state.pointer.vx = ((p.x - lastPX) / dt) * 1000;
      state.pointer.vy = ((p.y - lastPY) / dt) * 1000;
    }
    lastPX = p.x;
    lastPY = p.y;
    lastPT = now;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.inside = true;
    return p;
  }

  function spawnAlongDrag(p) {
    const dx = p.x - state.lastSpawn.x;
    const dy = p.y - state.lastSpawn.y;
    const d = Math.hypot(dx, dy);
    if (d < 22) return;
    state.lastSpawn.x = p.x;
    state.lastSpawn.y = p.y;
    const speed = Math.hypot(state.pointer.vx, state.pointer.vy);
    const s = 0.35 + smoothstep(80, 1100, speed) * 1.1;
    const ph = (hash01(p.x * 0.01 + p.y * 0.02 + speed * 0.001 + state.knots.length) * Math.PI * 2) % (Math.PI * 2);
    addKnot(p.nx, p.ny, s, ph);
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    state.pointer.down = true;
    const p = updatePointer(e);
    state.lastSpawn.x = p.x;
    state.lastSpawn.y = p.y;
    const ph = (hash01(p.x * 0.013 + p.y * 0.017 + state.knots.length) * Math.PI * 2) % (Math.PI * 2);
    addKnot(p.nx, p.ny, 0.55, ph);
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = updatePointer(e);
    if (state.pointer.down) spawnAlongDrag(p);
  });

  canvas.addEventListener("pointerup", () => {
    state.pointer.down = false;
  });

  canvas.addEventListener("pointerleave", () => {
    state.pointer.inside = false;
  });

  // UI
  soundBtn?.addEventListener("click", async () => {
    const a = ensureAudio();
    if (!a) return;
    if (a.ac.state !== "running") {
      try {
        await a.ac.resume();
      } catch {
        soundBtn.textContent = "Sound: blocked";
        return;
      }
    }
    setSound(!state.soundOn);
  });

  clearBtn?.addEventListener("click", () => clearKnots());
  undoBtn?.addEventListener("click", () => undoKnot());

  window.addEventListener("resize", () => resize());

  // Boot
  resize();
  loadKnots();
  setStatus();

  const glPack = initGL();
  if (glPack) {
    state.gl = glPack.gl;
    state.prog = glPack.prog;
    state.uni = glPack.uni;
    if (modeEl) modeEl.textContent = "WebGL";
  } else {
    state.fallback = initFallback();
    if (modeEl) modeEl.textContent = "Canvas";
  }

  requestAnimationFrame(frame);
})();
