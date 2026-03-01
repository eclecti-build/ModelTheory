(() => {
  "use strict";

  /** @type {HTMLCanvasElement | null} */
  const canvas = document.getElementById("c");
  const btnAudio = document.getElementById("toggleAudio");
  const btnClear = document.getElementById("clear");
  const stat = document.getElementById("stat");

  if (!canvas || !btnAudio || !btnClear || !stat) return;

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const DPR = () => Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  /** @type {{w:number,h:number, dpr:number}} */
  const size = { w: 0, h: 0, dpr: 1 };

  const bg = { r: 7, g: 7, b: 10 };

  /** @type {{x:number,y:number,dx:number,dy:number,down:boolean,stillMs:number, lastMoveT:number}} */
  const pointer = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    down: false,
    stillMs: 0,
    lastMoveT: performance.now(),
  };

  /** @type {Array<{x:number,y:number,vx:number,vy:number,life:number, hue:number, kind:number}>} */
  let motes = [];

  /** @type {Array<{x:number,y:number,r:number,dr:number,life:number, hue:number}>} */
  let rings = [];

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function hash32(n) {
    n |= 0;
    n ^= n >>> 16;
    n = Math.imul(n, 0x7feb352d);
    n ^= n >>> 15;
    n = Math.imul(n, 0x846ca68b);
    n ^= n >>> 16;
    return n >>> 0;
  }

  function rand01(seed) {
    const x = hash32(seed);
    return (x & 0xfffffff) / 0x10000000;
  }

  function resize() {
    size.dpr = DPR();
    size.w = Math.max(1, Math.floor(canvas.clientWidth * size.dpr));
    size.h = Math.max(1, Math.floor(canvas.clientHeight * size.dpr));
    canvas.width = size.w;
    canvas.height = size.h;
    ctx.imageSmoothingEnabled = true;

    ctx.fillStyle = `rgb(${bg.r},${bg.g},${bg.b})`;
    ctx.fillRect(0, 0, size.w, size.h);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  window.addEventListener("resize", resize, { passive: true });
  resize();

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * size.w;
    const y = ((e.clientY - rect.top) / rect.height) * size.h;
    return { x, y };
  }

  function spawnMotes(n, energy, hueBase, kind) {
    const t = performance.now();
    for (let i = 0; i < n; i++) {
      const s = (t * 1000 + i * 97 + (pointer.x | 0) * 13 + (pointer.y | 0) * 7) | 0;
      const a = rand01(s) * Math.PI * 2;
      const r = Math.pow(rand01(s + 1), 0.4) * (10 + energy * 60);
      const x = pointer.x + Math.cos(a) * r;
      const y = pointer.y + Math.sin(a) * r;
      const sp = (0.2 + rand01(s + 2) * 1.2) * (0.4 + energy * 2.4);
      const vx = Math.cos(a) * sp + pointer.dx * 0.25;
      const vy = Math.sin(a) * sp + pointer.dy * 0.25;
      motes.push({
        x,
        y,
        vx,
        vy,
        life: 220 + rand01(s + 3) * 180,
        hue: (hueBase + rand01(s + 4) * 22) % 360,
        kind,
      });
    }
  }

  function spawnRing(strength, hue) {
    rings.push({
      x: pointer.x,
      y: pointer.y,
      r: 2,
      dr: 0.7 + strength * 2.2,
      life: 220 + strength * 380,
      hue,
    });
  }

  // Audio: a tiny resonant system, gated by motion and stillness.
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {{out: GainNode, noise: AudioBufferSourceNode | null, filt: BiquadFilterNode, lfo: OscillatorNode, lfoGain: GainNode, ping: OscillatorNode, pingGain: GainNode} | null} */
  let audio = null;
  let audioOn = false;

  function createNoiseBuffer(ctx2) {
    const len = Math.floor(ctx2.sampleRate * 1.2);
    const buf = ctx2.createBuffer(1, len, ctx2.sampleRate);
    const ch = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < len; i++) {
      v = v * 0.997 + (Math.random() * 2 - 1) * 0.03;
      ch[i] = v;
    }
    return buf;
  }

  function ensureAudio() {
    if (audio) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();

    const out = ac.createGain();
    out.gain.value = 0.0;
    out.connect(ac.destination);

    const filt = ac.createBiquadFilter();
    filt.type = "bandpass";
    filt.frequency.value = 340;
    filt.Q.value = 8;

    const noise = ac.createBufferSource();
    noise.buffer = createNoiseBuffer(ac);
    noise.loop = true;

    const noiseGain = ac.createGain();
    noiseGain.gain.value = 0.18;

    noise.connect(noiseGain).connect(filt).connect(out);

    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(filt.frequency);

    const ping = ac.createOscillator();
    ping.type = "sine";
    ping.frequency.value = 220;
    const pingGain = ac.createGain();
    pingGain.gain.value = 0.0;
    ping.connect(pingGain).connect(out);

    noise.start();
    lfo.start();
    ping.start();

    audio = { out, noise, filt, lfo, lfoGain, ping, pingGain };
  }

  function setAudio(on) {
    ensureAudio();
    if (!audio || !ac) return;
    audioOn = on;
    btnAudio.textContent = on ? "Stop sound" : "Start sound";
    const now = ac.currentTime;
    audio.out.gain.cancelScheduledValues(now);
    audio.out.gain.setTargetAtTime(on ? 0.65 : 0.0, now, 0.02);
  }

  btnAudio.addEventListener("click", async () => {
    try {
      ensureAudio();
      if (ac && ac.state === "suspended") await ac.resume();
      setAudio(!audioOn);
    } catch {
      // ignore
    }
  });

  btnClear.addEventListener("click", () => {
    motes = [];
    rings = [];
    ctx.fillStyle = `rgb(${bg.r},${bg.g},${bg.b})`;
    ctx.fillRect(0, 0, size.w, size.h);
  });

  function onMove(e) {
    const t = performance.now();
    const p = toCanvas(e);
    const ox = pointer.x || p.x;
    const oy = pointer.y || p.y;
    pointer.dx = p.x - ox;
    pointer.dy = p.y - oy;
    pointer.x = p.x;
    pointer.y = p.y;
    const speed = Math.hypot(pointer.dx, pointer.dy);
    if (speed > 0.4) {
      pointer.stillMs = 0;
      pointer.lastMoveT = t;
    }
  }

  function onDown(e) {
    pointer.down = true;
    onMove(e);
  }

  function onUp() {
    pointer.down = false;
  }

  canvas.addEventListener("pointermove", onMove, { passive: true });
  canvas.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });
  window.addEventListener("pointercancel", onUp, { passive: true });

  let lastT = performance.now();
  let ringAccum = 0;
  let frame = 0;

  function tick(t) {
    const dt = clamp(t - lastT, 0, 48);
    lastT = t;
    frame++;

    const speed = Math.hypot(pointer.dx, pointer.dy);
    pointer.dx *= 0.82;
    pointer.dy *= 0.82;

    pointer.stillMs += dt;
    const stillness = clamp(pointer.stillMs / 1100, 0, 1);

    const hue = (210 + (frame * 0.15 + pointer.x * 0.02) + stillness * 70) % 360;
    const energy = clamp(speed / 32, 0, 1);

    // Spawn logic.
    if (energy > 0.02) {
      const n = Math.floor(2 + energy * 11);
      spawnMotes(n, energy, hue, pointer.down ? 1 : 0);
      ringAccum = 0;
    } else {
      ringAccum += dt;
      if (ringAccum > 520) {
        ringAccum = 0;
        spawnRing(stillness, hue);
      }
    }

    if (pointer.down && (frame % 4 === 0)) {
      spawnMotes(6, 0.35 + stillness * 0.65, hue + 40, 2);
    }

    // Fade frame with a soft trail.
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(${bg.r},${bg.g},${bg.b},${0.08 + (1 - energy) * 0.04})`;
    ctx.fillRect(0, 0, size.w, size.h);

    // Rings.
    ctx.globalCompositeOperation = "lighter";
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.r += r.dr * (dt / 16.67);
      r.life -= dt;
      if (r.life <= 0 || r.r > Math.max(size.w, size.h) * 1.2) {
        rings.splice(i, 1);
        continue;
      }
      const a = clamp(r.life / 480, 0, 1);
      ctx.strokeStyle = `rgba(255,255,255,${0.07 * a})`;
      ctx.lineWidth = 1.0 * size.dpr;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `hsla(${r.hue}, 80%, 65%, ${0.09 * a})`;
      ctx.lineWidth = 2.0 * size.dpr;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Motes.
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.life -= dt;
      if (m.life <= 0) {
        motes.splice(i, 1);
        continue;
      }

      const drag = m.kind === 2 ? 0.94 : 0.985;
      m.vx *= drag;
      m.vy *= drag;

      const pull = pointer.down ? 0.0009 : 0.00025;
      const dx = pointer.x - m.x;
      const dy = pointer.y - m.y;
      const d2 = dx * dx + dy * dy + 12;
      const inv = 1 / Math.sqrt(d2);
      m.vx += dx * inv * pull * dt * 60;
      m.vy += dy * inv * pull * dt * 60;

      m.x += m.vx * (dt / 16.67) * size.dpr;
      m.y += m.vy * (dt / 16.67) * size.dpr;

      const a = clamp(m.life / 360, 0, 1);
      const rad = (m.kind === 1 ? 2.8 : m.kind === 2 ? 1.8 : 2.2) * size.dpr;

      ctx.fillStyle = `hsla(${m.hue}, 85%, 65%, ${0.12 * a})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, rad, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,255,255,${0.04 * a})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, rad * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Audio modulation.
    if (audioOn && audio && ac) {
      const now = ac.currentTime;
      const band = 220 + energy * 420 + stillness * 130;
      const q = 6 + stillness * 12;
      audio.filt.frequency.setTargetAtTime(band, now, 0.03);
      audio.filt.Q.setTargetAtTime(q, now, 0.04);

      const pingHz = 90 + stillness * 240 + (pointer.down ? 30 : 0);
      audio.ping.frequency.setTargetAtTime(pingHz, now, 0.02);

      const pingAmp = clamp(stillness * (pointer.down ? 0.35 : 0.22), 0, 0.4);
      audio.pingGain.gain.setTargetAtTime(pingAmp, now, 0.04);
    }

    stat.textContent = `${motes.length} motes, ${rings.length} rings`;
    requestAnimationFrame(tick);
  }

  // Seed pointer so the first frame is not empty.
  pointer.x = size.w * 0.5;
  pointer.y = size.h * 0.5;
  stat.textContent = "ready";
  requestAnimationFrame(tick);
})();
