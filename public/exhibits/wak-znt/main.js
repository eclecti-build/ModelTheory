(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const canvas = $("#gl");
  const fallback = $("#fallback");
  const statusEl = $("#status");
  const wakeEl = $("#wake");
  const tensionEl = $("#tension");
  const grainEl = $("#grain");
  const soundBtn = $("#sound");
  const freezeBtn = $("#freeze");

  const state = {
    pointer: { x: 0.5, y: 0.5, vx: 0, vy: 0, down: false },
    held: false,
    seed: Math.random() * 1000,
    t0: performance.now(),
    wake: 0.62,
    tension: 0.58,
    grain: 0.4,
    hasFocus: true,
    reducedMotion: false,
  };

  const media = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  if (media) {
    state.reducedMotion = !!media.matches;
    media.addEventListener?.("change", (e) => (state.reducedMotion = !!e.matches));
  }

  function clamp01(v) {
    return Math.min(1, Math.max(0, v));
  }

  function setStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem("wak-znt:prefs");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (typeof p.wake === "number") state.wake = clamp01(p.wake);
      if (typeof p.tension === "number") state.tension = clamp01(p.tension);
      if (typeof p.grain === "number") state.grain = clamp01(p.grain);
    } catch {
      // ignore
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        "wak-znt:prefs",
        JSON.stringify({ wake: state.wake, tension: state.tension, grain: state.grain }),
      );
    } catch {
      // ignore
    }
  }

  loadPrefs();
  wakeEl.value = String(Math.round(state.wake * 100));
  tensionEl.value = String(Math.round(state.tension * 100));
  grainEl.value = String(Math.round(state.grain * 100));

  const gl = canvas.getContext("webgl", {
    antialias: true,
    alpha: true,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });

  if (!gl) {
    fallback.hidden = false;
    setStatus("WebGL not available.");
    return;
  }

  const fragPrecision = (() => {
    try {
      const p = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (p && p.precision > 0) return "highp";
    } catch {
      // ignore
    }
    return "mediump";
  })();

  const VERT = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FRAG = `
    precision ${fragPrecision} float;
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec3 u_ptr;   // x,y in 0..1, z is down
    uniform vec4 u_params; // wake,tension,grain,seed

    float hash12(vec2 p) {
      vec3 p3  = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec2 hash22(vec2 p) {
      float n = hash12(p);
      return vec2(n, hash12(p + n + 19.19));
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f*f*(3.0-2.0*f);
      float a = dot(hash22(i + vec2(0.0,0.0)) - 0.5, f - vec2(0.0,0.0));
      float b = dot(hash22(i + vec2(1.0,0.0)) - 0.5, f - vec2(1.0,0.0));
      float c = dot(hash22(i + vec2(0.0,1.0)) - 0.5, f - vec2(0.0,1.0));
      float d = dot(hash22(i + vec2(1.0,1.0)) - 0.5, f - vec2(1.0,1.0));
      return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 m = mat2(1.62, 1.23, -1.23, 1.62);
      for (int i=0; i<5; i++) {
        v += a * noise(p);
        p = m * p + vec2(0.13, -0.17);
        a *= 0.5;
      }
      return v;
    }

    float sdSegment(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a;
      vec2 ba = b - a;
      float h = clamp(dot(pa,ba) / dot(ba,ba), 0.0, 1.0);
      return length(pa - ba*h);
    }

    vec3 palette(float t) {
      vec3 a = vec3(0.96, 0.94, 0.90);
      vec3 b = vec3(0.22, 0.33, 0.95);
      vec3 c = vec3(0.30, 0.78, 0.74);
      vec3 d = vec3(0.98, 0.46, 0.56);
      return a + b*cos(6.28318*(c*t + d));
    }

    vec2 rot(vec2 p, float a) {
      float s = sin(a), c = cos(a);
      return vec2(c*p.x - s*p.y, s*p.x + c*p.y);
    }

    void main() {
      vec2 uv = v_uv;
      vec2 p = (uv - 0.5);
      float aspect = u_res.x / max(1.0, u_res.y);
      p.x *= aspect;

      float wake = u_params.x;
      float tension = u_params.y;
      float grain = u_params.z;
      float seed = u_params.w;

      vec2 ptr = u_ptr.xy - 0.5;
      ptr.x *= aspect;

      float t = u_time;
      float baseSpeed = mix(0.18, 0.52, wake);
      float spin = mix(0.6, 2.1, tension);

      vec2 q = p;
      q = rot(q, 0.25 * sin(t*0.22 + seed));
      q += 0.08 * vec2(
        fbm(p*2.2 + vec2(t*0.12, -t*0.07) + seed),
        fbm(p*2.2 + vec2(-t*0.09, t*0.11) - seed)
      );

      float flow = fbm(q*3.0 + vec2(t*baseSpeed, -t*baseSpeed*0.77) + seed*0.2);
      float curl = fbm(rot(q, spin*flow) * 2.7 + seed*0.31);

      float orbit = length(q - ptr) + 0.001;
      float pull = mix(0.06, 0.18, u_ptr.z) / orbit;
      vec2 warp = q + pull * vec2(-(q.y - ptr.y), (q.x - ptr.x));

      float k = fbm(warp*4.0 + vec2(t*0.31, t*0.24) + seed);
      float strands = 0.0;
      float rings = 0.0;

      vec2 c0 = vec2(0.0, 0.0);
      vec2 a0 = vec2(0.62, 0.0);
      vec2 b0 = vec2(-0.32, 0.58);
      vec2 a1 = vec2(-0.62, 0.0);
      vec2 b1 = vec2(0.32, -0.58);
      a0 = rot(a0, t*0.17 + seed);
      b0 = rot(b0, -t*0.13 + seed*1.3);
      a1 = rot(a1, -t*0.12 - seed*0.7);
      b1 = rot(b1, t*0.14 - seed*0.9);

      float d0 = sdSegment(warp, a0, b0);
      float d1 = sdSegment(warp, a1, b1);

      float thick = mix(0.020, 0.010, tension);
      strands += smoothstep(thick, thick*0.25, d0);
      strands += smoothstep(thick, thick*0.25, d1);

      float r = length(warp - c0);
      rings = 0.55 + 0.45*sin(14.0*r - t*1.2 + 6.0*k);
      rings = smoothstep(0.2, 0.95, rings);

      float field = mix(rings, 1.0, 0.45*strands);
      float edge = smoothstep(1.06, 0.22, length(p));

      float ink = 0.72*field*edge;
      float dust = fbm(p*mix(90.0, 180.0, grain) + seed*3.1);
      dust = smoothstep(0.18, 0.82, dust);

      float hue = 0.35 + 0.35*curl + 0.18*flow;
      vec3 col = palette(hue);

      vec3 paper = vec3(0.97, 0.95, 0.91);
      vec3 wash = vec3(0.90, 0.97, 0.97);
      vec3 base = mix(paper, wash, 0.35 + 0.25*fbm(p*1.3 + seed));

      float shimmer = 0.02 * sin(50.0*(p.x+p.y) + t*0.7 + 10.0*k);
      vec3 paint = col * (0.85 + 0.25*ink) + shimmer;
      vec3 outCol = mix(base, paint, ink);

      float vign = smoothstep(1.22, 0.35, length(p));
      outCol *= 0.95 + 0.05*vign;

      float speck = smoothstep(0.55, 0.98, dust) * (0.14 + 0.11*grain);
      outCol = mix(outCol, outCol*0.92, speck);

      outCol = pow(outCol, vec3(0.95));
      gl_FragColor = vec4(outCol, 1.0);
    }
  `;

  function compileShader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh) || "Shader compile failed.";
      gl.deleteShader(sh);
      throw new Error(info);
    }
    return sh;
  }

  function createProgram(vsSrc, fsSrc) {
    const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog) || "Program link failed.";
      gl.deleteProgram(prog);
      throw new Error(info);
    }
    return prog;
  }

  let program;
  try {
    program = createProgram(VERT, FRAG);
  } catch (e) {
    fallback.hidden = false;
    setStatus(String(e && e.message ? e.message : e));
    return;
  }

  const loc = {
    a_pos: gl.getAttribLocation(program, "a_pos"),
    u_res: gl.getUniformLocation(program, "u_res"),
    u_time: gl.getUniformLocation(program, "u_time"),
    u_ptr: gl.getUniformLocation(program, "u_ptr"),
    u_params: gl.getUniformLocation(program, "u_params"),
  };

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  gl.useProgram(program);
  gl.enableVertexAttribArray(loc.a_pos);
  gl.vertexAttribPointer(loc.a_pos, 2, gl.FLOAT, false, 0, 0);

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(loc.u_res, canvas.width, canvas.height);
  }

  const audio = (() => {
    let ctx = null;
    let on = false;
    let master = null;
    let osc = null;
    let lfo = null;
    let noise = null;
    let noiseFilter = null;
    let noiseGain = null;
    let env = null;

    function makeNoiseBuffer(context) {
      const sr = context.sampleRate;
      const len = Math.floor(sr * 2);
      const b = context.createBuffer(1, len, sr);
      const d = b.getChannelData(0);
      let x = 0.0;
      for (let i = 0; i < len; i++) {
        x = 0.98 * x + 0.02 * (Math.random() * 2 - 1);
        d[i] = x;
      }
      return b;
    }

    function start() {
      if (on) return true;
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        return false;
      }
      master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);

      env = ctx.createGain();
      env.gain.value = 0.0;
      env.connect(master);

      osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 140;

      lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.18;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 18;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      const filt = ctx.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.value = 900;
      filt.Q.value = 0.7;

      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.12;
      osc.connect(oscGain);
      oscGain.connect(filt);
      filt.connect(env);

      noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = "bandpass";
      noiseFilter.frequency.value = 520;
      noiseFilter.Q.value = 1.2;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.0;
      noiseFilter.connect(noiseGain);
      noiseGain.connect(env);

      noise = ctx.createBufferSource();
      noise.buffer = makeNoiseBuffer(ctx);
      noise.loop = true;
      noise.connect(noiseFilter);

      osc.start();
      lfo.start();
      noise.start();

      master.gain.setTargetAtTime(0.7, ctx.currentTime, 0.08);
      on = true;
      return true;
    }

    function stop() {
      if (!on) return;
      try {
        master.gain.setTargetAtTime(0.0, ctx.currentTime, 0.08);
        setTimeout(() => {
          try {
            osc?.stop();
            lfo?.stop();
            noise?.stop();
          } catch {
            // ignore
          }
          on = false;
          osc = null;
          lfo = null;
          noise = null;
        }, 180);
      } catch {
        on = false;
      }
    }

    function poke(energy, x, y) {
      if (!on || !ctx) return;
      const now = ctx.currentTime;
      const e = Math.min(1, Math.max(0, energy));
      const f0 = 120 + 380 * (0.15 + 0.85 * (1 - y));
      const wob = 18 * (x - 0.5);
      osc.frequency.setTargetAtTime(f0 + wob, now, 0.05);
      noiseFilter.frequency.setTargetAtTime(240 + 1200 * e, now, 0.08);
      noiseGain.gain.setTargetAtTime(0.02 + 0.08 * e, now, 0.06);
      env.gain.cancelScheduledValues(now);
      env.gain.setTargetAtTime(0.10 + 0.20 * e, now, 0.03);
      env.gain.setTargetAtTime(0.04, now + 0.12, 0.09);
    }

    return { start, stop, poke, get on() { return on; } };
  })();

  function updateKnobs() {
    state.wake = clamp01(Number(wakeEl.value) / 100);
    state.tension = clamp01(Number(tensionEl.value) / 100);
    state.grain = clamp01(Number(grainEl.value) / 100);
    savePrefs();
  }

  wakeEl.addEventListener("input", updateKnobs);
  tensionEl.addEventListener("input", updateKnobs);
  grainEl.addEventListener("input", updateKnobs);

  function setHeld(v) {
    state.held = !!v;
    freezeBtn.textContent = state.held ? "Hold: on" : "Hold: off";
  }

  freezeBtn.addEventListener("click", () => setHeld(!state.held));

  soundBtn.addEventListener("click", async () => {
    if (!audio.on) {
      const ok = audio.start();
      soundBtn.textContent = ok ? "Sound: on" : "Sound: unavailable";
      if (!ok) setStatus("Sound could not start in this browser.");
    } else {
      audio.stop();
      soundBtn.textContent = "Sound: off";
    }
  });

  function resetSeed() {
    state.seed = Math.random() * 1000;
    state.t0 = performance.now();
    setStatus("Reset.");
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      setHeld(!state.held);
      return;
    }
    if (e.key === "r" || e.key === "R") {
      resetSeed();
      return;
    }
    if (e.key === "s" || e.key === "S") {
      soundBtn.click();
      return;
    }
  });

  window.addEventListener("blur", () => {
    state.hasFocus = false;
  });
  window.addEventListener("focus", () => {
    state.hasFocus = true;
  });

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp01((e.clientX - rect.left) / Math.max(1, rect.width));
    const y = clamp01((e.clientY - rect.top) / Math.max(1, rect.height));

    const px = state.pointer.x;
    const py = state.pointer.y;
    state.pointer.vx = x - px;
    state.pointer.vy = y - py;
    state.pointer.x = x;
    state.pointer.y = y;
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    state.pointer.down = true;
    onPointer(e);
  });
  canvas.addEventListener("pointerup", () => {
    state.pointer.down = false;
  });
  canvas.addEventListener("pointercancel", () => {
    state.pointer.down = false;
  });
  canvas.addEventListener("pointermove", (e) => {
    onPointer(e);
  });

  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);
  } else {
    window.addEventListener("resize", resize, { passive: true });
  }
  resize();

  function draw(now) {
    const time = (state.held ? state.t0 : now) * 0.001;
    if (!state.held) state.t0 = now;

    const px = state.pointer.x;
    const py = state.pointer.y;
    const down = state.pointer.down ? 1 : 0;

    gl.uniform1f(loc.u_time, state.reducedMotion ? time * 0.4 : time);
    gl.uniform3f(loc.u_ptr, px, py, down);
    gl.uniform4f(loc.u_params, state.wake, state.tension, state.grain, state.seed);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    const v = Math.hypot(state.pointer.vx, state.pointer.vy);
    if (audio.on && state.hasFocus) {
      audio.poke(Math.min(1, v * 8 + (down ? 0.25 : 0.0)), px, py);
    }

    requestAnimationFrame(draw);
  }

  setStatus("Ready.");
  requestAnimationFrame(draw);
})();
