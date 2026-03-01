(function () {
  'use strict';

  const canvas = document.getElementById('gl');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) {
    document.body.style.display = 'flex';
    document.body.style.alignItems = 'center';
    document.body.style.justifyContent = 'center';
    document.body.style.fontFamily = 'Georgia, serif';
    document.body.style.color = '#785a3c';
    document.body.innerHTML = '<p>WebGL is required for this exhibit.</p>';
    return;
  }

  // --- Shaders ---

  const VERT = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // Simulation shader: evolves the erosion state in a feedback loop
  const SIM_FRAG = `
    precision highp float;
    varying vec2 v_uv;
    uniform sampler2D u_state;
    uniform float u_time;
    uniform float u_dt;
    uniform vec2 u_resolution;
    uniform vec4 u_touches[8];
    uniform int u_touchCount;

    // Simplex-style noise
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289v2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289((34.0 * x + 1.0) * x); }

    float snoise(vec2 v) {
      const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                         -0.577350269189626, 0.024390243902439);
      vec2 i = floor(v + dot(v, C.yy));
      vec2 x0 = v - i + dot(i, C.xx);
      vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;
      i = mod289v2(i);
      vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
      vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
      m = m * m;
      m = m * m;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
      vec3 g;
      g.x = a0.x * x0.x + h.x * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      vec2 shift = vec2(100.0);
      mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
      for (int i = 0; i < 5; i++) {
        v += a * snoise(p);
        p = rot * p * 2.0 + shift;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 px = 1.0 / u_resolution;
      vec4 state = texture2D(u_state, v_uv);

      // state.r = erosion depth (0 = surface, 1 = fully eroded)
      // state.g = sediment velocity / flow
      // state.b = moisture
      // state.a = stratum marker

      // Natural slow erosion from rain
      float wind = snoise(v_uv * 3.0 + u_time * 0.02) * 0.5 + 0.5;
      float rain = smoothstep(0.4, 0.8, wind) * 0.0003;

      // Sample neighbors for flow simulation
      float eL = texture2D(u_state, v_uv + vec2(-px.x, 0.0)).r;
      float eR = texture2D(u_state, v_uv + vec2(px.x, 0.0)).r;
      float eU = texture2D(u_state, v_uv + vec2(0.0, px.y)).r;
      float eD = texture2D(u_state, v_uv + vec2(0.0, -px.y)).r;

      // Laplacian for diffusion
      float laplacian = (eL + eR + eU + eD) - 4.0 * state.r;

      // Gradient for flow direction
      vec2 grad = vec2(eR - eL, eU - eD) * 0.5;

      // Thermal erosion: material moves from high to low
      float thermalRate = 0.015;
      float erosion = laplacian * thermalRate;

      // Hydraulic component: moisture drives erosion
      float moisture = state.b;
      moisture += rain;
      moisture += laplacian * 0.002; // moisture diffusion
      moisture *= 0.997; // evaporation

      // Touch-driven erosion
      for (int i = 0; i < 8; i++) {
        if (i >= u_touchCount) break;
        vec4 touch = u_touches[i];
        vec2 tpos = touch.xy;
        float tstr = touch.z;
        float tage = touch.w;
        float decay = exp(-tage * 0.8);
        float dist = length(v_uv - tpos);

        // Ripple pattern
        float ripple = sin(dist * 40.0 - tage * 3.0) * 0.5 + 0.5;
        float envelope = smoothstep(0.25, 0.0, dist) * decay;

        erosion += envelope * ripple * tstr * 0.008;
        moisture += envelope * 0.01 * decay;
      }

      float newDepth = state.r + erosion + moisture * 0.001;
      newDepth = clamp(newDepth, 0.0, 1.0);

      // Flow velocity for visual rendering
      float flow = length(grad) + abs(erosion) * 10.0;
      flow = mix(state.g, flow, 0.1);

      // Stratum marker evolves slowly
      float stratum = state.a;
      if (stratum == 0.0) {
        stratum = fbm(v_uv * 8.0) * 0.5 + 0.5;
      }

      gl_FragColor = vec4(newDepth, flow, moisture, stratum);
    }
  `;

  // Render shader: converts simulation state to visible colors
  const RENDER_FRAG = `
    precision highp float;
    varying vec2 v_uv;
    uniform sampler2D u_state;
    uniform float u_time;
    uniform vec2 u_resolution;

    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289v2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289((34.0 * x + 1.0) * x); }

    float snoise(vec2 v) {
      const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                         -0.577350269189626, 0.024390243902439);
      vec2 i = floor(v + dot(v, C.yy));
      vec2 x0 = v - i + dot(i, C.xx);
      vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;
      i = mod289v2(i);
      vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
      vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
      m = m * m;
      m = m * m;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
      vec3 g;
      g.x = a0.x * x0.x + h.x * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }

    void main() {
      vec4 state = texture2D(u_state, v_uv);
      float depth = state.r;
      float flow = state.g;
      float moisture = state.b;
      float stratum = state.a;

      // Geological strata colors (warm earth tones)
      // Surface: pale sandstone
      vec3 surface = vec3(0.91, 0.85, 0.74);
      // Layer 1: warm clay
      vec3 clay = vec3(0.82, 0.62, 0.44);
      // Layer 2: deep terracotta
      vec3 terracotta = vec3(0.76, 0.45, 0.32);
      // Layer 3: iron-rich ochre
      vec3 ochre = vec3(0.72, 0.55, 0.28);
      // Layer 4: deep sediment
      vec3 sediment = vec3(0.58, 0.42, 0.30);
      // Bedrock: warm grey-brown
      vec3 bedrock = vec3(0.52, 0.46, 0.40);

      // Mix layers based on erosion depth, modulated by stratum variation
      float d = depth;
      float s = stratum;

      // Warp the layer boundaries with the stratum noise
      float l1 = 0.1 + s * 0.08;
      float l2 = 0.25 + s * 0.1;
      float l3 = 0.45 + s * 0.06;
      float l4 = 0.65 + s * 0.08;
      float l5 = 0.82;

      vec3 color;
      if (d < l1) {
        color = mix(surface, clay, smoothstep(0.0, l1, d));
      } else if (d < l2) {
        color = mix(clay, terracotta, smoothstep(l1, l2, d));
      } else if (d < l3) {
        color = mix(terracotta, ochre, smoothstep(l2, l3, d));
      } else if (d < l4) {
        color = mix(ochre, sediment, smoothstep(l3, l4, d));
      } else {
        color = mix(sediment, bedrock, smoothstep(l4, l5, d));
      }

      // Micro-texture: fine grain noise
      float grain = snoise(v_uv * u_resolution.x * 0.15 + u_time * 0.01) * 0.03;
      color += grain;

      // Flow highlighting: slightly lighter where water flows
      float flowHighlight = smoothstep(0.0, 0.5, flow) * 0.08;
      color += flowHighlight * vec3(0.9, 0.85, 0.7);

      // Moisture darkening
      float moist = smoothstep(0.0, 0.05, moisture);
      color = mix(color, color * 0.85, moist * 0.4);

      // Subtle shadow from depth gradient (normal mapping effect)
      vec2 px = 1.0 / u_resolution;
      float dR = texture2D(u_state, v_uv + vec2(px.x, 0.0)).r;
      float dU = texture2D(u_state, v_uv + vec2(0.0, px.y)).r;
      vec3 normal = normalize(vec3(depth - dR, depth - dU, 0.08));
      vec3 light = normalize(vec3(0.4, 0.5, 1.0));
      float diffuse = max(dot(normal, light), 0.0);
      color *= 0.7 + 0.3 * diffuse;

      // Warm vignette
      float vignette = 1.0 - smoothstep(0.3, 0.85, length(v_uv - 0.5));
      color = mix(color * 0.88, color, vignette);

      gl_FragColor = vec4(color, 1.0);
    }
  `;

  // --- WebGL helpers ---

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

  function createProgram(vs, fs) {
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
    for (const n of names) u[n] = gl.getUniformLocation(prog, n);
    return u;
  }

  // --- Setup ---

  const vertShader = compileShader(gl.VERTEX_SHADER, VERT);
  const simFrag = compileShader(gl.FRAGMENT_SHADER, SIM_FRAG);
  const renderFrag = compileShader(gl.FRAGMENT_SHADER, RENDER_FRAG);

  const simProg = createProgram(vertShader, simFrag);
  const renderProg = createProgram(vertShader, renderFrag);

  const simUni = getUniforms(simProg, [
    'u_state', 'u_time', 'u_dt', 'u_resolution',
    'u_touches[0]', 'u_touches[1]', 'u_touches[2]', 'u_touches[3]',
    'u_touches[4]', 'u_touches[5]', 'u_touches[6]', 'u_touches[7]',
    'u_touchCount'
  ]);
  const renderUni = getUniforms(renderProg, [
    'u_state', 'u_time', 'u_resolution'
  ]);

  // Fullscreen quad
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1
  ]), gl.STATIC_DRAW);

  // Ping-pong framebuffers for simulation state
  let simW, simH;
  const fbos = [null, null];
  const textures = [null, null];

  const hasFloat = !!gl.getExtension('OES_texture_float');
  const hasFloatLinear = !!gl.getExtension('OES_texture_float_linear');
  const useFloat = hasFloat;
  const filterMode = (useFloat && hasFloatLinear) ? gl.LINEAR : gl.NEAREST;

  function createFBO(idx, w, h) {
    if (textures[idx]) gl.deleteTexture(textures[idx]);
    if (fbos[idx]) gl.deleteFramebuffer(fbos[idx]);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);

    const type = useFloat ? gl.FLOAT : gl.UNSIGNED_BYTE;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, type, null);

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filterMode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filterMode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    textures[idx] = tex;
    fbos[idx] = fbo;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      // Simulation at half res for performance
      simW = Math.floor(w * 0.5);
      simH = Math.floor(h * 0.5);
      createFBO(0, simW, simH);
      createFBO(1, simW, simH);
    }
  }

  resize();
  window.addEventListener('resize', resize);

  // --- Interaction ---

  const touches = []; // { x, y, strength, age }
  const MAX_TOUCHES = 8;

  function addTouch(nx, ny) {
    if (touches.length >= MAX_TOUCHES) {
      touches.shift();
    }
    touches.push({ x: nx, y: ny, strength: 1.0, age: 0 });

    const hint = document.getElementById('hint');
    if (hint && !hint.classList.contains('hidden')) {
      hint.classList.add('hidden');
    }
  }

  canvas.addEventListener('click', function (e) {
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = 1.0 - (e.clientY - rect.top) / rect.height;
    addTouch(nx, ny);
  });

  canvas.addEventListener('mousemove', function (e) {
    if (e.buttons !== 1) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = 1.0 - (e.clientY - rect.top) / rect.height;
    addTouch(nx, ny);
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const rect = canvas.getBoundingClientRect();
      const nx = (t.clientX - rect.left) / rect.width;
      const ny = 1.0 - (t.clientY - rect.top) / rect.height;
      addTouch(nx, ny);
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const rect = canvas.getBoundingClientRect();
      const nx = (t.clientX - rect.left) / rect.width;
      const ny = 1.0 - (t.clientY - rect.top) / rect.height;
      addTouch(nx, ny);
    }
  }, { passive: false });

  // --- Render loop ---

  let currentFBO = 0;
  let time = 0;
  let lastFrame = performance.now();

  function drawQuad(prog) {
    gl.useProgram(prog);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function frame(now) {
    requestAnimationFrame(frame);

    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    time += dt;

    // Age and prune touches
    for (let i = touches.length - 1; i >= 0; i--) {
      touches[i].age += dt;
      if (touches[i].age > 5.0) touches.splice(i, 1);
    }

    // Multiple simulation steps per frame for faster evolution
    const steps = 3;
    for (let s = 0; s < steps; s++) {
      const readIdx = currentFBO;
      const writeIdx = 1 - currentFBO;

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[writeIdx]);
      gl.viewport(0, 0, simW, simH);

      gl.useProgram(simProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[readIdx]);
      gl.uniform1i(simUni['u_state'], 0);
      gl.uniform1f(simUni['u_time'], time);
      gl.uniform1f(simUni['u_dt'], dt / steps);
      gl.uniform2f(simUni['u_resolution'], simW, simH);

      gl.uniform1i(simUni['u_touchCount'], touches.length);
      for (let i = 0; i < 8; i++) {
        const key = 'u_touches[' + i + ']';
        if (i < touches.length) {
          const t = touches[i];
          gl.uniform4f(simUni[key], t.x, t.y, t.strength, t.age);
        } else {
          gl.uniform4f(simUni[key], 0, 0, 0, 100);
        }
      }

      drawQuad(simProg);
      currentFBO = writeIdx;
    }

    // Render to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);

    gl.useProgram(renderProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[currentFBO]);
    gl.uniform1i(renderUni['u_state'], 0);
    gl.uniform1f(renderUni['u_time'], time);
    gl.uniform2f(renderUni['u_resolution'], canvas.width, canvas.height);

    drawQuad(renderProg);
  }

  requestAnimationFrame(frame);
})();
