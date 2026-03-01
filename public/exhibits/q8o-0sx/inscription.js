(function () {
  'use strict';

  var canvas = document.getElementById('gl');
  var promptEl = document.getElementById('prompt');
  var gl = canvas.getContext('webgl2');

  if (!gl) {
    document.body.innerHTML =
      '<p style="color:#c8b9a0;padding:40px;font-family:Georgia,serif;">This exhibit needs WebGL 2.</p>';
    return;
  }

  gl.getExtension('EXT_color_buffer_float');

  var SIM_W = 1024;
  var SIM_H = 768;
  var dispW, dispH;

  function resizeDisplay() {
    dispW = canvas.width = window.innerWidth;
    dispH = canvas.height = window.innerHeight;
  }

  // ─── Audio: procedural chisel sound ───

  var audioCtx = null;
  function initAudio() {
    if (audioCtx) return;
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { audioCtx = null; }
  }

  function chiselSound() {
    if (!audioCtx) return;
    var now = audioCtx.currentTime;
    var dur = 0.04 + Math.random() * 0.03;

    // Short burst of noise shaped like a chisel strike
    var bufSize = Math.floor(audioCtx.sampleRate * dur);
    var buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < bufSize; i++) {
      var env = Math.exp(-i / (bufSize * 0.15));
      data[i] = (Math.random() * 2 - 1) * env * 0.12;
    }

    var src = audioCtx.createBufferSource();
    src.buffer = buf;

    var hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2000 + Math.random() * 3000;

    var gain = audioCtx.createGain();
    gain.gain.value = 0.08 + Math.random() * 0.04;

    src.connect(hp);
    hp.connect(gain);
    gain.connect(audioCtx.destination);
    src.start(now);
  }

  // ─── Shader helpers ───

  function compile(src, type) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function link(vSrc, fSrc) {
    var p = gl.createProgram();
    var v = compile(vSrc, gl.VERTEX_SHADER);
    var f = compile(fSrc, gl.FRAGMENT_SHADER);
    if (!v || !f) return null;
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  }

  // ─── Quad ───

  var quadVAO = gl.createVertexArray();
  gl.bindVertexArray(quadVAO);
  var quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  function quad() {
    gl.bindVertexArray(quadVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ─── Shaders ───

  var VERT = [
    '#version 300 es',
    'layout(location=0) in vec2 aPos;',
    'out vec2 vUv;',
    'void main() {',
    '  vUv = aPos * 0.5 + 0.5;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var EROSION_FRAG = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'out vec4 fragColor;',
    'uniform sampler2D uHeight;',
    'uniform sampler2D uCarve;',
    'uniform vec2 uPx;',
    'uniform float uTime;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float vn(vec2 p) {',
    '  vec2 i = floor(p), f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),',
    '             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);',
    '}',
    '',
    'void main() {',
    '  vec4 c = texture(uHeight, vUv);',
    '  float h = c.r, age = c.g, rec = c.b;',
    '  float carve = texture(uCarve, vUv).r;',
    '',
    '  float hL = texture(uHeight, vUv + vec2(-uPx.x, 0)).r;',
    '  float hR = texture(uHeight, vUv + vec2( uPx.x, 0)).r;',
    '  float hU = texture(uHeight, vUv + vec2(0,  uPx.y)).r;',
    '  float hD = texture(uHeight, vUv + vec2(0, -uPx.y)).r;',
    '',
    '  // Thermal smoothing',
    '  float avg = (hL + hR + hU + hD) * 0.25;',
    '  h += (avg - h) * 0.012;',
    '',
    '  // Wind erosion in a drifting direction',
    '  float wa = uTime * 0.035 + vn(vUv * 3.0 + uTime * 0.015) * 2.0;',
    '  vec2 wd = vec2(cos(wa), sin(wa));',
    '  float hw = texture(uHeight, vUv + wd * uPx * 1.5).r;',
    '  h -= max(0.0, h - hw) * 0.003;',
    '',
    '  // Stochastic rain pitting',
    '  h -= step(0.994, vn(vUv * 280.0 + uTime * 6.0)) * 0.0015;',
    '',
    '  // Sediment deposition toward equilibrium',
    '  h += max(0.0, 0.5 - h) * 0.0004;',
    '',
    '  // Carving',
    '  h = max(0.0, h - carve * 0.5);',
    '  h = clamp(h, 0.0, 1.0);',
    '',
    '  age += 0.0006;',
    '  rec = max(rec, carve);',
    '',
    '  fragColor = vec4(h, age, rec, 1.0);',
    '}'
  ].join('\n');

  var RENDER_FRAG = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'out vec4 fragColor;',
    'uniform sampler2D uHeight;',
    'uniform vec2 uPx;',
    'uniform float uTime;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float vn(vec2 p) {',
    '  vec2 i = floor(p), f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),',
    '             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);',
    '}',
    'float fbm(vec2 p) {',
    '  float v = 0.0, a = 0.5;',
    '  for (int i = 0; i < 4; i++) { v += a * vn(p); p *= 2.07; a *= 0.48; }',
    '  return v;',
    '}',
    '',
    'void main() {',
    '  vec4 s = texture(uHeight, vUv);',
    '  float h = s.r, age = s.g, rec = s.b;',
    '',
    '  float hL = texture(uHeight, vUv + vec2(-uPx.x, 0)).r;',
    '  float hR = texture(uHeight, vUv + vec2( uPx.x, 0)).r;',
    '  float hU = texture(uHeight, vUv + vec2(0,  uPx.y)).r;',
    '  float hD = texture(uHeight, vUv + vec2(0, -uPx.y)).r;',
    '  vec3 N = normalize(vec3(hL - hR, hD - hU, 0.055));',
    '',
    '  // Light slowly orbits',
    '  float la = 0.3 + sin(uTime * 0.018) * 0.06;',
    '  vec3 L = normalize(vec3(0.4, 0.5 + la, 0.65));',
    '  float diff = max(dot(N, L), 0.0);',
    '',
    '  // Specular for wet-stone sheen',
    '  vec3 V = vec3(0, 0, 1);',
    '  vec3 H = normalize(L + V);',
    '  float spec = pow(max(dot(N, H), 0.0), 50.0) * 0.12;',
    '',
    '  // Stone material',
    '  float grain = fbm(vUv * 450.0) * 0.05;',
    '  float strata = vn(vec2(h * 9.0 + vUv.y * 4.0, vUv.x * 3.5)) * 0.07;',
    '',
    '  vec3 warm = vec3(0.66, 0.58, 0.46);',
    '  vec3 cool = vec3(0.36, 0.31, 0.24);',
    '  vec3 stone = mix(cool, warm, clamp(h + grain + strata, 0.0, 1.0));',
    '',
    '  // Deeper grooves are darker',
    '  stone -= vec3(rec * 0.10);',
    '',
    '  // Fossil mineralization on old carvings',
    '  float fossil = rec * clamp(age * 1.2, 0.0, 1.0);',
    '  vec3 mA = vec3(0.40, 0.48, 0.44);',
    '  vec3 mB = vec3(0.48, 0.42, 0.36);',
    '  stone = mix(stone, mix(mA, mB, vn(vUv * 70.0)), fossil * 0.30);',
    '',
    '  // Lichen in old low areas',
    '  float lch = vn(vUv * 45.0 + age * 0.25);',
    '  float lmask = step(0.62, lch) * max(0.0, 1.0 - h * 2.5) * clamp(age * 1.5, 0.0, 1.0);',
    '  stone = mix(stone, vec3(0.30, 0.40, 0.22), lmask * 0.40);',
    '',
    '  // Moisture in deep cuts',
    '  float depth = max(0.0, 0.48 - h);',
    '  stone = mix(stone, stone * 0.72, depth * 0.3);',
    '  spec += depth * 0.08;',
    '',
    '  vec3 color = stone * (0.20 + diff * 0.80) + vec3(1.0, 0.97, 0.93) * spec;',
    '',
    '  // Vignette',
    '  vec2 vc = vUv - 0.5;',
    '  color *= 1.0 - dot(vc, vc) * 0.35;',
    '',
    '  // Warm highlight tint',
    '  color += vec3(0.015, 0.008, 0.0) * diff;',
    '',
    '  fragColor = vec4(color, 1.0);',
    '}'
  ].join('\n');

  var erosionProg = link(VERT, EROSION_FRAG);
  var renderProg = link(VERT, RENDER_FRAG);

  if (!erosionProg || !renderProg) {
    document.body.innerHTML =
      '<p style="color:#c8b9a0;padding:40px;font-family:Georgia,serif;">Shader compilation failed.</p>';
    return;
  }

  var eLoc = {
    uHeight: gl.getUniformLocation(erosionProg, 'uHeight'),
    uCarve: gl.getUniformLocation(erosionProg, 'uCarve'),
    uPx: gl.getUniformLocation(erosionProg, 'uPx'),
    uTime: gl.getUniformLocation(erosionProg, 'uTime'),
  };
  var rLoc = {
    uHeight: gl.getUniformLocation(renderProg, 'uHeight'),
    uPx: gl.getUniformLocation(renderProg, 'uPx'),
    uTime: gl.getUniformLocation(renderProg, 'uTime'),
  };

  // ─── Textures and framebuffers ───

  function makeTex(w, h, data) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function makeFB(w, h, data) {
    var tex = makeTex(w, h, data);
    var fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb: fb, tex: tex };
  }

  var N = SIM_W * SIM_H;
  var initData = new Float32Array(N * 4);
  for (var i = 0; i < N; i++) {
    initData[i * 4] = 0.5;
    initData[i * 4 + 3] = 1.0;
  }
  var heightFB = [makeFB(SIM_W, SIM_H, initData), makeFB(SIM_W, SIM_H, initData)];
  var cur = 0;

  var blankBuf = new Float32Array(N * 4);
  for (var j = 0; j < N; j++) blankBuf[j * 4 + 3] = 1.0;
  var carveBuf = new Float32Array(N * 4);
  var carveTex = makeTex(SIM_W, SIM_H, blankBuf);

  // ─── Text rendering ───

  var tCanvas = document.createElement('canvas');
  tCanvas.width = SIM_W;
  tCanvas.height = SIM_H;
  var tCtx = tCanvas.getContext('2d');

  var FONT_SIZE = 40;
  var LINE_H = 52;
  var ML = 0.06;
  var MR = 0.91;
  var MT = 0.10;

  var cx = ML;
  var cy = MT;
  var typed = false;
  var carveFrames = 0;

  function carve(ch) {
    initAudio();

    if (!typed) {
      typed = true;
      promptEl.classList.add('hidden');
    }

    if (ch === '\n') {
      cx = ML;
      cy += LINE_H / SIM_H;
      if (cy > 0.86) cy = MT;
      return;
    }

    tCtx.clearRect(0, 0, SIM_W, SIM_H);
    tCtx.fillStyle = '#fff';
    tCtx.font = FONT_SIZE + 'px Georgia, "Times New Roman", serif';
    tCtx.textBaseline = 'top';

    var px = cx * SIM_W;
    var py = cy * SIM_H;
    tCtx.fillText(ch, px, py);

    var m = tCtx.measureText(ch);
    cx += (m.width + 2) / SIM_W;
    if (cx > MR) {
      cx = ML;
      cy += LINE_H / SIM_H;
      if (cy > 0.86) cy = MT;
    }

    var pix = tCtx.getImageData(0, 0, SIM_W, SIM_H).data;
    for (var i = 0; i < N; i++) {
      carveBuf[i * 4] = (pix[i * 4 + 3] / 255.0) * 0.22;
      carveBuf[i * 4 + 1] = 0;
      carveBuf[i * 4 + 2] = 0;
      carveBuf[i * 4 + 3] = 1.0;
    }

    gl.bindTexture(gl.TEXTURE_2D, carveTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIM_W, SIM_H, gl.RGBA, gl.FLOAT, carveBuf);

    carveFrames = 12;
    chiselSound();
  }

  // ─── Input ───

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') carve('\n');
    else if (e.key.length === 1) carve(e.key);
  });

  var inp = document.createElement('input');
  inp.setAttribute('autocapitalize', 'off');
  inp.setAttribute('autocomplete', 'off');
  inp.setAttribute('autocorrect', 'off');
  inp.style.cssText = 'position:fixed;top:-200px;left:0;opacity:0;width:1px;height:1px;pointer-events:none;';
  document.body.appendChild(inp);
  canvas.addEventListener('click', function () { inp.focus(); });
  inp.addEventListener('input', function () {
    if (inp.value.length > 0) {
      carve(inp.value[inp.value.length - 1]);
      inp.value = '';
    }
  });

  // ─── Main loop ───

  var t = 0;
  var pxArr = [1.0 / SIM_W, 1.0 / SIM_H];

  function frame() {
    t += 0.016;

    // Erosion
    var src = heightFB[cur];
    var dst = heightFB[1 - cur];

    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.viewport(0, 0, SIM_W, SIM_H);
    gl.useProgram(erosionProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(eLoc.uHeight, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, carveTex);
    gl.uniform1i(eLoc.uCarve, 1);

    gl.uniform2fv(eLoc.uPx, pxArr);
    gl.uniform1f(eLoc.uTime, t);

    quad();

    if (carveFrames > 0) {
      carveFrames--;
      if (carveFrames === 0) {
        gl.bindTexture(gl.TEXTURE_2D, carveTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIM_W, SIM_H, gl.RGBA, gl.FLOAT, blankBuf);
      }
    }

    cur = 1 - cur;

    // Render
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, dispW, dispH);
    gl.useProgram(renderProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, dst.tex);
    gl.uniform1i(rLoc.uHeight, 0);

    gl.uniform2fv(rLoc.uPx, pxArr);
    gl.uniform1f(rLoc.uTime, t);

    quad();

    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resizeDisplay);
  resizeDisplay();
  requestAnimationFrame(frame);
})();
