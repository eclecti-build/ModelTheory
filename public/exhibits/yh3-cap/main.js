(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hypot = Math.hypot;

  /** @type {(id: string) => HTMLElement} */
  const el = (id) => {
    const n = document.getElementById(id);
    if (!n) throw new Error(`Missing element: ${id}`);
    return n;
  };

  /** @type {HTMLCanvasElement} */
  const canvas = /** @type {any} */ (el("c"));
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) throw new Error("No 2D context");

  const capSlider = /** @type {HTMLInputElement} */ (el("cap"));
  const densitySlider = /** @type {HTMLInputElement} */ (el("density"));
  const radiusSlider = /** @type {HTMLInputElement} */ (el("radius"));
  const capOut = el("capOut");
  const densityOut = el("densityOut");
  const radiusOut = el("radiusOut");
  const status = el("status");
  const helpBtn = /** @type {HTMLButtonElement} */ (el("helpBtn"));
  const help = el("help");

  const STORAGE_KEY = "yh3-cap:v1";

  const defaultSettings = {
    cap: 2.4,
    density: 1200,
    radius: 96,
    muted: true,
    helpOpen: true,
  };

  /** @type {typeof defaultSettings} */
  let settings = { ...defaultSettings };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      settings.cap = typeof parsed.cap === "number" ? parsed.cap : settings.cap;
      settings.density = typeof parsed.density === "number" ? parsed.density : settings.density;
      settings.radius = typeof parsed.radius === "number" ? parsed.radius : settings.radius;
      settings.muted = typeof parsed.muted === "boolean" ? parsed.muted : settings.muted;
      settings.helpOpen = typeof parsed.helpOpen === "boolean" ? parsed.helpOpen : settings.helpOpen;
    }
  } catch {
    // ignore storage issues
  }

  const persist = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  };

  const setHelpOpen = (open) => {
    settings.helpOpen = open;
    help.style.display = open ? "block" : "none";
    helpBtn.setAttribute("aria-expanded", open ? "true" : "false");
    helpBtn.textContent = open ? "Hide" : "Help";
    persist();
  };

  const format = () => {
    capOut.textContent = settings.cap.toFixed(1);
    densityOut.textContent = String(settings.density);
    radiusOut.textContent = String(settings.radius);
  };

  capSlider.value = String(settings.cap);
  densitySlider.value = String(settings.density);
  radiusSlider.value = String(settings.radius);
  format();
  setHelpOpen(settings.helpOpen);

  helpBtn.addEventListener("click", () => setHelpOpen(!settings.helpOpen));

  capSlider.addEventListener("input", () => {
    settings.cap = clamp(Number(capSlider.value), 0.5, 6);
    format();
    persist();
  });

  densitySlider.addEventListener("input", () => {
    settings.density = clamp(Math.round(Number(densitySlider.value)), 200, 2200);
    format();
    syncParticles();
    persist();
  });

  radiusSlider.addEventListener("input", () => {
    settings.radius = clamp(Math.round(Number(radiusSlider.value)), 24, 220);
    format();
    persist();
  });

  let W = 1;
  let H = 1;
  let DPR = 1;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width));
    H = Math.max(1, Math.floor(r.height));
    DPR = clamp(window.devicePixelRatio || 1, 1, 2.5);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  };

  const ro = new ResizeObserver(() => resize());
  ro.observe(document.body);
  window.addEventListener("resize", resize, { passive: true });
  resize();

  /** @typedef {{x:number,y:number,vx:number,vy:number,q:number,seed:number}} Particle */
  /** @type {Particle[]} */
  let particles = [];

  /** @typedef {{x:number,y:number,r:number,limit:number,born:number}} Cap */
  /** @type {Cap[]} */
  let caps = [];

  const rand = (a = 0, b = 1) => a + Math.random() * (b - a);

  const makeParticle = () => {
    const q = Math.random() < 0.5 ? -1 : 1;
    return {
      x: rand(0, W),
      y: rand(0, H),
      vx: rand(-0.3, 0.3),
      vy: rand(-0.3, 0.3),
      q,
      seed: Math.random() * 1e6,
    };
  };

  function syncParticles() {
    const target = settings.density | 0;
    if (particles.length === target) return;
    if (particles.length < target) {
      const add = target - particles.length;
      for (let i = 0; i < add; i++) particles.push(makeParticle());
    } else {
      particles.length = target;
    }
  }

  syncParticles();

  const pointer = {
    x: W * 0.5,
    y: H * 0.5,
    dx: 0,
    dy: 0,
    down: false,
    lastX: W * 0.5,
    lastY: H * 0.5,
    moved: false,
  };

  const toLocal = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (W / r.width),
      y: (e.clientY - r.top) * (H / r.height),
    };
  };

  let paused = false;

  let audio = {
    ctx: /** @type {AudioContext | null} */ (null),
    osc: /** @type {OscillatorNode | null} */ (null),
    gain: /** @type {GainNode | null} */ (null),
    ready: false,
  };

  const ensureAudio = () => {
    if (audio.ready) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio.ctx = new AC();
      audio.osc = audio.ctx.createOscillator();
      audio.gain = audio.ctx.createGain();
      audio.osc.type = "sine";
      audio.osc.frequency.value = 120;
      audio.gain.gain.value = 0;
      audio.osc.connect(audio.gain);
      audio.gain.connect(audio.ctx.destination);
      audio.osc.start();
      audio.ready = true;
    } catch {
      audio.ready = false;
    }
  };

  const setMuted = (m) => {
    settings.muted = m;
    persist();
    if (audio.ready && audio.gain) audio.gain.gain.value = m ? 0 : audio.gain.gain.value;
  };

  const setStatus = (text) => {
    status.textContent = text;
  };

  setStatus(settings.muted ? "Ready. Sound is off." : "Ready.");

  const removeNearestCap = (x, y) => {
    if (caps.length === 0) return false;
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < caps.length; i++) {
      const c = caps[i];
      const dx = c.x - x;
      const dy = c.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    caps.splice(best, 1);
    setStatus(caps.length ? `Caps: ${caps.length}.` : "No caps.");
    return true;
  };

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = toLocal(e);
      pointer.down = true;
      pointer.moved = false;
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.lastX = p.x;
      pointer.lastY = p.y;
      pointer.dx = 0;
      pointer.dy = 0;

      ensureAudio();
      if (audio.ctx && audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      const p = toLocal(e);
      pointer.dx = p.x - pointer.lastX;
      pointer.dy = p.y - pointer.lastY;
      pointer.x = p.x;
      pointer.y = p.y;
      pointer.lastX = p.x;
      pointer.lastY = p.y;
      if (pointer.down && (Math.abs(pointer.dx) + Math.abs(pointer.dy) > 0.2)) pointer.moved = true;
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      pointer.down = false;

      const p = toLocal(e);
      if (e.button === 2) {
        removeNearestCap(p.x, p.y);
        return;
      }
      if (!pointer.moved) {
        const radius = settings.radius;
        const limit = clamp(settings.cap * rand(0.45, 0.85), 0.35, 6);
        caps.push({ x: p.x, y: p.y, r: radius, limit, born: performance.now() });
        if (caps.length > 24) caps.shift();
        setStatus(`Caps: ${caps.length}.`);
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const delta = Math.sign(e.deltaY);
      settings.cap = clamp(settings.cap + delta * 0.12, 0.5, 6);
      capSlider.value = String(settings.cap);
      format();
      persist();
    },
    { passive: false }
  );

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      setStatus(paused ? "Paused." : `Caps: ${caps.length}.`);
      return;
    }
    if (e.key === "c" || e.key === "C") {
      caps = [];
      setStatus("Cleared.");
      return;
    }
    if (e.key === "m" || e.key === "M") {
      ensureAudio();
      if (audio.ctx && audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
      setMuted(!settings.muted);
      setStatus(settings.muted ? "Muted." : "Sound on.");
      return;
    }
    if (e.key === "r" || e.key === "R") {
      removeNearestCap(pointer.x, pointer.y);
      return;
    }
    if (e.key === "h" || e.key === "H") {
      setHelpOpen(!settings.helpOpen);
    }
  });

  let lastT = performance.now();
  let t = 0;

  const flowAngle = (x, y, tt, s) => {
    const nx = x * s;
    const ny = y * s;
    return (
      Math.sin(nx * 1.2 + tt * 0.9) +
      Math.cos(ny * 1.1 - tt * 0.7) +
      0.55 * Math.sin((nx + ny) * 0.65 + tt * 0.5)
    );
  };

  const step = (now) => {
    const dtRaw = (now - lastT) / 1000;
    lastT = now;
    const dt = clamp(dtRaw, 0.001, 0.034);
    if (!paused) t += dt;

    const fade = paused ? 0.12 : 0.08;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(6, 7, 11, ${fade})`;
    ctx.fillRect(0, 0, W, H);

    const baseCap = settings.cap;
    const s = 0.0065;

    let energy = 0;

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      let ax = 0;
      let ay = 0;

      const a = flowAngle(p.x + p.seed * 0.00001, p.y - p.seed * 0.00002, t, s);
      ax += Math.cos(a) * 0.24;
      ay += Math.sin(a) * 0.24;

      if (pointer.down && !paused) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const d2 = dx * dx + dy * dy + 50;
        const k = 180 / d2;
        ax += pointer.dx * 0.04 - dx * k;
        ay += pointer.dy * 0.04 - dy * k;
      }

      if (!paused) {
        p.vx += ax * dt * 60;
        p.vy += ay * dt * 60;
      } else {
        p.vx *= 0.998;
        p.vy *= 0.998;
      }

      p.vx *= 0.992;
      p.vy *= 0.992;

      let capHere = baseCap;
      for (let j = 0; j < caps.length; j++) {
        const c = caps[j];
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        if (dx * dx + dy * dy <= c.r * c.r) capHere = Math.min(capHere, c.limit);
      }

      const sp = hypot(p.vx, p.vy);
      if (sp > capHere) {
        const k = capHere / (sp || 1);
        p.vx *= k;
        p.vy *= k;
      }

      if (!paused) {
        p.x += p.vx;
        p.y += p.vy;
      }

      if (p.x < -4) p.x = W + 4;
      else if (p.x > W + 4) p.x = -4;
      if (p.y < -4) p.y = H + 4;
      else if (p.y > H + 4) p.y = -4;

      energy += sp;

      const hue = p.q > 0 ? 205 : 34;
      const lum = clamp(35 + sp * 18, 35, 82);
      const alpha = clamp(0.06 + sp * 0.03, 0.06, 0.22);
      ctx.strokeStyle = `hsla(${hue}, 90%, ${lum}%, ${alpha})`;

      const x0 = p.x;
      const y0 = p.y;
      const x1 = p.x - p.vx * 2.1;
      const y1 = p.y - p.vy * 2.1;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = "source-over";
    for (let j = 0; j < caps.length; j++) {
      const c = caps[j];
      const age = (now - c.born) / 1000;
      const pulse = 1 + Math.sin(age * 2.2) * 0.02;
      const rr = c.r * pulse;
      const a = clamp(0.12 - age * 0.01, 0.04, 0.12);
      ctx.strokeStyle = `rgba(140, 200, 255, ${a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 190, 120, ${a * 0.8})`;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, rr * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (audio.ready && audio.ctx && audio.gain && audio.osc) {
      const avg = energy / Math.max(1, particles.length);
      const targetHz = clamp(80 + avg * 42, 70, 360);
      audio.osc.frequency.setTargetAtTime(targetHz, audio.ctx.currentTime, 0.03);

      const targetGain = settings.muted ? 0 : clamp((avg - 0.6) * 0.02, 0, 0.08);
      const g = audio.gain.gain.value;
      audio.gain.gain.setTargetAtTime(lerp(g, targetGain, 0.4), audio.ctx.currentTime, 0.03);
    }

    requestAnimationFrame(step);
  };

  requestAnimationFrame(step);
})();

