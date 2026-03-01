(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const startBtn = document.getElementById("start");
  const muteBtn = document.getElementById("mute");
  const clearBtn = document.getElementById("clear");
  const statusEl = document.getElementById("status");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) {
    statusEl.textContent = "Canvas is not available in this browser.";
    return;
  }

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    paused: false,
    pointer: {
      x: 0,
      y: 0,
      down: false,
      vx: 0,
      vy: 0,
    },
    bells: [],
    particles: [],
    lastFrameMs: performance.now(),
  };

  const CONFIG = {
    particleCount: 650,
    trailAlpha: 0.11,
    drift: 0.52,
    pointerPull: 0.9,
    bellPull: 1.4,
    bellOrbit: 0.9,
    maxSpeed: 2.4,
    lineWidth: 1.1,
  };

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash01(x) {
    const s = Math.sin(x * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function noise2(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const a = hash01(xi * 157.0 + yi * 113.0);
    const b = hash01((xi + 1) * 157.0 + yi * 113.0);
    const c = hash01(xi * 157.0 + (yi + 1) * 113.0);
    const d = hash01((xi + 1) * 157.0 + (yi + 1) * 113.0);

    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function curlField(x, y, t) {
    const s1 = 0.0032;
    const s2 = 0.0084;
    const nx = x * s1 + Math.sin(t * 0.00018) * 2.0;
    const ny = y * s1 + Math.cos(t * 0.00021) * 2.0;
    const n1 = noise2(nx, ny);
    const n2 = noise2(x * s2 + 19.0 + t * 0.00015, y * s2 + 7.0 - t * 0.00012);

    const a = (n1 * 6.2831853 + n2 * 3.1415926) * 1.7;
    const vx = Math.cos(a);
    const vy = Math.sin(a);
    return { vx, vy };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    hardClear();
  }

  function hardClear() {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function makeParticle() {
    return {
      x: Math.random() * state.w,
      y: Math.random() * state.h,
      px: 0,
      py: 0,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      ink: Math.random(),
      age: Math.random() * 400,
    };
  }

  function resetParticles() {
    state.particles.length = 0;
    for (let i = 0; i < CONFIG.particleCount; i++) state.particles.push(makeParticle());
  }

  function ringBell(x, y, strength = 1) {
    const base = 120 + Math.random() * 420;
    const q = [1, 6 / 5, 4 / 3, 3 / 2, 5 / 3, 2];
    const ratio = q[(Math.random() * q.length) | 0];
    const f = base * ratio;

    state.bells.push({
      x,
      y,
      born: performance.now(),
      f,
      strength: clamp(strength, 0.2, 1.5),
      spin: (Math.random() * 2 - 1) * 0.9,
    });

    audio.ping(f, strength);
  }

  function wrap(p) {
    if (p.x < -20) p.x = state.w + 20;
    if (p.x > state.w + 20) p.x = -20;
    if (p.y < -20) p.y = state.h + 20;
    if (p.y > state.h + 20) p.y = -20;
  }

  function step(dt) {
    state.t += dt;

    for (const p of state.particles) {
      p.px = p.x;
      p.py = p.y;

      const f = curlField(p.x, p.y, state.t);
      let ax = f.vx * CONFIG.drift;
      let ay = f.vy * CONFIG.drift;

      if (state.pointer.down) {
        const dx = state.pointer.x - p.x;
        const dy = state.pointer.y - p.y;
        const d2 = dx * dx + dy * dy + 60;
        const k = CONFIG.pointerPull / d2;
        ax += dx * k * 120;
        ay += dy * k * 120;

        ax += state.pointer.vx * 0.0022;
        ay += state.pointer.vy * 0.0022;
      }

      for (const b of state.bells) {
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        const d2 = dx * dx + dy * dy + 140;
        const pull = (CONFIG.bellPull * b.strength) / d2;

        ax += dx * pull * 200;
        ay += dy * pull * 200;

        const invD = 1 / Math.sqrt(d2);
        const ox = -dy * invD;
        const oy = dx * invD;
        const orbit = (CONFIG.bellOrbit * b.strength) / (d2 + 100);
        ax += ox * orbit * 230 * b.spin;
        ay += oy * orbit * 230 * b.spin;
      }

      p.vx = p.vx * 0.92 + ax * dt;
      p.vy = p.vy * 0.92 + ay * dt;

      const sp = Math.hypot(p.vx, p.vy);
      if (sp > CONFIG.maxSpeed) {
        const s = CONFIG.maxSpeed / sp;
        p.vx *= s;
        p.vy *= s;
      }

      p.x += p.vx;
      p.y += p.vy;
      wrap(p);
      p.age += 1;
      if (p.age > 2400 && Math.random() < 0.004) {
        p.x = Math.random() * state.w;
        p.y = Math.random() * state.h;
        p.vx = (Math.random() - 0.5) * 0.3;
        p.vy = (Math.random() - 0.5) * 0.3;
        p.age = 0;
        p.ink = Math.random();
      }
    }
  }

  function draw() {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(11, 13, 18, ${CONFIG.trailAlpha})`;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = CONFIG.lineWidth;

    for (const p of state.particles) {
      const dx = p.x - p.px;
      const dy = p.y - p.py;
      const v = Math.hypot(dx, dy);
      if (v < 0.01) continue;

      const hue = 190 + 110 * p.ink;
      const a = clamp(0.05 + v * 0.04, 0.06, 0.26);
      ctx.strokeStyle = `hsla(${hue}, 90%, 70%, ${a})`;
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    const now = performance.now();
    for (const b of state.bells) {
      const age = (now - b.born) / 1000;
      const pulse = Math.exp(-age * 0.55);
      const r = 10 + 34 * (1 - pulse);

      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(185, 255, 207, ${0.22 * pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(168, 183, 255, ${0.12 * pulse})`;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 1.75, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = `rgba(245, 246, 255, ${0.7 * clamp(pulse + 0.12, 0, 1)})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(now) {
    const dtMs = clamp(now - state.lastFrameMs, 4, 50);
    state.lastFrameMs = now;

    if (!state.paused) step(dtMs * 0.016);
    draw();
    requestAnimationFrame(frame);
  }

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function setPaused(p) {
    state.paused = p;
    setStatus(state.paused ? "Paused." : "");
  }

  const audio = (() => {
    /** @type {AudioContext | null} */
    let ac = null;
    /** @type {GainNode | null} */
    let master = null;
    /** @type {GainNode | null} */
    let dry = null;
    /** @type {GainNode | null} */
    let wet = null;
    /** @type {boolean} */
    let ready = false;

    function supports() {
      return "AudioContext" in window || "webkitAudioContext" in window;
    }

    function init() {
      if (ready) return true;
      if (!supports()) return false;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      ac = new Ctor();

      master = ac.createGain();
      master.gain.value = 0.65;

      const hp = ac.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 90;
      hp.Q.value = 0.6;

      const lp = ac.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 5600;
      lp.Q.value = 0.7;

      const delay = ac.createDelay(1.0);
      delay.delayTime.value = 0.18;
      const fb = ac.createGain();
      fb.gain.value = 0.22;

      dry = ac.createGain();
      dry.gain.value = 1.0;

      wet = ac.createGain();
      wet.gain.value = 0.55;

      // dry path
      dry.connect(hp);

      // wet path
      wet.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(hp);

      hp.connect(lp);
      lp.connect(master);
      master.connect(ac.destination);

      ready = true;
      return true;
    }

    async function resume() {
      if (!ready || !ac) return;
      if (ac.state === "suspended") {
        await ac.resume();
      }
    }

    function setMuted(muted) {
      if (!ready || !master || !ac) return;
      const t = ac.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(muted ? 0.00001 : 0.65, t, 0.02);
    }

    function ping(freq, strength) {
      if (!ready || !ac || !dry || !wet) return;
      const t = ac.currentTime;

      const o1 = ac.createOscillator();
      o1.type = "sine";
      o1.frequency.value = freq;

      const o2 = ac.createOscillator();
      o2.type = "triangle";
      o2.frequency.value = freq * 2.01;

      const g = ac.createGain();
      const a = clamp(0.05 + strength * 0.08, 0.04, 0.16);
      g.gain.setValueAtTime(0.00001, t);
      g.gain.exponentialRampToValueAtTime(a, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.00001, t + 1.25);

      const f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = clamp(freq * (1.0 + strength * 0.08), 120, 3200);
      f.Q.value = 9.0;

      o1.connect(g);
      o2.connect(g);
      g.connect(f);
      f.connect(dry);
      f.connect(wet);

      o1.start(t);
      o2.start(t);
      o1.stop(t + 1.35);
      o2.stop(t + 1.35);
    }

    return {
      init,
      resume,
      ping,
      setMuted,
      get ready() {
        return ready;
      },
    };
  })();

  function loadPrefs() {
    try {
      const raw = localStorage.getItem("pnv-guw:prefs");
      if (!raw) return { muted: false };
      const v = JSON.parse(raw);
      return { muted: !!v.muted };
    } catch {
      return { muted: false };
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem("pnv-guw:prefs", JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }

  const prefs = loadPrefs();
  let muted = prefs.muted;

  function syncMuteUi() {
    muteBtn.textContent = muted ? "Unmute" : "Mute";
    if (audio.ready) audio.setMuted(muted);
    savePrefs({ muted });
  }

  function setPointerFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = (ev.clientX - rect.left) * (state.w / rect.width);
    state.pointer.y = (ev.clientY - rect.top) * (state.h / rect.height);
  }

  function attachInput() {
    let lastX = 0;
    let lastY = 0;
    let lastT = performance.now();

    const onMove = (ev) => {
      setPointerFromEvent(ev);
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      const vx = (state.pointer.x - lastX) / dt;
      const vy = (state.pointer.y - lastY) / dt;
      state.pointer.vx = lerp(state.pointer.vx, vx * 1000, 0.22);
      state.pointer.vy = lerp(state.pointer.vy, vy * 1000, 0.22);
      lastX = state.pointer.x;
      lastY = state.pointer.y;
      lastT = now;
    };

    canvas.addEventListener("pointerdown", (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      state.pointer.down = true;
      onMove(ev);
      const strength = clamp(0.2 + Math.hypot(state.pointer.vx, state.pointer.vy) / 1600, 0.2, 1.2);
      ringBell(state.pointer.x, state.pointer.y, strength);
    });

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", () => {
      state.pointer.down = false;
    });
    canvas.addEventListener("pointercancel", () => {
      state.pointer.down = false;
    });

    window.addEventListener("keydown", (ev) => {
      if (ev.code === "Space") {
        ev.preventDefault();
        setPaused(!state.paused);
      }
      if (ev.key.toLowerCase() === "c") {
        clearAll();
      }
    });
  }

  function clearAll() {
    state.bells.length = 0;
    resetParticles();
    hardClear();
    setStatus("Cleared.");
    setTimeout(() => {
      if (!state.paused) setStatus("");
    }, 600);
  }

  startBtn.addEventListener("click", async () => {
    if (!audio.init()) {
      setStatus("Audio is not supported here. Motion still works.");
      return;
    }
    try {
      await audio.resume();
    } catch {
      // ignore
    }
    muteBtn.disabled = false;
    syncMuteUi();
    setStatus("Audio enabled. Click to place bells.");
    setTimeout(() => setStatus(""), 1200);
  });

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    syncMuteUi();
  });

  clearBtn.addEventListener("click", () => {
    clearAll();
  });

  function boot() {
    resize();
    resetParticles();
    attachInput();
    syncMuteUi();
    setStatus("Click to place bells. Start enables audio.");
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => {
    resize();
  });

  boot();
})();
