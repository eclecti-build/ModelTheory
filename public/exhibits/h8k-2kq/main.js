(() => {
  const canvas = document.getElementById("gl");
  const fallback = document.getElementById("fallback");
  const statusEl = document.getElementById("status");
  const paletteBtn = document.getElementById("paletteBtn");
  const soundBtn = document.getElementById("soundBtn");

  const setStatus = (msg) => {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
  };

  const prefersReducedMotion = (() => {
    try {
      return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  })();

  const palettes = [
    ["#f1b08a", "#90d7f8", "#c7b6ff", "#f7f3ea"],
    ["#ffb7c5", "#b8f2e6", "#ffe49c", "#f7f3ea"],
    ["#7fe0c3", "#ffd29e", "#9bb7ff", "#f7f3ea"],
    ["#f7a8d5", "#8ae1ff", "#c8f79b", "#f7f3ea"],
    ["#ffcf74", "#b7a6ff", "#7fe7ff", "#f7f3ea"],
    ["#ffa7a0", "#a8ffcf", "#9ec7ff", "#f7f3ea"],
  ];

  const hexToRgb = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return [1, 1, 1];
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return [r / 255, g / 255, b / 255];
  };

  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  const start = () => {
    if (!(canvas instanceof HTMLCanvasElement)) return;

    /** @type {WebGLRenderingContext | null} */
    const gl =
      canvas.getContext("webgl", { antialias: true, alpha: false, premultipliedAlpha: false }) ||
      canvas.getContext("experimental-webgl");

    if (!gl) {
      if (fallback) fallback.hidden = false;
      canvas.style.display = "none";
      setStatus("WebGL unavailable.");
      return;
    }

    if (fallback) fallback.hidden = true;
    canvas.style.display = "block";

    const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`.trim();

    const FRAG = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform vec4 u_pointer; // xy: pos (0..1), z: down (0/1), w: intensity (0..1)
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_bg;

float hash21(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p){
  float s = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.7, -1.2, 1.2, 1.7);
  for(int i=0;i<5;i++){
    s += a * noise(p);
    p = m * p + float(i) * 0.13;
    a *= 0.5;
  }
  return s;
}

vec3 softMix(vec3 a, vec3 b, float t){
  t = smoothstep(0.0, 1.0, t);
  return mix(a, b, t);
}

void main(){
  vec2 uv = v_uv;
  vec2 p = (uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);

  vec2 ptr = (u_pointer.xy - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  float down = u_pointer.z;
  float pinch = u_pointer.w;

  float t = u_time * 0.18;
  vec2 q = p;
  q += 0.18 * vec2(sin(t + p.y * 2.2), cos(t * 1.1 + p.x * 2.0));

  float d = length(q - ptr);
  float bend = down * (1.0 - smoothstep(0.05, 0.65, d)) * (0.25 + 0.85 * pinch);
  q += bend * vec2(-(q.y - ptr.y), (q.x - ptr.x));

  vec2 w = q;
  w += 0.55 * vec2(fbm(q * 1.3 + t), fbm(q * 1.3 - t));
  float f = fbm(w * 1.6 + vec2(0.0, t * 2.0));

  float bands = 0.5 + 0.5 * sin(6.2831 * (f * 1.25 + 0.15 * fbm(w * 3.0)));
  bands = smoothstep(0.16, 0.92, bands);

  float swirls = fbm(w * 2.6 + vec2(t * 0.6, -t * 0.8));
  float ink = smoothstep(0.40, 0.95, swirls);

  vec3 col = u_bg;
  col = softMix(col, u_c0, smoothstep(0.15, 0.85, f));
  col = softMix(col, u_c1, bands * 0.85);
  col = softMix(col, u_c2, ink * 0.70);

  float vign = smoothstep(1.35, 0.35, length(p));
  col = mix(u_bg, col, 0.85 + 0.15 * vign);

  float g = noise(uv * u_res * 0.55) - 0.5;
  col += g * 0.030;

  col = pow(max(col, 0.0), vec3(0.92));
  gl_FragColor = vec4(col, 1.0);
}
`.trim();

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      if (!sh) throw new Error("Shader alloc failed");
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(sh) || "Unknown shader error";
        gl.deleteShader(sh);
        throw new Error(info);
      }
      return sh;
    };

    const link = (vs, fs) => {
      const prog = gl.createProgram();
      if (!prog) throw new Error("Program alloc failed");
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(prog) || "Unknown link error";
        gl.deleteProgram(prog);
        throw new Error(info);
      }
      return prog;
    };

    let program;
    try {
      const vs = compile(gl.VERTEX_SHADER, VERT);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG);
      program = link(vs, fs);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    } catch (err) {
      if (fallback) fallback.hidden = false;
      canvas.style.display = "none";
      setStatus("WebGL shader failed to compile here.");
      return;
    }

    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const tri = new Float32Array([-1, -1, 3, -1, -1, 3]);
    gl.bufferData(gl.ARRAY_BUFFER, tri, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, "u_res");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uPointer = gl.getUniformLocation(program, "u_pointer");
    const uC0 = gl.getUniformLocation(program, "u_c0");
    const uC1 = gl.getUniformLocation(program, "u_c1");
    const uC2 = gl.getUniformLocation(program, "u_c2");
    const uBg = gl.getUniformLocation(program, "u_bg");

    const state = {
      t0: performance.now(),
      time: 0,
      pointerX: 0.5,
      pointerY: 0.5,
      down: 0,
      pinch: 0.0,
      palette: palettes[0],
    };

    const applyPalette = (p) => {
      state.palette = p;
      const c0 = hexToRgb(p[0]);
      const c1 = hexToRgb(p[1]);
      const c2 = hexToRgb(p[2]);
      const bg = hexToRgb(p[3] || "#f7f3ea");
      gl.uniform3f(uC0, c0[0], c0[1], c0[2]);
      gl.uniform3f(uC1, c1[0], c1[1], c1[2]);
      gl.uniform3f(uC2, c2[0], c2[1], c2[2]);
      gl.uniform3f(uBg, bg[0], bg[1], bg[2]);
      document.documentElement.style.background = p[3] || "#f7f3ea";
      document.body.style.background = p[3] || "#f7f3ea";
    };

    const pickNewPalette = () => {
      const next = palettes[Math.floor(Math.random() * palettes.length)];
      applyPalette(next);
      setStatus("Palette updated.");
      setTimeout(() => setStatus(""), 900);
    };

    paletteBtn?.addEventListener("click", pickNewPalette, { passive: true });
    applyPalette(palettes[Math.floor(Math.random() * palettes.length)]);

    const resize = () => {
      const dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
      const w = Math.floor(canvas.clientWidth * dpr);
      const h = Math.floor(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };

    const relPointer = (clientX, clientY) => {
      const r = canvas.getBoundingClientRect();
      const x = (clientX - r.left) / Math.max(1, r.width);
      const y = (clientY - r.top) / Math.max(1, r.height);
      state.pointerX = clamp01(x);
      state.pointerY = clamp01(1 - y);
    };

    const onPointerMove = (e) => {
      if (!e) return;
      relPointer(e.clientX, e.clientY);
    };

    const onPointerDown = (e) => {
      state.down = 1;
      state.pinch = 0.0;
      relPointer(e.clientX, e.clientY);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    };

    const onPointerUp = (e) => {
      state.down = 0;
      state.pinch = 0.0;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {}
    };

    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", () => (state.down = 0), { passive: true });

    // Optional audio
    const audio = (() => {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const out = ctx.createGain();
      out.gain.value = 0.0;
      out.connect(ctx.destination);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1400;
      filter.Q.value = 0.9;
      filter.connect(out);

      const oscA = ctx.createOscillator();
      oscA.type = "sine";
      const oscB = ctx.createOscillator();
      oscB.type = "triangle";
      const oscC = ctx.createOscillator();
      oscC.type = "sine";

      const gA = ctx.createGain();
      const gB = ctx.createGain();
      const gC = ctx.createGain();
      gA.gain.value = 0.20;
      gB.gain.value = 0.12;
      gC.gain.value = 0.10;
      oscA.connect(gA).connect(filter);
      oscB.connect(gB).connect(filter);
      oscC.connect(gC).connect(filter);

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.12;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      oscA.start();
      oscB.start();
      oscC.start();
      lfo.start();

      let enabled = false;

      const setEnabled = async (on) => {
        enabled = !!on;
        if (enabled) {
          if (ctx.state !== "running") {
            try {
              await ctx.resume();
            } catch {}
          }
          const now = ctx.currentTime;
          out.gain.cancelScheduledValues(now);
          out.gain.setTargetAtTime(0.16, now, 0.03);
        } else {
          const now = ctx.currentTime;
          out.gain.cancelScheduledValues(now);
          out.gain.setTargetAtTime(0.0, now, 0.03);
        }
      };

      const update = (u, v, downAmount, energy) => {
        if (!enabled) return;
        const now = ctx.currentTime;
        const base = 130 + 110 * (1 - v);
        const spread = 1.0 + 0.9 * energy + 0.8 * downAmount;
        oscA.frequency.setTargetAtTime(base * 1.0, now, 0.02);
        oscB.frequency.setTargetAtTime(base * (1.25 + 0.08 * (u - 0.5)) * spread, now, 0.02);
        oscC.frequency.setTargetAtTime(base * 1.5 * (1.0 + 0.12 * Math.sin((u + v) * Math.PI * 2)), now, 0.02);
        filter.Q.setTargetAtTime(0.8 + 2.1 * energy, now, 0.04);
      };

      return { ctx, setEnabled, update, get enabled() { return enabled; } };
    })();

    if (audio && soundBtn) {
      soundBtn.hidden = false;
      const syncText = () => {
        const on = audio.enabled;
        soundBtn.textContent = on ? "Sound on" : "Sound off";
        soundBtn.setAttribute("aria-pressed", on ? "true" : "false");
      };
      syncText();
      soundBtn.addEventListener(
        "click",
        async () => {
          await audio.setEnabled(!audio.enabled);
          syncText();
          setStatus(audio.enabled ? "Sound enabled." : "Sound disabled.");
          setTimeout(() => setStatus(""), 900);
        },
        { passive: true }
      );
    }

    // Animation
    let raf = 0;
    let last = performance.now();
    const minFrameMs = prefersReducedMotion ? 1000 / 20 : 1000 / 60;
    const animate = (now) => {
      raf = requestAnimationFrame(animate);
      const dt = now - last;
      if (dt < minFrameMs) return;
      last = now;

      resize();
      const rawTime = (now - state.t0) / 1000;
      state.time = rawTime;

      if (state.down) {
        state.pinch = Math.min(1, state.pinch + dt / 650);
      } else {
        state.pinch = Math.max(0, state.pinch - dt / 450);
      }

      gl.uniform1f(uTime, state.time);
      gl.uniform4f(uPointer, state.pointerX, state.pointerY, state.down, state.pinch);

      if (audio) {
        audio.update(state.pointerX, state.pointerY, state.down, state.pinch);
      }

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") stop();
      else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(animate);
      }
    });

    resize();
    raf = requestAnimationFrame(animate);

    gl.getExtension("OES_standard_derivatives");
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
