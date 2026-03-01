(() => {
  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");

  /** @type {WebGLRenderingContext | null} */
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false });

  if (!gl) {
    const fb = document.createElement("div");
    fb.className = "fallback";
    fb.innerHTML =
      "<div><div style='font-size:16px;margin-bottom:10px;'>WebGL not available</div><div>This piece needs WebGL. If you can, enable hardware acceleration or try another browser. The rest of the gallery should still work.</div></div>";
    document.body.appendChild(fb);
    return;
  }

  const VERT = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FRAG = `
    precision highp float;
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_t;
    uniform vec2 u_mouse;
    uniform float u_seed;
    uniform float u_mode;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    vec2 rot(vec2 p, float a) {
      float c = cos(a), s = sin(a);
      return mat2(c, -s, s, c) * p;
    }

    float field(vec2 p, float t, float seed) {
      float v = 0.0;
      float a = 0.6 + 0.25 * sin(seed * 6.2831);
      vec2 q = p;
      for (int i = 0; i < 6; i++) {
        float fi = float(i);
        float h = hash21(vec2(fi, seed));
        vec2 o = vec2(cos(h * 6.2831), sin(h * 6.2831)) * (0.8 + 0.25 * sin(t * 0.3 + fi));
        float r = length(q - o);
        v += a / (0.18 + r * r);
        q = rot(q, 0.35 + 0.07 * sin(t * 0.6 + fi));
        q *= 1.12;
        a *= 0.86;
      }
      return v;
    }

    vec3 palette(float x, float mode) {
      x = clamp(x, 0.0, 1.0);
      vec3 a = vec3(0.05, 0.03, 0.08);
      vec3 b = vec3(0.42, 0.25, 0.65);
      vec3 c = vec3(0.10, 0.55, 0.70);
      vec3 d = vec3(0.95, 0.92, 0.98);

      if (mode < 1.5) return mix(a, b, pow(x, 1.0));
      if (mode < 2.5) return mix(a, c, pow(x, 0.85));
      if (mode < 3.5) return mix(a, d, pow(x, 1.35));
      return mix(b, d, smoothstep(0.0, 1.0, x));
    }

    void main() {
      vec2 res = u_res;
      vec2 uv = v_uv;
      vec2 p = (uv * 2.0 - 1.0);
      p.x *= res.x / max(1.0, res.y);

      vec2 m = (u_mouse * 2.0 - 1.0);
      m.x *= res.x / max(1.0, res.y);

      float t = u_t;
      float seed = u_seed;
      float mode = u_mode;

      float drift = 0.12 * sin(t * 0.14 + seed * 6.2831);
      vec2 q = p + drift * vec2(sin(t * 0.22), cos(t * 0.19));
      q += 0.28 * m;

      float f = field(q, t, seed);
      float g = field(q * 1.35 + 0.12 * rot(m, 0.8), t * 0.8, seed + 0.17);
      float h = field(q * 0.75 - 0.08 * m, t * 1.2, seed + 0.41);

      float x = (0.58 * f + 0.30 * g + 0.22 * h);
      x = 1.0 - exp(-0.9 * x);

      float ring = smoothstep(0.24, 0.0, abs(length(q) - (0.35 + 0.08 * sin(t * 0.5))));
      x = mix(x, 1.0 - x, 0.22 * ring);

      vec3 col = palette(x, mode);

      float vign = smoothstep(1.25, 0.15, length(p));
      col *= 0.75 + 0.25 * vign;

      float grain = hash21(uv * res + t) - 0.5;
      col += 0.04 * grain;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh) || "Shader compile failed";
      gl.deleteShader(sh);
      throw new Error(msg);
    }
    return sh;
  }

  function link(vs, fs) {
    const pr = gl.createProgram();
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      const msg = gl.getProgramInfoLog(pr) || "Program link failed";
      gl.deleteProgram(pr);
      throw new Error(msg);
    }
    return pr;
  }

  let program;
  try {
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    program = link(vs, fs);
  } catch (e) {
    const fb = document.createElement("div");
    fb.className = "fallback";
    fb.innerHTML =
      "<div><div style='font-size:16px;margin-bottom:10px;'>Shader error</div><div>" +
      String(e && e.message ? e.message : e) +
      "</div></div>";
    document.body.appendChild(fb);
    return;
  }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  gl.useProgram(program);

  const aPos = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, "u_res");
  const uT = gl.getUniformLocation(program, "u_t");
  const uMouse = gl.getUniformLocation(program, "u_mouse");
  const uSeed = gl.getUniformLocation(program, "u_seed");
  const uMode = gl.getUniformLocation(program, "u_mode");

  let dpr = 1;
  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, canvas.width, canvas.height);
  }

  const mouse = { x: 0.5, y: 0.5, down: false };
  function setMouse(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / Math.max(1, r.width);
    mouse.y = 1 - (e.clientY - r.top) / Math.max(1, r.height);
  }

  let seed = 0.131;
  let mode = 1;

  function resetSeed() {
    const t = performance.now() * 1e-3;
    seed = (Math.sin(t * 12.9898) * 43758.5453) % 1;
    seed = seed - Math.floor(seed);
  }

  canvas.addEventListener("pointermove", (e) => setMouse(e), { passive: true });
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      setMouse(e);
      mouse.down = true;
      seed = (seed + 0.17 + mouse.x * 0.31 + mouse.y * 0.27) % 1;
    },
    { passive: true },
  );
  canvas.addEventListener(
    "pointerup",
    () => {
      mouse.down = false;
    },
    { passive: true },
  );

  window.addEventListener(
    "keydown",
    (e) => {
      const k = e.key.toLowerCase();
      if (k === "r") resetSeed();
      if (k === "1") mode = 1;
      if (k === "2") mode = 2;
      if (k === "3") mode = 3;
      if (k === "4") mode = 4;
    },
    { passive: true },
  );

  let t0 = performance.now();
  function frame(now) {
    resize();
    const t = (now - t0) * 1e-3;
    gl.uniform1f(uT, t);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.uniform1f(uSeed, seed);
    gl.uniform1f(uMode, mode);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    if (statusEl) {
      const m = mouse.down ? "seeded" : "ready";
      statusEl.textContent = `mode ${mode} · ${m} · seed ${seed.toFixed(3)}`;
    }
    requestAnimationFrame(frame);
  }

  function start() {
    resetSeed();
    resize();
    requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);

  start();
})();
