(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const ui = {
    audioBtn: /** @type {HTMLButtonElement} */ (document.getElementById("audioBtn")),
    density: /** @type {HTMLInputElement} */ (document.getElementById("density")),
    densityVal: document.getElementById("densityVal"),
    pace: /** @type {HTMLInputElement} */ (document.getElementById("pace")),
    paceVal: document.getElementById("paceVal"),
    trail: /** @type {HTMLInputElement} */ (document.getElementById("trail")),
    seedBtn: /** @type {HTMLButtonElement} */ (document.getElementById("seedBtn")),
    clearBtn: /** @type {HTMLButtonElement} */ (document.getElementById("clearBtn")),
    helpBtn: /** @type {HTMLButtonElement} */ (document.getElementById("helpBtn")),
    help: document.getElementById("help"),
    status: document.getElementById("status"),
  };

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => t * t * (3 - 2 * t);

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0;
      b >>>= 0;
      c >>>= 0;
      d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
  }

  function makeRng(seedStr) {
    const seed = xmur3(seedStr);
    return sfc32(seed(), seed(), seed(), seed());
  }

  function nowMs() {
    return performance.now();
  }

  let dpr = 1;
  let w = 0;
  let h = 0;
  let cx = 0;
  let cy = 0;

  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width * dpr));
    h = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;
    cx = w * 0.5;
    cy = h * 0.5;
    ctx.imageSmoothingEnabled = true;
  }

  const storageKey = "brb-xqz:v1";

  function loadSettings() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return null;
      return obj;
    } catch {
      return null;
    }
  }

  function saveSettings(patch) {
    try {
      const cur = loadSettings() || {};
      const next = { ...cur, ...patch };
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const initial = loadSettings();
  if (initial) {
    if (typeof initial.density === "number") ui.density.value = String(clamp01(initial.density));
    if (typeof initial.pace === "number") ui.pace.value = String(clamp01(initial.pace));
    if (typeof initial.trails === "boolean") ui.trail.checked = initial.trails;
  }

  ui.densityVal.textContent = Number(ui.density.value).toFixed(2);
  ui.paceVal.textContent = Number(ui.pace.value).toFixed(2);

  let seedStr = typeof initial?.seed === "string" ? initial.seed : String(Math.floor(Math.random() * 1e9));
  saveSettings({ seed: seedStr });
  let seedU32 = xmur3(seedStr)();
  let rng = makeRng(seedStr);

  function setStatus(msg) {
    if (ui.status) ui.status.textContent = msg;
  }

  function newSeed() {
    seedStr = String(Math.floor(Math.random() * 1e9));
    saveSettings({ seed: seedStr });
    seedU32 = xmur3(seedStr)();
    rng = makeRng(seedStr);
    spawn(true);
    setStatus("Seed set");
  }

  // A compact, seedable value noise.
  function hash2i(ix, iy) {
    let x = (ix | 0) ^ 0x9e3779b9;
    let y = (iy | 0) ^ 0x85ebca6b;
    let h = seedU32 ^ 0x27d4eb2d;
    h ^= Math.imul(x, 2246822507);
    h ^= Math.imul(y, 3266489909);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function noise2(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = smoothstep(xf);
    const v = smoothstep(yf);
    const n00 = hash2i(xi, yi);
    const n10 = hash2i(xi + 1, yi);
    const n01 = hash2i(xi, yi + 1);
    const n11 = hash2i(xi + 1, yi + 1);
    const nx0 = lerp(n00, n10, u);
    const nx1 = lerp(n01, n11, u);
    return lerp(nx0, nx1, v);
  }

  function fbm(x, y) {
    let f = 0;
    let amp = 0.55;
    let freq = 1;
    for (let i = 0; i < 4; i++) {
      f += amp * (noise2(x * freq, y * freq) * 2 - 1);
      freq *= 2;
      amp *= 0.5;
    }
    return f;
  }

  function curl(x, y, t) {
    const s = 0.0019;
    const e = 0.45;
    const a = fbm(x * s + t * 0.03, y * s - t * 0.02);
    const ax = fbm((x + e) * s + t * 0.03, y * s - t * 0.02);
    const ay = fbm(x * s + t * 0.03, (y + e) * s - t * 0.02);
    const dx = (ax - a) / e;
    const dy = (ay - a) / e;
    // rotate gradient for divergence-free-ish flow
    return { x: dy, y: -dx };
  }

  const pointer = {
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    down: false,
    movedAt: 0,
  };

  function setPointerFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = (ev.clientX - rect.left) * dpr;
    pointer.y = (ev.clientY - rect.top) * dpr;
    pointer.movedAt = nowMs();
  }

  const pulses = [];
  function addPulse(x, y, strength) {
    pulses.push({
      x,
      y,
      r: 0,
      v: 380 * dpr,
      a: strength,
    });
    if (pulses.length > 8) pulses.shift();
  }

  let paused = false;

  const particles = [];
  let targetCount = 0;

  function desiredCount() {
    const d = Number(ui.density.value);
    const area = (w * h) / (dpr * dpr);
    const base = Math.sqrt(area) * 12;
    const n = Math.floor(lerp(600, Math.max(900, base), d));
    return Math.max(400, Math.min(5200, n));
  }

  function spawn(hardReset) {
    targetCount = desiredCount();
    if (hardReset) particles.length = 0;

    const add = targetCount - particles.length;
    if (add > 0) {
      for (let i = 0; i < add; i++) {
        const px = rng() * w;
        const py = rng() * h;
        particles.push({
          x: px,
          y: py,
          vx: (rng() - 0.5) * 0.15 * dpr,
          vy: (rng() - 0.5) * 0.15 * dpr,
          hue: rng(),
          life: rng(),
        });
      }
    } else if (add < 0) {
      particles.length = targetCount;
    }
  }

  function clearFrame() {
    ctx.fillStyle = "#070810";
    ctx.fillRect(0, 0, w, h);
  }

  // Sound (optional)
  let audio = null;
  function canAudio() {
    return typeof window.AudioContext !== "undefined" || typeof window.webkitAudioContext !== "undefined";
  }

  function initAudio() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();

    const master = ac.createGain();
    master.gain.value = 0.0;

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.008;
    comp.release.value = 0.18;

    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1200;
    lp.Q.value = 0.7;

    const delay = ac.createDelay(0.65);
    delay.delayTime.value = 0.23;
    const fb = ac.createGain();
    fb.gain.value = 0.22;
    const dlp = ac.createBiquadFilter();
    dlp.type = "lowpass";
    dlp.frequency.value = 1800;
    dlp.Q.value = 0.4;

    delay.connect(dlp).connect(fb).connect(delay);

    const mix = ac.createGain();
    mix.gain.value = 0.35;

    const oscA = ac.createOscillator();
    oscA.type = "sine";
    const oscB = ac.createOscillator();
    oscB.type = "triangle";

    const aGain = ac.createGain();
    const bGain = ac.createGain();
    aGain.gain.value = 0.0;
    bGain.gain.value = 0.0;

    oscA.frequency.value = 110;
    oscB.frequency.value = 165;

    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.07;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);

    lfoGain.connect(oscB.detune);

    oscA.connect(aGain);
    oscB.connect(bGain);
    aGain.connect(lp);
    bGain.connect(lp);

    lp.connect(comp);
    comp.connect(master);
    comp.connect(delay);
    delay.connect(mix);
    mix.connect(master);
    master.connect(ac.destination);

    oscA.start();
    oscB.start();
    lfo.start();

    audio = {
      ac,
      master,
      lp,
      oscA,
      oscB,
      aGain,
      bGain,
      delay,
      enabled: true,
      lastPluck: 0,
      pluck: (tone) => pluck(ac, comp, delay, tone),
    };

    // fade in
    master.gain.setValueAtTime(0.0, ac.currentTime);
    master.gain.linearRampToValueAtTime(0.85, ac.currentTime + 0.8);

    return audio;
  }

  function pluck(ac, bus, delay, tone) {
    const t0 = ac.currentTime;
    const dur = 0.32;

    const osc = ac.createOscillator();
    osc.type = "sine";
    const g = ac.createGain();
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 10;
    bp.frequency.value = 240 + 820 * tone;

    osc.frequency.setValueAtTime(160 + 520 * tone, t0);
    osc.frequency.exponentialRampToValueAtTime(90 + 200 * tone, t0 + dur);

    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(0.28, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(bus);
    g.connect(delay);

    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function updateAudio(breath, energy, pace) {
    if (!audio || !audio.enabled) return;
    const ac = audio.ac;
    const t = ac.currentTime;

    const baseA = 95 + 30 * pace;
    const baseB = 140 + 60 * pace;
    const wob = (breath - 0.5) * 2;

    audio.oscA.frequency.setTargetAtTime(baseA * (1 + 0.02 * wob), t, 0.05);
    audio.oscB.frequency.setTargetAtTime(baseB * (1 + 0.03 * wob), t, 0.05);

    audio.lp.frequency.setTargetAtTime(700 + 900 * (0.25 + 0.75 * breath), t, 0.08);
    audio.aGain.gain.setTargetAtTime(0.08 + 0.13 * breath, t, 0.08);
    audio.bGain.gain.setTargetAtTime(0.03 + 0.11 * breath, t, 0.08);

    const e = clamp01(energy);
    audio.delay.delayTime.setTargetAtTime(0.18 + 0.14 * e, t, 0.12);
  }

  function setAudioButtonState() {
    if (!canAudio()) {
      ui.audioBtn.disabled = true;
      ui.audioBtn.textContent = "Sound unavailable";
      return;
    }
    if (!audio) {
      ui.audioBtn.disabled = false;
      ui.audioBtn.textContent = "Start sound";
      return;
    }
    ui.audioBtn.textContent = audio.enabled ? "Mute" : "Unmute";
  }

  // Events
  window.addEventListener("resize", () => {
    resize();
    spawn(false);
  });

  window.addEventListener(
    "pointermove",
    (ev) => {
      setPointerFromEvent(ev);
    },
    { passive: true },
  );

  window.addEventListener(
    "pointerdown",
    (ev) => {
      pointer.down = true;
      setPointerFromEvent(ev);
      addPulse(pointer.x, pointer.y, 1.0);
      if (audio && audio.enabled) {
        const t = clamp01(Number(ui.pace.value));
        audio.pluck((t * 0.55 + 0.45 * (ev.clientX / Math.max(1, window.innerWidth))) % 1);
      }
    },
    { passive: true },
  );

  window.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true },
  );

  window.addEventListener("keydown", (ev) => {
    if (ev.code === "Space") {
      ev.preventDefault();
      paused = !paused;
      setStatus(paused ? "Paused" : "Running");
    }
  });

  ui.helpBtn.addEventListener("click", () => {
    const open = !ui.help.hidden;
    ui.help.hidden = open;
    ui.helpBtn.setAttribute("aria-expanded", String(!open));
  });

  ui.seedBtn.addEventListener("click", () => newSeed());
  ui.clearBtn.addEventListener("click", () => {
    clearFrame();
    setStatus("Cleared");
  });

  ui.audioBtn.addEventListener("click", async () => {
    if (!canAudio()) return;
    if (!audio) initAudio();
    if (audio.ac.state === "suspended") {
      try {
        await audio.ac.resume();
      } catch {
        // ignore
      }
    }
    audio.enabled = !audio.enabled;
    if (!audio.enabled) {
      audio.master.gain.setTargetAtTime(0.0001, audio.ac.currentTime, 0.03);
      setStatus("Muted");
    } else {
      audio.master.gain.setTargetAtTime(0.85, audio.ac.currentTime, 0.08);
      setStatus("Sound on");
    }
    setAudioButtonState();
  });

  function onSliderChange() {
    ui.densityVal.textContent = Number(ui.density.value).toFixed(2);
    ui.paceVal.textContent = Number(ui.pace.value).toFixed(2);
    saveSettings({
      density: Number(ui.density.value),
      pace: Number(ui.pace.value),
      trails: ui.trail.checked,
    });
    spawn(false);
  }

  ui.density.addEventListener("input", onSliderChange);
  ui.pace.addEventListener("input", onSliderChange);
  ui.trail.addEventListener("change", onSliderChange);

  function step(tMs) {
    requestAnimationFrame(step);
    if (paused) return;

    const t = tMs * 0.001;
    const dens = clamp01(Number(ui.density.value));
    const pace = clamp01(Number(ui.pace.value));
    const trails = ui.trail.checked;

    const breathHz = lerp(0.055, 0.16, pace);
    const breath = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * breathHz);

    const fade = trails ? lerp(0.06, 0.12, 1 - dens) : 1.0;
    if (fade >= 0.999) {
      clearFrame();
    } else {
      ctx.fillStyle = `rgba(7, 8, 16, ${fade})`;
      ctx.fillRect(0, 0, w, h);
    }

    // pulses
    let energy = 0;
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.r += (p.v * (1 / 60)) * (0.8 + 0.4 * breath);
      p.a *= 0.985;
      energy = Math.max(energy, p.a);
      if (p.a < 0.02 || p.r > Math.max(w, h) * 1.2) pulses.splice(i, 1);
    }

    updateAudio(breath, energy, pace);

    // ensure count
    if ((tMs | 0) % 240 === 0) {
      const want = desiredCount();
      if (want !== targetCount) spawn(false);
    }

    const pull = 1.0 + 2.2 * (1 - dens);
    const flow = 0.8 + 1.8 * dens;
    const speed = lerp(0.55, 1.7, pace) * (0.9 + 0.35 * breath);

    const px = pointer.x || cx;
    const py = pointer.y || cy;
    const pointerAge = (nowMs() - pointer.movedAt) * 0.001;
    const pointerPower = clamp01(1.2 - pointerAge);

    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.life += 0.003 + 0.01 * dens;
      if (p.life > 1) p.life -= 1;

      const c = curl(p.x - cx, p.y - cy, t * 0.85);
      let vx = c.x * flow;
      let vy = c.y * flow;

      // subtle swirl around pointer
      const dx = p.x - px;
      const dy = p.y - py;
      const r2 = dx * dx + dy * dy + 24 * dpr;
      const inv = 1 / r2;
      const swirl = pointerPower * pull * 6200 * inv;
      vx += (-dy) * swirl;
      vy += dx * swirl;

      // pulses push and tint
      let kick = 0;
      for (let j = 0; j < pulses.length; j++) {
        const pu = pulses[j];
        const qx = p.x - pu.x;
        const qy = p.y - pu.y;
        const rr = Math.sqrt(qx * qx + qy * qy) + 0.001;
        const band = Math.exp(-Math.pow((rr - pu.r) / (22 * dpr), 2));
        const k = band * pu.a;
        kick += k;
        vx += (qx / rr) * k * 6.2;
        vy += (qy / rr) * k * 6.2;
      }

      p.vx = lerp(p.vx, vx, 0.08);
      p.vy = lerp(p.vy, vy, 0.08);

      p.x += p.vx * speed;
      p.y += p.vy * speed;

      // wrap
      if (p.x < -20) p.x += w + 40;
      if (p.x > w + 20) p.x -= w + 40;
      if (p.y < -20) p.y += h + 40;
      if (p.y > h + 20) p.y -= h + 40;

      const hue = (p.hue + 0.10 * breath + 0.06 * kick) % 1;
      const sat = 56 + 18 * dens;
      const lum = 52 + 18 * breath + 24 * kick;
      const a = 0.045 + 0.05 * dens + 0.09 * kick;
      const size = (0.9 + 1.6 * dens + 1.2 * kick) * dpr;

      ctx.fillStyle = `hsla(${(hue * 360).toFixed(1)}, ${sat.toFixed(1)}%, ${lum.toFixed(
        1,
      )}%, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";

    // a quiet vignette
    const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.1, cx, cy, Math.max(w, h) * 0.65);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  function boot() {
    resize();
    clearFrame();
    spawn(true);
    setAudioButtonState();
    setStatus("Running");
    requestAnimationFrame(step);
  }

  boot();
})();
