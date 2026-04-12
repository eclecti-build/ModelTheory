(() => {
  const $ = (sel) => document.querySelector(sel);

  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true });

  const btnNew = $("#btnNew");
  const btnPause = $("#btnPause");
  const btnHelp = $("#btnHelp");
  const detailsHelp = $("#help");
  const chkTrails = $("#chkTrails");
  const chkAudio = $("#chkAudio");
  const rngMood = $("#rngMood");
  const toast = $("#toast");

  const SETTINGS_KEY = "exhibit:4x6-cuq:signal-pond";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const now = () => performance.now();

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function toastMsg(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 1400);
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      // ignore
    }
  }

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    paused: false,
    trails: true,
    mood: 0.55,
    seed: 0,
    rand: Math.random,
    pointer: { x: 0.5, y: 0.5, down: false, active: false },
    ripples: [],
    lights: [],
    t0: now(),
    audio: {
      enabled: false,
      ctx: null,
      gain: null,
      nodes: [],
      lastPingAt: 0,
    },
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    state.w = Math.max(1, rect.width);
    state.h = Math.max(1, rect.height);
    state.dpr = dpr;
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function pickTheme() {
    const m = state.mood;
    const deep = [7, 10, 18];
    const bright = [23, 34, 74];
    const glowA = [96, 167, 255];
    const glowB = [255, 201, 122];
    const water = deep.map((c, i) => Math.round(lerp(c, bright[i], m)));
    const glow = glowA.map((c, i) => Math.round(lerp(c, glowB[i], clamp((m - 0.25) / 0.75, 0, 1))));
    return { water, glow };
  }

  function makeRipple(x, y, strength = 1) {
    const t = now();
    const base = 1800 + state.rand() * 1100;
    state.ripples.push({
      x,
      y,
      t,
      ttl: base,
      phase: state.rand() * Math.PI * 2,
      strength,
    });
  }

  function nrand() {
    const u = Math.max(1e-9, state.rand());
    const v = Math.max(1e-9, state.rand());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function makeLights() {
    const area = state.w * state.h;
    const target = clamp(Math.round(area / 28000), 14, 46);
    const lights = [];
    for (let i = 0; i < target; i++) {
      const ax = state.rand();
      const ay = state.rand();
      lights.push({
        ax,
        ay,
        x: ax,
        y: ay,
        vx: 0,
        vy: 0,
        hue: (180 + state.rand() * 70 + nrand() * 8) % 360,
        r: 0.9 + state.rand() * 2.2,
        tw: state.rand() * 1000,
        drift: 0.002 + state.rand() * 0.010,
      });
    }
    state.lights = lights;
  }

  function newPond(seedText = "") {
    const seed = hashSeed(`${seedText}${Date.now()}${Math.random()}`);
    state.seed = seed;
    state.rand = mulberry32(seed);
    state.ripples.length = 0;
    makeLights();

    const cx = 0.5 + (state.rand() - 0.5) * 0.22;
    const cy = 0.55 + (state.rand() - 0.5) * 0.18;
    makeRipple(cx, cy, 1.25);
    makeRipple(cx + 0.12, cy - 0.06, 0.85);
    toastMsg("New pond.");
  }

  function setPaused(next) {
    state.paused = next;
    btnPause.setAttribute("aria-pressed", String(next));
    btnPause.textContent = next ? "Resume" : "Pause";
    toastMsg(next ? "Paused." : "Resumed.");
  }

  function setTrails(next) {
    state.trails = next;
    chkTrails.checked = next;
    toastMsg(next ? "Trails on." : "Trails off.");
  }

  function setMood(next) {
    state.mood = clamp(next, 0, 1);
    rngMood.value = String(Math.round(state.mood * 100));
  }

  function initFromSettings() {
    const s = loadSettings();
    if (!s) return;
    if (typeof s.trails === "boolean") setTrails(s.trails);
    if (typeof s.mood === "number") setMood(s.mood);
    if (typeof s.helpOpen === "boolean") detailsHelp.open = s.helpOpen;
    if (typeof s.audio === "boolean") chkAudio.checked = s.audio;
  }

  function persistSettings() {
    saveSettings({
      trails: state.trails,
      mood: state.mood,
      helpOpen: detailsHelp.open,
      audio: chkAudio.checked,
    });
  }

  function pointerToCanvas(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) / Math.max(1, rect.width);
    const y = (ev.clientY - rect.top) / Math.max(1, rect.height);
    state.pointer.x = clamp(x, 0, 1);
    state.pointer.y = clamp(y, 0, 1);
    state.pointer.active = true;
  }

  function setupInput() {
    const onDown = (ev) => {
      pointerToCanvas(ev);
      state.pointer.down = true;
      makeRipple(state.pointer.x, state.pointer.y, 1.0);
      pingAudio(state.pointer.x, state.pointer.y, 0.85);
    };
    const onMove = (ev) => {
      pointerToCanvas(ev);
      if (!state.pointer.down) return;
      if (state.rand() < 0.18) {
        makeRipple(state.pointer.x, state.pointer.y, 0.55);
        pingAudio(state.pointer.x, state.pointer.y, 0.35);
      }
    };
    const onUp = () => {
      state.pointer.down = false;
    };

    canvas.addEventListener("pointerdown", onDown, { passive: true });
    canvas.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });

    window.addEventListener(
      "keydown",
      (ev) => {
        if (ev.key === " " || ev.code === "Space") {
          ev.preventDefault();
          setPaused(!state.paused);
          return;
        }
        const k = ev.key.toLowerCase();
        if (k === "r") newPond("key");
        if (k === "t") setTrails(!state.trails);
        if (k === "h") {
          detailsHelp.open = !detailsHelp.open;
          btnHelp.setAttribute("aria-expanded", String(detailsHelp.open));
          persistSettings();
          toastMsg(detailsHelp.open ? "Help open." : "Help closed.");
        }
        if (k === "m") setMood(clamp(state.mood + 0.08, 0, 1));
        if (k === "n") setMood(clamp(state.mood - 0.08, 0, 1));
      },
      { passive: false },
    );

    btnNew.addEventListener("click", () => newPond("button"));
    btnPause.addEventListener("click", () => setPaused(!state.paused));
    btnHelp.addEventListener("click", () => {
      detailsHelp.open = !detailsHelp.open;
      btnHelp.setAttribute("aria-expanded", String(detailsHelp.open));
      persistSettings();
    });

    chkTrails.addEventListener("change", () => {
      setTrails(chkTrails.checked);
      persistSettings();
    });

    chkAudio.addEventListener("change", () => {
      persistSettings();
      if (!chkAudio.checked) stopAudio();
      else toastMsg("Audio will start on interaction.");
    });

    rngMood.addEventListener("input", () => {
      setMood(Number(rngMood.value) / 100);
      persistSettings();
    });

    detailsHelp.addEventListener("toggle", () => {
      btnHelp.setAttribute("aria-expanded", String(detailsHelp.open));
      persistSettings();
    });
  }

  function ensureAudio() {
    if (!chkAudio.checked) return false;
    if (state.audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      toastMsg("Audio not supported here.");
      return false;
    }
    const a = new AC();
    const gain = a.createGain();
    gain.gain.value = 0.0001;
    gain.connect(a.destination);
    state.audio.ctx = a;
    state.audio.gain = gain;
    state.audio.enabled = true;
    return true;
  }

  function stopAudio() {
    const a = state.audio;
    a.enabled = false;
    a.nodes.length = 0;
    if (a.ctx) {
      try {
        a.ctx.close();
      } catch {
        // ignore
      }
    }
    a.ctx = null;
    a.gain = null;
  }

  function pingAudio(x, y, amp = 1) {
    if (!chkAudio.checked) return;
    const t = now();
    if (t - state.audio.lastPingAt < 70) return;
    state.audio.lastPingAt = t;
    if (!ensureAudio()) return;

    const a = state.audio.ctx;
    const g = state.audio.gain;
    if (!a || !g) return;

    if (a.state === "suspended") {
      a.resume().catch(() => {});
    }

    const mood = state.mood;
    const base = lerp(150, 280, mood);
    const freq = base * lerp(0.78, 1.28, x) * lerp(0.85, 1.15, 1 - y);

    const osc = a.createOscillator();
    const filt = a.createBiquadFilter();
    const env = a.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, a.currentTime);
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(lerp(900, 1600, mood), a.currentTime);
    filt.Q.setValueAtTime(0.7 + mood * 0.5, a.currentTime);

    const vol = 0.035 * amp * lerp(0.75, 1.25, mood);
    env.gain.setValueAtTime(0.0001, a.currentTime);
    env.gain.exponentialRampToValueAtTime(vol, a.currentTime + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.22);

    osc.connect(filt);
    filt.connect(env);
    env.connect(g);

    osc.start();
    osc.stop(a.currentTime + 0.25);
  }

  function step(dt) {
    const m = state.mood;
    const ptr = state.pointer;

    const pull = ptr.active ? 1 : 0;
    const px = ptr.x;
    const py = ptr.y;

    const damp = lerp(0.86, 0.90, m);
    const spring = lerp(0.010, 0.020, m);

    for (const l of state.lights) {
      const t = (now() - state.t0 + l.tw) * 0.00025;
      const nx = Math.sin(t * 1.7 + l.ax * 12.3) * l.drift;
      const ny = Math.cos(t * 1.3 + l.ay * 10.7) * l.drift;

      const tx = l.ax + nx;
      const ty = l.ay + ny;

      let fx = (tx - l.x) * spring;
      let fy = (ty - l.y) * spring;

      if (pull > 0) {
        const dx = px - l.x;
        const dy = py - l.y;
        const d2 = dx * dx + dy * dy;
        const inv = 1 / (0.015 + d2 * 4.2);
        fx += dx * inv * 0.0009 * pull;
        fy += dy * inv * 0.0009 * pull;
      }

      l.vx = (l.vx + fx) * damp;
      l.vy = (l.vy + fy) * damp;

      l.x = clamp(l.x + l.vx * dt, 0.02, 0.98);
      l.y = clamp(l.y + l.vy * dt, 0.02, 0.98);
    }

    const t = now();
    state.ripples = state.ripples.filter((r) => t - r.t < r.ttl);

    if (!ptr.active && state.rand() < 0.018) {
      makeRipple(state.rand(), state.rand(), 0.45);
    }
  }

  function draw() {
    const { water, glow } = pickTheme();
    const w = state.w;
    const h = state.h;

    if (!state.trails) ctx.clearRect(0, 0, w, h);
    else {
      const a = lerp(0.10, 0.17, state.mood);
      ctx.fillStyle = `rgba(${water[0]}, ${water[1]}, ${water[2]}, ${a})`;
      ctx.fillRect(0, 0, w, h);
    }

    const t = now();

    const grad = ctx.createRadialGradient(w * 0.6, h * 0.25, 0, w * 0.6, h * 0.25, Math.max(w, h) * 0.9);
    grad.addColorStop(0, `rgba(${glow[0]}, ${glow[1]}, ${glow[2]}, ${lerp(0.06, 0.14, state.mood)})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (const r of state.ripples) {
      const age = t - r.t;
      const u = clamp(age / r.ttl, 0, 1);
      const ease = 1 - Math.pow(1 - u, 2.2);
      const maxR = Math.max(w, h) * lerp(0.22, 0.40, state.mood);
      const radius = maxR * ease;
      const x = r.x * w;
      const y = r.y * h;

      const wobble = Math.sin(u * 18 + r.phase) * lerp(0.7, 1.3, state.mood);
      const alpha = (1 - u) * lerp(0.20, 0.36, state.mood) * r.strength;
      const width = lerp(1.0, 2.6, state.mood) * (0.8 + 0.6 * (1 - u));

      ctx.beginPath();
      ctx.arc(x, y, radius + wobble, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${glow[0]}, ${glow[1]}, ${glow[2]}, ${alpha})`;
      ctx.lineWidth = width;
      ctx.stroke();

      if (u < 0.55 && state.mood > 0.25) {
        ctx.beginPath();
        ctx.arc(x, y, radius * 0.55, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${glow[0]}, ${glow[1]}, ${glow[2]}, ${alpha * 0.45})`;
        ctx.lineWidth = width * 0.7;
        ctx.stroke();
      }
    }

    for (const l of state.lights) {
      const x = l.x * w;
      const y = l.y * h;
      const tw = 0.6 + 0.4 * Math.sin((t + l.tw) * 0.0023);
      const alpha = lerp(0.18, 0.52, state.mood) * tw;

      const r = l.r * lerp(1.1, 2.2, state.mood);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 18 + r * 6);
      g.addColorStop(0, `hsla(${l.hue}, 100%, 78%, ${alpha})`);
      g.addColorStop(0.35, `hsla(${l.hue}, 95%, 64%, ${alpha * 0.35})`);
      g.addColorStop(1, "rgba(0,0,0,0)");

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 18 + r * 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `hsla(${l.hue}, 100%, 88%, ${alpha * 0.9})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.pointer.active) {
      const x = state.pointer.x * w;
      const y = state.pointer.y * h;
      ctx.strokeStyle = `rgba(255,255,255,${state.pointer.down ? 0.16 : 0.08})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, state.pointer.down ? 28 : 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  let last = now();
  function loop() {
    const t = now();
    const dt = clamp(t - last, 0, 34);
    last = t;

    if (!state.paused) step(dt);
    draw();

    requestAnimationFrame(loop);
  }

  function boot() {
    resize();
    initFromSettings();
    setMood(Number(rngMood.value) / 100);
    setTrails(chkTrails.checked);
    setupInput();
    newPond("boot");

    window.addEventListener("resize", () => {
      resize();
      makeLights();
    });

    loop();
  }

  boot();
})();

