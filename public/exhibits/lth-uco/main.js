/* Lattice, Uncertain Coherence */

(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapTau = (x) => {
    x %= TAU;
    if (x < 0) x += TAU;
    return x;
  };

  const qs = (sel) => document.querySelector(sel);
  const canvas = qs("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const ui = {
    pauseBtn: qs("#pauseBtn"),
    audioBtn: qs("#audioBtn"),
    seedBtn: qs("#seedBtn"),
    clearBtn: qs("#clearBtn"),
    helpBtn: qs("#helpBtn"),
    help: qs("#help"),
    readout: qs("#readout"),
    k: qs("#k"),
    noise: qs("#noise"),
    speed: qs("#speed"),
    scale: qs("#scale"),
    kOut: qs("#kOut"),
    noiseOut: qs("#noiseOut"),
    speedOut: qs("#speedOut"),
    scaleOut: qs("#scaleOut"),
  };

  if (!ctx) {
    ui.readout.textContent = "Canvas is not available in this browser.";
    return;
  }

  const STORAGE_KEY = "lth-uco:v1";
  const state = {
    paused: false,
    lastT: performance.now(),
    pointer: { x: 0, y: 0, down: false },
    dpr: 1,
    cell: 5,
    w: 0,
    h: 0,
    gw: 0,
    gh: 0,
    n: 0,
    theta: new Float32Array(0),
    omega: new Float32Array(0),
    dtheta: new Float32Array(0),
    k: 2.2,
    noise: 0.35,
    speed: 1.0,
    coherence: 0,
    energy: 0,
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (typeof v !== "object" || !v) return;
      if (Number.isFinite(v.k)) state.k = clamp(v.k, 0, 8);
      if (Number.isFinite(v.noise)) state.noise = clamp(v.noise, 0, 3);
      if (Number.isFinite(v.speed)) state.speed = clamp(v.speed, 0.1, 4);
      if (Number.isFinite(v.cell)) state.cell = clamp(Math.round(v.cell), 2, 10);
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          k: state.k,
          noise: state.noise,
          speed: state.speed,
          cell: state.cell,
        }),
      );
    } catch {
      // ignore
    }
  }

  function setUI() {
    ui.k.value = String(state.k);
    ui.noise.value = String(state.noise);
    ui.speed.value = String(state.speed);
    ui.scale.value = String(state.cell);
    renderUI();
  }

  function renderUI() {
    ui.kOut.textContent = state.k.toFixed(2);
    ui.noiseOut.textContent = state.noise.toFixed(2);
    ui.speedOut.textContent = state.speed.toFixed(2);
    ui.scaleOut.textContent = String(state.cell);
  }

  function xorshift32(seed) {
    let x = seed | 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function reseed() {
    const now = (performance.now() * 1000) | 0;
    const rnd = xorshift32((now ^ (now << 11) ^ (now >>> 7)) | 0);
    for (let i = 0; i < state.n; i++) {
      state.theta[i] = rnd() * TAU;
      state.omega[i] = (rnd() * 2 - 1) * 0.9;
      state.dtheta[i] = 0;
    }
    ui.readout.textContent = "New seed.";
  }

  function calm() {
    const mx = meanAngle(state.theta);
    for (let i = 0; i < state.n; i++) state.theta[i] = mx;
    ui.readout.textContent = "Calm applied.";
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width * dpr));
    state.h = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = state.w;
    canvas.height = state.h;

    const cell = state.cell;
    state.gw = Math.max(4, Math.floor(state.w / cell));
    state.gh = Math.max(4, Math.floor(state.h / cell));
    state.n = state.gw * state.gh;
    state.theta = new Float32Array(state.n);
    state.omega = new Float32Array(state.n);
    state.dtheta = new Float32Array(state.n);

    off.gw = state.gw;
    off.gh = state.gh;
    off.canvas.width = state.gw;
    off.canvas.height = state.gh;
    off.img = off.ctx.createImageData(state.gw, state.gh);

    reseed();
  }

  const off = (() => {
    const c = document.createElement("canvas");
    const octx = c.getContext("2d", { alpha: false });
    return { canvas: c, ctx: octx, img: null, gw: 0, gh: 0 };
  })();

  function meanAngle(arr) {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < arr.length; i++) {
      sx += Math.cos(arr[i]);
      sy += Math.sin(arr[i]);
    }
    return Math.atan2(sy, sx);
  }

  function computeOrderParameter() {
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < state.n; i++) {
      sx += Math.cos(state.theta[i]);
      sy += Math.sin(state.theta[i]);
    }
    const r = Math.sqrt(sx * sx + sy * sy) / Math.max(1, state.n);
    state.coherence = r;
  }

  function step(dt, rand) {
    const gw = state.gw;
    const gh = state.gh;
    const th = state.theta;
    const om = state.omega;
    const dth = state.dtheta;
    const K = state.k;
    const nz = state.noise;

    let energy = 0;

    for (let y = 0; y < gh; y++) {
      const y0 = (y - 1 + gh) % gh;
      const y1 = (y + 1) % gh;
      for (let x = 0; x < gw; x++) {
        const x0 = (x - 1 + gw) % gw;
        const x1 = (x + 1) % gw;
        const i = y * gw + x;

        const t = th[i];
        const n0 = th[y * gw + x0];
        const n1 = th[y * gw + x1];
        const n2 = th[y0 * gw + x];
        const n3 = th[y1 * gw + x];

        const c =
          Math.sin(n0 - t) + Math.sin(n1 - t) + Math.sin(n2 - t) + Math.sin(n3 - t);
        const noiseKick = (rand() * 2 - 1) * nz;

        const v = om[i] + (K * 0.25) * c + noiseKick;
        dth[i] = v;
        energy += Math.abs(c);
      }
    }

    const sdt = dt * state.speed;
    for (let i = 0; i < state.n; i++) {
      th[i] = wrapTau(th[i] + dth[i] * sdt);
    }

    state.energy = energy / Math.max(1, state.n);
  }

  function hslToRgb(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h * 6;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0,
      g = 0,
      b = 0;
    if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0];
    else if (hp < 2) [r, g, b] = [x, c, 0];
    else if (hp < 3) [r, g, b] = [0, c, x];
    else if (hp < 4) [r, g, b] = [0, x, c];
    else if (hp < 5) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const m = l - c / 2;
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }

  function render() {
    if (!off.img) return;

    const data = off.img.data;
    const th = state.theta;
    const coh = state.coherence;
    const e = state.energy;

    const sat = clamp(0.55 + coh * 0.55, 0.25, 1.0);
    const litBase = clamp(0.35 + 0.35 * (1 - coh) + 0.12 * clamp(e, 0, 2), 0.16, 0.72);

    let p = 0;
    for (let i = 0; i < state.n; i++) {
      const h = th[i] / TAU;
      const l = litBase;
      const [r, g, b] = hslToRgb(h, sat, l);
      data[p++] = r | 0;
      data[p++] = g | 0;
      data[p++] = b | 0;
      data[p++] = 255;
    }

    off.ctx.putImageData(off.img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, state.w, state.h);
    ctx.drawImage(off.canvas, 0, 0, state.w, state.h);

    const vignette = ctx.createRadialGradient(
      state.w * 0.5,
      state.h * 0.5,
      Math.min(state.w, state.h) * 0.2,
      state.w * 0.5,
      state.h * 0.5,
      Math.min(state.w, state.h) * 0.75,
    );
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.28)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function stir(px, py, strength) {
    const cell = state.cell;
    const gx = Math.floor((px * state.dpr) / cell);
    const gy = Math.floor((py * state.dpr) / cell);
    const r = Math.max(3, Math.floor(18 / cell));
    const th = state.theta;
    const gw = state.gw;
    const gh = state.gh;
    const base = (Math.random() * TAU) | 0;
    for (let oy = -r; oy <= r; oy++) {
      const y = (gy + oy + gh) % gh;
      for (let ox = -r; ox <= r; ox++) {
        const x = (gx + ox + gw) % gw;
        const d = Math.hypot(ox, oy) / r;
        if (d > 1) continue;
        const i = y * gw + x;
        const mix = (1 - d) * strength;
        th[i] = wrapTau(th[i] + mix * (0.8 + 1.2 * Math.random()) + base * 0.0001);
      }
    }
  }

  const audio = (() => {
    let ac = null;
    let master = null;
    let osc = null;
    let sub = null;
    let noiseNode = null;
    let filter = null;
    let enabled = false;

    function makeNoiseBuffer(ctx2) {
      const dur = 2.0;
      const len = Math.max(1, Math.floor(ctx2.sampleRate * dur));
      const buf = ctx2.createBuffer(1, len, ctx2.sampleRate);
      const ch = buf.getChannelData(0);
      let x = 0.0;
      for (let i = 0; i < len; i++) {
        x = x * 0.98 + (Math.random() * 2 - 1) * 0.08;
        ch[i] = x;
      }
      return buf;
    }

    async function start() {
      if (enabled) return true;
      if (!("AudioContext" in window || "webkitAudioContext" in window)) return false;

      const Ctx = window.AudioContext || window.webkitAudioContext;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = 0.0;
      master.connect(ac.destination);

      filter = ac.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;
      filter.Q.value = 0.7;
      filter.connect(master);

      osc = ac.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 110;
      osc.connect(filter);

      sub = ac.createOscillator();
      sub.type = "triangle";
      sub.frequency.value = 55;
      const subGain = ac.createGain();
      subGain.gain.value = 0.3;
      sub.connect(subGain).connect(filter);

      noiseNode = ac.createBufferSource();
      noiseNode.buffer = makeNoiseBuffer(ac);
      noiseNode.loop = true;
      const nGain = ac.createGain();
      nGain.gain.value = 0.22;
      noiseNode.connect(nGain).connect(filter);

      osc.start();
      sub.start();
      noiseNode.start();

      master.gain.setTargetAtTime(0.10, ac.currentTime, 0.08);
      enabled = true;
      return true;
    }

    function stop() {
      if (!enabled) return;
      enabled = false;
      try {
        master.gain.setTargetAtTime(0.0, ac.currentTime, 0.06);
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          osc?.stop();
          sub?.stop();
          noiseNode?.stop();
        } catch {
          // ignore
        }
        try {
          ac?.close();
        } catch {
          // ignore
        }
        ac = null;
        master = null;
        osc = null;
        sub = null;
        noiseNode = null;
        filter = null;
      }, 120);
    }

    function tick() {
      if (!enabled || !ac) return;
      const coh = state.coherence;
      const e = state.energy;
      const t = ac.currentTime;

      const base = 80 + 260 * Math.pow(coh, 1.6);
      const wobble = 12 + 90 * clamp(e, 0, 2);
      const f1 = base + wobble * Math.sin(performance.now() * 0.00035);
      const f2 = Math.max(30, f1 * 0.5);

      osc.frequency.setTargetAtTime(f1, t, 0.03);
      sub.frequency.setTargetAtTime(f2, t, 0.03);

      filter.frequency.setTargetAtTime(380 + 2100 * coh + 350 * clamp(e, 0, 2), t, 0.05);
      master.gain.setTargetAtTime(0.06 + 0.14 * (1 - coh), t, 0.07);
    }

    function isOn() {
      return enabled;
    }

    return { start, stop, tick, isOn };
  })();

  function setPaused(p) {
    state.paused = p;
    ui.pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    ui.readout.textContent = state.paused ? "Paused." : "Running.";
  }

  function setAudio(on) {
    ui.audioBtn.textContent = on ? "Audio: on" : "Audio: off";
  }

  function frame(t) {
    const rawDt = Math.min(0.05, Math.max(0.0, (t - state.lastT) / 1000));
    state.lastT = t;

    if (!state.paused) {
      const rand = Math.random;
      const steps = Math.max(1, Math.min(4, Math.floor(1 + state.speed)));
      const dt = rawDt / steps;
      for (let s = 0; s < steps; s++) step(dt, rand);
      computeOrderParameter();
      render();
    }

    if (audio.isOn()) audio.tick();

    ui.readout.textContent =
      "Coherence " +
      state.coherence.toFixed(3) +
      "  |  Tension " +
      clamp(state.energy, 0, 9).toFixed(3);

    requestAnimationFrame(frame);
  }

  function bind() {
    const applyFromUI = () => {
      state.k = clamp(Number(ui.k.value), 0, 8);
      state.noise = clamp(Number(ui.noise.value), 0, 3);
      state.speed = clamp(Number(ui.speed.value), 0.1, 4);
      const cell = clamp(Math.round(Number(ui.scale.value)), 2, 10);
      if (cell !== state.cell) {
        state.cell = cell;
        saveSettings();
        renderUI();
        resize();
        return;
      }
      saveSettings();
      renderUI();
    };

    ui.k.addEventListener("input", applyFromUI);
    ui.noise.addEventListener("input", applyFromUI);
    ui.speed.addEventListener("input", applyFromUI);
    ui.scale.addEventListener("input", applyFromUI);

    ui.pauseBtn.addEventListener("click", () => setPaused(!state.paused));

    ui.audioBtn.addEventListener("click", async () => {
      if (audio.isOn()) {
        audio.stop();
        setAudio(false);
        ui.readout.textContent = "Audio off.";
        return;
      }
      const ok = await audio.start();
      if (!ok) {
        ui.readout.textContent = "Audio is not available here.";
        setAudio(false);
        return;
      }
      setAudio(true);
      ui.readout.textContent = "Audio on.";
    });

    ui.seedBtn.addEventListener("click", reseed);
    ui.clearBtn.addEventListener("click", calm);

    ui.helpBtn.addEventListener("click", () => {
      if (typeof ui.help.showModal === "function") ui.help.showModal();
      else ui.readout.textContent = "Help is not available in this browser.";
    });

    const onDown = (ev) => {
      state.pointer.down = true;
      state.pointer.x = ev.clientX;
      state.pointer.y = ev.clientY;
      stir(ev.clientX, ev.clientY, 0.9);
    };
    const onMove = (ev) => {
      state.pointer.x = ev.clientX;
      state.pointer.y = ev.clientY;
      if (!state.pointer.down) return;
      stir(ev.clientX, ev.clientY, 0.5);
    };
    const onUp = () => {
      state.pointer.down = false;
    };

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    canvas.addEventListener("pointerleave", onUp, { passive: true });

    canvas.addEventListener("dblclick", () => {
      reseed();
    });

    window.addEventListener("keydown", async (ev) => {
      if (ev.code === "Space") {
        ev.preventDefault();
        setPaused(!state.paused);
      }
      if (ev.key === "a" || ev.key === "A") {
        if (audio.isOn()) {
          audio.stop();
          setAudio(false);
        } else {
          const ok = await audio.start();
          setAudio(ok);
        }
      }
      if (ev.key === "h" || ev.key === "H") {
        if (typeof ui.help.showModal === "function") ui.help.showModal();
      }
    });

    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);
  }

  loadSettings();
  setUI();
  bind();
  resize();
  setPaused(false);
  setAudio(false);
  requestAnimationFrame(frame);
})();

