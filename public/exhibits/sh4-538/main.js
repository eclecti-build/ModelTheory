(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const audioBtn = document.getElementById("audioBtn");
  const resetBtn = document.getElementById("resetBtn");
  const statusEl = document.getElementById("status");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const lowCanvas = document.createElement("canvas");
  const lowCtx = lowCanvas.getContext("2d", { alpha: false });

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    paused: false,
    pointer: {
      down: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      px: 0,
      py: 0,
      last: 0,
      moved: false,
    },
    field: null,
    field2: null,
    fw: 0,
    fh: 0,
    lowCanvas,
    lowCtx,
    lowImg: null,
    audio: {
      ctx: null,
      enabled: false,
      started: false,
      master: null,
      drone: null,
      noise: null,
      filter: null,
      lfo: null,
      lfoGain: null,
    },
    palette: makePalette(),
    perf: {
      lastNow: performance.now(),
      dt: 16,
      fps: 60,
    },
  };

  function setStatus(text) {
    statusEl.textContent = text || "";
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hash2(x, y) {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >>> 13)) | 0;
    n = (n * 1274126177) | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function makePalette() {
    const stops = [];
    const baseHue = Math.floor(190 + Math.random() * 80);
    const warmHue = (baseHue + 190 + Math.floor(Math.random() * 40)) % 360;
    const coldHue = (baseHue + 15 + Math.floor(Math.random() * 30)) % 360;
    stops.push({ p: 0.0, h: baseHue, s: 25, l: 5 });
    stops.push({ p: 0.25, h: coldHue, s: 65, l: 22 });
    stops.push({ p: 0.55, h: baseHue, s: 75, l: 42 });
    stops.push({ p: 0.8, h: warmHue, s: 85, l: 58 });
    stops.push({ p: 1.0, h: (warmHue + 20) % 360, s: 85, l: 70 });
    return stops;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100;
    l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0,
      g = 0,
      b = 0;
    if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0];
    else if (hp >= 1 && hp < 2) [r, g, b] = [x, c, 0];
    else if (hp >= 2 && hp < 3) [r, g, b] = [0, c, x];
    else if (hp >= 3 && hp < 4) [r, g, b] = [0, x, c];
    else if (hp >= 4 && hp < 5) [r, g, b] = [x, 0, c];
    else if (hp >= 5 && hp < 6) [r, g, b] = [c, 0, x];
    const m = l - c / 2;
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function paletteSample(palette, t) {
    t = clamp(t, 0, 1);
    let a = palette[0];
    let b = palette[palette.length - 1];
    for (let i = 0; i < palette.length - 1; i++) {
      if (t >= palette[i].p && t <= palette[i + 1].p) {
        a = palette[i];
        b = palette[i + 1];
        break;
      }
    }
    const u = (t - a.p) / Math.max(1e-6, b.p - a.p);
    const h = lerp(a.h, b.h, u);
    const s = lerp(a.s, b.s, u);
    const l = lerp(a.l, b.l, u);
    return hslToRgb(h, s, l);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (w === state.w && h === state.h && dpr === state.dpr) return;

    state.dpr = dpr;
    state.w = w;
    state.h = h;
    canvas.width = w;
    canvas.height = h;

    const scale = clamp(Math.floor(Math.min(w, h) / 8), 88, 210);
    state.fw = Math.max(48, Math.floor(w / scale));
    state.fh = Math.max(48, Math.floor(h / scale));
    state.field = new Float32Array(state.fw * state.fh);
    state.field2 = new Float32Array(state.fw * state.fh);

    if (state.lowCtx) {
      state.lowCanvas.width = state.fw;
      state.lowCanvas.height = state.fh;
      state.lowImg = state.lowCtx.createImageData(state.fw, state.fh);
      state.lowCtx.imageSmoothingEnabled = true;
    } else {
      state.lowImg = null;
    }

    seedField();
  }

  function seedField() {
    const { fw, fh, field } = state;
    if (!field) return;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const n = hash2(x + 7, y + 11);
        const r = Math.hypot(x - fw * 0.5, y - fh * 0.6) / Math.max(1, Math.min(fw, fh));
        field[y * fw + x] = 0.08 * (n - 0.5) + 0.12 * Math.exp(-r * 6.2);
      }
    }
  }

  function inject(x, y, amt, radius) {
    const { fw, fh, field } = state;
    if (!field) return;
    const gx = clamp(Math.floor(x * fw), 0, fw - 1);
    const gy = clamp(Math.floor(y * fh), 0, fh - 1);
    const rr = Math.max(1, Math.floor(radius));
    const r2 = rr * rr;
    for (let j = -rr; j <= rr; j++) {
      const yy = gy + j;
      if (yy < 0 || yy >= fh) continue;
      for (let i = -rr; i <= rr; i++) {
        const xx = gx + i;
        if (xx < 0 || xx >= fw) continue;
        const d2 = i * i + j * j;
        if (d2 > r2) continue;
        const fall = 1 - d2 / r2;
        field[yy * fw + xx] += amt * fall;
      }
    }
  }

  function stepField(dt) {
    const { fw, fh, field, field2 } = state;
    if (!field || !field2) return;

    const damp = Math.pow(0.86, dt);
    const drive = 0.52 * dt;
    const curl = 0.20 * dt;
    const nonlin = 0.65;

    for (let y = 0; y < fh; y++) {
      const ym = (y - 1 + fh) % fh;
      const yp = (y + 1) % fh;
      for (let x = 0; x < fw; x++) {
        const xm = (x - 1 + fw) % fw;
        const xp = (x + 1) % fw;

        const i = y * fw + x;
        const c = field[i];
        const lap =
          field[y * fw + xm] +
          field[y * fw + xp] +
          field[ym * fw + x] +
          field[yp * fw + x] -
          4 * c;

        const dx = field[y * fw + xp] - field[y * fw + xm];
        const dy = field[yp * fw + x] - field[ym * fw + x];
        const v = Math.tanh(nonlin * c);
        const adv = (dx * dy) * 0.05;
        const twist = Math.sin((x * 0.21 + y * 0.17) + state.t * 0.00035) * 0.002;

        let n = c;
        n += drive * lap;
        n += curl * (adv + twist);
        n *= damp;
        field2[i] = n;
      }
    }

    state.field = field2;
    state.field2 = field;
  }

  function render() {
    const { w, h, fw, fh, field, palette, lowCtx, lowImg } = state;
    if (!field) return;

    const time = state.t;

    let energy = 0;
    for (let i = 0; i < field.length; i++) energy += Math.abs(field[i]);
    energy /= Math.max(1, field.length);

    const gain = clamp(energy * 1.2, 0, 1);
    updateAudioFromField(gain, time);

    if (lowCtx && lowImg) {
      const data = lowImg.data;
      const shimmer = 0.22 + 0.18 * Math.sin(time * 0.0007);
      for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
          const i = y * fw + x;
          const v = field[i];
          const a = smoothstep(0.02, 0.78, Math.abs(v) + energy * 0.22);
          const n = hash2((x + (time * 0.003) | 0) | 0, (y + 17) | 0) - 0.5;
          const tt = clamp(0.52 + v * 0.78 + shimmer * n, 0, 1);
          const [r, g, b] = paletteSample(palette, tt);

          const idx = i * 4;
          data[idx + 0] = Math.round(r * (0.30 + 0.70 * a));
          data[idx + 1] = Math.round(g * (0.30 + 0.70 * a));
          data[idx + 2] = Math.round(b * (0.30 + 0.70 * a));
          data[idx + 3] = 255;
        }
      }

      lowCtx.putImageData(lowImg, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(state.lowCanvas, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = "#07080d";
      ctx.fillRect(0, 0, w, h);
    }

    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    const vg = ctx.createRadialGradient(w * 0.5, h * 0.55, Math.min(w, h) * 0.2, w * 0.5, h * 0.55, Math.max(w, h) * 0.7);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    const p = state.pointer;
    if (p.down) {
      ctx.save();
      const x = p.x * w;
      const y = p.y * h;
      const speed = Math.hypot(p.vx, p.vy);
      const rad = 8 + clamp(speed * 120, 0, 40);
      const alpha = 0.08 + clamp(speed * 0.18, 0, 0.18);
      ctx.globalCompositeOperation = "screen";
      const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
      grad.addColorStop(0, `rgba(183,243,255,${alpha})`);
      grad.addColorStop(1, "rgba(183,243,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function nowMs() {
    return performance.now();
  }

  function tick() {
    const now = nowMs();
    const dtn = now - state.perf.lastNow;
    state.perf.lastNow = now;
    state.perf.dt = lerp(state.perf.dt, dtn, 0.08);
    state.perf.fps = 1000 / Math.max(1e-6, state.perf.dt);

    if (!state.paused) {
      const dt = clamp(dtn / 16.6667, 0.2, 2.5);
      state.t += dtn;

      const p = state.pointer;
      if (p.down) {
        const speed = Math.hypot(p.vx, p.vy);
        const amt = 0.12 + speed * 0.36;
        const rad = 2 + Math.floor(2 + speed * 6);
        inject(p.x, p.y, amt, rad);
      }

      stepField(dt);
      if (Math.random() < 0.02) {
        const x = Math.random();
        const y = Math.random();
        inject(x, y, (Math.random() - 0.5) * 0.08, 2 + Math.floor(Math.random() * 3));
      }
    }

    render();
    requestAnimationFrame(tick);
  }

  function setPaused(next) {
    state.paused = next;
    setStatus(next ? "Paused." : "");
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
  }

  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    const p = state.pointer;
    const pos = pointerPos(e);
    p.down = true;
    p.moved = false;
    p.x = pos.x;
    p.y = pos.y;
    p.px = pos.x;
    p.py = pos.y;
    p.vx = 0;
    p.vy = 0;
    p.last = nowMs();
    inject(p.x, p.y, 0.55, 4);
  }

  function onPointerMove(e) {
    const p = state.pointer;
    const pos = pointerPos(e);
    const t = nowMs();
    const dt = Math.max(8, t - p.last);
    const vx = (pos.x - p.x) / dt;
    const vy = (pos.y - p.y) / dt;
    p.vx = lerp(p.vx, vx, 0.5);
    p.vy = lerp(p.vy, vy, 0.5);
    p.px = p.x;
    p.py = p.y;
    p.x = pos.x;
    p.y = pos.y;
    p.last = t;
    if (p.down) p.moved = true;
  }

  function onPointerUp(e) {
    const p = state.pointer;
    p.down = false;
    p.vx *= 0.2;
    p.vy *= 0.2;
    if (!p.moved) {
      inject(p.x, p.y, 0.62, 5);
    }
  }

  function installInput() {
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("blur", () => (state.pointer.down = false));

    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        setPaused(!state.paused);
      }
      if (e.key === "r" || e.key === "R") {
        seedField();
        setStatus("Reset.");
        setTimeout(() => setStatus(""), 650);
      }
    });
  }

  function tryStartAudio() {
    const a = state.audio;
    if (a.enabled) return;
    a.enabled = true;

    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        setStatus("No audio support here.");
        return;
      }
      a.ctx = new AC({ latencyHint: "interactive" });
      a.master = a.ctx.createGain();
      a.master.gain.value = 0.0;
      a.master.connect(a.ctx.destination);

      a.filter = a.ctx.createBiquadFilter();
      a.filter.type = "lowpass";
      a.filter.frequency.value = 900;
      a.filter.Q.value = 0.65;
      a.filter.connect(a.master);

      const drone = a.ctx.createOscillator();
      const droneGain = a.ctx.createGain();
      drone.type = "sine";
      drone.frequency.value = 92;
      droneGain.gain.value = 0.10;
      drone.connect(droneGain).connect(a.filter);
      drone.start();
      a.drone = { osc: drone, gain: droneGain };

      const noiseBuf = a.ctx.createBuffer(1, a.ctx.sampleRate * 2, a.ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * 0.25;
      const noise = a.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const noiseGain = a.ctx.createGain();
      noiseGain.gain.value = 0.0;
      noise.connect(noiseGain).connect(a.filter);
      noise.start();
      a.noise = { src: noise, gain: noiseGain };

      a.lfo = a.ctx.createOscillator();
      a.lfoGain = a.ctx.createGain();
      a.lfo.type = "sine";
      a.lfo.frequency.value = 0.07;
      a.lfoGain.gain.value = 140;
      a.lfo.connect(a.lfoGain).connect(a.filter.frequency);
      a.lfo.start();

      a.started = true;
      setStatus("Sound enabled. Keep volume low.");
      audioBtn.setAttribute("aria-pressed", "true");
      audioBtn.textContent = "Sound on";

      a.ctx.resume?.();
    } catch {
      setStatus("Sound did not start.");
    }
  }

  function stopAudio() {
    const a = state.audio;
    a.enabled = false;
    audioBtn.setAttribute("aria-pressed", "false");
    audioBtn.textContent = "Enable sound";
    setStatus("Sound off.");
    try {
      a.master && (a.master.gain.value = 0.0);
      a.ctx && a.ctx.suspend?.();
    } catch {
      // ignore
    }
  }

  function updateAudioFromField(gain, time) {
    const a = state.audio;
    if (!a.ctx || !a.started || !a.master) return;
    if (a.ctx.state === "suspended" && a.enabled) a.ctx.resume?.();
    const t = a.ctx.currentTime;

    const breathe = 0.5 + 0.5 * Math.sin(time * 0.00035);
    const target = clamp(0.015 + 0.16 * gain * gain, 0, 0.22) * (0.65 + 0.35 * breathe);
    a.master.gain.setTargetAtTime(a.enabled ? target : 0.0, t, 0.06);

    if (a.drone) {
      const f = 64 + 210 * gain + 14 * Math.sin(time * 0.0009);
      a.drone.osc.frequency.setTargetAtTime(f, t, 0.04);
      a.drone.gain.gain.setTargetAtTime(0.06 + 0.10 * gain, t, 0.06);
    }
    if (a.noise) {
      const n = 0.002 + 0.035 * Math.pow(gain, 1.6);
      a.noise.gain.gain.setTargetAtTime(n, t, 0.06);
    }
    if (a.filter) {
      const cut = 420 + 2900 * gain * (0.7 + 0.3 * breathe);
      a.filter.frequency.setTargetAtTime(cut, t, 0.08);
      a.filter.Q.setTargetAtTime(0.6 + 2.2 * gain, t, 0.08);
    }
  }

  function installUI() {
    audioBtn.addEventListener("click", () => {
      if (!state.audio.enabled) {
        tryStartAudio();
      } else {
        stopAudio();
      }
    });

    resetBtn.addEventListener("click", () => {
      state.palette = makePalette();
      seedField();
      setStatus("Reset.");
      setTimeout(() => setStatus(""), 650);
    });
  }

  function boot() {
    resize();
    installInput();
    installUI();
    setPaused(false);

    const ro = new ResizeObserver(() => resize());
    ro.observe(document.body);

    requestAnimationFrame(tick);
  }

  boot();
})();
