(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const btnPause = $("btnPause");
  const btnReset = $("btnReset");
  const btnAudio = $("btnAudio");
  const rngAgents = $("rngAgents");
  const rngNoise = $("rngNoise");
  const agentsVal = $("agentsVal");
  const noiseVal = $("noiseVal");
  const orderVal = $("orderVal");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6D2B79F5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fmt2(x) {
    return (Math.round(x * 100) / 100).toFixed(2);
  }

  const settings = {
    count: 900,
    noise: 0.12,
    paused: false,
    audioOn: false,
  };

  try {
    const raw = localStorage.getItem("co6-114:settings");
    if (raw) Object.assign(settings, JSON.parse(raw));
  } catch {}

  rngAgents.value = String(settings.count);
  rngNoise.value = String(settings.noise);
  agentsVal.textContent = String(settings.count);
  noiseVal.textContent = fmt2(settings.noise);
  btnPause.textContent = settings.paused ? "Resume" : "Pause";
  btnAudio.textContent = settings.audioOn ? "Audio: On" : "Audio: Off";

  function saveSettings() {
    try {
      localStorage.setItem("co6-114:settings", JSON.stringify(settings));
    } catch {}
  }

  let W = 1;
  let H = 1;
  let DPR = 1;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    W = Math.max(1, Math.floor(rect.width));
    H = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.max(1, Math.floor(W * DPR));
    canvas.height = Math.max(1, Math.floor(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  const pointer = {
    active: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    downAt: 0,
  };

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left);
    const y = (e.clientY - rect.top);
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = x;
    pointer.y = y;
    pointer.vx = x - pointer.px;
    pointer.vy = y - pointer.py;
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer.active = true;
    pointer.downAt = performance.now();
    setPointerFromEvent(e);
  }, { passive: true });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointer.active) return;
    setPointerFromEvent(e);
  }, { passive: true });

  canvas.addEventListener("pointerup", () => {
    pointer.active = false;
    pointer.vx = 0;
    pointer.vy = 0;
  }, { passive: true });

  canvas.addEventListener("pointercancel", () => {
    pointer.active = false;
    pointer.vx = 0;
    pointer.vy = 0;
  }, { passive: true });

  function srgbMix(a, b, t) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    const r = Math.round(lerp(ar, br, t));
    const g = Math.round(lerp(ag, bg, t));
    const bl = Math.round(lerp(ab, bb, t));
    return (r << 16) | (g << 8) | bl;
  }

  function hex(n) {
    return "#" + n.toString(16).padStart(6, "0");
  }

  const COL_A = 0x87F2D8;
  const COL_B = 0x8AA0FF;
  const COL_C = 0xF6EFA6;

  class Field {
    constructor(seed = 1) {
      this.seed = seed;
      this.rand = mulberry32(seed);
      this.t = 0;
      this.cell = 34;
      this.reset(settings.count);
    }

    reset(count) {
      this.count = count | 0;
      this.x = new Float32Array(this.count);
      this.y = new Float32Array(this.count);
      this.a = new Float32Array(this.count);
      this.v = new Float32Array(this.count);
      this.c = new Uint32Array(this.count);
      for (let i = 0; i < this.count; i++) {
        this.x[i] = this.rand() * W;
        this.y[i] = this.rand() * H;
        this.a[i] = (this.rand() * TAU);
        this.v[i] = 0.55 + this.rand() * 0.9;
        const m = this.rand();
        const col = m < 0.5 ? srgbMix(COL_A, COL_B, m * 2) : srgbMix(COL_B, COL_C, (m - 0.5) * 2);
        this.c[i] = col;
      }
      this._rebuildGrid();
    }

    _rebuildGrid() {
      this.cols = Math.max(1, Math.floor(W / this.cell));
      this.rows = Math.max(1, Math.floor(H / this.cell));
      this.head = new Int32Array(this.cols * this.rows);
      this.next = new Int32Array(this.count);
    }

    _gridIndex(x, y) {
      const cx = clamp((x / this.cell) | 0, 0, this.cols - 1);
      const cy = clamp((y / this.cell) | 0, 0, this.rows - 1);
      return cy * this.cols + cx;
    }

    _build() {
      this.head.fill(-1);
      for (let i = 0; i < this.count; i++) {
        const gi = this._gridIndex(this.x[i], this.y[i]);
        this.next[i] = this.head[gi];
        this.head[gi] = i;
      }
    }

    step(dt, noise, stir) {
      if (this.cols !== Math.max(1, Math.floor(W / this.cell)) || this.rows !== Math.max(1, Math.floor(H / this.cell))) {
        this._rebuildGrid();
      }
      this._build();
      this.t += dt;

      const r = this.cell * 1.6;
      const r2 = r * r;
      const omega = stir ? 1.65 : 0.0;
      const px = pointer.x, py = pointer.y;
      const mv = Math.hypot(pointer.vx, pointer.vy);
      const sPow = stir ? clamp(mv / 10, 0.25, 2.3) : 0;

      let sumCos = 0;
      let sumSin = 0;

      for (let i = 0; i < this.count; i++) {
        const xi = this.x[i];
        const yi = this.y[i];
        const ci = clamp((xi / this.cell) | 0, 0, this.cols - 1);
        const ri = clamp((yi / this.cell) | 0, 0, this.rows - 1);

        let ax = 0;
        let ay = 0;
        let wsum = 0;

        for (let oy = -1; oy <= 1; oy++) {
          const ry = ri + oy;
          if (ry < 0 || ry >= this.rows) continue;
          for (let ox = -1; ox <= 1; ox++) {
            const cx = ci + ox;
            if (cx < 0 || cx >= this.cols) continue;
            let j = this.head[ry * this.cols + cx];
            while (j !== -1) {
              if (j !== i) {
                const dx = this.x[j] - xi;
                const dy = this.y[j] - yi;
                const d2 = dx * dx + dy * dy;
                if (d2 < r2) {
                  const w = 1 - d2 / r2;
                  ax += Math.cos(this.a[j]) * w;
                  ay += Math.sin(this.a[j]) * w;
                  wsum += w;
                }
              }
              j = this.next[j];
            }
          }
        }

        let target = this.a[i];
        if (wsum > 0.0001) {
          target = Math.atan2(ay / wsum, ax / wsum);
        }

        if (stir) {
          const dxp = xi - px;
          const dyp = yi - py;
          const d2p = dxp * dxp + dyp * dyp;
          const rr = 150;
          const rr2 = rr * rr;
          if (d2p < rr2) {
            const d = Math.sqrt(d2p) / rr;
            const w = (1 - d) * (1 - d);
            const swirl = Math.atan2(dyp, dxp) + Math.PI / 2;
            target = angleLerp(target, swirl, w * omega * 0.42 * sPow);
            this.v[i] = lerp(this.v[i], 0.9 + 1.4 * w * sPow, w * 0.25);
          }
        }

        const jitter = (this.rand() - 0.5) * noise * TAU;
        this.a[i] = wrapAngle(angleLerp(this.a[i], target + jitter, 0.13));

        const sp = this.v[i];
        let nx = xi + Math.cos(this.a[i]) * sp * dt * 64;
        let ny = yi + Math.sin(this.a[i]) * sp * dt * 64;

        if (nx < 0) nx += W;
        if (nx >= W) nx -= W;
        if (ny < 0) ny += H;
        if (ny >= H) ny -= H;
        this.x[i] = nx;
        this.y[i] = ny;

        sumCos += Math.cos(this.a[i]);
        sumSin += Math.sin(this.a[i]);
      }

      const order = Math.hypot(sumCos, sumSin) / this.count;
      return clamp(order, 0, 1);
    }
  }

  function wrapAngle(a) {
    if (a < -Math.PI) a += TAU;
    else if (a > Math.PI) a -= TAU;
    return a;
  }

  function angleLerp(a, b, t) {
    const d = wrapAngle(b - a);
    return a + d * t;
  }

  const field = new Field(((Math.random() * 1e9) | 0) ^ ((Date.now() / 97) | 0));

  const audio = (() => {
    let ac = null;
    let gain = null;
    let nodes = null;
    let started = false;

    function softClip(x) {
      const a = 1.35;
      return Math.tanh(x * a);
    }

    function start() {
      if (started) return true;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return false;
        ac = new Ctx();
        if (ac.state === "suspended") {
          ac.resume().catch(() => {});
        }
        gain = ac.createGain();
        gain.gain.value = 0.0;
        gain.connect(ac.destination);

        const mk = (type) => {
          const o = ac.createOscillator();
          o.type = type;
          const g = ac.createGain();
          g.gain.value = 0.0;
          o.connect(g);
          g.connect(gain);
          o.start();
          return { o, g };
        };

        nodes = {
          a: mk("sine"),
          b: mk("triangle"),
          c: mk("sine"),
          n: mk("sawtooth"),
          f: ac.createBiquadFilter(),
        };
        nodes.f.type = "lowpass";
        nodes.f.frequency.value = 1200;
        nodes.f.Q.value = 0.7;

        gain.disconnect();
        gain.connect(nodes.f);
        nodes.f.connect(ac.destination);

        started = true;
        return true;
      } catch {
        return false;
      }
    }

    function set(on) {
      settings.audioOn = !!on;
      btnAudio.textContent = settings.audioOn ? "Audio: On" : "Audio: Off";
      saveSettings();
    }

    function tick(order, dt) {
      if (!settings.audioOn) {
        if (gain) gain.gain.value = lerp(gain.gain.value, 0.0, 0.08);
        return;
      }
      if (!started) return;
      if (!ac || !gain || !nodes) return;

      const now = ac.currentTime;
      const o = clamp(order, 0, 1);

      const base = 92 + 160 * softClip((o - 0.4) * 2.2);
      const det = 0.4 + 0.7 * (1 - o);
      const chord = [1, 5 / 4, 3 / 2];
      nodes.a.o.frequency.setTargetAtTime(base * chord[0], now, 0.02);
      nodes.b.o.frequency.setTargetAtTime(base * chord[1] * (1 + det * 0.002), now, 0.02);
      nodes.c.o.frequency.setTargetAtTime(base * chord[2] * (1 - det * 0.002), now, 0.02);
      nodes.n.o.frequency.setTargetAtTime(base * 2 * (1 + det * 0.015), now, 0.04);

      const amp = 0.018 + 0.070 * Math.pow(o, 1.9);
      gain.gain.value = lerp(gain.gain.value, amp, 0.05 + dt * 2);

      const wob = 0.5 + 0.5 * Math.sin(performance.now() * 0.0015);
      const cut = 520 + 2600 * (0.2 + 0.8 * o) * (0.55 + 0.45 * wob);
      nodes.f.frequency.setTargetAtTime(cut, now, 0.04);
    }

    return { start, set, tick, get started() { return started; } };
  })();

  function clearToBackground() {
    ctx.fillStyle = "#070812";
    ctx.fillRect(0, 0, W, H);
  }

  clearToBackground();

  let last = performance.now();
  let order = 0;

  function draw(dt) {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7,8,18,0.12)";
    ctx.fillRect(0, 0, W, H);

    const glow = 0.10 + 0.30 * Math.pow(order, 1.9);
    const grad = ctx.createRadialGradient(W * 0.52, H * 0.48, 0, W * 0.52, H * 0.48, Math.max(W, H) * 0.85);
    grad.addColorStop(0, `rgba(135,242,216,${0.06 + glow * 0.08})`);
    grad.addColorStop(0.35, `rgba(138,160,255,${0.05 + glow * 0.06})`);
    grad.addColorStop(1, "rgba(7,8,18,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const n = field.count;
    const x = field.x, y = field.y, a = field.a, c = field.c;

    const len = 7 + 11 * Math.pow(order, 1.2);
    const thick = 0.7 + 1.2 * Math.pow(order, 1.1);
    ctx.lineWidth = thick;

    const alphaBase = 0.10 + 0.14 * Math.pow(order, 1.5);

    for (let i = 0; i < n; i++) {
      const xi = x[i];
      const yi = y[i];
      const ai = a[i];
      const dx = Math.cos(ai) * len;
      const dy = Math.sin(ai) * len;

      const wob = 0.5 + 0.5 * Math.sin((xi * 0.012 + yi * 0.009) + (performance.now() * 0.001));
      const al = alphaBase * (0.60 + 0.55 * wob);

      ctx.strokeStyle = `rgba(${(c[i] >> 16) & 255},${(c[i] >> 8) & 255},${c[i] & 255},${al})`;
      ctx.beginPath();
      ctx.moveTo(xi - dx * 0.6, yi - dy * 0.6);
      ctx.lineTo(xi + dx, yi + dy);
      ctx.stroke();
    }

    if (pointer.active) {
      ctx.globalCompositeOperation = "screen";
      const r = 170;
      const g2 = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, r);
      g2.addColorStop(0, "rgba(246,239,166,0.10)");
      g2.addColorStop(0.6, "rgba(138,160,255,0.06)");
      g2.addColorStop(1, "rgba(7,8,18,0)");
      ctx.fillStyle = g2;
      ctx.fillRect(pointer.x - r, pointer.y - r, r * 2, r * 2);
    }

    ctx.globalCompositeOperation = "source-over";
  }

  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;

    if (!settings.paused) {
      const stir = pointer.active;
      order = field.step(dt, settings.noise, stir);
    }

    draw(dt);
    orderVal.textContent = fmt2(order);
    audio.tick(order, dt);

    requestAnimationFrame(frame);
  }

  btnPause.addEventListener("click", () => {
    settings.paused = !settings.paused;
    btnPause.textContent = settings.paused ? "Resume" : "Pause";
    saveSettings();
  });

  btnReset.addEventListener("click", () => {
    clearToBackground();
    field.reset(settings.count);
  });

  btnAudio.addEventListener("click", async () => {
    if (!settings.audioOn) {
      const ok = audio.start();
      if (!ok) {
        settings.audioOn = false;
        btnAudio.textContent = "Audio: Off";
        return;
      }
      audio.set(true);
    } else {
      audio.set(false);
    }
  });

  rngAgents.addEventListener("input", () => {
    const v = Number(rngAgents.value);
    settings.count = v;
    agentsVal.textContent = String(v);
    saveSettings();
  });
  rngAgents.addEventListener("change", () => {
    clearToBackground();
    field.reset(settings.count);
  });

  rngNoise.addEventListener("input", () => {
    const v = Number(rngNoise.value);
    settings.noise = v;
    noiseVal.textContent = fmt2(v);
    saveSettings();
  });

  // Initial sync
  clearToBackground();
  field.reset(settings.count);
  requestAnimationFrame(frame);

  // Tiny easter: tap anywhere to focus canvas for pointer events on some browsers
  document.addEventListener("pointerdown", () => {}, { passive: true });

  // Keep colors crisp on tab switches
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      last = performance.now();
    }
  });

  // Expose nothing.
})();
