(function () {
  'use strict';

  const canvas = document.getElementById('gl');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, preserveDrawingBuffer: false });
  if (!gl) {
    document.body.innerHTML = '<p style="padding:2em;color:#705040;">WebGL not available.</p>';
    return;
  }

  // --- Configuration ---
  const PARTICLE_COUNT = 18000;
  const LETTER_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const BG = [232 / 255, 221 / 255, 208 / 255, 1.0]; // #e8ddd0

  // Warm earth-tone palette for particles
  const PALETTE = [
    [0.62, 0.42, 0.28],  // burnt sienna
    [0.76, 0.55, 0.38],  // warm sand
    [0.50, 0.35, 0.22],  // dark earth
    [0.84, 0.65, 0.45],  // light clay
    [0.68, 0.48, 0.30],  // terracotta
    [0.55, 0.40, 0.28],  // umber
    [0.44, 0.30, 0.20],  // deep brown
    [0.72, 0.58, 0.42],  // wheat
    [0.38, 0.28, 0.18],  // espresso
    [0.80, 0.60, 0.35],  // amber
  ];

  // --- Resize ---
  let W, H, dpr;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  window.addEventListener('resize', resize);
  resize();

  // --- Generate letter shapes as point clouds ---
  // We rasterize letters offscreen, sample positions to form particle targets
  function sampleLetterPositions(letter, gridW, gridH, sampleCount) {
    const offscreen = document.createElement('canvas');
    const s = Math.min(gridW, gridH);
    offscreen.width = s;
    offscreen.height = s;
    const ctx = offscreen.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${s * 0.75}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, s / 2, s / 2 + s * 0.03);

    const data = ctx.getImageData(0, 0, s, s).data;
    const points = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 128) {
        const idx = i / 4;
        const x = (idx % s) / s;
        const y = (Math.floor(idx / s)) / s;
        points.push([x, y]);
      }
    }

    const result = [];
    for (let i = 0; i < sampleCount; i++) {
      const p = points[Math.floor(Math.random() * points.length)];
      // Small jitter for organic feel
      result.push([
        p[0] + (Math.random() - 0.5) * 0.008,
        p[1] + (Math.random() - 0.5) * 0.008,
      ]);
    }
    return result;
  }

  // --- Shader sources ---
  const vertSrc = `
    attribute vec2 aPos;
    attribute vec2 aTarget;
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aPhase;
    
    uniform float uTime;
    uniform float uMorph;       // 0..1 how close to target letter
    uniform vec2 uResolution;
    uniform vec2 uPointer;
    uniform float uPointerForce;
    uniform float uWind;
    
    varying vec3 vColor;
    varying float vAlpha;
    
    // Simple 2D noise-like hash
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    
    void main() {
      float t = uTime;
      
      // Mix between free-floating position and letter-target position
      vec2 pos = mix(aPos, aTarget, uMorph);
      
      // Add wind-driven drift when not morphed
      float drift = (1.0 - uMorph) * uWind;
      pos.x += sin(t * 0.3 + aPhase * 6.28) * drift * 0.15;
      pos.y += cos(t * 0.2 + aPhase * 4.17) * drift * 0.08;
      
      // Organic micro-movement even when formed
      float breathe = uMorph * 0.003 + (1.0 - uMorph) * 0.02;
      pos.x += sin(t * 1.5 + aPhase * 12.0) * breathe;
      pos.y += cos(t * 1.2 + aPhase * 9.0) * breathe;
      
      // Pointer repulsion
      vec2 toPointer = pos - uPointer;
      float distP = length(toPointer);
      float repulse = uPointerForce * smoothstep(0.15, 0.0, distP);
      pos += normalize(toPointer + vec2(0.001)) * repulse * 0.08;
      
      // Convert to clip space
      float aspect = uResolution.x / uResolution.y;
      vec2 clipPos = (pos - 0.5) * 2.0;
      clipPos.x *= 1.0;
      clipPos.y *= -1.0;
      
      gl_Position = vec4(clipPos, 0.0, 1.0);
      
      float sizeMult = uMorph * 1.0 + (1.0 - uMorph) * 1.8;
      gl_PointSize = aSize * sizeMult * min(uResolution.x, uResolution.y) / 600.0;
      
      vColor = aColor;
      
      // Alpha based on morph state and slight variation
      float alphaBase = uMorph * 0.85 + (1.0 - uMorph) * 0.35;
      vAlpha = alphaBase + sin(t + aPhase * 6.28) * 0.1;
    }
  `;

  const fragSrc = `
    precision mediump float;
    
    varying vec3 vColor;
    varying float vAlpha;
    
    void main() {
      vec2 center = gl_PointCoord - 0.5;
      float dist = length(center);
      
      // Soft circle with organic edge
      float alpha = smoothstep(0.5, 0.15, dist) * vAlpha;
      
      gl_FragColor = vec4(vColor, alpha);
    }
  `;

  // --- Compile shaders ---
  function createShader(type, src) {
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

  const vs = createShader(gl.VERTEX_SHADER, vertSrc);
  const fs = createShader(gl.FRAGMENT_SHADER, fragSrc);
  const prog = createProgram(vs, fs);
  gl.useProgram(prog);

  // --- Attribute locations ---
  const aPos = gl.getAttribLocation(prog, 'aPos');
  const aTarget = gl.getAttribLocation(prog, 'aTarget');
  const aColor = gl.getAttribLocation(prog, 'aColor');
  const aSize = gl.getAttribLocation(prog, 'aSize');
  const aPhase = gl.getAttribLocation(prog, 'aPhase');

  // --- Uniform locations ---
  const uTime = gl.getUniformLocation(prog, 'uTime');
  const uMorph = gl.getUniformLocation(prog, 'uMorph');
  const uResolution = gl.getUniformLocation(prog, 'uResolution');
  const uPointer = gl.getUniformLocation(prog, 'uPointer');
  const uPointerForce = gl.getUniformLocation(prog, 'uPointerForce');
  const uWind = gl.getUniformLocation(prog, 'uWind');

  // --- Generate initial particle data ---
  const posData = new Float32Array(PARTICLE_COUNT * 2);
  const targetData = new Float32Array(PARTICLE_COUNT * 2);
  const colorData = new Float32Array(PARTICLE_COUNT * 3);
  const sizeData = new Float32Array(PARTICLE_COUNT);
  const phaseData = new Float32Array(PARTICLE_COUNT);

  // Scatter particles initially
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    posData[i * 2] = Math.random();
    posData[i * 2 + 1] = Math.random();

    const c = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    colorData[i * 3] = c[0] + (Math.random() - 0.5) * 0.08;
    colorData[i * 3 + 1] = c[1] + (Math.random() - 0.5) * 0.08;
    colorData[i * 3 + 2] = c[2] + (Math.random() - 0.5) * 0.08;

    sizeData[i] = 1.5 + Math.random() * 3.5;
    phaseData[i] = Math.random();
  }

  // Generate first letter targets
  let currentLetterIdx = 0;
  let nextLetterIdx = 1;

  function setTargetsForLetter(letter) {
    const pts = sampleLetterPositions(letter, 256, 256, PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // Center the letter in the viewport with some padding
      targetData[i * 2] = 0.2 + pts[i][0] * 0.6;
      targetData[i * 2 + 1] = 0.15 + pts[i][1] * 0.7;
    }
  }

  setTargetsForLetter(LETTER_POOL[currentLetterIdx]);

  // --- Create buffers ---
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, posData, gl.DYNAMIC_DRAW);

  const targetBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, targetBuf);
  gl.bufferData(gl.ARRAY_BUFFER, targetData, gl.DYNAMIC_DRAW);

  const colorBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, colorBuf);
  gl.bufferData(gl.ARRAY_BUFFER, colorData, gl.STATIC_DRAW);

  const sizeBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuf);
  gl.bufferData(gl.ARRAY_BUFFER, sizeData, gl.STATIC_DRAW);

  const phaseBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, phaseBuf);
  gl.bufferData(gl.ARRAY_BUFFER, phaseData, gl.STATIC_DRAW);

  // --- State ---
  let morphValue = 0;
  let morphTarget = 0;
  let morphDirection = 1; // 1 = forming, -1 = dissolving
  let cycleTimer = 0;
  const FORM_DURATION = 4.5;    // seconds to hold formed shape
  const DISSOLVE_DURATION = 2.5; // seconds to stay dissolved
  const MORPH_SPEED = 0.6;     // morph lerp speed per second

  let pointerX = -1, pointerY = -1;
  let pointerForce = 0;
  let pointerActive = false;
  let windStrength = 0.5;

  let startTime = performance.now() / 1000;
  let lastFrame = startTime;
  let interacted = false;

  // --- Pointer handling ---
  function updatePointer(clientX, clientY) {
    pointerX = clientX / W;
    pointerY = clientY / H;
    pointerForce = 1.0;
    pointerActive = true;
    if (!interacted) {
      interacted = true;
      document.getElementById('info').classList.add('hidden');
    }
  }

  canvas.addEventListener('mousemove', function (e) {
    updatePointer(e.clientX, e.clientY);
  });
  canvas.addEventListener('mouseleave', function () {
    pointerActive = false;
  });
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    const t = e.touches[0];
    updatePointer(t.clientX, t.clientY);
  }, { passive: false });
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    const t = e.touches[0];
    updatePointer(t.clientX, t.clientY);
  }, { passive: false });
  canvas.addEventListener('touchend', function () {
    pointerActive = false;
  });

  // Click/tap creates a burst that scatters and triggers letter change
  canvas.addEventListener('click', function () {
    pointerForce = 3.0;
    // Force a dissolve/reform cycle
    morphTarget = 0;
    morphDirection = -1;
    cycleTimer = 0;
  });

  // --- Blending ---
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  // --- Animation loop ---
  function frame() {
    const now = performance.now() / 1000;
    const dt = Math.min(now - lastFrame, 0.05);
    lastFrame = now;
    const elapsed = now - startTime;

    // Cycle: form letter -> hold -> dissolve -> scatter -> pick next letter -> form
    cycleTimer += dt;

    if (morphDirection === 1) {
      // Forming
      morphTarget = 1.0;
      if (cycleTimer > FORM_DURATION && morphValue > 0.95) {
        morphDirection = -1;
        cycleTimer = 0;
      }
    } else {
      // Dissolving
      morphTarget = 0.0;
      if (cycleTimer > DISSOLVE_DURATION && morphValue < 0.05) {
        // Pick next letter
        currentLetterIdx = (currentLetterIdx + 1) % LETTER_POOL.length;
        setTargetsForLetter(LETTER_POOL[currentLetterIdx]);
        gl.bindBuffer(gl.ARRAY_BUFFER, targetBuf);
        gl.bufferData(gl.ARRAY_BUFFER, targetData, gl.DYNAMIC_DRAW);
        morphDirection = 1;
        cycleTimer = 0;
      }
    }

    // Smooth morph
    morphValue += (morphTarget - morphValue) * MORPH_SPEED * dt * 3;
    morphValue = Math.max(0, Math.min(1, morphValue));

    // Decay pointer force
    if (!pointerActive) {
      pointerForce *= Math.pow(0.05, dt);
    }

    // Wind varies slowly
    windStrength = 0.3 + Math.sin(elapsed * 0.15) * 0.2 + Math.sin(elapsed * 0.07) * 0.15;

    // --- CPU particle position update (soft physics) ---
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const px = posData[i * 2];
      const py = posData[i * 2 + 1];
      const tx = targetData[i * 2];
      const ty = targetData[i * 2 + 1];
      const phase = phaseData[i];

      // Drift toward target when morphing, scatter when not
      const pull = morphValue * 2.5 * dt;
      const drift = (1.0 - morphValue) * dt;

      let nx = px + (tx - px) * pull;
      let ny = py + (ty - py) * pull;

      // Free drift: wind + noise
      nx += Math.sin(elapsed * 0.3 + phase * 6.28) * drift * windStrength * 0.3;
      ny += Math.cos(elapsed * 0.2 + phase * 4.17) * drift * windStrength * 0.15;
      ny += drift * 0.01; // gentle gravity-like settling

      // Pointer repulsion on CPU side too for persistent effect
      if (pointerForce > 0.01) {
        const dx = nx - pointerX;
        const dy = ny - pointerY;
        const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
        const repulse = pointerForce * Math.max(0, 1.0 - d / 0.18) * dt * 2.0;
        nx += (dx / d) * repulse * 0.15;
        ny += (dy / d) * repulse * 0.15;
      }

      // Wrap particles that drift too far off-screen
      if (nx < -0.1) nx = 1.1;
      if (nx > 1.1) nx = -0.1;
      if (ny < -0.1) ny = 1.1;
      if (ny > 1.1) ny = -0.1;

      posData[i * 2] = nx;
      posData[i * 2 + 1] = ny;
    }

    // Upload updated positions
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, posData);

    // --- Draw ---
    gl.clearColor(BG[0], BG[1], BG[2], BG[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(prog);

    gl.uniform1f(uTime, elapsed);
    gl.uniform1f(uMorph, morphValue);
    gl.uniform2f(uResolution, canvas.width, canvas.height);
    gl.uniform2f(uPointer, pointerX, pointerY);
    gl.uniform1f(uPointerForce, pointerForce);
    gl.uniform1f(uWind, windStrength);

    // Bind attributes
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, targetBuf);
    gl.enableVertexAttribArray(aTarget);
    gl.vertexAttribPointer(aTarget, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuf);
    gl.enableVertexAttribArray(aColor);
    gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, sizeBuf);
    gl.enableVertexAttribArray(aSize);
    gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, phaseBuf);
    gl.enableVertexAttribArray(aPhase);
    gl.vertexAttribPointer(aPhase, 1, gl.FLOAT, false, 0, 0);

    gl.drawArrays(gl.POINTS, 0, PARTICLE_COUNT);

    requestAnimationFrame(frame);
  }

  // Delay start slightly for smooth load
  requestAnimationFrame(function () {
    startTime = performance.now() / 1000;
    lastFrame = startTime;
    // Start in scattered state, then form first letter
    morphValue = 0;
    morphTarget = 1;
    morphDirection = 1;
    cycleTimer = 0;
    frame();
  });

})();
