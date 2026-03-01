(() => {
  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const soundBtn = document.getElementById("sound");
  const resetBtn = document.getElementById("reset");
  const modeBtn = document.getElementById("mode");

  /** @type {CanvasRenderingContext2D | null} */
  const ctx = canvas.getContext("2d", {
    alpha: false,
    desynchronized: true,
  });

  if (!ctx) {
    statusEl.textContent = "Canvas not available.";
    return;
  }

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const seed = Math.random() * 1000;

  const modes = [
    {
      name: "mist",
      fade: 0.07,
      line: "rgba(170, 220, 255, 0.16)",
      bloom: "rgba(120, 170, 255, 0.06)",
      composite: "lighter",
      speed: 1.0,
    },
    {
      name: "ink",
      fade: 0.12,
      line: "rgba(245, 248, 255, 0.12)",
      bloom: "rgba(0, 0, 0, 0)",
      composite: "source-over",
      speed: 0.9,
    },
    {
      name: "ember",
      fade: 0.06,
      line: "rgba(255, 178, 120, 0.14)",
      bloom: "rgba(255, 110, 80, 0.05)",
      composite: "lighter",
      speed: 1.05,
    },
  ];

  let modeIndex = 0;
  let W = 0;
  let H = 0;
  let dpr = 1;
  let raf = 0;
  let lastT = performance.now();

  const pointer = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    down: false,
    active: false,
    _lx: 0,
    _ly: 0,
  };

  let particleCount = reducedMotion ? 1400 : 4200;
  let P = new Float32Array(particleCount * 4); // x y px py

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    W = Math.max(1, Math.floor(rect.width));
    H = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    setStatus(reducedMotion ? "Reduced motion is on." : "Ready.");
  }

  function rand(n) {
    return Math.random() * n;
  }

  function resetParticles() {
    P = new Float32Array(particleCount * 4);
    for (let i = 0; i < particleCount; i++) {
      const x = rand(W);
      const y = rand(H);
      const o = i * 4;
      P[o + 0] = x;
      P[o + 1] = y;
      P[o + 2] = x;
      P[o + 3] = y;
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgb(7, 10, 18)";
    ctx.fillRect(0, 0, W, H);
  }

  function applyMode() {
    const m = modes[modeIndex];
    modeBtn.textContent = `Mode: ${m.name}`;
    resetParticles();
  }

  function cycleMode() {
    modeIndex = (modeIndex + 1) % modes.length;
    applyMode();
    setStatus(`Mode set to ${modes[modeIndex].name}.`);
  }

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left);
    const y = (e.clientY - rect.top);

    pointer.dx = x - pointer._lx;
    pointer.dy = y - pointer._ly;
    pointer._lx = x;
    pointer._ly = y;

    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      setPointerFromEvent(e);
      pointer.down = true;
      tryStartSound();
      canvas.setPointerCapture?.(e.pointerId);
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      setPointerFromEvent(e);
      maybePluck();
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointerleave",
    () => {
      pointer.active = false;
      pointer.down = false;
    },
    { passive: true },
  );

  window.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === "m") cycleMode();
      if (k === "r") {
        resetParticles();
        setStatus("Reset.");
      }
      if (k === "s") toggleSound();
    },
    { passive: true },
  );

  resetBtn.addEventListener("click", () => {
    resetParticles();
    setStatus("Reset.");
  });

  modeBtn.addEventListener("click", () => {
    cycleMode();
  });

  soundBtn.addEventListener("click", () => {
    toggleSound();
  });

  // Audio
  const audio = {
    ctx: null,
    master: null,
    comp: null,
    filter: null,
    enabled: false,
    ready: false,
    _lastPluck: 0,
    _drone: null,
  };

  function makeAudioGraph(ac) {
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -22;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.18;

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1100;
    filter.Q.value = 0.6;

    const master = ac.createGain();
    master.gain.value = 0.0;

    filter.connect(comp);
    comp.connect(master);
    master.connect(ac.destination);

    return { master, comp, filter };
  }

  function startDrone(ac) {
    const base = ac.createOscillator();
    base.type = "sine";
    base.frequency.value = 54 + Math.random() * 6;

    const upper = ac.createOscillator();
    upper.type = "triangle";
    upper.frequency.value = 108 + Math.random() * 12;

    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.08 + Math.random() * 0.06;

    const lfoGain = ac.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(audio.filter.frequency);

    const g = ac.createGain();
    g.gain.value = 0.0;

    base.connect(g);
    upper.connect(g);
    g.connect(audio.filter);

    const now = ac.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(0.0, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.5);

    base.start();
    upper.start();
    lfo.start();

    return { base, upper, lfo, g };
  }

  async function ensureAudioContext() {
    if (audio.ctx) return audio.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC({ latencyHint: "interactive" });
    const g = makeAudioGraph(ac);
    audio.ctx = ac;
    audio.master = g.master;
    audio.comp = g.comp;
    audio.filter = g.filter;
    audio._drone = startDrone(ac);
    audio.ready = true;
    return ac;
  }

  async function tryStartSound() {
    if (!audio.enabled) return;
    const ac = await ensureAudioContext();
    if (!ac) {
      setStatus("Sound not supported here.");
      audio.enabled = false;
      soundBtn.setAttribute("aria-pressed", "false");
      soundBtn.textContent = "Sound: off";
      return;
    }
    try {
      if (ac.state !== "running") await ac.resume();
      const now = ac.currentTime;
      audio.master.gain.cancelScheduledValues(now);
      audio.master.gain.setValueAtTime(audio.master.gain.value, now);
      audio.master.gain.linearRampToValueAtTime(0.9, now + 0.18);
    } catch {
      setStatus("Tap again to allow sound.");
    }
  }

  function stopSoundSoon() {
    const ac = audio.ctx;
    if (!ac || !audio.master) return;
    const now = ac.currentTime;
    audio.master.gain.cancelScheduledValues(now);
    audio.master.gain.setValueAtTime(audio.master.gain.value, now);
    audio.master.gain.linearRampToValueAtTime(0.0, now + 0.12);
    window.setTimeout(() => {
      if (!audio.enabled && ac.state === "running") {
        ac.suspend().catch(() => {});
      }
    }, 220);
  }

  function toggleSound() {
    audio.enabled = !audio.enabled;
    soundBtn.setAttribute("aria-pressed", audio.enabled ? "true" : "false");
    soundBtn.textContent = audio.enabled ? "Sound: on" : "Sound: off";
    setStatus(audio.enabled ? "Sound on. Tap canvas once if needed." : "Sound off.");
    if (audio.enabled) {
      tryStartSound();
    } else {
      stopSoundSoon();
    }
  }

  function pluck(strength) {
    const ac = audio.ctx;
    if (!ac || !audio.ready || !audio.enabled) return;
    const now = ac.currentTime;

    const x = Math.max(0, Math.min(1, pointer.x / Math.max(1, W)));
    const y = Math.max(0, Math.min(1, pointer.y / Math.max(1, H)));

    const f = 140 + 980 * Math.pow(strength, 0.6) + 120 * (1 - y);
    const dur = 0.06 + 0.14 * (1 - Math.min(1, strength));

    const osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.66, now + dur);

    const pan = ac.createStereoPanner();
    pan.pan.setValueAtTime((x - 0.5) * 0.9, now);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.22 * Math.min(1, strength), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 6.5;
    bp.frequency.setValueAtTime(280 + 1800 * (0.2 + strength * 0.8), now);

    osc.connect(bp);
    bp.connect(pan);
    pan.connect(g);
    g.connect(audio.filter);

    osc.start(now);
    osc.stop(now + dur + 0.03);

    const cut = 700 + 2200 * strength;
    audio.filter.frequency.setTargetAtTime(cut, now, 0.08);
    audio.filter.frequency.setTargetAtTime(900, now + 0.2, 0.25);
  }

  function maybePluck() {
    if (!audio.enabled || !audio.ready) return;
    const nowMs = performance.now();
    if (nowMs - audio._lastPluck < 28) return;
    const v = Math.hypot(pointer.dx, pointer.dy);
    const strength = Math.min(1, Math.max(0, (v - 0.6) / 18));
    if (strength <= 0) return;
    audio._lastPluck = nowMs;
    pluck(strength);
  }

  // Field + render
  function step(timeMs) {
    raf = requestAnimationFrame(step);
    const dt = Math.max(0.001, Math.min(0.05, (timeMs - lastT) / 1000));
    lastT = timeMs;

    const m = modes[modeIndex];
    const t = timeMs * 0.001;
    const sp = (40 * dt) * m.speed;

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(7, 10, 18, ${m.fade})`;
    ctx.fillRect(0, 0, W, H);

    if (pointer.active) {
      ctx.fillStyle = m.bloom;
      const r = pointer.down ? 110 : 80;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = m.composite;
    ctx.lineWidth = 1;
    ctx.lineCap = "round";
    ctx.strokeStyle = m.line;

    ctx.beginPath();
    for (let i = 0; i < particleCount; i++) {
      const o = i * 4;
      let x = P[o + 0];
      let y = P[o + 1];
      const px = P[o + 2];
      const py = P[o + 3];

      // Normalize to roughly -1..1
      const nx = (x / Math.max(1, W)) * 2 - 1;
      const ny = (y / Math.max(1, H)) * 2 - 1;

      // A smooth, time-varying vector field
      const a1 = Math.sin((ny * 2.4 + t * 0.45) + seed);
      const a2 = Math.cos((nx * 2.2 - t * 0.52) - seed * 0.7);
      const a3 = Math.sin(((nx + ny) * 1.8 + t * 0.28) + seed * 0.4);
      const a4 = Math.cos(((ny - nx) * 2.0 - t * 0.31) - seed * 0.2);

      let vx = (a1 + 0.6 * a3) * 0.9 + (a2 * 0.25);
      let vy = (a2 + 0.6 * a4) * 0.9 - (a1 * 0.25);

      // Pointer vortex
      if (pointer.active) {
        const dxp = x - pointer.x;
        const dyp = y - pointer.y;
        const r2 = dxp * dxp + dyp * dyp + 1600;
        const vortex = (pointer.down ? 1.65 : 0.85) * (9000 / r2);
        const pull = (pointer.down ? 0.22 : 0.08) * (2400 / r2);
        vx += (-dyp) * vortex * 0.002;
        vy += (dxp) * vortex * 0.002;
        vx += (-dxp) * pull * 0.0016;
        vy += (-dyp) * pull * 0.0016;
      }

      P[o + 2] = x;
      P[o + 3] = y;

      x += vx * sp;
      y += vy * sp;

      if (x < 0) x += W;
      else if (x >= W) x -= W;
      if (y < 0) y += H;
      else if (y >= H) y -= H;

      P[o + 0] = x;
      P[o + 1] = y;

      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });

  applyMode();
  raf = requestAnimationFrame(step);

  // Start with sound off, but allow one-tap start if user toggles it.
  setStatus(reducedMotion ? "Reduced motion is on." : "Ready.");
})();
