const $ = (sel) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
}

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function nowSec() {
  return performance.now() / 1000;
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

class SoftValue {
  constructor(v, response = 0.08) {
    this.v = v;
    this.response = response;
  }
  step(target) {
    this.v += (target - this.v) * this.response;
    return this.v;
  }
}

class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.droneOscA = null;
    this.droneOscB = null;
    this.droneGain = null;
    this.enabled = false;
    this.started = false;
    this.freq = new SoftValue(220, 0.06);
    this.cutoff = new SoftValue(900, 0.08);
  }

  ensure() {
    if (this.ctx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.Q.value = 0.7;
    filter.connect(master);

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.0;
    droneGain.connect(filter);

    const oscA = ctx.createOscillator();
    oscA.type = "triangle";
    oscA.frequency.value = 220;
    oscA.connect(droneGain);
    oscA.start();

    const oscB = ctx.createOscillator();
    oscB.type = "sine";
    oscB.frequency.value = 440;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.26;
    oscB.connect(bGain);
    bGain.connect(droneGain);
    oscB.start();

    this.ctx = ctx;
    this.master = master;
    this.filter = filter;
    this.droneGain = droneGain;
    this.droneOscA = oscA;
    this.droneOscB = oscB;
  }

  async start() {
    this.ensure();
    if (!this.ctx) return false;
    if (this.started) return true;
    await this.ctx.resume();
    this.started = true;
    return true;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.ctx || !this.master || !this.droneGain) return;

    const t = this.ctx.currentTime;
    const target = this.enabled ? 0.55 : 0.0001;
    this.master.gain.setTargetAtTime(target, t, 0.05);

    const droneTarget = this.enabled ? 0.10 : 0.0;
    this.droneGain.gain.setTargetAtTime(droneTarget, t, 0.08);
  }

  tick(targetFreq, energy) {
    if (!this.ctx || !this.enabled || !this.started) return;
    const t = this.ctx.currentTime;

    const f = this.freq.step(targetFreq);
    const a = clamp(energy, 0, 1);

    this.droneOscA.frequency.setTargetAtTime(f, t, 0.06);
    this.droneOscB.frequency.setTargetAtTime(f * 2, t, 0.06);

    const c = this.cutoff.step(700 + 1900 * a);
    this.filter.frequency.setTargetAtTime(c, t, 0.06);
  }

  pluck(freq, strength = 0.6) {
    if (!this.ctx || !this.enabled || !this.started) return;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 180;
    hp.Q.value = 0.7;

    osc.type = "sine";
    osc.frequency.value = freq;

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.22 * clamp(strength, 0.1, 1), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

    osc.connect(hp);
    hp.connect(gain);
    gain.connect(this.filter);
    osc.start(t);
    osc.stop(t + 0.6);
  }
}

class WebGLWash {
  constructor(canvas, statusEl) {
    this.canvas = canvas;
    this.statusEl = statusEl;
    this.gl = null;
    this.prog = null;
    this.u = null;
    this.buf = null;
    this.startT = nowSec();
    this.seed = Math.random() * 10;
    this.pointer = { x: 0.5, y: 0.5, down: 0 };
    this.enabled = true;
  }

  init() {
    const gl = this.canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    });

    if (!gl) return false;

    const vert = `
      attribute vec2 a_pos;
      void main() {
        gl_Position = vec4(a_pos, 0.0, 1.0);
      }
    `;

    const frag = `
      precision highp float;
      uniform vec2 u_res;
      uniform float u_time;
      uniform vec2 u_ptr;
      uniform float u_ptrDown;
      uniform float u_seed;

      vec3 palette(float t) {
        vec3 a = vec3(0.96, 0.94, 0.90);
        vec3 b = vec3(0.42, 0.32, 0.62);
        vec3 c = vec3(0.90, 0.58, 0.30);
        vec3 d = vec3(0.20, 0.48, 0.72);
        return a + 0.28 * cos(6.28318 * (b * t + c)) + 0.16 * sin(6.28318 * (d * t));
      }

      float softRing(float r, float w) {
        return exp(-r * (5.0 + 2.0 * w)) * sin(13.0 * r - u_time * (1.4 + 0.6 * w));
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res.xy;
        vec2 p = uv - 0.5;
        p.x *= u_res.x / u_res.y;

        float t = u_time * 0.12;

        float a = sin(p.x * 3.1 + t + u_seed);
        float b = cos(p.y * 2.7 - t * 1.3 + u_seed * 0.7);
        float n = a + b;

        vec2 q = p;
        q += 0.10 * vec2(
          sin(1.9 * p.y + n + t),
          cos(1.7 * p.x - n - t)
        );
        q += 0.06 * vec2(
          sin(2.9 * q.x - t * 1.2),
          cos(2.6 * q.y + t * 0.9)
        );

        vec2 ptr = u_ptr - 0.5;
        ptr.x *= u_res.x / u_res.y;
        float r = length(q - ptr);

        float ring = softRing(r, u_ptrDown);
        float bands = sin((n + ring * (0.85 + 0.75 * u_ptrDown)) * 1.55 + u_seed);

        float v = 0.56 + 0.12 * bands + 0.08 * ring;
        vec3 col = palette(v);

        float vign = smoothstep(1.25, 0.10, length(p));
        vec3 paper = vec3(0.97, 0.95, 0.91);
        col = mix(paper, col, 0.78 * vign);

        gl_FragColor = vec4(col, 1.0);
      }
    `;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const msg = gl.getShaderInfoLog(sh) || "Shader compile failed";
        gl.deleteShader(sh);
        throw new Error(msg);
      }
      return sh;
    };

    try {
      const vs = compile(gl.VERTEX_SHADER, vert);
      const fs = compile(gl.FRAGMENT_SHADER, frag);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || "Program link failed");
      }

      gl.deleteShader(vs);
      gl.deleteShader(fs);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );

      const aPos = gl.getAttribLocation(prog, "a_pos");
      gl.useProgram(prog);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      this.u = {
        res: gl.getUniformLocation(prog, "u_res"),
        time: gl.getUniformLocation(prog, "u_time"),
        ptr: gl.getUniformLocation(prog, "u_ptr"),
        ptrDown: gl.getUniformLocation(prog, "u_ptrDown"),
        seed: gl.getUniformLocation(prog, "u_seed"),
      };

      this.gl = gl;
      this.prog = prog;
      this.buf = buf;

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(1, 1, 1, 1);
      return true;
    } catch (e) {
      this.statusEl.textContent = "WebGL disabled: shader failed to load.";
      return false;
    }
  }

  resize() {
    if (!this.gl) return;
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width === w && this.canvas.height === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
  }

  setPointer(x, y, down01) {
    this.pointer.x = clamp(x, 0, 1);
    this.pointer.y = clamp(y, 0, 1);
    this.pointer.down = clamp(down01, 0, 1);
  }

  setEnabled(on) {
    this.enabled = !!on;
  }

  reset() {
    this.seed = Math.random() * 10;
    this.startT = nowSec();
  }

  draw() {
    if (!this.gl || !this.enabled) return;
    this.resize();

    const gl = this.gl;
    const t = nowSec() - this.startT;

    gl.useProgram(this.prog);
    gl.uniform2f(this.u.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.time, t);
    gl.uniform2f(this.u.ptr, this.pointer.x, 1.0 - this.pointer.y);
    gl.uniform1f(this.u.ptrDown, this.pointer.down);
    gl.uniform1f(this.u.seed, this.seed);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

class Lattice {
  constructor(svg, linksG, nodesG) {
    this.svg = svg;
    this.linksG = linksG;
    this.nodesG = nodesG;
    this.nodes = [];
    this.links = [];
    this.pointer = { x: 500, y: 350, down: 0 };
    this.energy = new SoftValue(0, 0.08);
    this.paused = false;
    this.rng = createRng((Math.random() * 1e9) | 0);
  }

  reset() {
    this.linksG.textContent = "";
    this.nodesG.textContent = "";
    this.nodes = [];
    this.links = [];

    const cols = 6;
    const rows = 3;
    const marginX = 110;
    const marginY = 120;
    const w = 1000 - marginX * 2;
    const h = 700 - marginY * 2;

    const notes = [0, 2, 3, 5, 7, 10];

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const gx = marginX + (c / (cols - 1)) * w;
        const gy = marginY + (r / (rows - 1)) * h;
        const jx = (this.rng() - 0.5) * 26;
        const jy = (this.rng() - 0.5) * 26;
        const bx = gx + jx;
        const by = gy + jy;

        const node = {
          id: idx++,
          x: bx,
          y: by,
          vx: (this.rng() - 0.5) * 0.6,
          vy: (this.rng() - 0.5) * 0.6,
          bx,
          by,
          k: 0.014 + this.rng() * 0.012,
          damp: 0.86 + this.rng() * 0.08,
          note: notes[(c + r * 2) % notes.length],
          el: null,
          coreEl: null,
        };

        const outer = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        outer.setAttribute("class", "node");
        outer.setAttribute("r", String(10 + this.rng() * 4));
        outer.setAttribute("cx", String(node.x));
        outer.setAttribute("cy", String(node.y));

        const core = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        core.setAttribute("class", "nodeCore");
        core.setAttribute("r", String(4.2 + this.rng() * 1.2));
        core.setAttribute("cx", String(node.x));
        core.setAttribute("cy", String(node.y));
        core.style.opacity = String(0.55 + this.rng() * 0.35);

        this.nodesG.appendChild(outer);
        this.nodesG.appendChild(core);

        node.el = outer;
        node.coreEl = core;
        this.nodes.push(node);
      }
    }

    const index = (r, c) => r * cols + c;
    const addLink = (a, b) => {
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("class", "link");
      this.linksG.appendChild(line);
      this.links.push({ a, b, el: line });
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (c + 1 < cols) addLink(index(r, c), index(r, c + 1));
        if (r + 1 < rows) addLink(index(r, c), index(r + 1, c));
        if (r + 1 < rows && c + 1 < cols && (r + c) % 2 === 0) {
          addLink(index(r, c), index(r + 1, c + 1));
        }
      }
    }
  }

  setPointer(px, py, down01) {
    this.pointer.x = clamp(px, 0, 1000);
    this.pointer.y = clamp(py, 0, 700);
    this.pointer.down = clamp(down01, 0, 1);
  }

  nearestNode() {
    let best = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      const d = dist2(n.x, n.y, this.pointer.x, this.pointer.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return { node: best, d2: bestD };
  }

  step(dt) {
    if (this.paused) return;
    const p = this.pointer;
    const down = p.down;

    const { d2: nd2 } = this.nearestNode();
    const eTarget = clamp(1.0 - Math.sqrt(nd2) / 260, 0, 1) * (0.45 + 0.55 * down);
    const e = this.energy.step(eTarget);

    for (const n of this.nodes) {
      const dx0 = n.bx - n.x;
      const dy0 = n.by - n.y;
      n.vx += dx0 * n.k;
      n.vy += dy0 * n.k;

      const dx = n.x - p.x;
      const dy = n.y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.0001;

      const pull = (down ? 1.0 : 0.45) * (0.85 + 0.55 * e);
      const att = (-pull * 110) / (35 + d);
      n.vx += (dx / d) * att * dt;
      n.vy += (dy / d) * att * dt;

      const curl = (down ? 1 : 0) * 0.55;
      n.vx += (-dy / d) * curl * 16 * dt;
      n.vy += (dx / d) * curl * 16 * dt;

      n.vx *= n.damp;
      n.vy *= n.damp;
      n.x += n.vx * 60 * dt;
      n.y += n.vy * 60 * dt;
    }

    for (const n of this.nodes) {
      n.x = clamp(n.x, 40, 960);
      n.y = clamp(n.y, 40, 660);
    }
  }

  render() {
    for (const l of this.links) {
      const a = this.nodes[l.a];
      const b = this.nodes[l.b];
      l.el.setAttribute("x1", String(a.x));
      l.el.setAttribute("y1", String(a.y));
      l.el.setAttribute("x2", String(b.x));
      l.el.setAttribute("y2", String(b.y));
      const dd = Math.sqrt(dist2(a.x, a.y, b.x, b.y));
      const o = clamp(1.0 - dd / 340, 0.15, 1.0);
      l.el.style.opacity = String(0.10 + 0.24 * o);
    }

    const { node: nearest, d2 } = this.nearestNode();
    const d = Math.sqrt(d2);
    const glow = clamp(1.0 - d / 280, 0, 1);

    for (const n of this.nodes) {
      n.el.setAttribute("cx", String(n.x));
      n.el.setAttribute("cy", String(n.y));
      n.coreEl.setAttribute("cx", String(n.x));
      n.coreEl.setAttribute("cy", String(n.y));

      if (nearest && n.id === nearest.id) {
        n.coreEl.style.opacity = String(0.55 + 0.45 * glow);
      }
    }
  }
}

function fitPointerToSvg(svgEl, clientX, clientY) {
  const r = svgEl.getBoundingClientRect();
  const x = ((clientX - r.left) / Math.max(1, r.width)) * 1000;
  const y = ((clientY - r.top) / Math.max(1, r.height)) * 700;
  return { x, y, nx: clamp((clientX - r.left) / Math.max(1, r.width), 0, 1), ny: clamp((clientY - r.top) / Math.max(1, r.height), 0, 1) };
}

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function noteFromNode(node) {
  const baseMidi = 57; // A3
  return midiToFreq(baseMidi + node.note);
}

function main() {
  const canvas = $("#gl");
  const svg = $("#lattice");
  const linksG = $("#links");
  const nodesG = $("#nodes");
  const status = $("#status");
  const soundBtn = $("#soundBtn");
  const pauseBtn = $("#pauseBtn");
  const resetBtn = $("#resetBtn");

  const lattice = new Lattice(svg, linksG, nodesG);
  lattice.reset();

  const glWash = new WebGLWash(canvas, status);
  const okGl = glWash.init();
  if (!okGl) document.body.classList.add("no-webgl");

  const synth = new Synth();

  const storageKey = "t2j-da5:sound";
  const storedSound = localStorage.getItem(storageKey);
  let soundOn = storedSound === "1";

  const setSoundUi = () => {
    soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
    soundBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
  };
  setSoundUi();

  let paused = prefersReducedMotion();
  const setPauseUi = () => {
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
    pauseBtn.textContent = paused ? "Pause: yes" : "Pause: no";
  };
  setPauseUi();

  const pointer = { nx: 0.5, ny: 0.5, down: 0, moved: false };
  let lastMoveAt = nowSec();

  const updatePointer = (ev) => {
    const p = fitPointerToSvg(svg, ev.clientX, ev.clientY);
    pointer.nx = p.nx;
    pointer.ny = p.ny;
    pointer.moved = true;
    lastMoveAt = nowSec();
    lattice.setPointer(p.x, p.y, pointer.down);
    glWash.setPointer(pointer.nx, pointer.ny, pointer.down);
  };

  const onDown = async (ev) => {
    pointer.down = 1;
    updatePointer(ev);
    lattice.setPointer(lattice.pointer.x, lattice.pointer.y, 1);
    glWash.setPointer(pointer.nx, pointer.ny, 1);

    if (soundOn) {
      const started = await synth.start();
      if (started) synth.setEnabled(true);
      const { node } = lattice.nearestNode();
      if (node) synth.pluck(noteFromNode(node), 0.85);
    }
  };

  const onUp = () => {
    pointer.down = 0;
    lattice.setPointer(lattice.pointer.x, lattice.pointer.y, 0);
    glWash.setPointer(pointer.nx, pointer.ny, 0);
  };

  window.addEventListener("pointermove", updatePointer, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onUp, { passive: true });

  const setSound = async (on) => {
    soundOn = !!on;
    localStorage.setItem(storageKey, soundOn ? "1" : "0");
    setSoundUi();
    if (!soundOn) {
      synth.setEnabled(false);
      status.textContent = "";
      return;
    }
    const started = await synth.start();
    if (!started) {
      status.textContent = "Audio not available in this browser.";
      soundOn = false;
      localStorage.setItem(storageKey, "0");
      setSoundUi();
      return;
    }
    synth.setEnabled(true);
    status.textContent = "Sound is ready. Click anywhere to play.";
  };

  soundBtn.addEventListener("click", async () => {
    await setSound(!soundOn);
  });

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    lattice.paused = paused;
    glWash.setEnabled(!paused);
    setPauseUi();
  });

  resetBtn.addEventListener("click", () => {
    lattice.rng = createRng((Math.random() * 1e9) | 0);
    lattice.reset();
    glWash.reset();
    status.textContent = "";
  });

  if (soundOn) {
    synth.ensure();
    synth.setEnabled(false);
    status.textContent = "Sound is on. Click to start it.";
  }

  let lastT = nowSec();
  const tick = () => {
    const t = nowSec();
    const dt = clamp(t - lastT, 0, 1 / 15);
    lastT = t;

    if (!paused) {
      const idle = clamp((t - lastMoveAt) / 8, 0, 1);
      if (idle > 0.001 && !pointer.moved) {
        const a = t * 0.17;
        const nx = 0.5 + 0.18 * Math.cos(a);
        const ny = 0.52 + 0.15 * Math.sin(a * 1.13);
        pointer.nx = nx;
        pointer.ny = ny;
        lattice.setPointer(nx * 1000, ny * 700, pointer.down);
        glWash.setPointer(nx, ny, pointer.down);
      }
      pointer.moved = false;

      lattice.step(dt);
      lattice.render();
      glWash.draw();
    }

    const { node, d2 } = lattice.nearestNode();
    if (node) {
      const targetF = noteFromNode(node);
      const energy = clamp(1.0 - Math.sqrt(d2) / 260, 0, 1) * (0.45 + 0.55 * pointer.down);
      synth.tick(targetF, energy);
    }

    requestAnimationFrame(tick);
  };

  const onResize = () => {
    glWash.resize();
  };
  window.addEventListener("resize", onResize, { passive: true });
  onResize();

  requestAnimationFrame(tick);
}

main();
