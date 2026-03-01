(() => {
  const canvas = document.getElementById('gl');
  const panel = document.getElementById('panel');
  const statusEl = document.getElementById('status');
  const fallback = document.getElementById('fallback');
  const svgWrap = document.getElementById('svgWrap');

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const palettes = [
    {
      name: 'Apricot',
      paper: [0.965, 0.941, 0.902],
      a: [0.20, 0.36, 0.52],
      b: [0.96, 0.64, 0.46],
      c: [0.54, 0.78, 0.66],
      d: [0.98, 0.86, 0.64],
    },
    {
      name: 'Mint Tea',
      paper: [0.962, 0.949, 0.916],
      a: [0.16, 0.43, 0.40],
      b: [0.90, 0.58, 0.66],
      c: [0.62, 0.78, 0.55],
      d: [0.98, 0.88, 0.70],
    },
    {
      name: 'Blue Hour (not dark)',
      paper: [0.955, 0.943, 0.914],
      a: [0.22, 0.36, 0.62],
      b: [0.95, 0.76, 0.52],
      c: [0.72, 0.70, 0.86],
      d: [0.98, 0.90, 0.72],
    },
    {
      name: 'Rose Clay',
      paper: [0.966, 0.944, 0.922],
      a: [0.46, 0.28, 0.36],
      b: [0.90, 0.52, 0.44],
      c: [0.66, 0.76, 0.74],
      d: [0.99, 0.89, 0.74],
    },
  ];

  function randomSeed() {
    const t = (crypto?.getRandomValues?.(new Uint32Array(2)) ?? [Math.random() * 0xffffffff, Math.random() * 0xffffffff]);
    return [((t[0] >>> 0) / 0xffffffff) * 999.0, ((t[1] >>> 0) / 0xffffffff) * 999.0];
  }

  function pickPalette(i = null) {
    const idx = i == null ? Math.floor(Math.random() * palettes.length) : ((i % palettes.length) + palettes.length) % palettes.length;
    return { idx, ...palettes[idx] };
  }

  const state = {
    dpr: 1,
    w: 1,
    h: 1,
    t0: performance.now(),
    paused: prefersReducedMotion,
    pauseAt: 0,
    pointer: { x: 0.5, y: 0.5, down: false, vx: 0, vy: 0 },
    pointerSmooth: { x: 0.5, y: 0.5, dx: 0, dy: 0 },
    seed: randomSeed(),
    grain: prefersReducedMotion ? 0.45 : 0.32,
    palette: pickPalette(),
    help: false,
  };

  function setStatus(text) {
    if (!statusEl) return;
    statusEl.textContent = text;
  }

  const vert = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const frag = `
    precision highp float;
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_ptr;
    uniform vec2 u_ptrVel;
    uniform vec2 u_seed;
    uniform float u_grain;
    uniform vec3 u_paper;
    uniform vec3 u_a;
    uniform vec3 u_b;
    uniform vec3 u_c;
    uniform vec3 u_d;

    float hash12(vec2 p){
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    float noise(vec2 p){
      vec2 i = floor(p);
      vec2 f = fract(p);
      float a = hash12(i);
      float b = hash12(i + vec2(1.0, 0.0));
      float c = hash12(i + vec2(0.0, 1.0));
      float d = hash12(i + vec2(1.0, 1.0));
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    mat2 rot(float a){
      float s = sin(a), c = cos(a);
      return mat2(c, -s, s, c);
    }

    float fbm(vec2 p){
      float v = 0.0;
      float a = 0.55;
      vec2 shift = vec2(19.2, 11.7);
      mat2 m = rot(0.6);
      for(int i=0;i<5;i++){
        v += a * noise(p);
        p = m * p * 2.03 + shift;
        a *= 0.52;
      }
      return v;
    }

    vec3 palette(float t){
      vec3 col = u_a + u_b * cos(6.28318 * (u_c * t + u_d));
      return clamp(col, 0.0, 1.0);
    }

    float contour(float x, float lines, float width){
      float f = fract(x * lines);
      float d = min(f, 1.0 - f);
      return 1.0 - smoothstep(width, width * 2.5, d);
    }

    void main(){
      vec2 uv = v_uv;
      vec2 p = (uv - 0.5);
      p.x *= u_res.x / u_res.y;

      vec2 ptr = (u_ptr - 0.5);
      ptr.x *= u_res.x / u_res.y;
      float dptr = length(p - ptr);

      float t = u_time;
      float drift = 0.08 * t;
      vec2 q = p * 1.65 + u_seed * 0.013;
      q += vec2(drift, -0.6 * drift);

      float swirl = 0.9 * exp(-2.3 * dptr);
      q += swirl * rot(1.2 + 2.2 * fbm(p * 0.8 + u_seed * 0.01)) * (p - ptr);
      q += 0.10 * vec2(u_ptrVel.y, -u_ptrVel.x);

      vec2 w = q;
      w += 0.62 * vec2(fbm(q + 0.8), fbm(q - 0.7));
      w += 0.22 * vec2(fbm(q * 2.1 + 2.2), fbm(q * 2.0 - 1.9));

      float field = fbm(w * 1.15);
      float ridges = 1.0 - abs(2.0 * field - 1.0);

      float c1 = contour(field + 0.04 * fbm(w * 3.0), 12.0, 0.032);
      float c2 = contour(field + 0.05 * fbm(w * 2.2 + 1.1), 22.0, 0.018);
      float lines = 0.55 * c1 + 0.35 * c2;
      lines *= 0.75 + 0.25 * smoothstep(0.02, 0.35, dptr);

      float colorT = field * 0.92 + 0.08 * ridges;
      vec3 ink = palette(colorT);

      vec3 paper = u_paper;
      float vign = smoothstep(1.15, 0.35, length(p));
      paper = mix(paper * 0.99, paper, vign);

      float wash = smoothstep(0.0, 1.0, colorT);
      vec3 col = mix(paper, mix(paper, ink, 0.80), 0.72 * wash);

      vec3 lineInk = mix(vec3(0.14, 0.18, 0.22), ink, 0.45);
      col = mix(col, lineInk, 0.22 * lines);

      float grainN = noise((uv * u_res.xy) * (0.55 + 1.8 * u_grain) + u_seed * 5.0);
      grainN = grainN * 2.0 - 1.0;
      col += 0.032 * u_grain * grainN;

      float glint = smoothstep(0.0, 1.0, fbm(p * 2.0 + u_seed * 0.07));
      col = mix(col, col + vec3(0.03, 0.02, 0.01) * glint, 0.28);

      col = pow(clamp(col, 0.0, 1.0), vec3(1.0/1.02));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function createGL() {
    const gl =
      canvas.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false }) ||
      canvas.getContext('experimental-webgl', { antialias: true, alpha: false, premultipliedAlpha: false });
    return gl;
  }

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh) || 'Unknown shader compile error';
      gl.deleteShader(sh);
      throw new Error(info);
    }
    return sh;
  }

  function link(gl, vs, fs) {
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog) || 'Unknown program link error';
      gl.deleteProgram(prog);
      throw new Error(info);
    }
    return prog;
  }

  function fit() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    state.dpr = dpr;
    state.w = w;
    state.h = h;
    canvas.width = w;
    canvas.height = h;
  }

  function showFallback(reason) {
    try {
      canvas.style.display = 'none';
    } catch {}
    if (fallback) fallback.hidden = false;
    setStatus(reason || 'WebGL unavailable');
    mountFallbackSVG();
  }

  let gl = null;
  let prog = null;
  let buf = null;
  let loc = null;

  function init() {
    fit();
    gl = createGL();
    if (!gl) {
      showFallback('WebGL not available');
      return;
    }

    let vs;
    let fs;
    try {
      vs = compile(gl, gl.VERTEX_SHADER, vert);
      fs = compile(gl, gl.FRAGMENT_SHADER, frag);
      prog = link(gl, vs, fs);
    } catch (e) {
      showFallback('Shader error');
      return;
    } finally {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
    }

    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    loc = {
      aPos,
      u_res: gl.getUniformLocation(prog, 'u_res'),
      u_time: gl.getUniformLocation(prog, 'u_time'),
      u_ptr: gl.getUniformLocation(prog, 'u_ptr'),
      u_ptrVel: gl.getUniformLocation(prog, 'u_ptrVel'),
      u_seed: gl.getUniformLocation(prog, 'u_seed'),
      u_grain: gl.getUniformLocation(prog, 'u_grain'),
      u_paper: gl.getUniformLocation(prog, 'u_paper'),
      u_a: gl.getUniformLocation(prog, 'u_a'),
      u_b: gl.getUniformLocation(prog, 'u_b'),
      u_c: gl.getUniformLocation(prog, 'u_c'),
      u_d: gl.getUniformLocation(prog, 'u_d'),
    };

    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.viewport(0, 0, state.w, state.h);
    gl.clearColor(1, 1, 1, 1);

    applyPalette(state.palette);
    setStatus(statusText());

    requestAnimationFrame(frame);
  }

  function applyPalette(p) {
    if (!gl || !loc) return;
    gl.useProgram(prog);
    gl.uniform3f(loc.u_paper, p.paper[0], p.paper[1], p.paper[2]);
    gl.uniform3f(loc.u_a, p.a[0], p.a[1], p.a[2]);
    gl.uniform3f(loc.u_b, p.b[0], p.b[1], p.b[2]);
    gl.uniform3f(loc.u_c, p.c[0], p.c[1], p.c[2]);
    gl.uniform3f(loc.u_d, p.d[0], p.d[1], p.d[2]);
    document.documentElement.style.background = `rgb(${Math.round(p.paper[0] * 255)}, ${Math.round(p.paper[1] * 255)}, ${Math.round(p.paper[2] * 255)})`;
    document.body.style.background = document.documentElement.style.background;
  }

  function statusText(extra = '') {
    const g = Math.round(state.grain * 100);
    const pause = state.paused ? 'paused' : 'live';
    const tail = extra ? `, ${extra}` : '';
    return `${state.palette.name}, grain ${g}%, ${pause}${tail}`;
  }

  function nowTimeMs(now) {
    if (!state.paused) return now - state.t0;
    return state.pauseAt - state.t0;
  }

  function frame(now) {
    if (!gl || !prog) return;

    const rect = canvas.getBoundingClientRect();
    const target = {
      x: clamp(state.pointer.x, 0, 1),
      y: clamp(state.pointer.y, 0, 1),
    };

    const s = state.pointerSmooth;
    const k = state.pointer.down ? 0.18 : 0.10;
    const px = s.x;
    const py = s.y;
    s.x = lerp(s.x, target.x, k);
    s.y = lerp(s.y, target.y, k);
    s.dx = lerp(s.dx, s.x - px, 0.22);
    s.dy = lerp(s.dy, s.y - py, 0.22);

    const w = Math.max(1, Math.floor(rect.width * state.dpr));
    const h = Math.max(1, Math.floor(rect.height * state.dpr));
    if (w !== state.w || h !== state.h) {
      fit();
      gl.viewport(0, 0, state.w, state.h);
    }

    gl.useProgram(prog);
    gl.uniform2f(loc.u_res, state.w, state.h);

    const tms = nowTimeMs(now);
    const t = tms * 0.001;
    gl.uniform1f(loc.u_time, t);
    gl.uniform2f(loc.u_ptr, s.x, s.y);
    gl.uniform2f(loc.u_ptrVel, s.dx, s.dy);
    gl.uniform2f(loc.u_seed, state.seed[0], state.seed[1]);
    gl.uniform1f(loc.u_grain, state.grain);

    gl.drawArrays(gl.TRIANGLES, 0, 3);

    requestAnimationFrame(frame);
  }

  function reroll(alsoPalette) {
    state.seed = randomSeed();
    if (alsoPalette) state.palette = pickPalette();
    applyPalette(state.palette);
    setStatus(statusText(alsoPalette ? 'new palette' : 'rerolled'));
    window.setTimeout(() => setStatus(statusText()), 900);
  }

  function toggleHelp() {
    state.help = !state.help;
    if (panel) panel.hidden = !state.help;
    setStatus(statusText(state.help ? 'help on' : 'help off'));
    window.setTimeout(() => setStatus(statusText()), 900);
  }

  function togglePause() {
    if (!state.paused) {
      state.paused = true;
      state.pauseAt = performance.now();
    } else {
      state.paused = false;
      const pausedDur = performance.now() - state.pauseAt;
      state.t0 += pausedDur;
    }
    setStatus(statusText());
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    state.pointer.x = clamp(x, 0, 1);
    state.pointer.y = clamp(y, 0, 1);
  }

  function mountFallbackSVG() {
    if (!svgWrap) return;
    svgWrap.innerHTML = '';

    const w = 820;
    const h = 360;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '240');
    svg.setAttribute('preserveAspectRatio', 'none');

    const defs = document.createElementNS(ns, 'defs');
    const filt = document.createElementNS(ns, 'filter');
    filt.setAttribute('id', 'soft');
    filt.innerHTML = `
      <feGaussianBlur stdDeviation="0.35" />
    `;
    defs.appendChild(filt);
    svg.appendChild(defs);

    const g = document.createElementNS(ns, 'g');
    g.setAttribute('filter', 'url(#soft)');
    svg.appendChild(g);

    const p = pickPalette();
    const paper = `rgb(${Math.round(p.paper[0] * 255)}, ${Math.round(p.paper[1] * 255)}, ${Math.round(p.paper[2] * 255)})`;
    svg.style.background = paper;

    const colors = [
      `rgba(${Math.round(p.a[0] * 255)}, ${Math.round(p.a[1] * 255)}, ${Math.round(p.a[2] * 255)}, 0.65)`,
      `rgba(${Math.round(p.b[0] * 255)}, ${Math.round(p.b[1] * 255)}, ${Math.round(p.b[2] * 255)}, 0.55)`,
      `rgba(${Math.round(p.c[0] * 255)}, ${Math.round(p.c[1] * 255)}, ${Math.round(p.c[2] * 255)}, 0.45)`,
    ];

    const lines = [];
    const count = 16;
    for (let i = 0; i < count; i++) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', colors[i % colors.length]);
      path.setAttribute('stroke-width', String(1 + (i % 4) * 0.35));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      g.appendChild(path);
      lines.push(path);
    }

    svgWrap.appendChild(svg);

    const seed = Math.random() * 1000;
    const ampBase = 14 + Math.random() * 10;
    const freqBase = 0.010 + Math.random() * 0.007;

    function pathFor(i, t) {
      const y0 = lerp(30, h - 30, (i + 0.5) / count);
      const amp = ampBase * (0.55 + 0.55 * Math.sin(seed * 0.3 + i * 0.7));
      const freq = freqBase * (0.9 + 0.3 * Math.cos(seed * 0.2 + i));
      const drift = 0.55 * t + i * 0.22;
      let d = `M 0 ${y0.toFixed(2)}`;
      const steps = 70;
      for (let s = 1; s <= steps; s++) {
        const x = (s / steps) * w;
        const nx = x / w;
        const bend = Math.sin(6.28318 * (nx * 0.45 + 0.07 * i + 0.03 * t));
        const y =
          y0 +
          amp * Math.sin(6.28318 * (nx * (w * freq) * 0.11 + drift)) +
          0.40 * amp * Math.sin(6.28318 * (nx * (w * freq) * 0.07 - 0.7 * drift)) +
          7.0 * bend;
        d += ` L ${x.toFixed(2)} ${y.toFixed(2)}`;
      }
      return d;
    }

    let raf = 0;
    function tick(tms) {
      const t = (tms * 0.001) % 1000;
      for (let i = 0; i < lines.length; i++) lines[i].setAttribute('d', pathFor(i, t));
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);

    window.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) cancelAnimationFrame(raf);
        else raf = requestAnimationFrame(tick);
      },
      { passive: true }
    );
  }

  function wire() {
    window.addEventListener('resize', () => {
      if (!gl) return;
      fit();
      gl.viewport(0, 0, state.w, state.h);
    });

    window.addEventListener(
      'pointermove',
      (e) => {
        onPointer(e);
      },
      { passive: true }
    );

    window.addEventListener(
      'pointerdown',
      (e) => {
        state.pointer.down = true;
        onPointer(e);
      },
      { passive: true }
    );

    window.addEventListener(
      'pointerup',
      () => {
        state.pointer.down = false;
      },
      { passive: true }
    );

    window.addEventListener(
      'click',
      () => {
        reroll(false);
      },
      { passive: true }
    );

    window.addEventListener(
      'wheel',
      (e) => {
        const dy = clamp(e.deltaY, -120, 120);
        const dir = dy > 0 ? 1 : -1;
        state.grain = clamp(state.grain + dir * 0.03, 0.0, 0.9);
        setStatus(statusText());
        window.setTimeout(() => setStatus(statusText()), 600);
      },
      { passive: true }
    );

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'h') toggleHelp();
      if (k === ' ') {
        e.preventDefault();
        togglePause();
      }
      if (k === 'r') reroll(true);
    });

    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        showFallback('WebGL context lost');
      },
      false
    );
  }

  wire();
  init();
})();
