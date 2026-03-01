(function () {
  'use strict';

  const canvas = document.getElementById('gl');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) {
    document.body.innerHTML = '<p style="padding:40px;font-family:serif;color:#785a41">WebGL is not available.</p>';
    return;
  }

  const ext = gl.getExtension('OES_texture_float');
  const extLinear = gl.getExtension('OES_texture_float_linear');

  // Simulation resolution (lower than display for performance)
  let simW = 256;
  let simH = 256;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;

    const maxDim = 512;
    const aspect = canvas.width / canvas.height;
    if (aspect >= 1) {
      simW = maxDim;
      simH = Math.round(maxDim / aspect);
    } else {
      simH = maxDim;
      simW = Math.round(maxDim * aspect);
    }
  }

  resize();
  window.addEventListener('resize', resize);

  // --- Shaders ---

  const quadVert = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // Gray-Scott reaction-diffusion computation
  const rdFrag = `
    precision highp float;
    varying vec2 v_uv;
    uniform sampler2D u_state;
    uniform vec2 u_texel;
    uniform float u_feed;
    uniform float u_kill;
    uniform float u_dA;
    uniform float u_dB;
    uniform float u_dt;
    uniform vec2 u_seed;
    uniform float u_time;

    void main() {
      vec2 s = texture2D(u_state, v_uv).rg;
      float a = s.r;
      float b = s.g;

      // 5-point Laplacian
      float lA = 0.0;
      float lB = 0.0;
      vec2 dx = vec2(u_texel.x, 0.0);
      vec2 dy = vec2(0.0, u_texel.y);

      vec2 n  = texture2D(u_state, v_uv + dy).rg;
      vec2 sn = texture2D(u_state, v_uv - dy).rg;
      vec2 e  = texture2D(u_state, v_uv + dx).rg;
      vec2 w  = texture2D(u_state, v_uv - dx).rg;

      // Corners for a 9-point stencil (more isotropic)
      vec2 ne = texture2D(u_state, v_uv + dx + dy).rg;
      vec2 nw = texture2D(u_state, v_uv - dx + dy).rg;
      vec2 se = texture2D(u_state, v_uv + dx - dy).rg;
      vec2 sw = texture2D(u_state, v_uv - dx - dy).rg;

      lA = (n.r + sn.r + e.r + w.r) * 0.2 + (ne.r + nw.r + se.r + sw.r) * 0.05 - a;
      lB = (n.g + sn.g + e.g + w.g) * 0.2 + (ne.g + nw.g + se.g + sw.g) * 0.05 - b;

      float abb = a * b * b;
      float da = u_dA * lA - abb + u_feed * (1.0 - a);
      float db = u_dB * lB + abb - (u_kill + u_feed) * b;

      float newA = a + da * u_dt;
      float newB = b + db * u_dt;

      gl_FragColor = vec4(clamp(newA, 0.0, 1.0), clamp(newB, 0.0, 1.0), 0.0, 1.0);
    }
  `;

  // Seed shader: drops a spot of chemical B
  const seedFrag = `
    precision highp float;
    varying vec2 v_uv;
    uniform sampler2D u_state;
    uniform vec2 u_center;
    uniform float u_radius;

    void main() {
      vec2 s = texture2D(u_state, v_uv).rg;
      float d = length(v_uv - u_center);
      if (d < u_radius) {
        float blend = smoothstep(u_radius, u_radius * 0.3, d);
        s.r = mix(s.r, 0.5, blend);
        s.g = mix(s.g, 0.25, blend);
      }
      gl_FragColor = vec4(s, 0.0, 1.0);
    }
  `;

  // Display shader: maps chemicals to warm organic colors
  const displayFrag = `
    precision highp float;
    varying vec2 v_uv;
    uniform sampler2D u_state;
    uniform float u_time;

    vec3 palette(float t) {
      // Warm earth tones: cream -> terracotta -> sage -> ochre
      vec3 c0 = vec3(0.96, 0.92, 0.86);  // warm cream
      vec3 c1 = vec3(0.78, 0.52, 0.38);  // terracotta
      vec3 c2 = vec3(0.62, 0.70, 0.55);  // sage green
      vec3 c3 = vec3(0.85, 0.72, 0.45);  // ochre
      vec3 c4 = vec3(0.55, 0.38, 0.32);  // deep umber

      float s = t * 4.0;
      if (s < 1.0) return mix(c0, c3, s);
      if (s < 2.0) return mix(c3, c1, s - 1.0);
      if (s < 3.0) return mix(c1, c2, s - 2.0);
      return mix(c2, c4, s - 3.0);
    }

    void main() {
      vec2 s = texture2D(u_state, v_uv).rg;
      float a = s.r;
      float b = s.g;

      // The interesting visual is in chemical B concentration
      float v = b * 2.5;

      // Subtle time-varying hue shift
      float shift = sin(u_time * 0.02) * 0.05;
      vec3 col = palette(clamp(v + shift, 0.0, 1.0));

      // Add subtle paper texture via procedural noise
      float grain = fract(sin(dot(v_uv * 800.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (grain - 0.5) * 0.015;

      // Soft vignette
      float vig = 1.0 - 0.15 * length((v_uv - 0.5) * 1.4);
      col *= vig;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // --- GL helpers ---

  function compileShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function makeProgram(vSrc, fSrc) {
    const vs = compileShader(gl.VERTEX_SHADER, vSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  function getUniforms(prog, names) {
    const u = {};
    for (const n of names) {
      u[n] = gl.getUniformLocation(prog, n);
    }
    return u;
  }

  // Fullscreen quad
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  function bindQuad(prog) {
    const a = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(a);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  }

  // --- Textures and Framebuffers ---

  function createTex(w, h, data) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const type = ext ? gl.FLOAT : gl.UNSIGNED_BYTE;
    const pixels = data || null;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, type, pixels);

    const filter = extLinear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
  }

  function createFBO(tex) {
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return fbo;
  }

  // Initial state: chemical A=1 everywhere, B=0
  function initState(w, h) {
    const size = w * h * 4;
    const data = new Float32Array(size);
    for (let i = 0; i < w * h; i++) {
      data[i * 4 + 0] = 1.0; // A
      data[i * 4 + 1] = 0.0; // B
      data[i * 4 + 2] = 0.0;
      data[i * 4 + 3] = 1.0;
    }
    return data;
  }

  // --- Programs ---

  const rdProg = makeProgram(quadVert, rdFrag);
  const rdUni = getUniforms(rdProg, ['u_state', 'u_texel', 'u_feed', 'u_kill', 'u_dA', 'u_dB', 'u_dt', 'u_seed', 'u_time']);

  const seedProg = makeProgram(quadVert, seedFrag);
  const seedUni = getUniforms(seedProg, ['u_state', 'u_center', 'u_radius']);

  const displayProg = makeProgram(quadVert, displayFrag);
  const displayUni = getUniforms(displayProg, ['u_state', 'u_time']);

  // --- State buffers (ping-pong) ---

  let texA, texB, fboA, fboB;
  let currentSimW = 0, currentSimH = 0;

  function initBuffers() {
    if (texA) { gl.deleteTexture(texA); gl.deleteTexture(texB); gl.deleteFramebuffer(fboA); gl.deleteFramebuffer(fboB); }

    const data = initState(simW, simH);
    texA = createTex(simW, simH, data);
    fboA = createFBO(texA);
    texB = createTex(simW, simH, data);
    fboB = createFBO(texB);

    currentSimW = simW;
    currentSimH = simH;
    seeded = false;
    seedTimer = 0;
  }

  initBuffers();

  // --- Simulation parameters ---
  // Gray-Scott parameters that produce coral/organic patterns
  const params = {
    feed: 0.037,
    kill: 0.06,
    dA: 1.0,
    dB: 0.5,
    dt: 1.0,
    stepsPerFrame: 8
  };

  // Slowly evolve parameters over time for visual variety
  let paramPhase = Math.random() * Math.PI * 2;

  // Presets that produce distinct pattern families
  const presets = [
    { feed: 0.037, kill: 0.06 },   // spots
    { feed: 0.03, kill: 0.062 },    // stripes/mazes
    { feed: 0.025, kill: 0.06 },    // pulsating blobs
    { feed: 0.04, kill: 0.062 },    // mitosis
    { feed: 0.012, kill: 0.05 },    // wandering spots
    { feed: 0.035, kill: 0.065 },   // coral
  ];

  let currentPreset = Math.floor(Math.random() * presets.length);
  let targetPreset = currentPreset;
  let presetBlend = 1.0;
  let presetTimer = 0;
  const presetInterval = 25; // seconds between preset changes

  function lerpParam(a, b, t) {
    return a + (b - a) * t;
  }

  function getCurrentParams() {
    const src = presets[currentPreset];
    const dst = presets[targetPreset];
    const t = smoothstep(0, 1, presetBlend);
    return {
      feed: lerpParam(src.feed, dst.feed, t),
      kill: lerpParam(src.kill, dst.kill, t)
    };
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  // --- Seeding ---

  let seeded = false;
  let seedTimer = 0;
  let seedCount = 0;

  function dropSeed(cx, cy, r) {
    gl.useProgram(seedProg);
    bindQuad(seedProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.uniform1i(seedUni.u_state, 0);
    gl.uniform2f(seedUni.u_center, cx, cy);
    gl.uniform1f(seedUni.u_radius, r);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
    gl.viewport(0, 0, currentSimW, currentSimH);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Swap
    [texA, texB] = [texB, texA];
    [fboA, fboB] = [fboB, fboA];
  }

  // --- Mouse/touch interaction ---

  let pointer = null;

  function getUV(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) / rect.width,
      y: 1.0 - (clientY - rect.top) / rect.height
    };
  }

  canvas.addEventListener('mousedown', function (e) { pointer = getUV(e); });
  canvas.addEventListener('mousemove', function (e) { if (e.buttons) pointer = getUV(e); });
  canvas.addEventListener('mouseup', function () { pointer = null; });
  canvas.addEventListener('touchstart', function (e) { e.preventDefault(); pointer = getUV(e); }, { passive: false });
  canvas.addEventListener('touchmove', function (e) { e.preventDefault(); pointer = getUV(e); }, { passive: false });
  canvas.addEventListener('touchend', function () { pointer = null; });

  // --- Main loop ---

  let time = 0;
  let lastTime = 0;

  function frame(timestamp) {
    requestAnimationFrame(frame);

    const dt = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.05) : 0.016;
    lastTime = timestamp;
    time += dt;

    // Handle resize
    if (simW !== currentSimW || simH !== currentSimH) {
      initBuffers();
    }

    // Preset transitions
    presetTimer += dt;
    if (presetTimer > presetInterval && presetBlend >= 1.0) {
      presetTimer = 0;
      currentPreset = targetPreset;
      let next;
      do { next = Math.floor(Math.random() * presets.length); } while (next === currentPreset && presets.length > 1);
      targetPreset = next;
      presetBlend = 0;
    }
    if (presetBlend < 1.0) {
      presetBlend += dt * 0.08; // ~12 seconds to transition
      if (presetBlend > 1.0) presetBlend = 1.0;
    }

    // Auto-seed at start and periodically
    seedTimer += dt;
    if (!seeded && seedTimer > 0.5) {
      const count = 5 + Math.floor(Math.random() * 6);
      for (let i = 0; i < count; i++) {
        dropSeed(
          0.2 + Math.random() * 0.6,
          0.2 + Math.random() * 0.6,
          0.01 + Math.random() * 0.03
        );
      }
      seeded = true;
      seedCount++;
    }

    // Periodic re-seeding for variety
    if (seeded && seedTimer > 15 + Math.random() * 10) {
      seedTimer = 1; // reset but don't trigger the initial seed logic
      dropSeed(
        0.15 + Math.random() * 0.7,
        0.15 + Math.random() * 0.7,
        0.005 + Math.random() * 0.02
      );
    }

    // Pointer seeding
    if (pointer) {
      dropSeed(pointer.x, pointer.y, 0.015);
    }

    // RD simulation steps
    const p = getCurrentParams();
    gl.useProgram(rdProg);
    bindQuad(rdProg);
    gl.uniform2f(rdUni.u_texel, 1.0 / currentSimW, 1.0 / currentSimH);
    gl.uniform1f(rdUni.u_feed, p.feed);
    gl.uniform1f(rdUni.u_kill, p.kill);
    gl.uniform1f(rdUni.u_dA, params.dA);
    gl.uniform1f(rdUni.u_dB, params.dB);
    gl.uniform1f(rdUni.u_dt, params.dt);
    gl.uniform2f(rdUni.u_seed, Math.random(), Math.random());
    gl.uniform1f(rdUni.u_time, time);
    gl.viewport(0, 0, currentSimW, currentSimH);

    for (let i = 0; i < params.stepsPerFrame; i++) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.uniform1i(rdUni.u_state, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      [texA, texB] = [texB, texA];
      [fboA, fboB] = [fboB, fboA];
    }

    // Display
    gl.useProgram(displayProg);
    bindQuad(displayProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.uniform1i(displayUni.u_state, 0);
    gl.uniform1f(displayUni.u_time, time);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  requestAnimationFrame(frame);
})();
