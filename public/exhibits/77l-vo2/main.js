(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const audioBtn = $("#audioBtn");
  const resetBtn = $("#resetBtn");
  const statusPill = $("#statusPill");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // Simple seeded RNG (xorshift32)
  const makeRng = (seed) => {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  };

  const hashStringToUint32 = (str) => {
    // FNV-1a 32-bit
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  const nowMs = () => (performance?.now?.() ?? Date.now());

  const DPR_CAP = 2.25;
  let dpr = 1;
  let w = 0;
  let h = 0;
  let t0 = nowMs();

  const pointer = {
    id: null,
    down: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    moved: false,
    lastDownAt: 0,
  };

  /** @type {{x:number,y:number,dx:number,dy:number,life:number,str:number,mode:"pluck"|"swirl"}[]} */
  let impulses = [];

  /** @type {{x:number,y:number,vx:number,vy:number,hue:number,seed:number}[]} */
  let particles = [];

  let seed = 0;
  let rng = makeRng(1);

  const settings = {
    muted: false,
    audioRequested: false,
  };

  const STORAGE_KEY = "mt_77l_vo2_v1";
  const loadSettings = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      settings.muted = !!s.muted;
      settings.audioRequested = !!s.audioRequested;
    } catch {
      // ignore
    }
  };
  const saveSettings = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  };

  // Field function: returns a velocity direction for a point.
  function field(x, y, time) {
    const nx = (x / w) * 2 - 1;
    const ny = (y / h) * 2 - 1;
    const r = Math.hypot(nx, ny);
    const a = Math.atan2(ny, nx);

    const s1 = Math.sin((nx * 2.1 + time * 0.22) * Math.PI);
    const c1 = Math.cos((ny * 2.3 - time * 0.18) * Math.PI);
    const s2 = Math.sin((nx * 3.7 - ny * 2.9 + time * 0.13) * Math.PI);

    const swirl = 0.85 + 0.35 * Math.sin(time * 0.27 + a * 2.0);
    const fx = swirl * (-ny) + 0.55 * s1 + 0.25 * s2;
    const fy = swirl * (nx) + 0.55 * c1 - 0.25 * s2;

    const edge = clamp(1.15 - r, 0, 1);
    return { fx: fx * edge, fy: fy * edge };
  }

  function setStatus(text) {
    statusPill.textContent = text;
  }

  function resize() {
    dpr = clamp(window.devicePixelRatio || 1, 1, DPR_CAP);
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function reset(seedOverride) {
    const base = seedOverride ?? ((Date.now() ^ ((Math.random() * 1e9) | 0)) >>> 0);
    seed = (base >>> 0) || 1;
    rng = makeRng(seed);
    impulses = [];

    const count = prefersReducedMotion ? 900 : 2600;
    particles = new Array(count);
    for (let i = 0; i < count; i++) {
      const u = rng();
      const v = rng();
      particles[i] = {
        x: u * w,
        y: v * h,
        vx: (rng() - 0.5) * 0.2,
        vy: (rng() - 0.5) * 0.2,
        hue: (200 + rng() * 120) % 360,
        seed: (rng() * 1e9) | 0,
      };
    }
    t0 = nowMs();
    setStatus("Touch or drag to stir the field.");
  }

  function addImpulse(x, y, dx, dy, mode) {
    const sp = Math.hypot(dx, dy);
    const str = clamp(sp * 0.028, 0.1, 2.6);
    impulses.push({
      x,
      y,
      dx,
      dy,
      life: 1,
      str,
      mode,
    });
    if (impulses.length > 28) impulses.shift();
  }

  function wrap(p) {
    if (p.x < -8) p.x = w + 8;
    if (p.x > w + 8) p.x = -8;
    if (p.y < -8) p.y = h + 8;
    if (p.y > h + 8) p.y = -8;
  }

  function step(dt, time) {
    const drag = prefersReducedMotion ? 0.92 : 0.94;
    const baseSpeed = prefersReducedMotion ? 0.50 : 0.78;

    // Update impulses
    for (let i = impulses.length - 1; i >= 0; i--) {
      const im = impulses[i];
      im.life -= dt * 0.9;
      if (im.life <= 0) impulses.splice(i, 1);
    }

    const px = pointer.x;
    const py = pointer.y;
    const pvx = pointer.vx;
    const pvy = pointer.vy;
    const pspd = Math.hypot(pvx, pvy);
    const pointerActive = pointer.down && (pointer.moved || pspd > 0.3);

    const pr = pointerActive ? clamp(50 + pspd * 20, 60, 160) : 0;
    const pr2 = pr * pr;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const f = field(p.x, p.y, time);

      p.vx += f.fx * baseSpeed;
      p.vy += f.fy * baseSpeed;

      // Pointer influence
      if (pointerActive) {
        const dx = p.x - px;
        const dy = p.y - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < pr2) {
          const fall = 1 - d2 / pr2;
          const push = fall * clamp(pspd * 0.06, 0.02, 0.45);
          // Mix push and swirl
          const inv = 1 / Math.max(1e-6, Math.sqrt(d2));
          const nx = dx * inv;
          const ny = dy * inv;
          const tx = -ny;
          const ty = nx;
          p.vx += (pvx * 0.02 - nx * 0.22 + tx * 0.32) * push;
          p.vy += (pvy * 0.02 - ny * 0.22 + ty * 0.32) * push;
          p.hue = (p.hue + fall * 2.2) % 360;
        }
      }

      // Impulse influence
      for (let k = 0; k < impulses.length; k++) {
        const im = impulses[k];
        const ix = p.x - im.x;
        const iy = p.y - im.y;
        const rr = 120 + 160 * (1 - im.life);
        const rr2 = rr * rr;
        const dd2 = ix * ix + iy * iy;
        if (dd2 > rr2) continue;
        const fall = 1 - dd2 / rr2;
        const a = fall * im.life * im.str;
        if (im.mode === "pluck") {
          const inv = 1 / Math.max(1e-6, Math.sqrt(dd2));
          p.vx += ix * inv * a * 0.22;
          p.vy += iy * inv * a * 0.22;
        } else {
          p.vx += (-iy) * a * 0.0018;
          p.vy += (ix) * a * 0.0018;
        }
      }

      p.vx *= drag;
      p.vy *= drag;

      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      wrap(p);
    }
  }

  function render(dt, time) {
    // Trails
    const fade = prefersReducedMotion ? 0.18 : 0.12;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(5, 6, 12, ${fade})`;
    ctx.fillRect(0, 0, w, h);

    // Glow strokes
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawEvery = prefersReducedMotion ? 2 : 1;
    const lw = prefersReducedMotion ? 1.1 : 1.0;
    ctx.lineWidth = lw;

    for (let i = 0; i < particles.length; i += drawEvery) {
      const p = particles[i];
      const sp = Math.hypot(p.vx, p.vy);
      const a = clamp(sp * 0.12, 0.03, 0.45);
      const hue = (p.hue + sp * 12 + (time * 8) % 360) % 360;
      ctx.strokeStyle = `hsla(${hue}, 92%, 68%, ${a})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 2.0, p.y - p.vy * 2.0);
      ctx.stroke();
    }

    // Impulse rings
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < impulses.length; i++) {
      const im = impulses[i];
      const ring = 40 + (1 - im.life) * 260;
      const alpha = clamp(im.life * 0.35, 0, 0.35);
      ctx.strokeStyle = `rgba(175, 190, 255, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(im.x, im.y, ring, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pointer halo
    if (pointer.down) {
      const pspd = Math.hypot(pointer.vx, pointer.vy);
      const r = clamp(18 + pspd * 2.5, 18, 50);
      const a = clamp(0.14 + pspd * 0.004, 0.14, 0.26);
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = `rgba(195, 205, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";
  }

  // Audio
  const Audio = (() => {
    /** @type {AudioContext | null} */
    let ac = null;
    /** @type {GainNode | null} */
    let master = null;
    /** @type {DelayNode | null} */
    let delay = null;
    /** @type {GainNode | null} */
    let fb = null;
    /** @type {BiquadFilterNode | null} */
    let tone = null;
    /** @type {DynamicsCompressorNode | null} */
    let comp = null;

    const scale = [0, 2, 3, 7, 9]; // minor pentatonic
    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

    function isReady() {
      return !!ac && !!master;
    }

    async function init() {
      if (isReady()) return true;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return false;
        ac = new Ctx({ latencyHint: "interactive" });

        comp = ac.createDynamicsCompressor();
        comp.threshold.value = -22;
        comp.knee.value = 22;
        comp.ratio.value = 3.2;
        comp.attack.value = 0.003;
        comp.release.value = 0.16;

        master = ac.createGain();
        master.gain.value = settings.muted ? 0 : 0.75;

        tone = ac.createBiquadFilter();
        tone.type = "lowpass";
        tone.frequency.value = 11000;
        tone.Q.value = 0.2;

        delay = ac.createDelay(0.6);
        delay.delayTime.value = 0.22;

        fb = ac.createGain();
        fb.gain.value = 0.18;

        // feedback loop
        delay.connect(fb);
        fb.connect(delay);

        // route
        master.connect(tone);
        tone.connect(comp);
        comp.connect(ac.destination);

        delay.connect(master);

        // wake
        if (ac.state === "suspended") {
          await ac.resume();
        }

        return true;
      } catch {
        ac = null;
        master = null;
        delay = null;
        fb = null;
        tone = null;
        comp = null;
        return false;
      }
    }

    function setMuted(m) {
      settings.muted = m;
      saveSettings();
      if (!master) return;
      const g = m ? 0 : 0.75;
      master.gain.setTargetAtTime(g, ac.currentTime, 0.015);
    }

    function pluck(xNorm, yNorm, strength) {
      if (!isReady() || settings.muted) return;
      const t = ac.currentTime;
      const row = Math.floor(clamp((1 - yNorm) * 6, 0, 5));
      const deg = scale[Math.floor((xNorm * scale.length) % scale.length)];
      const octave = 3 + row;
      const midi = 48 + deg + octave * 12;
      const f = mtof(midi);

      const osc = ac.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);

      const o2 = ac.createOscillator();
      o2.type = "triangle";
      o2.frequency.setValueAtTime(f * 2.002, t);

      const g = ac.createGain();
      const amp = clamp(0.02 + strength * 0.06, 0.02, 0.16);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.55 + strength * 0.12);

      const bp = ac.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(f * (1.2 + xNorm * 1.2), t);
      bp.Q.setValueAtTime(7.5, t);

      const pan = ac.createStereoPanner();
      pan.pan.setValueAtTime(clamp(xNorm * 2 - 1, -1, 1) * 0.65, t);

      osc.connect(bp);
      o2.connect(bp);
      bp.connect(g);
      g.connect(pan);
      pan.connect(master);

      // send to delay
      const send = ac.createGain();
      send.gain.value = 0.35;
      pan.connect(send);
      send.connect(delay);

      osc.start(t);
      o2.start(t);
      const stopAt = t + 0.7 + strength * 0.18;
      osc.stop(stopAt);
      o2.stop(stopAt);
      osc.onended = () => {
        try {
          osc.disconnect();
          o2.disconnect();
          bp.disconnect();
          g.disconnect();
          pan.disconnect();
          send.disconnect();
        } catch {
          // ignore
        }
      };
    }

    return { init, setMuted, pluck, isReady };
  })();

  function updateAudioUi() {
    if (!Audio.isReady()) {
      audioBtn.textContent = "Enable audio";
      audioBtn.classList.remove("btn--ghost");
      return;
    }
    audioBtn.textContent = settings.muted ? "Audio muted" : "Audio on";
    if (settings.muted) audioBtn.classList.add("btn--ghost");
    else audioBtn.classList.remove("btn--ghost");
  }

  function toggleMute() {
    settings.muted = !settings.muted;
    Audio.setMuted(settings.muted);
    updateAudioUi();
    setStatus(settings.muted ? "Muted." : "Audio on.");
  }

  // Input
  function toLocalXY(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, rect.width);
    const y = clamp(e.clientY - rect.top, 0, rect.height);
    return { x, y };
  }

  canvas.addEventListener("pointerdown", async (e) => {
    pointer.id = e.pointerId;
    pointer.down = true;
    pointer.moved = false;
    pointer.lastDownAt = nowMs();
    canvas.setPointerCapture?.(e.pointerId);
    const p = toLocalXY(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.px = p.x;
    pointer.py = p.y;
    pointer.vx = 0;
    pointer.vy = 0;
    addImpulse(pointer.x, pointer.y, 0, 0, "swirl");
    setStatus("Hold and drag. Let it pull back.");
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointer.down) return;
    if (pointer.id !== null && e.pointerId !== pointer.id) return;
    const p = toLocalXY(e);
    const dx = p.x - pointer.x;
    const dy = p.y - pointer.y;
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.vx = dx;
    pointer.vy = dy;
    pointer.moved = pointer.moved || Math.hypot(dx, dy) > 0.4;
    if (Math.hypot(dx, dy) > 0.25) addImpulse(pointer.x, pointer.y, dx, dy, "swirl");
  });

  canvas.addEventListener("pointerup", (e) => {
    if (pointer.id !== null && e.pointerId !== pointer.id) return;
    const clicky = !pointer.moved && nowMs() - pointer.lastDownAt < 260;
    if (clicky) {
      const xNorm = w > 0 ? pointer.x / w : 0.5;
      const yNorm = h > 0 ? pointer.y / h : 0.5;
      const str = 1.0;
      addImpulse(pointer.x, pointer.y, 0, 0, "pluck");
      Audio.pluck(xNorm, yNorm, str);
      setStatus("Pluck.");
    } else {
      setStatus("Release.");
    }
    pointer.down = false;
    pointer.id = null;
    pointer.vx = 0;
    pointer.vy = 0;
  });

  canvas.addEventListener("pointercancel", () => {
    pointer.down = false;
    pointer.id = null;
    pointer.vx = 0;
    pointer.vy = 0;
  });

  // Buttons + keys
  audioBtn.addEventListener("click", async () => {
    settings.audioRequested = true;
    saveSettings();
    const ok = await Audio.init();
    if (!ok) {
      setStatus("Audio unavailable in this browser.");
      audioBtn.textContent = "Audio unavailable";
      audioBtn.disabled = true;
      return;
    }
    Audio.setMuted(settings.muted);
    updateAudioUi();
    setStatus(settings.muted ? "Muted." : "Audio on. Click to pluck.");
  });

  resetBtn.addEventListener("click", () => {
    reset();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") reset();
    if (e.key === "m" || e.key === "M") toggleMute();
  });

  // Loop
  let last = nowMs();
  function frame() {
    const t = nowMs();
    const dt = clamp((t - last) / 1000, 0, 0.05);
    last = t;
    const time = (t - t0) / 1000;
    step(dt, time);
    render(dt, time);
    requestAnimationFrame(frame);
  }

  function boot() {
    loadSettings();
    resize();
    const salt = hashStringToUint32("77l-vo2");
    reset(((Date.now() ^ salt) >>> 0) || 1);

    // initial paint
    ctx.fillStyle = "#070910";
    ctx.fillRect(0, 0, w, h);

    // Resize handling
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => {
        const oldW = w;
        const oldH = h;
        resize();
        if (oldW !== w || oldH !== h) reset(seed);
      });
      ro.observe(canvas);
    } else {
      window.addEventListener(
        "resize",
        () => {
          const oldW = w;
          const oldH = h;
          resize();
          if (oldW !== w || oldH !== h) reset(seed);
        },
        { passive: true }
      );
    }

    // If the user previously opted into audio, keep the UI honest, but do not auto-start sound.
    updateAudioUi();
    if (settings.audioRequested) {
      setStatus("Audio is off until you click Enable audio.");
    }

    requestAnimationFrame(frame);
  }

  boot();
})();
