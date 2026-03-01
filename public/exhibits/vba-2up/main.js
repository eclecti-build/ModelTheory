(() => {
  'use strict';

  /** @param {number} x */
  function clamp01(x) {
    return Math.min(1, Math.max(0, x));
  }

  /** @param {number} a @param {number} b @param {number} t */
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('gl'));
  const fallback = /** @type {HTMLElement} */ (document.getElementById('fallback'));
  const runBtn = /** @type {HTMLButtonElement} */ (document.getElementById('runBtn'));
  const shuffleBtn = /** @type {HTMLButtonElement} */ (document.getElementById('shuffleBtn'));
  const soundBtn = /** @type {HTMLButtonElement} */ (document.getElementById('soundBtn'));
  const split = /** @type {HTMLInputElement} */ (document.getElementById('split'));
  const tempo = /** @type {HTMLInputElement} */ (document.getElementById('tempo'));

  const prefersReducedMotion =
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || false;

  const state = {
    t0: performance.now(),
    pointer: { x: 0.5, y: 0.5, moved: false, down: false },
    split: 0.5,
    tempo: 1.0,
    seed: Math.random() * 1000,
    pulse: 0,
    audio: /** @type {null | ReturnType<typeof makeAudio>} */ (null),
    audioOn: false,
  };

  function setSplit(v) {
    state.split = clamp01(v);
    document.documentElement.style.setProperty('--split', String(state.split));
  }
  setSplit(parseFloat(split.value) || 0.5);
  split.addEventListener('input', () => setSplit(parseFloat(split.value) || 0.5), { passive: true });

  function setTempo(v) {
    state.tempo = Math.max(0.1, Math.min(3, v));
  }
  setTempo(parseFloat(tempo.value) || 1);
  tempo.addEventListener('input', () => setTempo(parseFloat(tempo.value) || 1), { passive: true });

  function supportsWebGL() {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
    } catch {
      return false;
    }
  }

  function wireUIForNoWebGL() {
    runBtn.disabled = true;
    shuffleBtn.disabled = true;
    soundBtn.disabled = true;
    split.disabled = true;
    tempo.disabled = true;
  }

  if (!supportsWebGL()) {
    fallback.hidden = false;
    canvas.style.display = 'none';
    wireUIForNoWebGL();
    return;
  }

  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  });

  if (!gl) {
    fallback.hidden = false;
    canvas.style.display = 'none';
    wireUIForNoWebGL();
    return;
  }

  const vsSource = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const fsSource = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_ptr;
uniform float u_seed;
uniform float u_split;
uniform float u_pulse;

float hash21(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i + vec2(0.0, 0.0));
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p){
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.7, 1.2, -1.2, 1.7);
  for(int i=0;i<5;i++){
    v += a * noise(p);
    p = m * p + 0.11;
    a *= 0.55;
  }
  return v;
}

vec3 paper(){
  return vec3(0.969, 0.945, 0.902);
}

vec3 palette(float x, float bias){
  float a = 0.55 + 0.35 * sin(6.2831 * (x + 0.07 * bias));
  float b = 0.55 + 0.35 * sin(6.2831 * (x + 0.33 + 0.09 * bias));
  float c = 0.55 + 0.35 * sin(6.2831 * (x + 0.66 + 0.11 * bias));
  return vec3(a, b, c);
}

float sdfRoundRect(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main(){
  vec2 uv = v_uv;
  vec2 aspect = vec2(u_res.x / u_res.y, 1.0);

  float splitX = clamp(u_split, 0.2, 0.8);
  float gutter = 0.040;

  float isRight = step(splitX + gutter * 0.5, uv.x);
  float inGutter = smoothstep(splitX - gutter*0.5, splitX - gutter*0.3, uv.x)
                 - smoothstep(splitX + gutter*0.3, splitX + gutter*0.5, uv.x);
  inGutter = clamp(inGutter, 0.0, 1.0);

  vec2 localUV = uv;
  if (isRight < 0.5) {
    localUV.x = uv.x / max(1e-4, splitX);
  } else {
    localUV.x = (uv.x - splitX) / max(1e-4, (1.0 - splitX));
  }

  vec2 ptr = u_ptr;
  vec2 ptrLocal = vec2(
    (isRight < 0.5) ? ptr.x / max(1e-4, splitX) : (ptr.x - splitX) / max(1e-4, (1.0 - splitX)),
    ptr.y
  );
  ptrLocal = clamp(ptrLocal, 0.0, 1.0);

  float t = u_time;
  float leftBias = u_seed * 0.17;
  float rightBias = u_seed * 0.23 + 2.0;
  float bias = mix(leftBias, rightBias, isRight);

  vec2 pull = (ptrLocal - localUV);
  float pullLen = length(pull) + 1e-4;
  float pullAmt = exp(-6.0 * pullLen);

  float drift = mix(0.34, 0.42, isRight) + 0.09 * u_pulse;
  vec2 warp = vec2(
    fbm(localUV * 3.2 + vec2(0.0, 0.9 * t) + bias),
    fbm(localUV * 3.2 + vec2(0.9 * t, 0.0) - bias)
  );
  warp = (warp - 0.5) * drift;
  warp += normalize(pull) * pullAmt * (0.18 + 0.18 * u_pulse);

  float field = fbm(localUV * (4.5 + 1.1 * isRight) + warp * 2.3 + vec2(0.2 * t, -0.15 * t) + bias);
  float ribbon = fbm(localUV * (7.5 + 1.8 * isRight) + warp * 4.0 + vec2(0.0, t * 0.35) + bias);
  ribbon = smoothstep(0.35, 0.85, ribbon);

  float grain = noise((uv * u_res / 2.0) + u_seed) - 0.5;

  vec3 base = paper();
  vec3 col = palette(field + 0.09 * ribbon + 0.04 * sin(t * 0.25), bias);
  col = mix(col, vec3(0.985, 0.985, 0.985), 0.16);
  col += grain * 0.055;

  float cardW = mix(0.44, 0.43, isRight);
  float cardH = 0.40;
  vec2 pageCenter = vec2(mix(splitX * 0.5, splitX + (1.0 - splitX) * 0.5, isRight), 0.52);
  vec2 d = uv - pageCenter;
  float sdf = sdfRoundRect(d, vec2(cardW, cardH), 0.045);
  float inside = smoothstep(0.010, -0.010, sdf);

  vec3 page = mix(base, col, 0.84);
  page = mix(page, base, inGutter * 0.96);
  page = mix(page, base, (1.0 - inside) * 0.86);

  float gloss = pow(clamp(1.0 - length((localUV - ptrLocal) * vec2(1.1, 1.0)), 0.0, 1.0), 4.0);
  page += vec3(0.09, 0.09, 0.09) * (0.05 * gloss);

  vec3 outCol = clamp(mix(base, page, 1.0), 0.0, 1.0);
  gl_FragColor = vec4(outCol, 1.0);
}`;

  /** @param {WebGLRenderingContext} gl2 @param {number} type @param {string} source */
  function createShader(gl2, type, source) {
    const sh = gl2.createShader(type);
    if (!sh) return null;
    gl2.shaderSource(sh, source);
    gl2.compileShader(sh);
    if (!gl2.getShaderParameter(sh, gl2.COMPILE_STATUS)) {
      gl2.deleteShader(sh);
      return null;
    }
    return sh;
  }

  /** @param {WebGLRenderingContext} gl2 @param {string} vs @param {string} fs */
  function createProgram(gl2, vs, fs) {
    const v = createShader(gl2, gl2.VERTEX_SHADER, vs);
    const f = createShader(gl2, gl2.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const p = gl2.createProgram();
    if (!p) return null;
    gl2.attachShader(p, v);
    gl2.attachShader(p, f);
    gl2.linkProgram(p);
    gl2.deleteShader(v);
    gl2.deleteShader(f);
    if (!gl2.getProgramParameter(p, gl2.LINK_STATUS)) {
      gl2.deleteProgram(p);
      return null;
    }
    return p;
  }

  const program = createProgram(gl, vsSource, fsSource);
  if (!program) {
    fallback.hidden = false;
    canvas.style.display = 'none';
    wireUIForNoWebGL();
    return;
  }

  const aPosLoc = gl.getAttribLocation(program, 'a_pos');
  const uResLoc = gl.getUniformLocation(program, 'u_res');
  const uTimeLoc = gl.getUniformLocation(program, 'u_time');
  const uPtrLoc = gl.getUniformLocation(program, 'u_ptr');
  const uSeedLoc = gl.getUniformLocation(program, 'u_seed');
  const uSplitLoc = gl.getUniformLocation(program, 'u_split');
  const uPulseLoc = gl.getUniformLocation(program, 'u_pulse');

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  gl.useProgram(program);
  gl.enableVertexAttribArray(aPosLoc);
  gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width * dpr));
    const h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  window.addEventListener('resize', resize, { passive: true });
  resize();

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(1 - y);
    state.pointer.moved = true;
  }

  window.addEventListener(
    'pointermove',
    (e) => {
      setPointerFromEvent(e);
      if (state.audioOn && state.audio) state.audio.update(true);
    },
    { passive: true },
  );
  window.addEventListener(
    'pointerdown',
    (e) => {
      state.pointer.down = true;
      setPointerFromEvent(e);
    },
    { passive: true },
  );
  window.addEventListener(
    'pointerup',
    () => {
      state.pointer.down = false;
    },
    { passive: true },
  );

  function reseed() {
    state.seed = Math.random() * 1000;
  }

  function runPulse() {
    state.pulse = 1;
    if (state.audioOn && state.audio) state.audio.pulse(0.9);
  }

  runBtn.addEventListener('click', () => runPulse(), { passive: true });
  shuffleBtn.addEventListener('click', () => reseed(), { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'r' || e.key === 'R') runPulse();
    if (e.key === 's' || e.key === 'S') reseed();
    if (e.key === 'm' || e.key === 'M') toggleAudio();
  });

  function makeAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    const ctx = new AudioContext();

    const master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.65;
    filter.connect(master);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 220;
    const gainA = ctx.createGain();
    gainA.gain.value = 0.20;
    oscA.connect(gainA).connect(filter);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 330;
    const gainB = ctx.createGain();
    gainB.gain.value = 0.12;
    oscB.connect(gainB).connect(filter);

    oscA.start();
    oscB.start();

    const noiseLen = 1 * ctx.sampleRate;
    const buf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = (Math.random() * 2 - 1) * 0.18;

    function pulse(strength) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.0;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 650;
      src.connect(hp);
      hp.connect(g);
      g.connect(master);

      const t0 = ctx.currentTime;
      g.gain.setValueAtTime(0.0, t0);
      g.gain.linearRampToValueAtTime(0.10 * strength, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.18);
      src.start();
      src.stop(t0 + 0.20);
    }

    function update(force = false) {
      const now = ctx.currentTime;
      const px = state.pointer.moved || force ? state.pointer.x : 0.5;
      const py = state.pointer.moved || force ? state.pointer.y : 0.5;

      const t = timeSeconds();
      const baseA = 170 + 120 * px;
      const baseB = 240 + 170 * (1 - py);
      const wobble = 18 * Math.sin(t * 0.6) + 12 * Math.sin(t * 0.23 + 1.4);

      oscA.frequency.setTargetAtTime(baseA + wobble, now, 0.03);
      oscB.frequency.setTargetAtTime(baseB - wobble * 0.6, now, 0.03);

      const cutoff = 900 + 1300 * (0.25 + 0.75 * (px * (1 - py)));
      filter.frequency.setTargetAtTime(cutoff, now, 0.05);
    }

    return { ctx, master, filter, oscA, oscB, pulse, update };
  }

  async function toggleAudio() {
    if (prefersReducedMotion) return;
    if (!state.audio) state.audio = makeAudio();
    if (!state.audio) return;

    const { ctx, master } = state.audio;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return;
      }
    }

    state.audioOn = !state.audioOn;
    soundBtn.setAttribute('aria-pressed', String(state.audioOn));
    soundBtn.textContent = state.audioOn ? 'Sound on' : 'Sound off';

    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(state.audioOn ? 0.12 : 0.0, now + 0.12);
    if (state.audioOn) state.audio.update(true);
  }
  soundBtn.addEventListener('click', () => toggleAudio(), { passive: true });

  function timeSeconds() {
    const raw = (performance.now() - state.t0) / 1000;
    const scale = prefersReducedMotion ? 0.28 : 1.0;
    return raw * scale * state.tempo;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    state.pulse = Math.max(0, state.pulse - dt * 0.9);

    resize();
    const t = timeSeconds();

    gl.useProgram(program);
    gl.uniform2f(uResLoc, canvas.width, canvas.height);
    gl.uniform1f(uTimeLoc, t);
    gl.uniform2f(uPtrLoc, state.pointer.x, state.pointer.y);
    gl.uniform1f(uSeedLoc, state.seed);
    gl.uniform1f(uSplitLoc, state.split);
    gl.uniform1f(uPulseLoc, state.pulse);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (state.audioOn && state.audio) state.audio.update();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Gentle first interaction: enable sound if Run is clicked twice quickly.
  let runLast = 0;
  runBtn.addEventListener('click', async () => {
    const now = performance.now();
    if (now - runLast < 450 && !state.audioOn) await toggleAudio();
    runLast = now;
  });
})();
