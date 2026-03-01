(() => {
  const canvas = document.getElementById("gl");
  const fallback = document.getElementById("fallback");
  const soundBtn = document.getElementById("soundBtn");
  const resetBtn = document.getElementById("resetBtn");
  const statusEl = document.getElementById("status");

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const nowSec = () => performance.now() / 1000;

  const makeSeed = () => {
    const a = crypto.getRandomValues(new Uint32Array(2));
    return ((a[0] ^ (a[1] << 1)) >>> 0) / 4294967295;
  };

  const seedKey = "1od-yb6:seed";
  let seed = Number(sessionStorage.getItem(seedKey));
  if (!Number.isFinite(seed) || seed <= 0 || seed >= 1) {
    seed = makeSeed();
    sessionStorage.setItem(seedKey, String(seed));
  }

  const pointer = {
    x: 0,
    y: 0,
    down: 0,
    moved: false,
    t: 0,
  };

  function setStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg || "";
  }

  function showFallback(message) {
    if (canvas) canvas.style.display = "none";
    if (fallback) {
      fallback.hidden = false;
      fallback.setAttribute("aria-hidden", "false");
    }
    setStatus(message || "WebGL unavailable, fallback active.");
  }

  function pointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const cx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const cy = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    pointer.x = cx;
    pointer.y = cy;
    pointer.moved = true;
    pointer.t = nowSec();
  }

  function attachPointer() {
    const onMove = (e) => pointerFromEvent(e);
    const onDown = (e) => {
      pointerFromEvent(e);
      pointer.down = 1;
    };
    const onUp = () => {
      pointer.down = 0;
    };

    canvas.addEventListener("pointermove", onMove, { passive: true });
    canvas.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    canvas.addEventListener("pointerleave", onUp, { passive: true });
  }

  const gl2 = canvas.getContext("webgl2", { antialias: false, alpha: true, depth: false, stencil: false });
  const gl = gl2 || canvas.getContext("webgl", { antialias: false, alpha: true, depth: false, stencil: false });

  if (!gl) {
    showFallback("WebGL did not start here, fallback active.");
    return;
  }

  attachPointer();

  const isWebGL2 = !!gl2;
  const VERT = isWebGL2
    ? `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`
    : `
precision highp float;
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const FRAG = isWebGL2
    ? `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_pointer;
uniform float u_seed;
uniform float u_motion;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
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
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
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
    v += a * noise(p);
    p = m * p + 0.07;
    a *= 0.55;
  }
  return v;
}

vec3 palette(float t) {
  vec3 a = vec3(0.965, 0.940, 0.890);
  vec3 b = vec3(0.110, 0.155, 0.200);
  vec3 c = vec3(0.55, 0.40, 0.30);
  vec3 d = vec3(0.85, 0.70, 0.55);
  vec3 col = a + 0.16 * cos(6.28318 * (c * t + d));
  col = mix(col, vec3(0.93, 0.96, 0.99), 0.25 * smoothstep(0.35, 0.95, t));
  col = mix(col, vec3(0.98, 0.91, 0.92), 0.18 * smoothstep(0.75, 1.0, t));
  return mix(col, a, 0.15);
}

void main() {
  vec2 frag = v_uv * u_res;
  vec2 p = (frag - 0.5 * u_res) / max(1.0, min(u_res.x, u_res.y));

  vec2 q = p;
  float t = u_time * (0.22 + 0.20 * u_motion);

  vec2 pp = u_pointer.xy * 2.0 - 1.0;
  float pr = length(p - pp);
  float push = (0.18 + 0.28 * u_pointer.z) * exp(-6.0 * pr);
  q += push * vec2(-(p.y - pp.y), (p.x - pp.x));

  float s = 10.0 * u_seed;
  vec2 w = vec2(
    fbm(q * 2.1 + vec2(0.0, t) + s),
    fbm(q * 2.1 + vec2(t, 0.0) - s)
  );
  q += (w - 0.5) * (0.44 + 0.22 * u_motion);

  float field = fbm(q * 3.2 + s);

  float bands = mix(10.0, 16.0, smoothstep(0.0, 1.0, u_motion));
  float k = field * bands;
  float ridge = abs(fract(k) - 0.5);
  float lines = 1.0 - smoothstep(0.12, 0.46, ridge);

  float soft = smoothstep(0.0, 1.0, field);
  vec3 base = palette(soft);

  float vign = smoothstep(1.05, 0.15, length(p));
  vec3 ink = vec3(0.11, 0.16, 0.20);
  vec3 accent = vec3(0.30, 0.54, 0.70);
  vec3 blush = vec3(0.78, 0.45, 0.55);

  float bias = 0.5 + 0.5 * sin(6.28318 * (field + 0.17 * u_seed + 0.06 * t));
  vec3 lineCol = mix(accent, blush, bias);
  vec3 col = base;
  col = mix(col, mix(ink, lineCol, 0.55), 0.28 * lines);
  col += 0.06 * lines * vec3(1.0, 1.0, 1.0);

  float paper = fbm(p * 32.0 + s * 2.0);
  float grain = (paper - 0.5) * 0.035;
  col += grain;

  col = mix(vec3(0.965, 0.940, 0.890), col, 0.94);
  col = mix(col, col * (0.985 + 0.02 * vign), 1.0);
  col = clamp(col, 0.0, 1.0);

  float alpha = 1.0;
  outColor = vec4(col, alpha);
}`
    : `
precision highp float;
varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_pointer;
uniform float u_seed;
uniform float u_motion;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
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
    v += a * noise(p);
    p = m * p + 0.07;
    a *= 0.55;
  }
  return v;
}

vec3 palette(float t) {
  vec3 a = vec3(0.965, 0.940, 0.890);
  vec3 c = vec3(0.55, 0.40, 0.30);
  vec3 d = vec3(0.85, 0.70, 0.55);
  vec3 col = a + 0.16 * cos(6.28318 * (c * t + d));
  col = mix(col, vec3(0.93, 0.96, 0.99), 0.25 * smoothstep(0.35, 0.95, t));
  col = mix(col, vec3(0.98, 0.91, 0.92), 0.18 * smoothstep(0.75, 1.0, t));
  return mix(col, a, 0.15);
}

void main() {
  vec2 frag = v_uv * u_res;
  vec2 p = (frag - 0.5 * u_res) / max(1.0, min(u_res.x, u_res.y));

  vec2 q = p;
  float t = u_time * (0.22 + 0.20 * u_motion);

  vec2 pp = u_pointer.xy * 2.0 - 1.0;
  float pr = length(p - pp);
  float push = (0.18 + 0.28 * u_pointer.z) * exp(-6.0 * pr);
  q += push * vec2(-(p.y - pp.y), (p.x - pp.x));

  float s = 10.0 * u_seed;
  vec2 w = vec2(
    fbm(q * 2.1 + vec2(0.0, t) + s),
    fbm(q * 2.1 + vec2(t, 0.0) - s)
  );
  q += (w - 0.5) * (0.44 + 0.22 * u_motion);

  float field = fbm(q * 3.2 + s);

  float bands = mix(10.0, 16.0, smoothstep(0.0, 1.0, u_motion));
  float k = field * bands;
  float ridge = abs(fract(k) - 0.5);
  float lines = 1.0 - smoothstep(0.12, 0.46, ridge);

  float soft = smoothstep(0.0, 1.0, field);
  vec3 base = palette(soft);

  float vign = smoothstep(1.05, 0.15, length(p));
  vec3 ink = vec3(0.11, 0.16, 0.20);
  vec3 accent = vec3(0.30, 0.54, 0.70);
  vec3 blush = vec3(0.78, 0.45, 0.55);

  float bias = 0.5 + 0.5 * sin(6.28318 * (field + 0.17 * u_seed + 0.06 * t));
  vec3 lineCol = mix(accent, blush, bias);
  vec3 col = base;
  col = mix(col, mix(ink, lineCol, 0.55), 0.28 * lines);
  col += 0.06 * lines * vec3(1.0);

  float paper = fbm(p * 32.0 + s * 2.0);
  float grain = (paper - 0.5) * 0.035;
  col += grain;

  col = mix(vec3(0.965, 0.940, 0.890), col, 0.94);
  col = mix(col, col * (0.985 + 0.02 * vign), 1.0);
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;

  function compile(type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh) || "Unknown shader error";
      gl.deleteShader(sh);
      throw new Error(info);
    }
    return sh;
  }

  function link(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(p) || "Unknown link error";
      gl.deleteProgram(p);
      throw new Error(info);
    }
    return p;
  }

  let program;
  try {
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    program = link(vs, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  } catch (err) {
    showFallback("Shader failed to compile, fallback active.");
    return;
  }

  gl.useProgram(program);

  const posLoc = isWebGL2 ? gl.getAttribLocation(program, "a_pos") : gl.getAttribLocation(program, "a_pos");
  const uRes = gl.getUniformLocation(program, "u_res");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uPointer = gl.getUniformLocation(program, "u_pointer");
  const uSeed = gl.getUniformLocation(program, "u_seed");
  const uMotion = gl.getUniformLocation(program, "u_motion");

  const vao = isWebGL2 ? gl.createVertexArray() : null;
  if (vao) gl.bindVertexArray(vao);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);

  const tri = new Float32Array([
    -1, -1,
    3, -1,
    -1, 3,
  ]);
  gl.bufferData(gl.ARRAY_BUFFER, tri, gl.STATIC_DRAW);

  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  if (vao) gl.bindVertexArray(null);

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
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

  // Web Audio (optional)
  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;

    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = "lowpass";
    filter.frequency.value = 500;
    filter.Q.value = 0.6;

    osc.type = "sine";
    osc.frequency.value = 132;

    gain.gain.value = 0.0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    audio = { ctx, osc, gain, filter, on: false };
    return audio;
  }

  function setSound(on) {
    const a = ensureAudio();
    if (!a) {
      setStatus("Audio is not supported here.");
      return;
    }
    a.on = !!on;
    soundBtn.setAttribute("aria-pressed", a.on ? "true" : "false");
    soundBtn.textContent = a.on ? "Sound: on" : "Sound: off";
    const tgt = a.on ? 0.04 : 0.0;
    const t = a.ctx.currentTime;
    a.gain.gain.cancelScheduledValues(t);
    a.gain.gain.setValueAtTime(a.gain.gain.value, t);
    a.gain.gain.linearRampToValueAtTime(tgt, t + 0.18);
  }

  soundBtn?.addEventListener("click", async () => {
    const a = ensureAudio();
    if (!a) return;
    if (a.ctx.state !== "running") {
      try {
        await a.ctx.resume();
      } catch {
        setStatus("Could not start audio.");
        return;
      }
    }
    setSound(!a.on);
  });

  resetBtn?.addEventListener("click", () => {
    seed = makeSeed();
    sessionStorage.setItem(seedKey, String(seed));
    setStatus("Reseeded.");
  });

  setStatus(isWebGL2 ? "WebGL2 active." : "WebGL active.");

  const t0 = nowSec();
  let last = t0;

  function frame() {
    resize();

    const t = nowSec();
    const dt = Math.min(0.05, t - last);
    last = t;

    const motion = prefersReducedMotion ? 0.0 : 1.0;
    const time = prefersReducedMotion ? 0.0 : (t - t0);

    const idle = pointer.moved ? Math.max(0, t - pointer.t) : 999;
    const down = pointer.down * (idle < 8 ? 1 : 0.5);
    const px = pointer.moved ? pointer.x : 0.5 + 0.08 * Math.sin(0.25 * t);
    const py = pointer.moved ? pointer.y : 0.5 + 0.06 * Math.cos(0.22 * t);

    if (vao) gl.bindVertexArray(vao);
    gl.useProgram(program);

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, time);
    gl.uniform3f(uPointer, px, py, down);
    gl.uniform1f(uSeed, seed);
    gl.uniform1f(uMotion, motion);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (vao) gl.bindVertexArray(null);

    if (audio?.on) {
      const a = audio;
      const cx = px * 2 - 1;
      const cy = py * 2 - 1;
      const base = 110 + 70 * (1 - Math.abs(cy));
      const bend = 60 * Math.sin((cx + time * 0.18) * Math.PI);
      const freq = clamp(base + bend + 35 * down, 60, 360);
      const cutoff = clamp(280 + 1200 * (0.15 + 0.85 * (1 - Math.abs(cx))) + 800 * down, 250, 2200);

      const at = a.ctx.currentTime;
      a.osc.frequency.setTargetAtTime(freq, at, 0.02 + 0.08 * dt);
      a.filter.frequency.setTargetAtTime(cutoff, at, 0.02 + 0.08 * dt);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
