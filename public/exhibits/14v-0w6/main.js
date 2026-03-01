(function () {
  'use strict';

  // ── WebGL color field ──

  const canvas = document.getElementById('gl');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });

  if (!gl) {
    document.body.style.background =
      'linear-gradient(135deg, #f0e6d3, #e8d5b8, #dfc8a0, #e8d5b8)';
    document.getElementById('overlay').style.display = 'block';
    setupSVG();
    return;
  }

  const vertSrc = `
    attribute vec2 a_pos;
    void main() {
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
    precision mediump float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;

    // Soft noise for organic variation
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 5; i++) {
        v += amp * noise(p);
        p *= 2.1;
        amp *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_res;
      float aspect = u_res.x / u_res.y;
      vec2 p = vec2(uv.x * aspect, uv.y);

      float t = u_time * 0.08;

      // Mouse influence (subtle warping)
      vec2 m = vec2(u_mouse.x * aspect, u_mouse.y);
      float mDist = length(p - m);
      float mInfluence = smoothstep(0.8, 0.0, mDist) * 0.15;

      // Warm layered color field
      float n1 = fbm(p * 2.0 + vec2(t, t * 0.7));
      float n2 = fbm(p * 3.0 - vec2(t * 0.5, t * 1.2) + n1 * 0.5);
      float n3 = fbm(p * 1.5 + vec2(n2 * 0.3, t * 0.3));

      // Breathing rhythm: layered sine waves
      float breath1 = sin(t * 3.14159 * 2.0) * 0.5 + 0.5;
      float breath2 = sin(t * 3.14159 * 1.3 + 1.0) * 0.5 + 0.5;

      // Palette: warm parchment, terracotta, sage, cream, dusty rose
      vec3 c1 = vec3(0.94, 0.90, 0.83); // warm cream
      vec3 c2 = vec3(0.82, 0.62, 0.48); // terracotta
      vec3 c3 = vec3(0.68, 0.74, 0.62); // sage green
      vec3 c4 = vec3(0.88, 0.75, 0.68); // dusty rose
      vec3 c5 = vec3(0.78, 0.82, 0.76); // pale seafoam

      // Mix colors based on noise + breathing
      float blend = n1 * breath1 + n2 * (1.0 - breath1);
      vec3 col = mix(c1, c2, smoothstep(0.3, 0.7, blend));
      col = mix(col, c3, smoothstep(0.5, 0.85, n2 * breath2) * 0.6);
      col = mix(col, c4, smoothstep(0.4, 0.75, n3) * 0.4);
      col = mix(col, c5, mInfluence);

      // Subtle vignette
      float vignette = 1.0 - 0.15 * length(uv - 0.5);
      col *= vignette;

      // Keep everything in the warm, light range
      col = clamp(col, vec3(0.55), vec3(0.96));

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compileShader(type, src) {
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

  const vs = compileShader(gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);

  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(prog));
  }

  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );

  const aPos = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'u_res');
  const uTime = gl.getUniformLocation(prog, 'u_time');
  const uMouse = gl.getUniformLocation(prog, 'u_mouse');

  let mouseX = 0.5, mouseY = 0.5;

  document.addEventListener('mousemove', function (e) {
    mouseX = e.clientX / window.innerWidth;
    mouseY = 1.0 - e.clientY / window.innerHeight;
  });

  document.addEventListener('touchmove', function (e) {
    if (e.touches.length > 0) {
      mouseX = e.touches[0].clientX / window.innerWidth;
      mouseY = 1.0 - e.touches[0].clientY / window.innerHeight;
    }
  }, { passive: true });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    gl.viewport(0, 0, canvas.width, canvas.height);
    buildGrid();
  }

  window.addEventListener('resize', resize);

  // ── SVG tessellation overlay ──

  const svgEl = document.getElementById('grid');
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Hexagonal tessellation that breathes
  let hexCells = [];

  function buildGrid() {
    while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
    hexCells = [];

    const w = window.innerWidth;
    const h = window.innerHeight;
    svgEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h);

    const cellSize = Math.max(40, Math.min(70, w / 18));
    const hexH = cellSize * Math.sqrt(3);
    const cols = Math.ceil(w / (cellSize * 1.5)) + 2;
    const rows = Math.ceil(h / hexH) + 2;

    for (let row = -1; row < rows; row++) {
      for (let col = -1; col < cols; col++) {
        const cx = col * cellSize * 1.5;
        const cy = row * hexH + (col % 2 === 0 ? 0 : hexH * 0.5);
        const hex = createHexPath(cx, cy, cellSize);
        svgEl.appendChild(hex.el);
        hexCells.push(hex);
      }
    }
  }

  function createHexPath(cx, cy, size) {
    const el = document.createElementNS(SVG_NS, 'polygon');
    const points = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      points.push(
        (cx + size * Math.cos(angle)).toFixed(2) + ',' +
        (cy + size * Math.sin(angle)).toFixed(2)
      );
    }
    el.setAttribute('points', points.join(' '));
    return { el: el, cx: cx, cy: cy, baseSize: size, points: points };
  }

  function updateHexBreathing(time) {
    var w = window.innerWidth;
    var h = window.innerHeight;
    var diag = Math.sqrt(w * w + h * h);

    for (var i = 0; i < hexCells.length; i++) {
      var cell = hexCells[i];
      var dx = cell.cx / w - mouseX;
      var dy = cell.cy / h - (1.0 - mouseY);
      var dist = Math.sqrt(dx * dx + dy * dy);

      // Ripple from mouse position
      var ripple = Math.sin(dist * 12.0 - time * 1.5) * 0.5 + 0.5;

      // Global breathing wave
      var waveDist = (cell.cx + cell.cy) / diag;
      var breath = Math.sin(time * 0.8 + waveDist * 8.0) * 0.5 + 0.5;

      // Scale factor: slight pulsing
      var scale = 0.92 + 0.12 * breath + 0.06 * ripple;

      // Opacity variation
      var opacity = 0.06 + 0.1 * breath + 0.08 * ripple;

      // Slight rotation
      var rot = (breath - 0.5) * 6 + (ripple - 0.5) * 3;

      var transform =
        'translate(' + cell.cx + ',' + cell.cy + ') ' +
        'rotate(' + rot.toFixed(2) + ') ' +
        'scale(' + scale.toFixed(4) + ') ' +
        'translate(' + (-cell.cx) + ',' + (-cell.cy) + ')';

      cell.el.setAttribute('transform', transform);
      cell.el.setAttribute('stroke-opacity', opacity.toFixed(3));

      // Warm stroke color shift
      var r = Math.round(60 + 30 * breath);
      var g = Math.round(40 + 20 * ripple);
      var b = Math.round(20 + 15 * breath);
      cell.el.setAttribute('stroke', 'rgba(' + r + ',' + g + ',' + b + ',' + opacity.toFixed(3) + ')');
    }
  }

  // ── Animation loop ──

  var startTime = performance.now();

  function frame(now) {
    var t = (now - startTime) / 1000.0;

    // WebGL pass
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uMouse, mouseX, mouseY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // SVG breathing
    updateHexBreathing(t);

    requestAnimationFrame(frame);
  }

  resize();
  requestAnimationFrame(frame);

  // ── SVG-only fallback ──

  function setupSVG() {
    buildGrid();
    var startT = performance.now();
    function svgFrame(now) {
      updateHexBreathing((now - startT) / 1000.0);
      requestAnimationFrame(svgFrame);
    }
    requestAnimationFrame(svgFrame);
  }
})();
