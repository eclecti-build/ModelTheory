(() => {
  const glCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById("gl"));
  const svg = /** @type {SVGSVGElement} */ (document.getElementById("overlay"));
  const net = /** @type {SVGGElement} */ (document.getElementById("net"));
  const soundBtn = /** @type {HTMLButtonElement} */ (document.getElementById("sound"));
  const pauseBtn = /** @type {HTMLButtonElement} */ (document.getElementById("pause"));
  const resetBtn = /** @type {HTMLButtonElement} */ (document.getElementById("reset"));
  const note = /** @type {HTMLParagraphElement} */ (document.getElementById("note"));

  const VB_W = 1000;
  const VB_H = 700;
  const POINTS = 72;

  const pointer = { x: 0.52, y: 0.42, down: false };
  const motion = { pull: 0.0026, drift: 0.0042 };

  let paused = false;
  let seed = makeSeed();
  let paletteShift = Math.random();

  const svgNS = "http://www.w3.org/2000/svg";
  const circles = [];
  const lines = [];
  const edges = makeEdges(POINTS);

  function setNote(text) {
    note.textContent = text;
  }

  function makeSeed() {
    try {
      const a = new Uint32Array(2);
      crypto.getRandomValues(a);
      return (a[0] ^ (a[1] << 1)) >>> 0;
    } catch {
      return ((Math.random() * 2 ** 32) >>> 0) ^ (((Date.now() / 17) | 0) >>> 0);
    }
  }

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function cssHsl(h, s, l, a) {
    const hh = ((h % 1) + 1) % 1;
    return `hsla(${Math.round(hh * 360)} ${Math.round(s * 100)}% ${Math.round(
      l * 100
    )}% / ${a})`;
  }

  function setPointerFromEvent(ev) {
    const r = glCanvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) / Math.max(1, r.width);
    const y = (ev.clientY - r.top) / Math.max(1, r.height);
    pointer.x = clamp01(x);
    pointer.y = clamp01(y);
  }

  function makeEdges(n) {
    const deltas = [1, 6, 13, 19];
    const set = new Set();
    /** @type {[number, number][]} */
    const out = [];
    for (let i = 0; i < n; i++) {
      for (const d of deltas) {
        const j = (i + d) % n;
        const a = Math.min(i, j);
        const b = Math.max(i, j);
        const key = `${a},${b}`;
        if (set.has(key)) continue;
        set.add(key);
        out.push([a, b]);
      }
    }
    return out;
  }

  function initSvg() {
    while (net.firstChild) net.removeChild(net.firstChild);
    circles.length = 0;
    lines.length = 0;

    for (const [a, b] of edges) {
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("stroke", "url(#ink)");
      line.setAttribute("stroke-width", "1.1");
      line.setAttribute("stroke-linecap", "round");
      line.setAttribute("opacity", "0.25");
      line.dataset.a = String(a);
      line.dataset.b = String(b);
      net.appendChild(line);
      lines.push(line);
    }

    for (let i = 0; i < POINTS; i++) {
      const c = document.createElementNS(svgNS, "circle");
      c.setAttribute("r", "4.2");
      c.setAttribute("fill", cssHsl(i / POINTS, 0.72, 0.58, 0.68));
      c.setAttribute("stroke", "rgba(255,255,255,0.75)");
      c.setAttribute("stroke-width", "0.8");
      net.appendChild(c);
      circles.push(c);
    }
  }

  function updateSvg(points) {
    for (let i = 0; i < POINTS; i++) {
      const o = i * 6;
      const x = points[o + 0] * VB_W;
      const y = points[o + 1] * VB_H;
      const vx = points[o + 2];
      const vy = points[o + 3];
      const hue = points[o + 4];
      const speed = Math.min(0.18, Math.hypot(vx, vy));
      const r = 3.3 + speed * 18.0;
      const a = 0.52 + speed * 2.3;

      const c = circles[i];
      c.setAttribute("cx", x.toFixed(2));
      c.setAttribute("cy", y.toFixed(2));
      c.setAttribute("r", r.toFixed(2));
      c.setAttribute("fill", cssHsl(hue, 0.78, 0.60, clamp01(a)));
    }

    for (let k = 0; k < lines.length; k++) {
      const line = lines[k];
      const a = Number(line.dataset.a);
      const b = Number(line.dataset.b);
      const oa = a * 6;
      const ob = b * 6;
      const ax = points[oa + 0] * VB_W;
      const ay = points[oa + 1] * VB_H;
      const bx = points[ob + 0] * VB_W;
      const by = points[ob + 1] * VB_H;
      const d = Math.hypot(ax - bx, ay - by);
      const op = clamp01(0.55 - d / 380);

      line.setAttribute("x1", ax.toFixed(2));
      line.setAttribute("y1", ay.toFixed(2));
      line.setAttribute("x2", bx.toFixed(2));
      line.setAttribute("y2", by.toFixed(2));
      line.setAttribute("opacity", (0.06 + op * 0.38).toFixed(3));
    }
  }

  function initWorker() {
    const w = new Worker("./worker.js");
    w.postMessage({ type: "init", seed, count: POINTS });
    let last = performance.now();
    let svgLast = 0;
    let tickAcc = 0;

    w.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "ready") {
        initSvg();
        setNote("Move your pointer. Sound is optional.");
        return;
      }
      if (msg.type === "points") {
        const now = performance.now();
        if (now - svgLast > 33) {
          svgLast = now;
          updateSvg(msg.points);
        }
      }
    };

    function loop(now) {
      if (paused) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      tickAcc += dt;

      if (tickAcc >= 1 / 30) {
        tickAcc = 0;
        w.postMessage({
          type: "tick",
          dt,
          pointerX: pointer.x,
          pointerY: pointer.y,
          pull: motion.pull,
          drift: motion.drift,
        });
      }

      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
    return w;
  }

  function initGl() {
    /** @type {WebGLRenderingContext | null} */
    const gl = glCanvas.getContext("webgl", { antialias: false, alpha: true });
    if (!gl) return null;

    const vertSrc = `
      attribute vec2 a_pos;
      varying vec2 v_uv;
      void main() {
        v_uv = a_pos * 0.5 + 0.5;
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;

    const fragSrc = `
      precision highp float;
      varying vec2 v_uv;
      uniform vec2 u_res;
      uniform float u_time;
      uniform vec2 u_ptr;
      uniform float u_shift;

      float hash(vec2 p){
        p = fract(p * vec2(123.34, 345.45));
        p += dot(p, p + 34.345);
        return fract(p.x * p.y);
      }

      float noise(vec2 p){
        vec2 i = floor(p);
        vec2 f = fract(p);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
      }

      float fbm(vec2 p){
        float v = 0.0;
        float a = 0.55;
        for(int i=0;i<4;i++){
          v += a * noise(p);
          p = p * 2.02 + vec2(19.7, 9.2);
          a *= 0.52;
        }
        return v;
      }

      vec3 palette(float t){
        vec3 a = vec3(0.985, 0.93, 0.78);
        vec3 b = vec3(0.74, 0.93, 0.995);
        vec3 c = vec3(1.00, 0.77, 0.90);
        float k = fract(t + u_shift);
        return mix(mix(a, b, smoothstep(0.0, 1.0, k)), c, smoothstep(0.55, 1.0, k));
      }

      void main(){
        vec2 uv = v_uv;
        vec2 asp = vec2(u_res.x / max(1.0, u_res.y), 1.0);
        vec2 p = (uv - 0.5) * asp;
        vec2 q = (u_ptr - 0.5) * asp;

        float t = u_time;
        float d = length(p - q);

        float w = fbm(p * 1.55 + vec2(t * 0.045, -t * 0.03));
        float rip = sin((p.x * 2.1 + p.y * 1.7 + w * 1.6) * 6.283 + t * 0.38);
        float halo = exp(-d * 3.4);
        float swirl = fbm((p - q) * 2.0 + vec2(rip, w) * 0.9);

        float m = 0.52 + 0.32 * rip + 0.36 * swirl + 0.22 * halo;
        vec3 col = palette(m);

        col += vec3(1.0, 0.96, 0.88) * (0.13 * halo);
        col = clamp(col, 0.0, 1.0);

        float alpha = 0.86;
        gl_FragColor = vec4(col, alpha);
      }
    `;

    function compile(type, src) {
      const sh = gl.createShader(type);
      if (!sh) throw new Error("shader alloc failed");
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(sh) || "unknown";
        gl.deleteShader(sh);
        throw new Error(info);
      }
      return sh;
    }

    function link(vs, fs) {
      const p = gl.createProgram();
      if (!p) throw new Error("program alloc failed");
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(p) || "unknown";
        gl.deleteProgram(p);
        throw new Error(info);
      }
      return p;
    }

    let program;
    try {
      const vs = compile(gl.VERTEX_SHADER, vertSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
      program = link(vs, fs);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    } catch (e) {
      glCanvas.style.display = "none";
      setNote("WebGL shader failed. Using SVG only.");
      return null;
    }

    const posLoc = gl.getAttribLocation(program, "a_pos");
    const uRes = gl.getUniformLocation(program, "u_res");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uPtr = gl.getUniformLocation(program, "u_ptr");
    const uShift = gl.getUniformLocation(program, "u_shift");

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = glCanvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(r.width * dpr));
      const h = Math.max(1, Math.floor(r.height * dpr));
      if (glCanvas.width !== w || glCanvas.height !== h) {
        glCanvas.width = w;
        glCanvas.height = h;
      }
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }

    let running = false;
    let t0 = performance.now();

    function frame(now) {
      if (paused) {
        running = false;
        return;
      }
      resize();
      const t = (now - t0) / 1000;
      gl.useProgram(program);
      gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uPtr, pointer.x, pointer.y);
      gl.uniform1f(uShift, paletteShift);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      requestAnimationFrame(frame);
    }

    function start() {
      if (running) return;
      running = true;
      t0 = performance.now();
      requestAnimationFrame(frame);
    }

    start();
    return { resize, start };
  }

  function initAudio() {
    /** @type {AudioContext | null} */
    let ctx = null;
    let on = false;
    let started = false;
    /** @type {{ set: (x:number,y:number)=>void, setOn: (v:boolean)=>Promise<void> } | null} */
    let synth = null;

    function makeSynth(ac) {
      const master = ac.createGain();
      master.gain.value = 0.0001;
      master.connect(ac.destination);

      const filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 850;
      filter.Q.value = 0.7;

      const delay = ac.createDelay(0.6);
      delay.delayTime.value = 0.19;
      const fb = ac.createGain();
      fb.gain.value = 0.22;
      delay.connect(fb);
      fb.connect(delay);

      const wet = ac.createGain();
      wet.gain.value = 0.34;
      delay.connect(wet);
      wet.connect(master);

      filter.connect(delay);
      filter.connect(master);

      const base = 110;
      const ratios = [1, 1.25, 1.5, 2, 2.5, 3];
      const oscs = ratios.map((r, i) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = "sine";
        o.frequency.value = base * r;
        g.gain.value = 0.05 / (1 + i * 0.45);
        o.connect(g);
        g.connect(filter);
        return { o, g, r };
      });

      for (const { o } of oscs) o.start();

      function set(x, y) {
        const t = ac.currentTime;
        const nx = clamp01(x);
        const ny = clamp01(y);
        const bend = (nx - 0.5) * 28;
        const cutoff = 480 + (1 - ny) ** 2 * 3200;
        const wetAmt = 0.18 + nx * 0.42;

        filter.frequency.setTargetAtTime(cutoff, t, 0.05);
        wet.gain.setTargetAtTime(wetAmt, t, 0.08);
        delay.delayTime.setTargetAtTime(0.14 + (1 - ny) * 0.18, t, 0.08);

        for (const { o, r } of oscs) {
          o.detune.setTargetAtTime(bend * (1 + r * 0.15), t, 0.06);
        }
      }

      async function setOn(v) {
        const t = ac.currentTime;
        if (v) {
          master.gain.cancelScheduledValues(t);
          master.gain.setTargetAtTime(0.16, t, 0.08);
        } else {
          master.gain.cancelScheduledValues(t);
          master.gain.setTargetAtTime(0.0001, t, 0.08);
        }
      }

      return { set, setOn };
    }

    async function ensure() {
      if (ctx) return;
      ctx = new AudioContext();
      synth = makeSynth(ctx);
      started = true;
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }

    async function setEnabled(v) {
      await ensure();
      if (!ctx || !synth) return;
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
      on = v;
      await synth.setOn(on);
      soundBtn.textContent = on ? "Sound on" : "Sound off";
      setNote(on ? "Sound is on. Keep it gentle." : "Sound is off.");
    }

    function updateFromPointer() {
      if (!ctx || !synth || !on) return;
      synth.set(pointer.x, pointer.y);
    }

    soundBtn.addEventListener("click", () => {
      void setEnabled(!on);
    });

    document.addEventListener(
      "pointerdown",
      () => {
        if (started) return;
        void ensure();
      },
      { once: true }
    );

    return { updateFromPointer };
  }

  function initEvents(audio) {
    window.addEventListener("pointermove", (ev) => {
      setPointerFromEvent(ev);
      audio.updateFromPointer();
    });

    window.addEventListener("pointerdown", (ev) => {
      pointer.down = true;
      setPointerFromEvent(ev);
      audio.updateFromPointer();
      motion.pull = 0.0036;
      motion.drift = 0.0028;
    });

    window.addEventListener("pointerup", () => {
      pointer.down = false;
      motion.pull = 0.0026;
      motion.drift = 0.0042;
    });

    pauseBtn.addEventListener("click", () => {
      paused = !paused;
      pauseBtn.textContent = paused ? "Resume" : "Pause";
      setNote(paused ? "Paused." : "Running.");
      if (!paused) {
        requestAnimationFrame(() => {
          initLoops();
        });
      }
    });

    resetBtn.addEventListener("click", () => {
      seed = makeSeed();
      paletteShift = Math.random();
      if (worker) worker.postMessage({ type: "reseed", seed });
      setNote("Reseeded.");
    });

    window.addEventListener("resize", () => {
      glApi?.resize?.();
    });
  }

  let worker = null;
  let glApi = null;
  const audio = initAudio();

  function initLoops() {
    if (paused) return;
    if (worker) worker.terminate();
    worker = initWorker();
    if (!glApi) glApi = initGl();
    glApi?.start?.();
  }

  const stageRect = glCanvas.getBoundingClientRect();
  if (stageRect.width < 2 || stageRect.height < 2) {
    requestAnimationFrame(() => initLoops());
  } else {
    initLoops();
  }

  initEvents(audio);
})();

