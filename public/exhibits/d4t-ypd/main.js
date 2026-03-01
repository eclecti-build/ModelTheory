(function () {
  'use strict';

  const canvas = document.getElementById('gl');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true });

  if (!gl) {
    document.body.innerHTML = '<p style="padding:2em;color:#5a4e3c;">WebGL not available.</p>';
    return;
  }

  // --- State ---
  const mouse = { x: 0.5, y: 0.5 };
  const drops = []; // { x, y, time }
  let startTime = performance.now() / 1000;
  let hasInteracted = false;

  // --- Shaders ---
  const VERT = `
    attribute vec2 a_pos;
    void main() {
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FRAG = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform vec4 u_drops[12];
    uniform int u_dropCount;

    #define PI 3.14159265359
    #define TAU 6.28318530718

    // Soft noise via sine layering
    float wave(vec2 p, float freq, float speed, float phase) {
      return sin(p.x * freq + u_time * speed + phase)
           * sin(p.y * freq * 0.7 + u_time * speed * 0.8 + phase * 1.3);
    }

    float ripple(vec2 p, vec2 center, float birthTime) {
      float age = u_time - birthTime;
      if (age < 0.0 || age > 8.0) return 0.0;
      float dist = length(p - center);
      float speed = 0.35;
      float wavePos = dist - age * speed;
      float envelope = exp(-age * 0.5) * exp(-dist * 1.2);
      return sin(wavePos * TAU * 6.0) * envelope;
    }

    vec3 palette(float t) {
      // Warm tidal palette: cream, terracotta, sage, soft blue
      vec3 a = vec3(0.88, 0.84, 0.78);
      vec3 b = vec3(0.12, 0.10, 0.14);
      vec3 c = vec3(0.7, 0.6, 0.5);
      vec3 d = vec3(0.15, 0.35, 0.55);
      return a + b * cos(TAU * (c * t + d));
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution;
      float aspect = u_resolution.x / u_resolution.y;
      vec2 p = uv;
      p.x *= aspect;

      vec2 mp = u_mouse;
      mp.x *= aspect;

      // Background gradient: warm parchment
      vec3 bg = mix(
        vec3(0.941, 0.922, 0.886),
        vec3(0.918, 0.898, 0.863),
        uv.y
      );

      // Layered interference field
      float field = 0.0;

      // Stationary wave sources at fixed points
      float s1 = wave(p, 8.0, 0.4, 0.0);
      float s2 = wave(p, 12.0, -0.3, 2.1);
      float s3 = wave(p, 6.0, 0.25, 4.7);
      field += s1 * 0.35 + s2 * 0.25 + s3 * 0.2;

      // Mouse-coupled wave source
      float distToMouse = length(p - mp);
      float mouseWave = sin(distToMouse * 18.0 - u_time * 2.5) * exp(-distToMouse * 2.0);
      field += mouseWave * 0.4;

      // Secondary mouse interference
      float mouseWave2 = sin(distToMouse * 11.0 + u_time * 1.8) * exp(-distToMouse * 1.5);
      field += mouseWave2 * 0.2;

      // Click ripples
      for (int i = 0; i < 12; i++) {
        if (i >= u_dropCount) break;
        vec2 dc = u_drops[i].xy;
        dc.x *= aspect;
        float bt = u_drops[i].z;
        field += ripple(p, dc, bt) * 0.6;
      }

      // Slow large-scale undulation
      float undulation = sin(p.x * 2.5 + p.y * 1.8 + u_time * 0.15) * 0.15;
      field += undulation;

      // Map field to color
      vec3 col = palette(field * 0.5 + 0.5);

      // Subtle caustic highlights
      float caustic = pow(max(0.0, sin(field * PI * 3.0)), 4.0) * 0.12;
      col += vec3(caustic);

      // Blend with background
      float fieldStrength = smoothstep(0.0, 0.25, abs(field));
      col = mix(bg, col, fieldStrength * 0.7 + 0.3);

      // Light vignette
      float vig = 1.0 - length(uv - 0.5) * 0.6;
      col *= vig;

      // Very subtle grain
      float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.02;
      col += grain;

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  // --- Compile ---
  function createShader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      gl.deleteShader(s);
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

  const vs = createShader(gl.VERTEX_SHADER, VERT);
  const fs = createShader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;
  const prog = createProgram(vs, fs);
  if (!prog) return;

  gl.useProgram(prog);

  // Fullscreen quad
  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  // Uniforms
  const uRes = gl.getUniformLocation(prog, 'u_resolution');
  const uTime = gl.getUniformLocation(prog, 'u_time');
  const uMouse = gl.getUniformLocation(prog, 'u_mouse');
  const uDrops = [];
  for (let i = 0; i < 12; i++) {
    uDrops.push(gl.getUniformLocation(prog, 'u_drops[' + i + ']'));
  }
  const uDropCount = gl.getUniformLocation(prog, 'u_dropCount');

  // --- Resize ---
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth * dpr;
    const h = canvas.clientHeight * dpr;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  // --- Events ---
  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) / rect.width;
    mouse.y = 1.0 - (e.clientY - rect.top) / rect.height;
    if (!hasInteracted) {
      hasInteracted = true;
      document.body.classList.add('interacted');
    }
  }

  function onPointerDown(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = 1.0 - (e.clientY - rect.top) / rect.height;
    const now = performance.now() / 1000 - startTime;
    drops.push({ x, y, time: now });
    if (drops.length > 12) drops.shift();
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    const t = e.touches[0];
    onPointerMove(t);
  }, { passive: false });

  // --- Render ---
  function frame() {
    resize();

    const t = performance.now() / 1000 - startTime;

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uMouse, mouse.x, mouse.y);

    for (let i = 0; i < 12; i++) {
      if (i < drops.length) {
        gl.uniform4f(uDrops[i], drops[i].x, drops[i].y, drops[i].time, 0);
      } else {
        gl.uniform4f(uDrops[i], 0, 0, -100, 0);
      }
    }
    gl.uniform1i(uDropCount, Math.min(drops.length, 12));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    requestAnimationFrame(frame);
  }

  frame();
})();
