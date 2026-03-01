(() => {
  const canvas = document.getElementById("gl");
  const overlay = document.getElementById("overlay");
  const fallbackWrap = document.getElementById("fallback");
  const soundBtn = document.getElementById("soundBtn");
  const resetBtn = document.getElementById("resetBtn");

  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** @type {{x:number,y:number,r:number,s:number,life:number}[]} */
  let lenses = [];
  const MAX_LENSES = 10;

  let pointer = { x: 0.5, y: 0.5, down: false, movedAt: performance.now() };

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const now = () => performance.now();

  function setCanvasSize(gl) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      return true;
    }
    return false;
  }

  function fallbackStart() {
    fallbackWrap.hidden = false;
    overlay.style.display = "grid";
    const r1 = document.getElementById("r1");
    const r2 = document.getElementById("r2");
    const r3 = document.getElementById("r3");

    function pathFor(t, amp, phase) {
      const pts = [];
      const cx = 400;
      const cy = 250;
      const a = 310;
      const b = 180;
      const wob = amp;
      for (let i = 0; i <= 120; i++) {
        const u = (i / 120) * Math.PI * 2;
        const k1 = Math.sin(u * 3 + t * 0.0012 + phase);
        const k2 = Math.cos(u * 2 - t * 0.001 + phase * 0.7);
        const rr = 1.0 + wob * 0.18 * k1 + wob * 0.1 * k2;
        const x = cx + Math.cos(u) * a * rr;
        const y = cy + Math.sin(u) * b * rr;
        pts.push([x, y]);
      }
      let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
      for (let i = 1; i < pts.length; i++) {
        d += ` L ${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)}`;
      }
      d += " Z";
      return d;
    }

    function tick(t) {
      r1.setAttribute("d", pathFor(t, 1.0, 0.0));
      r2.setAttribute("d", pathFor(t, 0.7, 1.2));
      r3.setAttribute("d", pathFor(t, 0.45, 2.4));
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function compileShader(gl, type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(s) || "Unknown shader error";
      gl.deleteShader(s);
      throw new Error(info);
    }
    return s;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(p) || "Unknown program link error";
      gl.deleteProgram(p);
      throw new Error(info);
    }
    return p;
  }

  const vs = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  const fs = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uPointerDown;
uniform int uLensCount;
uniform vec4 uLenses[10]; // xy, r, s
uniform float uMotion;

float hash21(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}

float noise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p){
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for(int i=0;i<5;i++){
    v += a * noise(p);
    p = m * p + float(i) * 0.07;
    a *= 0.55;
  }
  return v;
}

vec2 lensWarp(vec2 uv){
  vec2 p = uv;
  vec2 drift = vec2(
    fbm(uv * 2.3 + vec2(0.0, uTime*0.00015)),
    fbm(uv * 2.3 + vec2(4.0, -uTime*0.00012))
  );
  p += (drift - 0.5) * 0.04 * uMotion;

  for(int i=0;i<10;i++){
    if(i >= uLensCount) break;
    vec4 L = uLenses[i];
    vec2 c = L.xy;
    float r = max(0.02, L.z);
    float s = L.w;
    vec2 d = p - c;
    float dist = length(d);
    float w = exp(- (dist*dist) / (r*r));
    vec2 dir = dist > 1e-5 ? d / dist : vec2(0.0, 1.0);
    p += dir * w * s * 0.055;
    p += vec2(-dir.y, dir.x) * w * s * 0.02;
  }

  vec2 dP = p - uPointer;
  float dp = length(dP);
  float wP = exp(- (dp*dp) / 0.03);
  p += normalize(dP + 1e-5) * wP * 0.025 * uPointerDown;
  return p;
}

void main(){
  vec2 uv = vUv;
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  vec2 p = lensWarp(uv);

  float t = uTime * 0.00055;
  vec2 q = (p - 0.5) * asp;
  float n1 = fbm(q * 2.3 + vec2(t, -t*1.1));
  float n2 = fbm(q * 4.7 + vec2(-t*0.7, t*0.9));
  float field = 0.65*n1 + 0.45*n2;

  float lines = sin((field * 10.5 + fbm(q*1.2 + 2.0) * 1.2) * 6.2831);
  float strokes = smoothstep(0.55, 0.98, abs(lines));
  strokes *= 0.85 + 0.25 * fbm(q*9.0 + 5.0);
  strokes = pow(strokes, 1.4);

  float wash = fbm(q * 1.1 + vec2(13.0, 7.0) + t*0.2);
  wash = smoothstep(0.15, 0.92, wash);

  vec3 paper = vec3(0.96, 0.94, 0.90);
  vec3 sky = vec3(0.88, 0.93, 1.00);
  vec3 peach = vec3(1.00, 0.91, 0.84);
  vec3 ink = vec3(0.12, 0.12, 0.18);

  vec2 g = (uv - 0.5) * asp;
  float vign = smoothstep(0.98, 0.25, dot(g,g));
  vec3 tint = mix(peach, sky, 0.55 + 0.45 * sin(t*1.7 + uv.x*2.0));
  vec3 base = paper + (tint - paper) * (0.18 + 0.22*wash) * vign;

  float inkAmt = strokes * 0.62;
  vec3 col = mix(base, ink, inkAmt);

  float grain = noise(uv * uRes * 0.35) - 0.5;
  col += grain * 0.035;

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  /** @type {WebGL2RenderingContext | null} */
  let gl = null;
  try {
    gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });
  } catch {
    gl = null;
  }

  if (!gl) {
    canvas.style.display = "none";
    fallbackStart();
    return;
  }

  let program;
  try {
    program = createProgram(gl, vs, fs);
  } catch {
    canvas.style.display = "none";
    fallbackStart();
    return;
  }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  gl.useProgram(program);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, "uRes");
  const uTime = gl.getUniformLocation(program, "uTime");
  const uPointer = gl.getUniformLocation(program, "uPointer");
  const uPointerDown = gl.getUniformLocation(program, "uPointerDown");
  const uLensCount = gl.getUniformLocation(program, "uLensCount");
  const uLenses = gl.getUniformLocation(program, "uLenses[0]");
  const uMotion = gl.getUniformLocation(program, "uMotion");

  const lensPacked = new Float32Array(MAX_LENSES * 4);

  function updatePointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    pointer.x = clamp01(x);
    pointer.y = clamp01(1 - y);
    pointer.movedAt = now();
  }

  function stampLens(x, y) {
    const r = 0.09 + Math.random() * 0.08;
    const s = (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.9);
    lenses.unshift({ x, y, r, s, life: 1.0 });
    lenses = lenses.slice(0, MAX_LENSES);
  }

  function resetLenses() {
    lenses = [];
  }

  function isInsidePanel(target) {
    if (!target || typeof target !== "object") return false;
    const el = /** @type {Element} */ (target);
    return typeof el.closest === "function" && !!el.closest("#panel");
  }

  window.addEventListener(
    "pointermove",
    (e) => {
      updatePointerFromEvent(e);
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (isInsidePanel(e.target)) return;
      pointer.down = true;
      updatePointerFromEvent(e);
      stampLens(pointer.x, pointer.y);
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );

  resetBtn.addEventListener("click", () => {
    resetLenses();
  });

  // Audio, optional and subtle.
  /** @type {AudioContext | null} */
  let audio = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {{osc: OscillatorNode, gain: GainNode} | null} */
  let voice = null;
  let soundEnabled = false;

  function ensureAudio() {
    if (audio) return audio;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audio = new Ctx();
    master = audio.createGain();
    master.gain.value = 0.0;
    master.connect(audio.destination);
    return audio;
  }

  function setSound(on) {
    soundEnabled = on;
    soundBtn.textContent = on ? "Disable sound" : "Enable sound";
    if (!ensureAudio()) {
      soundBtn.textContent = "Sound not supported";
      soundBtn.disabled = true;
      return;
    }
    if (!audio || !master) return;
    if (on) {
      audio.resume?.();
      master.gain.cancelScheduledValues(audio.currentTime);
      master.gain.setTargetAtTime(0.08, audio.currentTime, 0.06);
      if (!voice) {
        const osc = audio.createOscillator();
        const g = audio.createGain();
        g.gain.value = 0.0;
        osc.type = "sine";
        osc.frequency.value = 196;
        osc.connect(g);
        g.connect(master);
        osc.start();
        voice = { osc, gain: g };
      }
    } else {
      master.gain.cancelScheduledValues(audio.currentTime);
      master.gain.setTargetAtTime(0.0, audio.currentTime, 0.05);
    }
  }

  soundBtn.addEventListener("click", () => {
    setSound(!soundEnabled);
  });

  function audioTick(t) {
    if (!soundEnabled || !audio || !voice) return;
    const activity = Math.min(1, (now() - pointer.movedAt) / 1200);
    const hush = 1 - activity;
    const wob = Math.sin(t * 0.0007) * 0.5 + 0.5;
    const targetHz = 164 + wob * 84 + (pointer.x - 0.5) * 30;
    const targetAmp = 0.035 + hush * 0.02 + (pointer.down ? 0.02 : 0);
    voice.osc.frequency.setTargetAtTime(targetHz, audio.currentTime, 0.04);
    voice.gain.gain.setTargetAtTime(targetAmp, audio.currentTime, 0.06);
  }

  function draw(t) {
    setCanvasSize(gl);

    // gently fade lens influence over time
    const dt = 0.016;
    for (const L of lenses) L.life = Math.max(0, L.life - dt * 0.012);

    const used = lenses.filter((L) => L.life > 0.001);
    for (let i = 0; i < MAX_LENSES; i++) {
      const L = used[i];
      if (!L) {
        lensPacked[i * 4 + 0] = 0;
        lensPacked[i * 4 + 1] = 0;
        lensPacked[i * 4 + 2] = 0;
        lensPacked[i * 4 + 3] = 0;
      } else {
        lensPacked[i * 4 + 0] = L.x;
        lensPacked[i * 4 + 1] = L.y;
        lensPacked[i * 4 + 2] = L.r;
        lensPacked[i * 4 + 3] = L.s * L.life;
      }
    }

    gl.useProgram(program);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uPointer, pointer.x, pointer.y);
    gl.uniform1f(uPointerDown, pointer.down ? 1 : 0);
    gl.uniform1i(uLensCount, Math.min(MAX_LENSES, used.length));
    gl.uniform4fv(uLenses, lensPacked);
    gl.uniform1f(uMotion, prefersReducedMotion ? 0.25 : 1.0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    audioTick(t);
    requestAnimationFrame(draw);
  }

  // A gentle initial lens set so it starts alive.
  for (let i = 0; i < 4; i++) {
    stampLens(0.25 + i * 0.18, 0.65 - i * 0.08);
  }

  requestAnimationFrame(draw);
})();
