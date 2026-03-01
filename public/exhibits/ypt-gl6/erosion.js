(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ageEl = document.getElementById('age');
  const hintEl = document.getElementById('hint');

  // Simulation grid size (power of 2 for texture compatibility)
  const N = 512;

  // GL setup
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) {
    document.body.innerHTML = '<p style="color:#888;padding:40px;">WebGL 2 not available.</p>';
    return;
  }

  // Resize
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // Compile shader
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

  function createProgram(vSrc, fSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl.VERTEX_SHADER, vSrc));
    gl.attachShader(p, compileShader(gl.FRAGMENT_SHADER, fSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  // Fullscreen quad
  const quadVerts = new Float32Array([-1,-1, 1,-1, -1,1, 1,1]);
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);

  function drawQuad(program) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    const loc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Create float texture
  function createTex(w, h, data) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function createFBO(tex) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return fb;
  }

  // Check float texture support
  const extColor = gl.getExtension('EXT_color_buffer_float');
  if (!extColor) {
    document.body.innerHTML = '<p style="color:#888;padding:40px;">Float framebuffer not supported.</p>';
    return;
  }

  // ============================================================
  // Vertex shader (shared)
  // ============================================================
  const vsQuad = `#version 300 es
    in vec2 a_pos;
    out vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // ============================================================
  // Initial terrain generation (fractal noise)
  // ============================================================
  const fsInit = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 outColor;
    uniform float u_seed;

    // Simplex-like hash
    vec2 hash(vec2 p) {
      p = vec2(dot(p, vec2(127.1 + u_seed, 311.7)),
               dot(p, vec2(269.5, 183.3 + u_seed)));
      return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(dot(hash(i + vec2(0,0)), f - vec2(0,0)),
            dot(hash(i + vec2(1,0)), f - vec2(1,0)), u.x),
        mix(dot(hash(i + vec2(0,1)), f - vec2(0,1)),
            dot(hash(i + vec2(1,1)), f - vec2(1,1)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
      for (int i = 0; i < 8; i++) {
        v += a * noise(p);
        p = rot * p * 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 p = v_uv * 6.0;
      float h = fbm(p) * 0.5 + 0.5;

      // Ridge-like features
      float ridge = 1.0 - abs(noise(p * 1.5 + 10.0));
      ridge = ridge * ridge;
      h = mix(h, ridge, 0.35);

      // Plateau effect
      h = smoothstep(0.05, 0.95, h);

      // Gentle border falloff so edges don't create cliffs
      vec2 d = abs(v_uv - 0.5) * 2.0;
      float border = 1.0 - smoothstep(0.7, 1.0, max(d.x, d.y));
      h *= border;

      // r = height, g = water level, b = sediment, a = hardness
      float hardness = 0.3 + 0.7 * smoothstep(0.3, 0.8, h);
      outColor = vec4(h, 0.0, 0.0, hardness);
    }
  `;

  // ============================================================
  // Hydraulic erosion step
  // ============================================================
  const fsErode = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 outColor;
    uniform sampler2D u_terrain;
    uniform float u_dt;
    uniform float u_rain;
    uniform vec2 u_rainPos;
    uniform float u_rainActive;
    uniform float u_texel; // 1.0 / N

    void main() {
      vec4 c = texture(u_terrain, v_uv);
      float h = c.r;   // terrain height
      float w = c.g;   // water
      float s = c.b;   // sediment
      float hard = c.a; // hardness

      // Sample neighbors
      float hL = texture(u_terrain, v_uv + vec2(-u_texel, 0.0)).r;
      float hR = texture(u_terrain, v_uv + vec2( u_texel, 0.0)).r;
      float hD = texture(u_terrain, v_uv + vec2(0.0, -u_texel)).r;
      float hU = texture(u_terrain, v_uv + vec2(0.0,  u_texel)).r;

      float wL = texture(u_terrain, v_uv + vec2(-u_texel, 0.0)).g;
      float wR = texture(u_terrain, v_uv + vec2( u_texel, 0.0)).g;
      float wD = texture(u_terrain, v_uv + vec2(0.0, -u_texel)).g;
      float wU = texture(u_terrain, v_uv + vec2(0.0,  u_texel)).g;

      // Total height (terrain + water)
      float total = h + w;
      float tL = hL + wL;
      float tR = hR + wR;
      float tD = hD + wD;
      float tU = hU + wU;

      // Rainfall (uniform + localized click)
      float rain = u_rain * 0.0004;
      if (u_rainActive > 0.5) {
        float dist = length(v_uv - u_rainPos);
        rain += 0.008 * exp(-dist * dist * 80.0);
      }
      w += rain;

      // Water flow: move water downhill
      float flowOut = 0.0;
      float dL = max(0.0, total - tL);
      float dR = max(0.0, total - tR);
      float dD = max(0.0, total - tD);
      float dU = max(0.0, total - tU);
      float dTotal = dL + dR + dD + dU;

      if (dTotal > 0.0) {
        flowOut = min(w, dTotal * 0.25);
        w -= flowOut;

        // Receive water from neighbors (symmetric approximation)
        float inFlow = 0.0;
        float nTotalL = tL;
        float nDiffL = max(0.0, nTotalL - total);
        float nTotalR = tR;
        float nDiffR = max(0.0, nTotalR - total);
        float nTotalD = tD;
        float nDiffD = max(0.0, nTotalD - total);
        float nTotalU = tU;
        float nDiffU = max(0.0, nTotalU - total);

        inFlow = (nDiffL + nDiffR + nDiffD + nDiffU) * 0.06;
        w += inFlow;
      }

      // Erosion: faster water = more erosion
      float velocity = dTotal;
      float erosionRate = 0.012 * velocity / (hard * 1.5 + 0.5);
      float capacity = velocity * 0.5 + 0.001;

      if (s < capacity) {
        float erode = min(erosionRate, capacity - s);
        erode = min(erode, h);
        h -= erode;
        s += erode;
      } else {
        // Deposit
        float deposit = (s - capacity) * 0.02;
        h += deposit;
        s -= deposit;
      }

      // Thermal erosion: flatten steep slopes
      float laplacian = (hL + hR + hD + hU) - 4.0 * h;
      float thermalRate = 0.003;
      h += laplacian * thermalRate;

      // Evaporation
      w *= 0.997;

      // Sediment transport (diffuse slightly)
      s *= 0.995;

      // Clamp
      h = max(0.0, h);
      w = max(0.0, w);
      s = max(0.0, min(s, 1.0));
      hard = max(0.1, hard - 0.0001 * velocity);

      outColor = vec4(h, w, s, hard);
    }
  `;

  // ============================================================
  // Render terrain to screen
  // ============================================================
  const fsRender = `#version 300 es
    precision highp float;
    in vec2 v_uv;
    out vec4 outColor;
    uniform sampler2D u_terrain;
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_texel;

    vec3 getTerrainColor(float h, float w, float s) {
      // Deep rock
      vec3 rock = vec3(0.22, 0.20, 0.18);
      // Mid earth
      vec3 earth = vec3(0.45, 0.38, 0.28);
      // Sediment-rich lowland
      vec3 silt = vec3(0.55, 0.50, 0.38);
      // Green valleys
      vec3 green = vec3(0.28, 0.38, 0.22);
      // Snow caps
      vec3 snow = vec3(0.85, 0.83, 0.80);

      vec3 col = rock;
      col = mix(col, earth, smoothstep(0.15, 0.35, h));
      col = mix(col, green, smoothstep(0.2, 0.4, h) * (1.0 - smoothstep(0.5, 0.7, h)));
      col = mix(col, silt, smoothstep(0.0, 0.15, s));
      col = mix(col, snow, smoothstep(0.7, 0.85, h));

      // Water tint
      vec3 waterCol = vec3(0.15, 0.22, 0.35);
      vec3 waterShallow = vec3(0.25, 0.35, 0.42);
      vec3 wc = mix(waterShallow, waterCol, smoothstep(0.0, 0.02, w));
      col = mix(col, wc, smoothstep(0.001, 0.01, w));

      return col;
    }

    void main() {
      vec4 c = texture(u_terrain, v_uv);
      float h = c.r;
      float w = c.g;
      float s = c.b;

      // Normal from heightmap for lighting
      float hL = texture(u_terrain, v_uv + vec2(-u_texel, 0.0)).r;
      float hR = texture(u_terrain, v_uv + vec2( u_texel, 0.0)).r;
      float hD = texture(u_terrain, v_uv + vec2(0.0, -u_texel)).r;
      float hU = texture(u_terrain, v_uv + vec2(0.0,  u_texel)).r;

      vec3 normal = normalize(vec3(
        (hL - hR) * 8.0,
        (hD - hU) * 8.0,
        1.0
      ));

      // Slowly rotating light
      float angle = u_time * 0.03;
      vec3 lightDir = normalize(vec3(cos(angle) * 0.6, sin(angle) * 0.4, 1.0));
      float diff = max(dot(normal, lightDir), 0.0);
      float ambient = 0.3;
      float light = ambient + diff * 0.7;

      vec3 col = getTerrainColor(h, w, s) * light;

      // Specular on water
      if (w > 0.002) {
        vec3 waterNormal = normalize(vec3(
          (texture(u_terrain, v_uv + vec2(-u_texel, 0.0)).g -
           texture(u_terrain, v_uv + vec2( u_texel, 0.0)).g) * 4.0,
          (texture(u_terrain, v_uv + vec2(0.0, -u_texel)).g -
           texture(u_terrain, v_uv + vec2(0.0,  u_texel)).g) * 4.0,
          1.0
        ));
        waterNormal = normalize(waterNormal);
        vec3 viewDir = vec3(0.0, 0.0, 1.0);
        vec3 halfDir = normalize(lightDir + viewDir);
        float spec = pow(max(dot(waterNormal, halfDir), 0.0), 40.0);
        col += vec3(0.4, 0.45, 0.5) * spec * smoothstep(0.002, 0.015, w);
      }

      // Subtle vignette
      vec2 vig = v_uv * (1.0 - v_uv);
      float vigFactor = pow(vig.x * vig.y * 15.0, 0.3);
      col *= vigFactor;

      // Gamma
      col = pow(col, vec3(1.0 / 2.2));

      outColor = vec4(col, 1.0);
    }
  `;

  // ============================================================
  // Build programs
  // ============================================================
  const initProg = createProgram(vsQuad, fsInit);
  const erodeProg = createProgram(vsQuad, fsErode);
  const renderProg = createProgram(vsQuad, fsRender);

  // ============================================================
  // Create ping-pong textures and FBOs
  // ============================================================
  const texA = createTex(N, N, null);
  const texB = createTex(N, N, null);
  const fboA = createFBO(texA);
  const fboB = createFBO(texB);

  let currentTex = texA;
  let currentFBO = fboA;
  let nextTex = texB;
  let nextFBO = fboB;

  function swap() {
    const tmpTex = currentTex;
    const tmpFBO = currentFBO;
    currentTex = nextTex;
    currentFBO = nextFBO;
    nextTex = tmpTex;
    nextFBO = tmpFBO;
  }

  // ============================================================
  // Initialize terrain
  // ============================================================
  gl.bindFramebuffer(gl.FRAMEBUFFER, currentFBO);
  gl.viewport(0, 0, N, N);
  gl.useProgram(initProg);
  gl.uniform1f(gl.getUniformLocation(initProg, 'u_seed'), Math.random() * 100.0);
  drawQuad(initProg);

  // ============================================================
  // State
  // ============================================================
  let simulationAge = 0; // in "years"
  const yearsPerStep = 500;
  let mouseDown = false;
  let mouseX = 0.5;
  let mouseY = 0.5;
  let stepsPerFrame = 4;
  let frameCount = 0;
  let startTime = performance.now();

  // Mouse/touch handlers
  function getUV(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    mouseX = (clientX - rect.left) / rect.width;
    mouseY = 1.0 - (clientY - rect.top) / rect.height;
  }

  canvas.addEventListener('mousedown', (e) => { mouseDown = true; getUV(e); });
  canvas.addEventListener('mousemove', (e) => { if (mouseDown) getUV(e); });
  canvas.addEventListener('mouseup', () => { mouseDown = false; });
  canvas.addEventListener('mouseleave', () => { mouseDown = false; });
  canvas.addEventListener('touchstart', (e) => { mouseDown = true; getUV(e); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { getUV(e); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchend', () => { mouseDown = false; });

  // Format age nicely
  function formatAge(years) {
    if (years < 1000) return years + ' years';
    if (years < 1000000) return (years / 1000).toFixed(1) + ' thousand years';
    if (years < 1000000000) return (years / 1000000).toFixed(2) + ' million years';
    return (years / 1000000000).toFixed(2) + ' billion years';
  }

  // Fade in hint then fade out
  let hintVisible = true;
  setTimeout(() => {
    hintEl.style.transition = 'opacity 2s';
    hintEl.style.opacity = '0';
    hintVisible = false;
  }, 5000);

  // ============================================================
  // Render loop
  // ============================================================
  function frame() {
    const time = (performance.now() - startTime) * 0.001;

    // Run erosion steps
    for (let i = 0; i < stepsPerFrame; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, nextFBO);
      gl.viewport(0, 0, N, N);
      gl.useProgram(erodeProg);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, currentTex);
      gl.uniform1i(gl.getUniformLocation(erodeProg, 'u_terrain'), 0);
      gl.uniform1f(gl.getUniformLocation(erodeProg, 'u_dt'), 1.0);
      gl.uniform1f(gl.getUniformLocation(erodeProg, 'u_rain'), 1.0);
      gl.uniform2f(gl.getUniformLocation(erodeProg, 'u_rainPos'), mouseX, mouseY);
      gl.uniform1f(gl.getUniformLocation(erodeProg, 'u_rainActive'), mouseDown ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(erodeProg, 'u_texel'), 1.0 / N);

      drawQuad(erodeProg);
      swap();

      simulationAge += yearsPerStep;
    }

    // Render to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(renderProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, currentTex);
    gl.uniform1i(gl.getUniformLocation(renderProg, 'u_terrain'), 0);
    gl.uniform2f(gl.getUniformLocation(renderProg, 'u_resolution'), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(renderProg, 'u_time'), time);
    gl.uniform1f(gl.getUniformLocation(renderProg, 'u_texel'), 1.0 / N);

    drawQuad(renderProg);

    // Update age display
    frameCount++;
    if (frameCount % 10 === 0) {
      ageEl.textContent = formatAge(simulationAge);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
