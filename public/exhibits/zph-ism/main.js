(() => {
  const canvas = document.getElementById('c');
  const meta = document.getElementById('meta');
  const toggleBtn = document.getElementById('toggle');
  if (!canvas || !meta || !toggleBtn) return;

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

  const state = {
    mode: 0,
    pointer: { x: 0.5, y: 0.5, down: false },
    t0: performance.now(),
    last: performance.now(),
    frames: 0,
    fps: 0,
  };

  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  function resizeCanvasToDisplaySize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  }

  function addPointerListeners() {
    const onMove = (clientX, clientY) => {
      const r = canvas.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      state.pointer.x = clamp01((clientX - r.left) / r.width);
      state.pointer.y = clamp01((clientY - r.top) / r.height);
    };

    window.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY), { passive: true });
    window.addEventListener('pointerdown', (e) => {
      state.pointer.down = true;
      onMove(e.clientX, e.clientY);
    }, { passive: true });
    window.addEventListener('pointerup', () => {
      state.pointer.down = false;
    }, { passive: true });
  }

  function createGL() {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false });
    if (gl) return gl;
    return canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
  }

  function compileShader(gl, type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || 'Shader compile failed';
      gl.deleteShader(s);
      throw new Error(log);
    }
    return s;
  }

  function linkProgram(gl, vsSource, fsSource) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p) || 'Program link failed';
      gl.deleteProgram(p);
      throw new Error(log);
    }
    return p;
  }

  function runWebGL(gl) {
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
    const vsrc = isWebGL2 ? `#version 300 es
precision highp float;
out vec2 vUv;
const vec2 pos[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
void main(){
  vec2 p = pos[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
` : `
precision highp float;
attribute vec2 aPos;
varying vec2 vUv;
void main(){
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

    const fsrcCommon = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uMode;

float hash21(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

vec3 palette(float t){
  vec3 a = vec3(0.05, 0.06, 0.09);
  vec3 b = vec3(0.15, 0.13, 0.22);
  vec3 c = vec3(0.60, 0.45, 0.92);
  vec3 d = vec3(0.10, 0.18, 0.25);
  return a + b * cos(6.28318 * (c * t + d));
}
`;

    const fsrc = isWebGL2 ? `#version 300 es
${fsrcCommon}
in vec2 vUv;
out vec4 outColor;
void main(){
  vec2 uv = vUv;
  vec2 px = (uv * uRes) / min(uRes.x, uRes.y);
  vec2 p = px - vec2(0.5 * uRes.x / min(uRes.x, uRes.y), 0.5 * uRes.y / min(uRes.x, uRes.y));

  vec2 q = p;
  float t = uTime;
  vec2 m = (uPointer - 0.5) * 0.9;
  float r = length(p - m);

  float swirl = 0.55 * exp(-2.8 * r) * sin(3.0 * r - 1.2 * t);
  float drift = 0.12 * sin(1.4 * p.y + 0.7 * t) + 0.10 * cos(1.1 * p.x - 0.8 * t);
  q += (p.yx * vec2(1.0, -1.0)) * swirl;
  q += vec2(drift, -drift);

  float n1 = noise(q * 3.2 + vec2(0.0, 0.1 * t));
  float n2 = noise(q * 9.0 - vec2(0.12 * t, 0.0));
  float n3 = noise(q * 18.0 + vec2(0.03 * t, 0.04 * t));

  float band = smoothstep(0.0, 0.9, n1) * (0.35 + 0.65 * n2);
  float ink = pow(clamp(band, 0.0, 1.0), 1.4);

  float scan = 0.84 + 0.16 * sin((uv.y * uRes.y) * 0.035 + t * 2.0);
  float grit = (n3 - 0.5) * (0.12 + 0.22 * smoothstep(0.05, 0.55, r));

  float mood = uMode;
  float edge = smoothstep(0.48, 0.02, abs(fract((q.x + q.y) * 0.8 + 0.05 * t) - 0.5));
  float glyph = edge * (0.2 + 0.8 * noise(q * 2.0 + 1.7));

  float mixv = mix(ink, 0.55 * ink + 0.55 * glyph, mood);
  vec3 col = palette(0.22 + 0.65 * mixv + 0.08 * sin(0.8 * t));

  col *= scan;
  col += grit;

  float vign = smoothstep(1.15, 0.2, length(p));
  col *= vign;

  outColor = vec4(col, 1.0);
}
` : `
${fsrcCommon}
varying vec2 vUv;
void main(){
  vec2 uv = vUv;
  vec2 px = (uv * uRes) / min(uRes.x, uRes.y);
  vec2 p = px - vec2(0.5 * uRes.x / min(uRes.x, uRes.y), 0.5 * uRes.y / min(uRes.x, uRes.y));

  vec2 q = p;
  float t = uTime;
  vec2 m = (uPointer - 0.5) * 0.9;
  float r = length(p - m);

  float swirl = 0.55 * exp(-2.8 * r) * sin(3.0 * r - 1.2 * t);
  float drift = 0.12 * sin(1.4 * p.y + 0.7 * t) + 0.10 * cos(1.1 * p.x - 0.8 * t);
  q += (p.yx * vec2(1.0, -1.0)) * swirl;
  q += vec2(drift, -drift);

  float n1 = noise(q * 3.2 + vec2(0.0, 0.1 * t));
  float n2 = noise(q * 9.0 - vec2(0.12 * t, 0.0));
  float n3 = noise(q * 18.0 + vec2(0.03 * t, 0.04 * t));

  float band = smoothstep(0.0, 0.9, n1) * (0.35 + 0.65 * n2);
  float ink = pow(clamp(band, 0.0, 1.0), 1.4);

  float scan = 0.84 + 0.16 * sin((uv.y * uRes.y) * 0.035 + t * 2.0);
  float grit = (n3 - 0.5) * (0.12 + 0.22 * smoothstep(0.05, 0.55, r));

  float mood = uMode;
  float edge = smoothstep(0.48, 0.02, abs(fract((q.x + q.y) * 0.8 + 0.05 * t) - 0.5));
  float glyph = edge * (0.2 + 0.8 * noise(q * 2.0 + 1.7));

  float mixv = mix(ink, 0.55 * ink + 0.55 * glyph, mood);
  vec3 col = palette(0.22 + 0.65 * mixv + 0.08 * sin(0.8 * t));

  col *= scan;
  col += grit;

  float vign = smoothstep(1.15, 0.2, length(p));
  col *= vign;

  gl_FragColor = vec4(col, 1.0);
}
`;

    let program;
    try {
      program = linkProgram(gl, vsrc, fsrc);
    } catch (err) {
      throw err;
    }

    gl.useProgram(program);

    let vao = null;
    if (isWebGL2) {
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
    } else {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }

    const uRes = gl.getUniformLocation(program, 'uRes');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uPointer = gl.getUniformLocation(program, 'uPointer');
    const uMode = gl.getUniformLocation(program, 'uMode');

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const render = (now) => {
      resizeCanvasToDisplaySize();
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

      const t = prefersReducedMotion ? 0 : (now - state.t0) / 1000;
      gl.uniform2f(uRes, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uPointer, state.pointer.x, 1 - state.pointer.y);
      gl.uniform1f(uMode, state.mode);

      if (isWebGL2) gl.drawArrays(gl.TRIANGLES, 0, 3);
      else gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    return { kind: 'webgl', render };
  }

  function runCanvas2D() {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas unavailable');

    let seed = 1;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const render = (now) => {
      resizeCanvasToDisplaySize();
      const w = canvas.width;
      const h = canvas.height;
      const t = prefersReducedMotion ? 0 : (now - state.t0) / 1000;

      const cx = state.pointer.x * w;
      const cy = state.pointer.y * h;

      const g = ctx.createRadialGradient(cx, cy, 0, w * 0.5, h * 0.5, Math.max(w, h));
      const m = state.mode;
      if (m < 0.5) {
        g.addColorStop(0, 'rgba(165,140,255,0.25)');
        g.addColorStop(0.35, 'rgba(60,70,110,0.20)');
        g.addColorStop(1, 'rgba(7,8,11,1)');
      } else {
        g.addColorStop(0, 'rgba(120,235,210,0.22)');
        g.addColorStop(0.35, 'rgba(120,140,255,0.16)');
        g.addColorStop(1, 'rgba(7,8,11,1)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'screen';
      ctx.lineWidth = Math.max(1, Math.floor(Math.min(w, h) * 0.002));
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + 0.25 * Math.sin(t * 0.6);
        const r = (0.08 + 0.38 * rand()) * Math.min(w, h);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        ctx.strokeStyle = `rgba(244,245,255,${0.04 + 0.08 * rand()})`;
        ctx.beginPath();
        ctx.arc(x, y, 18 + 110 * rand(), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';

      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const grain = m < 0.5 ? 10 : 16;
      for (let i = 0; i < d.length; i += 4) {
        const n = (rand() - 0.5) * grain;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      }
      ctx.putImageData(img, 0, 0);
    };

    return { kind: '2d', render };
  }

  function setupUI(rendererKind) {
    const text = rendererKind === 'webgl' ? 'WebGL' : 'Canvas';
    meta.textContent = `${text} mode. Pointer x=${state.pointer.x.toFixed(2)} y=${state.pointer.y.toFixed(2)}.`;

    const setModeLabel = () => {
      toggleBtn.textContent = state.mode < 0.5 ? 'Change' : 'Change back';
    };

    toggleBtn.addEventListener('click', () => {
      state.mode = state.mode < 0.5 ? 1 : 0;
      setModeLabel();
    });

    setModeLabel();
  }

  function loop(renderer) {
    const tick = (now) => {
      const dt = now - state.last;
      state.last = now;
      state.frames++;
      if (state.frames % 20 === 0) {
        state.fps = dt > 0 ? Math.round(1000 / dt) : state.fps;
        meta.textContent = `${renderer.kind} mode. fps~${state.fps}. pointer x=${state.pointer.x.toFixed(2)} y=${state.pointer.y.toFixed(2)}.`;
      }

      renderer.render(now);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  addPointerListeners();
  resizeCanvasToDisplaySize();

  let renderer;
  try {
    const gl = createGL();
    if (!gl) throw new Error('WebGL unavailable');
    renderer = runWebGL(gl);
  } catch (err) {
    renderer = runCanvas2D();
  }

  setupUI(renderer.kind);
  loop(renderer);
})();
