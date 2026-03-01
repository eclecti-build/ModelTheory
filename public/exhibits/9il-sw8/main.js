(() => {
  const canvas = document.getElementById("c");
  if (!canvas) return;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) {
    const hint = document.querySelector(".title__hint");
    if (hint) hint.textContent = "Canvas not available in this browser.";
    return;
  }

  const ui = {
    toggleAudio: document.getElementById("toggleAudio"),
    clear: document.getElementById("clear"),
    trails: document.getElementById("trails"),
    hiDpi: document.getElementById("hiDpi"),
    meterFill: document.getElementById("meterFill"),
    meterBar: document.querySelector(".meter__bar"),
  };

  const storeKey = "mt:9il-sw8:v1";
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return {};
      const v = JSON.parse(raw);
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  }

  function savePrefs(next) {
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const prefs = loadPrefs();
  ui.trails.checked = prefs.trails ?? true;
  ui.hiDpi.checked = prefs.hiDpi ?? true;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    energy: 0,
    pointer: {
      down: false,
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
      speed: 0,
    },
    seeds: [],
    particles: [],
    audio: null,
    muted: prefs.muted ?? true,
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rand = mulberry32((Date.now() ^ (Math.random() * 1e9)) | 0);

  function hash2i(xi, yi) {
    let h = xi | 0;
    h = Math.imul(h ^ 0x9e3779b9, 0x85ebca6b);
    h ^= yi | 0;
    h = Math.imul(h ^ 0xc2b2ae35, 0x27d4eb2d);
    h ^= h >>> 15;
    return h >>> 0;
  }

  function fade(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise2(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const h00 = hash2i(xi, yi) / 4294967295;
    const h10 = hash2i(xi + 1, yi) / 4294967295;
    const h01 = hash2i(xi, yi + 1) / 4294967295;
    const h11 = hash2i(xi + 1, yi + 1) / 4294967295;

    const u = fade(xf);
    const v = fade(yf);

    const a = lerp(h00, h10, u);
    const b = lerp(h01, h11, u);
    return lerp(a, b, v);
  }

  function fbm2(x, y, octaves = 4) {
    let amp = 0.6;
    let freq = 1.0;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * (valueNoise2(x * freq, y * freq) * 2 - 1);
      norm += amp;
      amp *= 0.5;
      freq *= 2.0;
    }
    return sum / (norm || 1);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    const dpr = ui.hiDpi.checked ? Math.min(2.5, window.devicePixelRatio || 1) : 1;
    state.dpr = dpr;

    const cw = Math.max(1, Math.floor(state.w * dpr));
    const ch = Math.max(1, Math.floor(state.h * dpr));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function clearFrame(hard = false) {
    if (hard || !ui.trails.checked) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#070a12";
      ctx.fillRect(0, 0, state.w, state.h);
      return;
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7,10,18,0.08)";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function addSeed(x, y, strength = 1) {
    state.seeds.push({
      x,
      y,
      r: 22 + rand() * 60,
      s: strength,
      life: 0,
      max: 2.5 + rand() * 2.5,
      spin: (rand() * 2 - 1) * (0.8 + rand() * 1.4),
    });
    if (state.seeds.length > 48) state.seeds.shift();
  }

  function initParticles() {
    const target = Math.round((state.w * state.h) / 5200);
    const count = Math.max(450, Math.min(1900, target));
    state.particles.length = 0;
    for (let i = 0; i < count; i++) {
      const x = rand() * state.w;
      const y = rand() * state.h;
      state.particles.push({
        x,
        y,
        px: x,
        py: y,
        v: 0.25 + rand() * 1.25,
        hue: rand() * 360,
      });
    }
  }

  function wrap(p) {
    if (p.x < -10) p.x = state.w + 10;
    if (p.x > state.w + 10) p.x = -10;
    if (p.y < -10) p.y = state.h + 10;
    if (p.y > state.h + 10) p.y = -10;
  }

  function seedForceAt(x, y) {
    let fx = 0;
    let fy = 0;
    for (let i = 0; i < state.seeds.length; i++) {
      const s = state.seeds[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d2 = dx * dx + dy * dy;
      const r2 = s.r * s.r;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2) + 1e-6;
      const fall = (1 - d / s.r) * (1 - d / s.r);
      const swirl = s.spin * 1.2 * fall * s.s;
      const pull = -0.65 * fall * s.s;
      fx += (dx / d) * pull + (-dy / d) * swirl;
      fy += (dy / d) * pull + (dx / d) * swirl;
    }
    return { fx, fy };
  }

  function flowAngleAt(x, y, t) {
    const nx = x / Math.max(1, state.w);
    const ny = y / Math.max(1, state.h);
    const scale = 2.2;
    const n = fbm2(nx * scale + 0.12 * Math.cos(t * 0.12), ny * scale + 0.12 * Math.sin(t * 0.12), 5);
    const m = fbm2(nx * (scale * 0.72) - 0.1 * Math.sin(t * 0.08), ny * (scale * 0.72) + 0.1 * Math.cos(t * 0.08), 3);
    const a = (n * 2.1 + m * 0.9) * Math.PI;
    return a;
  }

  function updateSeeds(dt) {
    for (let i = state.seeds.length - 1; i >= 0; i--) {
      const s = state.seeds[i];
      s.life += dt;
      s.s *= 0.998;
      if (s.life > s.max || s.s < 0.08) state.seeds.splice(i, 1);
    }
  }

  function draw(dt) {
    clearFrame(false);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    ctx.lineCap = "round";

    const drift = 0.7 + state.energy * 0.9;
    const t = state.t;

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      p.px = p.x;
      p.py = p.y;

      const a = flowAngleAt(p.x, p.y, t);
      let vx = Math.cos(a);
      let vy = Math.sin(a);

      const sf = seedForceAt(p.x, p.y);
      vx += sf.fx;
      vy += sf.fy;

      const vlen = Math.hypot(vx, vy) || 1;
      vx /= vlen;
      vy /= vlen;

      const speed = p.v * drift;
      p.x += vx * speed;
      p.y += vy * speed;

      if (state.pointer.down) {
        const pdx = p.x - state.pointer.x;
        const pdy = p.y - state.pointer.y;
        const dd = Math.hypot(pdx, pdy) + 1e-6;
        const near = Math.exp(-dd / 120) * 0.45;
        p.x += (pdx / dd) * near;
        p.y += (pdy / dd) * near;
      }

      wrap(p);

      const hue = (p.hue + (a / (Math.PI * 2)) * 180 + t * 8) % 360;
      const alpha = 0.11 + state.energy * 0.23;
      ctx.strokeStyle = `hsla(${hue.toFixed(2)}, 90%, ${lerp(55, 72, state.energy).toFixed(2)}%, ${alpha.toFixed(
        3
      )})`;

      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  function updateEnergy(dt) {
    const p = state.pointer;
    const impulse = clamp01(p.speed / 1500);
    const seedBoost = clamp01(state.seeds.length / 18);
    const next = clamp01(0.55 * impulse + 0.45 * seedBoost);
    state.energy = lerp(state.energy, next, 1 - Math.pow(0.001, dt));

    const pct = Math.round(state.energy * 100);
    ui.meterFill.style.width = `${pct}%`;
    ui.meterBar.setAttribute("aria-valuenow", String(pct));
  }

  function pointerPosFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (state.w / Math.max(1, rect.width));
    const y = (e.clientY - rect.top) * (state.h / Math.max(1, rect.height));
    return { x, y };
  }

  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    const pos = pointerPosFromEvent(e);
    state.pointer.down = true;
    state.pointer.x = state.pointer.px = pos.x;
    state.pointer.y = state.pointer.py = pos.y;
    state.pointer.vx = state.pointer.vy = 0;
    state.pointer.speed = 0;
    addSeed(pos.x, pos.y, 1.2);
    ensureAudioStarted();
  }

  function onPointerMove(e) {
    const pos = pointerPosFromEvent(e);
    const p = state.pointer;
    p.x = pos.x;
    p.y = pos.y;

    const dx = p.x - p.px;
    const dy = p.y - p.py;
    p.vx = dx;
    p.vy = dy;
    p.speed = Math.hypot(dx, dy) / Math.max(1e-3, state.dt);

    if (p.down) {
      const strength = clamp01(p.speed / 1100) * 1.6 + 0.2;
      addSeed(p.x, p.y, strength);
    }

    p.px = p.x;
    p.py = p.y;
  }

  function onPointerUp(e) {
    try {
      canvas.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    state.pointer.down = false;
  }

  function setupPointer() {
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
  }

  function createAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();

    const master = ac.createGain();
    master.gain.value = state.muted ? 0 : 0.65;
    master.connect(ac.destination);

    const toneGain = ac.createGain();
    toneGain.gain.value = 0.28;
    toneGain.connect(master);

    const noiseGain = ac.createGain();
    noiseGain.gain.value = 0.16;
    noiseGain.connect(master);

    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 520;
    filter.Q.value = 0.8;
    filter.connect(noiseGain);

    const notes = [0, 7, 12];
    const base = 196;
    const oscs = notes.map((n, i) => {
      const o = ac.createOscillator();
      o.type = i === 2 ? "triangle" : "sine";
      o.frequency.value = base * Math.pow(2, n / 12);
      const g = ac.createGain();
      g.gain.value = i === 1 ? 0.55 : 0.75;
      o.connect(g).connect(toneGain);
      o.start();
      return { o, g, n };
    });

    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.08;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let n = 0;
    for (let i = 0; i < data.length; i++) {
      const white = (Math.random() * 2 - 1) * 0.9;
      n = 0.985 * n + 0.015 * white;
      data[i] = n;
    }
    const noise = ac.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;
    noise.connect(filter);
    noise.start();

    return {
      ac,
      master,
      toneGain,
      noiseGain,
      filter,
      oscs,
      lfo,
      started: false,
    };
  }

  function setMuted(muted) {
    state.muted = muted;
    if (state.audio) state.audio.master.gain.setTargetAtTime(muted ? 0 : 0.65, state.audio.ac.currentTime, 0.02);
    ui.toggleAudio.textContent = state.audio
      ? muted
        ? "Unmute"
        : "Mute"
      : muted
        ? "Start sound"
        : "Start sound";
    const nextPrefs = { ...prefs, trails: ui.trails.checked, hiDpi: ui.hiDpi.checked, muted: state.muted };
    savePrefs(nextPrefs);
  }

  function ensureAudioStarted() {
    if (state.audio && state.audio.started) return;
    if (!state.audio) state.audio = createAudio();
    if (!state.audio) {
      ui.toggleAudio.disabled = true;
      ui.toggleAudio.textContent = "Sound not available";
      return;
    }
    state.audio.ac
      .resume()
      .then(() => {
        state.audio.started = true;
        setMuted(state.muted);
      })
      .catch(() => {
        ui.toggleAudio.textContent = "Sound blocked";
      });
  }

  function updateAudio(dt) {
    const a = state.audio;
    if (!a || !a.started) return;
    const now = a.ac.currentTime;
    const e = state.energy;

    const sweep = 420 + 1200 * e;
    a.filter.frequency.setTargetAtTime(sweep, now, 0.06);
    a.filter.Q.setTargetAtTime(0.7 + 2.8 * e, now, 0.08);
    a.noiseGain.gain.setTargetAtTime(0.08 + 0.22 * e, now, 0.08);
    a.toneGain.gain.setTargetAtTime(0.18 + 0.28 * e, now, 0.08);

    const bend = 1 + (state.pointer.down ? 0.012 : 0) + 0.02 * Math.sin(state.t * 0.3);
    for (let i = 0; i < a.oscs.length; i++) {
      const target = 196 * Math.pow(2, a.oscs[i].n / 12) * bend;
      a.oscs[i].o.frequency.setTargetAtTime(target, now, 0.08);
    }

    a.lfo.frequency.setTargetAtTime(0.06 + 0.22 * e, now, 0.25);
  }

  function connectUI() {
    ui.toggleAudio.addEventListener("click", () => {
      ensureAudioStarted();
      if (!state.audio || !state.audio.started) return;
      setMuted(!state.muted);
    });

    ui.clear.addEventListener("click", () => {
      state.seeds.length = 0;
      clearFrame(true);
    });

    ui.trails.addEventListener("change", () => {
      const nextPrefs = { ...prefs, trails: ui.trails.checked, hiDpi: ui.hiDpi.checked, muted: state.muted };
      savePrefs(nextPrefs);
    });

    ui.hiDpi.addEventListener("change", () => {
      const nextPrefs = { ...prefs, trails: ui.trails.checked, hiDpi: ui.hiDpi.checked, muted: state.muted };
      savePrefs(nextPrefs);
      resize();
      clearFrame(true);
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "m" || e.key === "M") {
        ensureAudioStarted();
        if (!state.audio || !state.audio.started) return;
        setMuted(!state.muted);
      }
      if (e.key === "c" || e.key === "C") {
        state.seeds.length = 0;
        clearFrame(true);
      }
    });
  }

  function tick(nowMs) {
    const now = nowMs / 1000;
    const dt = Math.min(0.05, Math.max(0.001, now - (state._last || now)));
    state._last = now;
    state.dt = dt;
    state.t += dt;

    updateSeeds(dt);
    updateEnergy(dt);
    updateAudio(dt);
    draw(dt);

    requestAnimationFrame(tick);
  }

  function boot() {
    resize();
    initParticles();
    clearFrame(true);
    setupPointer();
    connectUI();
    setMuted(state.muted);

    const ro = new ResizeObserver(() => {
      resize();
      initParticles();
      clearFrame(true);
    });
    ro.observe(canvas);

    requestAnimationFrame(tick);
  }

  boot();
})();
